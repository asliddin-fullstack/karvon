// Mafia, Bunker, Durak and Burkozyol: painted rooms, a lamp over the table, and people who suit each game.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Lang } from '../shared/boards';
import { CAST, LIMIT, OPTS, rank, RANKS, suit, type Kind, type Party, type Seat } from '../shared/party/core';
import { beats, canAdd, canShift, type Durak } from '../shared/party/durak';
import { beatsAll, canLead, combo, force, LAST, sideOf, sum, type Burkozel } from '../shared/party/burkozel';
import { bad, type Mafia } from '../shared/party/mafia';
import { each, LACKS, PARTS, type Bunker, type Part } from '../shared/party/bunker';
import { gameName } from '../shared/party/names';
import { api, buzz, tg } from './api';
import { COLORS, pic } from './art';
import { fill } from './i18n';
import { partyTexts, type PT } from './party-texts';
import { play } from './sound';
import { Bubbles, Chat, Clock, Icon, MuteButton, Sheet, SoundButton, use, VoiceBar, VoiceMark, type Send } from './ui';
import type { Live } from './useRoom';
import './party.css';

type Who = Omit<Seat, 'uid'> & { online: boolean };
type PV<D = any> = Omit<Party<D>, 'players'> & { players: Who[]; must: string[]; hears: string[] | null };
interface Props<D = any> { v: PV<D>; me: Who; p: PT; lang: Lang; act: (m: object) => void; live: Live; busy: boolean }
const url = (n: string) => pic('party/' + n)!;
export const ROOM: Record<Kind, string> = { mafia: 'mafia-room', bunker: 'bunker-door', durak: 'cloth-green', burkozel: 'cloth-red' };
const Person = ({ k, c, cls = '' }: { k: Kind; c: number; cls?: string }) => <span className={`hero ${k === 'bunker' ? 'tall' : 'bust'} ${cls}`} style={{ '--own': COLORS[c] } as CSSProperties}><img src={pic(`cast/${k}${c}`)} alt="" draggable={false} /></span>;
const Back = ({ k }: { k: Kind }) => <img className="roombg" src={url(ROOM[k])} alt="" />;
const nameOf = (v: PV, id?: string) => v.players.find((x) => x.id === id)?.name ?? '';
/** Everybody after me, in the order of play. */
const others = (v: PV, me: Who) => { const i = v.players.indexOf(me); return [...v.players.slice(i + 1), ...v.players.slice(0, i)]; };

export function PartyRoom({ live, send, home }: { live: Live; send: Send; home: () => void }) {
  const { lang } = use(), v = live.s as unknown as PV, me = v.players.find((x) => x.id === live.me), p = partyTexts[lang];
  if (!me) return null;
  return v.status === 'lobby' ? <Lobby v={v} me={me} p={p} live={live} send={send} /> : <Table v={v} me={me} p={p} live={live} send={send} home={home} />;
}

function Lobby({ v, me, p, live, send }: { v: PV; me: Who; p: PT; live: Live; send: Send }) {
  const { t, me: my, lang } = use(), [copied, setCopied] = useState(false), [busy, setBusy] = useState(false), [dress, setDress] = useState(false), host = v.host === me.id, [min, max] = LIMIT[v.kind], k = v.kind;
  const copy = (x: string) => void navigator.clipboard?.writeText(x).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {});
  const invite = async () => {
    const plain = my.bot ? `https://t.me/${my.bot}?start=${v.code}` : v.code; if (!tg?.initData) return copy(plain); setBusy(true);
    const r = await api<{ link: string; id: string | null }>('invite', { code: v.code, world: k, lang }).catch(() => ({ link: plain, id: null })); setBusy(false);
    if (r.id && tg.shareMessage && tg.isVersionAtLeast?.('8.0')) tg.shareMessage(r.id); else tg.openTelegramLink?.(`https://t.me/share/url?url=${encodeURIComponent(r.link)}&text=${encodeURIComponent(t.inviteText)}`);
  };
  return <main className={'lobby party ' + k}><Back k={k} /><div className="top"><div><h1>{gameName(k, lang)}</h1><button className="code" onClick={() => copy(v.code)}>{copied ? t.copied : v.code}</button></div><button onClick={() => send({ t: 'leave' })}>{t.leave}</button></div>
    <ul className="guests">{v.players.map((x) => <li key={x.id}><button className="guest" disabled={x.id !== me.id} aria-label={x.id === me.id ? p.who : x.name} onClick={() => setDress(true)}><Person k={k} c={x.color} /></button><b>{x.name}</b><span>{x.id === v.host ? t.host : x.bot ? t.bot : x.online ? t.ready : t.offline}</span>{host && x.id !== me.id && <button className="round kick" aria-label={`${t.remove}: ${x.name}`} onClick={() => send({ t: 'kick', id: x.id })}><Icon n="close" /></button>}</li>)}</ul>
    <button onClick={() => setDress(true)}>{p.who}</button><div className="row two"><button className="teal" disabled={busy} onClick={() => void invite()}>{t.invite}</button>{host && <button disabled={v.players.length >= max} onClick={() => send({ t: 'addBot' })}>{t.addBot} ({v.players.length}/{max})</button>}</div>
    <fieldset className="tiles" disabled={!host}><legend>{p.opts}</legend>{Object.keys(OPTS[k]).map((o) => <label key={o} className={v.opts[o] ? 'on' : ''}><span><b>{p.O[o][0]}</b>{p.O[o][1]}</span><input id={'opt-' + o} type="checkbox" checked={v.opts[o]} onChange={(e) => send({ t: 'set', opts: { [o]: e.target.checked } })} /></label>)}</fieldset>
    <label className="check"><span><b>{t.openRoom}</b> {t.openSub}</span><input id="open" type="checkbox" disabled={!host} checked={v.open} onChange={(e) => send({ t: 'set', open: e.target.checked })} /></label>
    <div className="foot">{v.players.length < min && <p>{fill(p.need, { v: min })}</p>}{host ? <button className="main" disabled={v.players.length < min} onClick={() => send({ t: 'start' })}>{t.start}</button> : <p>{t.waitHost}</p>}</div>
    {dress && <Sheet title={p.who} close={() => setDress(false)}><div className={'closet cast ' + k}>{Array.from({ length: CAST[k] }, (_, c) => { const x = v.players.find((q) => q.color === c), mine = x?.id === me.id; return <button key={c} aria-pressed={mine} aria-label={String(c + 1)} disabled={!!x && !x.bot && !mine} onClick={() => { send({ t: 'figure', c }); setDress(false); }}><Person k={k} c={c} /></button>; })}</div></Sheet>}</main>;
}

