# Support access policy (DRAFT)

1. No routine staff access to customer documents.
2. Support uses metadata, audit logs and screenshots supplied by the customer.
3. Platform administrators see counts, dates, status and storage totals, never document names, files or subcontractor details.
4. Any future access to a customer's documents must be approved by the customer, limited in time, logged and revocable. It is not built in the MVP.

## Technical limitation, stated honestly

The owner of the Supabase project can technically reach the database and the stored files through the Supabase dashboard and with the service-role key, whatever the application rules say. "No routine access" is therefore a policy and a design rule, not a technical impossibility. This must be stated plainly in the privacy documents, and protected by MFA on the owner accounts, a short list of people with owner access, and logging of administrator actions in the application.
