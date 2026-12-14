// Passwords, sign-in cookies and the wrong-password limit. Copied from the CS revision site
// (computersciencetutor/worker/session.ts and users.ts); there accounts live in a GitHub file, here in D1.
//
// Passwords: PBKDF2-SHA256, 100,000 rounds (the most Workers allow), 16-byte random salt.
// Cookie: name.expiry.HMAC(SESSION_SECRET, name|expiry|first 16 of the password hash). HttpOnly, 90 days.
// Changing a password signs out other devices; changing SESSION_SECRET signs out everyone.

export interface RateLimit { limit: (o: { key: string }) => Promise<{ success: boolean }> }
export interface UserRec { name: string; salt: string; hash: string }

export const COOKIE = 'ist_session';
export const SESSION_DAYS = 90;
export const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,19}$/;
export const MIN_PASSWORD = 10;
export const MAX_PASSWORD = 128;
const COMMON = new Set(['password', 'password1', 'password12', 'password123', 'password1234', '1234567890', '12345678910', 'qwertyuiop', 'qwerty1234', 'iloveyou12', 'letmein123', 'welcome123', 'football12', 'computer12', 'abcdefghij', 'aaaaaaaaaa', '0123456789', 'passw0rd12']);

/** Rules for passwords: 10 to 128 characters, not containing the username, not a well-known password. */
export function passwordProblem(password: string, name: string): string | null {
  if (password.length < MIN_PASSWORD) return `Passwords need at least ${MIN_PASSWORD} characters. A few random words works well.`;
  if (password.length > MAX_PASSWORD) return `Passwords can be at most ${MAX_PASSWORD} characters.`;
  const p = password.toLowerCase();
  if (name && p.includes(name)) return 'The password can’t contain the username.';
  if (COMMON.has(p) || /^(.)\1+$/.test(p) || /^(0123456789|1234567890)+$/.test(p)) return 'That password is too easy to guess.';
  return null;
}

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));

export async function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 }, key, 256);
  return { salt: hex(salt), hash: hex(bits) };
}

export async function checkPassword(password: string, rec: UserRec) {
  const { hash } = await hashPassword(password, rec.salt);
  let d = hash.length ^ rec.hash.length;
  for (let i = 0; i < Math.min(hash.length, rec.hash.length); i++) d |= hash.charCodeAt(i) ^ rec.hash.charCodeAt(i);
  return d === 0;
}

/** Used for unknown names, so the response time doesn't say which names exist. */
export const DUMMY: UserRec = { name: '', salt: '00'.repeat(16), hash: '00'.repeat(32) };

async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

/** Compares two strings without leaking where they differ (both are hashed first so lengths match). */
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([hmac('cmp', a), hmac('cmp', b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

const version = (rec: UserRec) => rec.hash.slice(0, 16);

export async function makeCookie(secret: string, rec: UserRec, now = Date.now()) {
  const exp = now + SESSION_DAYS * 86_400_000;
  const sig = await hmac(secret, `${rec.name}|${exp}|${version(rec)}`);
  return `${COOKIE}=${encodeURIComponent(rec.name)}.${exp}.${sig}; Path=/; Max-Age=${SESSION_DAYS * 86_400}; HttpOnly; Secure; SameSite=Lax`;
}

export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** The signed-in user's name, or null. `find` looks the name up in the database. */
export async function cookieUser(request: Request, secret: string, find: (name: string) => Promise<UserRec | null>, now = Date.now()) {
  const raw = (request.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [encName, exp, sig] = parts;
  let name: string;
  try { name = decodeURIComponent(encName); } catch { return null; }
  if (!NAME_RE.test(name) || !(Number(exp) > now)) return null;
  const rec = await find(name);
  if (!rec) return null;
  return (await same(sig, await hmac(secret, `${name}|${exp}|${version(rec)}`))) ? rec : null;
}

// Sign-in limits. A whole class can share one address (school wifi), so the per-address limits are loose and
// the per-username ones are tight: Cloudflare rate-limit bindings (LOGIN_LIMIT, 5 a minute per username;
// IP_AUTH_LIMIT, 60 a minute per address) plus an in-memory backstop of 10 wrong tries per username and
// 50 per address in 15 minutes.
const tries = new Map<string, { n: number; since: number }>();
export const _resetTries = () => tries.clear();
export const ipOf = (request: Request) => request.headers.get('cf-connecting-ip') ?? 'unknown';
const keys = (request: Request, name: string) => [`ip:${ipOf(request)}`, `user:${name}`];
const WRONG_PER_IP = 50;
const WRONG_PER_USER = 10;

export async function allowed(request: Request, userLimit: RateLimit | undefined, name: string, ipLimit?: RateLimit) {
  for (const k of keys(request, name)) {
    const limit = k.startsWith('ip:') ? ipLimit ?? userLimit : userLimit;
    if (limit && !(await limit.limit({ key: k })).success) return false;
    const t = tries.get(k);
    if (t && Date.now() - t.since > 15 * 60_000) tries.delete(k);
    if ((tries.get(k)?.n ?? 0) >= (k.startsWith('ip:') ? WRONG_PER_IP : WRONG_PER_USER)) return false;
  }
  return true;
}

/** New accounts per address: the binding (if set) plus at most 40 an hour from one address in this Worker instance. */
const signups = new Map<string, { n: number; since: number }>();
export const _resetSignups = () => signups.clear();
export async function signupAllowed(request: Request, ipLimit: RateLimit | undefined) {
  const ip = ipOf(request);
  if (ipLimit && !(await ipLimit.limit({ key: `signup:${ip}` })).success) return false;
  const t = signups.get(ip);
  if (t && Date.now() - t.since > 60 * 60_000) signups.delete(ip);
  const cur = signups.get(ip) ?? { n: 0, since: Date.now() };
  if (cur.n >= 40) return false;
  cur.n++; signups.set(ip, cur);
  return true;
}

/** A stable, one-way code for an account, so its answer reports can be counted once without storing its name. */
export async function voterId(secret: string, name: string) {
  return (await hmac(secret, `report-voter|${name}`)).slice(0, 32);
}

export function failed(request: Request, name: string) {
  for (const k of keys(request, name)) {
    const t = tries.get(k) ?? { n: 0, since: Date.now() };
    t.n++;
    tries.set(k, t);
  }
}

/** Anything that changes data must come from a page on this site. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return origin === null ? request.headers.get('sec-fetch-site') !== 'cross-site' : origin === new URL(request.url).origin;
}
