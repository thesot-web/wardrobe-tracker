// Ship page: sales grouped by app, each card from "needs label" to "shipped".
// Labels (QR screenshots, Vinted label PDFs) live in the photos bucket at labels/<shipment-id>.{pdf,png,jpg}:
// Claude attaches Vinted's emailed PDFs (sb.py attach-label), the user can add a screenshot here.
(() => {
const {$, esc, safeUrl, NAME, toast} = T;
const done = s => s.status === "shipped" || s.status === "picked_up";
const STEPS = [["needs_label", "Needs a label"], ["label_ready", "Label ready"], ["shipped", "Shipped"]];   // the old "printed" counts as label ready
const AUSPOST = "https://auspost.com.au/mypost-business/orders/add/retail";
const AP_IMPORT = "https://auspost.com.au/mypost-business/orders/order-import";
const ORDER = ["vinted", "depop", "ebay", "fb"];
const GROUP_NOTE = {
  vinted: "Vinted makes the label",
  depop: "Buy an Aus Post label",
  ebay: "Ship with eBay or Aus Post",
  fb: "Buy an Aus Post label",
  pickup: "Hand over in person",
};
// What to do before there's a label. Claude can still override this per sale in `method`.
const HOWTO = {
  vinted: "Generate the label in your message thread with the buyer. Vinted then emails it, and Claude attaches it here within the hour, so this button turns into “Shipping label”.",
  ebay: "Ship with eBay (My eBay → Sold → this item) and turn on the QR code option, or buy an Aus Post label. Then save the QR and tap “Add label QR”.",
  depop: "The buyer paid A$12 postage. Tap “Buy Aus Post label” and use Copy name / Copy address to fill in MyPost Business, or tap “Export for Aus Post” at the top to do every order at once. Choose the QR code / print-at-Post-Office option (no printer needed), then screenshot the QR and tap “Add label QR”.",
  fb: "Tap “Buy Aus Post label” and use Copy name / Copy address to fill in MyPost Business, or tap “Export for Aus Post” at the top to do every order at once. Choose the QR code / print-at-Post-Office option, then screenshot the QR and tap “Add label QR”.",
};
let rows = [], vthreads = {}, labels = {}, editing = null;   // editing: id of the card whose address form is open
const VINTED_INBOX = "https://www.vinted.com.au/inbox";
// Vinted labels are generated from the buyer's message thread: prefer that buyer's thread, else the latest one on the item.
function vintedThread(s) {
  const ts = (vthreads[s.item_id] || []).filter(m => safeUrl(m.thread_url));
  const who = (s.buyer_name || "").trim().toLowerCase();
  const m = (who && ts.find(t => (t.buyer || "").trim().toLowerCase() === who)) || ts.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))[0];
  return m ? {url: safeUrl(m.thread_url), thread: true} : {url: VINTED_INBOX, thread: false};
}
const lab = s => labels[s.id] || {};
const hasLabel = s => !!(lab(s).img || lab(s).pdf);
const ready = s => s.kind !== "pickup" && (hasLabel(s) || safeUrl(s.label_url));
const plat = p => `<span class="pill plat plat-${esc(p)}">${esc(NAME[p] || p)}</span>`;
const ph = s => { const it = s.items || {}, cv = (it.photos || [])[it.cover || 0]; return cv ? T.img(cv) : "No photo"; };

