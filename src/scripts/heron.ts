// The heron, as a small state machine (ideas from oneko.js, Duolingo's Rive characters and cursor pets):
// - it perches where it never covers anything: the empty stretch of the header, or the lesson progress bar
// - it only hops (short arcs) or flies (longer trips); it reacts first ("!") and settles when it lands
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
  const onBar = root.dataset.perch === 'bar';
  const perch = root.parentElement!; // the header bar, or the lesson's progress row
  perch.classList.add('has-heron');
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
  const busy = () => ACTIONS.some(has) || has('is-hopping') || has('is-flying');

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
    else if (cls === 'hop') document.dispatchEvent(new CustomEvent('heron:idle-hop'));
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
      if (!busy() && Math.abs(px - (r.left + r.width / 2)) > r.width * 1.5) root.classList.toggle('is-left', px < r.left);
    });
  };
  document.addEventListener('pointermove', (e) => watch(e.clientX, e.clientY), { passive: true });

  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, wake, { passive: true }));
  wake();

  // ---------- where it may stand ----------
  // Header: from just after the logo to just before whatever comes next (streak or nav).
  // Lesson: along the progress bar. Positions are in the perch's own coordinates (left edge of the heron).
  const width = () => root.offsetWidth || 38;
  const range = (): [number, number] => {
    const pr = perch.getBoundingClientRect();
    if (onBar) {
      const bar = perch.querySelector<HTMLElement>('.progress')!.getBoundingClientRect();
      return [bar.left - pr.left - width() * 0.3, bar.right - pr.left - width() * 0.7];
    }
    const logo = perch.querySelector<HTMLElement>('.logo')!.getBoundingClientRect();
    const next = [...perch.children].filter((el) => el !== root && el !== perch.querySelector('.logo') && (el as HTMLElement).offsetParent !== null)
      .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.left > logo.right).sort((a, b) => a.left - b.left)[0];
    const lo = logo.right - pr.left + 12;
    const hi = (next ? next.left : pr.right) - pr.left - width() - 12;
    return [lo, Math.max(lo, hi)];
  };
  const clamp = (v: number) => { const [lo, hi] = range(); return Math.min(hi, Math.max(lo, v)); };
  const frac = (v: number) => { const [lo, hi] = range(); return hi > lo ? (v - lo) / (hi - lo) : 0; };
  const fromFrac = (f: number) => { const [lo, hi] = range(); return lo + (hi - lo) * f; };
  // In lessons, stand on the bar itself.
  if (onBar) {
    const bar = perch.querySelector<HTMLElement>('.progress')!;
    const setFeet = () => { root.style.bottom = `${perch.clientHeight - bar.offsetTop - bar.offsetHeight / 2}px`; };
    setFeet(); window.addEventListener('resize', setFeet);
  }

  let x = 0;
  let trip: Animation | null = null;
  let heading: number | undefined;
  const place = (v: number) => { x = v; move.style.transform = `translateX(${v}px)`; };
  const currentX = () => { const t = getComputedStyle(move).transform; return t && t !== 'none' ? new DOMMatrixReadOnly(t).m41 : x; };
  const save = (to?: number) => { if (!onBar) write({ x: frac(x), to: to === undefined ? undefined : frac(to), left: has('is-left') }); };
  const halt = () => {
    if (trip) { x = currentX(); trip.cancel(); trip = null; place(x); }
    fly.getAnimations().forEach((a) => a.cancel());
    root.classList.remove('is-hopping', 'is-flying');
    heading = undefined;
  };

  // A trip is a run of small hops, or one flight if it's long. Each hop is a short arc.
  const HOP = 26; // px per hop
  const go = (target: number, opts: { alert?: boolean } = {}) => {
    const to = clamp(target);
    clearTimeout(alertT);
    halt();
    if (Math.abs(to - x) < 6) return;
    root.classList.remove('is-one-leg', 'is-asleep');
    root.classList.toggle('is-left', to < x);
    heading = to;
    save(to);
    const [lo, hi] = range();
    const dist = Math.abs(to - x);
    const flying = !still && dist > Math.max(140, (hi - lo) * 0.5);
    const start = () => {
      if (still) { place(to); heading = undefined; save(); return; }
      const from = x;
      if (flying) {
        const ms = Math.max(500, (dist / 380) * 1000);
        root.classList.add('is-flying');
        trip = move.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
        fly.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-Math.min(onBar ? 20 : 26, dist * 0.2)}px)` }, { transform: 'translateY(0)' }], { duration: ms, easing: 'ease-in-out' });
      } else {
        const hops = Math.max(1, Math.round(dist / HOP));
        const ms = hops * 300;
        root.classList.add('is-hopping');
        // Each hop: forward in steps, up and down in an arc.
        const xs: Keyframe[] = [], ys: Keyframe[] = [];
        for (let i = 0; i <= hops; i++) xs.push({ transform: `translateX(${from + ((to - from) * i) / hops}px)`, offset: i / hops, easing: 'ease-in-out' });
        for (let i = 0; i < hops; i++) {
          ys.push({ transform: 'translateY(0)', offset: i / hops, easing: 'ease-out' });
          ys.push({ transform: 'translateY(-9px)', offset: (i + 0.45) / hops, easing: 'ease-in' });
        }
        ys.push({ transform: 'translateY(0)', offset: 1 });
        trip = move.animate(xs, { duration: ms, fill: 'forwards' });
        fly.animate(ys, { duration: ms });
      }
      trip.onfinish = () => {
        place(to); trip?.cancel(); trip = null; heading = undefined;
        root.classList.remove('is-hopping', 'is-flying');
        act('is-settle', 450);
        save();
      };
    };
    if (opts.alert && !still) { act('is-alert', 380); alertT = window.setTimeout(start, 260); }
    else start();
  };
  let alertT = 0;

  if (onBar) {
    // Lessons: hop along the bar to keep up with progress.
    const fill = perch.querySelector<HTMLElement>('.progress span')!;
    const follow = () => {
      const m = getComputedStyle(fill).transform;
      const f = m && m !== 'none' ? new DOMMatrixReadOnly(m).a : 0;
      go(fromFrac(f));
    };
    place(fromFrac(0));
    new MutationObserver(follow).observe(fill, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('resize', () => place(clamp(x)));
    return;
  }

  // Pages only: now and then, a little hop somewhere else on its perch, so it doesn't stand frozen.
  IDLE.push(['hop', 2, 0]);
  const idleHop = () => { const [lo, hi] = range(); go(lo + Math.random() * (hi - lo)); };
  document.addEventListener('heron:idle-hop', idleHop);

  // Pages: start where it was on the last page; on the first page of a visit, fly in.
  const saved = read();
  if (saved) {
    root.classList.toggle('is-left', saved.left);
    place(fromFrac(saved.x));
    if (saved.to !== undefined) go(fromFrac(saved.to));
  } else {
    const [lo] = range();
    place(lo);
    go(fromFrac(0.5));
  }

  // Hop towards where you tap, along its perch (never blocks the tap).
  document.addEventListener('pointerdown', (e) => {
    const pr = perch.getBoundingClientRect();
    go(e.clientX - pr.left - width() / 2, { alert: !has('is-hopping') && !has('is-flying') });
  }, { passive: true });

  window.addEventListener('resize', () => place(clamp(x)));
  // Leaving mid-trip: remember where it got to and where it was going.
  window.addEventListener('pagehide', () => { const going = heading; if (trip) x = currentX(); save(going); });
}
