import { describe, expect, it } from 'vitest';
import { board, cell, landOf, placeOf, rentTable, WORLDS } from '../src/shared/boards';
import { act, canBuild, CHANCE, current, fullSet, join, JACKPOT, minBid, newState, nextAlarm, rematch, rentAt, RULES, tick, TREASURE, WHEEL, worth, type State } from '../src/shared/engine';
import { showMs } from '../src/shared/pace';

const rng = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (i: number, n: number) => (i + 0.5) / n;
const lobby = (n: number, o: Partial<State> = {}) => { const s = newState('ABCDEF', o); join(s, 1, 'Ann'); for (let i = 1; i < n; i++) act(s, 'p1', { t: 'addBot' }, 0, rng(1)); return s; };
/** Two people in a game, started, Ann (p1) to move first. */
const duel = (o: Partial<State> = {}) => { const s = newState('ABCDEF', o); join(s, 1, 'Ann'); join(s, 2, 'Bob'); act(s, 'p1', { t: 'start' }, 0, () => 0.99); s.turn = s.players.findIndex((p) => p.id === 'p1'); return s; };
const P = (s: State, id: string) => s.players.find((p) => p.id === id)!;
const give = (s: State, id: string, ...l: number[]) => l.forEach((i) => { s.owned[i] = { by: id, level: 0, mort: false }; });
const roll = (s: State, a: number, b: number, ...more: number[]) => { const l = [(a - 0.5) / 6, (b - 0.5) / 6, ...more]; act(s, current(s).id, { t: 'roll' }, 0, () => l.shift() ?? 0.5); };
const at = (s: State, kind: string) => board(s).squares.find((q) => q.kind === kind)!.i;

describe('boards', () => {
  for (const w of WORLDS) it(`${w} is complete`, () => {
    const b = board(w), n = w === 'worldwide' ? 52 : 44, streets = b.squares.filter((q) => q.kind === 'street');
    expect(b.squares.length).toBe(n); expect(new Set(streets.map((q) => q.place)).size).toBe(streets.length);
    for (const q of b.squares) if (q.place) for (const l of ['en', 'ru', 'uz'] as const) expect(placeOf(q.place, l)).toBeTruthy();
    for (const q of streets) expect(rentTable(q.price)?.length, String(q.price)).toBe(6);
    expect(b.groups.map((g) => g.length)).toEqual([2, ...Array(b.groups.length - 2).fill(3), 2]);
    const c = b.squares.map((q) => cell(b, q.i)); expect(new Set(c.map(([x, y]) => x + ':' + y)).size).toBe(n);
    c.forEach(([x, y], i) => { const [X, Y] = c[(i + 1) % n]; expect(Math.abs(x - X) + Math.abs(y - Y)).toBe(1); if (x % (b.w - 1) === 0 && y % (b.h - 1) === 0) expect(['start', 'jail', 'holiday', 'gojail']).toContain(b.squares[i].kind); });
  });
});

