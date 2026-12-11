# Take down sold items on the other apps (tracker only)

Run from `~/Desktop/Declutter/tracker` when the user types `/takedown`. **No Gmail.** The tracker is the only source: the user has already marked the item sold on the site.

1. `python3 tools/sb.py run-start takedown` (note the id).
2. `python3 tools/sb.py takedowns`. If it prints `none`, run `run-end <id> "Nothing to take down"` and stop.
3. For each line, open its URL in Chrome and do that app's action from `platforms/takedown.md`:
   - **eBay:** End listing
   - **FB:** Mark as sold
   - **Vinted:** Hide
   - **Depop:** Mark as sold, else Delete

   Then run `python3 tools/sb.py set-listing <id> <app> removed`.
   If one fails (login, verification, a missing button), leave it as `take_down` and report it.
4. `python3 tools/sb.py run-end <id> "<summary>"`, then one PushNotification, e.g. "Taken down: #6 Nike drill top on Depop, Vinted, eBay." Name any that failed.

**Only act on what `sb.py takedowns` lists.** Never touch the app where the item sold, any other item, or the user's older FB listings.
