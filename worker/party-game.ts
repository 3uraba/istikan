// Rules for the party quiz: a plain state object and functions that change it. No Cloudflare code here, so it is easy to test.
// Flow: lobby -> (ready -> question -> buzzed -> steal -> judge -> result -> board) x rounds -> podium -> lobby.
// question: first to buzz answers. buzzed: they say it out loud. steal: anyone with a different answer can buzz too (back to
// buzzed), until the host reveals. judge: everyone sees the answer at the same moment and votes on who got it.
// Nobody, the host included, is ever sent the answer before the reveal.
import { QUESTIONS } from './party-questions';

export const MAX_PLAYERS = 10;
export const TIMES = { ready: 3000, say: 10_000, judge: 20_000, result: 4000, board: 5000, hostGone: 20_000, lobbyGone: 45_000, empty: 5 * 60_000 };
export const POINTS = 100;
export const CATS = [...new Set(QUESTIONS.map((q) => q.cat))];
export const ROUNDS = [5, 10, 15];
export const SECONDS = [10, 15, 20];

export type Phase = 'lobby' | 'ready' | 'question' | 'buzzed' | 'steal' | 'judge' | 'result' | 'board' | 'podium';
export interface Player { id: number; key: string; name: string; av: number; team: number; score: number; gain: number; on: boolean; offAt: number }
export interface Asked { cat: string; text: string; answer: string }
export interface Game {
  one: boolean; // one-phone mode: one person runs the game for everybody
  owner: string; // that phone's key. It isn't a player; the players it adds have keys of owner + '#' + a number
  ownerOn: boolean;
  open: boolean; // a room exists from when someone creates it until it has been empty for a while
  phase: Phase; ends: number; began: number; host: number; nextId: number;
  rounds: number; seconds: number; teams: number; // teams: 0 = everyone for themselves, else 2 to 4
  players: Player[]; asked: Asked[]; n: number; used: number[]; emptyAt: number;
  cats: string[];
  order: number[]; // who has answered this question, earliest first
  buzz: number; // who is answering now; in result, who won it. 0 = nobody
  votes: Record<number, number>; // voter id -> the player they say got it, 0 = nobody
}

export const fresh = (used: number[] = []): Game => ({ open: false, one: false, owner: '', ownerOn: false, phase: 'lobby', ends: 0, began: 0, host: 0, nextId: 1, rounds: 10, seconds: 15, teams: 0, players: [], asked: [], n: 0, used, emptyAt: 0, cats: [...CATS], order: [], buzz: 0, votes: {} });

const shuffle = <T>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
export const cleanName = (v: unknown) => [...String(v ?? '').normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 12).join('').trim();

/** Shares players out evenly at random. */
const balance = (g: Game) => shuffle(g.players).forEach((p, i) => { p.team = g.teams ? i % g.teams : 0; });
const smallestTeam = (g: Game) => {
  const sizes = Array.from({ length: g.teams || 1 }, (_, t) => g.players.filter((p) => p.team === t).length);
  return sizes.indexOf(Math.min(...sizes));
};

/** The device a player is on. */
export const deviceOf = (p: Player) => p.key.split('#')[0];

