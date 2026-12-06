import { describe, it, expect } from 'vitest';
import { markKnown, markUnitKnown, KNOWN_BOX } from '../src/lib/known';
import { applyCheckpoint } from '../src/lib/checkpoint';
import { merge } from '../src/lib/merge';
import type { State } from '../src/lib/store';

const fresh = (): State => ({
  v: 1, settings: { show: 'both', fade: false, target: 20, hideInstall: false, heron: true, phoneKeyboard: false },
  cards: {}, lessons: {}, units: {}, days: {}, lastBackup: 0, streak: { last: '', days: 0 },
});
const lessons = [{ id: 'l1', teaches: ['a', 'b'] }, { id: 'l2', teaches: ['c'] }, { id: 'l3', teaches: [] }];

describe('known phrases', () => {
  it('gives each phrase a box 4 card due in 8 days, and leaves existing cards alone', () => {
    const s = fresh();
    s.cards.a = { box: 1, due: 5, lapses: 0, history: [[1, 1], [2, 1]] };
    expect(markKnown(s, ['a', 'b'], lessons, 1000)).toBe(1);
    expect(s.cards.a.history.length).toBe(2);
    expect(s.cards.b.box).toBe(KNOWN_BOX);
    expect(s.cards.b.due).toBe(1000 + 8 * 86_400_000);
  });
  it('tests out a lesson only when all its phrases are known', () => {
    const s = fresh();
    markKnown(s, ['a'], lessons, 1);
    expect(s.lessons.l1).toBeUndefined();
    markKnown(s, ['b', 'c'], lessons, 2);
    expect(s.lessons.l1.tested).toBe(true);
    expect(s.lessons.l2.tested).toBe(true);
    expect(s.lessons.l3).toBeUndefined();
  });
  it('marks a whole unit: every lesson, every phrase, the unit passed as 0 of 0', () => {
    const s = fresh();
    markUnitKnown(s, 'u1', lessons, [{ id: 'a' }, { id: 'b' }, { id: 'c' }], 5);
    expect(Object.keys(s.lessons).sort()).toEqual(['l1', 'l2', 'l3']);
    expect(s.units.u1).toEqual({ passed: 5, best: 0, total: 0, tries: 0 });
  });
  it('a real checkpoint score beats a marked-known unit when merged', () => {
    const a = fresh(); markUnitKnown(a, 'u1', lessons, [{ id: 'a' }], 100);
    const b = fresh(); b.units.u1 = { passed: 200, best: 11, total: 12, tries: 1 };
    const m = merge(a, b);
    expect(m.units.u1).toEqual({ passed: 100, best: 11, total: 12, tries: 1 });
  });
  it('does not disturb a later checkpoint pass', () => {
    const s = fresh(); markUnitKnown(s, 'u1', lessons, [{ id: 'a' }], 100);
    applyCheckpoint(s, 'u1', lessons as never, [{ id: 'a' }] as never, new Map([['a', true]]), 11, 12, 200);
    expect(s.units.u1.passed).toBe(100);
    expect(s.units.u1.best).toBe(11);
  });
});
