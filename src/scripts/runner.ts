// Runs a lesson or a review session in the browser. Plain DOM, no framework.
import type { Phrase, Step, Form, Line } from '../lib/types';
import { checkArabic, checkArabizi, normArabic, type Mark } from '../lib/match';
import { load, update, countAnswer, type State } from '../lib/store';
import { review, isDue } from '../lib/srs';
import { streak, dayKey } from '../lib/progress';
import { sendReport, flushReports } from '../lib/report';
import { accountName } from '../lib/account';
import { count } from '../lib/count';
import { shareButton, type ShareInfo } from './share';
import { installWay, howTo, promptInstall, snoozed } from '../lib/install';

type Opts = {
  steps: Step[];
  bank: Record<string, Phrase>;
  mode: 'lesson' | 'review' | 'practice' | 'checkpoint'; // practice: nothing is scheduled; checkpoint: onFinish decides
  lessonId?: string;
  teaches?: string[];
  nextHref: string;
  nextLabel: string;
  /** A phrase to offer as a picture on the done screen. */
  share?: ShareInfo;
  /** Checkpoints: called once at the end with every phrase's first-try result; returns what the done screen says. */
  onFinish?: (r: { firstTry: Map<string, boolean>; right: number; total: number }) => { title: string; lines: string[]; nextHref: string; nextLabel: string; links?: { href: string; label: string }[] };
};

