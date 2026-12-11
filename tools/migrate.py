#!/usr/bin/env python3
"""One-off: load export/items.json (from the old claude.ai tracker) into Supabase.
Photo asset ids are matched to local files in export/photos by sha256 (export/assets.json)."""
import glob, hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sb  # noqa: E402

EXP = os.path.join(HERE, "..", "export")
items = json.load(open(os.path.join(EXP, "items.json")))
amap = json.load(open(os.path.join(EXP, "assets.json")))
local = {hashlib.sha256(open(f, "rb").read()).hexdigest(): f
         for f in glob.glob(os.path.join(EXP, "photos", "*", "*.jpg"))}

for it in items:
    files = [local[amap[a]] for a in it["photos"]]  # KeyError = missing photo: stop loudly
    it = dict(it, photos=files)
    sb.upsert_item(it)
    print("migrated #%s %s (%d photos)" % (it["n"], it["id"], len(files)))
