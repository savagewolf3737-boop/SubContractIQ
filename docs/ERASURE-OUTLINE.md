# Erasure procedure (OUTLINE DRAFT)

Designed in Stage 1, built and tested in Stage 6.

## Outline

1. Triggered only by an administrator with an MFA session, with a written reason, on a documented customer request or contract end.
2. Scope is a whole company or a single subcontractor, chosen explicitly. A dry run first reports counts of records and files that would be removed.
3. The function removes database records and the stored files, and refuses to run if any file removal fails halfway without recording what remains.
4. It writes an audit entry holding IDs, counts and the reason only, never file names or contents.
5. Erased data remains in backups and independent exports until they expire. This is stated in the privacy notice and the export retention period must be consistent with the deletion period.
6. Tested end to end with dummy companies, including a check that another company's data is untouched.

The deletion period (proposed 90 days) is not legally approved. See RETENTION-DRAFT.md.