// ---------- tiny DOM helpers ----------
type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, ...kids: Child[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const words = (s: string) => s.replace(/[؟?،,.!]/g, '').trim().split(/\s+/);
const audioUrl = (p: Phrase) => (p.audio ? `/audio/${p.audio}` : '');

let state: State = load();

/** A phrase in up to three ways. Respects "show first" and the fade-Arabizi setting. */
function phraseEl(p: Phrase | Form & { en?: string; id?: string }, opt: { big?: boolean; en?: boolean; only?: 'ar' | 'arabizi'; tuck?: boolean } = {}) {
  const card = 'id' in p && p.id ? state.cards[p.id] : undefined;
  const faded = state.settings.fade && !!card && card.box >= 3;
  const tucked = state.settings.show === 'ar' || faded || !!opt.tuck;
  const wrap = h('div', { class: `ph${opt.big ? ' ph--big' : ''}` });
  if (opt.only !== 'arabizi') wrap.append(h('span', { class: 'ar', lang: 'ar', dir: 'rtl' }, p.ar));
  if (opt.only !== 'ar') {
    const az = h('span', { class: `az${opt.only === 'arabizi' ? '' : ' az--tuck'}${(faded || opt.tuck) && opt.only !== 'arabizi' ? ' az--faded' : ''}` }, p.arabizi);
    wrap.append(az);
    if (tucked && opt.only !== 'arabizi') {
      const btn = h('button', { class: 'reveal', type: 'button' }, 'Show Arabizi');
      btn.addEventListener('click', () => { az.classList.remove('az--tuck', 'az--faded'); az.style.display = 'block'; btn.remove(); });
      wrap.append(btn);
    }
  }
  if (opt.en !== false && 'en' in p && p.en) wrap.append(h('span', { class: 'en' }, p.en));
  return wrap;
}

function audioBtn(p: Phrase) {
  if (!p.audio) return null;
  const a = new Audio(audioUrl(p));
  const b = h('button', { class: 'btn btn--quiet', type: 'button' }, 'Play');
  const play = () => { a.currentTime = 0; a.play().catch(() => {}); };
  b.addEventListener('click', play);
  play(); // heard as soon as it's shown; browsers that block sound before the first tap leave the button
  // Stand-in clips are always labelled, so nobody takes a computer's accent for a Baghdadi's.
  return p.audio.startsWith('computer/') ? h('div', { class: 'stack-s' }, b, h('p', { class: 'xs muted' }, 'Computer voice')) : b;
}

const ADDR: Record<string, string> = { m: 'to a man', f: 'to a woman', pl: 'to a group' };
const SPK: Record<string, string> = { m: 'said by a man', f: 'said by a woman' };

// ---------- runner ----------
export function run(o: Opts) {
  const root = document.querySelector<HTMLElement>('[data-runner]')!;
  const stage = root.querySelector<HTMLElement>('.stage')!;
  const footer = root.querySelector<HTMLElement>('.footer')!;
  const bar = root.querySelector<HTMLElement>('.progress span')!;

  // A role-play becomes one typing step per line of yours, each showing the conversation up to it.
  const expand = (s: Step): Step[] => s.type !== 'reply' ? [s]
    : s.lines.flatMap((l, i) => l.you ? [{ type: 'type', phrase: l.phrase, from: 'en', answerIn: 'arabizi', title: s.title, context: s.lines.slice(0, i) } as Step] : []);
  const queue: Step[] = o.steps.flatMap(expand).filter((s) => s.type !== 'listen' || !!o.bank[s.phrase]?.audio);
  const retried = new Map<Step, number>();
  const firstTry = new Map<string, boolean>(); // phrase id -> right every time so far
  // Wrong options come from phrases already seen, preferring ones that share a tag (shlonak vs shlonich).
  const seen = new Set<string>(o.mode === 'review' ? Object.keys(state.cards) : Object.keys(state.cards).filter((id) => o.bank[id]));
  let done = 0;
  let scored = 0;
  let scoredRight = 0;

  /** Returns a function that turns this answer into a right one (used by "My answer was right"). */
  const record = (ids: string[], right: boolean, first: boolean) => {
    const before1 = new Map(ids.map((id) => [id, firstTry.get(id)]));
    const cardsBefore = new Map(ids.map((id) => [id, state.cards[id]]));
    const day = dayKey();
    const counted = first;
    const makeRight = () => {
      for (const [id, v] of before1) { if (v === undefined) firstTry.set(id, true); else firstTry.set(id, v); }
      if (!counted) return;
      scoredRight++;
      state = update((s) => {
        const e = s.days[day];
        if (e && e.right < e.n) e.right++;
        if (o.mode === 'review') for (const [id, prev] of cardsBefore) if (!prev || isDue(prev)) s.cards[id] = review(prev, true);
      });
      document.dispatchEvent(new CustomEvent('istikan:answer', { detail: { right: true } }));
    };
    for (const id of ids) {
      if (!firstTry.has(id)) firstTry.set(id, right);
      else if (!right) firstTry.set(id, false);
    }
    if (!first) return makeRight;
    scored++; if (right) scoredRight++;
    if (!Object.keys(state.days).length) count('first-answer', { once: true });
    const before = state.days[dayKey()]?.n ?? 0;
    state = update((s) => {
      countAnswer(s, right);
      if (o.mode === 'review') for (const id of ids) if (!s.cards[id] || isDue(s.cards[id])) s.cards[id] = review(s.cards[id], right);
    });
    // Tell the heron.
    document.dispatchEvent(new CustomEvent('istikan:answer', { detail: { right } }));
    const t = state.settings.target;
    if (before < t && (state.days[dayKey()]?.n ?? 0) >= t) document.dispatchEvent(new CustomEvent('istikan:target'));
    return makeRight;
  };

  const setProgress = () => { bar.style.transform = `scaleX(${done / (done + queue.length || 1)})`; };

  function footerContinue(label = 'Continue') {
    footer.className = 'footer';
    footer.replaceChildren(h('div', { class: 'wrap' }, (() => { const b = h('button', { class: 'btn btn--wide', type: 'button' }, label); b.addEventListener('click', next); setTimeout(() => b.focus({ preventScroll: true }), 0); return b; })()));
  }

  function footerCheck(onCheck: () => void, enabled = false) {
    footer.className = 'footer';
    const b = h('button', { class: 'btn btn--wide', type: 'button', disabled: !enabled }, 'Check');
    b.addEventListener('click', onCheck);
    footer.replaceChildren(h('div', { class: 'wrap' }, b));
    return b;
  }

  function verdict(step: Step, mark: Mark['result'], answer: Node | null, why?: string, extra?: Node) {
    const right = mark !== 'wrong';
    const first = !retried.has(step);
    if (!right) {
      const n = retried.get(step) ?? 0;
      if (n < 2) { retried.set(step, n + 1); queue.push(step); }
    }
    footer.className = `footer is-${mark}`;
    const title = mark === 'right' ? 'Right' : mark === 'near' ? 'Nearly, counted as right' : 'Not quite';
    const b = h('button', { class: 'btn btn--wide', type: 'button' }, 'Continue');
    b.addEventListener('click', next);
    footer.replaceChildren(h('div', { class: 'wrap' },
      h('p', { class: 'verdict', role: 'status' }, title),
      answer || why ? h('div', { class: 'feedback small stack' }, answer, why && h('p', { class: 'muted' }, why)) : null,
      extra,
      b));
    setTimeout(() => b.focus({ preventScroll: true }), 0);
    return first;
  }

  const answerLine = (label: string, p: Phrase) => h('div', {}, h('p', { class: 'spec' }, label), phraseEl(p));
  const whyFor = (step: { why?: string }, p: Phrase) => step.why || p.dialectNote || '';

  /** Undo the retry that a wrong verdict queued. */
  const unretry = (step: Step) => {
    const i = queue.lastIndexOf(step);
    if (i >= 0) queue.splice(i, 1);
    const n = retried.get(step) ?? 0;
    if (n <= 1) retried.delete(step); else retried.set(step, n - 1);
  };

  // ----- step renderers -----
  function teach(step: Extract<Step, { type: 'teach' }>) {
    const p = o.bank[step.phrase];
    const labels = [
      p.register !== 'neutral' && h('span', { class: 'label' }, p.register),
      p.addressee && h('span', { class: 'label' }, ADDR[p.addressee]),
      p.speaker && h('span', { class: 'label' }, SPK[p.speaker]),
      p.check && h('span', { class: 'label label--check', title: p.checkNote }, 'check with a native speaker'),
    ].filter(Boolean) as HTMLElement[];
    const forms = Object.entries(p.forms).map(([k, f]) => h('p', { class: 'small' }, h('span', { class: 'muted' }, k === 'f' ? (p.speaker ? 'Said by a woman: ' : 'To a woman: ') : k === 'pl' ? 'To a group: ' : 'To a man: '), h('span', { class: 'ar', lang: 'ar', dir: 'rtl' }, f!.ar), ` ${f!.arabizi}`));
    stage.replaceChildren(
      h('p', { class: 'prompt' }, 'New phrase'),
      h('div', { class: 'stack' },
        phraseEl(p, { big: true }),
        labels.length ? h('div', { class: 'labels' }, ...labels) : null,
        audioBtn(p),
        p.literal && h('p', { class: 'small' }, h('span', { class: 'muted' }, 'Literally: '), p.literal),
        ...forms,
        p.use && h('p', { class: 'small' }, p.use),
        p.avoid && h('p', { class: 'small' }, h('span', { class: 'muted' }, 'Avoid: '), p.avoid),
        p.dialectNote && h('p', { class: 'small note' }, p.dialectNote)));
    seen.add(p.id);
    footerContinue('Got it');
  }

  function choose(step: Extract<Step, { type: 'choose' }> | Extract<Step, { type: 'listen' }>) {
    const p = o.bank[step.phrase];
    const show = step.type === 'listen' ? 'audio' : step.show ?? 'ar';
    const others = Object.values(o.bank).filter((q) => q.id !== p.id && q.en !== p.en);
    const rank = (q: Phrase) => (seen.has(q.id) ? 0 : 2) + (q.tags.some((t) => p.tags.includes(t)) ? 0 : 1);
    const pool = shuffle(others).sort((a, b) => rank(a) - rank(b));
    const optIds = 'options' in step && step.options ? step.options : pool.slice(0, 3).map((q) => q.id);
    const options = shuffle([p, ...optIds.map((id) => o.bank[id])]);
    const prompt = show === 'en' ? 'Which is this in Arabic?' : show === 'audio' ? 'Listen. What does it mean?' : 'What does this mean?';
    const shown = show === 'en' ? h('p', { class: 'h-l' }, p.en)
      : show === 'audio' ? audioBtn(p)
      : phraseEl(p, { big: true, en: false, only: show === 'arabizi' ? 'arabizi' : undefined, tuck: show === 'ar' });
    const box = h('div', { class: 'options' });
    const btns = options.map((q) => {
      const b = h('button', { class: 'opt', type: 'button' }, show === 'en' ? phraseEl(q, { en: false }) : q.en);
      b.addEventListener('click', () => {
        btns.forEach((x) => (x.disabled = true));
        const right = q.id === p.id;
        b.classList.add(right ? 'is-right' : 'is-wrong');
        if (!right) btns[options.indexOf(p)].classList.add('is-right');
        const first = verdict(step, right ? 'right' : 'wrong', right ? null : answerLine('Answer', p), right ? '' : whyFor(step as { why?: string }, p));
        record([p.id], right, first);
      });
      box.append(b);
      return b;
    });
    stage.replaceChildren(h('p', { class: 'prompt' }, prompt), ...(shown ? [shown] : []), box);
    footer.className = 'footer';
    footer.replaceChildren(h('div', { class: 'wrap' }, h('p', { class: 'small muted' }, matchMedia('(hover: hover) and (pointer: fine)').matches ? `Click or press 1 to ${options.length}.` : 'Tap an answer.')));
  }

  function match(step: Extract<Step, { type: 'match' }>) {
    const ps = step.phrases.map((id) => o.bank[id]);
    let picked: { id: string; el: HTMLButtonElement; side: 'l' | 'r' } | null = null;
    let left = ps.length;
    const missed = new Set<string>();
    const mk = (p: Phrase, side: 'l' | 'r') => {
      const b = h('button', { class: 'opt', type: 'button', 'aria-pressed': 'false' }, side === 'l' ? phraseEl(p, { en: false }) : p.en);
      b.addEventListener('click', () => {
        if (!picked || picked.side === side) {
          if (picked) picked.el.setAttribute('aria-pressed', 'false');
          picked = { id: p.id, el: b, side };
          b.setAttribute('aria-pressed', 'true');
          return;
        }
        if (picked.id === p.id) {
          [picked.el, b].forEach((x) => { x.classList.add('is-right', 'is-gone'); x.setAttribute('aria-pressed', 'false'); });
          picked = null;
          if (--left === 0) {
            const first = verdict(step, missed.size ? 'wrong' : 'right', null, missed.size ? 'Some pairs took more than one go. They will come back.' : '');
            const ok = step.phrases.filter((id) => !missed.has(id));
            if (ok.length) record(ok, true, first && !missed.size);
            if (missed.size) record([...missed], false, first);
          }
        } else {
          missed.add(picked.id); missed.add(p.id);
          const other = picked.el;
          [other, b].forEach((x) => { x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake', 'is-wrong'); x.addEventListener('animationend', () => x.classList.remove('is-wrong', 'shake'), { once: true }); x.setAttribute('aria-pressed', 'false'); });
          picked = null;
        }
      });
      return b;
    };
    stage.replaceChildren(
      h('p', { class: 'prompt' }, 'Match the pairs'),
      h('div', { class: 'match' }, h('div', {}, ...shuffle(ps).map((p) => mk(p, 'l'))), h('div', {}, ...shuffle(ps).map((p) => mk(p, 'r')))));
    footer.className = 'footer';
    footer.replaceChildren(h('div', { class: 'wrap' }, h('p', { class: 'small muted' }, 'Tap one on each side.')));
  }

  function build(step: Extract<Step, { type: 'build' }>) {
    tileBuild(step, [o.bank[step.phrase]], step.extra ?? [], step.why);
  }

  // Longer build: distractors are words from other phrases already met, unless the lesson gives its own.
  function sentence(step: Extract<Step, { type: 'sentence' }>) {
    const ps = step.phrases.map((id) => o.bank[id]);
    const mine = new Set(ps.flatMap((p) => words(p.ar).map(normArabic)));
    const pool = shuffle(Object.values(o.bank).filter((p) => !step.phrases.includes(p.id))).sort((a, b) => Number(!seen.has(a.id)) - Number(!seen.has(b.id)))
      .flatMap((p) => { const a = words(p.ar), z = words(p.arabizi); return a.length === z.length ? a.map((ar, i) => ({ ar, arabizi: z[i] })) : []; })
      .filter((t, i, all) => !mine.has(normArabic(t.ar)) && all.findIndex((u) => normArabic(u.ar) === normArabic(t.ar)) === i);
    tileBuild(step, ps, step.extra ?? pool.slice(0, 3), step.why);
  }

  function tileBuild(step: Step, ps: Phrase[], extra: Form[], why?: string) {
    const target = ps.flatMap((p) => words(p.ar).map((ar, i) => ({ ar, arabizi: words(p.arabizi)[i] })));
    const tiles = shuffle([...target, ...extra]);
    const answer = h('div', { class: 'tiles answer', 'aria-label': 'Your answer' });
    const bank = h('div', { class: 'tiles bank' });
    const chosen: { t: Form; src: HTMLButtonElement; el: HTMLButtonElement }[] = [];
    const check = footerCheck(() => {
      const right = chosen.map((c) => normArabic(c.t.ar)).join(' ') === target.map((t) => normArabic(t.ar)).join(' ');
      [...answer.children, ...bank.children].forEach((x) => ((x as HTMLButtonElement).disabled = true));
      const shown = right ? null : ps.length === 1 ? answerLine('Answer', ps[0]) : h('div', { class: 'stack' }, h('p', { class: 'spec' }, 'Answer'), ...ps.map((p) => phraseEl(p)));
      const note = right ? '' : why || ps.map((p) => p.dialectNote).filter(Boolean).join(' ');
      const first = verdict(step, right ? 'right' : 'wrong', shown, note);
      record(ps.map((p) => p.id), right, first);
    });
    const tileEl = (t: Form) => h('button', { class: 'tile', type: 'button' }, h('span', { class: 'ar', lang: 'ar', dir: 'rtl' }, t.ar), h('span', { class: 'az' }, t.arabizi));
    for (const t of tiles) {
      const src = tileEl(t);
      src.addEventListener('click', () => {
        const el = tileEl(t);
        const item = { t, src, el };
        el.addEventListener('click', () => { chosen.splice(chosen.indexOf(item), 1); el.remove(); src.classList.remove('is-used'); check.disabled = !chosen.length; });
        chosen.push(item); answer.append(el); src.classList.add('is-used'); check.disabled = false;
      });
      bank.append(src);
    }
    stage.replaceChildren(
      h('p', { class: 'prompt' }, ps.length > 1 ? 'Build the whole thing in Arabic' : 'Build this in Arabic'),
      h('p', { class: 'h-l' }, ps.length === 1 ? ps[0].en : ps.map((p) => (/[.?!]$/.test(p.en.replace(/\s*\([^)]*\)$/, '')) ? p.en : `${p.en}.`)).join(' ')),
      ...(ps.length > 1 ? [h('p', { class: 'hint xs muted' }, `${ps.length} phrases, ${target.length} words. Some tiles don't belong.`)] : []),
      answer, bank);
  }

  function type(step: Extract<Step, { type: 'type' }>) {
    const p = o.bank[step.phrase];
    const ar = step.answerIn === 'ar';
    const input = h('input', { class: 'field', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', dir: ar ? 'rtl' : 'ltr', lang: ar ? 'ar' : 'en', 'aria-label': ar ? 'Your answer in Arabic' : 'Your answer in Arabizi', enterkeyhint: 'done' }) as HTMLInputElement;
    const submit = () => {
      if (!input.value.trim() || input.disabled) return;
      input.disabled = true;
      const all = Object.values(o.bank);
      const same = [p, ...all.filter((q) => q.id !== p.id && q.en === p.en)];
      // Other phrases and forms the learner might have meant: a typo as close to one of them isn't counted.
      const rivals = [...all.filter((q) => q.en !== p.en), ...all.flatMap((q) => Object.values(q.forms ?? {}).filter(Boolean) as Form[])]
        .filter((f) => !same.some((q) => q.arabizi === f.arabizi));
      const marks = same.map((q) => (ar ? checkArabic(input.value, q.ar, rivals.map((f) => f.ar)) : checkArabizi(input.value, q, rivals)));
      const m = marks.find((x) => x.result === 'right') ?? marks.find((x) => x.result === 'near') ?? marks[0];
      const note = m.result === 'wrong' ? whyFor(step, p)
        : m.why === 'typo' ? (ar ? 'Looks like a typo. Check the spelling above.' : `Looks like a typo. Usually written ${p.arabizi}.`)
        : m.result === 'near' ? `Usually written ${p.arabizi}. Numbers stand for sounds English doesn't have: 3 = ع, 7 = ح, 9 = ص, 6 = ط.` : '';
      let makeRight: (() => void) | undefined;
      // Logged-in accounts only, so reports can be counted once per person.
      const flag = m.result === 'wrong' && accountName() ? h('button', { class: 'reveal', type: 'button' }, 'My answer was right') : undefined;
      flag?.addEventListener('click', () => {
        makeRight?.();
        unretry(step);
        sendReport({ phrase: p.id, answer: input.value.trim(), kind: ar ? 'ar' : 'arabizi' });
        footer.className = 'footer is-right';
        footer.querySelector('.verdict')!.textContent = 'Counted as right';
        flag.replaceWith(h('p', { class: 'flagged small muted', role: 'status' }, 'Thanks. Sent so the marking can be fixed.'));
      });
      const first = verdict(step, m.result, m.result === 'right' ? null : answerLine(m.result === 'near' ? 'Spelling' : 'Answer', p), note, flag);
      makeRight = record([p.id], m.result !== 'wrong', first);
    };
    const check = footerCheck(submit);
    input.addEventListener('input', () => (check.disabled = !input.value.trim()));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const kb = ar && !state.settings.phoneKeyboard ? keyboard(input) : null;
    const ctx = step.context?.length ? conversation(step.context.slice(-3)) : null; // the last few lines, so the answer box stays on screen
    stage.replaceChildren(
      ...(ctx ? [h('p', { class: 'prompt' }, step.title ? `Your turn: ${step.title.toLowerCase()}` : 'Your turn'), ctx, h('p', { class: 'spec' }, 'You say')] : [h('p', { class: 'prompt' }, ar ? 'Type this in Arabic script' : 'Type this in Arabizi')]),
      h('p', { class: 'h-l' }, p.en),
      input,
      h('p', { class: 'hint xs muted' }, ar ? 'Harakat are optional.' : 'Spelling is flexible: 3, 7, 5 or kh, ee or i all work.'),
      ...(kb ? [kb] : [])); // replaceChildren prints null as text
    setTimeout(() => input.focus({ preventScroll: true }), 50);
  }

  // The app's own Arabic keys, in alphabetical order so letters are found by the alphabet. See docs/design/arabic-keyboard.md.
  function keyboard(input: HTMLInputElement) {
    input.setAttribute('inputmode', 'none');
    const put = (fn: (v: string, a: number, b: number) => [string, number]) => {
      if (input.disabled) return;
      const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
      const [v, at] = fn(input.value, a, b);
      input.value = v; input.setSelectionRange(at, at);
      input.dispatchEvent(new Event('input'));
    };
    const key = (label: Child, cls: string, aria: string, act: () => void) => {
      const b = h('button', { class: `key ${cls}`, type: 'button', 'aria-label': aria }, label);
      b.addEventListener('pointerdown', (e) => e.preventDefault()); // keep focus and caret in the field
      b.addEventListener('click', act);
      return b;
    };
    const ROWS = ['ابتثجحخد', 'ذرزسشصضط', 'ظعغفقكلم', 'نهويءةىچ', 'أإآؤئگ'];
    const rows = ROWS.map((r) => h('div', { class: 'keys' }, ...[...r].map((c) => key(h('span', { lang: 'ar' }, c), '', c, () => put((v, a, b) => [v.slice(0, a) + c + v.slice(b), a + 1])))));
    const del = key('Delete', 'key--wide', 'Delete', () => put((v, a, b) => a === b ? (a ? [v.slice(0, a - 1) + v.slice(b), a - 1] : [v, 0]) : [v.slice(0, a) + v.slice(b), a]));
    const space = key('Space', 'key--space', 'Space', () => put((v, a, b) => [v.slice(0, a) + ' ' + v.slice(b), a + 1]));
    const swap = h('button', { class: 'reveal', type: 'button', dir: 'ltr' }, "Use my phone's keyboard instead");
    const wrap = h('div', { class: 'kb', dir: 'rtl' }, ...rows, h('div', { class: 'keys' }, space, del), swap);
    swap.addEventListener('click', () => {
      state = update((x) => { x.settings.phoneKeyboard = true; });
      input.removeAttribute('inputmode'); wrap.remove(); input.blur(); input.focus();
    });
    return wrap;
  }

  function pattern(step: Extract<Step, { type: 'pattern' }>) {
    stage.replaceChildren(
      h('p', { class: 'prompt' }, 'Pattern'),
      h('div', { class: 'stack' }, h('p', { class: 'note' }, step.text), h('div', { class: 'rows' }, ...step.phrases.map((id) => h('div', { class: 'row' }, phraseEl(o.bank[id]))))));
    footerContinue();
  }

  function conversation(lines: (Line & { you?: boolean })[]) {
    const speakers = [...new Set(lines.map((l) => l.who))];
    const rolePlay = lines.some((l) => 'you' in l); // in a role-play your lines always sit on the same side
    return h('div', { class: 'dialogue' }, ...lines.map((l, i) => {
      const el = h('div', { class: `line${(rolePlay ? l.you : speakers.indexOf(l.who) === 1) ? ' line--b' : ''}` }, h('p', { class: 'spec' }, l.who), phraseEl(o.bank[l.phrase]));
      el.style.animationDelay = `calc(var(--d-fast) * ${i})`;
      return el;
    }));
  }

  function dialogue(step: Extract<Step, { type: 'dialogue' }>) {
    stage.replaceChildren(
      h('p', { class: 'prompt' }, step.title ? `Conversation: ${step.title.toLowerCase()}` : 'Conversation'),
      conversation(step.lines));
    footerContinue();
  }

  function finish() {
    bar.style.transform = 'scaleX(1)';
    const total = scored;
    let added = 0;
    state = update((s) => {
      if (o.mode === 'lesson' && o.lessonId) {
        // New phrases get their first card. Phrases already scheduled only move if they were due, so redoing a lesson can't inflate intervals.
        for (const [id, ok] of firstTry) {
          const card = s.cards[id];
          if (!card) { if ((o.teaches ?? []).includes(id)) { s.cards[id] = review(undefined, ok); added++; } }
          else if (isDue(card)) s.cards[id] = review(card, ok);
        }
        s.lessons[o.lessonId] = { done: Date.now(), firstTry: scoredRight, total };
      }
    });
    if (o.mode === 'lesson') { count('lesson-finished'); if (newcomer) count('first-lesson-finished', { once: true }); }
    const cp = o.onFinish?.({ firstTry, right: scoredRight, total });
    if (cp) state = load();
    const today = state.days[dayKey()]?.n ?? 0;
    const target = state.settings.target;
    const st = streak(state.days).days;
    const mark = document.querySelector('#done-mark')!.cloneNode(true) as SVGElement;
    mark.removeAttribute('id'); mark.removeAttribute('hidden');
    stage.replaceChildren(h('div', { class: 'stack', style: 'text-align:center' },
      mark,
      h('h1', { class: 'h-xl' }, cp ? cp.title : o.mode === 'lesson' ? 'Lesson done' : 'Review done'),
      total ? h('p', {}, `${scoredRight} of ${total} right first time.`) : null,
      ...(cp ? cp.lines.map((l) => h('p', { class: 'muted small' }, l)) : []),
      ...(cp?.links ?? []).map((l) => h('p', { class: 'small' }, h('a', { href: l.href }, l.label))),
      added ? h('p', { class: 'muted small' }, `${added} new phrases will come back for review tomorrow.`) : null,
      h('p', { class: 'muted small' }, today >= target ? `Today's target done: ${today} answers.` : `${today} of ${target} answers today.`),
      h('p', { class: 'muted small' }, `${st} day${st === 1 ? '' : 's'} in a row.`),
      o.share ? shareButton(o.share) : null,
      installNudge()));
    footer.className = 'footer';
    const go = h('a', { class: 'btn btn--accent btn--wide', href: cp?.nextHref ?? o.nextHref }, cp?.nextLabel ?? o.nextLabel);
    footer.replaceChildren(h('div', { class: 'wrap stack' }, go, h('a', { class: 'btn btn--quiet btn--wide', href: '/' }, 'Back to lessons')));
    go.focus({ preventScroll: true });
  }

  // After a lesson, while it feels good: suggest installing, unless it is installed, can't be, or was put off lately.
  function installNudge() {
    const way = installWay();
    if (o.mode !== 'lesson' || way === 'installed' || way === 'none' || snoozed()) return null;
    if (way !== 'prompt') return h('p', { class: 'muted small' }, `Practise from your home screen: install Istikan. ${howTo[way]}`);
    const b = h('button', { class: 'btn btn--quiet', type: 'button' }, 'Install Istikan');
    const box = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, 'Practise from your home screen, even offline.'), b);
    b.addEventListener('click', async () => { if (await promptInstall()) box.replaceChildren(h('p', { class: 'muted small' }, 'Installed.')); });
    return box;
  }

  function next() {
    setProgress();
    const step = queue.shift();
    if (!step) return finish();
    done++;
    window.scrollTo({ top: 0 });
    stage.classList.remove('rise'); void stage.offsetWidth;
    ({ teach, choose, listen: choose, match, build, sentence, type, pattern, dialogue } as Record<string, (s: never) => void>)[step.type](step as never);
    stage.classList.add('rise');
  }

  // Keyboard: 1 to 9 pick an answer when there's a list of options.
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).matches('input, textarea')) return;
    const n = Number(e.key);
    if (!n) return;
    const opts = [...stage.querySelectorAll<HTMLButtonElement>('.options .opt')];
    const b = opts[n - 1];
    if (b && !b.disabled) { e.preventDefault(); b.click(); }
  });

  const newcomer = o.mode === 'lesson' && !Object.keys(state.lessons).length;
  if (newcomer) count('first-lesson-started', { once: true });
  void flushReports();
  next();
}
