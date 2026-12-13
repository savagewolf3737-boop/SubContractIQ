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

Copy `.env.example` to `.env.local`. Paste in the project URL and the **anon** (or "publishable") key
from the Supabase dashboard. Never the service-role or secret key.

## 3. Create the database tables

```
npx supabase@latest login
npx supabase@latest init
npx supabase@latest link --project-ref YOUR_PROJECT_REF
npx supabase@latest db push --linked --dry-run
npx supabase@latest db push --linked
```

`YOUR_PROJECT_REF` is the short code in your dashboard address, after `/project/`.
The dry run should list every file in `supabase/migrations/` (10 since week 2) and change nothing.
If you already applied the first 8, pull the latest code (`git pull`) and run the last two commands
again: only the 2 new files are listed. If any command shows an error,
stop, and send the error text (see "If a migration fails" in `supabase/migrations/README.md`).

`init` creates a settings file in `supabase/`. It holds no secrets, but tell Claude before committing it.

## 4. Authentication settings

In the dashboard, under Authentication:

- **Confirm email** is on.
- Minimum password length is 12.
- Site URL is `http://localhost:5173`.
- Redirect URLs include `http://localhost:5173/**`.

Supabase's built-in email only sends to members of your Supabase team, a few per hour.
Test with your own project email address. Adding `+a` or `+b` before the `@` may not be accepted.

## 5. Try it

```
npm run dev
```

Open http://localhost:5173, then: create an account, confirm by email, log in, create a company,
log out, and reset your password.

Then add a subcontractor, add document records with past, near and far expiry dates, and check the
dashboard totals.

## 6. Company A and Company B on the real project

This needs two email addresses that can receive mail. Add the second as a member of your Supabase
organisation, or wait until a separate email service is approved. Claude will provide the check script.
Until it has passed on the real project, no table counts as complete.
