# Wardrobe clear-out tracker

A static site (GitHub Pages) on a Supabase database. It tracks every garment being sold on Depop, Vinted, Facebook Marketplace and eBay.

- `index.html`, `app.js`, `styles.css`, `config.js`: the site. There is no build step.
- `supabase/schema.sql`: the tables, row-level security (only emails listed in `allowed_users` can see anything) and the private `photos` bucket.
- `tools/sb.py`: command-line helper Claude uses to read and write items. Run it with no arguments for help.
- `tools/migrate.py`: one-off import from the old claude.ai tracker (`export/`, not committed).
- `.env`: Supabase URL and **secret** key, for the scripts only. It is never committed.

## One-time setup

1. **Supabase** (supabase.com, free):
   1. Create a project. Region: Sydney.
   2. In the SQL Editor, paste all of `supabase/schema.sql` and press Run.
   3. Run this in the SQL Editor, with your own email:
      `insert into allowed_users(email) values ('your@email');`
   4. Go to Project Settings → API Keys and copy three things:
      - the Project URL and the **publishable** key, into `config.js`
      - the **secret** key, into `.env` (copy it from `.env.example`). Paste it yourself and never share it.
2. **GitHub** (github.com, free):
   1. Create a repo named `wardrobe-tracker`, then push this folder to it.
   2. In the repo, go to Settings → Pages → Deploy from branch → `main` / root.
3. **Login redirect:** in Supabase, go to Authentication → URL Configuration. Set the Site URL to the Pages address (e.g. `https://<user>.github.io/wardrobe-tracker/`) and add it to Redirect URLs.
4. Open the Pages address and enter your email. Tap the link in the email on each device you use.
5. Optional: once you're signed in, turn off sign-ups (Authentication → Sign In / Providers → "Allow new users to sign up" off). Strangers can't see data anyway, but this keeps the user list clean.

## Claude's commands

```
python3 tools/sb.py check
python3 tools/sb.py list
python3 tools/sb.py upsert-item item.json      # photos as local file paths are uploaded
python3 tools/sb.py set-listing <id> vinted live https://www.vinted.com.au/items/…
python3 tools/sb.py mark-sold <id> ebay 45
python3 tools/sb.py set-stats <id> depop views=40 likes=6
python3 tools/sb.py add-message <id> vinted <buyer> <thread-url> "snippet"
```

## Running jobs cheaply

One job = one new chat. Type the command, and Claude reads its brief from `tasks/`:

| Command | What it does | Brief |
|---|---|---|
| `/list` | draft uploaded items, post approved ones | `tasks/process-queue.md` + `tasks/platforms/*.md` |
| `/sold` | check Gmail for sales, record them | `tasks/sale-check.md` |
| `/takedown` | take items you marked sold on the site down on the other apps (no Gmail) | `tasks/takedown.md` + `tasks/platforms/takedown.md` |
| `/sync` | refresh stats and buyer messages (read-only) | `tasks/sync-stats.md` |

The commands live in `~/.claude/commands/`. Posting recipes per app are in `tasks/platforms/`. Update them when a form changes.
