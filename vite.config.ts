/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { linkedinDevApi } from "./scripts/linkedinDevApi/linkedinDevApi.ts";

export default defineConfig(({ command, isSsrBuild }) => ({
  plugins: [react(), tailwindcss(), linkedinDevApi()],
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    manifest: false,
    copyPublicDir: !isSsrBuild,
  },
  ssr: {
    /** The Netlify function is a single file: everything goes into it at build time. Tests and the dev server keep the dependencies separate. */
    noExternal: command === "build" ? true : ["@studio_b04/ds"],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/setup-tests.ts"],
    server: {
      deps: {
        inline: ["@studio_b04/ds"],
      },
    },
  },
}));
