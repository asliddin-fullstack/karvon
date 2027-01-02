// The detective's notebook: a cork board with red threads, and private notes about everybody. It stays on this phone.
import { useEffect, useState, type CSSProperties } from 'react';
import { ROLES, type Mafia, type Role } from '../shared/party/mafia';
import { buzz } from './api';
import { pic } from './art';
import { fill } from './i18n';
import type { PT } from './party-texts';
import { fx } from './sound';
import { Sheet } from './ui';

export type Mark = 'ok' | 'hm' | 'bad';
interface Page { m?: Mark; g?: Role; t?: string }
type Pages = Record<string, Page>;
const KEY = 'karvon-notes', SIGN: Record<Mark, string> = { ok: '✓', hm: '?', bad: '✕' };
const read = (game: string): Pages => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return x?.game === game ? x.who : {}; } catch { return {}; } };
/** The notes of this game; the table and the notebook see the same ones. */
export function useNotes(game: string): [Pages, (id: string, x: Page) => void] {
  const [l, set] = useState(() => read(game)); useEffect(() => { const f = () => set(read(game)); f(); addEventListener('notes', f); return () => removeEventListener('notes', f); }, [game]);
  return [l, (id, x) => { const who = read(game); who[id] = { ...who[id], ...x }; try { localStorage.setItem(KEY, JSON.stringify({ game, who })); } catch { /* private window */ } set(who); dispatchEvent(new Event('notes')); }];
}
export const Pin = ({ x }: { x?: Page }) => (x?.m ? <u className={'pin ' + x.m}>{SIGN[x.m]}</u> : null);
interface Who { id: string; name: string; color: number; out: boolean }
export function Notebook({ v, me, p, close }: { v: { game: string; players: Who[]; phase: string; d: Mafia }; me: string; p: PT; close: () => void }) {
  const d = v.d, [notes, write] = useNotes(v.game), days = (d.story ?? []).map((x) => ({ day: x.day, votes: x.votes ?? {}, said: x.said ?? {}, out: x.out })), now = days.at(-1);
  if (now && !Object.keys(now.votes).length) { now.said = { ...d.accused }; now.votes = { ...d.votes }; } // today is not over yet
  const seen = days.filter((x) => Object.keys(x.votes).length + Object.keys(x.said).length), [day, setDay] = useState(seen.at(-1)?.day ?? 0), [at, setAt] = useState(''), one = seen.find((x) => x.day === day), n = v.players.length, who = v.players.find((x) => x.id === at), note = notes[at] ?? {};
  const spot = (i: number) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [50 + Math.cos(a) * 40, 47 + Math.sin(a) * 36]; }, where = new Map(v.players.map((x, i) => [x.id, spot(i)])), name = (id: string) => v.players.find((x) => x.id === id)?.name ?? '';
  const threads = one ? [...Object.entries(one.said).map(([a, b]) => ({ a, b, k: 'said' })), ...Object.entries(one.votes).filter((x) => x[1]).map(([a, b]) => ({ a, b, k: 'vote' }))] : [];
  const facts = seen.flatMap((x) => [...(x.said[at] ? [fill(p.fSaid, { v: x.day, q: name(x.said[at]) })] : []), ...(x.votes[at] ? [fill(p.fVote, { v: x.day, q: name(x.votes[at]) })] : [])]), found = (d.known[me] ?? []).filter((x) => x.id === at).map((x) => (x.role ? fill(p.isRole, { p: name(at), v: p.ROLE[x.role][0] }) : fill(x.yes ? p.isBad : p.isGood, { p: name(at) }))), pairs = (d.pairs?.[me] ?? []).filter((x) => x.a === at || x.b === at).map((x) => fill(x.same ? p.same : p.notSame, { p: name(x.a), q: name(x.b) }));
  return <Sheet title={p.notes} close={close}><div className="cork" style={{ '--n': n } as CSSProperties}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" key={day}>{threads.map(({ a, b, k }, i) => { const [x, y] = where.get(a) ?? [50, 50], [X, Y] = where.get(b) ?? [50, 50], lit = !at || a === at || b === at; return <path key={k + a} className={k + (lit ? '' : ' dim')} pathLength={1} style={{ animationDelay: `${0.1 + i * 0.05}s` }} d={`M${x} ${y}Q${(x + X) / 2 + (50 - (x + X) / 2) * 0.18} ${(y + Y) / 2 + (50 - (y + Y) / 2) * 0.18 + 2} ${X} ${Y}`} />; })}</svg>
    {v.players.map((x, i) => <button key={x.id} className={x.out ? 'out' : ''} aria-pressed={at === x.id} style={{ left: where.get(x.id)![0] + '%', top: where.get(x.id)![1] + '%', rotate: `${((i * 7) % 5) - 2}deg` }} onClick={() => { buzz(); fx('paper'); setAt(at === x.id ? '' : x.id); }}><img src={pic(`cast/mafia${x.color}`)} alt="" /><span>{x.name}</span><Pin x={notes[x.id]} /></button>)}{!threads.length && <p>{p.noThreads}</p>}</div>
    {seen.length > 0 && <div className="days"><span><i className="vote" />{p.tVote}</span><span><i className="said" />{p.tSaid}</span>{seen.length > 1 && seen.map((x) => <button key={x.day} aria-pressed={x.day === day} onClick={() => setDay(x.day)}>{x.day}</button>)}</div>}
    {who ? <div className="leaf" key={at}><h3>{who.name}{who.id === me ? ` (${p.you})` : ''}</h3>{d.roles[at] && who.id !== me && <p><b>{p.ROLE[d.roles[at]][0]}</b></p>}{who.id !== me && !d.roles[at] && <><div className="row stamps">{(['ok', 'hm', 'bad'] as const).map((m) => <button key={m} className={m} aria-pressed={note.m === m} onClick={() => { buzz(); fx('thud'); write(at, { m: note.m === m ? undefined : m }); }}><b>{SIGN[m]}</b>{p.MARK[m]}</button>)}</div>
      <label>{p.guess}<select id="guess" value={note.g ?? ''} onChange={(e) => write(at, { g: (e.target.value || undefined) as Role | undefined })}><option value="">?</option>{ROLES.map((r) => <option key={r} value={r}>{p.ROLE[r][0]}</option>)}</select></label></>}
      <input id="note" maxLength={160} autoComplete="off" value={note.t ?? ''} placeholder={p.noteHere} aria-label={p.noteHere} onChange={(e) => write(at, { t: e.target.value })} />
      {[...found, ...pairs].map((x, i) => <p key={'k' + i}><b>{x}</b></p>)}{facts.map((x) => <p key={x}>{x}</p>)}</div> : <p className="tellme">{p.notesSub}</p>}</Sheet>;
}
