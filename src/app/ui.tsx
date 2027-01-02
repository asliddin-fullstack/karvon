// Pieces that every game uses: windows, buttons, chat and voice.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Lang } from '../shared/boards';
import { PHRASES, REACTIONS } from '../shared/chat';
import { inBrowser, inTelegram } from './api';
import { COLORS, LOOK, paper } from './art';
import type { Texts } from './i18n';
import { setSound, soundOn } from './sound';
import type { Live } from './useRoom';

export interface Me { name: string; lang: Lang | null; notify: boolean; bot: string }
export const Ctx = createContext<{ t: Texts; lang: Lang; me: Me }>(null!);
export const use = () => useContext(Ctx);
const I = {
  speaker: <path d="M4 9H8L13 5V19L8 15H4ZM16 9C17.5 10.5 17.5 13.5 16 15M18.5 6.5C22 10 22 14 18.5 17.5" />, mic: <path d="M12 3A3 3 0 0 0 9 6V11A3 3 0 0 0 15 11V6A3 3 0 0 0 12 3ZM5 11A7 7 0 0 0 19 11M12 18V21" />,
  micOff: <path d="M12 3A3 3 0 0 0 9 6V11A3 3 0 0 0 15 11V6A3 3 0 0 0 12 3ZM5 11A7 7 0 0 0 19 11M12 18V21M4 3L20 21" />, muted: <path d="M4 9H8L13 5V19L8 15H4ZM17 9L22 15M22 9L17 15" />,
  home: <path d="M4 11L12 4L20 11V20H4Z" />, out: <path d="M10 4H4V20H10M9 12H20M15 7L20 12L15 17" />, people: <path d="M9 11A3.5 3.5 0 1 0 9 4A3.5 3.5 0 0 0 9 11ZM2.5 20C2.5 16 5 14 9 14S15.5 16 15.5 20M16 4.5A3.5 3.5 0 0 1 16 11M18 14.5C20.5 15.5 21.5 17.5 21.5 20" />,
  trade: <path d="M4 8H18L14 4M20 16H6L10 20" />,
  pause: <path d="M8 5V19M16 5V19" />, go: <path d="M7 4L19 12L7 20Z" />, plus: <path d="M12 5V19M5 12H19" />, minus: <path d="M5 12H19" />, swap: <path d="M3 12H21M7 8L3 12L7 16M17 8L21 12L17 16" />,
  check: <path d="M5 13L10 18L19 6" />, note: <path d="M6 3H19V21H6ZM6 3V21M3.500 7H7.500M3.500 12H7.500M3.500 17H7.500M11 8H16M11 12H16" />,
  back: <path d="M15 5L8 12L15 19" />, close: <path d="M6 6L18 18M18 6L6 18" />, chat: <path d="M4 5H20V16H11L6 20V16H4Z" />, gear: <path d="M4 7H20M4 12H20M4 17H20M9 5V9M15 10V14M8 15V19" />, send: <path d="M4 12L20 4L14 20L11 13Z" />, call: <path d="M5 4H9L11 9L8.5 10.5A11 11 0 0 0 13.5 15.5L15 13L20 15V19A1 1 0 0 1 19 20A15 15 0 0 1 4 5Z" />,
};
export const Icon = ({ n }: { n: keyof typeof I }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{I[n]}</svg>;
export function Sheet({ title, close, children, asleep = false }: { title: string; close: () => void; children: ReactNode; asleep?: boolean }) {
  const { t } = use(); return <div className={'shade' + (asleep ? ' asleep' : '')} inert={asleep} onClick={close}><section className="sheet paper" style={paper(LOOK.classic.pa, LOOK.classic.ink)} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}><header><h2>{title}</h2><button className="round" onClick={close} aria-label={t.back}><Icon n="close" /></button></header>{children}</section></div>;
}
export const SoundCheck = () => { const { t } = use(), [on, set] = useState(soundOn); return <label className="check"><span>{t.sound}</span><input id="sound" type="checkbox" checked={on} onChange={(e) => { setSound(e.target.checked); set(e.target.checked); }} /></label>; };
export const SoundButton = () => { const { t } = use(), [on, set] = useState(soundOn); return <button className="round" aria-label={t.sound} aria-pressed={on} onClick={() => { setSound(!on); set(!on); }}><Icon n={on ? 'speaker' : 'muted'} /></button>; };

