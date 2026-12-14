#!/usr/bin/env python3
"""Claude's helper for the Wardrobe tracker database (Supabase). Standard library only.

Reads SUPABASE_URL and SUPABASE_SERVICE_KEY from ../.env (never commit that file).

Commands:
  sb.py check                                  connection + table counts
  sb.py list                                   one line per item
  sb.py get <item-id>                          full item JSON with listings
  sb.py takedowns                              listings to take down (status take_down) after a sale
  sb.py upsert-item <file.json | ->            create/update an item (see ITEM FORMAT)
  sb.py set-listing <item-id> <platform> <status> [url] [price]
  sb.py mark-sold <item-id> <platform> <price> [YYYY-MM-DD]
  sb.py set-stats <item-id> <platform> [views=N] [likes=N] [offers=N]
  sb.py add-message <item-id> <platform> <buyer> <thread-url> <snippet> [ISO-time] [new|read]
        [--offer 35] [--offer-status active|countered|declined|expired|accepted] [--from buyer|me] [--history '[{"from":"buyer","text":"..","at":"ISO"}, ...]']
        (no --offer-status: worked out from --history, see offer_status())
  sb.py offer-status-backfill                  (re)derive offer_status for every offer from its stored history
  sb.py add-shipment <item-id> <platform> <buyer-name> <address> [label-url] [ship-by]
  sb.py add-shipment <item-id> fb <buyer-name> --pickup "<when/where>"   pickup order
  sb.py run-start <process-queue|sync-stats|sale-check>   prints run id (call at start)
  sb.py run-end <run-id> "<one-line summary>"             call at the end
  sb.py last-run <kind> [text]                 latest finished run (whose summary contains text); "today …" if today
  sb.py delete-item <item-id>
  sb.py queue                                  items uploaded (to draft) or approved (to post)
  sb.py fetch-photos <item-id> <dir>           download photos (+ TAG-not-for-listing.jpg)
  sb.py make-thumbs                            create missing 400px thumbs (thumbs/<path>) for the site
  sb.py drop-tag <item-id>                     delete the tag photo after reading it
  sb.py set-stage <item-id> <stage> [note]     uploaded|draft|approved|posting|listed|discarded
  sb.py shipments                              open shipments
  sb.py ship-update <shipment-id> key=val ...  e.g. label_url=… status=label_ready
  sb.py attach-label <shipment-id> <file.pdf|.png|.jpg> [--tracking X] [--ship-by YYYY-MM-DD|DD/MM/YYYY]
        stores the label at photos/labels/<id>.pdf (+ a trimmed page-1 labels/<id>.png for the
        Ship page's full-screen view) and sets status label_ready (unless already printed/shipped)
  sb.py has-label <shipment-id>                prints the label files already attached (or "none")

ITEM FORMAT (JSON) – same field names as the old claude.ai tracker:
  {"id","n","brand","cat","size","cond","colour","material","meas","title","desc","tags",
   "price","floor","priceNote","notes","cover",
   "photos": ["/abs/path/01.jpg", ...]  <- local files are uploaded; strings that are
                                           already storage paths ("<id>/..") are kept,
   "plat": {"depop": {"s": "live", "url": "..."}, ...}}
  Old status words are accepted (todo, remove, ended) and converted.
"""
import hashlib, json, os, re, subprocess, sys, tempfile, urllib.error, urllib.parse, urllib.request
from datetime import date, datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ENV = os.path.join(HERE, "..", ".env")
PLATFORMS = ("depop", "vinted", "fb", "ebay")
STATUS_MAP = {"todo": "not_listed", "remove": "take_down", "ended": "removed"}
STATUSES = ("not_listed", "draft", "live", "sold", "take_down", "removed")
# input field -> column
COLS = {k: k for k in ("n", "brand", "cat", "size", "cond", "colour", "material", "meas",
                       "title", "tags", "price", "floor", "notes", "cover", "description", "price_note",
                       "stage", "auto_post", "user_note", "claude_note")}
COLS.update({"desc": "description", "priceNote": "price_note"})


def _env():
    cfg = {}
    if os.path.exists(ENV):
        for line in open(ENV):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                cfg[k.strip()] = v.strip().strip('"').strip("'")
    cfg.update({k: v for k, v in os.environ.items() if k.startswith("SUPABASE_")})
    if not cfg.get("SUPABASE_URL") or not cfg.get("SUPABASE_SERVICE_KEY"):
        sys.exit("Missing SUPABASE_URL / SUPABASE_SERVICE_KEY in tracker/.env")
    return cfg["SUPABASE_URL"].rstrip("/"), cfg["SUPABASE_SERVICE_KEY"]


