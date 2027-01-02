import type { Rng } from '../engine';
import { bunker } from './bunker';
import { burkozel } from './burkozel';
import { clouds } from './clouds';
import { auto, CAST, fail, LIMIT, note, OPTS, PLACES, seatOf, type Game, type Kind, type Move, type Party, type Seat } from './core';
import { addersOnly, durak } from './durak';
import { mafia } from './mafia';
export * from './core';
export const GAMES: Record<Kind, Game> = { mafia, bunker, durak, burkozel, clouds };
const BOTS = ['Sarbon', 'Vega', 'Zarina', 'Orion', 'Barlos', 'Lyra', 'Navroʻz', 'Altair', 'Humo', 'Rigel', 'Lola', 'Mira', 'Temur', 'Nova', 'Sitora', 'Jasur'];
export const isParty = (s: unknown): s is Party => !!s && typeof s === 'object' && 'kind' in s;
export const asOpts = (k: Kind, x: unknown, old = OPTS[k]) => { const o = { ...old }; for (const i of Object.keys(OPTS[k])) { const v = (x as Record<string, unknown> | null)?.[i]; if (typeof v === 'boolean') o[i] = v; } return o; };
export const newParty = (kind: Kind, code: string, o: { opts?: unknown; open?: boolean }): Party => ({ kind, world: kind, code, game: crypto.randomUUID(), status: 'lobby', host: '', open: o.open === true, players: [], ids: 0, opts: asOpts(kind, o.opts), phase: 'lobby', deadline: 0, botAt: 0, paused: 0, log: [], logN: 0, d: null });
function sit(s: Party, name: string, bot: boolean): Seat { let color = 0; while (s.players.some((p) => p.color === color)) color++; const p: Seat = { id: 'p' + ++s.ids, name, bot, color, out: false, away: false, misses: 0, place: 0 }; s.players.push(p); return p; }
export function joinParty(s: Party, uid: number, name: string): Seat {
  const old = s.players.find((p) => p.uid === uid); if (old) { old.name = name; delete old.quit; return old; }
  if (s.status !== 'lobby') fail('started'); if (s.players.length >= LIMIT[s.kind][1]) { const b = s.players.findLastIndex((p) => p.bot); if (b < 0) fail('full'); s.players.splice(b, 1); }
  const p = sit(s, name, false); p.uid = uid; if (!s.host) s.host = p.id; return p;
}
/** Another round in the same room, with the people who are still here; new ones can be invited. */
export const rematchParty = (s: Party, host: string, here: (p: Seat) => boolean): Party => ({ ...newParty(s.kind, s.code, { opts: s.opts, open: s.open }), ...(s.place ? { place: s.place } : {}), host, ids: s.ids, players: s.players.filter((p) => p.bot || here(p)).map(({ quit: _q, ...p }) => ({ ...p, out: false, away: false, misses: 0, place: 0 })) });
/** Somebody else runs the room when its host goes. */
const pass = (s: Party, id: string) => { if (s.host === id) s.host = s.players.find((p) => !p.bot && !p.quit && p.id !== id)?.id ?? ''; };
export const need = (s: Party) => (s.status === 'play' ? GAMES[s.kind].need(s) : []);
export function actParty(s: Party, id: string, m: Move, now: number, r: Rng): void {
  const me = seatOf(s, id), host = () => { if (s.host !== id) fail('host'); };
  if (m.t === 'leave') { if (s.status === 'play') { me.quit = 1; me.away = true; note(s, 'left', { p: id }); pass(s, id); s.botAt = Math.min(s.botAt, now + 1000); } else { if (s.status === 'lobby') s.players = s.players.filter((p) => p !== me); pass(s, id); } return; } // a computer plays on for them
  if (s.status === 'lobby') {
    if (m.t === 'figure') { if (!Number.isInteger(m.c) || m.c < 0 || m.c >= CAST[s.kind]) fail(); const q = s.players.find((p) => p.color === m.c); if (q && q !== me && !q.bot) fail('figure'); if (q) q.color = me.color; me.color = m.c; return; }
    host(); if (m.t === 'addBot') { if (s.players.length >= LIMIT[s.kind][1]) fail('full'); const free = BOTS.filter((n) => !s.players.some((p) => p.name === n)); sit(s, free[Math.floor(r() * free.length)] ?? 'Bot', true); return; }
    if (m.t === 'kick') { if (m.id === id) fail(); seatOf(s, m.id); s.players = s.players.filter((p) => p.id !== m.id); return; }
    if (m.t === 'set') { if (m.opts) s.opts = asOpts(s.kind, m.opts, s.opts); if (typeof m.open === 'boolean') s.open = m.open; if (s.kind === 'mafia' && PLACES.includes(m.place)) s.place = m.place; return; }
    if (m.t === 'start') { if (s.players.length < LIMIT[s.kind][0]) fail('few'); s.status = 'play'; note(s, 'start'); GAMES[s.kind].start(s, now, r); return; }
    fail();
  }
  if (s.status !== 'play') fail();
  if (m.t === 'pause') { host(); if (m.on === true && !s.paused) s.paused = now; else if (m.on === false && s.paused) { shiftParty(s, now - s.paused); s.paused = 0; } return; }
  if (s.paused) fail('paused'); GAMES[s.kind].move(s, me, m, now, r);
}
export function shiftParty(s: Party, ms: number) { s.deadline += ms; s.botAt += ms; }
/** The clock: computer players act one after another, and people whose time has run out get a move made for them. */
export function tickParty(s: Party, now: number, r: Rng): void {
  if (s.status !== 'play' || s.paused) return; const g = GAMES[s.kind], l = g.need(s);
  if (!l.length || (now >= s.deadline && !g.need(s).length)) { if (now >= s.deadline) g.time?.(s, now, r); return; }
  const go = (p: Seat) => { const at = s.botAt; g.move(s, p, g.idle(s, p, r), now, r); if (s.botAt === at || s.botAt <= now) s.botAt = now + 500 + Math.floor(r() * 900); };
  if (now >= s.deadline) { const ph = s.phase; for (const p of l) { if (s.status !== 'play' || s.phase !== ph || !g.need(s).includes(p)) continue; if (!auto(p) && ++p.misses >= 3) { p.away = true; note(s, 'away', { p: p.id }); } go(p); if (s.deadline > now) break; } return; }
  const bots = l.filter(auto); if (bots.length && now >= s.botAt) go(bots[Math.floor(r() * bots.length)]);
}
export const alarmParty = (s: Party, now: number): number | null => (s.status !== 'play' || s.paused ? null : Math.max(now + 50, need(s).some(auto) ? Math.min(s.botAt, s.deadline) : s.deadline));
/** What one player gets to see, without Telegram ids and other people's secrets. */
export const viewParty = (s: Party, id: string, online: (p: Seat) => boolean) => ({ ...s, players: s.players.map(({ uid: _u, ...p }) => ({ ...p, online: p.bot || online(p) })), d: s.d && GAMES[s.kind].view(s, id), must: s.phase === 'night' || s.phase === 'claim' || (s.kind === 'durak' && addersOnly(s)) ? need(s).filter((p) => p.id === id).map((p) => p.id) : need(s).map((p) => p.id), hears: GAMES[s.kind].hears?.(s, id) ?? null });
