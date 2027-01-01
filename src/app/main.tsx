import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { board, canOwn, houseCost, MAX_PLAYERS, placeOf, rentTable, WONDERS, WORLDS, worldName, type Lang, type Square, type World } from '../shared/boards';
import { speed } from '../shared/pace';
import { PHRASES, REACTIONS } from '../shared/chat';
import { AIR_RENT, canBuild, canMortgage, canRaise, canSell, canTrade, canWonder, costAt, FIGURES, fullSet, hasWonder, HOTEL, minBid, mineRisk, mortgageOf, redeemCost, rentAt, RULES, stopsOf, voters, taxAt, wonderCost, worth, MAX_DIGS, WHEEL, type LogItem, type Rules, type State } from '../shared/engine';
import { api, buzz, inBrowser, inTelegram, startRoom, tg } from './api';
import { Band, COLORS, DEED, Dice, Die, Figure, GROUP, LOOK, paper, pic, Print, Disc, PrizeSign, Rosette, Wheel, warm } from './art';
import { BoardView, Houses, Sign } from './Board';
import { fill, texts, type Texts } from './i18n';
import { play, setSound, soundOn, wake } from './sound';
import { useStage } from './stage';
import { useRoom, type Live, type View } from './useRoom';
import './styles.css';

addEventListener('click', (e) => { if ((e.target as Element).closest?.('button:not(:disabled)')) play('tap'); });
interface Me { name: string; lang: Lang | null; notify: boolean; bot: string }
const Ctx = createContext<{ t: Texts; lang: Lang; me: Me }>(null!);
const use = () => useContext(Ctx);
const num = (n: number) => '$' + n.toLocaleString('en-US');

const I = {
  speaker: <path d="M4 9H8L13 5V19L8 15H4ZM16 9C17.5 10.5 17.5 13.5 16 15M18.5 6.5C22 10 22 14 18.5 17.5" />, mic: <path d="M12 3A3 3 0 0 0 9 6V11A3 3 0 0 0 15 11V6A3 3 0 0 0 12 3ZM5 11A7 7 0 0 0 19 11M12 18V21" />,
  micOff: <path d="M12 3A3 3 0 0 0 9 6V11A3 3 0 0 0 15 11V6A3 3 0 0 0 12 3ZM5 11A7 7 0 0 0 19 11M12 18V21M4 3L20 21" />, muted: <path d="M4 9H8L13 5V19L8 15H4ZM17 9L22 15M22 9L17 15" />,
  home: <path d="M4 11L12 4L20 11V20H4Z" />, out: <path d="M10 4H4V20H10M9 12H20M15 7L20 12L15 17" />, people: <path d="M9 11A3.5 3.5 0 1 0 9 4A3.5 3.5 0 0 0 9 11ZM2.5 20C2.5 16 5 14 9 14S15.5 16 15.5 20M16 4.5A3.5 3.5 0 0 1 16 11M18 14.5C20.5 15.5 21.5 17.5 21.5 20" />,
  trade: <path d="M4 8H18L14 4M20 16H6L10 20" />,
  pause: <path d="M8 5V19M16 5V19" />, go: <path d="M7 4L19 12L7 20Z" />, plus: <path d="M12 5V19M5 12H19" />, minus: <path d="M5 12H19" />, swap: <path d="M3 12H21M7 8L3 12L7 16M17 8L21 12L17 16" />,
  back: <path d="M15 5L8 12L15 19" />, close: <path d="M6 6L18 18M18 6L6 18" />, chat: <path d="M4 5H20V16H11L6 20V16H4Z" />, gear: <path d="M4 7H20M4 12H20M4 17H20M9 5V9M15 10V14M8 15V19" />, send: <path d="M4 12L20 4L14 20L11 13Z" />, call: <path d="M5 4H9L11 9L8.5 10.5A11 11 0 0 0 13.5 15.5L15 13L20 15V19A1 1 0 0 1 19 20A15 15 0 0 1 4 5Z" />,
};
const Icon = ({ n }: { n: keyof typeof I }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{I[n]}</svg>;
const Avatar = ({ p }: { p: { color: number } }) => <Figure c={p.color} cls="avatar" />;
/** asleep: laid out already, but not shown yet, so that it opens at once. */
function Sheet({ title, close, children, asleep = false }: { title: string; close: () => void; children: ReactNode; asleep?: boolean }) {
  const { t } = use(); return <div className={'shade' + (asleep ? ' asleep' : '')} inert={asleep} onClick={close}><section className="sheet paper" style={paper(LOOK.classic.pa, LOOK.classic.ink)} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}><header><h2>{title}</h2><button className="round" onClick={close} aria-label={t.back}><Icon n="close" /></button></header>{children}</section></div>;
}
/** What the host can switch on and off, as small tiles. */
function RuleTiles({ rules, set }: { rules: Rules; set?: (r: Rules) => void }) {
  const { t } = use(); return <fieldset className="tiles" disabled={!set}><legend>{t.gameRules}</legend>{(Object.keys(RULES) as (keyof Rules)[]).map((k) => <label key={k} className={rules[k] ? 'on' : ''}><span><b>{t.RU[k][0]}</b>{t.RU[k][1]}</span><input id={'rule-' + k} type="checkbox" checked={rules[k]} onChange={(e) => set?.({ ...rules, [k]: e.target.checked })} /></label>)}</fieldset>;
}
/** Boards to choose from, each printed like a banknote. */
function Notes({ value, set }: { value: World; set?: (w: World) => void }) {
  const { t, lang } = use();
  return <div className="notes">{WORLDS.filter((w) => set || w === value).map((w) => { const l = LOOK[w]; return <button key={w} type="button" className="paper note" disabled={!set} aria-pressed={w === value} style={paper(l.pa, l.ink)} onClick={() => set?.(w)}>{l.note ? <Print n={l.note} at={l.at} /> : <Disc />}<span><b>{worldName(w, lang)}</b>{t.W[w]}</span>{w === value && set && <em>✓</em>}</button>; })}</div>;
}
const Parade = ({ l = [6, 0, 1, 2, 3, 7] }: { l?: number[] }) => <div className="parade">{l.map((c) => <Figure key={c} c={c} />)}</div>;
const Cover = () => <div className="cover paper" style={paper(LOOK.classic.pa, LOOK.classic.ink)}><Print n="arch" at="50% 30%" /><h1>Karvon</h1><Band c={LOOK.classic.ink} /></div>;

function Languages({ pick }: { pick: (l: Lang) => void }) {
  return <main className="langs"><Cover /><Parade /><div className="signs">{([['uz', 'Oʻzbekcha', 'Oʻyinni oʻzbek tilida boshlang'], ['ru', 'Русский', 'Начните игру на русском'], ['en', 'English', 'Start the game in English']] as [Lang, string, string][]).map(([l, a, b]) => <button key={l} lang={l} onClick={() => pick(l)}><b>{a}</b><span>{b}</span></button>)}</div></main>;
}

