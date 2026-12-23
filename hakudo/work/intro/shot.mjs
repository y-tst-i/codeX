import { createRequire } from "node:module"; const { chromium } = createRequire(import.meta.url)("playwright"); import { readFileSync } from "node:fs";
const S = "/tmp/claude-0/s/106351762842/scratchpad"; const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
await p.goto("file://" + S + "/pub/index.html"); await p.waitForFunction(() => window.HAKUDO?.open); await p.evaluate((j) => window.HAKUDO.open(j), readFileSync("/home/user/codeX/hakudo/skill/examples/bakery.json", "utf8")); await p.locator(".tl .sc").first().waitFor();
await p.locator(".tl .sc").nth(1).click(); await p.evaluate(() => window.HAKUDO.seek?.(5.4)); await p.waitForTimeout(2500); await p.screenshot({ path: S + "/s1/img/editor.png" });
console.log(JSON.stringify(await p.evaluate(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return [r.x, r.y, r.width, r.height, Object.keys(window.HAKUDO)]; }))); await b.close();
