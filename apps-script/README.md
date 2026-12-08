# Shared admin setup

The player app uses the existing Apps Script web app URL in `storage.js`. The caretaker’s room unlocks after five fast taps on the knight crest. Its form asks for an admin key and sends it only after the web app advertises admin support.

The script in `Code.gs` is a complete implementation of the profile API. Before activating it, compare it with the current script so any additional endpoints or behavior in use can be retained. Test a copy of the existing spreadsheet first. The first four columns of the production profile tab must be `KidName`, `CurrentLevel`, `Stars`, and `CompletedJSON`, in that order. Existing profile rows stay in the same tab.

In **Project Settings → Script properties**, set the following values.

| Property | Value |
| --- | --- |
| `PROFILE_SHEET_ID` | The existing spreadsheet ID |
| `PROFILE_SHEET_NAME` | The existing profile tab name. The default is `Profiles`. |
| `ADMIN_KEY` | A random key of 32 to 256 characters generated and kept in your password manager |

Once you have verified the copy, update the existing Apps Script web app deployment to the new version so the URL already in the PWA stays the same. The public gameplay API runs as the spreadsheet owner. The admin calls verify the key on the server. Never put the key in the GitHub repository or add it to a URL. [Google Apps Script web app deployment](https://developers.google.com/apps-script/guides/web)

The endpoint accepts the existing four profile fields. For profiles changed by admin, updated clients send an additional revision token with gameplay saves. Every admin change supersedes pending gameplay saves made against an earlier profile revision and resets that profile’s in-progress round on each synced device. Deletions physically remove the profile row and keep a hashed nickname tombstone in Script Properties so offline saves cannot recreate it. The admin can later add the nickname again explicitly. Streaks remain device-specific during play. Editing a streak here sets the value each device starts with after synchronization.

The first time an updated browser syncs active play, the script creates a `CheckmateActivity` tab with weekly totals per player and browser. Retries update the same total. Admin reports combine those totals across devices. The public profile list excludes the activity records. Renaming a player moves their recorded time to the new name, and removing a player deletes their activity rows.
