// Opens Stripe's customer portal (update card, cancel) for the owner of a subscribed company.
import { callerOwnership, cors, json, missingSecrets, stripe } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  const missing = missingSecrets(["STRIPE_SECRET_KEY", "APP_ORIGIN"]);
  if (missing.length) return json(req, { error: `Billing is not configured: ${missing.join(", ")}` }, 500);
  const who = await callerOwnership(req);
  if (!who || !who.companyId || who.role !== "owner") return json(req, { error: "Not permitted" }, 403);
  const { data: sub } = await who.admin.from("company_subscriptions").select("stripe_customer_id").eq("company_id", who.companyId).maybeSingle();
  if (!sub) return json(req, { error: "No subscription" }, 404);
  const session = await stripe().billingPortal.sessions.create({
    customer: sub.stripe_customer_id,
    return_url: `${Deno.env.get("APP_ORIGIN")}/app/account`,
  });
  return json(req, { url: session.url });
});
