# What `npm run test:live` writes (DRAFT)

Development project only. All records are invented. **The script never deletes a record**, so test
records accumulate until the development project is reset.

## Who can it touch?

Only the two accounts you sign in with, which must end `@example.com`. Before writing anything it
checks both: an existing company must have a name starting `ISOLATION TEST`, the account must own it,
it must not be suspended, and every subcontractor, document and file record in it must be a test one.
Otherwise it stops.

## Created

| Record | How many | When |
| --- | --- | --- |
| Company `ISOLATION TEST Company A` / `B`, with its owner membership | 1 each | first run only |
| Subcontractor `ISOLATION TEST Subcontractor A/B run <id>` | 1 each | every run |
| Document `ISOLATION TEST Document A/B run <id>` | 1 each | every run |
| Dummy file details (`isolation-test-dummy.pdf`; no file exists) | 1 each | first run, by the SQL you paste |
| Audit entries | automatic | each create or update |
| Login sessions | 1 each | every run, signed out at the end |

You create the two users yourself in the dashboard.

## Updated

- **Own records, to prove updates work:** company A and B, and this run's subcontractor and document,
  are rewritten with their **current** values. Only the "last updated" time changes, plus an audit entry.
- **Company A's status:** set to `suspended` and back to `active` by the SQL you paste. Both
  statements only match a company whose name starts `ISOLATION TEST`.

## Deleted

Nothing. Delete tests name an ID that cannot exist. Permission is checked before any row is looked for,
so a refusal is still proven, and if deleting were wrongly allowed the test fails having removed nothing.

## Attempts that must be refused

Before and after each company's attempts, the other company's records **and audit log** are read
in full and compared, so a write that left only an audit entry is still a `FAIL`.

- Writes to the other company send its current values, so a broken rule could not change their content.
- Forbidden updates to a role, company status or scan result name an ID that cannot exist.
- **Moving a record to another company** is attempted on this run's own subcontractor and document,
  re-verified immediately before. It is refused by column permission (`permission denied for table`),
  which applies before Row Level Security. The script then confirms each record has not moved, and
  stops at once if one has. The Row Level Security layer behind it is tested locally in
  `supabase/tests/ownership.test.ts`.
- Linking this run's own document to the other company's subcontractor uses this run's document.
- **If security is broken,** an attempted insert may succeed and leave a row labelled
  `ISOLATION TEST intrusion`, `anon` or `while suspended`, or a false audit entry in a test company.
  If every protection against moving failed, this run's test record would end up in the other test
  company. No other record is named by these attempts.