URL, KEY = None, None


def req(method, path, body=None, headers=None, raw=None, ctype="application/json", binary=False):
    global URL, KEY
    if URL is None:
        URL, KEY = _env()
    h = {"apikey": KEY}
    if KEY.startswith("eyJ"):  # legacy service_role JWT; new sb_secret_ keys go in apikey only
        h["Authorization"] = "Bearer " + KEY
    data = None
    if raw is not None:
        data, h["Content-Type"] = raw, ctype
    elif body is not None:
        data, h["Content-Type"] = json.dumps(body).encode(), "application/json"
    h.update(headers or {})
    r = urllib.request.Request(URL + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=60) as resp:
            blob = resp.read()
            if binary:
                return blob
            txt = blob.decode()
            return json.loads(txt) if txt.strip() else None
    except urllib.error.HTTPError as e:
        sys.exit("%s %s -> %s %s" % (method, path, e.code, e.read().decode()[:500]))


def rest(method, table, query="", body=None, prefer=None):
    hdr = {"Prefer": prefer} if prefer else {}
    return req(method, "/rest/v1/%s%s" % (table, query), body, hdr)


def q(v):
    return urllib.parse.quote(str(v), safe="")


def num(v):
    try:
        return float(str(v).replace("$", "").strip()) if str(v).strip() else None
    except ValueError:
        return None


def upload_photo(item_id, path, idx, prefix=""):
    blob = open(path, "rb").read()
    key = "%s/%s%02d-%s.jpg" % (item_id, prefix, idx + 1, hashlib.sha256(blob).hexdigest()[:10])
    req("POST", "/storage/v1/object/photos/" + key, raw=blob, ctype="image/jpeg",
        headers={"x-upsert": "true"})
    upload_thumb(key, blob)
    return key


def upload_thumb(key, blob):
    """400px JPEG at thumbs/<key> for the site's cards (Supabase free plan has no image resizing)."""
    with tempfile.TemporaryDirectory() as d:
        src, out = os.path.join(d, "in"), os.path.join(d, "out.jpg")
        open(src, "wb").write(blob)
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "70", "-Z", "400", src, "--out", out],
                       check=True, capture_output=True)
        req("POST", "/storage/v1/object/photos/thumbs/" + key, raw=open(out, "rb").read(), ctype="image/jpeg",
            headers={"x-upsert": "true"})


def upsert_item(it):
    iid = it["id"]
    photos = []
    for i, p in enumerate(it.get("photos") or []):
        photos.append(upload_photo(iid, p, i) if os.path.isfile(p) else p)
    # Only fields present in the input are written, so partial updates are safe.
    row = {"id": iid, "updated_at": datetime.now(timezone.utc).isoformat()}
    for src, col in COLS.items():
        if src in it:
            v = it[src]
            row[col] = num(v) if col in ("price", "floor") else int(v or 0) if col == "cover" else v
    if "photos" in it:
        row["photos"] = photos
    if "tag_photo" in it:  # handmade price/size tag: Claude-only, never listed
        tp = it["tag_photo"]
        row["tag_photo"] = upload_photo(iid, tp, 0, "tag-") if tp and os.path.isfile(tp) else tp
    rest("POST", "items", "?on_conflict=id", [row], "resolution=merge-duplicates,return=minimal")
    for p, v in (it.get("plat") or {}).items():
        set_listing(iid, p, v.get("s", "not_listed"), v.get("url"), v.get("price"))
    return iid


def set_listing(iid, platform, status, url=None, price=None):
    if platform not in PLATFORMS:
        sys.exit("platform must be one of %s" % (PLATFORMS,))
    status = STATUS_MAP.get(status, status)
    if status not in STATUSES:
        sys.exit("status must be one of %s" % (STATUSES,))
    row = {"item_id": iid, "platform": platform, "status": status}
    if url is not None:
        row["url"] = url
    if price not in (None, ""):
        row["price"] = num(price)
    rest("POST", "listings", "?on_conflict=item_id,platform", [row],
         "resolution=merge-duplicates,return=minimal")


