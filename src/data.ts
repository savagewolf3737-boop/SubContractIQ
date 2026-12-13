// Every database call for records. These filters are for convenience only:
// which company's rows can be read or written is decided by Row Level Security.
import type { SupabaseClient } from "@supabase/supabase-js";

export const CATEGORIES = {
  public_liability: "Public liability insurance",
  employers_liability: "Employers' liability insurance",
  professional_indemnity: "Professional indemnity insurance",
  cis: "CIS",
  certification: "Certification",
  health_and_safety: "Health and safety",
  other: "Other",
} as const;

export const STATUSES = {
  expired: "Expired",
  expiring: "Expiring within 30 days",
  valid: "Valid",
  no_expiry: "No expiry date",
} as const;

export type Category = keyof typeof CATEGORIES;
export type Status = keyof typeof STATUSES;

export type Subcontractor = {
  id: string;
  name: string;
  trade: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  archived_at: string | null;
};

export type DocumentRecord = {
  id: string;
  subcontractor_id: string;
  subcontractor_name: string;
  subcontractor_archived: boolean;
  category: Category;
  title: string;
  reference: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  archived_at: string | null;
  status: Status;
};

const PAGE = 500;

/** Reads every row, however the server caps page sizes, so totals are never short. */
async function fetchAll<T>(client: SupabaseClient, table: string, order: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await client
      .from(table)
      .select("*", { count: "exact" })
      .order(order)
      .order("id")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data as T[]));
    if (rows.length >= (count ?? 0)) return rows;
    if (data.length === 0) throw new Error("The list changed while loading. Try again.");
  }
}

export const listSubcontractors = (client: SupabaseClient) =>
  fetchAll<Subcontractor>(client, "subcontractors", "name");

export const listDocuments = (client: SupabaseClient) =>
  fetchAll<DocumentRecord>(client, "document_overview", "expiry_date");

/** Empty form fields are stored as "no value". */
export function clean(form: Record<string, string>): Record<string, string | null> {
  return Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim() || null]));
}

type Table = "subcontractors" | "documents";

/** Creates (no id) or edits a record. Returns an error message, or null. */
export async function saveRecord(
  client: SupabaseClient,
  table: Table,
  companyId: string,
  id: string | undefined,
  values: Record<string, string | null>,
): Promise<string | null> {
  // company_id is only sent when creating: a record can never change company.
  const query = id
    ? client.from(table).update(values).eq("id", id)
    : client.from(table).insert({ ...values, company_id: companyId });
  const { data, error } = await query.select("id");
  if (error) return error.message;
  // An update that matches nothing is not an error to the database, but it is to the user.
  return data.length === 1 ? null : "That record was not found, so nothing was saved.";
}

export function setArchived(client: SupabaseClient, table: Table, id: string, archived: boolean) {
  return saveRecord(client, table, "", id, { archived_at: archived ? new Date().toISOString() : null });
}

export function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}

export const matches = (search: string, ...fields: (string | null)[]) => {
  const needle = search.trim().toLowerCase();
  return needle === "" || fields.some((f) => f?.toLowerCase().includes(needle));
};
