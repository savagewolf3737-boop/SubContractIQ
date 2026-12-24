# Week 1: connect the development project (DRAFT)

Cost: £0. Use the **development** Supabase project and invented data only.
Never send anyone your database password, access token or keys, including in screenshots.

## Before you start

- Node.js 22.12 or newer (`node -v`).
- A free Supabase project named `subcontractiq-dev` in London (Stage 0 guide, task 5).

## 1. Get the code

```
git clone https://github.com/savagewolf3737-boop/SubContractIQ.git
cd SubContractIQ
git checkout week-1-foundation
npm install
npm test
```

Every test should pass before you carry on.

## 2. Create your settings file

Copy `.env.example` to `.env.local`, in the same folder as `package.json`. Fill in both lines:

- `VITE_SUPABASE_URL`: the Project URL.
- `VITE_SUPABASE_ANON_KEY`: the **publishable** key (starts `sb_publishable_`). The setting keeps its
  old name. Never use the secret key (`sb_secret_`) or the service-role key.

`.env.local` is ignored by Git. Never commit it or paste it anywhere.

## 3. Create the database tables

```
npx supabase@3.6.0 login
npx supabase@3.6.0 init
npx supabase@3.6.0 link --project-ref YOUR_PROJECT_REF
npx supabase@3.6.0 projects list
npx supabase@3.6.0 db push --remote --dry-run
```

`YOUR_PROJECT_REF` is the short code in your dashboard address, after `/project/`.
**Stop here and check the target.** The linked project must be `subcontractiq-dev`, and the dry run
should list every file in `supabase/migrations/` (10 since week 2). Nothing has changed yet.
Only then run:

```
npx supabase@3.6.0 db push --remote
```

Without `--remote` the command looks for a local database instead. If any command shows an error,
stop, and send the error text (see "If a migration fails" in `supabase/migrations/README.md`).

`init` creates a few settings files in `supabase/`. Leave them uncommitted for now.

## 4. Authentication settings

In the dashboard, under Authentication:

- **Confirm email** is on.
- Minimum password length is 12.
- Site URL is `http://localhost:5173`.
- Redirect URLs include `http://localhost:5173/app/` and `http://localhost:5173/app/reset-password` (the app now lives under `/app`).

Supabase's built-in email only sends to members of your Supabase team, a few per hour.
Test with your own project email address. Adding `+a` or `+b` before the `@` may not be accepted.

## 5. Try it

```
npm run dev
```

Open http://localhost:5173/app/, then: create an account, confirm by email, log in, create a company,
log out, and reset your password.

Then add a subcontractor, add document records with past, near and far expiry dates, and check the
dashboard totals.

## 6. Company A and Company B on the real project

1. In the dashboard: Authentication, Users, Add user, Create new user. Make **two** users with
   invented addresses (for example `company-a@example.com` and `company-b@example.com`), different
   passwords of 12 or more characters, and **Auto Confirm User** ticked. No email is sent.
2. Run `npm run test:live` and follow the prompts. It asks you to run a little SQL in the dashboard's
   SQL Editor (dummy file details, then suspend and reactivate Company A).
3. It can be repeated. Each run adds its own `ISOLATION TEST` records (see `docs/ISOLATION-CHECK.md`).
   It only accepts `@example.com` accounts, and stops if a company holds anything else.
4. If it stops while Company A is suspended, run the SQL in `isolation-check-reactivate.sql`
   (created in your project folder, removed once the company is active again).

It tests the development project only. It does not cover a `member` (non-owner) user, or listing and
downloading files; the local tests cover the first, and no files exist yet. Until it has passed on the real
project, no table counts as complete.
