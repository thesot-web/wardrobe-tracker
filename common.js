// Shared by every page: Supabase client, login, top nav, helpers.
(() => {
const P = [["depop","Depop"],["vinted","Vinted"],["fb","Marketplace"],["ebay","eBay"]];
const T = window.T = {
  P, NAME: Object.fromEntries(P),
  $: s => document.querySelector(s),
  esc: v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
  num: v => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : null; },
  money: n => "A$" + (Math.round((n || 0) * 100) / 100).toLocaleString("en-AU", {maximumFractionDigits: 2}),
  safeUrl: u => /^https:\/\//.test(u || "") ? u : "",
  ago: t => { if (!t) return ""; const m = (Date.now() - new Date(t)) / 60000;
    return m < 60 ? Math.max(1, Math.round(m)) + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; },
  urls: {},
  sb: null,
};
T.toast = t => { const e = T.$("#toast"); if (!e) return; e.textContent = t; e.classList.add("on"); clearTimeout(T.toast.t); T.toast.t = setTimeout(() => e.classList.remove("on"), 2600); };
T.copy = async t => { try { await navigator.clipboard.writeText(t); T.toast("Copied"); } catch (e) { T.toast("Copy blocked – select the text instead"); } };

// Signed photo URLs (private bucket, valid 1 h). T.signedAt marks the oldest; returning to the tab re-signs after 50 min.
T.signedAt = 0;
T.sign = async paths => {
  const need = [...new Set(paths)].filter(p => p && !T.urls[p]);
  if (!need.length) return;
  const {data} = await T.sb.storage.from("photos").createSignedUrls(need, 3600);
  (data || []).forEach(d => { if (d.signedUrl) T.urls[d.path] = d.signedUrl; });
  T.signedAt = T.signedAt || Date.now();
};
// Cards use 400px thumbs (thumbs/<path>, ~35 KB) instead of the ~600 KB originals.
T.signThumbs = paths => T.sign(paths.filter(Boolean).map(p => "thumbs/" + p));
// <img> for a card: lazy-loaded thumb; if the thumb is missing, falls back to the full photo.
T.img = path => {
  const u = path && T.urls["thumbs/" + path];
  return path ? `<img src="${T.esc(u || "")}" data-full="${T.esc(path)}" alt="" loading="lazy" decoding="async" onerror="T.fullPhoto(this)">` : "";
};
T.fullPhoto = async el => {
  el.onerror = null; const p = el.dataset.full;
  await T.sign([p]); if (T.urls[p]) el.src = T.urls[p];
};
// Resize to max px JPEG before upload (also turns iPhone HEIC into JPEG where the browser can read it).
T.shrink = async (file, max = 1600, q = .86) => {
  try { const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, "image/jpeg", q));
  } catch (e) { return file; }
};
T.upload = async (path, file) => {
  const {error} = await T.sb.storage.from("photos").upload(path, await T.shrink(file), {contentType: "image/jpeg", upsert: true});
  if (error) throw error;
  // The thumb is a nice-to-have: cards fall back to the full photo if it's missing.
  try { await T.sb.storage.from("photos").upload("thumbs/" + path, await T.shrink(file, 400, .7), {contentType: "image/jpeg", upsert: true}); } catch (e) {}
  return path;
};
// Coming back to a tab left open: refresh the data (and re-sign photos once the URLs are near expiry).
let lastLoad = Date.now(), onReturn = null;
T.onReturn = fn => { onReturn = fn; };
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !T.sb || Date.now() - lastLoad < 60e3) return;
  if (T.signedAt && Date.now() - T.signedAt > 50 * 60e3) { T.urls = {}; T.signedAt = 0; }
  lastLoad = Date.now();
  badges(); loadRuns();
  if (onReturn) onReturn();
});

