// "My answer was right" reports. Anonymous: phrase id, what was typed and which script. Kept on the device until
// the server has them, so reports made offline go up later. Yasin reads them with `npm run reports` and adds good
// spellings to the phrase's arabiziAlt (or fixes the phrase).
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
  sending = true;
  try {
    const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reports: pending }), keepalive: true });
    if (res.ok || res.status === 400) write(read().slice(pending.length)); // 400: the server will never take them, drop them
  } catch { /* offline: try again later */ } finally { sending = false; }
}

export function sendReport(r: Report) {
  write([...read(), { phrase: r.phrase, answer: r.answer.slice(0, 120), kind: r.kind }]);
  void flushReports();
}
