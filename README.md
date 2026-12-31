# Knight Club

Knight Club is a mobile-friendly chess app for five friends. Play 3 + 2 or 5 + 3 blitz or take 24 hours per move, share a challenge link, get a notification when it's your turn, and replay past games. The app uses Next.js, chess.js and Supabase and can run on Vercel.

## Try the practice board

With Node.js 24 installed, run the following commands from the project directory.

```sh
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:3000). On a phone-sized screen, tap **Practice**. The practice board works without a database or access code.

## Install on a phone

Send [knightclub.app/install](https://knightclub.app/install) to new players and share their access code separately. The public guide includes illustrated iPhone, iPad and Android setup steps. On a computer, scan the QR code to open the same page on a phone.

## Playing

Each player signs in with a four-digit code. The app remembers the device for 90 days. Tap your profile icon to sign out, open **View my stats**, or choose **Change avatar**. Pick one of the 25 icons and tap **Save avatar** to use it on every device.

The opponent picker and avatar dots show who is around. **Online** (green) means the player has the app visible on at least one device. **Offline** (gray) means no visible session is connected. You can still challenge an offline player. **In game** (gold) means the player is in another blitz match. **Playing Nova**, for example, means the player has that bot board on screen.

During a game, **At board** (green) means your opponent has this board on screen on at least one device. **Away** (gold) means they're elsewhere in the app. The live status disappears when Realtime is unavailable.

1. Select a friend. **3 + 2** and **5 + 3** give each player three or five minutes, with two or three seconds added after each legal move. Choose **24h per move** for a daily game with no overall time limit.
2. Tap **Challenge**. The invitation appears in the other player's app. The share and copy buttons give you a link to the same game. Anyone opening the link still needs their own code. Tap **Games** to switch boards, return to a waiting invitation or start a **New game**. You can play multiple games at once, including against the same person. You can cancel a pending game.
3. Daily games open on acceptance, even if the challenger is away. Blitz opens when the challenger returns to the invitation. Either player can cancel without a result until White makes the first legal move. That move starts Black’s clock. In daily games each reply gets a fresh 24 hours. In blitz White earns the usual increment. Match duration starts then, too. Clocks keep running if someone closes the app. The first game assigns colors at random. Subsequent games between the same players swap colors.
4. Tap a piece and destination, or drag it. On touchscreens the piece lifts above your finger. Release on the highlighted square to play the move. Use the two arrows to flip the board. The practice board is local and never affects scores. A green **Your move** badge appears beside your name during live play. The browser tab also shows whose turn it is. Ordinary moves make a soft tap and captures make a sharper click. Use the speaker icon to mute both.
5. **Leaderboard** shows all five players and all ten pairings. Tap a player for their wins, draws, losses and individual results against friends and bots. Each score is shown from that player’s perspective. Filter by clock and rank by wins or fastest win. **History** lists every finished game by date or duration. Open a game to replay it.

When you win against a friend or bot, a trophy, confetti and a short fanfare celebrate the result. The speaker button mutes the fanfare along with move sounds. With reduced motion enabled on your device, the trophy appears without animation or confetti. Replaying a game keeps the winner badge and skips the celebration.

## Playing with friends

- Tap **Takeback** after your move, before your opponent replies. Your opponent can accept, decline or play on. You can withdraw a pending request. Clocks keep running while you wait.
- Accepting restores the position before that one move. The mover keeps the time they had left before the increment. The other player gets back the time spent considering the move. Undoing the opening move pauses both clocks until White plays again.
- Tap **+10s** beside your opponent’s clock to give them ten extra seconds. Each tap adds ten seconds, even if you tap several times in a row. Gifts survive takebacks and never use your own time.
- Tap the speech bubble next to the time control to send a **Quick chat**. **Your move** and **Takeback?** send messages only. Use **Takeback** to request a move reversal. Each player’s latest phrase appears by their name for six seconds. Messages stay out of game history.

## Review moves

Tap **‹** or **›** to go back or forward one move, or tap a move in the list to jump to it. On a keyboard, use **←** and **→**. **Home** shows the starting position. **Back to live** or **End** returns to the latest move.

During a game, a gold border marks the read-only board. If your opponent replies, the position you're viewing stays put while the move list and turn indicator update. Clocks keep running and queued premoves still play on the live board.

## Premoves

While a friend or bot is thinking, tap or drag one of your pieces to queue your next move. Coral squares mark the move. Pick a different move to replace it, or cancel by tapping the **Premove ×** button or an empty square, right-clicking the board or pressing **Escape**.

Knight Club checks the move again after your opponent replies. If it’s legal, the app plays it automatically. Otherwise it clears the highlights and waits for you. You can queue a recapture on a square your own piece occupies and choose a promotion in advance. Keep the board open. The queue is local to this tab and clears if you leave the game screen or reload. The usual clock rules apply.

## Play a bot

Sign in and select **Play → Bots**. Choose **Pip** (easy), **Bolt** (medium), **Nova** (hard) or **IM** (extra hard), then pick White, Black or Random. In an untimed game, **Undo** takes you back to your last turn. For blitz, choose **3 + 2** or **5 + 3**. Clocks start on White’s first move, including when the bot plays White. Rematches swap colors.

**IM** stands for International Master. It uses Stockfish 19 Lite with a [target strength of 2000 Elo](https://github.com/official-stockfish/Stockfish/wiki/UCI-Protocol-and-Stockfish-Commands#uci_elo). The figure is an estimate. Actual strength varies with the device, position and time available. IM keeps its engine ready between turns and uses a separate full-strength search for hints.

An active bot game stays in the current browser tab through a refresh. A friend’s invitation pauses it. Decline the invitation or finish the friend match and close the result to resume. You can replay the bot game on its result screen. Completed bot games appear in **Leaderboard → Against bots** and in each player’s stats. They do not affect friend rankings or send push notifications. The browser queues results until it can sync. The server replays submitted moves and records each result once, with the time it arrived. Earlier practice games that ended before tracking began have no saved record.

Pip, Bolt and Nova use [js-chess-engine](https://github.com/josefjadrny/js-chess-engine). All four bots run in browser workers. The app checks moves and game outcomes with chess.js.

## Hints

Choose **Hints per player** when starting a friend or bot game. It starts **Off**. Pick 1, 2 or 3 to give each side that many hints for the game. Your friend sees the allowance before accepting. Each player has a separate counter next to their name.

Tap the lightbulb on your turn. Both players see up to three good moves with identical orange arrows, listed in board coordinate order. Choose any move you like. If you follow a suggestion, its arrow stays faintly visible through the next turn. In practice, the bot uses one of its own hints after you use yours. It shows its choices briefly and plays its top move.

Wait for the arrows before moving. The board locks for your turn while Stockfish calculates, including on other devices in a friend game. The clock keeps running once White has moved. A failed search or a result that arrives after the turn changes costs no hint. Takebacks keep spent hints and restore suggestions on the same line. Rematches reset both counters.

After a game with hints enabled, the recap shows how many hints each side used. Each set of arrows counts once, even if you choose a different move. Find these counts in match history or tap a player to see their individual results. Older bot games have no recorded hint counts.

Friend games run [Stockfish.js 19 Lite](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) on the server and save the same choices for both players. Bot games run the same engine in the browser. The standalone single-thread worker and its WebAssembly file come from the `stockfish@19.0.2` npm package. See the [engine credits and source](public/stockfish/NOTICE.txt) and [GPLv3 license](public/stockfish/Copying.txt).

## Alerts

When push is configured, Knight Club requires notifications before you can start a game. Setup opens automatically on each device after sign-in or when alerts are off. Choose **Turn on alerts**, then **Allow**. If permission is blocked, allow notifications in settings and return to the app. You can always sign out. Under the bell, tap **Send test notification** to verify delivery to that device. The app confirms when its service worker receives the test. If you see a confirmation but no banner, check the device’s notification settings and Focus mode.

Alerts cover incoming challenges, acceptances, turns and quick chats. If the challenger plays White, the acceptance alert also announces the first move. Challenges and test notifications go through immediately.

When you’re away, chat notifications show the sender’s name and the exact message. Tap one to return to the match. A visible Knight Club window on any device confirms incoming turns and chats so all your devices stay quiet. Chats from another board appear briefly at the bottom with an **Open** button. The server waits 1.8 seconds for confirmation before sending a push. If a few chats arrive during that window, only the latest goes out. Chat alerts are separate from turn alerts and leave your badge alone.

The bell and supported app icons count games that need a response or move. **Games** shows all your boards and invitations with your turns first. Switching away from a live game leaves its clock running. An offline device may show an older badge until you reopen the app. The sound button controls board audio. To stop pushes on this device, choose **Turn off alerts** under the bell.

On iPhone or iPad, open the site in Safari. Tap **Share** (the square with an up arrow) on the toolbar. If the toolbar has no Share button, open the **three lines** or **•••** beside the address and tap **Share**. Choose **Add to Home Screen**, turn on **Open as Web App** if shown, then tap **Add**. Launch Knight Club from the Home Screen, sign in and enable alerts. In **Settings → Notifications → Knight Club**, allow notifications and badges. [Apple’s Web Push guide](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) covers iOS and iPadOS 16.4 and later.

## App updates

When you return to Knight Club, a signed-in page checks for a new release. It checks again every minute while visible and online. If your page is behind, tap **Update** or anywhere on the prompt to refresh before continuing. The prompt waits until you’re idle and out of games, pending challenges and unfinished practice positions. A fresh page already running the latest version skips the prompt.

On Vercel the page and `/api/version` use `VERCEL_DEPLOYMENT_ID`. Elsewhere, set `KNIGHT_CLUB_BUILD_ID` to a unique value per release to enable update checks.

## Set up multiplayer

1. Create a Supabase project or a PostgreSQL 17 database. Run the SQL files in [supabase/migrations](supabase/migrations) in order with a role that can create roles. Set a random password for the `knight_club_app` login outside the migrations.
2. Copy [.env.example](.env.example) to `.env.local`. Set `DATABASE_URL` to the connection string for that login. For Supabase, use the transaction pooler on port 6543. The app verifies the pooler certificate using the public CA in [lib/ca.ts](lib/ca.ts).
3. Set `SESSION_SECRET` to at least 32 random bytes encoded as hex. Give each player a distinct four-digit code, preserving leading zeros. The names in [lib/chess.ts](lib/chess.ts) each need a corresponding server variable such as `KEAGAN_CODE`. The optional `KEAGAN_SURNAME` and corresponding surname variables for other players are returned only to signed-in players. The first names remain stable IDs for scores, sessions and notifications.
4. To enable live presence and game updates, set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Supabase Presence tracks each connected tab by player name and a random tab ID. Broadcast shares screen visibility, an expiry time and the creation time of a live friend board or the name of the bot on screen. After a sudden connection loss, the indicator can take about 20 seconds to switch to Offline. The app keeps no presence history and uses polling for game updates if Realtime is unavailable.
5. For push alerts, run `npx web-push generate-vapid-keys`. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and an HTTPS site URL for `VAPID_SUBJECT`. Restart the development server after changing variables.

To deploy on Vercel, set the corresponding production environment variables in your Vercel project. Keep credentials, private keys and player codes out of source control.

The Next.js API verifies signed HttpOnly sessions, serializes game updates in Postgres, checks legal moves with chess.js and uses server time. Expired clocks settle on the next request with the original deadline. Only the server role can access the private chess tables. Realtime broadcasts a refresh signal and the app fetches state from the authenticated API. Push subscriptions stay on the server.

Four-digit codes are intended for low-stakes games among friends. Anyone who knows a player's code can play as them. The API rate-limits attempts. Rotate the session secret to invalidate existing sessions.

## Testing

Run `npm test`, `npm run typecheck` and `npm run build` for the rules, types and production build.

With the development server running, install Chromium with `npx playwright install chromium` and run `npm run test:board` to check mouse and touch controls on the practice board.

Run `npm run test:install` to check the public guide, device controls, copy link, install prompt and Home Screen launch. These checks do not require a database.

The multiplayer tests require an isolated local database. They check that the connection string in `.env.local` uses the project's `.private` directory as its Unix socket host. The predev script can restart an existing cluster at `.private/pg` on port 55473. Use separate test credentials and push keys. For the browser and presence suites, start the local server with `VAPID_PUBLIC_KEY="" npm run dev` so those sessions do not need push subscriptions. Use the normal local keys for the push suite.

- `npm run test:bots` plays Pip, Bolt and Nova in desktop and mobile layouts with a simulated club session. It checks engine replies, undo, clock choices, interruptions, rematches and reloading.
- `npm run test:im` plays IM in Chromium and mobile WebKit with a simulated club session. It checks the Stockfish rating setting, engine replies, recovery, hints, rematches and result reporting.
- `npm run test:hints` exercises the Stockfish worker, arrows and counters in Chromium and mobile WebKit with a simulated club session.
- `npm run test:friend-hints` checks the server engine and two live boards against the isolated local database with push disabled. It covers shared arrows, simultaneous requests, rematches, blocked moves during analysis and per-game recaps.
- `npm run test:alerts` checks required notification setup and recovery with simulated browser permissions.
- `npm run test:browser` signs in all five players and checks challenges, simultaneous matches, clocks, takebacks, time gifts, quick chat, standings and history.
- `npm run test:ongoing` checks avatar persistence, bot results and multiple concurrent games in the local development cluster. Use the local server with push disabled.
- `npm run test:presence` checks visibility changes, multiple devices, reconnects and player status during a game. Enable Realtime on the local server and use a separate local session secret so tests use a different channel.
- `npm run test:premove` checks queuing, cancellation, conditional captures, promotions and turn changes with simulated replies on desktop and mobile.
- `npm run test:push` uses temporary Chrome profiles to check real Web Push delivery for challenges, turns and quick chats. It simulates app badge calls and foreground, hidden and closed app states. This test requires Google Chrome.
- `npm run test:updates` checks the update prompt with simulated releases and matches on desktop and mobile. Start the local server with `KNIGHT_CLUB_BUILD_ID=local-v1 npm run dev` first.
