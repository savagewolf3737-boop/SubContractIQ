// @vitest-environment node
// Builds the real site into a temporary folder and checks what Google, visitors and Cloudflare will get.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SITE_PAGES, appFallback, isIndexable, normaliseSiteUrl, robotsTxt, sitemapXml } from "../../vite-site-plugin";

const SITE = "https://www.example.com";
let out = "";
const read = (file: string) => readFileSync(join(out, file), "utf8");
const publicFiles = SITE_PAGES.filter((f) => f !== "404.html");
// Run Vite with the same Node that runs the tests. Spawning "npx" fails on Windows
// (the program is npx.cmd, which Node cannot start without a shell), so we avoid it.
const vitePackage = createRequire(import.meta.url).resolve("vite/package.json");
const viteBin = join(dirname(vitePackage), (JSON.parse(readFileSync(vitePackage, "utf8")) as { bin: { vite: string } }).bin.vite);
const build = (env: Record<string, string>) =>
  execFileSync(process.execPath, [viteBin, "build", "--outDir", out, "--emptyOutDir"], {
    env: { ...process.env, ...env },
    stdio: "pipe",
  });

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "site-"));
  build({ VITE_SITE_URL: SITE });
}, 120_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("built public pages", () => {
  it("each has a unique title, a short description, one h1 and no inline script", () => {
    const titles = new Set<string>();
    for (const file of SITE_PAGES) {
      const html = read(file);
      const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
      expect(title, file).toBeTruthy();
      titles.add(title!);
      const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "";
      expect(description.length, file).toBeGreaterThan(20);
      expect(description.length, file).toBeLessThanOrEqual(160);
      expect(html.match(/<h1[\s>]/g)?.length, file).toBe(1);
      expect(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)/i.test(html), file).toBe(false);
      expect(/\sstyle="/.test(html), file).toBe(false);
      expect(html).not.toContain("%SITE_URL%");
      expect(html).not.toContain("<!--include:");
    }
    expect(titles.size).toBe(SITE_PAGES.length);
  });

  it("indexable pages have a canonical address on the site; others say noindex", () => {
    for (const file of publicFiles) {
      const html = read(file);
      if (isIndexable(html)) expect(html, file).toContain(`<link rel="canonical" href="${SITE}`);
      else expect(html, file).toMatch(/content="noindex/);
    }
  });

  it("the home page is indexable and the app page is not", () => {
    expect(isIndexable(read("index.html"))).toBe(true);
    expect(isIndexable(read("app/index.html"))).toBe(false);
    expect(isIndexable(read("admin/index.html"))).toBe(false);
    expect(isIndexable(read("404.html"))).toBe(false);
  });

  it("sitemap lists only indexable public pages, never the app", () => {
    const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(urls).toContain(`${SITE}/`);
    expect(urls.some((u) => u.includes("/app"))).toBe(false);
    for (const u of urls) {
      const file = u.slice(SITE.length).replace(/^\//, "") + "index.html";
      expect(isIndexable(read(file)), u).toBe(true);
    }
    expect(urls.length).toBe(publicFiles.filter((f) => isIndexable(read(f))).length);
  });

  it("robots.txt allows crawling and names the sitemap", () => {
    const robots = read("robots.txt");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  it("FAQ structured data matches the visible questions", () => {
    const html = read("index.html");
    const json = /<script type="application\/ld\+json">([^<]*"FAQPage"[^<]*)<\/script>/.exec(html)?.[1];
    expect(json).toBeTruthy();
    const questions = (JSON.parse(json!).mainEntity as { name: string }[]).map((q) => q.name);
    expect(questions.length).toBeGreaterThanOrEqual(4);
    for (const q of questions) expect(html.replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")).toContain(q);
  });

  it("makes no claim of certification, guarantees or legal compliance", () => {
    const forbidden = /\b(ISO ?27001|SOC ?2|certified by|guarantee[sd]?\b|GDPR[- ]compliant|fully compliant|100% secure|bank-grade|military-grade)/i;
    for (const file of SITE_PAGES) {
      const text = read(file).replace(/<[^>]+>/g, " ");
      expect(forbidden.test(text), `${file}: ${forbidden.exec(text)?.[0]}`).toBe(false);
    }
  });

  it("pricing is invite-only, has no buy button, and no placeholders are published", () => {
    const html = read("index.html");
    expect(html).toContain("£29");
    expect(html).toContain("Invite-only early access");
    expect(html).not.toMatch(/Buy now|Subscribe now|Add to basket|checkout/i);
    expect(html).toContain("Mohamed Yusuf");
    expect(html).toContain("Founder of SubContractIQ");
    for (const file of SITE_PAGES) {
      const page = read(file);
      expect(page, file).not.toMatch(/data-placeholder|to be added|\[Founder|\[.*to be added/i);
    }
  });

  it("every internal link points at a built page", () => {
    const pages = new Set(SITE_PAGES.map((f) => "/" + f.replace(/index\.html$/, "")));
    for (const file of SITE_PAGES) {
      for (const [, href] of read(file).matchAll(/<a [^>]*href="(\/[^"]*)"/g)) {
        const path = href.split("#")[0] || "/";
        if (path.startsWith("/app")) continue;
        expect(pages.has(path), `${file} -> ${href}`).toBe(true);
      }
    }
  });

  it("ships Cloudflare headers and redirects that protect the app", () => {
    const headers = read("_headers");
    expect(headers).toContain("Content-Security-Policy");
    expect(headers).toContain("frame-ancestors 'none'");
    // Read the file as rules (a path line, then indented headers), whatever the line endings
    // (Git on Windows checks files out with CRLF) and wherever comments sit.
    const rules = new Map<string, string[]>();
    let current = "";
    for (const line of headers.split(/\r?\n/)) {
      if (!line.trim() || line.trim().startsWith("#")) continue;
      if (/^\s/.test(line)) rules.get(current)?.push(line.trim());
      else rules.set((current = line.trim()), []);
    }
    expect(rules.get("/app")).toContain("X-Robots-Tag: noindex, nofollow");
    expect(rules.get("/app/*")).toContain("X-Robots-Tag: noindex, nofollow");
    expect(rules.get("/admin/*")).toContain("X-Robots-Tag: noindex, nofollow");
    expect(rules.get("/*")?.some((h) => h.startsWith("X-Robots-Tag"))).toBe(false);
    expect(headers).not.toContain("unsafe-inline");
    const redirects = read("_redirects");
    expect(redirects).toContain("/app/* /app/ 200");
    expect(redirects).toContain("/admin/* /admin/ 200");
    expect(existsSync(join(out, "favicon.svg"))).toBe(true);
  });

  it("contains no secret key", () => {
    for (const file of SITE_PAGES) expect(read(file)).not.toMatch(/sb_secret_|service_role/);
  });
});

describe("page generator", () => {
  it("the committed pages match scripts/generate-site.mjs (edit the script, not the pages)", () => {
    // Fails with a clear message if someone edits a generated page by hand or forgets to regenerate.
    expect(() => execFileSync(process.execPath, ["scripts/generate-site.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  });
});

describe("site build settings", () => {
  it("fails on Cloudflare without VITE_SITE_URL", () => {
    // Must fail for the right reason, not merely because the build could not start.
    let failure = "";
    try {
      build({ CF_PAGES: "1", VITE_SITE_URL: "" });
    } catch (error) {
      failure = String((error as { stderr?: Buffer }).stderr ?? error);
    }
    expect(failure).toContain("VITE_SITE_URL is missing");
  }, 120_000);
  it("accepts only https origins, or localhost", () => {
    expect(normaliseSiteUrl("https://www.example.com/")).toBe(SITE);
    expect(normaliseSiteUrl("http://localhost:4173")).toBe("http://localhost:4173");
    for (const bad of [undefined, "", "http://example.com", "https://example.com/path", "nonsense"])
      expect(normaliseSiteUrl(bad as string | undefined)).toBeNull();
  });
  it("builds robots and sitemap text", () => {
    expect(robotsTxt(SITE)).toContain("Sitemap: https://www.example.com/sitemap.xml");
    expect(sitemapXml(SITE, ["/"])).toContain("<loc>https://www.example.com/</loc>");
  });
  it("sends /app addresses without a file extension to the app page", () => {
    const run = (url: string) => {
      const req = { url } as { url: string };
      appFallback(req as never, {} as never, () => {});
      return req.url;
    };
    expect(run("/app/login")).toBe("/app/index.html");
    expect(run("/app")).toBe("/app/index.html");
    expect(run("/admin/x")).toBe("/admin/index.html");
    expect(run("/app/login?x=1")).toBe("/app/index.html?x=1");
    expect(run("/app/assets/a.js")).toBe("/app/assets/a.js");
    expect(run("/about/")).toBe("/about/");
  });
});
