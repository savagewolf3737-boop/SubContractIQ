# Implementation plan: the SubContractIQ service and the private admin panel (DRAFT)

Status: PLAN ONLY. Nothing in this document has been built, bought or approved. Nothing here changes the public website, which is being reviewed separately.

It builds on the existing rules in `PRODUCTION-BLOCKERS.md`, `GO-LIVE-CHECKLIST.md`, `SUPPORT-ACCESS-POLICY.md`, `SECRETS.md`, `MFA-RECOVERY.md`, `ERASURE-OUTLINE.md` and `EXPORT-RESTORE-OUTLINE.md`. Where this plan and those documents disagree, those documents win until the owner decides otherwise.

---

## 1. Where we are today

| Area | State |
| --- | --- |
| Public website | Built and tested locally on branch `public-website`; awaiting owner review. Not deployed. |
| Database (10 migrations) | Written, with row-level security. Tested in memory (PGlite) with Company A and B isolation tests. Not yet applied to the real development project by the owner. |
| Live isolation script (`npm run test:live`, 125 checks) | Written and run only against a local imitation. Never run on the real project. |
| App: sign-up, login, password reset, company creation, subcontractors, documents, calculated expiry status, dashboard, filters | Built and tested against the in-memory database. Not yet tested against the real Supabase project in a browser. |
| Closed in production | The app only opens when `VITE_APP_ENABLED=true`. |
| Not built | File upload and download, malware scanning, reminder emails, notification preferences, account export and erasure, billing, admin panel, end-to-end browser tests, monitoring, production environment. |
| Production blockers | All 5 open (solicitor, independent security review, approved budget, malware scanning, export and restore destination). |

## 2. Rules that apply to everything below

- Company A must never see Company B's information. Every new table and function gets row-level security and an isolation test before anything else uses it.
- No service-role key, database password or any secret in the browser, in GitHub or in `VITE_` variables.
- Dummy data only until every production blocker is closed and the owner approves.
- Every migration is a new file. Existing migrations are never edited.
- Payments stay in Stripe test mode until the owner approves live mode in writing.
- Nothing paid or irreversible happens without the owner's explicit approval (listed in section 5).
- Each milestone ends with a report: files changed, tests run, results, what is outstanding. Only tested things are described as working.
- The product tracks what the customer enters. It does not verify documents or certify compliance. The website and the app must keep saying so.

---

## 2a. Coverage map: every required topic, where it stands, where it is planned

| Topic | What exists now (tested only against the in-memory database) | What is still to do | Planned in |
| --- | --- | --- | --- |
| Customer accounts | Sign-up, login, password reset, company creation; roles `owner` and member | Real email sending, account page, change email and password, optional MFA | S1 |
| Company isolation | RLS on every table; `my_company_ids()` helper; composite keys that stop cross-company links; suspended companies see nothing; 99+ tests including Company A and B; live script of 125 checks written | Run the live script on the real dev project; repeat for every new table; repeat on production with dummy companies | S0, every milestone, S7 |
| Subcontractor management | Add, edit, archive, search | Invite colleagues to a company (member management), if wanted | Optional after S1 |
| Document uploads | Document records only; storage bucket is private with no browser access; uploads disabled | Controlled upload, limits, malware scanning, scanned-only download | S2 |
| Expiry tracking | Status calculated in the database (London time); dashboard; filters | Reminder emails and preferences | S3 |
| Admin permissions | Nothing built. Policy fixed in `SUPPORT-ACCESS-POLICY.md` | Whole admin panel, database-enforced | Part B |
| Stripe subscriptions, £29/month | Nothing built | Test-mode checkout, webhooks, entitlement, portal | S4 |
| Security | Secrets rules, MFA recovery policy, no service key in browser, strict CSP on the website, RLS | Independent review, malware scanning, rate limits, monitoring | Section 3a, S2, S6, S7 |
| Testing | Unit and database tests, two-company isolation tests, snapshot-based live script | End-to-end browser tests, admin tests, billing tests, upload tests | Section 3a, S6 |

## 2b. The £0 initial budget: what is realistic

The target is to spend **£0 until the first real customer is ready**, and then only what the production blockers require. Honest split:

| Realistically £0 now | Why | Limit to remember |
| --- | --- | --- |
| Development of everything in S0 to S6, including billing in Stripe test mode | Free GitHub private repo, free Supabase development project, free local tools, Stripe test mode has no fees | Supabase free projects pause when idle and have no backups, so they are for dummy data only |
| Public website and (later) the app on a free `*.pages.dev` address | Cloudflare Pages free plan | No custom domain until approved; free-plan limits to be checked before launch |
| Admin panel | Same free Supabase project and a second free Pages project | Free access-gate features and limits to be verified |
| Reminder emails during development | Supabase built-in email for team members, or a local mail catcher | Cannot reach real customers; a sending provider is required before launch |
| Malware scanning design and tests | ClamAV is free open-source software | Needs somewhere to run, which may cost money; to be compared in S2 |
| Pilot with a very small number of friendly users on dummy or consented data | Possible only if the owner decides the risk is acceptable | Not allowed for real customer documents while blockers are open |