interface RoomRow { code: string; host: string; world: World; players: number; max: number }
function Home({ enter, setLang, setNotify, note }: { enter: (c: string) => void; setLang: (l: Lang) => void; setNotify: (on: boolean) => void; note: string }) {
  const { t, me, lang } = use(); const [rooms, setRooms] = useState<RoomRow[]>([]), [sheet, setSheet] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(note);
  const [o, setO] = useState({ world: 'classic' as World, rules: RULES, open: false }), [stats, setStats] = useState<any>(null);
  const load = () => api<RoomRow[]>('rooms').then(setRooms).catch(() => {});
  useEffect(() => { void load(); const i = setInterval(load, 8000); return () => clearInterval(i); }, []);
  const create = async () => { setBusy(true); try { enter((await api<{ code: string }>('rooms', o)).code); } catch (e) { setErr((e as Error).message); setSheet(''); setBusy(false); } };
  const [early, setEarly] = useState(false); useEffect(() => { const i = setTimeout(() => setEarly(true), 700); return () => clearTimeout(i); }, []);
  if (busy) return <Splash />; // at once, while the server makes the room
  return <main className="home"><button className="round gear" aria-label={t.settings} onClick={() => setSheet('settings')}><Icon n="gear" /></button><Cover /><Parade /><p className="tag">{t.tagline}</p>
    <div className="body">{err && <p className="alert" role="alert">{t.E[err] ?? t.E.oops}</p>}
      <button className="main" onClick={() => setSheet('new')}>{t.newGame}</button>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) enter(code); }}><input id="code" value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" placeholder={t.friendsCode} aria-label={t.friendsCode} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))} /><button className="teal" disabled={code.length !== 6}>{t.join}</button></form>
      <h2>{t.open}</h2>{rooms.length ? <ul className="list">{rooms.map((r) => <li key={r.code}><div className="grow"><b>{r.host}</b><span>{worldName(r.world, lang)}, {r.players}/{r.max}</span></div><button className="teal" onClick={() => enter(r.code)}>{t.join}</button></li>)}</ul> : <p>{t.noRooms}</p>}
      <div className="row two"><button onClick={() => { setSheet('stats'); api('stats').then(setStats).catch(() => {}); }}>{t.leaders}</button><button onClick={() => setSheet('rules')}>{t.rules}</button></div></div>
    {sheet === 'rules' && <Sheet title={t.rules} close={() => setSheet('')}><ul className="rules">{t.R.map((r) => <li key={r}>{r}</li>)}</ul><p className="hint">{t.credits}</p></Sheet>}
    {sheet === 'settings' && <Sheet title={t.settings} close={() => setSheet('')}><div className="seg" role="group" aria-label={t.language}>{([['uz', 'Oʻzbekcha'], ['ru', 'Русский'], ['en', 'English']] as [Lang, string][]).map(([l, a]) => <button key={l} lang={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{a}</button>)}</div><div className="opts"><SoundCheck /><label className="check"><span>{t.notify}</span><input id="notify" type="checkbox" checked={me.notify} onChange={(e) => setNotify(e.target.checked)} /></label></div></Sheet>}
    {sheet === 'stats' && <Sheet title={t.leaders} close={() => setSheet('')}>{stats && <><p className="mine"><b>{stats.mine.points}</b> {t.points} <b>{stats.mine.wins}</b> {t.wins} <b>{stats.mine.games}</b> {t.games}</p>{stats.top.length ? <ol className="list">{stats.top.map((r: any, i: number) => <li key={i} className={r.me ? 'me' : ''}><b>{i + 1}</b><span className="grow">{r.name}</span><b>{r.points}</b></li>)}</ol> : <p>{t.noLeaders}</p>}<h3>{t.history}</h3><ul className="list">{stats.last.map((r: any) => <li key={r.ended_at}><span className="grow">{worldName(r.world, lang)}, {new Date(r.ended_at).toLocaleDateString(lang)}</span><b>{t.place} {r.place}/{r.players}</b></li>)}</ul></>}</Sheet>}
  
    {(early || sheet === 'new') && <Sheet title={t.newGame} asleep={sheet !== 'new'} close={() => setSheet('')}><Notes value={o.world} set={(world) => setO({ ...o, world })} /><RuleTiles rules={o.rules} set={(rules) => setO({ ...o, rules })} /><label className="check"><span><b>{t.openRoom}</b> {t.openSub}</span><input id="open" type="checkbox" checked={o.open} onChange={(e) => setO({ ...o, open: e.target.checked })} /></label><div className="stick"><button className="main" disabled={busy} onClick={create}>{fill(t.play, { w: worldName(o.world, lang) })}</button></div></Sheet>}</main>;
}

const SoundCheck = () => { const { t } = use(), [on, set] = useState(soundOn); return <label className="check"><span>{t.sound}</span><input id="sound" type="checkbox" checked={on} onChange={(e) => { setSound(e.target.checked); set(e.target.checked); }} /></label>; };
const SoundButton = () => { const { t } = use(), [on, set] = useState(soundOn); return <button className="round" aria-label={t.sound} aria-pressed={on} onClick={() => { setSound(!on); set(!on); }}><Icon n={on ? 'speaker' : 'muted'} /></button>; };

