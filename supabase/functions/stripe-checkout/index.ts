// Starts a Stripe Checkout for the £29/month plan. Owner of an active company only.
import { canStartCheckout, trialDays, type SubscriptionStatus } from "../_shared/billing.ts";
import { callerOwnership, cors, json, missingSecrets, stripe } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  const missing = missingSecrets(["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "APP_ORIGIN"]);
  if (missing.length) return json(req, { error: `Billing is not configured: ${missing.join(", ")}` }, 500);
  const who = await callerOwnership(req);
  if (!who || !who.companyId) return json(req, { error: "Not permitted" }, 403);
  const { data: sub } = await who.admin.from("company_subscriptions").select("status, stripe_subscription_id").eq("company_id", who.companyId).maybeSingle();
  if (!canStartCheckout(who.role, (sub?.status as SubscriptionStatus) ?? null)) return json(req, { error: "Not permitted" }, 403);

  const { data: company } = await who.admin.from("companies").select("status").eq("id", who.companyId).maybeSingle();
  // A suspended company cannot use the app, so it must not be able to pay for it.
  if (company?.status !== "active") return json(req, { error: "Not permitted" }, 403);

  const origin = Deno.env.get("APP_ORIGIN")!;
  const trial = trialDays(Boolean(sub));
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    payment_method_collection: "always", // card details are taken even though nothing is charged yet
    custom_text: { submit: { message: trial
      ? "Nothing is charged today. After 7 days you pay £29, then £29 every month until you cancel. Cancel from your Account page before the trial ends and you pay nothing."
      : "You pay £29 today, then £29 every month until you cancel from your Account page." } },
    line_items: [{ price: Deno.env.get("STRIPE_PRICE_ID")!, quantity: 1 }],
    client_reference_id: who.companyId,
    customer_email: who.email,
    subscription_data: { metadata: { company_id: who.companyId }, trial_period_days: trial },
    success_url: `${origin}/app/account?billing=done`,
    cancel_url: `${origin}/app/account?billing=cancelled`,
  // The same request returns the same Checkout page, so two tabs cannot create two subscriptions.
  }, { idempotencyKey: `checkout:${who.companyId}:${sub?.stripe_subscription_id ?? "first"}` });
  return json(req, { url: session.url });
});
