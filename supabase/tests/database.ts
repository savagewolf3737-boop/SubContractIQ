import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const migrations = join(here, "..", "migrations");

export const migrationFiles = readdirSync(migrations)
  .filter((f) => f.endsWith(".sql"))
  .sort();

/** A fresh in-memory PostgreSQL with every migration applied in name order. */
export async function createDatabase() {
  const db = new PGlite();
  await db.exec(readFileSync(join(here, "supabase-shim.sql"), "utf8"));
  for (const file of migrationFiles) {
    await db.exec(`begin;\n${readFileSync(join(migrations, file), "utf8")}\ncommit;`);
  }
  return db;
}

/** Run one statement as a signed-in user, or as an anonymous visitor (null). */
export async function as<T = Record<string, unknown>>(
  db: PGlite,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
) {
  await db.exec("begin");
  try {
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await db.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    const result = await db.query<T>(sql, params);
    await db.exec("commit");
    return result;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}
