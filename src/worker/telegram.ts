import type { Lang } from '../shared/boards';
import { isKind } from '../shared/party/core';

export async function telegram<T>(token: string, method: string, body: object = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!j.ok) throw new Error(`telegram ${method}: ${j.description ?? res.status}`);
  return j.result as T;
}
export const asLang = (x: unknown): Lang => (x === 'ru' || x === 'uz' ? x : 'en');
export const BOT_TEXT = {
  en: { hi: 'Welcome to Karvon! Five games for friends: Karvon, the property board game, and Mafia, Bunker, Durak and Burkozyol.', open: 'Open the game', invited: 'You are invited to a Karvon game. Tap to take your seat.', join: 'Join the game', card: '{p} is holding a seat for you.\nGame: {b}', turn: 'It is your turn in Karvon!', play: 'Play' },
  ru: { hi: 'Добро пожаловать в Karvon! Пять игр для друзей: настольная игра Karvon, Мафия, Бункер, Дурак и Буркозёл.', open: 'Открыть игру', invited: 'Вас пригласили в игру Karvon. Нажмите, чтобы занять место.', join: 'Войти в игру', card: '{p} держит для вас место.\nИгра: {b}', turn: 'Ваш ход в Karvon!', play: 'Играть' },
  uz: { hi: 'Karvon oʻyiniga xush kelibsiz! Doʻstlar uchun beshta oʻyin: Karvon stol oʻyini, Mafiya, Bunker, Durak va Burkozyol.', open: 'Oʻyinni ochish', invited: 'Sizni Karvon oʻyiniga taklif qilishdi. Joy olish uchun bosing.', join: 'Oʻyinga kirish', card: '{p} sizga joy band qildi.\nOʻyin: {b}', turn: 'Karvonda sizning navbatingiz!', play: 'Oʻynash' },
} as const;
export const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function sendButton(token: string, chat: number, text: string, label: string, url: string) {
  return telegram(token, 'sendMessage', { chat_id: chat, text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } });
}
/** The moving cards, one for each board. Telegram remembers files by their address, so a new picture needs a new number. */
const card = (origin: string, world: string) => { const name = `${origin}/invite/${world}-${isKind(world) ? 1 : 5}`; return { film: name + '.mp4', photo: name + '.jpg' }; };
/** A moving card with a button. If Telegram can't fetch the film it gets the picture, and if that fails too, a plain message. */
async function sendCard(token: string, chat: number, c: ReturnType<typeof card>, text: string, label: string, url: string) {
  const rest = { chat_id: chat, caption: text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } };
  try { await telegram(token, 'sendAnimation', { animation: c.film, width: 1280, height: 720, duration: 5, ...rest }).catch(() => telegram(token, 'sendPhoto', { photo: c.photo, ...rest })); }
  catch (e) { console.warn('card', String(e)); await sendButton(token, chat, text, label, url); }
}
let direct = false, asked = 0;
/** The link into a room. It opens the game at once when the bot has a main Mini App (switched on in BotFather), otherwise it goes through the chat with the bot. */
export async function roomLink(token: string, bot: string, code: string) {
  if (Date.now() - asked > 600000) { asked = Date.now(); direct = await telegram<{ has_main_web_app?: boolean }>(token, 'getMe').then((r) => !!r.has_main_web_app).catch(() => direct); }
  return `https://t.me/${bot}?${direct ? 'startapp' : 'start'}=${code}`;
}
/** Prepares an invitation that the player can send to any chat: a short film, one sentence and a button, with no link to look at. */
export async function inviteCard(token: string, user: { userId: number; firstName: string }, lang: Lang, board: string, world: string, origin: string, link: string) {
  const t = BOT_TEXT[lang], { film, photo } = card(origin, world);
  const save = (media: object) => telegram<{ id: string }>(token, 'savePreparedInlineMessage', { user_id: user.userId, allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true, result: { id: 'invite', thumbnail_url: photo, ...media, caption: t.card.replace('{p}', () => user.firstName).replace('{b}', () => board), reply_markup: { inline_keyboard: [[{ text: t.join, url: link }]] } } });
  return (await save({ type: 'mpeg4_gif', mpeg4_url: film, mpeg4_width: 1280, mpeg4_height: 720, mpeg4_duration: 5, thumbnail_mime_type: 'image/jpeg' }).catch(() => save({ type: 'photo', photo_url: photo, photo_width: 1280, photo_height: 720 }))).id;
}
/** Answers private messages: /start, or /start CODE from an invite link. */
export async function onUpdate(u: any, token: string, origin: string, langOf: (id: number) => Promise<string | null>) {
  const m = u?.message;
  if (!m || m.chat?.type !== 'private' || typeof m.text !== 'string') return;
  const t = BOT_TEXT[asLang((await langOf(m.from.id)) ?? m.from.language_code)];
  const code = /^\/start\s+(\S+)/.exec(m.text)?.[1] ?? '';
  if (CODE.test(code)) return sendCard(token, m.chat.id, card(origin, 'classic'), t.invited, t.join, `${origin}/?room=${code}`);
  return sendCard(token, m.chat.id, card(origin, 'classic'), t.hi, t.open, `${origin}/`);
}
