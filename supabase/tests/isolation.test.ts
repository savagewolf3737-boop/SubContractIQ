// @vitest-environment node
// Company A versus Company B. See "Definition of done for a table" in
// supabase/migrations/README.md. All data here is invented.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase } from "./database";

const userA = "aaaaaaaa-0000-4000-8000-000000000001";
const memberA = "aaaaaaaa-0000-4000-8000-000000000002";
const userB = "bbbbbbbb-0000-4000-8000-000000000001";
const unconfirmed = "cccccccc-0000-4000-8000-000000000001";

const TABLES = [
  "companies", "company_memberships", "subcontractors",
  "documents", "document_files", "audit_events",
] as const;

type Company = { id: string; sub: string; doc: string; file: string };
let db: PGlite;
let A: Company;
let B: Company;

const REFUSED = /permission denied|row-level security|violates foreign key/;
const id = async (user: string, sql: string, params: unknown[] = []) =>
  (await as<{ id: string }>(db, user, sql, params)).rows[0].id;

async function seedCompany(user: string, name: string): Promise<Company> {
  const company = await id(user, "select public.create_company($1) as id", [name]);
  const sub = await id(user,
    "insert into subcontractors (company_id, name) values ($1, $2) returning id",
    [company, `${name} Dummy Roofing`]);
  const doc = await id(user,
    `insert into documents (company_id, subcontractor_id, category, title, expiry_date)
     values ($1, $2, 'public_liability', 'Dummy policy', '2027-06-30') returning id`,
    [company, sub]);
  // File rows are written by the server only, so seed them as the database owner.
  const file = (await db.query<{ id: string }>(
    `insert into document_files (company_id, document_id, storage_path, original_filename, mime_type, size_bytes)
     values ($1, $2, $3, 'dummy.pdf', 'application/pdf', 100) returning id`,
    [company, doc, `${company}/dummy.pdf`])).rows[0].id;
  return { id: company, sub, doc, file };
}

beforeAll(async () => {
  db = await createDatabase();
  for (const [user, confirmed] of [[userA, true], [memberA, true], [userB, true], [unconfirmed, false]]) {
    await db.query("insert into auth.users values ($1, 'dummy@example.com', $2)",
      [user, confirmed ? new Date().toISOString() : null]);
  }
  A = await seedCompany(userA, "Company A Test");
  B = await seedCompany(userB, "Company B Test");
  await db.query("insert into company_memberships values ($1, $2, 'member')", [A.id, memberA]);
  await db.exec("insert into storage.objects (bucket_id, name) values ('company-documents', 'x/dummy.pdf')");
});
afterAll(() => db.close());

