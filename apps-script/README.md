# Shared admin setup

The player app uses the existing Apps Script web app URL in `storage.js`. The caretaker’s room unlocks after five fast taps on the knight crest. Its form asks for an admin key and sends it only after the web app advertises admin support.

Replace the legacy Apps Script code with `Code.gs`. It defaults to the existing `Sheet1` tab and supports `KidName`, `CurrentLevel`, `Stars`, `CompletedJSON`, and `LastUpdated`. If the tab starts with a legacy player row, the first request inserts a header row above it and keeps the current records. An empty tab gets the headers, and an unrelated layout is rejected. Test against a copy of the existing spreadsheet before updating the live deployment.

In **Project Settings → Script properties**, set the following values.

| Property | Value |
| --- | --- |
| `PROFILE_SHEET_ID` | The existing spreadsheet ID |
| `PROFILE_SHEET_NAME` | Optional. Set it only if the profile tab uses a name other than `Sheet1`. |
| `ADMIN_KEY` | The admin password you choose. Five characters are enough. Existing longer keys also work. |

Five failed attempts in a 15-minute window temporarily lock the admin panel until that window ends. Gameplay saves continue during the lockout.

After verifying the copy, use **Deploy → Manage deployments → Edit → New version → Deploy** on the existing web app. This keeps the URL already configured in the PWA. To sign in, tap the knight crest five times and enter the value you set for `ADMIN_KEY`. The admin requests verify it on the server. Store it in Script properties and your password manager. [Google Apps Script deployment versions](https://developers.google.com/apps-script/guides/versions)

The endpoint accepts the existing four profile fields. For profiles changed by admin, updated clients send an additional revision token with gameplay saves. Every admin change supersedes pending gameplay saves made against an earlier profile revision and resets that profile’s in-progress round on each synced device. Deletions physically remove the profile row and keep a hashed nickname tombstone in Script Properties so offline saves cannot recreate it. The admin can later add the nickname again explicitly. Streaks remain device-specific during play. Editing a streak here sets the value each device starts with after synchronization.

The first time an updated browser syncs active play, the script creates a `CheckmateActivity` tab with weekly totals per player and browser. Retries update the same total. Admin reports combine those totals across devices. The public profile list excludes the activity records. Renaming a player moves their recorded time to the new name, and removing a player deletes their activity rows.