// ---------- Buyers: per-app tabs, one drop-down per buyer (item sheet + Messages page) ----------
const byTime = (a, b) => new Date(b.at || 0) - new Date(a.at || 0);
T.waiting = m => m.last_from === "buyer";
T.offerText = (m, price) => {
  const o = T.num(m.offer), p = T.num(price);
  if (!o) return "";
  return "Offer " + T.money(o) + (p ? ` · ${Math.round(o / p * 100)}% of ${T.money(p)}` : "");
};
// Short summary for cards: "2 new · offer A$35"
T.bestOffer = ms => Math.max(0, ...ms.map(m => T.num(m.offer) || 0)) || null;
T.msgSummary = ms => {
  const n = ms.filter(m => m.unread).length, o = T.bestOffer(ms);
  return [n ? `${n} new` : "", o ? "offer " + T.money(o) : ""].filter(Boolean).join(" · ");
};
const SHOW = 8;
const SHORT = {fb: "FB"};  // tab labels on phones  // buyers shown per app before "Show N more"
T.buyers = (ms, price, uid) => {
  const by = Object.fromEntries(P.map(([k]) => [k, []]));
  ms.forEach(m => (by[m.platform] = by[m.platform] || []).push(m));
  const keys = Object.keys(by);
  keys.forEach(k => by[k].sort(byTime));
  const tab = keys.find(k => by[k].some(m => m.unread)) || keys.reduce((a, k) => by[k].length > by[a].length ? k : a, keys[0]);
  const line = h => `<div class="line ${h.from === "me" ? "me" : "them"}"><span>${T.esc(h.text)}</span>${h.at ? `<small>${T.esc(T.ago(h.at))}</small>` : ""}</div>`;
  const row = m => {
    const link = T.safeUrl(m.thread_url), app = T.NAME[m.platform] || m.platform, off = T.offerText(m, price);
    const hist = Array.isArray(m.history) && m.history.length ? m.history : [{from: m.last_from || "buyer", text: m.snippet, at: m.at}];
    return `<details class="buyer${m.unread ? " unread" : ""}"><summary>
        <div class="who-line"><b>${T.esc(m.buyer || "Buyer")}</b>${m.unread ? `<span class="flag new">NEW</span>` : ""}${T.waiting(m) ? `<span class="flag wait">Waiting on you</span>` : ""}${off ? `<span class="flag offer">${T.esc(off)}</span>` : ""}<small>${T.esc(T.ago(m.at))}</small></div>
        <p class="last">${T.esc(m.snippet || "")}</p></summary>
      <div class="hist">${hist.map(line).join("")}</div>
      <div class="acts-row">${link ? `<a class="btn pri sm" href="${T.esc(link)}" target="_blank" rel="noopener" data-read="${m.id}">Open thread in ${T.esc(app)} ↗</a>` : `<small class="nolink">No direct link – open ${T.esc(app)} › Messages</small>`}
        ${m.unread ? `<button class="ghost sm" data-read="${m.id}">Mark read</button>` : ""}</div></details>`;
  };
  return `<div class="buyers" data-uid="${T.esc(uid || "")}"><div class="tabs" role="tablist">${keys.map(k => {
      const n = by[k].length, u = by[k].filter(m => m.unread).length;
      return `<button role="tab" class="tab" data-tab="${k}" aria-selected="${k === tab}"><span class="lg">${T.esc(T.NAME[k] || k)}</span><span class="sh">${T.esc(SHORT[k] || T.NAME[k] || k)}</span> <small>${n}</small>${u ? `<i class="dot" title="${u} new"></i>` : ""}</button>`; }).join("")}</div>
    ${keys.map(k => { const list = by[k], more = list.length - SHOW;
      return `<div class="tpanel" data-panel="${k}"${k === tab ? "" : " hidden"}>${list.length
        ? list.slice(0, SHOW).map(row).join("") + (more > 0 ? `<div class="more" hidden>${list.slice(SHOW).map(row).join("")}</div><button class="ghost sm showmore" data-more>Show ${more} more</button>` : "")
        : `<p class="sub">No messages on ${T.esc(T.NAME[k] || k)} yet.</p>`}</div>`; }).join("")}</div>`;
};
// One delegated handler per container: tab switching, mark read (single / all for an item).
T.wireBuyers = (root, after) => root.addEventListener("click", e => {
  const tb = e.target.closest("[data-tab]");
  if (tb) { const box = tb.closest(".buyers");
    box.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", b === tb));
    box.querySelectorAll("[data-panel]").forEach(p => p.hidden = p.dataset.panel !== tb.dataset.tab); return; }
  const mb = e.target.closest("[data-more]");
  if (mb) { mb.previousElementSibling.hidden = false; mb.remove(); return; }
  const r = e.target.closest("[data-read]"), all = e.target.closest("[data-readall]");
  let q = r ? T.sb.from("messages").update({unread: false}).eq("id", +r.dataset.read)
        : all ? T.sb.from("messages").update({unread: false}).eq("item_id", all.dataset.readall).eq("unread", true) : null;
  if (!q) return;
  if (all) e.preventDefault();
  // Update in place so open drop-downs and the chosen tab stay as they are.
  const rows = r ? [r.closest(".buyer")] : [...root.querySelectorAll(`.buyers[data-uid="${CSS.escape(all.dataset.readall)}"] .buyer.unread`)];
  q.then(({error}) => {
    if (error) { T.toast("Couldn't mark read: " + error.message); return; }
    rows.forEach(d => { if (!d) return; d.classList.remove("unread"); d.querySelector(".flag.new")?.remove(); d.querySelector("button[data-read]")?.remove(); });
    root.querySelectorAll(".buyers").forEach(b => b.querySelectorAll("[data-tab]").forEach(t => {
      if (!b.querySelector(`[data-panel="${t.dataset.tab}"] .buyer.unread`)) t.querySelector(".dot")?.remove(); }));
    T.badges(); after && after(r ? {id: +r.dataset.read} : {item: all.dataset.readall});
  });
});

