import { useEffect, useRef, useState } from 'react';
import { CARD, DICE, moveMs, PRIZE, SPIN, speed, stepMs, type Move } from '../shared/pace';
import { board } from '../shared/boards';
import { pic } from './art';
import { play, steps, ticks, type Sound } from './sound';
import type { View } from './useRoom';

/** What is being shown right now, between two states of the game. */
export interface Scene { k: 'dice' | 'spin' | 'prize' | 'card' | 'move'; p: string; dice: [number, number]; rolled: number; sum: boolean; /** The dice are in the air, but the server has not said yet what they show. */ early?: boolean; spun: View['spun']; card: Move['card']; move: Move | null; at: Record<string, number> }
const SOUND: Record<string, Sound> = { buy: 'buy', won: 'sold', house: 'build', hotel: 'build', wonder: 'win', jailed: 'jail', rent: 'pay', tax: 'pay', bail: 'pay', salary: 'coin', gold: 'coin', shielded: 'coin', norent: 'coin', vacation: 'coin', sell: 'coin', mortgage: 'coin', redeem: 'pay', traded: 'coin', offer: 'message', auction: 'bid', nobid: 'bad', debt: 'bad', out: 'bad', dig: 'dig', cave: 'cave', chance: 'card', treasure: 'card', freed: 'coin', usecard: 'coin' };
const LOUD: Sound[] = ['win', 'cave', 'jail', 'bad', 'build', 'buy', 'sold', 'pay', 'coin'];
function cues(a: View, b: View, me: string) {
  if (b.status === 'done') return play('win');
  const heard = b.log.filter((l) => l.n > a.logN).map((l) => SOUND[l.k]).filter(Boolean), one = LOUD.find((s) => heard.includes(s)) ?? heard[0];
  if (one) play(one); else if (b.auction && a.auction && b.auction.bid !== a.auction.bid) play('bid');
  const mine = (v: View) => v.players[v.turn].id === me && v.phase === 'roll' && !v.auction;
  if (mine(b) && (!mine(a) || a.turnNo !== b.turnNo)) setTimeout(() => play('turn'), one ? 450 : 0);
}
/** The sound of each prize on the lucky wheel. */
const PRIZE_SOUND: Record<string, Sound> = { jackpot: 'win', street: 'win', house: 'build', storm: 'cave', storm0: 'cave', audit: 'pay', party: 'pay', jail: 'bad', shield: 'card', carpet: 'fly', carpet0: 'fly' };
/** Plays every change step by step: dice, then the figure, then the result. The screen keeps the old state until the figure has arrived. */
export function useStage(v: View, me: string): { v: View; scene: Scene | null; toss: () => void } {
  const [shown, show] = useState(v), [scene, setScene] = useState<Scene | null>(null), latest = useRef(v), now = useRef(v), busy = useRef(false), alive = useRef(true), tossed = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    latest.current = v; if (busy.current) return; busy.current = true;
    // ends early when the person leaves the app, so that nothing old is played when they come back
    const wait = (time: number) => new Promise<void>((done) => { const end = () => { clearTimeout(i); document.removeEventListener('visibilitychange', end); done(); }, i = setTimeout(end, time * speed(latest.current.rules.fast)); if (document.hidden) end(); else document.addEventListener('visibilitychange', end); });
    void (async () => {
      while (alive.current && now.current !== latest.current) {
        const a = now.current, b = latest.current, moves = b.moves.filter((m) => m.id > a.moveN), rolled = b.rolled !== a.rolled, spun = b.spun && b.spun.n !== a.spun?.n ? b.spun : null;
        if ((moves.length || rolled || spun) && a.status === 'play' && a.game === b.game && b.rolled - a.rolled < 2 && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const base: Scene = { k: 'dice', p: moves[0]?.p ?? a.players[a.turn].id, dice: rolled ? b.dice : a.dice, rolled: b.rolled, sum: rolled, spun: a.spun, card: null, move: null, at: {} };
          const goal = moves.at(-1), to = goal && board(b.world).squares[goal.to], art = to?.place && pic('places/' + to.place); if (art) new Image().src = art; // the picture is ready when the figure arrives
          const t0 = tossed.current; if (rolled) { tossed.current = 0; setScene(base); if (!t0) play('dice'); await wait(t0 ? Math.max(350, DICE - (performance.now() - t0) / speed(b.rules.fast)) : DICE); }
          if (spun) { setScene({ ...base, k: 'spin', spun }); ticks(speed(b.rules.fast)); await wait(SPIN); if (!alive.current) return; setScene({ ...base, k: 'prize', spun }); play(PRIZE_SOUND[spun.k] ?? 'coin'); await wait(PRIZE); base.spun = spun; }
          for (const m of moves) {
            if (!alive.current) return;
            if (m.card) { setScene({ ...base, k: 'card', card: m.card, sum: false }); play('card'); await wait(CARD); }
            if (m.how === 'jump') play('fly'); else steps(m.n, stepMs(m.n) * speed(b.rules.fast));
            base.at = { ...base.at, [m.p]: m.to }; setScene({ ...base, k: 'move', move: m, sum: rolled && m === moves[0] }); await wait(moveMs(m));
          }
        }
        if (!alive.current) return;
        if (rolled) tossed.current = 0; now.current = b; if (!tossed.current) setScene(null); show(b); if (!document.hidden) cues(a, b, me);
      }
      busy.current = false;
    })();
  }, [v, me]);
  /** Throws the dice at the moment of the tap. */
  const toss = () => {
    const a = now.current; if (busy.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = tossed.current = performance.now(); play('dice'); setScene({ k: 'dice', p: a.players[a.turn].id, dice: a.dice, rolled: a.rolled, sum: false, early: true, spun: a.spun, card: null, move: null, at: {} });
    setTimeout(() => { if (alive.current && tossed.current === t) { tossed.current = 0; setScene(null); } }, 4000);
  };
  return { v: shown, scene, toss };
}
