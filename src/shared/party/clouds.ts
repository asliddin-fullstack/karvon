import type { Rng } from '../engine';
import { after, clock, fail, finish, MOVE_MS, note, pick, seatOf, shuffle, type Game, type Party, type Seat } from './core';
// Above the Clouds: a game about money. In the city you work and pay bills; when your income covers the bills you rise, and then you go for your dream.
export type Square = 'pay' | 'home' | 'shop' | 'share' | 'bill' | 'news' | 'rest' | 'fam' | 'skill' | 'bank' | 'off' | 'wind' | 'storm' | 'dream' | 'big';
export const DREAMS = ['sail', 'hills', 'orchard', 'stage', 'gallery', 'garden'] as const;
export type Dream = (typeof DREAMS)[number];
/** Both boards have 26 squares; they go round clockwise from the top left corner. */
export const CITY: readonly Square[] = ['pay', 'home', 'bill', 'shop', 'news', 'rest', 'share', 'home', 'fam', 'shop', 'bill', 'share', 'home', 'pay', 'shop', 'skill', 'home', 'bill', 'bank', 'share', 'news', 'shop', 'home', 'off', 'share', 'bill'];
export const SKY: readonly Square[] = ['pay', 'big', 'dream', 'big', 'wind', 'pay', 'big', 'dream', 'storm', 'big', 'dream', 'big', 'wind', 'pay', 'dream', 'big', 'storm', 'big', 'pay', 'big', 'dream', 'wind', 'big', 'dream', 'big', 'storm'];
export const ROUND = CITY.length;
export const dreamAt = (d: Dream) => SKY.map((x, i) => (x === 'dream' ? i : -1)).filter((i) => i >= 0)[DREAMS.indexOf(d)];
export interface Debt { k: 'car' | 'study'; left: number; pay: number }
export interface Job { k: string; salary: number; tax: number; home: number; life: number; cash: number; debts: Debt[] }
const job = (k: string, salary: number, tax: number, home: number, life: number, cash: number, car: number, study: number): Job => ({ k, salary, tax, home, life, cash, debts: [...(car ? [{ k: 'car' as const, left: car, pay: car / 25 }] : []), ...(study ? [{ k: 'study' as const, left: study, pay: study / 40 }] : [])] });
export const JOBS: readonly Job[] = [job('baker', 2600, 380, 560, 560, 1900, 2500, 0), job('driver', 2900, 430, 640, 600, 1800, 4000, 0), job('nurse', 3200, 500, 760, 660, 1700, 3500, 0), job('teacher', 3500, 560, 820, 700, 1800, 0, 6000), job('tailor', 2800, 420, 600, 620, 2100, 2500, 0), job('engineer', 5200, 950, 1100, 950, 2800, 6000, 6000), job('coder', 6100, 1200, 1450, 1200, 2900, 7500, 6000), job('doctor', 7800, 1500, 1500, 1250, 4200, 10000, 20000)];
export interface Offer { k: string; t: 'home' | 'shop'; price: number; down: number; gain: number }
const o = (t: Offer['t']) => (k: string, price: number, down: number, gain: number): Offer => ({ k, t, price, down, gain }), h = o('home'), c = o('shop');
export const OFFERS: readonly Offer[] = [h('room', 9000, 1200, 160), h('attic', 14000, 1800, 230), h('gardener', 26000, 2800, 360), h('cottage', 38000, 4200, 520), h('farm', 52000, 6000, 730), h('villa', 90000, 10000, 1200), h('river', 70000, 7500, 920),
  c('apples', 2000, 900, 130), c('flowers', 4500, 1600, 230), c('pies', 7000, 2400, 340), c('dairy', 18000, 3600, 490), c('boats', 24000, 4800, 630), c('stalls', 45000, 7000, 900), c('wharf', 75000, 11000, 1400)];
