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
/** A second way out of the engine, for the film recorder. */
export function ear() { try { const c = audio(), d = c.createMediaStreamDestination(); out!.connect(d); return { stream: d.stream, off: () => { try { out!.disconnect(d); } catch { /* gone */ } } }; } catch { return null; } }
// ---- the narrator: a deep voice that leads the town through the night ----
const LINES = import.meta.glob<string>('./voice/*/*.mp3', { eager: true, query: '?url', import: 'default' }), VOICE = 'karvon-narrator', bufs = new Map<string, Promise<AudioBuffer | null>>();
let speaks = (() => { try { return localStorage.getItem(VOICE) !== 'off'; } catch { return true; } })(), now: AudioBufferSourceNode | null = null, chain = 0, free = 0;
export const narratorOn = () => speaks;
export function setNarrator(x: boolean) { speaks = x; try { localStorage.setItem(VOICE, x ? 'on' : 'off'); } catch { /* private window */ } if (!x) hush(); }
const line = (lang: string, k: string) => { const u = LINES[`./voice/${lang}/${k}.mp3`], id = lang + k; if (!u) return Promise.resolve(null); let p = bufs.get(id); if (!p) { p = fetch(u).then((r) => r.arrayBuffer()).then((b) => wake().decodeAudioData(b)).catch(() => { bufs.delete(id); return null; }); bufs.set(id, p); } return p; };
/** Loads the voice while people still read their roles. */
export const rehearse = async (lang: string) => { if (!on || !speaks) return; for (const u of Object.keys(LINES)) if (u.includes(`/${lang}/`)) await line(lang, u.split('/').pop()!.slice(0, -4)); };
export function hush() { chain++; free = 0; try { now?.stop(); } catch { /* has ended */ } now = null; }
/** Says one line, after the one that is being said. */
export async function tell(lang: string, k: string) {
  if (!speaks || !on || document.hidden) return; const id = chain, b = await line(lang, k); if (!b || id !== chain || !on || document.hidden || audio().state !== 'running') return; const c = audio(), t = Math.max(c.currentTime + 0.03, free); if (t > c.currentTime + 5) return;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = 1.5; s.connect(g).connect(out!); s.start(t); free = t + b.duration - 0.45; now = s;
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
/** Low strings that swell and go. */
function drone(l: number[], len: number, vol = 0.1) { const c = ctx!, t = c.currentTime; for (const f of l) { const o = c.createOscillator(), q = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; q.frequency.value = 340; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + len); o.connect(q).connect(g).connect(out!); o.start(t); o.stop(t + len + 0.1); } }
/** Long noise, such as rain or wind: how high, how long, how loud. */
function wash(f: number, len: number, vol: number) { const c = ctx!, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss; s.loop = true; b.type = 'bandpass'; b.Q.value = 0.5; b.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.25); g.gain.linearRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(out!); s.start(t); s.stop(t + len); }
const boom = (f = 70, vol = 0.9, len = 0.7, at = 0) => note(f * 1.9, at, len, vol, 'sine', f * 0.55);
/** Sounds of the films. */
const F = {
  whoosh: () => puff(300, 0, 0.75, 0.5, 0.8, 1500), paper: () => puff(900, 0, 0.8, 0.4, 0.8, 2600), hit: () => { boom(48, 0.95, 0.8); puff(2000, 0, 0.1, 0.35, 0.8, 300); }, thud: () => boom(62, 0.4, 0.4),
  heart: () => { boom(46, 0.8, 0.26); boom(40, 0.55, 0.24, 0.19); }, off: () => { puff(1900, 0, 0.05, 0.6); boom(50, 0.7, 1); puff(1800, 0, 0.5, 0.25, 0.8, 200); }, night: () => drone([41, 61.7], 8, 0.12), open: () => drone([55, 82.4, 110], 6, 0.1),
  match: () => { puff(4200, 0, 0.12, 0.6, 0.7, 2600); puff(1500, 0.1, 0.9, 0.25, 0.6, 700); }, lamp: () => { knock(0, 900, 0.25); ring(0.04, 1900, 0.05, 0.15); }, good: () => { ring(0, 523, 0.12, 0.9); ring(0.16, 784, 0.14, 1.2); }, wrong: () => { drone([58, 61.5], 2.2, 0.2); boom(44, 0.8, 1); },
  chip: () => { knock(0, 520, 0.4); ring(0.012, 2300, 0.05, 0.1); puff(2600, 0, 0.03, 0.3); }, rails: () => { wash(190, 9, 0.5); for (let i = 0; i < 7; i++) for (const d of [0, 0.17]) { knock(0.3 + i * 1.25 + d, 88, 0.34); puff(1500, 0.3 + i * 1.25 + d, 0.05, 0.12); } }, whistle: () => { for (const f of [466, 554, 698]) { note(f * 0.97, 0.6, 1.5, 0.045, 'triangle', f); } }, waves: () => { wash(360, 9, 0.5); wash(1500, 6, 0.12); note(74, 2.2, 1.1, 0.07, 'sawtooth', 62); }, horn: () => { note(98, 0.5, 2.6, 0.24, 'sawtooth', 96); note(147, 0.5, 2.6, 0.12, 'triangle', 146); }, crickets: () => { wash(300, 9, 0.1); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) note(4300 + (i % 2) * 260, i * 0.95 + j * 0.06, 0.035, 0.03, 'triangle'); },
  rain: () => { wash(5200, 9, 0.07); wash(1700, 9, 0.11); for (let i = 0; i < 40; i++) puff(2400 + Math.random() * 4200, Math.random() * 8.5, 0.016, 0.05 + Math.random() * 0.09, 3); }, wind: () => wash(420, 9, 0.35), thunder: () => { puff(160, 0, 2.2, 0.9, 0.5, 60); boom(42, 0.7, 2); }, glass: () => { puff(5200, 0, 0.1, 0.7, 0.6); for (let i = 0; i < 9; i++) ring(0.03 + Math.random() * 0.5, 2200 + Math.random() * 3600, 0.07, 0.25); }, siren: () => { for (let i = 0; i < 3; i++) { note(560, i * 0.9, 0.46, 0.1, 'triangle', 880); note(880, i * 0.9 + 0.45, 0.46, 0.1, 'triangle', 560); } },
  slam: () => { boom(38, 1, 1.5); puff(260, 0, 0.7, 0.9, 0.6, 70); ring(0.02, 147, 0.25, 1.6); }, gears: () => { for (let i = 0; i < 9; i++) { puff(420, i * 0.24, 0.1, 0.35, 2); knock(i * 0.24, 110, 0.2); } }, steps: () => { for (let i = 0; i < 5; i++) { knock(i * 0.52, 120, 0.3); } }, clock: () => { for (let i = 0; i < 6; i++) knock(i, i % 2 ? 1500 : 1900, 0.1); },
  radio: () => { puff(1800, 0, 1.4, 0.3, 0.5, 3000); for (const t of [0.9, 1.1, 1.3, 1.7]) note(1150, t, 0.12, 0.08, 'square'); }, keys: () => { for (let i = 0; i < 22; i++) puff(2600 + Math.random() * 900, i * 0.085, 0.018, 0.3); }, slap: () => { puff(700, 0, 0.08, 0.9, 0.7, 250); boom(75, 0.9, 0.35); },
};
export type Effect = keyof typeof F;
export function fx(k: Effect) { if (ready()) F[k](); }
export type Sound = keyof typeof S;
const ready = () => on && !document.hidden && audio().state === 'running';
export function play(k: Sound) { if (ready()) S[k](); }
/** A tap for every square, exactly in step with the figure. */
export function steps(n: number, ms: number) { if (ready()) for (let i = 1; i <= n; i++) knock((i * ms) / 1000 - 0.03, 175 + (i % 2) * 22 + (i === n ? 30 : 0), i === n ? 0.6 : 0.38); }
/** The lucky wheel: fast clicks that slow down. */
export function ticks(f = 1) { if (ready()) for (let i = 0; i < 46; i++) puff(2400, 2.85 * f * (1 - (1 - i / 46) ** 0.38), 0.02, 0.32); }
