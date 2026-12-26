// Accounts and progress sync. Only /api/* reaches this Worker (wrangler.jsonc run_worker_first); every page
// is a static file, so the site still works offline and without an account.
//
// D1 (binding DB): users(name, salt, hash, created), progress(name, state JSON, updated), profiles(name, display) and
// reports(phrase, kind, answer, n, first, last): anonymous "my answer was right" reports, read with `npm run reports`.
// verifications(dialect, phrase, reviewer, verdict, note, shown, updated): a native speaker's answers from /verify/<dialect>/,
// gated by the REVIEW_PASSCODE secret; read on that page or with `npm run verifications`.
// report_votes(phrase, kind, answer, voter, day): one row per account per reported answer; voter is a one-way code
// (voterId), so a report counts once per account without storing who sent it.
// SESSION_SECRET (secret) signs the cookies. MAX_ACCOUNTS (text, default 1000) caps sign-ups; SIGNUPS_CLOSED=1 stops them.
import { merge, isState } from '../src/lib/merge';
import type { State } from '../src/lib/store';
import { NAME_RE, MAX_PASSWORD, passwordProblem, hashPassword, checkPassword, DUMMY, makeCookie, clearCookie, cookieUser, allowed, signupAllowed, failed, sameOrigin, voterId, ipOf, type RateLimit, type UserRec } from './auth';

export { PartyRoom } from './party';

interface Stmt { bind(...v: unknown[]): Stmt; first<T = Record<string, unknown>>(): Promise<T | null>; run(): Promise<unknown>; all<T = Record<string, unknown>>(): Promise<{ results: T[] }> }
interface D1 { prepare(sql: string): Stmt; batch(s: Stmt[]): Promise<unknown> }
interface Env { DB: D1; PARTY?: { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }; RESEND_API_KEY?: string; CONTACT_TO?: string; SESSION_SECRET?: string; LOGIN_LIMIT?: RateLimit; IP_AUTH_LIMIT?: RateLimit; API_LIMIT?: RateLimit; ASSETS?: { fetch(r: Request): Promise<Response> }; MAX_ACCOUNTS?: string; SIGNUPS_CLOSED?: string; REVIEW_PASSCODE?: string }

const MAX_BODY = 1_500_000;
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'", ...headers } });

const ready = new WeakMap<D1, Promise<unknown>>();
/** Creates the tables the first time this Worker instance runs, so no migration step is needed on deploy. */
const schema = (db: D1) => ready.get(db) ?? ready.set(db, db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS progress (name TEXT PRIMARY KEY, state TEXT NOT NULL, updated INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, display TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, reply TEXT NOT NULL, message TEXT NOT NULL, emailed INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS verifications (dialect TEXT NOT NULL, phrase TEXT NOT NULL, reviewer TEXT NOT NULL, verdict TEXT NOT NULL, note TEXT NOT NULL, shown TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (phrase, reviewer))'),
  db.prepare('CREATE TABLE IF NOT EXISTS reports (phrase TEXT NOT NULL, kind TEXT NOT NULL, answer TEXT NOT NULL, n INTEGER NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (phrase, kind, answer))'),
  db.prepare('CREATE TABLE IF NOT EXISTS report_votes (phrase TEXT NOT NULL, kind TEXT NOT NULL, answer TEXT NOT NULL, voter TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (phrase, kind, answer, voter))'),
  db.prepare('CREATE INDEX IF NOT EXISTS report_votes_voter_day ON report_votes (voter, day)'),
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

type Body = { email?: unknown; message?: unknown; website?: unknown; t?: unknown; name?: unknown; password?: unknown; state?: unknown; display?: unknown; reports?: unknown; passcode?: unknown; reviewer?: unknown; dialect?: unknown; answers?: unknown };
const creds = (b: Body) => ({ name: String(b.name ?? '').trim().toLowerCase().slice(0, 40), password: String(b.password ?? '') });

async function signup(request: Request, env: Env, b: Body) {
  if (env.SIGNUPS_CLOSED === '1') return json({ error: 'Sign-up is closed for now.' }, 403);
  // Bot check: the form has a hidden "website" field people never see, and sends how long the form was open.
  // A filled hidden field, or a form sent in under 2.5 seconds, is a script, not a person.
  if (String(b.website ?? '') !== '' || !(Number(b.t) >= 2500)) return json({ error: 'Sign-up failed. Wait a moment and try again.' }, 400);
  const { name, password } = creds(b);
  if (!NAME_RE.test(name)) return json({ error: 'Usernames are 2 to 20 lowercase letters, numbers, - or _, starting with a letter or number.' }, 400);
  const problem = passwordProblem(password, name);
  if (problem) return json({ error: problem }, 400);
  if (!(await signupAllowed(request, env.IP_AUTH_LIMIT))) return json({ error: 'Too many new accounts from here. Wait a few minutes.' }, 429);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  if ((count?.n ?? 0) >= Number(env.MAX_ACCOUNTS || 1000)) return json({ error: 'No places left for new accounts.' }, 403);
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
  if (!(await allowed(request, env.LOGIN_LIMIT, name, env.IP_AUTH_LIMIT))) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
  const rec = name && password.length <= MAX_PASSWORD ? await findUser(env.DB)(name) : null;
  if (!(await checkPassword(password.slice(0, MAX_PASSWORD), rec ?? DUMMY)) || !rec) {
    failed(request, name);
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: 'Wrong username or password.' }, 401);
  }
  const state = await syncState(env.DB, name, b.state);
  return json({ name, display: await displayOf(env.DB, name), state }, 200, { 'set-cookie': await makeCookie(env.SESSION_SECRET!, rec) });
}

