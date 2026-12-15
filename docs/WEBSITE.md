# Public website (DRAFT)

Status: DRAFT. Nothing here is deployed. No domain has been bought.

## How it is organised
- Public pages are plain static HTML built by Vite: `index.html`, `about/`, `contact/`, `terms/`, `privacy/`, `404.html`. Shared header and footer are in `src/site/partials/`. Styles: `src/site/site.css`. Small script: `src/site/site.ts` (pages work without it).
- The private app is a separate entry, `app/index.html`, served under `/app/` (login: `/app/login`). It has `noindex` and an `X-Robots-Tag: noindex, nofollow` header.
- The app stays closed in production unless `VITE_APP_ENABLED` is exactly `true`. It is always open in `npm run dev`. While closed it shows "Not open yet" and never contacts Supabase.
- `robots.txt` and `sitemap.xml` are generated at build time from `VITE_SITE_URL`. The sitemap lists only indexable pages. `/app/` is deliberately not blocked in robots.txt so Google can see its noindex.
- Security headers and the `/app/*` rewrite are in `public/_headers` and `public/_redirects` (Cloudflare Pages).

## Placeholders still to fill (nothing has been invented)
- Founder name, photo and biography (`data-placeholder="founder-*"` in `index.html`).
- Contact email (`data-placeholder="contact-email"` in `contact/index.html`).
- Terms and Privacy pages: placeholders, `noindex`, "not published yet". Real text needs solicitor review (see `PRODUCTION-BLOCKERS.md`). To make a page indexable later, remove its `noindex` meta tag; it then joins the sitemap automatically.
- The home page dashboard picture is labelled sample data.

## Cloudflare Pages settings (free plan) when approved
- Build command `npm run build`, output directory `dist`, root directory blank, Node 22 (from `.nvmrc`).
- Environment variable `VITE_SITE_URL` = the public address with no path, for example `https://www.example.com`. The build fails on Cloudflare without it.
- Leave `VITE_APP_ENABLED` unset until production is approved.
- Public Supabase values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` with the `sb_publishable_` key) are only needed once the app is opened. Never add a secret key.
- A custom domain costs money and needs the owner's approval first.

## Supabase redirect addresses changed
Because the app moved to `/app`, Authentication → URL Configuration (and the local `supabase/config.jsonc`) must use:
- Site URL `http://localhost:5173`
- Redirect URLs `http://localhost:5173/app/` and `http://localhost:5173/app/reset-password`

## Tests
`src/test/site.test.ts` builds the site and checks titles, descriptions, canonical links, sitemap, robots, structured data, links, headers, forbidden claims and the missing-`VITE_SITE_URL` failure.
