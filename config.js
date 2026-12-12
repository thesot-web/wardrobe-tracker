// Public settings for the site. The anon/publishable key is safe to publish:
// Row Level Security in supabase/schema.sql keeps the data private.
// NEVER put the service-role / secret key here – that one lives only in .env.
window.TRACKER_CONFIG = {
  url: "https://rvrgdvngawyyidgsnutk.supabase.co",      // e.g. https://abcd1234.supabase.co
  anonKey: "sb_publishable_oC28YOMQU53vAJlBuuYPPg_22yxv60G",
  // The platform's name. Preview others by adding ?name=Something to the address (?name=reset to undo).
  brand: {name: "Resale HQ", tagline: "List once. Sell everywhere. Keep track of it all."},
  syncScheduled: true    // set true once the 3-hourly resale-sync task exists in the Claude desktop app   // Project Settings → API Keys → publishable (or "anon public") key
};