| Not realistically £0 before real customers | Reason |
| --- | --- |
| Solicitor review of Terms, Privacy Notice, DPA and retention | Production blocker 1; cannot be skipped for real customer data |
| Independent security review | Production blocker 2 |
| Paid database plan with backups, in London | Production blocker 3; free plan has no backups and pauses |
| Email sending provider at launch volume | Free tiers may cover very low volume; limits and processing locations to be verified |
| Independent backup destination | Production blocker 5; a free option may exist but must be chosen and tested |
| Domain name | Optional for a pilot (a `pages.dev` address works), expected for a business |
| Stripe live-mode fees | No monthly fee is assumed, but per-payment fees (and any billing fee) are deducted from revenue; to be verified |

Principle: development stays at £0. Each spend is proposed with a comparison of cost, processing location and alternatives, and happens only after the owner approves. The cheapest safe route is to spend last on the items that are needed first at go-live.

---

## 3. Part A: the service

Size is relative: S = a few days, M = about a week, L = more than a week. These are rough guides, not promises.

### S0. Close out the current work (S)
Owner actions plus review:
1. Review and approve the website; decide how to bring `public-website` and `week-1-foundation` together (they differ by one Supabase-config commit).
2. Apply the 10 migrations to the **development** Supabase project, then run `npm run test:live`. Expected: `125 passed, 0 failed`.
3. Update the Supabase redirect URLs for `/app/` (see `WEBSITE.md`).
4. Try the app in a browser against the development project with dummy data.

Done when: live isolation check passes on the dev project and the owner has used the app end to end.

