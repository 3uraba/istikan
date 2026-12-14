// "My answer was right" reports, for logged-in accounts only: phrase id, what was typed and which script. Kept on
// the device until the server has them, so reports made offline go up later. The server counts each account once
// per answer. Read them with `npm run reports` and add good spellings to the phrase's arabiziAlt (or fix the phrase).
import { accountName } from './account';
export type Report = { phrase: string; answer: string; kind: 'arabizi' | 'ar' };
const KEY = 'istikan:reports';
const MAX = 50;

const read = (): Report[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (r: Report[]) => { try { if (r.length) localStorage.setItem(KEY, JSON.stringify(r.slice(-MAX))); else localStorage.removeItem(KEY); } catch { /* storage full or blocked */ } };

let sending = false;
export async function flushReports() {
  if (sending || !navigator.onLine) return;
  const pending = read();
  if (!pending.length) return;
  if (!accountName()) { write([]); return; } // logged out: reports need an account, so drop them
  sending = true;
  try {
    const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reports: pending }), keepalive: true });
    // 400: the server will never take them; 401: logged out elsewhere. Either way, drop them.
    if (res.ok || res.status === 400 || res.status === 401) write(read().slice(pending.length));
  } catch { /* offline: try again later */ } finally { sending = false; }
}

export function sendReport(r: Report) {
  if (!accountName()) return;
  write([...read(), { phrase: r.phrase, answer: r.answer.slice(0, 120), kind: r.kind }]);
  void flushReports();
}
