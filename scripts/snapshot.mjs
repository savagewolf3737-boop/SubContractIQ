// Reads what a company owns, for scripts/isolation-check.mjs. Read-only.
const PAGE = 500;

/**
 * Every row a query returns, in a stable order. Supabase caps how many rows one
 * request returns, so read in pages until the reported total is reached. Throws
 * rather than returning a partial list.
 */
export async function readAll(query, orderBy) {
  const all = [];
  for (;;) {
    const { data, error, count } = await query().order(orderBy).range(all.length, all.length + PAGE - 1);
    if (error) throw new Error(`${error.code ?? ""} ${error.message}`.trim());
    if (typeof count !== "number") throw new Error("The server did not report a row count.");
    all.push(...data);
    if (all.length >= count) return all;
    if (data.length === 0) throw new Error("The rows changed while being read. Run again.");
  }
}

/** Table and the unique column that fixes the order of its rows. */
export const SNAPSHOT_TABLES = [
  ["companies", "id"],
  ["company_memberships", "user_id"],
  ["subcontractors", "id"],
  ["documents", "id"],
  ["document_files", "id"],
  ["audit_events", "id"],
];

/** Everything a company owner can see, as text: any difference means something was written. */
export async function snapshot(client) {
  const all = {};
  for (const [table, orderBy] of SNAPSHOT_TABLES) {
    all[table] = await readAll(() => client.from(table).select("*", { count: "exact" }), orderBy);
  }
  return JSON.stringify(all);
}
