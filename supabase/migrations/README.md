# Migrations (DRAFT)

Every change to the database is a numbered SQL file in this folder, for example `20261211120000_create_companies.sql`. Files are applied in name order. Stage 1 migrations (weeks 1 and 2) are present. They pass `supabase/tests/` on a local stand-in database but have not yet been applied to a Supabase project.

## Rules

1. Never edit the database by hand in the Supabase dashboard, except to read.
2. **Forward-only.** Never edit, rename or delete a migration that has been applied to any environment. Fix mistakes by adding a new corrective migration with a later timestamp.
3. Every table gets Row Level Security enabled in the same file that creates it.
4. **Enabled is not finished.** A table is not complete until it has passed the Company A and Company B isolation tests (see "Definition of done for a table" below).
5. Every privileged function sets a fixed search_path and has execute revoked from public in the same file that creates it.
6. One logical change per file. Each file is written to run as a single transaction where possible, so a failure leaves nothing half-applied. Statements that cannot run in a transaction are put in their own file and flagged in a comment at the top.
7. Every migration is applied to the development project and tested there before it is considered for production.
8. The same files are replayed, in order, to create the production project. See `docs/GO-LIVE-CHECKLIST.md`.

## Definition of done for a table

A table is not complete, and nothing may be built on it, until every item below passes in the development project using two dummy companies (Company A and Company B):

| Check | Expected result |
| --- | --- |
| Row Level Security is enabled | Confirmed by a query, not assumed |
| Company A selects the table | Only Company A rows |
| Company A requests a Company B row by its exact id | Zero rows |
| Company A inserts a row carrying Company B's company_id | Refused |
| Company A updates a row and changes its company_id | Refused |
| Company A updates or deletes a Company B row | Refused or no effect |
| Company A deletes any row where deletion is not allowed | Refused |
| Child tables only link to parents of the same company | Cross-company link refused by composite key |
| Company A is suspended, then every check is repeated | Everything refused |
| An anonymous visitor with no login | Everything refused |

Rules for these tests:

1. The tests are saved as files in the repository (a `supabase/tests/` folder created in Stage 1), not run once by hand.
2. The full isolation set is re-run after every migration. A failing test blocks the release; the fix is a new corrective migration.
3. A table that has Row Level Security enabled but has not passed these tests is recorded as incomplete in the Stage report.
4. Passing these tests is necessary, not sufficient. The independent security review before real data is a separate requirement (`docs/PRODUCTION-BLOCKERS.md`).

## If a migration fails

1. **Stop.** Apply no further migrations and do not retry blindly.
2. **Record** the file name, the exact error text, the environment (development or production) and the time.
3. **Check what actually happened.** Do not assume. Look at the migration history and at whether the objects the file creates exist. A file that ran as one transaction normally leaves nothing behind when it fails, but confirm it.
4. **Decide the fix:**
   - If the failed file was rolled back completely and has not been applied anywhere, it may be corrected and re-run. Note this in the Stage report.
   - If it was applied anywhere, even partly, do not edit it. Add a new corrective migration that moves forward from the actual state.
5. **In production, if the state is unclear, stop.** Do not improvise fixes by hand. Restore the pre-migration backup into a scratch project to compare, and ask the owner before doing anything else.
6. **Re-run the isolation tests** after any fix and before continuing.

## Rollback

There are no automatic "down" migrations. Rolling back means one of two things:

1. **A corrective forward migration** that undoes the change. This is the normal route.
2. **Restoring a backup.** This is a last resort because it loses every change made since the backup was taken. Stored files are not part of a database backup and need the separate file export (`docs/EXPORT-RESTORE-OUTLINE.md`).

## Before any migration on production

Every item must be true and the owner must approve first. Production does not exist yet, and no production migration may run until the go-live checklist is complete.

| # | Requirement |
| --- | --- |
| 1 | A fresh backup or restore point was taken immediately before, and its existence is confirmed |
| 2 | The independent export of database records and files is current (database backups do not cover stored files) |
| 3 | A full restore test has already passed once (go-live checklist step 7) |
| 4 | The migration has been applied to development and the full isolation test set passed there |
| 5 | The planned corrective step, if it fails, is written down before starting |
| 6 | The migration is applied on its own, one file at a time, at a quiet time |
| 7 | The isolation tests are run against production with dummy companies straight afterwards |
| 8 | The owner has approved this specific migration |

The free development project has no backups and may be paused or lost, so its data is disposable and none of this protects it. That is why it holds dummy data only.