describe('classic rules', () => {
  it('seats 12, or 15 on Mr. Worldwide, and a person replaces a bot', () => {
    const s = lobby(12); expect(() => act(s, 'p1', { t: 'addBot' }, 0, rng(1))).toThrow('full');
    join(s, 2, 'Bob'); expect(s.players.length).toBe(12); expect(s.players.filter((p) => !p.bot).length).toBe(2);
    act(s, 'p1', { t: 'set', world: 'worldwide' }, 0, rng(1)); for (let i = 0; i < 3; i++) act(s, 'p1', { t: 'addBot' }, 0, rng(1));
    expect(s.players.length).toBe(15); expect(() => act(s, 'p1', { t: 'set', world: 'classic' }, 0, rng(1))).toThrow('full');
  });
  it('lets only the host remove bots', () => { const s = lobby(3); join(s, 2, 'Bob'); const bob = s.players.at(-1)!.id; expect(() => act(s, bob, { t: 'kick', id: 'p2' }, 0, rng(1))).toThrow('host'); act(s, 'p1', { t: 'kick', id: 'p2' }, 0, rng(1)); expect(s.players.some((p) => p.id === 'p2')).toBe(false); });
  it('lets players choose a free figure, or take one from a bot', () => {
    const s = lobby(2); join(s, 2, 'Bob'); const bob = s.players.at(-1)!; act(s, bob.id, { t: 'figure', c: 9 }, 0, rng(1)); expect(bob.color).toBe(9);
    act(s, bob.id, { t: 'figure', c: 1 }, 0, rng(1)); expect(bob.color).toBe(1); expect(s.players[1].color).toBe(9);
    expect(() => act(s, bob.id, { t: 'figure', c: 0 }, 0, rng(1))).toThrow('figure'); expect(() => act(s, bob.id, { t: 'figure', c: 16 }, 0, rng(1))).toThrow('phase');
  });
  it('pays 200 for passing START', () => { const s = duel(); P(s, 'p1').pos = 42; roll(s, 1, 2); expect(P(s, 'p1').pos).toBe(1); expect(P(s, 'p1').cash).toBe(1700); expect(s.phase).toBe('offer'); });
  it('sells a street, then charges visitors', () => {
    const s = duel(); roll(s, 1, 2); expect(P(s, 'p1').pos).toBe(3); act(s, 'p1', { t: 'buy' }, 0, rng(1)); expect(P(s, 'p1').cash).toBe(1440);
    act(s, 'p1', { t: 'end' }, 0, rng(1)); roll(s, 1, 2); expect(P(s, 'p2').cash).toBe(1496); expect(P(s, 'p1').cash).toBe(1444);
  });
  it('gives another throw for doubles and jail for three in a row', () => {
    const s = duel(); for (const i of [2, 4]) P(s, 'p1').pos = i; P(s, 'p1').pos = at(s, 'holiday') - 2; roll(s, 1, 1); expect(s.phase).toBe('roll'); expect(current(s).id).toBe('p1');
    P(s, 'p1').pos = at(s, 'holiday') - 2; roll(s, 1, 1); roll(s, 1, 1); expect(P(s, 'p1').jail).toBe(1); expect(P(s, 'p1').pos).toBe(board('classic').jail); expect(s.phase).toBe('end');
  });
  it('lets players out of jail by doubles, money, a card, or after three tries', () => {
    const s = duel(), p = P(s, 'p1'), j = board('classic').jail, lock = () => { p.jail = 1; p.pos = j; s.turn = s.players.indexOf(p); s.phase = 'roll'; s.doubles = 0; };
    lock(); roll(s, 1, 2); expect(p.jail).toBe(2); expect(p.pos).toBe(j); expect(s.phase).toBe('end');
    lock(); roll(s, 2, 2); expect(p.jail).toBe(0); expect(p.pos).toBe(j + 4); expect(s.again).toBe(false);
    lock(); act(s, 'p1', { t: 'bail' }, 0, rng(1)); expect(p.jail).toBe(0); expect(p.cash).toBe(1450); expect(s.phase).toBe('roll');
    lock(); expect(() => act(s, 'p1', { t: 'card' }, 0, rng(1))).toThrow('phase'); p.cards = 1; act(s, 'p1', { t: 'card' }, 0, rng(1)); expect(p.cards).toBe(0);
    lock(); p.jail = 3; roll(s, 1, 3); expect(p.jail).toBe(0); expect(p.cash).toBe(1400); expect(p.pos).toBe(j + 4);
  });
  it('sends to jail from GO TO JAIL without the 200', () => { const s = duel(); P(s, 'p1').pos = at(s, 'gojail') - 3; roll(s, 1, 2); expect(P(s, 'p1').jail).toBe(1); expect(P(s, 'p1').cash).toBe(1500); });
  it('doubles the rent of a full set and builds evenly up to a hotel', () => {
    const s = duel(), g = board('classic').groups[1]; give(s, 'p1', g[0], g[1]); expect(rentAt(s, g[0])).toBe(6); expect(canBuild(s, 'p1', g[0])).toBe(false);
    give(s, 'p1', g[2]); expect(fullSet(s, 'p1', 1)).toBe(true); expect(rentAt(s, g[0])).toBe(12); P(s, 'p1').cash = 5000;
    act(s, 'p1', { t: 'build', stop: g[0] }, 0, rng(1)); expect(rentAt(s, g[0])).toBe(30); expect(() => act(s, 'p1', { t: 'build', stop: g[0] }, 0, rng(1))).toThrow('even');
    for (let k = 1; k < 15; k++) act(s, 'p1', { t: 'build', stop: g[k % 3] }, 0, rng(1)); expect(rentAt(s, g[2])).toBe(600); expect(P(s, 'p1').cash).toBe(5000 - 750);
    for (const i of g) expect(() => act(s, 'p1', { t: 'build', stop: i }, 0, rng(1))).toThrow('even');
    act(s, 'p1', { t: 'sell', stop: g[1] }, 0, rng(1)); expect(() => act(s, 'p1', { t: 'sell', stop: g[1] }, 0, rng(1))).toThrow('even'); expect(() => act(s, 'p1', { t: 'mortgage', stop: g[0] }, 0, rng(1))).toThrow('houses');
  });
  it('raises airport rent with each airport and uses the dice for power and water', () => {
    const s = duel(), air = board('classic').squares.filter((q) => q.kind === 'air').map((q) => q.i); s.dice = [3, 4];
    air.forEach((i, k) => { give(s, 'p2', i); expect(rentAt(s, air[0])).toBe([25, 50, 100, 200][k]); });
    give(s, 'p2', at(s, 'power')); expect(rentAt(s, at(s, 'power'))).toBe(28); give(s, 'p2', at(s, 'water')); expect(rentAt(s, at(s, 'water'))).toBe(70);
  });
  it('takes no rent on a mortgaged street and 10% to buy it back', () => {
    const s = duel(); give(s, 'p1', 3); act(s, 'p1', { t: 'mortgage', stop: 3 }, 0, rng(1)); expect(P(s, 'p1').cash).toBe(1530); expect(rentAt(s, 3)).toBe(0); expect(worth(s, 'p1')).toBe(1560);
    act(s, 'p1', { t: 'redeem', stop: 3 }, 0, rng(1)); expect(P(s, 'p1').cash).toBe(1497);
  });
  it('auctions a street nobody buys', () => {
    const s = duel(); roll(s, 1, 2); act(s, 'p1', { t: 'pass' }, 0, rng(1)); const n = minBid(s);
    expect(() => act(s, 'p2', { t: 'bid', n: n - 1 }, 0, rng(1))).toThrow('bid'); expect(() => act(s, 'p2', { t: 'bid', n: 5000 }, 0, rng(1))).toThrow('cash');
    act(s, 'p2', { t: 'bid', n }, 0, rng(1)); tick(s, 11000, rng(1)); expect(s.owned[3].by).toBe('p2'); expect(P(s, 'p2').cash).toBe(1500 - n); expect(s.phase).toBe('end');
  });
  it('waits while a player raises money, then pays', () => {
    const s = duel(), g = board('classic').groups[7]; give(s, 'p2', ...g); s.owned[g[0]].level = s.owned[g[1]].level = 1; give(s, 'p1', 1, 3, 12); P(s, 'p1').cash = 100; P(s, 'p1').pos = g[0] - 3;
    roll(s, 1, 2); expect(s.phase).toBe('debt'); expect(s.debt!.n).toBe(160); expect(() => act(s, 'p1', { t: 'settle' }, 0, rng(1))).toThrow('cash'); expect(() => act(s, 'p1', { t: 'end' }, 0, rng(1))).toThrow('phase');
    act(s, 'p1', { t: 'raise' }, 0, rng(1)); act(s, 'p1', { t: 'settle' }, 0, rng(1)); expect(P(s, 'p2').cash).toBe(1660); expect(P(s, 'p1').cash).toBeGreaterThanOrEqual(0); expect(s.phase).toBe('end');
  });
  it('hands everything to the creditor after bankruptcy, and the last player wins', () => {
    const s = duel(), g = board('classic').groups[7]; give(s, 'p2', ...g); s.owned[g[0]].level = s.owned[g[1]].level = 5; give(s, 'p1', 3); P(s, 'p1').cash = 100; P(s, 'p1').pos = g[0] - 3;
    roll(s, 1, 2); act(s, 'p1', { t: 'giveUp' }, 0, rng(1)); expect(s.owned[3].by).toBe('p2'); expect(P(s, 'p2').cash).toBe(1600); expect(s.status).toBe('done'); expect(P(s, 'p2').place).toBe(1);
  });
  it('checks trades again when they are accepted, and refuses streets with houses', () => {
    const s = duel(), g = board('classic').groups[0]; give(s, 'p1', ...g);
    expect(() => act(s, 'p1', { t: 'trade', to: 'p2', giveCash: -5, getCash: 0, give: [g[0]], get: [] }, 0, rng(1))).toThrow('trade');
    act(s, 'p1', { t: 'trade', to: 'p2', giveCash: 0, getCash: 200, give: [g[0]], get: [] }, 0, rng(1)); const id = s.trades[0].id;
    P(s, 'p2').cash = 100; expect(() => act(s, 'p2', { t: 'accept', id }, 0, rng(1))).toThrow('cash'); P(s, 'p2').cash = 300;
    s.owned[g[1]].level = 1; expect(() => act(s, 'p2', { t: 'accept', id }, 0, rng(1))).toThrow('houses'); s.owned[g[1]].level = 0;
    act(s, 'p2', { t: 'accept', id }, 0, rng(1)); expect(s.owned[g[0]].by).toBe('p2'); expect(P(s, 'p1').cash).toBe(1700);
  });
  it('plays every card of both decks without breaking', () => {
    for (const [kind, deck] of [['chance', CHANCE], ['treasure', TREASURE]] as const) deck.forEach(([k], i) => {
      const s = duel(); P(s, 'p1').pos = at(s, kind) - 3; if (P(s, 'p1').pos < 0) P(s, 'p1').pos += 44; roll(s, 1, 2, pick(i, deck.length));
      expect(s.card?.k).toBeTruthy(); expect(s.log.some((l) => l.k === 'c_' + k)).toBe(true); expect(['end', 'offer', 'debt']).toContain(s.phase);
    });
  });
  it('refuses actions out of turn', () => { const s = duel(); expect(() => act(s, 'p2', { t: 'roll' }, 0, rng(1))).toThrow('turn'); expect(() => act(s, 'p1', { t: 'buy' }, 0, rng(1))).toThrow('phase'); });
  it('lets the computer play after three missed turns', () => { const s = duel(); for (let i = 1, now = 0; i < 40 && !s.players.some((p) => p.away); i++) tick(s, now += 60000, rng(i)); expect(s.players.some((p) => p.away)).toBe(true); });
});

