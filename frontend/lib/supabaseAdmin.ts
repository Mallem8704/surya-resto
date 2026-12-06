import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";

const SUPABASE_KEY =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

let cachedClient: SupabaseClient | null = null;
let lastFailureAt = 0;
const FAILURE_COOLDOWN_MS = 15000; // Retry Supabase after 15s if a network error occurred

export function isSupabaseConfigured(): boolean {
    return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function getSupabaseAdmin(): SupabaseClient | null {
    if (!isSupabaseConfigured()) return null;
    if (lastFailureAt && Date.now() - lastFailureAt < FAILURE_COOLDOWN_MS) {
        return null;
    }
    if (!cachedClient) {
        cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
            },
        });
    }
    return cachedClient;
}

export function markSupabaseFailure(err?: any) {
    lastFailureAt = Date.now();
    console.warn("[SupabaseAdmin] Network/DB fallback triggered:", err?.message || err);
}

export function clearSupabaseFailure() {
    lastFailureAt = 0;
}
