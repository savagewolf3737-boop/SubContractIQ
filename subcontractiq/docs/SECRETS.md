# Secrets rules (DRAFT)

| Value | May appear in the browser | May appear in GitHub | Where it lives |
| --- | --- | --- | --- |
| Supabase project URL | Yes | In .env.example as a blank name only | Cloudflare variable, .env.local |
| Supabase anon key | Yes (public by design; safe only if RLS is correct) | No value; blank name only | Cloudflare variable, .env.local |
| Supabase service-role key | Never | Never | Supabase Edge Function secrets and the password manager only |
| Database password | Never | Never | Password manager |
| Account passwords and recovery codes | Never | Never | Password manager, with recovery codes also stored offline |

Rules:

1. Never put a secret in a variable starting with VITE_. Those are published to every visitor.
2. The repository is private. That is not a substitute for keeping secrets out of it.
3. Run gitleaks before every commit once installed (see the setup guide). A finding blocks the commit.
4. If a secret is ever committed or shown, treat it as leaked: rotate it in the provider dashboard first, then clean up.
5. Development and production use different projects and different keys. Production keys are entered only in the Supabase and Cloudflare dashboards.
6. GitHub secret scanning and push protection are used only if they are available on the plan for private repositories. This has not been verified.
