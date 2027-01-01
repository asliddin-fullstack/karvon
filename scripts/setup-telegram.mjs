// Connects the bot to the published game. Run: node scripts/setup-telegram.mjs https://<game address>
// Reads the token from .dev.vars and never prints it. Does not change the bot's name.
import { readFileSync } from 'node:fs';

const origin = new URL(process.argv[2]).origin;
const vars = Object.fromEntries([...readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').matchAll(/^(\w+)="?([^"\r\n]*)"?/gm)].map((m) => [m[1], m[2]]));

async function call(method, body = {}) {
  const res = await fetch(`https://api.telegram.org/bot${vars.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const j = await res.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}

await call('setWebhook', { url: `${origin}/telegram/webhook`, secret_token: vars.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'] });
await Promise.all([
  call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Sky Games', web_app: { url: `${origin}/` } } }),
  call('setMyCommands', { commands: [{ command: 'start', description: 'Open the game' }] }),
  call('setMyCommands', { language_code: 'ru', commands: [{ command: 'start', description: 'Открыть игру' }] }),
  call('setMyCommands', { language_code: 'uz', commands: [{ command: 'start', description: 'Oʻyinni ochish' }] }),
]);
const [hook, menu, commands] = await Promise.all([call('getWebhookInfo'), call('getChatMenuButton'), call('getMyCommands')]);
console.log(JSON.stringify({ webhook: hook.url, pending: hook.pending_update_count, lastError: hook.last_error_message ?? null, menu, commands }, null, 1));
