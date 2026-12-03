import { describe, it, expect } from 'vitest';
import { review, isDue, INTERVALS, dueIds, type Card } from '../src/lib/srs';

const DAY = 86_400_000;
const t0 = Date.UTC(2026, 11, 3, 9);

describe('spaced review (Leitner boxes)', () => {
  it('a new card answered right goes to box 1, due in 1 day', () => {
    const c = review(undefined, true, t0);
    expect(c.box).toBe(1);
    expect(c.due).toBe(t0 + INTERVALS[1] * DAY);
  });
  it('right answers climb 1, 2, 4, 8, 16, 32 days and stop at the top box', () => {
    let c: Card | undefined;
    const days: number[] = [];
    let now = t0;
    for (let i = 0; i < 8; i++) { c = review(c, true, now); days.push((c.due - now) / DAY); now = c.due; }
    expect(days).toEqual([1, 2, 4, 8, 16, 32, 32, 32]);
  });
  it('a wrong answer sends the card back to box 0, due again today', () => {
    let c = review(review(review(undefined, true, t0), true, t0), true, t0);
    c = review(c, false, t0);
    expect(c.box).toBe(0);
    expect(isDue(c, t0)).toBe(true);
    expect(c.lapses).toBe(1);
  });
  it('keeps a history of answers so a better model can replace this later', () => {
    const c = review(review(undefined, true, t0), false, t0 + DAY);
    expect(c.history).toEqual([[t0, 1], [t0 + DAY, 0]]);
  });
  it('lists due cards, most overdue first', () => {
    const cards = { a: { ...review(undefined, true, t0) }, b: review(undefined, false, t0), c: review(undefined, true, t0 - 5 * DAY) };
    expect(dueIds(cards, t0 + DAY)).toEqual(['c', 'b', 'a']);
    expect(dueIds(cards, t0)).toEqual(['c', 'b']);
  });
});
