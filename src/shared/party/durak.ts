import { after, alive, clock, fail, finish, note, own, pack, rank, suit, without, type Game, type Party, type Seat } from './core';
export interface Durak {
  deck: number[]; /** The open card under the pack; its suit beats all others. */ trump: number; hands: Record<string, number[]>; /** What was put down, and what beat it (-1: nothing yet). */ table: [number, number][];
  atk: string; def: string; /** Attackers who add nothing more. */ passed: string[]; taking: boolean; /** Most cards in this attack. */ max: number; bouts: number; gone: number; /** How the last attack ended, for the picture. */ last: { n: number; took: boolean; p: string } | null; /** The last card out of the last hand that became empty, for the film at the end. */ final?: { c: number; p: string };
}
type S = Party<Durak>;
export const beats = (a: number, b: number, trump: number) => (suit(a) === suit(b) ? rank(a) > rank(b) : suit(a) === suit(trump));
const open = (d: Durak) => d.table.filter((t) => t[1] < 0).length;
const ranks = (d: Durak) => new Set(d.table.flat().filter((c) => c >= 0).map(rank));
const room = (d: Durak) => Math.min(d.max - d.table.length, d.hands[d.def].length - open(d));
/** Cards this player may add to the attack now. */
export const canAdd = (d: Durak, id: string): number[] => { if (id === d.def || !d.hands[id] || room(d) < 1) return []; if (!d.table.length) return id === d.atk ? d.hands[id] : []; const l = ranks(d); return d.hands[id].filter((c) => l.has(rank(c))); };
/** Cards with which the defender may pass the attack on. */
export const canShift = (s: { opts: Record<string, boolean> } & Pick<S, 'players'>, d: Durak): number[] => {
  if (!s.opts.shift || d.taking || !d.table.length || d.table.some((t) => t[1] >= 0)) return [];
  const to = after(s as S, d.def, (p) => !p.out); if (to.id === d.def || (d.hands[to.id]?.length ?? 0) < d.table.length + 1) return [];
  return d.hands[d.def].filter((c) => rank(c) === rank(d.table[0][0]));
};
function bout(s: S, atk: Seat, now: number) {
  const d = s.d; d.atk = atk.id; d.def = after(s, atk.id).id; d.table = []; d.passed = []; d.taking = false; d.bouts++;
  d.max = Math.min(s.opts.five && d.bouts === 1 ? 5 : 6, d.hands[d.def].length); s.phase = 'play'; clock(s, now, undefined, 1500);
}
/** The attack is over: cards go away or to the defender, everybody draws, and the next attack starts. */
function settle(s: S, now: number) {
  const d = s.d, def = s.players.find((p) => p.id === d.def)!, all = d.table.flat().filter((c) => c >= 0), took = d.taking;
  if (took) d.hands[def.id].push(...all); else d.gone += all.length;
  d.last = { n: (d.last?.n ?? 0) + 1, took, p: def.id }; note(s, took ? 'took' : 'beaten', { p: def.id, v: all.length });
  const atk = s.players.find((p) => p.id === d.atk)!, order = [atk]; for (let p = after(s, atk.id); p !== atk; p = after(s, p.id)) if (p !== def) order.push(p); order.push(def);
  for (const p of order) while (d.hands[p.id].length < 6 && d.deck.length) d.hands[p.id].push(d.deck.pop()!);
  const out = alive(s).filter((p) => !d.hands[p.id].length), place = s.players.filter((p) => p.out).length + 1;
  for (const p of out) { p.out = true; p.place = place; note(s, 'free', { p: p.id }); }
  const left = alive(s); d.table = []; d.passed = []; d.taking = false;
  if (left.length <= 1) { if (left[0]) { left[0].place = s.players.length; note(s, 'durak', { p: left[0].id }); } else note(s, 'draw'); return finish(s); }
  bout(s, took || def.out ? after(s, def.id) : def, now);
}
const need = (s: S): Seat[] => {
  const d = s.d; if (s.phase === 'show') return []; // everybody looks at the last card if (!d.table.length) return alive(s).filter((p) => p.id === d.atk);
  if (!d.taking && open(d)) return alive(s).filter((p) => p.id === d.def);
  return alive(s).filter((p) => !d.passed.includes(p.id) && canAdd(d, p.id).length);
};
const next = (s: S, now: number, ms?: number) => { if (s.d.table.length && !need(s).length) { s.phase = 'show'; clock(s, now, 950); } else clock(s, now, ms); };
/** Now only people who hold a card of the right value are waited for, and that is their secret. */
export const addersOnly = (s: Party) => { const d = s.d as Durak | null; return s.status === 'play' && s.phase === 'play' && !!d?.table.length && (d.taking || !open(d)); };
export const durak: Game = {
  start(s: S, now, r) {
    const deck = pack(r), hands: Durak['hands'] = {}; for (const p of s.players) hands[p.id] = deck.splice(-6);
    s.d = { deck, trump: deck[0] ?? hands[s.players.at(-1)!.id][0], hands, table: [], atk: '', def: '', passed: [], taking: false, max: 6, bouts: 0, gone: 0, last: null };
    const low = (p: Seat) => Math.min(99, ...hands[p.id].filter((c) => suit(c) === suit(s.d.trump)).map(rank)); // the lowest trump begins
    bout(s, s.players.reduce((a, b) => (low(b) < low(a) ? b : a)), now);
  },
  move(s: S, p, m, now) {
    const d = s.d, hand = d.hands[p.id]; if (p.out || s.phase !== 'play') fail();
    if (m.t === 'put') {
      const c = own(hand, m.c), ok = canAdd(d, p.id); if (c.some((x) => !ok.includes(x))) fail('card'); if (c.length > room(d) || (!d.table.length && c.some((x) => rank(x) !== rank(c[0])))) fail('card');
      if (c.length === hand.length) d.final = { c: c[c.length - 1], p: p.id }; d.hands[p.id] = without(hand, c); d.table.push(...c.map((x): [number, number] => [x, -1])); return next(s, now, d.taking ? 15000 : undefined);
    }
    if (m.t === 'done') { if (p.id === d.def || !d.table.length || (open(d) && !d.taking)) fail(); if (!d.passed.includes(p.id)) d.passed.push(p.id); return need(s).length ? undefined : settle(s, now); }
    if (p.id !== d.def || d.taking || !open(d)) fail();
    if (m.t === 'take') { d.taking = true; d.passed = []; note(s, 'takes', { p: p.id }); return need(s).length ? clock(s, now, 15000) : settle(s, now); }
    if (m.t === 'beat') {
      const [c] = own(hand, m.c), i = Number.isInteger(m.on) ? m.on : d.table.findIndex((t) => t[1] < 0 && beats(c, t[0], d.trump)), t = d.table[i]; if (!t || t[1] >= 0 || !beats(c, t[0], d.trump)) return fail('card');
      t[1] = c; if (hand.length === 1) d.final = { c, p: p.id }; d.hands[p.id] = without(hand, [c]); d.passed = []; return next(s, now, open(d) ? undefined : 20000);
    }
    if (m.t === 'shift') {
      const [c] = own(hand, m.c); if (!canShift(s, d).includes(c)) fail('card');
      if (hand.length === 1) d.final = { c, p: p.id }; d.hands[p.id] = without(hand, [c]); d.table.push([c, -1]); d.atk = p.id; d.def = after(s, p.id).id; d.max = Math.min(s.opts.five && d.bouts === 1 ? 5 : 6, d.hands[d.def].length); d.passed = []; note(s, 'shifted', { p: p.id, q: d.def }); return clock(s, now);
    }
    fail();
  },
  need,
  time(s: S, now) { if (s.phase === 'show') settle(s, now); },
  idle(s: S, p, r) {
    const d = s.d, tr = suit(d.trump), cost = (c: number) => rank(c) + (suit(c) === tr ? 20 : 0), hand = [...d.hands[p.id]].sort((a, b) => cost(a) - cost(b)), late = d.deck.length < 4;
    if (p.id === d.def) {
      const t = d.table.find((x) => x[1] < 0)!, same = canShift(s, d).filter((c) => suit(c) !== tr)[0]; if (same !== undefined && r() < 0.8) return { t: 'shift', c: same };
      const c = hand.find((x) => beats(x, t[0], d.trump)); return c === undefined || (cost(c) > 24 && !late && suit(t[0]) !== tr && r() < 0.7) ? { t: 'take' } : { t: 'beat', c, on: d.table.indexOf(t) };
    }
    if (!d.table.length) { const a = hand[0], l = hand.filter((c) => rank(c) === rank(a) && (suit(c) !== tr || c === a)).slice(0, Math.max(1, room(d))); return { t: 'put', c: l }; }
    const c = canAdd(d, p.id).sort((a, b) => cost(a) - cost(b))[0]; return c !== undefined && (late || cost(c) < 6) && !(d.taking && cost(c) > 5) ? { t: 'put', c: [c] } : { t: 'done' };
  },
  view(s: S, id) { const d = s.d; return { ...d, deck: d.deck.length, hands: Object.fromEntries(Object.entries(d.hands).map(([k, h]) => [k, k === id ? h : h.map(() => -1)])) }; },
};