def mark_sold(iid, platform, price, day=None):
    rest("PATCH", "items", "?id=eq." + q(iid),
         {"sold_on": platform, "sold_price": num(price), "sold_date": day or date.today().isoformat()})
    for l in rest("GET", "listings", "?item_id=eq." + q(iid)) or []:
        if l["platform"] == platform:
            set_listing(iid, platform, "sold")
        elif l["status"] in ("live", "draft"):
            set_listing(iid, l["platform"], "take_down")


def offer_status(history, snippet="", last_from=None):
    """An offer's state from the thread, newest line first (sync writes the app's events with fixed wording):
    "Offered A$X" (buyer) -> active; "Declined, countered at A$X" -> countered; "Declined the A$X offer" -> declined;
    "Accepted the A$X offer" -> accepted; "Offer expired" -> expired; a reply of mine with an amount
    ("I'll do 30", Marketplace) -> countered. None when it can't tell."""
    lines = [x for x in (history or []) if (x.get("text") or "").strip()]
    if not lines and snippet:
        lines = [{"from": last_from or "buyer", "text": snippet}]
    for x in reversed(lines):
        t = x["text"].strip()
        if re.search(r"\bexpired\b", t, re.I): return "expired"
        if x.get("from") == "me":
            if re.match(r"declined,? (and )?counter", t, re.I) or re.match(r"counter", t, re.I): return "countered"
            if re.match(r"declined", t, re.I): return "declined"
            if re.match(r"accepted", t, re.I): return "accepted"
            return "countered" if re.search(r"\$?\b\d{1,4}(\.\d\d)?\b", t) else None
        if re.match(r"offer(ed)?\b", t, re.I): return "active"
    return None

def split_flags(a, names):
    """Pull '--flag value' pairs out of argv; returns (positional, {flag: value})."""
    pos, opt, i = [], {}, 0
    while i < len(a):
        if a[i] in names and i + 1 < len(a):
            opt[a[i]] = a[i + 1]; i += 2
        else:
            pos.append(a[i]); i += 1
    return pos, opt


