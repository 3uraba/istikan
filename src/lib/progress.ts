// Daily target, streak and week, worked out from a log of answers per day.
// Pure functions so they can be tested; store.ts keeps the log on the device.

export type DayLog = Record<string, { n: number; right: number }>; // 'YYYY-MM-DD' -> answers that day

export const dayKey = (d: Date = new Date()) => d.toLocaleDateString('en-CA');
const shift = (d: Date, days: number) => { const x = new Date(d); x.setDate(x.getDate() + days); return x; };
const active = (log: DayLog, d: Date) => (log[dayKey(d)]?.n ?? 0) > 0;

/**
 * Days in a row with at least one answer. Today counts if done; if not done yet, the streak
 * still stands from yesterday. One missed day is forgiven per 7 days, so a single slip
 * doesn't reset it; two misses close together do.
 */
export function streak(log: DayLog, today: Date = new Date()) {
  let d = active(log, today) ? today : shift(today, -1);
  let days = 0;
  let lastFreeze: number | null = null; // index (days back) of the last forgiven miss
  let back = 0;
  const frozen: string[] = [];
  for (;;) {
    if (active(log, d)) { days++; }
    else {
      // Forgive this miss only if there's activity before it and no other forgiven miss within 7 days.
      const before = shift(d, -1);
      if (days > 0 && active(log, before) && (lastFreeze === null || back - lastFreeze >= 7)) { lastFreeze = back; frozen.push(dayKey(d)); }
      else break;
    }
    d = shift(d, -1);
    back++;
    if (back > 3650) break;
  }
  return { days, frozen, today: active(log, today) };
}

/** The last 7 days, oldest first, for the week chart. */
export function week(log: DayLog, target: number, today: Date = new Date()) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = shift(today, i - 6);
    const e = log[dayKey(d)] ?? { n: 0, right: 0 };
    return { key: dayKey(d), label: d.toLocaleDateString('en-GB', { weekday: 'narrow' }), n: e.n, right: e.right, met: e.n >= target, isToday: i === 6 };
  });
}

export function logAnswer(log: DayLog, right: boolean, today: Date = new Date()) {
  const k = dayKey(today);
  const e = log[k] ?? { n: 0, right: 0 };
  log[k] = { n: e.n + 1, right: e.right + (right ? 1 : 0) };
}

export const TARGETS = [10, 20, 35, 50];
