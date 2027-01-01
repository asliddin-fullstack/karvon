// Every playing card has one life: it glides from where it really was to where it is now. Hand, table, pack and the other players all use the same movement.
import { Component, createRef, type ReactNode } from 'react';
import { fx } from './sound';

interface Pose { x: number; y: number; w: number; r: number }
interface Snap { poses: Map<string, { p: Pose; node: HTMLElement; felt: boolean }>; fans: Map<string, number> }
interface Props {
  children: ReactNode;
  /** Changes whenever cards have moved. */ sig: string;
  /** Where a card comes from that was not to be seen before, and where a card goes that leaves the table: a CSS selector, or '' for the discard pile. */
  from: (id: string, felt: boolean) => string; to: (id: string) => string;
  /** How many cards each of the others holds. */ fans: Record<string, number>;
  /** Cards that were beaten or played with force get a flash. */ spark?: (id: string) => number;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)'), GLIDE = 'cubic-bezier(.22, .74, .22, 1)';
const turn = (e: Element | null) => { const r = e ? parseFloat(getComputedStyle(e).rotate) : 0; return Number.isFinite(r) ? r : 0; };
const pose = (e: HTMLElement): Pose => { const b = e.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(e).transform); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: e.offsetWidth * Math.hypot(m.a, m.b), r: turn(e) + turn(e.closest('.hand button')) + (Math.atan2(m.b, m.a) * 180) / Math.PI }; };
/** What has to be added to the card in its new place, so that it seems to lie in the old one. */
const shift = (o: Pose, n: Pose, lift = 1) => { const a = (-n.r * Math.PI) / 180, x = o.x - n.x, y = o.y - n.y; return `translate(${x * Math.cos(a) - y * Math.sin(a)}px, ${x * Math.sin(a) + y * Math.cos(a)}px) rotate(${o.r - n.r}deg) scale(${(o.w / n.w) * lift})`; };

export class Flight extends Component<Props> {
  private root = createRef<HTMLDivElement>(); private air = createRef<HTMLDivElement>(); private on = new Map<Element, Animation>();
  private cards = () => [...(this.root.current?.querySelectorAll<HTMLElement>('[data-f]') ?? [])];
  getSnapshotBeforeUpdate(prev: Props): Snap | null {
    if (prev.sig === this.props.sig || calm.matches || document.hidden) return null; const poses: Snap['poses'] = new Map();
    for (const e of this.cards()) poses.set(e.dataset.f!, { p: pose(e), node: e.cloneNode(true) as HTMLElement, felt: !!e.closest('.felt') }); return { poses, fans: new Map(Object.entries(prev.fans)) };
  }
  componentDidMount() { if (!calm.matches) this.move({ poses: new Map(), fans: new Map() }, true); }
  componentDidUpdate(_p: Props, _s: unknown, snap: Snap | null) { if (snap) this.move(snap, false); }
  componentWillUnmount() { for (const a of this.on.values()) a.cancel(); }
  private find(q: string): Pose | null { const e = q ? this.root.current?.querySelector<HTMLElement>(q) : null; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: Math.min(34, b.width), r: 0 }; }
  private move(old: Snap, first: boolean) {
    const now = this.cards(), here = new Set(now.map((e) => e.dataset.f!)); for (const e of now) { this.on.get(e)?.cancel(); this.on.delete(e); }
    const gone = [...old.poses].filter(([id, x]) => x.felt && !here.has(id)), wait = gone.length ? 300 : 0, news = now.map((e) => ({ e, id: e.dataset.f!, n: pose(e), felt: !!e.closest('.felt') })); let dealt = 0;
    for (const { e, id, n, felt } of news) {
      const was = old.poses.get(id), o = was?.p ?? this.find(this.props.from(id, felt)); if (!o) continue; if (was && Math.abs(o.x - n.x) + Math.abs(o.y - n.y) < 1.5 && Math.abs(o.r - n.r) < 0.6) continue;
      const play = felt && !was?.felt, far = Math.hypot(o.x - n.x, o.y - n.y), ms = play ? 300 + Math.min(120, far * 0.25) : 300 + Math.min(140, far * 0.3), delay = was ? 0 : felt ? 0 : wait + dealt++ * 45;
      const a = e.animate(play ? [{ transform: shift(o, n), easing: 'cubic-bezier(.3, .5, .3, 1)' }, { transform: 'scale(1.13)', offset: 0.74, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { transform: 'none' }] : [{ transform: shift(o, n) }, { transform: 'none' }], { duration: ms, delay, easing: play ? 'linear' : GLIDE, fill: 'backwards' });
      this.on.set(e, a); a.onfinish = () => this.on.delete(e); if (play) { const s = this.props.spark?.(id) ?? 0; setTimeout(() => { if (!was) fx('slap'); if (s) this.flash(n, s); }, ms - 30); }
    }
    // cards that leave: they are pushed together and go to the one who took them, or off the table
    if (gone.length) { const mx = gone.reduce((a, x) => a + x[1].p.x, 0) / gone.length, my = gone.reduce((a, x) => a + x[1].p.y, 0) / gone.length; gone.forEach(([id, x], i) => { const t = this.find(this.props.to(id)) ?? { x: innerWidth + 90, y: my - 30, w: x.p.w, r: 70 }; this.ghost(x.node, x.p, [{ x: mx + (i - gone.length / 2) * 3, y: my + (i % 2) * 3, w: x.p.w, r: x.p.r * 0.3 + (i - gone.length / 2) * 4 }, t], 520, i * 14); }); fx('paper'); }
    // the others draw from the pack
    const deck = this.find('.deck .pc.back') ?? this.find('.deck'); let k = 0; if (deck) for (const [id, n] of Object.entries(this.props.fans)) { const seat = `[data-seat="${id}"] .fan`, got = n - (first ? 0 : old.fans.get(id) ?? n) - gone.filter(([c]) => this.props.to(c).includes(`"${id}"`)).length, t = got > 0 ? this.find(seat) : null; for (let i = 0; t && i < Math.min(got, 4); i++) { const b = document.createElement('span'); b.className = 'pc back'; this.ghost(b, { ...deck, w: 40 }, [{ ...t, w: 20 }], 360, wait + k++ * 40); } }
  }
  private ghost(e: HTMLElement, from: Pose, way: Pose[], ms: number, delay: number) {
    const box = this.air.current; if (!box) return; e.removeAttribute('data-f'); e.classList.remove('over'); e.style.cssText = `--w:${from.w}px;position:absolute;left:${from.x - from.w / 2}px;top:${from.y - from.w * 0.725}px;rotate:0deg;margin:0`; box.appendChild(e);
    const base = { ...from, r: 0 }, k = way.length === 2 ? [0, 0.36, 1] : [0, 1], a = e.animate([from, ...way].map((p, i) => ({ transform: shift(p, base), offset: k[i], opacity: i === way.length ? 0.2 : 1, easing: i === 1 ? 'cubic-bezier(.5, 0, .7, .6)' : GLIDE })), { duration: ms, delay, fill: 'both' }); a.onfinish = a.oncancel = () => e.remove();
  }
  private flash(p: Pose, s: number) { const box = this.air.current; if (!box) return; const e = document.createElement('i'); e.className = 'spark' + (s > 1 ? ' big' : ''); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; e.onanimationend = () => e.remove(); box.appendChild(e); }
  render() { return <div ref={this.root} className="flight">{this.props.children}<div ref={this.air} className="air" aria-hidden="true" /></div>; }
}
