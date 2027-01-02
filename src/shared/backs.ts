// Card backs are won by playing. Everybody at the table sees them.
export interface Score { /** Card games played. */ games: number; /** Card games won. */ wins: number; durak: number; burkozel: number; /** In how many of the five games this player has won. */ all: number }
export const BACKS = [
  { n: 'classic', k: 'games', v: 0 }, { n: 'moon', k: 'games', v: 1 }, { n: 'suns', k: 'durak', v: 1 }, { n: 'dragons', k: 'burkozel', v: 1 }, { n: 'garden', k: 'wins', v: 5 },
  { n: 'tent', k: 'games', v: 20 }, { n: 'birds', k: 'wins', v: 10 }, { n: 'phoenix', k: 'all', v: 5 }, { n: 'stars', k: 'wins', v: 25 },
] as const satisfies readonly { n: string; k: keyof Score; v: number }[];
export const isOpen = (i: number, s: Score) => !!BACKS[i] && s[BACKS[i].k] >= BACKS[i].v;
/** Counts one player's results. In Durak everybody wins who is not the durak. */
export function scoreOf(rows: { world: string; games: number; wins: number }[]): Score {
  const s: Score = { games: 0, wins: 0, durak: 0, burkozel: 0, all: 0 }, won = new Set<string>();
  for (const { world: w, games, wins } of rows) { if (wins > 0 && w !== 'clouds') won.add(['mafia', 'bunker', 'durak', 'burkozel'].includes(w) ? w : 'monopoly'); if (w === 'durak' || w === 'burkozel') { s.games += games; s.wins += wins; s[w] += wins; } }
  s.all = won.size; return s;
}