function Table({ v, me, p, live, send, home }: { v: PV; me: Who; p: PT; live: Live; send: Send; home: () => void }) {
  const { t, lang } = use(), [sheet, setSheet] = useState(''), [sent, setSent] = useState<PV | null>(null), k = v.kind, boss = v.host === me.id, over = v.status === 'done';
  const act = (m: object) => { setSent(v); send(m); setTimeout(() => setSent((x) => (x === v ? null : x)), 2500); }, last = v.log.at(-1), must = v.must.includes(me.id), heard = useRef(v.logN);
  useEffect(() => { if (must && !over) { buzz(); play('turn'); } }, [must, v.phase === 'play' ? v.d?.turn ?? v.d?.def : v.phase]);
  useEffect(() => { if (v.logN > heard.current && last) { const s = ({ killed: 'bad', voted: 'sold', exile: 'sold', took: 'pay', beaten: 'card', trick: 'coin', combo: 'win', opened: 'card', special: 'buy', win: 'win', free: 'coin' } as Record<string, Parameters<typeof play>[0]>)[last.k]; if (s) play(s); } heard.current = v.logN; }, [v.logN]);
  // whoever must not be heard now (the sleeping town, the dead) has the microphone switched off for that time
  const quiet = v.hears !== null, wasOn = useRef(false), voice = live.voice;
  useEffect(() => { if (!voice?.on) return; if (quiet && voice.mic) { wasOn.current = true; voice.setMic(false); } else if (!quiet && wasOn.current) { wasOn.current = false; voice.setMic(true); } }, [quiet, voice?.on, voice?.mic]);
  const seen = useRef(live.lines.length), fresh = live.lines.length !== seen.current && sheet !== 'chat'; if (sheet === 'chat') seen.current = live.lines.length;
  const View = { mafia: MafiaTable, bunker: BunkerTable, durak: DurakTable, burkozel: BurkozelTable }[k] as (x: Props) => ReactNode;
  return <main className={`party table ${k} ${v.phase}`}><Back k={k} /><header className="bar"><h1>{title(v, p, lang)}</h1>{!over && <span className="left">{v.paused ? <Icon n="pause" /> : <Clock until={v.deadline} skew={live.skew} />}</span>}<button className="round" aria-label={t.chat} onClick={() => setSheet('chat')}><Icon n="chat" />{fresh && <i className="dot" />}</button><button className="round" aria-label={t.players} onClick={() => setSheet('players')}><Icon n={voice?.on && voice.mic ? 'mic' : 'people'} /></button></header>
    {over ? <Done v={v} me={me} p={p} lang={lang} home={home} /> : <View v={v} me={me} p={p} lang={lang} live={live} act={act} busy={sent === v || !!v.paused} />}
    {v.paused > 0 && !over && <div className="stopped"><h2>{t.paused}</h2><p>{boss ? '' : fill(t.pausedBy, { p: nameOf(v, v.host) })}</p>{(boss || !v.players.find((x) => x.id === v.host)?.online) && <button className="main" onClick={() => send({ t: 'pause', on: false })}>{t.resume}</button>}</div>}
    {sheet === 'chat' && (quiet && !v.hears!.length ? <Sheet title={t.chat} close={() => setSheet('')}><p>{p.asleep}</p></Sheet> : <Chat live={quiet ? { ...live, voice: null } : live} send={send} close={() => setSheet('')} note={quiet ? (me.out ? p.deadTalk : p.nightTalk) : ''} />)}
    {sheet === 'players' && <Sheet title={t.players} close={() => setSheet('')}>{!quiet && <VoiceBar live={live} />}<ul className="list">{v.players.map((x) => <li key={x.id}><Person k={k} c={x.color} cls="mini" /><div className="grow"><b>{x.name} <VoiceMark live={live} id={x.id} /></b><span>{x.quit ? p.gone : x.bot ? t.bot : x.out && k !== 'durak' ? t.out : x.away ? t.away : x.online ? '' : t.offline}</span></div>{!x.bot && <MuteButton live={live} id={x.id} />}</li>)}</ul><div className="row two"><SoundButton />{boss && !over && <button onClick={() => { send({ t: 'pause', on: !v.paused }); setSheet(''); }}><Icon n={v.paused ? 'go' : 'pause'} />{v.paused ? t.resume : t.pause}</button>}</div><button onClick={() => setSheet('rules')}>{t.rules}</button>{!over && <button onClick={() => setSheet('leave')}>{t.leave}</button>}</Sheet>}
    {sheet === 'rules' && <Sheet title={t.rules} close={() => setSheet('')}><ul className="rules">{p.R[k].map((r) => <li key={r}>{r}</li>)}</ul></Sheet>}
    {sheet === 'leave' && <Sheet title={t.leave} close={() => setSheet('')}><p>{p.leaveSure}</p><div className="row two"><button onClick={() => setSheet('')}>{t.stay}</button><button className="main" onClick={() => send({ t: 'leave' })}>{t.leave}</button></div></Sheet>}<Bubbles live={live} /></main>;
}
const title = (v: PV, p: PT, lang: Lang) => (v.status === 'done' ? gameName(v.kind, lang) : v.kind === 'mafia' ? (v.phase === 'roles' ? gameName('mafia', lang) : fill(v.phase === 'night' ? p.night : p.day, { v: v.d.day })) : v.kind === 'bunker' ? p.disaster[v.d.disaster][0] : gameName(v.kind, lang));
function news(v: PV, p: PT) {
  const l = v.log.at(-1); if (!l || !p.L[l.k]) return ''; const x = l.v, w = l.k === 'opened' ? p.K[x as string] : l.k === 'special' ? p.SP[x as string][0] : l.k === 'combo' ? p.CO[x as number] : x; return fill(p.L[l.k], { p: nameOf(v, l.p), q: nameOf(v, l.q), v: w ?? '' });
}
/** One line in big letters and one in small ones. */
const Say = ({ a, b }: { a: ReactNode; b?: ReactNode }) => <div className="say" role="status"><b>{a}</b>{b && <span>{b}</span>}</div>;

