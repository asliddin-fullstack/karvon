import { DurableObject } from 'cloudflare:workers';
import { LAYOUT, MAX_PLAYERS, WORLDS } from '../shared/boards';
import { act, asRules, current, join, newState, nextAlarm, rematch, RuleError, shift, tick, worth, type Action, type State } from '../shared/engine';
import { PHRASES, REACTIONS } from '../shared/chat';
import { actParty, alarmParty, GAMES, isParty, joinParty, LIMIT, need, newParty, rematchParty, shiftParty, tickParty, viewParty, type Kind, type Party, type Seat } from '../shared/party';
import { whoIs } from './auth';
import { backOf } from './backs';
import type { Env } from './env';
import { asLang, BOT_TEXT, sendButton } from './telegram';

const HOUR = 3600000, PAUSE = HOUR / 4, FORGET = 7 * 24 * HOUR;
const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
interface Tag { id?: string; last?: number; voice?: boolean; mic?: boolean; speaking?: boolean }
export interface ChatLine { n: number; p: string; name: string; text: string }

export class Room extends DurableObject<Env> {
  private s: State | Party | null = null;
  /** The number of the last move of each phone, sent back so that it knows its move has been counted. */
  private done = new WeakMap<WebSocket, number>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get<State | Party>('s')) ?? null;
      if (isParty(this.s)) { // games that began when there was still a detective: the sheriff does that work now
        const r: Record<string, string> = this.s.kind === 'mafia' ? this.s.d?.roles ?? {} : {}, had = Object.values(r).includes('sheriff'); for (const k in r) if (r[k] === 'detective') r[k] = had ? 'town' : 'sheriff';
        return;
      }
      if (this.s && !WORLDS.includes(this.s.world)) { this.s = null; await ctx.storage.deleteAll(); } // a room from the old game
      if (this.s) { if (this.s.status === 'lobby') this.s.layout = LAYOUT; this.s.moves ??= []; this.s.moveN ??= 0; this.s.stop ??= []; this.s.rules = asRules(this.s.rules); this.s.pool ??= 0; this.s.paused ??= 0; this.s.clock ??= this.s.deadline; }
    });
  }

  /** Called by the Worker when somebody creates a room. False when the code is taken. */
  async create(code: string, o: Partial<Pick<State, 'world' | 'rules' | 'open'>> & { kind?: Kind; opts?: unknown }, origin: string): Promise<boolean> {
    if (this.s) return false;
    this.s = o.kind ? newParty(o.kind, code, o) : newState(code, o);
    await Promise.all([this.ctx.storage.put({ origin, s: this.s }), this.ctx.storage.setAlarm(Date.now() + HOUR)]);
    return true;
  }

  /** Which game is played here; for the bot's welcome card. */
  async game(): Promise<string | null> { return this.s ? (isParty(this.s) ? this.s.kind : this.s.world) : null; }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    if (this.ctx.getWebSockets().length >= 60) return new Response('busy', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string') return this.relay(ws, raw);
    if (raw.length > 24000) return ws.close(1009);
    let m: any; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const s = this.s, tag = (ws.deserializeAttachment() ?? {}) as Tag, err = (e: string) => ws.send(JSON.stringify({ t: 'error', e }));
    if (!s) { err('gone'); return ws.close(4004); }
    try {
      if (m.t === 'hello') {
        const u = await whoIs(String(m.init ?? ''), this.env);
        if (!u) { err('auth'); return ws.close(4001); }
        const cards = isParty(s) && (s.kind === 'durak' || s.kind === 'burkozel'), back = cards ? await backOf(this.env, u.userId) : 0;
        const p = isParty(s) ? joinParty(s, u.userId, u.firstName || 'Player') : join(s, u.userId, u.firstName || 'Player');
        if (cards) (p as Seat).back = back;
        p.away = false; p.misses = 0; this.wake();
        for (const old of this.socketsOf(p.id)) if (old !== ws) old.close(4002);
        ws.serializeAttachment({ id: p.id } satisfies Tag);
        this.sendVoice();
        ws.send(JSON.stringify({ t: 'lines', lines: await this.lines() }));
        return await this.commit();
      }
      if (!tag.id) return;
      if (m.t === 'back') { // somebody has chosen another back for their cards; the database knows which
        const p = s.players.find((x) => x.id === tag.id) as Seat | undefined; if (!p?.uid || !isParty(s)) return; p.back = await backOf(this.env, p.uid); return await this.commit();
      }
      if (m.t === 'again') { // the host opens the same room for another round; when the host has gone, anybody may
        const here = (p: { id: string }) => this.socketsOf(p.id).length > 0; if (s.status !== 'done' || !s.players.some((p) => p.id === tag.id)) return;
        if (s.host !== tag.id && here({ id: s.host })) return err('host');
        await this.record(); if (this.s !== s) return; this.s = isParty(s) ? rematchParty(s, tag.id, here) : rematch(s, tag.id, here); return await this.commit();
      }
      if (m.t === 'say') {
        const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), now = Date.now(), p = s.players.find((x) => x.id === tag.id);
        if (!text || !p) return;
        if (now - (tag.last ?? 0) < 900) return err('slow');
        const to = this.hears(p.id); if (to && to.length < 1) return err('asleep');
        ws.serializeAttachment({ ...tag, last: now });
        const lines = await this.lines(), line: ChatLine = { n: (lines.at(-1)?.n ?? 0) + 1, p: p.id, name: p.name, text };
        if (to) { line.n += Math.random() / 2; return this.send({ t: 'say', line }, to); } // a secret talk isn't kept
        await this.ctx.storage.put('chat', [...lines, line].slice(-50));
        return this.send({ t: 'say', line });
      }
      if (m.t === 'voice') { // joining or leaving the call, microphone on or off, talking or silent
        const voice = m.on === true, mic = voice && m.mic === true;
        ws.serializeAttachment({ ...tag, voice, mic, speaking: mic && m.speaking === true });
        return this.sendVoice();
      }
      if (m.t === 'rtc') { // passes call set-up between two people who are both in the call
        const to = this.socketsOf(String(m.to))[0];
        if (tag.voice && to && (to.deserializeAttachment() as Tag).voice) to.send(JSON.stringify({ t: 'rtc', from: tag.id, d: m.d }));
        return;
      }
      if (m.t === 'chat') {
        const ok = (PHRASES as readonly string[]).includes(m.k) || (REACTIONS as readonly string[]).includes(m.k), now = Date.now();
        if (!ok || now - (tag.last ?? 0) < 1200) return;
        ws.serializeAttachment({ ...tag, last: now });
        return this.send({ t: 'chat', p: tag.id, k: m.k }, this.hears(tag.id));
      }
      if (isParty(s)) return await this.partyMove(ws, s, tag.id, m);
      const me = s.players.find((p) => p.id === tag.id);
      if (!me) return err('phase');
      me.misses = 0; me.away = false;
      const next = structuredClone(s); // a refused action leaves the game untouched
      // only the host stops the game, but if the host is gone anybody can let it go on
      const by = m.t === 'pause' && m.on === false && me.id !== s.host && !this.socketsOf(s.host).length ? s.host : tag.id;
      act(next, by, m as Action, Date.now(), rng);
      this.s = next; if (Number.isInteger(m.i)) this.done.set(ws, m.i);
      if (m.t === 'leave') { ws.serializeAttachment({}); this.sendVoice(); ws.send(JSON.stringify({ t: 'left' })); }
      if (m.t === 'kick') for (const w of this.socketsOf(String(m.id))) { w.send(JSON.stringify({ t: 'left', kicked: true })); w.close(4003); }
      await this.commit();
    } catch (e) {
      if (e instanceof RuleError) err(e.message); else { console.error('room', e); err('oops'); }
    }
  }
  async webSocketClose(ws: WebSocket) { ws.serializeAttachment({}); this.sendVoice(); this.broadcast(); await this.schedule(); }

  async alarm() {
    const s = this.s; if (!s) return;
    const now = Date.now();
    if (s.status === 'play') { // a game nobody watches stops after a while, and is forgotten after a week
      if (this.ctx.getWebSockets().length) s.quiet = undefined; else s.quiet ??= now;
      if (s.quiet && now - s.quiet > FORGET) { this.s = null; await this.ctx.storage.deleteAll(); return; }
      if (s.quiet && now - s.quiet > PAUSE) { await this.ctx.storage.put('s', s); await this.ctx.storage.setAlarm(s.quiet + FORGET + 1000); return; }
      if (isParty(s)) tickParty(s, now, rng); else tick(s, now, rng); return this.commit(); }
    if (!this.ctx.getWebSockets().length) { // an empty lobby or a finished game
      await this.env.DB.prepare('DELETE FROM rooms WHERE code = ?').bind(s.code).run();
      this.s = null; await this.ctx.storage.deleteAll(); return;
    }
    if (s.status === 'lobby') await this.list();
    await this.schedule();
  }

  /** A move in Mafia, Bunker, Durak or Burkozyol. */
  private async partyMove(ws: WebSocket, s: Party, id: string, m: any) {
    const me = s.players.find((p) => p.id === id); if (!me) return ws.send(JSON.stringify({ t: 'error', e: 'phase' }));
    const next = structuredClone(s), by = m.t === 'pause' && m.on === false && id !== s.host && !this.socketsOf(s.host).length ? s.host : id, p = next.players.find((x) => x.id === id)!; p.misses = 0; p.away = false;
    actParty(next, by, m, Date.now(), rng); this.s = next; if (Number.isInteger(m.i)) this.done.set(ws, m.i);
    if (m.t === 'leave') { ws.serializeAttachment({}); this.sendVoice(); ws.send(JSON.stringify({ t: 'left' })); }
    if (m.t === 'kick') for (const w of this.socketsOf(String(m.id))) { w.send(JSON.stringify({ t: 'left', kicked: true })); w.close(4003); }
    await this.commit();
  }
  /** Who may hear this player; null: everybody. */
  private hears(id: string): string[] | null { const s = this.s; return isParty(s) ? GAMES[s.kind].hears?.(s, id) ?? null : null; }

  /** Passes speech on to people who can't be reached directly. Packet: length of the list, the list of ids, sound. They get: length, sender, sound. */
  private relay(ws: WebSocket, raw: ArrayBuffer) {
    const tag = ws.deserializeAttachment() as Tag | null, b = new Uint8Array(raw); if (!tag?.id || !tag.voice || !tag.mic || b.length > 2000 || b.length < 6 || b[0] > 120) return;
    const may = this.hears(tag.id), to = new Set(new TextDecoder().decode(b.subarray(1, 1 + b[0])).split(',').filter((x) => !may || may.includes(x))), from = new TextEncoder().encode(tag.id), sound = b.subarray(1 + b[0]), out = new Uint8Array(1 + from.length + sound.length);
    out[0] = from.length; out.set(from, 1); out.set(sound, 1 + from.length);
    for (const w of this.ctx.getWebSockets()) { const g = w.deserializeAttachment() as Tag | null; if (g?.id && g.id !== tag.id && g.voice && to.has(g.id)) try { w.send(out); } catch { /* closing */ } }
  }

  /** Somebody came back to a paused game: every clock goes on from now. */
  private wake() {
    const s = this.s!, now = Date.now(); s.quiet = undefined; if (s.status !== 'play' || s.paused) return;
    if (isParty(s)) { const gap = now - s.deadline + 5000; if (gap >= 15000) shiftParty(s, gap); return; }
    const late = now - (s.auction ? s.auction.ends : s.deadline) + 5000; if (late < 15000) return;
    shift(s, late);
  }
  private async lines() { return (await this.ctx.storage.get<ChatLine[]>('chat')) ?? []; }
  private sendVoice() {
    const v: Record<string, { mic: boolean; speaking: boolean }> = {};
    for (const w of this.ctx.getWebSockets()) { const g = w.deserializeAttachment() as Tag | null; if (g?.id && g.voice) v[g.id] = { mic: !!g.mic, speaking: !!g.speaking }; }
    this.send({ t: 'voice', v });
  }
  private socketsOf(id: string) { return this.ctx.getWebSockets().filter((w) => (w.deserializeAttachment() as Tag | null)?.id === id); }
  private send(o: unknown, to: string[] | null = null) { const x = JSON.stringify(o); for (const w of this.ctx.getWebSockets()) { const id = (w.deserializeAttachment() as Tag | null)?.id; if (id && (!to || to.includes(id))) try { w.send(x); } catch { /* closing */ } } }
  private broadcast() {
    const s = this.s; if (!s) return;
    const now = Date.now();
    if (isParty(s)) { // everybody gets their own picture of the game, because there are secrets in it
      const on = new Set(this.ctx.getWebSockets().map((w) => (w.deserializeAttachment() as Tag | null)?.id));
      for (const w of this.ctx.getWebSockets()) { const id = (w.deserializeAttachment() as Tag | null)?.id; if (id) try { w.send(JSON.stringify({ me: id, i: this.done.get(w) ?? 0, t: 'state', now, s: viewParty(s, id, (p) => on.has(p.id)) })); } catch { /* closing */ } }
      return;
    }
    // Telegram ids stay on the server
    const players = s.players.map(({ uid, ...p }) => ({ ...p, online: p.bot || this.socketsOf(p.id).length > 0 }));
    const rest = `,"t":"state","now":${now},"s":${JSON.stringify({ ...s, players })}}`; // the same for everybody, so it is written out once
    for (const w of this.ctx.getWebSockets()) {
      const id = (w.deserializeAttachment() as Tag | null)?.id;
      if (id) try { w.send(`{"me":${JSON.stringify(id)},"i":${this.done.get(w) ?? 0}${rest}`); } catch { /* closing */ }
    }
  }
  private async schedule() {
    const s = this.s; if (!s) return;
    const now = Date.now();
    await this.ctx.storage.setAlarm((isParty(s) ? alarmParty(s, now) : nextAlarm(s, now)) ?? now + (this.ctx.getWebSockets().length ? 10 * 60000 : HOUR / 2));
  }
  /** Saves, sends the new state to everyone, and does the once-only jobs. */
  private async commit() {
    const s = this.s!;
    await this.ctx.storage.put('s', s);
    this.broadcast();
    await this.schedule();
    await this.list();
    if (s.status === 'play') await this.nudge();
    if (s.status === 'done') await this.record();
  }
  private listed = '';
  private async list() {
    const s = this.s!, humans = s.players.filter((p) => !p.bot).length, show = s.open && s.status === 'lobby' && humans > 0;
    const key = JSON.stringify([show, s.host, s.world, s.players.length, Math.floor(Date.now() / 600000)]);
    if (key === this.listed) return;
    this.listed = key;
    const host = s.players.find((p) => p.id === s.host)?.name ?? '';
    try {
      await (show
        ? this.env.DB.prepare('INSERT OR REPLACE INTO rooms (code, host, world, size, mode, players, max, updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(s.code, host, s.world, '', '', humans, isParty(s) ? LIMIT[s.kind][1] : MAX_PLAYERS[s.world], Date.now())
        : this.env.DB.prepare('DELETE FROM rooms WHERE code = ?').bind(s.code)).run();
    } catch (e) { this.listed = ''; console.error('list', e); }
  }
  /** Tells a player who closed the app that it is their turn (at most every 3 minutes). */
  private async nudge() {
    const s = this.s!; if (isParty(s)) { for (const p of need(s)) if (!s.paused && !p.bot && !p.quit && p.uid && !['roles', 'story'].includes(s.phase)) await this.remind(p.id, p.uid, s.code); return; }
    const p = current(s);
    if (s.paused || p.bot || !p.uid || s.phase !== 'roll') return;
    await this.remind(p.id, p.uid, s.code);
  }
  private async remind(id: string, uid: number, code: string) {
    if (this.socketsOf(id).length || !this.env.TELEGRAM_BOT_TOKEN || this.env.DEV_FAKE_USER) return;
    const key = 'nudge:' + id, last = (await this.ctx.storage.get<number>(key)) ?? 0;
    if (Date.now() - last < 180000) return;
    await this.ctx.storage.put(key, Date.now());
    const u = await this.env.DB.prepare('SELECT lang, notify FROM users WHERE id = ?').bind(uid).first<{ lang: string; notify: number }>();
    if (!u?.notify) return;
    const t = BOT_TEXT[asLang(u.lang)], origin = await this.ctx.storage.get<string>('origin');
    this.ctx.waitUntil(sendButton(this.env.TELEGRAM_BOT_TOKEN, uid, t.turn, t.play, `${origin}/?room=${code}`).catch((e) => console.warn('nudge', String(e))));
  }
  private async record() {
    const s = this.s!;
    if ((await this.ctx.storage.get('recorded')) === s.game) return;
    const humans = s.players.filter((p) => p.uid), now = Date.now();
    // Only beating real people earns points, so games against bots can't climb the table
    const rows = humans.map((p) => {
      const beaten = humans.filter((q) => q.place > p.place).length;
      return this.env.DB.prepare('INSERT OR IGNORE INTO results (game, user_id, place, players, humans, worth, points, world, ended_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(s.game, p.uid!, p.place, s.players.length, humans.length, isParty(s) ? 0 : worth(s, p.id), beaten * 3 + (beaten && p.place === 1 ? 2 : 0), s.world, now);
    });
    if (rows.length) await this.env.DB.batch(rows);
    await this.ctx.storage.put('recorded', s.game);
  }
}
