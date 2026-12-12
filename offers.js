// Offers page: every buyer offer (messages.offer) across the apps, compared per item.
// Each offer shows where it stands in the app (messages.offer_status, worked out by sync from the thread),
// and links straight to that thread, where the user accepts or counters. Read-only: nothing is marked here.
(() => {
const {$, esc, NAME} = T;
const STALE_DAYS = 7;
const SORTS = [["item", "By item"], ["close", "Closest to asking"], ["new", "Newest"]];
// Live states sort first; "old" = active but over a week with no expiry shown (probably lapsed).
const RANK = {active: 0, countered: 1, old: 2, unknown: 3, accepted: 4, declined: 5, expired: 6, sold: 7};
const LIVE = st => st === "active" || st === "countered";
const VIEWS = [["open", "Open items", o => state(o) !== "sold"], ["active", "Active", o => state(o) === "active"],
  ["countered", "Countered", o => state(o) === "countered"], ["declined", "Declined", o => state(o) === "declined"],
  ["expired", "Expired", o => ["expired", "old"].includes(state(o))], ["accepted", "Accepted", o => state(o) === "accepted"],
  ["sold", "Sold items", o => state(o) === "sold"]];
let offers = [], view = "open", sortBy = "item", app = "", q = new URLSearchParams(location.search).get("q") || "";

// ---------- pure helpers (kept free of the DOM so they can be checked on their own) ----------
const pct = o => o.ask ? Math.round(o.amount / o.ask * 100) : null;
const stale = o => o.at && (Date.now() - new Date(o.at)) / 864e5 > STALE_DAYS;
const lines = o => [o.m.snippet, ...(o.m.history || []).map(h => h.text)].filter(Boolean);
const MON = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
// "expires 13 Dec, 11am" / "expires 13 Dec around 12:20pm" (as the apps show it) -> Date, else null.
function expiresAt(o) {
  for (const t of lines(o)) {
    const x = /expires\s+(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:,|\s+around|\s+at)?\s*(?:(\d{1,2})(?::(\d\d))?\s*([ap]m))?/i.exec(t);
    if (!x || MON.indexOf(x[2].toLowerCase()) < 0) continue;
    const now = new Date(), mo = MON.indexOf(x[2].toLowerCase());
    let h = x[3] ? +x[3] % 12 + (/p/i.test(x[5]) ? 12 : 0) : 23, mi = x[3] ? +(x[4] || 0) : 59;
    const d = new Date(now.getFullYear() + (mo < now.getMonth() - 6 ? 1 : 0), mo, +x[1], h, mi);
    return d;
  }
  return null;
}
// Where an offer stands, as the app showed it at the last sync, with expiry applied on time.
function state(o) {
  if (o.it.sold_on) return "sold";
  const s = o.m.offer_status;
  if (s === "active") { const e = expiresAt(o); return e ? (e < new Date() ? "expired" : "active") : stale(o) ? "old" : "active"; }
  return RANK[s] != null ? s : "unknown";
}
// The user's counter amount from their last reply ("Declined, countered at A$26", "I'll do 30").
function counter(o) {
  const me = (o.m.history || []).filter(h => h.from === "me").pop(), x = me && /(?:A?\$\s?|\bdo\s+|\bat\s+)(\d+(?:\.\d\d)?)/i.exec(me.text);
  return x ? +x[1] : null;
}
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
  gs.forEach(g => g.os.sort((a, b) => RANK[state(a)] - RANK[state(b)] || b.amount - a.amount || new Date(b.at || 0) - new Date(a.at || 0)));
  const key = g => LIVE(state(g.os[0])) ? pct(g.os[0]) ?? 0 : -1;  // items with live offers first
  return gs.sort((a, b) => key(b) - key(a) || new Date(b.os[0].at || 0) - new Date(a.os[0].at || 0));
}
const flat = (list, how) => [...list].sort(how === "close"
  ? (a, b) => (pct(b) ?? 0) - (pct(a) ?? 0) || b.amount - a.amount
  : (a, b) => new Date(b.at || 0) - new Date(a.at || 0));
T.offersLogic = {shape, group, flat, pct, state, expiresAt, counter};

// ---------- page ----------
function filtered() {
  const f = VIEWS.find(v => v[0] === view)[2], s = q.trim().toLowerCase();
  return offers.filter(o => f(o) && (!app || o.m.platform === app)
    && (!s || [o.it.title, o.it.brand, o.m.buyer, "#" + o.it.n].some(x => String(x || "").toLowerCase().includes(s))));
}
function pill(o, st) {
  const c = counter(o), e = expiresAt(o);
  const txt = {active: "Active · waiting on you", countered: c ? `You countered ${T.money(c)}` : "You countered", old: "Probably expired",
    declined: "Declined", expired: "Expired", accepted: "Accepted", sold: "Item sold", unknown: "Status unknown"}[st];
  return `<span class="flag st-${st}">${esc(txt)}</span>${st === "active" && e ? ` <small class="exp">expires ${esc(e.toLocaleString("en-AU", {day: "numeric", month: "short", hour: "numeric", minute: "2-digit"}))}</small>` : ""}`;
}
function row(o, best, withItem) {
  const p = pct(o), app = NAME[o.m.platform] || o.m.platform, low = p != null && p < 70, st = state(o), live = LIVE(st);
  return `<div class="offer-row${best ? " best" : ""}${live ? "" : " stale"}">
    ${withItem ? `<div class="mini">${T.img((o.it.photos || [])[o.it.cover || 0])}</div>` : ""}
    <div class="who">${withItem ? `<b class="it">#${esc(o.it.n ?? "?")} ${esc(o.it.title || "Item")}</b>` : ""}
      <span><b>${esc(o.m.buyer || "Buyer")}</b> <span class="pill plat plat-${esc(o.m.platform)}">${esc(app)}</span>${best ? ` <span class="flag best">Best</span>` : ""}</span>
      <span class="st-line">${pill(o, st)}</span>
      <small>${esc(T.ago(o.at))}${st === "old" ? " · over a week with no answer" : ""}${live && o.floor && o.amount < o.floor ? " · below your floor of " + esc(T.money(o.floor)) : ""}</small></div>
    <div class="amt-col"><b class="amt">${esc(T.money(o.amount))}</b>
      ${p != null ? `<span class="pct${low ? " low" : ""}"><i style="width:${Math.min(p, 100)}%"></i></span><small>${p}% of ${esc(T.money(o.ask))}</small>` : ""}</div>
    <span class="go">${o.link ? `<a href="${esc(o.link)}" target="_blank" rel="noopener">Open in ${esc(app)} ↗</a>` : "No link yet"}</span>
  </div>`;
}
function render() {
  const list = filtered();
  $("#chips").innerHTML = VIEWS.filter(([k, , f]) => k === "open" || k === view || offers.some(f)).map(([k, l, f]) => `<button class="chip" data-v="${k}" aria-pressed="${view === k}">${l}<small>${offers.filter(f).length}</small></button>`).join("");
  if (!offers.length) { $("#list").innerHTML = `<div class="empty"><h2>No offers yet</h2><p>When Claude checks the apps, every offer it finds shows up here, side by side.</p></div>`; return; }
  if (!list.length) { $("#list").innerHTML = `<p class="sub">${view === "active" && !q ? "No active offers right now." : "No offers match. Try another tab, or clear the search."}</p>`; return; }
  if (sortBy !== "item") { $("#list").innerHTML = `<div class="offer-card flat">${flat(list, sortBy).map(o => row(o, false, true)).join("")}</div>`; return; }
  $("#list").innerHTML = group(list).map(g => {
    const it = g.it, nLive = g.os.filter(o => LIVE(state(o))).length, apps = [...new Set(g.os.map(o => NAME[o.m.platform] || o.m.platform))].join(", ");
    return `<section class="offer-card">
      <div class="offer-head"><div class="mini">${T.img((it.photos || [])[it.cover || 0])}</div>
        <div><h2>#${esc(it.n ?? "?")} ${esc(it.title || "Item")}</h2>
          <p class="meta">${it.size ? "Size " + esc(it.size) + " · " : ""}asking ${esc(T.money(T.num(it.price) || 0))} · ${g.os.length} offer${g.os.length > 1 ? "s" : ""} on ${esc(apps)}${!it.sold_on ? ` · <b>${nLive ? nLive + " still open" : "none open"}</b>` : ""}${it.sold_on ? ` · <b>SOLD on ${esc(NAME[it.sold_on] || it.sold_on)}</b>` : ""}</p></div>
        <a class="ghost sm btn" href="rack.html#${esc(it.id || "")}">Open item</a></div>
      ${g.os.map((o, i) => row(o, i === 0 && nLive > 1, false)).join("")}
    </section>`;
  }).join("");
}
function stats() {
  const open = offers.filter(o => state(o) === "active"), ctr = offers.filter(o => state(o) === "countered"), best = Math.max(0, ...open.map(o => pct(o) || 0));
  $("#stats").innerHTML = [[open.length, "active offers"], [ctr.length, "countered, waiting on buyer"], [best ? best + "%" : "–", "best active offer vs asking", true]]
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