describe('special boards', () => {
  it('Mr. Worldwide: flies between airports the player owns', () => {
    const s = duel({ world: 'worldwide' }), air = board('worldwide').squares.filter((q) => q.kind === 'air').map((q) => q.i); expect(air.length).toBe(6); give(s, 'p1', air[0], air[3]); P(s, 'p1').pos = air[0] - 3;
    roll(s, 1, 2); expect(s.phase).toBe('fly'); expect(() => act(s, 'p1', { t: 'fly', to: air[1] }, 0, rng(1))).toThrow('phase'); act(s, 'p1', { t: 'fly', to: air[3] }, 0, rng(1)); expect(P(s, 'p1').pos).toBe(air[3]); expect(s.phase).toBe('end');
  });
  it('World Wonders: a wonder needs the full set and doubles the rent', () => {
    const s = duel({ world: 'wonders' }), g = board('wonders').groups[1]; give(s, 'p1', g[0], g[1]); expect(() => act(s, 'p1', { t: 'wonder', g: 1 }, 0, rng(1))).toThrow('phase'); give(s, 'p1', g[2]);
    act(s, 'p1', { t: 'wonder', g: 1 }, 0, rng(1)); expect(rentAt(s, g[0])).toBe(24); expect(P(s, 'p1').cash).toBe(1350); s.owned[g[2]].by = 'p2'; expect(rentAt(s, g[0])).toBe(6);
    const c = duel(); give(c, 'p1', ...board('classic').groups[1]); expect(() => act(c, 'p1', { t: 'wonder', g: 1 }, 0, rng(1))).toThrow('phase');
  });
  it('Lucky Wheel: taxes feed the jackpot and the wheel pays it', () => {
    const s = duel({ world: 'wheel' }), p = P(s, 'p1'); p.pos = 1; roll(s, 1, 2); expect(p.cash).toBe(1300); expect(s.jackpot).toBe(JACKPOT + 200);
    s.phase = 'roll'; p.pos = at(s, 'spin') - 3; roll(s, 1, 2); expect(s.phase).toBe('spin'); act(s, 'p1', { t: 'spin' }, 0, () => pick(WHEEL.indexOf('jackpot'), WHEEL.length)); expect(p.cash).toBe(1300 + JACKPOT + 200); expect(s.jackpot).toBe(JACKPOT);
  });
  it('Lucky Wheel: every place does what it says', () => {
    const on = (k: typeof WHEEL[number], make: (s: State) => void = () => {}) => { const s = duel({ world: 'wheel' }); make(s); s.phase = 'spin'; P(s, 'p1').pos = at(s, 'spin'); const l = [pick(WHEEL.indexOf(k), WHEEL.length)]; act(s, 'p1', { t: 'spin' }, 0, () => l.shift() ?? 0); return { s, p: P(s, 'p1'), q: P(s, 'p2') }; };
    const g = board('wheel').groups[1], own = (n: number) => (s: State) => { give(s, 'p1', ...g); g.forEach((i) => { s.owned[i].level = n; }); };
    expect(on('audit').p.cash).toBe(1350); expect(on('party').q.cash).toBe(1525); expect(on('start').p).toMatchObject({ pos: 0, cash: 1700 }); expect(on('jail').p.jail).toBe(1);
    const a = on('street'); expect(Object.values(a.s.owned)).toEqual([{ by: 'p1', level: 0, mort: false }]); expect(a.p.cash).toBe(1500);
    expect(on('house').p.cash).toBe(1600); const h = on('house', own(1)); expect(g.reduce((n, i) => n + h.s.owned[i].level, 0)).toBe(4); expect(h.p.cash).toBe(1500);
    expect(on('storm').p.cash).toBe(1450); const w = on('storm', own(2)); expect(g.reduce((n, i) => n + w.s.owned[i].level, 0)).toBe(5); expect(w.p.cash).toBe(1500);
    const b = on('again'); expect(b.p.cash).toBe(1600); expect(b.s.phase).toBe('spin'); const r2 = on('rob', (s) => { P(s, 'p2').cash = 90; }); expect([r2.p.cash, r2.q.cash]).toEqual([1590, 0]);
    const c = on('carpet'); expect(c.s.phase).toBe('offer'); expect(board('wheel').squares[c.p.pos].kind).toBe('street');
    const d = on('shield'); expect(d.p.shield).toBe(1); give(d.s, 'p2', g[0]); d.s.phase = 'roll'; d.p.pos = g[0] - 3; roll(d.s, 1, 2); expect(d.p.cash).toBe(1500); expect(d.p.shield).toBe(0);
  });
  it('Death Valley: digging doubles the gold or loses it', () => {
    const s = duel({ world: 'valley' }), p = P(s, 'p1'), m = at(s, 'mine'); p.pos = m - 3; roll(s, 1, 2); expect(s.phase).toBe('mine');
    act(s, 'p1', { t: 'dig' }, 0, () => 0.9); act(s, 'p1', { t: 'dig' }, 0, () => 0.9); act(s, 'p1', { t: 'take' }, 0, rng(1)); expect(p.cash).toBe(1660);
    s.phase = 'roll'; p.pos = m - 3; roll(s, 1, 2); act(s, 'p1', { t: 'dig' }, 0, () => 0.1); expect(p.cash).toBe(1660); expect(s.phase).toBe('end');
  });
});