// ---------- brand (one setting; ?name=Foo previews a name, ?name=reset clears it) ----------
(() => {
  const q = new URLSearchParams(location.search).get("name");
  if (q === "reset") localStorage.removeItem("brand.preview");
  else if (q) localStorage.setItem("brand.preview", q.slice(0, 40));
})();
T.brand = () => localStorage.getItem("brand.preview") || ((window.TRACKER_CONFIG || {}).brand || {}).name || "Rerack";
T.tagline = () => ((window.TRACKER_CONFIG || {}).brand || {}).tagline || "Give your wardrobe a second rack.";
function applyBrand() {
  const b = T.brand(), page = document.title.trim();
  document.title = page && page !== "-" ? `${page} – ${b}` : b;
  document.querySelectorAll("[data-brand]").forEach(e => { e.textContent = b; });
  document.querySelectorAll("[data-tagline]").forEach(e => { e.textContent = T.tagline(); });
  // The mascot's head is the tab icon (assets/favicon.png) and the phone home-screen icon.
  const link = (rel, href) => (document.querySelector(`link[rel="${rel}"]`) || document.head.appendChild(Object.assign(document.createElement("link"), {rel}))).href = href;
  link("icon", "assets/favicon.png"); link("apple-touch-icon", "assets/apple-touch-icon.png");
}
T.applyBrand = applyBrand;

