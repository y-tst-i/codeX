// 使い方: node scripts/shoot.mjs <出力.jpg> <gallery名 | project.json> [引数...]
// 確認用の一覧画像を作る。先に `npm run dev` を動かしておく。
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = createRequire(pathToFileURL("/opt/node22/lib/node_modules/").href)("playwright"); }
const [out, what, ...args] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await b.newPage();
page.on("console", (m) => !/GPU stall/.test(m.text()) && ["error", "warning"].includes(m.type()) && console.log("[page]", m.text().slice(0, 300)));
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 500)));
await page.goto("http://127.0.0.1:5199/lab/", { waitUntil: "load" });
await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
if (what === "compile") console.log(JSON.stringify(await page.evaluate(() => window.LAB.compile()), null, 1));
else if (what.endsWith(".json")) {
  const p = JSON.parse(readFileSync(what, "utf8")); const n = Number(args[0] ?? 24), cols = Number(args[1] ?? 6), w = Number(args[2] ?? 320), a = Number(args[3] ?? 0), z = args[4] ? Number(args[4]) : null;
  const r = await page.evaluate(async ([p, n, cols, w, a, z]) => { const d = z ?? window.LAB.duration(window.LAB.sanitize(p).project); return window.LAB.sheet(Array.from({ length: n }, (_, i) => { const t = a + ((d - a) * (i + 0.5)) / n; return { p, t, label: t.toFixed(2) }; }), cols, w); }, [p, n, cols, w, a, z]);
  writeFileSync(out, Buffer.from(r.url.split(",")[1], "base64")); console.log(out, r.ms + "ms/枚", r.notes.join(" / "));
} else {
  const r = await page.evaluate(async ([g, a]) => { const x = window.LAB.gallery(g, ...a); return window.LAB.sheet(x.cells, x.cols, x.w); }, [what, args.map((x) => (isNaN(Number(x)) ? x : Number(x)))]);
  writeFileSync(out, Buffer.from(r.url.split(",")[1], "base64")); console.log(out, r.ms + "ms/枚", r.notes.join(" / "));
}
await b.close();
