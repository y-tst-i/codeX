import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
  base: "./",
  build: { target: "es2022", outDir: "dist", assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000, reportCompressedSize: false },
  server: { port: 5199, strictPort: true, host: "127.0.0.1" },
  test: { include: ["tests/unit/**/*.test.ts"] }
} as Parameters<typeof defineConfig>[0]);
