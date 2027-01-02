# Sky Games

Six multiplayer games for friends, inside Telegram. **Play:** [@sky_corp_bot](https://t.me/sky_corp_bot)

| Menu | Monopoly | Mafia | Bunker |
|---|---|---|---|
| ![Stars draw a row of houses](docs/screenshots/menu.webp) | ![The classic board](docs/screenshots/classic.webp) | ![Chips with faces fly to the suspects](docs/screenshots/mafia-vote.webp) | ![A survivor at the table of the shelter](docs/screenshots/bunker.webp) |

| Durak | Burkozyol | Cashflow | Trading |
|---|---|---|---|
| ![Beating cards on a green table](docs/screenshots/durak.webp) | ![A combination takes the lead](docs/screenshots/burkozyol.webp) | ![A board over a painted city street](docs/screenshots/clouds-city.webp) | ![A trade between two players](docs/screenshots/trade.webp) |

| Game | Players | In short |
|---|---|---|
| Monopoly | 2–15 | Classic rules on five boards: Classic, Mr. Worldwide, World Wonders, Lucky Wheel and Death Valley |
| Mafia | 5–15 | Secret roles and one final vote, played like a film |
| Bunker | 4–16 | A disaster, and a shelter with room for half |
| Durak | 2–6 | 36 cards, beat or take |
| Burkozyol | 2–4 | Four cards, bura and penalty points |
| Cashflow | 2–6 | Our own money game: earn more than you spend, then reach your dream |

Every game has voice and text chat, computer players, invitations, and English, Russian and Uzbek.

## How it works

React and TypeScript in the app; a Cloudflare Worker with one Durable Object per room on the server; D1 for players and results; WebRTC for voice. The server runs the rules, and each phone gets only what its player may see.

`src/shared` rules · `src/worker` server and bot · `src/app` screens · `test` tests

## Run

Needs Node.js 22.12 or newer.

```bash
npm install
npm run dev     # http://localhost:8787/?dev=1, and ?dev=2 for a second player
npm test
```

## Publish your own copy

1. Create a bot with [@BotFather](https://t.me/BotFather) and switch on its main Mini App. Copy `.dev.vars.example` to `.dev.vars`, and add the token and a long random webhook secret.
2. Run `npx wrangler d1 create karvon` and put the id in `wrangler.jsonc`.
3. Publish and connect the bot:

   ```bash
   npx wrangler d1 migrations apply karvon --remote
   npm run deploy
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   node scripts/setup-telegram.mjs https://<your address>
   ```

For voice on difficult networks, set `TURN_KEY_ID` and `TURN_KEY_TOKEN` from Cloudflare Realtime.

## Credits

Engravings, paintings and photographs: [Cleveland Museum of Art](https://www.clevelandart.org/open-access), [Wikimedia Commons](https://commons.wikimedia.org) and [Openverse](https://openverse.org), public domain or CC0, all listed in [`credits.json`](src/app/pics/credits.json). Figures, characters and some scenes were made with AI. The Uzbek narrator may not be used commercially.
