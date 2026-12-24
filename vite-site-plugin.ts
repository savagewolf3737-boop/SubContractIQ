// Builds the public website (plain HTML pages) alongside the private app.
//  - fills in shared header/footer partials and the site address
//  - generates robots.txt and sitemap.xml from the pages themselves
//  - in dev and preview, serves the app for every /app/... address
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv, type Connect, type Plugin } from "vite";

export const SITE_PAGES = [
  "index.html",
  "about/index.html",
  "contact/index.html",
  "terms/index.html",
  "privacy/index.html",
  "404.html", // its presence makes Cloudflare Pages return a real 404 for unknown addresses
] as const;
export const APP_PAGE = "app/index.html";
export const ADMIN_PAGE = "admin/index.html";

export const pageUrl = (file: string) => "/" + file.replace(/index\.html$/, "");
/** A page is indexable unless it says so itself: the page is the single source of truth. */
export const isIndexable = (html: string) => !/<meta\s+name="robots"[^>]*noindex/i.test(html);

/** The site's origin (no path), or null if the value is not usable. */
export function normaliseSiteUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    const local = url.hostname === "localhost";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export const robotsTxt = (siteUrl: string) =>
  // /app/ is deliberately NOT blocked here: Google must be able to fetch it to see its noindex rule.
  `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;

export const sitemapXml = (siteUrl: string, paths: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  paths.map((p) => `  <url><loc>${siteUrl}${p}</loc></url>\n`).join("") +
  `</urlset>\n`;

/** Sends every /app address that is not a file to the app's page. */
export const appFallback: Connect.NextHandleFunction = (req, _res, next) => {
  const [path, query] = (req.url ?? "").split("?");
  for (const base of ["/app", "/admin"]) {
    if ((path === base || path.startsWith(base + "/")) && !/\.[a-z0-9]+$/i.test(path)) {
      req.url = `${base}/index.html` + (query ? `?${query}` : "");
    }
  }
  next();
};

export default function sitePlugin(): Plugin {
  let root = process.cwd();
  let siteUrl = "http://localhost:5173";
  let building = false;

  return {
    name: "subcontractiq-site",

    configResolved(config) {
      root = config.root;
      building = config.command === "build";
      if (!building) return;
      const env = loadEnv(config.mode, config.envDir || config.root, "VITE_");
      const given = process.env.VITE_SITE_URL ?? env.VITE_SITE_URL;
      const valid = normaliseSiteUrl(given);
      if (valid) {
        siteUrl = valid;
      } else if (process.env.CF_PAGES) {
        throw new Error(
          "VITE_SITE_URL is missing or not a plain https address (for example https://www.example.co.uk). " +
            "Set it in the Cloudflare Pages build variables so canonical links and the sitemap are correct.",
        );
      } else {
        siteUrl = "http://localhost:4173";
        config.logger.warn(
          "VITE_SITE_URL is not set: using http://localhost:4173 in canonical links and the sitemap. " +
            "Do not deploy this build.",
        );
      }
    },

    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html
          .replace(/<!--include:([a-z-]+)-->/g, (_m, name: string) =>
            readFileSync(resolve(root, "src/site/partials", `${name}.html`), "utf8"),
          )
          .replaceAll("%SITE_URL%", siteUrl)
          .replaceAll("%YEAR%", String(new Date().getFullYear()));
      },
    },

    configureServer(server) {
      server.middlewares.use(appFallback);
    },
    configurePreviewServer(server) {
      server.middlewares.use(appFallback);
    },

    generateBundle() {
      if (!building) return;
      const indexable = SITE_PAGES.filter((file) => {
        const path = resolve(root, file);
        return existsSync(path) && isIndexable(readFileSync(path, "utf8"));
      }).map(pageUrl);
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(siteUrl) });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXml(siteUrl, indexable) });
    },
  };
}
