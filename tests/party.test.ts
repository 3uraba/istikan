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

  it('lets only the first to buzz answer, and hides the answer until it is marked right', () => {
    const g = begin(4);
    act(g, 'k3', { t: 'buzz', n: 0 }, 5000); act(g, 'k2', { t: 'buzz', n: 0 }, 5000);
    expect(g.phase).toBe('buzzed'); expect(g.buzz).toBe(3); expect(nextTick(g)).toBeNull(); // no rush while they talk
    expect(view(g, 'k1', 5000).q).not.toHaveProperty('answer');
    expect(view(g, 'k1', 5000).q!.peek).toBe(g.asked[0].answer); expect(view(g, 'k3', 5000).q).not.toHaveProperty('peek'); expect(view(g, 'k2', 5000).q).not.toHaveProperty('peek'); expect(view(g, null, 5000).q).not.toHaveProperty('peek');
    act(g, 'k3', { t: 'mark', n: 0, ok: true }, 6000); expect(g.phase).toBe('buzzed'); // the checker only
    act(g, 'k1', { t: 'mark', n: 0, ok: true }, 6000); expect(view(g, 'k1', 6000).q!.answer).toBe(g.asked[0].answer);
    act(g, 'k3', { t: 'vote', n: 0, ok: true }, 6100); expect(g.votes).toEqual({}); // no voting for yourself
    act(g, 'k1', { t: 'vote', n: 0, ok: true }, 6200); expect(g.phase).toBe('judge');
    act(g, 'k2', { t: 'vote', n: 0, ok: true }, 6300); expect(g.phase).toBe('result'); // 2 of 3 agree
    expect(g.players.map((p) => p.score)).toEqual([0, 0, 100, 0]);
  });

  it('gives nothing for a wrong answer, no votes, or no buzz', () => {
    let g = begin(3);
    act(g, 'k2', { t: 'buzz', n: 0 }, 4000); act(g, 'k1', { t: 'mark', n: 0, ok: true }, 5000);
    act(g, 'k1', { t: 'vote', n: 0, ok: false }, 5000); act(g, 'k3', { t: 'vote', n: 0, ok: false }, 5000);
    expect(g.phase).toBe('result'); expect(g.players[1].score).toBe(0);
    g = begin(3); act(g, 'k2', { t: 'buzz', n: 0 }, 4000); act(g, 'k1', { t: 'mark', n: 0, ok: true }, 5000);
    g = tick(g, nextTick(g)!); expect(g.phase).toBe('result'); expect(g.players[1].score).toBe(0);
    g = begin(3); g = tick(g, nextTick(g)!); expect(g.phase).toBe('result'); expect(g.buzz).toBe(0);
  });

  it('plays to the podium with double points last, and one player can play alone', () => {
    let g = begin(1), now = TIMES.ready;
    for (let n = 0; n < 5; n++) {
      act(g, 'k1', { t: 'buzz', n }, now); act(g, 'k1', { t: 'mark', n, ok: true }, now); act(g, 'k1', { t: 'vote', n, ok: true }, now);
      expect(g.phase).toBe('result');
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

  it('gives the others a go after a wrong answer, keeping the answer hidden', () => {
    let g = begin(4);
    act(g, 'k1', { t: 'buzz', n: 0 }, 4000); // the host answers, so somebody else checks
    expect(g.checker).toBe(2); expect(view(g, 'k1', 4000).q).not.toHaveProperty('peek');
    act(g, 'k2', { t: 'mark', n: 0, ok: false }, 5000); expect(g.phase).toBe('question'); expect(nextTick(g)).toBe(20_000);
    for (const k of ['k1', 'k2', 'k3']) expect(view(g, k, 5000).q).not.toHaveProperty('answer');
    act(g, 'k1', { t: 'buzz', n: 0 }, 5100); act(g, 'k2', { t: 'buzz', n: 0 }, 5100); expect(g.phase).toBe('question'); // both out
    act(g, 'k3', { t: 'buzz', n: 0 }, 5200); expect(g.checker).toBe(2);
    offline(g, 'k2', 5300); g = tick(g, 5300); expect(g.checker).toBe(1); // replaced by someone already out
    act(g, 'k1', { t: 'mark', n: 0, ok: false }, 5400); expect(g.phase).toBe('question');
    act(g, 'k4', { t: 'buzz', n: 0 }, 5500); act(g, 'k1', { t: 'mark', n: 0, ok: false }, 5600);
    expect(g.phase).toBe('result'); expect(g.players.every((p) => p.score === 0)).toBe(true); // nobody left to try
  });

  it('only asks from the chosen categories and keeps at least one', () => {
    const g = fresh(); add(g, 1);
    for (let i = 0; i < CATS.length; i++) if (i !== 2) act(g, 'k1', { t: 'cat', v: i }, 0);
    act(g, 'k1', { t: 'cat', v: 2 }, 0); expect(g.cats).toEqual([CATS[2]]);
    act(g, 'k1', { t: 'rounds', v: 15 }, 0);
    for (let r = 0; r < 2; r++) { act(g, 'k1', { t: 'start' }, 0); expect(g.asked).toHaveLength(15); expect(new Set(g.asked.map((q) => q.text)).size).toBe(15); expect(g.asked.every((q) => q.cat === CATS[2])).toBe(true); g.phase = 'lobby'; }
  });

  it('starts clean when everyone has left mid-game', () => {
    let g = begin(2); act(g, 'k1', { t: 'leave' }, 4000); act(g, 'k2', { t: 'leave' }, 4000);
    g = tick(g, 4000); expect(g.phase).toBe('lobby'); expect(g.used).toHaveLength(5);
  });

  it('carries on when the answerer leaves or a voter drops out', () => {
    let g = begin(3);
    act(g, 'k2', { t: 'buzz', n: 0 }, 4000); act(g, 'k2', { t: 'leave' }, 4100); expect(g.phase).toBe('question'); // k3 can still try
    g = begin(3); act(g, 'k2', { t: 'buzz', n: 0 }, 4000); act(g, 'k1', { t: 'mark', n: 0, ok: true }, 5000);
    act(g, 'k1', { t: 'vote', n: 0, ok: true }, 5000); expect(g.phase).toBe('judge');
    offline(g, 'k3', 5100); g = tick(g, 5100); expect(g.phase).toBe('result'); expect(g.players[1].score).toBe(100);
  });
});
