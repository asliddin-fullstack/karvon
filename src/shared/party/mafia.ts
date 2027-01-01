import { after, alive, auto, clock, fail, finish, MIND_MS, note, pick, RESULT_MS, seatOf, shuffle, type Game, type Party, type Seat } from './core';
export type Role = 'mafia' | 'don' | 'detective' | 'doctor' | 'sheriff' | 'lover' | 'town';
/** These two join only a bigger table, otherwise nobody would be a simple citizen. */
export const FROM = { sheriff: 7, lover: 9 };
export interface Mafia {
  roles: Record<string, Role>; day: number; /** Night choices, by player. */ night: Record<string, string>; /** What the detective and the don found out. */ known: Record<string, { id: string; yes: boolean }[]>; lastSave: string; /** Whom the lover visited last. */ lastLove?: string; /** The sheriff has used the only bullet. */ shot?: boolean;
  ready: string[]; speaker: string; spoken: string[]; accused: Record<string, string>; votes: Record<string, string>; /** How often each player has changed the vote today. */ moved?: Record<string, number>; /** How often each player has been right in public; computer players listen to this. */ trust: Record<string, number>; /** Who left last, and how. */ fell: { id: string; how: 'night' | 'vote' | 'none' | 'saved' | 'shot'; /** Somebody else died in the same night, by the sheriff's hand. */ also?: string; /** Who saved the victim. */ by?: 'doctor' | 'lover'; /** Which film is shown. */ n?: number } | null; winner: 'town' | 'mafia' | '';
  reel: number; /** What happened each day, for the film at the end; secret until then. */ story: { day: number; hit: string; saved: string; shot?: string; votes: Record<string, string>; out: string }[];
}
type S = Party<Mafia>;
/** How many different films there are for a death in the night. */
export const FILMS = 4;
/** How often one person may change the vote. */
export const CHANGES = 2;
export const bad = (r?: Role) => r === 'mafia' || r === 'don';
export const gangOf = (n: number) => (n < 8 ? 1 : n < 12 ? 2 : 3);
const gang = (s: S) => alive(s).filter((p) => bad(s.d.roles[p.id]));
const busy = (s: S, p: Seat) => s.d.roles[p.id] !== 'town' && !(p.id in s.d.night) && !(s.d.roles[p.id] === 'sheriff' && s.d.shot);
function won(s: S): boolean {
  const m = gang(s).length, t = alive(s).length - m; if (m && m < t) return false;
  s.d.winner = m ? 'mafia' : 'town'; const win = (p: Seat) => bad(s.d.roles[p.id]) === (m > 0), n = s.players.filter(win).length;
  for (const p of s.players) p.place = win(p) ? 1 : n + 1; finish(s); return true;
}
function night(s: S, now: number) { s.phase = 'night'; s.d.day++; s.d.night = {}; note(s, 'night', { v: s.d.day }); (s.d.story ??= []).push({ day: s.d.day, hit: '', saved: '', votes: {}, out: '' }); clock(s, now, 45000, 7000); }
const page = (s: S) => s.d.story?.at(-1) ?? { day: 0, hit: '', saved: '', votes: {}, out: '' };
/** The one with most voices; null when nobody has more than the others. */
function top(votes: string[]): string | null { const n = new Map<string, number>(); for (const v of votes) n.set(v, (n.get(v) ?? 0) + 1); const l = [...n].sort((a, b) => b[1] - a[1]); return l[0] && l[0][1] !== l[1]?.[1] ? l[0][0] : null; }
function morning(s: S, now: number, r: () => number) {
  const d = s.d, g = gang(s), picks = g.map((p) => d.night[p.id]).filter(Boolean), don = g.find((p) => d.roles[p.id] === 'don'), by = (x: Role) => alive(s).find((p) => d.roles[p.id] === x);
  const hit = top(picks) ?? (don && d.night[don.id]) ?? (picks.length ? pick(picks, r) : ''), doc = by('doctor'), save = doc ? d.night[doc.id] ?? '' : '', heart = by('lover'), love = heart ? d.night[heart.id] ?? '' : '', gun = by('sheriff'), aim = gun ? d.night[gun.id] ?? '' : ''; d.lastSave = save; d.lastLove = love; if (aim) d.shot = true;
  const safe = (x: string) => !!x && (x === save || x === love), dead = hit && !safe(hit) ? hit : '', shot = aim && aim !== dead && !safe(aim) ? aim : '';
  s.phase = 'morning'; clock(s, now, dead && shot ? 14200 : 10800); d.ready = [];
  if (hit) page(s)[dead ? 'hit' : 'saved'] = hit; if (shot) page(s).shot = shot;
  if (!dead && !shot) { d.fell = hit ? { id: '', how: 'saved', by: hit === save ? 'doctor' : 'lover' } : { id: '', how: 'none' }; note(s, 'quiet'); return; }
  d.fell = { id: dead || shot, how: dead ? 'night' : 'shot', n: ((d.reel ?? 0) + d.day) % FILMS, ...(dead && shot ? { also: shot } : {}) };
  for (const [x, k] of [[dead, 'killed'], [shot, 'shot']]) if (x) { seatOf(s, x).out = true; note(s, k, { p: x, v: s.opts.reveal ? d.roles[x] : '' }); }
}
function talk(s: S, now: number) {
  const d = s.d; d.spoken = []; d.accused = {}; d.votes = {}; d.moved = {}; s.phase = 'talk';
  const first = s.players[(d.day - 1) % s.players.length]; d.speaker = (first.out ? after(s, first.id) : first).id; clock(s, now, undefined, 2200); // another player opens each day
}
/** The vote is over: the camera goes to the one the town has chosen. */
function count(s: S, now: number) { s.phase = 'count'; page(s).votes = { ...s.d.votes }; clock(s, now, RESULT_MS); }
/** Whoever has to go speaks once more, alone in the light. */
function words(s: S, now: number) { const id = top(Object.values(s.d.votes).filter(Boolean)); if (!id) return verdict(s, now); s.phase = 'words'; s.d.speaker = id; clock(s, now, auto(seatOf(s, id)) ? 6000 : 13000); }
function verdict(s: S, now: number) {
  const d = s.d, id = top(Object.values(d.votes).filter(Boolean)); s.phase = 'verdict'; clock(s, now, id ? 7800 : 4500);
  if (!id) { d.fell = { id: '', how: 'none' }; note(s, 'tie'); return; }
  seatOf(s, id).out = true; page(s).out = id; d.fell = { id, how: 'vote' };
  if (s.opts.reveal) for (const l of [d.votes, d.accused]) for (const [k, v] of Object.entries(l)) if (v === id) d.trust[k] = (d.trust[k] ?? 0) + (bad(d.roles[id]) ? 1.5 : -0.7);
  note(s, 'voted', { p: id, v: s.opts.reveal ? d.roles[id] : '' });
}
export const mafia: Game = {
  start(s: S, now, r) {
    const n = s.players.length, g = gangOf(n), l: Role[] = Array(n).fill('town'); for (let i = 0; i < g; i++) l[i] = 'mafia'; if (s.opts.don && g > 1) l[0] = 'don'; l[g] = 'detective'; let i = g + 1; if (s.opts.doctor) l[i++] = 'doctor'; for (const x of ['sheriff', 'lover'] as const) if (s.opts[x] && n >= FROM[x]) l[i++] = x; shuffle(l, r);
    s.d = { roles: Object.fromEntries(s.players.map((p, i) => [p.id, l[i]])), day: 0, night: {}, known: {}, lastSave: '', ready: [], speaker: '', spoken: [], accused: {}, votes: {}, trust: {}, fell: null, winner: '', reel: Math.floor(r() * FILMS), story: [] };
    s.phase = 'roles'; clock(s, now, 32000, 3000);
  },
  move(s: S, p, m, now, r) {
    const d = s.d; if (p.out) fail(); const at = (): Seat => { const q = seatOf(s, m.id); if (q.out) fail('player'); return q; };
    if (s.phase === 'roles' && m.t === 'ok') { if (!d.ready.includes(p.id)) d.ready.push(p.id); if (d.ready.length === s.players.length) night(s, now); return; }
    if (s.phase === 'night' && m.t === 'pick') {
      if (!busy(s, p)) fail(); const role = d.roles[p.id], rest = () => { if (!alive(s).some((x) => busy(s, x))) clock(s, now, 2800); };
      if (role === 'sheriff' && m.id === '') { d.night[p.id] = ''; return rest(); } // keeps the bullet
      const q = at(); if ((role === 'sheriff' || role === 'lover') && q === p) fail('player'); if (role === 'lover' && q.id === d.lastLove) fail('player');
      if (bad(role) && bad(d.roles[q.id])) fail('player'); if (role === 'detective' && q === p) fail('player'); if (role === 'doctor' && q.id === d.lastSave) fail('player');
      d.night[p.id] = q.id; if (role === 'detective') (d.known[p.id] ??= []).push({ id: q.id, yes: bad(d.roles[q.id]) }); // learns it at once
      return rest();
    }
    if (s.phase === 'talk' && d.speaker === p.id) {
      if (m.t === 'accuse') { const q = at(); if (q === p) fail('player'); d.accused[p.id] = q.id; note(s, 'accuse', { p: p.id, q: q.id }); return; }
      if (m.t === 'done') { d.spoken.push(p.id); const n = after(s, p.id); if (d.spoken.includes(n.id)) { s.phase = 'vote'; return clock(s, now, 40000, 1500); } d.speaker = n.id; return clock(s, now, undefined, 2200); }
    }
    if (s.phase === 'vote' && m.t === 'vote') { // everybody sees every vote at once, and may think again twice
      const id: string = m.id ? at().id : '', had = p.id in d.votes; if (id === p.id) fail('player'); if (had) { if (d.votes[p.id] === id) return; const n = (d.moved ??= {})[p.id] ?? 0; if (n >= CHANGES) fail('player'); d.moved[p.id] = n + 1; delete d.votes[p.id]; }
      d.votes[p.id] = id; if (!alive(s).every((x) => x.id in d.votes)) return; if (!had) clock(s, now, MIND_MS); else s.deadline = Math.max(s.deadline, now + MIND_MS / 2); return;
    }
    if (s.phase === 'words' && m.t === 'done' && d.speaker === p.id) return verdict(s, now);
    fail();
  },
  need(s: S) {
    const d = s.d; if (s.phase === 'roles') return s.players.filter((p) => !d.ready.includes(p.id)); if (s.phase === 'night') return alive(s).filter((p) => busy(s, p));
    if (s.phase === 'talk') return alive(s).filter((p) => p.id === d.speaker); return s.phase === 'vote' ? alive(s).filter((p) => !(p.id in d.votes)) : [];
  },
  time(s: S, now, r) { if (s.phase === 'night') return morning(s, now, r); if (s.phase === 'vote') return count(s, now); if (s.phase === 'count') return words(s, now); if (s.phase === 'words') return verdict(s, now); if (s.phase === 'morning') { if (!won(s)) talk(s, now); } else if (s.phase === 'verdict' && !won(s)) night(s, now); },
  idle(s: S, p, r) {
    const d = s.d, role = d.roles[p.id], rest = alive(s).filter((q) => q !== p), known = d.known[p.id] ?? [], sure = rest.find((q) => known.some((k) => k.id === q.id && k.yes));
    if (s.phase === 'roles') return { t: 'ok' };
    if (s.phase === 'night') {
      if (bad(role)) { const mates = gang(s).map((g) => d.night[g.id]).filter(Boolean), l = rest.filter((q) => !bad(d.roles[q.id])); return { t: 'pick', id: mates[0] ?? pick(l, r).id }; }
      if (role === 'detective') { const l = rest.filter((q) => !known.some((k) => k.id === q.id)); return { t: 'pick', id: pick(l.length ? l : rest, r).id }; }
      if (role === 'lover') { const l = rest.filter((q) => q.id !== d.lastLove); return { t: 'pick', id: pick(l.length ? l : rest, r).id }; }
      if (role === 'sheriff') { // a person who fell asleep keeps the bullet; the computer shoots only when the town was sure
        const blame = (q: Seat) => Object.entries(d.accused).reduce((a, [k, v]) => a + (v === q.id ? Math.exp(d.trust[k] ?? 0) : 0), 0) - (d.trust[q.id] ?? 0), l = rest.map((q): [number, string] => [blame(q), q.id]).sort((a, b) => b[0] - a[0]);
        return { t: 'pick', id: p.bot && d.day > 1 && l[0][0] > 2.2 && l[0][0] > (l[1]?.[0] ?? 0) + 0.8 ? l[0][1] : '' };
      }
      return { t: 'pick', id: pick(alive(s).filter((q) => q.id !== d.lastSave), r).id };
    }
    const l = rest.filter((q) => (bad(role) ? !bad(d.roles[q.id]) : !known.some((k) => k.id === q.id && !k.yes))), trust = (x: string) => d.trust[x] ?? 0;
    // who was right before is believed; who was wrong, or is pointed at by a trusted player, looks suspicious
    const fear = (q: Seat) => Object.entries(d.accused).reduce((a, [k, v]) => a + (v === q.id ? Math.exp(trust(k)) : 0), 0) - trust(q.id) + r() * 1.8;
    const id = sure?.id ?? (l.length ? l : rest).map((q): [number, string] => [fear(q), q.id]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
    if (s.phase === 'talk') return d.accused[p.id] || (!sure && r() < 0.3) ? { t: 'done' } : { t: 'accuse', id }; return { t: 'vote', id };
  },
  view(s: S, id) {
    const d = s.d, mine = d.roles[id], all = s.phase === 'done', see = (q: Seat) => all || q.id === id || (bad(mine) && bad(d.roles[q.id])) || (q.out && s.opts.reveal);
    const night = bad(mine) ? Object.fromEntries(Object.entries(d.night).filter(([k]) => bad(d.roles[k]))) : id in d.night ? { [id]: d.night[id] } : {};
    return { ...d, story: all ? d.story : [], roles: Object.fromEntries(s.players.filter(see).map((q) => [q.id, d.roles[q.id]])), night, known: { [id]: d.known[id] ?? [] }, lastSave: mine === 'doctor' ? d.lastSave : '', lastLove: mine === 'lover' ? d.lastLove : '', shot: mine === 'sheriff' && d.shot };
  },
  hears(s: S, id) { // the dead talk to the dead; at night only the mafia talk, and only to each other
    const p = s.players.find((x) => x.id === id); if (!p || s.status !== 'play') return null; if (s.phase === 'words') return s.d.speaker === id ? null : []; if (p.out) return s.players.filter((x) => x.out).map((x) => x.id);
    return s.phase !== 'night' ? null : bad(s.d.roles[id]) ? gang(s).map((x) => x.id) : [];
  },
};