function due(d) {
  if (!d) return "";
  const days = Math.round((new Date(d + "T23:59:59") - Date.now()) / 864e5);
  return days < 0 ? `<b class="late">Overdue by ${-days} day${days < -1 ? "s" : ""}</b>` : days === 0 ? `<b class="late">Ship today</b>` : `Ship within ${days} day${days > 1 ? "s" : ""}`;
}
function pickupCard(s) {
  const it = s.items || {}, open = !done(s);
  return `<div class="ship pickup plat-${esc(s.platform)}${open ? "" : " shipped"}" data-id="${s.id}">
    <div class="big-ph">${ph(s)}</div>
    <div class="body">
      <div class="meta">${plat(s.platform)} <span class="kind">PICKUP</span> ${open ? "waiting for the buyer" : "picked up " + esc(T.ago(s.shipped_at))}</div>
      <h2>#${esc(it.n ?? "?")} ${esc(it.title || "")}</h2>
      <p><b>Buyer:</b> ${esc(s.buyer_name || "not noted")}</p>
      <p><b>When / where:</b> ${esc(s.pickup_note || "not arranged yet – sort it out with the buyer in Messenger")}</p>
      ${open ? `<div class="acts-row"><button class="ghost" data-act="note">${s.pickup_note ? "Change" : "Add"} time / place</button>
        <button class="pri" data-act="picked">Mark picked up</button>
        <button class="ghost" data-act="topost">Post it instead</button></div>` : ""}
    </div></div>`;
}
// Typed-in postage details (e.g. a Marketplace buyer who sent their address in Messenger).
function addrForm(s) {
  return `<form class="addr-form" data-form="${s.id}">
    <label>Buyer name<input name="buyer" value="${esc(s.buyer_name || "")}" autocomplete="off"></label>
    <label>Postage address<textarea name="address" rows="4" placeholder="Name on parcel&#10;Street&#10;Suburb STATE Postcode">${esc(s.address || "")}</textarea></label>
    <div class="acts-row"><button class="pri" type="submit">Save address</button><button class="ghost" type="button" data-act="cancel">Cancel</button></div>
  </form>`;
}
// The main "get / show the label" button for a posted sale.
function labelBtn(s) {
  const label = safeUrl(s.label_url), L = lab(s);
  if (L.img || L.pdf) return `<button class="pri" data-act="show">Shipping label</button>`;
  if (label) return `<a class="btn pri" href="${esc(label)}" target="_blank" rel="noopener">Open label ↗</a>`;
  if (s.platform === "vinted") { const v = vintedThread(s); return `<a class="btn pri" href="${esc(v.url)}" target="_blank" rel="noopener">${v.thread ? "Go to message thread to generate shipping label" : "Open Vinted inbox to generate shipping label"} ↗</a>`; }
  return `<a class="btn pri" href="${AUSPOST}" target="_blank" rel="noopener">Buy Aus Post label ↗</a>`;
}
function card(s) {
  if (s.kind === "pickup") return pickupCard(s);
  const it = s.items || {}, open = !done(s), L = lab(s), up = L.img || L.pdf;
  const si = STEPS.findIndex(x => x[0] === (s.status === "printed" ? "label_ready" : s.status)), shown = up && si < 1 ? 1 : si;
  const steps = STEPS.map(([k, l], i) => `<span class="step${shown >= i ? " on" : ""}">${l}</span>`).join("");
  const hint = up ? "At the counter, tap “Shipping label” and let them scan the QR code." : s.method || HOWTO[s.platform] || "";
  return `<div class="ship plat-${esc(s.platform)}${open ? "" : " shipped"}" data-id="${s.id}">
    <div class="big-ph">${ph(s)}</div>
    <div class="body">
      <div class="meta">${plat(s.platform)} ${open ? due(s.ship_by) : "shipped " + esc(T.ago(s.shipped_at))}</div>
      <h2>#${esc(it.n ?? "?")} ${esc(it.title || "")}</h2>
      ${open ? `<div class="steps">${steps}</div>` : ""}
      ${open && editing === s.id ? addrForm(s) : `<p><b>To:</b> ${esc(s.buyer_name || "Buyer")}${s.address ? `<br><span class="addr">${esc(s.address).replace(/\n/g, "<br>")}</span>` : open ? " <small>(address not added yet)</small>" : ""}</p>`}
      ${open && L.img ? `<button class="qr-thumb" data-act="show" aria-label="Show shipping label"><img src="${esc(T.urls[L.img] || "")}" alt=""></button>` : ""}
      ${open && hint ? `<p class="hint">${esc(hint)}</p>` : ""}
      ${s.tracking ? `<p><b>Tracking:</b> ${esc(s.tracking)}</p>` : ""}
      ${open ? `<div class="acts-row">
        ${labelBtn(s)}
        <label class="btn ghost file-btn">${up ? "Replace label" : "Add label QR"}<input type="file" accept="image/*,application/pdf" data-up hidden></label>
        ${!s.address ? "" : s.platform === "vinted" ? `<button class="ghost" data-act="copy">Copy address</button>`
          : `<button class="ghost" data-act="copyname">Copy name</button><button class="ghost" data-act="copyaddr">Copy address</button>`}
        ${editing === s.id ? "" : `<button class="ghost" data-act="addr">${s.address ? "Edit" : "Add"} address</button>`}
        <button class="ghost" data-act="shipped">Mark shipped</button></div>` : ""}
    </div></div>`;
}
// Open sales in one section per app (most urgent app first), pickups last.
function groups(open) {
  const by = {};
  open.forEach(s => { const k = s.kind === "pickup" ? "pickup" : s.platform; (by[k] = by[k] || []).push(s); });
  const first = k => Math.min(...by[k].map(s => s.ship_by ? +new Date(s.ship_by) : Infinity));
  return Object.keys(by).sort((a, b) => (a === "pickup") - (b === "pickup") || first(a) - first(b) || ORDER.indexOf(a) - ORDER.indexOf(b))
    .map(k => [k, by[k]]);
}
function render() {
  const open = rows.filter(s => !done(s)), finished = rows.filter(done).sort((a, b) => new Date(b.shipped_at) - new Date(a.shipped_at)).slice(0, 20);
  const gs = groups(open), posts = gs.flatMap(([, ss]) => ss).filter(s => s.kind !== "pickup"), n = posts.filter(ready).length;
  const nx = toBuy().filter(s => parseAddr(s)).length;
  const nq = toBuy().length;
  $("#po").innerHTML = (nx ? `<button class="po-bar ex-bar" data-act="export"><b>${nx} order${nx > 1 ? "s" : ""} to buy labels for</b> Export for Aus Post (CSV) →</button>` : "")
    + (nq ? `<label class="po-bar ex-bar bulk-bar"><b>Bought them?</b> Add all the Aus Post QR screenshots at once →<input type="file" accept="image/*" multiple data-bulk hidden></label>` : "")
    + (n ? `<button class="po-bar" data-act="po"><b>At the post office?</b> Show ${n} label${n > 1 ? "s" : ""} one by one →</button>` : "");
  $("#open").innerHTML = open.length ? gs.map(([k, ss]) => `<section class="grp plat-${esc(k)}">
      <h3 class="grp-h"><span class="grp-dot"></span>${esc(k === "pickup" ? "Pickups" : NAME[k] || k)} <small>${ss.length}</small><span class="grp-note">${esc(GROUP_NOTE[k] || "")}</span></h3>
      <div class="list">${ss.map(card).join("")}</div></section>`).join("")
    : `<div class="empty"><h2>Nothing to send or hand over</h2><p>When something sells it shows up here – Claude adds sales it finds in your email, and anything you mark sold on the rack lands here too.</p></div>`;
  $("#done").innerHTML = finished.length ? finished.map(card).join("") : `<p class="sub">Nothing finished yet.</p>`;
}
async function load() {
  const [{data, error}, {data: files}] = await Promise.all([
    T.sb.from("shipments").select("*, items(n,title,photos,cover)").order("ship_by", {ascending: true, nullsFirst: false}),
    T.sb.storage.from("photos").list("labels", {limit: 1000}),
  ]);
  if (error) { $("#open").innerHTML = `<p class="sub">Couldn't load: ${esc(error.message)}</p>`; return; }
  rows = data || [];
  labels = {};
  (files || []).forEach(f => {
    const [id, ext] = f.name.split("."), L = labels[id] = labels[id] || {files: []};
    L.files.push("labels/" + f.name);
    if (ext === "pdf") L.pdf = "labels/" + f.name; else if (/^(png|jpe?g)$/.test(ext)) L.img = "labels/" + f.name;
  });
  const vids = [...new Set(rows.filter(s => s.platform === "vinted" && !done(s)).map(s => s.item_id))];
  vthreads = {};
  if (vids.length) {
    const {data: ms} = await T.sb.from("messages").select("item_id,buyer,thread_url,at").eq("platform", "vinted").in("item_id", vids);
    (ms || []).forEach(m => (vthreads[m.item_id] = vthreads[m.item_id] || []).push(m));
  }
  const openIds = new Set(rows.filter(s => !done(s)).map(s => String(s.id)));
  await Promise.all([
    T.signThumbs(rows.map(s => s.items && (s.items.photos || [])[s.items.cover || 0])),
    T.sign(Object.entries(labels).filter(([id]) => openIds.has(id)).flatMap(([, L]) => [L.img, L.pdf])),
  ]);
  render();
}
async function update(id, row, msg) {
  const {error} = await T.sb.from("shipments").update(row).eq("id", id);
  if (error) { toast("Couldn't save: " + error.message); return false; }
  // Privacy: once it's gone, the label (which carries the buyer's name) goes too, like the address.
  if (row.status === "shipped" && labels[id]) await T.sb.storage.from("photos").remove(labels[id].files);
  toast(msg); load(); T.badges(); return true;
}
async function uploadLabel(s, file) {
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name), key = `labels/${s.id}.${pdf ? "pdf" : "jpg"}`;
  toast("Uploading label…");
  const body = pdf ? file : await T.shrink(file, 2000, .92);
  const {error} = await T.sb.storage.from("photos").upload(key, body, {contentType: pdf ? "application/pdf" : "image/jpeg", upsert: true});
  if (error) { toast("Couldn't upload: " + error.message); return; }
  const stale = (lab(s).files || []).filter(f => f !== key);   // a new label replaces the old one, whatever its type
  if (stale.length) await T.sb.storage.from("photos").remove(stale);
  delete T.urls[key];
  if (s.status === "needs_label") update(s.id, {status: "label_ready"}, "Label added ✓");
  else { toast("Label added ✓"); load(); }
}