describe('showing moves', () => {
  it('records every move and waits while it is shown', () => {
    const s = duel(), p = P(s, 'p1'); p.pos = at(s, 'chance') - 3; roll(s, 1, 2, pick(CHANCE.findIndex(([k]) => k === 'jail'), CHANCE.length));
    expect(s.moves.map((m) => [m.how, m.n, m.card?.k])).toEqual([['walk', 3, undefined], ['jump', 0, 'jail']]); expect(s.moves[1].to).toBe(board('classic').jail); expect(s.phase).toBe('end'); expect(s.deadline).toBe(60000 + showMs(s.moves, true, false)); expect(showMs(s.moves, true, false)).toBeGreaterThan(4000);
  });
  it('shows going back three squares as going back', () => { const s = duel(); P(s, 'p1').pos = at(s, 'chance') - 3; roll(s, 1, 2, pick(CHANCE.findIndex(([k]) => k === 'back'), CHANCE.length)); const m = s.moves[1]; expect([m.how, m.from - m.to]).toEqual(['back', 3]); });
});
describe('voice relay', () => {
  it('keeps speech clear after packing', async () => {
    const { encode, decode } = await import('../src/shared/adpcm'); const x = Float32Array.from({ length: 1600 }, (_, i) => 0.3 * Math.sin(i / 7) + 0.15 * Math.sin(i / 2.3)), first = encode(x), { data } = encode(x, first.step), y = decode(data);
    expect(data.length).toBe(804); let noise = 0, sound = 0; x.forEach((v, i) => { noise += (v - y[i]) ** 2; sound += v * v; }); expect(10 * Math.log10(sound / noise)).toBeGreaterThan(18);
  });
});

