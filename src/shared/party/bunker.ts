import { after, alive, clock, countMs, fail, MOVE_MS, finish, note, pick, seatOf, shuffle, type Game, type Party, type Seat } from './core';
/** A card is the number of a line in the lists of texts; a body is [age, woman or man, build]. */
export const PARTS = ['job', 'body', 'health', 'hobby', 'bag', 'fact'] as const;
export type Part = (typeof PARTS)[number];
export const SPECIALS = ['heal', 'newjob', 'swaphealth', 'swapbag', 'look', 'shield', 'double', 'place'] as const;
export type Special = (typeof SPECIALS)[number];
/** What a shelter needs to live: food, medicine, power, safety, and spirit. */
export const NEEDS = ['food', 'medicine', 'power', 'safety', 'spirit'] as const;
export type Need = (typeof NEEDS)[number];
const F = 'food', M = 'medicine', P = 'power', S_ = 'safety', H = 'spirit', _ = '';
export const HELPS: Record<'job' | 'hobby' | 'bag', string[]> = {
  job: [M, F, P, S_, H, F, M, P, S_, H, F, P, M, H, _, _, P, F, S_, H, _, M, P, _], hobby: [F, M, S_, H, P, F, S_, H, _, P, F, H, _, S_, M, H], bag: [F, M, P, S_, H, F, P, S_, M, H, _, F, P, _, S_, H, _, M],
};
/** What each shelter lacks: somebody inside must bring it. */
export const LACKS: Need[] = [F, M, P, H, F, P];
/** How many people a shelter of this size needs for each thing. */
export const each = (seats: number) => (seats < 4 ? 1 : seats < 7 ? 2 : 3);
export const SIZE = { job: 24, health: 16, hobby: 16, bag: 18, fact: 16, disaster: 8, shelter: 6 };
/** Lines of the health list that are an illness; line 0 is perfect health. */
export const ILL = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
export type Hand = Record<Part, number> & { body: number };
export const bodyOf = (n: number) => ({ age: 18 + (n % 60), man: Math.floor(n / 60) % 2 === 1, build: Math.floor(n / 120) % 4 });
export interface Bunker {
  disaster: number; shelter: number; seats: number; hands: Record<string, Partial<Hand>>; open: Record<string, Part[]>; special: Record<string, Special>; used: string[]; round: number; turn: string; went: string[]; opened: boolean;
  ready: string[]; votes: Record<string, string>; among: string[]; shield: string[]; double: string[]; left: number; fell: string; /** What the people inside must bring; the radio may add one more. */ lacks: Need[]; radio: { need: Need; round: number } | null; tale: { need: Need; by: string[] }[] | null; lived: boolean;
}
type S = Party<Bunker>;
export const ROUNDS = 5;
/** In this round the radio brings bad news, and everybody listens for so long. */
export const RADIO = 3, RADIO_MS = 7000;
export const lacksOf = (d: Pick<Bunker, 'lacks' | 'shelter'>): Need[] => d.lacks ?? [LACKS[d.shelter]];
/** How many people leave in each round: the votes come as late as possible. */
export const leaving = (out: number, round: number) => { let n = 0; for (let i = 0; i < out; i++) if (ROUNDS - (i % 4) === round) n++; return n; };
function turn(s: S, now: number, r: () => number) { const d = s.d; d.round++; d.went = []; d.opened = false; d.shield = []; d.double = []; const f = s.players[(d.round - 1) % s.players.length]; d.turn = (f.out ? after(s, f.id) : f).id; s.phase = 'turn'; d.left = Math.min(leaving(s.players.length - Math.floor(s.players.length / 2), d.round), alive(s).length - d.seats); note(s, 'round', { v: d.round }); const news = s.opts.radio && d.round === RADIO; if (news) { d.radio = { need: pick(NEEDS.filter((x) => !lacksOf(d).includes(x)), r), round: d.round }; d.lacks = [...lacksOf(d), d.radio.need]; note(s, 'radio', { v: d.radio.need }); } clock(s, now, MOVE_MS + (news ? RADIO_MS : 0), 1800 + (news ? RADIO_MS : 0)); }
function vote(s: S, now: number, among: string[] = []) { const d = s.d; d.votes = {}; d.among = among; s.phase = 'vote'; clock(s, now, 45000, 1400); }
function next(s: S, now: number, r: () => number) {
  const d = s.d; if (alive(s).length <= d.seats) d.left = 0; if (d.left > 0) return vote(s, now); if (d.round < ROUNDS) return turn(s, now, r); if (alive(s).length > d.seats) { d.left = alive(s).length - d.seats; return vote(s, now); }
  const inside = alive(s); d.tale = NEEDS.map((need) => ({ need, by: inside.filter((p) => (['job', 'hobby', 'bag'] as const).some((k) => HELPS[k][d.hands[p.id][k]!] === need)).map((p) => p.id) })); const ok = d.tale.filter((x) => x.by.length >= each(d.seats)).map((x) => x.need); d.lived = ok.length >= 3 && lacksOf(d).every((x) => ok.includes(x));
  for (const p of s.players) p.place = p.out ? d.seats + 1 : 1; finish(s);
}
/** The votes are opened one after another. */
function show(s: S, now: number) { s.phase = 'count'; clock(s, now, countMs(Object.values(s.d.votes).filter(Boolean).length)); }
function count(s: S, now: number, r: () => number) {
  const d = s.d, n = new Map<string, number>(); for (const [k, v] of Object.entries(d.votes)) if (v) n.set(v, (n.get(v) ?? 0) + (d.double.includes(k) ? 2 : 1)); const most = Math.max(0, ...n.values());
  let l = [...n].filter((x) => x[1] === most).map((x) => x[0]).filter((id) => !d.shield.includes(id)); if (!l.length) l = alive(s).filter((p) => !d.shield.includes(p.id)).map((p) => p.id); if (!l.length) l = alive(s).map((p) => p.id);
  if (l.length > 1 && !d.among.length) { note(s, 'again'); return vote(s, now, l); } // one more vote between these, then a lot decides
  const id = l.length > 1 ? pick(l, r) : l[0]; seatOf(s, id).out = true; d.fell = id; d.left--; note(s, 'exile', { p: id }); s.phase = 'verdict'; clock(s, now, 9500);
}
const able = (d: Bunker, x: Special, q?: Seat) => !['swaphealth', 'swapbag', 'look'].includes(x) || (!!q && !q.out);
export const bunker: Game = {
  start(s: S, now, r) {
    const n = s.players.length, deal = (k: keyof typeof SIZE) => shuffle(Array.from({ length: SIZE[k] }, (_x, i) => i), r), job = deal('job'), hobby = deal('hobby'), bag = deal('bag'), fact = deal('fact'), sp: Special[] = shuffle([...SPECIALS], r); while (sp.length < n) sp.push(pick(SPECIALS.slice(0, 7), r));
    s.d = { disaster: Math.floor(r() * SIZE.disaster), shelter: Math.floor(r() * SIZE.shelter), lacks: [], radio: null, seats: Math.floor(n / 2), hands: {}, open: {}, special: {}, used: [], round: 0, turn: '', went: [], opened: false, ready: [], votes: {}, among: [], shield: [], double: [], left: 0, fell: '', tale: null, lived: false };
    s.players.forEach((p, i) => { s.d.hands[p.id] = { job: job[i], body: Math.floor(r() * 480), health: r() < 0.3 ? Math.floor(r() * 3) : Math.floor(r() * SIZE.health), hobby: hobby[i], bag: bag[i], fact: fact[i] }; s.d.open[p.id] = []; if (s.opts.special) s.d.special[p.id] = sp[i]; });
    s.d.lacks = [LACKS[s.d.shelter]]; s.phase = 'story'; clock(s, now, 50000, 6000);
  },
  move(s: S, p, m, now, r) {
    const d = s.d; if (p.out) fail();
    if (s.phase === 'story' && m.t === 'ok') { if (!d.ready.includes(p.id)) d.ready.push(p.id); if (d.ready.length === s.players.length) turn(s, now, r); return; }
    if (m.t === 'special') {
      const x = d.special[p.id], q = m.id ? seatOf(s, m.id) : undefined; if (!x || d.used.includes(p.id) || !['turn', 'vote'].includes(s.phase) || !able(d, x, q) || q === p) fail();
      const a = d.hands[p.id], b = q && d.hands[q.id], swap = (k: Part) => { [a[k], b![k]] = [b![k], a[k]]; for (const z of [p, q!]) if (!d.open[z.id].includes(k)) d.open[z.id].push(k); };
      if (x === 'heal') { a.health = 0; if (!d.open[p.id].includes('health')) d.open[p.id].push('health'); } if (x === 'newjob') { const had = new Set(Object.values(d.hands).map((h) => h.job)), l = Array.from({ length: SIZE.job }, (_x, i) => i).filter((i) => !had.has(i)); a.job = pick(l, r); }
      if (x === 'swaphealth') swap('health'); if (x === 'swapbag') swap('bag'); if (x === 'look') { const l = PARTS.filter((k) => !d.open[q!.id].includes(k)); if (!l.length) fail('player'); d.open[q!.id].push(pick(l, r)); }
      if (x === 'shield') d.shield.push(p.id); if (x === 'double') d.double.push(p.id); if (x === 'place') { d.seats++; d.left = Math.min(d.left, alive(s).length - d.seats); }
      d.used.push(p.id); note(s, 'special', { p: p.id, q: q?.id, v: x }); if (s.phase === 'vote' && d.left < 1) next(s, now, r); return;
    }
    if (s.phase === 'turn' && d.turn === p.id) {
      if (m.t === 'open' && !d.opened) { const k = m.k as Part; if (!PARTS.includes(k) || d.open[p.id].includes(k) || (d.round === 1 && k !== 'job' && !d.open[p.id].includes('job'))) fail('card'); d.open[p.id].push(k); d.opened = true; note(s, 'opened', { p: p.id, v: k }); s.botAt = now + 2600; return; }
      if (m.t === 'done' && (d.opened || d.open[p.id].length === PARTS.length)) { d.went.push(p.id); d.opened = false; const n = after(s, p.id); if (d.went.includes(n.id)) return next(s, now, r); d.turn = n.id; return clock(s, now, undefined, 1800); }
    }
    if (s.phase === 'vote' && m.t === 'vote' && !(p.id in d.votes)) { const q = seatOf(s, m.id); if (q === p || q.out || d.shield.includes(q.id) || (d.among.length && !d.among.includes(q.id))) fail('player'); d.votes[p.id] = q.id; if (!this.need(s).length) show(s, now); return; }
    fail();
  },
  need(s: S) {
    const d = s.d; if (s.phase === 'story') return s.players.filter((p) => !d.ready.includes(p.id)); if (s.phase === 'turn') return alive(s).filter((p) => p.id === d.turn);
    return s.phase === 'vote' ? alive(s).filter((p) => !(p.id in d.votes) && alive(s).some((q) => q !== p && !d.shield.includes(q.id) && (!d.among.length || d.among.includes(q.id)))) : [];
  },
  time(s: S, now, r) { if (s.phase === 'verdict') next(s, now, r); else if (s.phase === 'vote') show(s, now); else if (s.phase === 'count') count(s, now, r); },
  idle(s: S, p, r) {
    const d = s.d; if (s.phase === 'story') return { t: 'ok' };
    if (s.phase === 'turn') {
      const shut = PARTS.filter((k) => !d.open[p.id].includes(k)); if (!d.opened && shut.length) { const good = shut.filter((k) => k !== 'health' || !ILL.includes(d.hands[p.id].health!)); return { t: 'open', k: shut.includes('job') ? 'job' : pick(good.length ? good : shut, r) }; }
      const x = d.special[p.id]; if (p.bot && x && !d.used.includes(p.id) && d.round > 1 && r() < 0.25) { const q = pick(alive(s).filter((z) => z !== p), r); if (!(x === 'look' && d.open[q.id].length === PARTS.length)) return { t: 'special', id: ['swaphealth', 'swapbag', 'look'].includes(x) ? q.id : undefined }; }
      return { t: 'done' };
    }
    const l = alive(s).filter((q) => q !== p && !d.shield.includes(q.id) && (!d.among.length || d.among.includes(q.id)));
    const worthOf = (q: Seat) => { const h = d.hands[q.id], o = d.open[q.id]; let n = r() * 1.6; for (const k of ['job', 'hobby', 'bag'] as const) if (o.includes(k) && HELPS[k][h[k]!]) n += (k === 'job' ? 2 : 1) + (lacksOf(d).includes(HELPS[k][h[k]!] as Need) ? 1.5 : 0); if (o.includes('health') && ILL.includes(h.health!)) n -= 2; if (o.includes('body') && bodyOf(h.body!).age > 62) n -= 1; return n; };
    const w = new Map(l.map((q) => [q.id, worthOf(q)])); return { t: 'vote', id: l.reduce((a, b) => (w.get(b.id)! < w.get(a.id)! ? b : a)).id };
  },
  view(s: S, id) {
    const d = s.d, all = s.phase === 'done';
    return { ...d, hands: Object.fromEntries(Object.entries(d.hands).map(([k, h]) => [k, all || k === id ? h : Object.fromEntries(d.open[k].map((x) => [x, h[x]]))])), special: Object.fromEntries(Object.entries(d.special).filter(([k]) => all || k === id || d.used.includes(k))), votes: s.phase === 'vote' ? Object.fromEntries(Object.keys(d.votes).map((k) => [k, k === id ? d.votes[k] : ''])) : d.votes };
  },
};
