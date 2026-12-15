// Installing Istikan as an app. Chrome, Edge and Android offer a real install prompt (beforeinstallprompt, caught in
// Base.astro so it isn't missed); iPhone, iPad and Mac Safari need the user to do it from a menu, so we say how.
// Snoozing is per device (installing is too), so it lives outside the synced state.
import { isIOS, isStandalone } from './store';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global { interface Window { __bip?: BIP } }

const KEY = 'istikan:install';
const SNOOZE = 14 * 86_400_000;

export type InstallWay = 'installed' | 'prompt' | 'ios' | 'mac' | 'none';

export function installWay(): InstallWay {
  if (isStandalone() || localStorage.getItem(KEY) === 'done') return 'installed';
  if (window.__bip) return 'prompt';
  if (isIOS()) return 'ios';
  const ua = navigator.userAgent;
  if (/Macintosh/.test(ua) && /Version\/1[7-9]|Version\/[2-9]\d/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return 'mac';
  return 'none';
}

export const howTo: Record<'ios' | 'mac', string> = {
  ios: 'Tap the Share button, then Add to Home Screen.',
  mac: 'In Safari, open the File menu, then Add to Dock.',
};

/** Shows the browser's install dialog. True if the user installed. */
export async function promptInstall(): Promise<boolean> {
  const e = window.__bip;
  if (!e) return false;
  window.__bip = undefined;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') markInstalled();
  return outcome === 'accepted';
}

export const markInstalled = () => localStorage.setItem(KEY, 'done');
export const snooze = () => localStorage.setItem(KEY, String(Date.now()));
export const snoozed = () => { const v = Number(localStorage.getItem(KEY)); return v > 0 && Date.now() - v < SNOOZE; };

/** Calls back whenever the answer to installWay() may have changed. */
export function onInstallChange(cb: () => void) {
  addEventListener('istikan:installable', cb);
  addEventListener('appinstalled', () => { markInstalled(); cb(); });
}
