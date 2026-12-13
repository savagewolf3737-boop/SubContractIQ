# SubContractIQ (DRAFT)

Subcontractor document tracking for small construction companies. Tracks documents and dates that customers record. It does not verify them and does not certify legal compliance.

**Status: Stage 0 (setup). No features are built. Development environment, dummy data only. Every document in this repository is a DRAFT.**

## Ground rules (read these first)

1. Dummy data only. No real customer documents or personal information anywhere, ever, until every item in `docs/GO-LIVE-CHECKLIST.md` is complete and the owner has approved.
2. £0 spend. No paid service, subscription, hardware or upgrade without the owner's explicit approval.
3. Secrets never go in this repository. See `docs/SECRETS.md`.
4. Every database change is a file in `supabase/migrations/`. Nothing is changed by hand. See the failure and rollback rules there.
5. Every document in `docs/` is a DRAFT. None is legally approved.

## Prerequisites

| Tool | Supported version | Notes |
| --- | --- | --- |
| Node.js | 22.12 or newer (22 LTS recommended), or 20.19 or newer | Vite 7 requires 20.19+ or 22.12+; Node 18 does not work. Also recorded in the `engines` field of `package.json` |
| npm | The version that comes with your Node.js (npm 10 comes with Node 22) | Do not use `--force` or `--legacy-peer-deps` to get past errors; send the error text instead |
| Git | Any recent version | Used with a private GitHub repository |
| gitleaks | Current release | Free secret scanner; run `gitleaks detect --source .` before committing |
| Code editor | Any, for example Visual Studio Code | |
| Accounts (free plans only) | GitHub, Supabase, Cloudflare | MFA on all three. See `docs/STAGE0-GUIDE.md` |

Docker and the Supabase command-line tool are not needed in Stage 0.

### Compatibility status of the package versions

| Item | Status |
| --- | --- |
| Vite 7 needs Node 20.19+ or 22.12+ | Confirmed from the Vite 7 announcement |
| `@vitejs/plugin-react` ^5 and `@tailwindcss/vite` ^4 working with Vite 7 | **Not confirmed.** I could not read their peer-dependency lists. `npm install` will show a peer-dependency error if they conflict. Do not force it; send me the output |
| `npm install` and `npm run build` | **Not yet run** by anyone. Packages could not be installed in the build environment |
| Environment-variable check logic | Tested under Node 22; the React screens were not rendered |

This table is updated when `npm install` and `npm run build` have succeeded on your machine.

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
| `docs/` | Policies, checklists and procedures (all drafts) |
