// Home: what needs doing, the numbers, recent sales, newest items.
(() => {
const {P, NAME, $, esc, num, money, ago} = T;
const pre = it => ["uploaded", "draft", "approved", "posting"].includes(it.stage);
const st = (it, p) => ((it.listings || []).find(l => l.platform === p) || {}).status || "not_listed";

function hello() {
  const h = new Date().getHours();
  $("#hHello").textContent = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  $("#hDate").textContent = new Date().toLocaleDateString("en-AU", {weekday: "long", day: "numeric", month: "long"});
}
function claudeLine() {
  const r = T.lastRun();
  $("#hClaude").textContent = r ? `Claude last checked in ${ago(r.started_at)}${r.summary ? ": " + r.summary : ""}` : "Claude hasn't checked in yet.";
}
const todo = (n, who, title, text, href, cta) => n ? `<a class="todo${who === "you" ? " you" : ""}" href="${href}">
  <span class="who ${who}">${who === "you" ? "Your turn" : "Claude's turn"}</span>
  <b class="n">${n}</b><span class="t"><b>${esc(title)}</b><small>${esc(text)}</small></span><span class="go">${esc(cta)} →</span></a>` : "";

async function load() {
  const [{data: items, error}, ship, msg, offer] = await Promise.all([
    T.sb.from("items").select("id,n,title,brand,cat,size,price,photos,cover,stage,sold_on,sold_price,sold_date,updated_at,listings(platform,status)").neq("stage", "discarded").order("n"),
    T.sb.from("shipments").select("id", {count: "exact", head: true}).not("status", "in", "(shipped,picked_up)"),
    T.sb.from("messages").select("id, items!inner(sold_on)", {count: "exact", head: true}).eq("unread", true).is("items.sold_on", null),
    T.sb.from("messages").select("id, items!inner(sold_on)", {count: "exact", head: true}).not("offer", "is", null).eq("last_from", "buyer").is("items.sold_on", null)]);
  if (error) { $("#hTodo").innerHTML = `<p class="sub">Couldn't load: ${esc(error.message)}</p>`; return; }
  const all = items || [], sold = all.filter(i => i.sold_on), unsold = all.filter(i => !i.sold_on);
  const live = unsold.filter(i => P.some(([k]) => st(i, k) === "live"));
  const drafts = all.filter(i => i.stage === "draft").length, claude = all.filter(i => pre(i) && i.stage !== "draft").length;
  const takedown = all.filter(i => P.some(([k]) => st(i, k) === "take_down")).length;
  const earned = sold.reduce((a, i) => a + (num(i.sold_price) || 0), 0), asking = live.reduce((a, i) => a + (num(i.price) || 0), 0);

  $("#hStats").innerHTML = [[money(earned), `earned from ${sold.length} sale${sold.length === 1 ? "" : "s"}`], [live.length, "live right now"],
    [money(asking), "asking for what's live"], [all.length, "items in total"]]
    .map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");

  const cards = [
    todo(ship.count || 0, "you", "To ship or hand over", "Labels, addresses and pickups", "shipping.html", "Ship & pickups"),
    todo(drafts, "you", `Draft${drafts > 1 ? "s" : ""} to review`, "Check the price and words, then approve", "rack.html?f=review", "Review"),
    todo(msg.count || 0, "you", "Unread buyer messages", "Reply in the app itself", "messages.html", "Messages"),
    todo(offer.count || 0, "you", "Offers to answer", "Compare them, then accept or counter in the app", "offers.html", "Offers"),
    todo(takedown, "you", "Sold – still listed elsewhere", "Type /takedown in Claude", "rack.html?f=action", "See items"),
    todo(claude, "claude", "With Claude", "Being drafted or posted – type /list to do it now", "rack.html?f=claude", "See items"),
  ].join("");
  $("#hTodo").innerHTML = cards || `<div class="todo done"><img class="done-mascot" src="assets/mascot.png" alt=""><span class="t"><b>All caught up</b><small>Nothing needs you right now.</small></span></div>`;

  const recent = [...sold].sort((a, b) => String(b.sold_date || b.updated_at).localeCompare(String(a.sold_date || a.updated_at))).slice(0, 5);
  const newest = [...unsold].sort((a, b) => (b.n || 0) - (a.n || 0)).slice(0, 6);
  await T.signThumbs([...recent, ...newest].map(i => (i.photos || [])[i.cover || 0]));
  $("#hSales").innerHTML = recent.length ? recent.map(i => `<a class="row-card" href="rack.html#${esc(i.id)}">
      <div class="mini">${T.img((i.photos || [])[i.cover || 0])}</div>
      <div><b>${esc(i.title || "Item")}</b><p class="meta">Sold on ${esc(NAME[i.sold_on] || i.sold_on)}${i.sold_date ? " · " + esc(new Date(i.sold_date).toLocaleDateString("en-AU", {day: "numeric", month: "short"})) : ""}</p>
      <p class="amt">${esc(money(num(i.sold_price) || 0))}</p></div></a>`).join("")
    : `<div class="empty">No sales yet. They'll show up here.</div>`;
  $("#hNew").innerHTML = newest.map(i => `<a class="mini-card" href="rack.html#${esc(i.id)}">
      <div class="ph">${T.img((i.photos || [])[i.cover || 0]) || "No photo"}</div>
      <b>${esc(i.title || i.brand || "New upload")}</b><span>${num(i.price) ? esc(money(num(i.price))) : ""}${i.size ? " · " + esc(i.size) : ""}</span></a>`).join("")
    || `<div class="empty">Nothing on the rack yet.</div>`;
  await T.runsReady; claudeLine();
}
T.boot(() => { hello(); T.onReturn(load); load(); });
})();
