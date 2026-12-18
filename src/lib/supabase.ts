"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** true when the app is wired to Supabase; otherwise it runs in local preview mode on data/seed.json */
export const hasSupabase = Boolean(url && key);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!hasSupabase) throw new Error("Supabase is not configured");
  if (!client) client = createBrowserClient(url!, key!);
  return client;
}
