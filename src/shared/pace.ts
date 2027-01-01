/** How long things take on screen. The server waits as long as the players watch. */
export interface Move { id: number; p: string; from: number; to: number; how: 'walk' | 'back' | 'jump'; n: number; card: { k: string; v: number } | null }
export const DICE = 900, CARD = 1800, SPIN = 3200, PRIZE = 1900, ARRIVE = 320, JUMP = 1050;
/** The host can choose fast animations: everything then takes half as long. */
export const speed = (fast?: boolean) => (fast ? 0.5 : 1);
export const stepMs = (n: number) => Math.min(245, 3000 / Math.max(1, n));
export const moveMs = (m: Move) => (m.how === 'jump' ? JUMP : m.n * stepMs(m.n)) + ARRIVE;
export const showMs = (moves: Move[], rolled: boolean, spun: boolean, fast = false) => speed(fast) * ((rolled ? DICE : 0) + (spun ? SPIN + PRIZE : 0) + moves.reduce((a, m) => a + moveMs(m) + (m.card ? CARD : 0), 0));
