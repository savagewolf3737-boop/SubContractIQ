/** The admin page talks to Supabase only in development or where VITE_ADMIN_ENABLED=true is set. */
export function isAdminOpen(source: Record<string, unknown> = import.meta.env): boolean {
  return source.DEV === true || source.VITE_ADMIN_ENABLED === "true";
}