// ---- Mafia ----
const ROLE_PIC: Record<string, string> = { mafia: 'r-don', don: 'r-don', detective: 'r-detective', doctor: 'r-doctor', town: 'r-citizen' };
function MafiaTable({ v, me, p, act, live, busy }: Props<Mafia>) {
  const d = v.d, [on, setOn] = useState(''), [hide, setHide] = useState(false), role = d.roles[me.id], must = v.must.includes(me.id), night = v.phase === 'night', turn = v.phase === 'talk' && d.speaker === me.id, known = d.known[me.id] ?? [], last = known.at(-1);
  useEffect(() => setOn(''), [v.phase, d.speaker]);
  const can = (x: Who) => !x.out && !busy && (night ? must && !(bad(role) && bad(d.roles[x.id])) && !(role === 'detective' && x.id === me.id) && !(role === 'doctor' && x.id === d.lastSave) : x.id !== me.id && (turn || (v.phase === 'vote' && must)));
  const n = v.players.length, pick = v.players.find((x) => x.id === on), mine = d.night[me.id];
  if (v.phase === 'roles') return <div className="intro"><div className="rolecard" key="r"><img src={url(ROLE_PIC[role])} alt="" /><h2>{p.ROLE[role][0]}</h2><p>{p.ROLE[role][1]}</p>{bad(role) && v.players.filter((x) => x.id !== me.id && bad(d.roles[x.id])).map((x) => <b key={x.id}>{x.name}: {p.ROLE[d.roles[x.id]][0]}</b>)}</div><p>{p.yourRole}</p>{must ? <button className="main" disabled={busy} onClick={() => act({ t: 'ok' })}>{p.ready}</button> : <p role="status">{p.wait}</p>}</div>;
  const f = d.fell, head = f && (v.phase === 'verdict' ? (f.id ? p.H.vote : p.H.tie) : f.how === 'night' ? p.H.killed : f.how === 'saved' ? p.H.saved : p.H.none);
  return <><div className="ring" style={{ '--n': n } as CSSProperties}>{v.players.map((x, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, sus = v.phase !== 'night' && d.accused[x.id], votes = v.phase === 'verdict' ? Object.values(d.votes).filter((y) => y === x.id).length : 0; return <button key={x.id} disabled={!can(x)} aria-pressed={on === x.id} className={`seat ${x.out ? 'out' : ''} ${v.phase === 'talk' && d.speaker === x.id ? 'now' : ''} ${night && Object.values(d.night).includes(x.id) ? 'aim' : ''}`} style={{ left: `${50 + 39 * Math.cos(a)}%`, top: `${48 + 39 * Math.sin(a)}%` }} onClick={() => setOn(x.id)}><Person k="mafia" c={x.color} /><b>{x.name}<VoiceMark live={live} id={x.id} /></b>{d.roles[x.id] && x.id !== me.id ? <em>{p.ROLE[d.roles[x.id]][0]}</em> : sus ? <em>{fill(p.suspects, { p: nameOf(v, sus) })}</em> : v.phase === 'vote' && x.id in d.votes ? <em>✓</em> : votes ? <em>{votes}</em> : null}</button>; })}</div>
    {night ? <div className="moon" aria-hidden="true" /> : null}
    {me.out ? <Say a={p.watch} b={news(v, p)} /> : night ? (must ? <Say a={p.NA[role]} b={p.choose} /> : <Say a={p.townSleeps} b={mine ? fill(p.chosen, { p: nameOf(v, mine) }) : p.wait} />) : v.phase === 'talk' ? <Say a={turn ? p.youSpeak : fill(p.speak, { p: nameOf(v, d.speaker) })} b={turn ? p.tapAccuse : news(v, p)} /> : <Say a={p.vote} b={v.phase !== 'vote' ? '' : must ? p.choose : fill(p.voted, { v: Object.keys(d.votes).length, q: v.players.filter((x) => !x.out).length })} />}
    <button className="role" onClick={() => setHide(!hide)} aria-expanded={!hide}>{hide ? <b>{p.show}</b> : <><img src={url(ROLE_PIC[role])} alt="" /><span><b>{p.ROLE[role][0]}</b>{last ? fill(last.yes ? p.isBad : p.isGood, { p: nameOf(v, last.id) }) : p.ROLE[role][1]}</span></>}</button>
    <div className="foot">{night && must && <button className="main" disabled={!pick || busy} onClick={() => act({ t: 'pick', id: on })}>{pick ? fill(p.ND[role], { p: pick.name }) : p.choose}</button>}
      {turn && <div className="row two"><button disabled={!pick || busy || d.accused[me.id] === on} onClick={() => act({ t: 'accuse', id: on })}>{pick ? fill(p.accuseP, { p: pick.name }) : p.choose}</button><button className="main" disabled={busy} onClick={() => act({ t: 'done' })}>{p.done}</button></div>}
      {v.phase === 'vote' && must && <div className="row two"><button disabled={busy} onClick={() => act({ t: 'vote', id: '' })}>{p.noVote}</button><button className="main" disabled={!pick || busy} onClick={() => act({ t: 'vote', id: on })}>{pick ? fill(p.voteFor, { p: pick.name }) : p.choose}</button></div>}</div>
    {f && head && (v.phase === 'morning' || v.phase === 'verdict') && <div className="press"><article key={v.phase + d.day}><small>{p.extra} · {fill(p.day, { v: d.day })}</small><h2>{p.paper}</h2><hr />{f.id ? <Person k="mafia" c={v.players.find((x) => x.id === f.id)!.color} /> : <img className="lamp" src={url('mafia-room')} alt="" />}<h3>{fill(head, { p: nameOf(v, f.id) })}</h3><p>{f.id ? (d.roles[f.id] ? fill(p.was, { v: p.ROLE[d.roles[f.id]][0] }) : p.secret) : v.phase === 'verdict' ? p.tieText : f.how === 'saved' ? p.savedText : p.noneText}</p></article></div>}</>;
}

