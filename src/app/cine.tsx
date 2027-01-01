// The film set as a React part, and the painted pictures that fill the whole screen between the scenes.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { countMs, LEAD_MS, voteMs, type Place } from '../shared/party/core';
import { pic } from './art';
import { Cinema, type Actor } from './cinema';
import { fx, tell, type Effect } from './sound';
import { use } from './ui';
import { Weather } from './weather';

/** Milliseconds until this moment of the server's clock. */
export const until = (deadline: number, skew: number) => deadline - Date.now() - skew;
/** True until so much time is left on the clock; then the part is drawn again. */
export function useBefore(deadline: number, skew: number, rest: number, key: string): boolean {
  const [done, set] = useState(''), ms = until(deadline, skew) - rest; useEffect(() => { if (ms <= 0) return; const t = setTimeout(() => set(key), ms); return () => clearTimeout(t); }, [key, deadline]); return ms > 0 && done !== key;
}
export function Scene({ kind, place = 'city', cast, face, title, onReady, onTap, children }: { kind: 'mafia' | 'bunker'; place?: Place; cast: Actor[]; /** Who is shown on phones that cannot draw the set. */ face?: number; title?: string; onReady: (c: Cinema | null) => void; onTap?: (id: string) => void; children?: ReactNode }) {
  const { lang } = use(), cv = useRef<HTMLCanvasElement>(null), sub = useRef<HTMLParagraphElement>(null), red = useRef<HTMLElement>(null), st = useRef<Cinema | null>(null), [round, again] = useState(0), [plain, setPlain] = useState(false), down = useRef<{ x: number; y: number; far: number } | null>(null), key = cast.map((a) => a.id + a.c + a.on + a.name).join();
  useEffect(() => {
    let c: Cinema; let tint = -1; try {
      c = new Cinema(cv.current!, kind, { tell: (k) => void tell(lang, k), lost: () => setTimeout(() => again((n) => n + 1), 300), flash: (_c, a) => { if (Math.abs(a - tint) > 0.01 || (a === 0 && tint !== 0)) { tint = a; if (red.current) red.current.style.opacity = String(a); } }, say: (b, s = '') => { const e = sub.current; if (!e) return; const on = !!(b || s); e.classList.toggle('on', on); if (on) { e.children[0].textContent = b; e.children[1].textContent = s; } } }, place);
    } catch { setPlain(true); return; }
    st.current = c; c.cast(cast); onReady(c); return () => { st.current = null; onReady(null); c.dispose(); };
  }, [round]);
  useEffect(() => { st.current?.cast(cast); }, [key]);
  return <div className={'cine' + (plain ? ' plain' : '')}>{plain ? <><img src={pic(kind === 'mafia' ? place === 'city' ? 'cine/room' : `cine/view-${place}` : 'cine/bwall')} alt="" />{face != null && <img className="lone" key={face} src={pic(`cine/${kind === 'mafia' ? 'p' : 'b'}${face}`)} alt="" />}</> : <canvas key={round} ref={cv} aria-hidden="true" onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY, far: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { const d = down.current; if (!d) return; const dx = e.clientX - d.x; d.far += Math.abs(dx) + Math.abs(e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; if (d.far > 8) st.current?.turn(dx); }} onPointerCancel={() => { down.current = null; }} onPointerUp={(e) => { const d = down.current; down.current = null; if (d && d.far < 9) { const id = st.current?.who(e.clientX, e.clientY); if (id) onTap?.(id); } }} />}
    <i className="cinered" ref={red} /><p className="cinesub" ref={sub} aria-live="polite"><b /><span /></p>{title && <h2 className="cinetitle">{title}</h2>}{children}</div>;
}
/** A painted picture over the whole screen; the camera comes slowly closer, it rains, the light trembles. */
export function Still({ n, big, small, mood, sound, children }: { n: string; big?: string; small?: string; mood?: 'rain' | 'snow' | 'fire' | 'calm'; sound?: Effect[]; children?: ReactNode }) {
  useEffect(() => { const l = (sound ?? []).map((k, i) => setTimeout(() => fx(k), 200 + i * 900)); return () => l.forEach(clearTimeout); }, [n]);
  return <div className={`still ${mood ?? ''}`} key={n}><img src={pic('cine/' + n)} alt="" />{mood === 'rain' || mood === 'snow' ? <Weather kind={mood} /> : <i className="weather" aria-hidden="true" />}<div role="status">{big && <h2>{big}</h2>}{small && <p>{small}</p>}</div>{children}</div>;
}
/** Whose ballot is shown now, and how many have been opened. Every phone counts by the server's clock. */
export function useOpened(n: number, deadline: number, skew: number, on: boolean): [number, number] {
  const at = () => { const gone = countMs(n) - until(deadline, skew); const k = (x: number) => Math.floor((gone - LEAD_MS - voteMs(n) * x) / voteMs(n)); return Math.min(n - 1, k(0)) * 100 + 100 + Math.max(0, Math.min(n, k(0.68) + 1)); }, [k, set] = useState(0); useEffect(() => { if (!on) return set(0); set(at()); const t = setInterval(() => set(at()), 120); return () => clearInterval(t); }, [on, deadline, n]); return on ? [Math.floor(k / 100) - 1, k % 100] : [-1, 0];
}