const MAX_REPORTS = 20_000;
const REPORTS_PER_REQUEST = 10;
const REPORTS_PER_DAY = 30; // per account
const REPORT_ID = /^[a-z0-9-]{1,60}$/;
export const cleanAnswer = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

// ---- Contact form ----
// Messages are kept in D1 (deleted after 12 months) and emailed to the owner through Resend. The owner's address is
// the CONTACT_TO secret, so it never appears in the repo or on the site. Without RESEND_API_KEY and CONTACT_TO the
// message is still kept; read it with `npm run messages`. Sent from Resend's shared address, which may only send to
// the Resend account's own email, so CONTACT_TO must be that address.
const EMAIL_RE = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i;
const MESSAGES_PER_DAY = 50; // whole site; Resend's free plan allows 100 emails a day
const contactTries = new Map<string, { n: number; since: number }>();
export const _resetContact = () => contactTries.clear();
export const cleanMessage = (v: unknown) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 2000);

async function contact(request: Request, env: Env, b: Body) {
  // Same bot check as sign-up: a hidden field people never see, and a minimum time before sending.
  if (String(b.website ?? '') !== '' || !(Number(b.t) >= 2500)) return json({ error: 'Sending failed. Wait a moment and try again.' }, 400);
  const reply = String(b.email ?? '').trim().slice(0, 254);
  const message = cleanMessage(b.message);
  if (reply && !EMAIL_RE.test(reply)) return json({ error: 'That email address doesn\'t look right.' }, 400);
  if (message.length < 10) return json({ error: 'Write a little more (at least 10 characters).' }, 400);
  // At most 5 messages an hour from one address (per Worker instance), and 50 a day in total.
  const ip = ipOf(request);
  const t = contactTries.get(ip);
  if (t && Date.now() - t.since > 60 * 60_000) contactTries.delete(ip);
  const cur = contactTries.get(ip) ?? { n: 0, since: Date.now() };
  if (cur.n >= 5) return json({ error: 'Too many messages from here. Try again later.' }, 429);
  const dayAgo = Date.now() - 86_400_000;
  const today = await env.DB.prepare('SELECT COUNT(*) AS c FROM messages WHERE created > ?').bind(dayAgo).first<{ c: number }>();
  if ((today?.c ?? 0) >= MESSAGES_PER_DAY) return json({ error: 'The contact form is busy. Try again tomorrow.' }, 429);
  cur.n++; contactTries.set(ip, cur);

  let emailed = 0;
  if (env.RESEND_API_KEY && env.CONTACT_TO) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: 'Istikan <onboarding@resend.dev>',
          to: [env.CONTACT_TO],
          ...(reply ? { reply_to: reply } : {}),
          subject: 'Istikan: message from the contact form',
          text: `${message}\n\n---\nReply to: ${reply || '(no email given)'}\nSent from the Istikan contact form.`,
        }),
      });
      emailed = res.ok ? 1 : 0;
      if (!res.ok) console.error('contact email failed', res.status);
    } catch (e) { console.error('contact email failed', e); }
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO messages (created, reply, message, emailed) VALUES (?, ?, ?, ?)').bind(Date.now(), reply, message, emailed),
    env.DB.prepare('DELETE FROM messages WHERE created < ?').bind(Date.now() - 365 * 86_400_000),
  ]);
  return json({ ok: true });
}

