import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase = url && publishableKey ? createClient(url, publishableKey) : null;

export function getSupabaseDashboardUrl(projectUrl: string): string {
  const projectRef = new URL(projectUrl).hostname.match(/^([a-z0-9-]+)\.supabase\.co$/)?.[1];
  return projectRef
    ? `https://supabase.com/dashboard/project/${projectRef}`
    : "https://supabase.com/dashboard";
}

export const supabaseDashboardUrl = url ? getSupabaseDashboardUrl(url) : null;