export const SHARES = { trains: { usual: 20, all: [5, 10, 15, 20, 30, 40] }, ships: { usual: 10, all: [2, 5, 8, 10, 20, 25] }, mines: { usual: 5, all: [1, 2, 4, 5, 10, 15] }, mail: { usual: 50, all: [40, 45, 50, 55, 60] } } as const;
export type Share = keyof typeof SHARES;
/** What one share of the post office pays each month. */
export const MAIL_PAYS = 1;
const AT: Partial<Record<number, Share>> = { 6: 'trains', 11: 'ships', 19: 'mines', 24: 'mail' };
export interface Big { k: string; cost: number; gain: number }
export const BIGS: readonly Big[] = [{ k: 'hotel', cost: 60000, gain: 11000 }, { k: 'castle', cost: 110000, gain: 20000 }, { k: 'vineyard', cost: 45000, gain: 8000 }, { k: 'port', cost: 90000, gain: 17000 }, { k: 'island', cost: 75000, gain: 13000 }, { k: 'resort', cost: 50000, gain: 9000 }, { k: 'park', cost: 30000, gain: 5000 }];
export const BILLS: readonly [string, number][] = [['coat', 180], ['tooth', 320], ['phone', 450], ['party', 240], ['roof', 600], ['gift', 120], ['trip', 800], ['bike', 380]];
export const NEWS = ['homes', 'shops', 'rents', 'busy', 'double', 'half'] as const;
export interface Own { n: number; k: string; t: Offer['t']; price: number; down: number; gain: number }
export interface Purse {
  job: string; dream: Dream; ready: boolean; cash: number; salary: number; tax: number; home: number; life: number; debts: Debt[]; loan: number; kids: number; own: Own[]; shares: Partial<Record<Share, number>>;
  pos: number; up: boolean; skip: number; /** The next income in the sky is doubled, or does not come. */ wind: -1 | 0 | 1; /** What the sky pays each time. */ sky: number; big: string[]; /** The best thing this player ever bought. */ best?: string; turns: number;
}
/** What has just happened, for everybody to read. */
export interface Say { k: string; p: string; v?: number; o?: string; q?: string }
export interface Clouds {
  p: Record<string, Purse>; turn: string; die: number; /** Where the last walk began, and its number, so that every phone shows it once. */ from: number; walk: number; /** Income received on the way. */ paid: number;
  offers: Offer[]; /** An offer that is being handed to somebody else. */ hand: { to: string; i: number; fee: number } | null; asked: string[]; share: { k: Share; price: number } | null; buyers: { t: Offer['t']; rate: number } | null; done: string[]; big: Big | null; say: Say | null; n: number; winner: string; dreamCost: number; again: boolean;
}
type S = Party<Clouds>;
export const STEP_MS = 230, walkMs = (n: number) => (n ? 760 + n * STEP_MS : 0), RISE_MS = 6000, LOAN = 500, LOAN_PAY = 40;
export const mailPays = (u: Purse) => (u.shares.mail ?? 0) * MAIL_PAYS, gainOf = (u: Purse) => u.own.reduce((a, x) => a + x.gain, 0) + mailPays(u);
export const kidCost = (u: Purse) => Math.round((u.life * 0.28) / 10) * 10;
export const billsOf = (u: Purse) => u.tax + u.home + u.life + u.debts.reduce((a, x) => a + x.pay, 0) + u.kids * kidCost(u) + (u.loan / LOAN) * LOAN_PAY;
export const monthly = (u: Purse) => u.salary + gainOf(u) - billsOf(u), free = (u: Purse) => !u.up && gainOf(u) >= billsOf(u), skillCost = (u: Purse) => Math.round((u.salary * 0.45) / 50) * 50;
export const skillGain = (u: Purse) => Math.round((u.salary * 0.12) / 10) * 10, maxLoan = (u: Purse) => u.salary * 4;
const cur = (s: S) => seatOf(s, s.d.turn), purse = (s: S) => s.d.p[s.d.turn], say = (s: S, k: string, x: Omit<Say, 'k' | 'p'> = {}) => { s.d.say = { k, p: s.d.turn, ...x }; };
/** Pays a bill. Whoever has too little money borrows; if the bank gives no more, something is sold; if nothing is left, half of the loan is forgotten. */
export function pay(u: Purse, n: number): 'ok' | 'loan' | 'sold' | 'fresh' {
  u.cash -= n; let r: ReturnType<typeof pay> = 'ok';
  while (u.cash < 0) {
    const lack = Math.ceil(-u.cash / LOAN) * LOAN; if (u.up) { u.cash = 0; break; }
    if (u.loan + lack <= maxLoan(u)) { u.loan += lack; u.cash += lack; if (r === 'ok') r = 'loan'; continue; }
    const x = [...u.own].sort((a, b) => b.down - a.down)[0]; if (x) { u.own = u.own.filter((y) => y !== x); u.cash += x.down; r = 'sold'; continue; }
    u.cash = 0; u.loan = Math.floor(u.loan / 2 / LOAN) * LOAN; u.skip = 1; r = 'fresh';
  }
  return r;
}
/** Everybody may look for a moment at what has happened. */
function show(s: S, now: number, walk = 0, ms = 2500) { s.phase = 'show'; clock(s, now, walk + ms); }
function begin(s: S, now: number, id: string) {
  const d = s.d; d.turn = id; d.offers = []; d.hand = null; d.asked = []; d.share = null; d.buyers = null; d.done = []; d.big = null; d.again = false; const u = d.p[id];
  if (free(u)) return rise(s, now); if (u.skip) { u.skip--; say(s, 'skips'); return show(s, now, 0, 1900); }
  s.phase = 'roll'; u.turns++; clock(s, now);
}
function rise(s: S, now: number) { const d = s.d, u = purse(s); u.sky = Math.max(20000, Math.round((gainOf(u) * 9) / 1000) * 1000); u.cash += u.sky * 2; u.up = true; u.pos = 0; u.skip = 0; s.phase = 'rise'; say(s, 'rise', { v: u.sky }); d.from = 0; note(s, 'rise', { p: d.turn }); clock(s, now, RISE_MS); d.again = true; }
function next(s: S, now: number) { const d = s.d; if (free(purse(s))) return rise(s, now); if (d.again) return begin(s, now, d.turn); begin(s, now, after(s, d.turn).id); }
function win(s: S) {
  const d = s.d; d.winner = d.turn; const far = (p: Seat) => { const u = d.p[p.id]; return p.id === d.winner ? 1e12 : u.up ? 1e9 + u.cash + u.sky : gainOf(u) / billsOf(u); };
  [...s.players].sort((a, b) => far(b) - far(a)).forEach((p, i) => { p.place = i + 1; }); finish(s);
}
function payday(s: S, u: Purse) { const d = s.d; if (!u.up) { const m = monthly(u); if (m >= 0) u.cash += m; else pay(u, -m); d.paid += m; return; } const m = u.wind > 0 ? u.sky * 2 : u.wind < 0 ? 0 : u.sky; u.wind = 0; u.cash += m; d.paid += m; }
function land(s: S, now: number, r: Rng) {
  const d = s.d, u = purse(s), walk = walkMs(d.die), t = (u.up ? SKY : CITY)[u.pos], ask = (phase: string) => { s.phase = phase; clock(s, now, MOVE_MS + walk, walk + 1700); };
  if (t === 'pay') say(s, 'pay', { v: d.paid });
  else if (t === 'home' || t === 'shop') { const rich = u.cash + u.salary, l = shuffle(OFFERS.filter((x) => x.t === t), r), fits = l.filter((x) => x.down <= rich), a = fits[0] ?? l.sort((x, y) => x.down - y.down)[0], b = l.find((x) => x !== a)!; d.offers = [a, b].sort((x, y) => x.down - y.down); return ask('deal'); }
  else if (t === 'share') { const k = AT[u.pos]!; d.share = { k, price: pick(SHARES[k].all, r) }; d.done = []; return ask('share'); }
  else if (t === 'bill') { const [k, v] = pick(BILLS, r), n = v + u.kids * 60; say(s, 'bill', { o: k, v: n, q: pay(u, n) }); }
  else if (t === 'news') return news(s, now, walk, r);
  else if (t === 'rest') { say(s, 'rest'); d.again = true; }
  else if (t === 'fam') { if (u.kids < 3) { u.kids++; say(s, 'child', { v: kidCost(u) }); } else { u.cash += 200; say(s, 'visit', { v: 200 }); } }
  else if (t === 'skill') { return ask('skill'); }
  else if (t === 'bank') { const v = Math.min(600, Math.max(50, Math.round(u.cash / 100) * 10)); u.cash += v; say(s, 'bank', { v }); }
  else if (t === 'off') { const v = Math.round(billsOf(u) / 20) * 10; u.skip = 1; say(s, 'off', { v, q: pay(u, v) }); }
  else if (t === 'wind') { u.wind = 1; say(s, 'wind'); }
  else if (t === 'storm') { if (s.opts.storm) { u.wind = -1; say(s, 'storm'); } else say(s, 'calm'); }
  else if (t === 'dream') { u.cash += 5000; say(s, 'dream', { v: 5000, o: DREAMS.find((x) => dreamAt(x) === u.pos) }); }
  else if (t === 'big') { const l = BIGS.filter((x) => !u.big.includes(x.k)); if (l.length) { d.big = pick(l, r); return ask('sky'); } u.cash += 10000; say(s, 'visit', { v: 10000 }); }
  show(s, now, walk);
}
function news(s: S, now: number, walk: number, r: Rng) {
  const d = s.d, k = pick(NEWS, r), all = Object.values(d.p).filter((u) => !u.up);
  if (k === 'homes' || k === 'shops') { d.buyers = { t: k === 'homes' ? 'home' : 'shop', rate: pick([1.1, 1.2, 1.3, 1.5], r) }; say(s, k, { v: Math.round(d.buyers.rate * 100) }); d.done = s.players.filter((p) => d.p[p.id].up || !d.p[p.id].own.some((x) => x.t === d.buyers!.t)).map((p) => p.id); if (d.done.length < s.players.length) { s.phase = 'buyers'; return clock(s, now, 40000 + walk, walk + 1700); } }
  else if (k === 'rents' || k === 'busy') { const t = k === 'rents' ? 'home' : 'shop', v = k === 'rents' ? 30 : 40; for (const u of all) for (const x of u.own) if (x.t === t) x.gain += v; say(s, k, { v }); }
  else { const x = pick(['trains', 'ships', 'mines'] as const, r); for (const u of all) if (u.shares[x]) u.shares[x] = k === 'double' ? u.shares[x]! * 2 : Math.ceil(u.shares[x]! / 2); say(s, k, { o: x }); }
  show(s, now, walk, 3200);
}
function take(s: S, id: string, x: Offer) { const u = s.d.p[id]; u.cash -= x.down; u.own.push({ n: ++s.d.n, k: x.k, t: x.t, price: x.price, down: x.down, gain: x.gain }); if (!u.best || x.gain > (OFFERS.find((q) => q.k === u.best)?.gain ?? 0)) u.best = x.k; note(s, 'bought', { p: id, v: x.k }); }
/** Buys with money from the bank when the player asks for it: both happen, or neither. */
function afford(u: Purse, cost: number, loan: unknown) { const n = loan === undefined ? 0 : int(loan, 0, maxLoan(u) - u.loan); if (n % LOAN || cost > u.cash + n) fail('cash'); u.loan += n; u.cash += n; }
const int = (x: unknown, lo: number, hi: number) => { const n = Number(x); if (!Number.isInteger(n) || n < lo || n > hi) fail('cash'); return n; };
export const clouds: Game = {
  start(s: S, now, r) {
    const l = shuffle([...JOBS], r), dreams = shuffle([...DREAMS], r); shuffle(s.players, r);
    s.d = { p: Object.fromEntries(s.players.map((p, i) => { const { k, ...j } = l[i]; return [p.id, { ...structuredClone(j), job: k, dream: dreams[i % dreams.length], ready: false, cash: j.cash * (s.opts.quick ? 3 : 1), loan: 0, kids: 0, own: [], shares: {}, pos: 0, up: false, skip: 0, wind: 0, sky: 0, big: [], turns: 0 } satisfies Purse]; })), turn: s.players[0].id, die: 0, from: 0, walk: 0, paid: 0, offers: [], hand: null, asked: [], share: null, buyers: null, done: [], big: null, say: null, n: 0, winner: '', dreamCost: s.opts.quick ? 100000 : 160000, again: false };
    s.phase = 'jobs'; clock(s, now, 45000, 1500);
  },
  move(s: S, p, m, now, r) {
    const d = s.d, u = d.p[p.id], mine = d.turn === p.id;
    if (s.phase === 'jobs') { if (u.ready) fail(); if (m.t === 'dream' && DREAMS.includes(m.k)) { u.dream = m.k; return; } if (m.t !== 'ok') fail(); u.ready = true; if (s.players.every((x) => d.p[x.id].ready)) begin(s, now, s.players[0].id); return; }
    const acts = mine ? ['roll', 'deal', 'share', 'skill'].includes(s.phase) : s.phase === 'hand' && d.hand?.to === p.id;
    if (m.t === 'borrow') { if (!acts || u.up) fail(); const n = int(m.n, LOAN, maxLoan(u) - u.loan); if (n % LOAN) fail('cash'); u.loan += n; u.cash += n; return; }
    if (m.t === 'repay') { if (!acts || u.up) fail(); if (m.k === 'loan') { const n = int(m.n, LOAN, Math.min(u.loan, u.cash)); if (n % LOAN) fail('cash'); u.loan -= n; u.cash -= n; return; } const x = u.debts.find((q) => q.k === m.k) ?? fail(); if (x.left > u.cash) fail('cash'); u.cash -= x.left; u.debts = u.debts.filter((q) => q !== x); return; }
    if (s.phase === 'roll' && mine && m.t === 'roll') {
      const to = u.up ? dreamAt(u.dream) : -1; d.die = 1 + Math.floor(r() * 6); d.from = u.pos; d.walk++; d.paid = 0; d.say = null;
      for (let i = 0; i < d.die; i++) { u.pos = (u.pos + 1) % ROUND; if ((u.up ? SKY : CITY)[u.pos] === 'pay') payday(s, u); if (u.pos === to && u.cash >= d.dreamCost) { d.die = i + 1; u.cash -= d.dreamCost; say(s, 'won', { o: u.dream }); s.phase = 'won'; clock(s, now, walkMs(d.die) + 5200); return; } } // you stop at your dream as soon as you can pay for it
      return land(s, now, r);
    }
    if (s.phase === 'deal' && mine) {
      if (m.t === 'pass') { say(s, 'pass'); return show(s, now, 0, 1100); } const i = int(m.at, 0, d.offers.length - 1), x = d.offers[i];
      if (m.t === 'buy') { afford(u, x.down, m.loan); take(s, p.id, x); say(s, 'bought', { o: x.k, v: x.gain }); return show(s, now); }
      if (m.t === 'hand' && s.opts.hand) { const q = seatOf(s, m.id); if (q === p || d.p[q.id].up || d.asked.includes(q.id)) fail('player'); d.hand = { to: q.id, i, fee: int(m.fee, 0, 20000) }; d.asked.push(q.id); s.phase = 'hand'; return clock(s, now, 30000, 1900); }
    }
    if (s.phase === 'hand' && d.hand?.to === p.id) {
      const { i, fee } = d.hand, x = d.offers[i], from = d.p[d.turn];
      if (m.t === 'yes') { afford(u, x.down + fee, m.loan); u.cash -= fee; from.cash += fee; take(s, p.id, x); say(s, 'handed', { o: x.k, v: fee, q: p.id }); return show(s, now); }
      if (m.t === 'no') { d.hand = null; s.phase = 'deal'; return clock(s, now); }
    }
    if (s.phase === 'share' && m.t === 'shares' && !d.done.includes(p.id) && d.share) {
      const { k, price } = d.share, n = int(m.n, -(u.shares[k] ?? 0), mine && !u.up ? Math.floor(u.cash / price) : 0); u.shares[k] = (u.shares[k] ?? 0) + n; u.cash -= n * price; d.done.push(p.id); if (n) note(s, n > 0 ? 'sharesIn' : 'sharesOut', { p: p.id, v: Math.abs(n) }); if (mine) say(s, n > 0 ? 'sharesIn' : n < 0 ? 'sharesOut' : 'pass', { o: k, v: Math.abs(n) });
      if (!clouds.need(s).length) show(s, now, 0, 1600); return;
    }
    if (s.phase === 'buyers' && !d.done.includes(p.id) && d.buyers) {
      if (m.t === 'keep') d.done.push(p.id); else if (m.t === 'sell') { const x = u.own.find((q) => q.n === m.n && q.t === d.buyers!.t) ?? fail(); u.own = u.own.filter((q) => q !== x); u.cash += soldFor(x, d.buyers.rate); note(s, 'sold', { p: p.id, v: x.k }); if (!u.own.some((q) => q.t === d.buyers!.t)) d.done.push(p.id); } else fail();
      if (!clouds.need(s).length) show(s, now, 0, 1100); return;
    }
    if (s.phase === 'skill' && mine) { if (m.t === 'pass') { say(s, 'pass'); return show(s, now, 0, 1100); } if (m.t === 'buy') { const v = skillCost(u), g = skillGain(u); if (v > u.cash) fail('cash'); u.cash -= v; u.salary += g; say(s, 'skill', { v: g }); return show(s, now); } }
    if (s.phase === 'sky' && mine && d.big) { if (m.t === 'pass') { say(s, 'pass'); return show(s, now, 0, 1100); } if (m.t === 'buy') { if (d.big.cost > u.cash) fail('cash'); u.cash -= d.big.cost; u.sky += d.big.gain; u.big.push(d.big.k); say(s, 'big', { o: d.big.k, v: d.big.gain }); return show(s, now); } }
    fail();
  },
  need(s: S) {
    const d = s.d; if (s.phase === 'jobs') return s.players.filter((p) => !d.p[p.id].ready); if (['roll', 'deal', 'skill', 'sky'].includes(s.phase)) return [cur(s)]; if (s.phase === 'hand') return [seatOf(s, d.hand!.to)];
    if (s.phase === 'share') return s.players.filter((p) => !d.done.includes(p.id) && (p.id === d.turn || (!d.p[p.id].up && (d.p[p.id].shares[d.share!.k] ?? 0) > 0))); return s.phase === 'buyers' ? s.players.filter((p) => !d.done.includes(p.id)) : [];
  },
  time(s: S, now) { if (s.phase === 'won') return win(s); if (s.phase === 'show' || s.phase === 'rise') next(s, now); },
  idle(s: S, p, r) {
    const d = s.d, u = d.p[p.id], plays = p.bot || !!p.quit; // somebody who only fell asleep spends no money
    if (s.phase === 'jobs') return { t: 'ok' };
    if (s.phase === 'roll') { if (plays && !u.up) { const x = [...u.debts].sort((a, b) => a.left - b.left)[0]; if (u.loan && u.cash > u.loan + 2500) return { t: 'repay', k: 'loan', n: u.loan }; if (x && u.cash > x.left * 1.3 + 3500) return { t: 'repay', k: x.k }; } return { t: 'roll' }; }
    if (s.phase === 'deal') {
      if (!plays) return { t: 'pass' }; const l = d.offers.map((x, i) => ({ i, x, lack: Math.ceil(Math.max(0, x.down + 200 - u.cash) / LOAN) * LOAN })).filter(({ x, lack }) => !lack || (u.loan + lack <= maxLoan(u) * 0.6 && (lack / LOAN) * LOAN_PAY < x.gain * 0.55)).sort((a, b) => b.x.gain - b.lack * 0.08 - (a.x.gain - a.lack * 0.08));
      if (!l.length) return { t: 'pass' }; return { t: 'buy', at: l[0].i, loan: l[0].lack };
    }
    if (s.phase === 'hand') { const x = d.offers[d.hand!.i]; return plays && x.down + d.hand!.fee <= u.cash - 200 && d.hand!.fee <= x.gain * 4 ? { t: 'yes' } : { t: 'no' }; }
    if (s.phase === 'share') { const { k, price } = d.share!, usual = SHARES[k].usual, has = u.shares[k] ?? 0; if (!plays) return { t: 'shares', n: 0 }; if (has && price > usual && k !== 'mail') return { t: 'shares', n: -has }; return { t: 'shares', n: p.id === d.turn && !u.up && price <= usual * 0.5 ? Math.floor((u.cash * 0.5) / price) : 0 }; }
    if (s.phase === 'buyers') { const x = plays ? u.own.find((q) => q.t === d.buyers!.t && soldFor(q, d.buyers!.rate) > q.down * 2.6 && r() < 0.7) : null; return x ? { t: 'sell', n: x.n } : { t: 'keep' }; }
    if (s.phase === 'skill') return plays && u.cash >= skillCost(u) * 1.6 ? { t: 'buy' } : { t: 'pass' };
    return plays && u.cash >= d.big!.cost && u.cash < d.dreamCost * 0.8 ? { t: 'buy' } : { t: 'pass' };
  },
  view: (s: S) => s.d, // there are no secrets in this game
};
/** What is left for the owner when a buyer pays this share of the price and the bank gets its part back. */
export const soldFor = (x: Own, rate: number) => Math.round((x.price * rate - (x.price - x.down)) / 10) * 10;