type Send = (m: object) => void;
/** Voice buttons. */
function VoiceBar({ live }: { live: Live }) {
  const { t } = use(), v = live.voice, [busy, setBusy] = useState(false); if (!v) return null;
  if (!v.on) return <button className="voice" disabled={busy} onClick={async () => { setBusy(true); try { await v.join(); } catch { /* stays off */ } setBusy(false); }}><Icon n="call" />{t.joinVoice}</button>;
  return <div className="voicebar">{v.canSpeak ? <button className={v.mic ? 'live' : ''} aria-pressed={v.mic} data-hot={v.speaking || undefined} onClick={() => v.setMic(!v.mic)}><Icon n={v.mic ? 'mic' : 'micOff'} />{v.mic ? t.micOn : t.micOff}</button> : <><p role="status">{t.MIC[v.problem || 'asking']}</p>{v.problem !== 'asking' && <button className="live" onClick={() => void v.askMic()}><Icon n="mic" />{t.micTry}</button>}{v.problem !== 'asking' && inTelegram && live.s && <button onClick={() => inBrowser(live.s!.code)}>{t.micBrowser}</button>}</>}<button onClick={() => v.leave()}>{t.leaveVoice}</button></div>;
}
const VoiceMark = ({ live, id }: { live: Live; id: string }) => { const { t } = use(), x = live.voices[id]; if (!x) return null; const off = live.voice?.muted.has(id); return <span className={'vmark' + (x.speaking && !off ? ' talk' : '')} role="img" aria-label={x.speaking ? t.speaking : t.voice}><Icon n={off ? 'muted' : x.speaking ? 'speaker' : x.mic ? 'mic' : 'micOff'} /></span>; };
function MuteButton({ live, id }: { live: Live; id: string }) { const { t } = use(), v = live.voice; if (!v || id === live.me) return null; const off = v.muted.has(id); return <button className="round" aria-label={off ? t.unmute : t.mute} aria-pressed={off} onClick={() => v.mute(id, !off)}><Icon n={off ? 'muted' : 'speaker'} /></button>; }
function Chat({ live, send, close }: { live: Live; send: Send; close: () => void }) {
  const { t } = use(), [x, setX] = useState(''), end = useRef<HTMLDivElement>(null), lines = live.lines.filter((l) => !live.voice?.muted.has(l.p));
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [lines.length]);
  return <Sheet title={t.chat} close={close}><VoiceBar live={live} />{live.s?.open && <p className="hint">{t.voiceNote}</p>}<div className="lines" aria-live="polite">{lines.map((l) => <p key={l.n} className={l.p === live.me ? 'me' : ''}><b style={{ color: `color-mix(in srgb, ${COLORS[live.s?.players.find((p) => p.id === l.p)?.color ?? 14]} 62%, #1a1210)` }}>{l.name}</b>{l.text}</p>)}<div ref={end} /></div>
    <div className="scroll">{REACTIONS.map((k) => <button key={k} onClick={() => { send({ t: 'chat', k }); close(); }}>{k}</button>)}{PHRASES.map((k) => <button key={k} onClick={() => { send({ t: 'chat', k }); close(); }}>{t.C[k]}</button>)}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (x.trim()) { send({ t: 'say', text: x }); setX(''); } }}><input id="say" value={x} maxLength={200} placeholder={t.say} aria-label={t.say} autoComplete="off" onChange={(e) => setX(e.target.value)} /><button className="teal" aria-label={t.send}><Icon n="send" /></button></form></Sheet>;
}
const Bubbles = ({ live }: { live: Live }) => { const { t } = use(); return <div className="bubbles" aria-live="polite">{live.bubbles.filter((b) => !live.voice?.muted.has(b.p)).map((b) => { const p = live.s?.players.find((x) => x.id === b.p); return <div key={b.n}><b>{p?.name}</b> {t.C[b.k] ?? b.k}</div>; })}</div>; };

function Lobby({ live, send }: { live: Live; send: Send }) {
  const { t, me, lang } = use(), [busy, setBusy] = useState(false), [dress, setDress] = useState(false), s = live.s!, host = s.host === live.me, [copied, setCopied] = useState(false), max = MAX_PLAYERS[s.world];
  const invite = async () => {
    const copy = (x: string) => navigator.clipboard?.writeText(x).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {}), plain = me.bot ? `https://t.me/${me.bot}?start=${s.code}` : s.code;
    if (!tg?.initData) return copy(plain); setBusy(true);
    const r = await api<{ link: string; id: string | null }>('invite', { code: s.code, world: s.world, lang }).catch(() => ({ link: plain, id: null })); setBusy(false);
    if (r.id && tg.shareMessage && tg.isVersionAtLeast?.('8.0')) tg.shareMessage(r.id); // a picture card with a button
    else tg.openTelegramLink?.(`https://t.me/share/url?url=${encodeURIComponent(r.link)}&text=${encodeURIComponent(t.inviteText)}`);
  };
  return <main className="lobby"><div className="top"><div><h1>{t.room}</h1><button className="code" onClick={() => { void navigator.clipboard?.writeText(s.code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? t.copied : s.code}</button></div><button onClick={() => send({ t: 'leave' })}>{t.leave}</button></div>
    <ul className="list seats">{s.players.map((p) => <li key={p.id}>{p.id === live.me ? <button className="dress" aria-label={t.figure} onClick={() => setDress(true)}><Avatar p={p} /></button> : <Avatar p={p} />}<div className="grow"><b>{p.name}</b><span>{p.id === s.host ? t.host : p.bot ? t.bot : p.online ? t.ready : t.offline}</span></div>{host && p.id !== live.me && <button className="red" onClick={() => send({ t: 'kick', id: p.id })}>{t.remove}</button>}</li>)}</ul>
    <button className="pickfig" onClick={() => setDress(true)}>{t.figure}</button><div className="row two"><button className="teal" disabled={busy} onClick={() => void invite()}>{t.invite}</button>{host && <button disabled={s.players.length >= max} onClick={() => send({ t: 'addBot' })}>{t.addBot} ({s.players.length}/{max})</button>}</div>
    <Notes value={s.world} set={host ? (world) => send({ t: 'set', world }) : undefined} /><RuleTiles rules={s.rules} set={host ? (rules) => send({ t: 'set', rules }) : undefined} /><label className="check"><span><b>{t.openRoom}</b> {t.openSub}</span><input id="open" type="checkbox" disabled={!host} checked={s.open} onChange={(e) => send({ t: 'set', open: e.target.checked })} /></label>
    <div className="foot">{host ? <button className="main" onClick={() => send({ t: 'start' })}>{t.start}</button> : <p>{t.waitHost}</p>}</div>{dress && <Sheet title={t.figure} close={() => setDress(false)}><div className="closet">{Array.from({ length: FIGURES }, (_, k) => { const c = k < 2 ? k : k === 2 ? FIGURES - 1 : k - 1, p = s.players.find((x) => x.color === c), mine = p?.id === live.me; return <button key={c} aria-pressed={mine} disabled={!!p && !p.bot && !mine} onClick={() => { send({ t: 'figure', c }); setDress(false); }}><Figure c={c} /></button>; })}</div></Sheet>}</main>;
}

function Clock({ until, skew }: { until: number; skew: number }) { const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f((n) => n + 1), 500); return () => clearInterval(i); }, []); return <b className="clock">{Math.max(0, Math.ceil((until - Date.now() - skew) / 1000))}</b>; }
type Player = View['players'][number];
const nameOf = (v: View, id?: string) => v.players.find((p) => p.id === id)?.name ?? '';
function squareName(w: World, q: Square, t: Texts, lang: Lang, short = false) { return q.kind === 'street' ? placeOf(q.place, lang) : q.kind === 'air' && !short ? fill(t.airOf, { s: placeOf(q.place, lang) }) : t.K[q.kind]; }
const placeName = (v: View, i: number, t: Texts, lang: Lang) => squareName(v.world, board(v.world).squares[i], t, lang);
const wonderName = (g: number, lang: Lang) => WONDERS[g].n[{ en: 0, ru: 1, uz: 2 }[lang]];
const prizeText = (v: View, x: { k: string; v?: number; s?: number; q?: string }, t: Texts, lang: Lang) => fill(t.WT[x.k] ?? '', { v: num(x.v ?? 0), s: x.s === undefined ? '' : placeName(v, x.s, t, lang), q: nameOf(v, x.q) });
function said(v: View, l: LogItem, t: Texts, lang: Lang) {
  if (l.k.startsWith('c_')) return `${nameOf(v, l.p)}: ${fill(t.CT[l.k.slice(2)] ?? '', { v: l.v })}`;
  if (l.k.startsWith('w_')) return `${nameOf(v, l.p)}: ${prizeText(v, { ...l, k: l.k.slice(2) }, t, lang)}`;
  return fill(t.L[l.k] ?? '', { p: nameOf(v, l.p), q: nameOf(v, l.q), s: l.s === undefined ? '' : placeName(v, l.s, t, lang), v: l.k === 'go' ? l.v : num(l.v ?? 0), w: l.k === 'wonder' ? wonderName(l.v!, lang) : '' });
}

