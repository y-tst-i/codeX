// Claude に入れるスキル（dist/hakudo-skill.zip）を作る。使い方: npm run build && npm run skill
import { zipSync } from "fflate";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const R = fileURLToPath(new URL("../", import.meta.url)), S = join(R, "skill"), O = join(R, "dist/hakudo");
rmSync(O, { recursive: true, force: true }); mkdirSync(join(O, "assets"), { recursive: true }); cpSync(S, O, { recursive: true }); cpSync(join(R, "cli/render.mjs"), join(O, "scripts/render.mjs")); cpSync(join(R, "dist/HAKUDO.html"), join(O, "assets/HAKUDO.html")); cpSync(join(R, "NOTICES.md"), join(O, "NOTICES.md"));
const f = {}, walk = (d, p) => { for (const n of readdirSync(d)) { const x = join(d, n); if (statSync(x).isDirectory()) walk(x, p + n + "/"); else f[p + n] = [readFileSync(x), { level: 9 }]; } }; walk(O, "hakudo/");
const z = zipSync(f); writeFileSync(join(R, "dist/hakudo-skill.zip"), z); console.log(`dist/hakudo-skill.zip  ${(z.length / 1048576).toFixed(1)} MB（${Object.keys(f).length} ファイル）`);
