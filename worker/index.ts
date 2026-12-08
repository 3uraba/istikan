// Accounts and progress sync. Only /api/* reaches this Worker (wrangler.jsonc run_worker_first); every page
// is a static file, so the site still works offline and without an account.
//
// D1 (binding DB): users(name, salt, hash, created), progress(name, state JSON, updated), profiles(name, display) and
// reports(phrase, kind, answer, n, first, last): anonymous "my answer was right" reports, read with `npm run reports`.
// SESSION_SECRET (secret) signs the cookies. MAX_ACCOUNTS (text, default 500) caps sign-ups; SIGNUPS_CLOSED=1 stops them.
import { merge, isState } from '../src/lib/merge';
import type { State } from '../src/lib/store';
import { NAME_RE, MAX_PASSWORD, passwordProblem, hashPassword, checkPassword, DUMMY, makeCookie, clearCookie, cookieUser, allowed, failed, sameOrigin, type RateLimit, type UserRec } from './auth';

interface Stmt { bind(...v: unknown[]): Stmt; first<T = Record<string, unknown>>(): Promise<T | null>; run(): Promise<unknown> }
interface D1 { prepare(sql: string): Stmt; batch(s: Stmt[]): Promise<unknown> }
interface Env { DB: D1; SESSION_SECRET?: string; LOGIN_LIMIT?: RateLimit; API_LIMIT?: RateLimit; MAX_ACCOUNTS?: string; SIGNUPS_CLOSED?: string }

const MAX_BODY = 1_500_000;
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'", ...headers } });

const ready = new WeakMap<D1, Promise<unknown>>();
/** Creates the tables the first time this Worker instance runs, so no migration step is needed on deploy. */
const schema = (db: D1) => ready.get(db) ?? ready.set(db, db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS progress (name TEXT PRIMARY KEY, state TEXT NOT NULL, updated INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, display TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS reports (phrase TEXT NOT NULL, kind TEXT NOT NULL, answer TEXT NOT NULL, n INTEGER NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (phrase, kind, answer))'),
]).catch((e) => { ready.delete(db); throw e; })).get(db)!;

const findUser = (db: D1) => (name: string) => db.prepare('SELECT name, salt, hash FROM users WHERE name = ?').bind(name).first<UserRec>();

async function stored(db: D1, name: string): Promise<State | null> {
  const row = await db.prepare('SELECT state FROM progress WHERE name = ?').bind(name).first<{ state: string }>();
  try { const s = row ? JSON.parse(row.state) : null; return isState(s) ? s : null; } catch { return null; }
}

/** Merges what the device sent with what the account has, saves it, and returns it for the device to keep. */
async function syncState(db: D1, name: string, incoming: unknown): Promise<State | null> {
  const mine = await stored(db, name);
  const theirs = isState(incoming) ? incoming : null;
  const out = mine && theirs ? merge(mine, theirs) : mine ?? theirs;
  if (out && out !== mine) {
    const text = JSON.stringify(out);
    if (text.length > MAX_BODY) throw new Error('state too large');
    await db.prepare('INSERT INTO progress (name, state, updated) VALUES (?1, ?2, ?3) ON CONFLICT(name) DO UPDATE SET state = ?2, updated = ?3').bind(name, text, Date.now()).run();
  }
  return out;
}

/** A display name: 1 to 30 characters, no control characters, spaces collapsed. Empty means "use the username". */
export const cleanDisplay = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);

async function displayOf(db: D1, name: string): Promise<string> {
  const row = await db.prepare('SELECT display FROM profiles WHERE name = ?').bind(name).first<{ display: string }>();
  return row?.display || name;
}

type Body = { name?: unknown; password?: unknown; state?: unknown; display?: unknown; reports?: unknown };
const creds = (b: Body) => ({ name: String(b.name ?? '').trim().toLowerCase().slice(0, 40), password: String(b.password ?? '') });

async function signup(request: Request, env: Env, b: Body) {
  if (env.SIGNUPS_CLOSED === '1') return json({ error: 'Sign-up is closed for now.' }, 403);
  const { name, password } = creds(b);
  if (!NAME_RE.test(name)) return json({ error: 'Usernames are 2 to 20 lowercase letters, numbers, - or _, starting with a letter or number.' }, 400);
  const problem = passwordProblem(password, name);
  if (problem) return json({ error: problem }, 400);
  if (!(await allowed(request, env.LOGIN_LIMIT, `signup:${request.headers.get('cf-connecting-ip') ?? ''}`))) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  if ((count?.n ?? 0) >= Number(env.MAX_ACCOUNTS || 500)) return json({ error: 'No places left for new accounts.' }, 403);
  const rec = { name, ...(await hashPassword(password)) };
  try {
    await env.DB.prepare('INSERT INTO users (name, salt, hash, created) VALUES (?, ?, ?, ?)').bind(rec.name, rec.salt, rec.hash, Date.now()).run();
  } catch {
    return json({ error: 'That username is taken.' }, 409);
  }
  const display = cleanDisplay(b.display);
  if (display) await env.DB.prepare('INSERT INTO profiles (name, display) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET display = excluded.display').bind(name, display).run();
  const state = await syncState(env.DB, name, b.state);
  return json({ name, display: display || name, state }, 200, { 'set-cookie': await makeCookie(env.SESSION_SECRET!, rec) });
}

