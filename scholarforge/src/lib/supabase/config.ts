export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** True when Supabase credentials are present. Otherwise ScholarForge runs in local workspace mode. */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Google sign-in must also be enabled in the Supabase dashboard; this flag only controls the button. */
export const isGoogleAuthEnabled = isSupabaseConfigured && process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true";
