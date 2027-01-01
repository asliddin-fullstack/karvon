import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action, Player, State } from '../shared/engine';
import { init } from './api';
import { Voice } from './voice';

export type View = Omit<State, 'players'> & { players: (Player & { online: boolean })[] };
export interface Line { n: number; p: string; name: string; text: string }
export interface Live { s: View | null; me: string; skew: number; lines: Line[]; bubbles: { n: number; p: string; k: string }[]; voices: Record<string, { mic: boolean; speaking: boolean }>; voice: Voice | null; online: boolean; error: string; closed: string }

export function useRoom(code: string) {
  const [v, set] = useState<Live>({ s: null, me: '', skew: 0, lines: [], bubbles: [], voices: {}, voice: null, online: false, error: '', closed: '' });
  const ws = useRef<WebSocket | null>(null), voice = useRef<Voice | null>(null);
  const send = useCallback((m: Action | object) => { if (ws.current?.readyState === 1) ws.current.send(m instanceof Uint8Array ? m as Uint8Array<ArrayBuffer> : JSON.stringify(m)); }, []);
  useEffect(() => {
    let stop = false, tries = 0, timer = 0, n = 0;
    const patch = (p: Partial<Live> | ((v: Live) => Partial<Live>)) => set((o) => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
    const end = (closed: string) => { stop = true; voice.current?.leave(); patch({ closed }); };
    const connect = () => {
      const w = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/ws/${code}`); ws.current = w; w.binaryType = 'arraybuffer';
      w.onopen = () => w.send(JSON.stringify({ t: 'hello', init }));
      w.onmessage = (e) => {
        if (typeof e.data !== 'string') return voice.current?.packet(e.data);
        const m = JSON.parse(e.data);
        if (m.t === 'state') {
          if (!voice.current) voice.current = new Voice(m.me, send, () => patch({}));
          if (tries) { tries = 0; voice.current.resume(); }
          patch({ s: m.s, me: m.me, skew: m.now - Date.now(), online: true, voice: voice.current });
        } else if (m.t === 'lines') patch({ lines: m.lines });
        else if (m.t === 'say') patch((o) => ({ lines: [...o.lines, m.line].slice(-50) }));
        else if (m.t === 'chat') { const id = ++n; patch((o) => ({ bubbles: [...o.bubbles, { n: id, p: m.p, k: m.k }].slice(-4) })); setTimeout(() => patch((o) => ({ bubbles: o.bubbles.filter((b) => b.n !== id) })), 4000); }
        else if (m.t === 'voice') { patch({ voices: m.v }); voice.current?.sync(Object.keys(m.v)); }
        else if (m.t === 'rtc') void voice.current?.signal(m.from, m.d);
        else if (m.t === 'left') end(m.kicked ? 'kicked' : 'left');
        else if (m.t === 'error') { if (['auth', 'gone', 'started', 'full'].includes(m.e)) end(m.e); else { patch({ error: m.e }); setTimeout(() => patch({ error: '' }), 2600); } }
      };
      w.onclose = (e) => { if (stop || ws.current !== w) return; if (e.code === 4002) return end('other'); patch({ online: false }); tries++; timer = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries)); };
    };
    connect();
    const wake = () => { if (document.visibilityState === 'visible' && !stop && ws.current?.readyState === 3) { clearTimeout(timer); connect(); } };
    document.addEventListener('visibilitychange', wake);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); voice.current?.leave(); voice.current = null; ws.current?.close(); };
  }, [code, send]);
  return { ...v, send };
}
