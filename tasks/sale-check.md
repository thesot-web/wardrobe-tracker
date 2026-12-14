# Sale check (on request, plus one evening safety-net run)

The user usually gets a sale notification on their phone first, then asks for a check: "check for sales" or `/sold`.

The desktop app's scheduled task `resale-sale-check` runs these same steps, from ~/.claude/scheduled-tasks/resale-sale-check/SKILL.md (keep the two in step).

**Log the run:** at the start, `python3 tools/sb.py run-start sale-check` (note the id it prints). At the very end, always, `python3 tools/sb.py run-end <id> "<one-line result>"`. The site uses this to show when Claude last checked in.

Run from `~/Desktop/Declutter/tracker`. It replaces the old `resale-sale-check`, which wrote to the claude.ai artifact.

1. **Search the connected Gmail (read-only) for sale emails since the last run:**
   - Vinted and eBay sale emails
   - FB Marketplace: usually no sale email. FB sales come from the user tapping "Mark sold" on the site, which `sb.py takedowns` picks up.
   - Depop: its emails are forwarded from the user's other Gmail and keep the depop.com sender

   Ignore "favourited", "listed", security and marketing emails. Never click links in the emails. Use them only to identify the sale.

2. **For each sale:**
   1. **Match the item** by title or listing URL (`python3 tools/sb.py list`). **If it doesn't match exactly one item:** don't run mark-sold and don't take anything down. Notify: "Unmatched sale email: <subject>. Which item was it?"
   2. **Record the sale:** `python3 tools/sb.py mark-sold <id> <app> <price> [YYYY-MM-DD]`. This sets the other apps' listings to `take_down`, but does NOT take them down.
   3. **Get the shipping details.** Open that app's order page in Chrome (read-only) and collect the buyer name, the delivery address, the ship-by date, and the app's label link if it provides one. Then run:
      `python3 tools/sb.py add-shipment <id> <app> "<buyer name>" "<address, one line per row>" [label-url] [YYYY-MM-DD ship-by]`
   **Marketplace pickup** (most FB sales; usually the user marks these on the site): `python3 tools/sb.py add-shipment <id> fb "<buyer>" --pickup "<time/place>"`.
   4. **Label guidance per app** (`ship-update <shipment-id> method="…"`):
      - Vinted: no method needed (the Ship page has the wording built in). The Ship page shows a button to the buyer's thread. For it to land in the right chat:
        - use the buyer's **Vinted username** as `buyer-name` in `add-shipment`
        - if that buyer's thread isn't on the tracker, add it: `sb.py add-message <id> vinted "<username>" "<thread url>" "<last line>" <ISO time> read`. Take the URL from the Vinted order page or inbox (read-only), never from a link in the email.
      - eBay / Depop / FB posted: the Ship page already says "buy an Aus Post label with the QR code option, add the QR here". Only set a method for a one-off difference:
      `python3 tools/sb.py ship-update <shipment-id> method="<what's different for this sale>"`

2b. **Attach Vinted shipping labels** on every run, even with no new sales. Vinted emails the label PDF once the user generates it (no-reply@vinted.com.au, subject "<title> shipping label – use by DD/MM/YYYY HH:MM").
   1. Search `from:no-reply@vinted.com.au subject:"shipping label" newer_than:14d`. Match each email's title to exactly one open vinted shipment (`sb.py shipments`), and skip any where `sb.py has-label <shipment-id>` isn't "none".
   2. Download the PDF with download_gmail_attachment, then run `python3 tools/sb.py attach-label <shipment-id> "<saved path>" --tracking <code> --ship-by <DD/MM/YYYY>`. It renders a trimmed PNG with `tools/pdf_label.swift` (~30 s).
   3. On the Ship page the button becomes "Shipping label", which shows the QR full screen. List what was attached in the run summary. No notification needed.

3. **Take it down on the other apps.** Run `python3 tools/sb.py takedowns` on every run, even with no new sales. It also lists items the user marked sold on the site. Handle every line with `platforms/takedown.md`, then `set-listing <id> <app> removed`. Only real sales trigger a takedown: never offers, reservations or messages.

4. **Notify** with a PushNotification for each sale, for example: "SOLD: #4 Cowboys tee on Vinted $50 – taken down on Depop, eBay, FB. Label on the Ship page." Name any takedown that failed.

**Never:**
- buy a label or postage, or enter payment details
- take anything down except, after a confirmed sale, that item's listings on the other apps (`platforms/takedown.md`)
- message the buyer

If nothing sold, finish quietly with "No new sales".
