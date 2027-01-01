// Films the deciding vote, so that it can be sent to a chat.
import { init } from './api';
import type { Cinema } from './cinema';
import { ear } from './sound';

const TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const canFilm = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
export interface Words { top: string; big: string; small: string }
const W = 720, H = 1280;
/** Records while play runs. words tells what is written on the picture at every moment; end is the last page. */
export async function film(st: Cinema, play: () => Promise<unknown>, words: () => Words, end: Words): Promise<Blob | null> {
  const cv = document.createElement('canvas'), x = cv.getContext('2d', { alpha: false })!; cv.width = W; cv.height = H; x.textAlign = 'center';
  const old = document.createElement('canvas'), ox = old.getContext('2d', { alpha: false })!; old.width = W; old.height = H;
  const fit = (s: string, size: number, y: number, c: string) => { let n = size; do x.font = `700 ${n}px 'Old Standard TT', Georgia, serif`; while (x.measureText(s).width > W - 70 && (n -= 3) > 20); x.fillStyle = c; x.shadowColor = '#000'; x.shadowBlur = 22; x.fillText(s, W / 2, y); x.shadowBlur = 0; };
  const shade = x.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, '#050303d0'); shade.addColorStop(0.16, '#05030300'); shade.addColorStop(0.66, '#05030300'); shade.addColorStop(1, '#050303e8');
  const text = (w: Words) => { x.fillStyle = shade; x.fillRect(0, 0, W, H); fit(w.top, 34, 74, '#e9cf8f'); fit(w.big, 74, H - 150, '#f6dfa6'); fit(w.small, 40, H - 88, '#f7eedd'); };
  st.onFrame = (c) => { const k = Math.max(W / c.width, H / c.height), w = c.width * k, h = c.height * k; x.drawImage(c, (W - w) / 2, (H - h) / 2, w, h); ox.drawImage(cv, 0, 0); text(words()); };
  const stream = cv.captureStream(30), tap = ear(); let rec: MediaRecorder | null = null;
  for (const t of TYPES) { if (!MediaRecorder.isTypeSupported(t)) continue; try { const s = new MediaStream([...stream.getVideoTracks(), ...(tap?.stream.getAudioTracks() ?? [])]); rec = new MediaRecorder(s, { mimeType: t, videoBitsPerSecond: 2_600_000, audioBitsPerSecond: 64000 }); break; } catch { /* the next kind */ } }
  const stop = () => { st.onFrame = null; tap?.off(); stream.getTracks().forEach((t) => t.stop()); }; if (!rec) { stop(); return null; }
  const r = rec, parts: Blob[] = []; r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; const over = new Promise<void>((ok) => { r.onstop = () => ok(); r.onerror = () => ok(); });
  try {
    r.start(500); await play(); st.onFrame = null;
    await new Promise<void>((ok) => { const s = performance.now(), go = () => { const t = Math.min(1, (performance.now() - s) / 1900); x.drawImage(old, 0, 0); x.fillStyle = `rgba(8,4,3,${0.62 * Math.min(1, t * 3)})`; x.fillRect(0, 0, W, H); x.globalAlpha = Math.min(1, t * 3); fit(end.top, 36, 74, '#e9cf8f'); fit(end.big, 92, H / 2 - 10, '#f6dfa6'); fit(end.small, 44, H / 2 + 62, '#f7eedd'); x.globalAlpha = 1; if (t < 1) setTimeout(go, 33); else ok(); }; go(); });
  } catch { /* the picture was left */ }
  if (r.state !== 'inactive') r.stop(); await over; stop(); return parts.length ? new Blob(parts, { type: r.mimeType.split(';')[0] }) : null;
}
/** Sends the film to the player's own chat with the bot; the answer is a card that Telegram can pass on. */
export async function upload(b: Blob, lang: string, text: string): Promise<{ id: string | null }> {
  const r = await fetch(`/api/film?lang=${lang}&text=${encodeURIComponent(text)}`, { method: 'POST', headers: { 'x-init-data': init, 'content-type': b.type }, body: b }); const j = (await r.json().catch(() => ({}))) as { id?: string; e?: string };
  if (!r.ok) throw new Error(j.e ?? 'oops'); return { id: j.id ?? null };
}
export function save(b: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'sky-games-mafia.' + (b.type.includes('mp4') ? 'mp4' : 'webm'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
