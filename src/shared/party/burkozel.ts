import { after, clock, fail, finish, note, own, pack, rank, suit, without, type Game, type Party, type Seat } from './core';
export interface Play { p: string; c: number[]; down: boolean }
export interface Burkozel {
  deck: number[]; trump: number; hands: Record<string, number[]>; lead: string; turn: string; trick: Play[]; /** Which of the plays is winning. */ best: number; won: Record<string, number[]>; tricks: Record<string, number>;
  pen: Record<string, number>; deal: number; teams: boolean; /** Who has taken the lead with a combination, and who let it be. */ claim: { p: string; k: number } | null; let: string[]; score: { side: string; points: number; pen: number }[] | null;
}
type S = Party<Burkozel>;
export const LAST = 12; // penalty points that lose the game
const FORCE = [0, 1, 2, 3, 7, 4, 5, 6, 8]; // the ten stands above the king
export const force = (c: number) => FORCE[rank(c)];
export const points = (c: number) => [0, 0, 0, 0, 10, 2, 3, 4, 11][rank(c)];
export const sum = (l: number[]) => l.reduce((a, c) => a + points(c), 0);
export const sideOf = (s: Pick<S, 'players'>, d: Pick<Burkozel, 'teams'>, id: string) => (d.teams ? String(s.players.findIndex((p) => p.id === id) % 2) : id);
const over = (a: number, b: number, tr: number) => (suit(a) === suit(b) ? force(a) > force(b) : suit(a) === suit(tr));
/** Can every one of these cards be beaten, each by another card? */
export function beatsAll(mine: number[], theirs: number[], tr: number): boolean {
  if (!theirs.length) return true; const [t, ...rest] = theirs; return mine.some((c) => over(c, t, tr) && beatsAll(without(mine, [c]), rest, tr));
}
/** 4 bura: four trumps. 3 four ends: all aces or all tens. 2 molodka: four of one suit. 1 Moscow: three aces with the trump ace. 0 nothing. */
export function combo(l: number[], tr: number): number {
  if (l.length === 4) { if (l.every((c) => suit(c) === suit(l[0]))) return suit(l[0]) === suit(tr) ? 4 : 2; if (l.every((c) => rank(c) === rank(l[0])) && [4, 8].includes(rank(l[0]))) return 3; }
  const aces = l.filter((c) => rank(c) === 8); return aces.length >= 3 && aces.some((c) => suit(c) === suit(tr)) ? 1 : 0;
}
export const comboCards = (l: number[], k: number) => (k === 1 ? l.filter((c) => rank(c) === 8).slice(0, 4) : l);
export const canLead = (c: number[], tr: number) => c.every((x) => suit(x) === suit(c[0])) || (combo(c, tr) > 0 && (c.length === 4 || c.every((x) => rank(x) === 8)));
function deal(s: S, now: number, r: () => number) {
  const d = s.d, deck = pack(r); d.deck = deck; d.hands = {}; for (const p of s.players) d.hands[p.id] = deck.splice(-4);
  d.trump = deck[0]; d.won = {}; d.tricks = {}; for (const p of s.players) { const k = sideOf(s, d, p.id); d.won[k] = []; d.tricks[k] = 0; } d.score = null; d.deal++; note(s, 'deal', { v: d.deal }); trick(s, now);
}
const rivals = (s: S) => { const d = s.d, top = d.claim ? d.claim.k : 0; return s.players.filter((p) => p.id !== d.lead && !d.let.includes(p.id) && combo(d.hands[p.id], d.trump) > Math.max(top, 0)); };
/** A new trick. Whoever holds a combination may take the lead before the first card. */
function trick(s: S, now: number) { const d = s.d; d.trick = []; d.best = 0; d.turn = d.lead; d.claim = null; d.let = []; s.phase = rivals(s).length ? 'claim' : 'play'; clock(s, now, s.phase === 'claim' ? 15000 : undefined, 1300); }
function collect(s: S, now: number) {
  const d = s.d, w = d.trick[d.best].p, k = sideOf(s, d, w); d.won[k].push(...d.trick.flatMap((t) => t.c)); d.tricks[k]++; d.lead = w;
  const size = Math.max(...Object.values(d.hands).map((h) => h.length)); let p = s.players.find((x) => x.id === w)!;
  if (d.deck.length) for (let n = (4 - size) * s.players.length; n > 0 && d.deck.length; n--) { d.hands[p.id].push(d.deck.pop()!); p = after(s, p.id); }
  if (Object.values(d.hands).some((h) => h.length)) return trick(s, now);
  const sides = Object.keys(d.won), pts = sides.map((x) => sum(d.won[x])), top = Math.max(...pts), tie = pts.filter((x) => x === top).length > 1, pass = sides.length === 2 ? 31 : 21;
  d.score = sides.map((side, i) => ({ side, points: pts[i], pen: pts[i] === top ? (tie ? 2 : 0) : !d.tricks[side] ? 6 : pts[i] < pass ? 4 : 2 }));
  for (const x of d.score) d.pen[x.side] += x.pen; d.trick = []; s.phase = 'score'; clock(s, now, 9000);
}
function play(s: S, p: Seat, c: number[], down: boolean, now: number) {
  const d = s.d; d.hands[p.id] = without(d.hands[p.id], c); d.trick.push({ p: p.id, c, down }); if (!down) d.best = d.trick.length - 1;
  if (d.trick.length === s.players.length) { s.phase = 'show'; note(s, 'trick', { p: d.trick[d.best].p }); return clock(s, now, 1900); }
  d.turn = after(s, p.id).id; clock(s, now);
}
export const burkozel: Game = {
  start(s: S, now, r) {
    const teams = s.players.length === 4 && s.opts.pairs; s.d = { deck: [], trump: 0, hands: {}, lead: s.players[Math.floor(r() * s.players.length)].id, turn: '', trick: [], best: 0, won: {}, tricks: {}, pen: {}, deal: 0, teams, claim: null, let: [], score: null };
    for (const p of s.players) s.d.pen[sideOf(s, s.d, p.id)] = 0; deal(s, now, r);
  },
  move(s: S, p, m, now) {
    const d = s.d, hand = d.hands[p.id];
    if (s.phase === 'claim') {
      if (!rivals(s).includes(p)) fail(); if (m.t === 'claim') { const k = combo(hand, d.trump); d.claim = { p: p.id, k }; note(s, 'combo', { p: p.id, v: k }); } else if (m.t === 'let') d.let.push(p.id); else fail();
      if (rivals(s).filter((x) => x.id !== d.claim?.p).length) return clock(s, now, 15000); if (d.claim) d.lead = d.turn = d.claim.p; s.phase = 'play'; return clock(s, now);
    }
    if (s.phase !== 'play' || d.turn !== p.id) fail('turn'); const c = own(hand, m.c);
    if (!d.trick.length) { if (m.t !== 'put' || !canLead(c, d.trump)) fail('card'); return play(s, p, c, false, now); }
    if (c.length !== d.trick[0].c.length) fail('card'); if (m.t === 'down') return play(s, p, c, true, now);
    if (m.t !== 'put' || !beatsAll(c, d.trick[d.best].c, d.trump)) fail('card'); play(s, p, c, false, now);
  },
  need(s: S) { if (s.phase === 'claim') return rivals(s).filter((p) => p.id !== s.d.claim?.p); return s.phase === 'play' ? s.players.filter((p) => p.id === s.d.turn) : []; },
  time(s: S, now, r) {
    if (s.phase === 'claim') { s.phase = 'play'; return clock(s, now); } if (s.phase === 'show') return collect(s, now); if (s.phase !== 'score') return;
    const d = s.d, l = Object.entries(d.pen), low = Math.min(...l.map((x) => x[1])); // two sides can't lose together: one more deal
    if (l.some((x) => x[1] >= LAST) && l.filter((x) => x[1] === low).length < l.length) { for (const p of s.players) p.place = 1 + l.filter((x) => x[1] < d.pen[sideOf(s, d, p.id)]).length; return finish(s); }
    deal(s, now, r);
  },
  idle(s: S, p, r) {
    const d = s.d, hand = [...d.hands[p.id]], tr = d.trump; if (s.phase === 'claim') return { t: 'claim' };
    const cost = (c: number) => points(c) * 2 + force(c) + (suit(c) === suit(tr) ? 14 : 0), cheap = [...hand].sort((a, b) => cost(a) - cost(b));
    if (!d.trick.length) {
      const k = combo(hand, tr); if (k) return { t: 'put', c: comboCards(hand, k) };
      const groups = [0, 1, 2, 3].map((x) => hand.filter((c) => suit(c) === x)).filter((g) => g.length > 1 && suit(g[0]) !== suit(tr)).sort((a, b) => b.length - a.length);
      return { t: 'put', c: groups[0] && r() < 0.75 ? groups[0] : [hand.find((c) => rank(c) === 8 && suit(c) !== suit(tr)) ?? cheap[0]] };
    }
    const n = d.trick[0].c.length, top = d.trick[d.best], mate = sideOf(s, d, top.p) === sideOf(s, d, p.id), sets: number[][] = []; const go = (i: number, l: number[]) => { if (l.length === n) { sets.push(l); return; } for (let k = i; k < hand.length; k++) go(k + 1, [...l, hand[k]]); }; go(0, []);
    const total = (l: number[]) => l.reduce((a, c) => a + cost(c), 0), win = sets.filter((l) => beatsAll(l, top.c, tr)).sort((a, b) => total(a) - total(b))[0], stake = sum(d.trick.flatMap((t) => t.c));
    if (win && !mate && (stake >= 4 || total(win) < 22 || d.deck.length < 5)) return { t: 'put', c: win };
    return { t: 'down', c: mate && d.trick.length === s.players.length - 1 ? [...hand].sort((a, b) => points(b) - points(a)).slice(0, n) : cheap.slice(0, n) };
  },
  view(s: S, id) {
    const d = s.d, side = sideOf(s, d, id), show = s.phase === 'score' || s.phase === 'done';
    return { ...d, deck: d.deck.length, hands: Object.fromEntries(Object.entries(d.hands).map(([k, h]) => [k, k === id ? h : h.map(() => -1)])), trick: d.trick.map((t) => (t.down && t.p !== id ? { ...t, c: t.c.map(() => -1) } : t)), won: Object.fromEntries(Object.entries(d.won).map(([k, l]) => [k, show || k === side ? sum(l) : -1])) };
  },
};
