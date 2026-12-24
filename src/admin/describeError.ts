/**
 * Turns a Supabase auth error into a short line the admin can act on:
 * its message, code and HTTP status only. Nothing else on the error object (tokens, sessions,
 * request details) is ever read, so nothing sensitive can reach the screen.
 */
export function describeError(error: unknown): string {
  const e = (error ?? {}) as { message?: unknown; code?: unknown; status?: unknown };
  const message = typeof e.message === "string" && e.message ? e.message : "Unknown error";
  const parts = [
    typeof e.code === "string" && e.code ? `code: ${e.code}` : null,
    typeof e.status === "number" ? `HTTP ${e.status}` : null,
  ].filter(Boolean);
  return `${message.slice(0, 200)}${parts.length ? ` (${parts.join(", ")})` : ""}`;
}
