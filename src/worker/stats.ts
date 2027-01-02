import { worldName, type Lang } from '../shared/boards';
import { isKind } from '../shared/party/core';
import { gameName } from '../shared/party/names';

const DAY = 86400000, ZONE = 5 * 3600000; // the days are days of Tashkent
export const dayOf = (now: number) => Math.floor((now + ZONE) / DAY);
const startOf = (day: number) => day * DAY - ZONE;

export interface Stats { people: number; fresh: number; freshWeek: number; today: number; week: number; only: number; players: number; games: number; gamesToday: number; gamesWeek: number; friends: number; top: { world: string; n: number }[]; days: { day: number; n: number }[]; plays: { day: number; n: number }[]; day: number }

export async function readStats(db: D1Database, now: number): Promise<Stats> {
  const day = dayOf(now), t0 = startOf(day), t7 = startOf(day - 6);
  const [a, top, days, plays] = await db.batch<any>([
    db.prepare(`SELECT (SELECT COUNT(*) FROM users) people, (SELECT COUNT(*) FROM users WHERE since >= ?1) fresh, (SELECT COUNT(*) FROM users WHERE since >= ?2) freshWeek,
      (SELECT COUNT(*) FROM visits WHERE day = ?3) today, (SELECT COUNT(DISTINCT user_id) FROM visits WHERE day > ?3 - 7) week, (SELECT COUNT(*) FROM starts WHERE user_id NOT IN (SELECT id FROM users)) only,
      (SELECT COUNT(DISTINCT user_id) FROM results) players, (SELECT COUNT(DISTINCT game) FROM results) games, (SELECT COUNT(DISTINCT game) FROM results WHERE ended_at >= ?1) gamesToday,
      (SELECT COUNT(DISTINCT game) FROM results WHERE ended_at >= ?2) gamesWeek, (SELECT COUNT(DISTINCT game) FROM results WHERE humans > 1) friends`).bind(t0, t7, day),
    db.prepare('SELECT world, COUNT(DISTINCT game) n FROM results GROUP BY world ORDER BY n DESC, world LIMIT 5'),
    db.prepare('SELECT day, COUNT(*) n FROM visits WHERE day > ? - 7 GROUP BY day').bind(day),
    db.prepare(`SELECT (ended_at + ${ZONE}) / ${DAY} day, COUNT(DISTINCT game) n FROM results WHERE ended_at >= ? GROUP BY 1`).bind(t7),
  ]);
  return { ...a.results[0], top: top.results, days: days.results, plays: plays.results, day };
}

