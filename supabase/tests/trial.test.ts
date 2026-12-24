// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planFromEvent, trialDays } from "../functions/_shared/billing";
import { applyMigration, as, createDatabase, migrationFiles } from "./database";

const owner = "aaaaaaaa-0000-4000-8000-000000000001";
const MIGRATION = "20261224210000_add_trial_and_access_rules.sql";

async function setUp(db: PGlite) {
  await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'x@example.com', now())", [owner]);
  return (await as<{ id: string }>(db, owner, "select create_company('Trial Test') as id")).rows[0].id;
}
const add = (db: PGlite, company: string) =>
  as(db, owner, "insert into subcontractors (company_id, name) values ($1, 'Test Roofing')", [company]);

describe("trial and access", () => {
  let db: PGlite;
  let company: string;
  const status = (value: string) => db.query("update company_subscriptions set status = $1", [value]);
  beforeAll(async () => {
    db = await createDatabase({ billingRequired: true });
    company = await setUp(db);
  });
  afterAll(() => db.close());

  it("refuses changes before the trial starts, and the browser cannot switch that off", async () => {
    await expect(add(db, company)).rejects.toThrow(/trial or subscription/);
    await expect(as(db, owner, "update companies set billing_required = false")).rejects.toThrow(/permission denied/);
  });
  it("follows the subscription status", async () => {
    await db.query("insert into company_subscriptions (company_id, stripe_customer_id, status) values ($1, 'cus_t', 'trialing')", [company]);
    for (const open of ["trialing", "active", "past_due"]) {
      await status(open);
      await add(db, company);
    }
    for (const closed of ["incomplete", "incomplete_expired", "canceled", "unpaid", "paused"]) {
      await status(closed);
      await expect(add(db, company)).rejects.toThrow(/trial or subscription/);
      await expect(as(db, owner, "update subcontractors set name = 'Changed'")).rejects.toThrow(/trial or subscription/);
    }
    expect((await as(db, owner, "select * from subcontractors")).rows).toHaveLength(3);
  });
  it("gives one trial and records a scheduled cancellation", () => {
    expect(trialDays(false)).toBe(7);
    expect(trialDays(true)).toBeUndefined();
    const object = { id: "s", customer: "c", status: "trialing", cancel_at_period_end: true, metadata: { company_id: "x" } };
    expect(planFromEvent({ type: "customer.subscription.updated", data: { object } })?.cancelAtPeriodEnd).toBe(true);
  });
});

describe("applying the migration to existing companies", () => {
  it("keeps their access and leaves status and subscription alone", async () => {
    const db = await createDatabase({ before: MIGRATION });
    const company = await setUp(db);
    await db.query("insert into company_subscriptions (company_id, stripe_customer_id, status) values ($1, 'cus_old', 'canceled')", [company]);
    const read = async () => (await db.query(
      "select c.status, c.updated_at, s.status as billing, s.stripe_customer_id, s.updated_at as billed from companies c join company_subscriptions s on s.company_id = c.id")).rows;
    const earlier = await read();
    for (const file of migrationFiles.filter((f) => f >= MIGRATION)) await applyMigration(db, file);
    expect(await read()).toEqual(earlier);
    await add(db, company);
    await db.close();
  });
});
