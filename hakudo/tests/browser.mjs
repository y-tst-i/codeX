// テスト用：1ファイル版を手元のサーバーで配り、Chromium で開く
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const load = () => { for (const f of [import.meta.url, pathToFileURL("/opt/node22/lib/node_modules/").href]) try { return createRequire(f)("playwright"); } catch { /* 次へ */ } throw new Error("playwright が必要です：npm i -D playwright"); };
export const FILE = new URL("../dist/HAKUDO.html", import.meta.url);
export async function serve(extra = {}) { if (!existsSync(FILE)) throw new Error("先に npm run build を実行してください"); const h = readFileSync(FILE), s = createServer((q, r) => { const u = q.url.split("?")[0], x = extra[u]; if (x) { x(q, r); return; } if (u !== "/") { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(h); }); await new Promise((a) => s.listen(0, "127.0.0.1", a)); return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }; }
export const launch = (o = {}) => load().chromium.launch({ env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" }, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"], ...o });
