# Takedown after a sale

Run this for each line of `python3 tools/sb.py takedowns`. Those are the item's listings on the apps where it did **not** sell.

**Allowed (2026-12-12, user's standing OK):** after a confirmed sale (a real sale or order email, or the user marking the item sold on the site), take that item down on the other apps without asking.
- Use the reversible action below. Delete only where the app offers nothing else.
- **Never act on** an offer, a reservation, a buyer message, or a sale you can't match to exactly one item. In those cases, ask the user.
- Never touch the listing on the app where it sold, any other item, or the user's own older FB listings.

**Browser rules:**
- Open the listing URL from `takedowns`, then read the page text to find the button.
- Take one screenshot after the action, to confirm the listing shows as ended, sold or hidden.
- Then run `python3 tools/sb.py set-listing <id> <app> removed`.
- If it fails (login, verification, a button you can't find): leave the listing as `take_down`, put it in the notification, and move on.

## eBay
**Action:** listing page › "More actions" / Seller Hub › Listings › Active › the item › **End listing**.
**Reason:** "The item is no longer available" (sold elsewhere). It can be relisted from Unsold later.
If the listing has bids or offers pending, eBay may ask more questions. Pick "no longer available" and don't cancel anything else.

## Facebook Marketplace
**Action:** Your listings (facebook.com/marketplace/you/selling) › the item › **Mark as sold**.
If it asks who bought it, choose "Someone else" / skip. Don't pick a buyer.

## Vinted
**Action:** your item page › **Hide**, so it can be shown again later.
If Hide isn't offered, use **Mark as sold**. Delete only as a last resort, and say so in the summary.

## Depop
**Action:** your item › edit › **Mark as sold**, if offered.
Otherwise use **Delete**, and say "deleted on Depop" in the summary.

## Traps
- Depop: "Mark as sold" isn't on the item or edit page. Use depop.com/sellinghub/selling/active/ › the item › Manage › Mark as sold › Confirm.
- eBay: Seller Hub isn't enabled on this account. Use ebay.com.au/mys/active › the item's arrow menu › End listing › End listing (no reason is asked).
- (Add a line here when an app's flow differs from the above.)
- Facebook: if the listing shows "In stock", the button is **Mark as out of stock** (same job, reversible). Then pick "Yes, sold elsewhere" › Next › Cancel on "Archive chats".
