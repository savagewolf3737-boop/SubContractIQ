// @vitest-environment node
// Signed-in users have no permission to change company_id, so that refusal hides
// Row Level Security. Here the permission is granted ON A THROWAWAY DATABASE to
// prove Row Level Security would still refuse the move on its own.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase } from "./database";

const userA = "aaaaaaaa-0000-4000-8000-000000000001";
const userB = "bbbbbbbb-0000-4000-8000-000000000001";
let db: PGlite;
let companyA: string;
let companyB: string;
let sub: string;
let doc: string;

const one = async (user: string, sql: string, params: unknown[] = []) =>
  (await as<{ id: string }>(db, user, sql, params)).rows[0].id;
const move = (table: string, id: string) =>
  as(db, userA, `update ${table} set company_id = $1 where id = $2`, [companyB, id]);

beforeAll(async () => {
  db = await createDatabase();
  for (const user of [userA, userB]) {
    await db.query("insert into auth.users values ($1, 'dummy@example.com', now())", [user]);
  }
  companyA = await one(userA, "select create_company('Company A Test') as id");
  companyB = await one(userB, "select create_company('Company B Test') as id");
  sub = await one(userA, "insert into subcontractors (company_id, name) values ($1, 'Dummy') returning id", [companyA]);
  doc = await one(userA, `insert into documents (company_id, subcontractor_id, category, title)
    values ($1, $2, 'other', 'Dummy') returning id`, [companyA, sub]);
});
afterAll(() => db.close());

describe.each(["subcontractors", "documents"])("moving a %s row to another company", (table) => {
  const id = () => (table === "subcontractors" ? sub : doc);

  it("is refused by column permission as the schema stands", async () => {
    await expect(move(table, id())).rejects.toThrow(`permission denied for table ${table}`);
  });

  it("is still refused by Row Level Security if that permission were granted", async () => {
    await db.exec(`grant update (company_id) on ${table} to authenticated`);
    await expect(move(table, id())).rejects.toThrow(`new row violates row-level security policy for table "${table}"`);
    const { rows } = await db.query(`select company_id from ${table} where id = $1`, [id()]);
    expect(rows).toEqual([{ company_id: companyA }]);
  });
});