// ---------- nav ----------
const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  home: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  rail: I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  up: I('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
  ship: I('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
  offer: I('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  msg: I('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
};
const PAGES = [["index.html","Home","home"],["rack.html","Rack","rail"],["upload.html","Upload","up"],["shipping.html","Ship","ship","ship"],["messages.html","Messages","msg","msg"],["offers.html","Offers","offer","offer"]];
function nav() {
  const here = location.pathname.split("/").pop() || "index.html";
  const el = document.createElement("nav"); el.className = "topnav";
  el.innerHTML = `<div class="wrap"><a class="brand" href="index.html"><img class="mark" src="assets/head-cream.png" alt=""><span data-brand>${T.esc(T.brand())}</span></a>
    <div class="links">${PAGES.map(([h, l, ic, b]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ""}>${ICON[ic]}<span>${l}</span>${b ? `<span class="nb" data-nb="${b}" hidden></span>` : ""}</a>`).join("")}</div>
    <div class="side"><span class="claude-status"></span><button class="ghost sm" id="logout">Sign out</button></div></div>`;
  document.body.prepend(el);
  T.$("#logout").addEventListener("click", async () => { await T.sb.auth.signOut(); location.href = "index.html"; });
  badges();
  T.runsReady = loadRuns();
}
// Offers still waiting on the user: unsold item, buyer spoke last, not marked declined/expired/accepted/countered,
// and (if never marked) under a week old. Falls back to the old count until migration 005 has run.
T.offerCount = async () => {
  const base = () => T.sb.from("messages").select("id, items!inner(sold_on)", {count: "exact", head: true}).not("offer", "is", null).eq("last_from", "buyer").is("items.sold_on", null);
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const r = await base().or(`offer_status.eq.active,and(offer_status.is.null,at.gte.${week})`);
  return r.error ? base() : r;
};
async function badges() {
  const set = (k, n) => { const e = document.querySelector(`[data-nb="${k}"]`); if (e) { e.textContent = n; e.hidden = !n; } };
  const [s, m, o] = await Promise.all([
    T.sb.from("shipments").select("id", {count: "exact", head: true}).not("status", "in", "(shipped,picked_up)"),
    // Only unread messages on unsold items count; sold items' threads are archived.
    T.sb.from("messages").select("id, items!inner(sold_on)", {count: "exact", head: true}).eq("unread", true).is("items.sold_on", null),
    // Offers on unsold items where the buyer spoke last.
    T.offerCount()]);
  set("ship", s.count || 0); set("msg", m.count || 0); set("offer", o.count || 0);
}
T.badges = badges;

// ---------- Claude's runs (who-does-what clarity) ----------
// Scheduled posting runs (resale-sync): 8:17, 11:17, 14:17, 17:17, 20:17 local.
const SYNC_TIMES = [[8,17],[11,17],[14,17],[17,17],[20,17]];
T.runs = [];
T.lastRun = kind => T.runs.find(r => !kind || r.kind === kind);
T.syncScheduled = () => !!(window.TRACKER_CONFIG || {}).syncScheduled;  // flip in config.js once resale-sync exists
T.nextSync = () => {
  const now = new Date();
  for (let d = 0; d < 2; d++) for (const [h, m] of SYNC_TIMES) {
    const t = new Date(now); t.setDate(now.getDate() + d); t.setHours(h, m, 0, 0);
    if (t > now) return t;
  }
};
T.time = t => t.toLocaleTimeString("en-AU", {hour: "numeric", minute: "2-digit"}) + (t.toDateString() === new Date().toDateString() ? "" : " tomorrow");
T.claudeNext = () => T.syncScheduled()
  ? `on Claude's next run (≈ ${T.time(T.nextSync())}), or type /list in the Claude desktop app to do it now`
  : `when you type /list in the Claude desktop app (automatic runs aren't set up yet)`;
async function loadRuns() {
  const {data} = await T.sb.from("runs").select("*").order("started_at", {ascending: false}).limit(30);
  T.runs = data || [];
  const el = document.querySelector(".claude-status"); if (!el) return;
  const last = T.lastRun(), h = new Date().getHours();
  if (!last) { el.textContent = "Claude hasn't checked in yet"; return; }
  const hrs = (Date.now() - new Date(last.started_at)) / 36e5;
  el.textContent = `Claude last checked in ${T.ago(last.started_at)}`;
  el.title = last.summary || "";
  el.classList.toggle("stale", hrs > 4 && h >= 9 && h < 22);
  if (el.classList.contains("stale")) el.textContent += " – open the Claude desktop app";
}
T.loadRuns = loadRuns;

// ---------- login ----------
function loginView(msg, into) {
  const box = into || document.body.insertBefore(document.createElement("section"), document.body.firstChild);
  box.innerHTML = `<div class="login"><h2>Sign in</h2>
    <p>Enter your email and we'll send you a sign-in link. Open it on this device.</p>
    <form id="loginForm"><input id="email" type="email" autocomplete="email" required placeholder="you@example.com" aria-label="Email">
    <button class="pri" type="submit" style="width:100%">Email me a sign-in link</button></form><p id="loginNote" role="status"></p></div>`;
  const form = box.querySelector("#loginForm"), note = box.querySelector("#loginNote");
  if (msg) { form.hidden = true; note.textContent = msg; return; }
  form.addEventListener("submit", async e => {
    e.preventDefault(); note.textContent = "Sending…";
    const {error} = await T.sb.auth.signInWithOtp({email: box.querySelector("#email").value.trim(),
      options: {emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, "")}});
    note.textContent = error ? "Couldn't send: " + error.message : "Check your email for the sign-in link.";
  });
}

// Each page calls T.boot(init). init runs once the user is signed in.
// Signed out: the home page (it has #landing) shows the public landing + sign-in; other pages send you there.
T.boot = async init => {
  applyBrand();
  const cfg = window.TRACKER_CONFIG || {}, page = document.querySelector("[data-page]"), landing = document.querySelector("#landing");
  if (!window.supabase || !cfg.url || !cfg.anonKey) { loginView(!window.supabase ? "Couldn't load the Supabase library – check your connection." : "Not connected: fill in config.js.", landing && landing.querySelector("#signin")); if (landing) landing.hidden = false; return; }
  T.sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  let started = false;
  const go = () => { if (started) return; started = true; if (landing) landing.hidden = true; if (page) page.hidden = false; nav(); init(); };
  const {data: {session}} = await T.sb.auth.getSession();
  if (session) go();
  else if (!landing) location.replace("index.html");
  else { landing.hidden = false; loginView(null, landing.querySelector("#signin")); T.sb.auth.onAuthStateChange((ev, s) => { if (s && !started) location.reload(); }); }
};
})();
