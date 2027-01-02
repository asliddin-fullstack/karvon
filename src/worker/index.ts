import { asRules } from '../shared/engine';
import { WORLDS, worldName } from '../shared/boards';
import { isKind } from '../shared/party/core';
import { gameName } from '../shared/party/names';
import { BACKS, isOpen } from '../shared/backs';
import { whoIs } from './auth';
import { backOf, score } from './backs';
import type { Env } from './env';
import type { Room } from './room';
import { claim, dayOf, isOwner, readStats, statsTables, statsText } from './stats';
import { asLang, CODE, inviteCard, BOT_TEXT, onUpdate, ownerMenu, roomLink, sendFilm, telegram } from './telegram';
export { Room } from './room';

const json = (x: unknown, status = 200) => Response.json(x, { status, headers: { 'cache-control': 'no-store' } });
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letters, so no bias
const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => LETTERS[b % 32]).join('');
const room = (env: Env, code: string) => env.ROOM.get(env.ROOM.idFromName(code)) as unknown as DurableObjectStub<Room>;
let botName = '';
const FILM_MAX = 16_000_000;

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const ws = /^\/api\/ws\/(\w+)$/.exec(url.pathname);
  if (ws) return CODE.test(ws[1]) ? room(env, ws[1]).fetch(req) : json({ e: 'gone' }, 404);

  const u = await whoIs(req.headers.get('x-init-data') ?? '', env);
  if (!u) return json({ e: 'auth' }, 401);
  if (url.pathname === '/api/film' && req.method === 'POST') { // the film of a vote comes as it is, not as JSON
    const type = (req.headers.get('content-type') ?? '').split(';')[0]; if (!['video/mp4', 'video/webm'].includes(type)) return json({ e: 'oops' }, 415); if (Number(req.headers.get('content-length') ?? 0) > FILM_MAX) return json({ e: 'big' }, 413);
    const data = await req.arrayBuffer(); if (data.byteLength > FILM_MAX || data.byteLength < 1000) return json({ e: 'big' }, 413); if (!env.TELEGRAM_BOT_TOKEN || env.DEV_FAKE_USER) return json({ id: null });
    const lang = asLang(url.searchParams.get('lang')), text = (url.searchParams.get('text') ?? 'Sky Games').slice(0, 300), bot = env.BOT_NAME ?? botName;
    try { return json({ id: await sendFilm(env.TELEGRAM_BOT_TOKEN, u.userId, new Blob([data], { type }), text, BOT_TEXT[lang].play, `https://t.me/${bot}`) }); } catch (e) { const m = (e as Error).message; console.warn('film', m); return json({ e: m === 'write' ? 'write' : 'oops' }, m === 'write' ? 403 : 502); }
  }
  const body = req.method === 'POST' ? ((await req.json().catch(() => null)) as any) ?? {} : {};
  switch (`${req.method} ${url.pathname}`) {
    case 'GET /api/me': {
      // the bot's name comes from the settings; asking Telegram for it is slow
      botName ||= env.BOT_NAME ?? '';
      const save = env.DB.batch<{ lang: string | null; notify: number }>([env.DB.prepare('INSERT INTO users (id, name, since) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name RETURNING lang, notify').bind(u.userId, u.firstName, Date.now()), env.DB.prepare('INSERT OR IGNORE INTO visits (day, user_id) VALUES (?, ?)').bind(dayOf(Date.now()), u.userId)]).then((r) => r[0].results[0]);
      if (!botName && env.TELEGRAM_BOT_TOKEN && !env.DEV_FAKE_USER) botName = (await telegram<{ username: string }>(env.TELEGRAM_BOT_TOKEN, 'getMe').catch(() => ({ username: '' }))).username;
      const me = await save;
      return json({ name: u.firstName, lang: me?.lang ?? null, notify: !!me?.notify, bot: botName });
    }
    case 'POST /api/me': {
      if (body.lang) await env.DB.prepare('UPDATE users SET lang = ? WHERE id = ?').bind(asLang(body.lang), u.userId).run();
      if (typeof body.notify === 'boolean') await env.DB.prepare('UPDATE users SET notify = ? WHERE id = ?').bind(body.notify ? 1 : 0, u.userId).run();
      if (Number.isInteger(body.back) && BACKS[body.back]) { if (!isOpen(body.back, await score(env, u.userId))) return json({ e: 'oops' }, 403); await env.DB.prepare('UPDATE users SET back = ? WHERE id = ?').bind(body.back, u.userId).run(); }
      return json({ ok: true });
    }
    case 'GET /api/backs': { const [s, back] = await Promise.all([score(env, u.userId), backOf(env, u.userId)]); return json({ ...s, back }); }
    case 'GET /api/rooms':
      return json((await env.DB.prepare('SELECT code, host, world, players, max FROM rooms WHERE size = \'\' AND updated_at > ? AND players < max ORDER BY updated_at DESC LIMIT 30').bind(Date.now() - 1500000).all()).results);
    case 'POST /api/rooms': {
      const o = isKind(body.kind) ? { kind: body.kind, opts: body.opts, open: body.open === true } : { world: WORLDS.includes(body.world) ? body.world : 'classic', rules: asRules(body.rules), open: body.open === true };
      for (let i = 0; i < 5; i++) { const code = newCode(); if (await room(env, code).create(code, o, url.origin)) return json({ code }); }
      return json({ e: 'oops' }, 500);
    }
    case 'POST /api/invite': {
      if (!CODE.test(body.code)) return json({ e: 'gone' }, 404);
      const kind = isKind(body.world) ? body.world : null, world = kind ?? (WORLDS.includes(body.world) ? body.world : 'classic'), lang = asLang(body.lang), link = await roomLink(env.TELEGRAM_BOT_TOKEN, env.BOT_NAME ?? botName, body.code);
      const id = await inviteCard(env.TELEGRAM_BOT_TOKEN, u, lang, kind ? gameName(kind, lang) : `${{ en: 'Monopoly', ru: 'Монополия', uz: 'Monopoliya' }[lang]}, ${worldName(world, lang)}`, world, url.origin, link).catch((e) => { console.warn('invite', String(e)); return null; });
      return json({ link, id });
    }
    case 'GET /api/ice': { // servers that help phones find each other for voice; the relay is optional
      const stun = [{ urls: 'stun:stun.cloudflare.com:3478' }];
      if (!env.TURN_KEY_ID || !env.TURN_KEY_TOKEN) return json({ iceServers: stun });
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, { method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 14400 }) });
      return r.ok ? json(await r.json()) : json({ iceServers: stun });
    }
    case 'GET /api/stats': {
      const top = env.DB.prepare('SELECT u.name, SUM(r.points) points, SUM(r.place = 1) wins, COUNT(*) games, r.user_id = ? me FROM results r JOIN users u ON u.id = r.user_id GROUP BY r.user_id HAVING SUM(r.points) > 0 ORDER BY points DESC, wins DESC LIMIT 50').bind(u.userId);
      const mine = env.DB.prepare('SELECT COALESCE(SUM(points), 0) points, COALESCE(SUM(place = 1), 0) wins, COUNT(*) games FROM results WHERE user_id = ?').bind(u.userId);
      const last = env.DB.prepare('SELECT place, players, worth, world, ended_at FROM results WHERE user_id = ? ORDER BY ended_at DESC LIMIT 20').bind(u.userId);
      const [a, b, c] = await env.DB.batch([top, mine, last]);
      return json({ top: a.results, mine: b.results[0], last: c.results });
    }
  }
  return json({ e: 'notfound' }, 404);
}

