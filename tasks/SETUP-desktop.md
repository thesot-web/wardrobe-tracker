# Scheduled tasks to create in the Claude desktop app

These run on the Mac while it's on and the Claude app is open, with Claude in Chrome and the Gmail connector available.
In the desktop app, say: **"Set up my resale scheduled tasks from ~/Desktop/Declutter/tracker/tasks/SETUP-desktop.md"**.

**`resale-sale-check` already exists (paused).** Its instructions file has been rewritten for the new site, so just **un-pause it**. Don't recreate it, and don't use `/loop`.

## 1. resale-sale-check (exists – un-pause only)
- **Schedule:** hourly, 8am–10pm Melbourne time. Use an off-minute, e.g. :07.
- **Permission mode:** Auto. It needs Bash for `tools/sb.py`, plus Gmail read and Chrome read.
- **Prompt:**
  > Working folder ~/Desktop/Declutter/tracker. Follow tasks/sale-check.md exactly. Read memory resale-guardrails first. Never buy labels, enter payment details, take listings down or message buyers.

## 2. resale-sync
- **Schedule:** every 3 hours, 8am–10pm Melbourne time, e.g. 8:17, 11:17, 14:17, 17:17, 20:17.
- **Permission mode:** Auto.
- **Prompt:**
  > Working folder ~/Desktop/Declutter/tracker. Follow tasks/process-queue.md, then tasks/sync-stats.md. Read memory wardrobe-resale-project, resale-guardrails, resale-pricing-decisions and handmade-tag-photo-not-for-listing first. Only post items whose stage is approved. sync-stats is read-only on every platform.

## After creating resale-sync
Set `syncScheduled: true` in tracker/config.js and push, so the site shows the next run time.

## On demand
In any session, say "process the queue", "sync stats" or "check for sales" to run the same instructions immediately. Chrome steps need the desktop app.