// ---- Bunker ----
const cardText = (p: PT, k: Part, n: number) => (k === 'body' ? p.body(n) : p[k][n]);
function BunkerTable({ v, me, p, act, live, busy }: Props<Bunker>) {
  const { t } = use(), d = v.d, [sel, setSel] = useState<Part | ''>(''), [on, setOn] = useState(''), [look, setLook] = useState(''), [use1, setUse] = useState(false), must = v.must.includes(me.id), turn = v.phase === 'turn' && d.turn === me.id, vote = v.phase === 'vote' && must && !me.out, sp = d.special[me.id], spent = d.used.includes(me.id), target = ['swaphealth', 'swapbag', 'look'].includes(sp), shown = v.players.find((x) => x.id === look);
  useEffect(() => { setSel(d.round === 1 ? 'job' : ''); setOn(''); }, [v.phase, d.turn, d.round]);
  const inside = v.players.filter((x) => !x.out).length, pick = v.players.find((x) => x.id === on), fits = (x: Who) => !x.out && x.id !== me.id && !d.shield.includes(x.id) && (!d.among.length || d.among.includes(x.id));
  if (v.phase === 'story') return <div className="intro"><div className="telegram"><h2>{p.disaster[d.disaster][0]}</h2><p>{p.disaster[d.disaster][1]}</p><hr /><p>{p.shelter[d.shelter]}</p><b>{fill(p.roomFor, { v: d.seats, q: v.players.length })}</b></div>{must ? <button className="main" disabled={busy} onClick={() => act({ t: 'ok' })}>{p.ready}</button> : <p role="status">{p.wait}</p>}</div>;
  return <><Say a={fill(p.roomFor, { v: d.seats, q: inside })} b={`${fill(p.roundN, { v: d.round })}. ${fill(p.lacks, { v: p.NEED[LACKS[d.shelter]].toLowerCase() })}`} />
    <div className="crowd">{v.players.map((x) => <button key={x.id} aria-pressed={vote && on === x.id} className={`seat ${x.out ? 'out' : ''} ${v.phase === 'turn' && d.turn === x.id ? 'now' : ''} ${vote && !fits(x) ? 'dim' : ''}`} onClick={() => (vote && fits(x) && on !== x.id ? setOn(x.id) : setLook(x.id))}><Person k="bunker" c={x.color} /><b>{x.name}<VoiceMark live={live} id={x.id} /></b><em>{d.open[x.id].includes('job') ? p.job[d.hands[x.id].job!] : '···'}{v.phase === 'vote' && x.id in d.votes ? ' ✓' : ''}</em></button>)}</div>
    <Say a={me.out ? p.watch : v.phase === 'vote' ? (d.among.length ? p.again2 : p.whoOut) : turn ? (d.opened ? p.sayWhy : p.openOne) : d.opened ? fill(p.speak, { p: nameOf(v, d.turn) }) : fill(p.opensNow, { p: nameOf(v, d.turn) })} b={news(v, p)} />
    <div className="mycards">{PARTS.map((k) => { const open = d.open[me.id].includes(k); return <button key={k} className={open ? 'open' : ''} aria-pressed={sel === k && turn && !d.opened} disabled={!turn || d.opened || open || busy || (d.round === 1 && k !== 'job')} onClick={() => setSel(k)}><small>{p.K[k]}{open ? '' : `, ${p.hidden}`}</small><b>{cardText(p, k, d.hands[me.id][k]!)}</b></button>; })}{sp && <button className={'gold ' + (spent ? 'open' : '')} disabled={spent || me.out} onClick={() => setUse(true)}><small>{p.K.special}{spent ? `, ${p.usedIt}` : ''}</small><b>{p.SP[sp][0]}</b></button>}</div>
    <div className="foot">{turn && (d.opened || d.open[me.id].length === PARTS.length ? <button className="main" disabled={busy} onClick={() => act({ t: 'done' })}>{p.done}</button> : <button className="main" disabled={!sel || busy} onClick={() => act({ t: 'open', k: sel })}>{sel ? fill(p.openK, { v: p.K[sel] }) : p.openOne}</button>)}{vote && <button className="main" disabled={!pick || busy} onClick={() => act({ t: 'vote', id: on })}>{pick ? fill(p.voteFor, { p: pick.name }) : p.choose}</button>}</div>
    {shown && <Sheet title={shown.name} close={() => setLook('')}><div className="file"><Person k="bunker" c={shown.color} /><dl>{PARTS.filter((k) => d.open[shown.id].includes(k)).map((k) => <div key={k}><dt>{p.K[k]}</dt><dd>{cardText(p, k, d.hands[shown.id][k]!)}</dd></div>)}{!d.open[shown.id].length && <p>{p.nobodyYet}</p>}</dl></div></Sheet>}
    {use1 && sp && <Sheet title={p.SP[sp][0]} close={() => setUse(false)}><p>{p.SP[sp][1]}</p>{target ? <><h3>{p.onWhom}</h3><div className="targets">{v.players.filter((x) => !x.out && x.id !== me.id && !(sp === 'look' && d.open[x.id].length === PARTS.length)).map((x) => <button key={x.id} disabled={busy || !['turn', 'vote'].includes(v.phase)} onClick={() => { act({ t: 'special', id: x.id }); setUse(false); }}><Person k="bunker" c={x.color} />{x.name}</button>)}</div></> : <div className="row two"><button onClick={() => setUse(false)}>{t.back}</button><button className="main" disabled={busy || !['turn', 'vote'].includes(v.phase)} onClick={() => { act({ t: 'special' }); setUse(false); }}>{p.useIt}</button></div>}</Sheet>}
    {v.phase === 'verdict' && d.fell && <div className="exile" key={d.fell}><Person k="bunker" c={v.players.find((x) => x.id === d.fell)!.color} /><h2>{fill(p.outside, { p: nameOf(v, d.fell) })}</h2></div>}</>;
}

