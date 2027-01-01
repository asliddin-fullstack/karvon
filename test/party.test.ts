import { describe, expect, it } from 'vitest';
import { actParty, countMs, alarmParty, joinParty, LIMIT, KINDS, newParty, tickParty, viewParty, need, type Kind, type Party } from '../src/shared/party';
import { beats, canAdd, type Durak } from '../src/shared/party/durak';
import { beatsAll, canLead, combo, force, points, type Burkozel } from '../src/shared/party/burkozel';
import { bad, type Mafia } from '../src/shared/party/mafia';
import { leaving, type Bunker } from '../src/shared/party/bunker';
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
it('the night: the doctor saves, the detective learns, the dead are silent', () => {
  const r = rnd(3), s = table('mafia', 8, r, { sheriff: false }), d: Mafia = s.d; for (const p of s.players) actParty(s, p.id, { t: 'ok' }, 1, r); expect(s.phase).toBe('night');
  const by = (x: string) => s.players.find((p) => d.roles[p.id] === x)!, t = by('town'), gang = s.players.filter((p) => bad(d.roles[p.id])); expect(viewParty(s, t.id, () => true).hears).toEqual([]); expect(viewParty(s, gang[0].id, () => true).hears).toHaveLength(2); expect(viewParty(s, t.id, () => true).must).toEqual([]);
  expect(() => actParty(s, t.id, { t: 'pick', id: gang[0].id }, 2, r)).toThrow(); for (const g of gang) actParty(s, g.id, { t: 'pick', id: t.id }, 2, r); actParty(s, by('doctor').id, { t: 'pick', id: t.id }, 2, r); actParty(s, by('detective').id, { t: 'pick', id: gang[0].id }, 2, r);
  expect(s.phase).toBe('night'); tickParty(s, s.deadline, r); // the night takes a moment to end
  expect(s.phase).toBe('morning'); expect(t.out).toBe(false); expect(d.fell?.how).toBe('saved'); expect(d.known[by('detective').id]).toEqual([{ id: gang[0].id, yes: true }]);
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
it('mafia: the vote is open and can be changed, last words are said alone, and the film stays secret', () => {
  const r = rnd(4), s = table('mafia', 6, r, { doctor: false }), d: Mafia = s.d, on = () => true; for (const p of s.players) actParty(s, p.id, { t: 'ok' }, 1, r); let t = 1; while (s.phase !== 'vote') { t = alarmParty(s, t)!; tickParty(s, t, r); }
  const l = s.players.filter((p) => !p.out), [x, y] = l; expect(d.story).toHaveLength(1); expect((viewParty(s, x.id, on).d as any).story).toEqual([]);
  for (const p of l) actParty(s, p.id, { t: 'vote', id: p === x ? y.id : x.id }, t, r); expect([s.phase, s.deadline]).toEqual(['vote', t + 4000]); expect((viewParty(s, y.id, on).d as any).votes[x.id]).toBe(y.id);
  for (const q of [l[2], l[3], l[2]]) { if (q === l[3] || d.votes[y.id] !== q.id) actParty(s, y.id, { t: 'vote', id: d.moved![y.id] ? x.id : q.id }, t + 3000, r); if (d.moved![y.id] === 2) break; } expect(d.votes[y.id]).toBe(x.id); expect(s.deadline).toBe(t + 5000); expect(() => actParty(s, y.id, { t: 'vote', id: l[2].id }, t + 3100, r)).toThrow();
  t = s.deadline; tickParty(s, t, r); expect(s.phase).toBe('count'); expect(() => actParty(s, y.id, { t: 'vote', id: '' }, t, r)).toThrow(); t = s.deadline; tickParty(s, t, r); expect([s.phase, d.speaker, x.out]).toEqual(['words', x.id, false]); expect(viewParty(s, y.id, on).hears).toEqual([]); expect(viewParty(s, x.id, on).hears).toBeNull(); expect(() => actParty(s, y.id, { t: 'done' }, t, r)).toThrow();
  actParty(s, x.id, { t: 'done' }, t, r); expect([s.phase, x.out, d.fell?.id, d.story[0].out]).toEqual(['verdict', true, x.id, x.id]);
});
it('mafia: the sheriff has one bullet, the lover protects', () => {
  const r = rnd(8), s = table('mafia', 9, r), d: Mafia = s.d, all = s.players, by = (x: string) => all.find((p) => d.roles[p.id] === x)!; for (const p of all) actParty(s, p.id, { t: 'ok' }, 1, r); const [boss, mate] = all.filter((p) => bad(d.roles[p.id])), t = by('town'), gun = by('sheriff'), love = by('lover'), eye = by('detective'), doc = by('doctor');
  const night = (hit: string, save: string, kiss: string, aim: string, now: number) => { for (const g of [boss, mate]) if (!g.out) actParty(s, g.id, { t: 'pick', id: hit }, now, r); actParty(s, doc.id, { t: 'pick', id: save }, now, r); actParty(s, love.id, { t: 'pick', id: kiss }, now, r); actParty(s, eye.id, { t: 'pick', id: boss.id }, now, r); if (!d.shot) actParty(s, gun.id, { t: 'pick', id: aim }, now, r); else expect(need(s)).toEqual([]); tickParty(s, s.deadline, r); };
  expect(() => actParty(s, love.id, { t: 'pick', id: love.id }, 1, r)).toThrow(); expect(() => actParty(s, gun.id, { t: 'pick', id: gun.id }, 1, r)).toThrow();
  night(t.id, doc.id, t.id, '', 2); expect(d.fell).toMatchObject({ how: 'saved', by: 'lover' }); expect(d.shot).toBeFalsy(); expect((viewParty(s, t.id, () => true).d as any).lastLove).toBe('');
  const to = (ph: string) => { let n = 0; while (s.phase !== ph && ++n < 400) { const now = alarmParty(s, s.deadline - 1e6)!; tickParty(s, now, r); } }; to('vote'); for (const p of all) if (!p.out) actParty(s, p.id, { t: 'vote', id: '' }, s.deadline - 9000, r); tickParty(s, s.deadline, r); to('night'); expect(d.day).toBe(2);
  expect(() => actParty(s, love.id, { t: 'pick', id: t.id }, 1, r)).toThrow(); const now = s.deadline - 30000; night(t.id, eye.id, eye.id, mate.id, now); expect(d.fell).toMatchObject({ id: t.id, how: 'night', also: mate.id }); expect([t.out, mate.out, d.shot]).toEqual([true, true, true]); expect(d.story[1]).toMatchObject({ hit: t.id, shot: mate.id });
});
it('mafia: new roles need a bigger table, and the host picks the place', () => { const roles = (n: number) => Object.values((table('mafia', n, rnd(2)).d as Mafia).roles); expect(roles(6)).not.toContain('sheriff'); expect(roles(7)).toContain('sheriff'); expect(roles(8)).not.toContain('lover'); expect(roles(9)).toContain('lover'); const s = newParty('mafia', 'ABCDEF', {}), p = joinParty(s, 1, 'Ann'); actParty(s, p.id, { t: 'set', place: 'train' }, 0, rnd(1)); expect(s.place).toBe('train'); actParty(s, p.id, { t: 'set', place: 'moon' }, 0, rnd(1)); expect(s.place).toBe('train'); });
it('bunker: the radio adds something the shelter lacks', () => { const r = rnd(6), s = table('bunker', 8, r), d: Bunker = s.d; let t = 1; while (d.round < 3) { expect(d.lacks).toHaveLength(1); t = alarmParty(s, t)!; tickParty(s, t, r); } expect(d.lacks).toHaveLength(2); expect(new Set(d.lacks).size).toBe(2); run(s, r); const q = table('bunker', 8, r, { radio: false }); run(q, r); expect((q.d as Bunker).lacks).toHaveLength(1); });
it('durak: nobody learns who holds a card to add', () => { const r = rnd(1), s = table('durak', 3, r), d: Durak = s.d; Object.assign(d, { trump: 35, atk: 'p1', def: 'p2', max: 5, table: [[0, 1]], passed: [], hands: { p1: [9, 3], p2: [12, 13, 14], p3: [18, 22] } }); expect(need(s)).toHaveLength(2); expect(viewParty(s, 'p1', () => true).must).toEqual(['p1']); expect(viewParty(s, 'p2', () => true).must).toEqual([]); });
