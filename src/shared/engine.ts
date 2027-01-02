import { board, canOwn, houseCost, LAYOUT, MAX_PLAYERS, rentTable, WORLDS, type World } from './boards';
import { showMs, type Move } from './pace';

/** jail: 0 when free, otherwise 1 to 3, the try that comes next. cards: "leave jail free" cards. */
export interface Player { id: string; uid?: number; name: string; bot: boolean; color: number; cash: number; pos: number; out: boolean; jail: number; cards: number; /** Rents that will not have to be paid: a prize of the lucky wheel. */ shield?: number; away: boolean; misses: number; place: number }
export interface Trade { id: number; from: string; to: string; giveCash: number; getCash: number; give: number[]; get: number[]; until: number }
export interface LogItem { n: number; k: string; p?: string; q?: string; s?: number; v?: number }
/** What the lucky wheel gave to p. v: money, s: a square, q: another player. */
export interface Prize { k: string; n: number; p: string; v?: number; s?: number; q?: string }
/** level: 0 to 4 houses, 5 is a hotel. */
export interface Deed { by: string; level: number; mort: boolean }
export type Phase = 'roll' | 'offer' | 'auction' | 'debt' | 'fly' | 'spin' | 'mine' | 'end';
/** What the host can switch on and off. double: an empty street of a full set costs twice the rent. vacation: taxes and fines wait on the holiday square for whoever lands there. auction: a street nobody bought is auctioned. even: houses go up evenly in a set. jail: an owner who is in jail collects no rent. fast: animations take half as long. */
export interface Rules { double: boolean; vacation: boolean; auction: boolean; even: boolean; jail: boolean; fast: boolean }
export const RULES: Rules = { double: true, vacation: false, auction: true, even: true, jail: false, fast: false };
export const asRules = (x: unknown, old: Rules = RULES): Rules => { const r = { ...old }; for (const k of Object.keys(RULES) as (keyof Rules)[]) { const v = (x as Partial<Rules> | null | undefined)?.[k]; if (typeof v === 'boolean') r[k] = v; } return r; };
export interface State {
  code: string; game: string; host: string; world: World; /** Which layout of the boards this game is played on; missing on games from before there were two. */ layout?: number; rules: Rules; open: boolean;
  /** Money waiting on the holiday square. */
  pool: number;
  /** When the host stopped the clock; 0 while the game goes on. */
  paused: number;
  /** When the current move has to be over. */
  clock: number;
  status: 'lobby' | 'play' | 'done'; players: Player[]; next: number; turn: number; turnNo: number; round: number;
  /** People who want to stop now. When everybody still playing agrees, the richest player wins. */
  stop: string[];
  /** Since when nobody has had the game open. */
  quiet?: number;
  phase: Phase; dice: [number, number]; rolled: number; deadline: number; owned: Record<number, Deed>;
  auction: { stop: number; bid: number; by: string | null; ends: number; botAt: number } | null;
  /** What the current player has to pay. to: a player, 'all' for everybody, null for the bank. */
  debt: { n: number; to: string | null; move: number } | null;
  card: { k: string; v: number; p: string; n: number } | null;
  trades: Trade[]; log: LogItem[]; logN: number; doubles: number; again: boolean;
  wonders: number[]; jackpot: number; mine: { pot: number; digs: number } | null; spun: Prize | null;
  /** The last moves of the figures, so that screens can show them one by one. */
  moves: Move[]; moveN: number;
}
export type Action =
  | { t: 'addBot' } | { t: 'kick'; id: string } | { t: 'set'; world?: World; rules?: Partial<Rules>; open?: boolean } | { t: 'start' } | { t: 'figure'; c: number }
  | { t: 'roll' } | { t: 'bail' } | { t: 'card' } | { t: 'buy' } | { t: 'pass' } | { t: 'bid'; n: number } | { t: 'settle' } | { t: 'raise' } | { t: 'giveUp' }
  | { t: 'build'; stop: number } | { t: 'sell'; stop: number } | { t: 'mortgage'; stop: number } | { t: 'redeem'; stop: number } | { t: 'wonder'; g: number }
  | { t: 'fly'; to: number } | { t: 'spin' } | { t: 'dig' } | { t: 'take' } | { t: 'end' } | { t: 'leave' } | { t: 'stop'; on: boolean } | { t: 'pause'; on: boolean }
  | { t: 'trade'; to: string; giveCash: number; getCash: number; give: number[]; get: number[] } | { t: 'accept'; id: number } | { t: 'reject'; id: number };

export type Rng = () => number;
export class RuleError extends Error {}
const fail = (m: string): never => { throw new RuleError(m); };
export const FIGURES = 16;
export const START_CASH = 1500, SALARY = 200, BAIL = 50, HOTEL = 5, TRADE_MS = 45000, JACKPOT = 300, MAX_DIGS = 5;
const BOTS = ['Sarbon', 'Vega', 'Zarina', 'Orion', 'Barlos', 'Lyra', 'Navroʻz', 'Altair', 'Humo', 'Rigel', 'Lola', 'Mira', 'Temur', 'Nova'];