// ---- playing cards ----
const PIP = ['M12 2C8 8 3 10.5 3 15a4.4 4.4 0 0 0 7.6 3L9 22h6l-1.6-4A4.4 4.4 0 0 0 21 15C21 10.500 16 8 12 2Z', 'M12 21.500C5 15.500 2.500 12 2.500 8.300A5 5 0 0 1 12 6a5 5 0 0 1 9.500 2.300C21.500 12 19 15.500 12 21.500Z', 'M12 1.800 20 12 12 22.200 4 12Z', 'M12 2a4.600 4.600 0 0 0-3.900 7A4.600 4.600 0 1 0 10.800 16.500L9.200 22h5.600l-1.600-5.500A4.600 4.600 0 1 0 15.900 9 4.600 4.600 0 0 0 12 2Z'];
const Suit = ({ s }: { s: number }) => <svg className={'pip ' + (s === 1 || s === 2 ? 'red' : '')} viewBox="0 0 24 24" aria-hidden="true"><path d={PIP[s]} /></svg>;
function Card({ c, cls = '', style }: { c: number; cls?: string; style?: CSSProperties }) {
  if (c < 0) return <span className={'pc back ' + cls} style={style} />; const r = RANKS[rank(c)], s = suit(c), q = <span><i>{r}</i><Suit s={s} /></span>;
  return <span className={`pc ${s === 1 || s === 2 ? 'red' : ''} ${cls}`} style={style}>{q}{q}{'JQK'.includes(r) ? <img src={url('c-' + r)} alt="" draggable={false} /> : <em><Suit s={s} /></em>}</span>;
}
const Fan = ({ n }: { n: number }) => <span className="fan">{Array.from({ length: Math.min(n, 8) }, (_, i) => <Card key={i} c={-1} />)}{n > 8 && <b>{n}</b>}</span>;
function Hand({ l, up, ok, tap, p }: { l: number[]; up: number[]; ok: (c: number) => boolean; tap: (c: number) => void; p: PT }) {
  const n = l.length, w = n > 12 ? 52 : n > 8 ? 58 : n > 5 ? 66 : 78; // the cards lie closer when there are many
  return <div className="hand" style={{ '--w': w + 'px', '--step': `min(${w - 8}px, calc((100% - ${w + 14}px) / ${Math.max(1, n - 1)}))` } as CSSProperties}>{l.map((c, i) => <button key={c} className={(up.includes(c) ? 'up ' : '') + (ok(c) ? '' : 'no')} aria-pressed={up.includes(c)} aria-label={`${RANKS[rank(c)]} ${p.SU[suit(c)]}`} style={{ left: `calc(50% + (${i} - ${(n - 1) / 2}) * var(--step) - ${w / 2}px)`, rotate: `${(i - (n - 1) / 2) * Math.min(5, 24 / n)}deg`, translate: `0 ${Math.abs(i - (n - 1) / 2) ** 2 * (n > 7 ? 0.5 : 1.3)}px`, animationDelay: `${i * 45}ms` }} onClick={() => tap(c)}><Card c={c} /></button>)}</div>;
}
const Deck = ({ n, trump, p, children }: { n: number; trump: number; p: PT; children?: ReactNode }) => <div className="deck">{n > 0 ? <><Card c={trump} cls="trump" />{n > 1 && <Card c={-1} />}</> : <span className="bigpip"><Suit s={suit(trump)} /></span>}<p><span aria-label={fill(p.trumps, { v: p.SU[suit(trump)] })}>{fill(p.trumps, { v: '' })}<Suit s={suit(trump)} /></span><br />{fill(p.left, { v: n })}{children}</p></div>;

