# Checkmate Trail

A chess PWA for phones and computers. Phones play in landscape, while computer windows work in either orientation. Children choose a nickname and animal avatar, solve 68 short riddles across five worlds, and earn trophies in five boss battles. The tap-to-move board scales from 4×4 to 8×8. Hebrew is the default. The language button switches between Hebrew and English and remembers the choice in the browser. Pick Normal, Barbie, Pokémon #1, Pokémon #2, or Toy Story from the Themes menu to change the board, pieces, and interface colors. The themes use original palettes and symbols.

## Run locally

From this directory, run `python3 -m http.server 8000` and visit `http://localhost:8000`. Use a landscape mobile viewport to preview the phone layout. Supported browsers can install the app from their browser menu. Portrait phones prompt the player to turn the device. On computers, use the arrow keys to navigate the board and Enter or Space to select a square or play a move.

Run the curriculum and engine checks with `node --test tests/*.test.mjs` using Node.js 22.18+ or 24+.

## Publish on GitHub Pages

Add these files at the root of a GitHub repository and push them to the publishing branch. In **Settings → Pages**, select **Deploy from a branch**, choose that branch and **/(root)**, then save. There is no build step. The relative URLs support both repository sites and custom domains. [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Rules and progress

Players can skip ahead by up to two puzzles within the current world. Every puzzle in that world must be solved before its boss opens, and the next world opens after the boss is beaten.

Full-board standard games load chess.js 1.4.0 from jsDelivr, with the same version bundled as a fallback. The custom grid engine handles smaller boards and the kingless variants. Mini-chess uses king safety and checkmate with single-step pawns and no castling. The bot mostly chooses from legal moves at random and sometimes favors captures and promotions.

The app sends the four profile fields directly to the configured Apps Script endpoint: `KidName`, `CurrentLevel`, `Stars`, and `CompletedJSON`. It expects a GET response with the list of profiles, and posts one profile object as JSON using `text/plain` to keep the cross-origin request simple. The selected avatar lives in an `avatar_*` entry and each trophy in a `boss_*` entry in `CompletedJSON`. Completed puzzles, stars, and trophies sync through the same profile across devices. Pending updates are saved immediately and retried automatically with backoff when a connection fails. Each move in the current round is stored on the current device, so a reload or offline interruption can be resumed from the trail. Streaks also stay on that device. The service worker caches the app and the curriculum for offline play after the initial load.
