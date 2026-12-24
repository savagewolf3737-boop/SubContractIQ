# Pilot setup (owner runbook) — DRAFT

Goal: a first invited contractor using the **records-only** service (companies, subcontractors, documents' details and expiry dates). **No file uploads.** Budget: £0 unless you approve otherwise.

SubContractIQ tracks information the customer types in. It does not verify documents or certify compliance.

## Launch limitations (stated, not completed checks)

- No solicitor has reviewed the Terms or Privacy pages. Both are placeholders ("not published yet").
- No independent security review has been done.
- Malware scanning does not exist, so **uploads must stay off**. No upload code is wired into the app.
- No backup or restore test has been done. Supabase free projects are paused after 7 days of low activity.
- No monitoring or alerting.
- Founder and contact details on the website are placeholders.
- The real Supabase project has never been checked by `npm run test:live`.

## Step 1 — Development project (you run these; I never use your keys)

1. Apply the migrations (see `docs/WEEK-1-SETUP.md`): `npx supabase@3.6.0 db push --remote`.
2. Run `npm run test:live`. Expect `125 passed, 0 failed`. Report the output, not the credentials.
3. In the Supabase dashboard → Authentication:
   - URL Configuration: Site URL `http://localhost:5173/app/`; redirect URLs `http://localhost:5173/app/` and `http://localhost:5173/app/reset-password`.
   - Password minimum length: **12**.
   - Email: **Confirm email** on; **Secure password change** on.
4. Try signup, confirmation, login and reset using your own address (it must be a member of your Supabase organisation, see the email table).

`supabase/config.jsonc` has been updated to match. It is not pushed by anyone; the hosted settings above are changed by you in the dashboard.

## Step 2 — Invite-only

- Pilot project: turn **Allow new users to sign up** off in the dashboard.
- Leave `VITE_SIGNUP_OPEN` unset. The register page then shows "Access is by invitation", and the login page has no sign-up link.
- Invite with Dashboard → Authentication → Users → **Invite user**. The link signs them in and the app sends them to choose a password (12+ characters), then to company set-up.
- Leave `VITE_SHOW_DEV_BANNER` unset in production so the development banner is hidden.

## Email: options (verified from the providers' official pages; no prices checked)

| Option | Free allowance | Limits |
|---|---|---|
| Supabase built-in | none to buy | Only delivers to your Supabase organisation's team members; 2 messages/hour; not for production |
| Brevo | 300/day | Branding sticker on free emails; needs a domain you control for SPF/DKIM; gmail/yahoo senders are rejected or spam-filtered |
| Resend | 3,000/month, 100/day | Test domain sends only to your own account email; anyone else needs your own verified domain |

**Honest conclusion:** sending email to real customers needs a domain you control. That domain is the one unavoidable cost. I have not bought or assumed one.

### £0 pilot alternative (no email provider)

Owner creates the contractor's account in the dashboard (auto-confirm) with a temporary password and shares it by another channel. They change it in the app (Account → change password). Limit: password reset for that user is then a manual job for you. Do not send passwords by email.

## Cloudflare Pages settings

| Variable | Value |
|---|---|
| `VITE_SITE_URL` | your `*.pages.dev` address (build fails without it, by design) |
| `VITE_APP_ENABLED` | `true` only when you want the app reachable |
| `VITE_SIGNUP_OPEN` | leave unset (invite-only) |
| `VITE_SHOW_DEV_BANNER` | leave unset |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | URL and `sb_publishable_` key only. Never the `sb_secret_` key |

Use a separate Supabase project for real customers. Use the dev project for dummy data only. The production redirect URLs must be set in that project's dashboard.

## Cleanup

`deployment-trigger-2.txt` in the repo root is a leftover test file. Remove it when convenient.

## Admin panel (built, not yet applied or deployed)

Address: `/admin/` on the same site. It is closed (shows "not available") unless `VITE_ADMIN_ENABLED=true`. Security does not depend on that switch: every admin function in the database refuses anyone who is not listed in `platform_admins` **and** signed in with a two-step (aal2) session.

Owner steps (each one is yours to run; I have not touched your project):
1. Apply the two new migrations (`20261217160000_create_admin_panel.sql`, `20261217170000_create_company_subscriptions.sql`) with the same dry-run-then-push method as before.
2. Make sure the admin account is a normal confirmed user (for example your own address). In the SQL Editor run, once, with your admin address in place of `YOUR_ADMIN_EMAIL`:
   `insert into public.platform_admins (user_id) select id from auth.users where email = 'YOUR_ADMIN_EMAIL';`
3. Open `/admin/`, sign in, scan the QR code with an authenticator app, enter the code. Keep a second device or recovery codes. If you lose the only factor you are locked out of the panel (not of the database).
4. Admins see counts, company name, owner email, status, billing status and last activity. They cannot see subcontractor or document details. Suspend and reactivate need a written reason and are recorded in `admin_audit_events`.

Limit: the owner can always read the database from the Supabase dashboard. The panel's rules are a design control, not a technical impossibility, and the privacy notice must say so.

## Stripe £29/month (built, untested against Stripe)

Code: three Edge Functions in `supabase/functions/` (`stripe-checkout`, `stripe-portal`, `stripe-webhook`), the `company_subscriptions` table, and a Subscription box on the Account page for company owners. Card details never touch this code. **Nothing has run against Stripe.** Only the decision rules and database rules are tested locally.

Owner steps, in Stripe **test mode** first (no real money):
1. Create a Stripe account. No monthly fee is charged by Stripe for a standard account, but Stripe takes a fee per payment (check Stripe's current UK pricing yourself; I have not verified it).
2. In the Stripe dashboard (test mode) create a product "SubContractIQ" with a recurring price of £29.00 per month. Note its price ID (starts `price_`). Turn on the customer portal (Settings, Billing, Customer portal) with cancellation allowed.
3. Set these as Supabase function secrets (dashboard, Edge Functions, Secrets). Never put them in GitHub, in `.env`, or in a message to me: `STRIPE_SECRET_KEY` (test key), `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` (after step 5), `APP_ORIGIN` (the site's address, for example `https://your-site.pages.dev`).
4. Deploy: `npx supabase@3.6.0 functions deploy stripe-checkout stripe-portal` and `npx supabase@3.6.0 functions deploy stripe-webhook --no-verify-jwt`. The webhook must skip the Supabase login check because Stripe cannot send one; it is protected by Stripe's signature instead.
5. In Stripe, add a webhook endpoint `https://YOUR_PROJECT_REF.supabase.co/functions/v1/stripe-webhook` for the events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
6. Test with Stripe's test card `4242 4242 4242 4242` as a dummy company owner: subscribe, see "Active" on the Account page and "active" in the admin list, then cancel in the portal and see "canceled".

Not decided yet: whether an unpaid or cancelled company loses access. Today billing is shown but does not block access (use the admin Suspend control). Decide a grace period before taking real payments. Live mode needs your explicit approval and the launch blockers closed.