async function login(request: Request, env: Env, b: Body) {
  const { name, password } = creds(b);
  if (!(await allowed(request, env.LOGIN_LIMIT, name))) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
  const rec = name && password.length <= MAX_PASSWORD ? await findUser(env.DB)(name) : null;
  if (!(await checkPassword(password.slice(0, MAX_PASSWORD), rec ?? DUMMY)) || !rec) {
    failed(request, name);
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: 'Wrong username or password.' }, 401);
  }
  const state = await syncState(env.DB, name, b.state);
  return json({ name, display: await displayOf(env.DB, name), state }, 200, { 'set-cookie': await makeCookie(env.SESSION_SECRET!, rec) });
}

const MAX_REPORTS = 5000;
const REPORT_ID = /^[a-z0-9-]{1,60}$/;
export const cleanAnswer = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

/** Anonymous reports that a typed answer was marked wrong but is right. No account or address is stored. */
async function report(env: Env, b: Body) {
  const list: unknown[] = Array.isArray(b.reports) ? b.reports.slice(0, 50) : [];
  const ok = list.map((r) => r as Record<string, unknown>).filter((r) => r && REPORT_ID.test(String(r.phrase)) && (r.kind === 'ar' || r.kind === 'arabizi') && cleanAnswer(r.answer));
  if (!ok.length) return json({ error: 'Bad request.' }, 400);
  const count = await env.DB.prepare('SELECT COUNT(*) AS c FROM reports').first<{ c: number }>();
  if ((count?.c ?? 0) >= MAX_REPORTS) return json({ ok: true, stored: 0 }); // full: drop quietly so devices stop retrying
  const now = Date.now();
  await env.DB.batch(ok.map((r) => env.DB.prepare('INSERT INTO reports (phrase, kind, answer, n, first, last) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(phrase, kind, answer) DO UPDATE SET n = n + 1, last = excluded.last')
    .bind(String(r.phrase), String(r.kind), cleanAnswer(r.answer), now, now)));
  return json({ ok: true, stored: ok.length });
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname.replace(/\/$/, '')}`;
  if (request.method !== 'GET' && !sameOrigin(request)) return json({ error: 'Cross-site request refused.' }, 403);
  if (!env.SESSION_SECRET || !env.DB) { console.error('accounts not configured: SESSION_SECRET or DB missing'); return json({ error: 'Accounts are not set up yet.' }, 503); }
  // General request limit: 120 a minute per address (the sign-in limits above are stricter).
  if (env.API_LIMIT && !(await env.API_LIMIT.limit({ key: `ip:${request.headers.get('cf-connecting-ip') ?? 'unknown'}` })).success) return json({ error: 'Too many requests. Wait a minute.' }, 429, { 'retry-after': '60' });
  await schema(env.DB);
  if (route === 'POST /api/logout') return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  let b: Body = {};
  if (request.method === 'POST') {
    if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return json({ error: 'Bad request.' }, 415);
    const declared = Number(request.headers.get('content-length') ?? 0);
    if (declared > MAX_BODY) return json({ error: 'Too large.' }, 413);
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: 'Too large.' }, 413);
    try { b = text ? JSON.parse(text) : {}; } catch { return json({ error: 'Bad request.' }, 400); }
  }
  if (route === 'POST /api/signup') return signup(request, env, b);
  if (route === 'POST /api/login') return login(request, env, b);
  if (route === 'POST /api/report') return report(env, b);
  const user = await cookieUser(request, env.SESSION_SECRET, findUser(env.DB));
  if (route === 'GET /api/me') return user ? json({ name: user.name, display: await displayOf(env.DB, user.name) }) : json({ error: 'Not signed in.' }, 401);
  if (route === 'GET /api/export') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    const created = await env.DB.prepare('SELECT created FROM users WHERE name = ?').bind(user.name).first<{ created: number }>();
    return json({ username: user.name, displayName: await displayOf(env.DB, user.name), created: created ? new Date(created.created).toISOString() : null, progress: await stored(env.DB, user.name) }, 200, { 'content-disposition': 'attachment; filename="istikan-my-data.json"' });
  }
  if (route === 'POST /api/delete') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    if (!(await allowed(request, env.LOGIN_LIMIT, user.name))) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
    const password = String(b.password ?? '').slice(0, MAX_PASSWORD);
    if (!(await checkPassword(password, user))) { failed(request, user.name); return json({ error: 'Wrong password.' }, 401); }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM progress WHERE name = ?').bind(user.name),
      env.DB.prepare('DELETE FROM profiles WHERE name = ?').bind(user.name),
      env.DB.prepare('DELETE FROM users WHERE name = ?').bind(user.name),
    ]);
    return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  }
  if (route === 'POST /api/profile') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    const display = cleanDisplay(b.display);
    if (display) await env.DB.prepare('INSERT INTO profiles (name, display) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET display = excluded.display').bind(user.name, display).run();
    else await env.DB.prepare('DELETE FROM profiles WHERE name = ?').bind(user.name).run();
    return json({ name: user.name, display: display || user.name });
  }
  if (route === 'POST /api/sync') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    return json({ name: user.name, display: await displayOf(env.DB, user.name), state: await syncState(env.DB, user.name, b.state) });
  }
  return json({ error: 'Not found.' }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try { return await handle(request, env); }
    catch (e) { console.error(e); return json({ error: 'Something went wrong. Try again.' }, 500); }
  },
};
