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

export function validateEnv(
  source: Record<string, unknown> = import.meta.env,
): EnvResult {
  const values = {} as Record<RequiredEnvName, string>;
  const missing: RequiredEnvName[] = [];

  for (const name of REQUIRED_ENV_NAMES) {
    const raw = source[name];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (value === "") {
      missing.push(name);
    } else {
      values[name] = value;
    }
  }

  return missing.length > 0 ? { ok: false, missing } : { ok: true, values };
}
