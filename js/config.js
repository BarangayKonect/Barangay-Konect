// Supabase > Project Settings > API Keys: paste your publishable (or legacy anon) key below.
// Never paste the "secret" or "service_role" key here.
const SUPABASE_URL = "https://ohssfjuddbebtietcyyx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Qks23cvA7J54ckzN3nsEDQ_F3iwxgca";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);