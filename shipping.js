// Ship page: one card per sale, from "needs label" to "shipped".
(() => {
const {$, esc, safeUrl, NAME, toast} = T;
const STEPS = [["needs_label", "Needs a label"], ["label_ready", "Label ready to print"], ["printed", "Printed – pack & post"], ["shipped", "Shipped"]];
const SLAB = Object.fromEntries(STEPS);
// What to do when there's no ready-made label link. Claude refines this per sale in `method`.
const HOWTO = {
  vinted: "Open the order in Vinted and download the shipping label from there.",
  ebay: "In eBay: Seller Hub → Orders → Print shipping label. Postage comes out of the sale.",
  depop: "Open the sale in Depop. If it doesn't give you a label, buy one at auspost.com.au/mypost with the address below.",
  fb: "Buy a label at auspost.com.au/mypost with the address below, then add the tracking number here.",
};
let rows = [];

function due(d) {
  if (!d) return "";
  const days = Math.round((new Date(d + "T23:59:59") - Date.now()) / 864e5);
  return days < 0 ? `<b class="late">Overdue by ${-days} day${days < -1 ? "s" : ""}</b>` : days === 0 ? `<b class="late">Ship today</b>` : `Ship within ${days} day${days > 1 ? "s" : ""}`;
}
function card(s) {
  const it = s.items || {}, ph = T.urls[(it.photos || [])[it.cover || 0]], label = safeUrl(s.label_url), open = s.status !== "shipped";
  const steps = STEPS.map(([k, l], i) => `<span class="step${STEPS.findIndex(x => x[0] === s.status) >= i ? " on" : ""}">${l}</span>`).join("");
  return `<div class="ship${open ? "" : " shipped"}" data-id="${s.id}">
    <div class="big-ph" style="${ph ? `background-image:url('${esc(ph)}')` : ""}">${ph ? "" : "No photo"}</div>
    <div class="body">
      <div class="meta">Sold on ${esc(NAME[s.platform] || s.platform)} · ${open ? due(s.ship_by) : "shipped " + esc(T.ago(s.shipped_at))}</div>
      <h2>#${esc(it.n ?? "?")} ${esc(it.title || "")}</h2>
      ${open ? `<div class="steps">${steps}</div>` : ""}
      <p><b>To:</b> ${esc(s.buyer_name || "Buyer")}${s.address ? `<br><span class="addr">${esc(s.address).replace(/\n/g, "<br>")}</span>` : open ? " <small>(address not collected yet)</small>" : ""}</p>
      ${open ? `<p class="hint">${esc(s.method || HOWTO[s.platform] || "")}</p>` : ""}
      ${s.tracking ? `<p><b>Tracking:</b> ${esc(s.tracking)}</p>` : ""}
      ${open ? `<div class="acts-row">
        ${label ? `<a class="btn pri" href="${esc(label)}" target="_blank" rel="noopener">Open label ↗</a>` : ""}
        ${s.address ? `<button class="ghost" data-act="copy">Copy address</button>` : ""}
        ${s.status !== "printed" ? `<button class="ghost" data-act="printed">Mark printed</button>` : ""}
        <button class="ghost" data-act="shipped">Mark shipped</button></div>` : ""}
    </div></div>`;
}
async function load() {
  const {data, error} = await T.sb.from("shipments").select("*, items(n,title,photos,cover)").order("ship_by", {ascending: true, nullsFirst: false});
  if (error) { $("#open").innerHTML = `<p class="sub">Couldn't load: ${esc(error.message)}</p>`; return; }
  rows = data || [];
  await T.sign(rows.map(s => s.items && (s.items.photos || [])[s.items.cover || 0]));
  const open = rows.filter(s => s.status !== "shipped"), done = rows.filter(s => s.status === "shipped").sort((a, b) => new Date(b.shipped_at) - new Date(a.shipped_at)).slice(0, 20);
  $("#open").innerHTML = open.length ? open.map(card).join("") : `<div class="empty"><h2>Nothing to ship</h2><p>When something sells, Claude adds it here with the buyer's details and sends you a notification.</p></div>`;
  $("#done").innerHTML = done.length ? done.map(card).join("") : `<p class="sub">Nothing shipped yet.</p>`;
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
    if (b.dataset.act === "copy") T.copy([s.buyer_name, s.address].filter(Boolean).join("\n"));
    else if (b.dataset.act === "printed") update(s.id, {status: "printed"}, "Marked printed");
    else if (b.dataset.act === "shipped") {
      const tr = prompt("Tracking number (optional):", s.tracking || "");
      if (tr === null) return;
      update(s.id, {status: "shipped", tracking: tr.trim() || s.tracking}, "Shipped ✓ – the address has been cleared");
    }
  });
  load();
});
})();
