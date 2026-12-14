// @vitest-environment node
// The live isolation check compares a company's data before and after another
// company's attempts. It must notice a write that left only an audit entry.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { snapshot } from "../../scripts/snapshot.mjs";
import { dbClient } from "../../src/test/db-client";
import { as, createDatabase } from "./database";

const userA = "aaaaaaaa-0000-4000-8000-000000000001";
const userB = "bbbbbbbb-0000-4000-8000-000000000001";
let db: PGlite;
let subB: string;

const one = async (user: string, sql: string, params: unknown[] = []) =>
  (await as<{ id: string }>(db, user, sql, params)).rows[0].id;
/** Company B's data as its owner sees it; a page size of 3 forces several pages. */
const snapshotB = () => snapshot(dbClient(db, userB, 3));
const parse = async () => JSON.parse(await snapshotB()) as Record<string, { id: number; actor_id: string }[]>;

beforeAll(async () => {
  db = await createDatabase();
  for (const user of [userA, userB]) {
    await db.query("insert into auth.users values ($1, 'dummy@example.com', now())", [user]);
  }
  await one(userA, "select create_company('Company A Test') as id");
  const companyB = await one(userB, "select create_company('Company B Test') as id");
  for (let n = 0; n < 5; n++) {
    subB = await one(userB, "insert into subcontractors (company_id, name) values ($1, 'Dummy') returning id", [companyB]);
  }
});
afterAll(() => db.close());

describe("isolation check snapshot", () => {
  it("is identical when nothing changes, and lists every audit entry in ID order", async () => {
    expect(await snapshotB()).toBe(await snapshotB());
    const ids = (await parse()).audit_events.map((e) => e.id);
    expect(ids).toHaveLength(6); // company + 5 subcontractors, over two pages
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it("differs when an unauthorised cross-company update leaves only an audit entry", async () => {
    const before = await snapshotB();
    const stamp = (await db.query<{ t: string }>(
      "select updated_at::text as t from subcontractors where id = $1", [subB])).rows[0].t;

    // Deliberately break security on this throwaway database.
    await db.exec(`
      create policy broken_read on subcontractors for select to authenticated using (true);
      create policy broken_write on subcontractors for update to authenticated using (true) with check (true);`);
    // As the live check does: Company A resends the current value to Company B's row.
    const attack = await as(db, userA, "update subcontractors set name = name where id = $1 returning id", [subB]);
    expect(attack.rows).toHaveLength(1);

    // Put the row back exactly, so the audit entry is the only trace left.
    await db.exec("alter table subcontractors disable trigger user");
    await db.query("update subcontractors set updated_at = $1 where id = $2", [stamp, subB]);
    await db.exec("alter table subcontractors enable trigger user");

    const after = await snapshotB();
    const [old, now] = [JSON.parse(before), JSON.parse(after)];
    expect({ ...now, audit_events: [] }).toEqual({ ...old, audit_events: [] });
    expect(after).not.toBe(before); // the comparison the live check makes
    expect(now.audit_events).toHaveLength(old.audit_events.length + 1);
    expect(now.audit_events.at(-1).actor_id).toBe(userA);
  });
});
