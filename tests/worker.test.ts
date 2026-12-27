// The accounts Worker against an in-memory SQLite database standing in for D1.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import worker, { _resetPassTries, _resetPhraseIds, _resetContact } from '../worker/index';
import { _resetTries, _resetSignups } from '../worker/auth';
import type { State } from '../src/lib/store';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql: string, args: unknown[] = []): any => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async () => (db.prepare(sql).get(...(args as never[])) as unknown) ?? null,
    run: async () => db.prepare(sql).run(...(args as never[])),
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) }),
  });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: { run: () => Promise<unknown> }[]) => { for (const x of s) await x.run(); } };
}

const ORIGIN = 'https://istikan.test';
const state = (cards: Record<string, number>, settingsAt = 0): State => ({
  v: 1, settings: { show: 'both', fade: false, target: 20, hideInstall: false, heron: true, phoneKeyboard: false }, settingsAt,
  cards: Object.fromEntries(Object.entries(cards).map(([k, n]) => [k, { box: n, due: 0, lapses: 0, history: Array.from({ length: n }, (_, i) => [i + 1, 1]) }])) as State['cards'],
  lessons: {}, units: {}, days: {}, lastBackup: 0, streak: { last: '', days: 0 },
});

let env: { DB: ReturnType<typeof fakeD1>; SESSION_SECRET: string; REVIEW_PASSCODE?: string };
beforeEach(() => { env = { DB: fakeD1(), SESSION_SECRET: 'test-secret' }; _resetTries(); _resetPassTries(); _resetSignups(); _resetPhraseIds(); _resetContact(); vi.unstubAllGlobals(); });

const call = (path: string, body?: unknown, cookie = '', origin = ORIGIN) => worker.fetch(new Request(ORIGIN + path, {
  method: body === undefined ? 'GET' : 'POST',
  headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
}), env as never);
const cookieOf = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0];

