#!/usr/bin/env node
// HAKUDO コマンドライン書き出し。作品（.hakudo / JSON）や台本 JSON を、画面を開かずに動画にする。
// 使い方: node cli/render.mjs 作品.json 出力.mp4 [--size 1920x1080] [--scale 2] [--fps 60] [--blur 8] [--from 0 --to 5] [--crf 18] [--gpu] [--jobs 4]
//   出力の拡張子で形式が決まる: .mp4（H.264）/ .mov（ProRes 4444・透過）/ .webm（VP9・透過は --alpha）/ .gif / .png（--at 秒 の1枚）/ .wav / .json（検査ずみの作品）
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";

const HERE = dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2), pos = [], opt = {};
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith("--")) { const k = argv[i].slice(2); opt[k] = argv[i + 1] === undefined || argv[i + 1].startsWith("--") ? true : argv[++i]; } else pos.push(argv[i]); }
const die = (m) => { console.error("✗ " + m); process.exit(1); };
if (pos.length < 2 || opt.help) { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 5).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(pos.length < 2 && !opt.help ? 1 : 0); }
const [input, output] = pos.map((x) => resolve(x)), ext = extname(output).toLowerCase(), app = [opt.app && resolve(opt.app), join(HERE, "../dist/HAKUDO.html"), join(HERE, "HAKUDO.html"), join(HERE, "../assets/HAKUDO.html")].find((f) => f && existsSync(f));
if (!app) die("HAKUDO.html がありません（npm run build で作れます）"); if (!existsSync(input)) die(`${input} がありません`); if (![".mp4", ".mov", ".webm", ".gif", ".png", ".wav", ".json"].includes(ext)) die(`${ext} では書き出せません`);
if (![".png", ".json", ".wav"].includes(ext) && spawnSync("ffmpeg", ["-version"]).error) die("ffmpeg が必要です");
const num = (k, d) => { if (opt[k] === undefined) return d; const v = Number(opt[k]); if (!Number.isFinite(v)) die(`--${k} は数字で指定してください`); return v; };

/* 作品と素材を読む */
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", flac: "audio/flac", ttf: "font/ttf", otf: "font/otf", woff2: "font/woff2" };
function unzip(b) { const o = new Map(); let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error("壊れた .hakudo です"); let p = b.readUInt32LE(e + 16); for (let n = b.readUInt16LE(e + 10); n--;) { const m = b.readUInt16LE(p + 10), cs = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), name = b.toString("utf8", p + 46, p + 46 + nl), at = b.readUInt32LE(p + 42), d = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(d, d + cs); o.set(name, m ? inflateRawSync(raw) : raw); p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); } return o; }
const files = new Map(); let text; const buf = readFileSync(input);
if (buf.subarray(0, 2).toString() === "PK") { const z = unzip(buf), k = [...z.keys()].find((n) => /project\.json$/.test(n)); if (!k) die("作品のデータが入っていません"); text = z.get(k).toString("utf8"); for (const [n, d] of z) { const m = /^(?:media|assets)\/(.+)$/.exec(n); if (m) files.set(m[1].replace(/\.[^.]*$/, ""), { d, name: n }); } }
else { text = buf.toString("utf8"); try { const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); for (const a of j.assets ?? []) if (typeof a.file === "string") { const f = isAbsolute(a.file) ? a.file : join(dirname(input), a.file); if (existsSync(f)) files.set(a.id, { d: readFileSync(f), name: f }); else console.error(`! 素材 ${a.file} がありません`); } for (const a of j.assets ?? []) { const e = extname(a.file ?? "").slice(1).toLowerCase(), m = MIME[e]; if (m) { a.mime ??= m; a.kind ??= m.split("/")[0]; a.name ??= a.file.split("/").pop(); } } text = JSON.stringify(j); } catch { /* 台本に文が混ざっている時は画面側が読み取る */ } }

