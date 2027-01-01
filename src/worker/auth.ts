import type { Env } from './env';
import { verifyInitData } from './init-data';

/** The Telegram user, or null. On a local dev server "dev:7" signs in as made-up player 7. */
export async function whoIs(initData: string, env: Env): Promise<{ userId: number; firstName: string } | null> {
  if (env.DEV_FAKE_USER === '1') { const m = /^dev:(\d{1,3})$/.exec(initData); if (m) return { userId: Number(m[1]), firstName: 'Player ' + m[1] }; }
  return initData && env.TELEGRAM_BOT_TOKEN ? verifyInitData(initData, env.TELEGRAM_BOT_TOKEN) : null;
}
