# Karvon

![Bronze figures on coloured bases while a light passes over them](docs/screenshots/invite.webp)

A multiplayer property board game that runs inside Telegram. Buy streets, build houses, trade with friends and be the last one standing.

**Play:** [@sky_corp_bot](https://t.me/sky_corp_bot)

| Home | Choose a board | Choose a figure |
|---|---|---|
| ![Home screen](docs/screenshots/home.webp) | ![Five boards to choose from](docs/screenshots/boards.webp) | ![Seventeen bronze figures](docs/screenshots/figures.webp) |

| Classic | Landing on a street | Mr. Worldwide |
|---|---|---|
| ![The classic board](docs/screenshots/classic.webp) | ![Title deed of Venice](docs/screenshots/landing.webp) | ![The bigger board with 15 players](docs/screenshots/mr-worldwide.webp) |

| House rules | Building | Trading |
|---|---|---|
| ![House rules for a new game](docs/screenshots/rules.webp) | ![Building houses](docs/screenshots/build.webp) | ![A trade between two players](docs/screenshots/trade.webp) |

| World Wonders | Lucky Wheel | Death Valley |
|---|---|---|
| ![World Wonders board](docs/screenshots/world-wonders.webp) | ![Lucky Wheel board](docs/screenshots/lucky-wheel.webp) | ![Gold mine on the Death Valley board](docs/screenshots/death-valley.webp) |

## Features

- **Classic rules:** colour sets, houses and hotels, mortgages, auctions, jail, Chance and Treasure cards, and bankruptcy
- **Play with anyone:** invite friends with a moving card and a button, join an open room, or add computer players
- **Live text chat and voice**, with a small speaker icon next to whoever is talking
- **Trading** of streets and money, with both sides next to each other
- **No round limit:** play until one player is left, or end early when everybody agrees
- **House rules:** the host can switch double rent, vacation cash, auctions, even building and "no rent for an owner in jail" and fast animations on or off
- **One minute per move**, and the host can pause the game
- **A leaderboard** and turn notifications from the bot
- **Three languages:** English, Russian and Uzbek
- **Sounds and step-by-step moves**, so everybody can follow the game
- **17 bronze figures** to choose from, each with a colour that is easy to tell apart

## Boards

| Board | Squares | Players | What is special |
|---|---|---|---|
| Classic | 40 | 12 | The classic rules |
| Mr. Worldwide | 48 | 15 | Fly between airports you own |
| World Wonders | 40 | 12 | Finish a set and build a wonder that doubles its rent |
| Lucky Wheel | 40 | 12 | Twelve prizes and traps, from a free street to a storm; taxes and fines grow the jackpot |
| Death Valley | 40 | 12 | Dig for gold, but the mine may fall in |

## How it works

- **App:** React 19, TypeScript and Vite
- **Server:** a Cloudflare Worker, with one Durable Object per room. The server runs the rules and rolls the dice; the app only shows the result.
- **Database:** Cloudflare D1, for players, open rooms and results
- **Voice:** WebRTC, directly between phones

```
src/shared   boards, rules and computer players
src/worker   API, rooms, Telegram bot
src/app      screens, translations, pictures
test         rule tests and full simulated games
```

## Run it locally

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

Open `http://localhost:8787/?dev=1`. Use `?dev=2` in another window to join as a second player. No bot token is needed for this.

```bash
npm test            # rule tests and simulated games on every board
npm run typecheck
```

## Publish your own copy

1. Create a bot with [@BotFather](https://t.me/BotFather). Copy `.dev.vars.example` to `.dev.vars`, then add the token and a long random webhook secret.
2. Create a database with `npx wrangler d1 create karvon` and put its id in `wrangler.jsonc`.
3. Create the tables and publish:

   ```bash
   npx wrangler d1 migrations apply karvon --remote
   npm run deploy
   ```

4. Save the same two values on Cloudflare:

   ```bash
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   ```

5. In BotFather, open your bot and switch on its main Mini App with the same address. Invitations then open the room with one tap.
6. Connect the bot: `node scripts/setup-telegram.mjs https://<your address>`

Voice may fail on some mobile networks without a relay. To add one, set the `TURN_KEY_ID` and `TURN_KEY_TOKEN` secrets from Cloudflare Realtime.

## Credits

The engravings and photographs come from the [Cleveland Museum of Art](https://www.clevelandart.org/open-access) Open Access collection (CC0), [Wikimedia Commons](https://commons.wikimedia.org) and [Openverse](https://openverse.org) (public domain or CC0). Each one is listed with its source in [`credits.json`](src/app/pics/credits.json). The bronze figures, the frame of the lucky wheel and three Death Valley drawings were made for this game with AI.
