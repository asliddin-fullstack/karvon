/** How long things take on screen. The server waits as long as the players watch. */
export interface Move { id: number; p: string; from: number; to: number; how: 'walk' | 'back' | 'jump'; n: number; card: { k: string; v: number } | null }
export const DICE = 1000, CARD = 1900, SPIN = 3900, PRIZE = 2200, ARRIVE = 400, JUMP = 1200;
export const stepMs = (n: number) => Math.min(290, 3600 / Math.max(1, n));
export const moveMs = (m: Move) => (m.how === 'jump' ? JUMP : m.n * stepMs(m.n)) + ARRIVE;
export const showMs = (moves: Move[], rolled: boolean, spun: boolean) => (rolled ? DICE : 0) + (spun ? SPIN + PRIZE : 0) + moves.reduce((a, m) => a + moveMs(m) + (m.card ? CARD : 0), 0);