/** The front of a title deed: picture, price, name and the rent table. */
function Deed({ v, i }: { v: View; i: number }) {
  const { t, lang } = use(), s = v as unknown as State, b = board(v.world), q = b.squares[i], o = v.owned[i], ink = q.kind === 'street' ? GROUP[q.group] : '#3b3532', name = placeName(v, i, t, lang);
  const art = q.place && pic('places/' + q.place) ? q.place : '', airs = b.squares.filter((x) => x.kind === 'air').length, have = o && !o.mort && q.kind === 'air' ? stopsOf(s, o.by).filter((x) => b.squares[x].kind === 'air').length : 0;
  const rows: [string, string, boolean][] = q.kind === 'street' ? [[t.RT[0], num(rentTable(q.price)[0]), !!o && !o.level && !(v.rules.double && fullSet(s, o.by, q.group))], ...(v.rules.double ? [[t.RT[1], num(rentTable(q.price)[0] * 2), !!o && !o.level && fullSet(s, o.by, q.group)] as [string, string, boolean]] : []), ...[1, 2, 3, 4, 5].map((l): [string, string, boolean] => [t.RT[l + 1], num(rentTable(q.price)[l]), o?.level === l])]
    : q.kind === 'air' ? Array.from({ length: airs }, (_, k) => [fill(t.airN, { v: k + 1 }), num(AIR_RENT[k + 1]), have === k + 1]) : [[t.utilOne, '', false], [t.utilTwo, '', false]];
  return <div className="deed paper" style={paper('#f5ecdc', ink, DEED)}><div className="dh"><small>{t.deed}</small><small>{o ? `${t.owner}: ${nameOf(v, o.by)}` : t.free}</small></div>{art && <Print n={art} />}
    <div className={'dt' + (art ? '' : ' tall')}><div className="seal"><Rosette c={ink} n={11} a={0.7} f={3.4} k={24} />{q.kind === 'street' ? <strong>{num(q.price)}</strong> : <Sign k={q.kind} />}</div><div><h1>{name}</h1><p>{q.kind === 'street' ? fill(t.oneOf, { v: b.groups[q.group].length }) : num(q.price)}</p></div></div><Band c={ink} />
    <dl className={q.kind === 'power' || q.kind === 'water' ? 'one' : ''}>{rows.map(([a, x, on]) => <div key={a} className={on && !o!.mort ? 'on' : ''}><dt>{a}</dt><dd>{x}</dd></div>)}{q.kind === 'street' && <div><dt>{t.houseCost}</dt><dd>{num(houseCost(q.group))}</dd></div>}</dl>
    {o?.mort && <p className="stamp">{t.mortgaged}</p>}{o && q.kind === 'street' && hasWonder(s, o.by, q.group) && <p className="stamp">★ {fill(t.wonderIs, { w: wonderName(q.group, lang) })}</p>}</div>;
}
/** What the owner can do with a street now. */
function Works({ v, i, me, send }: { v: View; i: number; me: Player; send: Send }) {
  const { t } = use(), s = v as unknown as State, o = v.owned[i]; if (o?.by !== me.id) return null;
  const turn = v.players[v.turn].id === me.id, quiet = turn && ['roll', 'end'].includes(v.phase), may = quiet || (turn && ['debt', 'offer'].includes(v.phase));
  return <div className="works">{canBuild(s, me.id, i) && <button className="main" disabled={!quiet || me.cash < costAt(s, i)} onClick={() => send({ t: 'build', stop: i })}>{fill(o.level === HOTEL - 1 ? t.toHotel : t.toHouse, { v: num(costAt(s, i)) })}</button>}
    {canSell(s, me.id, i) && <button disabled={!may} onClick={() => send({ t: 'sell', stop: i })}>{fill(t.sellHouse, { v: num(costAt(s, i) / 2) })}</button>}
    {canMortgage(s, me.id, i) && <button disabled={!may} onClick={() => send({ t: 'mortgage', stop: i })}>{fill(t.mortgage, { v: num(mortgageOf(s, i)) })}</button>}
    {o.mort && <button className="main" disabled={!quiet || me.cash < redeemCost(s, i)} onClick={() => send({ t: 'redeem', stop: i })}>{fill(t.redeem, { v: num(redeemCost(s, i)) })}</button>}</div>;
}
function SquareSheet({ v, i, me, send, close }: { v: View; i: number; me: Player; send: Send; close: () => void }) {
  const { t, lang } = use(), q = board(v.world).squares[i], here = v.players.filter((p) => !p.out && p.pos === i);
  return <Sheet title={placeName(v, i, t, lang)} close={close}>{canOwn(q) ? <><Deed v={v} i={i} /><Works v={v} i={i} me={me} send={send} /></> : <div className="about">{q.kind !== 'spin' && <Sign k={q.kind} />}<p>{q.kind === 'holiday' && v.rules.vacation ? fill(t.pool, { v: num(v.pool) }) : fill(t.KD[q.kind], { v: num(taxAt(v as unknown as State, i)) })}</p>{q.kind === 'spin' && <><b>{fill(t.jackpot, { v: num(v.jackpot) })}</b><ul className="prizes" aria-label={t.onWheel}>{WHEEL.map((k, n) => <li key={k}><PrizeSign k={n} />{t.WD[k]}</li>)}</ul></>}</div>}
    {here.length > 0 && <div className="parade small">{here.map((p) => <span key={p.id}><Figure c={p.color} />{p.name}</span>)}</div>}</Sheet>;
}
/** Everything somebody owns, set by set: full sets first, finished ones last. */
function Estate({ v, me, send, pick, close }: { v: View; me: Player; send: Send; pick: (i: number) => void; close: () => void }) {
  const { t, lang } = use(), s = v as unknown as State, b = board(v.world), all = stopsOf(s, me.id).sort((x, y) => x - y), turn = v.players[v.turn].id === me.id && !v.paused, quiet = turn && ['roll', 'end'].includes(v.phase), may = quiet || (turn && ['debt', 'offer'].includes(v.phase)), utils = all.filter((x) => ['power', 'water'].includes(b.squares[x].kind)).length;
  const sets = [...b.groups.map((l, g) => { const own = l.filter((i) => v.owned[i]?.by === me.id), full = fullSet(s, me.id, g), done = full && l.every((i) => v.owned[i].level === HOTEL); return { g, own, full, done, size: l.length, rank: done ? 3 : full ? 0 : 1 }; }), { g: -1, own: all.filter((i) => b.squares[i].kind !== 'street'), full: false, done: false, size: 0, rank: 2 }].filter((x) => x.own.length).sort((x, y) => x.rank - y.rank || y.own.length / (y.size || 9) - x.own.length / (x.size || 9));
  return <Sheet title={t.myStops} close={close}><p className="sum"><span>{t.cash} <b>{num(me.cash)}</b></span><span>{t.worth} <b>{num(worth(s, me.id))}</b></span>{me.cards > 0 && <span>{fill(t.cards, { v: me.cards })}</span>}{!!me.shield && <span>{fill(t.shields, { v: me.shield })}</span>}</p>{!quiet && all.length > 0 && <p className="hint">{t.buildHint}</p>}
    {sets.map(({ g, own, full, done, size }) => <section key={g} className={'set' + (full ? ' full' : '')} style={{ '--g': GROUP[g] ?? '#3b3532' } as React.CSSProperties}><header><b>{g < 0 ? t.others : done ? t.setDone : full ? t.setFull : fill(t.setPart, { v: own.length, n: size })}</b>{full && !done && <span>{t.houseCost} {num(houseCost(g))}</span>}</header>
      {canWonder(s, me.id, g) && <button className="main wonder" disabled={!quiet || me.cash < wonderCost(g)} onClick={() => send({ t: 'wonder', g })}>★ {fill(t.wonderBuy, { w: wonderName(g, lang), v: num(wonderCost(g)) })}</button>}
      {own.map((i) => { const q = b.squares[i], o = v.owned[i]; return <div key={i} className="lot"><button className="plain" onClick={() => pick(i)}><b>{placeName(v, i, t, lang)}</b><small>{o.mort ? t.mortgaged : q.kind === 'power' || q.kind === 'water' ? (utils > 1 ? t.utilTwo : t.utilOne) : `${t.rent} ${num(rentAt(s, i))}`}</small></button><Houses n={o.level} />
        {o.mort ? <button className="mini" disabled={!quiet || me.cash < redeemCost(s, i)} onClick={() => send({ t: 'redeem', stop: i })}>{t.redeemS}<small>−{num(redeemCost(s, i))}</small></button> : canMortgage(s, me.id, i) ? <button className="mini" disabled={!may} onClick={() => send({ t: 'mortgage', stop: i })}>{t.mortgageS}<small>+{num(mortgageOf(s, i))}</small></button> : null}
        {o.level > 0 && <button className="mini" aria-label={fill(t.sellHouse, { v: num(costAt(s, i) / 2) })} disabled={!may || !canSell(s, me.id, i)} onClick={() => send({ t: 'sell', stop: i })}><Icon n="minus" /></button>}{full && o.level < HOTEL && <button className="mini main" aria-label={fill(o.level === HOTEL - 1 ? t.toHotel : t.toHouse, { v: num(costAt(s, i)) })} disabled={!quiet || !canBuild(s, me.id, i) || me.cash < costAt(s, i)} onClick={() => send({ t: 'build', stop: i })}><Icon n="plus" /></button>}</div>; })}</section>)}
    {!all.length && <p>{t.noStops}</p>}</Sheet>;
}
/** A player's figure and name, marked in their colour. */
const Who = ({ p, label }: { p: Player; label: string }) => <div className="who" style={{ '--own': COLORS[p.color] } as React.CSSProperties}><Figure c={p.color} /><span><b>{p.name}</b><small>{label}</small></span></div>;
function TradeSheet({ v, me, send, close }: { v: View; me: Player; send: Send; close: () => void }) {
  const { t, lang } = use(), s = v as unknown as State, others = v.players.filter((p) => !p.out && p.id !== me.id), [to, setTo] = useState(others[0]?.id ?? ''), [give, setGive] = useState<number[]>([]), [get, setGet] = useState<number[]>([]), [a, setA] = useState(0), [b, setB] = useState(0), other = others.find((p) => p.id === to) ?? others[0];
  if (!other) return null;
  const side = (p: Player, label: string, list: number[], set: (x: number[]) => void, n: number, setN: (x: number) => void, key: string) => <div className="half"><Who p={p} label={label} />
    <input type="range" aria-label={`${p.name}: ${t.money}`} min={0} max={Math.ceil(p.cash / 10) * 10} step={10} value={n} onChange={(e) => setN(Math.min(p.cash, +e.target.value))} /><label className="sumbox">$<input id={key} inputMode="numeric" aria-label={`${p.name}: ${t.money}`} value={n || ''} placeholder="0" onChange={(e) => setN(Math.min(p.cash, +e.target.value.replace(/\D/g, '')))} /><small>/ {num(p.cash)}</small></label>
    <div className="lots">{stopsOf(s, p.id).sort((x, y) => +canTrade(s, y) - +canTrade(s, x) || x - y).map((i) => <button type="button" key={i} disabled={!canTrade(s, i)} aria-pressed={list.includes(i)} style={{ '--g': GROUP[board(v.world).squares[i].group] ?? '#3b3532' } as React.CSSProperties} onClick={() => set(list.includes(i) ? list.filter((x) => x !== i) : [...list, i])}><i className="sw" /><span>{placeName(v, i, t, lang)}</span><Houses n={v.owned[i].level} /></button>)}{!stopsOf(s, p.id).length && <p className="hint">{t.noLots}</p>}</div></div>;
  return <Sheet title={t.trade} close={close}>{others.length > 1 && <div className="pick" role="group" aria-label={t.tradeWith}>{others.map((p) => <button key={p.id} aria-pressed={p.id === other.id} style={{ '--own': COLORS[p.color] } as React.CSSProperties} onClick={() => { setTo(p.id); setGet([]); setB(0); }}><Figure c={p.color} /><span>{p.name}</span></button>)}</div>}
    <div className="deal">{side(me, t.youGive, give, setGive, Math.min(a, me.cash), setA, 'give')}<i className="mid-line"><Icon n="swap" /></i>{side(other, t.youGet, get, setGet, Math.min(b, other.cash), setB, 'get')}</div>
    <div className="stick"><button className="main" disabled={!give.length && !get.length} onClick={() => { send({ t: 'trade', to: other.id, give, get, giveCash: Math.min(a, me.cash), getCash: Math.min(b, other.cash) }); close(); }}><Icon n="send" />{t.send}</button></div></Sheet>;
}
/** An offer from somebody else, in the same two halves: first what I give, then what I get. */
function Offer({ v, me, x, act }: { v: View; me: Player; x: View['trades'][number]; act: Send }) {
  const { t, lang } = use(), from = v.players.find((p) => p.id === x.from)!, half = (p: Player, label: string, l: number[], c: number) => <div className="half"><Who p={p} label={label} /><div className="lots">{c > 0 && <p><b>{num(c)}</b></p>}{l.map((i) => <p key={i} style={{ '--g': GROUP[board(v.world).squares[i].group] ?? '#3b3532' } as React.CSSProperties}><i className="sw" />{placeName(v, i, t, lang)}</p>)}{!c && !l.length && <p>{t.nothing}</p>}</div></div>;
  return <div className="offer paper" style={paper('#f5ecdc', '#3b2a1c')} role="alertdialog" aria-label={t.trade}><b>{fill(t.offers, { p: from.name })}</b><div className="deal">{half(me, t.youGive, x.get, x.getCash)}<i className="mid-line"><Icon n="swap" /></i>{half(from, t.youGet, x.give, x.giveCash)}</div><div className="row two"><button className="main" onClick={() => act({ t: 'accept', id: x.id })}>{t.accept}</button><button onClick={() => act({ t: 'reject', id: x.id })}>{t.reject}</button></div></div>;
}
/** The moment of landing on something for sale: the squares close up, and the deed. */
function Landing({ v, me, skew, act, hide }: { v: View; me: Player; skew: number; act: Send; hide: () => void }) {
  const { t, lang } = use(), b = board(v.world), n = b.squares.length, q = b.squares[me.pos], look = LOOK[v.world];
  return <div className="landing"><div className="zoom paper" style={paper(look.pa, look.ink)}>{[-1, 0, 1, 2].map((d) => { const x = b.squares[(me.pos + d + n) % n], ps = v.players.filter((p) => !p.out && p.pos === x.i && p.id !== me.id).slice(0, 2); return <div key={d} style={{ '--g': GROUP[x.group] } as React.CSSProperties}>{x.kind === 'street' ? <s /> : <Sign k={x.kind} />}<b>{squareName(v.world, x, t, lang, true)}</b>{x.price > 0 && <small>{num(x.price)}</small>}<span>{ps.map((p) => <Figure key={p.id} c={p.color} />)}{d === 0 && <Figure c={me.color} cls="big" />}</span></div>; })}<div className="dc"><Die n={v.dice[0]} /><Die n={v.dice[1]} /></div></div>
    {v.card && v.card.p === me.id && <p className="from">{fill(t.CT[v.card.k], { v: v.card.v })}</p>}<Deed v={v} i={q.i} />
    <div className="row two"><button className="main" disabled={me.cash < q.price} onClick={() => act({ t: 'buy' })}>{fill(t.buyFor, { v: num(q.price) })}</button><button className="teal" onClick={() => act({ t: 'pass' })}>{v.rules.auction ? t.auction : t.skip}</button></div>
    <div className="you"><span>{num(me.cash)}</span><Clock until={v.deadline} skew={skew} /><button className="link" onClick={hide}>{t.see}</button></div></div>;
}

