# Customer service audit and shortest route to the first paying contractor (DRAFT)

Date: 16 December 2026. Branch inspected: `public-website` (working tree includes the uncommitted website redesign). Method: read the code, migrations and tests, and ran the whole suite. Nothing was changed except this document. Nothing was committed, pushed, merged or deployed.

## 1. The short answer

The customer app is a **complete, small, records-only product**: sign up, log in, create a company, add and edit subcontractors and document records, see calculated expiry status, a dashboard and filters. It is well covered by tests that run the **real database migrations in an in-memory PostgreSQL**. It has **never been run against a real Supabase project**, its login and email flows have only been tested with a fake sign-in client, and it still carries development wording. It cannot yet serve a real contractor, mainly because of **email delivery, legal pages, a production database, and a handful of small launch fixes**, not because of missing core features.

## 2. Evidence base

| Evidence | Result |
| --- | --- |
| `npm test` on this branch | 9 files, **118 tests passed, 0 failed, 0 skipped** |
| Typecheck, build, `npm audit` | clean, clean, 0 vulnerabilities |
| Real Supabase project | **Not tested.** The live script (`npm run test:live`, 125 checks) has never been run on the real development project. I cannot see whether the 10 migrations have been applied there. |

**What the tests really are** (this matters when reading the table below):
- `supabase/tests/*` (76 tests): the real migrations run in an in-memory PostgreSQL (PGlite), queried as a signed-in user, so grants and row-level security genuinely apply. This is strong evidence about the **database rules**. It is not Supabase's own services.
- `src/test/journey.test.tsx` (11 tests): the real screens, with a fake Supabase client that runs real SQL behind it (`src/test/db-client.ts`). Strong evidence for screens plus database rules together. The fake imitates only the calls the app makes.
- `src/test/auth.test.tsx` (10 tests): the file's own first line says "against a FAKE Supabase client. This does not test Supabase." It proves screen behaviour (redirects, messages), **not** real sign-up, confirmation emails, sessions or password-reset links.

## 3. Answers to your questions

### What customer-facing features are implemented?
Every route is in `src/App.tsx`.

| Feature | Where | Implemented |
| --- | --- | --- |
| Register, log in, log out, forgot and reset password | `pages/Register, Login, ForgotPassword, ResetPassword` | Yes |
| Company set-up after first login | `pages/Home.tsx` (calls `create_company`) | Yes |
| Suspended-company notice | `pages/Home.tsx` | Yes |
| Subcontractors: add, edit, search, archive and restore | `pages/Subcontractors, SubcontractorForm` | Yes |
| Documents: add, edit, archive and restore; 7 categories; issue and expiry dates | `pages/Documents, DocumentForm` | Yes (records only) |
| Status calculated from the expiry date (expired, expiring within 30 days, valid, no expiry), London time | database function `private.document_status` and view `document_overview` | Yes |
| Dashboard: six counts, "needs attention" list, empty state | `pages/Dashboard.tsx` | Yes |
| Filters: status, category, subcontractor, search; filters kept in the address | `pages/Documents.tsx` | Yes |
| Mobile layout for tables | `DocumentTable.tsx` | Yes |
| Account page: company, email, role, link to change password | `pages/AccountPage.tsx` | Minimal |
| Loads lists over 500 rows correctly | `data.ts` (`fetchAll`) | Yes, tested with 1,234 rows |
| Safe closed state when the app is switched off | `AppClosed.tsx`, `env.ts` | Yes |

### Which features genuinely work?
Evidence level A = tested with real SQL and real screens. B = tested only with a fake sign-in client. C = no test evidence.

| Area | Level | Evidence |
| --- | --- | --- |
| Subcontractor and document create, edit, archive, filter, dashboard, expiry status | A | `journey.test.tsx` (8 journey tests), `documents.test.ts` (12) |
| Company creation rule (needs a confirmed email, one company per user) | A (database) | `isolation.test.ts` "company creation" |
| Suspended company sees nothing | A | `isolation.test.ts` (9 tests) |
| Log in, log out, protected routes, redirects, error messages | B | `auth.test.tsx` |
| Real sign-up with emailed confirmation, real session handling, real reset link and redirect | **C** | never exercised against Supabase Auth |
| Everything in a deployed browser, on phone, against a real project | **C** | no end-to-end test exists |