export const newState = (code: string, o: Partial<Pick<State, 'world' | 'rules' | 'open'>>): State => ({
  code, game: '', host: '', world: o.world ?? 'classic', layout: LAYOUT, rules: asRules(o.rules), pool: 0, paused: 0, clock: 0, open: o.open ?? false,
  status: 'lobby', players: [], next: 1, turn: 0, turnNo: 0, round: 1, stop: [], phase: 'roll', dice: [1, 1], rolled: 0, deadline: 0, owned: {}, auction: null, debt: null, card: null,
  trades: [], log: [], logN: 0, doubles: 0, again: false, wonders: [], jackpot: JACKPOT, mine: null, spun: null, moves: [], moveN: 0,
});
const log = (s: State, k: string, x: Omit<LogItem, 'n' | 'k'> = {}) => { s.log.push({ n: ++s.logN, k, ...x }); if (s.log.length > 40) s.log.shift(); };
export const current = (s: State) => s.players[s.turn];
export const alive = (s: State) => s.players.filter((p) => !p.out);
const find = (s: State, id: string) => s.players.find((p) => p.id === id) ?? fail('player');
const auto = (p: Player) => p.bot || p.away;
const sq = (s: State, i: number) => board(s).squares[i];
const setOf = (s: State, i: number) => board(s).groups[sq(s, i)?.group] ?? [];
/** Who has to agree before a game is ended early: people who are still playing. */
export const voters = (s: State) => alive(s).filter((p) => !auto(p));
export const stopsOf = (s: State, id: string) => Object.keys(s.owned).map(Number).filter((i) => s.owned[i].by === id);

// ---- rent, houses and worth ----
/** True when one player owns every street of the colour set. */
export const fullSet = (s: State, id: string, g: number) => { const l = board(s).groups[g]; return !!l?.length && l.every((i) => s.owned[i]?.by === id); };
export const hasWonder = (s: State, id: string, g: number) => s.wonders.includes(g) && fullSet(s, id, g);
const airports = (s: State, id: string) => stopsOf(s, id).filter((i) => sq(s, i).kind === 'air');
export const AIR_RENT = [0, 25, 50, 100, 200, 300, 400];
export const utilRate = (s: State, id: string) => (stopsOf(s, id).filter((i) => ['power', 'water'].includes(sq(s, i).kind)).length > 1 ? 10 : 4);
/** What a visitor pays now. For power and water it depends on the dice. */
export function rentAt(s: State, i: number, level = s.owned[i]?.level ?? 0): number {
  const q = sq(s, i), o = s.owned[i]; if (!o || o.mort) return 0;
  if (q.kind === 'air') return AIR_RENT[airports(s, o.by).length];
  if (q.kind !== 'street') return utilRate(s, o.by) * (s.dice[0] + s.dice[1]);
  const base = rentTable(q.price)[level] * (level === 0 && s.rules.double && fullSet(s, o.by, q.group) ? 2 : 1);
  return base * (hasWonder(s, o.by, q.group) ? 2 : 1);
}
export const costAt = (s: State, i: number) => houseCost(sq(s, i).group);
export const wonderCost = (g: number) => houseCost(g) * 3;
export const mortgageOf = (s: State, i: number) => sq(s, i).price / 2;
export const redeemCost = (s: State, i: number) => Math.ceil(mortgageOf(s, i) * 1.1);
export const canBuild = (s: State, id: string, i: number) => { const o = s.owned[i], l = setOf(s, i); return o?.by === id && sq(s, i).kind === 'street' && o.level < HOTEL && fullSet(s, id, sq(s, i).group) && l.every((j) => !s.owned[j].mort && (!s.rules.even || s.owned[j].level >= o.level)); };
export const canSell = (s: State, id: string, i: number) => { const o = s.owned[i]; return o?.by === id && o.level > 0 && (!s.rules.even || setOf(s, i).every((j) => s.owned[j].level <= o.level)); };
/** Streets with houses anywhere in their set can't be mortgaged or traded. */
const bare = (s: State, i: number) => setOf(s, i).every((j) => !s.owned[j]?.level);
export const canMortgage = (s: State, id: string, i: number) => s.owned[i]?.by === id && !s.owned[i].mort && bare(s, i);
export const canTrade = (s: State, i: number) => bare(s, i);
export const canWonder = (s: State, id: string, g: number) => s.world === 'wonders' && !s.wonders.includes(g) && fullSet(s, id, g) && board(s).groups[g].every((i) => !s.owned[i].mort);
export const stopWorth = (s: State, i: number) => { const o = s.owned[i]; return sq(s, i).price / (o?.mort ? 2 : 1) + (o?.level ?? 0) * (sq(s, i).kind === 'street' ? costAt(s, i) : 0); };
export const worth = (s: State, id: string) => (s.players.find((p) => p.id === id)?.cash ?? 0) + stopsOf(s, id).reduce((a, i) => a + stopWorth(s, i), 0) + s.wonders.filter((g) => fullSet(s, id, g)).reduce((a, g) => a + wonderCost(g), 0);

// ---- lobby ----
export function join(s: State, uid: number, name: string): Player {
  const old = s.players.find((p) => p.uid === uid && !(s.status !== 'lobby' && p.out && p.place === 0));
  if (old) { old.name = name; return old; }
  if (s.status !== 'lobby') return fail('started');
  if (s.players.length >= MAX_PLAYERS[s.world]) {
    const bot = s.players.findLastIndex((p) => p.bot); // a person takes a bot's seat
    if (bot < 0) return fail('full');
    s.players.splice(bot, 1);
  }
  const p = seat(s, name, false); p.uid = uid;
  if (!s.host) s.host = p.id;
  return p;
}
function seat(s: State, name: string, bot: boolean): Player {
  let color = 0; while (s.players.some((p) => p.color === color)) color++;
  const p: Player = { id: 'p' + s.next++, name, bot, color, cash: START_CASH, pos: 0, out: false, jail: 0, cards: 0, away: false, misses: 0, place: 0 };
  s.players.push(p); return p;
}
/** Another round in the same room: the lobby opens again with the people who are still here, and new ones can be invited. */
export function rematch(s: State, host: string, here: (p: Player) => boolean): State {
  const n = newState(s.code, { world: s.world, rules: s.rules, open: s.open }); n.host = host; n.next = s.next;
  for (const p of s.players) if (p.bot || here(p)) { const q = seat(n, p.name, p.bot); n.next = s.next; q.id = p.id; q.color = p.color; if (p.uid) q.uid = p.uid; }
  return n;
}
export function leaveLobby(s: State, id: string) {
  s.players = s.players.filter((p) => p.id !== id);
  if (s.host === id) s.host = s.players.find((p) => !p.bot)?.id ?? '';
}