describe('ending early', () => {
  it('has no round limit', () => { const s = duel(); s.round = 500; s.turn = 1; s.phase = 'end'; act(s, 'p2', { t: 'end' }, 0, rng(1)); expect([s.status, s.round]).toEqual(['play', 501]); });
  it('ends when everybody still playing agrees, and the richest wins', () => {
    const s = duel(); P(s, 'p2').cash = 5000; act(s, 'p1', { t: 'stop', on: true }, 0, rng(1)); expect(s.status).toBe('play');
    act(s, 'p1', { t: 'stop', on: false }, 0, rng(1)); act(s, 'p2', { t: 'stop', on: true }, 0, rng(1)); expect(s.status).toBe('play');
    act(s, 'p1', { t: 'stop', on: true }, 0, rng(1)); expect(s.status).toBe('done'); expect(P(s, 'p2').place).toBe(1);
  });
  it('does not wait for computer players', () => { const s = lobby(3); act(s, 'p1', { t: 'start' }, 0, rng(3)); act(s, 'p1', { t: 'stop', on: true }, 0, rng(1)); expect(s.status).toBe('done'); });
});

it('nobody owns anything at the start', () => { { const s = lobby(4); act(s, 'p1', { t: 'start' }, 0, rng(2)); expect(s.owned).toEqual({}); expect(s.players.every((p) => p.cash === 1500)).toBe(true); } });

