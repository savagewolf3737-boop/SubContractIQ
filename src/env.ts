// Startup check for the two required configuration values.
// Both are public by design (the anon key is safe only when Row Level Security is correct).
// This file never prints or returns a value in an error: it reports variable NAMES only.

export const REQUIRED_ENV_NAMES = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_ANON_KEY",
] as const;

export type RequiredEnvName = (typeof REQUIRED_ENV_NAMES)[number];

export type EnvResult =
  | { ok: true; values: Record<RequiredEnvName, string> }
  | { ok: false; missing: RequiredEnvName[] };

/** True if the value is a Supabase secret key, which must never reach a browser. */
export function isSecretKey(value: string): boolean {
  if (value.startsWith("sb_secret_")) return true;
  const payload = value.split(".")[1];
  if (!payload) return false;
  try {
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role";
  } catch {
    return false;
  }
}

/**
 * The app talks to Supabase only while developing, or on a deployment that opts in
 * with VITE_APP_ENABLED=true. A public website deployment therefore never exposes it.
 */
export function isAppOpen(source: Record<string, unknown> = import.meta.env): boolean {
  return source.DEV === true || source.VITE_APP_ENABLED === "true";
}

export function validateEnv(
  source: Record<string, unknown> = import.meta.env,
): EnvResult {
  const values = {} as Record<RequiredEnvName, string>;
  const missing: RequiredEnvName[] = [];

  for (const name of REQUIRED_ENV_NAMES) {
    const raw = source[name];
    const value = typeof raw === "string" ? raw.trim() : "";
    // A secret key counts as missing, so the app will not start with it.
    if (value === "" || (name === "VITE_SUPABASE_ANON_KEY" && isSecretKey(value))) {
      missing.push(name);
    } else {
      values[name] = value;
    }
  }

  return missing.length > 0 ? { ok: false, missing } : { ok: true, values };
}
