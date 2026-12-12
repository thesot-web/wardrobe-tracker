# Sync stats and messages (read-only)

Run from `~/Desktop/Declutter/tracker` after process-queue, or when asked to "sync stats" or `/sync`.

**How much to do:**
- **Stats (step 2)** run **once a day**: on the first scheduled run after 8am, or whenever the user asks. To check, run `python3 tools/sb.py last-run sync-stats "Stats:"`. If it starts with `today` and the user didn't ask, skip step 2. When step 2 does run, start the run-end summary with `Stats: N items updated.`
- **Messages (step 3)** run every time, cheaply. Open each app's inbox list once and read the unread markers and previews from the page text. Only open a conversation if it's new or changed since the last sync.
This is **read-only on every platform**:
- Never reply to, like or offer to anyone.
- Never click links or attachments buyers send. The Vinted user jasmine.baker is a known scammer.
- Don't change any listing.

**Log the run:** at the start, `python3 tools/sb.py run-start sync-stats` (note the id it prints). At the very end, always, `python3 tools/sb.py run-end <id> "<one-line result>"`. The site uses this to show when Claude last checked in.

1. `python3 tools/sb.py list` gives the items and their listing URLs. Only live listings matter.

2. **Stats.** For each app, open the seller's own listings view, one page per app where possible, and record what that app shows:
   - **Depop:** views and likes (Selling / item page "views", heart count).
   - **Vinted:** views and favourites (shown on your own item page).
   - **eBay:** views and watchers (Seller Hub → Listings → Active). Also offers, if any.
   - **Marketplace:** clicks and saves (Your listings → Insights). Clicks go in `views`.

   Write each one with `python3 tools/sb.py set-stats <id> <app> views=N likes=N [offers=N]`. Leave out any number that app doesn't show; don't guess.

3. **Messages and offers.** Open each app's inbox, and also its **offers list**, because some offers arrive without a chat message: Depop `depop.com/sellinghub/offers/`, eBay My eBay › Selling › Offers, Vinted offers in the inbox. Record an offer with no chat the same way, using that offer's own URL as the thread URL (the site's Offers page links straight to it). Read only: never accept, decline or counter. For each conversation:
   - **Match it to an item** using the listing it's about. If it can't be matched clearly, skip it.
   - **Record it:**
     ```
     python3 tools/sb.py add-message <id> <app> "<buyer>" "<thread url>" "<last message, ≤200 chars>" "<ISO time>" new|read \
       --from buyer|me [--offer N] --history '[{"from":"buyer","text":"…","at":"ISO"}, …]'
     ```
     Re-adding the same thread updates it.
   - **`--history`:** the last 5 lines of the conversation, oldest first. Text only, ≤200 chars each. `from` is `buyer`, or `me` for the user's replies. Never include links buyers sent; write "[link]" instead.
   - **`--from`:** who sent the last message. `buyer` shows "Waiting on you" on the site.
   - **`--offer`:** the latest amount the buyer offered (A$). Use app offers (Vinted, eBay, Depop) and amounts typed in chat ("would you take 30?"). Leave it out if there isn't one.
   - **Offer events in `--history`:** write what happened to an offer as its own line, in this exact wording, because `sb.py` works the offer's status (active / countered / declined / accepted / expired) out from these lines and the Offers page shows it:
     - buyer: `Offered A$X` (add `, expires 13 Dec, 11am` when the app shows an expiry, e.g. eBay and Depop)
     - me: `Declined the A$X offer` · `Declined, countered at A$X` · `Countered at A$X` · `Accepted the A$X offer`
     - either: `Offer expired`
     The app's offers list shows declined, countered, accepted and expired offers; use it to get these right. Only pass `--offer-status` if the app shows a state these lines can't express.
   - **Thread URL:** use the app's own conversation URL (https only), so the site's "Open in …" button lands in that thread.
   - **New or read:** pass `new` only if the last message is from the buyer and newer than the last sync. Otherwise pass `read`.

4. **Notify** only for something actionable, e.g. "New offer on #6 Nike drill top (eBay, $35)" or "3 new buyer messages". Don't notify for stats changes alone.
