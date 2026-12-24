// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase } from "./database";

const admin = "dddddddd-0000-4000-8000-000000000001";
const customerA = "aaaaaaaa-0000-4000-8000-000000000001";
const customerB = "bbbbbbbb-0000-4000-8000-000000000001";
const nobody = "cccccccc-0000-4000-8000-000000000001";
let db: PGlite;
let companyA: string;

/** Run as a user whose sign-in has the given assurance level ("aal1" = password only, "aal2" = password + MFA). */
async function call<T = Record<string, unknown>>(user: string | null, aal: string, sql: string, params: unknown[] = []) {
  await db.exec("begin");
  try {
    await db.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [
      user ?? "", JSON.stringify({ aal }),
    ]);
    await db.exec(`set local role ${user ? "authenticated" : "anon"}`);
    const result = await db.query<T>(sql, params);
    await db.exec("commit");
    return result;
  } catch (e) {
    await db.exec("rollback");
    throw e;
  }
}
const adminCalls = [
  "select * from admin_overview()",
  "select * from admin_companies()",
  "select admin_set_company_status($1, 'suspended', 'A written reason here')",
];

beforeAll(async () => {
  db = await createDatabase();
  for (const [id, email] of [[admin, "admin@example.com"], [customerA, "a@example.com"], [customerB, "b@example.com"], [nobody, "n@example.com"]]) {
    await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [id, email]);
  }
  await db.query("insert into platform_admins (user_id) values ($1)", [admin]);
  companyA = (await as<{ id: string }>(db, customerA, "select create_company('Company A Test') as id")).rows[0].id;
  await as(db, customerB, "select create_company('Company B Test')");
  const sub = (await as<{ id: string }>(db, customerA, "insert into subcontractors (company_id, name) values ($1, 'Secret Sub Name') returning id", [companyA])).rows[0].id;
  await as(db, customerA, "insert into documents (company_id, subcontractor_id, category, title) values ($1, $2, 'other', 'Secret Doc Title')", [companyA, sub]);
});
afterAll(() => db.close());

describe("who may call admin functions", () => {
  it.each(adminCalls)("refuses anonymous visitors: %s", async (sql) => {
    await expect(call(null, "aal2", sql, sql.includes("$1") ? [companyA] : [])).rejects.toThrow(/permission denied/);
  });
  it.each(adminCalls)("refuses customers and users with no role, even with MFA: %s", async (sql) => {
    for (const user of [customerA, nobody]) {
      await expect(call(user, "aal2", sql, sql.includes("$1") ? [companyA] : [])).rejects.toThrow("Not permitted");
    }
  });
  it.each(adminCalls)("refuses an administrator without a multi-factor session: %s", async (sql) => {
    await expect(call(admin, "aal1", sql, sql.includes("$1") ? [companyA] : [])).rejects.toThrow("Not permitted");
  });
  it("cannot be self-enrolled: no one can write or read the administrator list", async () => {
    await expect(call(customerA, "aal2", "insert into platform_admins (user_id) values ($1)", [customerA])).rejects.toThrow(/permission denied/);
    await expect(call(admin, "aal2", "select * from platform_admins")).rejects.toThrow(/permission denied/);
    await expect(call(admin, "aal2", "select * from admin_audit_events")).rejects.toThrow(/permission denied/);
  });
});

describe("what an administrator sees", () => {
  it("gets counts and company details but no subcontractor or document details", async () => {
    const overview = (await call(admin, "aal2", "select * from admin_overview()")).rows[0];
    expect(overview).toMatchObject({ companies_active: 2, companies_suspended: 0, subcontractors: 1, documents: 1 });
    const list = await call<Record<string, unknown>>(admin, "aal2", "select * from admin_companies()");
    expect(Object.keys(list.rows[0]).sort()).toEqual(
      ["created_at", "documents", "id", "last_activity", "name", "owner_email", "status", "subcontractors", "subscription_status"].sort());
    const text = JSON.stringify(list.rows) + JSON.stringify(overview);
    expect(text).not.toContain("Secret Sub Name");
    expect(text).not.toContain("Secret Doc Title");
    const a = list.rows.find((r) => r.id === companyA)!;
    expect(a).toMatchObject({ owner_email: "a@example.com", subcontractors: 1, documents: 1 });
  });
  it("cannot read customer tables directly", async () => {
    for (const table of ["subcontractors", "documents", "document_files", "company_memberships"]) {
      expect((await call(admin, "aal2", `select * from ${table}`)).rows).toEqual([]);
    }
  });
});

describe("return types match their declarations (regression for error 42804)", () => {
  it("auth.users.email is varchar here, as on the real project, so an uncast return would fail", async () => {
    const t = await db.query<{ t: string }>("select format_type(atttypid, atttypmod) as t from pg_attribute where attrelid = 'auth.users'::regclass and attname = 'email'");
    expect(t.rows[0].t).toBe("character varying(255)");
  });
  it("every column of every admin function can actually be returned, with owner_email as text", async () => {
    const list = await call(admin, "aal2", "select * from admin_companies()");
    expect(list.fields.find((f) => f.name === "owner_email")?.dataTypeID).toBe(25); // 25 = text
    expect(list.rows.some((r) => r.owner_email === "a@example.com")).toBe(true);
    await call(admin, "aal2", "select * from admin_overview()");
  });
});

describe("suspending and reactivating", () => {
  it("needs a real reason and a valid status", async () => {
    await expect(call(admin, "aal2", "select admin_set_company_status($1, 'suspended', 'short')", [companyA])).rejects.toThrow("written reason");
    await expect(call(admin, "aal2", "select admin_set_company_status($1, 'deleted', 'A written reason here')", [companyA])).rejects.toThrow("active or suspended");
    await expect(call(admin, "aal2", "select admin_set_company_status($1, 'suspended', 'A written reason here')", [customerA])).rejects.toThrow("not found");
  });
  it("suspends so members see nothing, then reactivates", async () => {
    await call(admin, "aal2", "select admin_set_company_status($1, 'suspended', 'Customer asked us to pause')", [companyA]);
    expect((await as(db, customerA, "select * from subcontractors")).rows).toEqual([]);
    expect((await as<{ company_status: string }>(db, customerA, "select * from my_account()")).rows[0].company_status).toBe("suspended");
    await call(admin, "aal2", "select admin_set_company_status($1, 'active', 'Customer asked us to resume')", [companyA]);
    expect((await as(db, customerA, "select * from subcontractors")).rows).toHaveLength(1);
  });
});

describe("audit trail", () => {
  it("recorded every successful call once, with reasons, and nothing for refused calls", async () => {
    const rows = (await db.query<{ action: string; reason: string | null; admin_id: string }>(
      "select action, reason, admin_id from admin_audit_events order by id")).rows;
    expect(rows.map((r) => r.action)).toEqual(
      ["viewed_overview", "listed_companies", "listed_companies", "viewed_overview", "suspended_company", "reactivated_company"]);
    expect(rows.every((r) => r.admin_id === admin)).toBe(true);
    expect(rows[4].reason).toBe("Customer asked us to pause");
  });
});
