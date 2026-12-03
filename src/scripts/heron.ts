// The heron, as a small state machine (ideas from oneko.js, Duolingo's Rive characters and cursor pets):
// - it reacts before it moves (alert, then walks; flies if the trip is long; settles when it lands)
// - it never freezes: it breathes, blinks at random, watches the pointer, and picks a different idle
//   action every few seconds (look around, stand on one leg, fish, preen, stretch)
// - it falls asleep on one leg after 30 s and stretches when woken
// - right answer: hop and flap; wrong answer: head down, then shakes it off; daily target: celebrates
// - tap it and it ruffles its feathers with a couple of hearts
// - it carries on from page to page (position kept for the browser session)
// It never makes you feel guilty: no sulking about missed days.
import { load } from '../lib/store';
import { dayKey } from '../lib/progress';

const KEY = 'istikan:heron';
const WALK_SPEED = 150; // px per second
const FLY_SPEED = 420;
const FLY_OVER = 0.45; // trips longer than this share of the window are flown
const SLEEP_AFTER = 30_000;

type Saved = { x: number; to?: number; left: boolean };
const read = (): Saved | null => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (s: Saved) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function startHeron() {
  const root = document.querySelector<HTMLElement>('[data-heron]');
  if (!root || !load().settings.heron) return;
  root.hidden = false;
  const move = root.querySelector<HTMLElement>('[data-heron-move]')!;
  const fly = root.querySelector<HTMLElement>('[data-heron-fly]')!;
  const look = root.querySelector<SVGGElement>('.heron__look')!;
  const bird = root.querySelector<SVGGElement>('.heron__bird')!;
  const corner = root.classList.contains('heron--corner');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const has = (c: string) => root.classList.contains(c);

  // ---------- short actions ----------
  const timers = new Map<string, number>();
  const ACTIONS = ['is-alert', 'is-settle', 'is-look', 'is-fish', 'is-preen', 'is-stretch', 'is-happy', 'is-petted', 'is-celebrating', 'is-waking', 'is-sad'];
  const act = (cls: string, ms: number, then?: () => void) => {
    root.classList.remove(cls);
    void root.offsetWidth; // restart its animation
    root.classList.add(cls);
    clearTimeout(timers.get(cls));
    timers.set(cls, window.setTimeout(() => { root.classList.remove(cls); then?.(); }, ms));
  };
  const busy = () => ACTIONS.some(has) || has('is-walking') || has('is-flying');

  // ---------- blinking, at random ----------
  const blink = () => {
    if (!has('is-asleep')) { root.classList.add('is-blink'); window.setTimeout(() => root.classList.remove('is-blink'), 150); }
    window.setTimeout(blink, rand(2200, 6000));
  };
  window.setTimeout(blink, rand(1000, 3000));

  // ---------- idle life ----------
  let idleT = 0, sleepT = 0;
  const IDLE: [string, number, number][] = [ // class, weight, duration
    ['is-look', 3, 2600], ['is-one-leg', 2, 0], ['is-fish', 2, 2400], ['is-preen', 2, 3600], ['is-stretch', 1, 1800],
  ];
  const idleAction = () => {
    if (busy() || has('is-asleep')) return scheduleIdle();
    const total = IDLE.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * total;
    const [cls, , ms] = IDLE.find(([, w]) => (r -= w) < 0) ?? IDLE[0];
    if (cls === 'is-one-leg') root.classList.toggle('is-one-leg'); // a resting pose: stays until it moves
    else act(cls, ms);
    scheduleIdle();
  };
  const scheduleIdle = () => { clearTimeout(idleT); idleT = window.setTimeout(idleAction, rand(4000, 9000)); };
  const fallAsleep = () => { if (busy()) { sleepT = window.setTimeout(fallAsleep, 3000); return; } root.classList.add('is-asleep'); };
  const wake = () => {
    if (has('is-asleep')) { root.classList.remove('is-asleep'); act('is-waking', 1800); }
    clearTimeout(sleepT);
    sleepT = window.setTimeout(fallAsleep, SLEEP_AFTER);
    scheduleIdle();
  };

  // ---------- reactions ----------
  document.addEventListener('istikan:answer', (e) => {
    wake();
    root.classList.remove('is-one-leg');
    if ((e as CustomEvent<{ right: boolean }>).detail.right) act('is-happy', 600);
    else act('is-sad', 2200); // head down, then shakes it off
  });
  const celebrate = () => {
    try { localStorage.setItem(`${KEY}-day`, dayKey()); } catch { /* ignore */ }
    window.setTimeout(() => act('is-celebrating', 1700), 700);
  };
  document.addEventListener('istikan:target', () => { wake(); celebrate(); });
  const s0 = load();
  let celebrated = '';
  try { celebrated = localStorage.getItem(`${KEY}-day`) || ''; } catch { /* ignore */ }
  if ((s0.days[dayKey()]?.n ?? 0) >= s0.settings.target && celebrated !== dayKey()) celebrate();

  // Tap the heron: it ruffles its feathers.
  bird.addEventListener('pointerdown', (e) => { e.stopPropagation(); wake(); root.classList.remove('is-one-leg'); act('is-petted', 1100); });

  // Watch the pointer: tilt the head towards it, and turn round if it's behind.
  let lookRaf = 0;
  const watch = (px: number, py: number) => {
    if (lookRaf) return;
    lookRaf = requestAnimationFrame(() => {
      lookRaf = 0;
      if (has('is-asleep') || has('is-flying')) return;
      const r = root.getBoundingClientRect();
      const hx = r.left + r.width * 0.7, hy = r.top + r.height * 0.15;
      const dx = Math.abs(px - hx) || 1, dy = py - hy;
      const deg = Math.max(-18, Math.min(22, (Math.atan(dy / dx) * 180) / Math.PI * 0.45));
      look.style.setProperty('--look', `${deg}deg`);
      if (!busy() && !corner && Math.abs(px - (r.left + r.width / 2)) > r.width * 1.5) root.classList.toggle('is-left', px < r.left);
    });
  };
  document.addEventListener('pointermove', (e) => watch(e.clientX, e.clientY), { passive: true });

  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, wake, { passive: true }));
  wake();

  if (corner) return; // in lessons it stays in its corner

  // ---------- getting about ----------
  const width = () => root.offsetWidth || 54;
  const maxX = () => Math.max(0, window.innerWidth - width() - 8);
  const clamp = (x: number) => Math.min(maxX(), Math.max(8, x));
  let x = 0;
  let trip: Animation | null = null, arc: Animation | null = null;
  let heading: number | undefined;
  const place = (px: number) => { x = px; move.style.transform = `translateX(${px}px)`; };
  const currentX = () => { const t = getComputedStyle(move).transform; return t && t !== 'none' ? new DOMMatrixReadOnly(t).m41 : x; };
  const save = (to?: number) => write({ x: x / window.innerWidth, to: to === undefined ? undefined : to / window.innerWidth, left: has('is-left') });
  const stop = () => {
    if (trip) { x = currentX(); trip.cancel(); trip = null; place(x); }
    arc?.cancel(); arc = null;
    root.classList.remove('is-walking', 'is-flying');
    heading = undefined;
  };
  let alertT = 0;

  const go = (target: number, opts: { alert?: boolean } = {}) => {
    const to = clamp(target);
    clearTimeout(alertT);
    stop();
    if (Math.abs(to - x) < 6) return;
    root.classList.remove('is-one-leg');
    root.classList.toggle('is-left', to < x);
    heading = to;
    save(to);
    const start = () => {
      const dist = Math.abs(to - x);
      const flying = !still && dist > window.innerWidth * FLY_OVER;
      const ms = still ? 0 : (dist / (flying ? FLY_SPEED : WALK_SPEED)) * 1000;
      root.classList.add(flying ? 'is-flying' : 'is-walking');
      trip = move.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing: flying ? 'ease-in-out' : 'linear', fill: 'forwards' });
      if (flying) {
        const h = Math.min(140, dist * 0.22);
        arc = fly.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-h}px)` }, { transform: 'translateY(0)' }], { duration: ms, easing: 'ease-in-out' });
      }
      trip.onfinish = () => {
        place(to); trip?.cancel(); trip = null; arc = null; heading = undefined;
        root.classList.remove('is-walking', 'is-flying');
        act('is-settle', 450);
        // At an edge, turn back to face the page.
        if (to >= maxX() - 2) root.classList.add('is-left');
        else if (to <= 10) root.classList.remove('is-left');
        save();
      };
    };
    // React first (like oneko's start), unless it's already on the move.
    if (opts.alert && !still) { act('is-alert', 380); alertT = window.setTimeout(start, 280); }
    else start();
  };

  // Start where it was on the last page; on the first page of a visit, fly in from the left.
  const saved = read();
  if (saved) {
    root.classList.toggle('is-left', saved.left);
    place(clamp(saved.x * window.innerWidth));
    if (saved.to !== undefined) go(saved.to * window.innerWidth);
  } else {
    place(-width());
    go(window.innerWidth * 0.12);
  }

  // Go to where you tap (never blocks the tap).
  document.addEventListener('pointerdown', (e) => go(e.clientX - width() / 2, { alert: !has('is-walking') && !has('is-flying') }), { passive: true });

  // Step along with scrolling: down walks right, up walks left.
  let lastY = window.scrollY, stopT = 0;
  window.addEventListener('scroll', () => {
    const dy = window.scrollY - lastY;
    lastY = window.scrollY;
    if (!dy || has('is-flying')) return;
    wake();
    if (trip) stop();
    const nx = clamp(x + dy * 0.3);
    if (nx !== x) { root.classList.toggle('is-left', nx < x); place(nx); root.classList.remove('is-one-leg'); }
    if (!still) root.classList.add('is-walking');
    clearTimeout(stopT);
    stopT = window.setTimeout(() => { root.classList.remove('is-walking'); save(); }, 220);
  }, { passive: true });

  window.addEventListener('resize', () => place(clamp(x)));
  // Leaving mid-trip: remember where it got to and where it was going, so the next page carries on.
  window.addEventListener('pagehide', () => { const going = heading; if (trip) x = currentX(); save(going); });
}
