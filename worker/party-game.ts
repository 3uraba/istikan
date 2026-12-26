// Rules for the party quiz: a plain state object and functions that change it. No Cloudflare code here, so it is easy to test.
// Flow: lobby -> (ready -> question -> buzzed -> judge -> result -> board) x rounds -> podium -> lobby.
// question: first to buzz answers. buzzed: they say it out loud and one other player, the checker, privately sees the answer.
// Checker says wrong: back to question for whoever is left, answer still hidden. Right: judge, where it is revealed and
// everyone but the answerer votes. The checker has seen the answer, so they can't buzz again on that question.
import { QUESTIONS } from './party-questions';

export const MAX_PLAYERS = 10;
export const TIMES = { ready: 3000, say: 10_000, judge: 20_000, result: 4000, board: 5000, hostGone: 20_000, lobbyGone: 45_000, empty: 5 * 60_000 };
export const POINTS = 100;
export const CATS = [...new Set(QUESTIONS.map((q) => q.cat))];
export const ROUNDS = [5, 10, 15];
export const SECONDS = [10, 15, 20];

export type Phase = 'lobby' | 'ready' | 'question' | 'buzzed' | 'judge' | 'result' | 'board' | 'podium';
export interface Player { id: number; key: string; name: string; av: number; team: number; score: number; gain: number; on: boolean; offAt: number }
export interface Asked { cat: string; text: string; answer: string }
export interface Game {
  phase: Phase; ends: number; began: number; host: number; nextId: number;
  rounds: number; seconds: number; teams: number; // teams: 0 = everyone for themselves, else 2 to 4
  players: Player[]; asked: Asked[]; n: number; used: number[]; emptyAt: number;
  cats: string[]; checker: number; outs: number[]; // checker: who has seen the answer (0 = nobody). outs: who got this one wrong
  buzz: number; votes: Record<number, boolean>; // buzz: id of whoever pressed first, 0 = nobody. votes: by player id
}

export const fresh = (used: number[] = []): Game => ({ phase: 'lobby', ends: 0, began: 0, host: 0, nextId: 1, rounds: 10, seconds: 15, teams: 0, players: [], asked: [], n: 0, used, emptyAt: 0, cats: [...CATS], checker: 0, outs: [], buzz: 0, votes: {} });

const shuffle = <T>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
export const cleanName = (v: unknown) => [...String(v ?? '').normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 12).join('').trim();

/** Shares players out evenly at random. */
const balance = (g: Game) => shuffle(g.players).forEach((p, i) => { p.team = g.teams ? i % g.teams : 0; });
const smallestTeam = (g: Game) => {
  const sizes = Array.from({ length: g.teams || 1 }, (_, t) => g.players.filter((p) => p.team === t).length);
  return sizes.indexOf(Math.min(...sizes));
};

export function join(g: Game, key: string, name: unknown, av: unknown, now: number): { player?: Player; error?: string } {
  const back = g.players.find((p) => p.key === key);
  if (back) { back.on = true; back.offAt = 0; return { player: back }; }
  // In the lobby, someone who has gone away gives up their place when it is needed.
  const away = g.phase === 'lobby' && g.players.length >= MAX_PLAYERS ? g.players.find((p) => !p.on) : undefined;
  if (away) drop(g, away.id);
  if (g.players.length >= MAX_PLAYERS) return { error: `The game is full (${MAX_PLAYERS} players).` };
  let clean = cleanName(name);
  if (!clean) return { error: 'Type a name first.' };
  for (let i = 2, base = [...clean].slice(0, 10).join(''); g.players.some((p) => p.name.toLowerCase() === clean.toLowerCase()); i++) clean = `${base} ${i}`;
  const player: Player = { id: g.nextId++, key, name: clean, av: Math.abs(Math.floor(Number(av) || 0)) % 10_000, team: 0, score: 0, gain: 0, on: true, offAt: 0 };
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
  for (const p of g.players) Object.assign(p, { score: 0, gain: 0 });
  const all = QUESTIONS.map((_, i) => i).filter((i) => g.cats.includes(QUESTIONS[i].cat));
  let pool = all.filter((i) => !g.used.includes(i));
  if (pool.length < g.rounds) { g.used = g.used.filter((i) => !all.includes(i)); pool = all; }
  const chosen = shuffle(pool).slice(0, g.rounds);
  g.used.push(...chosen);
  g.asked = chosen.map((i) => ({ ...QUESTIONS[i] }));
  g.n = 0;
  setPhase(g, 'ready', now, TIMES.ready);
}