/** COUNT(*) reads every row, and D1's free plan counts rows read, so the total is checked at most every 10 minutes. */
let reportTotal: { n: number; at: number } | null = null;
async function reportCount(db: D1) {
  if (reportTotal && Date.now() - reportTotal.at < 10 * 60_000) return reportTotal.n;
  const row = await db.prepare('SELECT COUNT(*) AS c FROM reports').first<{ c: number }>();
  reportTotal = { n: row?.c ?? 0, at: Date.now() };
  return reportTotal.n;
}

/** Phrase ids from the built site (/phrase-ids.json), so reports can only name real phrases. Cached per instance. */
let phraseIds: Promise<Set<string> | null> | null = null;
export const _resetPhraseIds = () => { phraseIds = null; reportTotal = null; };
function knownPhrases(env: Env, request: Request): Promise<Set<string> | null> {
  if (!env.ASSETS) return Promise.resolve(null);
  phraseIds ??= env.ASSETS.fetch(new Request(new URL('/phrase-ids.json', request.url)))
    .then(async (r) => (r.ok ? new Set<string>(await r.json() as string[]) : null))
    .catch(() => null)
    .then((s) => { if (!s) phraseIds = null; return s; });
  return phraseIds;
}

/** Reports that a typed answer was marked wrong but is right. Signed-in accounts only. Each account counts once per
 *  answer, so one person can't push an answer up the list, and at most REPORTS_PER_DAY a day. The account name isn't
 *  stored with the report: only a one-way code (voterId) to tell repeat votes apart, deleted with the account. */
async function report(request: Request, env: Env, b: Body, user: UserRec | null) {
  if (!user) return json({ error: 'Log in to report answers.' }, 401);
  const known = await knownPhrases(env, request);
  const list: unknown[] = Array.isArray(b.reports) ? b.reports.slice(0, REPORTS_PER_REQUEST) : [];
  const seen = new Set<string>();
  const ok = list.map((r) => r as Record<string, unknown>)
    .filter((r) => r && REPORT_ID.test(String(r.phrase)) && (!known || known.has(String(r.phrase))) && (r.kind === 'ar' || r.kind === 'arabizi') && cleanAnswer(r.answer))
    .map((r) => ({ phrase: String(r.phrase), kind: String(r.kind), answer: cleanAnswer(r.answer) }))
    .filter((r) => { const k = `${r.phrase}|${r.kind}|${r.answer}`; if (seen.has(k)) return false; seen.add(k); return true; });
  if (!ok.length) return json({ error: 'Bad request.' }, 400);
  const voter = await voterId(env.SESSION_SECRET!, user.name);
  const day = new Date().toISOString().slice(0, 10);
  const today = await env.DB.prepare('SELECT COUNT(*) AS c FROM report_votes WHERE voter = ? AND day = ?').bind(voter, day).first<{ c: number }>();
  const room = Math.max(0, REPORTS_PER_DAY - (today?.c ?? 0));
  // Over the daily allowance or the store is full: accept and drop, so the device stops retrying.
  if (!room || (await reportCount(env.DB)) >= MAX_REPORTS) return json({ ok: true, stored: 0 });
  const take = ok.slice(0, room);
  const now = Date.now();
  await env.DB.batch(take.flatMap((r) => [
    env.DB.prepare('INSERT OR IGNORE INTO report_votes (phrase, kind, answer, voter, day) VALUES (?, ?, ?, ?, ?)').bind(r.phrase, r.kind, r.answer, voter, day),
    env.DB.prepare('INSERT INTO reports (phrase, kind, answer, n, first, last) VALUES (?1, ?2, ?3, (SELECT COUNT(*) FROM report_votes WHERE phrase = ?1 AND kind = ?2 AND answer = ?3), ?4, ?4) ON CONFLICT(phrase, kind, answer) DO UPDATE SET n = (SELECT COUNT(*) FROM report_votes WHERE phrase = ?1 AND kind = ?2 AND answer = ?3), last = ?4')
      .bind(r.phrase, r.kind, r.answer, now),
  ]));
  return json({ ok: true, stored: take.length });
}

