# eBay (AU)

**Fastest start:** "Sell similar" from a live listing in the same category:
`https://www.ebay.com.au/lstng?mode=SellLikeItem&itemId=<live eBay item id>` (the ids are in `sb.py list`).
**Otherwise:** https://www.ebay.com.au/sl/prelist/suggest

**Fields, in order:**
1. **Title** (≤80 chars).
2. **Category.** If it changes, the copied photos are dropped and delivery resets, so set the category FIRST.
3. **Photos:** `file_upload` after the category is final.
4. **Item specifics:** brand, size, colour, material, style, department. Required specifics with no tag info get the custom value "Not stated on tag". For example, Men's Coats & Jackets needs "Outer Shell Material".
5. **Condition.** Re-check it at the end, because it can revert after a redraw.
6. **Description:** click inside the editor, then cmd+a and type. Never clear the iframe body with JS, because that kills the editor. If it breaks, reload the draft URL (it autosaves).
7. **Price:** Buy It Now in A$, with Best Offer on.
8. **Delivery:** **Shipping only** (untick local pickup), with an Australia Post satchel.
9. Read back every field, take one screenshot, **List it**.

**Live URL:** `https://www.ebay.com.au/itm/<item id>`

**Traps:**
- Men's shirts: sell-similar from 138001748493 (Casual Shirts). Enter the tracker price as "Item price" (eBay adds the buyer fee on top); very good = Pre-owned - Excellent, good = Pre-owned - Good; shirts use the 500 g satchel.
- Copied item specifics carry over (fit, pattern, neckline, fabric): press "Show more" and correct or clear each. Material is multi-select, so press Escape after picking.
- Changing the brand or price reloads the delivery panel for a few seconds and clicks on it are lost. Set delivery last and check "Shipping only" is selected.
- Sell-similar resets delivery to "Shipping and local pickup" (250 g satchel). Re-select shipping only.
- **Take down after a sale:** `/sl/end?itemId=` and Seller Hub (`/sh/lst/active`) don't work (they redirect). Go to https://www.ebay.com.au/mys/active, open the item's "More options" (⌄ next to Sell similar), choose **End listing**, then confirm. The item page then shows "ENDED".
