# Checkmate Trail

A chess PWA for phones and computers. Phones play in landscape, while computer windows work in either orientation. Children choose a nickname and animal avatar, solve 68 short riddles, play 12 guided practice matches, and earn trophies in five boss battles. The tap-to-move board scales from 4×4 to 8×8. Hebrew is the default. The language button switches between Hebrew and English and remembers the choice in the browser. The Themes menu switches the board colors and illustrated chess pieces. The four themed sets use original artwork.

## Run locally

From this directory, run `python3 -m http.server 8000` and visit `http://localhost:8000`. Use a landscape mobile viewport to preview the phone layout. Supported browsers can install the app from their browser menu. Portrait phones prompt the player to turn the device. On computers, use the arrow keys to navigate the board and Enter or Space to select a square or play a move.

Run the curriculum and engine checks with `node --test tests/*.test.mjs` using Node.js 22.18+ or 24+.

## Publish on GitHub Pages

Add these files at the root of a GitHub repository and push them to the publishing branch. In **Settings → Pages**, select **Deploy from a branch**, choose that branch and **/(root)**, then save. There is no build step. The relative URLs support both repository sites and custom domains. [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Rules and progress

Choose **Basic Chess**, **Basic II**, or **Basic III** from the trail. Basic Chess is the original course. Basic II and Basic III each contain five groups with a warm-up puzzle and 20 mini-matches per group. Basic III offers new positions at the same difficulty as Basic II. Every mini-match uses a 4×4 or 5×5 board with 10–16 starting pieces. Lock icons mark the steps that have yet to open.

Players can skip ahead by up to two riddles within each group. Practice matches divide the groups and teach specific goals such as two captures, a first promotion, or giving check on a small board. A short bilingual explanation opens the first time each skill or match appears. Use **How to play** to review it. The next world opens after the riddles, practice matches, and boss of the current world are complete. Existing riddle and trophy completions stay credited when new practice matches are added.

Full-board standard games load chess.js 1.4.0 from jsDelivr, with the same version bundled as a fallback. The custom grid engine handles smaller boards and the kingless variants. Mini-chess uses king safety and checkmate with single-step pawns and no castling. The bot mostly chooses from legal moves at random and sometimes favors captures and promotions.

The app sends `KidName`, `CurrentLevel`, `Stars`, and `CompletedJSON` to the configured Apps Script endpoint. The selected avatar, practice completions, trophies, and completions in Basic II and III use separate identifiers in `CompletedJSON`. The app can read the legacy endpoint’s known first-row-as-headers format. To continue on another device, select the same synced nickname. Pending updates are saved immediately and retried automatically. Each course has its own in-progress round on the current device, so players can switch courses and later resume any of them.

## Shared admin

Tap the knight crest five times quickly to open the caretaker’s room. The account list and edits require the server-side admin key. See [Apps Script setup](apps-script/README.md) to connect the room to an existing profile spreadsheet.

The overview shows each player’s course progress, stars, trophies, last play, and active play time this week. Weeks start Monday in Toronto. Time is counted during visible, focused games and pauses after one minute of inactivity. The dashboard reports time recorded since this feature was introduced.
