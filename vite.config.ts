import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import sitePlugin, { APP_PAGE, SITE_PAGES } from "./vite-site-plugin";

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  plugins: [sitePlugin(), react(), tailwindcss()],
  build: {
    rollupOptions: {
      // The public pages and the private app are separate entry pages of one build.
      input: Object.fromEntries([...SITE_PAGES, APP_PAGE].map((file) => [file.replace(/\/?index\.html$/, "") || "home", here(file)])),
    },
  },
});
