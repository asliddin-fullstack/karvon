import type { Lang } from '../shared/boards';

export async function telegram<T>(token: string, method: string, body: object = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!j.ok) throw new Error(`telegram ${method}: ${j.description ?? res.status}`);
  return j.result as T;
}
export const asLang = (x: unknown): Lang => (x === 'ru' || x === 'uz' ? x : 'en');
export const BOT_TEXT = {
  en: { hi: 'Welcome to Karvon! Buy streets, build houses and trade with friends on five boards.', open: 'Open the game', invited: 'You are invited to a Karvon game. Tap to take your seat.', join: 'Join the game', card: '{p} invites you to play Karvon\nBoard: {b}', turn: 'It is your turn in Karvon!', play: 'Play' },
  ru: { hi: 'Добро пожаловать в Karvon! Покупайте улицы, стройте дома и торгуйтесь с друзьями на пяти полях.', open: 'Открыть игру', invited: 'Вас пригласили в игру Karvon. Нажмите, чтобы занять место.', join: 'Войти в игру', card: '{p} приглашает вас в игру Karvon\nПоле: {b}', turn: 'Ваш ход в Karvon!', play: 'Играть' },
  uz: { hi: 'Karvon oʻyiniga xush kelibsiz! Koʻchalar sotib oling, uylar quring va doʻstlaringiz bilan beshta maydonda savdo qiling.', open: 'Oʻyinni ochish', invited: 'Sizni Karvon oʻyiniga taklif qilishdi. Joy olish uchun bosing.', join: 'Oʻyinga kirish', card: '{p} sizni Karvon oʻyiniga taklif qilmoqda\nMaydon: {b}', turn: 'Karvonda sizning navbatingiz!', play: 'Oʻynash' },
} as const;
export const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function sendButton(token: string, chat: number, text: string, label: string, url: string) {
  return telegram(token, 'sendMessage', { chat_id: chat, text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } });
}
/** A picture card with a button. If Telegram can't fetch the picture, a plain message is sent. */
async function sendCard(token: string, chat: number, photo: string, text: string, label: string, url: string) {
  try { await telegram(token, 'sendPhoto', { chat_id: chat, photo, caption: text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } }); }
  catch (e) { console.warn('card', String(e)); await sendButton(token, chat, text, label, url); }
}
let direct = false, asked = 0;
/** The link into a room. It opens the game at once when the bot has a main Mini App (switched on in BotFather), otherwise it goes through the chat with the bot. */
export async function roomLink(token: string, bot: string, code: string) {
  if (Date.now() - asked > 600000) { asked = Date.now(); direct = await telegram<{ has_main_web_app?: boolean }>(token, 'getMe').then((r) => !!r.has_main_web_app).catch(() => direct); }
  return `https://t.me/${bot}?${direct ? 'startapp' : 'start'}=${code}`;
}
/** Prepares an invitation that the player can send to any chat: a picture, one sentence and a button, with no link to look at. */
export async function inviteCard(token: string, user: { userId: number; firstName: string }, lang: Lang, board: string, world: string, origin: string, link: string) {
  const t = BOT_TEXT[lang], photo = `${origin}/invite/${world}.jpg`;
  const r = await telegram<{ id: string }>(token, 'savePreparedInlineMessage', { user_id: user.userId, allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true, result: { type: 'photo', id: 'invite', photo_url: photo, thumbnail_url: photo, photo_width: 1280, photo_height: 720, caption: t.card.replace('{p}', () => user.firstName).replace('{b}', () => board), reply_markup: { inline_keyboard: [[{ text: t.join, url: link }]] } } });
  return r.id;
}
/** Answers private messages: /start, or /start CODE from an invite link. */
export async function onUpdate(u: any, token: string, origin: string, langOf: (id: number) => Promise<string | null>) {
  const m = u?.message;
  if (!m || m.chat?.type !== 'private' || typeof m.text !== 'string') return;
  const t = BOT_TEXT[asLang((await langOf(m.from.id)) ?? m.from.language_code)];
  const code = /^\/start\s+(\S+)/.exec(m.text)?.[1] ?? '';
  if (CODE.test(code)) return sendCard(token, m.chat.id, `${origin}/invite/classic.jpg`, t.invited, t.join, `${origin}/?room=${code}`);
  return sendCard(token, m.chat.id, `${origin}/invite/classic.jpg`, t.hi, t.open, `${origin}/`);
}
