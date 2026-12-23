// dist/index.html に音の素材を埋め込み、1つのファイルだけで動く HAKUDO.html を作る。
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const root = new URL("../", import.meta.url), at = (p) => new URL(p, root);
let h = readFileSync(at("dist/index.html"), "utf8");
const parts = ["font.bin", "sfx.bin", "songs.bin", "people.bin"].map((n) => `<script type="application/octet-stream" id="hk-${n}">${readFileSync(at("public/" + n)).toString("base64")}</script>`);
// 使っているプログラムのライセンス全文
const lic = ["react", "react-dom", "scheduler", "three", "immer", "fflate", "mediabunny", "@anthropic-ai/sdk"].map((m) => { const d = at(`node_modules/${m}/`), f = readdirSync(d).find((n) => /^licen[sc]e/i.test(n)), v = JSON.parse(readFileSync(new URL("package.json", d), "utf8")); if (!f) throw new Error(`${m} のライセンスが見つかりません`); return `${"=".repeat(60)}\n${v.name} ${v.version}（${v.license}）\n${"=".repeat(60)}\n${readFileSync(new URL(f, d), "utf8").trim()}`; }).join("\n\n");
parts.unshift(`<script type="text/plain" id="hk-licenses">${lic.replace(/<\//g, "<\\/")}</script>`);
if (!h.includes("</body>")) throw new Error("dist/index.html に </body> がありません");
const i = h.lastIndexOf("</body>"); h = h.slice(0, i) + parts.join("\n") + "\n" + h.slice(i);
if (Buffer.byteLength(h) > 16 * 1024 * 1024) throw new Error("16MB を超えました");
// ライブラリが置き換え用に持つ U+FFFD は、壊れた文字と区別がつかないので \\u の書き方にする（文字列の中だけに出る）
h = h.replaceAll("\ufffd", "\\ufffd");
writeFileSync(at("dist/HAKUDO.html"), h); for (const f of ["dist/index.html", "dist/font.bin", "dist/sfx.bin", "dist/songs.bin", "dist/people.bin"]) rmSync(at(f), { force: true });
console.log(`dist/HAKUDO.html  ${(Buffer.byteLength(h) / 1048576).toFixed(2)} MB`);
