import type { Lang } from '../shared/boards';

export async function telegram<T>(token: string, method: string, body: object = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!j.ok) throw new Error(`telegram ${method}: ${j.description ?? res.status}`);
  return j.result as T;
}
export const asLang = (x: unknown): Lang => (x === 'ru' || x === 'uz' ? x : 'en');
export const BOT_TEXT = {
  en: { hi: 'Welcome to Karvon! Buy streets, build houses and trade with friends on five boards.', open: 'Open the game', invited: 'You are invited to a Karvon game. Tap to take your seat.', join: 'Join the room', turn: 'It is your turn in Karvon!', play: 'Play' },
  ru: { hi: 'Добро пожаловать в Karvon! Покупайте улицы, стройте дома и торгуйтесь с друзьями на пяти полях.', open: 'Открыть игру', invited: 'Вас пригласили в игру Karvon. Нажмите, чтобы занять место.', join: 'Войти в комнату', turn: 'Ваш ход в Karvon!', play: 'Играть' },
  uz: { hi: 'Karvon oʻyiniga xush kelibsiz! Koʻchalar sotib oling, uylar quring va doʻstlaringiz bilan beshta maydonda savdo qiling.', open: 'Oʻyinni ochish', invited: 'Sizni Karvon oʻyiniga taklif qilishdi. Joy olish uchun bosing.', join: 'Xonaga kirish', turn: 'Karvonda sizning navbatingiz!', play: 'Oʻynash' },
} as const;
export const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function sendButton(token: string, chat: number, text: string, label: string, url: string) {
  return telegram(token, 'sendMessage', { chat_id: chat, text, reply_markup: { inline_keyboard: [[{ text: label, web_app: { url } }]] } });
}
/** Answers private messages: /start, or /start CODE from an invite link. */
export async function onUpdate(u: any, token: string, origin: string, langOf: (id: number) => Promise<string | null>) {
  const m = u?.message;
  if (!m || m.chat?.type !== 'private' || typeof m.text !== 'string') return;
  const t = BOT_TEXT[asLang((await langOf(m.from.id)) ?? m.from.language_code)];
  const code = /^\/start\s+(\S+)/.exec(m.text)?.[1] ?? '';
  if (CODE.test(code)) return sendButton(token, m.chat.id, t.invited, t.join, `${origin}/?room=${code}`);
  return sendButton(token, m.chat.id, t.hi, t.open, `${origin}/`);
}
