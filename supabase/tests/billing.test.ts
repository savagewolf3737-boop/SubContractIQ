// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { canStartCheckout, planFromEvent } from "../functions/_shared/billing";
import { as, createDatabase } from "./database";

const ev = (type: string, object: Record<string, unknown>) => ({ type, data: { object } });

describe("billing rules", () => {
  it("creates a pending record from a completed subscription checkout", () => {
    expect(planFromEvent(ev("checkout.session.completed", { mode: "subscription", client_reference_id: "co1", customer: "cus_1", subscription: "sub_1" })))
      .toEqual({ companyId: "co1", customerId: "cus_1", subscriptionId: "sub_1", status: "incomplete", currentPeriodEnd: null });
  });
  it("ignores checkouts that are not ours or lack a company", () => {
    expect(planFromEvent(ev("checkout.session.completed", { mode: "payment", client_reference_id: "co1", customer: "c" }))).toBeNull();
    expect(planFromEvent(ev("checkout.session.completed", { mode: "subscription", customer: "c" }))).toBeNull();
  });
  it("follows subscription status and period end", () => {
    const u = planFromEvent(ev("customer.subscription.updated", { id: "sub_1", customer: "cus_1", status: "past_due", metadata: { company_id: "co1" }, current_period_end: 1800000000 }));
    expect(u).toMatchObject({ companyId: "co1", status: "past_due", currentPeriodEnd: new Date(1800000000 * 1000).toISOString() });
  });
  it("marks a deleted subscription canceled and ignores unknown statuses, events and missing metadata", () => {
    expect(planFromEvent(ev("customer.subscription.deleted", { id: "s", customer: "c", status: "active", metadata: { company_id: "co1" } }))?.status).toBe("canceled");
    expect(planFromEvent(ev("customer.subscription.updated", { id: "s", customer: "c", status: "weird", metadata: { company_id: "co1" } }))).toBeNull();
    expect(planFromEvent(ev("customer.subscription.updated", { id: "s", customer: "c", status: "active", metadata: {} }))).toBeNull();
    expect(planFromEvent(ev("invoice.paid", { customer: "c" }))).toBeNull();
  });
  it("lets only an owner without a live subscription start a checkout", () => {
    expect(canStartCheckout("owner", null)).toBe(true);
    expect(canStartCheckout("owner", "canceled")).toBe(true);
    expect(canStartCheckout("owner", "active")).toBe(false);
    expect(canStartCheckout("owner", "incomplete")).toBe(false); // payment just made, confirmation pending
    expect(canStartCheckout("owner", "unpaid")).toBe(false);
    expect(canStartCheckout("owner", "paused")).toBe(false);
    expect(canStartCheckout("owner", "past_due")).toBe(false);
    expect(canStartCheckout("member", null)).toBe(false);
    expect(canStartCheckout(null, null)).toBe(false);
  });
});

describe("billing data in the database", () => {
  const owner = "aaaaaaaa-0000-4000-8000-000000000001";
  const other = "bbbbbbbb-0000-4000-8000-000000000001";
  let db: PGlite;
  beforeAll(async () => {
    db = await createDatabase();
    for (const u of [owner, other]) await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'x@example.com', now())", [u]);
    const id = (await as<{ id: string }>(db, owner, "select create_company('Company A Test') as id")).rows[0].id;
    await as(db, other, "select create_company('Company B Test')");
    await db.query("insert into company_subscriptions (company_id, stripe_customer_id, status) values ($1, 'cus_x', 'active')", [id]);
  });
  afterAll(() => db.close());
  it("cannot be read or written from the browser, even by the owner", async () => {
    await expect(as(db, owner, "select * from company_subscriptions")).rejects.toThrow(/permission denied/);
    await expect(as(db, owner, "update company_subscriptions set status = 'active'")).rejects.toThrow(/permission denied/);
    await expect(as(db, null, "select * from my_subscription()")).rejects.toThrow(/permission denied/);
  });
  it("shows an owner their own status and nobody else's", async () => {
    expect((await as(db, owner, "select * from my_subscription()")).rows).toMatchObject([{ status: "active" }]);
    expect((await as(db, other, "select * from my_subscription()")).rows).toEqual([]);
  });
});