describe('house rules', () => {
  const g = board('classic').groups[1], full = (o: Partial<State> = {}) => { const s = duel(o); give(s, 'p1', ...g); return s; };
  it('doubles only the empty rent of a full set, when switched on', () => {
    const s = full(); expect(rentAt(s, g[0])).toBe(12); s.owned[g[0]].level = 1; expect(rentAt(s, g[0])).toBe(30);
    expect(rentAt(full({ rules: { ...RULES, double: false } }), g[0])).toBe(6);
  });
  it('keeps taxes and fines on the holiday square', () => {
    const s = duel({ rules: { ...RULES, vacation: true } }), p = P(s, 'p1'); p.pos = at(s, 'tax') - 3; roll(s, 1, 2); expect([p.cash, s.pool]).toEqual([1300, 200]);
    act(s, 'p1', { t: 'end' }, 0, rng(1)); const q = P(s, 'p2'); q.pos = at(s, 'holiday') - 3; roll(s, 1, 2); expect([q.cash, s.pool]).toEqual([1700, 0]);
    const n = duel(); P(n, 'p1').pos = at(n, 'tax') - 3; roll(n, 1, 2); expect(n.pool).toBe(0);
  });
  it('leaves a street unsold when auctions are off', () => { const s = duel({ rules: { ...RULES, auction: false } }); roll(s, 1, 2); act(s, 'p1', { t: 'pass' }, 0, rng(1)); expect([s.auction, s.phase, s.owned[3]]).toEqual([null, 'end', undefined]); });
  it('allows four houses on one street when even building is off', () => {
    const s = full({ rules: { ...RULES, even: false } }); for (let k = 0; k < 4; k++) act(s, 'p1', { t: 'build', stop: g[0] }, 0, rng(1)); expect(s.owned[g[0]].level).toBe(4); act(s, 'p1', { t: 'sell', stop: g[0] }, 0, rng(1)); expect(s.owned[g[0]].level).toBe(3);
    const e = full(); act(e, 'p1', { t: 'build', stop: g[0] }, 0, rng(1)); expect(() => act(e, 'p1', { t: 'build', stop: g[0] }, 0, rng(1))).toThrow('even');
  });
  it('pays no rent to an owner in jail, when switched on', () => {
    const go = (on: boolean, jail: number, shield = 0) => { const s = duel({ rules: { ...RULES, jail: on } }), p = P(s, 'p1'), q = P(s, 'p2'); give(s, 'p2', g[0]); q.jail = jail; p.shield = shield; p.pos = g[0] - 3; roll(s, 1, 2); return [p.cash, q.cash, p.shield, s.log.some((l) => l.k === 'norent')]; };
    expect(go(true, 1)).toEqual([1500, 1500, 0, true]); expect(go(true, 0)).toEqual([1494, 1506, 0, false]); expect(go(false, 1)).toEqual([1494, 1506, 0, false]); expect(go(true, 1, 1)).toEqual([1500, 1500, 1, true]);
  });
  it('waits half as long when animations are fast', () => { const s = duel({ rules: { ...RULES, fast: true } }); roll(s, 1, 2); const usual = showMs(s.moves, true, false); expect(showMs(s.moves, true, false, true)).toBe(usual / 2); expect(s.deadline).toBe(60000 + usual / 2); });
  it('lets only the host change them, before the start', () => { const s = lobby(2); join(s, 2, 'Bob'); act(s, 'p1', { t: 'set', rules: { auction: false } }, 0, rng(1)); expect(s.rules).toEqual({ ...RULES, auction: false }); expect(() => act(s, s.players.at(-1)!.id, { t: 'set', rules: { even: false } }, 0, rng(1))).toThrow('host'); });
});
describe('time', () => {
  it('gives one minute for a whole move', () => {
    const s = duel(); expect(s.deadline).toBe(60000); const l = [0.1, 0.3]; act(s, 'p1', { t: 'roll' }, 20000, () => l.shift() ?? 0.5); const seen = showMs(s.moves, true, false); expect(s.deadline).toBe(60000 + seen);
    act(s, 'p1', { t: 'buy' }, 30000, rng(1)); expect(s.deadline).toBe(60000 + seen); act(s, 'p1', { t: 'end' }, 40000, rng(1)); expect(s.deadline).toBe(100000);
  });
  it('lets only the host pause, and no time is lost', () => {
    const s = duel(); expect(() => act(s, 'p2', { t: 'pause', on: true }, 0, rng(1))).toThrow('host'); act(s, 'p1', { t: 'pause', on: true }, 10000, rng(1));
    expect(nextAlarm(s, 10000)).toBe(null); tick(s, 9e6, rng(1)); expect(s.rolled).toBe(0); expect(() => act(s, 'p1', { t: 'roll' }, 20000, rng(1))).toThrow('paused');
    act(s, 'p1', { t: 'pause', on: false }, 1010000, rng(1)); expect([s.paused, s.deadline]).toEqual([0, 1060000]);
  });
  it('gives the pause to somebody else when the host leaves', () => { const s = duel(); join(newState('X', {}), 1, 'x'); s.players.push({ ...P(s, 'p2'), id: 'p9', uid: 9 }); act(s, 'p1', { t: 'pause', on: true }, 1000, rng(1)); act(s, 'p1', { t: 'leave' }, 5000, rng(1)); expect(s.host).not.toBe('p1'); act(s, s.host, { t: 'pause', on: false }, 9000, rng(1)); expect(s.deadline).toBe(69000); });
});

