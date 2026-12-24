# SubContractIQ (DRAFT)

Subcontractor document tracking for small construction companies. Tracks documents and dates that customers record. It does not verify them and does not certify legal compliance.

**Status: Stage 1, week 2. Accounts, company setup, subcontractors, document records, expiry status and the dashboard are built. Uploads and payments are not. Development environment, dummy data only. Every document in this repository is a DRAFT.**

## Ground rules (read these first)

1. Dummy data only. No real customer documents or personal information anywhere, ever, until every item in `docs/GO-LIVE-CHECKLIST.md` is complete and the owner has approved.
2. £0 spend. No paid service, subscription, hardware or upgrade without the owner's explicit approval.
3. Secrets never go in this repository. See `docs/SECRETS.md`.
4. Every database change is a file in `supabase/migrations/`. Nothing is changed by hand. See the failure and rollback rules there.
5. Every document in `docs/` is a DRAFT. None is legally approved.

## Prerequisites

| Tool | Supported version | Notes |
| --- | --- | --- |
| Node.js | 22.12 or newer (22 LTS recommended) | Required by the test tools. Also recorded in the `engines` field of `package.json` |
| npm | The version that comes with your Node.js (npm 10 comes with Node 22) | Do not use `--force` or `--legacy-peer-deps` to get past errors; send the error text instead |
| Git | Any recent version | Used with a private GitHub repository |
| gitleaks | Current release | Free secret scanner; run `gitleaks detect --source .` before committing |
| Code editor | Any, for example Visual Studio Code | |
| Accounts (free plans only) | GitHub, Supabase, Cloudflare | MFA on all three. See `docs/STAGE0-GUIDE.md` |

Docker and the Supabase command-line tool are not needed in Stage 0.

## Checks

```
npm test          # security isolation tests and screen tests
npm run typecheck
npm run build
```

To connect a Supabase development project, see `docs/WEEK-1-SETUP.md`.

## Local setup

```
npm install
cp .env.example .env.local   # then fill in the development project URL and anon key
npm run dev
```

On Windows, create `.env.local` by copying `.env.example` in your editor instead of using `cp`.

## Required environment variables

The app checks these when it starts. If either is missing or empty, it shows a "Missing configuration" page that lists the variable names (never values) instead of starting.

| Variable | Notes |
| --- | --- |
| `VITE_SUPABASE_URL` | Development project URL |
| `VITE_SUPABASE_ANON_KEY` | Public by design; safe only when Row Level Security is correct |

Never add the service-role key, and never put a secret in a variable starting with `VITE_`. See `docs/SECRETS.md`.

## Folders

| Folder | Purpose |
| --- | --- |
| `src/` | The React app |
| `supabase/migrations/` | Database changes, one file each, replayable in production, with failure and rollback rules |
| `supabase/tests/` | Company A versus Company B security tests, run on a throwaway local database |
| `docs/` | Policies, checklists and procedures (all drafts) |
