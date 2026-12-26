import { describe, expect, it } from 'vitest';
import { act, CATS, fresh, join, nextTick, offline, tick, view, TIMES, type Game } from '../worker/party-game';
import { QUESTIONS } from '../worker/party-questions';

const add = (g: Game, n: number, now = 0) => { for (let i = 1; i <= n; i++) join(g, `k${i}`, `P${i}`, i, now); };
const sizes = (g: Game) => Array.from({ length: g.teams }, (_, t) => g.players.filter((p) => p.team === t).length).sort();

describe('party quiz', () => {
  it('has well-formed, unique questions that work without options', () => {
    expect(QUESTIONS.length).toBe(120);
    expect(new Set(QUESTIONS.map((q) => q.text)).size).toBe(120);
    for (const q of QUESTIONS) { expect(q.answer, q.text).toBeTruthy(); expect(q.answer).not.toContain('|'); expect(q.text).not.toMatch(/of these/i); }
  });

  it('takes 10 players, no more, and renames duplicates', () => {
    const g = fresh();
    add(g, 10);
    expect(join(g, 'k11', 'Late', 0, 0).error).toMatch(/full/);
    expect(join(g, 'k1', 'P1', 0, 0).player?.id).toBe(1);
    offline(g, 'k5', 0);
    expect(join(g, 'k11', 'Late', 0, 0).player).toBeTruthy(); expect(g.players).toHaveLength(10);
    const h = fresh(); join(h, 'a', 'Sam', 0, 0); join(h, 'b', 'sam', 0, 0);
    expect(h.players[1].name).toBe('sam 2');
  });

  const begin = (n: number) => { const g = fresh(); add(g, n); act(g, 'k1', { t: 'rounds', v: 5 }, 0); act(g, 'k1', { t: 'start' }, 0); return tick(g, TIMES.ready); };

  const hidden = (g: Game, now: number) => { for (const k of ['k1', 'k2', 'k3', 'k4', null]) expect(JSON.stringify(view(g, k, now))).not.toContain('"answer"'); };
  const buzz = (g: Game, k: string, now: number, n = 0) => { act(g, k, { t: 'buzz', n }, now); act(g, k, { t: 'said', n }, now); };

  it('shows nobody the answer until the reveal, while others add different answers', () => {
    const g = begin(4); hidden(g, 4000);
    act(g, 'k3', { t: 'buzz', n: 0 }, 5000); act(g, 'k2', { t: 'buzz', n: 0 }, 5000); expect(g.buzz).toBe(3); hidden(g, 5000);
    act(g, 'k2', { t: 'said', n: 0 }, 5500); act(g, 'k1', { t: 'reveal', n: 0 }, 5500); expect(g.phase).toBe('buzzed');
    tick(g, 5000 + TIMES.say); expect(g.phase).toBe('steal'); expect(nextTick(g)).toBeNull(); hidden(g, 16_000);
    act(g, 'k3', { t: 'buzz', n: 0 }, 16_000); expect(g.phase).toBe('steal'); // one answer each
    buzz(g, 'k2', 16_000); expect(g.order).toEqual([3, 2]); hidden(g, 16_000);
    act(g, 'k4', { t: 'reveal', n: 0 }, 17_000); expect(g.phase).toBe('steal'); // host only
    act(g, 'k1', { t: 'reveal', n: 0 }, 17_000); expect(view(g, 'k4', 17_000).q!.answer).toBe(g.asked[0].answer);
    act(g, 'k2', { t: 'vote', n: 0, id: 2 }, 17_000); act(g, 'k1', { t: 'vote', n: 0, id: 4 }, 17_000); expect(g.votes).toEqual({}); // not yourself, not someone who didn't answer
    for (const k of ['k1', 'k3', 'k4']) act(g, k, { t: 'vote', n: 0, id: 2 }, 17_000);
    expect(g.phase).toBe('result'); expect(g.players.map((p) => p.score)).toEqual([0, 100, 0, 0]);
  });

  it('gives ties to the earliest buzz, and nothing for a miss, no votes or no buzz', () => {
    let g = begin(2); buzz(g, 'k2', 4000); buzz(g, 'k1', 4000); act(g, 'k1', { t: 'reveal', n: 0 }, 5000);
    act(g, 'k1', { t: 'vote', n: 0, id: 2 }, 5000); act(g, 'k2', { t: 'vote', n: 0, id: 1 }, 5000); expect(g.players.map((p) => p.score)).toEqual([0, 100]);
    g = begin(2); buzz(g, 'k2', 4000); act(g, 'k1', { t: 'reveal', n: 0 }, 5000); act(g, 'k1', { t: 'vote', n: 0, id: 0 }, 5000);
    expect(g.phase).toBe('result'); expect(g.players[1].score).toBe(0);
    g = begin(3); buzz(g, 'k2', 4000); act(g, 'k1', { t: 'reveal', n: 0 }, 5000); g = tick(g, nextTick(g)!); expect(g.phase).toBe('result'); expect(g.buzz).toBe(0);
    g = begin(3); g = tick(g, nextTick(g)!); expect(g.phase).toBe('result'); expect(g.order).toEqual([]);
  });

  it('plays to the podium with double points last, and one player can play alone', () => {
    let g = begin(1), now = TIMES.ready;
    for (let n = 0; n < 5; n++) {
      buzz(g, 'k1', now, n); act(g, 'k1', { t: 'reveal', n }, now); act(g, 'k1', { t: 'vote', n, id: 1 }, now); expect(g.phase).toBe('result');
      act(g, 'k1', { t: 'next' }, now);
      if (n < 4) { act(g, 'k1', { t: 'next' }, now); now += TIMES.ready; g = tick(g, now); }
    }
    expect(g.phase).toBe('podium'); expect(g.players[0].score).toBe(600);
    act(g, 'k1', { t: 'again' }, now); expect(g.phase).toBe('lobby');
  });

  it('balances teams, puts late joiners on the smallest, and lets the host move people', () => {
    const g = fresh(); add(g, 7);
    act(g, 'k1', { t: 'teams', v: 3 }, 0); expect(sizes(g)).toEqual([2, 2, 3]);
    join(g, 'k8', 'P8', 0, 0); join(g, 'k9', 'P9', 0, 0); expect(sizes(g)).toEqual([3, 3, 3]);
    const to = (g.players[1].team + 1) % 3;
    act(g, 'k1', { t: 'move', id: 2, v: to }, 0); expect(g.players[1].team).toBe(to);
    act(g, 'k2', { t: 'move', id: 2, v: 0 }, 0); expect(g.players[1].team).toBe(to);
  });

  it('passes the host on, removes players, and resets once everyone has gone', () => {
    let g = fresh(); add(g, 3);
    act(g, 'k1', { t: 'kick', id: 3 }, 0); act(g, 'k1', { t: 'kick', id: 2 }, 0); expect(g.players).toHaveLength(1);
    for (const k of ['k2', 'k3']) expect(join(g, k, k, 0, 0).player).toBeTruthy(); // kicked players can scan and come back
    offline(g, 'k1', 1000); g = tick(g, 1000 + TIMES.hostGone); expect(g.host).toBe(4);
    offline(g, 'k2', 30_000); offline(g, 'k3', 30_000); g = tick(g, 30_000); g = tick(g, 30_000 + TIMES.empty);
    expect(g.players).toHaveLength(0); expect(nextTick(g)).toBeNull();
  });

  it('only asks from the chosen categories and keeps at least one', () => {
    const g = fresh(); add(g, 1);
    for (let i = 0; i < CATS.length; i++) if (i !== 2) act(g, 'k1', { t: 'cat', v: i }, 0);
    act(g, 'k1', { t: 'cat', v: 2 }, 0); expect(g.cats).toEqual([CATS[2]]);
    act(g, 'k1', { t: 'rounds', v: 15 }, 0);
    for (let r = 0; r < 2; r++) { act(g, 'k1', { t: 'start' }, 0); expect(g.asked).toHaveLength(15); expect(new Set(g.asked.map((q) => q.text)).size).toBe(15); expect(g.asked.every((q) => q.cat === CATS[2])).toBe(true); g.phase = 'lobby'; }
  });

  it('lets one person run the game for everybody on one phone', () => {
    let g = fresh(); g.open = true; join(g, 'k1', '', 0, 0, true);
    expect(g.players).toHaveLength(0); expect(view(g, 'k1', 0).you?.id).toBe(view(g, 'k1', 0).host); // in charge, not playing
    act(g, 'k1', { t: 'start' }, 0); expect(g.phase).toBe('lobby'); // nobody to play yet
    g = tick(g, 10 * 60_000); expect(g.open).toBe(true); // still here, so the room stays open while names go in
    for (const name of ['Ann', 'Ben', 'Cat', '']) act(g, 'k1', { t: 'add', name, av: 1 }, 0);
    expect(g.players.map((p) => p.name)).toEqual(['Ann', 'Ben', 'Cat']);
    expect(join(g, 'k9', 'Zed', 0, 0, true).error).toMatch(/one phone/); act(g, 'k9', { t: 'start' }, 0); expect(g.phase).toBe('lobby');
    act(g, 'k1', { t: 'start' }, 0); g = tick(g, TIMES.ready); expect(g.phase).toBe('question'); expect(nextTick(g)).toBeNull(); // time to read it out
    act(g, 'k1', { t: 'buzz', n: 0, as: 2 }, 90_000); act(g, 'k1', { t: 'said', n: 0 }, 90_000);
    act(g, 'k1', { t: 'buzz', n: 0, as: 3 }, 90_500); act(g, 'k1', { t: 'said', n: 0 }, 90_500);
    expect(g.order).toEqual([2, 3]); expect(JSON.stringify(view(g, 'k1', 90_500))).not.toContain('"answer"');
    act(g, 'k1', { t: 'reveal', n: 0 }, 91_000); expect(nextTick(g)).toBeNull();
    act(g, 'k1', { t: 'vote', n: 0, id: 1 }, 91_000); expect(g.phase).toBe('judge'); // Ann didn't answer
    act(g, 'k1', { t: 'vote', n: 0, id: 3 }, 91_000); expect(g.players.map((p) => p.score)).toEqual([0, 0, 100]);
    for (const p of g.players) offline(g, p.key, 92_000);
    g.ownerOn = false; g = tick(g, 92_000);
    join(g, 'k1', '', 0, 93_000); expect(g.players.every((p) => p.on)).toBe(true); // the phone was locked and came back
    act(g, 'k1', { t: 'leave' }, 94_000); expect(g.players).toHaveLength(0); expect(g.one).toBe(false);
  });

  it('starts clean when everyone has left mid-game', () => {
    let g = begin(2); g.open = true; act(g, 'k1', { t: 'leave' }, 4000); act(g, 'k2', { t: 'leave' }, 4000);
    g = tick(g, 4000); expect(g.phase).toBe('lobby'); expect(g.used).toHaveLength(5); expect(g.open).toBe(true);
    g = tick(g, nextTick(g)!); expect(g.open).toBe(false); expect(nextTick(g)).toBeNull(); // then closes if nobody comes back
  });

  it('carries on when the answerer leaves or a voter drops out', () => {
    let g = begin(3); act(g, 'k2', { t: 'buzz', n: 0 }, 4000); act(g, 'k2', { t: 'leave' }, 4100); expect(g.phase).toBe('question');
    g = begin(3); buzz(g, 'k2', 4000); act(g, 'k1', { t: 'reveal', n: 0 }, 5000);
    act(g, 'k1', { t: 'vote', n: 0, id: 2 }, 5000); expect(g.phase).toBe('judge');
    offline(g, 'k3', 5100); g = tick(g, 5100); expect(g.phase).toBe('result'); expect(g.players[1].score).toBe(100);
  });
});
