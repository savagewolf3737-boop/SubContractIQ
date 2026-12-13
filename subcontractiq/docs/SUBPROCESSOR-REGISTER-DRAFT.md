# Subprocessor and transfer register (DRAFT)

No statement that processing is UK-only may be made until every row below is verified. "Not verified" means exactly that.

| Service | Purpose | Data involved | Location | Status |
| --- | --- | --- | --- | --- |
| Supabase (database, auth, storage) | Stores records, accounts and files | Customer data once real data exists; dummy data now | Project region London (eu-west-2) chosen; provider-side processing and support access not verified | Not verified |
| Supabase Edge Functions | Upload, download-link and admin functions | Request data and file bytes in transit | Execution location not verified; may be outside London unless pinned | Not verified |
| Cloudflare Pages | Serves the app code and receives visitor traffic | Visitor IP addresses and request metadata; no documents | Global network | Not verified |
| GitHub | Stores code | No customer data | Not applicable if no data is committed | Not verified |
| Email provider | Verification, reset and later reminder emails | Recipient addresses | Not chosen | Not chosen |
| Malware scanning service | Scans uploaded files | File contents if a managed service is chosen | Not chosen | Not chosen |
| Export destination | Independent copies of data and files | Full customer data | Not chosen | Not chosen |
| Stripe (later) | Payments | Billing data | Later | Later |

Each verified row records the date checked and the source document.
