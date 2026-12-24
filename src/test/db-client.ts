// TEST ONLY. Answers the app's Supabase calls from a local PostgreSQL with the
// real migrations, run as the signed-in user, so grants and Row Level Security
// apply. It imitates only the calls the app makes; it is not Supabase's API.
import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { as } from "../../supabase/tests/database";

const ident = (name: string) => {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`Unexpected identifier ${name}`);
  return `"${name}"`;
};

async function attempt<T>(run: () => Promise<T>) {
  try {
    return { ...(await run()), error: null };
  } catch (e) {
    return { data: null, count: null, error: { message: (e as Error).message } };
  }
}

export function dbClient(db: PGlite, userId: string, maxRows = 1000) {
  const session = { user: { id: userId, email: "dummy@example.com" } };

  const from = (table: string) => ({
    select() {
      const orders: string[] = [];
      const query = {
        order(column: string) {
          orders.push(ident(column));
          return query;
        },
        range: (start: number, end: number) =>
          attempt(async () => {
            const limit = Math.min(end - start + 1, maxRows);
            const rows = await as<{ row: unknown }>(db, userId,
              `select row_to_json(t) as row from (select * from public.${ident(table)}
               order by ${orders.join(", ")} limit ${Number(limit)} offset ${Number(start)}) t`);
            const total = await as<{ n: number }>(db, userId, `select count(*)::int as n from public.${ident(table)}`);
            return { data: rows.rows.map((r) => r.row), count: total.rows[0].n };
          }),
      };
      return query;
    },
    insert(values: Record<string, unknown>) {
      const keys = Object.keys(values);
      return {
        select: () =>
          attempt(async () => ({
            data: (await as(db, userId,
              `insert into public.${ident(table)} (${keys.map(ident).join(", ")})
               values (${keys.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
              keys.map((k) => values[k]))).rows,
          })),
      };
    },
    update(values: Record<string, unknown>) {
      const keys = Object.keys(values);
      return {
        eq: (column: string, value: unknown) => ({
          select: () =>
            attempt(async () => ({
              data: (await as(db, userId,
                `update public.${ident(table)} set ${keys.map((k, i) => `${ident(k)} = $${i + 1}`).join(", ")}
                 where ${ident(column)} = $${keys.length + 1} returning id`,
                [...keys.map((k) => values[k]), value])).rows,
            })),
        }),
      };
    },
  });

  return {
    from,
    rpc: (name: string) =>
      attempt(async () => ({ data: (await as(db, userId, `select * from public.${ident(name)}()`)).rows })),
    auth: {
      onAuthStateChange(callback: (event: string, s: unknown) => void) {
        callback("INITIAL_SESSION", session);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      signOut: async () => ({ error: null }),
    },
  } as unknown as SupabaseClient;
}
