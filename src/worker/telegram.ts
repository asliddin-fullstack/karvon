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
  en: { hi: 'Welcome to Sky Games! Six games for friends: Monopoly, Mafia, Bunker, Durak, Burkozyol and Cashflow.', open: 'Open the game', invited: 'You are invited to a game in Sky Games. Tap to take your seat.', join: 'Join the game', card: '{p} is holding a seat for you.\nGame: {b}', turn: 'It is your turn in Sky Games!', play: 'Play' },
  ru: { hi: 'Добро пожаловать в Sky Games! Шесть игр для друзей: Монополия, Мафия, Бункер, Дурак, Буркозёл и Cashflow.', open: 'Открыть игру', invited: 'Вас пригласили в игру в Sky Games. Нажмите, чтобы занять место.', join: 'Войти в игру', card: '{p} держит для вас место.\nИгра: {b}', turn: 'Ваш ход в Sky Games!', play: 'Играть' },
  uz: { hi: 'Sky Games oʻyinlariga xush kelibsiz! Doʻstlar uchun oltita oʻyin: Monopoliya, Mafiya, Bunker, Durak, Burkozyol va Cashflow.', open: 'Oʻyinni ochish', invited: 'Sizni Sky Games oʻyiniga taklif qilishdi. Joy olish uchun bosing.', join: 'Oʻyinga kirish', card: '{p} sizga joy band qildi.\nOʻyin: {b}', turn: 'Sky Games oʻyinida sizning navbatingiz!', play: 'Oʻynash' },
} as const;
export const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function sendButton(token: string, chat: number, text: string, label: string, url: string) {
  return telegram(token, 'sendMessage', { chat_id: chat, text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } });
}
/** The moving cards, one for each board. Telegram remembers files by their address, so a new picture needs a new number. */
const card = (origin: string, world: string) => { const name = `${origin}/invite/${world}-${world === 'clouds' ? 2 : isKind(world) || world === 'sky' ? 1 : 6}`; return { film: name + '.mp4', photo: name + '.jpg' }; };
/** A moving card with a button. If Telegram can't fetch the film it gets the picture, and if that fails too, a plain message. */
async function sendCard(token: string, chat: number, c: ReturnType<typeof card>, text: string, label: string, url: string) {
  const rest = { chat_id: chat, caption: text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } };
  try { await telegram(token, 'sendAnimation', { animation: c.film, width: 1280, height: 720, duration: 5, ...rest }).catch(() => telegram(token, 'sendPhoto', { photo: c.photo, ...rest })); }
  catch (e) { console.warn('card', String(e)); await sendButton(token, chat, text, label, url); }
}
/** The film of a vote: first it goes to the player's own chat with the bot, then Telegram can pass it on to any other chat. */
export async function sendFilm(token: string, user: number, film: Blob, text: string, label: string, link: string): Promise<string | null> {
  const mp4 = film.type === 'video/mp4', form = new FormData(); form.set('chat_id', String(user)); form.set('caption', text); form.set(mp4 ? 'video' : 'document', film, 'sky-games.' + (mp4 ? 'mp4' : 'webm')); if (mp4) { form.set('width', '720'); form.set('height', '1280'); form.set('supports_streaming', 'true'); }
  const j = (await (await fetch(`https://api.telegram.org/bot${token}/${mp4 ? 'sendVideo' : 'sendDocument'}`, { method: 'POST', body: form })).json()) as { ok: boolean; error_code?: number; description?: string; result?: any };
  if (!j.ok) throw new Error(j.error_code === 403 || /chat not found/.test(j.description ?? '') ? 'write' : 'film ' + j.description);
  const r = j.result, rest = { id: 'film', title: 'Sky Games', caption: text, reply_markup: { inline_keyboard: [[{ text: label, url: link }]] } }, body = r.video ? { type: 'video', video_file_id: r.video.file_id } : r.animation ? { type: 'mpeg4_gif', mpeg4_file_id: r.animation.file_id } : { type: 'document', document_file_id: r.document?.file_id };
  return telegram<{ id: string }>(token, 'savePreparedInlineMessage', { user_id: user, allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true, result: { ...rest, ...body } }).then((x) => x.id).catch((e) => { console.warn('film', String(e)); return null; });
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
/** The owner sees /stats in the menu of their own chat with the bot; nobody else does. */
export const ownerMenu = (token: string, chat: number) => telegram(token, 'setMyCommands', { scope: { type: 'chat', chat_id: chat }, commands: [{ command: 'stats', description: 'Sky Games in numbers' }, { command: 'start', description: 'Open the game' }] });
/** Answers private messages: /start, or /start CODE from an invite link. */
export async function onUpdate(u: any, token: string, origin: string, langOf: (id: number) => Promise<string | null>, gameOf: (code: string) => Promise<string | null>) {
  const m = u?.message;
  if (!m || m.chat?.type !== 'private' || typeof m.text !== 'string') return;
  const t = BOT_TEXT[asLang((await langOf(m.from.id)) ?? m.from.language_code)];
  const code = /^\/start\s+(\S+)/.exec(m.text)?.[1] ?? '';
  if (CODE.test(code)) return sendCard(token, m.chat.id, card(origin, (await gameOf(code).catch(() => null)) ?? 'sky'), t.invited, t.join, `${origin}/?room=${code}`);
  return sendCard(token, m.chat.id, card(origin, 'sky'), t.hi, t.open, `${origin}/`);
}
