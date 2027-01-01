/** Telegram's own script loads in the background, so that a slow telegram.org can't hold the game back. */
export let tg: any = null;
const q = new URLSearchParams(location.search), w = window as any, hash = new URLSearchParams(location.hash.slice(1));
const met = () => { tg = w.Telegram?.WebApp; try { tg?.ready?.(); tg?.expand?.(); tg?.disableVerticalSwipes?.(); tg?.setHeaderColor?.('#100c18'); } catch { /* old Telegram */ } };
if (w.Telegram) met(); else w.tgLoaded = met;
/** Signed proof of who the player is, read from the address by index.html. On a local dev server, ?dev=7 signs in as made-up player 7. */
export const init: string = w.__init || (location.hostname === 'localhost' ? `dev:${q.get('dev') ?? 1}` : '');
export const inTelegram = hash.has('tgWebAppVersion');
if (!inTelegram && hash.has('tgWebAppData')) history.replaceState(null, '', location.pathname + location.search); // opened in a browser for the microphone: keep the proof out of the history
export const startRoom = (q.get('room') ?? new URLSearchParams(init).get('start_param') ?? '').toUpperCase();
export async function api<T>(path: string, body?: object): Promise<T> {
  const early = path === 'me' && !body && w.__me; if (early) w.__me = null; // already asked for by index.html
  const r: Response = (early && await early.catch(() => null)) || await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'x-init-data': init, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as any).e ?? 'oops');
  return r.json() as Promise<T>;
}
/** Opens the same room in the phone's browser, where the microphone always asks for permission. */
export const inBrowser = (code: string) => tg?.openLink?.(`${location.origin}/?room=${code}#tgWebAppData=${encodeURIComponent(init)}`);
export const buzz = (k: 'light' | 'heavy' = 'light') => { try { tg?.HapticFeedback?.impactOccurred(k); } catch { /* old Telegram */ } };
