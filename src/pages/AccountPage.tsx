import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { useAuth, type Account } from "../auth";
import { useLoad } from "../useLoad";
import { linkClass, Message, Page, panel, smallButton } from "../ui";

const PLAN = "SubContractIQ, £29 per month";
const LABELS: Record<string, string> = {
  active: "Active", trialing: "Free trial", past_due: "Payment overdue", unpaid: "Unpaid",
  canceled: "Cancelled", incomplete: "Awaiting payment confirmation", incomplete_expired: "Expired", paused: "Paused",
};

const day = (value: string | number) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const inSevenDays = () => day(Date.now() + 7 * 24 * 60 * 60 * 1000);

function renewalText(status: string, end: string | null, cancelling: boolean): string {
  if (!end) return "";
  if (status === "trialing") {
    return cancelling
      ? `Cancelled. You will not be charged. You keep access until ${day(end)}.`
      : `Your free trial ends on ${day(end)}. £29 is taken then and every month after. Cancel before that date to pay nothing.`;
  }
  if (status === "active") {
    return cancelling
      ? `Cancelled. No further payments. You keep access until ${day(end)}.`
      : `Renews on ${day(end)} at £29. Cancel any time before then to stop the next payment.`;
  }
  return "Your last payment did not go through. Please update your card.";
}

function Billing() {
  const { client } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const sub = useLoad(useCallback(async () => {
    const { data, error } = await client.rpc("my_subscription");
    if (error) throw new Error(error.message);
    return (data as { status: string; current_period_end: string | null }[])[0] ?? null;
  }, [client]));

  const access = useLoad(useCallback(async () => {
    const { data } = await client.rpc("my_access");
    return (data as { has_subscribed?: boolean; cancel_at_period_end?: boolean }[] | null)?.[0] ?? null;
  }, [client]));

  // Returning from Stripe: the payment is confirmed by Stripe's webhook a few seconds later, so check again
  // for up to ~45 seconds instead of showing a stale "Not subscribed".
  const [params] = useSearchParams();
  const justPaid = params.get("billing") === "done";
  const confirmed = !!sub.data && sub.data.status !== "incomplete";
  const reload = sub.reload;
  useEffect(() => {
    if (!justPaid || confirmed) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      void reload();
      if (tries >= 15) clearInterval(timer);
    }, 3000);
    return () => clearInterval(timer);
  }, [justPaid, confirmed, reload]);

  async function go(fn: "stripe-checkout" | "stripe-portal") {
    setError(null);
    const { data, error } = await client.functions.invoke(fn);
    if (error || !data?.url) return setError("Billing is not available right now. Please try again later.");
    window.location.assign(data.url);
  }

  const live = sub.data && ["active", "trialing", "past_due", "unpaid", "paused"].includes(sub.data.status);
  // A paid checkout whose confirmation is still arriving: never offer a second checkout.
  const awaiting = sub.data?.status === "incomplete";
  return (
    <section className={`${panel} mt-4 max-w-xl p-5 text-sm`} aria-labelledby="billing-heading">
      <h2 id="billing-heading" className="mb-2 font-medium">Subscription</h2>
      {error && <Message kind="error">{error}</Message>}
      {justPaid && !confirmed && <Message kind="info">Thank you. We are confirming your payment with Stripe. This page updates by itself.</Message>}
      {params.get("billing") === "cancelled" && <Message kind="info">Checkout was cancelled. You have not been charged.</Message>}
      {sub.error ? <p>Could not load your subscription status.</p> : sub.data === undefined ? <p role="status">Loading…</p> : (
        <>
          <p className="mb-3">
            {PLAN}. Status: <strong>{sub.data ? LABELS[sub.data.status] ?? sub.data.status : "Not subscribed"}</strong>
          </p>
          {live && <p className="mb-3">{renewalText(sub.data!.status, sub.data!.current_period_end, access.data?.cancel_at_period_end === true)}</p>}
          {!live && !awaiting && (
            <p className="mb-3">
              {access.data?.has_subscribed
                ? "You pay £29 today, then £29 every month until you cancel."
                : `Card details are required. Nothing is charged today. Your first £29 payment is taken after 7 days (on ${inSevenDays()} if you start today), then monthly until you cancel. Cancel before then and you pay nothing.`}
            </p>
          )}
          {live ? (
            <button type="button" className={smallButton} onClick={() => void go("stripe-portal")}>Manage or cancel subscription</button>
          ) : awaiting || (justPaid && !confirmed) ? (
            // No Subscribe button while a just-completed payment is being confirmed, so nobody subscribes twice.
            awaiting && !justPaid ? <p>Your payment is being confirmed. If this status does not change within a few minutes, please email us before trying again.</p> : null
          ) : (
            <button type="button" className={smallButton} onClick={() => void go("stripe-checkout")}>{access.data?.has_subscribed ? "Subscribe, £29 per month" : "Subscribe: start 7-day free trial"}</button>
          )}
          <p className="mt-3 text-xs text-slate-600">Payments are handled by Stripe. SubContractIQ never sees your card details.</p>
        </>
      )}
    </section>
  );
}

export default function AccountPage() {
  const { session } = useAuth();
  const { company_name, role } = useOutletContext<Account>();
  return (
    <Page title="Account">
      <dl className={`${panel} max-w-xl p-5 text-sm`}>
        <dt className="font-medium">Company</dt>
        <dd className="mb-3">{company_name}</dd>
        <dt className="font-medium">Email</dt>
        <dd className="mb-3">{session?.user.email}</dd>
        <dt className="font-medium">Role</dt>
        <dd>{role}</dd>
      </dl>
      {role === "owner" && <Billing />}
      <p className="mt-4 text-sm"><Link className={linkClass} to="/reset-password">Change password</Link></p>
    </Page>
  );
}
