import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../shared/boards';
import { KINDS, LIMIT, type Kind } from '../shared/party/core';
import { gameName } from '../shared/party/names';
import { buzz } from './api';
import { pic } from './art';
import { play } from './sound';
import { sky, starsOf, type Sky } from './stars';
import { use } from './ui';

export type Game = 'karvon' | Kind;
const GAMES: Game[] = ['karvon', ...KINDS];
/** The colour of the stars, and the light in the scene from which the game opens (in parts of the picture). */
const LOOKS: Record<Game, { c: number[]; at: [number, number] }> = { karvon: { c: [1, .82, .45], at: [.46, .47] }, mafia: { c: [1, .36, .3], at: [.62, .48] }, bunker: { c: [1, .6, .2], at: [.5, .36] }, durak: { c: [.45, 1, .68], at: [.51, .38] }, burkozel: { c: [1, .5, .72], at: [.52, .38] }, clouds: { c: [.62, .8, 1], at: [.6, .22] } };
const TEXT: Record<Lang, Record<Game, string> & { play: string; people: string }> = {
  en: { karvon: 'Buy the street. Light the windows.', mafia: 'One of you is lying.', bunker: 'The door closes. Who stays outside?', durak: 'Do not be the last one with cards.', burkozel: 'Four cards, and the goat laughs.', clouds: 'Earn your way up to the dream.', play: 'Play', people: 'players' },
  ru: { karvon: 'Купи улицу. Зажги окна.', mafia: 'Один из вас лжёт.', bunker: 'Дверь закрывается. Кто останется?', durak: 'Не останься последним с картами.', burkozel: 'Четыре карты, и козёл смеётся.', clouds: 'Поднимись к своей мечте.', play: 'Играть', people: 'игроков' },
  uz: { karvon: 'Koʻchani sotib ol. Chiroqlarni yoq.', mafia: 'Oralaringizda yolgʻonchi bor.', bunker: 'Eshik yopilmoqda. Kim tashqarida qoladi?', durak: 'Karta bilan oxirgi boʻlib qolma.', burkozel: 'Toʻrt karta, echki esa kuladi.', clouds: 'Orzuingga koʻtaril.', play: 'Oʻynash', people: 'oʻyinchi' },
};
let last = 0, touched = false;
const scenes = new Map<Game, Promise<void>>(), scene = (g: Game) => { let p = scenes.get(g); if (!p) { const im = new Image(); im.src = pic('scenes/' + g)!; p = im.decode().catch(() => { scenes.delete(g); }); scenes.set(g, p); } return p; };

/** The game opens from the light in its own picture: a window, a headlamp, the door of the bunker. `then` changes the page while the picture covers it. */
async function openWithLight(g: Game, name: string, then: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return then();
  await Promise.race([scene(g), new Promise((r) => setTimeout(r, 450))]);
  const W = innerWidth, H = innerHeight, k = Math.max(W / 720, H / 1560), x = W / 2 + (LOOKS[g].at[0] - .5) * 720 * k, y = H / 2 + (LOOKS[g].at[1] - .5) * 1560 * k, R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 20;
  const el = document.createElement('div'); el.className = 'opening'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<div><i></i></div><u></u><b></b>';
  const [box, ring, title] = [...el.children] as HTMLElement[], img = box.firstChild as HTMLElement; img.style.backgroundImage = `url(${pic('scenes/' + g)})`; img.style.transformOrigin = `${x}px ${y}px`; ring.style.left = x + 'px'; ring.style.top = y + 'px';
  [...name].forEach((c, i) => { const s = document.createElement('span'); s.textContent = c; s.style.animationDelay = 260 + i * 28 + 'ms'; title.appendChild(s); }); if (name.length > 12) title.className = 'long'; document.body.appendChild(el);
  const easing = 'cubic-bezier(.55,0,.35,1)', o = { duration: 850, easing, fill: 'both' as const };
  box.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }], o); ring.animate([{ transform: 'scale(0)' }, { transform: `scale(${R / 80})` }], o); ring.animate([{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 850, fill: 'both' }); img.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1.03)' }], { duration: 1700, easing: 'cubic-bezier(.1,.6,.3,1)', fill: 'both' });
  setTimeout(then, 880); setTimeout(() => { const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-in-out', fill: 'both' }); a.onfinish = () => el.remove(); setTimeout(() => el.remove(), 900); }, 1180);
}

/** Shows the same effect once, too faint to see: the graphics chip gets ready, and the first real opening does not stutter. */
let ready = false;
function rehearse(g: Game) {
  if (ready || matchMedia('(prefers-reduced-motion: reduce)').matches) return; ready = true;
  const el = document.createElement('div'); el.className = 'opening'; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'opacity:.004;pointer-events:none'; el.innerHTML = '<div><i></i></div><u style="left:50%;top:40%"></u><b><span>Sky</span></b>'; document.body.appendChild(el);
  const [box, ring] = [...el.children] as HTMLElement[], img = box.firstChild as HTMLElement; img.style.backgroundImage = `url(${pic('scenes/' + g)})`; const o = { duration: 420, fill: 'both' as const };
  box.animate([{ clipPath: 'circle(0px at 50% 40%)' }, { clipPath: 'circle(900px at 50% 40%)' }], o); ring.animate([{ transform: 'scale(0)' }, { transform: 'scale(9)' }], o); img.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1.03)' }], o); setTimeout(() => el.remove(), 460);
}

