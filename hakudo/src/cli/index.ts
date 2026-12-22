import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYER_DOC, recipeDoc, songDoc, storyGuide, styleDoc } from "../ai/catalog";
import { pickJson, readStory, storyProject } from "../ai/story";
import { SFX } from "../audio/library-index";
import { FONTS } from "../engine/fonts";
import { sanitize } from "../engine/sanitize";
import type { AssetMeta, Project } from "../engine/types";
import { makeTemplate, TEMPLATES } from "../kit/templates";

const [cmd, ...rest] = process.argv.slice(2), HERE = dirname(fileURLToPath(import.meta.url)), die = (m: string): never => { console.error("✗ " + m); process.exit(1); };
const MIME: Record<string, [AssetMeta["kind"], string]> = { png: ["image", "image/png"], jpg: ["image", "image/jpeg"], jpeg: ["image", "image/jpeg"], webp: ["image", "image/webp"], svg: ["image", "image/svg+xml"], mp4: ["video", "video/mp4"], webm: ["video", "video/webm"], mov: ["video", "video/quicktime"], mp3: ["audio", "audio/mpeg"], wav: ["audio", "audio/wav"], m4a: ["audio", "audio/mp4"], ogg: ["audio", "audio/ogg"] };
type FileAsset = AssetMeta & { file?: string };
function read(f: string): { p: Project; notes: string[]; assets: FileAsset[] } {
  const x = pickJson(readFileSync(resolve(f), "utf8")) as Record<string, unknown>, notes: string[] = [], files = (Array.isArray(x.assets) ? x.assets : []) as { id?: string; file?: string; name?: string }[];
  const assets = files.filter((a) => typeof a.file === "string" && a.id).map((a): FileAsset => { const e = extname(a.file!).slice(1).toLowerCase(), m = MIME[e]; if (!m) die(`素材 ${a.file} の形式には対応していません`); const abs = isAbsolute(a.file!) ? a.file! : join(dirname(resolve(f)), a.file!); if (!existsSync(abs)) die(`素材 ${a.file} がありません`); return { id: a.id!, name: a.name ?? basename(a.file!), kind: m![0], mime: m![1], file: abs }; });
  const full = x.hakudo === 1 && Array.isArray(x.scenes) && (x.scenes as { layers?: unknown }[]).every((s) => Array.isArray(s.layers));
  let raw: unknown = x; if (!full) { const s = readStory(x), r = storyProject(s.story, assets); notes.push(...s.notes, ...r.notes); raw = r.project; }
  if (assets.length) (raw as { assets: unknown }).assets = assets; const s = sanitize(raw); notes.push(...s.notes); return { p: s.project, notes, assets };
}
const sum = (p: Project): string => { let t = 0; return `「${p.name}」 ${p.w}×${p.h} ${p.fps}fps ${p.scenes.reduce((a, s) => a + s.dur, 0).toFixed(1)}秒 作風:${p.style} 曲:${p.audio.bgm?.src ?? "なし"}\n` + p.scenes.map((s, i) => { const r = `${String(i + 1).padStart(2)}  ${t.toFixed(2)}秒〜  ${s.dur.toFixed(2)}秒  ${s.recipe?.id ?? "手作り"}  ${s.name ?? ""}`; t += s.dur; return r; }).join("\n"); };
const out = (p: Project, assets: FileAsset[]): string => JSON.stringify({ ...p, assets: p.assets.map((a) => ({ ...a, ...(assets.find((x) => x.id === a.id)?.file ? { file: assets.find((x) => x.id === a.id)!.file } : {}) })) });
switch (cmd) {
  case "guide": console.log(storyGuide()); break;
  case "layers": console.log(LAYER_DOC); break;
  case "list": { const L: Record<string, () => string> = { recipes: recipeDoc, styles: styleDoc, songs: songDoc, sfx: () => SFX.map((s) => `${s.id}｜${s.label}`).join("\n"), fonts: () => FONTS.map((f) => `${f.family}（${f.tag}）`).join("\n"), templates: () => TEMPLATES.map((t) => `${t.id}｜${t.name}：${t.use}`).join("\n") }; console.log(L[rest[0] ?? "recipes"]?.() ?? die("recipes / styles / songs / sfx / fonts / templates のどれかを指定してください")); break; }
  case "template": { const t = TEMPLATES.find((x) => x.id === rest[0]) ?? die("その見本はありません（list templates で見られます）"); writeFileSync(resolve(rest[1] ?? `${t!.id}.json`), JSON.stringify(makeTemplate(t!.id))); console.log("✓", rest[1] ?? `${t!.id}.json`); break; }
  case "check": { const r = read(rest[0] ?? die("ファイルを指定してください")!); console.log(sum(r.p)); for (const n of r.notes) console.log("・" + n); if (rest[1]) { writeFileSync(resolve(rest[1]), out(r.p, r.assets)); console.log("✓", rest[1]); } break; }
  case "html": {
    // 作品を埋め込んだ、開けばそのまま編集・書き出しできる1ファイルを作る
    if (!rest[0] || !rest[1]) die("使い方: html 台本.json 出力.html"); const r = read(rest[0]!), app = [join(HERE, "../assets/HAKUDO.html"), join(HERE, "HAKUDO.html"), join(HERE, "../../dist/HAKUDO.html"), join(HERE, "../dist/HAKUDO.html")].find((f) => existsSync(f)) ?? die("HAKUDO.html がありません");
    const esc = (s: string) => s.replace(/</g, "\\u003c"), as = Object.fromEntries(r.assets.map((a) => [a.id, `data:${a.mime};base64,${readFileSync(a.file!).toString("base64")}`])), h = readFileSync(app!, "utf8"), i = h.lastIndexOf("</body>");
    const tag = `<script type="application/json" id="hk-project">${esc(JSON.stringify(r.p))}</script>` + (r.assets.length ? `<script type="application/json" id="hk-assets">${esc(JSON.stringify(as))}</script>` : ""), page = h.slice(0, i) + tag + h.slice(i), mb = Buffer.byteLength(page) / 1048576;
    writeFileSync(resolve(rest[1]!), page); console.log(sum(r.p)); for (const n of r.notes) console.log("・" + n); console.log(`✓ ${rest[1]}  ${mb.toFixed(1)}MB${mb > 16 ? "（16MB を超えたので、アーティファクトには載せられません。素材を小さくしてください）" : ""}`); break;
  }
  default: console.log(`HAKUDO 台本の道具
  guide                     台本の書き方（作風・場面の型・曲の一覧つき）
  layers                    型に無い絵を手で組む時の書き方
  list <recipes|styles|songs|sfx|fonts|templates>
  template <id> <出力.json>  見本を作品データとして取り出す
  check <台本.json> [出力.json]  読めるか検査し、場面の一覧を出す
  html <台本.json> <出力.html>   作品入りの編集画面（1ファイル）を作る`);
}