describe("row level security is switched on", () => {
  it("on every table in the public schema", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`);
    // Customer tables plus the admin and billing tables (which have no grants at all; see admin.test.ts).
    expect(rows.map((r) => r.relname)).toEqual([...TABLES, "platform_admins", "admin_audit_events", "company_subscriptions"].sort());
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });
});

describe("reading", () => {
  it.each(TABLES)("%s: Company A sees only its own rows", async (table) => {
    const column = table === "companies" ? "id" : "company_id";
    const { rows } = await as<{ c: string }>(db, userA, `select ${column} as c from ${table}`);
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.c))).toEqual(new Set([A.id]));
  });

  it.each([
    ["companies", "id", () => B.id],
    ["company_memberships", "company_id", () => B.id],
    ["subcontractors", "id", () => B.sub],
    ["documents", "id", () => B.doc],
    ["document_files", "id", () => B.file],
    ["audit_events", "company_id", () => B.id],
  ] as const)("%s: asking for Company B's row by id returns nothing", async (table, column, value) => {
    const { rows } = await as(db, userA, `select * from ${table} where ${column} = $1`, [value()]);
    expect(rows).toHaveLength(0);
  });
});

describe("writing across companies is refused", () => {
  it("insert carrying Company B's company_id", async () => {
    await expect(as(db, userA, "insert into subcontractors (company_id, name) values ($1, 'x')", [B.id]))
      .rejects.toThrow(REFUSED);
    await expect(as(db, userA,
      "insert into documents (company_id, subcontractor_id, category, title) values ($1, $2, 'other', 'x')",
      [B.id, B.sub])).rejects.toThrow(REFUSED);
  });

  it("moving an own record to Company B", async () => {
    await expect(as(db, userA, "update subcontractors set company_id = $1 where id = $2", [B.id, A.sub]))
      .rejects.toThrow(REFUSED);
    await expect(as(db, userA, "update documents set company_id = $1 where id = $2", [B.id, A.doc]))
      .rejects.toThrow(REFUSED);
  });

  it("linking own records to Company B's parents", async () => {
    await expect(as(db, userA,
      "insert into documents (company_id, subcontractor_id, category, title) values ($1, $2, 'other', 'x')",
      [A.id, B.sub])).rejects.toThrow(REFUSED);
    await expect(as(db, userA, "update documents set subcontractor_id = $1 where id = $2", [B.sub, A.doc]))
      .rejects.toThrow(REFUSED);
  });

  it("updating Company B rows has no effect", async () => {
    for (const [sql, target] of [
      ["update companies set name = 'Hacked' where id = $1 returning id", B.id],
      ["update subcontractors set name = 'Hacked' where id = $1 returning id", B.sub],
      ["update documents set title = 'Hacked' where id = $1 returning id", B.doc],
    ]) {
      expect((await as(db, userA, sql, [target])).rows).toHaveLength(0);
    }
    const { rows } = await db.query("select 1 from companies where name = 'Hacked'");
    expect(rows).toHaveLength(0);
  });

  it.each(TABLES)("%s: nobody can delete, even their own rows", async (table) => {
    await expect(as(db, userA, `delete from ${table}`)).rejects.toThrow(/permission denied/);
  });
});

describe("roles and privileged columns", () => {
  it("cannot join a company or change a role from the browser", async () => {
    await expect(as(db, userA, "insert into company_memberships values ($1, $2, 'owner')", [B.id, userA]))
      .rejects.toThrow(/permission denied/);
    await expect(as(db, memberA, "update company_memberships set role = 'owner'"))
      .rejects.toThrow(/permission denied/);
  });
  it("cannot create a company directly or change its status", async () => {
    await expect(as(db, userA, "insert into companies (name) values ('Extra')")).rejects.toThrow(/permission denied/);
    await expect(as(db, userA, "update companies set status = 'active'")).rejects.toThrow(/permission denied/);
  });
  it("cannot write file metadata or audit entries", async () => {
    await expect(as(db, userA, "update document_files set scan_status = 'clean'")).rejects.toThrow(/permission denied/);
    await expect(as(db, userA,
      "insert into audit_events (company_id, action, entity, entity_id) values ($1, 'created', 'x', $1)", [A.id]))
      .rejects.toThrow(/permission denied/);
  });
  it("a member can work with records but cannot rename the company or read the audit log", async () => {
    expect((await as(db, memberA, "select * from subcontractors")).rows).toHaveLength(1);
    expect((await as(db, memberA, "update companies set name = 'Renamed' returning id")).rows).toHaveLength(0);
    expect((await as(db, memberA, "select * from audit_events")).rows).toHaveLength(0);
  });
});

describe("company creation", () => {
  it("refuses a second company for the same user", async () => {
    await expect(as(db, userA, "select create_company('Second')")).rejects.toThrow(/already belong/);
  });
  it("refuses an unconfirmed email address", async () => {
    await expect(as(db, unconfirmed, "select create_company('Nope Ltd')")).rejects.toThrow(/Confirm your email/);
  });
});

describe("private storage", () => {
  it("refuses listing and uploading for everyone", async () => {
    for (const user of [userA, null]) {
      expect((await as(db, user, "select * from storage.objects")).rows).toHaveLength(0);
      await expect(as(db, user,
        "insert into storage.objects (bucket_id, name) values ('company-documents', $1)", [`${A.id}/x.pdf`]))
        .rejects.toThrow(/row-level security/);
    }
  });
  it("the bucket is not public", async () => {
    const { rows } = await db.query("select public from storage.buckets where id = 'company-documents'");
    expect(rows).toEqual([{ public: false }]);
  });
});

describe("anonymous visitors", () => {
  it.each(TABLES)("%s: cannot read", async (table) => {
    await expect(as(db, null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
  });
  it("cannot call the account functions", async () => {
    await expect(as(db, null, "select create_company('x y')")).rejects.toThrow(/permission denied/);
    await expect(as(db, null, "select * from my_account()")).rejects.toThrow(/permission denied/);
  });
});

// Runs last: it changes Company A's status.
describe("a suspended company", () => {
  beforeAll(async () => {
    await db.query("update companies set status = 'suspended' where id = $1", [A.id]);
  });

  it.each(TABLES)("%s: its users see nothing", async (table) => {
    for (const user of [userA, memberA]) {
      expect((await as(db, user, `select * from ${table}`)).rows).toHaveLength(0);
    }
  });
  it("cannot insert or update", async () => {
    await expect(as(db, userA, "insert into subcontractors (company_id, name) values ($1, 'x')", [A.id]))
      .rejects.toThrow(REFUSED);
    expect((await as(db, userA, "update documents set title = 'x' returning id")).rows).toHaveLength(0);
    expect((await as(db, userA, "update companies set name = 'xx' returning id")).rows).toHaveLength(0);
  });
  it("can still be told that it is suspended", async () => {
    const { rows } = await as<{ company_status: string }>(db, userA, "select * from my_account()");
    expect(rows[0].company_status).toBe("suspended");
  });
  it("does not affect Company B", async () => {
    expect((await as(db, userB, "select * from documents")).rows).toHaveLength(1);
  });
});
