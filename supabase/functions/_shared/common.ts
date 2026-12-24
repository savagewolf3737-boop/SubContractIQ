// Shared by the billing functions. Secrets come from Supabase function secrets, never from the browser or the repository.
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

export const stripe = () => {
  const key = Deno.env.get("STRIPE_SECRET_KEY")!;
  // Live keys are refused until the owner deliberately sets STRIPE_ALLOW_LIVE=true.
  if (!key.includes("_test_") && Deno.env.get("STRIPE_ALLOW_LIVE") !== "true") throw new Error("Live Stripe key refused");
  return new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
};
export const serviceClient = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/** Names (never values) of required secrets that are not set, so a half-configured deployment fails clearly. */
export const missingSecrets = (names: string[]) => names.filter((n) => !Deno.env.get(n));

export const cors = (req: Request) => {
  // Only the app's own address may call these functions from a browser.
  const allowed = Deno.env.get("APP_ORIGIN") ?? "";
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": origin === allowed ? origin : "",
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Vary": "Origin",
  };
};
export const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

/** The signed-in caller and the company they own, or null. */
export async function callerOwnership(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  const admin = serviceClient();
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return null;
  const { data: m } = await admin.from("company_memberships").select("company_id, role").eq("user_id", u.user.id).maybeSingle();
  return { admin, userId: u.user.id, email: u.user.email ?? undefined, companyId: m?.company_id as string | undefined, role: (m?.role as string | undefined) ?? null };
}
