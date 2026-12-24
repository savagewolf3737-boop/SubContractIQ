# Launch guide: 19 December 2026

Status written after inspecting the actual project (not the older docs). Where something could not be checked from the project files it says so.

## What is verified (by me, in a clean copy of the project)

- Type check, 175 automated tests (the 170 you had + 5 new), production build and `npm audit` (0 vulnerabilities).
- The built website served by a local Cloudflare Workers runtime (Wrangler 4.176.0) using the new `wrangler.jsonc`: `/`, `/about/`, `/app/`, `/app/login`, `/app/reset-password`, `/admin/`, `/admin/anything` load; `/app` and `/admin` redirect to the slash version; unknown pages return a real 404; the security headers (CSP, HSTS, noindex on `/app` and `/admin`) are sent.
- No secret keys in the source or in the built files.

## What is NOT verified (cannot be checked from files)

- Anything on the live Cloudflare site, the live Supabase project, or Stripe.
- That your local folder matches this ZIP. Compare with the command in the chat.
- Stripe checkout, webhook and portal end to end. They have never run against Stripe.
- Email delivery, backups and restore, and any independent security review.

## Changes made on top of your ZIP

| File | Change |
|---|---|
| `wrangler.jsonc` (new) | Worker `site`, serves `./dist`, real 404 page. No Worker code. |
| `scripts/generate-site.mjs` + regenerated pages | Founder section removed (placeholder name/photo/bio). Pricing and FAQ now say invite-only, £29/month, cancel any time. About page updated. Terms and Privacy switch from "not published" to the full drafts once `OPERATOR` is filled in. |
| `scripts/legal.mjs` (new) | Draft Terms, refund/cancellation, subscription, privacy text. Drafts only. |
| `src/site/site.css` | Styling for the legal pages. |
| `supabase/functions/_shared/billing.ts` | A second checkout can no longer be started while a payment is awaiting confirmation (status `incomplete`). The ZIP's fix hid the button only on the return page. |
| `src/pages/AccountPage.tsx` | No Subscribe button while a payment is awaiting confirmation, even after a page reload. |
| Tests | `src/test/legal.test.ts` (new), plus updates to `site.test.ts`, `auth.test.tsx`, `supabase/tests/billing.test.ts`. |

`package.json` and `package-lock.json` are unchanged from the ZIP. **Keep your own copies** (yours already include Wrangler).

## Variables

| Where | Name | Value | Secret? |
|---|---|---|---|
| Cloudflare, build variables | `VITE_SITE_URL` | `https://site.subcontractiq.workers.dev` (no trailing slash) | public |
| | `VITE_SUPABASE_URL` | `https://fxwrgjquemzppxkytgpt.supabase.co` | public |
| | `VITE_SUPABASE_ANON_KEY` | the `sb_publishable_…` key | public |
| | `VITE_APP_ENABLED` | `true` | public |
| | `VITE_ADMIN_ENABLED` | `true` | public |
| | `VITE_SIGNUP_OPEN`, `VITE_SHOW_DEV_BANNER` | leave unset | |
| Supabase, Edge Function secrets | `STRIPE_SECRET_KEY` | restricted key | **secret** |
| | `STRIPE_PRICE_ID` | the £29/month price id | private |
| | `STRIPE_WEBHOOK_SECRET` | `whsec_…` from the Stripe webhook | **secret** |
| | `APP_ORIGIN` | same address as `VITE_SITE_URL` | private |

Changing a `VITE_` variable needs a new build (the values are baked in at build time). Function secrets are read when the function runs; no website rebuild.
Never commit `.env*` files, any Stripe key, or the `sb_secret_` / service-role key.

## Subscription access (known gap, decided not to automate today)

A cancelled, unpaid or failed customer keeps access. Billing status is recorded but does not switch access off. Automating it would reuse the company `status` switch that the admin also controls, so a webhook could wrongly re-enable a company an admin suspended, or lock out a paying customer if an event arrives late or out of order. Too risky to change on launch day with no way to test it against Stripe.

**Manual process for the first customers:** check `/admin/` (billing column) when you are told of a cancellation or a failed payment, and press Suspend with a written reason. Reactivate when they pay. Review the list at least weekly. Tell customers in writing that failed payment leads to suspension (Terms section 4 does).

## Onboarding the first contractor (registration stays closed)

1. Supabase dashboard, Authentication, Sign In / Providers: **Allow new users to sign up** = off.
2. Authentication, Users, **Add user, Create new user**: their email, a long random password, tick **Auto Confirm User**.
3. Tell them their password **by phone or in person, never by email or text**. They log in, are taken to company set-up, then change the password under Account.
4. Supabase's built-in email only reaches your own team members, so **password-reset emails will not reach customers**. Until a proper email provider is set up, a forgotten password is a manual job for you (Dashboard, Users, reset). A shared Gmail app-password SMTP is the quickest free option; it needs your father's decision and is not verified here.

## Test data in the production database

Two `@example.com` accounts (with known passwords) and two ISOLATION TEST companies exist. Before the first real customer: **disable or delete the two accounts and remove the test companies**. Nothing is deleted without your written approval; ask me for the exact steps and SQL when you approve.

## Stripe

- Functions: deploy `stripe-checkout` and `stripe-portal` normally and `stripe-webhook` with `--no-verify-jwt`.
- Webhook endpoint: `https://fxwrgjquemzppxkytgpt.supabase.co/functions/v1/stripe-webhook`
- Events to send: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
- Check the customer portal allows cancelling and updating the card.
- Test mode vs live: see the chat. Live mode means the first real £29 payment is the test; a refund in Stripe does not return Stripe's fee. Whatever mode is used, record what you actually saw.
- Stripe account, keys, refunds and live-mode activation belong to the legal business owner (your father).

## Legal and business: for your father

- The Terms and Privacy pages go live only when `OPERATOR` in `scripts/generate-site.mjs` has the legal owner's real name, trading address and email. Do not invent any of these.
- The drafts are AI-written and have not been reviewed by a solicitor. Read every line. Decisions inside them that are the owner's: 14-day first-payment refund, 30/90-day retention, VAT wording, the liability cap.
- A UK sole trader or company that handles personal information usually has to pay the ICO data protection fee unless exempt. Your father should check.
- Check that Supabase region in the dashboard matches the privacy text, which says only that data is hosted in Europe.

## Checklist

**Must do today (needs no approval beyond the owner doing it)**
- [ ] Compare local folder with this ZIP; merge the changed files.
- [ ] Set the five Cloudflare build variables; deploy.
- [ ] Open `/`, `/app/`, `/admin/`; refresh `/app/login` and `/admin/`.
- [ ] Supabase: Site URL and redirect URLs set to the live address; sign-ups off; password minimum 12.
- [ ] Admin login with MFA works.

**Needs explicit approval (yours/your father's)**
- [ ] Removing test accounts and companies.
- [ ] Stripe: live key use, webhook, any real payment or refund.
- [ ] Legal owner's details published; Terms/Privacy read and accepted.
- [ ] Any paid service (email, domain).

**Needs dashboard access I do not have**
- [ ] Cloudflare, Supabase and Stripe settings above.
- [ ] Confirming the live site works.

**Can safely wait**
- Automatic access control on payment status; file uploads; email reminders; public sign-up; independent security review (state the limitation to customers).
