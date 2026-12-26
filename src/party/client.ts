// The party quiz on each device: a player's phone or the big screen. The room (worker/party.ts) sends the whole state
// after every change; this file draws it. The stage is only redrawn when its HTML differs.
import { renderSVG } from 'uqr';
import { AVATARS, avatar } from './avatar';
import type { View } from '../../worker/party-game';

type P = View['players'][number];
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T & HTMLElement>(s)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n: number) => n.toLocaleString('en-GB');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TEAMS = [{ n: 'Red Rockets', c: 'red' }, { n: 'Blue Bandits', c: 'blue' }, { n: 'Green Goblins', c: 'green' }, { n: 'Yellow Yetis', c: 'sun' }];

const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
const key = store.get('party:key') ?? newKey();
store.set('party:key', key);
const query = new URLSearchParams(location.search);
const asCode = (s: string | null) => (s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
let room = asCode(query.get('room'));
if (room.length !== 4) room = '';
let typed = ''; // a code being typed on the join screen
const roomUrl = () => `${location.origin}/party/?room=${room}`;
const plainUrl = () => roomUrl().replace(/^https?:\/\//, '');
/** Keeps the room in the address, so a reload or a copied link lands in the same place. */
function setRoom(code: string) { room = code; history.replaceState(null, '', code ? `?room=${code}` : location.pathname); }

let role: 'none' | 'player' | 'tv' = 'none';
let name = store.get('party:name') ?? '';
let av = Number(store.get('party:av') ?? Math.floor(Math.random() * AVATARS));
let state: View | null = null;
let ends = 0;
let error = '';
let busy = false;
let onePhone = false; // asked for when making the room; after that the room knows
let adding = ''; // a name being typed on the one-phone lobby
let changed = 0; // when the current moment began, so a frantic extra tap can't press the button that replaces the buzzer
const seen = new Set<number>();

/* ---------- connection ---------- */
let ws: WebSocket | null = null, heard = 0, tries = 0, retry = 0;
let works = false; // whether this socket has delivered anything
let gotState = 0, rev = 0, joined = false, posting = false;
const offlineNote = (on: boolean) => { $('.net').hidden = !on; };

const waiting = new Set<string>(); // taps the room hasn't confirmed yet
function take(m: Record<string, any>) {
  if (m.t === 'ack') { waiting.delete(m.mid); return; }
  if (role === 'none') return;
  if (m.t === 'out') { error = m.why; if (m.gone || !m.why) setRoom(''); stop(); return; }
  if (m.t !== 'state') return;
  gotState = performance.now(); joined = true; offlineNote(false);
  if (m.rev < rev) return; // an older reply overtaken by a newer one
  rev = m.rev; receive(m as View);
}

/** Sends a tap. If it isn't confirmed within a second, sends it again as a plain request; the room counts it once. */
function send(m: Record<string, unknown>) {
  const mid = newKey().slice(0, 12), msg = { ...m, mid };
  if (ws?.readyState !== 1 || !works) { void post(msg); return; }
  waiting.add(mid);
  ws.send(JSON.stringify(msg));
  setTimeout(() => { if (waiting.delete(mid) && role !== 'none') { drop(); void post(msg); } }, 900);
}
/** Talks to the room without the socket: does a tap, or just fetches the latest state. */
async function post(m?: Record<string, unknown>, again = 2): Promise<void> {
  if (role === 'none' || (!m && posting)) return;
  const where = room, c = new AbortController(), t = setTimeout(() => c.abort(), 5000);
  posting = true;
  try {
    const r = await fetch(`/api/party?room=${room}`, { method: 'POST', signal: c.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, name, av, one: onePhone, join: !joined, tv: role === 'tv', m }) });
    const d = await r.json();
    if (where === room) take(d);
  } catch { offlineNote(true); if (m && again) setTimeout(() => void post(m, again - 1), 800); } finally { clearTimeout(t); posting = false; }
}
/** Gives up on a socket that has gone quiet and opens another. */
function drop() { const s = ws; works = false; reconnect(); s?.close(); }