/** What only the owner can ask for, and the count of people who press Start. True when the message has been answered. */
async function owner(m: any, env: Env): Promise<boolean> {
  if (m?.chat?.type !== 'private' || typeof m.text !== 'string' || !m.from?.id) return false;
  const id: number = m.from.id, code = /^\/start\s+own-(\w{20,40})$/.exec(m.text)?.[1], asks = /^\/stats(@\w+)?\s*$/.test(m.text);
  if (m.text.startsWith('/start')) await env.DB.prepare('INSERT OR IGNORE INTO starts (user_id, at) VALUES (?, ?)').bind(id, Date.now()).run();
  if (code ? !(await claim(env.DB, code, id)) : !asks || !(await isOwner(env.DB, id))) return false;
  if (code) await ownerMenu(env.TELEGRAM_BOT_TOKEN, m.chat.id).catch((e) => console.warn('menu', String(e)));
  const lang = asLang((await env.DB.prepare('SELECT lang FROM users WHERE id = ?').bind(id).first<{ lang: string | null }>())?.lang ?? m.from.language_code);
  const s = await readStats(env.DB, Date.now()); // real tables; a plain message if Telegram does not take them
  await telegram(env.TELEGRAM_BOT_TOKEN, 'sendRichMessage', { chat_id: m.chat.id, rich_message: { html: statsTables(s, lang) } }).catch((e) => { console.warn('tables', String(e)); return telegram(env.TELEGRAM_BOT_TOKEN, 'sendMessage', { chat_id: m.chat.id, text: statsText(s, lang), parse_mode: 'HTML' }); }); return true;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/telegram/webhook' && req.method === 'POST') {
      if (!env.TELEGRAM_WEBHOOK_SECRET || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('unauthorized', { status: 401 });
      const u = (await req.json().catch(() => null)) as any;
      const langOf = async (id: number) => (await env.DB.prepare('SELECT lang FROM users WHERE id = ?').bind(id).first<{ lang: string | null }>())?.lang ?? null;
      ctx.waitUntil(owner(u?.message, env).catch((e) => { console.error('owner', String(e)); return false; }).then(async (done) => { if (!done) await onUpdate(u, env.TELEGRAM_BOT_TOKEN, url.origin, langOf, (code) => room(env, code).game()); }).catch((e) => console.error('webhook', String(e))));
      return new Response('ok');
    }
    if (url.pathname.startsWith('/api/')) return api(req, env, url).catch((e) => { console.error('api', e); return json({ e: 'oops' }, 500); });
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
