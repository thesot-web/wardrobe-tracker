# Posting recipes

One file per app. Read the recipe **once**, then post every approved item on that app before moving to the next app.

**Order:** Depop → Vinted → Marketplace → eBay.

**Browser rules (these are what make posting cheap):**
- **Find fields by reading the page, not by looking at it.** Use `find` or `read_page` to get field refs, then fill them with `form_input`.
  - Don't take a screenshot to locate a field.
  - Take **one** screenshot per listing, just before Publish, to check photos and fields together.
- **Batch actions.** Put the clicks and fills for a whole section in one `browser_batch`. Don't do one action per call.
- **Wait only when the page loads.** No `wait` between ordinary fills.
- **Read the values back once, in text, before Publish.** Use `read_page` or a one-line JS that returns the title, description and price.
- **Save new lessons here.** If a field or trap has changed, add one line under that app's "Traps" before finishing. This file is the memory.

Description ending on every app: "Happy to answer questions or send extra photos. Bundle discounts available."
Never write pickup, postage, meetup or "can post anywhere" wording in a description.
