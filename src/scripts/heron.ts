// The heron: walks to where you tap, steps along as you scroll, preens then dozes when you stop,
// hops on a right answer, ducks on a wrong one and celebrates the daily target.
// Its position is kept for the browser session, so it carries on from page to page.
import { load, update } from '../lib/store';
import { dayKey } from '../lib/progress';

const KEY = 'istikan:heron';
const SPEED = 140; // px per second when walking
const PREEN_AFTER = 10_000;
const SLEEP_AFTER = 30_000;

type Saved = { x: number; to?: number; left: boolean }; // x and to are fractions of the window width

const read = (): Saved | null => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (s: Saved) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };

export function startHeron() {
  const root = document.querySelector<HTMLElement>('[data-heron]');
  if (!root) return;
  if (!load().settings.heron) return;
  root.hidden = false;
  const move = root.querySelector<HTMLElement>('[data-heron-move]')!;
  const corner = root.classList.contains('heron--corner');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- moods ----
  const timers = new Map<string, number>();
  const flash = (cls: string, ms: number) => {
    root.classList.remove(cls);
    void root.offsetWidth; // restart the animation
    root.classList.add(cls);
    clearTimeout(timers.get(cls));
    timers.set(cls, window.setTimeout(() => root.classList.remove(cls), ms));
  };

  let idle = 0, sleep = 0;
  const wake = () => {
    root.classList.remove('is-preening', 'is-asleep');
    clearTimeout(idle); clearTimeout(sleep);
    idle = window.setTimeout(() => root.classList.add('is-preening'), PREEN_AFTER);
    sleep = window.setTimeout(() => { root.classList.remove('is-preening'); root.classList.add('is-asleep'); }, SLEEP_AFTER);
  };

  document.addEventListener('istikan:answer', (e) => {
    wake();
    if ((e as CustomEvent<{ right: boolean }>).detail.right) flash('is-happy', 600);
    else flash('is-sad', 1000);
  });
  const celebrate = () => {
    try { localStorage.setItem(`${KEY}-day`, dayKey()); } catch { /* ignore */ }
    window.setTimeout(() => flash('is-celebrating', 1700), 700);
  };
  document.addEventListener('istikan:target', () => { wake(); celebrate(); });
  // Target already met today but not celebrated yet (for example, met on another page): celebrate on arrival.
  const s0 = load();
  let celebrated = '';
  try { celebrated = localStorage.getItem(`${KEY}-day`) || ''; } catch { /* ignore */ }
  if ((s0.days[dayKey()]?.n ?? 0) >= s0.settings.target && celebrated !== dayKey()) celebrate();

  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, wake, { passive: true }));
  wake();

  if (corner) return; // in lessons it stays put in its corner

  // ---- walking ----
  const width = () => root.offsetWidth || 54;
  const maxX = () => Math.max(0, window.innerWidth - width() - 8);
  const clamp = (x: number) => Math.min(maxX(), Math.max(8, x));
  let x = 0;
  let anim: Animation | null = null;
  let heading: number | undefined; // where it's walking to, if anywhere
  const place = (px: number) => { x = px; move.style.transform = `translateX(${px}px)`; };
  const currentX = () => {
    const t = getComputedStyle(move).transform;
    return t && t !== 'none' ? new DOMMatrixReadOnly(t).m41 : x;
  };
  const save = (to?: number) => write({ x: x / window.innerWidth, to: to === undefined ? undefined : to / window.innerWidth, left: root.classList.contains('is-left') });
  const face = (to: number) => root.classList.toggle('is-left', to < x);

  const walkTo = (target: number) => {
    const to = clamp(target);
    if (anim) { x = currentX(); anim.cancel(); anim = null; place(x); }
    if (Math.abs(to - x) < 4) return;
    face(to);
    heading = to;
    save(to);
    const ms = still ? 0 : (Math.abs(to - x) / SPEED) * 1000;
    root.classList.add('is-walking');
    anim = move.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing: 'linear', fill: 'forwards' });
    anim.onfinish = () => { place(to); anim?.cancel(); anim = null; heading = undefined; root.classList.remove('is-walking'); save(); };
  };

  // Start where it was on the last page; on the first page of a visit, walk in from the left.
  const saved = read();
  if (saved) {
    root.classList.toggle('is-left', saved.left);
    place(clamp(saved.x * window.innerWidth));
    if (saved.to !== undefined) walkTo(saved.to * window.innerWidth);
  } else {
    place(-width());
    walkTo(window.innerWidth * 0.12);
  }

  // Walk towards taps and clicks (it never blocks them).
  document.addEventListener('pointerdown', (e) => walkTo(e.clientX - width() / 2), { passive: true });

  // Step along with scrolling: down walks right, up walks left.
  let lastY = window.scrollY, stopT = 0;
  window.addEventListener('scroll', () => {
    const dy = window.scrollY - lastY;
    lastY = window.scrollY;
    if (!dy) return;
    wake();
    if (anim) { x = currentX(); anim.cancel(); anim = null; heading = undefined; }
    const nx = clamp(x + dy * 0.3);
    if (nx !== x) { face(nx); place(nx); }
    if (!still) root.classList.add('is-walking');
    clearTimeout(stopT);
    stopT = window.setTimeout(() => { root.classList.remove('is-walking'); save(); }, 220);
  }, { passive: true });

  window.addEventListener('resize', () => place(clamp(x)));
  // Leaving mid-walk: remember where it got to and where it was going, so the next page carries on.
  window.addEventListener('pagehide', () => { if (anim) x = currentX(); save(anim ? heading : undefined); });
}

/** Turns the heron on or off (Settings). */
export const setHeron = (on: boolean) => update((s) => { s.settings.heron = on; });