export function join(g: Game, key: string, name: unknown, av: unknown, now: number, one = false): { player?: Player; error?: string } {
  if (!g.players.length && !g.owner && one) { g.one = true; g.owner = key; }
  if (g.one && key === g.owner) { g.ownerOn = true; g.emptyAt = 0; for (const p of g.players) { p.on = true; p.offAt = 0; } return {}; }
  if (g.one && !key.startsWith(`${g.owner}#`)) return { error: 'This room is playing on one phone, so nobody else can join it.' };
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
  if (!g.one && !g.players.some((p) => p.id === g.host)) g.host = player.id; // on one phone the host is nobody in the list (0)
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

/** Opens the buzzers. No time limit on one phone: whoever runs it reads the question out first. */
const ask = (g: Game, now: number) => setPhase(g, 'question', now, g.one ? 0 : g.seconds * 1000);

function start(g: Game, now: number) {
  if (!g.players.some((p) => p.on)) return;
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

/** Who may press the buzzer now: anyone who hasn't answered this question yet. */
export const canBuzz = (g: Game, p: Player) => p.on && (g.phase === 'question' || g.phase === 'steal') && !g.order.includes(p.id);

/** Who votes: everyone here, except someone who was the only one to answer. A person playing alone decides for themselves. */
export const judges = (g: Game) => { const here = g.players.filter((p) => p.on); return here.length > 1 && g.order.length === 1 ? here.filter((p) => p.id !== g.order[0]) : here; };
/** Who this player may vote for: anyone who answered, but not themselves unless they are alone. */
const mayPick = (g: Game, me: Player, id: number) => id === 0 || (g.order.includes(id) && (id !== me.id || judges(g).length === 1));

function result(g: Game, winner: number, now: number) {
  const p = g.players.find((x) => x.id === winner);
  g.buzz = p?.id ?? 0;
  if (p) { p.gain = POINTS * (g.n === g.asked.length - 1 ? 2 : 1); p.score += p.gain; }
  setPhase(g, 'result', now, TIMES.result);
}

/** Ends the vote once more than half agree, everyone has voted, or time is up. Ties go to the earliest buzz, then to nobody. */
function count(g: Game, now: number, timeUp = false) {
  const who = judges(g), votes = who.map((p) => g.votes[p.id]).filter((v) => v !== undefined);
  const tally = [...g.order, 0].map((id) => ({ id, n: votes.filter((v) => v === id).length }));
  const best = tally.reduce((a, b) => (b.n > a.n ? b : a));
  if (timeUp || votes.length === who.length || best.n > who.length / 2) result(g, best.n ? best.id : 0, now);
}

function advance(g: Game, now: number) {
  if (g.phase === 'ready') { for (const p of g.players) p.gain = 0; g.buzz = 0; g.votes = {}; g.order = []; ask(g, now); }
  else if (g.phase === 'question') result(g, 0, now); // nobody buzzed
  else if (g.phase === 'buzzed') { g.buzz = 0; setPhase(g, 'steal', now, 0); }
  else if (g.phase === 'steal') setPhase(g, 'judge', now, g.one ? 0 : TIMES.judge);
  else if (g.phase === 'judge') count(g, now, true);
  else if (g.phase === 'result') { if (g.n >= g.asked.length - 1) setPhase(g, 'podium', now, 0); else setPhase(g, 'board', now, g.one ? 0 : TIMES.board); }
  else if (g.phase === 'board') { g.n++; setPhase(g, 'ready', now, TIMES.ready); }
}

/** Takes a player out for good, along with their answer and any votes for it. */
function remove(g: Game, p: Player, now: number) {
  drop(g, p.id);
  g.order = g.order.filter((id) => id !== p.id);
  for (const [voter, id] of Object.entries(g.votes)) if (id === p.id || Number(voter) === p.id) delete g.votes[Number(voter)];
  if (g.phase === 'buzzed' && g.buzz === p.id) advance(g, now);
  if (g.phase === 'steal' && !g.order.length) ask(g, now);
  if (g.phase === 'judge' && !g.order.length) result(g, 0, now);
}

/** Applies one message from a player. Returns the removed player, if any. */
export function act(g: Game, key: string, m: Record<string, unknown>, now: number): { removed?: { key: string } } {
  if (g.one && key !== g.owner) return {};
  if (g.one && m.t === 'leave') { g.players = []; g.one = false; g.owner = ''; g.ownerOn = false; return { removed: { key } }; }
  // On one phone, the message says who was first.
  const me = g.players.find((p) => (g.one ? p.id === m.as : p.key === key));
  if (!me && !g.one) return {};
  if (g.one && m.t === 'vote') { // one tap settles it, for anyone who answered
    if (g.phase === 'judge' && m.n === g.n && (m.id === 0 || g.order.includes(Number(m.id)))) result(g, Number(m.id), now);
    return {};
  }
  if (m.t === 'buzz') {
    if (me && m.n === g.n && canBuzz(g, me) && (!g.ends || now <= g.ends)) { g.buzz = me.id; g.order.push(me.id); setPhase(g, 'buzzed', now, TIMES.say); }
    return {};
  }
  if (m.t === 'said') { // the answerer has finished before the countdown; the host can move on too
    if (g.phase === 'buzzed' && m.n === g.n && (g.one || me!.id === g.buzz || me!.id === g.host)) advance(g, now);
    return {};
  }
  if (m.t === 'vote') {
    if (g.phase === 'judge' && m.n === g.n && typeof m.id === 'number' && me && judges(g).includes(me) && mayPick(g, me, m.id)) { g.votes[me.id] = m.id; count(g, now); }
    return {};
  }
  if (m.t === 'leave') { remove(g, me!, now); return { removed: me }; }
  if (!g.one && me!.id !== g.host) return {};
  if (m.t === 'reveal' && m.n === g.n && (g.phase === 'steal' || g.phase === 'question')) advance(g, now);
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
  if (m.t === 'add' && g.one) join(g, `${key}#${g.nextId}`, m.name, m.av, now);
  if (m.t === 'shuffle' && g.teams) balance(g);
  if (m.t === 'move' && g.teams) {
    const p = g.players.find((x) => x.id === m.id);
    if (p && Number.isInteger(m.v) && Number(m.v) >= 0 && Number(m.v) < g.teams) p.team = Number(m.v);
  }
  if (m.t === 'start') start(g, now);
  return {};
}

const anyone = (g: Game) => (g.one ? g.ownerOn : g.players.some((p) => p.on));

/** Does whatever is due by now. Returns the game, which is a new, closed one if everybody left long enough ago. */
export function tick(g: Game, now: number): Game {
  if (!g.players.length && g.phase !== 'lobby') g = { ...fresh(g.used), open: g.open, one: g.one, owner: g.owner, ownerOn: g.ownerOn }; // everyone left: don't leave the next person a half-played game
  if (!anyone(g)) {
    if (!g.emptyAt) g.emptyAt = now;
    if (now >= g.emptyAt + TIMES.empty) return fresh(); // closes the room
  } else g.emptyAt = 0;
  if (g.phase === 'lobby' && !g.one) for (const p of g.players.filter((x) => !x.on && now >= x.offAt + TIMES.lobbyGone)) drop(g, p.id);
  const host = g.players.find((p) => p.id === g.host);
  if (!g.one && (!host || (!host.on && now >= host.offAt + TIMES.hostGone)) && g.players.some((p) => p.on)) passHost(g);
  if (g.ends && now >= g.ends) advance(g, now);
  else if (g.phase === 'judge' && Object.keys(g.votes).length) count(g, now); // a voter may have dropped out
  return g;
}

/** When tick next has something to do, or null. */
export function nextTick(g: Game): number | null {
  const t: number[] = [];
  if (g.ends) t.push(g.ends);
  if (!anyone(g) && g.emptyAt) t.push(g.emptyAt + TIMES.empty);
  if (g.phase === 'lobby' && !g.one) for (const p of g.players) if (!p.on) t.push(p.offAt + TIMES.lobbyGone);
  const host = g.players.find((p) => p.id === g.host);
  if (anyone(g) && host && !host.on) t.push(host.offAt + TIMES.hostGone);
  return t.length ? Math.min(...t) : null;
}

/** What one device may see. The answer is sent to nobody, the host included, until it is revealed to all. */
export function view(g: Game, key: string | null, now: number) {
  const q = g.asked[g.n];
  const me = key ? g.players.find((p) => p.key === key) : undefined;
  const live = g.phase === 'question' || g.phase === 'buzzed' || g.phase === 'steal' || g.phase === 'judge' || g.phase === 'result';
  const open = g.phase === 'judge' || g.phase === 'result';
  const who = open ? judges(g) : [];
  return {
    t: 'state', one: g.one, phase: g.phase, left: g.ends ? Math.max(0, g.ends - now) : 0, host: g.host, max: MAX_PLAYERS,
    rounds: g.rounds, seconds: g.seconds, teams: g.teams, cats: CATS.map((name) => ({ name, on: g.cats.includes(name) })),
    you: me ? { id: me.id, judge: g.phase === 'judge' && who.includes(me), vote: g.votes[me.id] ?? null, picks: g.phase === 'judge' ? g.order.filter((id) => mayPick(g, me, id)) : [], can: canBuzz(g, me) }
      : g.one && key === g.owner ? { id: 0, judge: false, vote: null, picks: [], can: false } : null,
    players: g.players.map((p) => ({ id: p.id, name: p.name, av: p.av, team: p.team, score: p.score, on: p.on, gain: p.gain })),
    q: g.phase !== 'lobby' && q ? {
      n: g.n, total: g.asked.length, cat: q.cat, last: g.n === g.asked.length - 1,
      ...(live ? { text: q.text, buzz: g.buzz, order: g.order } : {}),
      ...(open ? { answer: q.answer, voted: who.filter((p) => g.votes[p.id] !== undefined).length, voters: who.length } : {}),
    } : null,
  };
}
export type View = ReturnType<typeof view>;
