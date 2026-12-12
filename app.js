// Rack page: all items, drafts to review, item sheet.
(() => {
const {P, NAME, $, esc, num, money, safeUrl, ago, toast} = T;
const LIKE_WORD = {depop: "likes", vinted: "favourites", fb: "saves", ebay: "watchers"};
const STATUS = [["not_listed","Not listed"],["draft","Draft (not live)"],["live","Live"],["sold","Sold here"],["take_down","Take down!"],["removed","Taken down"]];
const SLABEL = Object.fromEntries(STATUS);
const FIELDS = ["brand","cat","size","cond","colour","material","meas","title","description","tags","price","floor","price_note","notes"];
const STAGES = [["all","All"],["review","Drafts to review"],["claude","With Claude"],["action","Needs action"],["live","Live"],["sold","Sold"],["other","Not listed"]];
const STAGE_TEXT = {uploaded: "Claude's turn: writing the draft", draft: "Your turn: review the draft", approved: "Claude's turn: waiting to post", posting: "Claude's turn: posting now"};
// Draft → live pipeline, with who owns each step.
const STEPS = [["Uploaded", "you"], ["Draft written", "Claude"], ["Review & approve", "you"], ["Posting to 4 apps", "Claude"], ["Live", ""]];
const STEP_OF = {uploaded: 1, draft: 2, approved: 3, posting: 3, listed: 4};

let items = [], filter = "all", cur = null, photos = [], cover = 0;
// rack.html?f=review (etc.) opens with that chip selected, e.g. from the Home to-dos.
{ const f = new URLSearchParams(location.search).get("f"); if (STAGES.some(([k]) => k === f)) filter = f; }

const st = (it, p) => ((it.listings || []).find(l => l.platform === p) || {}).status || "not_listed";
const pre = it => ["uploaded", "draft", "approved", "posting"].includes(it.stage);
function where(it) {
  if (pre(it)) return {cls: it.stage === "draft" ? "warn" : "none", text: STAGE_TEXT[it.stage]};
  const s = Object.fromEntries(P.map(([k]) => [k, st(it, k)]));
  if (it.sold_on) {
    const n = P.filter(([k]) => s[k] === "take_down").length;
    return {cls: "warn", text: `SOLD on ${NAME[it.sold_on] || it.sold_on}` + (n ? ` · take down on ${n} other app${n > 1 ? "s" : ""}` : " · all taken down")};
  }
  const live = P.filter(([k]) => s[k] === "live"), missing = P.filter(([k]) => s[k] !== "live");
  if (live.length === 4) return {cls: "ok", text: "Live on all 4 apps"};
  if (live.length) return {cls: "ok", text: `Live on ${live.length} · not on ${missing.map(x => x[1]).join(", ")}`};
  return {cls: "none", text: "Not listed yet"};
}
function group(it) {
  if (it.stage === "draft") return "review";
  if (pre(it)) return "claude";
  if (P.some(([k]) => st(it, k) === "take_down")) return "action";
  if (it.sold_on) return "sold";
  if (P.some(([k]) => st(it, k) === "live")) return "live";
  return "other";
}
const inGroup = (it, f) => f === "all" || group(it) === f || (f === "sold" && it.sold_on);

// ---------- rack ----------
function renderStats() {
  const sold = items.filter(i => i.sold_on), live = items.filter(i => group(i) === "live");
  const earned = sold.reduce((a, i) => a + (num(i.sold_price) || 0), 0);
  const asking = items.filter(i => !i.sold_on && !pre(i)).reduce((a, i) => a + (num(i.price) || 0), 0);
  const todo = items.filter(i => group(i) === "action").length;
  const cells = [[items.length, "items on the rack"], [live.length, "live right now"], [money(earned), sold.length + " sold so far", sold.length],
    todo ? [todo, "sold – still listed elsewhere", 1] : [money(asking), "asking for the rest"]];
  $("#stats").innerHTML = cells.map(([b, s, h]) => `<div class="stat${h ? " hot" : ""}"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");
}
function renderBanner() {
  const d = items.filter(i => i.stage === "draft").length, w = items.filter(i => group(i) === "claude");
  const bits = [];
  if (d) bits.push(`<div class="banner hot"><span class="who you">Your turn</span><span><b>${d} draft${d > 1 ? "s" : ""} to review.</b> Check the price and words, then tap Approve &amp; post.</span><button class="chip" data-f="review">Show drafts</button></div>`);
  if (w.length) {
    const ap = w.filter(i => i.stage === "approved" || i.stage === "posting").length, up = w.length - ap;
    const oldest = w.reduce((m, i) => Math.min(m, new Date(i.updated_at || i.created_at)), Date.now());
    const what = [ap && `${ap} approved to post`, up && `${up} to draft`].filter(Boolean).join(" · ");
    bits.push(`<div class="banner"><span class="who claude">Claude's turn</span><span><b>${esc(what)}</b> – waiting ${esc(ago(oldest).replace(" ago", ""))}. Claude does these ${esc(T.claudeNext())}.</span><button class="chip" data-f="claude">Show</button></div>`);
  }
  $("#banner").innerHTML = bits.join("");
}
function progress(it) {
  const cur = STEP_OF[it.stage] ?? 4;
  const strip = STEPS.map(([l, who], i) => `<span class="pstep${i < cur ? " done" : i === cur ? " now" : ""}">${esc(l)}${who ? `<small>${who === "you" ? "you" : "Claude"}</small>` : ""}</span>`).join("");
  let say = "";
  if (it.stage === "uploaded") say = `<b>Claude's turn.</b> Claude writes the title, description and price ${T.claudeNext()}. You'll get a notification when it's ready.`;
  else if (it.stage === "draft") say = `<b>Your turn.</b> Check the price and words below (edit anything), then tap <b>Approve &amp; post</b>.`;
  else if (it.stage === "approved") say = `<b>Claude's turn.</b> Approved ${esc(ago(it.updated_at))}. Claude posts it to all 4 apps ${T.claudeNext()}.`;
  else if (it.stage === "posting") {
    const live = P.filter(([k]) => st(it, k) === "live").map(x => x[1]), left = P.filter(([k]) => st(it, k) !== "live").map(x => x[1]);
    say = `<b>Claude is posting now.</b> ${live.length ? "Live on " + esc(live.join(", ")) + "." : ""} ${left.length ? "Still to do: " + esc(left.join(", ")) + "." : ""}`;
  } else return "";
  return `<div class="progress"><div class="psteps">${strip}</div><p>${say}</p></div>`;
}
function renderBar() {
  const c = k => items.filter(i => inGroup(i, k)).length;
  $("#bar").querySelectorAll(".chip").forEach(b => b.remove());
  $("#bar").insertAdjacentHTML("beforeend", STAGES.filter(([k]) => k === "all" || c(k))
    .map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${l}<small>${c(k)}</small></button>`).join(""));
}
// ---------- sort & type filter ----------
const SORTS = [["new","Newest first"],["old","Oldest first"],["plo","Price: low → high"],["phi","Price: high → low"],["size","Size"],["type","Item type"],["brand","Brand"],["hot","Most interest"]];
const LETTER = ["XXS","XS","S","M","L","XL","XXL","3XL","4XL"];
const normType = c => (c || "").trim().toLowerCase();
// Letter sizes first (XS…3XL), then numeric (W32, 10, 34), then anything else A–Z.
function sizeKey(sz) {
  const s = (sz || "").trim().toUpperCase().replace(/^SIZE\s*/, ""), w = s.split(/[\s/(]/)[0];
  const li = LETTER.indexOf(w === "XXXL" ? "3XL" : w === "2XL" ? "XXL" : w);
  if (li >= 0) return [0, li, s];
  const n = parseFloat((s.match(/\d+(\.\d+)?/) || [])[0]);
  return isNaN(n) ? [2, 0, s || "~"] : [1, n, s];
}
const cmpKey = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
const interest = it => (it.listings || []).reduce((a, l) => a + (num(l.views) || 0) + (num(l.likes) || 0), 0);
function sortItems(list, how) {
  const p = i => num(i.price), by = {
    new: (a, b) => (b.n || 0) - (a.n || 0), old: (a, b) => (a.n || 0) - (b.n || 0),
    plo: (a, b) => (p(a) ?? 1e9) - (p(b) ?? 1e9), phi: (a, b) => (p(b) ?? -1) - (p(a) ?? -1),
    size: (a, b) => cmpKey(sizeKey(a.size), sizeKey(b.size)),
    type: (a, b) => normType(a.cat).localeCompare(normType(b.cat)) || (a.n - b.n),
    brand: (a, b) => (a.brand || "~").toLowerCase().localeCompare((b.brand || "~").toLowerCase()) || (a.n - b.n),
    hot: (a, b) => interest(b) - interest(a)};
  return [...list].sort(by[how] || by.new);
}
let sortBy = localStorage.getItem("rail.sort") || "new", typeF = localStorage.getItem("rail.type") || "";
function renderControls() {
  const types = [...new Map(items.filter(i => i.cat && i.cat.trim()).map(i => [normType(i.cat), i.cat.trim()])).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  if (typeF && !types.some(([k]) => k === typeF)) typeF = "";
  $("#sort").innerHTML = SORTS.map(([k, l]) => `<option value="${k}"${k === sortBy ? " selected" : ""}>${l}</option>`).join("");
  $("#type").innerHTML = `<option value="">All types</option>` + types.map(([k, l]) => `<option value="${esc(k)}"${k === typeF ? " selected" : ""}>${esc(l)}</option>`).join("");
}

function card(i) {
  const cv = (i.photos || [])[i.cover || 0], w = where(i), ms = i.sold_on ? "" : T.msgSummary(i.messages || []);
  return `<div class="tag${pre(i) ? " pre" : ""}${i.sold_on ? " sold" : ""}" tabindex="0" role="button" data-id="${esc(i.id)}">
      <div class="ph">${cv ? T.img(cv) : "No photo yet"}</div>
      ${num(i.price) ? `<span class="price">${esc(money(num(i.sold_price) || num(i.price)))}</span>` : ""}
      ${ms ? `<span class="badge">${esc(ms)}</span>` : ""}
      ${i.sold_on ? `<div class="soldmark">SOLD</div>` : ""}
      <h3>${esc(i.title || i.user_note || [i.brand, i.cat].filter(Boolean).join(" ") || "New upload")}</h3>
      <div class="meta">#${esc(i.n ?? "?")}${i.size ? " · Size " + esc(i.size) : ""}${i.auto_post && pre(i) ? " · post without asking" : ""}</div>
      <div class="where ${w.cls}">${esc(w.text)}</div>
      ${pre(i) ? "" : `<div class="pills">${P.map(([k, l]) => { const s = st(i, k); return `<span class="pill ${s}" title="${l}: ${esc(SLABEL[s])}">${l}</span>`; }).join("")}</div>`}
    </div>`;
}
function renderGrid() {
  const q = $("#q").value.trim().toLowerCase();
  const list = sortItems(items.filter(i => inGroup(i, filter) && (!typeF || normType(i.cat) === typeF)
    && (!q || [i.title, i.brand, i.cat, i.size, i.colour, i.user_note].join(" ").toLowerCase().includes(q))), sortBy);
  $("#soldSec").innerHTML = "";
  if (!items.length) {
    $("#grid").innerHTML = `<div class="empty" style="grid-column:1/-1"><h2>Nothing on the rack yet</h2><p><a href="upload.html">Upload your first item</a>. If you expected items here, your login email may not be in <code>allowed_users</code>.</p></div>`;
    return;
  }
  // Sold items live in their own section at the bottom, except when you're looking at the Sold or Needs action chips.
  const split = filter !== "sold" && filter !== "action";
  const main = split ? list.filter(i => !i.sold_on) : list, sold = split ? list.filter(i => i.sold_on) : [];
  $("#grid").innerHTML = main.length ? main.map(card).join("")
    : `<div class="empty" style="grid-column:1/-1">${sold.length ? "Everything here has sold – see below." : "Nothing matches that filter."}</div>`;
  if (sold.length) {
    const earned = sold.reduce((a, i) => a + (num(i.sold_price) || 0), 0);
    $("#soldSec").innerHTML = `<details class="sold-sec"${localStorage.getItem("rail.soldOpen") === "0" ? "" : " open"}>
      <summary><h2>Sold <small>${sold.length} · ${esc(money(earned))} earned</small></h2></summary>
      <div class="grid">${sold.map(card).join("")}</div></details>`;
  }
}
const renderAll = () => { renderStats(); renderBanner(); renderBar(); renderControls(); renderGrid(); };

async function load() {
  const {data, error} = await T.sb.from("items").select("*, listings(*), messages(*)").neq("stage", "discarded").order("n");
  if (error) { $("#note").textContent = "Couldn't load items: " + error.message; return; }
  items = data || [];
  await Promise.all([T.signThumbs(items.map(i => (i.photos || [])[i.cover || 0])), T.runsReady]);
  $("#note").textContent = "";
  renderAll();
  // rack.html#<item-id> (e.g. from Home or Messages) opens that item once.
  const h = decodeURIComponent(location.hash.slice(1)), hit = h && items.find(i => i.id === h);
  if (hit && !cur) { history.replaceState(null, "", location.pathname); openItem(hit); }
}

// ---------- item sheet ----------
function renderReel() {
  $("#reel").innerHTML = photos.map((p, i) => `<div class="shot${i === cover ? " cover" : ""}"><img src="${esc(T.urls[p] || "")}" alt="Photo ${i + 1}"><div class="row">
    <button type="button" data-cv="${i}">${i === cover ? "Cover" : "Make cover"}</button><button type="button" data-rm="${i}" aria-label="Remove photo ${i + 1}">✕</button></div></div>`).join("")
    + `<div class="drop" id="drop" tabindex="0" role="button">Drop photos here or tap to add</div>`;
}
function renderApps(it) {
  $("#apps").innerHTML = P.map(([k, l]) => {
    const x = (it.listings || []).find(r => r.platform === k) || {}, s = x.status || "not_listed", link = safeUrl(x.url);
    const nums = [x.views != null && `<b>${x.views}</b> views`, x.likes != null && `<b>${x.likes}</b> ${LIKE_WORD[k]}`, x.offers != null && `<b>${x.offers}</b> offers`].filter(Boolean);
    return `<div class="app"><b>${l}</b>
      <select data-p="${k}" aria-label="${l} status">${STATUS.map(([v, t]) => `<option value="${v}"${s === v ? " selected" : ""}>${t}</option>`).join("")}</select>
      <div class="links"><input data-u="${k}" placeholder="Listing link" value="${esc(x.url)}" aria-label="${l} listing link" style="flex:1 1 160px">
        <input data-pr="${k}" placeholder="same price" value="${esc(x.price ?? "")}" inputmode="decimal" aria-label="${l} price if different" style="flex:0 0 104px">
        ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">Open listing ↗</a>` : ""}</div>
      ${nums.length || x.checked_at ? `<div class="nums">${nums.join(" · ") || "No numbers yet"}${x.checked_at ? ` · checked ${esc(ago(x.checked_at))}` : ""}</div>` : ""}
    </div>`;
  }).join("");
}
function renderMsgs(it) {
  const ms = it.messages || [], u = ms.filter(m => m.unread).length;
  $("#msgWrap").hidden = pre(it) && !ms.length;
  $("#msgHead").innerHTML = `Buyers <small>${ms.length ? `${ms.length} conversation${ms.length > 1 ? "s" : ""}` : ""}</small>`
    + (u ? `<button class="ghost sm" data-readall="${esc(it.id)}">Mark all read</button>` : "");
  $("#msgs").innerHTML = ms.length ? T.buyers(ms, it.price, it.id)
    : `<p class="sub">No buyer messages yet. Claude collects them from each app when it checks in.</p>`;
}
function renderActs(it) {
  const b = (id, cls, txt) => `<button class="${cls}" id="${id}">${txt}</button>`;
  let h;
  if (it.stage === "draft") h = b("approve", "pri", "Approve &amp; post") + b("save", "ghost", "Save changes") + b("discard", "ghost", "Discard");
  else if (pre(it)) h = b("save", "ghost", "Save") + b("discard", "ghost", "Discard");
  else h = b("save", "pri", "Save") + b("cpT", "ghost", "Copy title") + b("cpD", "ghost", "Copy description") + b("sold", "ghost", it.sold_on ? "Undo sale" : "Mark sold") + b("del", "ghost", "Delete item");
  $("#acts").innerHTML = h;
}
function openItem(it) {
  cur = it; photos = [...(it.photos || [])]; cover = it.cover || 0;
  $("#ptitle").textContent = (it.n ? "Item #" + it.n : "Item") + (it.stage === "draft" ? " – draft" : "");
  const notes = [];
  if (pre(it) && it.auto_post) notes.push("You chose: post without asking.");
  if (it.claude_note) notes.push("<b>Claude:</b> " + esc(it.claude_note));
  if (it.user_note) notes.push("<b>Your note:</b> " + esc(it.user_note));
  $("#notice").innerHTML = progress(it) + (notes.length ? `<div class="banner${it.stage === "draft" ? " hot" : ""}"><span>${notes.join("<br>")}</span></div>` : "");
  const f = $("#f"); FIELDS.forEach(k => { f.elements[k].value = it[k] ?? ""; });
  $("#appsWrap").hidden = pre(it);
  renderApps(it); renderMsgs(it); renderActs(it);
  $("#sOn").innerHTML = P.map(([k, l]) => `<option value="${k}">${l}</option>`).join("");
  $("#soldbox").classList.remove("on"); $("#sPrice").value = it.price ?? "";
  renderReel(); count(); $("#sheet").classList.add("on"); $("#close").focus();
  // Full-size photos only for the open item.
  const want = photos.filter(p => !T.urls[p]); if (want.length) T.sign(want).then(() => { if (cur === it) renderReel(); });
}
const closeSheet = () => { $("#sheet").classList.remove("on"); cur = null; };
function count() { const n = $("#f").elements.title.value.length, c = $("#tc"); c.textContent = n + " / 80 for eBay"; c.classList.toggle("over", n > 80); }

function collect() {
  const f = $("#f"), row = {id: cur.id, photos, cover: Math.min(cover, Math.max(photos.length - 1, 0)), updated_at: new Date().toISOString()};
  FIELDS.forEach(k => { const v = f.elements[k].value.trim(); row[k] = (k === "price" || k === "floor") ? num(v) : v; });
  const listings = pre(cur) ? [] : P.map(([k]) => ({item_id: cur.id, platform: k, status: $(`[data-p="${k}"]`).value,
    url: $(`[data-u="${k}"]`).value.trim(), price: num($(`[data-pr="${k}"]`).value)}));
  return {row, listings};
}
async function save({row, listings}, extra = {}) {
  Object.assign(row, extra);
  let r = await T.sb.from("items").update(row).eq("id", row.id);
  if (r.error) { toast("Save failed: " + r.error.message); return false; }
  if (listings.length) {
    r = await T.sb.from("listings").upsert(listings);
    if (r.error) { toast("Saved item, but app statuses failed: " + r.error.message); return false; }
  }
  toast("Saved"); await load(); return true;
}
async function addFiles(fs) {
  for (const [i, f] of fs.entries()) {
    if (!f.type.startsWith("image/")) continue;
    toast("Uploading " + f.name + "…");
    try { const p = await T.upload(`${cur.id}/${Date.now()}-${i}.jpg`, f); photos.push(p); await T.sign([p]); renderReel(); }
    catch (e) { toast("Upload failed: " + e.message); }
  }
  toast("Photos added – press Save");
}

// ---------- events ----------
function wire() {
  const setFilter = f => { filter = f; renderBar(); renderGrid(); $("#bar").scrollIntoView({block: "start", behavior: "smooth"}); };
  $("#bar").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) { filter = b.dataset.f; renderBar(); renderGrid(); } });
  $("#banner").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) setFilter(b.dataset.f); });
  $("#q").addEventListener("input", renderGrid);
  $("#sort").addEventListener("change", e => { sortBy = e.target.value; localStorage.setItem("rail.sort", sortBy); renderGrid(); });
  $("#type").addEventListener("change", e => { typeF = e.target.value; localStorage.setItem("rail.type", typeF); renderGrid(); });
  $("#soldSec").addEventListener("toggle", e => { if (e.target.matches(".sold-sec")) localStorage.setItem("rail.soldOpen", e.target.open ? "1" : "0"); }, true);
  const pick = e => { const t = e.target.closest(".tag"); if (t) { const it = items.find(i => i.id === t.dataset.id); if (it) openItem(it); } };
  ["#grid", "#soldSec"].forEach(id => {
    $(id).addEventListener("click", pick);
    $(id).addEventListener("keydown", e => { if (e.target.closest(".tag") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(e); } });
  });
  $("#scrim").addEventListener("click", closeSheet); $("#close").addEventListener("click", closeSheet);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && cur) closeSheet(); });
  $("#f").addEventListener("submit", e => e.preventDefault());
  $("#f").elements.title.addEventListener("input", count);
  $("#reel").addEventListener("click", e => { const t = e.target;
    if (t.dataset.cv) { cover = +t.dataset.cv; renderReel(); }
    else if (t.dataset.rm) { const i = +t.dataset.rm; photos.splice(i, 1); if (cover >= photos.length) cover = 0; renderReel(); }
    else if (t.closest("#drop")) $("#file").click(); });
  $("#reel").addEventListener("keydown", e => { if (e.target.id === "drop" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); $("#file").click(); } });
  $("#reel").addEventListener("dragover", e => { e.preventDefault(); $("#drop")?.classList.add("over"); });
  $("#reel").addEventListener("dragleave", () => $("#drop")?.classList.remove("over"));
  $("#reel").addEventListener("drop", e => { e.preventDefault(); addFiles([...e.dataTransfer.files]); });
  $("#file").addEventListener("change", e => { addFiles([...e.target.files]); e.target.value = ""; });
  T.wireBuyers($("#msgWrap"), () => { $("#msgHead [data-readall]")?.remove(); load(); });
  // Marketplace sales default to pickup; everything else to post.
  const howSync = () => { const pick = document.querySelector('input[name="how"]:checked')?.value === "pickup"; $("#pickNote").hidden = !pick; $("#addrNote").hidden = pick; };
  const howDefault = () => { const v = $("#sOn").value === "fb" ? "pickup" : "post"; document.querySelector(`input[name="how"][value="${v}"]`).checked = true; howSync(); };
  $("#sOn").addEventListener("change", howDefault);
  $("#soldbox").addEventListener("change", e => { if (e.target.name === "how") howSync(); });
  $("#sOk").addEventListener("click", async () => {
    const d = collect(), on = $("#sOn").value, how = document.querySelector('input[name="how"]:checked')?.value || "post";
    d.listings.forEach(l => { if (l.platform === on) l.status = "sold"; else if (l.status === "live" || l.status === "draft") l.status = "take_down"; });
    const n = d.listings.filter(l => l.status === "take_down").length, id = cur.id;
    if (!(await save(d, {sold_on: on, sold_price: num($("#sPrice").value), sold_date: new Date().toLocaleDateString("en-CA")}))) return;
    const ship = how === "pickup"
      ? {item_id: id, platform: on, kind: "pickup", status: "awaiting_pickup", buyer_name: $("#sBuyer").value.trim() || null, pickup_note: $("#sPick").value.trim() || null}
      : {item_id: id, platform: on, kind: "post", status: "needs_label", buyer_name: $("#sBuyer").value.trim() || null, address: $("#sAddr").value.trim() || null};
    const {error} = await T.sb.from("shipments").insert(ship);
    closeSheet(); T.badges();
    toast(error ? "Sale saved, but couldn't add it to Ship & pickups: " + error.message
      : `Sold! It's on the Ship & pickups page.` + (n ? ` Take it down on ${n} other app${n > 1 ? "s" : ""}.` : ""));
  });
  $("#acts").addEventListener("click", async e => {
    const id = e.target.id; if (!id) return;
    if (id === "save") { if (await save(collect())) closeSheet(); }
    else if (id === "approve") {
      const d = collect();
      if (!d.row.title || !num(d.row.price)) { toast("Add a title and price first"); return; }
      if (await save(d, {stage: "approved"})) { closeSheet(); toast("Approved – Claude will post it on its next run"); }
    }
    else if (id === "discard") {
      if (!confirm("Discard this item? It won't be posted.")) return;
      if (await save(collect(), {stage: "discarded"})) closeSheet();
    }
    else if (id === "cpT") T.copy($("#f").elements.title.value);
    else if (id === "cpD") { const f = $("#f").elements; T.copy([f.description.value, f.tags.value].filter(Boolean).join("\n\n")); }
    else if (id === "sold") {
      if (cur.sold_on) {
        const d = collect();
        d.listings.forEach(l => { if (l.status === "sold" || l.status === "take_down") l.status = l.url ? "live" : "not_listed"; });
        if (await save(d, {sold_on: null, sold_price: null, sold_date: null})) closeSheet(); return;
      }
      $("#sBuyer").value = ""; $("#sPick").value = ""; $("#sAddr").value = "";
      $("#sOn").dispatchEvent(new Event("change"));  // sets Pickup for Marketplace, Post otherwise
      $("#soldbox").classList.toggle("on"); $("#sPrice").focus();
    }
    else if (id === "del") {
      const b = e.target;
      if (!b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "Tap again to delete"; b.classList.add("acc");
        setTimeout(() => { b.dataset.arm = ""; b.textContent = "Delete item"; b.classList.remove("acc"); }, 4000); return; }
      if (photos.length) await T.sb.storage.from("photos").remove(photos);
      const {error} = await T.sb.from("items").delete().eq("id", cur.id);
      if (error) { toast("Delete failed: " + error.message); return; }
      toast("Deleted"); closeSheet(); load();
    }
  });
  T.onReturn(() => { if (!cur) load(); });
}

T.boot(() => { wire(); load(); });
})();
