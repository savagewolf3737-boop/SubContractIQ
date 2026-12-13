# Production blockers (DRAFT)

No real customer document or personal information may be accepted until every blocker below is closed and the owner has approved. Status is reviewed at the end of every stage.

| # | Blocker | Status | Owner |
| --- | --- | --- | --- |
| 1 | Solicitor review of Terms, Privacy Notice, Data Processing Agreement and retention periods (including audit-log retention) | Open: no solicitor engaged | Owner |
| 2 | Independent security review of RLS policies, database functions, storage permissions and secret handling | Open: no reviewer identified | Owner |
| 3 | Approved production budget: paid database plan with backups, domain, email sending | Open: nothing approved, nothing purchased | Owner |
| 4 | Malware scanning built and tested; no file downloadable until scanned. ClamAV and managed services compared in Stage 6 | Open: not started | Claude and owner |
| 5 | Independent export destination chosen, with a tested restore of database and files | Open: no destination chosen | Owner |

Related open items that do not block development: Edge Function processing location unverified; email provider and Cloudflare processing not yet assessed; GitHub secret scanning availability on a free private repository unverified.

No claim of UK-only processing may be made until every service and processing location is verified and listed in `SUBPROCESSOR-REGISTER-DRAFT.md`.
