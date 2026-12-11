// Wardrobe clear-out — static site on Supabase. No build step.
(() => {
const P = [["depop","Depop"],["vinted","Vinted"],["fb","Marketplace"],["ebay","eBay"]];
const NAME = Object.fromEntries(P);
const LIKE_WORD = {depop:"likes", vinted:"favourites", fb:"saves", ebay:"watchers"};
const STATUS = [["not_listed","Not listed"],["draft","Draft (not live)"],["live","Live"],["sold","Sold here"],["take_down","Take down!"],["removed","Taken down"]];
const SLABEL = Object.fromEntries(STATUS);
const FIELDS = ["brand","cat","size","cond","colour","material","meas","title","description","tags","price","floor","price_note","notes"];
const STAGES = [["all","All"],["action","Needs action"],["live","Live"],["sold","Sold"],["ready","Ready to list"],["needs","Needs details"]];

const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : null; };
const money = n => "A$" + (Math.round((n || 0) * 100) / 100).toLocaleString("en-AU", {maximumFractionDigits: 2});
const safeUrl = u => /^https:\/\//.test(u || "") ? u : "";
const ago = t => { if (!t) return ""; const m = (Date.now() - new Date(t)) / 60000;
  return m < 60 ? Math.max(1, Math.round(m)) + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
const toast = t => { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); };

const cfg = window.TRACKER_CONFIG || {};
let sb = null, items = [], urls = {}, filter = "all", cur = null, photos = [], cover = 0;

// ---------- helpers on item data ----------
const st = (it, p) => ((it.listings || []).find(l => l.platform === p) || {}).status || "not_listed";
const unread = it => (it.messages || []).filter(m => m.unread).length;
function where(it) {
  const s = Object.fromEntries(P.map(([k]) => [k, st(it, k)]));
  if (it.sold_on) {
    const n = P.filter(([k]) => s[k] === "take_down").length;
    return {cls: "warn", text: `SOLD on ${NAME[it.sold_on] || it.sold_on}` + (n ? ` · take down on ${n} other app${n > 1 ? "s" : ""}` : " · all taken down")};
  }
  const live = P.filter(([k]) => s[k] === "live"), missing = P.filter(([k]) => s[k] !== "live");
  if (live.length === 4) return {cls: "ok", text: "Live on all 4 apps"};
  if (live.length) return {cls: "ok", text: `Live on ${live.length} · not on ${missing.map(x => x[1]).join(", ")}`};
  if (P.some(([k]) => s[k] === "draft")) return {cls: "none", text: "Drafted – not live yet"};
  return {cls: "none", text: "Not listed yet"};
}
function stage(it) {
  if (P.some(([k]) => st(it, k) === "take_down")) return "action";
  if (it.sold_on) return "sold";
  if (P.some(([k]) => st(it, k) === "live")) return "live";
  return it.title && num(it.price) ? "ready" : "needs";
}
const inStage = (it, f) => f === "all" || stage(it) === f || (f === "sold" && it.sold_on);

// ---------- views ----------
function show(view) { $("#loginView").hidden = view !== "login"; $("#appView").hidden = view !== "app"; }

function renderStats() {
  const sold = items.filter(i => i.sold_on), live = items.filter(i => stage(i) === "live");
  const earned = sold.reduce((a, i) => a + (num(i.sold_price) || 0), 0);
  const asking = items.filter(i => !i.sold_on).reduce((a, i) => a + (num(i.price) || 0), 0);
  const todo = items.filter(i => stage(i) === "action").length;
  const cells = [[items.length, "items on the rail"], [live.length, "live right now"], [money(earned), sold.length + " sold so far", sold.length],
    todo ? [todo, "sold – still listed elsewhere", 1] : [money(asking), "asking for the rest"]];
  $("#stats").innerHTML = cells.map(([b, s, h]) => `<div class="stat${h ? " hot" : ""}"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");
}
function renderBar() {
  const c = k => items.filter(i => inStage(i, k)).length;
  $("#bar").querySelectorAll(".chip").forEach(b => b.remove());
  $("#bar").insertAdjacentHTML("beforeend", STAGES.filter(([k]) => k === "all" || c(k))
    .map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${l}<small>${c(k)}</small></button>`).join(""));
}
function renderGrid() {
  const q = $("#q").value.trim().toLowerCase();
  const list = items.filter(i => inStage(i, filter) && (!q || [i.title, i.brand, i.cat, i.size, i.colour].join(" ").toLowerCase().includes(q)));
  if (!items.length) {
    $("#grid").innerHTML = `<div class="empty" style="grid-column:1/-1"><h2>Nothing on the rail yet</h2><p>If you expected items here, your login email may not be in <code>allowed_users</code> yet (see README).</p></div>`;
    return;
  }
  if (!list.length) { $("#grid").innerHTML = `<div class="empty" style="grid-column:1/-1">Nothing matches that filter.</div>`; return; }
  $("#grid").innerHTML = list.map(i => {
    const ph = urls[(i.photos || [])[i.cover || 0]], w = where(i), u = unread(i);
    return `<div class="tag" tabindex="0" role="button" data-id="${esc(i.id)}">
      <div class="ph" style="${ph ? `background-image:url('${esc(ph)}')` : ""}">${ph ? "" : "No photo yet"}</div>
      ${num(i.price) ? `<span class="price">${esc(money(num(i.price)))}</span>` : ""}
      ${u ? `<span class="badge">${u} new message${u > 1 ? "s" : ""}</span>` : ""}
      ${i.sold_on ? `<div class="soldmark">SOLD</div>` : ""}
      <h3>${esc(i.title || [i.brand, i.cat].filter(Boolean).join(" ") || "Untitled item")}</h3>
      <div class="meta">#${esc(i.n ?? "?")}${i.size ? " · Size " + esc(i.size) : ""}</div>
      <div class="where ${w.cls}">${esc(w.text)}</div>
      <div class="pills">${P.map(([k, l]) => { const s = st(i, k); return `<span class="pill ${s}" title="${l}: ${esc(SLABEL[s])}">${l}</span>`; }).join("")}</div>
    </div>`;
  }).join("");
}
const renderAll = () => { renderStats(); renderBar(); renderGrid(); };