/** Money, with the change floating up when it goes up or down. */
function Cash({ n }: { n: number }) {
  const was = useRef(n), [d, set] = useState<[number, number]>([0, 0]);
  useEffect(() => { const x = n - was.current; was.current = n; if (!x) return; set((o) => [x, o[1] + 1]); const i = setTimeout(() => set((o) => [0, o[1]]), 2400); return () => clearTimeout(i); }, [n]);
  return <b>{num(n)}{d[0] !== 0 && <em key={d[1]} className={d[0] > 0 ? 'up' : 'down'}>{d[0] > 0 ? '+' : '−'}{num(Math.abs(d[0]))}</em>}</b>;
}
function Game({ live, send, home }: { live: Live; send: Send; home: () => void }) {
  const { t, lang } = use(), { v, scene, toss } = useStage(live.s!, live.me), s = v as unknown as State, me = v.players.find((p) => p.id === live.me)!, cur = v.players[v.turn], mine = cur.id === me.id && !me.out, b = board(v.world), look = LOOK[v.world];
  const [stop, setStop] = useState<number | null>(null), [sheet, setSheet] = useState(''), [hidden, setHidden] = useState(-1), [seen, setSeen] = useState(live.lines.length ? live.lines.at(-1)!.n : 0), last = live.lines.at(-1)?.n ?? 0;
  const [sent, setSent] = useState<View | null>(null), strip = useRef<HTMLDivElement>(null), turn = useRef({ n: 0, turns: 0, at: 0 }); // turn: where the lucky wheel stands
  useEffect(() => { if (sheet === 'chat') setSeen(last); }, [sheet, last]);
  useEffect(() => { if (mine && v.phase === 'roll') buzz('heavy'); }, [mine, v.turnNo]);
  useEffect(() => { if (!sent) return; const i = setTimeout(() => setSent(null), 1500); return () => clearTimeout(i); }, [sent]); // one tap, one action
  useEffect(() => { const c = strip.current?.children[v.turn] as HTMLElement | undefined; if (strip.current && c) strip.current.scrollTo({ left: c.offsetLeft - strip.current.clientWidth / 2 + c.clientWidth / 2, behavior: 'smooth' }); }, [v.turn]);
  const act = (m: object) => { buzz(); setSent(v); if ((m as { t: string }).t === 'roll') toss(); send(m); }, offer = v.trades.find((x) => x.to === me.id), boss = v.host === me.id;
  if (v.status === 'done') { const order = [...v.players].sort((a, b) => a.place - b.place); return <main className="done"><h1>{fill(t.winner, { p: order[0].name })}</h1><Parade l={order.slice(0, 3).map((p) => p.color)} /><ol className="list paper" style={paper(look.pa, look.ink)}>{order.map((p) => <li key={p.id} className={p.id === me.id ? 'me' : ''}><b>{p.place}</b><Avatar p={p} /><span className="grow">{p.name} <VoiceMark live={live} id={p.id} /></span><b>{p.out ? t.out : num(worth(s, p.id))}</b></li>)}</ol><div className="foot"><div className="talk-row"><button onClick={() => setSheet('chat')}>{t.chat}</button><VoiceBar live={live} /></div><button className="main" onClick={home}>{t.again}</button></div>{sheet === 'chat' && <Chat live={live} send={send} close={() => setSheet('')} />}<Bubbles live={live} /></main>; }
  const a = v.auction, min = minBid(s), news = v.log.filter((l) => !['go', 'start', 'land', 'debt', 'salary'].includes(l.k)).slice(-2), here = b.squares[cur.pos], d = v.debt, flights = stopsOf(s, me.id).filter((i) => b.squares[i].kind === 'air' && i !== me.pos);
  const card = !a && v.card && v.phase !== 'offer' && v.card.p === cur.id ? v.card : null, wheel = v.world === 'wheel' && !a && (v.phase === 'spin' || !!v.spun), spun = scene?.spun ?? v.spun;
  const head = (title: string, until = v.deadline) => <div className="what"><h2>{title}</h2><Clock until={until} skew={live.skew} /></div>;
  const big = (label: string, m: object, off = false) => <button className="main" disabled={off} onClick={() => act(m)}>{label}</button>, soft = (label: string, m: object, off = false) => <button disabled={off} onClick={() => act(m)}>{label}</button>;
  const go = scene?.move, controls = v.paused && !scene ? <><div className="what"><h2>{t.paused}</h2></div>{boss || !v.players.find((p) => p.id === v.host)?.online ? big(t.resume, { t: 'pause', on: false }) : <p>{fill(t.pausedBy, { p: nameOf(v, v.host) })}</p>}</> : scene ? <div className="what"><h2>{go ? `${nameOf(v, go.p)}: ${scene.sum ? scene.dice[0] + scene.dice[1] + ' ' : ''}→ ${squareName(v.world, b.squares[go.to], t, lang, b.squares[go.to].kind !== 'air')}` : mine ? t.yourTurn : fill(t.turnOf, { p: cur.name })}</h2></div> : a ? <>{head(placeName(v, a.stop, t, lang), a.ends)}<p>{a.by ? fill(t.best, { v: num(a.bid), p: nameOf(v, a.by) }) : t.noBid}</p>{!me.out && <div className="row three">{[min, min + 20, min + 50].map((n) => <button key={n} className="main" disabled={a.by === me.id || me.cash < n} onClick={() => act({ t: 'bid', n })}>{num(n)}</button>)}</div>}</>
    : !mine ? head(fill(t.turnOf, { p: cur.name }))
    : v.phase === 'roll' ? me.jail ? <>{head(t.inJail)}{big(t.doublesTry, { t: 'roll' })}<div className="row two">{soft(fill(t.bail, { v: '$50' }), { t: 'bail' }, me.cash < 50)}{me.cards > 0 && soft(t.useCard, { t: 'card' })}</div></> : <>{head(v.doubles ? t.rollAgain : t.yourTurn)}{big(t.roll, { t: 'roll' })}</>
    : v.phase === 'offer' ? <>{head(placeName(v, cur.pos, t, lang))}<div className="row two">{big(fill(t.buyFor, { v: num(here.price) }), { t: 'buy' }, me.cash < here.price)}<button className="teal" onClick={() => act({ t: 'pass' })}>{v.rules.auction ? t.auction : t.skip}</button></div></>
    : v.phase === 'debt' && d ? <>{head(fill(t.debt, { v: num(d.n) }))}<p>{fill(t.debtHint, { v: num(me.cash) })}</p>{me.cash >= d.n ? big(fill(t.settle, { v: num(d.n) }), { t: 'settle' }) : canRaise(s, me.id) >= d.n ? big(t.raise, { t: 'raise' }) : null}<button className="link" onClick={() => setSheet('giveUp')}>{t.giveUp}</button></>
    : v.phase === 'fly' ? <>{head(t.fly)}<div className="tags">{flights.map((i) => <button key={i} className="main" onClick={() => act({ t: 'fly', to: i })}>{placeOf(b.squares[i].place, lang)}</button>)}{soft(t.stayAt, { t: 'fly', to: me.pos })}</div></>
    : v.phase === 'spin' ? <>{head(fill(t.jackpot, { v: num(v.jackpot) }))}{big(t.spin, { t: 'spin' })}</>
    : v.phase === 'mine' && v.mine ? <>{head(t.K.mine)}<p>{fill(t.risk, { v: mineRisk(v.mine.digs) })}</p><div className="row two">{big(t.digMore, { t: 'dig' }, v.mine.digs >= MAX_DIGS)}{soft(fill(t.take, { v: num(v.mine.pot) }), { t: 'take' })}</div></>
    : <>{head(t.yourTurn)}{big(t.end, { t: 'end' })}</>;
  const shown = a && b.squares[a.stop].place && pic('places/' + b.squares[a.stop].place) ? b.squares[a.stop].place : '';
  if (spun && spun.n !== turn.current.n) turn.current = { n: spun.n, turns: turn.current.turns + 1, at: Math.max(0, WHEEL.indexOf(spun.k.replace('0', '') as typeof WHEEL[number])) };
  const prize = scene ? (scene.k === 'prize' ? scene.spun : null) : wheel && v.spun && v.phase !== 'spin' && !v.paused ? v.spun : null;
  const box = (roll: boolean, dice: [number, number]) => <div className="dicebox" key="dice"><Rosette c={look.ink} /><Dice dice={dice} roll={roll} sure={!scene?.early} f={speed(v.rules.fast)} /></div>;
  const middle = scene?.k === 'card' && scene.card ? <div className="card in" key="card"><Rosette c={look.ink} /><p>{fill(t.CT[scene.card.k], { v: scene.card.v })}</p></div> : scene?.k === 'spin' || scene?.k === 'prize' ? null : scene ? box(scene.k === 'dice', scene.dice) : wheel ? null : card ? <div className="card"><Rosette c={look.ink} /><p>{fill(t.CT[card.k], { v: card.v })}</p></div>
    : v.phase === 'mine' && v.mine ? <div className="pot"><Rosette c={look.ink} n={14} a={0.66} f={4.2} /><strong>{num(v.mine.pot)}</strong></div>
    : a ? <div className="pot"><Rosette c={look.ink} /><strong>{num(a.bid || b.squares[a.stop].price)}</strong></div>
    : box(false, v.dice);
  return <main className={'game ' + v.world} style={{ '--f': speed(v.rules.fast) } as React.CSSProperties}><header className="bar"><h1>{worldName(v.world, lang)}</h1><span>{fill(t.round, { v: v.round })}</span>{boss && <button className="round" aria-label={v.paused ? t.resume : t.pause} onClick={() => act({ t: 'pause', on: !v.paused })}><Icon n={v.paused ? 'go' : 'pause'} /></button>}<SoundButton /><button className="round" aria-label={t.players} onClick={() => setSheet('players')}><Icon n="people" />{v.stop.length > 0 && !v.stop.includes(me.id) && !me.out && <i className="dot" />}</button></header>
    <div className="chips" ref={strip}>{v.players.map((p, i) => <button key={p.id} style={{ '--own': COLORS[p.color] } as React.CSSProperties} className={(i === v.turn ? 'now ' : '') + (p.out ? 'gone' : '')} onClick={() => setSheet('players')}><Figure c={p.color} /><span><i>{p.name}</i><VoiceMark live={live} id={p.id} />{p.out ? <b>{t.out}</b> : <Cash n={p.cash} />}</span></button>)}</div>
    <BoardView v={v} scene={scene} lang={lang} pick={setStop} name={(q) => squareName(v.world, q, t, lang, true)} speaking={(id) => !!live.voices[id]?.speaking && !live.voice?.muted.has(id)}>{shown || look.pic ? <Print n={shown || look.pic} at={shown ? undefined : look.at} cls="view" /> : <Wheel at={turn.current.at} turns={turn.current.turns} won={!!prize}>{prize && t.WT[prize.k] && <p className="prize" key={prize.n} role="status">{prizeText(v, prize, t, lang)}</p>}</Wheel>}{middle}<div className="do" inert={sent === v && !scene}>{controls}</div><div className="news" aria-live="polite">{news.map((l) => <p key={l.n}>{said(v, l, t, lang)}</p>)}</div></BoardView>
    <nav className="tools"><button disabled={me.out || !!a || !!v.paused} onClick={() => setSheet('trade')}><Icon n="trade" />{t.trade}</button><button disabled={me.out} onClick={() => setSheet('mine')}><Icon n="home" />{t.build}</button><button onClick={() => setSheet('chat')}><Icon n="chat" />{t.chat}{last > seen && <i className="dot" />}</button><button onClick={() => setSheet('talk')}><Icon n={live.voice?.on && live.voice.mic ? 'mic' : 'call'} />{t.voice}</button></nav>
    {mine && !scene && !v.paused && v.phase === 'offer' && hidden !== v.rolled && <Landing v={v} me={me} skew={live.skew} act={act} hide={() => setHidden(v.rolled)} />}
    {offer && !a && !scene && !v.paused && <Offer v={v} me={me} x={offer} act={act} />}
    {sheet === 'chat' && <Chat live={live} send={send} close={() => setSheet('')} />}{sheet === 'trade' && <TradeSheet v={v} me={me} send={act} close={() => setSheet('')} />}{sheet === 'mine' && <Estate v={v} me={me} send={act} pick={setStop} close={() => setSheet('')} />}
    {sheet === 'talk' && <Sheet title={t.voice} close={() => setSheet('')}><VoiceBar live={live} />{v.open && <p className="hint">{t.voiceNote}</p>}<ul className="list">{v.players.filter((p) => !p.bot).map((p) => <li key={p.id}><Avatar p={p} /><span className="grow">{p.name} <VoiceMark live={live} id={p.id} /></span><MuteButton live={live} id={p.id} /></li>)}</ul></Sheet>}
    {sheet === 'players' && <Sheet title={t.players} close={() => setSheet('')}><ul className="list">{v.players.map((p) => <li key={p.id}><Avatar p={p} /><div className="grow"><b>{p.name} <VoiceMark live={live} id={p.id} /></b><span>{p.out ? t.out : `${t.worth}: ${num(worth(s, p.id))}`}{p.away && !p.out ? `, ${t.away}` : ''}</span></div>{!p.out && <span className="dots">{stopsOf(s, p.id).map((i) => <i key={i} style={{ background: GROUP[b.squares[i].group] ?? '#3b3532' }} />)}</span>}</li>)}</ul><p className="hint">{t.gameRules}: {(Object.keys(RULES) as (keyof Rules)[]).filter((k) => v.rules[k]).map((k) => t.RU[k][0]).join(', ') || t.nothing}</p>{!me.out && (() => { const l = voters(s), yes = l.filter((p) => v.stop.includes(p.id)).length, on = v.stop.includes(me.id); return <button aria-pressed={on} onClick={() => { if (on) send({ t: 'stop', on: false }); else setSheet('stop'); }}>{on ? t.stopBack : t.stopGame}{yes > 0 && ` (${yes}/${l.length})`}</button>; })()}{!me.out && <button onClick={() => setSheet('leave')}><Icon n="out" />{t.leave}</button>}{me.out && <button onClick={home}>{t.again}</button>}</Sheet>}
    {sheet === 'stop' && <Sheet title={t.stopGame} close={() => setSheet('')}><p>{t.stopSure}</p><div className="row two"><button onClick={() => setSheet('')}>{t.back}</button><button className="main" onClick={() => { send({ t: 'stop', on: true }); setSheet(''); }}>{t.stopGame}</button></div></Sheet>}
    {(sheet === 'leave' || (sheet === 'giveUp' && v.phase === 'debt' && mine)) && <Sheet title={sheet === 'leave' ? t.leave : t.giveUp} close={() => setSheet('')}><p>{sheet === 'leave' ? t.leaveSure : t.giveUpSure}</p><div className="row two"><button onClick={() => setSheet('')}>{t.stay}</button><button className="main" onClick={() => { send({ t: sheet }); setSheet(''); }}>{sheet === 'leave' ? t.leave : t.giveUp}</button></div></Sheet>}
    {stop !== null && <SquareSheet v={v} i={stop} me={me} send={act} close={() => setStop(null)} />}<Bubbles live={live} /></main>;
}

