import { describe, it, expect } from 'vitest';
import { pickPhrases, checkpointSteps, applyCheckpoint, QUESTIONS } from '../src/lib/checkpoint';
import { units } from '../src/lib/content';
import type { State } from '../src/lib/store';

const fresh = (): State => ({ v: 1, settings: { show: 'both', fade: false, target: 20, hideInstall: false, heron: true }, cards: {}, lessons: {}, units: {}, days: {}, lastBackup: 0, streak: { last: '', days: 0 } });
const now = Date.UTC(2026, 11, 3, 9);

describe('checkpoints', () => {
  for (const u of units) {
    it(`${u.id}: picks up to ${QUESTIONS} distinct phrases covering every lesson that teaches`, () => {
      const ids = pickPhrases(u.lessonData);
      expect(ids.length).toBe(Math.min(QUESTIONS, u.phrases.length));
      expect(new Set(ids).size).toBe(ids.length);
      for (const l of u.lessonData.filter((l) => l.teaches.length)) expect(ids.some((id) => l.teaches.includes(id))).toBe(true);
      expect(checkpointSteps(ids).filter((s) => s.type === 'type').length).toBe(Math.floor(ids.length / 3));
    });
  }

  const u = units[0];
  it('a pass marks lessons done and schedules every phrase', () => {
    const s = fresh();
    const ids = pickPhrases(u.lessonData);
    const ft = new Map(ids.map((id, i) => [id, i !== 0]));
    const r = applyCheckpoint(s, u.id, u.lessonData, u.phrases, ft, ids.length - 1, ids.length, now);
    expect(r.passed).toBe(true);
    expect(Object.keys(s.lessons)).toHaveLength(u.lessonData.length);
    expect(Object.keys(s.cards)).toHaveLength(u.phrases.length);
    expect(s.cards[ids[0]].due).toBe(now); // wrong: due today
    expect(s.cards[ids[1]].box).toBe(3);
    expect(s.units[u.id].passed).toBe(now);
  });

  it('a fail changes nothing but the attempt record', () => {
    const s = fresh();
    const r = applyCheckpoint(s, u.id, u.lessonData, u.phrases, new Map([['x', false]]), 5, 12, now);
    expect(r.passed).toBe(false);
    expect(s.cards).toEqual({});
    expect(s.lessons).toEqual({});
    expect(s.units[u.id]).toMatchObject({ passed: 0, best: 5, tries: 1 });
  });

  it('does not touch cards or lessons already started', () => {
    const s = fresh();
    const id = u.phrases[0].id;
    s.cards[id] = { box: 5, due: now + 1, lapses: 0, history: [] };
    s.lessons[u.lessonData[0].id] = { done: 1, firstTry: 3, total: 4 };
    applyCheckpoint(s, u.id, u.lessonData, u.phrases, new Map(), 12, 12, now);
    expect(s.cards[id].box).toBe(5);
    expect(s.lessons[u.lessonData[0].id].tested).toBeUndefined();
  });
});
