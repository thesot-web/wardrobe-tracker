# Vinted (AU)

**Start:** https://www.vinted.com.au/items/new

**Fields, in order:**
1. **Photos:** `file_upload`. The input may take one file per call. Check the order afterwards (cover first) and drag to fix it.
2. **Title, then description.**
3. **Category, brand, size, condition, colour, material.** Vinted auto-guesses brand, category and colour, often wrongly (e.g. Nike / Activewear). Set every one explicitly.
4. **Price** (A$). Vinted shows a brand-based recommendation. Note it in the run summary, but keep the drafted price.
5. **Parcel size:** small for tees and shirts, medium for jeans and jackets.
6. Read back the title and description, take one screenshot, **Upload**.

**Live URL:** `https://www.vinted.com.au/items/<id>-<slug>`

**Traps:**
- All photos can go up in one `file_upload` call. Shirts are then auto-categorised as Men > Shirts. Open one dropdown at a time, pick, and wait; clicking a second field while a list is open can pick a wrong option (e.g. "New with tags"). Suggested size can be wrong, so check it. Unknown label = "List without brand".
- After Upload it goes to the profile page; the newest `/items/<id>` link there is the new listing.
- Typing right after photo uploads can drop letters. Always read the title and description back before Upload.