function DurakTable({ v, me, p, act, live, busy }: Props<Durak>) {
  const d = v.d, raw = d.hands[me.id] ?? [], tr = suit(d.trump), hand = [...raw].sort((a, b) => +(suit(a) === tr) - +(suit(b) === tr) || suit(a) - suit(b) || rank(a) - rank(b)), [up, setUp] = useState<number[]>([]), [on, setOn] = useState(-1);
  useEffect(() => { setUp([]); setOn(-1); }, [d.table.length, d.bouts, d.def, d.table.filter((x) => x[1] >= 0).length]);
  const def = d.def === me.id && !d.taking && d.table.some((x) => x[1] < 0), first = !d.table.length && d.atk === me.id, adds = canAdd(d, me.id), shifts = def ? canShift(v as unknown as Party, d) : [], open = d.table.map((x, i) => ({ i, a: x[0], b: x[1] })).filter((x) => x.b < 0);
  const fits = (c: number) => open.filter((x) => beats(c, x.a, d.trump)), ok = (c: number) => (def ? fits(c).length > 0 || shifts.includes(c) : adds.includes(c) && (!first || !up.length || rank(up[0]) === rank(c))), goal = up.length ? fits(up[0]).find((x) => x.i === on) ?? fits(up[0])[0] : undefined;
  const tap = (c: number) => { if (!ok(c) || busy) return; if (def) { setUp(up[0] === c ? [] : [c]); return; } setUp(up.includes(c) ? up.filter((x) => x !== c) : first && up.length && rank(up[0]) !== rank(c) ? [c] : [...up, c]); };
  const must = v.must.includes(me.id), line = me.out ? p.out : first ? p.pickAttack : def ? p.defend : must && !busy ? p.addHint : d.taking ? fill(p.L.takes, { p: nameOf(v, d.def) }) : d.table.length ? fill(p.isDefending, { p: nameOf(v, d.def) }) : fill(p.isAttacking, { p: nameOf(v, d.atk) });
  return <><div className="foes">{others(v, me).map((x) => <div key={x.id} className={`seat ${x.out ? 'out' : ''} ${v.must.includes(x.id) ? 'now' : ''}`}><Person k="durak" c={x.color} /><b>{x.name}<VoiceMark live={live} id={x.id} /></b>{x.out ? <em>{p.out}</em> : <><Fan n={d.hands[x.id].length} /><em>{x.id === d.def ? (d.taking ? p.taking : p.defends) : x.id === d.atk ? p.attacks : ''}</em></>}</div>)}</div>
    <Deck n={d.deck as unknown as number} trump={d.trump} p={p} />
    <div className="felt">{d.table.map((x, i) => <button key={x[0]} className={'pair ' + (goal?.i === i ? 'goal' : '')} disabled={!def || x[1] >= 0} aria-label={`${RANKS[rank(x[0])]} ${p.SU[suit(x[0])]}`} onClick={() => setOn(i)}><Card c={x[0]} cls="in" />{x[1] >= 0 && <Card c={x[1]} cls="in over" />}</button>)}</div>
    <Say a={line} b={news(v, p)} />
    <Hand l={hand} up={up} ok={(c) => !must || ok(c)} tap={tap} p={p} />
    <div className="foot"><div className="row two">{def && <><button disabled={busy} onClick={() => act({ t: 'take' })}>{p.take}</button>{up.length > 0 && shifts.includes(up[0]) && <button disabled={busy} onClick={() => act({ t: 'shift', c: up[0] })}>{p.shift}</button>}<button className="main" disabled={busy || !goal} onClick={() => act({ t: 'beat', c: up[0], on: goal!.i })}>{p.beat}</button></>}
      {first && <button className="main" disabled={busy || !up.length} onClick={() => act({ t: 'put', c: up })}>{p.attack}</button>}{!first && !def && must && <><button disabled={busy} onClick={() => act({ t: 'done' })}>{p.enough}</button><button className="main" disabled={busy || !up.length} onClick={() => act({ t: 'put', c: up })}>{p.add}</button></>}</div></div></>;
}

