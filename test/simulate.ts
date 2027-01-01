import { expect, it } from 'vitest';
import { board, MAX_PLAYERS, type World } from '../src/shared/boards';
import { act, join, newState, nextAlarm, RULES, tick, type State } from '../src/shared/engine';

const rng = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
function problem(s: State) {
  for (const p of s.players) if (p.cash < 0 || !Number.isInteger(p.cash)) return `cash ${p.cash}`;
  for (const [i, o] of Object.entries(s.owned)) { if (s.players.find((p) => p.id === o.by)!.out) return 'owner is out'; if (!board(s.world).squares[+i].price) return 'owns a corner'; }
  for (const g of board(s.world).groups) { const l = g.map((i) => s.owned[i]?.level ?? 0); if ((s.rules.even && Math.max(...l) - Math.min(...l) > 1) || Math.max(...l) > 5) return 'uneven houses ' + l; if (Math.max(...l) > 0 && (new Set(g.map((i) => s.owned[i]?.by)).size > 1 || g.some((i) => s.owned[i].mort))) return 'houses without a full set'; }
}
/** Plays whole games with computer players and checks money, owners and houses after every step. */
export function simulate(world: World) {
  for (const mode of ['usual', 'other'] as const) for (const n of [2, 4, MAX_PLAYERS[world]]) it(`${world} ${mode} with ${n}`, () => {
    const notes: string[] = [], seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const r = rng(seed * 991), s = newState('ABCDEF', { world, rules: mode === 'usual' ? RULES : { double: false, vacation: true, auction: false, even: false, jail: true, fast: true } }); join(s, 1, 'Ann');
      for (let i = 1; i < n; i++) act(s, 'p1', { t: 'addBot' }, 0, r);
      act(s, 'p1', { t: 'start' }, 0, r); s.players.forEach((p) => { p.bot = true; });
      let now = 0, guard = 0, last = 0;
      while (s.status === 'play') {
        now = nextAlarm(s, now)!; tick(s, now, r);
        for (const l of s.log) if (l.n > last) { last = l.n; seen.add(l.k); }
        if (++guard > 60000) throw new Error('stuck in ' + s.phase);
        const bad = problem(s); if (bad) throw new Error(bad);
      }
      expect(s.players.map((p) => p.place).sort((a, b) => a - b)).toEqual(s.players.map((_, i) => i + 1));
      notes.push(`${s.round}r/${(now / 60000).toFixed(0)}m/${s.players.filter((p) => p.out).length}out`);
    }
    process.stderr.write(`SIM ${world} ${mode} ${n}: ${notes.join(' ')}${n > 4 && mode === 'other' ? ' | ' + [...seen].join(' ') : ''}\n`);
  }, 20000);
}
