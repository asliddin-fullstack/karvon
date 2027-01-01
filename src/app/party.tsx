// Mafia, Bunker, Durak and Burkozyol: painted rooms, a lamp over the table, and people who suit each game.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Lang } from '../shared/boards';
import { CAST, countMs, LEAD_MS, LIMIT, MOVE_MS, OPTS, rank, RANKS, suit, voteMs, type Kind, type Party, type Seat } from '../shared/party/core';
import { beats, canAdd, canShift, type Durak } from '../shared/party/durak';
import { beatsAll, canLead, combo, force, LAST, sideOf, sum, type Burkozel } from '../shared/party/burkozel';
import { bad, type Mafia } from '../shared/party/mafia';
import { each, lacksOf, NEEDS, PARTS, type Bunker, type Need, type Part } from '../shared/party/bunker';
import { gameName } from '../shared/party/names';
import { api, buzz, tg } from './api';
import { COLORS, pic } from './art';
import { Scene, Still, until, useBefore, useOpened } from './cine';
import { BLOOD, CURE, FIRE, reel, TORCH, type Ballot, type Cinema } from './cinema';
import { fill } from './i18n';
import { partyTexts, type PT } from './party-texts';
import { fx, play } from './sound';
import { Bubbles, Chat, Clock, Icon, MuteButton, Sheet, SoundButton, use, VoiceBar, VoiceMark, type Send } from './ui';
import type { Live } from './useRoom';
import './party.css';

type Who = Omit<Seat, 'uid'> & { online: boolean };
type PV<D = any> = Omit<Party<D>, 'players'> & { players: Who[]; must: string[]; hears: string[] | null };
interface Props<D = any> { v: PV<D>; me: Who; p: PT; lang: Lang; act: (m: object) => void; live: Live; busy: boolean; /** The game has ended in front of our eyes, so its film is shown. */ film?: boolean; home?: () => void }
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
  useEffect(() => { if (k === 'mafia' || k === 'bunker') for (const u of [...reel(k, v.players.map((x) => x.color)), ...(k === 'mafia' ? ['n0', 'n1', 'n2', 'n3'].map((n) => pic('cine/' + n)!) : [])]) new Image().src = u; }, [v.players.length]);
  return <main className={'lobby party ' + k}><Back k={k} /><div className="top"><div><h1>{gameName(k, lang)}</h1><button className="code" onClick={() => copy(v.code)}>{copied ? t.copied : v.code}</button></div><button onClick={() => send({ t: 'leave' })}>{t.leave}</button></div>
    <ul className="guests">{v.players.map((x) => <li key={x.id}><button className="guest" disabled={x.id !== me.id} aria-label={x.id === me.id ? p.who : x.name} onClick={() => setDress(true)}><Person k={k} c={x.color} /></button><b>{x.name}</b><span>{x.id === v.host ? t.host : x.bot ? t.bot : x.online ? t.ready : t.offline}</span>{host && x.id !== me.id && <button className="round kick" aria-label={`${t.remove}: ${x.name}`} onClick={() => send({ t: 'kick', id: x.id })}><Icon n="close" /></button>}</li>)}</ul>
    <button onClick={() => setDress(true)}>{p.who}</button><div className="row two"><button className="teal" disabled={busy} onClick={() => void invite()}>{t.invite}</button>{host && <button disabled={v.players.length >= max} onClick={() => send({ t: 'addBot' })}>{t.addBot} ({v.players.length}/{max})</button>}</div>
    <fieldset className="tiles" disabled={!host}><legend>{p.opts}</legend>{Object.keys(OPTS[k]).map((o) => <label key={o} className={v.opts[o] ? 'on' : ''}><span><b>{p.O[o][0]}</b>{p.O[o][1]}</span><input id={'opt-' + o} type="checkbox" checked={v.opts[o]} onChange={(e) => send({ t: 'set', opts: { [o]: e.target.checked } })} /></label>)}</fieldset>
    <label className="check"><span><b>{t.openRoom}</b> {t.openSub}</span><input id="open" type="checkbox" disabled={!host} checked={v.open} onChange={(e) => send({ t: 'set', open: e.target.checked })} /></label>
    <div className="foot">{v.players.length < min && <p>{fill(p.need, { v: min })}</p>}{host ? <button className="main" disabled={v.players.length < min} onClick={() => send({ t: 'start' })}>{t.start}</button> : <p>{t.waitHost}</p>}</div>
    {dress && <Sheet title={p.who} close={() => setDress(false)}><div className={'closet cast ' + k}>{Array.from({ length: CAST[k] }, (_, c) => { const x = v.players.find((q) => q.color === c), mine = x?.id === me.id; return <button key={c} aria-pressed={mine} aria-label={String(c + 1)} disabled={!!x && !x.bot && !mine} onClick={() => { send({ t: 'figure', c }); setDress(false); }}><Person k={k} c={c} /></button>; })}</div></Sheet>}</main>;
}