const sideName = (v: PV<Burkozel>, me: Who, side: string, p: PT) => (v.d.teams ? (side === sideOf(v as any, v.d, me.id) ? p.us : p.them) : side === me.id ? p.you : nameOf(v, side));
function BurkozelTable({ v, me, p, act, live, busy }: Props<Burkozel>) {
  const d = v.d, tr = suit(d.trump), hand = [...d.hands[me.id]].sort((a, b) => +(suit(a) === tr) - +(suit(b) === tr) || suit(a) - suit(b) || force(a) - force(b)), [up, setUp] = useState<number[]>([]), turn = v.phase === 'play' && d.turn === me.id, lead = turn && !d.trick.length, top = d.trick[d.best], n = d.trick[0]?.c.length ?? 0, must = v.must.includes(me.id);
  useEffect(() => setUp([]), [d.turn, v.phase, d.trick.length]);
  const good = lead ? up.length > 0 && canLead(up, d.trump) : turn && up.length === n && beatsAll(up, top.c, d.trump), tap = (c: number) => { if (!turn || busy) return; if (up.includes(c)) return setUp(up.filter((x) => x !== c)); setUp(lead ? (canLead([...up, c], d.trump) || combo(hand, d.trump) ? [...up, c] : [c]) : [...up, c].slice(-n)); }, stake = sum(d.trick.flatMap((x) => x.c).filter((c) => c >= 0));
  const k = combo(hand, d.trump);
  return <><div className="foes">{others(v, me).map((x) => <div key={x.id} className={`seat ${v.must.includes(x.id) ? 'now' : ''}`}><Person k="burkozel" c={x.color} /><b>{x.name}<VoiceMark live={live} id={x.id} /></b><Fan n={d.hands[x.id].length} />{d.teams ? <em>{sideName(v, me, sideOf(v as any, d, x.id), p)}</em> : null}</div>)}</div>
    <Deck n={d.deck as unknown as number} trump={d.trump} p={p}>{Object.entries(d.pen).map(([s, x]) => <span key={s} className="pen">{sideName(v, me, s, p)}: {x}/{LAST}</span>)}</Deck>
    <div className={'felt tricks' + (n > 2 ? ' tight' : '')}>{d.trick.map((x, i) => <div key={x.p} className={'trick ' + (i === d.best ? 'goal' : '')}><span>{x.c.map((c, j) => <Card key={j} c={x.down && v.phase !== 'score' && x.p !== me.id ? -1 : c} cls={'in' + (x.down ? ' down' : '')} />)}</span><em>{nameOf(v, x.p)}{i === d.best && d.trick.length > 1 ? `: ${p.wins}` : x.down ? `: ${p.faceDown}` : ''}</em></div>)}</div>
    <Say a={v.phase === 'claim' && must ? p.claimQ : lead ? p.yourLead : turn ? fill(p.answer, { v: n }) : v.phase === 'show' || v.phase === 'score' ? news(v, p) : fill(p.waitFor, { p: v.must.map((x) => nameOf(v, x)).join(', ') || '…' })} b={v.phase === 'score' ? '' : stake > 0 ? fill(p.stake, { v: stake }) : news(v, p)} />
    <Hand l={hand} up={up} ok={() => true} tap={tap} p={p} />
    <div className="foot"><div className="row two">{v.phase === 'claim' && must && <><button disabled={busy} onClick={() => act({ t: 'let' })}>{p.letIt}</button><button className="main" disabled={busy} onClick={() => act({ t: 'claim' })}>{fill(p.claim, { v: p.CO[k] })}</button></>}{lead && <button className="main" disabled={busy || !good} onClick={() => act({ t: 'put', c: up })}>{p.lead}</button>}{turn && !lead && <><button disabled={busy || up.length !== n} onClick={() => act({ t: 'down', c: up })}>{p.down}</button><button className="main" disabled={busy || !good} onClick={() => act({ t: 'put', c: up })}>{p.beatAll}</button></>}</div></div>
    {d.claim && v.phase === 'play' && !d.trick.length && <p className="flash" key={d.claim.p + d.deal}>{p.CO[d.claim.k]}!</p>}
    {v.phase === 'score' && d.score && <div className="press"><div className="telegram"><h2>{p.dealOver}</h2><ul className="list">{[...d.score].sort((a, b) => b.points - a.points).map((x) => <li key={x.side}><b className="grow">{sideName(v, me, x.side, p)}</b><span>{fill(p.pts, { v: x.points })}{x.pen ? `, ${fill(p.plus, { v: x.pen })}` : ''}</span><b>{d.pen[x.side]}/{LAST}</b></li>)}</ul></div></div>}</>;
}