function start(s: State, now: number, r: Rng) {
  if (s.players.length < 2) fail('few');
  const mix = <T>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  mix(s.players);
  s.status = 'play'; s.game = `${s.code}-${now}`; s.round = 1; s.turn = 0; s.turnNo = 1; s.stop = [];
  log(s, 'start'); fresh(s, now); setPhase(s, 'roll', now);
}

// ---- turns ----
/** One move, from the throw to the end of it, takes up to a minute. Somebody who used it all still gets a moment for a decision that has just come up, and a new minute to find money for a debt. */
export const MOVE_MS = 60000, MOMENT = 10000;
const fresh = (s: State, now: number) => { s.clock = now + MOVE_MS; };
function setPhase(s: State, ph: Phase, now: number) {
  s.phase = ph; if (ph === 'debt') fresh(s, now);
  s.deadline = auto(current(s)) ? now + (ph === 'end' ? 1200 : ph === 'roll' ? 500 : 1500) : Math.max(s.clock, now + MOMENT);
}
/** Moves every clock, for example after a pause. */
export function shift(s: State, ms: number) {
  s.deadline += ms; s.clock += ms; if (s.auction) { s.auction.ends += ms; s.auction.botAt += ms; } for (const t of s.trades) t.until += ms;
}
/** After everything on a square is settled: doubles give another throw, otherwise the turn can end. */
function settled(s: State, now: number) {
  if (s.status !== 'play') return;
  const p = current(s);
  if (p.out) return nextTurn(s, now);
  if (s.again && !p.jail) { s.again = false; fresh(s, now); return setPhase(s, 'roll', now); }
  setPhase(s, 'end', now);
}
function nextTurn(s: State, now: number) {
  if (s.status !== 'play' || finishIfDone(s)) return;
  s.again = false; s.doubles = 0; s.debt = null; s.mine = null;
  for (let guard = 0; guard <= s.players.length; guard++) {
    if (++s.turn >= s.players.length) { s.turn = 0; s.round++; }
    if (!current(s).out) { s.turnNo++; fresh(s, now); return setPhase(s, 'roll', now); }
  }
}
function finishIfDone(s: State) { if (alive(s).length <= 1) { finish(s); return true; } return false; }
function finish(s: State) {
  s.stop = []; s.paused = 0; s.status = 'done'; s.auction = null; s.debt = null; s.mine = null; s.trades = []; s.deadline = 0;
  alive(s).sort((a, b) => worth(s, b.id) - worth(s, a.id)).forEach((p, i) => { p.place = i + 1; });
  log(s, 'win', { p: s.players.find((p) => p.place === 1)?.id });
}

// ---- money ----
/** Takes money from the current player. Without enough cash the game waits while they sell, mortgage or trade. Returns false then. */
function pay(s: State, n: number, to: string | null, now: number, move = 0): boolean {
  const p = current(s);
  if (n <= 0) return true;
  if (p.cash < n) { s.debt = { n, to, move }; log(s, 'debt', { p: p.id, v: n }); setPhase(s, 'debt', now); return false; }
  p.cash -= n; hand(s, p, n, to); return true;
}
function hand(s: State, p: Player, n: number, to: string | null) {
  if (to === 'all') { const l = alive(s).filter((q) => q !== p); l.forEach((q) => { q.cash += Math.floor(n / l.length); }); }
  else if (to) { const q = s.players.find((x) => x.id === to && !x.out); if (q) q.cash += n; }
  else if (s.rules.vacation) s.pool += n;
  else if (s.world === 'wheel') s.jackpot += n; // taxes and fines feed the wheel
}
function sellHouse(s: State, p: Player, i: number) { s.owned[i].level--; p.cash += costAt(s, i) / 2; }
/** Sells houses and mortgages the cheapest streets until the debt can be paid. */
function raise(s: State, p: Player, n: number) {
  for (let guard = 0; p.cash < n && guard < 400; guard++) {
    const mine = stopsOf(s, p.id).sort((a, b) => sq(s, a).price - sq(s, b).price), m = mine.find((i) => canMortgage(s, p.id, i) && !fullSet(s, p.id, sq(s, i).group)) ?? mine.find((i) => canMortgage(s, p.id, i));
    if (m !== undefined) { s.owned[m].mort = true; p.cash += mortgageOf(s, m); log(s, 'mortgage', { p: p.id, s: m }); continue; }
    const h = mine.filter((i) => canSell(s, p.id, i)).sort((a, b) => costAt(s, a) - costAt(s, b))[0];
    if (h === undefined) break;
    sellHouse(s, p, h); log(s, 'sell', { p: p.id, s: h });
  }
}
/** Everything a player could still get in cash without trading. */
export const canRaise = (s: State, id: string) => s.players.find((p) => p.id === id)!.cash + stopsOf(s, id).reduce((a, i) => a + (s.owned[i].mort ? 0 : mortgageOf(s, i)) + (s.owned[i].level ? s.owned[i].level * costAt(s, i) / 2 : 0), 0);
function knockOut(s: State, p: Player, to: string | null = null) {
  const heir = to && to !== 'all' ? s.players.find((q) => q.id === to && !q.out) : undefined;
  p.place = alive(s).length; p.out = true;
  for (const i of stopsOf(s, p.id)) {
    if (!heir) { delete s.owned[i]; continue; }
    heir.cash += s.owned[i].level ? s.owned[i].level * costAt(s, i) / 2 : 0;
    s.owned[i] = { by: heir.id, level: 0, mort: s.owned[i].mort };
  }
  if (heir) { heir.cash += p.cash; heir.cards += p.cards; }
  p.cash = 0; p.cards = 0; p.shield = 0; p.jail = 0;
  s.wonders = s.wonders.filter((g) => board(s).groups[g].every((i) => s.owned[i])); // nobody keeps up a wonder in ruins
  s.trades = s.trades.filter((t) => t.from !== p.id && t.to !== p.id);
  log(s, 'out', { p: p.id });
}

