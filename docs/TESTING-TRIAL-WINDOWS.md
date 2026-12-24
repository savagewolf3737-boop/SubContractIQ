# Testing the trial on Windows (development Supabase + Stripe test mode)

Never use project `fxwrgjquemzppxkytgpt` here: your launch notes show it is the live one.
Never paste a secret key into chat.

## 1. Install and check
1. Install Node.js 22 (22.12 or newer) from nodejs.org.
2. Right-click the ZIP, Extract All, into a NEW folder such as `C:\dev\sciq-trial`. Do not extract over your own copy.
3. Open PowerShell in the folder that contains `package.json`. Run one line at a time:

       node -v
       npm ci
       npm run typecheck
       npm test
       npm run build

   If PowerShell says scripts are disabled, type `npm.cmd` / `npx.cmd` instead.
   **Stop if any command fails** and send the error text.

## 2. Development Supabase project
1. Use your development project, or create a new free one. Its ref is the code after `/project/` in the dashboard address. Below it is `DEVREF`.
2. Run:

       npx supabase@3.6.0 login
       npx supabase@3.6.0 link --project-ref DEVREF
       npx supabase@3.6.0 db push --dry-run

3. Read the list. A project already up to date shows only `20261224210000_...`; a new one shows 14 files. Then:

       npx supabase@3.6.0 db push

## 3. Stripe (test mode or a sandbox only)
1. Product "SubContractIQ", recurring price £29.00 GBP monthly. Copy the `price_...` id.
2. Settings, Billing, Customer portal: allow updating payment methods and cancelling **at the end of the billing period**.
3. Billing settings for failed payments: after the last retry, cancel the subscription.
4. Add a webhook endpoint `https://DEVREF.supabase.co/functions/v1/stripe-webhook` with events
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
   Copy its `whsec_...` signing secret.

## 4. Secrets and functions
    notepad supabase\functions\.env.local

Put in (this file is git-ignored):

    STRIPE_SECRET_KEY=sk_test_...
    STRIPE_PRICE_ID=price_...
    STRIPE_WEBHOOK_SECRET=whsec_...
    APP_ORIGIN=http://localhost:5173

Then:

    npx supabase@3.6.0 secrets set --env-file supabase\functions\.env.local --project-ref DEVREF
    npx supabase@3.6.0 functions deploy stripe-checkout --project-ref DEVREF
    npx supabase@3.6.0 functions deploy stripe-portal --project-ref DEVREF
    npx supabase@3.6.0 functions deploy stripe-webhook --no-verify-jwt --project-ref DEVREF

## 5. Run the app
    Copy-Item .env.example .env.local
    notepad .env.local

Set only `VITE_SUPABASE_URL=https://DEVREF.supabase.co` and `VITE_SUPABASE_ANON_KEY=sb_publishable_...`. Leave the rest empty.

    npm run dev

Open http://localhost:5173/app/ . Leave sign-ups OFF: in the Supabase dashboard use Authentication, Users, Add user, tick Auto Confirm.

## 6. Test cases (use a new user and company for A, C and D)
| | Do | Expect |
|---|---|---|
| A | Create a company, try to add a subcontractor | Refused, with a prompt to start the trial |
| B | Account, start trial, card `4242 4242 4242 4242`, any future date and CVC | Checkout shows £0 due today. Account shows "Free trial" and the end date. Adding works |
| B2 | Manage subscription, cancel | "You will not be charged", access stays until the date |
| B3 | In Stripe, renew that subscription, then end its trial now | Status Active, £29 test payment, renewal date a month ahead |
| C | Start a trial with card `4000 0000 0000 0341`, then end the trial in Stripe | Payment fails, "Payment overdue", access stays during retries |
| C2 | In Stripe, cancel that subscription immediately | "Cancelled", records visible, changes refused |
| C3 | Subscribe again | No second trial: £29 due today |
| D | Press Back at Checkout | Not charged, still refused |
| E | Suspend a company in `/admin/` | Suspended screen offers the owner "Manage or cancel subscription" |

In Stripe, open the webhook endpoint and check every delivery shows 200.

## 7. Prove the server refuses, without the app
Use a company with no active subscription:

    $base = "https://DEVREF.supabase.co"
    $key = "sb_publishable_..."
    $body = @{ email = "TEST_EMAIL"; password = "TEST_PASSWORD" } | ConvertTo-Json
    $login = Invoke-RestMethod -Method Post -Uri "$base/auth/v1/token?grant_type=password" -Headers @{ apikey = $key } -ContentType "application/json" -Body $body
    $h = @{ apikey = $key; Authorization = "Bearer $($login.access_token)" }
    $acct = Invoke-RestMethod -Method Post -Uri "$base/rest/v1/rpc/my_account" -Headers $h -ContentType "application/json" -Body "{}"
    $row = @{ company_id = $acct.company_id; name = "Bypass test" } | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri "$base/rest/v1/subcontractors" -Headers $h -ContentType "application/json" -Body $row

The last command must fail with "A free trial or subscription is needed".

## Isolation check (`npm run test:live`)
It creates its own test companies, which are now new companies and so read-only. If it stops at the first
write, run this in the DEVELOPMENT SQL editor, which only matches those test companies,
then run it again:

    update public.companies set billing_required = false where name like 'ISOLATION TEST%';

## Rollback
1. Run `supabase/rollback/20261224210000_rollback.sql` in the SQL editor. The two new columns stay, so no data is lost.
2. Redeploy the functions and app from your previous copy.
The CLI will still list the migration as applied; to bring enforcement back, add a new migration.
