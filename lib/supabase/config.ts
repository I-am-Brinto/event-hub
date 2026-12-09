const PLACEHOLDER_URL_FRAGMENTS = [
  "your-project-ref",
  "your-supabase",
  "example.com",
  "localhost:54321-placeholder",
];

const PLACEHOLDER_KEY_FRAGMENTS = [
  "your-supabase-anon-key",
  "your-supabase-service-role-key",
  "your-anon-key",
  "your-service-role-key",
  "placeholder",
];

function isValidUrlValue(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_URL_FRAGMENTS.some((fragment) => lower.includes(fragment))) {
    return false;
  }
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}

function isValidKeyValue(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length < 20) return false;
  const lower = trimmed.toLowerCase();
  return !PLACEHOLDER_KEY_FRAGMENTS.some((fragment) => lower.includes(fragment));
}

/**
 * Returns true when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
 * are both set to non-placeholder values.
 */
export function isSupabaseConfigured(): boolean {
  return (
    isValidUrlValue(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    isValidKeyValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

/**
 * Returns true when the server-only SUPABASE_SERVICE_ROLE_KEY is configured
 * alongside a valid Supabase project URL.
 */
export function isServiceRoleConfigured(): boolean {
  return (
    isSupabaseConfigured() &&
    isValidKeyValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

/**
 * Reads and validates required public Supabase environment variables.
 */
export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!isValidUrlValue(url) || !isValidKeyValue(anonKey)) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }

  return { url, anonKey };
}