/** Who decides: everyone here except the person who answered. Someone playing alone decides for themselves. */
export const judges = (g: Game) => { const others = g.players.filter((p) => p.on && p.id !== g.buzz); return others.length ? others : g.players.filter((p) => p.on); };

function result(g: Game, right: boolean, now: number) {
  const p = g.players.find((x) => x.id === g.buzz);
  if (p && right) { p.gain = POINTS * (g.n === g.asked.length - 1 ? 2 : 1); p.score += p.gain; }
  setPhase(g, 'result', now, TIMES.result);
}

/** Who may still press the buzzer on this question. */
export const canBuzz = (g: Game, p: Player) => p.on && !g.outs.includes(p.id) && p.id !== g.checker;

/** Makes sure someone who is here, and isn't answering, can check the answer: the same person all question if possible,
 *  then someone already out, then the host, then anyone. 0 when the answerer is alone. */
function pickChecker(g: Game) {
  const here = g.players.filter((p) => p.on && p.id !== g.buzz);
  if (!here.some((p) => p.id === g.checker)) g.checker = (here.find((p) => g.outs.includes(p.id)) ?? here.find((p) => p.id === g.host) ?? here[0])?.id ?? 0;
}

/** A wrong answer: reopen the buzzers for whoever is left, or end the question if nobody is. */
function wrong(g: Game, now: number) {
  if (g.buzz) g.outs.push(g.buzz);
  if (g.players.some((p) => canBuzz(g, p))) { g.buzz = 0; setPhase(g, 'question', now, g.seconds * 1000); } else result(g, false, now);
}

/** Ends the vote once more than half agree or everyone has voted (a tie counts as right), or when time is up. */
function count(g: Game, now: number, timeUp = false) {
  const who = judges(g), votes = who.map((p) => g.votes[p.id]).filter((v) => v !== undefined);
  const yes = votes.filter(Boolean).length, no = votes.length - yes;
  if (timeUp || votes.length === who.length || yes > who.length / 2 || no > who.length / 2) result(g, yes > 0 && yes >= no, now);
}

function advance(g: Game, now: number) {
  if (g.phase === 'ready') { for (const p of g.players) p.gain = 0; g.buzz = 0; g.votes = {}; g.outs = []; g.checker = 0; setPhase(g, 'question', now, g.seconds * 1000); }
  else if (g.phase === 'question') result(g, false, now); // nobody buzzed
  else if (g.phase === 'buzzed') setPhase(g, 'judge', now, TIMES.judge);
  else if (g.phase === 'judge') count(g, now, true);
  else if (g.phase === 'result') { if (g.n >= g.asked.length - 1) setPhase(g, 'podium', now, 0); else setPhase(g, 'board', now, TIMES.board); }
  else if (g.phase === 'board') { g.n++; setPhase(g, 'ready', now, TIMES.ready); }
}

/** Takes a player out for good. If they were the one answering, the question ends. */
function remove(g: Game, p: Player, now: number) {
  drop(g, p.id);
  if (p.id !== g.buzz) return;
  g.buzz = 0;
  if (g.phase === 'buzzed') wrong(g, now); else if (g.phase === 'judge') result(g, false, now);
}