def main(a):
    if not a:
        print(__doc__); return
    c = a[0]
    if c == "check":
        for t in ("items", "listings", "messages", "shipments"):
            print(t, len(rest("GET", t, "?select=*") or []))
    elif c == "list":
        rows = rest("GET", "items", "?select=id,n,title,price,sold_on,listings(platform,status)&order=n")
        for r in rows:
            st = " ".join("%s:%s" % (l["platform"], l["status"]) for l in r["listings"])
            print("#%s %-34s $%s %s%s" % (r["n"], r["id"], r["price"], st,
                                          "  SOLD on " + r["sold_on"] if r["sold_on"] else ""))
    elif c == "takedowns":
        # Listings flagged take_down (other apps after a sale): the work for the sale-check run.
        rows = rest("GET", "listings", "?select=item_id,platform,url,items(n,title,sold_on)&status=eq.take_down&order=item_id")
        if not rows: print("none")
        for r in rows:
            it = r.get("items") or {}
            print("#%s %s %s %s  (sold on %s)" % (it.get("n"), r["item_id"], r["platform"], r.get("url") or "(no url)", it.get("sold_on") or "?"))
    elif c == "get":
        print(json.dumps(rest("GET", "items", "?select=*,listings(*),messages(*),shipments(*)&id=eq." + q(a[1])),
                         indent=1, ensure_ascii=False))
    elif c == "upsert-item":
        src = sys.stdin if a[1] == "-" else open(a[1])
        print("saved", upsert_item(json.load(src)))
    elif c == "set-listing":
        set_listing(a[1], a[2], a[3], a[4] if len(a) > 4 else None, a[5] if len(a) > 5 else None); print("ok")
    elif c == "mark-sold":
        mark_sold(a[1], a[2], a[3], a[4] if len(a) > 4 else None); print("ok")
    elif c == "set-stats":
        row = {"item_id": a[1], "platform": a[2], "checked_at": datetime.now(timezone.utc).isoformat()}
        for kv in a[3:]:
            k, v = kv.split("="); row[k] = int(v)
        rest("POST", "listings", "?on_conflict=item_id,platform", [row], "resolution=merge-duplicates,return=minimal"); print("ok")
    elif c == "add-message":
        a, opt = split_flags(a, ("--offer", "--offer-status", "--from", "--history"))
        row = {"item_id": a[1], "platform": a[2], "buyer": a[3], "thread_url": a[4], "snippet": a[5],
               "at": a[6] if len(a) > 6 and a[6] else datetime.now(timezone.utc).isoformat()}
        if len(a) > 7:  # "new" or "read"
            row["unread"] = a[7] == "new"
        if "--offer" in opt: row["offer"] = num(opt["--offer"])
        if "--from" in opt: row["last_from"] = opt["--from"]
        if "--offer-status" in opt:  # explicit override (needs migration 005)
            assert opt["--offer-status"] in ("active", "countered", "declined", "expired", "accepted"), "bad --offer-status"
            row["offer_status"] = opt["--offer-status"]
        elif "offer" in row:
            row["offer_status"] = offer_status(row.get("history"), row["snippet"], row.get("last_from"))
        if "offer_status" in row: row["offer_status_at"] = datetime.now(timezone.utc).isoformat()
        if "--history" in opt:
            h = json.loads(opt["--history"])[-6:]
            row["history"] = [{"from": x.get("from"), "text": str(x.get("text", ""))[:200], "at": x.get("at")} for x in h]
        rest("POST", "messages", "?on_conflict=platform,thread_url", [row], "resolution=merge-duplicates,return=minimal"); print("ok")
    elif c == "offer-status-backfill":
        rows = rest("GET", "messages", "?select=id,history,snippet,last_from,offer_status&offer=not.is.null")
        now = datetime.now(timezone.utc).isoformat()
        for m in rows:
            st = offer_status(m.get("history"), m.get("snippet") or "", m.get("last_from"))
            if st and st != m.get("offer_status"):
                rest("PATCH", "messages", f"?id=eq.{m['id']}", {"offer_status": st, "offer_status_at": now}, "return=minimal")
            print(m["id"], m.get("offer_status"), "->", st or "(unknown, left as is)")
    elif c == "add-shipment":
        if "--pickup" in a:  # add-shipment <id> fb "<buyer>" --pickup "<when/where note>"
            i = a.index("--pickup")
            row = {"item_id": a[1], "platform": a[2], "buyer_name": a[3], "kind": "pickup",
                   "status": "awaiting_pickup", "pickup_note": a[i + 1] if len(a) > i + 1 else None}
        else:
            row = {"item_id": a[1], "platform": a[2], "buyer_name": a[3], "address": a[4] if len(a) > 4 else None}
            if len(a) > 5 and a[5]: row.update(label_url=a[5], status="label_ready")
            if len(a) > 6 and a[6]: row["ship_by"] = a[6]
        r = rest("POST", "shipments", "", [row], "return=representation"); print("ok shipment", r[0]["id"])
    elif c == "run-start":
        r = rest("POST", "runs", "", [{"kind": a[1]}], "return=representation"); print(r[0]["id"])
    elif c == "run-end":
        rest("PATCH", "runs", "?id=eq." + q(a[1]), {"finished_at": datetime.now(timezone.utc).isoformat(),
                                                   "summary": a[2] if len(a) > 2 else ""}); print("ok")
    elif c == "last-run":
        # Latest finished run of a kind (optionally whose summary contains some text), in local time.
        qs = "?select=started_at,summary&kind=eq.%s&finished_at=not.is.null&order=started_at.desc&limit=1" % q(a[1])
        if len(a) > 2: qs += "&summary=ilike.*%s*" % q(a[2])
        r = rest("GET", "runs", qs)
        if not r: print("none"); return
        t = datetime.fromisoformat(re.sub(r"\.\d+", "", r[0]["started_at"]).replace("Z", "+00:00")).astimezone()
        print(("today " if t.date() == datetime.now().astimezone().date() else "") + t.strftime("%Y-%m-%d %H:%M"), "|", r[0]["summary"] or "")
    elif c == "queue":
        rows = rest("GET", "items", "?select=id,n,stage,auto_post,user_note,claude_note,photos,tag_photo,title"
                    "&stage=in.(uploaded,approved)&order=n")
        print(json.dumps(rows, indent=1, ensure_ascii=False) if rows else "queue empty")
    elif c == "fetch-photos":
        it = rest("GET", "items", "?select=photos,tag_photo&id=eq." + q(a[1]))[0]
        os.makedirs(a[2], exist_ok=True)
        for i, p in enumerate(it["photos"] or []):
            out = os.path.join(a[2], "%02d.jpg" % (i + 1))
            open(out, "wb").write(req("GET", "/storage/v1/object/photos/" + p, binary=True)); print(out)
        if it["tag_photo"]:
            out = os.path.join(a[2], "TAG-not-for-listing.jpg")
            open(out, "wb").write(req("GET", "/storage/v1/object/photos/" + it["tag_photo"], binary=True)); print(out)
    elif c == "make-thumbs":
        # Backfill thumbs/<path> for every item photo that doesn't have one yet (safe to re-run).
        have = set()
        for folder in {p.split("/")[0] for it in rest("GET", "items", "?select=photos") for p in (it["photos"] or [])}:
            for o in req("POST", "/storage/v1/object/list/photos", {"prefix": "thumbs/" + folder, "limit": 1000}) or []:
                have.add(folder + "/" + o["name"])
        made = 0
        for it in rest("GET", "items", "?select=photos"):
            for p in it["photos"] or []:
                if p in have: continue
                upload_thumb(p, req("GET", "/storage/v1/object/photos/" + p, binary=True)); made += 1
        print("thumbs created:", made)
    elif c == "drop-tag":
        it = rest("GET", "items", "?select=tag_photo&id=eq." + q(a[1]))[0]
        if it["tag_photo"]:
            req("DELETE", "/storage/v1/object/photos/" + it["tag_photo"])
        rest("PATCH", "items", "?id=eq." + q(a[1]), {"tag_photo": None}); print("tag photo deleted")
    elif c == "set-stage":
        row = {"stage": a[2]}
        if len(a) > 3: row["claude_note"] = a[3]
        rest("PATCH", "items", "?id=eq." + q(a[1]), row); print("ok")
    elif c == "shipments":
        rows = rest("GET", "shipments", "?select=*,items(n,title)&status=not.in.(shipped,picked_up)&order=created_at")
        print(json.dumps(rows, indent=1, ensure_ascii=False) if rows else "no open shipments")
    elif c == "ship-update":
        row = {}
        for kv in a[2:]:
            k, v = kv.split("=", 1); row[k] = v
        rest("PATCH", "shipments", "?id=eq." + q(a[1]), row); print("ok")
    elif c == "attach-label":
        sid, src = a[1], a[2]
        opt = {a[i]: a[i + 1] for i in range(3, len(a) - 1) if a[i].startswith("--")}
        ext = os.path.splitext(src)[1].lower()
        def put(key, path, ctype):
            req("POST", "/storage/v1/object/photos/labels/" + key, raw=open(path, "rb").read(), ctype=ctype,
                headers={"x-upsert": "true"})
        if ext == ".pdf":
            put(sid + ".pdf", src, "application/pdf")
            png = os.path.join(tempfile.mkdtemp(), sid + ".png")
            subprocess.run(["swift", os.path.join(HERE, "pdf_label.swift"), src, png], check=True,
                           stdout=subprocess.DEVNULL)
            put(sid + ".png", png, "image/png")
        elif ext in (".png", ".jpg", ".jpeg"):
            put(sid + ".png", src, "image/png" if ext == ".png" else "image/jpeg")
        else:
            sys.exit("label must be a .pdf, .png or .jpg")
        cur = rest("GET", "shipments", "?select=status&id=eq." + q(sid))
        if not cur: sys.exit("no shipment " + sid)
        row = {}
        if cur[0]["status"] in ("needs_label", "label_ready"): row["status"] = "label_ready"
        if opt.get("--tracking"): row["tracking"] = opt["--tracking"]
        if opt.get("--ship-by"):
            d = opt["--ship-by"]
            m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})", d)
            row["ship_by"] = "%s-%02d-%02d" % (m[3], int(m[2]), int(m[1])) if m else d
        if row: rest("PATCH", "shipments", "?id=eq." + q(sid), row)
        print("ok label attached to shipment", sid, row)
    elif c == "has-label":
        names = [o["name"] for o in req("POST", "/storage/v1/object/list/photos", {"prefix": "labels/", "limit": 1000}) or []
                 if o["name"].split(".")[0] == a[1]]
        print(" ".join(names) or "none")
    elif c == "delete-item":
        rest("DELETE", "items", "?id=eq." + q(a[1])); print("deleted")
    else:
        sys.exit("unknown command; run without args for help")


if __name__ == "__main__":
    main(sys.argv[1:])
