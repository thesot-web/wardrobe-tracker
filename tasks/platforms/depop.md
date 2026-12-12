# Depop

**Start:** https://www.depop.com/products/create/

**Fields, in order:**
1. **Photos:** `file_upload` all garment photos (never the TAG photo).
2. **Description:** the form has no title field, so make the title the first line of the description. After `form_input`, click in it and type one space so the form registers the text. Add 3–5 hashtags at the end, from `tags`.
3. **Category:** clear the box and pick from the full list, e.g. MEN › T-SHIRTS, or MEN › COATS AND JACKETS › Jackets. The category search is unreliable.
4. **Brand:** use `form_input` on the combobox ref. If you must type, send one key per call. If the brand isn't listed, choose "Other" and keep the brand in the description. (Nautica *is* listed.)
5. Size, condition, colour, then **price** (A$, same as the other apps unless the listing has a per-app price).
6. **Shipping:** postage only, as already set in the account.
7. Read back, take one screenshot, **Post**. The success URL is `/products/create/success/?productId=…`.

**Live URL for `set-listing`:** open the product from the success page and use `https://www.depop.com/products/<slug>/`.

**Traps:**
- Shirts: category is suggested as Men > Tops > Shirts once the photos and description are in. Very good condition = "Used - Excellent". Shipping price is A$12. The size field only appears after the category is set.
- Only one dropdown opens at a time: clicking another field while a list is open can pick an option by accident. Read the values back with JS.
- Typing into the comboboxes drops letters. Use `form_input`.
- Depop's price suggestion runs low. Ignore it; the price was set at drafting.
- **Take down after a sale:** Depop has no hide or mark-sold option for off-app sales. On the product page (signed in), click the bin icon next to "Copy listing", then **Delete listing** in the dialog. Afterwards the product URL returns a 404.