const T = {
  en: { title: 'Sky Games in numbers', people: 'People', all: 'Opened the app', fresh: 'New today', freshWeek: 'New in 7 days', today: 'Opened it today', week: 'Opened it in 7 days', only: 'Pressed Start, never opened', games: 'Finished games', total: 'All', gToday: 'Today', gWeek: 'In 7 days', friends: 'With friends', players: 'People who finished one', top: 'Most played', days: 'People each day', mono: 'Monopoly' },
  ru: { title: 'Sky Games в цифрах', people: 'Люди', all: 'Открывали приложение', fresh: 'Новых сегодня', freshWeek: 'Новых за 7 дней', today: 'Заходили сегодня', week: 'Заходили за 7 дней', only: 'Нажали «Старт», но не открыли', games: 'Сыгранные игры', total: 'Всего', gToday: 'Сегодня', gWeek: 'За 7 дней', friends: 'С друзьями', players: 'Людей доиграло', top: 'Любимые игры', days: 'Людей по дням', mono: 'Монополия' },
  uz: { title: 'Sky Games raqamlarda', people: 'Odamlar', all: 'Ilovani ochgan', fresh: 'Bugun yangi', freshWeek: '7 kunda yangi', today: 'Bugun kirgan', week: '7 kunda kirgan', only: 'Startni bosgan, lekin ochmagan', games: 'Tugagan oʻyinlar', total: 'Jami', gToday: 'Bugun', gWeek: '7 kunda', friends: 'Doʻstlar bilan', players: 'Oʻyinni tugatgan odamlar', top: 'Koʻp oʻynalgan', days: 'Kunlar boʻyicha odamlar', mono: 'Monopoliya' },
};
/** The message for the owner, in Telegram's HTML. */
export function statsText(s: Stats, lang: Lang): string {
  const t = T[lang], row = (k: string, n: number) => `${k}: <b>${n}</b>`, max = Math.max(1, ...s.days.map((d) => d.n));
  const date = (day: number) => { const d = new Date(day * DAY); return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  const bars = Array.from({ length: 7 }, (_, i) => { const day = s.day - 6 + i, n = s.days.find((d) => d.day === day)?.n ?? 0; return `${date(day)} ${'█'.repeat(Math.ceil((n / max) * 10)).padEnd(10, '·')} ${n}`; });
  return [`<b>${t.title}</b>`, '', `<b>${t.people}</b>`, row(t.all, s.people), row(t.today, s.today), row(t.week, s.week), row(t.fresh, s.fresh), row(t.freshWeek, s.freshWeek), row(t.only, s.only), '',
    `<b>${t.games}</b>`, row(t.total, s.games), row(t.gToday, s.gamesToday), row(t.gWeek, s.gamesWeek), row(t.friends, s.friends), row(t.players, s.players), '',
    ...(s.top.length ? [`<b>${t.top}</b>`, ...s.top.map((x, i) => `${i + 1}. ${isKind(x.world) ? gameName(x.world, lang) : `${t.mono}, ${worldName(x.world, lang)}`}: <b>${x.n}</b>`), ''] : []),
    `<b>${t.days}</b>`, `<pre>${bars.join('\n')}</pre>`].join('\n');
}

const H = {
  en: { c: ['', 'Today', '7 days', 'All'], people: 'People', fresh: 'New people', games: 'Games', friends: 'Games with friends', players: 'Finished a game', only: 'Only pressed Start', game: 'Game', n: 'Played', day: 'Day' },
  ru: { c: ['', 'Сегодня', '7 дней', 'Всего'], people: 'Люди', fresh: 'Новые люди', games: 'Игры', friends: 'Игры с друзьями', players: 'Доиграли игру', only: 'Только нажали «Старт»', game: 'Игра', n: 'Сыграно', day: 'День' },
  uz: { c: ['', 'Bugun', '7 kun', 'Jami'], people: 'Odamlar', fresh: 'Yangi odamlar', games: 'Oʻyinlar', friends: 'Doʻstlar bilan oʻyinlar', players: 'Oʻyinni tugatgan', only: 'Faqat Start bosgan', game: 'Oʻyin', n: 'Oʻynalgan', day: 'Kun' },
};
/** The same numbers as real tables, for Telegram's rich messages. */
export function statsTables(s: Stats, lang: Lang): string {
  const t = T[lang], h = H[lang], cell = (x: string | number, i: number, tag = 'td') => `<${tag} align="${i ? 'right' : 'left'}">${x}</${tag}>`, row = (l: (string | number)[], tag?: string) => `<tr>${l.map((x, i) => cell(x, i, tag)).join('')}</tr>`, table = (head: string[], rows: (string | number)[][]) => `<table bordered striped>${row(head, 'th')}${rows.map((r) => row(r)).join('')}</table>`;
  const days = Array.from({ length: 7 }, (_, i) => { const day = s.day - i, d = new Date(day * DAY), n = (l: { day: number; n: number }[]) => l.find((x) => x.day === day)?.n ?? 0; return [`${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`, n(s.days), n(s.plays)]; });
  return `<h3>${t.title}</h3>` + table(h.c, [[h.people, s.today, s.week, s.people], [h.fresh, s.fresh, s.freshWeek, '–'], [h.games, s.gamesToday, s.gamesWeek, s.games], [h.friends, '–', '–', s.friends], [h.players, '–', '–', s.players], [h.only, '–', '–', s.only]])
    + (s.top.length ? `<h4>${t.top}</h4>` + table([h.game, h.n], s.top.map((x) => [isKind(x.world) ? gameName(x.world, lang) : `${t.mono}, ${worldName(x.world, lang)}`, x.n])) : '') + `<h4>${t.days}</h4>` + table([h.day, h.people, h.games], days);
}

const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const isOwner = async (db: D1Database, id: number) => (await db.prepare("SELECT v FROM settings WHERE k = 'owner'").first<{ v: string }>())?.v === String(id);
/** Makes somebody the owner if the code is right. The code is used up by that, so it works once. */
export async function claim(db: D1Database, code: string, id: number): Promise<boolean> {
  if (!(await db.prepare("DELETE FROM settings WHERE k = 'claim' AND v = ? RETURNING k").bind(await hash(code)).first())) return false;
  await db.prepare("INSERT INTO settings (k, v) VALUES ('owner', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(String(id)).run(); return true;
}
