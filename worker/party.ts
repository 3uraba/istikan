// A party quiz room: one Durable Object per room code holds that game and its devices' WebSockets (/api/party?room=CODE).
// Temporary feature. To remove it see "Party quiz" in CLAUDE.md.
import { act, deviceOf, fresh, join, nextTick, offline, tick, view, type Game } from './party-game';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const WebSocketPair: any;
declare const WebSocketRequestResponsePair: any;
interface Att { key?: string; tv?: boolean; n?: number; from?: number }
const MAX_SOCKETS = 40;

export class PartyRoom {
  private g: Game = fresh();
  private rev = 0; // goes up with every change, so a device can ignore an older state that arrives late
  private http = new Map<string, number>(); // devices talking over plain requests because their socket isn't working: key -> last heard
  private done: string[] = []; // ids of recent actions: a tap that is sent twice must only count once
  constructor(private ctx: any) {
    // fresh() fills in fields added since the game was saved.
    ctx.blockConcurrencyWhile(async () => { this.g = { ...fresh(), ...(await ctx.storage.get('room')) }; this.rev = (await ctx.storage.get('rev')) ?? 0; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST' && !new URL(request.url).pathname.endsWith('/create')) return this.plain(request);
    if (request.method === 'POST') { // from the Worker only: open this room if its code is free
      if (this.g.open) return new Response('Taken.', { status: 409 });
      this.g = { ...fresh(), open: true };
      const now = Date.now();
      this.settle(now);
      await this.sync(now);
      return new Response('Open.');
    }
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket.', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Too many devices.', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  async webSocketMessage(ws: any, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 500) return;
    const now = Date.now();
    const att: Att = ws.deserializeAttachment() ?? {};
    // At most 40 messages in 5 seconds from one device.
    if (!att.from || now - att.from > 5000) { att.from = now; att.n = 0; }
    att.n = (att.n ?? 0) + 1;
    ws.serializeAttachment(att);
    if (att.n > 40) return;
    let m: Record<string, unknown>;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;

    this.settle(now);
    if (!this.g.open && (m.t === 'tv' || m.t === 'join')) { this.send(ws, { t: 'out', why: 'No room with that code. It may have closed.', gone: true }); return; }
    if (m.t === 'tv') ws.serializeAttachment({ ...att, key: undefined, tv: true });
    else if (m.t === 'join') {
      const key = String(m.key ?? '');
      if (!/^[\w-]{16,64}$/.test(key)) return;
      const r = join(this.g, key, m.name, m.av, now, m.one === true);
      if (r.error) { this.send(ws, { t: 'out', why: r.error }); return; }
      ws.serializeAttachment({ ...att, key, tv: false });
    } else if (att.key) {
      this.apply(att.key, m, now);
      if (typeof m.mid === 'string') this.send(ws, { t: 'ack', mid: m.mid }); // this tap arrived
    } else return;
    await this.sync(now);
  }

  /** Does one action, once, and tells anyone it removed. */
  private apply(key: string, m: Record<string, unknown>, now: number) {
    if (typeof m.mid === 'string') { if (this.done.includes(m.mid)) return; this.done = [...this.done.slice(-60), m.mid]; }
    const { removed } = act(this.g, key, m, now);
    this.g = tick(this.g, now);
    if (!removed) return;
    this.http.delete(removed.key);
    for (const s of this.ctx.getWebSockets()) {
      const a: Att = s.deserializeAttachment() ?? {};
      if (a.key === removed.key) { s.serializeAttachment({ ...a, key: undefined }); this.send(s, { t: 'out', why: m.t === 'kick' ? 'The host removed you. You can join again.' : '' }); }
    }
  }

  /** The same thing without a socket: one request in, the current state out. Used when a tap isn't confirmed, or to keep up. */
  private async plain(request: Request): Promise<Response> {
    const raw = await request.text();
    let b: Record<string, any>;
    try { b = JSON.parse(raw.slice(0, 1000)); } catch { return Response.json({ t: 'none' }, { status: 400 }); }
    const now = Date.now(), key = String(b?.key ?? '');
    if (!/^[\w-]{16,64}$/.test(key)) return Response.json({ t: 'none' }, { status: 400 });
    if (!this.g.open) return Response.json({ t: 'out', why: 'No room with that code. It may have closed.', gone: true });
    const before = JSON.stringify(this.g), known = () => this.g.owner === key || this.g.players.some((p) => p.key === key);
    if (!b.tv) this.http.set(key, now);
    this.settle(now);
    if (!b.tv) {
      if (!known() && !b.join) { this.http.delete(key); return Response.json({ t: 'out', why: 'The host removed you. You can join again.' }); }
      const r = join(this.g, key, b.name, b.av, now, b.one === true);
      if (r.error) { this.http.delete(key); return Response.json({ t: 'out', why: r.error }); }
      if (b.m && typeof b.m === 'object') this.apply(key, b.m, now);
    }
    if (JSON.stringify(this.g) !== before) await this.sync(now);
    return Response.json(b.tv || known() ? { ...view(this.g, b.tv ? null : key, now), rev: this.rev } : { t: 'out', why: '' }, { headers: { 'cache-control': 'no-store' } });
  }

  async webSocketClose(ws: any, code: number) {
    try { ws.close(code === 1006 || code === 1005 ? 1000 : code); } catch { /* already closed */ }
    await this.gone(ws);
  }
  async webSocketError(ws: any) { await this.gone(ws); }

  private async gone(ws: any) {
    if (!(ws.deserializeAttachment() as Att | null)?.key) return;
    const now = Date.now();
    this.settle(now, ws);
    await this.sync(now);
  }

  /** Marks players with no live socket as away, then does what is due. Checked against the real sockets every time,
   *  because a restart (each deploy) drops sockets without a close event. */
  private settle(now: number, closing?: any) {
    const live = new Set(this.ctx.getWebSockets().filter((s: any) => s !== closing && s.readyState === 1).map((s: any) => s.deserializeAttachment()?.key));
    for (const [k, at] of this.http) if (now - at < 12_000) live.add(k); else this.http.delete(k);
    for (const p of this.g.players) if (p.on && !live.has(deviceOf(p))) offline(this.g, p.key, now);
    this.g.ownerOn = live.has(this.g.owner);
    this.g = tick(this.g, now);
  }

  async alarm() {
    const now = Date.now();
    this.settle(now);
    await this.sync(now);
  }

  private send(ws: any, data: unknown) { try { ws.send(JSON.stringify(data)); } catch { /* closing */ } }

  /** Tells every device, saves the game, and sets the next alarm. */
  private async sync(now: number) {
    this.rev++;
    if (!this.g.open) { // closed: forget everything
      for (const ws of this.ctx.getWebSockets()) this.send(ws, { t: 'out', why: 'This room has closed.', gone: true });
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    for (const ws of this.ctx.getWebSockets()) {
      const a: Att = ws.deserializeAttachment() ?? {};
      if (a.tv || a.key) this.send(ws, { ...view(this.g, a.key ?? null, now), rev: this.rev });
    }
    await this.ctx.storage.put({ room: this.g, rev: this.rev });
    const at = nextTick(this.g) ?? (this.http.size ? now + 30_000 : null); // plain-request devices have no close event, so look again later
    if (at === null) await this.ctx.storage.deleteAlarm(); else await this.ctx.storage.setAlarm(Math.max(at, now + 1));
  }
}