function Table({ v, me, p, live, send, home }: { v: PV; me: Who; p: PT; live: Live; send: Send; home: () => void }) {
  const { t, lang } = use(), [sheet, setSheet] = useState(''), [sent, setSent] = useState<PV | null>(null), k = v.kind, boss = v.host === me.id, over = v.status === 'done', cine = k === 'mafia' || k === 'bunker', saw = useRef(false); if (!over) saw.current = true;
  const act = (m: object) => { setSent(v); send(m); setTimeout(() => setSent((x) => (x === v ? null : x)), 2500); }, last = v.log.at(-1), must = v.must.includes(me.id), heard = useRef(v.logN);
  useEffect(() => { if (must && !over) { buzz(); play('turn'); } }, [must, v.phase === 'play' ? v.d?.turn ?? v.d?.def : v.phase]);
  useEffect(() => { if (v.logN > heard.current && last) { const s = ({ took: 'pay', beaten: 'card', trick: 'coin', combo: 'win', special: 'buy', win: 'win', free: 'coin' } as Record<string, Parameters<typeof play>[0]>)[last.k]; if (s && !(cine && last.k === 'win')) play(s); } heard.current = v.logN; }, [v.logN]);
  // whoever must not be heard now (the sleeping town, the dead) has the microphone switched off for that time
  const quiet = v.hears !== null, wasOn = useRef(false), voice = live.voice;
  useEffect(() => { if (!voice?.on) return; if (quiet && voice.mic) { wasOn.current = true; voice.setMic(false); } else if (!quiet && wasOn.current) { wasOn.current = false; voice.setMic(true); } }, [quiet, voice?.on, voice?.mic]);
  const seen = useRef(live.lines.length), fresh = live.lines.length !== seen.current && sheet !== 'chat'; if (sheet === 'chat') seen.current = live.lines.length;
  const View = { mafia: MafiaTable, bunker: BunkerTable, durak: DurakTable, burkozel: BurkozelTable }[k] as (x: Props) => ReactNode;
  return <main className={`party table ${k} ${v.phase}${cine ? ' set' : ''}`}>{!cine && <Back k={k} />}<header className="bar"><h1>{title(v, p, lang)}</h1>{!over && <span className="left">{v.paused ? <Icon n="pause" /> : <Clock until={v.deadline} skew={live.skew} />}</span>}<button className="round" aria-label={t.chat} onClick={() => setSheet('chat')}><Icon n="chat" />{fresh && <i className="dot" />}</button><button className="round" aria-label={t.players} onClick={() => setSheet('players')}><Icon n={voice?.on && voice.mic ? 'mic' : 'people'} /></button></header>
    {over && !cine ? <Done v={v} me={me} p={p} lang={lang} home={home} film={saw.current} /> : <View film={saw.current} home={home} v={v} me={me} p={p} lang={lang} live={live} act={act} busy={sent === v || !!v.paused} />}
    {v.paused > 0 && !over && <div className="stopped"><h2>{t.paused}</h2><p>{boss ? '' : fill(t.pausedBy, { p: nameOf(v, v.host) })}</p>{(boss || !v.players.find((x) => x.id === v.host)?.online) && <button className="main" onClick={() => send({ t: 'pause', on: false })}>{t.resume}</button>}</div>}
    {sheet === 'chat' && (quiet && !v.hears!.length ? <Sheet title={t.chat} close={() => setSheet('')}><p>{v.phase === 'words' ? p.lastQuiet : p.asleep}</p></Sheet> : <Chat live={quiet ? { ...live, voice: null } : live} send={send} close={() => setSheet('')} note={quiet ? (me.out ? p.deadTalk : p.nightTalk) : ''} />)}
    {sheet === 'players' && <Sheet title={t.players} close={() => setSheet('')}>{!quiet && <VoiceBar live={live} />}<ul className="list">{v.players.map((x) => <li key={x.id}><Person k={k} c={x.color} cls="mini" /><div className="grow"><b>{x.name} <VoiceMark live={live} id={x.id} /></b><span>{x.quit ? p.gone : x.bot ? t.bot : x.out && k !== 'durak' ? t.out : x.away ? t.away : x.online ? '' : t.offline}</span></div>{!x.bot && <MuteButton live={live} id={x.id} />}</li>)}</ul>{k === 'durak' && <HintSwitch p={p} />}<div className="row two"><SoundButton />{boss && !over && <button onClick={() => { send({ t: 'pause', on: !v.paused }); setSheet(''); }}><Icon n={v.paused ? 'go' : 'pause'} />{v.paused ? t.resume : t.pause}</button>}</div><button onClick={() => setSheet('rules')}>{t.rules}</button>{!over && <button onClick={() => setSheet('leave')}>{t.leave}</button>}</Sheet>}
    {sheet === 'rules' && <Sheet title={t.rules} close={() => setSheet('')}><ul className="rules">{p.R[k].map((r) => <li key={r}>{r}</li>)}</ul></Sheet>}
    {sheet === 'leave' && <Sheet title={t.leave} close={() => setSheet('')}><p>{p.leaveSure}</p><div className="row two"><button onClick={() => setSheet('')}>{t.stay}</button><button className="main" onClick={() => send({ t: 'leave' })}>{t.leave}</button></div></Sheet>}<Bubbles live={live} /></main>;
}
const title = (v: PV, p: PT, lang: Lang) => (v.status === 'done' ? gameName(v.kind, lang) : v.kind === 'mafia' ? (v.phase === 'roles' ? gameName('mafia', lang) : fill(v.phase === 'night' ? p.night : p.day, { v: v.d.day })) : v.kind === 'bunker' ? p.disaster[v.d.disaster][0] : gameName(v.kind, lang));
function news(v: PV, p: PT) {
  const l = v.log.at(-1); if (!l || !p.L[l.k]) return ''; const x = l.v, w = l.k === 'opened' ? p.K[x as string] : l.k === 'special' ? p.SP[x as string][0] : l.k === 'combo' ? p.CO[x as number] : l.k === 'radio' ? p.NEED[x as string].toLowerCase() : x; return fill(p.L[l.k], { p: nameOf(v, l.p), q: nameOf(v, l.q), v: w ?? '' });
}
/** One line in big letters and one in small ones. */
const Say = ({ a, b }: { a: ReactNode; b?: ReactNode }) => <div className="say" role="status"><b>{a}</b>{b && <span>{b}</span>}</div>;

// ---- Mafia ----
const ROLE_PIC: Record<string, string> = { mafia: 'r-don', don: 'r-don', detective: 'r-detective', doctor: 'r-doctor', town: 'r-citizen' };
type Table = { [id: string]: string };
const actors = (v: PV, gone = '') => v.players.map((x) => ({ id: x.id, c: x.color, name: x.name, on: !x.out || x.id === gone }));
const faceOf = (v: PV, id?: string) => v.players.find((x) => x.id === id)?.color;
const ballots = (votes: Table): Ballot[] => Object.entries(votes).filter((x) => x[1]).map(([a, b]) => ({ a, b }));
/** Everybody in one or two short rows under the picture: to choose somebody, and to see who is still there. */
function Tray({ v, live, can, on, tap, mark, now = '' }: { v: PV; live: Live; can: (x: Who) => boolean; on: string; tap: (id: string) => void; mark: (x: Who) => ReactNode; now?: string }) {
  const n = v.players.length; return <div className="tray" style={{ '--c': n <= 8 ? n : Math.ceil(n / 2) } as CSSProperties}>{v.players.map((x) => { const m = mark(x); return <button key={x.id} disabled={!can(x)} aria-pressed={on === x.id} className={`seat ${x.out ? 'out' : ''} ${now === x.id ? 'now' : ''}`} onClick={() => tap(x.id)}><Person k={v.kind} c={x.color} cls="head" /><b>{x.name}</b><VoiceMark live={live} id={x.id} />{m != null && m !== '' && <em>{m}</em>}</button>; })}</div>;
}
/** Plays what people do in between: a remark in the chat, a ballot put down. Then the camera goes back to its work. */
function useRemarks(st: Cinema | null, v: PV, live: Live, p: PT, phases: string[], base: () => void) {
  const line = live.lines.at(-1), seen = useRef(line?.n ?? 0), votes = useRef(0), n = v.phase === 'vote' ? Object.keys(v.d.votes).length : 0;
  useEffect(() => { if (!line || line.n <= seen.current) return; seen.current = line.n; if (!st || !phases.includes(v.phase) || v.hears !== null || v.players.find((x) => x.id === line.p)?.out) return; void st.play((id) => st.line(id, line.p, line.text)).then((ok) => { if (ok) base(); }); }, [line?.n, st]);
  useEffect(() => { const more = n > votes.current; votes.current = n; if (!more || !st || v.phase !== 'vote') return; const who = Object.keys(v.d.votes).at(-1)!; void st.play((id) => st.seal(id, who, fill(p.cast1, { p: nameOf(v, who) }))).then((ok) => { if (ok) base(); }); }, [n, st]);
}
/** Under the picture: whose ballot is being opened, and the name on it. */
const Ballots = ({ v, p, b, open }: { v: PV; p: PT; b?: Ballot; open: boolean }) => <Say a={b ? nameOf(v, b.a) : p.countT} b={b ? (open ? `→ ${nameOf(v, b.b)}` : '...') : ''} />;
const marks = (votes: Table, k: number) => { const m = new Map<string, number>(); for (const b of ballots(votes).slice(0, k)) m.set(b.b, (m.get(b.b) ?? 0) + 1); return m; };
const score = (m: Map<string, number>, id: string) => (m.get(id) ? <strong key={m.get(id)}>{m.get(id)}</strong> : null);

