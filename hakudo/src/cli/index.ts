import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYER_DOC, recipeDoc, songDoc, storyGuide, styleDoc } from "../ai/catalog";
import { readStory, storyProject } from "../ai/story";
import { ACE_MOODS, aceBrief, aceOrder, type AceMood } from "../audio/ace";
import { AIVIS_URL, byName, speak, speakers, wavPcm } from "../audio/aivis";
import { PAGE_URL, pageScript, readTake, TAKE_FILE } from "../audio/aivis-page";
import { analyze, type Analysis } from "../audio/analyze";
import { clipped, mark } from "../audio/pick";
import { compose, SpaceError } from "../audio/space";
import { realOf, sfxDoc } from "../audio/sfx-about";
import { fit, readReal } from "../audio/sfx-fit";
import { FONTS } from "../engine/fonts";
import { sanitize } from "../engine/sanitize";
import type { AssetMeta, Project } from "../engine/types";
import { allLines, fileKey, keyOf, match, narrOf, newNames, placeTakes, sheet, spoken, spokenSpan, TELLER, type Take } from "../kit/narrate";
import { blanks, heroes, review } from "../kit/direct";
import { inspect, say, type Find } from "../kit/inspect";
import { starNote } from "../kit/watch";
import { brandFile } from "../engine/brand";
import { inlineBrand, loadBrand, tellBrand } from "./brand";
import { load } from "./load";
import { look, readRef } from "./look";
import { picsCommand, rough } from "./pics";
import { sizeOf } from "./png";
import { soundsCommand } from "./sounds";
import { resizeProject } from "../kit/edit";
import { shapeSize, SHAPES, type Shape } from "../kit/shape";
import { withSong } from "../kit/song";
import { RETIRED, soundCheck, soundName, soundSheet, usedSounds } from "../kit/sound";
import { picNotes, spare } from "../kit/picture";
import { drawNotes, waiting } from "../kit/way";
import { unheard, wishNotes } from "../kit/wish";
import { styleOf } from "../kit/styles";
import { makeTemplate, TEMPLATES } from "../kit/templates";

