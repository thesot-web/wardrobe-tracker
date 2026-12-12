// Ship page: one card per sale, from "needs label" to "shipped".
(() => {
const {$, esc, safeUrl, NAME, toast} = T;
const done = s => s.status === "shipped" || s.status === "picked_up";
const STEPS = [["needs_label", "Needs a label"], ["label_ready", "Label ready to print"], ["printed", "Printed – pack & post"], ["shipped", "Shipped"]];
const SLAB = Object.fromEntries(STEPS);
// What to do when there's no ready-made label link. Claude refines this per sale in `method`.
const HOWTO = {
  vinted: "The buyer paid for postage. Open the message thread with the buyer in Vinted and generate the shipping label there.",
  ebay: "Print the label or show the QR code from eBay (Ship with eBay): My eBay → Sold → this item.",
  depop: "The buyer paid A$12 postage. Buy an Australia Post label at auspost.com.au/mypost with the address below and send it yourself.",
  fb: "The buyer wants it posted. Buy an Australia Post label at auspost.com.au/mypost using the address below, and send it yourself.",
};
let rows = [], vthreads = {}, editing = null;   // editing: id of the card whose address form is open
const VINTED_INBOX = "https://www.vinted.com.au/inbox";
// Vinted labels are generated from the buyer's message thread: prefer that buyer's thread, else the latest one on the item.
function vintedThread(s) {
  const ts = (vthreads[s.item_id] || []).filter(m => safeUrl(m.thread_url));
  const who = (s.buyer_name || "").trim().toLowerCase();
  const m = (who && ts.find(t => (t.buyer || "").trim().toLowerCase() === who)) || ts.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))[0];
  return m ? {url: safeUrl(m.thread_url), thread: true} : {url: VINTED_INBOX, thread: false};
}

