import { describe, expect, it } from 'vitest';
import { actParty, countMs, alarmParty, joinParty, LIMIT, KINDS, newParty, rematchParty, tickParty, viewParty, need, type Kind, type Party } from '../src/shared/party';
import { beats, canAdd, type Durak } from '../src/shared/party/durak';
import { beatsAll, canLead, combo, force, points, type Burkozel } from '../src/shared/party/burkozel';
import { awards, bad, FROM, gangOf, type Mafia } from '../src/shared/party/mafia';
import { leaving, type Bunker } from '../src/shared/party/bunker';
import { billsOf, CITY, dreamAt, DREAMS, gainOf, maxLoan, monthly, pay, SKY, type Clouds } from '../src/shared/party/clouds';
const rnd = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const table = (k: Kind, n: number, r: () => number, opts = {}): Party => { const s = newParty(k, 'ABCDEF', { opts }); const p = joinParty(s, 1, 'Ann'); while (s.players.length < n) actParty(s, p.id, { t: 'addBot' }, 0, r); actParty(s, p.id, { t: 'start' }, 0, r); return s; };
const check = (s: Party) => {
  if (s.kind === 'durak') { const d: Durak = s.d, all = [...d.deck, ...Object.values(d.hands).flat(), ...d.table.flat().filter((c) => c >= 0)]; expect(new Set(all).size).toBe(all.length); expect(all.length + d.gone).toBe(36); expect(d.table.length).toBeLessThanOrEqual(6); }
  if (s.kind === 'burkozel' && s.phase !== 'score' && s.phase !== 'done') { const d: Burkozel = s.d, all = [...d.deck, ...Object.values(d.hands).flat(), ...d.trick.flatMap((t) => t.c), ...Object.values(d.won).flat()]; expect(new Set(all).size).toBe(36); expect(all.length).toBe(36); }
};
/** Plays to the end; the person never touches the phone, so the clock plays for them too. */
const run = (s: Party, r: () => number) => { let now = 0, n = 0; while (s.status === 'play') { const t = alarmParty(s, now)!; expect(t).toBeGreaterThan(now); now = t; tickParty(s, now, r); check(s); if (++n > 9000) throw new Error(`${s.kind} never ends: ${s.phase}`); } return n; };
describe('whole games', () => { for (const k of KINDS) for (let n = LIMIT[k][0]; n <= LIMIT[k][1]; n++) it(`${k} with ${n}`, () => {
  for (let i = 0; i < 12; i++) { const r = rnd(i * 977 + n), s = table(k, n, r, { shift: i % 2 === 0, pairs: i % 3 > 0, special: i % 4 > 0, doctor: i % 2 === 0 }); run(s, r); expect(s.players.every((p) => p.place >= 1 && p.place <= n)).toBe(true); expect(s.log.at(-1)?.k).toBe('win'); }
}); });
it('never sends secrets to others', () => {
  const r = rnd(5), on = () => true;
  const c = table('durak', 3, r), v = viewParty(c, 'p1', on).d as any; expect(v.hands.p1).toHaveLength(6); expect(v.hands.p2.every((x: number) => x === -1)).toBe(true); expect(typeof v.deck).toBe('number'); expect(JSON.stringify(viewParty(c, 'p1', on))).not.toContain('"uid"');
  const m = table('mafia', 9, r), d: Mafia = m.d, town = m.players.find((p) => d.roles[p.id] === 'town')!, boss = m.players.find((p) => bad(d.roles[p.id]))!; expect(Object.keys((viewParty(m, town.id, on).d as any).roles)).toEqual([town.id]); expect(Object.values((viewParty(m, boss.id, on).d as any).roles).every((x: any) => bad(x))).toBe(true);
  const b = table('bunker', 6, r); expect((viewParty(b, 'p1', on).d as any).hands.p2).toEqual({}); expect(Object.keys((viewParty(b, 'p1', on).d as any).special)).toEqual(['p1']);
});
it('the night: the doctor saves, the sheriff learns, the dead are silent', () => {
  const r = rnd(3), s = table('mafia', 8, r), d: Mafia = s.d; for (const p of s.players) actParty(s, p.id, { t: 'ok' }, 1, r); expect(s.phase).toBe('night');
  const by = (x: string) => s.players.find((p) => d.roles[p.id] === x)!, t = by('town'), gang = s.players.filter((p) => bad(d.roles[p.id])); expect(viewParty(s, t.id, () => true).hears).toEqual([]); expect(viewParty(s, gang[0].id, () => true).hears).toHaveLength(2); expect(viewParty(s, t.id, () => true).must).toEqual([]);
  expect(() => actParty(s, t.id, { t: 'pick', id: gang[0].id }, 2, r)).toThrow(); for (const g of gang) actParty(s, g.id, { t: 'pick', id: t.id }, 2, r); actParty(s, by('doctor').id, { t: 'pick', id: t.id }, 2, r); actParty(s, by('sheriff').id, { t: 'pick', id: gang[0].id }, 2, r);
  expect(s.phase).toBe('night'); tickParty(s, s.deadline, r); // the night takes a moment to end
  expect(s.phase).toBe('morning'); expect(t.out).toBe(false); expect(d.fell?.how).toBe('saved'); expect(d.known[by('sheriff').id]).toEqual([{ id: gang[0].id, yes: true, role: d.roles[gang[0].id] }]);
});
it('durak: beating, adding and taking', () => {
  expect(beats(3, 1, 35)).toBe(true); expect(beats(1, 3, 35)).toBe(false); expect(beats(27, 8, 35)).toBe(true); expect(beats(9, 1, 35)).toBe(false);
  const r = rnd(1), s = table('durak', 2, r), d: Durak = s.d; Object.assign(d, { trump: 35, deck: [35, 30, 31, 32, 33, 34], atk: 'p1', def: 'p2', hands: { p1: [0, 9, 1, 2, 3, 4], p2: [10, 5, 6, 7, 8, 18] }, gone: 18, max: 5 });
  actParty(s, 'p1', { t: 'put', c: [0, 9] }, 5, r); expect(() => actParty(s, 'p2', { t: 'beat', c: 5, on: 1 }, 6, r)).toThrow(); actParty(s, 'p2', { t: 'beat', c: 5, on: 0 }, 6, r); expect(canAdd(d, 'p1')).toEqual([]); actParty(s, 'p2', { t: 'take' }, 7, r); expect(d.hands.p2).toHaveLength(8); expect(d.hands.p1).toHaveLength(6); expect(d.atk).toBe('p1');
});
it('durak: the last card stays on the table for a moment', () => {
  const r = rnd(1), s = table('durak', 2, r), d: Durak = s.d; Object.assign(d, { trump: 35, deck: [35, 30, 31, 32, 33, 34], atk: 'p1', def: 'p2', hands: { p1: [0, 10, 11, 12, 13, 15], p2: [5, 6, 7, 8, 18, 19] }, gone: 18, max: 5 });
  actParty(s, 'p1', { t: 'put', c: [0] }, 5, r); actParty(s, 'p2', { t: 'beat', c: 5, on: 0 }, 6, r);
  expect(s.phase).toBe('show'); expect(d.table).toEqual([[0, 5]]); expect(need(s)).toEqual([]); expect(() => actParty(s, 'p1', { t: 'put', c: [10] }, 7, r)).toThrow();
  tickParty(s, s.deadline, r); expect(s.phase).toBe('play'); expect(d.table).toEqual([]); expect(d.atk).toBe('p2'); expect(d.hands.p1).toHaveLength(6); expect(d.hands.p2).toHaveLength(6);
});
it('durak: passing the attack on', () => {
  const r = rnd(1), s = table('durak', 3, r, { shift: true }), d: Durak = s.d; Object.assign(d, { trump: 35, atk: 'p1', def: 'p2', max: 5, hands: { p1: [0, 1, 2, 3, 4, 5], p2: [9, 10, 11, 12, 13, 14], p3: [18, 19, 20, 21, 22, 23] } });
  actParty(s, 'p1', { t: 'put', c: [0] }, 1, r); actParty(s, 'p2', { t: 'shift', c: 9 }, 2, r); expect([d.atk, d.def, d.table.length]).toEqual(['p2', 'p3', 2]); expect(need(s).map((p) => p.id)).toEqual(['p3']);
});
it('burkozel: values, combinations and answers', () => {
  expect(Array.from({ length: 36 }, (_, c) => points(c)).reduce((a, b) => a + b)).toBe(120); expect(force(4)).toBeGreaterThan(force(7));
  expect(combo([0, 1, 2, 3], 5)).toBe(4); expect(combo([0, 1, 2, 3], 35)).toBe(2); expect(combo([8, 17, 26, 35], 0)).toBe(3); expect(combo([8, 17, 26, 1], 0)).toBe(1); expect(combo([8, 17, 26, 1], 30)).toBe(0); expect(canLead([0, 9], 35)).toBe(false); expect(canLead([0, 3], 35)).toBe(true);
  expect(beatsAll([1, 4], [0, 3], 35)).toBe(true); expect(beatsAll([1, 2], [0, 3], 35)).toBe(false); expect(beatsAll([27, 28], [8, 7], 35)).toBe(true);
});
it('bunker: half stay, and the votes add up', () => { for (let n = 4; n <= 16; n++) { const out = n - Math.floor(n / 2); expect([1, 2, 3, 4, 5].reduce((a, k) => a + leaving(out, k), 0)).toBe(out); }
  const r = rnd(8), s = table('bunker', 8, r, { special: false }); run(s, r); const d: Bunker = s.d; expect(s.players.filter((p) => !p.out)).toHaveLength(4); expect(d.tale).toHaveLength(5); });
