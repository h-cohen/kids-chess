# Checkmate Trail

A landscape-first Android chess PWA. Children choose a nickname and animal avatar, solve 68 short riddles across five worlds, and earn trophies in five boss battles. The tap-to-move board scales from 4×4 to 8×8. Hebrew is the default. The language button switches between Hebrew and English and remembers the choice on the phone.

## Run locally

From this directory, run `python3 -m http.server 8000` and visit `http://localhost:8000`. Use a landscape mobile viewport to preview the phone layout. Android browsers that allow installation can install the app from the browser menu or the in-app install button. The manifest requests landscape orientation, and the browser version prompts the player to turn their phone when it is in portrait.

Run the curriculum and engine checks with `node --test tests/*.test.mjs` using Node.js 22.18+ or 24+.

## Publish on GitHub Pages

Add these files at the root of a GitHub repository and push them to the publishing branch. In **Settings → Pages**, select **Deploy from a branch**, choose that branch and **/(root)**, then save. There is no build step. The relative URLs support both repository sites and custom domains. [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Rules and progress

Full-board standard games load chess.js 1.4.0 from jsDelivr, with the same version bundled as a fallback. The custom grid engine handles smaller boards and the kingless variants. Mini-chess uses king safety and checkmate with single-step pawns and no castling. The bot mostly chooses from legal moves at random and sometimes favors captures and promotions.

The app sends the four profile fields directly to the configured Apps Script endpoint: `KidName`, `CurrentLevel`, `Stars`, and `CompletedJSON`. It expects a GET response with the list of profiles, and posts one profile object as JSON using `text/plain` to keep the cross-origin request simple. The selected avatar lives in an `avatar_*` entry and each trophy in a `boss_*` entry in `CompletedJSON`. Streaks stay on the phone. The app saves pending updates locally and retries when connectivity returns or the phone brings the app back into focus. The service worker caches the app and the curriculum for offline play after the initial load.