function connect() {
  clearTimeout(retry);
  if (role === 'none') return;
  const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/party?room=${room}`);
  ws = s; heard = Date.now(); works = false;
  s.onopen = () => { heard = Date.now(); s.send(JSON.stringify(role === 'tv' ? { t: 'tv' } : { t: 'join', key, name, av, one: onePhone })); };
  s.onmessage = (e) => {
    if (s !== ws) return;
    heard = Date.now(); tries = 0; works = true;
    if (e.data !== 'pong') take(JSON.parse(e.data));
  };
  s.onclose = () => { if (s === ws) reconnect(); };
}
function reconnect() {
  ws = null; works = false;
  if (role === 'none') return;
  tries++;
  clearTimeout(retry);
  retry = window.setTimeout(connect, Math.min(5000, 300 * 2 ** tries));
}
function stop() {
  role = 'none'; state = null; offlineNote(false);
  sessionStorage.removeItem('party:role');
  const s = ws; ws = null; s?.close();
  draw();
}
// Phones drop sockets silently (locked, another app, Wi-Fi to data): ping, and replace one that stops answering.
setInterval(() => {
  if (role === 'none' || !ws || document.hidden) return;
  if (Date.now() - heard > 8000) drop(); else if (ws.readyState === 1) ws.send('ping');
}, 3000);
// Until a socket works, and whenever a moment should have ended but nothing arrived, fetch the state instead.
setInterval(() => {
  if (role === 'none' || document.hidden) return;
  const now = performance.now(), overdue = !!state?.left && now > ends + 1000;
  if ((!works || overdue) && now - gotState > 1200) void post();
}, 1500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || role === 'none') return;
  tries = 0; drop(); void post(); // coming back: don't trust the old socket
});

function enter(as: 'player' | 'tv') { role = as; seen.clear(); error = ''; tries = 0; rev = 0; joined = false; gotState = performance.now(); sessionStorage.setItem('party:role', `${as}:${room}`); connect(); draw(); }

/* ---------- sound ---------- */
let audio: AudioContext | null = null;
let loud = store.get('party:sound') !== 'off';
const wake = () => { audio ??= new AudioContext(); void audio.resume(); };
function tone(freq: number, at = 0, len = 0.12, type: OscillatorType = 'triangle', vol = 0.16) {
  if (!loud || !audio || audio.state !== 'running') return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}
const tune = (notes: number[], step = 0.09, len = 0.16) => notes.forEach((f, i) => tone(f, i * step, len));
const sounds = { join: () => tune([440, 660]), pick: () => tone(520, 0, 0.08, 'square', 0.08), buzz: () => { tone(196, 0, 0.45, 'sawtooth', 0.14); tone(247, 0, 0.45, 'square', 0.07); }, show: () => tune([392, 587], 0.12), ready: () => tune([330, 330, 495], 0.18), right: () => tune([523, 659, 784, 1047]), wrong: () => tune([220, 165], 0.14, 0.22), tick: () => tone(880, 0, 0.05, 'square', 0.05), win: () => tune([523, 523, 523, 698, 880, 784, 880, 1047], 0.14, 0.3) };

/* ---------- drawing ---------- */
const by = (a: { score: number }, b: { score: number }) => b.score - a.score;
const placeOf = (list: { score: number }[], s: number) => 1 + list.filter((x) => x.score > s).length;
const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const teamList = (v: View) => TEAMS.slice(0, v.teams).map((t, i) => {
  const m = v.players.filter((p) => p.team === i);
  const avg = (f: (p: P) => number) => (m.length ? Math.round(m.reduce((s, p) => s + f(p), 0) / m.length) : 0);
  return { ...t, i, members: m, score: avg((p) => p.score), gain: avg((p) => p.gain) };
}).filter((t) => t.members.length);

const joinScreen = () => `<section class="join">
  <h1 class="title"><span>Know</span> <span>It</span> <span>All</span></h1>
  <form class="card join__card" data-join novalidate>
    <button type="button" class="face" data-act="reroll" aria-label="Change your monster">${avatar(av)}<span class="face__tip">Tap to change</span></button>
    <label class="lab" for="name">Your name</label>
    <input id="name" name="name" maxlength="12" autocomplete="nickname" enterkeyhint="go" value="${esc(name)}" />
    <p class="err" role="alert">${esc(error)}</p>
    ${room ? `<button class="btn btn--red btn--big" name="go" value="join">Join room ${room}</button>`
      : `<button class="btn btn--red btn--big" name="go" value="create" ${busy ? 'disabled' : ''}>${busy ? 'Making your room' : 'Create a room'}</button>
    <button class="btn" name="go" value="one" ${busy ? 'disabled' : ''}>Play on one phone</button>
    <label class="lab or" for="code">Or join with a code</label>
    <div class="codein"><input id="code" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABCD" value="${typed}" /><button class="btn btn--sun" name="go" value="join">Join</button></div>`}
  </form>
  ${room ? '<button class="link" data-act="other">Create or join a different room</button>' : ''}
  <button class="link" data-act="tv">Use this device as the big screen</button>
</section>`;

function chip(v: View, p: P) {
  const mine = v.you?.id === p.id, boss = v.you?.id === v.host;
  const inner = `${avatar(p.av)}<b>${esc(p.name)}</b>${p.id === v.host ? '<i>Host</i>' : mine ? '<i>You</i>' : ''}`;
  const cls = `chip${seen.has(p.id) ? '' : ' chip--new'}${p.on ? '' : ' chip--off'}`;
  return boss ? `<li><button class="${cls}" data-act="person" data-v="${p.id}" aria-label="Options for ${esc(p.name)}">${inner}</button></li>` : `<li><div class="${cls}">${inner}</div></li>`;
}
const seg = (label: string, act: string, now: number, opts: [number, string][]) => `<fieldset class="seg"><legend>${label}</legend><div>${opts.map(([v, t]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div></fieldset>`;
const qr = () => renderSVG(roomUrl(), { border: 2, whiteColor: '#fff8e7', blackColor: '#1a1423' });

function lobby(v: View) {
  const boss = v.you?.id === v.host, host = v.players.find((p) => p.id === v.host);
  const crowd = v.teams
    ? `<div class="teams">${TEAMS.slice(0, v.teams).map((t, i) => `<section class="team c-${t.c}"><h2>${t.n}</h2><ul class="crowd">${v.players.filter((p) => p.team === i).map((p) => chip(v, p)).join('')}</ul></section>`).join('')}</div>`
    : `<ul class="crowd">${v.players.map((p) => chip(v, p)).join('')}</ul>`;
  const add = v.one && boss && v.players.length < v.max ? `<form class="codein" data-add><input id="add" maxlength="12" autocomplete="off" enterkeyhint="done" aria-label="Add a player" placeholder="Add a player" value="${esc(adding)}" /><button class="btn btn--sun">Add</button></form>${v.players.length ? '' : '<p class="hint">You run the game from this phone. Add everyone who is playing, and yourself if you are too.</p>'}` : '';
  const panel = role === 'tv'
    ? v.one ? '<aside class="card invite"><h2>Playing on one phone</h2></aside>' : `<aside class="card invite"><h2>Scan to join</h2><div class="qr">${qr()}</div><p class="code"><small>Room code</small>${room}</p></aside>`
    : boss
      ? `<aside class="card panel">${seg('Teams', 'teams', v.teams, [[0, 'Off'], [2, '2'], [3, '3'], [4, '4']])}${seg('Questions', 'rounds', v.rounds, [[5, '5'], [10, '10'], [15, '15']])}${v.one ? '' : seg('Seconds to buzz', 'seconds', v.seconds, [[10, '10'], [15, '15'], [20, '20']])}
        <fieldset class="cats"><legend>Categories</legend>${v.cats.map((c, i) => `<button data-act="cat" data-v="${i}" aria-pressed="${c.on}">${esc(c.name)}</button>`).join('')}</fieldset>
        <p class="hint">${v.teams ? 'Teams are shared out evenly. Tap a player to move them.' : 'Tap a player to remove them.'}</p>${v.teams ? '<button class="btn" data-act="shuffle">Shuffle teams</button>' : ''}</aside>`
      : '';
  const foot = role === 'tv' ? `<p class="wait">${v.one ? 'Get ready' : host ? `${esc(host.name)} starts the game` : 'The first player in is the host'}</p>`
    : `<div class="dock">${boss ? `${v.one ? '' : '<button class="btn btn--sun" data-act="share">Invite with QR</button>'}<button class="btn btn--red btn--big" data-act="start" ${v.players.length ? '' : 'disabled'}>Start game</button>` : `<p class="wait">Waiting for ${esc(host?.name ?? 'the host')} to start</p><button class="btn btn--sun" data-act="share">Invite with QR</button>`}</div>`;
  const out = role === 'player' ? '<button class="link" data-act="leave">Leave room</button>' : '';
  return `<section class="lobby"><div class="lobby__who"><h1 class="h1">Room ${room} <small>${v.players.length} of ${v.max}</small></h1>${crowd}${add}</div>${panel}${out}${foot}</section>`;
}

const ready = (v: View) => `<section class="mid"><p class="tag">Question ${v.q!.n + 1} of ${v.q!.total}</p><h1 class="huge">${v.q!.cat}</h1>${v.q!.last ? '<p class="tag tag--red">Last one: double points</p>' : ''}</section>`;

/** Question, buzzed, judge and result share one layout: tags, the card (which gains the answer), then what to do now. */
function question(v: View) {
  const q = v.q!, me = v.you, boss = me?.id === v.host, who = v.players.find((p) => p.id === q.buzz);
  const pads = v.one && role === 'player'; // one person runs it for everybody, so it asks them who was first
  const mine = !!who && who.id === me?.id && !pads;
  let body = '';
  const find = (id: number) => v.players.find((p) => p.id === id), nameOf = (id: number) => esc(find(id)?.name ?? '');
  const tried = q.order ?? [];
  const faces = tried.length ? `<div class="faces">${tried.map((id) => avatar(find(id)?.av ?? 0)).join('')}</div>` : '';
  const buzzer = '<button class="buzz" data-act="buzz" aria-label="Buzz"><span>Buzz</span></button>';
  const padGrid = (ids: number[], act: string) => `<div class="pads">${ids.map((id) => `<button class="pad${v.teams ? ` c-${TEAMS[find(id)!.team].c}` : ''}" data-act="${act}" data-v="${id}">${avatar(find(id)!.av)}<span>${nameOf(id)}</span></button>`).join('')}</div>`;
  const waiting = v.players.filter((p) => !tried.includes(p.id)).map((p) => p.id);
  if (pads && v.phase === 'question') {
    body = `<p class="sub">Read it out, then tap whoever was first</p>${padGrid(waiting, 'pad')}<button class="link" data-act="reveal">Nobody knows, show the answer</button>`;
  } else if (pads && v.phase === 'steal') {
    body = `<p class="call">${waiting.length ? 'Anyone with a different answer?' : 'Everyone has answered'}</p>${waiting.length ? padGrid(waiting, 'pad') : faces}<button class="btn btn--red btn--big wide" data-act="reveal">Reveal the answer</button>`;
  } else if (pads && v.phase === 'judge') {
    body = `<p class="call">Who got it right?</p>${padGrid(tried, 'vote')}<button class="btn btn--big wide" data-act="vote" data-v="0">Nobody</button>`;
  } else if (v.phase === 'question') {
    body = role === 'tv' ? `<p class="call">${v.one ? 'Shout out if you know it' : 'Buzz on your phone'}</p>` : `${buzzer}${boss ? '<button class="link" data-act="reveal">Nobody knows, show the answer</button>' : ''}`;
  } else if (v.phase === 'buzzed' && who) {
    body = `<div class="hero">${avatar(who.av)}<p class="call">${mine ? (tried.length > 1 ? 'Your go' : 'You buzzed first') : `${esc(who.name)} ${tried.length > 1 ? 'has another answer' : v.one ? 'was first' : 'buzzed first'}`}</p><p class="sub">${mine ? 'Say your answer out loud' : 'Listen to their answer'}</p></div>
      ${mine || boss ? `<button class="btn btn--sun btn--big wide" data-act="said">${mine ? "I've said it" : "They've said it"}</button>` : ''}`;
  } else if (v.phase === 'steal') {
    const left = v.players.some((p) => p.on && !tried.includes(p.id));
    body = `${faces}<p class="call">${!left ? 'Everyone has answered' : me && !me.can ? 'Your answer is in' : 'Got a different answer?'}</p>${me?.can ? buzzer : `<p class="sub">${left ? 'Anyone else can still buzz' : 'Time to find out'}</p>`}
      ${boss ? '<button class="btn btn--big wide" data-act="reveal">Reveal the answer</button>' : v.one ? '' : `<p class="sub">${nameOf(v.host)} reveals the answer</p>`}`;
  } else if (v.phase === 'judge') {
    const one = tried.length === 1 ? find(tried[0]) : undefined;
    const pick = (id: number, label: string, cls: string) => `<button class="btn btn--big ${cls}" data-act="vote" data-v="${id}" aria-pressed="${me?.vote === id}">${label}</button>`;
    body = `${one ? `<div class="hero hero--s">${avatar(one.av)}</div>` : faces}<p class="call">${one ? (one.id === me?.id && !me.judge ? 'The others are deciding' : `Did ${one.id === me?.id ? 'you' : esc(one.name)} get it right?`) : 'Who got it right?'}</p>
      ${me?.judge ? (one ? `<div class="votes">${pick(one.id, 'Got it', 'yes')}${pick(0, 'Missed it', 'no')}</div>` : `<div class="votes votes--who">${me.picks.map((id) => pick(id, `${avatar(find(id)?.av ?? 0)}<span>${nameOf(id)}</span>`, 'who')).join('')}${pick(0, me.picks.length < tried.length ? 'None of them' : 'Nobody', 'no')}</div>`) : ''}
      <p class="sub">${q.voted} of ${q.voters} voted</p>`;
  } else {
    body = who ? `<div class="hero">${avatar(who.av)}<p class="call call--xl">+${num(who.gain)}</p><p class="sub">${mine ? 'Nice one' : `${esc(who.name)} got it`}</p></div>`
      : `<div class="hero">${faces}<p class="call">${tried.length ? 'No points' : 'Nobody buzzed'}</p>${tried.length ? '<p class="sub">Nobody got it</p>' : ''}</div>`;
  }
  return `<section class="ask"><div class="ask__top"><p class="tag">${q.n + 1} of ${q.total}</p><p class="tag">${q.last ? 'Double points' : q.cat}</p>${(v.phase === 'question' && !v.one) || v.phase === 'buzzed' ? '<p class="clock" aria-hidden="true"></p>' : ''}</div>
    <div class="card qcard"><h1>${esc(q.text!)}</h1>${q.answer ? `<p class="answer"><small>Answer</small> ${esc(q.answer)}</p>` : ''}${v.phase !== 'result' && v.phase !== 'steal' && !(v.one && v.phase !== 'buzzed') ? '<div class="bar"><i></i></div>' : ''}</div><div class="now">${body}</div>${next(v)}</section>`;
}
const next = (v: View) => (v.you?.id === v.host && (v.phase === 'result' || v.phase === 'board') ? '<button class="btn" data-act="next">Next</button>' : '');

const gain = (n: number) => (n ? `<em>+${num(n)}</em>` : '');
function table(v: View, list: P[]) {
  const s = [...list].sort(by);
  return `<ol class="table">${s.map((p, i) => `<li class="${p.id === v.you?.id && !v.one ? 'is-me' : ''} ${v.teams ? `c-${TEAMS[p.team].c}` : ''}" style="--i:${i}"><span>${placeOf(s, p.score)}</span>${avatar(p.av)}<b>${esc(p.name)}</b>${gain(p.gain)}<strong>${num(p.score)}</strong></li>`).join('')}</ol>`;
}
const teamTable = (v: View) => { const s = teamList(v).sort(by); return `<ol class="table table--teams">${s.map((t, i) => `<li class="c-${t.c}" style="--i:${i}"><span>${placeOf(s, t.score)}</span><b>${t.n}</b>${gain(t.gain)}<strong>${num(t.score)}</strong></li>`).join('')}</ol>`; };
const board = (v: View) => `<section class="board"><h1 class="h1">Scores</h1>${v.teams ? `${teamTable(v)}<p class="hint">Team score is the average of its players</p>` : ''}${table(v, v.players)}${next(v)}</section>`;

function podium(v: View) {
  const teams = v.teams ? teamList(v).sort(by) : null, people = [...v.players].sort(by), top = teams ?? people;
  const step = (i: number) => {
    const x = top[i];
    if (!x) return '<div class="step step--none"></div>';
    const place = placeOf(top, x.score);
    const who = 'members' in x ? `<div class="faces">${x.members.map((p) => avatar(p.av)).join('')}</div><b>${x.n}</b>` : `${avatar(x.av)}<b>${esc(x.name)}</b>`;
    return `<div class="step s${place} ${'members' in x ? `c-${x.c}` : ''}"><div class="step__who">${who}</div><div class="step__box"><span>${place}</span><strong>${num(x.score)}</strong></div></div>`;
  };
  const me = people.find((p) => p.id === v.you?.id), boss = v.you?.id === v.host;
  const first = top.filter((x) => x.score === top[0].score).map((x) => ('members' in x ? x.n : esc(x.name)));
  const mine = v.one && top.length ? (first.length > 1 ? `It's a tie` : `${first[0]} ${teams ? 'win' : 'wins'}`) : me ? teams ? `Your team came ${nth(placeOf(teams, teams.find((t) => t.i === me.team)!.score))}` : `You came ${nth(placeOf(people, me.score))}` : 'What a game';
  return `<section class="win"><h1 class="h1">${mine}</h1><div class="podium">${step(1)}${step(0)}${step(2)}</div>${teams || people.length > 3 ? `<div class="rest">${table({ ...v, players: people.map((p) => ({ ...p, gain: 0 })) } as View, people.map((p) => ({ ...p, gain: 0 })))}</div>` : ''}
    ${boss ? '<button class="btn btn--sun btn--big" data-act="again">Play again</button>' : role === 'player' ? '<p class="wait">The host can start another game</p>' : ''}${role === 'player' ? '<button class="link" data-act="leave">Leave room</button>' : ''}</section>`;
}

let lastHtml = '', lastScene = '';
function draw() {
  let html: string, scene = 'join', id = 'join';
  if (role === 'none') html = joinScreen();
  else if (!state) { html = '<section class="mid"><p class="huge">Joining</p></section>'; id = 'wait'; }
  else {
    const v = state;
    id = `${v.phase}${v.q?.n ?? ''}${v.q?.order?.length ?? ''}`; scene = v.phase === 'ready' ? 'question' : v.phase;
    if (v.phase === 'result') scene = v.q?.buzz ? 'right' : v.q?.order?.length ? 'wrong' : 'question';
    html = v.phase === 'lobby' ? lobby(v) : v.phase === 'ready' ? ready(v) : v.phase === 'board' ? board(v) : v.phase === 'podium' ? podium(v) : question(v);
  }
  document.body.dataset.scene = scene;
  document.documentElement.classList.toggle('tv', role === 'tv');
  $('.top [data-act="share"]').hidden = !room || !!state?.one || (onePhone && role !== 'none');
  if (html === lastHtml) return;
  const stage = $('#stage'), f = document.activeElement as HTMLElement | null;
  const focus = f && stage.contains(f) && f.dataset.act ? `[data-act="${f.dataset.act}"]${f.dataset.v ? `[data-v="${f.dataset.v}"]` : ''}` : '';
  stage.classList.toggle('enter', id !== lastScene);
  if (id !== lastScene) scrollTo(0, 0);
  stage.innerHTML = html; lastHtml = html; lastScene = id;
  if (f?.id === 'add') { const box = stage.querySelector<HTMLInputElement>('#add'); box?.focus(); box?.setSelectionRange(adding.length, adding.length); }
  if (focus) stage.querySelector<HTMLElement>(focus)?.focus();
  state?.players.forEach((p) => seen.add(p.id));
  clock();
}

function receive(v: View) {
  const was = state; state = v; ends = performance.now() + v.left;
  if (was && v.players.length > was.players.length && v.phase === 'lobby') sounds.join();
  if (!was || was.phase !== v.phase || was.q?.n !== v.q?.n) {
    if ($<HTMLDialogElement>('#share').open && v.phase !== 'lobby') $<HTMLDialogElement>('#share').close();
    changed = performance.now();
    const who = v.players.find((p) => p.id === v.q?.buzz), say = (t: string) => { $('#say').textContent = t; };
    if (v.phase === 'ready' && was) sounds.ready();
    if (v.phase === 'buzzed' && who) { sounds.buzz(); if (who.id === v.you?.id) navigator.vibrate?.(200); say(who.id === v.you?.id ? 'You buzzed first. Say your answer out loud.' : `${who.name} buzzed first.`); }
    if (v.phase === 'steal') say(v.you?.can ? 'Got a different answer? You can buzz.' : 'Waiting for the reveal.');
    if (v.phase === 'judge') { sounds.show(); say(`The answer is ${v.q!.answer}.`); }
    if (v.phase === 'result') { (who?.gain ? sounds.right : sounds.wrong)(); say(who ? `${who.name} gets ${who.gain} points.` : `Nobody got it. The answer is ${v.q!.answer}.`); }
    if (v.phase === 'podium') { sounds.win(); confetti(); }
  }
  if (person !== null) drawPerson();
  draw();
}

let lastSec = -1;
function clock() {
  if (!state || !['question', 'buzzed', 'judge'].includes(state.phase)) return;
  const left = Math.max(0, ends - performance.now()), sec = Math.ceil(left / 1000), c = $('.clock'), b = $('.bar i');
  if (c) { c.textContent = String(sec); c.classList.toggle('is-low', sec <= 5); }
  if (b) b.style.transform = `scaleX(${left / (state.phase === 'judge' ? 20_000 : state.phase === 'buzzed' ? 10_000 : state.seconds * 1000)})`;
  if (sec !== lastSec) { lastSec = sec; if (state.phase !== 'judge' && state.left && sec <= 5 && sec > 0) sounds.tick(); }
}
setInterval(clock, 100);

/* ---------- host options for one player ---------- */
let person: number | null = null;
function drawPerson() {
  const d = $<HTMLDialogElement>('#person'), v = state, p = v?.players.find((x) => x.id === person);
  if (!v || !p || v.phase !== 'lobby' || v.you?.id !== v.host || (!v.teams && p.id === v.host)) { person = null; if (d.open) d.close(); return; }
  $('[data-person]').innerHTML = `${avatar(p.av)}<h2 id="person-h">${esc(p.name)}</h2>${v.teams ? `<div class="stackb">${TEAMS.slice(0, v.teams).map((t, i) => `<button class="btn c-${t.c}" data-act="move" data-v="${i}" aria-pressed="${p.team === i}">${t.n}${p.team === i ? ' (now)' : ''}</button>`).join('')}</div>` : ''}${p.id !== v.host ? '<button class="btn" data-act="kick">Remove from game</button>' : ''}<button class="link" data-act="close">Close</button>`;
  if (!d.open) d.showModal();
}

/* ---------- confetti ---------- */
function confetti() {
  if (calm.matches) return;
  const c = $<HTMLCanvasElement>('.confetti'), x = c.getContext('2d')!;
  c.width = innerWidth; c.height = innerHeight;
  const col = ['#ff6240', '#4c8dff', '#2fc77a', '#ffc928', '#ff8fc0', '#fff8e7'];
  const bits = Array.from({ length: 130 }, (_, i) => ({ x: Math.random() * c.width, y: -Math.random() * c.height, s: 6 + Math.random() * 9, v: 2 + Math.random() * 3, a: Math.random() * 6, c: col[i % 6] }));
  const t0 = performance.now();
  const frame = (t: number) => {
    x.clearRect(0, 0, c.width, c.height);
    if (t - t0 > 9000 || state?.phase !== 'podium') return;
    for (const b of bits) {
      b.y += b.v; b.a += 0.06; b.x += Math.sin(b.a);
      if (b.y > c.height && t - t0 < 5500) b.y = -20;
      x.save(); x.translate(b.x, b.y); x.rotate(b.a); x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); x.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/* ---------- input ---------- */
const soundLabel = () => { const b = $('[data-act="sound"]'); b.textContent = loud ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', String(loud)); };
document.addEventListener('submit', (e) => {
  if ((e.target as HTMLElement).matches('[data-add]')) {
    e.preventDefault(); wake();
    if (adding.trim()) { send({ t: 'add', name: adding, av: Math.floor(Math.random() * AVATARS) }); adding = ''; }
    $<HTMLInputElement>('#add').value = ''; $('#add').focus(); return;
  }
  if (!(e.target as HTMLElement).matches('[data-join]')) return;
  e.preventDefault(); wake();
  name = $<HTMLInputElement>('#name').value.trim();
  const how = (e as SubmitEvent).submitter?.getAttribute('value');
  if (how === 'one') { void create(true); return; } // whoever runs it adds the names next
  if (!name) { $('.err').textContent = 'Type a name first.'; $('#name').focus(); return; }
  store.set('party:name', name); store.set('party:av', String(av));
  if (room) { onePhone = false; enter('player'); return; }
  if (how === 'create' && document.activeElement?.id !== 'code') { void create(false); return; }
  if (needCode()) enter('player');
});
async function create(one: boolean) {
  if (busy) return;
  onePhone = one;
  busy = true; error = ''; draw();
  try {
    const r = await fetch('/api/party', { method: 'POST' }), d = await r.json();
    if (!r.ok) throw new Error(d.error);
    busy = false; setRoom(d.code); enter('player');
  } catch (x) { busy = false; error = x instanceof Error && !(x instanceof TypeError) && x.message ? x.message : 'Could not reach the server. Try again.'; draw(); }
}
/** Takes the room from the code box, or asks for it. */
function needCode() {
  const code = asCode($<HTMLInputElement>('#code').value);
  if (code.length !== 4) { $('.err').textContent = 'Type the 4 letter room code.'; $('#code').focus(); return false; }
  typed = ''; onePhone = false; setRoom(code); return true;
}
document.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'code') { t.value = asCode(t.value); typed = t.value; } else if (t.id === 'name') name = t.value; else if (t.id === 'add') adding = t.value; });
document.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;
  if (t instanceof HTMLDialogElement) { t.close(); return; }
  const b = t.closest<HTMLElement>('[data-act]');
  if (!b) return;
  wake();
  const a = b.dataset.act!, v = Number(b.dataset.v);
  if (a === 'reroll') { av = Math.floor(Math.random() * AVATARS); b.querySelector('svg')!.outerHTML = avatar(av); sounds.pick(); }
  else if (a === 'tv') { if (room || needCode()) enter('tv'); }
  else if (a === 'other') { setRoom(''); error = ''; draw(); }
  else if (a === 'sound') { loud = !loud; store.set('party:sound', loud ? 'on' : 'off'); soundLabel(); sounds.pick(); }
  else if (a === 'share') { $('#share [data-qr]').innerHTML = qr(); $('#share [data-code]').textContent = room; $('#share [data-url]').textContent = plainUrl(); $<HTMLDialogElement>('#share').showModal(); }
  else if (a === 'close') b.closest('dialog')!.close();
  else if (a === 'copy') { try { await navigator.clipboard.writeText(roomUrl()); b.textContent = 'Copied'; } catch { b.textContent = 'Copy the address above'; } setTimeout(() => { b.textContent = 'Copy link'; }, 1800); }
  else if (a === 'send') navigator.share({ title: 'Know It All', text: `Join my quiz, room ${room}`, url: roomUrl() }).catch(() => {});
  else if (a === 'person') { person = v; drawPerson(); }
  else if (a === 'move') send({ t: 'move', id: person, v });
  else if (a === 'kick') send({ t: 'kick', id: person });
  else if (a === 'buzz') buzz();
  else if (a === 'pad') pad(b);
  else if (a === 'reveal' || a === 'vote' || a === 'said') {
    if (performance.now() - changed < 350 || !state?.q) return;
    sounds.pick(); send(a === 'vote' ? { t: a, n: state.q.n, id: v } : { t: a, n: state.q.n });
  } else send(b.dataset.v ? { t: a, v } : { t: a });
});
// Buzz on the press, not the release: a click only fires when the finger lifts. Space or Enter works on a keyboard.
function pad(b: HTMLElement) { if (state?.q) { b.classList.add('is-down'); send({ t: 'buzz', n: state.q.n, as: Number(b.dataset.v) }); } }
function buzz() { if (role === 'player' && state?.you?.can && state.q) { $('.buzz')?.classList.add('is-down'); send({ t: 'buzz', n: state.q.n }); } }
document.addEventListener('pointerdown', (e) => { const t = e.target as HTMLElement, p = t.closest<HTMLElement>('[data-act="pad"]'); if (p) { wake(); pad(p); } else if (t.closest('.buzz')) { wake(); buzz(); } });
document.addEventListener('keydown', (e) => { if (e.key === ' ' && !e.repeat && !state?.one && state?.you?.can && role === 'player' && !$('dialog[open]')) { e.preventDefault(); wake(); buzz(); } });
$('#person').addEventListener('close', () => { person = null; });

$('#share [data-act="send"]').hidden = !('share' in navigator);
soundLabel();
const back = sessionStorage.getItem('party:role');
if (room && (query.has('tv') || back === `tv:${room}`)) enter('tv');
else if (room && back === `player:${room}`) enter('player');
else draw();
