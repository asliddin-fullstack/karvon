export const tg = (window as any).Telegram?.WebApp;
const q = new URLSearchParams(location.search);
/** On a local dev server, ?dev=7 signs in as made-up player 7. */
export const init: string = tg?.initData || (location.hostname === 'localhost' ? `dev:${q.get('dev') ?? 1}` : '');
export const startRoom = (q.get('room') ?? tg?.initDataUnsafe?.start_param ?? '').toUpperCase();
export async function api<T>(path: string, body?: object): Promise<T> {
  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'x-init-data': init, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as any).e ?? 'oops');
  return r.json() as Promise<T>;
}
export const buzz = (k: 'light' | 'heavy' = 'light') => { try { tg?.HapticFeedback?.impactOccurred(k); } catch { /* old Telegram */ } };
