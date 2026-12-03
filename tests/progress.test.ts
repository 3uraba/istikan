import { describe, it, expect } from 'vitest';
import { streak, week, logAnswer, dayKey, type DayLog } from '../src/lib/progress';

const today = new Date(2026, 11, 10, 12); // Thu 10 Dec 2026, local time
const ago = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - n); return dayKey(d); };
const logOf = (...daysAgo: number[]) => Object.fromEntries(daysAgo.map((n) => [ago(n), { n: 5, right: 4 }])) as DayLog;

describe('streak', () => {
  it('is 0 with no activity', () => expect(streak({}, today).days).toBe(0));
  it('counts consecutive days including today', () => expect(streak(logOf(0, 1, 2), today).days).toBe(3));
  it('still stands from yesterday before today is done', () => {
    const s = streak(logOf(1, 2), today);
    expect(s.days).toBe(2);
    expect(s.today).toBe(false);
  });
  it('forgives one missed day', () => {
    const s = streak(logOf(0, 1, 3, 4), today);
    expect(s.days).toBe(4);
    expect(s.frozen).toEqual([ago(2)]);
  });
  it('does not forgive two missed days in a row', () => expect(streak(logOf(0, 3, 4), today).days).toBe(1));
  it('does not forgive two misses within 7 days', () => expect(streak(logOf(0, 2, 4, 5), today).days).toBe(2));
  it('forgives misses 7 or more days apart', () => expect(streak(logOf(0, 1, 3, 4, 5, 6, 7, 8, 10, 11), today).days).toBe(10));
  it('does not count a missed day at the start as a freeze', () => expect(streak(logOf(2, 3), today).days).toBe(0));
});

describe('week and log', () => {
  it('returns 7 days ending today and marks the target', () => {
    const log: DayLog = {};
    for (let i = 0; i < 20; i++) logAnswer(log, i % 2 === 0, today);
    const w = week(log, 20, today);
    expect(w).toHaveLength(7);
    expect(w[6]).toMatchObject({ key: dayKey(today), n: 20, right: 10, met: true, isToday: true });
    expect(w[0].n).toBe(0);
  });
});
