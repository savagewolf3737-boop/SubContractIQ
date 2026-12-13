# File export and restore procedure (OUTLINE DRAFT)

Database backups do not protect Storage objects, so files need their own independent export.

## Outline

1. A scheduled export copies database records and stored files to a destination the owner controls, separate from Supabase.
2. Exports are encrypted before they leave the project, with the key held in the password manager and not stored next to the export.
3. The destination has restricted access, MFA where available, and its own retention period. It counts as another copy of personal data and is listed in the subprocessor register if it is a cloud service.
4. A restore is tested by rebuilding a scratch project from the migration files and loading the export, then checking records, file counts and a sample of file fingerprints.
5. Exports are never committed to GitHub (the exports/ and backups/ folders are ignored).

## Open items

- Destination not chosen. A free option is an encrypted external drive held by the owner. A cloud destination would add a subprocessor.
- Schedule, encryption tool and test steps are written in Stage 6.

Nothing in this outline is built or tested yet.