// ---------- data ----------
async function load() {
  const {data, error} = await sb.from("items").select("*, listings(*), messages(*)").order("n");
  if (error) { $("#note").textContent = "Couldn't load items: " + error.message; return; }
  items = data || [];
  await sign(items.flatMap(i => i.photos || []));
  $("#note").textContent = "";
  renderAll();
  if (cur) { const fresh = items.find(i => i.id === cur.id); if (fresh) cur = fresh; }
}
async function sign(paths) {
  const need = [...new Set(paths)].filter(p => p && !urls[p]);
  if (!need.length) return;
  const {data} = await sb.storage.from("photos").createSignedUrls(need, 3600);
  (data || []).forEach(d => { if (d.signedUrl) urls[d.path] = d.signedUrl; });
}

// ---------- item sheet ----------
function renderReel() {
  $("#reel").innerHTML = photos.map((p, i) => `<div class="shot${i === cover ? " cover" : ""}"><img src="${esc(urls[p] || "")}" alt="Photo ${i + 1}"><div class="row">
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
  const ms = [...(it.messages || [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  $("#msgWrap").hidden = !ms.length;
  $("#msgs").innerHTML = ms.map(m => { const link = safeUrl(m.thread_url);
    return `<div class="msg${m.unread ? " unread" : ""}"><div><b>${esc(m.buyer || "Buyer")}</b> <small>on ${esc(NAME[m.platform] || m.platform)} · ${esc(ago(m.at))}${m.unread ? " · new" : ""}</small></div>
      ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener" data-msg="${m.id}">Open in ${esc(NAME[m.platform] || "app")} ↗</a>` : "<span></span>"}
      <p>${esc(m.snippet)}</p></div>`; }).join("");
}
function openItem(it) {
  cur = it; photos = [...(it.photos || [])]; cover = it.cover || 0;
  $("#ptitle").textContent = it.n ? "Item #" + it.n : "New item";
  const f = $("#f"); FIELDS.forEach(k => { f.elements[k].value = it[k] ?? ""; });
  renderApps(it); renderMsgs(it);
  $("#sOn").innerHTML = P.map(([k, l]) => `<option value="${k}">${l}</option>`).join("");
  $("#soldbox").classList.remove("on"); $("#sPrice").value = it.price ?? "";
  $("#sold").textContent = it.sold_on ? "Undo sale" : "Mark sold";
  const d = $("#del"); d.textContent = "Delete item"; d.dataset.arm = ""; d.classList.remove("acc");
  renderReel(); count(); $("#sheet").classList.add("on"); $("#close").focus();
}
const closeSheet = () => { $("#sheet").classList.remove("on"); cur = null; };
function count() { const n = $("#f").elements.title.value.length, c = $("#tc"); c.textContent = n + " / 80 for eBay"; c.classList.toggle("over", n > 80); }

function collect() {
  const f = $("#f"), row = {id: cur.id, n: cur.n, photos, cover: Math.min(cover, Math.max(photos.length - 1, 0)), updated_at: new Date().toISOString()};
  FIELDS.forEach(k => { const v = f.elements[k].value.trim(); row[k] = (k === "price" || k === "floor") ? num(v) : v; });
  const listings = P.map(([k]) => ({item_id: cur.id, platform: k, status: $(`[data-p="${k}"]`).value,
    url: $(`[data-u="${k}"]`).value.trim(), price: num($(`[data-pr="${k}"]`).value)}));
  return {row, listings};
}
async function save({row, listings}, extra = {}) {
  Object.assign(row, extra);
  let r = await sb.from("items").upsert(row);
  if (r.error) { toast("Save failed: " + r.error.message); return false; }
  r = await sb.from("listings").upsert(listings);
  if (r.error) { toast("Saved item, but app statuses failed: " + r.error.message); return false; }
  toast("Saved"); await load(); return true;
}

async function shrink(file) {
  try { const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, "image/jpeg", .86));
  } catch (e) { return file; }
}
async function addFiles(fs) {
  for (const [i, f] of fs.entries()) {
    if (!f.type.startsWith("image/")) continue;
    toast("Uploading " + f.name + "…");
    const path = `${cur.id}/${Date.now()}-${i}.jpg`;
    const {error} = await sb.storage.from("photos").upload(path, await shrink(f), {contentType: "image/jpeg"});
    if (error) { toast("Upload failed: " + error.message); continue; }
    photos.push(path); await sign([path]); renderReel();
  }
  toast("Photos added – press Save");
}
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("Copied"); } catch (e) { toast("Copy blocked – select the text instead"); } }

// ---------- events ----------
function wire() {
  $("#bar").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) { filter = b.dataset.f; renderBar(); renderGrid(); } });
  $("#q").addEventListener("input", renderGrid);
  const pick = e => { const t = e.target.closest(".tag"); if (t) { const it = items.find(i => i.id === t.dataset.id); if (it) openItem(it); } };
  $("#grid").addEventListener("click", pick);
  $("#grid").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(e); } });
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
  $("#msgs").addEventListener("click", e => { const a = e.target.closest("[data-msg]"); if (a) sb.from("messages").update({unread: false}).eq("id", +a.dataset.msg).then(load); });
  $("#save").addEventListener("click", async () => { if (await save(collect())) closeSheet(); });
  $("#cpT").addEventListener("click", () => copy($("#f").elements.title.value));
  $("#cpD").addEventListener("click", () => { const f = $("#f").elements; copy([f.description.value, f.tags.value].filter(Boolean).join("\n\n")); });
  $("#sold").addEventListener("click", async () => {
    if (cur.sold_on) {
      const d = collect();
      d.listings.forEach(l => { if (l.status === "sold" || l.status === "take_down") l.status = l.url ? "live" : "not_listed"; });
      if (await save(d, {sold_on: null, sold_price: null, sold_date: null})) closeSheet(); return;
    }
    $("#soldbox").classList.toggle("on"); $("#sPrice").focus();
  });
  $("#sOk").addEventListener("click", async () => {
    const d = collect(), on = $("#sOn").value;
    d.listings.forEach(l => { if (l.platform === on) l.status = "sold"; else if (l.status === "live" || l.status === "draft") l.status = "take_down"; });
    const n = d.listings.filter(l => l.status === "take_down").length;
    if (await save(d, {sold_on: on, sold_price: num($("#sPrice").value), sold_date: new Date().toLocaleDateString("en-CA")})) {
      closeSheet(); if (n) toast(`Sold! Take it down on ${n} other app${n > 1 ? "s" : ""}`);
    }
  });
  $("#del").addEventListener("click", async () => { const b = $("#del");
    if (!b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "Tap again to delete"; b.classList.add("acc");
      setTimeout(() => { b.dataset.arm = ""; b.textContent = "Delete item"; b.classList.remove("acc"); }, 4000); return; }
    if (photos.length) await sb.storage.from("photos").remove(photos);
    const {error} = await sb.from("items").delete().eq("id", cur.id);
    if (error) { toast("Delete failed: " + error.message); return; }
    toast("Deleted"); closeSheet(); load();
  });
  $("#add").addEventListener("click", () => {
    const n = items.reduce((m, i) => Math.max(m, i.n || 0), 0) + 1;
    openItem({id: "item-" + Date.now().toString(36), n, listings: [], messages: [], photos: []});
  });
  $("#logout").addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });
  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#email").value.trim();
    $("#loginNote").textContent = "Sending…";
    const {error} = await sb.auth.signInWithOtp({email, options: {emailRedirectTo: location.origin + location.pathname}});
    $("#loginNote").textContent = error ? "Couldn't send: " + error.message : "Check your email for the sign-in link.";
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#appView").hidden && !cur) load(); });
}

// ---------- start ----------
async function start() {
  if (!cfg.url || !cfg.anonKey || !window.supabase) {
    show("login");
    $("#loginForm").hidden = true;
    $("#loginNote").textContent = !window.supabase ? "Couldn't load the Supabase library – check your connection." : "Not connected yet: fill in config.js with the Supabase URL and publishable key.";
    return;
  }
  sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  wire();
  const {data: {session}} = await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev, s) => { if (ev === "SIGNED_IN" && $("#appView").hidden) { show("app"); load(); } if (!s) show("login"); });
  if (session) { show("app"); load(); } else show("login");
}
start();
})();
