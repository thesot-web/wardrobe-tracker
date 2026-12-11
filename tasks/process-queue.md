# Process the upload queue

Run from `~/Desktop/Declutter/tracker`. Applies to both the scheduled `resale-sync` run and "process the queue" requests.
Before starting, read memory: `resale-guardrails`, `resale-pricing-decisions`, `handmade-tag-photo-not-for-listing`. Don't read anything else unless a step needs it. Keep the run short: this file plus `platforms/` is the whole brief.

**Log the run:** at the start, `python3 tools/sb.py run-start process-queue` (note the id it prints). At the very end, always, `python3 tools/sb.py run-end <id> "<one-line result>"`. The site uses this to show when Claude last checked in.

1. `python3 tools/sb.py queue`. If it says "queue empty", log the run end and stop (no notification).

2. **Each item with `stage: uploaded`: write the draft.**
   1. `python3 tools/sb.py fetch-photos <id> <scratchpad>/queue/<id>`, then convert every file to a real JPEG in place: `sips -s format jpeg <file> --out <file>`. These full-size files are for uploading. For reading, make small copies with `mkdir -p <dir>/small && sips -s format jpeg -Z 1000 <file> --out <dir>/small/` and only look at those.
   2. Read `TAG-not-for-listing.jpg` for the price and size. Read the garment photos, including any brand or care labels, and `user_note`.
   3. Check sold comps with **at most 2 searches** (eBay AU sold, plus Depop if useful). Set price and floor following the pricing rules, and note Depop's range.
   4. Write title (≤80 chars for eBay), description (ending "Happy to answer questions or send extra photos. Bundle discounts available."), brand, cat, size, cond, colour, material, tags, price, floor, price_note and notes. Use `upsert-item` with only those fields plus `"stage"`:
      - `"draft"` normally
      - `"approved"` if `auto_post` is true
   5. If a photo needs rotating or cropping, fix it locally and include the new photo list (local paths get uploaded).
   6. `python3 tools/sb.py drop-tag <id>`, so the tag photo is deleted once read. Record "Tag: $X, size Y" in notes.
   7. **Not worth posting, or the tag or photos are unclear:** keep it as `draft`, with `set-stage <id> draft "<short reason>"`. Never auto-post these, even if `auto_post` is set.

3. **Post every item with `stage: approved`** (including ones just approved in step 2). **Batch by app, not by item.**
   1. `set-stage <id> posting` for each item. If its photos aren't in `<scratchpad>/queue/<id>` yet, run `fetch-photos` and convert them to full-size JPEGs as in step 2.1. Don't open them to look at them; the draft is already written.
   2. Read `platforms/README.md` once.
   3. Then, for each app in turn (Depop → Vinted → Marketplace → eBay):
      - Read `platforms/<app>.md` and post **all** the items on that app before moving on.
      - Use the same price everywhere, unless the user set a per-app price on the listing.
      - After each listing goes live, run `set-listing <id> <app> live <url>`.
   4. When all 4 apps are live for an item, `set-stage <id> listed`.
   5. **If an app fails** (login needed, verification, a form error):
      - Leave the other apps live and set that app's listing to `draft`.
      - Hand the item back: `set-stage <id> draft "Posted on <apps>. <App> failed: <what the user needs to do>. Approve again once sorted."`.
      - Never leave an item sitting at `posting`.
   6. If you learned something new about a form, add one line to that app's recipe ("Traps") before finishing.

4. **Notify** with one PushNotification per run, only if something changed. For example:
   - "2 drafts ready to review – open the tracker"
   - "Posted #15 Jeep shirt on all 4 apps"
   - "#16 not posted: tag unreadable"

Never: post a draft the user hasn't approved (unless `auto_post`), upload or list the tag photo, enter passwords, bank details or codes, or message buyers.