it('a player who leaves is replaced and can come back', () => { const r = rnd(2), s = table('durak', 3, r); actParty(s, 'p1', { t: 'leave' }, 5, r); expect(s.players[0].away).toBe(true); expect(joinParty(s, 1, 'Ann').quit).toBeUndefined(); expect(() => joinParty(s, 2, 'Bob')).toThrow('started'); });
it('stops while paused', () => { const r = rnd(2), s = table('burkozel', 2, r), t = s.deadline; actParty(s, 'p1', { t: 'pause', on: true }, 1000, r); expect(alarmParty(s, 2000)).toBeNull(); expect(() => actParty(s, 'p1', { t: 'put', c: [1] }, 2000, r)).toThrow('paused'); actParty(s, 'p1', { t: 'pause', on: false }, 6000, r); expect(s.deadline).toBe(t + 5000); });
it('mafia: the vote is open and final, last words are said alone, and the film stays secret', () => {
  const r = rnd(4), s = table('mafia', 6, r, { doctor: false }), d: Mafia = s.d, on = () => true; for (const p of s.players) actParty(s, p.id, { t: 'ok' }, 1, r); let t = 1; while (s.phase !== 'vote') { t = alarmParty(s, t)!; tickParty(s, t, r); }
  const l = s.players.filter((p) => !p.out), [x, y] = l; expect(d.story).toHaveLength(1); expect((viewParty(s, x.id, on).d as any).story).toEqual([{ day: 1, hit: '', saved: '', votes: {}, said: undefined, out: '' }]); // only what everybody saw
  for (const p of l) actParty(s, p.id, { t: 'vote', id: p === x ? y.id : x.id }, t, r); expect([s.phase, s.deadline]).toEqual(['vote', t + 1100]); expect((viewParty(s, y.id, on).d as any).votes[x.id]).toBe(y.id);
  expect(() => actParty(s, y.id, { t: 'vote', id: l[2].id }, t + 100, r)).toThrow(); expect(() => actParty(s, y.id, { t: 'vote', id: '' }, t + 100, r)).toThrow(); expect([d.votes[y.id], s.deadline]).toEqual([x.id, t + 1100]); // one vote each, and it is final
  t = s.deadline; tickParty(s, t, r); expect(s.phase).toBe('count'); expect(() => actParty(s, y.id, { t: 'vote', id: '' }, t, r)).toThrow(); t = s.deadline; tickParty(s, t, r); expect([s.phase, d.speaker, x.out]).toEqual(['words', x.id, false]); expect(viewParty(s, y.id, on).hears).toEqual([]); expect(viewParty(s, x.id, on).hears).toBeNull(); expect(() => actParty(s, y.id, { t: 'done' }, t, r)).toThrow();
  actParty(s, x.id, { t: 'done' }, t, r); expect([s.phase, x.out, d.fell?.id, d.story[0].out]).toEqual(['verdict', true, x.id, x.id]);
});
it('mafia: the sheriff has one bullet, the lover protects', () => {
  const r = rnd(8), s = table('mafia', 9, r), d: Mafia = s.d, all = s.players, by = (x: string) => all.find((p) => d.roles[p.id] === x)!; for (const p of all) actParty(s, p.id, { t: 'ok' }, 1, r); const [boss, mate] = all.filter((p) => bad(d.roles[p.id])), t = by('town'), gun = by('sheriff'), love = by('lover'), eye = by('avenger'), doc = by('doctor');
  const night = (hit: string, save: string, kiss: string, aim: string, now: number) => { for (const g of [boss, mate]) if (!g.out) actParty(s, g.id, { t: 'pick', id: hit }, now, r); actParty(s, doc.id, { t: 'pick', id: save }, now, r); actParty(s, love.id, { t: 'pick', id: kiss }, now, r); actParty(s, gun.id, aim ? { t: 'pick', id: aim, gun: true } : { t: 'pick', id: mate.id }, now, r); expect(need(s)).toEqual([]); tickParty(s, s.deadline, r); };
  expect(() => actParty(s, love.id, { t: 'pick', id: love.id }, 1, r)).toThrow(); expect(() => actParty(s, gun.id, { t: 'pick', id: gun.id }, 1, r)).toThrow();
  night(t.id, doc.id, t.id, '', 2); expect(d.fell).toMatchObject({ how: 'saved', by: 'lover' }); expect(d.shot).toBeFalsy(); expect(d.known[gun.id]).toEqual([{ id: mate.id, yes: true, role: d.roles[mate.id] }]); expect((viewParty(s, t.id, () => true).d as any).lastLove).toBe('');
  const to = (ph: string) => { let n = 0; while (s.phase !== ph && ++n < 400) { const now = alarmParty(s, s.deadline - 1e6)!; tickParty(s, now, r); } }; to('vote'); for (const p of all) if (!p.out) actParty(s, p.id, { t: 'vote', id: '' }, s.deadline - 9000, r); tickParty(s, s.deadline, r); to('night'); expect(d.day).toBe(2);
  expect(() => actParty(s, love.id, { t: 'pick', id: t.id }, 1, r)).toThrow(); const now = s.deadline - 30000; night(t.id, eye.id, eye.id, mate.id, now); expect(d.fell).toMatchObject({ id: t.id, how: 'night', also: mate.id }); expect([t.out, mate.out, d.shot]).toEqual([true, true, true]); expect(d.story[1]).toMatchObject({ hit: t.id, shot: mate.id }); expect(d.known[gun.id]).toHaveLength(1);
});
it('mafia: new roles need a bigger table, and the host picks the place', () => { const roles = (n: number) => Object.values((table('mafia', n, rnd(2)).d as Mafia).roles); for (const n of [5, 7, 15]) expect(roles(n).filter((x) => x === 'sheriff')).toHaveLength(1); expect(roles(8)).not.toContain('lover'); expect(roles(9)).toContain('lover'); const s = newParty('mafia', 'ABCDEF', {}), p = joinParty(s, 1, 'Ann'); actParty(s, p.id, { t: 'set', place: 'train' }, 0, rnd(1)); expect(s.place).toBe('train'); actParty(s, p.id, { t: 'set', place: 'moon' }, 0, rnd(1)); expect(s.place).toBe('train'); });
it('bunker: the radio adds something the shelter lacks', () => { const r = rnd(6), s = table('bunker', 8, r), d: Bunker = s.d; let t = 1; while (d.round < 3) { expect(d.lacks).toHaveLength(1); t = alarmParty(s, t)!; tickParty(s, t, r); } expect(d.lacks).toHaveLength(2); expect(new Set(d.lacks).size).toBe(2); run(s, r); const q = table('bunker', 8, r, { radio: false }); run(q, r); expect((q.d as Bunker).lacks).toHaveLength(1); });
it('durak: nobody learns who holds a card to add', () => { const r = rnd(1), s = table('durak', 3, r), d: Durak = s.d; Object.assign(d, { trump: 35, atk: 'p1', def: 'p2', max: 5, table: [[0, 1]], passed: [], hands: { p1: [9, 3], p2: [12, 13, 14], p3: [18, 22] } }); expect(need(s)).toHaveLength(2); expect(viewParty(s, 'p1', () => true).must).toEqual(['p1']); expect(viewParty(s, 'p2', () => true).must).toEqual([]); });
/** A table of Mafia in its first night, with everybody found by role. */
const dark = (n: number, seed: number, opts = {}) => { const r = rnd(seed), s = table('mafia', n, r, opts), d: Mafia = s.d, by = (x: string) => s.players.find((p) => d.roles[p.id] === x)!; for (const p of s.players) actParty(s, p.id, { t: 'ok' }, 1, r); const go = (x: string, id: string, more = {}) => actParty(s, by(x).id, { t: 'pick', id, ...more }, 2, r); return { r, s, d, by, go }; };
it('mafia: every role has its place at the biggest table', () => {
  for (const n of [5, 7, 10, 12, 15]) { const l = Object.values((table('mafia', n, rnd(n)).d as Mafia).roles); expect(l).toHaveLength(n); expect(l.filter(bad)).toHaveLength(gangOf(n)); expect(l.filter((x) => x === 'town').length).toBeGreaterThanOrEqual(2); for (const [x, from] of Object.entries(FROM)) expect(l.includes(x as any), x + n).toBe(n >= from); }
  expect(Object.values((table('mafia', 15, rnd(1), { lawyer: false, maniac: false }).d as Mafia).roles)).not.toContain('maniac');
});
it('mafia: the lawyer hides one person from every check, and the answers wait for the lawyer', () => {
  const { s, d, by, go, r } = dark(13, 5), t = by('town'); go('sheriff', by('don').id); expect(d.known[by('sheriff').id]).toBeUndefined(); expect(() => go('journalist', by('don').id, { b: by('don').id })).toThrow(); go('journalist', by('don').id, { b: t.id });
  go('doctor', by('doctor').id); go('lover', by('doctor').id); go('guard', by('doctor').id); go('maniac', t.id); go('mafia', t.id); go('don', t.id); expect(s.phase).toBe('night'); expect((viewParty(s, by('don').id, () => true).d as any).night[by('lawyer').id]).toBeUndefined(); go('lawyer', by('don').id);
  expect(d.known[by('sheriff').id]).toEqual([{ id: by('don').id, yes: false, role: 'town' }]); expect(d.pairs![by('journalist').id]).toEqual([{ a: by('don').id, b: t.id, same: true }]); const see = viewParty(s, t.id, () => true).d as any; expect([see.pairs, see.known, see.second, see.gun]).toEqual([{ [t.id]: [] }, { [t.id]: [] }, '', false]);
  tickParty(s, s.deadline, r); expect(d.fell).toMatchObject({ id: t.id, how: 'night' }); expect(d.fell!.also).toBeUndefined();
});
it('mafia: the bodyguard dies for somebody else, and the maniac kills alone', () => {
  const { s, d, by, go, r } = dark(13, 9), t = by('town'), x = by('journalist'); go('journalist', t.id, { b: by('don').id }); go('sheriff', by('maniac').id, { gun: true }); go('doctor', by('doctor').id); go('lover', by('doctor').id); go('guard', t.id); go('maniac', x.id); go('mafia', t.id); go('don', t.id); go('lawyer', by('lawyer').id);
  const g = by('guard'), m = by('maniac'); tickParty(s, s.deadline, r); expect(t.out).toBe(false); expect(d.fell).toMatchObject({ id: g.id, how: 'night', also: x.id, third: m.id, knife: x.id, shot: m.id, guard: true }); expect([g.out, x.out, m.out]).toEqual([true, true, true]);
});
it('mafia: the narrator calls only the roles that are still here', () => {
  const { s, d, by } = dark(15, 4), up = () => (viewParty(s, by('town').id, () => true).d as any).awake as string[]; expect(up()).toEqual(['mafia', 'lawyer', 'sheriff', 'doctor', 'journalist', 'lover', 'guard', 'maniac']);
  for (const x of ['doctor', 'sheriff', 'maniac']) by(x).out = true; expect(up()).toEqual(['mafia', 'lawyer', 'journalist', 'lover', 'guard']); for (const p of s.players) if (bad(d.roles[p.id]) && d.roles[p.id] !== 'lawyer') p.out = true; expect(up()).toEqual(['mafia', 'journalist', 'lover', 'guard']);
});
it('mafia: the avenger takes along one of those who voted', () => {
  const { s, d, by, r } = dark(8, 3); s.phase = 'vote'; d.votes = {}; const a = by('avenger'), l = s.players.filter((p) => p !== a), [x, y, z] = l; for (const p of l) actParty(s, p.id, { t: 'vote', id: p === z ? x.id : a.id }, 5, r); actParty(s, a.id, { t: 'vote', id: '' }, 5, r);
  tickParty(s, s.deadline, r); tickParty(s, s.deadline, r); expect(s.phase).toBe('words'); expect(() => actParty(s, a.id, { t: 'take', id: z.id }, 6, r)).toThrow(); actParty(s, a.id, { t: 'take', id: y.id }, 6, r); expect((viewParty(s, x.id, () => true).d as any).take).toBe(''); actParty(s, a.id, { t: 'done' }, 7, r); expect(d.fell).toMatchObject({ id: a.id, how: 'vote', also: y.id }); expect([a.out, y.out, z.out]).toEqual([true, true, false]);
});
it('mafia: the maniac wins one against one, and the last lawyer chooses the victim', () => {
  const { s, d, by, go, r } = dark(12, 7), keep = [by('maniac'), by('town'), by('lawyer')]; for (const p of s.players) if (!keep.includes(p)) p.out = true; expect(() => go('lawyer', by('lawyer').id)).toThrow(); go('lawyer', keep[1].id); go('maniac', keep[1].id); tickParty(s, s.deadline, r); tickParty(s, s.deadline, r); expect([s.status, d.winner]).toEqual(['done', 'maniac']); expect(s.players.filter((p) => p.place === 1)).toEqual([keep[0]]);
});