// ---- moving ----
type Card = Move['card'];
function note(s: State, p: Player, from: number, how: Move['how'], n: number, card: Card) { s.moves = [...s.moves, { id: ++s.moveN, p: p.id, from, to: p.pos, how, n, card }].slice(-6); }
function toJail(s: State, p: Player, card: Card = null) { const from = p.pos; p.pos = board(s).jail; note(s, p, from, 'jump', 0, card); p.jail = 1; s.again = false; log(s, 'jailed', { p: p.id }); }
function walk(s: State, p: Player, steps: number, card: Card = null) {
  const n = board(s).squares.length, from = p.pos, to = from + steps;
  if (to >= n) { p.cash += SALARY; log(s, 'salary', { p: p.id, v: SALARY }); }
  p.pos = (to + n) % n; note(s, p, from, 'walk', steps, card);
}
const ahead = (s: State, from: number, ok: (i: number) => boolean) => { const n = board(s).squares.length; for (let k = 1; k <= n; k++) if (ok((from + k) % n)) return k; return 0; };

/** Cards: [name, amount]. The texts are in the app. */
export const CHANCE = [['start', 0], ['jail', 0], ['back', 3], ['gain', 50], ['gain2', 150], ['fine', 15], ['airport', 0], ['repair', 25], ['free', 0], ['each', 25], ['top', 0], ['first', 0]] as const;
export const TREASURE = [['bank', 200], ['inherit', 100], ['sale', 50], ['prize', 10], ['refund', 20], ['doctor', 50], ['school', 100], ['birthday', 10], ['free', 0], ['jail', 0], ['start', 0], ['street', 40]] as const;
/** The twelve places on the lucky wheel, clockwise. */
export const WHEEL = ['jackpot', 'audit', 'street', 'start', 'party', 'house', 'shield', 'jail', 'carpet', 'again', 'storm', 'rob'] as const;
function spin(s: State, now: number, r: Rng) {
  const p = current(s), k = WHEEL[Math.floor(r() * WHEEL.length)], others = alive(s).filter((q) => q !== p), squares = board(s).squares, one = <T>(l: T[]): T | undefined => l[Math.floor(r() * l.length)];
  const dear = (l: number[]) => l.sort((a, b) => costAt(s, b) - costAt(s, a) || b - a)[0], free = (i: number) => squares[i].kind === 'street' && !s.owned[i];
  // a prize that is not possible now has a smaller one in its place, with a 0 after its name
  const say = (x: Omit<Prize, 'k' | 'n' | 'p'> = {}, name: string = k) => { log(s, 'w_' + name, { p: p.id, ...x }); s.spun = { k: name, n: s.logN, p: p.id, ...x }; };
  switch (k) {
    case 'jackpot': say({ v: s.jackpot }); p.cash += s.jackpot; s.jackpot = JACKPOT; break;
    case 'audit': { const v = Math.max(20, Math.round(p.cash / 100) * 10); say({ v }); if (!pay(s, v, null, now)) return; break; }
    case 'street': { const i = one(squares.filter((q) => free(q.i)).map((q) => q.i)); if (i === undefined) { say({ v: 150 }, 'street0'); p.cash += 150; } else { say({ s: i }); s.owned[i] = { by: p.id, level: 0, mort: false }; } break; }
    case 'start': say(); walk(s, p, squares.length - p.pos); break;
    case 'party': { const v = 25 * others.length; say({ v }); if (!pay(s, v, 'all', now)) return; break; }
    case 'house': { const i = dear(stopsOf(s, p.id).filter((x) => canBuild(s, p.id, x))); if (i === undefined) { say({ v: 100 }, 'house0'); p.cash += 100; } else { say({ s: i }); s.owned[i].level++; } break; }
    case 'shield': say(); p.shield = (p.shield ?? 0) + 1; break;
    case 'jail': say(); toJail(s, p); break;
    case 'carpet': { const n = ahead(s, p.pos, free); say({}, n ? k : 'carpet0'); walk(s, p, n || squares.length - p.pos); return n ? land(s, now, r, 1) : settled(s, now); }
    case 'again': say({ v: 100 }); p.cash += 100; return setPhase(s, 'spin', now);
    case 'storm': { const i = dear(stopsOf(s, p.id).filter((x) => canSell(s, p.id, x))); if (i === undefined) { say({ v: 50 }, 'storm0'); if (!pay(s, 50, null, now)) return; } else { say({ s: i }); s.owned[i].level--; } break; }
    case 'rob': { const q = others.sort((a, b) => b.cash - a.cash)[0], v = Math.min(150, q.cash); say({ v, q: q.id }); q.cash -= v; p.cash += v; break; }
  }
  settled(s, now);
}