// ---- the end ----
const Cap = () => <svg className="cap" viewBox="0 0 120 70" aria-hidden="true"><path d="M18 62C6 44 8 22 2 14 20 8 36 20 44 38 46 18 54 6 62 2 70 8 76 20 78 38 86 20 102 8 118 14 112 24 114 44 102 62Z" fill="#a31d2b" stroke="#3a0a10" strokeWidth="1.500" /><path d="M44 38C46 18 54 6 62 2 70 8 76 20 78 38L74 62H46Z" fill="#256b3b" stroke="#0d2b17" strokeWidth="1.500" /><path d="M16 60Q60 46 104 60L102 68Q60 55 18 68Z" fill="#e9cf8f" stroke="#6b4a14" />{[[3, 14], [62, 4], [117, 14]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#f0cf6a" stroke="#6b4a14" />)}</svg>;
const Horns = () => <svg className="cap horns" viewBox="0 0 120 70" aria-hidden="true"><defs><linearGradient id="horn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2b1a0a" /><stop offset=".45" stopColor="#8c6224" /><stop offset=".7" stopColor="#f0d28a" /><stop offset="1" stopColor="#5a3b12" /></linearGradient></defs>{[1, -1].map((m) => <g key={m} transform={m < 0 ? 'translate(120 0) scale(-1 1)' : undefined}><path d="M44 68C22 60 6 42 8 22 9 10 18 2 28 5 22 9 20 16 22 24 26 38 40 46 58 52Z" fill="url(#horn)" stroke="#241404" strokeWidth="1.500" /><path d="M10 30 21 23M14 42 25 33M22 52 32 41M32 61 42 47M43 66 50 50" stroke="#2b1a0a" strokeWidth="1.600" opacity=".6" /></g>)}</svg>;
function Done({ v, me, p, lang, home }: { v: PV; me: Who; p: PT; lang: Lang; home: () => void }) {
  const k = v.kind, d = v.d, loser = v.players.find((x) => x.place === v.players.length && !x.quit) ?? [...v.players].sort((a, b) => b.place - a.place)[0], won = me.place === 1, head = k === 'mafia' ? (d.winner === 'town' ? p.townWon : p.mafiaWon) : k === 'bunker' ? (d.lived ? p.lived : p.died) : k === 'durak' ? (v.log.some((l) => l.k === 'draw') ? p.noDurak : fill(p.durakIs, { p: nameOf(v, v.log.findLast((l) => l.k === 'durak')?.p) })) : fill(p.loses, { p: v.players.filter((x) => x.place !== 1).sort((a, b) => b.place - a.place).filter((x, _i, l) => x.place === l[0].place).map((x) => x.name).join(', ') });
  const fool = k === 'durak' ? v.players.find((x) => x.id === v.log.findLast((l) => l.k === 'durak')?.p) : loser, list = [...v.players].sort((a, b) => a.place - b.place);
  return <div className={`end ${won ? 'won' : ''}`}>{k === 'durak' || k === 'burkozel' ? fool && <div className="fool"><Person k={k} c={fool.color} />{k === 'durak' ? <Cap /> : <Horns />}</div> : <div className={'winners ' + k}>{list.filter((x) => (k === 'bunker' ? !x.out : x.place === 1)).map((x) => <Person key={x.id} k={k} c={x.color} />)}{k === 'bunker' && <i className="door" aria-hidden="true" />}</div>}
    <h2 role="status">{head}</h2>{k === 'bunker' && <><p>{d.lived ? p.livedText : p.diedText} {fill(p.lacks, { v: p.NEED[LACKS[d.shelter]].toLowerCase() })}.</p><ul className="needs">{(d as Bunker).tale!.map((x) => <li key={x.need} className={(x.by.length >= each(d.seats) ? 'ok' : '') + (x.need === LACKS[d.shelter] ? ' key' : '')}><b>{p.NEED[x.need]}</b><span>{x.by.map((i) => nameOf(v, i)).join(', ') || p.nobody}{each(d.seats) > 1 ? ` (${x.by.length}/${each(d.seats)})` : ''}</span></li>)}</ul></>}
    <ul className="list">{list.map((x) => <li key={x.id} className={x.id === me.id ? 'me' : ''}><Person k={k} c={x.color} cls="mini" /><div className="grow"><b>{x.name}</b><span>{k === 'mafia' ? p.ROLE[d.roles[x.id]][0] : k === 'bunker' ? `${p.job[d.hands[x.id].job]}${x.out ? '' : `, ${p.inside.toLowerCase()}`}` : k === 'burkozel' ? fill(p.pen, { v: d.pen[sideOf(v as any, d, x.id)] }) : ''}</span></div><b>{x.place}</b></li>)}</ul><div className="foot"><button className="main" onClick={home}>{p.again}</button></div></div>;
}

