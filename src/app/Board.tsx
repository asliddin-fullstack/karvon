import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { board, cell, type Kind, type Square } from '../shared/boards';
import { JUMP, speed, stepMs, type Move } from '../shared/pace';
import { hasWonder, type State } from '../shared/engine';
import { COLORS, Figure, GROUP, LOOK, paper } from './art';
import type { Scene } from './stage';
import type { View } from './useRoom';

type Board = ReturnType<typeof board>;
const SIGN: Record<Exclude<Kind, 'street'>, string> = {
  start: 'M4 12h15M13 5l7 7-7 7', jail: 'M5 4v16M10 4v16M14 4v16M19 4v16M3 4h18M3 20h18', holiday: 'M12 8a4 4 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5', gojail: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  air: 'M12 3c1 0 1.500 1.500 1.500 3v4l7 4.500v2L13.500 14.500v4l2 1.500v1.500L12 20.500 8.500 21.500V20l2-1.500v-4L3.500 16.500v-2L10.500 10V6c0-1.500.5-3 1.500-3Z', power: 'M13 3L6 13h5l-1 8 7-10h-5z', water: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  chance: 'M8 8.500a4 4 0 1 1 5.500 3.700c-1 .5-1.500 1.300-1.500 2.800M12 19v.1', treasure: 'M4 10h16v9H4zM4 10c0-3 2-5 4-5h8c2 0 4 2 4 5M12 9v4', tax: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', spin: 'M12 3a9 9 0 1 0 .01 0M12 3v18M3 12h18M5.700 5.700l12.600 12.600M18.300 5.700L5.700 18.300', mine: 'M4 9c5-5 11-5 16 0M12 6v15',
};
export const Sign = ({ k }: { k: Kind }) => (k === 'street' ? null : <svg className="sign" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGN[k]} /></svg>);

// how wide a name is for each pixel of letter height, so that it can be fitted into its square
let pen: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
const wide = (s: string) => { const known = widths.get(s); if (known) return known; pen ??= document.createElement('canvas').getContext('2d')!; pen.font = '700 11px "Source Serif 4", serif'; const x = Math.max(1, pen.measureText(s).width / 11); widths.set(s, x); return x; };
let letters = 0; // 1 when the fonts are here; asked for at the start, so the board is not laid out twice
const fonts = Promise.all(['Aa', 'Яя'].map((x) => document.fonts.load('700 20px "Source Serif 4"', x))).then(() => { widths.clear(); letters = 1; }).catch(() => {});
function useFonts() { const [n, ready] = useState(letters); useEffect(() => { if (!n) void fonts.then(() => ready(letters)); }, []); return n; }

/** Small houses, or one hotel. There is always room for four, so they never run together. tall: one under the other. */
export const Houses = ({ n, tall = false }: { n: number; tall?: boolean }) => {
  if (!n) return null; const at = (k: number) => 0.3 + ((4 - n) / 2 + k) * 10.2;
  return <svg className="built" viewBox={n === 5 ? '0 0 15 13' : tall ? '0 0 10.6 41' : '0 0 41 10.6'} role="img" aria-label={String(n)} strokeWidth=".7" strokeLinejoin="round" stroke="#22150e">{n === 5
    ? <><path fill="#c23a2c" d="M1.8 4.2h11.4v8.300H1.800z" /><path fill="#7d1f17" d="M.8 4.200L7.500.7l6.700 3.500z" /><path stroke="none" fill="#fff3d6" d="M3.400 5.600h1.700v1.800H3.400zM6.650 5.600h1.700v1.800h-1.700zM9.900 5.600h1.700v1.800H9.900zM3.400 8.700h1.700v1.800H3.400zM9.900 8.700h1.700v1.800H9.900zM6.500 9h2v3.200h-2z" /></>
    : Array.from({ length: n }, (_, k) => <g key={k} transform={tall ? `translate(.3 ${at(k)})` : `translate(${at(k)} .3)`}><path fill="#fff6e0" d="M1.300 4.500h7.400v5H1.300z" /><path fill="#2f8a55" d="M.4 5L5 .5 9.600 5z" /><path stroke="none" fill="#22150e" d="M4.100 6.400h1.800v3.100H4.100z" /></g>)}</svg>;
};