### What uses dummy data or in-memory storage?
- **No data is hard-coded in the app.** Every list is read from the database through the Supabase client (`data.ts`, `auth.tsx`), and nothing is stored in the browser except Supabase's own session.
- The **tests** use in-memory PostgreSQL and invented rows.
- The **marketing site's dashboard picture** is a labelled illustration with sample data, not the app.
- The app currently **presents itself as a development build**: a yellow banner "Development environment. Dummy data only. Do not upload real documents." on every screen (`ui.tsx`) and the label "Company name (use an invented one)" (`pages/Home.tsx`).

### What is connected to Supabase?
In code, everything is wired and uses only these calls:
- Auth: `onAuthStateChange`, `signInWithPassword`, `signUp`, `signOut`, `resetPasswordForEmail`, `updateUser`.
- Functions: `rpc("my_account")`, `rpc("create_company")`.
- Tables and views: `subcontractors`, `documents`, `document_overview` (read, insert, update only; no delete).

The project connection comes from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `env.ts` refuses a secret key. **Not wired:** `document_files` and the storage bucket (there is no upload code), billing, reminders, any server-side function.
**Unverified:** whether the owner's development project has the migrations applied, and its remote Auth settings.

### Does authentication work?
- **The screens and rules: yes (B).** Gate logic, messages, 12-character password rule on the screens, same wording whether or not an address has an account.
- **The real thing: unproven (C).** No test has called Supabase Auth.
- **Known gaps:**
  - The 12-character minimum is enforced only in the screens. `supabase/config.jsonc` (committed, `f44ebda`) sets the server minimum to 6, so anyone calling the Auth API directly could set a 6-character password. The hosted project's setting has not been checked.
  - `supabase/config.jsonc` still lists the old redirect addresses (`http://localhost:5173/` and `/reset-password`); the app now lives under `/app/`.
  - Supabase's built-in email service only delivers to members of your Supabase organisation and is limited to 2 messages per hour; Supabase says it is not for production ([auth SMTP docs](https://supabase.com/docs/guides/auth/auth-smtp)). `create_company` refuses accounts with an unconfirmed email, so **no real contractor can complete sign-up until custom email sending is set up**. After enabling custom SMTP, the dashboard limit becomes 30 messages per hour.
  - No CAPTCHA and no sign-up gating. With public sign-up open, anyone can create an account and a company without paying.

### Are company accounts properly isolated?
**In the database, yes, with strong evidence, in an in-memory copy of the real migrations.**
- Row-level security is enabled on all 6 tables (`companies`, `company_memberships`, `subcontractors`, `documents`, `document_files`, `audit_events`) and each has policies. There is no delete policy or grant anywhere.
- The browser role gets column-level grants only (it cannot set `status`, `role` or move a record to another company). Composite foreign keys prevent linking a document to another company's subcontractor. The view uses `security_invoker`. The storage bucket is private with no policies.
- Tests: `isolation.test.ts` (47: reading, 10 cross-company write refusals, roles and privileged columns, anonymous visitors, suspended company, storage), `ownership.test.ts` (4), plus 2 "another company through the same screens" journey tests.
- **Not yet proven:** the same rules on the real Supabase project. That is what `npm run test:live` exists for, and it has not been run there. An independent security review is still outstanding (production blocker 2).

### What is still missing before a contractor can use this?
See section 5.

## 4. What is deliberately not in the product yet
File uploads (switched off by design, and the screens say so), reminder emails, team members (the database allows one company per user, owner role only), data export and deletion, billing, admin panel, account deletion, change of email address.

## 5. Gaps, prioritised

