import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://148008shots.github.io",
  base: "/hari-notes/",
  trailingSlash: "ignore",
  build: {
    format: "directory",
  },
});
