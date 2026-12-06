// "I already know this": skip phrases or whole units without taking the lessons.
// A known phrase gets a review card in box 4 (back in 8 days) so it is still checked, not just trusted.
// A wrong answer in review sends it back to box 1 like any other card.
import type { Lesson } from './types';
import type { State } from './store';
import type { Card } from './srs';
import { INTERVALS } from './srs';

type L = Pick<Lesson, 'id' | 'teaches'>;
const DAY = 86_400_000;
export const KNOWN_BOX = 4;

export const knownCard = (now: number): Card => ({ box: KNOWN_BOX, due: now + INTERVALS[KNOWN_BOX] * DAY, lapses: 0, history: [[now, 1]] });

const tested = (s: State, l: L, now: number) => { if (!s.lessons[l.id]) s.lessons[l.id] = { done: now, firstTry: 0, total: 0, tested: true }; };

/** Gives each phrase without a card a known card. A lesson whose phrases are all known counts as tested out. Returns how many cards were added. */
export function markKnown(s: State, ids: string[], lessons: L[], now = Date.now()): number {
  let added = 0;
  for (const id of ids) if (!s.cards[id]) { s.cards[id] = knownCard(now); added++; }
  for (const l of lessons) if (l.teaches.length && l.teaches.every((id) => s.cards[id])) tested(s, l, now);
  return added;
}

/** Marks every phrase and lesson of a unit as known and the unit as passed (0 of 0 means "marked known", not tested). */
export function markUnitKnown(s: State, unitId: string, lessons: L[], phrases: { id: string }[], now = Date.now()): number {
  const added = markKnown(s, phrases.map((p) => p.id), lessons, now);
  for (const l of lessons) tested(s, l, now);
  const prev = s.units[unitId] ?? { passed: 0, best: 0, total: 0, tries: 0 };
  s.units[unitId] = { ...prev, passed: prev.passed || now };
  return added;
}
