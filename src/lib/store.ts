// Progress lives on the device only (localStorage). Export and import in Settings are the backup.
import type { Card } from './srs';
import { dayKey, logAnswer, type DayLog } from './progress';

export type Show = 'both' | 'arabizi' | 'ar';
export type Settings = { show: Show; fade: boolean; target: number; hideInstall: boolean; heron: boolean; phoneKeyboard: boolean };
export type State = {
  v: 1;
  settings: Settings;
  cards: Record<string, Card>;
  lessons: Record<string, { done: number; firstTry: number; total: number; tested?: boolean }>;
  /** Checkpoint results per unit. passed is the time of the first pass, 0 if not passed yet. */
  units: Record<string, { passed: number; best: number; total: number; tries: number }>;
  /** Answers per day: drives the daily target, the streak and the week chart. */
  days: DayLog;
  lastBackup: number;
  /** When the settings last changed, so the newer settings win when two devices are merged. */
  settingsAt?: number;
  /** Kept only so old backups load; the streak is now worked out from days. */
  streak: { last: string; days: number };
};

const KEY = 'istikan:v1';
const fresh = (): State => ({ v: 1, settings: { show: 'both', fade: false, target: 20, hideInstall: false, heron: true, phoneKeyboard: false }, cards: {}, lessons: {}, units: {}, days: {}, lastBackup: 0, streak: { last: '', days: 0 } });

export function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) {
      const out: State = { ...fresh(), ...s, settings: { ...fresh().settings, ...s.settings } };
      // Before the day log existed only a streak was kept: turn it into days so it isn't lost.
      if (!Object.keys(out.days).length && out.streak.last && out.streak.days > 0) {
        const last = new Date(out.streak.last + 'T12:00:00');
        for (let i = 0; i < out.streak.days; i++) { const d = new Date(last); d.setDate(d.getDate() - i); out.days[dayKey(d)] = { n: 1, right: 1 }; }
      }
      return out;
    }
  } catch { /* corrupt or blocked storage: start fresh */ }
  return fresh();
}

let afterSave: (() => void) | null = null;
/** Called after every local save (the account sync uses it to send changes up). */
export const onSave = (fn: () => void) => { afterSave = fn; };

/** Saves on this device. `fromSync` is for a state that came back from the account: no settings timestamp, no re-send. */
export function save(s: State, fromSync = false) {
  try {
    if (!fromSync) {
      const prev = localStorage.getItem(KEY);
      if (prev && JSON.stringify(JSON.parse(prev).settings) !== JSON.stringify(s.settings)) s.settingsAt = Date.now();
    }
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* storage full or private mode */ }
  if (!fromSync) afterSave?.();
}

export function update(fn: (s: State) => void): State {
  const s = load();
  fn(s);
  save(s);
  return s;
}

export function reset() { localStorage.removeItem(KEY); }

/** Counts one answer towards today's target and the streak. */
export function countAnswer(s: State, right: boolean) {
  logAnswer(s.days, right);
  s.streak = { last: dayKey(), days: s.streak.days };
}

/** Asks the browser not to clear storage when space runs low. Safari may still clear it after 7 days unused unless installed. */
export function askPersist() {
  try { void navigator.storage?.persist?.(); } catch { /* not supported */ }
}

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function applySettings(s = load()) {
  document.documentElement.dataset.show = s.settings.show;
}