// ---- Full-screen label viewer: one label, or every ready label in turn ("post office mode") ----
let view = null;   // {list: [shipment ids], i, missing: [shipments without a label]}
function showViewer(list, i = 0, missing = []) { view = {list, i, missing}; drawViewer(); document.body.classList.add("ov-open"); }
function closeViewer() { view = null; $("#ov").hidden = true; document.body.classList.remove("ov-open"); }
function drawViewer() {
  const ov = $("#ov");
  if (!view) return;
  if (view.i >= view.list.length) {   // the end of post office mode
    if (view.list.length < 2 && !view.missing.length) return closeViewer();
    ov.innerHTML = `<div class="ov-top"><button class="ghost" data-ov="close">Close</button></div>
      <div class="ov-end"><h2>That's everything with a label ✓</h2>
      ${view.missing.length ? `<p>Still needs a label:</p><ul>${view.missing.map(s => `<li>${plat(s.platform)} #${esc(s.items?.n ?? "?")} ${esc(s.items?.title || "")}</li>`).join("")}</ul>` : ""}
      <div class="acts-row">${view.list.length ? `<button class="ghost" data-ov="prev">← Back</button>` : ""}<button class="pri" data-ov="close">Done</button></div></div>`;
    ov.hidden = false; return;
  }
  const s = rows.find(r => r.id === view.list[view.i]);
  if (!s) { view.list.splice(view.i, 1); return drawViewer(); }
  const L = lab(s), it = s.items || {}, multi = view.list.length > 1 || view.missing.length, link = safeUrl(s.label_url), shipped = done(s);
  ov.innerHTML = `<div class="ov-top">
      <button class="ghost" data-ov="close">Close</button>
      ${multi ? `<span class="ov-count">${view.i + 1} / ${view.list.length}</span>` : ""}
    </div>
    <div class="ov-label">${L.img ? `<img src="${esc(T.urls[L.img] || "")}" alt="Shipping label QR code">`
      : `<div class="ov-nolabel">${L.pdf ? `<a class="btn pri" href="${esc(T.urls[L.pdf] || "")}" target="_blank" rel="noopener">Open label PDF ↗</a>`
        : link ? `<a class="btn pri" href="${esc(link)}" target="_blank" rel="noopener">Open label ↗</a>` : "No label yet"}</div>`}</div>
    <div class="ov-item">
      <div class="mini">${ph(s)}</div>
      <div><div class="meta">${plat(s.platform)} ${esc(s.buyer_name || "")}</div><b>#${esc(it.n ?? "?")} ${esc(it.title || "")}</b>
      ${L.img && L.pdf ? `<br><a href="${esc(T.urls[L.pdf] || "")}" target="_blank" rel="noopener">Open PDF ↗</a>` : ""}</div>
    </div>
    <div class="ov-acts">
      ${multi ? `<button class="ghost" data-ov="prev"${view.i ? "" : " disabled"}>← Prev</button>` : ""}
      ${shipped ? `<span class="ov-done">Shipped ✓</span>` : `<button class="pri" data-ov="shipped">Mark shipped ✓</button>`}
      ${multi ? `<button class="ghost" data-ov="next">Next →</button>` : ""}
    </div>`;
  ov.hidden = false;
}
function postOfficeMode() {
  const posts = groups(rows.filter(s => !done(s))).flatMap(([, ss]) => ss).filter(s => s.kind !== "pickup");
  showViewer(posts.filter(ready).map(s => s.id), 0, posts.filter(s => !ready(s)));
}

