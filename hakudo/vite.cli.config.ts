import { defineConfig } from "vite";
/** 台本の道具を、Node だけで動く1ファイルにまとめる */
export default defineConfig({ publicDir: false, ssr: { noExternal: true }, build: { ssr: "src/cli/index.ts", outDir: "skill/scripts", emptyOutDir: false, target: "node20", minify: true, rollupOptions: { output: { entryFileNames: "hakudo.mjs", codeSplitting: false } } } } as Parameters<typeof defineConfig>[0]);
