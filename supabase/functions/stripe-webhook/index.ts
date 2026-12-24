// Receives Stripe events. Deploy with --no-verify-jwt: Stripe cannot send a Supabase login,
// so the Stripe signature is the check. Anything unsigned or badly signed is refused.
import { isStale, planFromEvent } from "../_shared/billing.ts";
import { missingSecrets, serviceClient, stripe } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (missingSecrets(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]).length) return new Response("Billing is not configured", { status: 500 });
  const signature = req.headers.get("stripe-signature");
  if (req.method !== "POST" || !signature) return new Response("Bad request", { status: 400 });
  let event;
  try {
    event = await stripe().webhooks.constructEventAsync(await req.text(), signature, Deno.env.get("STRIPE_WEBHOOK_SECRET")!);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  // Stripe can deliver events late or out of order, so act on the subscription as it is now.
  let current: unknown = event;
  if (event.type.startsWith("customer.subscription.")) {
    const latest = await stripe().subscriptions.retrieve((event.data.object as { id: string }).id);
    current = { type: "customer.subscription.updated", data: { object: latest } };
  }
  const update = planFromEvent(current as never);
  if (update) {
    const { data: stored, error: readError } = await serviceClient().from("company_subscriptions")
      .select("stripe_subscription_id").eq("company_id", update.companyId).maybeSingle();
    if (readError) return new Response("Could not read", { status: 500 });
    if (isStale(update, stored?.stripe_subscription_id ?? null)) return new Response("ok");
    // A completed checkout only creates the row: it never overwrites a status the subscription events already set.
    const firstSight = event.type === "checkout.session.completed";
    const { error } = await serviceClient().from("company_subscriptions").upsert({
      company_id: update.companyId,
      stripe_customer_id: update.customerId,
      stripe_subscription_id: update.subscriptionId,
      status: update.status,
      current_period_end: update.currentPeriodEnd,
      ...(update.cancelAtPeriodEnd === undefined ? {} : { cancel_at_period_end: update.cancelAtPeriodEnd }),
    }, { onConflict: "company_id", ignoreDuplicates: firstSight });
    if (error) return new Response("Could not save", { status: 500 }); // Stripe will retry
  }
  return new Response("ok");
});
