import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { claim, dayOf, isOwner, readStats, statsTables, statsText } from '../src/worker/stats';

/** A real SQLite database with the real migrations, dressed up as D1. */
function make() {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite'), q = new DatabaseSync(':memory:');
  for (const f of readdirSync('migrations').sort()) q.exec(readFileSync('migrations/' + f, 'utf8'));
  const prepare = (sql: string, a: unknown[] = []): any => ({ bind: (...b: unknown[]) => prepare(sql, b), first: async () => q.prepare(sql).get(...a) ?? null, all: async () => ({ results: q.prepare(sql).all(...a) }), run: async () => q.prepare(sql).run(...a) });
  return { q, db: { prepare, batch: (l: any[]) => Promise.all(l.map((x) => x.all())) } as unknown as D1Database };
}
const now = Date.UTC(2027, 0, 10, 20, 0); // already 11 January in Tashkent

describe('/stats', () => {
  it('counts people, days and games', async () => {
    const { q, db } = make(), d = dayOf(now), t0 = Date.UTC(2027, 0, 10, 19, 0);
    q.exec(`INSERT INTO users (id, name, since) VALUES (1, 'a', NULL), (2, 'b', ${t0}), (3, 'c', ${t0 - 1}), (4, 'd', ${t0 - 20 * 86400000})`);
    q.exec(`INSERT INTO visits VALUES (${d}, 1), (${d}, 2), (${d - 1}, 1), (${d - 6}, 3), (${d - 7}, 4)`); q.exec('INSERT INTO starts VALUES (1, 1), (9, 1)');
    q.exec(`INSERT INTO results VALUES ('g1', 1, 1, 3, 2, 0, 0, 'mafia', ${t0}), ('g1', 2, 2, 3, 2, 0, 0, 'mafia', ${t0}), ('g2', 1, 1, 3, 1, 0, 0, 'wheel', ${t0 - 1}), ('g3', 1, 1, 3, 1, 0, 0, 'mafia', 5)`);
    const s = await readStats(db, now);
    expect(s).toMatchObject({ people: 4, fresh: 1, freshWeek: 2, today: 2, week: 3, only: 1, players: 2, games: 3, gamesToday: 1, gamesWeek: 2, friends: 1 }); expect(s.top[0]).toMatchObject({ world: 'mafia', n: 2 });
    for (const l of ['en', 'ru', 'uz'] as const) { const x = statsText(s, l); expect(x).not.toMatch(/undefined|NaN/); expect(x).toContain('11.01 ██████████ 2'); expect(x).toContain('05.01 █████····· 1');
      const y = statsTables(s, l); expect(y).not.toMatch(/undefined|NaN/); expect(y.match(/<table/g)).toHaveLength(3); expect(y).toContain('<td align="left">11.01</td><td align="right">2</td><td align="right">1</td>'); expect(y).toContain('<td align="left">10.01</td><td align="right">1</td><td align="right">1</td>'); }
  });
  it('works on an empty database', async () => { const { db } = make(); expect(statsText(await readStats(db, now), 'en')).toContain('Opened the app: <b>0</b>'); });
  it('has one owner, made by a code that works once', async () => {
    const { q, db } = make(); q.prepare("INSERT INTO settings VALUES ('claim', ?)").run(createHash('sha256').update('right').digest('hex'));
    expect(await claim(db, 'wrong', 5)).toBe(false); expect(await isOwner(db, 5)).toBe(false); expect(await claim(db, 'right', 7)).toBe(true); expect(await isOwner(db, 7)).toBe(true);
    expect(await claim(db, 'right', 5)).toBe(false); expect(await isOwner(db, 5)).toBe(false);
  });
});
