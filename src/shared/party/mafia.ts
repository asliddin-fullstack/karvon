import { after, alive, clock, fail, finish, note, pick, seatOf, shuffle, type Game, type Party, type Seat } from './core';
export type Role = 'mafia' | 'don' | 'detective' | 'doctor' | 'town';
export interface Mafia {
  roles: Record<string, Role>; day: number; /** Night choices, by player. */ night: Record<string, string>; /** What the detective and the don found out. */ known: Record<string, { id: string; yes: boolean }[]>; lastSave: string;
  ready: string[]; speaker: string; spoken: string[]; accused: Record<string, string>; votes: Record<string, string>; /** How often each player has been right in public; computer players listen to this. */ trust: Record<string, number>; /** Who left last, and how. */ fell: { id: string; how: 'night' | 'vote' | 'none' | 'saved' } | null; winner: 'town' | 'mafia' | '';
}
type S = Party<Mafia>;
export const bad = (r?: Role) => r === 'mafia' || r === 'don';
export const gangOf = (n: number) => (n < 8 ? 1 : n < 12 ? 2 : 3);
const gang = (s: S) => alive(s).filter((p) => bad(s.d.roles[p.id]));
const busy = (s: S, p: Seat) => s.d.roles[p.id] !== 'town' && !(p.id in s.d.night);
function won(s: S): boolean {
  const m = gang(s).length, t = alive(s).length - m; if (m && m < t) return false;
  s.d.winner = m ? 'mafia' : 'town'; const win = (p: Seat) => bad(s.d.roles[p.id]) === (m > 0), n = s.players.filter(win).length;
  for (const p of s.players) p.place = win(p) ? 1 : n + 1; finish(s); return true;
}
function night(s: S, now: number) { s.phase = 'night'; s.d.day++; s.d.night = {}; note(s, 'night', { v: s.d.day }); clock(s, now, 45000, 2500); }
/** The one with most voices; null when nobody has more than the others. */
function top(votes: string[]): string | null { const n = new Map<string, number>(); for (const v of votes) n.set(v, (n.get(v) ?? 0) + 1); const l = [...n].sort((a, b) => b[1] - a[1]); return l[0] && l[0][1] !== l[1]?.[1] ? l[0][0] : null; }
function morning(s: S, now: number, r: () => number) {
  const d = s.d, g = gang(s), picks = g.map((p) => d.night[p.id]).filter(Boolean), don = g.find((p) => d.roles[p.id] === 'don'), by = (x: Role) => alive(s).find((p) => d.roles[p.id] === x);
  const hit = top(picks) ?? (don && d.night[don.id]) ?? (picks.length ? pick(picks, r) : ''), doc = by('doctor'), save = doc ? d.night[doc.id] ?? '' : ''; d.lastSave = save;
  const det = by('detective'); if (det && d.night[det.id]) (d.known[det.id] ??= []).push({ id: d.night[det.id], yes: bad(d.roles[d.night[det.id]]) });
  s.phase = 'morning'; clock(s, now, 8000); d.ready = [];
  if (!hit || hit === save) { d.fell = { id: '', how: hit ? 'saved' : 'none' }; note(s, 'quiet'); return; }
  seatOf(s, hit).out = true; d.fell = { id: hit, how: 'night' }; note(s, 'killed', { p: hit, v: s.opts.reveal ? d.roles[hit] : '' });
}
function talk(s: S, now: number) {
  const d = s.d; d.spoken = []; d.accused = {}; d.votes = {}; s.phase = 'talk';
  const first = s.players[(d.day - 1) % s.players.length]; d.speaker = (first.out ? after(s, first.id) : first).id; clock(s, now, undefined, 2200); // another player opens each day
}
function verdict(s: S, now: number) {
  const d = s.d, id = top(Object.values(d.votes).filter(Boolean)); s.phase = 'verdict'; clock(s, now, 8000);
  if (!id) { d.fell = { id: '', how: 'none' }; note(s, 'tie'); return; }
  seatOf(s, id).out = true; d.fell = { id, how: 'vote' };
  if (s.opts.reveal) for (const l of [d.votes, d.accused]) for (const [k, v] of Object.entries(l)) if (v === id) d.trust[k] = (d.trust[k] ?? 0) + (bad(d.roles[id]) ? 1.5 : -0.7);
  note(s, 'voted', { p: id, v: s.opts.reveal ? d.roles[id] : '' });
}
export const mafia: Game = {
  start(s: S, now, r) {
    const n = s.players.length, g = gangOf(n), l: Role[] = Array(n).fill('town'); for (let i = 0; i < g; i++) l[i] = 'mafia'; if (s.opts.don && g > 1) l[0] = 'don'; l[g] = 'detective'; if (s.opts.doctor) l[g + 1] = 'doctor'; shuffle(l, r);
    s.d = { roles: Object.fromEntries(s.players.map((p, i) => [p.id, l[i]])), day: 0, night: {}, known: {}, lastSave: '', ready: [], speaker: '', spoken: [], accused: {}, votes: {}, trust: {}, fell: null, winner: '' };
    s.phase = 'roles'; clock(s, now, 25000, 400);
  },
  move(s: S, p, m, now, r) {
    const d = s.d; if (p.out) fail(); const at = (): Seat => { const q = seatOf(s, m.id); if (q.out) fail('player'); return q; };
    if (s.phase === 'roles' && m.t === 'ok') { if (!d.ready.includes(p.id)) d.ready.push(p.id); if (d.ready.length === s.players.length) night(s, now); return; }
    if (s.phase === 'night' && m.t === 'pick') {
      if (!busy(s, p)) fail(); const q = at(), role = d.roles[p.id];
      if (bad(role) && bad(d.roles[q.id])) fail('player'); if (role === 'detective' && q === p) fail('player'); if (role === 'doctor' && q.id === d.lastSave) fail('player');
      d.night[p.id] = q.id; if (!alive(s).some((x) => busy(s, x))) morning(s, now, r); return;
    }
    if (s.phase === 'talk' && d.speaker === p.id) {
      if (m.t === 'accuse') { const q = at(); if (q === p) fail('player'); d.accused[p.id] = q.id; note(s, 'accuse', { p: p.id, q: q.id }); return; }
      if (m.t === 'done') { d.spoken.push(p.id); const n = after(s, p.id); if (d.spoken.includes(n.id)) { s.phase = 'vote'; return clock(s, now, 45000, 1500); } d.speaker = n.id; return clock(s, now, undefined, 2200); }
    }
    if (s.phase === 'vote' && m.t === 'vote' && !(p.id in d.votes)) { if (m.id && at() === p) fail('player'); d.votes[p.id] = m.id || ''; if (alive(s).every((x) => x.id in d.votes)) verdict(s, now); return; }
    fail();
  },
  need(s: S) {
    const d = s.d; if (s.phase === 'roles') return s.players.filter((p) => !d.ready.includes(p.id)); if (s.phase === 'night') return alive(s).filter((p) => busy(s, p));
    if (s.phase === 'talk') return alive(s).filter((p) => p.id === d.speaker); return s.phase === 'vote' ? alive(s).filter((p) => !(p.id in d.votes)) : [];
  },
  time(s: S, now) { if (s.phase === 'morning') { if (!won(s)) talk(s, now); } else if (s.phase === 'verdict' && !won(s)) night(s, now); },
  idle(s: S, p, r) {
    const d = s.d, role = d.roles[p.id], rest = alive(s).filter((q) => q !== p), known = d.known[p.id] ?? [], sure = rest.find((q) => known.some((k) => k.id === q.id && k.yes));
    if (s.phase === 'roles') return { t: 'ok' };
    if (s.phase === 'night') {
      if (bad(role)) { const mates = gang(s).map((g) => d.night[g.id]).filter(Boolean), l = rest.filter((q) => !bad(d.roles[q.id])); return { t: 'pick', id: mates[0] ?? pick(l, r).id }; }
      if (role === 'detective') { const l = rest.filter((q) => !known.some((k) => k.id === q.id)); return { t: 'pick', id: pick(l.length ? l : rest, r).id }; }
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
    return { ...d, roles: Object.fromEntries(s.players.filter(see).map((q) => [q.id, d.roles[q.id]])), night, known: { [id]: d.known[id] ?? [] }, lastSave: mine === 'doctor' ? d.lastSave : '', votes: s.phase === 'vote' ? Object.fromEntries(Object.keys(d.votes).map((k) => [k, k === id ? d.votes[k] : ''])) : d.votes };
  },
  hears(s: S, id) { // the dead talk to the dead; at night only the mafia talk, and only to each other
    const p = s.players.find((x) => x.id === id); if (!p || s.status !== 'play') return null; if (p.out) return s.players.filter((x) => x.out).map((x) => x.id);
    return s.phase !== 'night' ? null : bad(s.d.roles[id]) ? gang(s).map((x) => x.id) : [];
  },
};
