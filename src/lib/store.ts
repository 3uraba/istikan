// Progress lives on the device only (localStorage). Export and import in Settings are the backup.
import type { Card } from './srs';

export type Show = 'both' | 'arabizi' | 'ar';
export type Settings = { show: Show; fade: boolean };
export type State = {
  v: 1;
  settings: Settings;
  cards: Record<string, Card>;
  lessons: Record<string, { done: number; firstTry: number; total: number }>;
  streak: { last: string; days: number };
};

const KEY = 'istikan:v1';
const fresh = (): State => ({ v: 1, settings: { show: 'both', fade: false }, cards: {}, lessons: {}, streak: { last: '', days: 0 } });

export function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) return { ...fresh(), ...s, settings: { ...fresh().settings, ...s.settings } };
  } catch { /* corrupt or blocked storage: start fresh */ }
  return fresh();
}

export function save(s: State) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or private mode */ }
}

export function update(fn: (s: State) => void): State {
  const s = load();
  fn(s);
  save(s);
  return s;
}

export function reset() { localStorage.removeItem(KEY); }

const today = (d = new Date()) => d.toLocaleDateString('en-CA');

export function markPractised(s: State) {
  const t = today();
  if (s.streak.last === t) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  s.streak = { last: t, days: s.streak.last === today(y) ? s.streak.days + 1 : 1 };
}

export function applySettings(s = load()) {
  document.documentElement.dataset.show = s.settings.show;
}