// ---- Aus Post: addresses and the Just Send It CSV import ----
// Stored addresses look like "Name on parcel\nStreet\n[line 2]\nSuburb STATE Postcode" (or one line with commas).
const STATES = ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"];
function parseAddr(s) {
  let ls = (s.address || "").split("\n").map(x => x.trim()).filter(Boolean);
  if (ls.length === 1) ls = ls[0].split(",").map(x => x.trim()).filter(Boolean);
  if (ls.length > 1 && /^(australia|aus?)$/i.test(ls[ls.length - 1])) ls.pop();   // a trailing country line
  const re = new RegExp(`^(.+?)[\\s,]+(${STATES.join("|")})[\\s,]+(\\d{4})$`, "i");
  let m = ls.length && ls[ls.length - 1].match(re);
  if (!m && ls.length > 1) { m = `${ls[ls.length - 2]} ${ls[ls.length - 1]}`.match(re); if (m) ls.pop(); }   // "Fitzroy" / "VIC 3065"
  if (!m) return null;
  ls.pop();
  let name = s.buyer_name || "";
  const first = ls[0] || "";
  if (ls.length > 1 && (first.toLowerCase() === name.trim().toLowerCase() || !/\d/.test(first))) { name = first; ls.shift(); }
  if (!ls.length) return null;
  const lines = ls.length > 3 ? [ls[0], ls[1], ls.slice(2).join(", ")] : ls;
  const [suburb, state, postcode] = [m[1].replace(/,$/, "").trim(), m[2].toUpperCase(), m[3]];
  return {name, lines, suburb, state, postcode, one: `${lines.join(", ")}, ${suburb} ${state} ${postcode}`};
}
// Posted, not Vinted (Vinted makes its own label), still without a label.
const toBuy = () => groups(rows.filter(s => !done(s))).flatMap(([, ss]) => ss)
  .filter(s => s.kind !== "pickup" && s.platform !== "vinted" && !ready(s));