function draw(s: State, kind: 'chance' | 'treasure', now: number, r: Rng, depth: number) {
  const p = current(s), deck = kind === 'chance' ? CHANCE : TREASURE, [k, v] = deck[Math.floor(r() * deck.length)], others = alive(s).filter((q) => q !== p), n = board(s).squares.length;
  const built = (house: number) => stopsOf(s, p.id).reduce((a, i) => a + (s.owned[i].level === HOTEL ? house * 4 : s.owned[i].level * house), 0);
  const sum = k === 'repair' || k === 'street' ? built(v) : v;
  log(s, 'c_' + k, { p: p.id, v: sum }); s.card = { k, v: sum, p: p.id, n: s.logN };
  const go = (steps: number) => { walk(s, p, steps, { k, v: sum }); return land(s, now, r, depth + 1); };
  switch (k) {
    case 'start': return go(n - p.pos);
    case 'jail': toJail(s, p, { k, v: 0 }); return settled(s, now);
    case 'back': p.pos = (p.pos - v + n) % n; note(s, p, (p.pos + v) % n, 'back', v, { k, v }); return land(s, now, r, depth + 1);
    case 'airport': return go(ahead(s, p.pos, (i) => sq(s, i).kind === 'air'));
    case 'top': return go(ahead(s, p.pos, (i) => i === board(s).groups.at(-1)!.at(-1)));
    case 'first': return go(ahead(s, p.pos, (i) => i === board(s).groups[3][0]));
    case 'free': p.cards++; break;
    case 'gain': case 'gain2': case 'bank': case 'inherit': case 'sale': case 'prize': case 'refund': p.cash += v; break;
    case 'birthday': for (const q of others) { const x = Math.min(v, q.cash); q.cash -= x; p.cash += x; } break;
    case 'each': if (!pay(s, v * others.length, 'all', now)) return; break;
    default: if (!pay(s, sum, null, now)) return;
  }
  settled(s, now);
}
function land(s: State, now: number, r: Rng, depth = 0): void {
  const p = current(s), q = sq(s, p.pos);
  log(s, 'land', { p: p.id, s: q.i });
  if (q.kind === 'gojail') { toJail(s, p); return settled(s, now); }
  if ((q.kind === 'chance' || q.kind === 'treasure') && depth < 3) return draw(s, q.kind, now, r, depth);
  if (q.kind === 'spin') return setPhase(s, 'spin', now);
  if (q.kind === 'mine') { s.mine = { pot: 40, digs: 0 }; return setPhase(s, 'mine', now); }
  if (q.kind === 'holiday' && s.pool) { p.cash += s.pool; log(s, 'vacation', { p: p.id, v: s.pool }); s.pool = 0; }
  if (q.kind === 'tax') { const v = taxAt(s, q.i); log(s, 'tax', { p: p.id, v }); if (!pay(s, v, null, now)) return; }
  if (canOwn(q)) {
    const o = s.owned[q.i];
    if (!o) return setPhase(s, 'offer', now);
    if (o.by === p.id) { if (canFly(s)) return setPhase(s, 'fly', now); }
    else if (!o.mort && s.rules.jail && s.players.find((x) => x.id === o.by)?.jail) log(s, 'norent', { p: p.id, q: o.by, s: q.i }); // before the shield, so that is kept
    else if (!o.mort && p.shield) { p.shield--; log(s, 'shielded', { p: p.id, s: q.i }); }
    else if (!o.mort) { const v = rentAt(s, q.i); log(s, 'rent', { p: p.id, q: o.by, s: q.i, v }); if (!pay(s, v, o.by, now)) return; }
  }
  settled(s, now);
}
/** The first tax square costs 200, the one before the last street 100. */
export const taxAt = (s: State, i: number) => (i < board(s).squares.length / 2 ? 200 : 100);
export const canFly = (s: State) => s.world === 'worldwide' && sq(s, current(s).pos).kind === 'air' && airports(s, current(s).id).length > 1;
/** The chance, in percent, that the next dig brings the mine down. */
export const mineRisk = (digs: number) => 20 + digs * 10;

function openAuction(s: State, now: number) {
  s.phase = 'auction'; s.deadline = now + 10000;
  s.auction = { stop: current(s).pos, bid: 0, by: null, ends: s.deadline, botAt: now + 1200 };
  log(s, 'auction', { s: s.auction.stop });
}
function closeAuction(s: State, now: number) {
  const a = s.auction!; s.auction = null; s.clock = Math.max(s.clock, now + MOMENT);
  const w = a.by ? s.players.find((p) => p.id === a.by && !p.out) : undefined;
  if (w) { w.cash -= a.bid; s.owned[a.stop] = { by: w.id, level: 0, mort: false }; log(s, 'won', { p: w.id, s: a.stop, v: a.bid }); } else log(s, 'nobid', { s: a.stop });
  settled(s, now);
}
export const minBid = (s: State) => (s.auction ? (s.auction.by ? s.auction.bid + 10 : Math.round(sq(s, s.auction.stop).price / 20) * 10) : 0);

function checkTrade(s: State, t: Omit<Trade, 'id' | 'until'>) {
  const a = find(s, t.from), b = find(s, t.to), money = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
  if (a === b || a.out || b.out || !money(t.giveCash) || !money(t.getCash)) fail('trade');
  if (!Array.isArray(t.give) || !Array.isArray(t.get) || new Set(t.give).size !== t.give.length || new Set(t.get).size !== t.get.length) fail('trade');
  if (t.give.some((i) => s.owned[i]?.by !== a.id) || t.get.some((i) => s.owned[i]?.by !== b.id)) fail('trade');
  if ([...t.give, ...t.get].some((i) => !canTrade(s, i))) fail('houses');
  if (a.cash < t.giveCash || b.cash < t.getCash) fail('cash');
  if (!t.give.length && !t.get.length) fail('trade');
}

