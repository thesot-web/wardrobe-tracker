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

// Signed photo URLs (private bucket), cached for the page's life.
T.sign = async paths => {
  const need = [...new Set(paths)].filter(p => p && !T.urls[p]);
  if (!need.length) return;
  const {data} = await T.sb.storage.from("photos").createSignedUrls(need, 3600);
  (data || []).forEach(d => { if (d.signedUrl) T.urls[d.path] = d.signedUrl; });
};
// Resize to max 1600px JPEG before upload (also turns iPhone HEIC into JPEG where the browser can read it).
T.shrink = async file => {
  try { const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, "image/jpeg", .86));
  } catch (e) { return file; }
};
T.upload = async (path, file) => {
  const {error} = await T.sb.storage.from("photos").upload(path, await T.shrink(file), {contentType: "image/jpeg", upsert: true});
  if (error) throw error;
  return path;
};

// ---------- nav ----------
const PAGES = [["index.html","Rail"],["upload.html","+ Upload"],["shipping.html","Ship & pickups","ship"],["messages.html","Messages","msg"]];
function nav() {
  const here = location.pathname.split("/").pop() || "index.html";
  const el = document.createElement("nav"); el.className = "topnav";
  el.innerHTML = `<div class="wrap"><a class="brand" href="index.html">Wardrobe clear-out</a><div class="links">${
    PAGES.map(([h, l, b]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ""}>${l}${b ? `<span class="nb" data-nb="${b}" hidden></span>` : ""}</a>`).join("")
  }<button class="ghost sm" id="logout">Sign out</button></div><div class="claude-status"></div></div>`;
  document.body.prepend(el);
  T.$("#logout").addEventListener("click", async () => { await T.sb.auth.signOut(); location.href = "index.html"; });
  badges();
  T.runsReady = loadRuns();
}
async function badges() {
  const set = (k, n) => { const e = document.querySelector(`[data-nb="${k}"]`); if (e) { e.textContent = n; e.hidden = !n; } };
  const [s, m] = await Promise.all([
    T.sb.from("shipments").select("id", {count: "exact", head: true}).not("status", "in", "(shipped,picked_up)"),
    T.sb.from("messages").select("id", {count: "exact", head: true}).eq("unread", true)]);
  set("ship", s.count || 0); set("msg", m.count || 0);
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
  ? `on Claude's next run (≈ ${T.time(T.nextSync())}), or say “process the queue” in the Claude desktop app to do it now`
  : `when you say “process the queue” in the Claude desktop app (automatic runs aren't set up yet)`;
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
function loginView(msg) {
  const box = document.createElement("section");
  box.innerHTML = `<div class="login"><h2>Wardrobe clear-out</h2>
    <p>Sign in with your email. We'll send you a link – tap it on this device.</p>
    <form id="loginForm"><input id="email" type="email" autocomplete="email" required placeholder="you@example.com" aria-label="Email">
    <button class="pri" type="submit" style="width:100%">Email me a sign-in link</button></form><p id="loginNote" role="status"></p></div>`;
  document.body.prepend(box);
  const form = box.querySelector("#loginForm"), note = box.querySelector("#loginNote");
  if (msg) { form.hidden = true; note.textContent = msg; return; }
  form.addEventListener("submit", async e => {
    e.preventDefault(); note.textContent = "Sending…";
    const {error} = await T.sb.auth.signInWithOtp({email: box.querySelector("#email").value.trim(),
      options: {emailRedirectTo: location.origin + location.pathname}});
    note.textContent = error ? "Couldn't send: " + error.message : "Check your email for the sign-in link.";
  });
}

// Each page calls T.boot(init). init runs once the user is signed in.
T.boot = async init => {
  const cfg = window.TRACKER_CONFIG || {}, page = document.querySelector("[data-page]");
  if (!window.supabase || !cfg.url || !cfg.anonKey) { loginView(!window.supabase ? "Couldn't load the Supabase library – check your connection." : "Not connected: fill in config.js."); return; }
  T.sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  let started = false;
  const go = () => { if (started) return; started = true; if (page) page.hidden = false; nav(); init(); };
  const {data: {session}} = await T.sb.auth.getSession();
  if (session) go();
  else { loginView(); T.sb.auth.onAuthStateChange((ev, s) => { if (s && !started) location.reload(); }); }
};
})();
