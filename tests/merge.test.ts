import { describe, it, expect } from 'vitest';
import { merge, pickCard, isState } from '../src/lib/merge';
import type { State } from '../src/lib/store';
import type { Card } from '../src/lib/srs';

const base = (): State => ({ v: 1, settings: { show: 'both', fade: false, target: 20, hideInstall: false, heron: true, phoneKeyboard: false }, cards: {}, lessons: {}, units: {}, days: {}, lastBackup: 0, streak: { last: '', days: 0 } });
const card = (n: number, last = 100, due = 0): Card => ({ box: n, due, lapses: 0, history: Array.from({ length: n }, (_, i) => [last - n + 1 + i, 1] as [number, 1]) });

describe('pickCard', () => {
  it('keeps the card with more reviews', () => expect(pickCard(card(2), card(3)).history.length).toBe(3));
  it('on a tie keeps the one reviewed last', () => expect(pickCard(card(2, 100), card(2, 200))).toEqual(card(2, 200)));
  it('then the one due later', () => expect(pickCard(card(2, 100, 5), card(2, 100, 9)).due).toBe(9));
});

describe('merge', () => {
  it('keeps cards, lessons and days that only one side has', () => {
    const a = base(); a.cards.x = card(1); a.days['2026-12-01'] = { n: 4, right: 3 };
    const b = base(); b.cards.y = card(2); b.lessons.l1 = { done: 5, firstTry: 3, total: 4 };
    const m = merge(a, b);
    expect(Object.keys(m.cards).sort()).toEqual(['x', 'y']);
    expect(m.lessons.l1.done).toBe(5);
    expect(m.days['2026-12-01'].n).toBe(4);
  });
  it('keeps the bigger count for a day', () => {
    const a = base(); a.days.d = { n: 3, right: 3 };
    const b = base(); b.days.d = { n: 7, right: 5 };
    expect(merge(a, b).days.d).toEqual({ n: 7, right: 5 });
    expect(merge(b, a).days.d).toEqual({ n: 7, right: 5 });
  });
  it('keeps the latest lesson finish, and a real finish over a test-out', () => {
    const a = base(); a.lessons.l = { done: 10, firstTry: 2, total: 5 };
    const b = base(); b.lessons.l = { done: 20, firstTry: 5, total: 5 };
    expect(merge(a, b).lessons.l.firstTry).toBe(5);
    const t = base(); t.lessons.l = { done: 10, firstTry: 0, total: 0, tested: true };
    expect(merge(t, a).lessons.l.tested).toBeUndefined();
  });
  it('keeps the earliest checkpoint pass, best score and most tries', () => {
    const a = base(); a.units.u = { passed: 0, best: 11, total: 12, tries: 3 };
    const b = base(); b.units.u = { passed: 50, best: 10, total: 12, tries: 1 };
    expect(merge(a, b).units.u).toEqual({ passed: 50, best: 11, total: 12, tries: 3 });
  });
  it('takes the settings changed last', () => {
    const a = base(); a.settings.target = 30; a.settingsAt = 200;
    const b = base(); b.settings.target = 10; b.settingsAt = 100;
    expect(merge(a, b).settings.target).toBe(30);
    expect(merge(b, a).settings.target).toBe(30);
  });
  it('does not let a fresh device overwrite the account settings', () => {
    const acct = base(); acct.settings.show = 'ar'; acct.settingsAt = 100;
    expect(merge(base(), acct).settings.show).toBe('ar');
  });
  it('gives the same result either way round', () => {
    const a = base(); a.cards.x = card(3); a.days.d = { n: 2, right: 1 };
    const b = base(); b.cards.x = card(1); b.days.d = { n: 5, right: 5 };
    expect(merge(a, b)).toEqual(merge(b, a));
  });
});

describe('isState', () => {
  it('accepts a state', () => expect(isState(base())).toBe(true));
  it('rejects junk', () => {
    expect(isState(null)).toBe(false);
    expect(isState({ v: 1 })).toBe(false);
    expect(isState({ ...base(), cards: [] })).toBe(false);
  });
});
