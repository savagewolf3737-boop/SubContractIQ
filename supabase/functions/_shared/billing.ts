// Pure billing rules (no network, no Deno APIs) so they can be unit-tested.
export const SUBSCRIPTION_STATUSES = ["incomplete", "incomplete_expired", "trialing", "active", "past_due", "canceled", "unpaid", "paused"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export type SubscriptionUpdate = {
  companyId: string;
  customerId: string;
  subscriptionId: string | null;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd?: boolean; // only known from subscription events
};

type StripeEvent = { type: string; data: { object: Record<string, any> } };

const isStatus = (s: unknown): s is SubscriptionStatus => (SUBSCRIPTION_STATUSES as readonly unknown[]).includes(s);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const periodEnd = (sub: Record<string, any>): string | null => {
  // Stripe puts the period end on the subscription, or (newer API versions) on its first item.
  const seconds = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
};

/**
 * Turns a verified Stripe event into a database update, or null to ignore it.
 * The company comes from the metadata WE set when creating the checkout; events without it are ignored.
 */
export function planFromEvent(event: StripeEvent): SubscriptionUpdate | null {
  const o = event.data.object;
  if (event.type === "checkout.session.completed") {
    const companyId = str(o.client_reference_id);
    const customerId = str(o.customer);
    if (o.mode !== "subscription" || !companyId || !customerId) return null;
    return { companyId, customerId, subscriptionId: str(o.subscription), status: "incomplete", currentPeriodEnd: null };
  }
  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const companyId = str(o.metadata?.company_id);
    const customerId = str(o.customer);
    if (!companyId || !customerId) return null;
    const status = event.type === "customer.subscription.deleted" ? "canceled" : o.status;
    if (!isStatus(status)) return null;
    return { companyId, customerId, subscriptionId: str(o.id), status, currentPeriodEnd: periodEnd(o),
      cancelAtPeriodEnd: Boolean(o.cancel_at_period_end || o.cancel_at) };
  }
  return null;
}

/**
 * Only these companies may start a checkout: a signed-in owner with no subscription, or an ended one.
 * "incomplete" is deliberately NOT allowed: it means a checkout was just paid and Stripe's confirmation is
 * still arriving, so a second checkout then could charge the same company twice.
 */
export function canStartCheckout(role: string | null, existing: SubscriptionStatus | null): boolean {
  return role === "owner" && (existing === null || ["canceled", "incomplete_expired"].includes(existing));
}

export const TRIAL_DAYS = 7;
/** One trial per company: only a company that has never had a subscription gets it. */
export const trialDays = (hasSubscribed: boolean): number | undefined => (hasSubscribed ? undefined : TRIAL_DAYS);

/** A late event about an old, ended subscription must not replace the company's newer one. */
export function isStale(update: SubscriptionUpdate, storedSubscriptionId: string | null): boolean {
  return ["canceled", "incomplete_expired"].includes(update.status)
    && storedSubscriptionId !== null && storedSubscriptionId !== update.subscriptionId;
}
