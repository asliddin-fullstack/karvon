// The collection of card backs, and the moment when a new one is won.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BACKS, isOpen, type Score } from '../shared/backs';
import { api, buzz } from './api';
import { pic } from './art';
import { fill } from './i18n';
import type { PT } from './party-texts';
import { fx, play } from './sound';
import { Icon, Sheet } from './ui';

type Mine = Score & { back: number };
/** Gives the cards inside an element their back. */
export const backStyle = (i = 0) => (i && BACKS[i] ? { '--bk': `url(${pic('party/back-' + BACKS[i].n)}) 50% / cover no-repeat` } : { '--bk': 'var(--classic)' }) as CSSProperties;
const Look = ({ i }: { i: number }) => <span className="pc back" style={backStyle(i)} />;
export function Backs({ p, close, chosen }: { p: PT; close: () => void; chosen: () => void }) {
  const [s, setS] = useState<Mine | null>(null), [at, setAt] = useState(-1), [err, setErr] = useState(false);
  useEffect(() => { void api<Mine>('backs').then((x) => { setS(x); setAt(x.back); }).catch(() => setErr(true)); }, []);
  const take = (i: number) => { buzz(); setAt(i); if (!s || !isOpen(i, s) || i === s.back) return; fx('slap'); const old = s; setS({ ...s, back: i }); void api('me', { back: i }).then(chosen).catch(() => { setS(old); setErr(true); }); };
  const x = BACKS[at];
  return <Sheet title={p.backs} close={close}>{err && <p role="alert">{p.backsFail}</p>}<div className="album">{BACKS.map((b, i) => { const ok = !s || isOpen(i, s); return <button key={b.n} className={ok ? '' : 'shut'} aria-pressed={s?.back === i} aria-label={p.BACK[b.n]} onClick={() => take(i)}><Look i={i} />{s && (ok ? s.back === i && <i><Icon n="check" /></i> : <b>{Math.min(s[b.k], b.v)}/{b.v}</b>)}</button>; })}</div>
    {x && s && <p className="tellme" role="status"><b>{p.BACK[x.n]}</b>{isOpen(at, s) ? (s.back === at ? p.backOn : '') : fill(p.BACKN[x.k], { v: x.v })}</p>}</Sheet>;
}
/** Looks after a game whether a new back was won, and shows it once. */
export function NewBack({ p, over, chosen }: { p: PT; over: boolean; chosen: () => void }) {
  const had = useRef<Mine | null>(null), [won, setWon] = useState(-1), [gone, setGone] = useState(false);
  useEffect(() => { if (!over) void api<Mine>('backs').then((x) => { had.current ??= x; }).catch(() => {}); }, []);
  useEffect(() => {
    if (!over || !had.current) return; const old = had.current; let off = false, n = 0;
    const ask = () => void api<Mine>('backs').then((x) => { if (off) return; const i = BACKS.findLastIndex((_, k) => isOpen(k, x) && !isOpen(k, old)); if (i > 0) setWon(i); else if (++n < 3) t = setTimeout(ask, 2500); }).catch(() => {});
    let t = setTimeout(ask, 1500); return () => { off = true; clearTimeout(t); };
  }, [over]);
  useEffect(() => { if (won < 1) return; fx('whoosh'); const l = [setTimeout(() => { play('win'); buzz('heavy'); }, 850)]; return () => l.forEach(clearTimeout); }, [won]);
  if (won < 1 || gone) return null;
  return <div className="wonback" role="dialog" aria-label={p.backWon}><i className="rays" /><div className="turn"><Look i={won} /><Look i={0} /></div><div><small>{p.backWon}</small><h2>{p.BACK[BACKS[won].n]}</h2></div><div className="row two"><button onClick={() => setGone(true)}>{p.backLater}</button><button className="main" onClick={() => { setGone(true); void api('me', { back: won }).then(chosen).catch(() => {}); }}>{p.backUse}</button></div></div>;
}
