import { after, alive, auto, clock, fail, finish, LAND_MS, note, pick, RESULT_MS, seatOf, shuffle, type Game, type Party, type Seat } from './core';
export type Role = 'mafia' | 'don' | 'doctor' | 'sheriff' | 'lover' | 'town' | 'lawyer' | 'maniac' | 'journalist' | 'guard' | 'avenger';
/** These join only a bigger table, otherwise nobody would be a simple citizen. The lawyer takes the place of one of the mafia. */
export const FROM = { avenger: 8, lover: 9, maniac: 10, journalist: 11, lawyer: 12, guard: 13 };
export const ROLES: readonly Role[] = ['town', 'sheriff', 'doctor', 'avenger', 'lover', 'journalist', 'guard', 'mafia', 'don', 'lawyer', 'maniac'];
/** What a check has found. yes: somebody from the mafia, as far as the papers say. */
export interface Found { id: string; yes: boolean; role?: Role }
export interface Pair { a: string; b: string; same: boolean }
type How = 'night' | 'vote' | 'none' | 'saved' | 'shot' | 'knife';
export interface Mafia {
  /** Only in what the players get: the roles that still wake up at night. */ awake?: Role[];
  roles: Record<string, Role>; day: number; /** Night choices, by player. */ night: Record<string, string>; /** What the sheriff found out. */ known: Record<string, Found[]>; /** What the journalist found out. */ pairs?: Record<string, Pair[]>; /** The sheriff shoots tonight and does not check. */ gun?: boolean; /** The second person of the journalist. */ second?: string; /** Whom the avenger takes along. */ take?: string; lastSave: string; /** Whom the lover visited last. */ lastLove?: string; /** The sheriff has used the only bullet. */ shot?: boolean;
  ready: string[]; speaker: string; spoken: string[]; accused: Record<string, string>; votes: Record<string, string>; /** How often each player has been right in public; computer players listen to this. */ trust: Record<string, number>; /** Who left last, and how. */ fell: { id: string; how: How; /** Others who died at the same time. */ also?: string; third?: string; /** Who died by the sheriff's bullet, and who by the maniac. */ shot?: string; knife?: string; /** The bodyguard died in place of somebody else. */ guard?: boolean; /** Who saved the victim. */ by?: 'doctor' | 'lover'; /** Which film is shown. */ n?: number } | null; winner: 'town' | 'mafia' | 'maniac' | '';
  reel: number; /** What happened each day, for the film at the end. Everybody sees the votes and the words; the nights are secret until then. */ story: { day: number; hit: string; saved: string; shot?: string; knife?: string; votes: Record<string, string>; said?: Record<string, string>; out: string }[];
}
type S = Party<Mafia>;
/** How many different films there are for a death in the night. */
export const FILMS = 4;
export const bad = (r?: Role) => r === 'mafia' || r === 'don' || r === 'lawyer';
/** Whom the town wants to find: the mafia and the maniac. */
export const foe = (r?: Role) => bad(r) || r === 'maniac';
export const gangOf = (n: number) => (n < 8 ? 1 : n < 12 ? 2 : 3);
const gang = (s: S) => alive(s).filter((p) => bad(s.d.roles[p.id]));
/** What somebody does at night. The lawyer who is alone of the mafia chooses the victim. */
export const jobOf = (roles: Record<string, Role>, l: readonly { id: string; out: boolean }[], id: string): Role => (roles[id] === 'lawyer' && !l.some((q) => !q.out && q.id !== id && bad(roles[q.id])) ? 'mafia' : roles[id]);
/** Who still wakes up at night: the narrator never calls a role that is gone. */
const awake = (s: S) => [...new Set(alive(s).map((p) => job(s, p)).filter((x) => !sleeps(x)).map((x) => (x === 'don' ? 'mafia' : x)))].sort((a, b) => NIGHT.indexOf(a) - NIGHT.indexOf(b));
const NIGHT: readonly Role[] = ['mafia', 'lawyer', 'sheriff', 'doctor', 'journalist', 'lover', 'guard', 'maniac'];
const job = (s: S, p: Seat) => jobOf(s.d.roles, s.players, p.id), sleeps = (r: Role) => r === 'town' || r === 'avenger';
const busy = (s: S, p: Seat) => !sleeps(s.d.roles[p.id]) && !(p.id in s.d.night);
const has = (s: S, x: keyof typeof FROM) => !!s.opts[x] && s.players.length >= FROM[x];
/** What the papers say: the lawyer makes one person look like a citizen. */
const papers = (s: S, id: string): Role => (alive(s).some((p) => job(s, p) === 'lawyer' && s.d.night[p.id] === id) ? 'town' : s.d.roles[id]);
const team = (r: Role) => (bad(r) ? 'mafia' : r === 'maniac' ? 'maniac' : 'town');
function learn(s: S, p: Seat) {
  const d = s.d, id = d.night[p.id], role = d.roles[p.id]; if (!id) return;
  if (role === 'sheriff' && !d.gun) { const x = papers(s, id); (d.known[p.id] ??= []).push({ id, yes: bad(x), role: x }); }
  if (role === 'journalist' && d.second) ((d.pairs ??= {})[p.id] ??= []).push({ a: id, b: d.second, same: team(papers(s, id)) === team(papers(s, d.second)) });
}
function won(s: S): boolean {
  const m = gang(s).length, all = alive(s).length, mad = alive(s).some((p) => s.d.roles[p.id] === 'maniac'); if (mad ? all > 2 : m && m < all - m) return false; // the maniac wins one against one, and while the maniac lives nobody else has won
  s.d.winner = mad ? 'maniac' : m ? 'mafia' : 'town'; const win = (p: Seat) => team(s.d.roles[p.id]) === s.d.winner, n = s.players.filter(win).length;
  for (const p of s.players) p.place = win(p) ? 1 : n + 1; finish(s); return true;
}
function night(s: S, now: number) { s.phase = 'night'; s.d.day++; s.d.night = {}; s.d.gun = false; s.d.second = ''; note(s, 'night', { v: s.d.day }); (s.d.story ??= []).push({ day: s.d.day, hit: '', saved: '', votes: {}, out: '' }); clock(s, now, 45000, 7000); }
const page = (s: S) => s.d.story?.at(-1) ?? { day: 0, hit: '', saved: '', votes: {}, out: '' };
/** The one with most voices; null when nobody has more than the others. */
function top(votes: string[]): string | null { const n = new Map<string, number>(); for (const v of votes) n.set(v, (n.get(v) ?? 0) + 1); const l = [...n].sort((a, b) => b[1] - a[1]); return l[0] && l[0][1] !== l[1]?.[1] ? l[0][0] : null; }
function morning(s: S, now: number, r: () => number) {
  const d = s.d, g = gang(s).filter((p) => job(s, p) !== 'lawyer'), picks = g.map((p) => d.night[p.id]).filter(Boolean), don = g.find((p) => d.roles[p.id] === 'don'), by = (x: Role) => alive(s).find((p) => d.roles[p.id] === x);
  const hit = top(picks) ?? (don && d.night[don.id]) ?? (picks.length ? pick(picks, r) : ''), doc = by('doctor'), save = doc ? d.night[doc.id] ?? '' : '', heart = by('lover'), love = heart ? d.night[heart.id] ?? '' : '', gun = by('sheriff'), aim = gun && d.gun ? d.night[gun.id] ?? '' : '', mad = by('maniac'), stab = mad ? d.night[mad.id] ?? '' : '', wall = by('guard'), ward = wall ? d.night[wall.id] ?? '' : ''; d.lastSave = save; d.lastLove = love; if (aim) d.shot = true;
  const safe = (x: string) => !!x && (x === save || x === love), lost: string[] = []; let fell = false;
  /** Who really dies when somebody is attacked: nobody, the person, or the bodyguard. */
  const strike = (x: string) => { if (!x || safe(x)) return ''; if (wall && x === ward && !lost.includes(wall.id)) { if (safe(wall.id)) return ''; fell = true; x = wall.id; } if (lost.includes(x)) return ''; lost.push(x); return x; };
  const dead = strike(hit), knife = strike(stab), shot = strike(aim);
  s.phase = 'morning'; clock(s, now, lost.length > 1 ? 14200 : 10800); d.ready = [];
  if (hit) page(s)[dead ? 'hit' : 'saved'] = hit; if (shot) page(s).shot = shot; if (knife) page(s).knife = knife;
  if (!lost.length) { d.fell = hit && safe(hit) ? { id: '', how: 'saved', by: hit === save ? 'doctor' : 'lover' } : { id: '', how: 'none' }; note(s, 'quiet'); return; }
  d.fell = { id: lost[0], how: dead ? 'night' : knife ? 'knife' : 'shot', n: ((d.reel ?? 0) + d.day) % FILMS, ...(lost[1] ? { also: lost[1] } : {}), ...(lost[2] ? { third: lost[2] } : {}), ...(shot ? { shot } : {}), ...(knife ? { knife } : {}), ...(fell ? { guard: true } : {}) };
  for (const [x, k] of [[dead, 'killed'], [knife, 'knife'], [shot, 'shot']]) if (x) { seatOf(s, x).out = true; note(s, k, { p: x, v: s.opts.reveal ? d.roles[x] : '' }); }
}
function talk(s: S, now: number) {
  const d = s.d; d.spoken = []; d.accused = {}; d.votes = {}; d.take = ''; s.phase = 'talk';
  const first = s.players[(d.day - 1) % s.players.length]; d.speaker = (first.out ? after(s, first.id) : first).id; clock(s, now, undefined, 2200); // another player opens each day
}
/** The vote is over: the camera goes to the one the town has chosen. */
function count(s: S, now: number) { s.phase = 'count'; page(s).votes = { ...s.d.votes }; page(s).said = { ...s.d.accused }; clock(s, now, RESULT_MS); }
/** Whoever has to go speaks once more, alone in the light. */
function words(s: S, now: number) { const id = top(Object.values(s.d.votes).filter(Boolean)); if (!id) return verdict(s, now, Math.random); s.phase = 'words'; s.d.speaker = id; clock(s, now, auto(seatOf(s, id)) ? 6000 : s.d.roles[id] === 'avenger' ? 20000 : 13000); }
/** Who voted against this person and is still here. */
const against = (s: S, id: string) => alive(s).filter((p) => p.id !== id && s.d.votes[p.id] === id);
function verdict(s: S, now: number, r: () => number) {
  const d = s.d, id = top(Object.values(d.votes).filter(Boolean)); s.phase = 'verdict'; const l = id && d.roles[id] === 'avenger' ? against(s, id) : []; clock(s, now, id ? (l.length ? 14000 : 7800) : 4500);
  if (!id) { d.fell = { id: '', how: 'none' }; note(s, 'tie'); return; }
  seatOf(s, id).out = true; page(s).out = id; const also = l.length ? (l.find((p) => p.id === d.take) ?? pick(l, r)).id : ''; d.fell = { id, how: 'vote', ...(also ? { also } : {}) };
  if (s.opts.reveal) for (const l of [d.votes, d.accused]) for (const [k, v] of Object.entries(l)) if (v === id) d.trust[k] = (d.trust[k] ?? 0) + (foe(d.roles[id]) ? 1.5 : -0.7);
  note(s, 'voted', { p: id, v: s.opts.reveal ? d.roles[id] : '' }); if (also) { seatOf(s, also).out = true; note(s, 'taken', { p: id, q: also }); }
}
/** n: votes lived through or right votes. of: votes against the liar, or all votes of the one with the sharp eye. */
export interface Award { k: 'liar' | 'eye'; id: string; n: number; of: number }
/** The prizes after a game, from what everybody could see: who hid best from the town, and who found the guilty most often. */
export function awards(roles: Record<string, Role>, story: Mafia['story'], l: readonly { id: string; out: boolean }[]): Award[] {
  const best = (x: { a: Award; score: number[] }[]) => x.filter((q) => q.score[0] > 0).sort((a, b) => { for (let i = 0; i < a.score.length; i++) if (a.score[i] !== b.score[i]) return b.score[i] - a.score[i]; return 0; })[0]?.a;
  const liar = best(l.filter((p) => foe(roles[p.id])).map((p) => { const lived = story.filter((d) => p.id in d.votes && d.out !== p.id).length, against = story.reduce((n, d) => n + Object.values(d.votes).filter((v) => v === p.id).length, 0); return { a: { k: 'liar', id: p.id, n: lived, of: against }, score: [lived, -against, p.out ? 0 : 1] }; }));
  const eye = best(l.filter((p) => !foe(roles[p.id])).map((p) => { const mine = story.map((d) => d.votes[p.id]).filter(Boolean), right = mine.filter((v) => foe(roles[v])).length, said = story.filter((d) => foe(roles[d.said?.[p.id] ?? ''])).length; return { a: { k: 'eye', id: p.id, n: right, of: mine.length }, score: [right, right / (mine.length || 1), said] }; }));
  return [liar, eye].filter((x): x is Award => !!x);
}
export const mafia: Game = {
  start(s: S, now, r) {
    const n = s.players.length, g = gangOf(n), l: Role[] = Array(n).fill('town'); for (let i = 0; i < g; i++) l[i] = 'mafia'; if (s.opts.don && g > 1) l[0] = 'don'; l[g] = 'sheriff'; if (has(s, 'lawyer')) l[g - 1] = 'lawyer'; let i = g + 1; if (s.opts.doctor) l[i++] = 'doctor'; for (const x of ['avenger', 'lover', 'maniac', 'journalist', 'guard'] as const) if (has(s, x)) l[i++] = x; shuffle(l, r);
    s.d = { roles: Object.fromEntries(s.players.map((p, i) => [p.id, l[i]])), day: 0, night: {}, known: {}, pairs: {}, lastSave: '', ready: [], speaker: '', spoken: [], accused: {}, votes: {}, trust: {}, fell: null, winner: '', reel: Math.floor(r() * FILMS), story: [] };
    s.phase = 'roles'; clock(s, now, 32000, 3000);
  },
  move(s: S, p, m, now, r) {
    const d = s.d; if (p.out) fail(); const at = (): Seat => { const q = seatOf(s, m.id); if (q.out) fail('player'); return q; };
    if (s.phase === 'roles' && m.t === 'ok') { if (!d.ready.includes(p.id)) d.ready.push(p.id); if (d.ready.length === s.players.length) night(s, now); return; }
    if (s.phase === 'night' && m.t === 'pick') {
      if (!busy(s, p)) fail(); const role = job(s, p), late = has(s, 'lawyer'), rest = () => { if (alive(s).some((x) => busy(s, x))) return; if (late) for (const x of alive(s)) learn(s, x); clock(s, now, late ? 5200 : 2800); }; // with a lawyer at the table the answers come when everybody has chosen
      const q = at(); if (['sheriff', 'lover', 'maniac', 'journalist', 'guard'].includes(role) && q === p) fail('player'); if (role === 'lover' && q.id === d.lastLove) fail('player');
      if (bad(role) && role !== 'lawyer' && bad(d.roles[q.id])) fail('player'); if (role === 'doctor' && q.id === d.lastSave) fail('player');
      if (role === 'sheriff' && m.gun === true) { if (d.shot) fail('player'); d.gun = true; } if (role === 'journalist') { const b = seatOf(s, m.b); if (b.out || b === p || b === q) fail('player'); d.second = b.id; }
      d.night[p.id] = q.id; if (!late) learn(s, p); return rest();
    }
    if (s.phase === 'talk' && d.speaker === p.id) {
      if (m.t === 'accuse') { const q = at(); if (q === p) fail('player'); d.accused[p.id] = q.id; note(s, 'accuse', { p: p.id, q: q.id }); return; }
      if (m.t === 'done') { d.spoken.push(p.id); const n = after(s, p.id); if (d.spoken.includes(n.id)) { s.phase = 'vote'; return clock(s, now, 40000, 1500); } d.speaker = n.id; return clock(s, now, undefined, 2200); }
    }
    if (s.phase === 'vote' && m.t === 'vote') { // everybody sees every vote at once, and a vote is final
      if (p.id in d.votes) fail(); const id: string = m.id ? at().id : ''; if (id === p.id) fail('player'); d.votes[p.id] = id;
      if (alive(s).every((x) => x.id in d.votes)) clock(s, now, LAND_MS); return;
    }
    if (s.phase === 'words' && d.speaker === p.id) { if (m.t === 'take' && d.roles[p.id] === 'avenger') { const q = at(); if (!against(s, p.id).includes(q)) fail('player'); d.take = q.id; return; } if (m.t === 'done') return verdict(s, now, r); }
    fail();
  },
  need(s: S) {
    const d = s.d; if (s.phase === 'roles') return s.players.filter((p) => !d.ready.includes(p.id)); if (s.phase === 'night') return alive(s).filter((p) => busy(s, p));
    if (s.phase === 'talk') return alive(s).filter((p) => p.id === d.speaker); return s.phase === 'vote' ? alive(s).filter((p) => !(p.id in d.votes)) : [];
  },
  time(s: S, now, r) { if (s.phase === 'night') return morning(s, now, r); if (s.phase === 'vote') return count(s, now); if (s.phase === 'count') return words(s, now); if (s.phase === 'words') return verdict(s, now, r); if (s.phase === 'morning') { if (!won(s)) talk(s, now); } else if (s.phase === 'verdict' && !won(s)) night(s, now); },
  idle(s: S, p, r) {
    const d = s.d, role = s.phase === 'night' ? job(s, p) : d.roles[p.id], rest = alive(s).filter((q) => q !== p), known = d.known[p.id] ?? [], sure = rest.find((q) => known.some((k) => k.id === q.id && foe(k.role ?? (k.yes ? 'mafia' : 'town')))), odd = (q: Seat) => (d.pairs?.[p.id] ?? []).filter((k) => !k.same && (k.a === q.id || k.b === q.id)).length * 0.8, mad = role === 'maniac';
    if (s.phase === 'roles') return { t: 'ok' };
    if (s.phase === 'night') {
      if (role === 'lawyer') return { t: 'pick', id: pick(gang(s), r).id }; if (mad) return { t: 'pick', id: pick(rest, r).id };
      if (role === 'guard') return { t: 'pick', id: pick(rest, r).id }; if (role === 'journalist') { const l = shuffle([...rest], r); return { t: 'pick', id: l[0].id, b: (l[1] ?? l[0]).id }; }
      if (bad(role)) { const mates = gang(s).filter((g) => job(s, g) !== 'lawyer').map((g) => d.night[g.id]).filter(Boolean), l = rest.filter((q) => !bad(d.roles[q.id])); return { t: 'pick', id: mates[0] ?? pick(l, r).id }; }
      if (role === 'lover') { const l = rest.filter((q) => q.id !== d.lastLove); return { t: 'pick', id: pick(l.length ? l : rest, r).id }; }
      if (role === 'sheriff') { // a person who fell asleep keeps the bullet and checks somebody; the computer shoots only whom it knows, or when the town was sure
        if (p.bot && sure && !d.shot) return { t: 'pick', id: sure.id, gun: true };
        const blame = (q: Seat) => Object.entries(d.accused).reduce((a, [k, v]) => a + (v === q.id ? Math.exp(d.trust[k] ?? 0) : 0), 0) - (d.trust[q.id] ?? 0), l = rest.map((q): [number, string] => [blame(q), q.id]).sort((a, b) => b[0] - a[0]);
        if (p.bot && !d.shot && d.day > 1 && l[0][0] > 2.2 && l[0][0] > (l[1]?.[0] ?? 0) + 0.8 && !known.some((k) => k.id === l[0][1])) return { t: 'pick', id: l[0][1], gun: true };
        const fresh = rest.filter((q) => !known.some((k) => k.id === q.id)); return { t: 'pick', id: pick(fresh.length ? fresh : rest, r).id };
      }
      return { t: 'pick', id: pick(alive(s).filter((q) => q.id !== d.lastSave), r).id };
    }
    const l = rest.filter((q) => (bad(role) ? !bad(d.roles[q.id]) : !known.some((k) => k.id === q.id && !foe(k.role ?? (k.yes ? 'mafia' : 'town'))))), trust = (x: string) => d.trust[x] ?? 0;
    // who was right before is believed; who was wrong, or is pointed at by a trusted player, looks suspicious
    const fear = (q: Seat) => Object.entries(d.accused).reduce((a, [k, v]) => a + (v === q.id ? Math.exp(trust(k)) : 0), 0) - trust(q.id) + odd(q) + r() * 1.8;
    const id = sure?.id ?? (l.length ? l : rest).map((q): [number, string] => [fear(q), q.id]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
    if (s.phase === 'talk') return d.accused[p.id] || (!sure && r() < 0.3) ? { t: 'done' } : { t: 'accuse', id }; return { t: 'vote', id };
  },
  view(s: S, id) {
    const d = s.d, mine = d.roles[id], all = s.phase === 'done', mates = bad(mine), see = (q: Seat) => all || q.id === id || (mates && bad(d.roles[q.id])) || (q.out && s.opts.reveal);
    const night = mates ? Object.fromEntries(Object.entries(d.night).filter(([k]) => k === id || (bad(d.roles[k]) && jobOf(d.roles, s.players, k) !== 'lawyer'))) : id in d.night ? { [id]: d.night[id] } : {};
    return { ...d, awake: awake(s), story: all ? d.story : (d.story ?? []).map((x) => ({ day: x.day, hit: '', saved: '', votes: x.votes, said: x.said, out: x.out })), roles: Object.fromEntries(s.players.filter(see).map((q) => [q.id, d.roles[q.id]])), night, known: { [id]: d.known[id] ?? [] }, pairs: { [id]: d.pairs?.[id] ?? [] }, gun: mine === 'sheriff' && !!d.gun, second: mine === 'journalist' ? d.second ?? '' : '', take: mine === 'avenger' && d.speaker === id ? d.take ?? '' : '', lastSave: mine === 'doctor' ? d.lastSave : '', lastLove: mine === 'lover' ? d.lastLove : '', shot: mine === 'sheriff' && d.shot };
  },
  hears(s: S, id) { // the dead talk to the dead; at night only the mafia talk, and only to each other
    const p = s.players.find((x) => x.id === id); if (!p || s.status !== 'play') return null; if (s.phase === 'words') return s.d.speaker === id ? null : []; if (p.out) return s.players.filter((x) => x.out).map((x) => x.id);
    return s.phase !== 'night' ? null : bad(s.d.roles[id]) ? gang(s).map((x) => x.id) : [];
  },
};