// ---- Native-speaker questionnaire (/verify/<dialect>/). Not tied to accounts: anyone with the passcode can answer.
const MAX_VERIFICATIONS = 5000;
const DIALECT_ID = /^[a-z][a-z-]{1,29}$/;
export const cleanNote = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);

async function digest(s: string) { return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
/** Wrong passcodes per address in this Worker instance: 8 in 15 minutes, then refused. Only failures count, so a
 *  reviewer using the page is never slowed down; API_LIMIT still caps all requests. */
const passTries = new Map<string, { n: number; since: number }>();
export const _resetPassTries = () => passTries.clear();

/** Compares the passcode in constant time. Unset secret: the questionnaire is closed. */
async function passcodeProblem(request: Request, env: Env, b: Body): Promise<Response | null> {
  if (!env.REVIEW_PASSCODE) return json({ error: 'The questionnaire is not open yet.' }, 503);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const t = passTries.get(ip);
  if (t && Date.now() - t.since > 15 * 60_000) passTries.delete(ip);
  if ((passTries.get(ip)?.n ?? 0) >= 8) return json({ error: 'Too many wrong passcodes. Wait 15 minutes.' }, 429, { 'retry-after': '900' });
  const [a, c] = await Promise.all([digest(String(b.passcode ?? '').slice(0, 200)), digest(env.REVIEW_PASSCODE)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ c[i];
  if (diff) {
    const cur = passTries.get(ip) ?? { n: 0, since: Date.now() };
    cur.n++; passTries.set(ip, cur);
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: 'Wrong passcode.' }, 401);
  }
  return null;
}

async function verifyResults(env: Env, dialect: string) {
  const res = await env.DB.prepare('SELECT phrase, reviewer, verdict, note, shown, updated FROM verifications WHERE dialect = ? ORDER BY phrase, reviewer').bind(dialect).all();
  return res.results ?? [];
}

async function verify(request: Request, env: Env, b: Body, action: 'unlock' | 'submit' | 'results') {
  const dialect = String(b.dialect ?? '');
  if (!DIALECT_ID.test(dialect)) return json({ error: 'Bad request.' }, 400);
  const problem = await passcodeProblem(request, env, b);
  if (problem) return problem;
  if (action === 'unlock') return json({ ok: true });
  if (action === 'results') return json({ results: await verifyResults(env, dialect) });
  const reviewer = cleanDisplay(b.reviewer);
  if (!reviewer) return json({ error: 'Add your name first.' }, 400);
  const list: Record<string, unknown>[] = (Array.isArray(b.answers) ? b.answers.slice(0, 400) : []).filter((x) => x && typeof x === 'object');
  const ok = list.filter((r) => REPORT_ID.test(String(r.phrase)) && (r.verdict === 'right' || r.verdict === 'wrong'));
  if (!ok.length) return json({ error: 'Nothing to send yet.' }, 400);
  const missing = ok.filter((r) => r.verdict === 'wrong' && !cleanNote(r.note)).map((r) => String(r.phrase));
  if (missing.length) return json({ error: 'Add a note to every phrase marked incorrect.', missing }, 400);
  const count = await env.DB.prepare('SELECT COUNT(*) AS c FROM verifications').first<{ c: number }>();
  if ((count?.c ?? 0) + ok.length > MAX_VERIFICATIONS) return json({ error: 'The answer store is full. Tell the app owner.' }, 507);
  const now = Date.now();
  await env.DB.batch(ok.map((r) => env.DB.prepare('INSERT INTO verifications (dialect, phrase, reviewer, verdict, note, shown, updated) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(phrase, reviewer) DO UPDATE SET dialect = excluded.dialect, verdict = excluded.verdict, note = excluded.note, shown = excluded.shown, updated = excluded.updated')
    .bind(dialect, String(r.phrase), reviewer, String(r.verdict), r.verdict === 'wrong' ? cleanNote(r.note) : '', cleanNote(r.shown).slice(0, 200), now)));
  return json({ ok: true, stored: ok.length });
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname.replace(/\/$/, '')}`;
  if (request.method !== 'GET' && !sameOrigin(request)) return json({ error: 'Cross-site request refused.' }, 403);
  // Party quiz (/party/): POST makes a room and returns its code, GET ?room=CODE is that room's WebSocket, POST ?room=CODE is the same without a socket. No accounts, so it sits before the account checks.
  if (route === 'GET /api/party' || route === 'POST /api/party') {
    if (!env.PARTY || !sameOrigin(request)) return json({ error: 'Not found.' }, 404);
    const playing = request.method === 'POST' && url.searchParams.has('room'); // a tap or an update by plain request: many more of these
    const limit = playing ? env.API_LIMIT : env.IP_AUTH_LIMIT;
    if (limit && !(await limit.limit({ key: `party:${ipOf(request)}` })).success) return json({ error: 'Too many requests. Wait a minute.' }, 429);
    const room = (code: string) => env.PARTY!.get(env.PARTY!.idFromName(`room:${code}`));
    if (request.method === 'GET' || playing) {
      const code = (url.searchParams.get('room') ?? '').toUpperCase();
      return /^[A-Z]{4}$/.test(code) ? room(code).fetch(request) : json({ error: 'No room with that code.' }, 404);
    }
    const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so codes don't spell words
    for (let i = 0; i < 6; i++) {
      const code = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');
      if ((await room(code).fetch(new Request(`${url.origin}/create`, { method: 'POST' }))).ok) return json({ code });
    }
    return json({ error: 'Could not make a room. Try again.' }, 503);
  }
  if (!env.SESSION_SECRET || !env.DB) { console.error('accounts not configured: SESSION_SECRET or DB missing'); return json({ error: 'Accounts are not set up yet.' }, 503); }
  // General request limit: 600 a minute per address, loose because a classroom can share one address.
  if (env.API_LIMIT && !(await env.API_LIMIT.limit({ key: `ip:${ipOf(request)}` })).success) return json({ error: 'Too many requests. Wait a minute.' }, 429, { 'retry-after': '60' });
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
  if (route === 'POST /api/contact') return contact(request, env, b);
  if (route === 'POST /api/verify/unlock') return verify(request, env, b, 'unlock');
  if (route === 'POST /api/verify/submit') return verify(request, env, b, 'submit');
  if (route === 'POST /api/verify/results') return verify(request, env, b, 'results');
  const user = await cookieUser(request, env.SESSION_SECRET, findUser(env.DB));
  if (route === 'POST /api/report') return report(request, env, b, user);
  if (route === 'GET /api/me') return user ? json({ name: user.name, display: await displayOf(env.DB, user.name) }) : json({ error: 'Not signed in.' }, 401);
  if (route === 'GET /api/export') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    const created = await env.DB.prepare('SELECT created FROM users WHERE name = ?').bind(user.name).first<{ created: number }>();
    return json({ username: user.name, displayName: await displayOf(env.DB, user.name), created: created ? new Date(created.created).toISOString() : null, progress: await stored(env.DB, user.name) }, 200, { 'content-disposition': 'attachment; filename="istikan-my-data.json"' });
  }
  if (route === 'POST /api/delete') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    if (!(await allowed(request, env.LOGIN_LIMIT, user.name, env.IP_AUTH_LIMIT))) return json({ error: 'Too many tries. Wait a few minutes.' }, 429);
    const password = String(b.password ?? '').slice(0, MAX_PASSWORD);
    if (!(await checkPassword(password, user))) { failed(request, user.name); return json({ error: 'Wrong password.' }, 401); }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM report_votes WHERE voter = ?').bind(await voterId(env.SESSION_SECRET!, user.name)),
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
