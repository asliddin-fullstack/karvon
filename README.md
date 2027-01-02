# Sky Games

![Playing cards fly past the moon above the characters of the games](docs/screenshots/invite.webp)

Six multiplayer games for friends, inside Telegram: **Monopoly** on five boards of our own, **Mafia**, **Bunker**, **Durak**, **Burkozyol** and **Above the Clouds**.

**Play:** [@sky_corp_bot](https://t.me/sky_corp_bot)

| Mafia: voting with chips | Mafia: night on the train | Mafia: the table has decided |
|---|---|---|
| ![Chips with faces fly over the table to the suspects](docs/screenshots/mafia-vote.webp) | ![A film still of the night with a line of text](docs/screenshots/mafia-night.webp) | ![The accused player alone in the light with the chips in front](docs/screenshots/mafia-words.webp) |

| Bunker | Durak | Burkozyol |
|---|---|---|
| ![A survivor at the table of the shelter](docs/screenshots/bunker.webp) | ![Beating cards on a green table](docs/screenshots/durak.webp) | ![A combination takes the lead](docs/screenshots/burkozyol.webp) |

| Above the Clouds: the city | Two offers | The sky |
|---|---|---|
| ![A board over a painted city street](docs/screenshots/clouds-city.webp) | ![An apple stand and a workshop for sale](docs/screenshots/clouds-offers.webp) | ![The second board over a pink cloud](docs/screenshots/clouds-sky.webp) |

## Monopoly

| Home | Choose a board | Choose a figure |
|---|---|---|
| ![Home screen](docs/screenshots/home.webp) | ![Five boards to choose from](docs/screenshots/boards.webp) | ![Sixteen bronze figures](docs/screenshots/figures.webp) |

| Classic | Landing on a street | Mr. Worldwide |
|---|---|---|
| ![The classic board](docs/screenshots/classic.webp) | ![Title deed of Venice](docs/screenshots/landing.webp) | ![The bigger board with 15 players](docs/screenshots/mr-worldwide.webp) |

| House rules | Building | Trading |
|---|---|---|
| ![House rules for a new game](docs/screenshots/rules.webp) | ![Building houses](docs/screenshots/build.webp) | ![A trade between two players](docs/screenshots/trade.webp) |

| World Wonders | Lucky Wheel | Death Valley |
|---|---|---|
| ![World Wonders board](docs/screenshots/world-wonders.webp) | ![Lucky Wheel board](docs/screenshots/lucky-wheel.webp) | ![Gold mine on the Death Valley board](docs/screenshots/death-valley.webp) |

## The party games

| Game | Players | In short |
|---|---|---|
| Mafia | 5–15 | Secret roles, played like a film. Everybody sits at one table and the camera flies to whoever speaks or accuses. A vote is one tap: your chip, with your face on it, flies to the player you suspect, and each vote is final. Play in the city, on a night train, on a ship or in old Bukhara. A sheriff checks one person every night and has a single bullet. Bigger games bring a lover, an avenger, a maniac, a journalist, a lawyer and a bodyguard. After the game there are prizes for the best liar and the sharpest eye. Everybody has a private notebook with a cork board of who voted against whom, a narrator leads the night in three languages, and the last vote can be sent to a chat as a short film. |
| Bunker | 4–16 | A disaster, and a shelter with room for half. Open a card each round and explain why you should go in. In round 3 the radio adds one more need, and a diary tells how the year went. |
| Durak | 2–6 | 36 cards, beat or take. Throw cards with a swipe; hints are off unless you ask. Passing the attack on is a switch. New card backs are won by playing. |
| Burkozyol | 2–4 | Four cards each, played with a swipe; bura, molodka, Moscow and four ends. Twelve penalty points lose. |
| Above the Clouds | 2–6 | A money game of our own, painted by impressionists. Work, pay bills and buy homes, shops and shares in the city. When your income covers your bills, the view flies up through the clouds to a second board, and the first to reach their dream wins |

Each game has its own painted characters, computer players, chat and voice. When a game ends, the host opens the same room for another round, and new friends can join by the same link. At night in Mafia the town can't talk, and the dead only hear each other. Secrets never leave the server: every phone gets only what its player may see.

## Features

- **Classic rules:** colour sets, houses and hotels, mortgages, auctions, jail, Chance and Treasure cards, and bankruptcy
- **Play with anyone:** invite friends with a moving card and a button, join an open room, or add computer players
- **Live text chat and voice**, with one microphone button at the top of every table and a small speaker icon next to whoever is talking
- **Trading** of streets and money, with both sides next to each other
- **No round limit:** play until one player is left, or end early when everybody agrees
- **House rules:** the host can switch double rent, vacation cash, auctions, even building and "no rent for an owner in jail" and fast animations on or off
- **One minute per move**, and the host can pause the game
- **A leaderboard** and turn notifications from the bot
- **Three languages:** English, Russian and Uzbek
- **Smooth moves:** every card glides from where it really was, and every step can be followed
- **16 bronze figures** to choose from, each with a colour that is easy to tell apart

## Boards

| Board | Squares | Players | What is special |
|---|---|---|---|
| Classic | 44 | 12 | The classic rules |
| Mr. Worldwide | 52 | 15 | Fly between airports you own |
| World Wonders | 44 | 12 | Finish a set and build a wonder that doubles its rent |
| Lucky Wheel | 44 | 12 | Twelve prizes and traps, from a free street to a storm; taxes and fines grow the jackpot |
| Death Valley | 44 | 12 | Dig for gold, but the mine may fall in |

## How it works

- **App:** React 19, TypeScript and Vite
- **Server:** a Cloudflare Worker, with one Durable Object per room. The server runs the rules and rolls the dice; the app only shows the result.
- **Database:** Cloudflare D1, for players, open rooms and results
- **Voice:** WebRTC, directly between phones

```
src/shared   boards, rules and computer players (party/ has the five other games)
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

The engravings and photographs come from the [Cleveland Museum of Art](https://www.clevelandart.org/open-access) Open Access collection (CC0), [Wikimedia Commons](https://commons.wikimedia.org) and [Openverse](https://openverse.org) (public domain or CC0). The Uzbek narrator may not be used commercially. Each one is listed with its source in [`credits.json`](src/app/pics/credits.json). The bronze figures, the painted rooms and characters of the party games, the court cards, the frame of the lucky wheel and three Death Valley drawings were made for this game with AI.