it('another round: the same room opens again, and a friend can join', () => {
  const s = duel({ world: 'wheel' }); act(s, 'p1', { t: 'stop', on: true } as never, 1, () => 0.5); act(s, 'p2', { t: 'stop', on: true } as never, 1, () => 0.5); expect(s.status).toBe('done'); const n = rematch(s, 'p2', (p) => p.id === 'p2');
  expect([n.status, n.code, n.world, n.host, n.players.map((p) => [p.id, p.uid, p.cash, p.place])]).toEqual(['lobby', 'ABCDEF', 'wheel', 'p2', [['p2', 2, 1500, 0]]]); const f = join(n, 3, 'Carl'); expect(f.id).toBe('p3'); act(n, 'p2', { t: 'start' }, 5, () => 0.5); expect(n.status).toBe('play');
});

describe('layouts of the boards', () => {
  it.each(WORLDS)('%s has nine squares across, a German set and a name for every set', (w) => {
    const b = board(w), germans = b.groups.findIndex((_, g) => landOf(b, g, 'en') === 'Germany'); expect(b.w).toBe(9); expect(b.lands.length).toBe(b.groups.length); expect(b.lands.every(Boolean)).toBe(true);
    expect(b.groups[germans].map((i) => b.squares[i].place).includes('berlin')).toBe(true); expect(b.groups.every((l) => l.length > 1 && l.every((i) => b.squares[i].price > 0 && rentTable(b.squares[i].price)))).toBe(true);
  });
  it.each(WORLDS)('%s: a game from before the change stays on the old board', (w) => {
    const s = newState('OLD', { world: w }); delete s.layout; const b = board(s); expect(b.w).toBe(7); expect(b.squares.length).toBe(w === 'worldwide' ? 48 : 40); expect(b.lands.length).toBe(b.groups.length); expect(b.lands.every(Boolean)).toBe(true);
    expect(b.squares.filter((q) => q.kind === 'street').every((q) => q.price > 0 && q.place && rentTable(q.price))).toBe(true); expect(board(newState('NEW', { world: w })).w).toBe(9);
  });
});
