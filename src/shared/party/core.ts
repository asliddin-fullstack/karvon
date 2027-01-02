import { RuleError, type Rng } from '../engine';
// What Mafia, Bunker, Durak and Burkozyol have in common: seats, the lobby, clocks, bots and pauses.
export const KINDS = ['mafia', 'bunker', 'durak', 'burkozel', 'clouds'] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (x: unknown): x is Kind => (KINDS as readonly unknown[]).includes(x);
/** Fewest and most players. */
export const LIMIT: Record<Kind, [number, number]> = { mafia: [5, 15], bunker: [4, 16], durak: [2, 6], burkozel: [2, 4], clouds: [2, 6] };
/** How many painted characters each game has. */
export const CAST: Record<Kind, number> = { mafia: 16, bunker: 16, durak: 8, burkozel: 8, clouds: 8 };
export const OPTS: Record<Kind, Record<string, boolean>> = { mafia: { doctor: true, lover: true, don: true, avenger: true, maniac: true, journalist: true, lawyer: true, guard: true, reveal: true }, bunker: { special: true, radio: true }, durak: { shift: false, five: true }, burkozel: { pairs: true }, clouds: { hand: true, storm: true, quick: false } };
/** Where the film of Mafia takes place. */
export const PLACES = ['city', 'train', 'ship', 'bukhara'] as const;
export type Place = (typeof PLACES)[number];
export const MOVE_MS = 60000;
/** The votes are shown one after another, and every phone shows the same one at the same moment: first a short wait, then this long for each vote. */
export const LEAD_MS = 900, TAIL_MS = 2300, voteMs = (n: number) => Math.max(240, Math.min(620, 5200 / Math.max(1, n))), countMs = (n: number) => LEAD_MS + n * voteMs(n) + TAIL_MS;
/** Mafia votes openly, once each: after the last vote its chip lands on the table, and then the result is shown. */
export const LAND_MS = 1100, RESULT_MS = 3500;

export interface Seat { id: string; uid?: number; quit?: number; name: string; bot: boolean; color: number; out: boolean; away: boolean; misses: number; place: number; /** The back of this player's cards. */ back?: number }
export interface Note { n: number; k: string; p?: string; q?: string; v?: number | string }
export interface Party<D = any> {
  kind: Kind; world: Kind; code: string; game: string; status: 'lobby' | 'play' | 'done'; host: string; open: boolean; players: Seat[]; ids: number; opts: Record<string, boolean>; place?: Place;
  phase: string; /** When the time of the people who must act runs out. */ deadline: number; /** When a computer player acts. */ botAt: number; paused: number; quiet?: number; log: Note[]; logN: number; d: D;
}
export type Move = { t: string; [k: string]: any };
/** One game. need: who has to do something now. idle: what a computer player, or somebody whose time ran out, does. time: the clock ran out and nobody is needed. */
export interface Game {
  start(s: Party, now: number, r: Rng): void; move(s: Party, p: Seat, m: Move, now: number, r: Rng): void; need(s: Party): Seat[]; idle(s: Party, p: Seat, r: Rng): Move; time?(s: Party, now: number, r: Rng): void;
  /** Only what this player may see. */ view(s: Party, id: string): unknown; /** Who hears this player; null: everybody. */ hears?(s: Party, id: string): string[] | null;
}
export const fail = (m = 'phase'): never => { throw new RuleError(m); };
export const note = (s: Party, k: string, x: Omit<Note, 'n' | 'k'> = {}) => { s.log.push({ n: ++s.logN, k, ...x }); if (s.log.length > 40) s.log.shift(); };
export const alive = (s: Party) => s.players.filter((p) => !p.out);
export const auto = (p: Seat) => p.bot || p.away;
export const seatOf = (s: Party, id: unknown) => s.players.find((p) => p.id === id) ?? fail('player');
export const pick = <T>(l: readonly T[], r: Rng): T => l[Math.floor(r() * l.length)];
export function shuffle<T>(l: T[], r: Rng): T[] { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
export const clock = (s: Party, now: number, ms = MOVE_MS, bot = 1100) => { s.deadline = now + ms; s.botAt = now + bot; };
/** The next player in the circle for whom ok holds. */
export const after = (s: Party, id: string, ok: (p: Seat) => boolean = (p) => !p.out): Seat => { const n = s.players.length, i = s.players.findIndex((p) => p.id === id); for (let k = 1; k <= n; k++) if (ok(s.players[(i + k) % n])) return s.players[(i + k) % n]; return s.players[i]; };
/** The places are set; whoever left the game early is behind everybody. */
export function finish(s: Party) { s.status = 'done'; s.phase = 'done'; for (const p of s.players) if (p.quit) p.place = s.players.length; note(s, 'win'); }

// ---- cards: 0-35, nine to a suit, six to ace ----
export const suit = (c: number) => Math.floor(c / 9), rank = (c: number) => c % 9;
export const SUITS = '♠♥♦♣', RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const pack = (r: Rng) => shuffle(Array.from({ length: 36 }, (_, i) => i), r);
export const without = (hand: number[], cards: number[]) => hand.filter((c) => !cards.includes(c));
/** Checks that these are different cards of this hand. */
export const own = (hand: number[], c: unknown): number[] => { const l = (Array.isArray(c) ? c : [c]) as number[]; if (!l.length || l.length > 6 || new Set(l).size !== l.length || l.some((x) => !hand.includes(x))) fail('card'); return l; };