/** Applies one player's action. Throws RuleError when it isn't allowed. The clock then waits while everybody watches the dice and the figures. */
export function act(s: State, id: string, a: Action, now: number, r: Rng): void {
  const { rolled, moveN } = s, spun = s.spun?.n;
  perform(s, id, a, now, r);
  const deciding = voters(s); if (s.status === 'play' && deciding.length && deciding.every((p) => s.stop.includes(p.id))) return finish(s);
  if (s.status === 'play' && !s.auction) { const ms = showMs(s.moves.filter((m) => m.id > moveN), s.rolled !== rolled, !!s.spun && s.spun.n !== spun, s.rules.fast); s.deadline += ms; s.clock += ms; }
}
function perform(s: State, id: string, a: Action, now: number, r: Rng): void {
  const me = find(s, id);
  if (s.status === 'lobby') {
    if (a.t === 'leave') return leaveLobby(s, id);
    if (a.t === 'figure') { // swaps with a computer player who has it
      if (!Number.isInteger(a.c) || a.c < 0 || a.c >= FIGURES) fail('phase');
      const q = s.players.find((p) => p.color === a.c);
      if (q && q !== me) { if (!q.bot) fail('figure'); q.color = me.color; }
      me.color = a.c; return;
    }
    if (s.host !== id) fail('host');
    if (a.t === 'addBot') {
      if (s.players.length >= MAX_PLAYERS[s.world]) fail('full');
      seat(s, BOTS.find((n) => !s.players.some((p) => p.name === n)) ?? 'Bot', true); return;
    }
    if (a.t === 'kick') { if (a.id === id) fail('host'); find(s, a.id); return leaveLobby(s, a.id); }
    if (a.t === 'set') {
      if (a.world && WORLDS.includes(a.world)) { if (s.players.length > MAX_PLAYERS[a.world]) fail('full'); s.world = a.world; }
      if (a.rules) s.rules = asRules(a.rules, s.rules);
      if (typeof a.open === 'boolean') s.open = a.open;
      return;
    }
    if (a.t === 'start') return start(s, now, r);
    fail('phase');
  }
  if (s.status !== 'play') fail('phase');
  if (a.t === 'pause') { // the host can do this even after losing
    if (s.host !== id) fail('host');
    if (a.on === !!s.paused) return;
    if (s.paused) shift(s, now - s.paused);
    s.paused = a.on ? now : 0; log(s, a.on ? 'pause' : 'resume', { p: id }); return;
  }
  if (me.out) fail('phase');
  if (s.paused) { if (a.t !== 'leave' && a.t !== 'stop') fail('paused'); shift(s, now - s.paused); s.paused = now; }
  if (a.t === 'leave') {
    const mine = current(s) === me; knockOut(s, me);
    if (s.host === id) { s.host = (voters(s)[0] ?? alive(s).find((p) => !p.bot))?.id ?? ''; if (!s.host) s.paused = 0; }
    if (s.auction?.by === id) { s.auction.by = null; s.auction.bid = 0; }
    if (!finishIfDone(s) && mine && !s.auction) nextTurn(s, now);
    return;
  }
  if (a.t === 'stop') { const was = s.stop.includes(id); s.stop = s.stop.filter((x) => x !== id); if (a.on) { s.stop.push(id); if (!was) log(s, 'stop', { p: id }); } return; }
  if (a.t === 'bid') {
    if (!s.auction) return fail('phase');
    if (!Number.isSafeInteger(a.n) || a.n < minBid(s) || s.auction.by === id) fail('bid');
    if (a.n > me.cash) fail('cash');
    s.auction.bid = a.n; s.auction.by = id; s.auction.ends = s.deadline = Math.max(s.auction.ends, now + 6000); s.auction.botAt = now + 900; return;
  }
  if (a.t === 'trade') {
    if (s.auction) fail('phase');
    const t = { from: id, to: a.to, giveCash: a.giveCash, getCash: a.getCash, give: a.give, get: a.get };
    checkTrade(s, t); s.trades = s.trades.filter((x) => x.from !== id);
    s.trades.push({ ...t, id: ++s.logN, until: now + TRADE_MS }); log(s, 'offer', { p: id, q: a.to }); return;
  }
  if (a.t === 'accept' || a.t === 'reject') {
    const t = s.trades.find((x) => x.id === a.id) ?? fail('trade');
    if (t.to !== id && !(a.t === 'reject' && t.from === id)) fail('trade');
    if (a.t === 'accept') {
      if (s.auction) fail('phase');
      checkTrade(s, t); const q = find(s, t.from);
      q.cash += t.getCash - t.giveCash; me.cash += t.giveCash - t.getCash;
      for (const i of t.give) s.owned[i].by = id;
      for (const i of t.get) s.owned[i].by = t.from;
      log(s, 'traded', { p: t.from, q: id });
    } else log(s, 'refused', { p: id });
    s.trades = s.trades.filter((x) => x !== t); return;
  }
  if (current(s) !== me) fail('turn');
  const need = (...ph: Phase[]) => { if (!ph.includes(s.phase)) fail('phase'); };
  const spend = (n: number) => { if (me.cash < n) fail('cash'); me.cash -= n; };
  switch (a.t) {
    case 'bail': need('roll'); if (!me.jail) fail('phase'); spend(BAIL); hand(s, me, BAIL, null); me.jail = 0; log(s, 'bail', { p: id, v: BAIL }); return setPhase(s, 'roll', now);
    case 'card': need('roll'); if (!me.jail || !me.cards) fail('phase'); me.cards--; me.jail = 0; log(s, 'usecard', { p: id }); return setPhase(s, 'roll', now);
    case 'roll': {
      need('roll'); s.dice = [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)]; s.rolled++; s.card = null; s.spun = null;
      const same = s.dice[0] === s.dice[1], n = s.dice[0] + s.dice[1]; log(s, 'go', { p: id, v: n });
      if (me.jail) {
        if (same) { me.jail = 0; log(s, 'freed', { p: id }); } // no extra throw for these doubles
        else if (me.jail < 3) { me.jail++; log(s, 'stays', { p: id }); return setPhase(s, 'end', now); }
        else { me.jail = 0; log(s, 'bail', { p: id, v: BAIL }); if (!pay(s, BAIL, null, now, n)) return; }
      } else if (same) {
        if (++s.doubles >= 3) { log(s, 'three', { p: id }); toJail(s, me); return settled(s, now); }
        s.again = true;
      }
      walk(s, me, n); return land(s, now, r);
    }
    case 'buy': { need('offer'); const q = sq(s, me.pos); spend(q.price); s.owned[q.i] = { by: id, level: 0, mort: false }; log(s, 'buy', { p: id, s: q.i, v: q.price }); return settled(s, now); }
    case 'pass': need('offer'); return s.rules.auction ? openAuction(s, now) : settled(s, now);
    case 'raise': need('debt'); raise(s, me, s.debt!.n); return;
    case 'settle': {
      need('debt'); const d = s.debt!; spend(d.n); s.debt = null; hand(s, me, d.n, d.to);
      if (d.move) { walk(s, me, d.move); return land(s, now, r); }
      return settled(s, now);
    }
    case 'giveUp': { need('debt'); const d = s.debt!; s.debt = null; knockOut(s, me, d.to); return nextTurn(s, now); }
    case 'build': need('roll', 'end'); if (!canBuild(s, id, a.stop)) fail('even'); spend(costAt(s, a.stop)); s.owned[a.stop].level++; log(s, s.owned[a.stop].level === HOTEL ? 'hotel' : 'house', { p: id, s: a.stop }); return;
    case 'sell': need('roll', 'end', 'debt', 'offer'); if (!canSell(s, id, a.stop)) fail('even'); sellHouse(s, me, a.stop); log(s, 'sell', { p: id, s: a.stop }); return;
    case 'mortgage': need('roll', 'end', 'debt', 'offer'); if (!canMortgage(s, id, a.stop)) fail('houses'); s.owned[a.stop].mort = true; me.cash += mortgageOf(s, a.stop); log(s, 'mortgage', { p: id, s: a.stop }); return;
    case 'redeem': need('roll', 'end'); if (s.owned[a.stop]?.by !== id || !s.owned[a.stop].mort) fail('phase'); spend(redeemCost(s, a.stop)); s.owned[a.stop].mort = false; log(s, 'redeem', { p: id, s: a.stop }); return;
    case 'wonder': need('roll', 'end'); if (!canWonder(s, id, a.g)) fail('phase'); spend(wonderCost(a.g)); s.wonders.push(a.g); log(s, 'wonder', { p: id, v: a.g }); return;
    case 'fly': {
      need('fly');
      if (a.to !== me.pos) { if (!airports(s, id).includes(a.to)) fail('phase'); const from = me.pos; me.pos = a.to; note(s, me, from, 'jump', 0, null); log(s, 'fly', { p: id, s: a.to }); }
      return settled(s, now);
    }
    case 'spin': need('spin'); return spin(s, now, r);
    case 'dig': {
      need('mine'); const m = s.mine!; if (m.digs >= MAX_DIGS) fail('phase');
      if (r() * 100 < mineRisk(m.digs)) { log(s, 'cave', { p: id, v: m.pot }); s.mine = null; return settled(s, now); }
      m.pot *= 2; m.digs++; log(s, 'dig', { p: id, v: m.pot }); return setPhase(s, 'mine', now);
    }
    case 'take': { need('mine'); const v = s.mine!.pot; me.cash += v; s.mine = null; log(s, 'gold', { p: id, v }); return settled(s, now); }
    case 'end': need('end'); return nextTurn(s, now);
  }
  fail('phase');
}

