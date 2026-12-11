# Sale check (on request, plus one evening safety-net run)

The user usually gets a sale notification on their phone first, then asks for a check: "check for sales" or `/sold`.

The desktop app's scheduled task `resale-sale-check` runs these same steps, from ~/.claude/scheduled-tasks/resale-sale-check/SKILL.md (keep the two in step).

**Log the run:** at the start, `python3 tools/sb.py run-start sale-check` (note the id it prints). At the very end, always, `python3 tools/sb.py run-end <id> "<one-line result>"`. The site uses this to show when Claude last checked in.

Run from `~/Desktop/Declutter/tracker`. It replaces the old `resale-sale-check`, which wrote to the claude.ai artifact.

1. **Search the connected Gmail (read-only) for sale emails since the last run:**
   - Vinted and eBay sale emails
   - FB Marketplace (rare, as Marketplace usually sends no sale email)
   - Depop: its emails are forwarded from the user's other Gmail and keep the depop.com sender

   Ignore "favourited", "listed", security and marketing emails. Never click links in the emails. Use them only to identify the sale.

2. **For each sale:**
   1. **Match the item** by title or listing URL (`python3 tools/sb.py list`).
   2. **Record the sale:** `python3 tools/sb.py mark-sold <id> <app> <price> [YYYY-MM-DD]`. This sets the other apps' listings to `take_down`, but does NOT take them down.
   3. **Get the shipping details.** Open that app's order page in Chrome (read-only) and collect the buyer name, the delivery address, the ship-by date, and the app's label link if it provides one. Then run:
      `python3 tools/sb.py add-shipment <id> <app> "<buyer name>" "<address, one line per row>" [label-url] [YYYY-MM-DD ship-by]`
   **Marketplace pickup** (most FB sales; usually the user marks these on the site): `python3 tools/sb.py add-shipment <id> fb "<buyer>" --pickup "<time/place>"`.
   4. **Label guidance per app** (`ship-update <shipment-id> method="…"`):
      - Vinted: the prepaid AusPost label/QR is in the sale email and app.
      - eBay: Ship with eBay, via My eBay → Sold.
      - Depop: the buyer paid A$12, so buy a MyPost label.
      - FB posted: arrange in Messenger, then MyPost.
   **If the app makes the seller buy the label**, add how to do it:
      `python3 tools/sb.py ship-update <shipment-id> method="<how to get the label for this app>"`

3. **Notify** with a PushNotification for each sale, for example: "SOLD: #4 Cowboys tee on Vinted for $50 – label ready on the Ship page. OK to take it down on Depop, Marketplace and eBay?"

**Never:**
- buy a label or postage, or enter payment details
- take down or end other listings without the user saying yes (ask in the notification)
- message the buyer

If nothing sold, finish quietly with "No new sales".
