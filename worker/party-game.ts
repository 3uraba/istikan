// Rules for the party quiz: a plain state object and functions that change it. No Cloudflare code here, so it is easy to test.
// Flow: lobby -> (ready -> question -> reveal -> board) x rounds -> podium -> lobby.
import { QUESTIONS } from './party-questions';

export const MAX_PLAYERS = 10;
export const TIMES = { ready: 3500, reveal: 5500, board: 5000, hostGone: 20_000, lobbyGone: 45_000, empty: 5 * 60_000 };
export const ROUNDS = [5, 10, 15];
export const SECONDS = [10, 15, 20];

export type Phase = 'lobby' | 'ready' | 'question' | 'reveal' | 'board' | 'podium';
export interface Player { id: number; key: string; name: string; av: number; team: number; score: number; streak: number; gain: number; ok: boolean; pick: number | null; at: number; on: boolean; offAt: number }
export interface Asked { cat: string; text: string; opts: string[]; right: number }
export interface Game {
  phase: Phase; ends: number; began: number; host: number; nextId: number;
  rounds: number; seconds: number; teams: number; // teams: 0 = everyone for themselves, else 2 to 4
  players: Player[]; asked: Asked[]; n: number; used: number[]; banned: string[]; emptyAt: number;
}

export const fresh = (used: number[] = []): Game => ({ phase: 'lobby', ends: 0, began: 0, host: 0, nextId: 1, rounds: 10, seconds: 15, teams: 0, players: [], asked: [], n: 0, used, banned: [], emptyAt: 0 });

const shuffle = <T>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
export const cleanName = (v: unknown) => [...String(v ?? '').normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 12).join('').trim();

/** Shares players out evenly at random. */
const balance = (g: Game) => shuffle(g.players).forEach((p, i) => { p.team = g.teams ? i % g.teams : 0; });
const smallestTeam = (g: Game) => {
  const sizes = Array.from({ length: g.teams || 1 }, (_, t) => g.players.filter((p) => p.team === t).length);
  return sizes.indexOf(Math.min(...sizes));
};

export function join(g: Game, key: string, name: unknown, av: unknown, now: number): { player?: Player; error?: string } {
  if (g.banned.includes(key)) return { error: 'The host removed you from this game.' };
  const back = g.players.find((p) => p.key === key);
  if (back) { back.on = true; back.offAt = 0; return { player: back }; }
  // In the lobby, someone who has gone away gives up their place when it is needed.
  const away = g.phase === 'lobby' && g.players.length >= MAX_PLAYERS ? g.players.find((p) => !p.on) : undefined;
  if (away) drop(g, away.id);
  if (g.players.length >= MAX_PLAYERS) return { error: `The game is full (${MAX_PLAYERS} players).` };
  let clean = cleanName(name);
  if (!clean) return { error: 'Type a name first.' };
  for (let i = 2, base = [...clean].slice(0, 10).join(''); g.players.some((p) => p.name.toLowerCase() === clean.toLowerCase()); i++) clean = `${base} ${i}`;
  const player: Player = { id: g.nextId++, key, name: clean, av: Math.abs(Math.floor(Number(av) || 0)) % 10_000, team: 0, score: 0, streak: 0, gain: 0, ok: false, pick: null, at: 0, on: true, offAt: 0 };
  if (g.teams) player.team = smallestTeam(g);
  g.players.push(player);
  if (!g.players.some((p) => p.id === g.host)) g.host = player.id;
  g.emptyAt = 0;
  return { player };
}

const passHost = (g: Game) => { const next = g.players.find((p) => p.on) ?? g.players[0]; g.host = next?.id ?? 0; };

export function drop(g: Game, id: number) {
  g.players = g.players.filter((p) => p.id !== id);
  if (g.host === id) passHost(g);
}

export function offline(g: Game, key: string, now: number) {
  const p = g.players.find((x) => x.key === key);
  if (p) { p.on = false; p.offAt = now; }
}

const setPhase = (g: Game, phase: Phase, now: number, ms: number) => { g.phase = phase; g.began = now; g.ends = ms ? now + ms : 0; };

function start(g: Game, now: number) {
  g.players = g.players.filter((p) => p.on);
  for (const p of g.players) Object.assign(p, { score: 0, streak: 0, gain: 0, ok: false, pick: null });
  let pool = QUESTIONS.map((_, i) => i).filter((i) => !g.used.includes(i));
  if (pool.length < g.rounds) { g.used = []; pool = QUESTIONS.map((_, i) => i); }
  const chosen = shuffle(pool).slice(0, g.rounds);
  g.used.push(...chosen);
  g.asked = chosen.map((i) => { const q = QUESTIONS[i]; const opts = shuffle([q.right, ...q.wrong]); return { cat: q.cat, text: q.text, opts, right: opts.indexOf(q.right) }; });
  g.n = 0;
  setPhase(g, 'ready', now, TIMES.ready);
}

/** 500 to 1000 for a right answer (faster is more), +100 per answer in a row up to +300, all doubled on the last question. */
export const points = (elapsed: number, limit: number, streak: number, last: boolean) =>
  (Math.round(1000 - 500 * Math.min(1, Math.max(0, elapsed / limit))) + Math.min(3, streak - 1) * 100) * (last ? 2 : 1);

function mark(g: Game) {
  const q = g.asked[g.n];
  for (const p of g.players) {
    p.ok = p.pick === q.right;
    p.streak = p.ok ? p.streak + 1 : 0;
    p.gain = p.ok ? points(p.at - g.began, g.seconds * 1000, p.streak, g.n === g.asked.length - 1) : 0;
    p.score += p.gain;
  }
}