// The user's own mailer bags are all 43 x 32 cm (Aus Post: OWN_PACKAGING, which needs L/W/H in cm).
const MAILER = {l: 43, w: 32, h: 5};
const PACKS = [["OWN_PACKAGING", "Mailer bag (own)"], ["AP_SATCHEL_S", "Small satchel"], ["AP_SATCHEL_M", "Medium satchel"], ["AP_SATCHEL_L", "Large satchel"], ["AP_SATCHEL_XL", "Extra large satchel"]];
const guessPack = t => ["OWN_PACKAGING", /jean|pant|hood|jumper|crew|sweat|jacket|coat|fleece/i.test(t || "") ? 1 : 0.5];
// Exactly the columns of Aus Post's order-import-template.xlsx (domestic), in order.
const AP_COLS = ["Additional Label Information 1", "Send From Name", "Send From Business Name", "Send From Address Line 1", "Send From Address Line 2", "Send From Address Line 3", "Send From Suburb", "Send From State", "Send From Postcode", "Send From Phone Number", "Send From Email Address", "Deliver To Name", "Deliver To Business Name", "Deliver To Address Line 1", "Deliver To Address Line 2", "Deliver To Address Line 3", "Deliver To Suburb", "Deliver To State", "Deliver To Postcode", "Deliver To Phone Number", "Deliver To Email Address", "Item Packaging Type", "Item Delivery Service", "Item Description", "Item Length", "Item Width", "Item Height", "Item Weight", "Item Dangerous Goods Flag", "Schedule 8 or medicinal cannabis", "Signature On Delivery", "Extra Cover Amount"];
const SENDER = [["name", "Your name", true], ["line1", "Street address", true], ["line2", "Address line 2", false], ["suburb", "Suburb", true], ["state", "State", true], ["postcode", "Postcode", true], ["phone", "Phone (optional)", false], ["email", "Email (optional)", false]];
// Sender details stay on this device only: the site's code is public, and this is the user's home address.
const getSender = () => { try { return JSON.parse(localStorage.getItem("ship.sender") || "{}"); } catch (e) { return {}; } };
function openExport() {
  const snd = getSender(), list = toBuy();
  $("#ex").innerHTML = `<div class="ov-top"><b class="ex-title">Export for Aus Post</b><button class="ghost" data-ex="close">Close</button></div>
    <div class="ex-body">
      <p class="ex-how">Rerack builds the CSV that Aus Post's <b>MyPost Business → Import orders</b> page reads, so every order is created at once. Afterwards, in Aus Post: open your drafts, choose the <b>QR code / print at Post Office</b> option and pay. Then add each QR here with “Add label QR”.</p>
      <h3>Sending from</h3>
      <p class="hint">Saved on this device only – never uploaded.</p>
      <div class="ex-sender">${SENDER.map(([k, l, req]) => k === "state"
        ? `<label>${l}<select name="${k}"><option value=""></option>${STATES.map(x => `<option${snd[k] === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>`
        : `<label class="${k === "line1" || k === "line2" || k === "email" ? "wide" : ""}">${l}<input name="${k}" value="${esc(snd[k] || "")}" ${k === "postcode" ? 'inputmode="numeric" maxlength="4"' : ""} autocomplete="off"${req ? " required" : ""}></label>`).join("")}</div>
      <h3>Orders</h3>
      ${list.length ? list.map(s => { const a = parseAddr(s), it = s.items || {}, [pk, kg] = guessPack(it.title);
        return `<div class="ex-row${a ? "" : " bad"}" data-id="${s.id}">
          <label class="ex-pick"><input type="checkbox" data-pick ${a ? "checked" : "disabled"}>
            <span>${plat(s.platform)} <b>#${esc(it.n ?? "?")} ${esc(it.title || "")}</b><br>
            ${a ? `${esc(a.name)} · ${esc(a.one)}` : `<span class="late">${s.address ? "Couldn't read the address – it needs “Suburb STATE Postcode” on the last line." : "No address yet."} Fix it on the card first.</span>`}</span></label>
          ${a ? `<div class="ex-opts"><select data-pack>${PACKS.map(([v, l]) => `<option value="${v}"${v === pk ? " selected" : ""}>${l}</option>`).join("")}</select>
            <label class="ex-kg"><input data-kg type="number" min="0.1" max="22" step="0.1" value="${kg}"> kg</label>
            <span class="ex-dims"${pk === "OWN_PACKAGING" ? "" : " hidden"}>${["l", "w", "h"].map(k => `<input data-dim="${k}" type="number" min="1" step="1" value="${MAILER[k]}" aria-label="${{l: "Length", w: "Width", h: "Height"}[k]} cm">`).join("×")} cm</span></div>` : ""}
        </div>`; }).join("") : `<p class="sub">Nothing needs an Aus Post label right now.</p>`}
      <div class="acts-row ex-acts"><button class="pri" data-ex="csv">Download CSV</button>
        <a class="btn" href="${AP_IMPORT}" target="_blank" rel="noopener">Open Aus Post import ↗</a></div>
    </div>`;
  $("#ex").hidden = false; document.body.classList.add("ov-open");
}
// Like Aus Post's own template: plain values, quoted only when they contain a comma, quote or line break.
const csvCell = v => { const t = String(v ?? "").replace(/[\r\n]+/g, " "); return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
function buildCsv() {
  const f = $("#ex"), snd = Object.fromEntries(SENDER.map(([k]) => [k, (f.querySelector(`[name=${k}]`)?.value || "").trim()]));
  const missing = SENDER.filter(([k, , req]) => req && !snd[k]).map(([, l]) => l);
  if (missing.length) return {error: "Fill in your " + missing.join(", ").toLowerCase()};
  if (!/^\d{4}$/.test(snd.postcode)) return {error: "Your postcode should be 4 digits"};
  const out = [];
  for (const r of f.querySelectorAll(".ex-row")) {
    if (!r.querySelector("[data-pick]")?.checked) continue;
    const s = rows.find(x => x.id === +r.dataset.id), a = s && parseAddr(s); if (!a) continue;
    const kg = parseFloat(r.querySelector("[data-kg]").value), pack = r.querySelector("[data-pack]").value, own = pack === "OWN_PACKAGING";
    const dim = k => parseFloat(r.querySelector(`[data-dim=${k}]`).value);
    if (!(kg > 0 && kg <= (own ? 22 : 5))) return {error: `Weight for #${s.items?.n} must be between 0.1 and ${own ? 22 : 5} kg`};
    if (own && !["l", "w", "h"].every(k => dim(k) > 0)) return {error: `Fill in the bag size for #${s.items?.n}`};
    const v = {"Additional Label Information 1": `Rerack #${s.items?.n ?? s.id}`, "Send From Name": snd.name, "Send From Address Line 1": snd.line1,
      "Send From Address Line 2": snd.line2, "Send From Suburb": snd.suburb, "Send From State": snd.state, "Send From Postcode": snd.postcode,
      "Send From Phone Number": snd.phone.replace(/[^\d]/g, "").replace(/^61(?=4)/, "0"), "Send From Email Address": snd.email, "Deliver To Name": a.name,
      "Deliver To Address Line 1": a.lines[0], "Deliver To Address Line 2": a.lines[1] || "", "Deliver To Address Line 3": a.lines[2] || "",
      "Deliver To Suburb": a.suburb, "Deliver To State": a.state, "Deliver To Postcode": a.postcode,
      "Item Packaging Type": pack, "Item Delivery Service": "PP",
      "Item Length": own ? dim("l") : "", "Item Width": own ? dim("w") : "", "Item Height": own ? dim("h") : "",
      "Item Description": (s.items?.title || "Clothing").slice(0, 50), "Item Weight": kg};
    out.push(AP_COLS.map(c => csvCell(v[c])).join(","));
  }
  if (!out.length) return {error: "Tick at least one order"};
  return {csv: [AP_COLS.map(csvCell).join(","), ...out].join("\r\n") + "\r\n", n: out.length};
}
function wireExport() {
  const ex = $("#ex");
  const close = () => { ex.hidden = true; if (!view) document.body.classList.remove("ov-open");
    if (sorting) { sorting.forEach(f => URL.revokeObjectURL(f.url)); sorting = null; } };
  ex.addEventListener("change", e => {   // the bag size only applies to own packaging
    const sel = e.target.closest("[data-pack]"); if (!sel) return;
    sel.closest(".ex-row").querySelector(".ex-dims").hidden = sel.value !== "OWN_PACKAGING";
  });
  ex.addEventListener("input", e => {   // remember the sender details as they're typed
    const k = e.target.name; if (!k || !SENDER.some(x => x[0] === k)) return;
    localStorage.setItem("ship.sender", JSON.stringify({...getSender(), [k]: e.target.value.trim()}));
  });
  ex.addEventListener("click", e => {
    const b = e.target.closest("[data-ex]"); if (!b) return;
    if (b.dataset.ex === "close") return close();
    if (b.dataset.ex === "attach") return attachSorted(b);
    const r = buildCsv();
    if (r.error) return toast(r.error);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([r.csv], {type: "text/csv;charset=utf-8"}));
    a.download = `rerack-auspost-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10e3);
    toast(`CSV with ${r.n} order${r.n > 1 ? "s" : ""} downloaded – now upload it on Aus Post's import page`);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !ex.hidden) close(); });
}

// ---- Bulk QR upload: read each screenshot's text (name + address) in the browser and match it to a sale ----
let sorting = null;   // [{file, url, id, note}]
const candidates = () => rows.filter(s => !done(s) && s.kind !== "pickup" && s.platform !== "vinted");
const norm = t => (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function loadOcr() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((ok, fail) => { const sc = document.createElement("script");
    sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"; sc.onload = ok; sc.onerror = () => fail(new Error("Couldn't load the text reader")); document.head.appendChild(sc); });
}
// Score a sale against the text read from a screenshot: postcode, name, street and suburb words.
function matchSale(text) {
  const t = ` ${norm(text)} `, has = w => w && t.includes(` ${w} `);
  const scored = candidates().map(s => {
    const a = parseAddr(s); if (!a) return {s, score: 0};
    let score = has(a.postcode) ? 4 : 0;
    const words = (str, min) => norm(str).split(" ").filter(w => w.length >= min);
    score += words(a.name, 3).filter(has).length * 2;
    score += words(a.lines.join(" "), 2).filter(has).length;
    score += words(a.suburb, 3).filter(has).length * 2;
    return {s, score};
  }).sort((x, y) => y.score - x.score);
  const [best, next] = scored;
  return best && best.score >= 5 && (!next || best.score - next.score >= 2) ? best.s : null;
}
function drawSorting() {
  const cs = candidates(), taken = {};
  sorting.forEach(f => { if (f.id) taken[f.id] = (taken[f.id] || 0) + 1; });
  const ex = $("#ex");
  ex.innerHTML = `<div class="ov-top"><b class="ex-title">Add Aus Post QR codes</b><button class="ghost" data-ex="close">Close</button></div>
    <div class="ex-body">
      <p class="ex-how">Rerack reads the name and address on each screenshot and picks the sale. Check each one, change it if it's wrong, then tap <b>Attach</b>.</p>
      ${sorting.map((f, i) => `<div class="ex-row srt${f.id && taken[f.id] > 1 ? " bad" : ""}">
        <img class="srt-img" src="${esc(f.url)}" alt="">
        <div class="srt-side">
          <div class="srt-note">${esc(f.note)}${f.id && taken[f.id] > 1 ? ` <span class="late">– picked twice</span>` : ""}</div>
          <select data-srt="${i}"><option value="">Pick the sale…</option>
            ${cs.map(s => { const a = parseAddr(s); return `<option value="${s.id}"${f.id === s.id ? " selected" : ""}>${esc(NAME[s.platform] || s.platform)} #${esc(s.items?.n ?? "?")} – ${esc(a ? `${a.name}, ${a.suburb}` : s.buyer_name || "")}${hasLabel(s) ? " (has a label)" : ""}</option>`; }).join("")}
            <option value="skip"${f.id === "skip" ? " selected" : ""}>Skip this one</option></select>
        </div></div>`).join("")}
      <div class="acts-row ex-acts"><button class="pri" data-ex="attach"${sorting.some(f => f.note === "Reading…") ? " disabled" : ""}>Attach labels</button></div>
    </div>`;
  ex.hidden = false; document.body.classList.add("ov-open");
}
async function bulkAdd(files) {
  sorting = [...files].map(file => ({file, url: URL.createObjectURL(file), id: null, note: "Reading…"}));
  drawSorting();
  let worker;
  try { await loadOcr(); worker = await Tesseract.createWorker("eng"); }
  catch (e) { sorting.forEach(f => f.note = "Couldn't read it automatically – pick the sale."); drawSorting(); return; }
  for (const f of sorting) {
    try {
      const {data: {text}} = await worker.recognize(await T.shrink(f.file, 2000, .92));
      const s = matchSale(text), a = s && parseAddr(s);
      f.id = s ? s.id : null;
      f.note = s ? `Matched ${a.name}, ${a.suburb} ✓` : "Couldn't tell which sale – pick it.";
    } catch (e) { f.note = "Couldn't read it – pick the sale."; }
    if (sorting) drawSorting();
  }
  worker.terminate();
}
async function attachSorted(btn) {
  const pick = sorting.filter(f => f.id && f.id !== "skip");
  const ids = pick.map(f => f.id);
  if (!pick.length) return toast("Pick a sale for at least one screenshot");
  if (new Set(ids).size !== ids.length) return toast("Two screenshots are on the same sale – fix that first");
  btn.disabled = true; btn.textContent = "Attaching…";
  for (const f of pick) {
    const s = rows.find(r => r.id === f.id); if (!s) continue;
    const key = `labels/${s.id}.jpg`;
    const {error} = await T.sb.storage.from("photos").upload(key, await T.shrink(f.file, 2000, .92), {contentType: "image/jpeg", upsert: true});
    if (error) { toast("Couldn't upload: " + error.message); btn.disabled = false; btn.textContent = "Attach labels"; return; }
    const stale = (lab(s).files || []).filter(x => x !== key);
    if (stale.length) await T.sb.storage.from("photos").remove(stale);
    delete T.urls[key];
    if (s.status === "needs_label") await T.sb.from("shipments").update({status: "label_ready"}).eq("id", s.id);
  }
  sorting.forEach(f => URL.revokeObjectURL(f.url)); sorting = null;
  $("#ex").hidden = true; if (!view) document.body.classList.remove("ov-open");
  toast(`${pick.length} label${pick.length > 1 ? "s" : ""} attached ✓`); load(); T.badges();
}
T.shipBulk = bulkAdd;   // also handy for testing

T.boot(() => {
  document.querySelector("main").insertAdjacentHTML("afterend", `<div class="ov" id="ov" hidden role="dialog" aria-modal="true" aria-label="Shipping label"></div>
    <div class="ov ex" id="ex" hidden role="dialog" aria-modal="true" aria-label="Export for Aus Post"></div>`);
  $("#po").addEventListener("click", e => { if (e.target.closest("[data-act=po]")) postOfficeMode(); else if (e.target.closest("[data-act=export]")) openExport(); });
  wireExport();
  $("#po").addEventListener("change", e => { const inp = e.target.closest("[data-bulk]"); if (inp && inp.files.length) { bulkAdd(inp.files); inp.value = ""; } });
  $("#ex").addEventListener("change", e => { const sel = e.target.closest("[data-srt]"); if (!sel || !sorting) return;
    sorting[+sel.dataset.srt].id = sel.value === "skip" ? "skip" : sel.value ? +sel.value : null; drawSorting(); });
  $("#open").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const s = rows.find(r => r.id === +b.closest(".ship").dataset.id); if (!s) return;
    if (b.dataset.act === "note") {
      const v = prompt("Pickup time / place (e.g. Sat 2pm, Richmond):", s.pickup_note || "");
      if (v !== null) update(s.id, {pickup_note: v.trim() || null}, "Saved");
    }
    else if (b.dataset.act === "picked") update(s.id, {status: "picked_up"}, "Picked up ✓");
    else if (b.dataset.act === "topost") { editing = s.id; update(s.id, {kind: "post", status: "needs_label"}, "Switched to postage – add the address"); }
    else if (b.dataset.act === "addr") { editing = s.id; render(); }
    else if (b.dataset.act === "cancel") { editing = null; render(); }
    else if (b.dataset.act === "copy") T.copy([s.buyer_name, s.address].filter(Boolean).join("\n"));
    else if (b.dataset.act === "copyname") T.copy(parseAddr(s)?.name || s.buyer_name || "");
    else if (b.dataset.act === "copyaddr") { const a = parseAddr(s); T.copy(a ? a.one : s.address.split("\n").map(x => x.trim()).filter(Boolean).join(", ")); }
    else if (b.dataset.act === "show") showViewer([s.id]);
    else if (b.dataset.act === "shipped") {
      const tr = prompt("Tracking number (optional):", s.tracking || "");
      if (tr === null) return;
      update(s.id, {status: "shipped", tracking: tr.trim() || s.tracking}, "Shipped ✓ – the address and label have been cleared");
    }
  });
  $("#open").addEventListener("change", e => {
    const inp = e.target.closest("[data-up]"); if (!inp || !inp.files[0]) return;
    const s = rows.find(r => r.id === +inp.closest(".ship").dataset.id);
    if (s) uploadLabel(s, inp.files[0]);
  });
  $("#open").addEventListener("submit", e => {
    const f = e.target.closest("[data-form]"); if (!f) return;
    e.preventDefault();
    const id = +f.dataset.form, buyer = f.buyer.value.trim(), address = f.address.value.trim();
    editing = null;
    update(id, {buyer_name: buyer || null, address: address || null}, address ? "Address saved" : "Saved");
  });
  $("#ov").addEventListener("click", async e => {
    const b = e.target.closest("[data-ov]"); if (!b || !view) return;
    const a = b.dataset.ov;
    if (a === "close") closeViewer();
    else if (a === "prev") { view.i = Math.max(0, view.i - 1); drawViewer(); }
    else if (a === "next") { view.i++; drawViewer(); }
    else if (a === "shipped") {
      const s = rows.find(r => r.id === view.list[view.i]); if (!s) return;
      b.disabled = true;
      if (await update(s.id, {status: "shipped"}, "Shipped ✓")) {
        s.status = "shipped";   // keep it in the stepper (shown as shipped) until load() refreshes the rows
        if (view.list.length > 1 || view.missing.length) { view.i++; drawViewer(); } else closeViewer();
      } else b.disabled = false;
    }
  });
  document.addEventListener("keydown", e => {
    if (!view) return;
    if (e.key === "Escape") closeViewer();
    else if (e.key === "ArrowRight" && view.list.length > 1) { view.i = Math.min(view.list.length, view.i + 1); drawViewer(); }
    else if (e.key === "ArrowLeft" && view.list.length > 1) { view.i = Math.max(0, view.i - 1); drawViewer(); }
  });
  T.onReturn(() => { if (editing === null && !view && $("#ex").hidden) load(); });
  load();
});
})();
