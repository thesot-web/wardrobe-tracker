// Ship page: sales grouped by app, each card from "needs label" to "shipped".
// Labels (QR screenshots, Vinted label PDFs) live in the photos bucket at labels/<shipment-id>.{pdf,png,jpg}:
// Claude attaches Vinted's emailed PDFs (sb.py attach-label), the user can add a screenshot here.
(() => {
const {$, esc, safeUrl, NAME, toast} = T;
const done = s => s.status === "shipped" || s.status === "picked_up";
const STEPS = [["needs_label", "Needs a label"], ["label_ready", "Label ready"], ["shipped", "Shipped"]];   // the old "printed" counts as label ready
const AUSPOST = "https://auspost.com.au/mypost";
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
  depop: "The buyer paid A$12 postage. Tap “Copy address & buy Aus Post label”, paste the address into MyPost, and choose the QR code / print-at-Post-Office option (no printer needed). Then screenshot the QR and tap “Add label QR”.",
  fb: "Tap “Copy address & buy Aus Post label”, paste the address into MyPost, and choose the QR code / print-at-Post-Office option. Then screenshot the QR and tap “Add label QR”.",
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
  return `<a class="btn pri" href="${AUSPOST}" target="_blank" rel="noopener" data-act="buy">${s.address ? "Copy address & buy" : "Buy"} Aus Post label ↗</a>`;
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
        ${s.address ? `<button class="ghost" data-act="copy">Copy address</button>` : ""}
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
  $("#po").innerHTML = n ? `<button class="po-bar" data-act="po"><b>At the post office?</b> Show ${n} label${n > 1 ? "s" : ""} one by one →</button>` : "";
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

T.boot(() => {
  document.querySelector("main").insertAdjacentHTML("afterend", `<div class="ov" id="ov" hidden role="dialog" aria-modal="true" aria-label="Shipping label"></div>`);
  $("#po").addEventListener("click", e => { if (e.target.closest("[data-act=po]")) postOfficeMode(); });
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
    else if (b.dataset.act === "buy") { if (s.address) T.copy([s.buyer_name, s.address].filter(Boolean).join("\n")); }   // the link itself opens MyPost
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
  T.onReturn(() => { if (editing === null && !view) load(); });
  load();
});
})();