// ---- computer players ----
/** What a square is worth to somebody: more when it completes a set or blocks another player. */
function value(s: State, id: string, i: number) {
  const q = sq(s, i), base = q.price * (s.owned[i]?.mort ? 0.6 : 1);
  if (q.kind === 'air') return base * (1 + 0.2 * airports(s, id).filter((j) => j !== i).length);
  if (q.kind !== 'street') return base * 0.9;
  const rest = setOf(s, i).filter((j) => j !== i), mine = rest.filter((j) => s.owned[j]?.by === id).length;
  const other = rest.length > 0 && rest.every((j) => s.owned[j] && s.owned[j].by === s.owned[rest[0]]?.by) && s.owned[rest[0]]?.by !== id;
  return base * (mine === rest.length ? 2.1 : mine ? 1.35 : other ? 1.3 : 1);
}
/** Compares what somebody has before and after a trade. */
function gain(s: State, id: string, t: Omit<Trade, 'id' | 'until'>) {
  const get = id === t.to ? t.give : t.get, give = id === t.to ? t.get : t.give, rival = id === t.to ? t.from : t.to;
  const cash = id === t.to ? t.giveCash - t.getCash : t.getCash - t.giveCash;
  const plus = get.reduce((a, i) => a + value(s, id, i), 0), minus = give.reduce((a, i) => a + Math.max(value(s, id, i), value(s, rival, i) * 0.8) * 1.05, 0);
  return cash + plus - minus;
}
/** A computer player looks for a street that would complete one of its sets. */
function propose(s: State, p: Player, now: number, r: Rng) {
  if (s.trades.some((t) => t.from === p.id) || r() > 0.35) return;
  for (const g of board(s).groups) {
    const miss = g.filter((i) => s.owned[i]?.by !== p.id), i = miss[0];
    if (miss.length !== 1 || !s.owned[i] || !bare(s, i) || s.owned[i].mort) continue;
    const q = find(s, s.owned[i].by), spare = stopsOf(s, p.id).filter((x) => !g.includes(x) && bare(s, x) && !s.owned[x].mort && !fullSet(s, p.id, sq(s, x).group)).sort((a, b) => value(s, q.id, b) - value(s, q.id, a))[0];
    const t = { from: p.id, to: q.id, giveCash: 0, getCash: 0, give: spare === undefined ? [] : [spare], get: [i] };
    const fair = Math.ceil(Math.max(0, -gain(s, q.id, t)) / 10) * 10 + 10; t.giveCash = Math.min(fair, Math.max(0, p.cash - 150));
    if (t.giveCash < fair || gain(s, p.id, t) < 0) continue;
    try { act(s, p.id, { t: 'trade', ...t }, now, r); } catch { /* not possible now */ }
    return;
  }
}
function invest(s: State, p: Player, now: number, r: Rng) {
  const keep = 150 + Math.min(350, s.round * 20);
  for (let guard = 0; guard < 12; guard++) {
    const w = board(s).groups.findIndex((_, g) => canWonder(s, p.id, g) && p.cash > wonderCost(g) + keep && board(s).groups[g][0] !== undefined && s.owned[board(s).groups[g][0]].level > 1);
    if (w >= 0) { act(s, p.id, { t: 'wonder', g: w }, now, r); continue; }
    const i = stopsOf(s, p.id).filter((x) => canBuild(s, p.id, x) && p.cash >= costAt(s, x) + keep).sort((a, b) => (s.owned[a].level >= 3 ? 1 : 0) - (s.owned[b].level >= 3 ? 1 : 0) || rentAt(s, b, s.owned[b].level + 1) - rentAt(s, a, s.owned[a].level + 1))[0];
    if (i !== undefined) { act(s, p.id, { t: 'build', stop: i }, now, r); continue; }
    const m = stopsOf(s, p.id).find((x) => s.owned[x].mort && p.cash >= redeemCost(s, x) + keep + 100);
    if (m === undefined) return;
    act(s, p.id, { t: 'redeem', stop: m }, now, r);
  }
}
function autoAct(s: State, now: number, r: Rng) {
  const p = current(s), go = (a: Action) => act(s, p.id, a, now, r);
  switch (s.phase) {
    case 'roll':
      if (p.jail) { const late = !s.rules.jail && alive(s).some((q) => q !== p && stopsOf(s, q.id).some((i) => s.owned[i].level > 1)); if (!late && p.cards) return go({ t: 'card' }); if (!late && p.cash > 300) return go({ t: 'bail' }); }
      return go({ t: 'roll' });
    case 'offer': { const q = sq(s, p.pos); return go(p.cash >= q.price && (p.cash - q.price >= 100 || value(s, p.id, q.i) > q.price * 1.3) ? { t: 'buy' } : { t: 'pass' }); }
    case 'debt': raise(s, p, s.debt!.n); return go(p.cash >= s.debt!.n ? { t: 'settle' } : { t: 'giveUp' });
    case 'fly': { const l = airports(s, p.id), cost = (i: number) => { let n = 0; const size = board(s).squares.length; for (let k = 2; k <= 12; k++) { const j = (i + k) % size, o = s.owned[j]; if (o && o.by !== p.id) n += rentAt(s, j) * (6 - Math.abs(7 - k)); } return n; }; return go({ t: 'fly', to: l.sort((a, b) => cost(a) - cost(b))[0] }); }
    case 'spin': return go({ t: 'spin' });
    case 'mine': return go(s.mine!.digs < 2 + (p.color % 2) ? { t: 'dig' } : { t: 'take' });
    case 'end': if (p.bot) { invest(s, p, now, r); propose(s, p, now, r); } return go({ t: 'end' });
  }
}
/** Moves the clock: time-outs, computer players, auctions and expired trades. */
export function tick(s: State, now: number, r: Rng): void {
  if (s.status !== 'play' || s.paused) return;
  s.trades = s.trades.filter((t) => t.until > now);
  for (const t of [...s.trades]) {
    const q = find(s, t.to);
    if (!auto(q) || s.auction || t.until - TRADE_MS + 2000 > now) continue;
    try { act(s, q.id, { t: q.bot && gain(s, q.id, t) >= 0 ? 'accept' : 'reject', id: t.id }, now, r); } catch { s.trades = s.trades.filter((x) => x !== t); }
  }
  if (s.auction) {
    if (now >= s.auction.ends) return closeAuction(s, now);
    if (now >= s.auction.botAt) {
      const n = minBid(s), a = s.auction; a.botAt = now + 900;
      const keen = alive(s).filter((p) => p.bot && p.id !== a.by && p.cash - 50 >= n && value(s, p.id, a.stop) * (0.75 + 0.05 * (p.color % 6)) >= n);
      if (keen.length) act(s, keen[Math.floor(r() * keen.length)].id, { t: 'bid', n }, now, r);
    }
    return;
  }
  if (now < s.deadline) return;
  const p = current(s);
  if (!auto(p) && ++p.misses >= 3) { p.away = true; log(s, 'away', { p: p.id }); }
  autoAct(s, now, r);
}
export function nextAlarm(s: State, now: number): number | null {
  if (s.status !== 'play' || s.paused) return null;
  const t = [s.auction ? Math.min(s.auction.botAt, s.auction.ends) : s.deadline];
  for (const x of s.trades) t.push(auto(find(s, x.to)) && !s.auction ? Math.max(now + 200, x.until - TRADE_MS + 2000) : x.until);
  return Math.max(now + 50, Math.min(...t));
}
