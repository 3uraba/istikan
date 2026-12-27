// Anonymous daily totals (events.ts), so we can tell whether newcomers finish and come back. No cookie, no id:
// the device itself works out "first time" and "next day" and sends only the event's name and the course.
// Off when the browser sends Global Privacy Control or Do Not Track, or when switched off in Settings.
import type { CountEvent } from './events';
import { getDialect } from './dialect';
import { dayKey } from './progress';

const OFF = 'istikan:nocount';
const SENT = 'istikan:counted';
type Sent = Partial<Record<CountEvent, string>>; // the day each once-only event was sent

const refused = () => (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true || navigator.doNotTrack === '1';
export const countingOff = () => { try { return localStorage.getItem(OFF) === '1'; } catch { return true; } };
export const setCounting = (on: boolean) => { try { if (on) localStorage.removeItem(OFF); else { localStorage.setItem(OFF, '1'); localStorage.removeItem(SENT); } } catch { /* blocked storage */ } };
const sent = (): Sent => { try { return JSON.parse(localStorage.getItem(SENT) || '{}'); } catch { return {}; } };

export function count(event: CountEvent, opt: { once?: boolean; dialect?: string } = {}) {
  if (refused() || countingOff() || !navigator.onLine) return;
  if (opt.once) {
    const s = sent();
    if (s[event]) return;
    try { localStorage.setItem(SENT, JSON.stringify({ ...s, [event]: dayKey() })); } catch { return; }
  }
  void fetch('/api/count', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event, dialect: opt.dialect ?? getDialect(['iraqi-baghdadi', 'saudi-najdi']) }), credentials: 'omit', keepalive: true }).catch(() => {});
}

/** True when `first` (a day key) was the day before `now`. */
export function isNextDay(first: string | undefined, now = new Date()) {
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  return first === dayKey(y);
}

/** On every page load: did this device answer its first question yesterday? */
export function countReturn() { if (isNextDay(sent()['first-answer'])) count('next-day', { once: true }); }
