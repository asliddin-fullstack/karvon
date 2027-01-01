// All sounds are made on the phone itself, so there is nothing to download.
let ctx: AudioContext | null = null, out: GainNode | null = null, hiss: AudioBuffer | null = null;
const KEY = 'karvon-sound';
let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
export const soundOn = () => on;
export function setSound(x: boolean) { on = x; try { localStorage.setItem(KEY, x ? 'on' : 'off'); } catch { /* private window */ } if (out) out.gain.value = x ? 0.55 : 0; if (x) play('coin'); }
/** Making the engine takes long on a slow phone, so it is made early; it starts at the first touch. */
export function wake() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' }); out = ctx.createGain(); out.gain.value = on ? 0.55 : 0; out.connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}
/** One audio engine for sounds and voice. Phones only let it start after a touch. */
export function audio(): AudioContext {
  const ctx = wake();
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, () => audio(), { passive: true });

/** A note: pitch, start, length, loudness, shape, and the pitch it slides to. */
function note(f: number, at = 0, len = 0.2, vol = 0.3, type: OscillatorType = 'sine', to = f) {
  const c = ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out!); o.start(t); o.stop(t + len + 0.02);
}
/** A burst of noise: knocks, rattles and paper. */
function puff(f: number, at = 0, len = 0.05, vol = 0.4, q = 1.5, to = f) {
  const c = ctx!, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
  s.buffer = hiss; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b).connect(g).connect(out!); s.start(t, Math.random() * 0.8); s.stop(t + len + 0.02);
}
const knock = (at: number, f = 190, vol = 0.5) => { note(f, at, 0.07, vol, 'sine', f * 0.6); puff(f * 9, at, 0.025, vol * 0.5); };
const ring = (at: number, f: number, vol = 0.16, len = 0.5) => { note(f, at, len, vol); note(f * 2.76, at, len * 0.5, vol * 0.4); };

const S = {
  tap: () => puff(1800, 0, 0.025, 0.18),
  dice: () => { for (const t of [0, 0.09, 0.17, 0.27, 0.39, 0.54, 0.72]) { knock(t, 300 + Math.random() * 160, 0.28); puff(3200, t + 0.02, 0.03, 0.2); } },
  card: () => { puff(900, 0, 0.22, 0.35, 0.8, 4200); knock(0.24, 260, 0.2); },
  fly: () => puff(300, 0, 1.1, 0.4, 0.9, 1500),
  coin: () => { ring(0, 1568); ring(0.08, 2093, 0.16, 0.6); },
  pay: () => { ring(0, 988, 0.13, 0.25); ring(0.09, 740, 0.14, 0.4); },
  buy: () => { knock(0, 130, 0.6); ring(0.12, 1319, 0.12); ring(0.2, 1760, 0.14, 0.6); },
  build: () => { knock(0, 230); knock(0.16, 230); knock(0.32, 290, 0.6); },
  jail: () => { note(98, 0, 0.7, 0.3, 'triangle'); ring(0, 220, 0.22, 0.9); ring(0.05, 311, 0.14, 0.8); },
  turn: () => { ring(0, 784, 0.16); ring(0.14, 1175, 0.18, 0.7); },
  bid: () => { knock(0, 420, 0.35); ring(0.03, 1480, 0.07, 0.2); },
  sold: () => { knock(0, 150, 0.7); knock(0.18, 150, 0.7); },
  bad: () => { note(330, 0, 0.22, 0.2, 'triangle', 262); note(247, 0.2, 0.4, 0.2, 'triangle', 185); },
  dig: () => { puff(700, 0, 0.09, 0.5); puff(1100, 0.13, 0.12, 0.3); },
  cave: () => { puff(140, 0, 1, 0.9, 0.6, 60); note(70, 0, 0.8, 0.4, 'sine', 35); },
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => ring(i * 0.14, f, 0.2, 0.7)),
  message: () => { ring(0, 1245, 0.1, 0.2); ring(0.07, 1661, 0.1, 0.3); },
};
export type Sound = keyof typeof S;
const ready = () => on && !document.hidden && audio().state === 'running';
export function play(k: Sound) { if (ready()) S[k](); }
/** A tap for every square, exactly in step with the figure. */
export function steps(n: number, ms: number) { if (ready()) for (let i = 1; i <= n; i++) knock((i * ms) / 1000 - 0.03, 175 + (i % 2) * 22 + (i === n ? 30 : 0), i === n ? 0.6 : 0.38); }
/** The lucky wheel: fast clicks that slow down. */
export function ticks(f = 1) { if (ready()) for (let i = 0; i < 46; i++) puff(2400, 3.5 * f * (1 - (1 - i / 46) ** 0.38), 0.02, 0.32); }