type Player = View['players'][number];
const mid = (k: number, size: number, edge: number, all: number) => (k === 0 ? edge / 2 : k === size - 1 ? all - edge / 2 : edge + ((all - 2 * edge) * (k - 0.5)) / (size - 2));
const along = (k: number, size: number, edge: string) => (k === 0 ? `calc(${edge} / 2)` : k === size - 1 ? `calc(100% - ${edge} / 2)` : `calc(${edge} + (100% - 2 * ${edge}) * ${(k - 0.5) / (size - 2)})`);
/** How far from the middle of its square a figure stands. */
const shift = (side: string, me: boolean, dx: number, dy: number) => (side === 't' ? [dx, (me ? 41 : 31) + dy] : side === 'b' ? [dx, (me ? -12 : -5) + dy] : side === 'l' ? [(me ? 39 : 28) + (dx + 12) * 0.6, 13 + dy] : [-(me ? 39 : 28) - (dx + 12) * 0.6, 13 + dy]);

/** The statues look to the left; along the top and the left side they turn round. */
const looksRight = (side: string) => side === 't' || side === 'l';

/** One figure. It is always placed where it belongs; moving is an animation that starts from where it was, drawn by the graphics chip. */
function Pawn({ p, i, b, me, place, move, talk, f }: { f: number; p: Player; i: number; b: Board; me: boolean; place: [number, number, number]; move: Move | null; talk: boolean }) {
  const el = useRef<HTMLSpanElement>(null), last = useRef<[number, number] | null>(null), done = useRef(0), [x, y, side] = cell(b, i), [dx, dy, z] = place, [px, py] = shift(side, me, dx, dy);
  useLayoutEffect(() => {
    const e = el.current!, was = last.current, now: [number, number] = [e.offsetLeft, e.offsetTop]; last.current = now;
    if (!was || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!move || done.current === move.id) { if (was[0] !== now[0] || was[1] !== now[1]) e.animate([{ transform: `translate(${was[0] - now[0]}px, ${was[1] - now[1]}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3, 0, .2, 1)' }); return; }
    done.current = move.id;
    const ring = e.parentElement!, css = getComputedStyle(ring), [ex, ey] = ['--ex', '--ey'].map((k) => parseFloat(css.getPropertyValue(k))), n = b.squares.length, fig = e.firstElementChild!;
    const at = (k: number) => { const [cx, cy, s] = cell(b, k), [ox, oy] = shift(s, true, 0, 0); return [mid(cx, b.w, ex, ring.clientWidth) + ox, mid(cy, b.h, ey, ring.clientHeight) + oy]; };
    const jump = move.how === 'jump', d = move.how === 'back' ? -1 : 1, path = [was, ...(jump ? [] : Array.from({ length: move.n - 1 }, (_, k) => at((move.from + d * (k + 1) + n * 2) % n))), now], ms = (jump ? JUMP : stepMs(move.n)) * f;
    e.animate(path.map(([a, c]) => ({ transform: `translate(${a - now[0]}px, ${c - now[1]}px)`, easing: jump ? 'cubic-bezier(.5, 0, .3, 1)' : 'cubic-bezier(.4, .1, .5, 1)' })), { duration: ms * (path.length - 1) });
    fig.querySelector('img')!.animate([b.squares[move.from].i, ...(jump ? [] : Array.from({ length: move.n - 1 }, (_, k) => (move.from + d * (k + 1) + n * 2) % n)), i].map((k) => ({ scale: looksRight(cell(b, k)[2]) ? '-1 1' : '1 1', easing: 'step-end' })), { duration: ms * (path.length - 1) });
    fig.animate([{ transform: 'none', easing: 'cubic-bezier(.2, .6, .4, 1)' }, { transform: jump ? 'translateY(-70px) scale(1.35)' : 'translateY(-10px)', easing: 'cubic-bezier(.6, 0, .8, .4)' }, { transform: 'none' }], { duration: ms, iterations: path.length - 1 });
  }, [i, px, py, move?.id]);
  return <span ref={el} className={`pawn${me ? ' cur' : ''}${talk ? ' talk' : ''}${looksRight(side) ? ' flip' : ''}`} style={{ left: `calc(${along(x, b.w, 'var(--ex)')} + ${px}px)`, top: `calc(${along(y, b.h, 'var(--ey)')} + ${py}px)`, zIndex: me ? 40 : 10 + y + z }}><Figure c={p.color} /></span>;
}

interface S { v: View; here: number; goal: number; lang: string; pick: (i: number) => void; name: (q: Square) => string; fonts: number }
/** The squares change rarely, so they are drawn again only when something on them changed. */
const Squares = memo(function Squares({ v, here, goal, pick, name }: S) {
  const b = board(v.world);
  return <>{b.squares.map((q) => {
    const [x, y, side] = cell(b, q.i), corner = ['start', 'jail', 'holiday', 'gojail'].includes(q.kind), flat = side === 't' || side === 'b', o = v.owned[q.i], own = o && v.players.find((p) => p.id === o.by), label = name(q), priced = q.price > 0;
    const text = q.kind === 'street' || !priced ? label : '$' + q.price, w = flat || corner ? Math.max(...text.split(/[ -]/).map(wide)) : wide(text);
    return <button key={q.i} onClick={() => pick(q.i)} aria-label={label} className={`q ${side}${corner ? ' co' : ''}${q.kind === 'street' ? '' : ' sp'}${o?.mort ? ' mort' : ''}${here === q.i ? ' here' : ''}${goal === q.i ? ' goal' : ''}`} style={{ gridColumn: x + 1, gridRow: y + 1, '--g': GROUP[q.group], '--own': own && COLORS[own.color], '--w': w } as CSSProperties}>
      {own && <u />}{q.kind === 'street' && <s>{o && (hasWonder(v as unknown as State, o.by, q.group) ? <i>★</i> : null)}{o && <Houses n={o.level} tall={!flat} />}</s>}
      <p>{q.kind !== 'street' && !corner && <Sign k={q.kind} />}<b>{text}</b>{q.kind === 'street' && <small>${q.price}</small>}{q.kind === 'holiday' && v.rules.vacation && <small>${v.pool}</small>}</p>{own && !o.level && <strong />}</button>;
  })}</>;
}, (a, b) => a.v === b.v && a.here === b.here && a.goal === b.goal && a.lang === b.lang && a.fonts === b.fonts);

interface P { v: View; scene: Scene | null; lang: string; pick: (i: number) => void; speaking: (id: string) => boolean; name: (q: Square) => string; children: ReactNode }
export function BoardView({ v, scene, lang, pick, speaking, name, children }: P) {
  const fonts = useFonts(), b = board(v.world), cur = v.players[v.turn], look = LOOK[v.world], move = scene?.move ?? null, at = (p: Player) => scene?.at[p.id] ?? p.pos, here = new Map<number, Player[]>();
  for (const p of v.players) if (!p.out && p !== cur) here.set(at(p), [...(here.get(at(p)) ?? []), p]);
  const place = (p: Player): [number, number, number] => { if (p === cur) return [0, 0, 0]; const l = here.get(at(p))!, k = l.indexOf(p), deep = Math.floor(k / 5), n = Math.min(5, l.length - deep * 5); return [((k % 5) - (n - 1) / 2) * Math.min(13, 46 / n), deep * 9, deep]; };
  return <div className="bo paper" style={paper(look.pa, look.ink)}><div className="ring" style={{ gridTemplateColumns: `var(--ex) repeat(${b.w - 2}, minmax(0, 1fr)) var(--ex)`, gridTemplateRows: `var(--ey) repeat(${b.h - 2}, minmax(0, 1fr)) var(--ey)` }}>
    <Squares v={v} here={cur.out || scene ? -1 : cur.pos} goal={scene?.k === 'move' ? move!.to : -1} lang={lang} pick={pick} name={name} fonts={fonts} />
    <div className="mid">{children}</div>
    {v.players.filter((p) => !p.out).map((p) => <Pawn key={p.id} f={speed(v.rules.fast)} p={p} i={at(p)} b={b} me={p === cur} place={place(p)} move={move?.p === p.id ? move : null} talk={speaking(p.id)} />)}
  </div></div>;
}