/** Applies one message from a player. Returns the removed player, if any. */
export function act(g: Game, key: string, m: Record<string, unknown>, now: number): { removed?: Player } {
  const me = g.players.find((p) => p.key === key);
  if (!me) return {};
  if (m.t === 'buzz') {
    if (g.phase === 'question' && m.n === g.n && now <= g.ends && canBuzz(g, me)) { g.buzz = me.id; pickChecker(g); setPhase(g, 'buzzed', now, 0); }
    return {};
  }
  if (m.t === 'vote') {
    if (g.phase === 'judge' && m.n === g.n && typeof m.ok === 'boolean' && judges(g).includes(me)) { g.votes[me.id] = m.ok; count(g, now); }
    return {};
  }
  if (m.t === 'mark') {
    if (g.phase === 'buzzed' && m.n === g.n && typeof m.ok === 'boolean' && me.id === (g.checker || g.buzz)) { if (m.ok) advance(g, now); else wrong(g, now); }
    return {};
  }
  if (m.t === 'leave') { remove(g, me, now); return { removed: me }; }
  if (me.id !== g.host) return {};
  if (m.t === 'reveal' && m.n === g.n && g.phase === 'question') advance(g, now); // nobody knows it
  if (m.t === 'next' && (g.phase === 'result' || g.phase === 'board')) advance(g, now);
  if (m.t === 'again' && g.phase === 'podium') { setPhase(g, 'lobby', now, 0); for (const p of g.players) if (!p.on) p.offAt = now; }
  if (m.t === 'kick') {
    const p = g.players.find((x) => x.id === m.id);
    if (p && p !== me) { remove(g, p, now); return { removed: p }; } // not a ban: they can join again
  }
  if (g.phase !== 'lobby') return {};
  if (m.t === 'rounds' && ROUNDS.includes(Number(m.v))) g.rounds = Number(m.v);
  if (m.t === 'seconds' && SECONDS.includes(Number(m.v))) g.seconds = Number(m.v);
  if (m.t === 'teams' && [0, 2, 3, 4].includes(Number(m.v))) { g.teams = Number(m.v); balance(g); }
  if (m.t === 'cat' && CATS[Number(m.v)]) {
    const next = CATS.filter((c, i) => g.cats.includes(c) !== (i === Number(m.v)));
    if (next.length) g.cats = next; // at least one stays on
  }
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
  if (!g.players.length && g.phase !== 'lobby') return fresh(g.used); // everyone left: don't leave the next person a half-played game
  if (!g.players.some((p) => p.on)) {
    if (!g.emptyAt) g.emptyAt = now;
    if (now >= g.emptyAt + TIMES.empty) return fresh(g.used);
  } else g.emptyAt = 0;
  if (g.phase === 'lobby') for (const p of g.players.filter((x) => !x.on && now >= x.offAt + TIMES.lobbyGone)) drop(g, p.id);
  const host = g.players.find((p) => p.id === g.host);
  if ((!host || (!host.on && now >= host.offAt + TIMES.hostGone)) && g.players.some((p) => p.on)) passHost(g);
  if (g.phase === 'buzzed') pickChecker(g); // the checker may have gone
  if (g.ends && now >= g.ends) advance(g, now);
  else if (g.phase === 'question' && !g.players.some((p) => canBuzz(g, p)) && g.players.some((p) => p.on)) { g.buzz = 0; result(g, false, now); }
  else if (g.phase === 'judge' && Object.keys(g.votes).length) count(g, now); // a voter may have dropped out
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

/** What one device may see. The answer is only sent once it has been revealed, except to the checker. */
export function view(g: Game, key: string | null, now: number) {
  const q = g.asked[g.n];
  const me = key ? g.players.find((p) => p.key === key) : undefined;
  const live = g.phase === 'question' || g.phase === 'buzzed' || g.phase === 'judge' || g.phase === 'result';
  const open = g.phase === 'judge' || g.phase === 'result';
  const who = open ? judges(g) : [];
  return {
    t: 'state', phase: g.phase, left: Math.max(0, (g.phase === 'buzzed' ? g.began + TIMES.say : g.ends) - now), host: g.host, max: MAX_PLAYERS,
    rounds: g.rounds, seconds: g.seconds, teams: g.teams, cats: CATS.map((name) => ({ name, on: g.cats.includes(name) })),
    you: me ? { id: me.id, judge: g.phase === 'judge' && who.includes(me), vote: g.votes[me.id] ?? null, marks: g.phase === 'buzzed' && me.id === (g.checker || g.buzz), can: canBuzz(g, me) } : null,
    players: g.players.map((p) => ({ id: p.id, name: p.name, av: p.av, team: p.team, score: p.score, on: p.on, gain: p.gain })),
    q: g.phase !== 'lobby' && q ? {
      n: g.n, total: g.asked.length, cat: q.cat, last: g.n === g.asked.length - 1,
      ...(live ? { text: q.text, buzz: g.buzz, checker: g.checker, outs: g.outs } : {}),
      ...(g.phase === 'buzzed' && me && me.id === g.checker ? { peek: q.answer } : {}),
      ...(open ? { answer: q.answer, voted: who.filter((p) => g.votes[p.id] !== undefined).length, voters: who.length } : {}),
    } : null,
  };
}
export type View = ReturnType<typeof view>;
