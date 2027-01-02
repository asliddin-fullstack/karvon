import { useEffect, useRef, useState } from 'react';
import type { World } from '../shared/boards';

const files = import.meta.glob('./pics/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const pic = (name: string): string | undefined => files[`./pics/${name}.webp`];
/** Each player is a small bronze statue on a base in their own colour. The number is Player.color. */
const FIGURE = ['lion', 'champion', 'horse', 'eagle', 'stag', 'camel', 'knight', 'dancer', 'wolf', 'griffin', 'elephant', 'bull', 'owl', 'cat', 'bear', 'ram', 'champion']; // the last one is only for games that began with 17 figures
export const COLORS = ['#dc0030', '#0a6bff', '#ffd21a', '#0a8f2e', '#8a15e0', '#ff2fd0', '#00d5f5', '#ff8400', '#7df01a', '#0a0f86', '#7a4200', '#141414', '#ffffff', '#cf9dff', '#006a78', '#a3a184', '#6b0a45']; // as far apart as 17 colours can be
export const GROUP = ['#7a4f35', '#5c93a6', '#b85a77', '#d07a2c', '#b5352a', '#d3a324', '#3f7a4e', '#24508c', '#6d4a8c', '#2e2a28', '#1f7f86'];
/** Paper, ink, and the engraving in the middle of each board. */
export const LOOK: Record<World, { pa: string; ink: string; pic: string; note: string; at: string }> = {
  classic: { pa: '#dfe6d2', ink: '#17402f', pic: 'arch', note: 'arch', at: '50% 30%' }, worldwide: { pa: '#d5e0e6', ink: '#173a5e', pic: 'harbor', note: 'harbor', at: '60% 55%' },
  wonders: { pa: '#ecdfbd', ink: '#5d3f12', pic: 'colosseum', note: 'colosseum', at: '50% 42%' }, wheel: { pa: '#ead6dd', ink: '#6b1d43', pic: '', note: '', at: '' }, valley: { pa: '#eeddbd', ink: '#5b2413', pic: 'dunes2', note: 'dunes2', at: '50% 50%' },
};
export const Figure = ({ c, cls = '' }: { c: number; cls?: string }) => <span className={'fig ' + cls} style={{ '--own': COLORS[c] } as React.CSSProperties}><i /><img src={pic('figures/' + FIGURE[c])} alt="" draggable={false} /></span>;
/** An engraving printed in the ink of the paper it lies on. */
export const Print = ({ n, at, cls = '' }: { n: string; at?: string; cls?: string }) => { const src = pic('places/' + n); return src ? <div className={'print ' + cls}><i style={{ backgroundImage: `url(${src})`, backgroundPosition: at }} /></div> : null; };

// ---- fine line work, like the patterns on paper money, made once and then used as pictures ----
const made = new Map<string, string>();
/** A short address instead of the whole drawing: written into the styles as text, a drawing of 100 KB is read again each time a panel opens. */
const keep = (key: string, f: () => string) => { let u = made.get(key); if (!u) made.set(key, u = URL.createObjectURL(new Blob([f()], { type: 'image/svg+xml' }))); return u; };
const svg = (w: number, h: number, d: string, c: string, s: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="${c}" stroke-width="${s}"/></svg>`;
const rosette = (c: string, n: number, a: number, f: number, k: number) => keep(['r', c, n, a, f, k].join(), () => {
  let d = ''; const s = 180;
  for (let j = 0; j < k; j++) { const u = j / k; for (let i = 0; i <= 240; i++) { const t = (i / 240) * 2 * Math.PI, r = s * (0.5 - a * u * 0.5) * (1 - 0.117 * (1 + Math.cos(n * t + u * f))); d += (i ? 'L' : 'M') + (s / 2 + r * Math.cos(t)).toFixed(1) + ' ' + (s / 2 + r * Math.sin(t)).toFixed(1); } d += 'Z'; }
  return svg(s, s, d, c, 0.5);
});
export const Rosette = ({ c, n = 9, a = 0.62, f = 3.1, k = 30, cls = '' }: { c: string; n?: number; a?: number; f?: number; k?: number; cls?: string }) => <img className={'ros ' + cls} src={rosette(c, n, a, f, k)} alt="" />;
export const waves = (c: string) => `url("${keep('w' + c, () => { let d = ''; for (let y = -14; y < 714; y += 4.2) for (let x = 0; x <= 480; x += 6) d += (x ? 'L' : 'M') + x + ' ' + (y + 7 * Math.sin(x / 31 + y / 50) + 4 * Math.sin(x / 13 - y / 37)).toFixed(1); return svg(480, 700, d, c, 0.5); })}")`;
const band = (c: string) => keep('b' + c, () => { let d = ''; for (let k = 0; k < 7; k++) for (const s of [1, -1]) for (let x = 0; x <= 340; x += 2) d += (x ? 'L' : 'M') + x + ' ' + (6 + s * 4.6 * Math.sin(x / 7 + k * 0.45)).toFixed(1); return svg(340, 12, d, c, 0.45); });
export const Band = ({ c }: { c: string }) => <img className="bandline" alt="" src={band(c)} />;
/** Styles that turn an element into a sheet of printed paper. */
export const paper = (pa: string, ink: string, lines = ink) => { shown.add('w' + lines + '44'); return { '--pa': pa, '--ink': ink, '--waves': waves(lines + '44') } as React.CSSProperties; };
const shown = new Set<string>();
export const DEED = '#3b2a1c'; // the lines on every deed and offer

/** Two dice. While they roll, the faces change quickly and then slow down. */
/** sure: false while the result is still on its way; the dice keep tumbling until then. */
export function Dice({ dice, roll, sure = true, f = 1 }: { f?: number; dice: [number, number]; roll: boolean; sure?: boolean }) {
  const [face, set] = useState(dice), began = useRef(0);
  useEffect(() => {
    if (!roll) { began.current = 0; return set(dice); }
    const gone = performance.now() - (began.current ||= performance.now());
    const any = (not: number) => 1 + ((not + Math.floor(Math.random() * 5)) % 6), turn = () => set((f) => [any(f[0]), any(f[1])]);
    if (!sure) { turn(); const i = setInterval(turn, 85); return () => clearInterval(i); }
    const l = [0, 60, 125, 195, 275, 365, 470, 590].map((t) => t * f).filter((t) => t >= gone).map((t) => setTimeout(turn, t - gone)); l.push(setTimeout(() => set(dice), Math.max(120, 710 * f - gone)));
    return () => l.forEach(clearTimeout);
  }, [roll, sure, dice[0], dice[1]]);
  return <div className={'dc' + (roll ? ' roll' : '')}><Die n={face[0]} /><Die n={face[1]} /></div>;
}
export const Die = ({ n }: { n: number }) => { const on = ([[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]])[n - 1]; return <span className="die" role="img" aria-label={String(n)}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={on.includes(i) ? 'o' : ''} />)}</span>; };

// ---- the lucky wheel: an engraved disc that turns inside a bronze frame ----
/** In the order of WHEEL in the engine: a small drawing and the colour of its field. */
const FIELD: [string, string][] = [
  ['M12 2.800l2.800 5.900 6.400.800-4.700 4.400 1.200 6.400L12 17.200l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.800z', '#c9982f'], ['M6.500 17.500l11-11M7.500 9.800a2.300 2.300 0 1 0 0-4.600a2.300 2.300 0 0 0 0 4.600M16.500 18.800a2.300 2.300 0 1 0 0-4.600a2.300 2.300 0 0 0 0 4.600', '#2c2230'],
  ['M12 3v18M12 4.500h7l2 2.500-2 2.500h-7M12 11H5l-2 2.500L5 16h7', '#2f5a45'], ['M6 21V4h12l-3 4 3 4H6', '#6b1d43'], ['M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C8 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S16 7 12 7', '#2c2230'], ['M3 11.500L12 4l9 7.500M5.500 10v10.500h13V10M10 20.500V15h4v5.500', '#24405f'],
  ['M12 3l8 3v6c0 5-4 8-8 9.500-4-1.500-8-4.500-8-9.500V6zM12 3v18.500M4 11h16', '#8a4b1f'], ['M4 4h16M4 20h16M7 4v16M12 4v16M17 4v16', '#2c2230'], ['M2.500 15c3-4 6 2 9.500-1.500S18 11 21.500 12l-2 4.500c-3-1-5.500 0-8 2s-6 1-7 .5zM3 20l-1 2M6.500 20.500L6 22.500M15 4l1 2.500L18.500 7.500 16 8.500 15 11l-1-2.500L11.500 7.500 14 6.500z', '#2f5a45'],
  ['M19.500 9A8 8 0 1 0 20 14.500M20.500 3.500V9.500h-6', '#6b1d43'], ['M7 13.500a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.500 1.200 3.500 3.500 0 0 1 .500 6.800M13 10.500l-3 5h4l-3 5.500', '#2c2230'], ['M2.500 9c3.500-2 6.500-1 9.500.500C15 8 18 7 21.500 9c0 5-3 7.500-5.500 7.500-2 0-3-1.500-4-3-1 1.500-2 3-4 3-2.500 0-5.500-2.500-5.500-7.500zM6.500 11.800c1-.8 2.200-.6 3 .2M14.500 12c.8-.8 2-1 3-.2', '#24405f']];
const CREAM = '#f7ecd6', GILT = '#d9b366';
const spot = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return (100 + r * Math.cos(a)).toFixed(2) + ' ' + (100 + r * Math.sin(a)).toFixed(2); };
/** Fine wavy rings and rays across the whole disc, a beaded edge, and one drawing in each field. */
const disc = () => keep('wheel', () => {
  let rings = '', rays = '', beads = ''; for (let j = 0; j < 17; j++) { for (let i = 0; i <= 360; i += 2) rings += (i ? 'L' : 'M') + spot(24 + j * 3.1 + 2.4 * Math.sin((i * Math.PI) / 15 + j * 0.55), i); rings += 'Z'; }
  for (let i = 0; i < 360; i += 2.5) rays += 'M' + spot(73, i) + 'L' + spot(79, i); for (let i = 0; i < 72; i++) { const [x, y] = spot(81.5, i * 5).split(' '); beads += `<circle cx="${x}" cy="${y}" r="1"/>`; }
  const fields = FIELD.map(([, c], k) => `<path d="M100 100L${spot(86, k * 30 - 15)}A86 86 0 0 1 ${spot(86, k * 30 + 15)}Z" fill="${c}"/>`).join('');
  const lines = FIELD.map((_, k) => `<path d="M${spot(18, k * 30 - 15)}L${spot(84, k * 30 - 15)}"/>`).join('');
  const signs = FIELD.map(([d], k) => `<g transform="rotate(${k * 30} 100 100) translate(86.800 31) scale(1.100)"><path d="${d}" fill="${k ? 'none' : '#3a1228'}" stroke="${k ? CREAM : '#3a1228'}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 200 200"><defs><radialGradient id="g"><stop offset=".2" stop-color="#000" stop-opacity=".42"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset=".86" stop-color="#000" stop-opacity=".5"/></radialGradient></defs>${fields}<path d="${rings}" fill="none" stroke="${CREAM}" stroke-width=".35" opacity=".42"/><path d="${rays}" stroke="${GILT}" stroke-width=".6" opacity=".8"/><g fill="none" stroke="${GILT}"><circle cx="100" cy="100" r="73" stroke-width=".7"/><circle cx="100" cy="100" r="79" stroke-width=".7"/><g stroke-width="1.100">${lines}</g></g><g fill="${GILT}">${beads}</g>${signs}<circle cx="100" cy="100" r="86" fill="url(#g)"/></svg>`;
});
/** One prize as a small round sign. */
export const PrizeSign = ({ k }: { k: number }) => <svg className="psign" viewBox="-4 -4 32 32" aria-hidden="true" style={{ background: FIELD[k][1] }}><path d={FIELD[k][0]} fill={k ? 'none' : '#3a1228'} stroke={k ? CREAM : '#3a1228'} /></svg>;
/** at: the prize under the pointer. turns grows with each spin, so it always rolls forward. won: the winning field is lit up. */
export function Wheel({ at, turns, won, children }: { at: number; turns: number; won?: boolean; children?: React.ReactNode }) {
  return <div className="spinner"><div><img className="disc" src={disc()} alt="" style={{ transform: `rotate(${turns * 1800 - at * 30}deg)` }} />
    {won && <svg className="lit" viewBox="0 0 200 200" aria-hidden="true"><path d={`M${spot(20, -15)}L${spot(84, -15)}A84 84 0 0 1 ${spot(84, 15)}L${spot(20, 15)}Z`} /></svg>}
    <img className="frame" src={pic('wheel')} alt="" /><svg className="hand" viewBox="0 0 20 30" aria-hidden="true"><defs><linearGradient id="hand"><stop offset="0" stopColor="#f0cf86" /><stop offset=".5" stopColor="#a8742a" /><stop offset="1" stopColor="#5b3a14" /></linearGradient></defs><path d="M10 29L2.500 9a8 8 0 1 1 15 0z" fill="url(#hand)" stroke="#2b1708" /><circle cx="10" cy="8.500" r="3.600" fill="#a11d2e" stroke="#2b1708" strokeWidth=".8" /></svg></div>{children}</div>;
}
/** The engraved disc alone, for the picture of this board in the list. */
export const Disc = () => <img className="ros disc" src={disc()} alt="" />;

// ---- everything heavy is made ahead, in small pieces, while the phone has nothing else to do ----
const PLAIN = '#3b3532';
const rest = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 60));
const ready: HTMLImageElement[] = []; // held, so that the browser keeps them
const load = (u: string) => { const i = new Image(); i.src = u; ready.push(i); void i.decode().catch(() => {}); };
/** Signs that are not in our own letters are looked up in the phone, which is slow the first time. */
const signs = (extra: string) => {
  const e = document.createElement('div'); e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap';
  e.innerHTML = ['500 16px', '700 16px', '700 13px', '500 14px'].map((f) => `<p style="font:${f} 'Source Serif 4',serif">✓★→$${extra}</p>`).join('') + ['24px', '21px', '40px'].map((f) => `<p style="font:700 ${f} var(--title)">Aa Яя ★→</p>`).join('');
  document.body.appendChild(e); void e.offsetHeight; setTimeout(() => e.remove(), 4000);
};
/** The wavy lines have 14 000 points. As a finished picture they cost nothing to show, however often a panel opens. */
function flat(key: string, u: string) {
  const i = new Image(); i.onload = () => {
    if (shown.has(key)) return; // already on the screen: changing it now would flicker
    const c = document.createElement('canvas'); c.width = 720; c.height = 1050; c.getContext('2d')!.drawImage(i, 0, 0, 720, 1050);
    c.toBlob((b) => { if (!b || shown.has(key)) return; const p = URL.createObjectURL(b); made.set(key, p); load(p); URL.revokeObjectURL(u); });
  }; i.src = u;
}
let warmed = false;
export function warm(extra: string, more: (() => void)[] = []) {
  if (warmed) return; warmed = true;
  const main = Object.values(LOOK).map((l) => l.ink), inks = [PLAIN, ...GROUP], first = main[0];
  const wave = (c: string) => () => flat('w' + c + '44', waves(c + '44').slice(5, -2)), jobs = [wave(first), () => load(band(first)), () => signs(extra), ...more, ...main.slice(1).map(wave), () => load(disc()), ...Object.values(LOOK).filter((l) => l.pic).map((l) => () => load(pic('places/' + l.pic)!)),
    ...Object.values(LOOK).map((l) => () => load(l.ink === LOOK.valley.ink ? rosette(l.ink, 14, 0.66, 4.2, 30) : rosette(l.ink, 9, 0.62, 3.1, 30))), ...[PLAIN, ...GROUP].map((c) => () => load(rosette(c, 11, 0.7, 3.4, 24))),
    wave(DEED), ...inks.map((c) => () => load(band(c)))];
  const next = () => { const f = jobs.shift(); if (!f) return; f(); rest(next); };
  rest(next);
}
