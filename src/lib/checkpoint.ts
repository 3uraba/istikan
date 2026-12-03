// Unit checkpoints. The same test ends a unit and lets you test out of it before starting.
// Questions are drawn from the unit's phrases, spread across its lessons.
import type { Lesson, Phrase, Step } from './types';
import type { State } from './store';
import type { Card } from './srs';
import { INTERVALS } from './srs';

export const PASS = 0.8;
export const QUESTIONS = 12;
const DAY = 86_400_000;

/** Up to 12 phrases, taken in turn from each lesson so every lesson is covered. */
export function pickPhrases(lessons: Lesson[], rnd: () => number = Math.random): string[] {
  const pools = lessons.map((l) => [...l.teaches].sort(() => rnd() - 0.5)).filter((p) => p.length);
  const out: string[] = [];
  while (out.length < QUESTIONS && pools.some((p) => p.length)) for (const p of pools) { const id = p.shift(); if (id && out.length < QUESTIONS) out.push(id); }
  return out;
}

/** Recognition both ways, then production: a third of the questions are typed in Arabizi. */
export function checkpointSteps(ids: string[]): Step[] {
  return ids.map((id, i): Step => (i % 3 === 2 ? { type: 'type', phrase: id, from: 'en', answerIn: 'arabizi' } : { type: 'choose', phrase: id, show: i % 3 === 0 ? 'ar' : 'en' }));
}

const card = (box: number, now: number, right: boolean): Card => ({ box, due: now + INTERVALS[box] * DAY, lapses: 0, history: [[now, right ? 1 : 0]] });

/**
 * Records a checkpoint. On a pass: lessons not yet done are marked done (tested out), and phrases
 * without a card get one: right ones come back in 4 days, wrong ones today, unasked ones in 2 days,
 * so nothing skipped is lost. Existing cards are left alone.
 */
export function applyCheckpoint(s: State, unitId: string, lessons: Lesson[], phrases: Phrase[], firstTry: Map<string, boolean>, right: number, total: number, now = Date.now()) {
  const passed = total > 0 && right / total >= PASS;
  const prev = s.units[unitId] ?? { passed: 0, best: 0, total, tries: 0 };
  s.units[unitId] = { passed: prev.passed || (passed ? now : 0), best: Math.max(prev.best, right), total, tries: prev.tries + 1 };
  if (!passed) return { passed, missed: [...firstTry].filter(([, ok]) => !ok).map(([id]) => id) };
  for (const l of lessons) if (!s.lessons[l.id]) s.lessons[l.id] = { done: now, firstTry: 0, total: 0, tested: true };
  for (const p of phrases) {
    if (s.cards[p.id]) continue;
    const r = firstTry.get(p.id);
    s.cards[p.id] = r === undefined ? card(2, now, true) : card(r ? 3 : 0, now, r);
  }
  return { passed, missed: [...firstTry].filter(([, ok]) => !ok).map(([id]) => id) };
}