### S1. Sign-in and account hardening (M)
- Custom email sending (Supabase's built-in email only reaches team members and is rate-limited, so real customers cannot receive confirmation or reset emails without it). Needs a provider decision and approval.
- Confirmation and reset email wording; password rules (currently 6 locally by the owner's choice; decide the production minimum).
- Account page: change email, change password, sign out everywhere.
- Rate limits and error wording that do not reveal whether an email has an account.
- Optional MFA for company owners (decision).

Done when: sign-up, confirmation, reset and change-email work with a real email provider in the development project, and tests cover the failure paths.

### S2. Secure file upload and download (L), production blocker 4
- Private storage bucket already exists with no browser policies. Uploads go through a controlled path (signed upload URL issued by a database function that checks company membership and limits).
- Limits: file types, size, count per document, per-company storage cap.
- Every file starts as `pending`. It cannot be downloaded until it is `clean`. Infected or failed files are `rejected`.
- Malware scanning: compare ClamAV on a small server against a managed scanning service (cost, where data is processed, maintenance). The comparison and a recommendation come first; the owner approves before anything is bought.
- Download only through short-lived signed URLs, issued after a membership check, and logged.
- Tests: Company B cannot upload to, list or download Company A's files; a harmless industry test string is refused; a `pending` file cannot be downloaded.

Done when: the malware-scanning test passes and a restore test shows files come back.

### S3. Expiry reminder emails and notification preferences (M)
Depends on S1 email.
- A daily scheduled job (London time) finds documents entering 30, 14 and 7 days before expiry and on expiry.
- Per-user preferences (which reminders, on/off) and a one-click unsubscribe.
- A delivery log (IDs and counts, not document names) so duplicates are never sent and failures are visible.
- Reminders only go to members of the company that owns the document.
- When this ships, remove the "Planned" badge on the website's "Get Reminders" card and update the FAQ.

Done when: tests prove the right documents trigger the right reminder exactly once, and that nothing is sent across companies.

### S4. Billing with Stripe, £29/month (L)
Test mode only until approval.
- One product and price in Stripe test mode. Checkout for new subscriptions, customer portal for changes and cancellation.
- A webhook handler (server-side function, signature verified, idempotent) updates a `subscriptions` table: company, Stripe customer and subscription IDs, status, period end. No card details ever touch our systems.
- Access rule: an active or trialing subscription gives access. A lapsed one moves the company to a read-only state with a clear message, never silent data loss. Decide the grace period.
- Keep billing state separate from `companies.status` (`active` / `suspended`), which stays an administrative control.
- Open questions for the owner and an accountant: VAT, invoices and receipts, refund policy, trial or no trial. Stripe's own fees for UK cards and for Stripe Billing have not been verified here; an earlier estimate of about 64p per £29 card payment excluded any billing fee.
- The website pricing card changes from "Not available to buy yet" only after live mode is approved.

Done when: test-mode sign-up, payment, cancellation, failed payment and webhook replay all behave correctly in automated tests and a manual run.

### S5. Data lifecycle: export, erasure, retention, restore (M to L), production blocker 5
- Company data export (follows `EXPORT-RESTORE-OUTLINE.md`).
- Erasure procedure with a dry run, an MFA-protected administrator trigger and an audit entry (follows `ERASURE-OUTLINE.md`). Retention periods need solicitor approval.
- An independent backup destination chosen by the owner, and one full restore test into a scratch project.

### S6. Quality and operations (M)
- End-to-end browser tests for the main journeys (sign up, create company, add subcontractor, add document, filters, dashboard) and for access denial between two companies.
- Automated checks on every push (type check, tests, build, secret scan). Free-plan limits for a private repository need verifying.
- Error monitoring and uptime checks (free options to be compared; some may process data outside the UK, which must be listed in `SUBPROCESSOR-REGISTER-DRAFT.md`).
- Deploy the app to Cloudflare Pages with `VITE_APP_ENABLED=true` only for the approved environment.

### S7. Launch gate (the 13 steps of `GO-LIVE-CHECKLIST.md`)
New production Supabase project in London on a paid plan with backups, production secrets entered only in dashboards, administrator created with two MFA factors, live isolation test with dummy companies, restore test, malware scanning, domain and email authentication, solicitor-reviewed legal pages, independent security review, tested erasure, then the first customer with a manual invoice. The development project is never promoted.

### S8. First customers and feedback
Onboard a small number of friendly customers, watch support load and errors, and decide what to build next from real use.

### Suggested order
S0 → S1 → Admin panel phases 1 and 2 (Part B) → S4 in test mode → S2 → S3 → S5 → S6 → S7 → S8.
Reasons: sign-in and email unblock everything customer-facing; the admin panel's suspend and overview tools are needed before billing exists; uploads and scanning are the largest risk and a launch blocker, so they get the most time; the launch gate comes last because most blockers need owner decisions and money that can run in parallel from the start (solicitor, reviewer, budget).

---

## 3a. Security and testing strategy (applies to every milestone)

**Security layers, in the order they protect a customer's data**
1. Database: row-level security on every table, `security definer` helpers in a private schema, column-level grants, composite foreign keys, audit triggers. This is the real boundary; the interface is not trusted.
2. Storage: private bucket, no browser policies, access only through short-lived signed URLs issued by checked functions, scanned files only.
3. Secrets: only the public publishable key in the browser. Service-role key, Stripe secret key and webhook secret live only in server-side function secrets and the password manager (`SECRETS.md`).
4. Web: strict content security policy and security headers, no inline scripts, app and admin on separate deployments, `noindex` on the private areas.
5. Accounts: confirmed email, rate limits, MFA for administrators enforced in the database, MFA recovery rules for the owner's own provider accounts.
6. Process: secret scan before each commit, dependency audit, independent security review before real data.

**Test types**
| Test | Tool | Runs | Proves |
| --- | --- | --- | --- |
| Database tests | In-memory PostgreSQL (PGlite) | Every `npm test` | RLS, grants, functions, audit, Company A and B isolation |
| Interface tests | Vitest with the same real SQL behind a fake client | Every `npm test` | Journeys work and show the right errors |
| Live isolation script | `npm run test:live` against the real development project | Before each release and after each migration | The deployed database really enforces isolation (never run on production data) |
| Website tests | Builds the site and inspects it | Every `npm test` | SEO, headers, placeholders, forbidden claims, generator is in sync |
| End-to-end browser tests (new) | Playwright, dummy data | S6 and before release | Real browser journeys and two-company denial |
| Billing tests (new) | Stripe test mode, replayed webhook events | S4 | Correct access for paid, lapsed, cancelled, repeated events |
| Upload tests (new) | Harmless industry malware test string | S2 | Infected files refused; pending files not downloadable |
| Admin tests (new) | PGlite plus live script | Part B | Only administrators with MFA get only approved fields, every call audited |

**Rules for tests**: a security test is never weakened, deleted or skipped to make a run pass. A failing test is fixed in the code, or the test is corrected with the reason written down. Each milestone report lists what was run and the exact results.

---

## 4. Part B: the private admin panel

### Purpose
Let the owner run the service safely: see how it is doing, help a customer, suspend or reactivate a company, and later trigger an erasure, without anyone browsing customer records.

### What it must never do (from `SUPPORT-ACCESS-POLICY.md`)
- Show document names, files or subcontractor details.
- Let an administrator sign in as a customer, or read customer tables directly.
- Be reachable by anyone who is not a registered platform administrator.

Platform administrators see **counts, dates, status and storage totals**. Whether company name and owner email may be shown for support is a decision for the owner (and the solicitor, for the privacy notice); the default in this plan is to show them, because support is impossible without knowing which company is being discussed.

### Honest limitation
The owner can always reach the database and files through the Supabase dashboard. The admin panel's rules are therefore a design and policy control, not a technical impossibility, and the privacy notice must say so (already stated in the support access policy).

### Architecture (recommended)
- **Separate from the customer app.** Its own entry and its own deployment (a separate Cloudflare Pages project on its own address, for example an `admin.` subdomain), with its own strict content security policy, `noindex`, and no link from the public site. A bug in the public site or customer app cannot then expose it. Putting an extra Cloudflare access gate in front (a free tier exists; its limits must be checked) is optional defence in depth.
- **No new secret in the browser.** The admin panel uses the same public Supabase key as the app. It gets its power only from database functions, never from a privileged key.
- **Admin identity lives in the database.** A `platform_admins` table (user ID, created date). Rows are inserted only by the owner through SQL or a migration, never from any screen. There is no admin sign-up route.
- **Every admin read and write goes through `security definer` functions** in a private schema. Each function first checks that the caller is a platform administrator **and** has a multi-factor (AAL2) session, in the database itself and not just in the interface. Each returns only the allowed fields.
- **Every call is audited.** An `admin_audit_events` table records who, what, which company, the written reason for any change, and the time. It follows the existing audit rule: no update or delete rights for anyone, and it holds IDs and counts, never names or contents.
- **Customer protections stay as they are.** No new policy or grant on customer tables. The customer isolation tests keep passing unchanged.

### Screens, in phases

| Phase | Screens | Notes |
| --- | --- | --- |
| P1 Overview | Sign-in with MFA; counts of companies (active, suspended), subcontractors, documents, storage used, new sign-ups per week | Read-only. Smallest useful panel. |
| P2 Companies | Company list and detail: company name, owner email (if approved), created date, status, subscription state, subcontractor and document counts, last activity date | Read-only. |
| P3 Controls | Suspend and reactivate a company, with a mandatory written reason; the existing `companies.status` already stops members seeing data | Every action audited. Confirmation step. |
| P4 Billing view | Read-only subscription status synced from Stripe | After S4. |
| P5 Lifecycle | Start an erasure (dry-run counts first, recent MFA, reason) and view the audit trail | After S5. |
| Later, only if needed | Customer-approved, time-limited, logged support access to a company's records | Not planned; the policy requires it to be approved by the customer, limited in time and revocable. |

### Tests required before any phase is accepted
- A customer user, a user with no role and an anonymous caller are all refused by every admin function.
- A platform administrator without a multi-factor session is refused.
- A platform administrator cannot read documents, subcontractors or files, directly or through any function.
- Admin functions return no field outside the approved list.
- Every admin call writes exactly one audit row; the audit table cannot be changed or deleted.
- Suspend and reactivate work, are reversible, need a reason, and a suspended company's members see nothing.
- Customer isolation tests and the live Company A and B script still pass unchanged.
- The admin build contains no secret and is `noindex` with its own security headers.

### Risks
- A single administrator is a single point of failure; `MFA-RECOVERY.md` applies (two factors on two devices, offline recovery codes).
- An administrator account is the most valuable target in the system. That is why the plan uses MFA enforced in the database, no sign-up route, and an audit trail.
- Scope creep towards "see the customer's screen". Refused by policy unless the policy is changed first.

---

## 5. Items that need the owner's explicit approval (nothing is bought today)

| Item | Why it is needed | Cost known? |
| --- | --- | --- |
| Email sending provider (S1, S3) | Customers cannot receive confirmation, reset or reminder emails without it | No |
| Paid Supabase plan with backups, production project (S7) | The free plan pauses when idle and has no backups | No |
| Domain name and email authentication (S7) | Public address, sending reputation | No |
| Malware scanning solution (S2) | Production blocker 4 | No |
| Independent backup or export destination (S5) | Production blocker 5 | No |
| Solicitor review (S7) | Production blocker 1 | No |
| Independent security review (S7) | Production blocker 2 | No |
| Stripe live mode (S4) | Real payments | Fees to be verified |
| Error monitoring, uptime checks, extra Cloudflare features (S6) | Operations | No |

No prices are quoted here because none have been checked for this plan. Before each purchase, Claude prepares a short comparison with current prices and processing locations, and the owner decides.

## 6. Decisions needed from the owner

1. Order of work: accept the suggested order in section 3, or change it.
2. Production minimum password length, and whether owners may opt in to MFA.
3. Subscription grace period and trial policy (S4).
4. Whether company name and owner email may appear in the admin panel (Part B).
5. Admin panel address: a separate subdomain (recommended) or a path on the main site.
6. Who the independent reviewer and the solicitor will be, and when to start them, since they run in parallel with development and are the slowest items.