function MafiaTable({ v, me, p, lang, act, live, busy, film, home }: Props<Mafia>) {
  const d = v.d, [on, setOn] = useState(''), [hide, setHide] = useState(false), [st, setSt] = useState<Cinema | null>(null), [told, setTold] = useState(false), role = d.roles[me.id], must = v.must.includes(me.id), night = v.phase === 'night', turn = v.phase === 'talk' && d.speaker === me.id, known = d.known[me.id] ?? [], last = known.at(-1), V = useRef(v); V.current = v;
  const key = v.phase + d.day + (v.phase === 'talk' ? d.speaker : ''), intro = useBefore(v.deadline, live.skew, 26400, 'i' + key) && v.phase === 'roles', reels = useBefore(v.deadline, live.skew, 6800, 'm' + key) && v.phase === 'morning', list = ballots(d.votes), [voter, opened] = useOpened(list.length, v.deadline, live.skew, v.phase === 'count'), f = d.fell, gang = v.players.filter((x) => !x.out && bad(d.roles[x.id])).map((x) => x.id), colour = bad(role) ? BLOOD : role === 'doctor' ? CURE : TORCH, lit = bad(role) ? gang : [me.id];
  const falls: [string, string] = [fill(p.falls[0], { v: d.day }), p.falls[1]];
  const base = (fresh = false) => {
    if (!st) return; const v = V.current, d = v.d; if (v.phase === 'done') return; for (const x of v.players) if (x.out && !(v.phase === 'verdict' && d.fell?.id === x.id)) st.leave(x.id);
    if (v.phase === 'roles') void st.play(intro ? st.open : st.rest).then((ok) => { if (ok) void st.play(st.rest); });
    else if (v.phase === 'night') void st.play(!fresh && !me.out && role !== 'town' ? st.again : me.out || role === 'town' ? (i) => st.sleepTown(i, falls, p.wakes) : bad(role) ? (i) => st.wakeGang(i, gang, falls, gang.length > 1 ? p.gangOnly : '') : (i) => st.wakeOne(i, me.id, colour, falls));
    else if (v.phase === 'morning') void st.play(st.dawn); else if (v.phase === 'talk') void st.play((i) => st.speak(i, d.speaker, d.speaker === me.id)); else if (v.phase === 'vote') void st.play(st.rest);
    else if (v.phase === 'count') { const l = ballots(d.votes); void st.play((i) => st.count(i, l, LEAD_MS, voteMs(l.length), countMs(l.length) - until(v.deadline, live.skew), p.toGo, () => {})); }
    else if (v.phase === 'words') void st.play((i) => st.words(i, d.speaker)); else if (v.phase === 'verdict') { const r = d.fell?.id ? d.roles[d.fell.id] : undefined; void st.play(d.fell?.id ? (i) => st.fall(i, d.fell!.id, r ? (bad(r) ? 'bad' : 'good') : 'secret', () => setTold(true)) : st.rest); }
  };
  useEffect(() => { setOn(''); setTold(false); base(true); }, [key, st]);
  useEffect(() => { st?.sleep(reels); }, [reels, st]);
  useRemarks(st, v, live, p, ['talk', 'vote'], base);
  // at night the camera looks at the one who is chosen; the detective learns at once; the mafia see what the others want
  useEffect(() => { if (on && st && night && must) { const lights = lit; void st.play((i) => st.aim(i, on, colour, lights)); } }, [on]);
  const knew = useRef(known.length); useEffect(() => { const more = known.length > knew.current; knew.current = known.length; if (more && st && night && last) void st.play((i) => st.reveal(i, last.id, last.yes, fill(last.yes ? p.isBad : p.isGood, { p: nameOf(v, last.id) }))); }, [known.length]);
  const aims = night && bad(role) ? Object.values(d.night).join() : ''; useEffect(() => { if (st && aims) for (const x of aims.split(',')) st.light(x, BLOOD); }, [aims, st]);
  const points = JSON.stringify(d.accused), old = useRef(points); useEffect(() => { const was = JSON.parse(old.current) as Table, now = d.accused; old.current = points; if (!st || v.phase !== 'talk') return; const who = Object.keys(now).find((k) => now[k] !== was[k]); if (who) void st.play((i) => st.accuse(i, who, now[who], `“${fill(p.iSuspect, { q: nameOf(v, now[who]) })}”`)).then((ok) => { if (ok) base(); }); }, [points]);
  const can = (x: Who) => !x.out && !busy && (night ? must && !me.out && !(bad(role) && bad(d.roles[x.id])) && !(role === 'detective' && x.id === me.id) && !(role === 'doctor' && x.id === d.lastSave) : x.id !== me.id && (turn || (v.phase === 'vote' && must)));
  const tap = (id: string) => { const x = v.players.find((q) => q.id === id); if (x && can(x)) { buzz(); setOn(id); } }, pick = v.players.find((x) => x.id === on), mine = d.night[me.id], tally = marks(d.votes, opened), calm = ['talk', 'vote', 'night'].includes(v.phase), rname = f?.id ? d.roles[f.id] : undefined;
  const scene = <Scene key="scene" kind="mafia" face={faceOf(v, v.phase === 'count' ? list[voter]?.a : v.phase === 'talk' || v.phase === 'words' ? d.speaker : v.phase === 'verdict' ? f?.id : v.phase === 'night' ? on || last?.id : on)} cast={actors(v, v.phase === 'verdict' ? f?.id : '')} title={intro ? gameName('mafia', lang) : ''} onReady={setSt} onTap={tap} />;
  if (v.phase === 'done') return <>{scene}<Credits v={v} me={me} p={p} lang={lang} st={st} film={!!film} home={home!} /></>;
  return <>{scene}
    {v.phase === 'roles' && !intro && <div className="veil"><div className="rolecard"><img src={url(ROLE_PIC[role])} alt="" /><h2>{p.ROLE[role][0]}</h2><p>{p.ROLE[role][1]}</p>{bad(role) && v.players.filter((x) => x.id !== me.id && bad(d.roles[x.id])).map((x) => <b key={x.id}>{x.name}: {p.ROLE[d.roles[x.id]][0]}</b>)}</div><p>{p.yourRole}</p>{must ? <button className="main" disabled={busy} onClick={() => act({ t: 'ok' })}>{p.ready}</button> : <p role="status">{p.wait}</p>}</div>}
    {v.phase === 'count' ? <Ballots v={v} p={p} b={list[voter]} open={opened > voter} /> : v.phase === 'words' ? <Say a={d.speaker === me.id ? p.myLast : fill(p.lastWord, { p: nameOf(v, d.speaker) })} b={d.speaker === me.id ? p.lastSub : ''} /> : v.phase === 'verdict' ? (!f?.id ? <Say a={p.H.tie} b={p.tieText} /> : told ? <Say a={fill(p.H.vote, { p: nameOf(v, f.id) })} b={rname ? fill(p.was, { v: p.ROLE[rname][0] }) : p.secret} /> : <Say a={nameOf(v, f.id)} />) : !calm ? null
      : me.out ? <Say a={p.watch} b={news(v, p)} /> : night ? (must ? <Say a={p.NA[role]} b={p.choose} /> : <Say a={p.townSleeps} b={mine ? fill(p.chosen, { p: nameOf(v, mine) }) : p.wait} />) : v.phase === 'talk' ? <Say a={turn ? p.youSpeak : fill(p.speak, { p: nameOf(v, d.speaker) })} b={turn ? p.tapAccuse : news(v, p)} /> : <Say a={p.vote} b={must ? p.choose : fill(p.voted, { v: Object.keys(d.votes).length, q: v.players.filter((x) => !x.out).length })} />}
    {(calm || v.phase === 'count') && <Tray v={v} live={live} can={can} on={on} tap={tap} now={v.phase === 'talk' ? d.speaker : ''} mark={(x) => (v.phase === 'count' ? score(tally, x.id) : v.phase === 'vote' && x.id in d.votes ? '✓' : night && Object.values(d.night).includes(x.id) ? '●' : d.roles[x.id] && x.id !== me.id ? p.ROLE[d.roles[x.id]][0] : !night && d.accused[x.id] ? '→ ' + nameOf(v, d.accused[x.id]) : null)} />}
    {calm && <button className="role" onClick={() => setHide(!hide)} aria-expanded={!hide}>{hide ? <b>{p.show}</b> : <><img src={url(ROLE_PIC[role])} alt="" /><span><b>{p.ROLE[role][0]}</b>{last ? fill(last.yes ? p.isBad : p.isGood, { p: nameOf(v, last.id) }) : p.ROLE[role][1]}</span></>}</button>}
    {(calm || v.phase === 'words') && <div className="foot">{night && must && !me.out && <button className="main" disabled={!pick || busy} onClick={() => act({ t: 'pick', id: on })}>{pick ? fill(p.ND[role], { p: pick.name }) : p.choose}</button>}
      {turn && <div className="row two"><button disabled={!pick || busy || d.accused[me.id] === on} onClick={() => act({ t: 'accuse', id: on })}>{pick ? fill(p.accuseP, { p: pick.name }) : p.choose}</button><button className="main" disabled={busy} onClick={() => act({ t: 'done' })}>{p.done}</button></div>}
      {v.phase === 'vote' && must && <div className="row two"><button disabled={busy} onClick={() => act({ t: 'vote', id: '' })}>{p.noVote}</button><button className="main" disabled={!pick || busy} onClick={() => act({ t: 'vote', id: on })}>{pick ? fill(p.voteFor, { p: pick.name }) : p.choose}</button></div>}
      {v.phase === 'words' && d.speaker === me.id && <button disabled={busy} onClick={() => act({ t: 'done' })}>{p.noMore}</button>}</div>}
    {reels && f && (() => { const n = f.how === 'night' ? 'n' + (f.n ?? 0) : f.how === 'saved' ? 'saved' : 'quiet'; return <Still n={n} mood={n === 'quiet' ? 'calm' : 'rain'} sound={n === 'quiet' ? ['good'] : n === 'n0' ? ['rain', 'glass', 'thunder'] : n === 'n2' ? ['clock', 'steps', 'heart'] : n === 'saved' ? ['rain', 'steps', 'good'] : ['rain', 'steps', 'thunder']} big={n === 'quiet' ? p.H.none : fill(p.falls[0], { v: d.day })} small={(p.FILM as Record<string, string>)[n]} />; })()}
    {f && v.phase === 'morning' && !reels && <div className="press"><article key={d.day}><small>{p.extra} · {fill(p.day, { v: d.day })}</small><h2>{p.paper}</h2><hr />{f.id ? <Person k="mafia" c={v.players.find((x) => x.id === f.id)!.color} /> : <img className="lamp" src={pic('cine/' + (f.how === 'saved' ? 'saved' : 'quiet'))} alt="" />}<h3>{fill(f.how === 'night' ? p.H.killed : f.how === 'saved' ? p.H.saved : p.H.none, { p: nameOf(v, f.id) })}</h3><p>{f.id ? (rname ? fill(p.was, { v: p.ROLE[rname][0] }) : p.secret) : f.how === 'saved' ? p.savedText : p.noneText}</p></article></div>}</>;
}
/** The end of the film: who won, the vote that decided it, and everybody's real role. */
function Credits({ v, me, p, lang, st, film, home }: { v: PV<Mafia>; me: Who; p: PT; lang: Lang; st: Cinema | null; film: boolean; home: () => void }) {
  const d = v.d, [at, setAt] = useState(film ? 'title' : 'list'), [take, setTake] = useState(film ? 1 : 0), [who, setWho] = useState(-1), alive = useRef(true), page = (d.story ?? []).findLast((x) => x.out && ballots(x.votes).length), cast = [...v.players].sort((a, b) => a.place - b.place || +bad(d.roles[b.id]) - +bad(d.roles[a.id]));
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!st) { const t = setTimeout(() => setAt('list'), 5000); return () => clearTimeout(t); } if (!take) { void st.play(st.rest); return; } for (const x of v.players) if (x.out && page?.out !== x.id && !(page && x.id in page.votes)) st.leave(x.id);
    void (async () => { const go = async (f: () => Promise<boolean>) => { if (!alive.current || !(await f())) throw 0; }; try {
      setAt('title'); await go(() => st.play((i) => st.open(i))); if (page) { setAt('vote'); for (const x of [page.out, ...Object.keys(page.votes)]) st.sit(x); const l = ballots(page.votes); await go(() => st.play((i) => st.count(i, l, 1500, Math.max(1100, Math.min(1900, 11000 / l.length)), 0, p.toGo, () => {}))); } setAt('cast'); await go(() => st.play((i) => st.tour(i, cast.map((x) => ({ id: x.id, bad: bad(d.roles[x.id]) })), Math.max(1300, Math.min(2400, 20000 / cast.length)), setWho))); setAt('list'); void st.play(st.rest);
    } catch { /* skipped */ } })();
  }, [st, take]);
  const win = d.winner === 'town' ? p.townWon : p.mafiaWon, x = cast[who];
  if (at === 'list') return <Done v={v} me={me} p={p} lang={lang} home={home} again={st ? () => { setAt('title'); setTake(take + 1); } : undefined} />;
  return <div className={'credits ' + at}>{at === 'title' ? <h2 key="t">{win}</h2> : at === 'vote' ? <><small>{fill(p.day, { v: page!.day })}</small><h3>{p.decided}</h3></> : at === 'cast' && x ? <div key={x.id}><small>{p.starring}</small><h3>{x.name}</h3><p className={bad(d.roles[x.id]) ? 'bad' : ''}>{p.ROLE[d.roles[x.id]][0]}</p></div> : null}<button onClick={() => { st?.play(st.rest); setAt('list'); }}>{p.skip}</button></div>;
}