describe('accounts worker', () => {
  it('signs up, then logs in on a second device and both end up with all progress', async () => {
    const pc = await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river', state: state({ a: 3 }) });
    expect(pc.status).toBe(200);
    const pcCookie = cookieOf(pc);
    expect(pc.headers.get('set-cookie')).toMatch(/HttpOnly; Secure/);

    const phone = await call('/api/login', { name: 'Sami', password: 'tea glass river', state: state({ b: 1 }) });
    expect(phone.status).toBe(200);
    const merged = (await phone.json() as { state: State }).state;
    expect(Object.keys(merged.cards).sort()).toEqual(['a', 'b']);

    const back = await call('/api/sync', { state: state({ a: 2 }) }, pcCookie);
    const pcState = (await back.json() as { state: State }).state;
    expect(pcState.cards.a.history.length).toBe(3);
    expect(Object.keys(pcState.cards).sort()).toEqual(['a', 'b']);
  });

  it('refuses a wrong password, a taken name and a weak password', async () => {
    await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river' });
    expect((await call('/api/login', { name: 'sami', password: 'wrong password!' })).status).toBe(401);
    expect((await call('/api/signup', { t: 5000, name: 'sami', password: 'another long one' })).status).toBe(409);
    expect((await call('/api/signup', { t: 5000, name: 'sam', password: 'short' })).status).toBe(400);
    expect((await call('/api/signup', { t: 5000, name: 'sam', password: 'password123' })).status).toBe(400);
  });

  it('needs a valid cookie to sync', async () => {
    expect((await call('/api/sync', { state: state({}) })).status).toBe(401);
    expect((await call('/api/sync', { state: state({}) }, 'ist_session=sami.99999999999999.abc')).status).toBe(401);
  });

  it('refuses requests from other sites', async () => {
    expect((await call('/api/login', { name: 'x', password: 'y' }, '', 'https://evil.example')).status).toBe(403);
  });

  it('logs out by clearing the cookie', async () => {
    const r = await call('/api/logout', {});
    expect(r.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  });

  it('slows down repeated wrong passwords', async () => {
    await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river' });
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await call('/api/login', { name: 'sami', password: 'nope nope nope' })).status;
    expect(last).toBe(429);
  }, 20_000);

  it('keeps a display name, defaults to the username, and lets it be changed', async () => {
    const r = await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river', display: '  Sami   <b>K</b> ' });
    expect((await r.json() as { display: string }).display).toBe('Sami b K /b');
    const cookie = cookieOf(r);
    expect((await (await call('/api/me', undefined, cookie)).json() as { display: string }).display).toBe('Sami b K /b');
    const changed = await call('/api/profile', { display: 'Sami K' }, cookie);
    expect((await changed.json() as { display: string }).display).toBe('Sami K');
    const login = await call('/api/login', { name: 'sami', password: 'tea glass river' });
    expect((await login.json() as { display: string }).display).toBe('Sami K');
    const cleared = await call('/api/profile', { display: '   ' }, cookie);
    expect((await cleared.json() as { display: string }).display).toBe('sami');
    expect((await call('/api/profile', { display: 'x' })).status).toBe(401);
  });

  it('exports your data, and deletes the account only with the right password', async () => {
    const r = await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river', state: state({ a: 1 }) });
    const cookie = cookieOf(r);
    const out = await (await call('/api/export', undefined, cookie)).json() as { username: string; progress: State };
    expect(out.username).toBe('sami');
    expect(Object.keys(out.progress.cards)).toEqual(['a']);
    expect((await call('/api/export')).status).toBe(401);
    expect((await call('/api/delete', { password: 'wrong password!' }, cookie)).status).toBe(401);
    expect((await call('/api/delete', { password: 'tea glass river' }, cookie)).status).toBe(200);
    expect((await call('/api/me', undefined, cookie)).status).toBe(401);
    expect((await call('/api/login', { name: 'sami', password: 'tea glass river' })).status).toBe(401);
    expect((await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river' })).status).toBe(200);
  });

  it('refuses non-JSON bodies, oversized states and too many requests', async () => {
    const bad = await worker.fetch(new Request(ORIGIN + '/api/login', { method: 'POST', headers: { 'content-type': 'text/plain', origin: ORIGIN }, body: '{}' }), env as never);
    expect(bad.status).toBe(415);
    const r = await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river' });
    const big: State = state({}); for (let i = 0; i < 5100; i++) big.cards['c' + i] = { box: 1, due: 0, history: [] } as never;
    const synced = await call('/api/sync', { state: big }, cookieOf(r));
    expect(((await synced.json()) as { state: State | null }).state?.cards['c1']).toBeUndefined();
    let calls = 0;
    env = { ...env, API_LIMIT: { limit: async () => ({ success: ++calls <= 2 }) } } as never;
    expect((await call('/api/me', undefined, cookieOf(r))).status).toBe(200);
    expect((await call('/api/me', undefined, cookieOf(r))).status).toBe(200);
    expect((await call('/api/me', undefined, cookieOf(r))).status).toBe(429);
  });
  it('takes answer reports only from accounts, once per account per answer, within a daily allowance', async () => {
    const r = { phrase: 'greet-afya', kind: 'arabizi', answer: ' ya3teek  il 3afia ' };
    expect((await call('/api/report', { reports: [r] })).status).toBe(401);
    const a = cookieOf(await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river' }));
    const b = cookieOf(await call('/api/signup', { t: 5000, name: 'noor', password: 'river tea glass' }));
    expect((await call('/api/report', { reports: [r, r] }, a)).status).toBe(200);
    expect((await call('/api/report', { reports: [r] }, a)).status).toBe(200);
    let row = await env.DB.prepare('SELECT answer, n FROM reports').first() as { answer: string; n: number };
    expect(row).toEqual({ answer: 'ya3teek il 3afia', n: 1 });
    await call('/api/report', { reports: [r] }, b);
    row = await env.DB.prepare('SELECT answer, n FROM reports').first() as { answer: string; n: number };
    expect(row.n).toBe(2);
    const votes = await env.DB.prepare('SELECT voter FROM report_votes').all() as { results: { voter: string }[] };
    expect(votes.results.every((v) => !v.voter.includes('sami') && v.voter.length === 32)).toBe(true);
    expect((await call('/api/report', { reports: [{ phrase: 'x; DROP', kind: 'arabizi', answer: 'a' }] }, a)).status).toBe(400);
    expect((await call('/api/report', { reports: [{ ...r, kind: 'other' }] }, a)).status).toBe(400);
    expect((await call('/api/report', { reports: [r] }, a, 'https://evil.test')).status).toBe(403);
    // 30 a day per account; the rest are accepted and dropped.
    for (let i = 0; i < 4; i++) await call('/api/report', { reports: Array.from({ length: 10 }, (_, j) => ({ ...r, answer: `try ${i} ${j}` })) }, a);
    const mine = await env.DB.prepare('SELECT COUNT(*) AS c FROM report_votes').first() as { c: number };
    expect(mine.c).toBe(30 + 1); // 30 from sami (1 earlier + 29 more), 1 from noor
    // Deleting the account removes its votes.
    await call('/api/delete', { password: 'tea glass river' }, a);
    const left = await env.DB.prepare('SELECT COUNT(*) AS c FROM report_votes').first() as { c: number };
    expect(left.c).toBe(1);
  });

  it('only accepts reports for phrases the site has', async () => {
    (env as never as { ASSETS: unknown }).ASSETS = { fetch: async () => Response.json(['greet-afya']) };
    _resetPhraseIds();
    const a = cookieOf(await call('/api/signup', { t: 5000, name: 'sami', password: 'tea glass river' }));
    expect((await call('/api/report', { reports: [{ phrase: 'made-up', kind: 'arabizi', answer: 'x' }] }, a)).status).toBe(400);
    expect((await call('/api/report', { reports: [{ phrase: 'greet-afya', kind: 'arabizi', answer: 'x' }] }, a)).status).toBe(200);
  });

  it('refuses sign-ups from bots: hidden field filled, or sent too fast', async () => {
    expect((await call('/api/signup', { t: 5000, website: 'http://spam.test', name: 'bot1', password: 'tea glass river' })).status).toBe(400);
    expect((await call('/api/signup', { t: 300, name: 'bot2', password: 'tea glass river' })).status).toBe(400);
    expect((await call('/api/signup', { name: 'bot3', password: 'tea glass river' })).status).toBe(400);
    const n = await env.DB.prepare('SELECT COUNT(*) AS c FROM users').first() as { c: number };
    expect(n.c).toBe(0);
    expect((await call('/api/signup', { t: 5000, website: '', name: 'person', password: 'tea glass river' })).status).toBe(200);
  });

  it('counts add up per day, event and course, store nothing else, and refuse anything unknown', async () => {
    for (let i = 0; i < 3; i++) expect((await call('/api/count', { event: 'start-opened', dialect: 'iraqi-baghdadi' })).status).toBe(200);
    await call('/api/count', { event: 'start-opened', dialect: 'saudi-najdi', name: 'sami' });
    expect((await call('/api/count', { event: 'made-up', dialect: 'iraqi-baghdadi' })).status).toBe(400);
    expect((await call('/api/count', { event: 'start-opened', dialect: 'x' })).status).toBe(400);
    expect((await call('/api/count', { event: 'start-opened', dialect: 'iraqi-baghdadi' }, '', 'https://evil.test')).status).toBe(403);
    const { results } = await env.DB.prepare('SELECT * FROM counts ORDER BY dialect').all();
    const day = new Date().toISOString().slice(0, 10);
    expect(results.map((r: object) => ({ ...r }))).toEqual([{ day, event: 'start-opened', dialect: 'iraqi-baghdadi', n: 3 }, { day, event: 'start-opened', dialect: 'saudi-najdi', n: 1 }]);
  });

  it('contact form: stores the message, emails it, and refuses bots and junk', async () => {
    const sent: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => { sent.push({ url, body: JSON.parse(init.body) }); return new Response('{}', { status: 200 }); });
    (env as never as Record<string, string>).RESEND_API_KEY = 're_test';
    (env as never as Record<string, string>).CONTACT_TO = 'owner@example.com';
    const msg = { t: 5000, email: 'learner@example.com', message: 'The phrase for thank you looks wrong.' };
    expect((await call('/api/contact', msg)).status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://api.resend.com/emails');
    expect(sent[0].body.to).toEqual(['owner@example.com']);
    expect(sent[0].body.reply_to).toBe('learner@example.com');
    const row = await env.DB.prepare('SELECT reply, message, emailed FROM messages').first();
    expect(row).toEqual({ reply: 'learner@example.com', message: 'The phrase for thank you looks wrong.', emailed: 1 });
    // bots and junk
    expect((await call('/api/contact', { ...msg, website: 'x' })).status).toBe(400);
    expect((await call('/api/contact', { ...msg, t: 200 })).status).toBe(400);
    expect((await call('/api/contact', { ...msg, message: 'hi' })).status).toBe(400);
    expect((await call('/api/contact', { ...msg, email: 'not an email' })).status).toBe(400);
    expect((await call('/api/contact', msg, '', 'https://evil.test')).status).toBe(403);
    // 5 an hour from one address
    for (let i = 0; i < 4; i++) await call('/api/contact', msg);
    expect((await call('/api/contact', msg)).status).toBe(429);
    expect(sent).toHaveLength(5);
    delete (env as never as Record<string, string>).RESEND_API_KEY;
    delete (env as never as Record<string, string>).CONTACT_TO;
  });

  it('contact form keeps the message even when email is not set up', async () => {
    expect((await call('/api/contact', { t: 5000, message: 'No email given, just a note.' })).status).toBe(200);
    const row = await env.DB.prepare('SELECT reply, emailed FROM messages').first();
    expect(row).toEqual({ reply: '', emailed: 0 });
  });

  it('lets a classroom sign up from one address, but not endlessly', async () => {
    for (let i = 0; i < 30; i++) expect((await call('/api/signup', { t: 5000, name: `pupil${i}`, password: 'tea glass river' })).status).toBe(200);
    for (let i = 30; i < 40; i++) await call('/api/signup', { t: 5000, name: `pupil${i}`, password: 'tea glass river' });
    expect((await call('/api/signup', { t: 5000, name: 'pupil99', password: 'tea glass river' })).status).toBe(429);
  });
});

describe('native-speaker questionnaire', () => {
  const D = 'saudi-najdi';
  it('is closed until REVIEW_PASSCODE is set, and refuses a wrong passcode', async () => {
    expect((await call('/api/verify/unlock', { dialect: D, passcode: 'x' })).status).toBe(503);
    env.REVIEW_PASSCODE = 'long tea passcode';
    expect((await call('/api/verify/unlock', { dialect: D, passcode: 'admin' })).status).toBe(401);
    expect((await call('/api/verify/results', { dialect: D, passcode: 'admin' })).status).toBe(401);
    expect((await call('/api/verify/unlock', { dialect: D, passcode: 'long tea passcode' })).status).toBe(200);
    for (let i = 0; i < 6; i++) await call('/api/verify/unlock', { dialect: D, passcode: 'guess' + i });
    expect((await call('/api/verify/unlock', { dialect: D, passcode: 'long tea passcode' })).status).toBe(429);
  }, 20000);

  it('stores answers, needs a note when incorrect, and replaces a resent answer', async () => {
    env.REVIEW_PASSCODE = 'pc';
    const base = { dialect: D, passcode: 'pc', reviewer: 'Abu Fahad' };
    const noNote = await call('/api/verify/submit', { ...base, answers: [{ phrase: 'sa-mai', verdict: 'wrong', note: ' ' }] });
    expect(noNote.status).toBe(400);
    expect((await noNote.json() as { missing: string[] }).missing).toEqual(['sa-mai']);
    expect((await call('/api/verify/submit', { ...base, reviewer: '', answers: [{ phrase: 'sa-mai', verdict: 'right' }] })).status).toBe(400);
    const ok = await call('/api/verify/submit', { ...base, answers: [
      { phrase: 'sa-mai', verdict: 'wrong', note: 'We say <b>moya</b>', shown: 'مَيّ mai' },
      { phrase: 'sa-shahi', verdict: 'right', note: 'ignored' },
      { phrase: 'BAD ID', verdict: 'right' },
    ] });
    expect(ok.status).toBe(200);
    expect((await ok.json() as { stored: number }).stored).toBe(2);
    await call('/api/verify/submit', { ...base, answers: [{ phrase: 'sa-shahi', verdict: 'wrong', note: 'chai' }] });
    const res = await call('/api/verify/results', { dialect: D, passcode: 'pc' });
    const rows = (await res.json() as { results: { phrase: string; verdict: string; note: string }[] }).results;
    expect(rows.map((r) => [r.phrase, r.verdict, r.note])).toEqual([['sa-mai', 'wrong', 'We say  b moya /b'.replace(/\s+/g, ' ')], ['sa-shahi', 'wrong', 'chai']]);
  });
});