/* ローカルだけに開くサーバーから画面を配り、コマの絵を受け取る */
let sink = null; const urls = Object.fromEntries([...files].map(([id], i) => [id, `/a/${i}`])), list = [...files.values()], html = readFileSync(app);
const srv = createServer((q, r) => {
  if (q.method === "POST" && q.url.startsWith("/f")) { const c = []; q.on("data", (x) => c.push(x)); q.on("end", async () => { try { await sink(Buffer.concat(c), Number(q.url.slice(3))); r.writeHead(204); } catch { r.writeHead(500); } r.end(); }); return; }
  const m = /^\/a\/(\d+)$/.exec(q.url); if (m) { const f = list[m[1]]; r.writeHead(200, { "content-type": MIME[extname(f.name).slice(1).toLowerCase()] ?? "application/octet-stream" }); r.end(f.d); return; }
  if (q.url.split("?")[0] === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(html); } else { r.writeHead(404); r.end(); }
}); await new Promise((a) => srv.listen(0, "127.0.0.1", a));
let pw; for (const f of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL("/opt/node22/lib/node_modules/").href, ...(process.env.NODE_PATH ?? "").split(":").filter(Boolean).map((d) => pathToFileURL(d + "/").href)]) { for (const n of ["playwright", "playwright-core"]) try { pw ??= createRequire(f)(n); } catch { /* 次へ */ } }
if (!pw) { srv.close(); die("Playwright が必要です（npm i playwright && npx playwright install chromium）"); }
const gl = opt.gpu ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"], exe = process.env.CHROMIUM_PATH || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const open = async () => { const a = { args: [...gl, "--ignore-gpu-blocklist"], env: { ...process.env, LANG: "C.UTF-8" } }; let x; try { x = await pw.chromium.launch(a); } catch (e) { if (!exe) { srv.close(); die("Chromium を起動できません：" + e.message.split("\n")[0]); } x = await pw.chromium.launch({ ...a, executablePath: exe }); } all.push(x); return x; }, all = [];
const tmp = mkdtempSync(join(tmpdir(), "hakudo-")); let code = 0;
try {
  const start = async () => { const page = await (await open()).newPage(); page.on("pageerror", (e) => console.error("! " + e.message.slice(0, 300))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text())) console.error("! " + m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/?render`); await page.waitForFunction(() => document.documentElement.dataset.ready);
  if (opt.fonts) await page.addStyleTag({ content: readFileSync(resolve(opt.fonts), "utf8") }); return page; }, page = await start();
  const size = opt.size ? String(opt.size).split(/[x×]/).map(Number) : undefined; if (size && (size.length !== 2 || size.some((x) => !(x >= 16 && x <= 8192)))) die("--size は 1920x1080 の形で指定してください");
  const ready = (q) => q.evaluate(([t, u, s]) => window.HAKUDO.headless.load(t, u, s), [text, urls, size]), info = await ready(page); for (const n of info.notes) console.error("・" + n); if (info.fonts.length) console.error(`・読み込めない書体を内蔵の書体で代用しました：${info.fonts.join("、")}`);
  mkdirSync(dirname(output), { recursive: true });
  const from = Math.max(0, num("from", 0)), to = Math.min(info.dur, num("to", info.dur)), fps = num("fps", info.fps), scale = num("scale", 1), blur = num("blur", 1), alpha = ext === ".mov" || !!opt.alpha, W = 2 * Math.round((info.w * scale) / 2), H = 2 * Math.round((info.h * scale) / 2);
  const wav = async (f) => { const s = await page.evaluate(async ([a, z]) => { const x = await window.HAKUDO.headless.wav(a, z), r = new FileReader(); return new Promise((ok) => { r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(x); }); }, [from, to]); writeFileSync(f, Buffer.from(s, "base64")); };
  if (ext === ".json") { writeFileSync(output, await page.evaluate(() => window.HAKUDO.headless.json())); console.log(output); }
  else if (ext === ".wav") { await wav(output); console.log(output); }
  else if (ext === ".png") {
    // 1枚か、--sheet で一覧（場面ごとの見せ場を並べる。--per 4 なら1場面を4コマずつ、1段に1場面）
    const per = Math.max(1, Math.min(8, Math.round(num("per", 1))));
    const at = opt.at !== undefined ? String(opt.at).split(",").map(Number) : opt.sheet ? (opt.sheet === true ? info.scenes.flatMap((s) => (per > 1 ? Array.from({ length: per }, (_, i) => s.at + s.dur * (0.12 + (0.84 * i) / (per - 1))) : [s.at + s.dur * 0.62])) : Array.from({ length: num("sheet") }, (_, i) => (info.dur * (i + 0.5)) / num("sheet"))) : [Math.min(info.dur * 0.5, 3)];
    const u = await page.evaluate(async ([at, scale, alpha, one, per]) => { const h = window.HAKUDO.headless; if (one) return (await h.frame(at[0], { scale, transparent: alpha })).toDataURL("image/png"); const n = at.length, k = h.p.w >= h.p.h ? 3 : 5, cols = per > 1 ? per * (k === 3 ? 1 : 2) : Math.min(k, n), w = Math.round(1500 / cols), hh = Math.round((w * h.p.h) / h.p.w), c = document.createElement("canvas"); c.width = cols * w; c.height = Math.ceil(n / cols) * (hh + 22); const g = c.getContext("2d"); g.fillStyle = "#222"; g.fillRect(0, 0, c.width, c.height); g.font = "13px sans-serif"; for (let i = 0; i < n; i++) { const f = await h.frame(at[i], { scale: Math.min(1, (w * 1.5) / h.p.w) }), x = (i % cols) * w, y = Math.floor(i / cols) * (hh + 22); g.drawImage(f, x, y + 22, w - 4, hh - 4); g.fillStyle = "#fff"; g.fillText((per > 1 && i % per === 0 ? `[${i / per + 1}]  ` : "") + at[i].toFixed(2) + "s", x + 4, y + 15); } return c.toDataURL("image/png"); }, [at, scale, alpha, at.length === 1 && !opt.sheet, opt.sheet === true ? per : 1]);
    writeFileSync(output, Buffer.from(u.split(",")[1], "base64")); console.log(output);
  } else {
    const N = Math.max(1, Math.round((to - from) * fps)), A = join(tmp, "a.wav"), sound = ext !== ".gif"; if (sound) await wav(A);
    const crf = String(num("crf", ext === ".webm" ? 24 : 18)), bt = ["-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
    const enc = { ".mp4": ["-c:v", "libx264", "-preset", opt.preset ?? "slow", "-crf", crf, "-pix_fmt", "yuv420p", ...bt, "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart"], ".mov": ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", ...bt, "-c:a", "pcm_s16le"], ".webm": ["-c:v", "libvpx-vp9", "-crf", crf, "-b:v", "0", "-row-mt", "1", "-pix_fmt", alpha ? "yuva420p" : "yuv420p", ...bt, "-c:a", "libopus", "-b:a", "192k"], ".gif": ["-filter_complex", "[0:v]vflip,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4"] }[ext];
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(fps), "-i", "-", ...(sound ? ["-i", A, "-map", "0:v", "-map", "1:a"] : []), ...enc, output], { stdio: ["pipe", "inherit", "inherit"] }); let ended = null; const done = new Promise((r) => ff.on("close", (c) => { ended = c; r(c); })); ff.stdin.on("error", () => undefined);
    // 計算だけで描く環境では1つの画面が CPU を1つしか使えないので、画面を複数開いて手分けする。絵は番号順に並べ直して渡す
    const J = Math.max(1, Math.min(N, num("jobs", opt.gpu ? 1 : Math.min(8, cpus().length)))), wait = new Map(), t0 = Date.now(); let head = 0, next = 0, busy = false, wake = [], fail = null;
    const flush = async () => { if (busy) return; busy = true; while (wait.has(head)) { const d = wait.get(head); wait.delete(head++); if (ended !== null) throw new Error("ffmpeg が止まりました"); if (!ff.stdin.write(d)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]); for (const f of wake.splice(0)) f(); if (process.stderr.isTTY || head % Math.ceil(N / 10) === 0) process.stderr.write(`${process.stderr.isTTY ? "\r" : ""}${Math.round((100 * head) / N)}%  ${(head / ((Date.now() - t0) / 1000)).toFixed(1)}コマ/秒   ${process.stderr.isTTY ? "" : "\n"}`); } busy = false; };
    sink = async (d, i) => { if (d.length !== W * H * 4) throw new Error(`コマの大きさ ${d.length}`); wait.set(i, d); await flush(); };
    const draw = async (q) => { while (next < N && !fail) { if (next > head + J * 4) { await new Promise((r) => wake.push(r)); continue; } const i = next++; await q.evaluate(async ([i, t, o]) => { const d = await window.HAKUDO.headless.rgba(t, o), r = await (window.__p ?? Promise.resolve({ ok: true })); if (!r.ok) throw new Error("動画にまとめる途中で止まりました"); window.__p = fetch("/f?" + i, { method: "POST", body: new Blob([d]) }); }, [i, from + i / fps, { scale, blur, transparent: alpha }]); } await q.evaluate(async () => { const r = await (window.__p ?? { ok: true }); if (!r.ok) throw new Error("最後のコマを送れませんでした"); }); };
    await Promise.all([page, ...Array.from({ length: J - 1 }, async () => { const q = await start(); await ready(q); return q; })].map(async (q) => { try { await draw(await q); } catch (e) { fail ??= e; for (const f of wake.splice(0)) f(); } })); if (fail) throw fail; while (head < N) { await flush(); if (head < N) await new Promise((r) => setTimeout(r, 5)); } ff.stdin.end(); if ((await done) !== 0) throw new Error("ffmpeg が失敗しました"); if (process.stderr.isTTY) process.stderr.write("\n"); console.log(`${output}  ${W}×${H}  ${fps}fps  ${(N / fps).toFixed(2)}秒  （${((Date.now() - t0) / 1000).toFixed(0)}秒で完了）`);
  }
} catch (e) { console.error("✗ " + e.message.split("\n")[0]); code = 1; } finally { await Promise.all(all.map((x) => x.close())); srv.closeAllConnections?.(); srv.close(); rmSync(tmp, { recursive: true, force: true }); }
process.exit(code);
