// @vitest-environment node
// Status calculation, the overview view, and the date and archive rules.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase } from "./database";

const userA = "aaaaaaaa-0000-4000-8000-000000000001";
const userB = "bbbbbbbb-0000-4000-8000-000000000001";
let db: PGlite;
let companyA: string;
let companyB: string;
let subA: string;
let subB: string;

const one = async (user: string, sql: string, params: unknown[] = []) =>
  (await as<{ id: string }>(db, user, sql, params)).rows[0].id;
const addDocument = (user: string, company: string, sub: string, expiry: string | null = null) =>
  one(user, `insert into documents (company_id, subcontractor_id, category, title, expiry_date)
             values ($1, $2, 'other', 'Dummy', $3) returning id`, [company, sub, expiry]);

beforeAll(async () => {
  db = await createDatabase();
  for (const user of [userA, userB]) {
    await db.query("insert into auth.users values ($1, 'dummy@example.com', now())", [user]);
  }
  companyA = await one(userA, "select create_company('Company A Test') as id");
  companyB = await one(userB, "select create_company('Company B Test') as id");
  const addSub = (user: string, company: string) =>
    one(user, "insert into subcontractors (company_id, name) values ($1, 'Dummy') returning id", [company]);
  subA = await addSub(userA, companyA);
  subB = await addSub(userB, companyB);
  await addDocument(userA, companyA, subA, "2000-01-01");
  await addDocument(userB, companyB, subB, "2000-01-01");
});
afterAll(() => db.close());

describe("status from the expiry date", () => {
  it.each([
    ["2026-06-14", "expired"],
    ["2026-06-15", "expiring"], // expires today
    ["2026-07-15", "expiring"], // 30 days ahead
    ["2026-07-16", "valid"], // 31 days ahead
    [null, "no_expiry"],
  ])("expiry %s on 15 June 2026 is %s", async (expiry, status) => {
    const { rows } = await db.query<{ s: string }>(
      "select private.document_status($1::date, date '2026-06-15') as s", [expiry]);
    expect(rows[0].s).toBe(status);
  });

  it("cannot be set by a user", async () => {
    await expect(as(db, userA, "update document_overview set status = 'valid'")).rejects.toThrow(/cannot update view/);
  });
});

describe("document overview view", () => {
  it("shows each company only its own documents", async () => {
    for (const [user, company] of [[userA, companyA], [userB, companyB]]) {
      const { rows } = await as<{ company_id: string }>(db, user, "select company_id from document_overview");
      expect(rows).toEqual([{ company_id: company }]);
    }
  });
  it("refuses anonymous visitors and all writes", async () => {
    await expect(as(db, null, "select * from document_overview")).rejects.toThrow(/permission denied/);
    await expect(as(db, userA, "delete from document_overview")).rejects.toThrow(/cannot delete from view/);
    // Signed-in users hold the read privilege and nothing else.
    const { rows } = await db.query<{ p: string }>(
      `select privilege_type as p from information_schema.role_table_grants
       where table_name = 'document_overview' and grantee in ('anon', 'authenticated')`);
    expect(rows).toEqual([{ p: "SELECT" }]);
  });
  it("shows nothing to a suspended company", async () => {
    await db.query("update companies set status = 'suspended' where id = $1", [companyB]);
    expect((await as(db, userB, "select * from document_overview")).rows).toHaveLength(0);
    await db.query("update companies set status = 'active' where id = $1", [companyB]);
  });
});

describe("date and archive rules", () => {
  it("refuses impossible years", async () => {
    await expect(addDocument(userA, companyA, subA, "0202-01-01")).rejects.toThrow(/documents_dates_sensible/);
  });
  it("refuses new or moved documents on an archived subcontractor, but allows edits", async () => {
    const other = await one(userA,
      "insert into subcontractors (company_id, name) values ($1, 'Other') returning id", [companyA]);
    const moving = await addDocument(userA, companyA, other);
    await as(db, userA, "update subcontractors set archived_at = now() where id = $1", [subA]);

    await expect(addDocument(userA, companyA, subA)).rejects.toThrow(/archived/);
    await expect(as(db, userA, "update documents set subcontractor_id = $1 where id = $2", [subA, moving]))
      .rejects.toThrow(/archived/);
    expect((await as(db, userA, "update documents set title = 'Edited' where subcontractor_id = $1 returning id", [subA])).rows)
      .toHaveLength(1);
  });
  it("still refuses another company's subcontractor", async () => {
    await expect(addDocument(userA, companyA, subB)).rejects.toThrow(/violates foreign key/);
  });
});