it('another round: the room opens again with the people who are still here, and friends can join', () => {
  const r = rnd(5), s = table('durak', 4, r, { shift: true }); run(s, r); expect(s.status).toBe('done'); s.players[1].bot = true; s.players[0].quit = 1; const gone = s.players[2].id, n = rematchParty(s, 'p1', (p) => p.id !== gone);
  expect([n.status, n.code, n.host, n.opts.shift, n.d]).toEqual(['lobby', s.code, 'p1', true, null]); expect(n.game).not.toBe(s.game); expect(n.players.map((p) => p.id)).toEqual(s.players.filter((p) => p.bot || p.id !== gone).map((p) => p.id)); expect(n.players.every((p) => !p.out && !p.place && !p.quit)).toBe(true);
  const friend = joinParty(n, 99, 'Friend'); expect(n.players.filter((p) => p.id === friend.id)).toHaveLength(1); actParty(n, 'p1', { t: 'start' }, 9e6, r); run(n, r); expect(n.status).toBe('done');
});

it('prizes: the best liar hid longest with the fewest votes, the sharpest eye voted right most often', () => {
  const roles = { a: 'mafia', b: 'don', c: 'sheriff', d: 'town', e: 'town' } as const, page = (votes: Record<string, string>, out: string) => ({ day: 1, hit: '', saved: '', votes, out }), l = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, out: id === 'b' }));
  expect(awards(roles, [page({ a: 'd', b: 'd', c: 'b', d: 'b', e: 'a' }, ''), page({ a: 'b', b: 'c', c: 'b', d: 'e', e: 'b' }, 'b')], l)).toEqual([{ k: 'liar', id: 'a', n: 2, of: 1 }, { k: 'eye', id: 'c', n: 2, of: 2 }]);
  expect(awards(roles, [page({}, '')], l)).toEqual([]); // nobody has earned anything when there was no vote
});
describe('Above the Clouds', () => {
  const go = (n: number, r: () => number, opts = {}) => { const s = table('clouds', n, r, opts); for (const p of s.players) actParty(s, p.id, { t: 'ok' }, 1, r); return s; };
  it('both boards are walked the same way and every dream has its own square', () => { expect(CITY).toHaveLength(26); expect(SKY).toHaveLength(26); expect(new Set(DREAMS.map(dreamAt)).size).toBe(DREAMS.length); for (const k of DREAMS) expect(SKY[dreamAt(k)]).toBe('dream'); });
  it('a payday gives salary and income and takes the bills', () => { const r = rnd(2), s = go(2, r), d: Clouds = s.d, u = d.p[d.turn]; u.pos = 25; u.cash = 1000; const m = monthly(u); expect(m).toBe(u.salary - billsOf(u)); actParty(s, d.turn, { t: 'roll' }, 2, () => 0); expect(u.pos).toBe(0); expect(u.cash).toBe(1000 + m); expect(s.phase).toBe('show'); });
  it('an offer costs the first payment and then pays every month', () => {
    const r = rnd(4), s = go(3, r), d: Clouds = s.d, id = d.turn, u = d.p[id]; u.pos = 0; u.cash = 20000; actParty(s, id, { t: 'roll' }, 2, () => 0); expect(s.phase).toBe('deal'); const x = d.offers[0], g = gainOf(u);
    expect(() => actParty(s, s.players.find((p) => p.id !== id)!.id, { t: 'buy', at: 0 }, 3, r)).toThrow(); actParty(s, id, { t: 'buy', at: 0 }, 3, r); expect(u.cash).toBe(20000 - x.down); expect(gainOf(u)).toBe(g + x.gain); expect(() => actParty(s, id, { t: 'buy', at: 1 }, 4, r)).toThrow();
  });
  it('an offer can be sold to another player, who may say no', () => {
    const r = rnd(6), s = go(3, r), d: Clouds = s.d, id = d.turn, q = s.players.find((p) => p.id !== id)!.id, u = d.p[id]; u.cash = 20000; d.p[q].cash = 20000; actParty(s, id, { t: 'roll' }, 2, () => 0); const x = d.offers[1];
    actParty(s, id, { t: 'hand', at: 1, id: q, fee: 500 }, 3, r); expect(need(s).map((p) => p.id)).toEqual([q]); actParty(s, q, { t: 'no' }, 4, r); expect(s.phase).toBe('deal'); expect(() => actParty(s, id, { t: 'hand', at: 1, id: q, fee: 500 }, 5, r)).toThrow();
    const z = s.players.find((p) => p.id !== id && p.id !== q)!.id; d.p[z].cash = 20000; actParty(s, id, { t: 'hand', at: 1, id: z, fee: 500 }, 6, r); actParty(s, z, { t: 'yes' }, 7, r); expect(u.cash).toBe(20500); expect(d.p[z].cash).toBe(20000 - 500 - x.down); expect(d.p[z].own[0].k).toBe(x.k);
    const a = go(2, rnd(7)), e: Clouds = a.d, w = e.p[e.turn]; w.cash = 100; actParty(a, e.turn, { t: 'roll' }, 2, () => 0); const y = e.offers[0], lack = Math.ceil((y.down - w.cash) / 500) * 500; expect(() => actParty(a, e.turn, { t: 'buy', at: 0, loan: lack - 500 }, 3, r)).toThrow(); expect([w.loan, w.cash]).toEqual([0, 100]); actParty(a, e.turn, { t: 'buy', at: 0, loan: lack }, 3, r); expect([w.loan, w.cash]).toEqual([lack, 100 + lack - y.down]);
  });
  it('the number of a message (i) never decides what is bought', () => { const r = rnd(4), s = go(2, r), d: Clouds = s.d, id = d.turn; d.p[id].cash = 50000; actParty(s, id, { t: 'roll', i: 7 }, 2, () => 0); const x = d.offers[1]; actParty(s, id, { t: 'buy', at: 1, i: 8 }, 3, r); expect(d.p[id].own[0].k).toBe(x.k); });
  it('a loan raises the bills and has a limit', () => { const r = rnd(8), s = go(2, r), d: Clouds = s.d, u = d.p[d.turn], b = billsOf(u), c = u.cash; actParty(s, d.turn, { t: 'borrow', n: 1000 }, 2, r); expect(u.cash).toBe(c + 1000); expect(billsOf(u)).toBe(b + 80); expect(() => actParty(s, d.turn, { t: 'borrow', n: 750 }, 2, r)).toThrow(); expect(() => actParty(s, d.turn, { t: 'borrow', n: maxLoan(u) }, 2, r)).toThrow(); actParty(s, d.turn, { t: 'repay', k: 'loan', n: 1000 }, 2, r); expect(billsOf(u)).toBe(b); });
  it('a bill nobody can pay ends in a loan, a sale or a fresh start, never below zero', () => { const r = rnd(9), s = go(2, r), u = (s.d as Clouds).p.p1; u.cash = 100; expect(pay(u, 600)).toBe('loan'); expect(u.cash).toBe(0); u.loan = maxLoan(u); u.own = [{ n: 1, k: 'room', t: 'home', price: 9000, down: 1200, gain: 160 }]; expect(pay(u, 600)).toBe('sold'); expect(u.cash).toBe(600); u.cash = 0; expect(pay(u, 600)).toBe('fresh'); expect(u.cash).toBe(0); expect(u.loan).toBeLessThan(maxLoan(u)); });
  it('income above the bills lifts a player, and the first to reach the dream wins', () => {
    const r = rnd(10), s = go(2, r), d: Clouds = s.d, id = d.turn, u = d.p[id]; u.own = [{ n: 1, k: 'villa', t: 'home', price: 90000, down: 10000, gain: billsOf(u) }]; u.pos = 4; actParty(s, id, { t: 'roll' }, 2, () => 0); tickParty(s, s.deadline, r); expect(s.phase).toBe('rise'); expect(u.up).toBe(true); tickParty(s, s.deadline, r); expect([s.phase, d.turn]).toEqual(['roll', id]);
    u.cash = d.dreamCost + 5; u.pos = (dreamAt(u.dream) + 25) % 26; actParty(s, id, { t: 'roll' }, s.deadline - 9, () => 0.99); expect(s.phase).toBe('won'); tickParty(s, s.deadline, r); expect(s.status).toBe('done'); expect(s.players.find((p) => p.id === id)!.place).toBe(1); expect(u.cash).toBe(5);
  });
});
