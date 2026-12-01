/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    manifest: false,
    copyPublicDir: !isSsrBuild,
  },
  ssr: {
    /** La fonction Netlify est un seul fichier : au build, tout y entre. Les tests et le serveur de dev gardent les dépendances à part. */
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
