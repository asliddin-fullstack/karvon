import { scoreOf, type Score } from '../shared/backs';
import type { Env } from './env';
export const score = async (env: Env, uid: number): Promise<Score> => scoreOf((await env.DB.prepare("SELECT world, COUNT(*) games, SUM(CASE WHEN world = 'durak' THEN place < players ELSE place = 1 END) wins FROM results WHERE user_id = ? GROUP BY world").bind(uid).all<{ world: string; games: number; wins: number }>()).results);
/** The chosen back. A card game must start even when the database does not answer. */
export const backOf = async (env: Env, uid: number): Promise<number> => (await env.DB.prepare('SELECT back FROM users WHERE id = ?').bind(uid).first<{ back: number }>().catch(() => null))?.back ?? 0;
