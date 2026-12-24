import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import sitePlugin, { ADMIN_PAGE, APP_PAGE, SITE_PAGES } from "./vite-site-plugin";

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  plugins: [sitePlugin(), react(), tailwindcss()],
  test: {
    // The database tests each start their own in-memory PostgreSQL (PGlite) and apply every migration.
    // That takes ~2 s on a quiet machine but can pass vitest's 10 s default on a slow or busy one
    // (many suites starting at once, antivirus scanning). Longer limits and fewer parallel suites
    // fix that; no test is skipped or loosened.
    hookTimeout: 120_000,
    testTimeout: 60_000,
    maxWorkers: 4,
  },
  build: {
    rollupOptions: {
      // The public pages and the private app are separate entry pages of one build.
      input: Object.fromEntries([...SITE_PAGES, APP_PAGE, ADMIN_PAGE].map((file) => [file.replace(/\/?index\.html$/, "") || "home", here(file)])),
    },
  },
});