/** The first page: the stars draw every game. */
export function Games({ pick, enter, note, setLang }: { pick: (g: Game) => void; enter: (c: string) => void; note: string; setLang: (l: Lang) => void }) {
  const { t, lang } = use(), [i, setI] = useState(last), [code, setCode] = useState(''), [plain, setPlain] = useState(false), [life, setLife] = useState(0), T = TEXT[lang], next = { uz: 'ru', ru: 'en', en: 'uz' } as Record<Lang, Lang>;
  const cv = useRef<HTMLCanvasElement>(null), area = useRef<HTMLDivElement>(null), stars = useRef<Sky | null>(null), busy = useRef(false), drag = useRef<[number, number] | null>(null), turned = useRef({ at: 0, was: 0 }), lost = useRef(0);
  const g = GAMES[i], go = (n: number) => { if (busy.current) return; buzz(); setI(last = (n + GAMES.length) % GAMES.length); };
  useEffect(() => { const s = cv.current && sky(cv.current, area.current!, () => { if (lost.current++ > 2) setPlain(true); else setLife((l) => l + 1); }); stars.current = s; if (!s) setPlain(true); return () => s?.stop(); }, [life]);
  useEffect(() => { stars.current?.show(g, LOOKS[g].c); const x = setTimeout(() => { void scene(g).then(() => setTimeout(() => { if (!busy.current) rehearse(g); }, 900)); void starsOf(GAMES[(i + 1) % GAMES.length]).catch(() => {}); }, 700); return () => clearTimeout(x); }, [g, i, life]);
  // the games change by themselves until the first touch
  useEffect(() => { const x = setInterval(() => { if (touched || busy.current || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return; turned.current = { at: performance.now(), was: last }; setI(last = (last + 1) % GAMES.length); }, 5200); return () => clearInterval(x); }, []);
  const start = () => { if (busy.current) return; busy.current = true; let n = i; const a = turned.current; if (performance.now() - a.at < 450) setI(n = last = a.was); /* the finger was already on its way when the game changed */ const x = GAMES[n]; stars.current?.burst(); play('fly'); void openWithLight(x, nameOf(x, lang, t.monopoly), () => pick(x)); };
  const end = (e: React.PointerEvent) => { stars.current?.touch(e.clientX, e.clientY, false); const d = drag.current; drag.current = null; if (!d) return; const x = e.clientX - d[0]; if (Math.abs(x) > 36 && Math.abs(x) > Math.abs(e.clientY - d[1])) go(i - Math.sign(x)); };
  return <main className="games" aria-label={t.whatPlay} onPointerDownCapture={() => { touched = true; }} onKeyDown={(e) => { touched = true; if ((e.target as Element).tagName === 'INPUT') return; if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1); }}>
    {!plain && <canvas key={life} ref={cv} aria-hidden="true" />}
    <header><h1>Sky Games</h1><button className="link" aria-label={t.language} onClick={() => setLang(next[lang])}>{lang.toUpperCase()}</button></header>{note && <p className="alert" role="alert">{t.E[note] ?? t.E.oops}</p>}
    <div className="g-sky" onPointerDown={(e) => { drag.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); stars.current?.touch(e.clientX, e.clientY, true); }} onPointerMove={(e) => { if (drag.current) stars.current?.touch(e.clientX, e.clientY, true); }} onPointerUp={end} onPointerCancel={(e) => { drag.current = null; stars.current?.touch(e.clientX, e.clientY, false); }}>
      <div className="g-pic" ref={area}>{plain && <img src={pic('stars/' + g)} alt="" />}</div><div className="g-text" key={g + lang} aria-live="polite"><h2 className={nameOf(g, lang, t.monopoly).length > 12 ? 'long' : ''}>{nameOf(g, lang, t.monopoly)}</h2><p>{T[g]}<br />{g === 'karvon' ? '2–15' : LIMIT[g].join('–')} {T.people}</p></div></div>
    <div className="g-dots">{GAMES.map((x, n) => <button key={x} aria-label={nameOf(x, lang, t.monopoly)} aria-current={n === i} onClick={() => go(n)} />)}</div>
    <button className="g-play" onClick={start}>{T.play}</button>
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) enter(code); }}><input id="anycode" value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" placeholder={t.friendsCode} aria-label={t.friendsCode} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))} /><button disabled={code.length !== 6}>{t.join}</button></form></main>;
}
const nameOf = (g: Game, lang: Lang, monopoly: string) => (g === 'karvon' ? monopoly : gameName(g, lang));
