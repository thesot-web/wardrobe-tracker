// Offers page: every buyer offer (messages.offer) across the apps, compared per item.
// Each offer row links straight to that thread in the app, where the user accepts or counters.
(() => {
const {$, esc, NAME} = T;
const STALE_DAYS = 7;
const SORTS = [["item", "By item"], ["close", "Closest to asking"], ["new", "Newest"]];
const VIEWS = [["open", "Open", o => !o.it.sold_on], ["all", "All", () => true], ["sold", "Sold items", o => !!o.it.sold_on]];
let offers = [], view = "open", sortBy = "item", app = "", q = new URLSearchParams(location.search).get("q") || "";

// ---------- pure helpers (kept free of the DOM so they can be checked on their own) ----------
const pct = o => o.ask ? Math.round(o.amount / o.ask * 100) : null;
const stale = o => o.at && (Date.now() - new Date(o.at)) / 864e5 > STALE_DAYS;
// One row per offer, with what the page needs to compare and link.
function shape(rows) {
  return rows.filter(m => T.num(m.offer)).map(m => {
    const it = m.items || {}, lst = (it.listings || []).find(l => l.platform === m.platform) || {};
    return {m, it, amount: T.num(m.offer), ask: T.num(lst.price) || T.num(it.price), floor: T.num(it.floor), at: m.at,
      link: T.safeUrl(m.thread_url) || T.safeUrl(lst.url) || ""};
  });
}
// Groups per item, best offer first inside each; items ordered by their best offer's % of asking.
function group(list) {
  const by = new Map();
  list.forEach(o => { const k = o.it.id || o.m.item_id; if (!by.has(k)) by.set(k, {it: o.it, os: []}); by.get(k).os.push(o); });
  const gs = [...by.values()];
  gs.forEach(g => g.os.sort((a, b) => b.amount - a.amount || new Date(b.at || 0) - new Date(a.at || 0)));
  return gs.sort((a, b) => (pct(b.os[0]) ?? 0) - (pct(a.os[0]) ?? 0) || new Date(b.os[0].at || 0) - new Date(a.os[0].at || 0));
}
const flat = (list, how) => [...list].sort(how === "close"
  ? (a, b) => (pct(b) ?? 0) - (pct(a) ?? 0) || b.amount - a.amount
  : (a, b) => new Date(b.at || 0) - new Date(a.at || 0));
T.offersLogic = {shape, group, flat, pct};

// ---------- page ----------
function filtered() {
  const f = VIEWS.find(v => v[0] === view)[2], s = q.trim().toLowerCase();
  return offers.filter(o => f(o) && (!app || o.m.platform === app)
    && (!s || [o.it.title, o.it.brand, o.m.buyer, "#" + o.it.n].some(x => String(x || "").toLowerCase().includes(s))));
}
function row(o, best, withItem) {
  const p = pct(o), app = NAME[o.m.platform] || o.m.platform, low = p != null && p < 70;
  const tag = o.link ? "a" : "div", href = o.link ? ` href="${esc(o.link)}" target="_blank" rel="noopener"` : "";
  return `<${tag} class="offer-row${best ? " best" : ""}${stale(o) ? " stale" : ""}"${href}>
    ${withItem ? `<div class="mini">${T.img((o.it.photos || [])[o.it.cover || 0])}</div>` : ""}
    <div class="who">${withItem ? `<b class="it">#${esc(o.it.n ?? "?")} ${esc(o.it.title || "Item")}</b>` : ""}
      <span><b>${esc(o.m.buyer || "Buyer")}</b> <span class="pill live">${esc(app)}</span>${best ? ` <span class="flag best">Best</span>` : ""}${T.waiting(o.m) ? ` <span class="flag wait">Waiting on you</span>` : ""}</span>
      <small>${esc(T.ago(o.at))}${stale(o) ? " · may have expired – check in the app" : ""}${o.floor && o.amount < o.floor ? " · below your floor of " + esc(T.money(o.floor)) : ""}</small></div>
    <div class="amt-col"><b class="amt">${esc(T.money(o.amount))}</b>
      ${p != null ? `<span class="pct${low ? " low" : ""}"><i style="width:${Math.min(p, 100)}%"></i></span><small>${p}% of ${esc(T.money(o.ask))}</small>` : ""}</div>
    <span class="go">${o.link ? `Open in ${esc(app)} ↗` : "No link yet"}</span>
  </${tag}>`;
}
function render() {
  const list = filtered();
  $("#chips").innerHTML = VIEWS.map(([k, l, f]) => `<button class="chip" data-v="${k}" aria-pressed="${view === k}">${l}<small>${offers.filter(f).length}</small></button>`).join("");
  if (!offers.length) { $("#list").innerHTML = `<div class="empty"><h2>No offers yet</h2><p>When Claude checks the apps, every offer it finds shows up here, side by side.</p></div>`; return; }
  if (!list.length) { $("#list").innerHTML = `<p class="sub">No offers match. Try All, or clear the search.</p>`; return; }
  if (sortBy !== "item") { $("#list").innerHTML = `<div class="offer-card flat">${flat(list, sortBy).map(o => row(o, false, true)).join("")}</div>`; return; }
  $("#list").innerHTML = group(list).map(g => {
    const it = g.it, apps = [...new Set(g.os.map(o => NAME[o.m.platform] || o.m.platform))].join(", ");
    return `<section class="offer-card">
      <div class="offer-head"><div class="mini">${T.img((it.photos || [])[it.cover || 0])}</div>
        <div><h2>#${esc(it.n ?? "?")} ${esc(it.title || "Item")}</h2>
          <p class="meta">${it.size ? "Size " + esc(it.size) + " · " : ""}asking ${esc(T.money(T.num(it.price) || 0))} · ${g.os.length} offer${g.os.length > 1 ? "s" : ""} on ${esc(apps)}${it.sold_on ? ` · <b>SOLD on ${esc(NAME[it.sold_on] || it.sold_on)}</b>` : ""}</p></div>
        <a class="ghost sm btn" href="rack.html#${esc(it.id || "")}">Open item</a></div>
      ${g.os.map((o, i) => row(o, i === 0 && g.os.length > 1, false)).join("")}
    </section>`;
  }).join("");
}
function stats() {
  const open = offers.filter(o => !o.it.sold_on), items = new Set(open.map(o => o.it.id)), best = Math.max(0, ...open.map(o => pct(o) || 0));
  $("#stats").innerHTML = [[open.length, "open offers"], [items.size, "items with offers"], [best ? best + "%" : "–", "best offer vs asking", true]]
    .map(([b, s, h]) => `<div class="stat${h ? " hot" : ""}"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");
}
async function load() {
  const {data, error} = await T.sb.from("messages")
    .select("*, items(id,n,title,brand,size,price,floor,photos,cover,sold_on, listings(platform,status,url,price))")
    .not("offer", "is", null).order("at", {ascending: false});
  if (error) { $("#list").innerHTML = `<p class="sub">Couldn't load: ${esc(error.message)}</p>`; return; }
  offers = shape(data || []);
  await T.signThumbs(offers.map(o => (o.it.photos || [])[o.it.cover || 0]));
  stats(); render();
}
T.boot(() => {
  $("#q").value = q;
  $("#app").innerHTML = `<option value="">All apps</option>` + Object.entries(NAME).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("");
  $("#sort").innerHTML = SORTS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("");
  $("#q").addEventListener("input", e => { q = e.target.value; render(); });
  $("#app").addEventListener("change", e => { app = e.target.value; render(); });
  $("#sort").addEventListener("change", e => { sortBy = e.target.value; render(); });
  $("#chips").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) { view = b.dataset.v; render(); } });
  T.onReturn(load);
  load();
});
})();