function Room({ code, exit }: { code: string; exit: (why: string) => void }) {
  const { t } = use(), { send, ...live } = useRoom(code);
  useEffect(() => { if (live.closed) exit(live.closed === 'left' ? '' : live.closed); }, [live.closed]);
  const line = live.lines.at(-1), heard = useRef(line?.n ?? -1);
  useEffect(() => { if (!line) return; if (heard.current >= 0 && line.n > heard.current && line.p !== live.me) play('message'); heard.current = line.n; }, [line?.n]);
  (window as any).karvon = live; // read by the browser test
  return <>{live.s ? live.s.status === 'lobby' ? <Lobby live={live} send={send} /> : <Game live={live} send={send} home={() => exit('')} /> : <Splash />}{(!live.online || live.error) && <p className="toast" role="status">{live.online ? t.E[live.error] ?? t.E.oops : t.E.lost}</p>}</>;
}
const Splash = () => <main className="splash"><h1>Karvon</h1></main>;
/** What the server said last time, so that the next start shows the game at once. */
const known = (): Me | null => { try { const m = JSON.parse(localStorage.getItem('karvon-me') ?? 'null'); return m?.lang ? m : null; } catch { return null; } };
function App() {
  const [me, setMe] = useState<Me | null>(known), [err, setErr] = useState(''), [code, setCode] = useState(/^[A-Z2-9]{6}$/.test(startRoom) ? startRoom : ''), [note, setNote] = useState('');
  useEffect(() => { const ask = (n: number) => void api<Me>('me').then(setMe).catch((e) => { if (e.message === 'auth' || !me) setErr(e.message); else if (n < 3) setTimeout(() => ask(n + 1), 3000); }); ask(0); }, []);
  useEffect(() => { if (me) { document.documentElement.lang = me.lang ?? 'en'; try { localStorage.setItem('karvon-me', JSON.stringify(me)); } catch { /* private window */ } } }, [me]);
  if (err) return <main className="done"><h1>Karvon</h1>{(['uz', 'ru', 'en'] as Lang[]).map((l) => <p key={l} lang={l}>{texts[l].E[err] ?? texts[l].E.oops}</p>)}</main>;
  if (!me) return <Splash />;
  const setLang = (lang: Lang) => { setMe({ ...me, lang }); document.documentElement.lang = lang; void api('me', { lang }).catch(() => {}); };
  if (!me.lang) return <Languages pick={setLang} />;
  return <Ctx.Provider value={{ t: texts[me.lang], lang: me.lang, me }}>{code ? <Room key={code} code={code} exit={(why) => { setNote(why); setCode(''); history.replaceState(null, '', location.pathname + (location.hostname === 'localhost' ? location.search.replace(/&?room=\w+/, '') : '')); }} /> : <Home enter={setCode} setLang={setLang} note={note} setNotify={(notify) => { setMe({ ...me, notify }); void api('me', { notify }).catch(() => {}); }} />}</Ctx.Provider>;
}
createRoot(document.getElementById('root')!).render(<App />);
warm(REACTIONS.join(''), [() => wake(), ...WORLDS.map((w) => () => void board(w))]);
