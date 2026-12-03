// Spaced review with Leitner boxes. Right answer: up one box. Wrong: back to box 0 (due again now).
// Every answer is kept in history, so a learned model (e.g. half-life regression or FSRS) can replace this later.
export const INTERVALS = [0, 1, 2, 4, 8, 16, 32]; // days until due, per box
const DAY = 86_400_000;

export type Card = { box: number; due: number; lapses: number; history: [number, 0 | 1][] };

export function review(card: Card | undefined, right: boolean, now = Date.now()): Card {
  const prev = card ?? { box: 0, due: now, lapses: 0, history: [] };
  const box = right ? Math.min(prev.box + 1, INTERVALS.length - 1) : 0;
  return {
    box,
    due: now + INTERVALS[box] * DAY,
    lapses: prev.lapses + (right || !card ? 0 : 1),
    history: [...prev.history, [now, right ? 1 : 0]],
  };
}

export const isDue = (card: Card, now = Date.now()) => card.due <= now;

export function dueIds(cards: Record<string, Card>, now = Date.now()): string[] {
  return Object.entries(cards)
    .filter(([, c]) => isDue(c, now))
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
}
