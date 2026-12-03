import { createClient } from "@supabase/supabase-js";

// These are public client-side values. Database access must be protected by RLS.
const supabaseUrl = "https://adfqdduzlopdkzvqxyty.supabase.co";
const supabasePublishableKey = "sb_publishable_x6LvaIfjE-jc01ByMjopxg_n0ppZ1Ls";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
