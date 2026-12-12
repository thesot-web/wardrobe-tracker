// Upload page: garment photos + tag photo + note -> new item with stage 'uploaded'.
(() => {
const {$, esc, toast} = T;
let garments = [], tag = null, count = 0;

const thumb = (f, i, kind) => `<div class="th"><img src="${esc(URL.createObjectURL(f))}" alt="">
  <div class="row">${kind === "g" && i > 0 ? `<button type="button" data-first="${i}">Make cover</button>` : kind === "g" ? `<span class="cov">Cover</span>` : ""}
  <button type="button" data-rm="${kind}${i}" aria-label="Remove">✕</button></div></div>`;
function render() {
  $("#gThumbs").innerHTML = garments.map((f, i) => thumb(f, i, "g")).join("");
  $("#tThumb").innerHTML = tag ? thumb(tag, 0, "t") : "";
  $("#go").textContent = garments.length ? `Upload item (${garments.length} photo${garments.length > 1 ? "s" : ""}${tag ? " + tag" : ""})` : "Upload item";
}
// iPhone Safari hands over JPEGs; a raw .HEIC (e.g. dragged in on a Mac) may not preview in Chrome.
const heicWarn = fs => { if (fs.some(f => /heic|heif/i.test(f.type || f.name)))
  toast("HEIC photos may not preview here, but they'll still upload. Uploading from your iPhone avoids this."); };

function wire() {
  $("#gFiles").addEventListener("change", e => { const fs = [...e.target.files]; heicWarn(fs); garments.push(...fs); e.target.value = ""; render(); });
  $("#tFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) { heicWarn([f]); tag = f; } e.target.value = ""; render(); });
  $("#up").addEventListener("click", e => {
    const t = e.target;
    if (t.dataset.first) { const i = +t.dataset.first; garments.unshift(...garments.splice(i, 1)); render(); }
    else if (t.dataset.rm) { const k = t.dataset.rm; if (k[0] === "t") tag = null; else garments.splice(+k.slice(1), 1); render(); }
  });
  $("#up").addEventListener("submit", async e => {
    e.preventDefault();
    if (!garments.length) { toast("Add at least one garment photo"); return; }
    if (!tag && !confirm("No tag photo – Claude will have to guess the price and size. Upload anyway?")) return;
    const go = $("#go"), status = $("#status"); go.disabled = true;
    try {
      const {data: last} = await T.sb.from("items").select("n").not("n", "is", null).order("n", {ascending: false}).limit(1);
      const n = ((last && last[0] && last[0].n) || 0) + 1;
      const id = "up-" + Date.now().toString(36);
      const photos = [];
      for (const [i, f] of garments.entries()) {
        status.textContent = `Uploading photo ${i + 1} of ${garments.length}…`;
        photos.push(await T.upload(`${id}/${String(i + 1).padStart(2, "0")}-${Date.now()}.jpg`, f));
      }
      let tag_photo = null;
      if (tag) { status.textContent = "Uploading tag photo…"; tag_photo = await T.upload(`${id}/tag-${Date.now()}.jpg`, tag); }
      status.textContent = "Saving…";
      const auto = $("#auto").checked, note = $("#note").value.trim();
      const {error} = await T.sb.from("items").insert({id, n, stage: "uploaded", auto_post: auto, user_note: note, photos, tag_photo, cover: 0});
      if (error) throw error;
      count++;
      $("#doneText").textContent = `Item #${n} is with Claude. ` + (auto ? "It'll be posted to all 4 apps on Claude's next run – no need to approve." :
        "You'll get a notification when the draft is ready to review on the rack.") + (count > 1 ? ` (${count} uploaded this session.)` : "");
      $("#up").hidden = true; $("#done").hidden = false; status.textContent = "";
      garments = []; tag = null; $("#note").value = ""; render();
    } catch (err) {
      status.textContent = "Upload failed: " + (err.message || err) + ". Nothing was saved as an item – try again.";
    } finally { go.disabled = false; }
  });
  $("#another").addEventListener("click", () => { $("#done").hidden = true; $("#up").hidden = false; window.scrollTo(0, 0); });
}
T.boot(() => { wire(); render(); });
})();
