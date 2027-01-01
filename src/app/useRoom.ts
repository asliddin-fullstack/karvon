import { useCallback, useEffect, useRef, useState } from 'react';
import { act, type Action, type Player, type State } from '../shared/engine';
import { init } from './api';
import { Voice } from './voice';

export type View = Omit<State, 'players'> & { players: (Player & { online: boolean })[] };
export interface Line { n: number; p: string; name: string; text: string }
export interface Live { s: View | null; me: string; skew: number; lines: Line[]; bubbles: { n: number; p: string; k: string }[]; voices: Record<string, { mic: boolean; speaking: boolean }>; voice: Voice | null; online: boolean; error: string; closed: string }

/** Moves without luck or rivals. The phone knows the rules, so it shows them at once; the server's answer follows and always wins. */
const SURE = ['buy', 'pass', 'end', 'build', 'sell', 'mortgage', 'redeem', 'wonder', 'bail', 'card', 'raise', 'settle', 'take', 'fly'];
const noLuck = () => { throw new Error('needs the server'); };

export function useRoom(code: string) {
  const [v, set] = useState<Live>({ s: null, me: '', skew: 0, lines: [], bubbles: [], voices: {}, voice: null, online: false, error: '', closed: '' });
  const ws = useRef<WebSocket | null>(null), voice = useRef<Voice | null>(null);
  // real: what the server said last. seen: what is on the screen. ask: the number of the move that has been shown but not yet confirmed
  const game = useRef({ real: null as View | null, seen: null as View | null, me: '', skew: 0, ask: 0, n: 0 });
  const send = useCallback((m: Action | object) => {
    if (ws.current?.readyState !== 1) return;
    if (m instanceof Uint8Array) return ws.current.send(m as Uint8Array<ArrayBuffer>);
    const g = game.current, i = ++g.n; ws.current.send(JSON.stringify({ ...m, i }));
    if (g.seen?.status !== 'play' || 'kind' in g.seen || g.seen.paused || !SURE.includes((m as Action).t)) return;
    try {
      const next = structuredClone(g.seen); act(next as unknown as State, g.me, m as Action, Date.now() + g.skew, noLuck);
      g.ask = i; g.seen = next; set((o) => ({ ...o, s: next }));
      setTimeout(() => { if (g.ask === i) { g.ask = 0; g.seen = g.real; set((o) => ({ ...o, s: g.real })); } }, 5000); // no answer: back to what is certain
    } catch { /* the server decides */ }
  }, []);
  useEffect(() => {
    let stop = false, tries = 0, timer = 0, n = 0;
    const patch = (p: Partial<Live> | ((v: Live) => Partial<Live>)) => set((o) => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
    const end = (closed: string) => { stop = true; voice.current?.leave(); patch({ closed }); };
    const connect = () => {
      const early = (window as any).__ws as { c: string; w: WebSocket; q: MessageEvent[] } | null, mine = !!early && early.c === code && (early.w.readyState < 2 || early.q.length > 0); // opened by index.html
      (window as any).__ws = null; if (early && !mine) early.w.close();
      const w = mine ? early!.w : new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/ws/${code}`); ws.current = w; w.binaryType = 'arraybuffer';
      if (!mine) w.onopen = () => w.send(JSON.stringify({ t: 'hello', init }));
      w.onmessage = (e) => {
        if (typeof e.data !== 'string') return voice.current?.packet(e.data);
        const m = JSON.parse(e.data);
        if (m.t === 'state') {
          if (!voice.current) voice.current = new Voice(m.me, send, () => patch({}));
          if (tries) { tries = 0; voice.current.resume(); }
          const g = game.current; g.real = m.s; g.me = m.me; g.skew = m.now - Date.now(); if (!g.ask || m.i >= g.ask) { g.ask = 0; g.seen = m.s; }
          patch({ s: g.seen, me: m.me, skew: g.skew, online: true, voice: voice.current });
        } else if (m.t === 'lines') patch({ lines: m.lines });
        else if (m.t === 'say') patch((o) => ({ lines: [...o.lines, m.line].slice(-50) }));
        else if (m.t === 'chat') { const id = ++n; patch((o) => ({ bubbles: [...o.bubbles, { n: id, p: m.p, k: m.k }].slice(-4) })); setTimeout(() => patch((o) => ({ bubbles: o.bubbles.filter((b) => b.n !== id) })), 4000); }
        else if (m.t === 'voice') { patch({ voices: m.v }); voice.current?.sync(Object.keys(m.v)); }
        else if (m.t === 'rtc') void voice.current?.signal(m.from, m.d);
        else if (m.t === 'left') end(m.kicked ? 'kicked' : 'left');
        else if (m.t === 'error') { if (['auth', 'gone', 'started', 'full'].includes(m.e)) end(m.e); else { const g = game.current; if (g.ask) { g.ask = 0; g.seen = g.real; } patch({ error: m.e, s: g.seen }); setTimeout(() => patch({ error: '' }), 2600); } }
      };
      w.onclose = (e) => { if (stop || ws.current !== w) return; if (e.code === 4002) return end('other'); game.current.ask = 0; patch({ online: false }); tries++; timer = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries)); };
      if (mine) { for (const e of early!.q) w.onmessage!(e); if (w.readyState === 3) w.onclose(new CloseEvent('close')); }
    };
    connect();
    const wake = () => { if (document.visibilityState === 'visible' && !stop && ws.current?.readyState === 3) { clearTimeout(timer); connect(); } };
    document.addEventListener('visibilitychange', wake);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); voice.current?.leave(); voice.current = null; ws.current?.close(); };
  }, [code, send]);
  return { ...v, send };
}