const [cmd, ...rest] = process.argv.slice(2), HERE = dirname(fileURLToPath(import.meta.url)), die = (m: string): never => { console.error("✗ " + m); process.exit(1); };
/** --shape：同じ台本を、その形で読む。どの命令にも付けられる */
const shape = ((): Shape | undefined => { const i = rest.indexOf("--shape"); if (i < 0) return undefined; const k = rest.splice(i, 2)[1] ?? ""; return Object.hasOwn(SHAPES, k) ? (k as Shape) : die(`--shape は ${Object.entries(SHAPES).map(([a, b]) => `${a}（${b}）`).join("・")} のどれかです`); })();
const MIME: Record<string, [AssetMeta["kind"], string]> = { png: ["image", "image/png"], jpg: ["image", "image/jpeg"], jpeg: ["image", "image/jpeg"], webp: ["image", "image/webp"], svg: ["image", "image/svg+xml"], mp4: ["video", "video/mp4"], webm: ["video", "video/webm"], mov: ["video", "video/quicktime"], mp3: ["audio", "audio/mpeg"], wav: ["audio", "audio/wav"], m4a: ["audio", "audio/mp4"], ogg: ["audio", "audio/ogg"] };
type FileAsset = AssetMeta & { file?: string };
function read(f: string): { p: Project; notes: string[]; assets: FileAsset[]; /** 組み立てた作品ではなく、台本から読んだ */ story: boolean } {
  const x = (() => { try { return load(f); } catch (e) { return die((e as Error).message); } })() as Record<string, unknown>, notes: string[] = [], files = (Array.isArray(x.assets) ? x.assets : []) as { id?: string; file?: string; name?: string; sync?: number; dur?: number; what?: string }[];
  // 届いた効果音（oto_番号）と画像（gazo_番号）のファイルだけは、無くなっていても止めない。届く前の状態に戻して、知らせる
  const at = (g: string): string => (isAbsolute(g) ? g : join(dirname(resolve(f)), g)), lost = files.filter((a) => typeof a.file === "string" && /^(oto|gazo)_\d+$/.test(a.id ?? "") && !existsSync(at(a.file))); for (const a of lost) notes.push(`この動画の${/^gazo/.test(a.id!) ? "画像" : "音"}「${a.name ?? a.id}」のファイル（${a.file}）がありません。届く前の状態に戻しました`); if (lost.length) x.assets = files.filter((a) => !lost.includes(a));
  const assets = files.filter((a) => typeof a.file === "string" && a.id && !lost.includes(a)).map((a): FileAsset => { const e = extname(a.file!).slice(1).toLowerCase(), m = MIME[e]; if (!m) die(`素材 ${a.file} の形式には対応していません`); const abs = isAbsolute(a.file!) ? a.file! : join(dirname(resolve(f)), a.file!); if (!existsSync(abs)) die(`素材 ${a.file} がありません`); return { id: a.id!, name: a.name ?? basename(a.file!), kind: m![0], mime: m![1], file: abs, ...(typeof a.sync === "number" ? { sync: a.sync } : {}), ...(typeof a.dur === "number" ? { dur: a.dur } : {}), ...(typeof a.what === "string" ? { what: a.what.slice(0, 120) } : {}), ...(m![0] === "image" ? sizeOf(abs) ?? {} : {}) }; });
  const full = x.hakudo === 1 && Array.isArray(x.scenes) && (x.scenes as { layers?: unknown }[]).every((s) => Array.isArray(s.layers));
  // 会社の設定。ファイルの名前でも、中身をそのまま書いてもよい
  if (typeof x.brand === "string") { const b = x.brand; x.brand = loadBrand(isAbsolute(b) ? b : join(dirname(resolve(f)), b), die); } else if (x.brand && typeof x.brand === "object") x.brand = inlineBrand(x.brand as Record<string, unknown>, dirname(resolve(f)), die);
  let raw: unknown = x; if (!full) { if (shape) x.shape = shape; const s = readStory(x), r = storyProject(s.story, assets); notes.push(...s.notes, ...r.notes); raw = r.project; }
  if (full && assets.length) (raw as { assets: unknown }).assets = [...assets, ...files.filter((a) => !lost.includes(a) && !assets.some((q) => q.id === a.id))]; const s = sanitize(raw); notes.push(...s.notes); return { p: full && shape ? resizeProject(s.project, ...shapeSize(shape, s.project.w, s.project.h)) : s.project, notes, assets, story: !full };
}
const sum = (p: Project): string => { let t = 0; return `「${p.name}」 ${p.w}×${p.h} ${p.fps}fps ${p.scenes.reduce((a, s) => a + s.dur, 0).toFixed(1)}秒 作風:${p.style} 曲:${p.audio.bgm?.src ?? "なし"}\n` + p.scenes.map((s, i) => { const r = `${String(i + 1).padStart(2)}  ${t.toFixed(2)}秒〜  ${s.dur.toFixed(2)}秒  ${s.recipe?.id ?? "手作り"}  ${s.name ?? ""}`; t += s.dur; return r; }).join("\n"); };
/** 曲の感じ。台本の指定が無ければ作風から決める */
const moodOf = (p: Project): AceMood => { const id = p.audio.music?.mood ?? styleOf(p.style).ace; return ACE_MOODS.find((x) => x.id === id) ?? die(`曲の感じ「${id}」はありません。使えるのは ${ACE_MOODS.map((x) => `${x.id}（${x.label}）`).join("、")}`); };
const ff = (a: string[]) => spawnSync("ffmpeg", ["-v", "error", ...a], { maxBuffer: 1 << 30 });
/** 台本の人物に声の番号を割り当てる。--speaker は語り手、--cast "母=番号,店員=番号" は人物ごと */
function castOf(p: Project, o: Record<string, string>): Project {
  const nr = narrOf(p), cast = nr.cast.length ? nr.cast.map((c) => ({ ...c })) : [{ ...TELLER }], set = (i: number, id: string): void => { const n = Number(id); if (!Number.isInteger(n) || n <= 0) die(`声の番号「${id}」は数字で書いてください`); cast[i] = { ...cast[i]!, id: n, label: "" }; };
  if (o.speaker) set(0, o.speaker); for (const x of (o.cast ?? "").split(/[,、]/).filter(Boolean)) { const [n, id] = x.split("=").map((y) => y.trim()); if (!n || !id) die('人物の声は --cast "母=番号,店員=番号" のように書いてください'); let i = cast.findIndex((c) => c.name === n); if (i < 0) i = cast.push({ ...TELLER, name: n! }) - 1; set(i, id!); }
  const q: Project = { ...p, audio: { ...p.audio, narr: { ...nr, cast } } }, left = newNames(q); if (left.length) console.log(`・声の決まっていない名前があります（${left.join("、")}）。このままだと名前ごと読み上げます。--cast "${left.map((n) => n + "=番号").join(",")}" で決めてください`); return q;
}
interface Song { file: string; ext: string; name: string; len: number; an: Analysis; clip: number }
/** 曲を1つ読んで、拍を調べる */
function song(f: string): Song {
  const file = resolve(f); if (!existsSync(file)) die(`${f} がありません`); const ext = extname(file).slice(1).toLowerCase(); if (MIME[ext]?.[0] !== "audio") die(`${f} は曲として読めません（mp3・wav・m4a・ogg）`);
  let ch: Float32Array[], sr = 44100;
  if (ext === "wav") { const b = readFileSync(file), w = (() => { try { return wavPcm(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); } catch (x) { return die((x as Error).message); } })()!; ch = w.ch; sr = w.sr; }
  else { const c = ff(["-i", file, "-f", "f32le", "-ac", "2", "-ar", "44100", "-"]); if (c.error || c.status !== 0) die(c.error ? "この形式を読むには ffmpeg が必要です。WAV で渡すか、HAKUDO の「音」→「できた曲を読み込む」で入れてください" : `${f} を読めませんでした：${String(c.stderr).slice(0, 200)}`); const n = Math.floor(c.stdout.length / 8), L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = c.stdout.readFloatLE(i * 8); R[i] = c.stdout.readFloatLE(i * 8 + 4); } ch = [L, R]; }
  const len = ch[0]!.length / sr; if (len < 5) die(`${f} は短すぎます（5秒以上必要です）`); return { file, ext, name: basename(f), len, an: analyze(ch, sr), clip: clipped(ch) };
}
const out = (p: Project, assets: FileAsset[]): string => JSON.stringify({ ...p, assets: p.assets.map((a) => ({ ...a, ...(assets.find((x) => x.id === a.id)?.file ? { file: assets.find((x) => x.id === a.id)!.file } : {}) })) });
/** 渡す時に伝える、まだ無い音と、次の動画のための控え */
const tellSounds = (p: Project): void => { const N = wishNotes(p); if (N.length) console.log("この動画だけの音で、まだ頼む物\n" + N.map((n) => "  " + n).join("\n")); const U = usedSounds(p); if (U.length) console.log(`音の控え（次の動画の --before に書く）：${U.join(",")}`); };
/** 渡す時に伝える、まだ無い画像 */
const tellPics = (p: Project): void => { const N = picNotes(p), w = waiting(p); if (N.length) console.log((w ? `✗ まだ仕上げではない：頼んだ画像が、あと${w}枚届いていない（頼み文は pics 台本.json 頼み文.txt、動きだけを見るなら pics 台本.json --kari 仮の絵.json）` : "この動画だけの画像で、まだ頼む物（このままでも動画は完成する。頼み文は pics 台本.json 頼み文.txt）") + "\n" + N.map((n) => "  " + n).join("\n")); };
switch (cmd) {
  case "guide": console.log(storyGuide()); break;
  case "layers": console.log(LAYER_DOC); break;
  case "list": { const L: Record<string, () => string> = { recipes: recipeDoc, styles: styleDoc, songs: songDoc, sfx: () => sfxDoc(RETIRED), fonts: () => FONTS.map((f) => `${f.family}（${f.tag}）`).join("\n"), templates: () => TEMPLATES.map((t) => `${t.id}｜${t.name}：${t.use}`).join("\n") }; console.log(L[rest[0] ?? "recipes"]?.() ?? die("recipes / styles / songs / sfx / fonts / templates のどれかを指定してください")); break; }
  case "template": { const t = TEMPLATES.find((x) => x.id === rest[0]) ?? die("その見本はありません（list templates で見られます）"); writeFileSync(resolve(rest[1] ?? `${t!.id}.json`), JSON.stringify(makeTemplate(t!.id))); console.log("✓", rest[1] ?? `${t!.id}.json`); break; }
  case "check": { const r = read(rest[0] ?? die("ファイルを指定してください")!); console.log(sum(r.p)); for (const n of r.notes) console.log("・" + n); /* 頼んだ画像を待っている間は、仮の絵を置いた形で調べる */ const Q = waiting(r.p) ? rough(r.p).p : r.p, D = drawNotes(Q, r.story); if (D.line || D.must.length) console.log("\n絵の作り方" + (D.line ? `：${D.line}` : "") + [...(D.ask ? ["？ " + D.ask] : []), ...D.must.map((n) => "✗ " + n), ...D.soft.map((n) => "◇ " + n)].map((n) => "\n" + n).join("")); const F = inspect(Q), K = starNote(Q); if (K) console.log("\n" + (K.ok ? "★ " : "✗ ") + K.text); if (F.length) console.log("\n見る人が困る所（✗は必ず直す。▲はたぶん直す。△は気にとめる）\n" + F.map(say).join("\n")); const v = review(Q), b = blanks(r.p), H = heroes(r.p); if (H.length) console.log("\n使っている飾りの絵（題材とつながる理由を言えない物は、替えるか外す）\n" + H.map((h) => `  ${h.i + 1}番目　${h.name}`).join("\n")); if (v.length) console.log("\n演出で気になる所（直すか、わざとなら理由を持って残す）\n" + v.map((n) => "◇ " + n).join("\n")); console.log("\n音（画面の何の音か。答えられない物は外す）\n" + soundSheet(r.p).map((n) => "  " + n).join("\n")); const W = soundCheck(r.p); if (W.length) console.log("\n音で直す所（✗は必ず直す。◇は直すか、わざとなら理由を持って残す）\n" + W.map((n) => (n.must ? "✗ " : "◇ ") + n.text).join("\n")); const N = wishNotes(r.p); if (N.length) console.log("\nこの動画のために作ってもらう音（頼み文は sounds で出す。届くまでは、このままで完成する）\n" + N.map((n) => "  " + n).join("\n")); const U = unheard(r.p); if (U.length) console.log("\n耳で確かめてほしい音（数字だけでは合格にしない。本人がよいと言ったら sounds 台本.json --ok 番号）\n" + U.map((n) => "  " + n).join("\n")); const G = picNotes(r.p); if (G.length) console.log("\nこの動画のために作ってもらう画像（頼み文は pics で出す。" + (waiting(r.p) ? "動画を作る前に頼み、そろってから仕上げる" : "届くまでは、このままで完成する") + "）\n" + G.map((n) => "  " + n).join("\n")); if (b.length) console.log("\n差し替えてもらう所\n" + b.map((n) => "○ " + n).join("\n")); if (rest[1]) { writeFileSync(resolve(rest[1]), out(r.p, r.assets)); console.log("✓", rest[1]); } break; }
  case "html": {
    // 作品を埋め込んだ、開けばそのまま編集・書き出しできる1ファイルを作る
    if (!rest[0] || !rest[1]) die("使い方: html 台本.json 出力.html"); const r = read(rest[0]!), old = spare(r.p); if (old.size) { r.p.assets = r.p.assets.filter((a) => !old.has(a.id)); r.assets = r.assets.filter((a) => !old.has(a.id)); } const pics = r.p.assets.filter((a) => a.data), app = [join(HERE, "../assets/HAKUDO.html"), join(HERE, "HAKUDO.html"), join(HERE, "../../dist/HAKUDO.html"), join(HERE, "../dist/HAKUDO.html")].find((f) => existsSync(f)) ?? die("HAKUDO.html がありません");
    const esc = (s: string) => s.replace(/</g, "\\u003c"), as = Object.fromEntries([...r.assets.map((a) => [a.id, `data:${a.mime};base64,${readFileSync(a.file!).toString("base64")}`]), ...pics.map((a) => [a.id, a.data!])]), h = readFileSync(app!, "utf8"), i = h.lastIndexOf("</body>");
    const tag = `<script type="application/json" id="hk-project">${esc(JSON.stringify({ ...r.p, assets: r.p.assets.map(({ data: _d, ...a }) => a) }))}</script>` + (Object.keys(as).length ? `<script type="application/json" id="hk-assets">${esc(JSON.stringify(as))}</script>` : ""), page = h.slice(0, i) + tag + h.slice(i), mb = Buffer.byteLength(page) / 1048576;
    writeFileSync(resolve(rest[1]!), page); console.log(sum(r.p)); for (const n of r.notes) console.log("・" + n); console.log(`✓ ${rest[1]}  ${mb.toFixed(1)}MB${mb > 16 ? "（16MB を超えたので、アーティファクトには載せられません。素材を小さくしてください）" : ""}`); tellSounds(r.p); tellPics(r.p); break;
  }
  case "brand": {
    // 会社の設定を確かめて、ロゴの絵まで入った1つのファイルにする
    if (!rest[0]) die("使い方: brand 会社の設定.json [出力.hakudo-brand.json]"); const x = loadBrand(rest[0]!, die), t = tellBrand(x) ?? die("会社の色（colors.main）が必要です。例 {\"name\":\"会社名\",\"colors\":{\"main\":\"#1a4fd6\"},\"logo\":{\"file\":\"logo.png\"}}")!; console.log(t.text);
    if (rest[1]) { const L = x.logo as { data?: string; light?: { data?: string } } | undefined, b = t.brand, d: Record<string, string | undefined> = b.logo ? { [b.logo.src]: L?.data, ...(b.logo.light ? { [b.logo.light.src]: L?.light?.data } : {}) } : {}; writeFileSync(resolve(rest[1]), JSON.stringify(brandFile(b, d), null, 1)); console.log("✓", rest[1]); } break;
  }
  case "scene": {
    // 型が組んだ中身を、番号つきで見せる（tune で直すため）
    const r = read(rest[0] ?? die("使い方: scene 台本.json 場面の番号")!), n = Number(rest[1]), s = r.p.scenes[n - 1] ?? die(`場面は1〜${r.p.scenes.length}番です`)!; const { layers, ...o } = s;
    console.log(`画面 ${r.p.w}×${r.p.h}　長さ ${s.dur.toFixed(2)}秒　1拍 ${(60 / r.p.audio.bpm).toFixed(3)}秒\n場面 ${JSON.stringify({ bg: o.bg, cam: o.cam, fx: o.fx, step: o.step, trans: o.trans })}`);
    for (const l of layers) console.log(JSON.stringify({ ...l, id: l.id.startsWith(s.id + "_") ? l.id.slice(s.id.length) : l.id }, (_k, v: unknown) => (typeof v === "number" ? +v.toFixed(3) : v))); break;
  }
  case "song": {
    const r = read(rest[0] ?? die("使い方: song 台本.json [出力.txt]")!), u = r.p.audio.music ?? {}, t = aceBrief(r.p, u, moodOf(r.p)); if (rest[1]) { writeFileSync(resolve(rest[1]), "\ufeff" + t + "\n"); console.log("✓", rest[1]); } else console.log(t); if (!u.caption) console.log("\n・台本に music.caption が無いので、曲調は標準の文です。この動画のために書くと、内容に合った曲になります"); break;
  }
  case "compose": {
    // 画面を開かずに、公式デモ（Hugging Face）の ACE-Step v1.5 XL に曲を頼む。無料枠が無い時は 3 で終わる
    if (!rest[0] || !rest[1]) die("使い方: compose 台本.json 曲.mp3");
    // 中継を通る環境では、Node に中継を使うよう伝えて動かし直す
    if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } }).status ?? 1);
    const r = read(rest[0]!), o = aceOrder(r.p, r.p.audio.music ?? {}, moodOf(r.p)), base = resolve(rest[1]!).replace(/\.\w+$/, "");
    try { const L = await compose(o, { ...(process.env.HF_TOKEN ? { token: process.env.HF_TOKEN } : {}), ...(process.env.HAKUDO_SPACE ? { base: process.env.HAKUDO_SPACE } : {}), on: (m) => console.log("・" + m) }); L.forEach((b, i) => { const f = `${base}${i + 1}.mp3`; writeFileSync(f, b); console.log("✓", f); }); }
    catch (e) { if (!(e instanceof SpaceError)) throw e; console.error(`✗ ${e.message}\n・続けて頼み直さず、ブラウザで作る（references/song.md の2）か、指示書を渡す方に切り替えてください`); process.exit(3); } break;
  }
  case "fit": { const x = rest.filter((y) => y !== "--draw").join("／"), r = readReal(x); if (!r.real) die(`${r.bad.join("・")}が読み取れません。「物／材質／動き／大きさ／近さ／秒」で書いてください（例：fit "紙のふた／紙／はがす／小／近い／1.2秒"）`); const f = fit(r.real!, !rest.includes("--draw"), RETIRED), z = r.real!;
    console.log(f.ok.length ? `合う音（合う順）\n${f.ok.slice(0, 5).map((i) => `  ${i}　${soundName(i)}${realOf(i) ? `（${realOf(i)}）` : ""}`).join("\n")}` : z.act === "合図" || z.mat === "光" ? "実際には音がしない物です。鳴らすなら、動きと衝撃の音か、何の音か決まらない小さな録音（k_wood・cloth・book_place など）を控えめに。要らなければ鳴らさない" : "合う手持ちの音はありません。主役の音なら need で頼む。ちがうなら鳴らさない"); if (f.near.length) console.log(`惜しいけれど使わない音\n${f.near.map((q) => `  ${q.id}　${soundName(q.id)}：${q.why}`).join("\n")}`); break; }
  case "sounds": await soundsCommand(rest, read, die, out); break;
  case "pics": picsCommand(rest, read, die, out); break;
  case "music": {
    // できた曲の拍を調べて、場面の切れ目を合わせる。何曲かある時は、合う1曲を選ぶ
    if (rest.length < 3) die("使い方: music 台本.json 曲のファイル… 出力.json"); const o = rest.at(-1)!; if (extname(o).toLowerCase() !== ".json") die("最後に、出力する .json の名前を書いてください"); const r = read(rest[0]!), want = { bpm: aceOrder(r.p, r.p.audio.music ?? {}, moodOf(r.p)).bpm, dur: r.p.scenes.reduce((a, s) => a + s.dur, 0) };
    const S = rest.slice(1, -1).map(song).map((s) => ({ s, m: mark(s, want) })).sort((a, b) => b.m.score - a.m.score), { s: g, m } = S[0]!; if (S.length > 1) console.log("曲くらべ（拍・長さ・途切れ・音割れだけの点数。好みは入っていない）\n" + S.map((x) => `  ${x.m.score}点  ${x.s.name}  1分に${x.s.an.bpm.toFixed(1)}拍・${x.s.len.toFixed(1)}秒${x.m.why.length ? "  " + x.m.why.join("、") : ""}`).join("\n"));
    // 大きな WAV は、1ファイルに収まるように MP3 にする
    let f = g.file, e = g.ext; if (e === "wav" && readFileSync(f).length > 3e6) { const x = resolve(o).replace(/\.\w+$/, "") + "_曲.mp3"; if (ff(["-y", "-i", f, "-c:a", "libmp3lame", "-b:a", "192k", x]).status === 0) { f = x; e = "mp3"; } }
    const had = r.p.audio.voice.length > 0, a: FileAsset = { id: "song", name: g.name, kind: "audio", mime: MIME[e]![1], dur: +g.len.toFixed(3), file: f };
    let p = withSong(r.p, { src: "song", name: g.name.replace(/\.\w+$/, "") }, g.an, g.len); r.assets = [...r.assets.filter((x) => x.id !== "song"), a]; const { file: _f, ...meta } = a; p = { ...p, assets: [...p.assets.filter((x) => x.id !== "song"), meta] };
    writeFileSync(resolve(o), out(p, r.assets)); console.log(`曲：${g.name}  1分に${g.an.bpm.toFixed(1)}拍・${g.len.toFixed(1)}秒`); for (const w of m.why) console.log("◇ " + w); console.log(sum(p)); if (had) console.log("・声が先に入っていました。曲を入れてから voice をやり直すと、長さが正しくそろいます"); console.log("✓", o); break;
  }
  case "lines": { const r = read(rest[0] ?? die("ファイルを指定してください")!), t = sheet(r.p); if (!t) die("読み上げる文（場面の say）がありません"); if (rest[1]) { writeFileSync(resolve(rest[1]), "\ufeff" + t); console.log("✓", rest[1]); } else console.log(t); break; }
  case "voice": {
    // 読み上げる文に、書き出した WAV か、このパソコンの AivisSpeech の声を付ける
    const o: Record<string, string> = {}, a: string[] = []; for (let i = 0; i < rest.length; i++) { const x = rest[i]!; if (x.startsWith("--")) o[x.slice(2)] = rest[i + 1] === undefined || rest[i + 1]!.startsWith("--") ? "1" : rest[++i]!; else a.push(x); }
    if (!a[0] || !a[1] || (!o.wav && !o.aivis && !o.page && !o.take)) die("使い方: voice 台本.json 出力.json --wav 音声のフォルダ ／ --take hakudo_voice.json ／ --aivis [--speaker 声の番号]  （--cap 字幕も付ける、--fit grow|fit|keep 場面の長さ）　voice 台本.json 命令.js --page [--speaker 声の番号]");
    const r = read(a[0]!); let p = r.p; const nr = narrOf(p), takes = new Map<string, Take[]>(), add = (sc: string, src: string, text: string, key: string, f: string) => { const w = readFileSync(f), v = (() => { try { return wavPcm(w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength) as ArrayBuffer); } catch (e) { return die(`${basename(f)}：${(e as Error).message}`); } })()!; r.assets.push({ id: src, name: basename(f), kind: "audio", mime: "audio/wav", dur: v.ch[0]!.length / v.sr, file: f }); takes.set(sc, [...(takes.get(sc) ?? []), { src, ...spokenSpan(v.ch, v.sr), text, key }]); };
    const none = "読み上げる文（場面の say）がありません";
    if (o.page) {
      // 本人のブラウザで開いた AivisSpeech のページの中で動かす命令を作る
      p = castOf(p, o); const L = allLines(p); if (!L.length) die(none); writeFileSync(resolve(a[1]!), pageScript(L.map(({ l }) => ({ text: spoken(l.text), who: l.who })), narrOf(p).cast)); console.log(`✓ ${a[1]}  （${L.length}行）\n${PAGE_URL} を開き、この中身をそのページで実行すると、${TAKE_FILE} がダウンロードされます。それを voice --take で入れます`); break;
    }
    if (o.take) {
      const T = (() => { try { return readTake(JSON.parse(readFileSync(resolve(o.take!), "utf8"))); } catch (e) { return die(`${o.take} を読めませんでした：${(e as Error).message}`); } })()!, cast = T.cast; p = { ...p, audio: { ...p.audio, narr: { ...nr, cast } } }; const L = allLines(p); if (!L.length) die(none);
      // 同じ文を別の人物が言うことがあるので、人物と文の両方で見分ける
      const by = (l: { who: number; text: string }) => T.lines.find((x) => x.who === l.who && x.text === spoken(l.text)), miss = L.filter(({ l }) => !by(l)); if (miss.length) die(`声の無い文があります（台本を直した時は、--page からやり直してください）：${miss.map(({ l }) => l.text.slice(0, 20)).join("／")}`);
      const dir = resolve(a[1]!).replace(/\.\w+$/, "") + "_声"; mkdirSync(dir, { recursive: true });
      for (const [i, { s, l }] of L.entries()) { const t = by(l)!, f = join(dir, `${String(i + 1).padStart(3, "0")}.wav`); writeFileSync(f, Buffer.from(t.wav, "base64")); add(s.id, `voice${i + 1}`, l.text, keyOf(l, cast), f); } console.log(`声：${[...new Set(cast.map((c) => c.label))].join("、")}　${L.length}行`);
    } else if (o.aivis) {
      const list = await speakers(AIVIS_URL).catch((e: Error) => die(e.message))!; p = castOf(p, o); const cast = narrOf(p).cast.map((c) => { const id = c.id || list![0]!.id, hit = list!.find((x) => x.id === id) ?? die(`声の番号 ${id} はありません。使える声：\n` + list!.map((x) => `  ${x.id}  ${x.label}`).join("\n")); return { ...c, id, label: hit!.label }; });
      p = { ...p, audio: { ...p.audio, narr: { ...nr, cast } } }; const L = allLines(p); if (!L.length) die(none); const dir = resolve(a[1]!).replace(/\.\w+$/, "") + "_声"; mkdirSync(dir, { recursive: true });
      for (const [i, { s, l }] of L.entries()) { const f = join(dir, `${String(i + 1).padStart(3, "0")}.wav`), b = await speak(spoken(l.text), cast[l.who]!).catch((e: Error) => die(e.message)); writeFileSync(f, Buffer.from(await b!.arrayBuffer())); add(s.id, `voice${i + 1}`, l.text, keyOf(l, cast), f); console.log(`  ${i + 1}/${L.length}  ${l.text.slice(0, 24)}`); }
    } else { const d = resolve(o.wav!), F = existsSync(d) ? byName(readdirSync(d).filter((x) => /\.wav$/i.test(x)).map((name) => ({ name }))) : die(`${o.wav} がありません`)!, L = allLines(p); if (!L.length) die("読み上げる文（場面の say）がありません"); const m = match(F.map((x) => x.name), L) ?? die(`文は${L.length}行、WAV は${F.length}個で、どれがどの文か決められませんでした`)!; F.forEach((f, i) => add(m[i]!.s.id, `voice${i + 1}`, m[i]!.text, fileKey(m[i]!.line), join(d, f.name))); }
    p = placeTakes(p, takes, { fit: (["grow", "fit", "keep"] as const).find((x) => x === o.fit) ?? nr.fit, cap: !!o.cap || nr.cap }); p = { ...p, assets: [...p.assets, ...r.assets.filter((x) => !p.assets.some((y) => y.id === x.id)).map(({ file: _f, ...m }) => m)] };
    writeFileSync(resolve(a[1]!), out(p, r.assets)); console.log(sum(p)); for (const n of r.notes) console.log("・" + n); console.log("✓", a[1]); break;
  }
  case "look": {
    // 書き出した動画そのものの検査。--ref は render.mjs が渡す、設計どおりの音と絵
    const f = resolve(rest[0] ?? die("使い方: look 動画.mp4")!); if (!existsSync(f)) die(`${rest[0]} がありません`); const k = rest.indexOf("--ref"); let r: { finds: Find[]; facts: string }; try { r = look(f, k > 0 ? readRef(rest[k + 1]!) : {}); } catch (e) { die((e as Error).message); break; }
    console.log(`動画の検査：${r.facts}`); console.log(r.finds.length ? r.finds.map(say).join("\n") : "✓ 真っ暗・1色だけ・止まった画面・音量・途切れ・音と絵のずれ、どれも問題なし"); if (r.finds.some((x) => x.sev === 3)) process.exitCode = 2; break;
  }
  default: console.log(`HAKUDO 台本の道具
  guide                     台本の書き方（作風・場面の型・曲の一覧つき）
  layers                    型に無い絵を手で組む時の書き方
  list <recipes|styles|songs|sfx|fonts|templates>
  template <id> <出力.json>  見本を作品データとして取り出す
  check <台本.json> [出力.json]  読めるか検査し、場面の一覧と、演出で気になる所を出す
  look <動画.mp4>            書き出した動画そのものを調べる（真っ暗・停止・音量・ずれ）
  scene <台本.json> <番号>       型が組んだ中身を番号つきで見る（台本の tune で直す）
  song <台本.json> [出力.txt]    ACE-Step に貼る、この動画専用の曲の指示書を作る
  compose <台本.json> <曲.mp3>   公式デモの ACE-Step v1.5 XL に、そのまま曲を頼む（無料枠がある時だけ。HF_TOKEN があれば使う）
  music <台本.json> <曲…> <出力.json>   できた曲を入れ、場面の切れ目を拍に合わせる。何曲か渡すと、合う1曲を選ぶ
  fit "<物／材質／動き／大きさ／近さ／秒>"   その物の音に合う手持ちの音と、合わない理由を出す（描いた絵の動画なら --draw）
  sounds <台本.json> --plan [一覧.txt]   書き出す前に、場面ごとの、鳴らす音と理由・鳴らさない所を一覧にする
  sounds <台本.json> --ok [番号…]   本人が聞いて、よいと決めた音に印を付ける
  sounds <台本.json> [頼み文.txt]   手持ちに無い音を2〜4個見つけて、ChatGPT の「Sound」に貼る頼み文を出す
  sounds <台本.json> <届いた音…> <出力.json>   届いた音（ファイル・フォルダ・zip）を整えて、決めた所に入れる
  sounds <台本.json> --again <番号> [だめな点] [頼み直し文.txt]   だめだった1つだけの、頼み直し文を出す
  sounds <台本.json> --before <前の動画か、音の id> [出力.json]   小さな音を、前の動画と違う物にする
  pics <台本.json> [頼み文.txt]   足りない画像（変わった後の姿・大きい背景・空いた写真の枠）を見つけて、頼み文を出す
  pics <台本.json> --kari <仮の絵.json>   画像が届く前に、番号の付いた仮の絵を置いて、動き・長さ・音を見られる作品にする
  pics <台本.json> <届いた画像…> <出力.json>   届いた画像（ファイル・フォルダ・zip）の透けと縁を直し、測って入れる
  pics <台本.json> --again <番号> [だめな点] [頼み直し文.txt]   だめだった1枚だけの、頼み直し文を出す
  pics --clean <画像…> <フォルダ>   台本なしで、もらった画像の透けと縁を直すだけ
  lines <台本.json> [出力.txt]   読み上げる文だけを取り出す（AivisSpeech の「テキスト読み込み」に使う）
  voice <台本.json> <出力.json> --wav <フォルダ>   書き出した WAV を場面に入れ、長さを合わせる
                                --aivis [--speaker 番号] [--cast "母=番号"]   このパソコンの AivisSpeech に読ませる
                                --take hakudo_voice.json   ブラウザの AivisSpeech のページで作った声を入れる
  voice <台本.json> <命令.js> --page [--speaker 番号] [--cast "母=番号"]   そのページの中で動かす命令を作る
  html <台本.json> <出力.html>   作品入りの編集画面（1ファイル）を作る
  どの命令にも --shape wide|tall|square を付けると、同じ台本を横長・縦長・正方形に組み直して使う`);
}