function advance(g: Game, now: number) {
  if (g.phase === 'ready') { for (const p of g.players) Object.assign(p, { pick: null, gain: 0, ok: false }); setPhase(g, 'question', now, g.seconds * 1000); }
  else if (g.phase === 'question') { mark(g); setPhase(g, 'reveal', now, TIMES.reveal); }
  else if (g.phase === 'reveal') { if (g.n >= g.asked.length - 1) setPhase(g, 'podium', now, 0); else setPhase(g, 'board', now, TIMES.board); }
  else if (g.phase === 'board') { g.n++; setPhase(g, 'ready', now, TIMES.ready); }
}

const everyoneIn = (g: Game) => { const here = g.players.filter((p) => p.on); return here.length > 0 && here.every((p) => p.pick !== null); };

/** Applies one message from a player. Returns the id of a removed player, if any. */
export function act(g: Game, key: string, m: Record<string, unknown>, now: number): { removed?: Player } {
  const me = g.players.find((p) => p.key === key);
  if (!me) return {};
  if (m.t === 'pick') {
    const i = Number(m.i);
    if (g.phase !== 'question' || me.pick !== null || now > g.ends || m.n !== g.n || ![0, 1, 2, 3].includes(i)) return {};
    me.pick = i; me.at = now;
    if (everyoneIn(g)) advance(g, now);
    return {};
  }
  if (m.t === 'leave') { drop(g, me.id); if (g.phase === 'question' && everyoneIn(g)) advance(g, now); return { removed: me }; }
  if (me.id !== g.host) return {};
  if (m.t === 'next' && !['lobby', 'podium', 'ready'].includes(g.phase)) advance(g, now);
  if (m.t === 'again' && g.phase === 'podium') { setPhase(g, 'lobby', now, 0); for (const p of g.players) if (!p.on) p.offAt = now; }
  if (m.t === 'kick') {
    const p = g.players.find((x) => x.id === m.id);
    if (p && p !== me) { drop(g, p.id); g.banned.push(p.key); if (g.phase === 'question' && everyoneIn(g)) advance(g, now); return { removed: p }; }
  }
  if (g.phase !== 'lobby') return {};
  if (m.t === 'rounds' && ROUNDS.includes(Number(m.v))) g.rounds = Number(m.v);
  if (m.t === 'seconds' && SECONDS.includes(Number(m.v))) g.seconds = Number(m.v);
  if (m.t === 'teams' && [0, 2, 3, 4].includes(Number(m.v))) { g.teams = Number(m.v); balance(g); }
  if (m.t === 'shuffle' && g.teams) balance(g);
  if (m.t === 'move' && g.teams) {
    const p = g.players.find((x) => x.id === m.id);
    if (p && Number.isInteger(m.v) && Number(m.v) >= 0 && Number(m.v) < g.teams) p.team = Number(m.v);
  }
  if (m.t === 'start') start(g, now);
  return {};
}

/** Does whatever is due by now. Returns the game, which is a new one if everybody left long enough ago. */
export function tick(g: Game, now: number): Game {
  if (!g.players.some((p) => p.on)) {
    if (!g.emptyAt) g.emptyAt = now;
    if (now >= g.emptyAt + TIMES.empty) return fresh(g.used);
  } else g.emptyAt = 0;
  if (g.phase === 'lobby') for (const p of g.players.filter((x) => !x.on && now >= x.offAt + TIMES.lobbyGone)) drop(g, p.id);
  const host = g.players.find((p) => p.id === g.host);
  if ((!host || (!host.on && now >= host.offAt + TIMES.hostGone)) && g.players.some((p) => p.on)) passHost(g);
  if (g.phase === 'question' && everyoneIn(g)) advance(g, now);
  else if (g.ends && now >= g.ends) advance(g, now);
  return g;
}

/** When tick next has something to do, or null. */
export function nextTick(g: Game): number | null {
  const t: number[] = [];
  if (g.ends) t.push(g.ends);
  const anyone = g.players.some((p) => p.on);
  if (!anyone && g.emptyAt) t.push(g.emptyAt + TIMES.empty);
  if (g.phase === 'lobby') for (const p of g.players) if (!p.on) t.push(p.offAt + TIMES.lobbyGone);
  const host = g.players.find((p) => p.id === g.host);
  if (anyone && host && !host.on) t.push(host.offAt + TIMES.hostGone);
  return t.length ? Math.min(...t) : null;
}

/** What one device may see. The right answer and who got it right only appear once the question is over. */
export function view(g: Game, key: string | null, now: number) {
  const q = g.asked[g.n];
  const me = key ? g.players.find((p) => p.key === key) : undefined;
  const over = g.phase === 'reveal' || g.phase === 'board' || g.phase === 'podium';
  const inGame = g.phase !== 'lobby' && !!q;
  return {
    t: 'state', phase: g.phase, left: g.ends ? Math.max(0, g.ends - now) : 0, host: g.host, max: MAX_PLAYERS,
    rounds: g.rounds, seconds: g.seconds, teams: g.teams,
    you: me ? { id: me.id, pick: me.pick } : null,
    players: g.players.map((p) => ({ id: p.id, name: p.name, av: p.av, team: p.team, score: p.score, on: p.on, done: g.phase === 'question' && p.pick !== null, gain: over ? p.gain : 0, ok: over && p.ok, streak: over ? p.streak : 0 })),
    q: inGame ? {
      n: g.n, total: g.asked.length, cat: q.cat, last: g.n === g.asked.length - 1,
      ...(g.phase === 'question' || g.phase === 'reveal' ? { text: q.text, opts: q.opts } : {}),
      ...(g.phase === 'reveal' ? { right: q.right, counts: q.opts.map((_, i) => g.players.filter((p) => p.pick === i).length) } : {}),
    } : null,
  };
}
export type View = ReturnType<typeof view>;