export type Send = (m: object) => void;
/** After a game: another round in the same room, or home. */
export function Again({ s, me, send, home }: { s: { host: string; players: { id: string; online: boolean }[] }; me: string; send: Send; home: () => void }) {
  const { t } = use(), may = s.host === me || !s.players.find((p) => p.id === s.host)?.online, [sent, set] = useState(false);
  return <>{may ? <><button className="main" disabled={sent} onClick={() => { set(true); setTimeout(() => set(false), 3000); send({ t: 'again' }); }}>{t.more}</button><p className="hint">{t.moreSub}</p></> : <p className="hint" role="status">{t.moreWait}</p>}<button onClick={home}>{t.again}</button></>;
}
/** Voice buttons. */
export function VoiceBar({ live }: { live: Live }) {
  const { t } = use(), v = live.voice, [busy, setBusy] = useState(false); if (!v) return null;
  if (!v.on) return <button className="voice" disabled={busy} onClick={async () => { setBusy(true); try { await v.join(); } catch { /* stays off */ } setBusy(false); }}><Icon n="call" />{t.joinVoice}</button>;
  return <div className="voicebar">{v.canSpeak ? <button className={v.mic ? 'live' : ''} aria-pressed={v.mic} data-hot={v.speaking || undefined} onClick={() => v.setMic(!v.mic)}><Icon n={v.mic ? 'mic' : 'micOff'} />{v.mic ? t.micOn : t.micOff}</button> : <><p role="status">{t.MIC[v.problem || 'asking']}</p>{v.problem !== 'asking' && <button className="live" onClick={() => void v.askMic()}><Icon n="mic" />{t.micTry}</button>}{v.problem !== 'asking' && inTelegram && live.s && <button onClick={() => inBrowser(live.s!.code)}>{t.micBrowser}</button>}</>}<button onClick={() => v.leave()}>{t.leaveVoice}</button></div>;
}
/** The microphone at the top of every table: one tap to talk, one more to be silent. It is crossed out whenever nobody can hear you. */
export function MicButton({ live, quiet = false, open }: { live: Live; /** Nobody may speak now. */ quiet?: boolean; /** Shows the window that explains what is wrong. */ open: () => void }) {
  const { t } = use(), v = live.voice, [busy, setBusy] = useState(false), asked = useRef(false), on = !!v?.on && v.mic && !quiet, bad = v?.problem; useEffect(() => { if (asked.current && bad && bad !== 'asking') { asked.current = false; open(); } }, [bad]);
  const tap = async () => { if (!v) return open(); if (v.on && v.canSpeak) return v.setMic(!v.mic); asked.current = true; setBusy(true); try { await (v.on ? v.askMic() : v.join()); } catch { open(); } setBusy(false); };
  return <button className={'round micb' + (on ? ' on' : '')} disabled={quiet || busy} aria-pressed={on} aria-label={on ? t.micOn : t.micOff} data-hot={(on && v?.speaking) || undefined} onClick={() => void tap()}><Icon n={on ? 'mic' : 'micOff'} /></button>;
}
export const VoiceMark = ({ live, id }: { live: Live; id: string }) => { const { t } = use(), x = live.voices[id]; if (!x) { const p = Object.keys(live.voices).length ? live.s?.players.find((q) => q.id === id) : null; return p && !p.bot && p.online ? <span className="vmark silent" role="img" aria-label={t.noMic}><Icon n="micOff" /></span> : null; } const off = live.voice?.muted.has(id); return <span className={'vmark' + (x.speaking && !off ? ' talk' : '')} role="img" aria-label={x.speaking ? t.speaking : t.voice}><Icon n={off ? 'muted' : x.speaking ? 'speaker' : x.mic ? 'mic' : 'micOff'} /></span>; };
export function MuteButton({ live, id }: { live: Live; id: string }) { const { t } = use(), v = live.voice; if (!v || id === live.me) return null; const off = v.muted.has(id); return <button className="round" aria-label={off ? t.unmute : t.mute} aria-pressed={off} onClick={() => v.mute(id, !off)}><Icon n={off ? 'muted' : 'speaker'} /></button>; }
export function Chat({ live, send, close, note = '' }: { live: Live; send: Send; close: () => void; note?: string }) {
  const { t } = use(), [x, setX] = useState(''), end = useRef<HTMLDivElement>(null), lines = live.lines.filter((l) => !live.voice?.muted.has(l.p));
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [lines.length]);
  return <Sheet title={t.chat} close={close}><VoiceBar live={live} />{note && <p className="hint">{note}</p>}{live.s?.open && <p className="hint">{t.voiceNote}</p>}<div className="lines" aria-live="polite">{lines.map((l) => <p key={l.n} className={l.p === live.me ? 'me' : ''}><b style={{ color: `color-mix(in srgb, ${COLORS[live.s?.players.find((p) => p.id === l.p)?.color ?? 14]} 62%, #1a1210)` }}>{l.name}</b>{l.text}</p>)}<div ref={end} /></div>
    <div className="scroll">{REACTIONS.map((k) => <button key={k} onClick={() => { send({ t: 'chat', k }); close(); }}>{k}</button>)}{PHRASES.filter((k) => k !== 'trade' || !live.s || !('kind' in live.s)).map((k) => <button key={k} onClick={() => { send({ t: 'chat', k }); close(); }}>{t.C[k]}</button>)}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (x.trim()) { send({ t: 'say', text: x }); setX(''); } }}><input id="say" value={x} maxLength={200} placeholder={t.say} aria-label={t.say} autoComplete="off" onChange={(e) => setX(e.target.value)} /><button className="teal" aria-label={t.send}><Icon n="send" /></button></form></Sheet>;
}
export const Bubbles = ({ live }: { live: Live }) => { const { t } = use(); return <div className="bubbles" aria-live="polite">{live.bubbles.filter((b) => !live.voice?.muted.has(b.p)).map((b) => { const p = live.s?.players.find((x) => x.id === b.p); return <div key={b.n}><b>{p?.name}</b> {t.C[b.k] ?? b.k}</div>; })}</div>; };

export function Clock({ until, skew }: { until: number; skew: number }) { const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f((n) => n + 1), 500); return () => clearInterval(i); }, []); return <b className="clock">{Math.max(0, Math.ceil((until - Date.now() - skew) / 1000))}</b>; }
