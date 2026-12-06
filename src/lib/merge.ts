// Merges two copies of the progress state (this device and the account), so no progress is lost on either.
// Used by the browser and by the Worker (worker/index.ts), so it must stay free of browser APIs.
import type { Card } from './srs';
import type { State } from './store';

const lastAt = (c: Card) => (c.history.length ? c.history[c.history.length - 1][0] : 0);

/** The card that has seen more reviews; on a tie, the one reviewed last, then the one due later. */
export function pickCard(a: Card, b: Card): Card {
  if (a.history.length !== b.history.length) return a.history.length > b.history.length ? a : b;
  if (lastAt(a) !== lastAt(b)) return lastAt(a) > lastAt(b) ? a : b;
  return a.due >= b.due ? a : b;
}

function byKey<T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? pick(out[k], v) : v;
  return out;
}

type Lesson = State['lessons'][string];
type UnitRec = State['units'][string];

/** The lesson finished last; a real finish beats a test-out at the same time. */
const pickLesson = (a: Lesson, b: Lesson): Lesson => (a.done !== b.done ? (a.done > b.done ? a : b) : a.tested ? b : a);

/** Earliest pass, best score, most tries. */
function pickUnit(a: UnitRec, b: UnitRec): UnitRec {
  const passes = [a.passed, b.passed].filter((p) => p > 0);
  const best = a.best / (a.total || 1) >= b.best / (b.total || 1) ? a : b;
  return { passed: passes.length ? Math.min(...passes) : 0, best: best.best, total: best.total, tries: Math.max(a.tries, b.tries) };
}

/** Merge of two states. Anything only one side has is kept; where both have it, the rules above decide. */
export function merge(a: State, b: State): State {
  const newer = (b.settingsAt ?? 0) > (a.settingsAt ?? 0) ? b : a;
  return {
    ...a,
    v: 1,
    settings: { ...newer.settings },
    settingsAt: newer.settingsAt ?? 0,
    cards: byKey(a.cards, b.cards, pickCard),
    lessons: byKey(a.lessons, b.lessons, pickLesson),
    units: byKey(a.units, b.units, pickUnit),
    days: byKey(a.days, b.days, (x, y) => (x.n >= y.n ? x : y)),
    lastBackup: Math.max(a.lastBackup, b.lastBackup),
    streak: a.streak.last >= b.streak.last ? a.streak : b.streak,
  };
}

/** A state from outside (a request body, a stored row) is only trusted if it has the right shape. */
const MAX_KEYS = { cards: 5000, lessons: 2000, units: 500, days: 5000 };
/** Shape and size checks, so a hand-made request can't store a huge or odd record (the server uses this too). */
export function isState(x: unknown): x is State {
  const s = x as State;
  if (!s || typeof s !== 'object' || s.v !== 1) return false;
  if (![s.settings, s.cards, s.lessons, s.units, s.days].every((o) => !!o && typeof o === 'object' && !Array.isArray(o))) return false;
  for (const k of ['cards', 'lessons', 'units', 'days'] as const) {
    const keys = Object.keys(s[k]);
    if (keys.length > MAX_KEYS[k] || keys.some((id) => id.length > 80)) return false;
  }
  return Object.values(s.cards).every((c) => !!c && typeof c === 'object' && (!('history' in c) || (Array.isArray(c.history) && c.history.length <= 1000)));
}
