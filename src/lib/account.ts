// Optional account. Progress always lives on the device first (store.ts); when logged in it is also sent to the
// account after each change and on every page load, merged both ways (merge.ts), so two devices end up the same.
// Offline or logged out, nothing changes: the next sync catches up.
import { load, save, onSave } from './store';
import { merge, isState } from './merge';

const KEY = 'istikan:account';
const GUEST = 'istikan:guest';

const stored = (): { name?: string; display?: string } | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const accountName = (): string | null => stored()?.name ?? null;
/** What to call the person: their display name, or their username if they never set one. */
export const accountDisplay = (): string | null => { const a = stored(); return a?.name ? a.display || a.name : null; };
const setAccount = (name: string | null, display?: string) => { try { if (name) localStorage.setItem(KEY, JSON.stringify({ name, display: display || name })); else localStorage.removeItem(KEY); } catch { /* blocked storage */ } };

/** Someone who chose to carry on without an account (so the welcome page isn't shown again). */
export const isGuest = () => { try { return localStorage.getItem(GUEST) === '1'; } catch { return false; } };
export const chooseGuest = () => { try { localStorage.setItem(GUEST, '1'); } catch { /* blocked storage */ } };

/** Keeps whatever came back from the account, merged with anything answered here in the meantime. */
function keep(state: unknown) {
  if (!isState(state)) return;
  save(merge(load(), state), true);
  window.dispatchEvent(new CustomEvent('istikan:synced'));
}

async function post(path: string, body: unknown, keepalive = false) {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', keepalive });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: data as { name?: string; display?: string; state?: unknown; error?: string } };
}

/** Logs in or creates an account. This device's progress goes with it and is merged with the account's. */
export async function signIn(kind: 'login' | 'signup', name: string, password: string, display = '', bot: { website: string; t: number } = { website: '', t: 0 }): Promise<string | null> {
  try {
    const r = await post(`/api/${kind}`, { name, password, display, state: load(), ...(kind === 'signup' ? bot : {}) });
    if (!r.ok) return r.data.error ?? 'Something went wrong. Try again.';
    setAccount(r.data.name ?? name, r.data.display);
    keep(r.data.state);
    return null;
  } catch {
    return 'No connection. Logging in needs the internet; you can keep learning offline meanwhile.';
  }
}

/** Changes the display name (empty goes back to the username). Returns an error message, or null. */
export async function setDisplay(display: string): Promise<string | null> {
  try {
    const r = await post('/api/profile', { display });
    if (!r.ok) return r.data.error ?? 'Something went wrong. Try again.';
    setAccount(r.data.name ?? accountName(), r.data.display);
    return null;
  } catch { return 'No connection. Try again when you are online.'; }
}

/** Deletes the account and everything stored for it on the server. This device keeps its own copy of the progress. */
export async function deleteAccount(password: string): Promise<string | null> {
  try {
    const r = await post('/api/delete', { password });
    if (!r.ok) return r.data.error ?? 'Something went wrong. Try again.';
    setAccount(null);
    return null;
  } catch { return 'No connection. Deleting needs the internet.'; }
}

/** Logs out on this device. Progress stays here too, as a guest's would. */
export async function logOut() {
  setAccount(null);
  try { await post('/api/logout', {}); } catch { /* offline: the cookie runs out by itself */ }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let pending = false;

export async function sync(keepalive = false) {
  if (!accountName() || !navigator.onLine) return;
  pending = false;
  try {
    // keepalive bodies are capped at 64 KB, so only small states go that way (when the page is closing).
    const state = load();
    const r = await post('/api/sync', { state }, keepalive && JSON.stringify(state).length < 60_000);
    if (r.status === 401) setAccount(null); // signed out elsewhere, password changed, or cookie expired
    else if (r.ok) { if (r.data.name) setAccount(r.data.name, r.data.display); keep(r.data.state); }
  } catch { pending = true; }
}

/** Saves are batched: one sync 20 seconds after the last save, and straight away when the page is hidden or closed.
 *  Syncing after every answer would mean dozens of requests per lesson per learner. */
const SYNC_DELAY = 20_000;
export function startSync() {
  onSave(() => {
    if (!accountName()) return;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), SYNC_DELAY);
  });
  const flush = () => { if (pending) { clearTimeout(timer); void sync(true); } };
  addEventListener('pagehide', flush);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('online', () => void sync());
  void sync();
}
