# Production go-live checklist (DRAFT)

No step is taken without the owner's approval. No real document is uploaded until every row is complete. Nothing is purchased until the owner approves the quotes.

| Step | Action | Done |
| --- | --- | --- |
| 1 | Owner approves the production budget after reviewing quotes | [ ] |
| 2 | Create a new production project in London (eu-west-2) and move it to the paid plan; confirm backups are on and set a spend cap | [ ] |
| 3 | Apply the schema from the migration files in GitHub, in order, not by hand | [ ] |
| 4 | Set production secrets only in Supabase and Cloudflare dashboards; confirm the service-role key appears nowhere in code or the browser bundle | [ ] |
| 5 | Create the first administrator in the database and enrol two MFA factors | [ ] |
| 6 | Run the Company A and B script and the administrator tests against production with dummy companies, then remove that dummy data | [ ] |
| 7 | Switch on independent file exports and complete one full restore test of database and files into a scratch project | [ ] |
| 8 | Malware scanning live and tested, including the harmless industry test string being refused | [ ] |
| 9 | Own domain, email authentication and monitoring in place | [ ] |
| 10 | Solicitor-reviewed Terms, Privacy Notice and DPA published; ICO fee position confirmed; breach procedure written; subprocessor register current | [ ] |
| 11 | Independent security review done and findings fixed | [ ] |
| 12 | Erasure procedure tested end to end | [ ] |
| 13 | Onboard the first customer, with a manual invoice | [ ] |

The development project is never promoted. Production is a new project built from the migration files.