function due(d) {
  if (!d) return "";
  const days = Math.round((new Date(d + "T23:59:59") - Date.now()) / 864e5);
  return days < 0 ? `<b class="late">Overdue by ${-days} day${days < -1 ? "s" : ""}</b>` : days === 0 ? `<b class="late">Ship today</b>` : `Ship within ${days} day${days > 1 ? "s" : ""}`;
}
function pickupCard(s) {
  const it = s.items || {}, cv = (it.photos || [])[it.cover || 0], open = !done(s);
  return `<div class="ship pickup${open ? "" : " shipped"}" data-id="${s.id}">
    <div class="big-ph">${cv ? T.img(cv) : "No photo"}</div>
    <div class="body">
      <div class="meta"><span class="kind">PICKUP</span> Sold on ${esc(NAME[s.platform] || s.platform)} · ${open ? "waiting for the buyer" : "picked up " + esc(T.ago(s.shipped_at))}</div>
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
function card(s) {
  if (s.kind === "pickup") return pickupCard(s);
  const it = s.items || {}, cv = (it.photos || [])[it.cover || 0], label = safeUrl(s.label_url), open = !done(s);
  const steps = STEPS.map(([k, l], i) => `<span class="step${STEPS.findIndex(x => x[0] === s.status) >= i ? " on" : ""}">${l}</span>`).join("");
  return `<div class="ship${open ? "" : " shipped"}" data-id="${s.id}">
    <div class="big-ph">${cv ? T.img(cv) : "No photo"}</div>
    <div class="body">
      <div class="meta">Sold on ${esc(NAME[s.platform] || s.platform)} · ${open ? due(s.ship_by) : "shipped " + esc(T.ago(s.shipped_at))}</div>
      <h2>#${esc(it.n ?? "?")} ${esc(it.title || "")}</h2>
      ${open ? `<div class="steps">${steps}</div>` : ""}
      ${open && editing === s.id ? addrForm(s) : `<p><b>To:</b> ${esc(s.buyer_name || "Buyer")}${s.address ? `<br><span class="addr">${esc(s.address).replace(/\n/g, "<br>")}</span>` : open ? " <small>(address not added yet)</small>" : ""}</p>`}
      ${open ? `<p class="hint">${esc(s.method || HOWTO[s.platform] || "")}</p>` : ""}
      ${s.tracking ? `<p><b>Tracking:</b> ${esc(s.tracking)}</p>` : ""}
      ${open ? `<div class="acts-row">
        ${label ? `<a class="btn pri" href="${esc(label)}" target="_blank" rel="noopener">Open label ↗</a>`
          : s.platform === "vinted" ? (v => `<a class="btn pri" href="${esc(v.url)}" target="_blank" rel="noopener">${v.thread ? "Go to message thread to generate shipping label" : "Open Vinted inbox to generate shipping label"} ↗</a>`)(vintedThread(s)) : ""}
        ${s.address ? `<button class="ghost" data-act="copy">Copy address</button>` : ""}
        ${editing === s.id ? "" : `<button class="ghost" data-act="addr">${s.address ? "Edit" : "Add"} address</button>`}
        ${s.status !== "printed" ? `<button class="ghost" data-act="printed">Mark printed</button>` : ""}
        <button class="ghost" data-act="shipped">Mark shipped</button></div>` : ""}
    </div></div>`;
}
async function load() {
  const {data, error} = await T.sb.from("shipments").select("*, items(n,title,photos,cover)").order("ship_by", {ascending: true, nullsFirst: false});
  if (error) { $("#open").innerHTML = `<p class="sub">Couldn't load: ${esc(error.message)}</p>`; return; }
  rows = data || [];
  const vids = [...new Set(rows.filter(s => s.platform === "vinted" && !done(s)).map(s => s.item_id))];
  vthreads = {};
  if (vids.length) {
    const {data: ms} = await T.sb.from("messages").select("item_id,buyer,thread_url,at").eq("platform", "vinted").in("item_id", vids);
    (ms || []).forEach(m => (vthreads[m.item_id] = vthreads[m.item_id] || []).push(m));
  }
  await T.signThumbs(rows.map(s => s.items && (s.items.photos || [])[s.items.cover || 0]));
  const open = rows.filter(s => !done(s)), finished = rows.filter(done).sort((a, b) => new Date(b.shipped_at) - new Date(a.shipped_at)).slice(0, 20);
  $("#open").innerHTML = open.length ? open.map(card).join("") : `<div class="empty"><h2>Nothing to send or hand over</h2><p>When something sells it shows up here – Claude adds sales it finds in your email, and anything you mark sold on the rack lands here too.</p></div>`;
  $("#done").innerHTML = finished.length ? finished.map(card).join("") : `<p class="sub">Nothing finished yet.</p>`;
}
async function update(id, row, msg) {
  const {error} = await T.sb.from("shipments").update(row).eq("id", id);
  if (error) { toast("Couldn't save: " + error.message); return; }
  toast(msg); load(); T.badges();
}
T.boot(() => {
  $("#open").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const s = rows.find(r => r.id === +b.closest(".ship").dataset.id); if (!s) return;
    if (b.dataset.act === "note") {
      const v = prompt("Pickup time / place (e.g. Sat 2pm, Richmond):", s.pickup_note || "");
      if (v !== null) update(s.id, {pickup_note: v.trim() || null}, "Saved");
    }
    else if (b.dataset.act === "picked") update(s.id, {status: "picked_up"}, "Picked up ✓");
    else if (b.dataset.act === "topost") { editing = s.id; update(s.id, {kind: "post", status: "needs_label"}, "Switched to postage – add the address"); }
    else if (b.dataset.act === "addr") { editing = s.id; load(); }
    else if (b.dataset.act === "cancel") { editing = null; load(); }
    else if (b.dataset.act === "copy") T.copy([s.buyer_name, s.address].filter(Boolean).join("\n"));
    else if (b.dataset.act === "printed") update(s.id, {status: "printed"}, "Marked printed");
    else if (b.dataset.act === "shipped") {
      const tr = prompt("Tracking number (optional):", s.tracking || "");
      if (tr === null) return;
      update(s.id, {status: "shipped", tracking: tr.trim() || s.tracking}, "Shipped ✓ – the address has been cleared");
    }
  });
  $("#open").addEventListener("submit", e => {
    const f = e.target.closest("[data-form]"); if (!f) return;
    e.preventDefault();
    const id = +f.dataset.form, buyer = f.buyer.value.trim(), address = f.address.value.trim();
    editing = null;
    update(id, {buyer_name: buyer || null, address: address || null}, address ? "Address saved" : "Saved");
  });
  T.onReturn(() => { if (editing === null) load(); });
  load();
});
})();
