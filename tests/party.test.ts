import { describe, expect, it } from 'vitest';
import { act, fresh, join, nextTick, offline, points, tick, view, TIMES, type Game } from '../worker/party-game';
import { QUESTIONS } from '../worker/party-questions';

const add = (g: Game, n: number, now = 0) => { for (let i = 1; i <= n; i++) join(g, `k${i}`, `P${i}`, i, now); };
const sizes = (g: Game) => Array.from({ length: g.teams }, (_, t) => g.players.filter((p) => p.team === t).length).sort();

describe('party quiz', () => {
  it('has well-formed, unique questions', () => {
    expect(QUESTIONS.length).toBe(120);
    expect(new Set(QUESTIONS.map((q) => q.text)).size).toBe(120);
    for (const q of QUESTIONS) { expect(q.wrong, q.text).toHaveLength(3); expect(new Set([q.right, ...q.wrong]).size, q.text).toBe(4); }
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

  it('plays a full game, scores by speed, and hides the answer until the reveal', () => {
    let g = fresh(); add(g, 2);
    act(g, 'k2', { t: 'start' }, 0); expect(g.phase).toBe('lobby'); // only the host can start
    act(g, 'k1', { t: 'rounds', v: 5 }, 0); act(g, 'k1', { t: 'start' }, 0);
    let now = 0;
    for (let n = 0; n < 5; n++) {
      expect(view(g, 'k1', now).q).not.toHaveProperty('text');
      now = nextTick(g)!; g = tick(g, now); expect(g.phase).toBe('question');
      expect(view(g, 'k1', now).q).not.toHaveProperty('right');
      const { right } = g.asked[n];
      act(g, 'k1', { t: 'pick', n, i: right }, now + 1000);
      expect(view(g, 'k2', now).players[0].done).toBe(true);
      act(g, 'k1', { t: 'pick', n, i: (right + 1) % 4 }, now + 1100); // no changing your mind
      act(g, 'k2', { t: 'pick', n, i: n ? right : (right + 1) % 4 }, now + 9000);
      expect(g.phase).toBe('reveal'); // ends early once everyone has answered
      now = nextTick(g)!; g = tick(g, now);
      if (n < 4) { now = nextTick(g)!; g = tick(g, now); }
    }
    expect(g.phase).toBe('podium');
    expect(g.players[0].score).toBeGreaterThan(g.players[1].score);
    act(g, 'k1', { t: 'again' }, now); expect(g.phase).toBe('lobby');
  });

  it('gives more for speed, streaks and the last question', () => {
    expect(points(0, 10_000, 1, false)).toBe(1000);
    expect(points(10_000, 10_000, 1, false)).toBe(500);
    expect(points(0, 10_000, 9, false)).toBe(1300);
    expect(points(0, 10_000, 1, true)).toBe(2000);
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
    act(g, 'k1', { t: 'kick', id: 3 }, 0); expect(join(g, 'k3', 'P3', 0, 0).error).toBeTruthy();
    offline(g, 'k1', 1000); g = tick(g, 1000 + TIMES.hostGone); expect(g.host).toBe(2);
    offline(g, 'k2', 30_000); g = tick(g, 30_000); g = tick(g, 30_000 + TIMES.empty);
    expect(g.players).toHaveLength(0); expect(nextTick(g)).toBeNull();
  });

  it('does not wait for someone who dropped out', () => {
    let g = fresh(); add(g, 2); act(g, 'k1', { t: 'start' }, 0); g = tick(g, TIMES.ready);
    act(g, 'k1', { t: 'pick', n: 0, i: 0 }, 5000); expect(g.phase).toBe('question');
    offline(g, 'k2', 6000); g = tick(g, 6000); expect(g.phase).toBe('reveal');
  });
});