**A. Blocks any real contractor**
1. Prove it on a real Supabase project: apply migrations, run `npm run test:live`, and walk through the app in a browser (nothing has touched real Supabase yet).
2. Real email delivery: custom SMTP provider and a sending domain.
3. Production Supabase project on a paid plan. Free projects are paused after 7 days of inactivity ([Supabase docs](https://supabase.com/docs/guides/platform/free-project-pausing)), which Supabase says to avoid for production.
4. Legal: Terms, Privacy Notice and Data Processing Agreement reviewed by a solicitor, and links to them in the app (production blocker 1). Even in a records-only product, subcontractor names, emails and phone numbers are personal data.
5. Remove the development banner and invented-company wording from production builds.
6. Backups and one tested restore (production blocker 5).
7. Independent review of the database rules (production blocker 2).
8. Production deployment: Cloudflare Pages project, `VITE_SITE_URL`, `VITE_APP_ENABLED=true`, Supabase redirect URLs, server-side password minimum.

**B. Needed so the first customer is not harmed or confused**
9. Decide how first customers get in (see decision 1): invite-only is recommended until billing exists.
10. Terms and Privacy links and an acceptance checkbox at sign-up.
11. A support contact on the Account page and in the app footer.
12. A friendly failure screen for unexpected errors.

**C. Valuable soon after the first customer, not required to start**
13. Daily or weekly expiry email digest (the main retention feature).
14. Team members for one company.
15. Account page: change email, sign out everywhere.
16. Export of the document list (CSV), and a manual erasure procedure the owner can run.
17. Match the app's look to the new website.
18. A browser end-to-end test suite.

## 6. Shortest realistic route

Code work is the short part. The long poles are things only the owner can start: solicitor, reviewer, paid database, email provider and domain. **Start those in parallel on day one.**

| Step | Who | What | Done when | Spend |
| --- | --- | --- | --- | --- |
| M0 Prove it on real Supabase | Owner, with Claude's checklist | Apply the 10 migrations to the development project; set auth redirect URLs to `/app/` addresses; run `npm run test:live`; use the app locally with two dummy accounts | `125 passed, 0 failed`; sign-up, confirmation, login, reset and the dashboard confirmed in a real browser | £0 |
| M1 Customer-ready app | Claude | Items 5, 10, 11, 12 and, if chosen, invite-only mode; update tests; no database change | Tests pass; production build shows no development wording; new screens covered | £0 |
| M2 Start the slow items (in parallel with M0 and M1) | Owner | Solicitor engaged; reviewer identified; choose email provider and domain; choose backup destination; approve production budget | Each item has an owner, a quote and a date | Approval needed |
| M3 Production-like dry run | Owner and Claude | New production project (London), migrations applied from files, secrets in dashboards only, Cloudflare deployment, real email delivery, `test:live` against production with dummy companies, one restore test | Go-live checklist steps 2 to 9 ticked | Paid plan, domain, email |
| M4 First contractor | Owner | Legal pages published, review findings fixed, invite the contractor, onboard by hand, invoice manually | Checklist steps 10 to 13 | Legal and review |
| M5 Next: your agreed order | Claude | Admin panel, then Stripe, then launch checks, then marketing | As in the separate plan | Per plan |

Notes on the route:
- **Uploads and malware scanning are not on the shortest path.** A records-only launch needs no scanner. This is only possible if the owner re-scopes production blocker 4 to "required before uploads are switched on" and the privacy notice says no files are stored. Decision 2.
- **Stripe and the admin panel are not needed for customer number one.** `GO-LIVE-CHECKLIST.md` step 13 already allows a manual invoice, and a company can be suspended with one SQL statement. Your agreed order (admin, then Stripe) is unchanged; this only means they do not delay the first contractor if you choose to start earlier.
- I cannot give honest calendar dates. The code in M1 is a few days. The dates for M2 to M4 depend on the solicitor, the reviewer and your approvals.

## 7. Decisions needed from the owner
1. **Access model for first customers.** Invite-only (recommended: turn public sign-up off, invite each contractor, no unpaid sign-ups) or open sign-up (needs billing gating first).
2. **Records-only launch.** Approve changing production blocker 4 so it applies only when uploads are enabled.
3. **Email provider and domain.** Supabase lists Resend, AWS SES, Postmark, Twilio SendGrid, ZeptoMail and Brevo as options. Free tiers, limits and prices must be checked before choosing, and a domain is needed so messages are authenticated.
4. **Production budget.** The Supabase Pro price and the other costs have not been verified in this document. A comparison comes before any purchase.
5. **Solicitor and reviewer.** Who, and when to start.
6. **Server-side minimum password length** in production (recommended 12, matching the screens).

## 8. What I did not do
I did not run anything against Supabase, change code, edit migrations, touch `supabase/config.jsonc`, commit, push or deploy. Prices for paid services were not checked because that source could not be retrieved in this session.