// ---- Bunker ----
const cardText = (p: PT, k: Part, n: number) => (k === 'body' ? p.body(n) : p[k][n]);
const WEATHER = ['snow', 'rain', 'calm', 'fire', 'fire', 'fire', 'snow', 'rain'] as const;
const Lacks = ({ v, p }: { v: PV<Bunker>; p: PT }) => <span className="lacks">{lacksOf(v.d).map((n) => <i key={n}>{p.NEED[n]}</i>)}</span>;
function BunkerTable({ v, me, p, lang, act, live, busy, film, home }: Props<Bunker>) {
  const { t } = use(), d = v.d, [st, setSt] = useState<Cinema | null>(null), [sel, setSel] = useState<Part | ''>(''), [on, setOn] = useState(''), [look, setLook] = useState(''), [use1, setUse] = useState(false), must = v.must.includes(me.id), turn = v.phase === 'turn' && d.turn === me.id, vote = v.phase === 'vote' && must && !me.out, sp = d.special[me.id], spent = d.used.includes(me.id), target = ['swaphealth', 'swapbag', 'look'].includes(sp), shown = v.players.find((x) => x.id === look), V = useRef(v); V.current = v;
  const key = v.phase + d.round + (v.phase === 'turn' ? d.turn : v.phase === 'vote' || v.phase === 'count' ? d.among.length : d.fell), story = useBefore(v.deadline, live.skew, 42500, 's' + key) && v.phase === 'story', radio = useBefore(v.deadline, live.skew, MOVE_MS, 'r' + key) && v.phase === 'turn' && d.radio?.round === d.round && !d.went.length, list = ballots(d.votes), [voter, opened] = useOpened(list.length, v.deadline, live.skew, v.phase === 'count'), tally = marks(d.votes, opened);
  const base = () => {
    if (!st) return; const v = V.current, d = v.d; if (v.phase === 'done') return; for (const x of v.players) if (x.out && !(v.phase === 'verdict' && d.fell === x.id)) st.leave(x.id); if (v.phase !== 'verdict') st.reopen();
    if (v.phase === 'turn') void st.play((i) => st.speak(i, d.turn, d.turn === me.id)); else if (v.phase === 'count') { const l = ballots(d.votes); void st.play((i) => st.count(i, l, LEAD_MS, voteMs(l.length), countMs(l.length) - until(v.deadline, live.skew), p.toGo, () => {})); } else if (v.phase === 'verdict') void st.play((i) => st.exile(i, d.fell)); else void st.play(st.rest);
  };
  useEffect(() => { setSel(d.round === 1 ? 'job' : ''); setOn(''); base(); }, [key, st]);
  useEffect(() => { st?.sleep(v.phase === 'story' || radio); }, [v.phase, radio, st]);
  useRemarks(st, v, live, p, ['turn', 'vote'], base);
  // a card that has just been opened is held up for everybody
  const open = JSON.stringify(d.open), was = useRef(open), [card, setCard] = useState<{ id: string; k: Part; n: number } | null>(null); useEffect(() => { const o = JSON.parse(was.current) as Record<string, Part[]>; was.current = open; for (const x of v.players) { const k = d.open[x.id].filter((y) => !o[x.id]?.includes(y)).at(-1); if (k) { setCard({ id: x.id, k, n: Date.now() }); fx('slap'); } } }, [open]);
  useEffect(() => { if (!card) return; const t = setTimeout(() => setCard(null), 3600); return () => clearTimeout(t); }, [card]);
  const inside = v.players.filter((x) => !x.out).length, pick = v.players.find((x) => x.id === on), fits = (x: Who) => !x.out && x.id !== me.id && !d.shield.includes(x.id) && (!d.among.length || d.among.includes(x.id)), tap = (id: string) => { const x = v.players.find((q) => q.id === id)!; if (vote && fits(x) && on !== id) { buzz(); setOn(id); } else setLook(id); };
  const scene = <Scene key="scene" kind="bunker" face={faceOf(v, v.phase === 'count' ? list[voter]?.a : v.phase === 'turn' ? d.turn : v.phase === 'verdict' ? d.fell : on)} cast={actors(v, v.phase === 'verdict' ? d.fell : '')} onReady={setSt} onTap={tap}>{!['story', 'done', 'verdict', 'count'].includes(v.phase) && <button className="files" onClick={() => setLook('all')}>{p.allCards}</button>}{card && v.phase !== 'done' && <div className="shown" key={card.n}><small>{nameOf(v, card.id)}</small><span>{p.K[card.k]}</span><b>{cardText(p, card.k, d.hands[card.id][card.k]!)}</b></div>}</Scene>;
  if (v.phase === 'done') return <>{scene}<ShelterEnd v={v} me={me} p={p} lang={lang} st={st} film={!!film} home={home!} /></>;
  const busyCards = v.phase === 'turn' || v.phase === 'vote';
  return <>{scene}
    {v.phase === 'story' && <Still n={'d' + d.disaster} mood={WEATHER[d.disaster]} sound={['wind', 'open', d.disaster === 1 || d.disaster === 5 ? 'thunder' : 'hit']} big={story ? p.disaster[d.disaster][0] : ''}>{!story && <div className="veil"><div className="telegram"><h2>{p.disaster[d.disaster][0]}</h2><p>{p.disaster[d.disaster][1]}</p><hr /><p>{p.shelter[d.shelter]}</p><b>{fill(p.roomFor, { v: d.seats, q: v.players.length })}</b></div>{must ? <button className="main" disabled={busy} onClick={() => act({ t: 'ok' })}>{p.ready}</button> : <p role="status">{p.wait}</p>}</div>}</Still>}
    {v.phase === 'verdict' ? <Say a={fill(p.outside, { p: nameOf(v, d.fell) })} b={p.doorShut} /> : v.phase === 'count' ? <Ballots v={v} p={p} b={list[voter]} open={opened > voter} /> : busyCards && <Say a={me.out ? p.watch : v.phase === 'vote' ? (d.among.length ? p.again2 : p.whoOut) : turn ? (d.opened ? p.sayWhy : p.openOne) : d.opened ? fill(p.speak, { p: nameOf(v, d.turn) }) : fill(p.opensNow, { p: nameOf(v, d.turn) })} b={<>{fill(p.roomFor, { v: d.seats, q: inside })}. {fill(p.lacks, { v: '' })}<Lacks v={v} p={p} /></>} />}
    {(busyCards || v.phase === 'count') && <Tray v={v} live={live} can={(x) => !x.out && (!vote || fits(x))} on={vote ? on : ''} tap={tap} now={v.phase === 'turn' ? d.turn : ''} mark={(x) => (v.phase === 'count' ? score(tally, x.id) : v.phase === 'vote' && x.id in d.votes ? '✓' : d.open[x.id].length ? p.job[d.hands[x.id].job!] : null)} />}
    {busyCards && !me.out && <div className="mycards">{PARTS.map((k) => { const open = d.open[me.id].includes(k); return <button key={k} className={open ? 'open' : ''} aria-pressed={sel === k && turn && !d.opened} disabled={!turn || d.opened || open || busy || (d.round === 1 && k !== 'job')} onClick={() => setSel(k)}><small>{p.K[k]}{open ? '' : `, ${p.hidden}`}</small><b>{cardText(p, k, d.hands[me.id][k]!)}</b></button>; })}{sp && <button className={'gold ' + (spent ? 'open' : '')} disabled={spent || me.out} onClick={() => setUse(true)}><small>{p.K.special}{spent ? `, ${p.usedIt}` : ''}</small><b>{p.SP[sp][0]}</b></button>}</div>}
    {busyCards && <div className="foot">{turn && (d.opened || d.open[me.id].length === PARTS.length ? <button className="main" disabled={busy} onClick={() => act({ t: 'done' })}>{p.done}</button> : <button className="main" disabled={!sel || busy} onClick={() => act({ t: 'open', k: sel })}>{sel ? fill(p.openK, { v: p.K[sel] }) : p.openOne}</button>)}{vote && <button className="main" disabled={!pick || busy} onClick={() => act({ t: 'vote', id: on })}>{pick ? fill(p.voteFor, { p: pick.name }) : p.choose}</button>}</div>}
    {radio && d.radio && <div className="radio"><Radio need={d.radio.need} p={p} /></div>}
    {shown && <Sheet title={shown.name} close={() => setLook('')}><div className="file"><Person k="bunker" c={shown.color} /><dl>{PARTS.filter((k) => d.open[shown.id].includes(k)).map((k) => <div key={k}><dt>{p.K[k]}</dt><dd>{cardText(p, k, d.hands[shown.id][k]!)}</dd></div>)}{!d.open[shown.id].length && <p>{p.nobodyYet}</p>}</dl></div></Sheet>}
    {look === 'all' && <Sheet title={p.allCards} close={() => setLook('')}><ul className="list all">{v.players.map((x) => <li key={x.id} className={x.out ? 'gone' : ''}><Person k="bunker" c={x.color} cls="mini" /><div className="grow"><b>{x.name}</b>{PARTS.filter((k) => d.open[x.id].includes(k)).map((k) => <span key={k}>{p.K[k]}: {cardText(p, k, d.hands[x.id][k]!)}</span>)}{!d.open[x.id].length && <span>{p.nobodyYet}</span>}</div></li>)}</ul></Sheet>}
    {use1 && sp && <Sheet title={p.SP[sp][0]} close={() => setUse(false)}><p>{p.SP[sp][1]}</p>{target ? <><h3>{p.onWhom}</h3><div className="targets">{v.players.filter((x) => !x.out && x.id !== me.id && !(sp === 'look' && d.open[x.id].length === PARTS.length)).map((x) => <button key={x.id} disabled={busy || !['turn', 'vote'].includes(v.phase)} onClick={() => { act({ t: 'special', id: x.id }); setUse(false); }}><Person k="bunker" c={x.color} />{x.name}</button>)}</div></> : <div className="row two"><button onClick={() => setUse(false)}>{t.back}</button><button className="main" disabled={busy || !['turn', 'vote'].includes(v.phase)} onClick={() => { act({ t: 'special' }); setUse(false); }}>{p.useIt}</button></div>}</Sheet>}</>;
}
function Radio({ need, p }: { need: Need; p: PT }) {
  useEffect(() => { fx('radio'); const a = setTimeout(() => fx('keys'), 1500), b = setTimeout(() => fx('wrong'), 3400); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  return <div className="telegram"><svg viewBox="0 0 120 40" aria-hidden="true"><path d="M0 20H18L24 6 32 34 40 12 46 26 52 20H68L74 2 82 38 90 14 96 24 102 20H120" fill="none" stroke="#7d1b1e" strokeWidth="2.500" strokeLinejoin="round" pathLength="1" /></svg><h2>{p.radioT}</h2><p className="typed">{p.RADIO[need]}</p><hr /><b>{fill(p.needsAlso, { v: p.NEED[need].toLowerCase() })}</b></div>;
}
function ShelterEnd({ v, me, p, lang, st, film, home }: { v: PV<Bunker>; me: Who; p: PT; lang: Lang; st: Cinema | null; film: boolean; home: () => void }) {
  const [at, setAt] = useState(film ? 'film' : 'list'), [take, setTake] = useState(film ? 1 : 0); useEffect(() => { if (!st) { const t = setTimeout(() => setAt('list'), 5000); return () => clearTimeout(t); } if (!take) { void st.play(st.rest); return; } void st.play((i) => st.shut(i, v.d.lived, () => setAt('list'))); }, [st, take]);
  if (at === 'film') return <div className="credits"><h3>{p.doorShut}</h3><button onClick={() => setAt('list')}>{p.skip}</button></div>;
  return <Done v={v} me={me} p={p} lang={lang} home={home} again={st ? () => { setAt('film'); setTake(take + 1); } : undefined} />;
}
/** How the year went, month by month. */
const Diary = ({ v, p }: { v: PV<Bunker>; p: PT }) => { const d = v.d, n = each(d.seats), key = lacksOf(d); return <div className="diary"><h3>{p.diary}</h3><ol>{NEEDS.map((x, i) => { const by = d.tale!.find((y) => y.need === x)!.by, ok = by.length >= n; return <li key={x} className={ok ? 'ok' : ''} style={{ animationDelay: `${0.5 + i * 0.7}s` }}><small>{fill(p.month, { v: 1 + i * 2 })}. {p.NEED[x]}{key.includes(x) ? ' ★' : ''}{n > 1 ? ` (${by.length}/${n})` : ''}</small><span>{ok ? fill(p.DIARY[x][0], { p: by.slice(0, 3).map((y) => nameOf(v, y)).join(', ') }) : p.DIARY[x][1]}</span></li>; })}</ol></div>; };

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

const HINTS = 'karvon-hints', hintsOn = () => { try { return localStorage.getItem(HINTS) === 'on'; } catch { return false; } };
/** Help with the cards is off until somebody asks for it. */
function HintSwitch({ p }: { p: PT }) { const [on, set] = useState(hintsOn); return <label className="check"><span><b>{p.hints}</b> {p.hintsSub}</span><input id="hints" type="checkbox" checked={on} onChange={(e) => { const x = e.target.checked; set(x); try { localStorage.setItem(HINTS, x ? 'on' : 'off'); } catch { /* private window */ } dispatchEvent(new Event('hints')); }} /></label>; }
/** Cards that are thrown with a swipe. A tap lifts a card, so that several can be thrown together. play says whether the cards may go there. */
function SwipeHand({ l, up, dim, tap, play: put, over, p }: { l: number[]; up: number[]; dim: (c: number) => boolean; tap: (c: number) => void; play: (c: number[], x: number, y: number) => boolean; over: (x: number, y: number) => void; p: PT }) {
  const box = useRef<HTMLDivElement>(null), g = useRef<{ c: number; x: number; y: number; t: number; dx: number; dy: number; set: number[] } | null>(null), n = l.length, w = n > 12 ? 52 : n > 8 ? 58 : n > 5 ? 66 : 78;
  const els = (c: number[]) => c.map((x) => box.current?.querySelector<HTMLElement>(`[data-c="${x}"]`)).filter((x) => !!x), clear = (c: number[]) => { for (const e of els(c)) { e.style.transform = ''; e.classList.remove('held', 'flown'); } };
  const end = (e: React.PointerEvent, drop: boolean) => {
    const d = g.current; g.current = null; over(-1, -1); if (!d) return; const ms = e.timeStamp - d.t, flick = d.dy < -18 && -d.dy / Math.max(1, ms) > 0.45; if (Math.hypot(d.dx, d.dy) < 9) { clear(d.set); if (drop) tap(d.c); return; }
    if (drop && (d.dy < -58 || flick)) { if (put(d.set, e.clientX, e.clientY - w * 0.5)) { const s = d.set; for (const x of els(s)) { x.classList.add('flown'); x.style.transform = `translate(${d.dx * 1.15}px, ${Math.min(d.dy * 1.25, -150)}px) scale(.9)`; } setTimeout(() => clear(s), 1400); return; } const s = els(d.set); for (const x of s) { x.classList.add('nope'); setTimeout(() => x.classList.remove('nope'), 420); } tg?.HapticFeedback?.notificationOccurred?.('error'); } clear(d.set);
  };
  const go = (c: number) => { const s = up.includes(c) ? up : [c]; if (!put(s, -1, -1)) for (const x of els(s)) { x.classList.add('nope'); setTimeout(() => x.classList.remove('nope'), 420); } };
  return <div className="hand swipe" ref={box} style={{ '--w': w + 'px', '--step': `min(${w - 8}px, calc((100% - ${w + 14}px) / ${Math.max(1, n - 1)}))` } as CSSProperties}>{l.map((c, i) => <button key={c} data-c={c} className={(up.includes(c) ? 'up ' : '') + (dim(c) ? 'no' : '')} aria-pressed={up.includes(c)} aria-label={`${RANKS[rank(c)]} ${p.SU[suit(c)]}`} style={{ left: `calc(50% + (${i} - ${(n - 1) / 2}) * var(--step) - ${w / 2}px)`, rotate: `${(i - (n - 1) / 2) * Math.min(5, 24 / n)}deg`, translate: `0 ${Math.abs(i - (n - 1) / 2) ** 2 * (n > 7 ? 0.5 : 1.3)}px`, animationDelay: `${i * 45}ms` }}
    onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); g.current = { c, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, dy: 0, set: up.includes(c) ? up : [c] }; }}
    onPointerMove={(e) => { const d = g.current; if (!d) return; d.dx = e.clientX - d.x; d.dy = e.clientY - d.y; if (Math.hypot(d.dx, d.dy) < 6) return; els(d.set).forEach((x, j) => { x.classList.add('held'); x.style.transform = `translate(${d.dx + j * 14 * (d.set.length > 1 ? 1 : 0)}px, ${d.dy}px) scale(1.08)`; }); over(e.clientX, e.clientY - w * 0.5); }}
    onPointerUp={(e) => end(e, true)} onPointerCancel={(e) => end(e, false)} onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); go(c); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(c); } }}><Card c={c} /></button>)}</div>;
}
const TIP = 'karvon-swiped';
function DurakTable({ v, me, p, act, live, busy }: Props<Durak>) {
  const d = v.d, raw = d.hands[me.id] ?? [], tr = suit(d.trump), hand = [...raw].sort((a, b) => +(suit(a) === tr) - +(suit(b) === tr) || suit(a) - suit(b) || rank(a) - rank(b)), [up, setUp] = useState<number[]>([]), [hot, setHot] = useState(-1), [hints, setHints] = useState(hintsOn), [tip, setTip] = useState(() => { try { return !localStorage.getItem(TIP); } catch { return true; } }), felt = useRef<HTMLDivElement>(null), mine = useRef(new Set<number>()), pull = useRef<{ y: number; dy: number } | null>(null);
  useEffect(() => { const f = () => setHints(hintsOn()); addEventListener('hints', f); return () => removeEventListener('hints', f); }, []);
  useEffect(() => { setUp((x) => x.filter((c) => raw.includes(c))); setHot(-1); }, [d.table.length, d.bouts, d.def, raw.length]);
  const open = d.table.map((x, i) => ({ i, a: x[0], b: x[1] })).filter((x) => x.b < 0), def = d.def === me.id && !d.taking && open.length > 0, first = !d.table.length && d.atk === me.id, adds = canAdd(d, me.id), shifts = def ? canShift(v as unknown as Party, d) : [], slot = !!v.opts.shift && def && d.table.every((x) => x[1] < 0);
  const fits = (c: number) => open.filter((x) => beats(c, x.a, d.trump)), ok = (c: number) => (def ? fits(c).length > 0 || shifts.includes(c) : adds.includes(c) && (!first || !up.length || rank(up[0]) === rank(c))), anyAdd = !me.out && d.def !== me.id && d.table.length > 0 && (d.taking || !open.length) && !d.passed.includes(me.id), must = first || def || anyAdd;
  /** The pair under the finger; 99 is the place for passing the attack on. */
  const spot = (x: number, y: number) => { if (x < 0) return -1; let best = -1, bd = 1e9; for (const e of felt.current?.querySelectorAll<HTMLElement>('[data-i]') ?? []) { const r = e.getBoundingClientRect(), q = Math.hypot(r.left + r.width / 2 - x, (r.top + r.height / 2 - y) * 0.6); if (q < bd) { bd = q; best = Number(e.dataset.i); } } return best; };
  const put = (c: number[], x: number, y: number) => {
    if (busy || me.out) return false; const sent = (m: object) => { for (const k of c) mine.current.add(k); buzz(); fx('slap'); setUp([]); act(m); if (tip) { setTip(false); try { localStorage.setItem(TIP, '1'); } catch { /* private window */ } } return true; };
    if (def) { if (c.length > 1) return false; const i = spot(x, y), l = fits(c[0]), at = l.find((q) => q.i === i); if (i === 99 && shifts.includes(c[0])) return sent({ t: 'shift', c: c[0] }); if (at ?? l[0]) return sent({ t: 'beat', c: c[0], on: (at ?? l[0]).i }); return shifts.includes(c[0]) ? sent({ t: 'shift', c: c[0] }) : false; }
    if (!c.every((k) => adds.includes(k)) || (first && c.some((k) => rank(k) !== rank(c[0])))) return false; return sent({ t: 'put', c });
  };
  const tap = (c: number) => { if (busy || me.out) return; setUp(def ? (up[0] === c ? [] : [c]) : up.includes(c) ? up.filter((x) => x !== c) : up.length && first && rank(up[0]) !== rank(c) ? [c] : [...up, c]); };
  const drag = (dy: number) => { if (felt.current) felt.current.style.transform = dy ? `translateY(${dy}px)` : ''; };
  const line = me.out ? p.out : first ? (hints ? p.pickAttack : p.myAttack) : def ? (hints ? p.defend : p.myDefence) : anyAdd ? (hints && adds.length ? p.addHint : p.anyAdd) : d.taking ? fill(p.L.takes, { p: nameOf(v, d.def) }) : d.table.length ? fill(p.isDefending, { p: nameOf(v, d.def) }) : fill(p.isAttacking, { p: nameOf(v, d.atk) });
  return <><div className="foes">{others(v, me).map((x) => <div key={x.id} className={`seat ${x.out ? 'out' : ''} ${v.must.includes(x.id) ? 'now' : ''}`}><Person k="durak" c={x.color} /><b>{x.name}<VoiceMark live={live} id={x.id} /></b>{x.out ? <em>{p.out}</em> : <><Fan n={d.hands[x.id].length} /><em>{x.id === d.def ? (d.taking ? p.taking : p.defends) : x.id === d.atk ? p.attacks : ''}</em></>}</div>)}</div>
    <Deck n={d.deck as unknown as number} trump={d.trump} p={p} />
    <div className={'felt' + (def ? ' pull' : '') + (d.table.length + +slot > 3 ? ' many' : '')} ref={felt} onPointerDown={(e) => { if (def && !busy) { pull.current = { y: e.clientY, dy: 0 }; e.currentTarget.setPointerCapture(e.pointerId); } }} onPointerMove={(e) => { const q = pull.current; if (!q) return; q.dy = Math.max(0, e.clientY - q.y); drag(q.dy); }} onPointerCancel={() => { pull.current = null; drag(0); }} onPointerUp={() => { const q = pull.current; pull.current = null; drag(0); if (q && q.dy > 64) { fx('paper'); act({ t: 'take' }); } }}>{d.table.map((x, i) => <div key={x[0]} data-i={x[1] < 0 ? i : undefined} className={'pair ' + (hot === i && x[1] < 0 ? 'goal' : '')} aria-label={`${RANKS[rank(x[0])]} ${p.SU[suit(x[0])]}`}><Card c={x[0]} cls={mine.current.has(x[0]) ? 'land' : 'in'} />{x[1] >= 0 && <Card c={x[1]} cls={(mine.current.has(x[1]) ? 'land' : 'in') + ' over'} />}</div>)}{slot && <div className={'pair slot ' + (hot === 99 ? 'goal' : '')} data-i={99}>{p.shift}</div>}</div>
    <Say a={line} b={tip && must ? p.swipe : news(v, p)} />
    <SwipeHand l={hand} up={up} dim={(c) => hints && must && !ok(c)} tap={tap} play={put} over={(x, y) => setHot(def ? spot(x, y) : -1)} p={p} />
    <div className="foot"><div className="row two">{def && <button disabled={busy} onClick={() => { fx('paper'); act({ t: 'take' }); }}>{p.take}</button>}{anyAdd && <button disabled={busy} onClick={() => act({ t: 'done' })}>{p.enough}</button>}</div></div></>;
}
/** The card that decided the game, once more and slowly. */
function LastCard({ v, done }: { v: PV<Durak>; done: () => void }) {
  const x = v.d.final!; useEffect(() => { const l = [setTimeout(() => fx('heart'), 100), setTimeout(() => fx('heart'), 900), setTimeout(() => fx('paper'), 1500), setTimeout(() => fx('hit'), 2260), setTimeout(done, 4200)]; return () => l.forEach(clearTimeout); }, []);
  return <div className="lastcard" onClick={done}><i className="ring1" /><div><Card c={x.c} /></div><h2>{nameOf(v, x.p)}</h2></div>;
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
function Done({ v, me, p, lang, home, film, again }: { v: PV; me: Who; p: PT; lang: Lang; home: () => void; film?: boolean; /** Shows the film once more. */ again?: () => void }) {
  const [last, setLast] = useState(!!film && v.kind === 'durak' && !!v.d.final && !v.log.some((l) => l.k === 'left'));
  const k = v.kind, d = v.d, loser = v.players.find((x) => x.place === v.players.length && !x.quit) ?? [...v.players].sort((a, b) => b.place - a.place)[0], won = me.place === 1, head = k === 'mafia' ? (d.winner === 'town' ? p.townWon : p.mafiaWon) : k === 'bunker' ? (d.lived ? p.lived : p.died) : k === 'durak' ? (v.log.some((l) => l.k === 'draw') ? p.noDurak : fill(p.durakIs, { p: nameOf(v, v.log.findLast((l) => l.k === 'durak')?.p) })) : fill(p.loses, { p: v.players.filter((x) => x.place !== 1).sort((a, b) => b.place - a.place).filter((x, _i, l) => x.place === l[0].place).map((x) => x.name).join(', ') });
  const fool = k === 'durak' ? v.players.find((x) => x.id === v.log.findLast((l) => l.k === 'durak')?.p) : loser, list = [...v.players].sort((a, b) => a.place - b.place);
  if (last) return <LastCard v={v} done={() => setLast(false)} />;
  return <div className={`end ${won ? 'won' : ''}`}>{k === 'mafia' || k === 'bunker' ? null : k === 'durak' || k === 'burkozel' ? fool && <div className="fool"><Person k={k} c={fool.color} />{k === 'durak' ? <Cap /> : <Horns />}</div> : null}
    <h2 role="status">{head}</h2>{k === 'bunker' && <><p>{d.lived ? p.livedText : p.diedText}</p><Diary v={v} p={p} /></>}{again && <button onClick={again}>{p.again1}</button>}
    <ul className="list">{list.map((x) => <li key={x.id} className={x.id === me.id ? 'me' : ''}><Person k={k} c={x.color} cls="mini" /><div className="grow"><b>{x.name}</b><span>{k === 'mafia' ? p.ROLE[d.roles[x.id]][0] : k === 'bunker' ? `${p.job[d.hands[x.id].job]}${x.out ? '' : `, ${p.inside.toLowerCase()}`}` : k === 'burkozel' ? fill(p.pen, { v: d.pen[sideOf(v as any, d, x.id)] }) : ''}</span></div><b>{x.place}</b></li>)}</ul><div className="foot"><button className="main" onClick={home}>{p.again}</button></div></div>;
}

