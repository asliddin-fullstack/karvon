import { useEffect, useState } from 'react';
import type { World } from '../shared/boards';

const files = import.meta.glob('./pics/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const pic = (name: string): string | undefined => files[`./pics/${name}.webp`];
/** Each player is a small bronze statue on a base in their own colour. The number is Player.color. */
const FIGURE = ['lion', 'athlete', 'horse', 'eagle', 'stag', 'camel', 'knight', 'dancer', 'wolf', 'griffin', 'elephant', 'bull', 'owl', 'cat', 'bear', 'ram'];
export const COLORS = ['#e5484d', '#3b82f6', '#f5a524', '#30a46c', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#84cc16', '#6366f1', '#b45309', '#0ea5e9', '#dc97ff', '#f5f0e6', '#3f3a36', '#8ecae6'];
export const GROUP = ['#7a4f35', '#5c93a6', '#b85a77', '#d07a2c', '#b5352a', '#d3a324', '#3f7a4e', '#24508c', '#6d4a8c', '#2e2a28'];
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
const keep = (key: string, f: () => string) => { let u = made.get(key); if (!u) made.set(key, u = 'data:image/svg+xml,' + encodeURIComponent(f())); return u; };
const svg = (w: number, h: number, d: string, c: string, s: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="${c}" stroke-width="${s}"/></svg>`;
const rosette = (c: string, n: number, a: number, f: number, k: number) => keep(['r', c, n, a, f, k].join(), () => {
  let d = ''; const s = 180;
  for (let j = 0; j < k; j++) { const u = j / k; for (let i = 0; i <= 240; i++) { const t = (i / 240) * 2 * Math.PI, r = s * (0.5 - a * u * 0.5) * (1 - 0.117 * (1 + Math.cos(n * t + u * f))); d += (i ? 'L' : 'M') + (s / 2 + r * Math.cos(t)).toFixed(1) + ' ' + (s / 2 + r * Math.sin(t)).toFixed(1); } d += 'Z'; }
  return svg(s, s, d, c, 0.5);
});
export const Rosette = ({ c, n = 9, a = 0.62, f = 3.1, k = 30, cls = '' }: { c: string; n?: number; a?: number; f?: number; k?: number; cls?: string }) => <img className={'ros ' + cls} src={rosette(c, n, a, f, k)} alt="" />;
export const waves = (c: string) => `url("${keep('w' + c, () => { let d = ''; for (let y = -14; y < 714; y += 4.2) for (let x = 0; x <= 480; x += 6) d += (x ? 'L' : 'M') + x + ' ' + (y + 7 * Math.sin(x / 31 + y / 50) + 4 * Math.sin(x / 13 - y / 37)).toFixed(1); return svg(480, 700, d, c, 0.5); })}")`;
export const Band = ({ c }: { c: string }) => <img className="bandline" alt="" src={keep('b' + c, () => { let d = ''; for (let k = 0; k < 7; k++) for (const s of [1, -1]) for (let x = 0; x <= 340; x += 2) d += (x ? 'L' : 'M') + x + ' ' + (6 + s * 4.6 * Math.sin(x / 7 + k * 0.45)).toFixed(1); return svg(340, 12, d, c, 0.45); })} />;
/** Styles that turn an element into a sheet of printed paper. */
export const paper = (pa: string, ink: string) => ({ '--pa': pa, '--ink': ink, '--waves': waves(ink + '44') }) as React.CSSProperties;

/** Two dice. While they roll, the faces change quickly and then slow down. */
export function Dice({ dice, roll }: { dice: [number, number]; roll: boolean }) {
  const [face, set] = useState(dice);
  useEffect(() => {
    if (!roll) return set(dice);
    const any = (not: number) => 1 + ((not + Math.floor(Math.random() * 5)) % 6), l = [0, 60, 125, 195, 275, 365, 470, 590].map((t) => setTimeout(() => set((f) => [any(f[0]), any(f[1])]), t)); l.push(setTimeout(() => set(dice), 710));
    return () => l.forEach(clearTimeout);
  }, [roll, dice[0], dice[1]]);
  return <div className={'dc' + (roll ? ' roll' : '')}><Die n={face[0]} /><Die n={face[1]} /></div>;
}
export const Die = ({ n }: { n: number }) => { const on = ([[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]])[n - 1]; return <span className="die" role="img" aria-label={String(n)}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={on.includes(i) ? 'o' : ''} />)}</span>; };

const WEDGE = ['+50', '−50', '+100', '✉', '+200', '−100', '➜', '★'];
/** The lucky wheel. at: the prize under the pointer. turns grows with each spin, so it always rolls forward. */
export function Wheel({ at, turns, pa, ink }: { at: number; turns: number; pa: string; ink: string }) {
  const p = (r: number, k: number) => { const a = ((k * 45 - 90) * Math.PI) / 180; return `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`; };
  return <div className="spinner"><div><svg viewBox="0 0 200 200" aria-hidden="true" style={{ transform: `rotate(${turns * 1440 - at * 45}deg)` }}><circle cx="100" cy="100" r="97" fill={pa} stroke={ink} strokeWidth="2.5" />
    {WEDGE.map((w, k) => <g key={k}><path d={`M100 100L${p(92, k - 0.5)}A92 92 0 0 1 ${p(92, k + 0.5)}Z`} fill={k === 7 ? '#d3a324' : k % 2 ? pa : ink} stroke={ink} strokeWidth="1" /><text x="100" y="35" transform={`rotate(${k * 45} 100 100)`} textAnchor="middle" fontSize="19" fontWeight="700" fill={k === 7 || k % 2 ? ink : pa}>{w}</text></g>)}
    <circle cx="100" cy="100" r="17" fill={pa} stroke={ink} strokeWidth="2.5" /></svg><b /></div></div>;
}
