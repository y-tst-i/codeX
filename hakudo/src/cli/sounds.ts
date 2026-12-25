import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { inflateRawSync } from "node:zlib";
import { load } from "./load";
import { byName, wavPcm } from "../audio/aivis";
import { sfxInfo } from "../audio/library-index";
import { hits, tidy, voice, type Hit, type Tidy } from "../audio/made";
import { doubts } from "../audio/sfx-fit";
import { wavBlob } from "../audio/mix";
import type { AssetMeta, Project } from "../engine/types";
import { soundCheck, soundName, soundPlan, usedSounds } from "../kit/sound";
import { askSheet, MOST, wishes, wishNotes, type Wish } from "../kit/wish";

/* 動画ごとの音：頼み文を出す・届いたファイルを整えて入れる・前の動画と音を変える */
type Die = (m: string) => never; type FileAsset = AssetMeta & { file?: string }; type Read = (f: string) => { p: Project; notes: string[]; assets: FileAsset[] };
const SOUND = /\.(wav|mp3|m4a|aac|ogg|oga|opus|flac|aiff?|webm|mp4|mov|caf|wma)$/i, NOFF = "WAV のほかの形式を読むには ffmpeg が必要です。ChatGPT に「WAVで渡して」と頼み直すか、ffmpeg のある環境で入れてください";
interface Got { name: string; ch: Float32Array[]; sr: number; bytes: number }

/** 名前の付け方に頼らず、中身を見て読む。WAV はそのまま、ほかは ffmpeg で */
function decode(name: string, b: Buffer, die: Die): Got {
  const own = (): Got | null => { if (b.subarray(0, 4).toString("latin1") !== "RIFF" || ![16, 24, 32].includes(b.readUInt16LE(34)) || ![1, 3, 0xfffe].includes(b.readUInt16LE(20))) return null; try { const w = wavPcm(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); return w.ch[0]?.length ? { name, ...w, bytes: b.length } : null; } catch { return null; } };
  const w = b.length > 44 ? own() : null; if (w) return w; const c = spawnSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vn", "-f", "f32le", "-ac", "2", "-ar", "48000", "-"], { input: b, maxBuffer: 1 << 28 }); if (c.error && (c.error as NodeJS.ErrnoException).code === "ENOENT") return die(`${name}：${NOFF}`);
  let o = c.stdout as Buffer; // 目次が後ろにある mp4・m4a は、流し込みでは読めないので、ファイルにして読む
  if (!o?.length) { const t = join(process.env.TMPDIR ?? "/tmp", `hakudo-oto-${process.pid}${extname(name) || ".bin"}`); writeFileSync(t, b); o = spawnSync("ffmpeg", ["-v", "error", "-i", t, "-vn", "-f", "f32le", "-ac", "2", "-ar", "48000", "-"], { maxBuffer: 1 << 28 }).stdout as Buffer; spawnSync("rm", ["-f", t]); }
  if (!o?.length) return die(`${name} は、音として読めませんでした（中身が壊れているか、音の入っていないファイルです）`);
  const n = Math.floor(o.length / 8), L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = o.readFloatLE(i * 8); R[i] = o.readFloatLE(i * 8 + 4); } return { name, ch: [L, R], sr: 48000, bytes: b.length };
}
export function unzip(b: Buffer, name: string, die: Die, want = SOUND): { name: string; b: Buffer }[] {
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) return die(`${name} を開けませんでした`); const o: { name: string; b: Buffer }[] = []; let p = b.readUInt32LE(e + 16);
  for (let n = b.readUInt16LE(e + 10); n--; ) { const m = b.readUInt16LE(p + 10), cs = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), f = b.toString("utf8", p + 46, p + 46 + nl), at = b.readUInt32LE(p + 42), d = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(d, d + cs); if (want.test(f) && !/(^|\/)(\.|__MACOSX)/.test(f)) o.push({ name: basename(f), b: m ? inflateRawSync(raw, { maxOutputLength: 1 << 28 }) : raw }); p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); }
  return o;
}
const number = (f: string): number | undefined => { const m = /(?:^|[^a-z])oto[\s_-]*0*(\d{1,2})/i.exec(f) ?? /^0*(\d{1,2})(?=\D)/.exec(f) ?? /(\d{1,2})番/.exec(f); return m ? Number(m[1]) : undefined; };
interface Put { w: Wish; g: Got; only?: Hit; how: string }
/** どのファイルが、どの頼みの音か。名前で決まらない物は、まだ頼んでいる所にだけ入れる */
function pair(G: { g: Got; n?: number }[], L: Wish[], die: Die): Put[] {
  const out: Put[] = [], left: Got[] = []; for (const { g, n } of G) { const k = n ?? number(g.name), w = L.find((x) => x.n === k) ?? L.find((x) => x.places.some((q) => g.name.normalize("NFKC").includes(q.of.normalize("NFKC")))); if (w) out.push({ w, g, how: !n && !/oto[\s_-]*\d/i.test(g.name) && number(g.name) === w.n ? `名前の番号だけで決めた。「${w.places[0]!.of}」の音でなければ、「番号=ファイル」で指定し直す` : "" }); else if (n) die(`${n}番の音は頼んでいません。頼んだのは ${L.map((x) => `${x.n}（${x.places[0]!.of}）`).join("・")} です`); else left.push(g); }
  const rest = L.filter((w) => (!w.made || w.fault) && !out.some((o) => o.w === w)), parts = left.length === 1 && rest.length > 1 ? loudHits(left[0]!) : [];
  if (left.length && left.length === rest.length) left.forEach((g, i) => out.push({ w: rest[i]!, g, how: left.length > 1 ? "名前に番号が無いので、順番で入れた" : "" }));
  else if (parts.length === rest.length && parts.length > 1) rest.forEach((w, i) => out.push({ w, g: left[0]!, only: parts[i]!, how: `1つのファイルに${parts.length}つ入っていたので、${i + 1}つ目を使った` }));
  else if (left.length) die(`どの音か決められないファイルがあります：${left.map((g) => g.name).join("、")}\n「番号=ファイル」の形で書いてください。待っている音は ${rest.map((x) => `${x.n}（${x.places[0]!.of}：${x.what.slice(0, 24)}…）`).join("・") || "もうありません"}`);
  return out;
}
const loudHits = (g: Got): Hit[] => { const H = hits(g.ch, g.sr, 0.35), top = Math.max(0, ...H.map((h) => h.top)); return H.filter((h) => h.top > top * 0.12); };

/** 作品・台本・渡した HTML のどれからでも、使っている音を読む */
function soundsOf(x: string, read: Read, die: Die): string[] {
  if (!existsSync(resolve(x))) { const L = x.split(/[,、\s]+/).filter((s) => sfxInfo(s)); return L.length ? L : die(`${x} がありません（前の動画の台本・HTML か、音の id を「card,cloth」のように書いてください）`); }
  return usedSounds(read(x).p);
}
type Obj = Record<string, unknown>;
const same = (a: unknown, b: string): boolean => { const n = (s: string): string => s.normalize("NFKC").replace(/[\s*、。，．「」"]/g, ""); return typeof a === "string" && n(a) === n(b); };
/** 台本に、届いた音を書き足す。どの場面のどこかは頼みの一覧（places）が知っている */
function patchStory(x: Obj, w: Wish, id: string, vol: number | undefined, fault: string): boolean {
  const S = ((x.story as Obj | undefined) ?? x).scenes as Obj[]; for (const q of w.places) {
    const s = S[q.i]; if (!s) return false; const L = (Array.isArray(s.sounds) ? s.sounds : s.sounds ? [s.sounds] : []) as Obj[]; s.sounds = L; let o = L.find((y) => same(y.of, q.of) && (typeof y.need === "string" || !w.found));
    if (!o) L.push((o = { of: q.of, need: w.what, dur: w.dur })); o.made = id; if (vol !== undefined) o.vol = vol; /* 仮の音に合わせた大きさは、届いた音には使わない */ if (fault) o.fault = fault; else delete o.fault; delete o.heard;
  }
  return true;
}
function patchProject(p: Project, w: Wish, id: string, vol: number | undefined, fault: string): void {
  for (const q of w.places) { const s = p.scenes[q.i]!, n = (s.need ?? []).find((y) => y.of === q.of && Math.abs(y.t - q.t) < 0.01); if (n) { n.made = id; if (fault) n.fault = fault; else delete n.fault; delete n.heard; } else s.need = [...(s.need ?? []), { t: q.t, of: q.of, what: w.what, dur: w.dur, made: id, ...(fault ? { fault } : {}) }]; if (vol === undefined) continue;
    const C = p.audio.sfx.filter((c) => c.sc === s.id), k = Math.max(0, ...C.map((c) => Number(/_s(\d+)$/.exec(c.id)?.[1] ?? 0))) + 1; p.audio.sfx = [...p.audio.sfx.filter((c) => !(c.sc === s.id && new RegExp(`^${s.id}_s\\d+$`).test(c.id) && c.of === q.of)), { id: `${s.id}_s${k}`, sc: s.id, t: q.t, sound: id, vol, of: q.of }]; }
}

/** Windows のメモ帳でも読める形で書く */
export const sheet = (f: string, s: string): void => writeFileSync(resolve(f), "\ufeff" + s.replace(/\n/g, "\r\n") + "\r\n");
export async function soundsCommand(rest: string[], read: Read, die: Die, write: (p: Project, a: FileAsset[]) => string): Promise<void> {
  if (rest.includes("--plan")) { const a = rest.filter((x) => x !== "--plan"), r = read(a[0] ?? die("使い方: sounds 台本.json --plan [一覧.txt]")), t = soundPlan(r.p), M = soundCheck(r.p).filter((q) => q.must).length, x = `${t}\n${M ? `✗ 必ず直す所が${M}個あります（check で見る）` : "○ 必ず直す所はありません"}`; if (a[1]) { writeFileSync(resolve(a[1]), "\ufeff" + x); console.log("✓", a[1]); } else console.log(x); return; }
  const h = rest.indexOf("--ok"), good = h >= 0 ? rest.splice(h).slice(1).flatMap((x) => x.split(/[,、\s]+/)).filter(Boolean) : undefined, g = rest.indexOf("--again"), again = g >= 0 ? rest.splice(g, 2)[1] ?? die("--again の後に、頼み直す音の番号を書いてください") : undefined, b = rest.indexOf("--before"), prev = b >= 0 ? rest.splice(b, 2)[1] ?? die("--before の後に、前の動画の台本・HTML か、音の id を書いてください") : undefined, src = rest[0] ?? die("使い方: sounds 台本.json [頼み文.txt] ／ sounds 台本.json 届いた音… 出力.json ／ sounds 台本.json --before 前の動画 [出力.json]");
  const raw = load(src) as Obj, full = raw.hakudo === 1, o = rest.length > 1 ? rest.at(-1)! : undefined;
  if (prev !== undefined) {
    if (full) die("前の動画と音を変えるのは、台本（story.json）に対してです"); const B = soundsOf(prev, read, die), was = usedSounds(read(src).p).filter((s) => B.includes(s)), t = ((raw.story as Obj | undefined) ?? raw), f = o ?? src; t.before = B; writeFileSync(resolve(f), JSON.stringify(raw)); const now = usedSounds(read(f).p).filter((s) => B.includes(s));
    console.log(`前の動画と同じ音：${was.length}種 → ${now.length}種${now.length ? `（${now.map(soundName).join("・")}。言葉の意味で決まる音か、台本で名指しした音。その物の音なら、そのままでよい）` : ""}\n✓ ${f}`); return;
  }
  const r = read(src), { pick, rest: over } = wishes(r.p), S = raw.story && typeof raw.story === "object" ? (raw.story as Obj) : raw, plainStory = !full && Array.isArray(S.scenes) && S.scenes.length === r.p.scenes.length;
  if (good) { // 本人が聞いて、よいと言った音
    if (/\.html?$/i.test(src)) die("--ok は、台本（story.json）か作品の .json に付けてください"); const L = pick.filter((w) => w.made && (!good.length || good.includes(String(w.n)))); if (!L.length) die("届いている音に、その番号はありません");
    for (const w of L) for (const q of w.places) { const x = plainStory ? ((S.scenes as Obj[])[q.i]!.sounds as Obj[] | undefined)?.find((y) => same(y.of, q.of) && y.made) : (r.p.scenes[q.i]!.need ?? []).find((y) => y.of === q.of && y.made) as Obj | undefined; if (x) { x.heard = true; delete x.fault; } }
    writeFileSync(resolve(src), plainStory ? JSON.stringify(raw) : write(r.p, r.assets)); console.log(`本人が聞いて、よいと決めた音：${L.map((w) => `${w.n}「${w.places[0]!.of}」`).join("・")}\n✓ ${src}`); return;
  }
  if (again !== undefined) { // だめだった1つだけを、だめな点を書いて頼み直す
    const w = pick.find((x) => x.n === Number(again)) ?? die(`${again}番の音は頼んでいません。頼んだのは ${pick.map((x) => `${x.n}（${x.places[0]!.of}）`).join("・")} です`), out = rest.slice(1).find((x) => /\.txt$/i.test(x)), why = rest.slice(1).filter((x) => x !== out).join("。").trim(); if (!w.made) die(`${w.n}番「${w.places[0]!.of}」は、まだ届いていません。頼み文は sounds 台本.json 頼み文.txt で出ます`);
    const fault = [...new Set([w.fault, why].filter(Boolean))].join("。") || die("だめな点を書いてください（例：--again 2 \"短くて、カチッと聞こえる\"）"); if (plainStory) patchStory(raw, w, w.made!, undefined, fault); else patchProject(r.p, w, w.made!, undefined, fault);
    const html = !/\.(json|hakudo)$/i.test(src); if (!html) writeFileSync(resolve(src), plainStory ? JSON.stringify(raw) : write(r.p, r.assets)); const s = askSheet(html ? r.p : read(src).p, w.n)!; console.log(`${w.n}　${w.places[0]!.at.toFixed(1)}秒「${w.places[0]!.of}」だけの、頼み直し文`); if (out) { sheet(out, s); console.log("✓", out); } else console.log("\n" + s); return;
  }
  if (!o || /\.txt$/i.test(o)) {
    if (!pick.length) { console.log("手持ちの音で足りています。この動画だけの音も作るなら、見せ場の絵や言葉の sounds に need を2〜4個書いてください"); return; }
    const done = pick.filter((w) => w.made && !w.fault), s = askSheet(r.p); console.log(`この動画のために作ってもらう音（${pick.length}個）`); for (const l of wishNotes(r.p)) console.log("  " + l); for (const w of done) console.log(`  ${w.n}　${w.places[0]!.at.toFixed(1)}秒「${w.places[0]!.of}」：もう入っています`); for (const w of over) console.log(`・${MOST}個を超えるので、頼みません：${w.places[0]!.at.toFixed(1)}秒「${w.places[0]!.of}」${w.temp.length ? "（仮の音のまま）" : "（無音のまま）"}`);
    if (pick.length < 2) console.log("・1個だけです。見せ場の絵か、店の名前が出る所にも、この動画だけの音を考えてください（要らなければ、このままでよい）"); if (!s) return; if (o) { sheet(o, s); console.log("✓", o); } else console.log("\n" + s); return;
  }
  if (extname(o).toLowerCase() !== ".json") die("最後に、出力する .json の名前を書いてください"); if (!pick.length) die("この台本には、頼んだ音（need）がありません");
  // 届いた物を集める。フォルダは中の音だけ、zip は開いて使う
  const G: { g: Got; n?: number }[] = []; for (const a of rest.slice(1, -1)) {
    const m = /^(\d{1,2})=(.+)$/s.exec(a), f = resolve(m ? m[2]! : a), n = m ? Number(m[1]) : undefined; if (!existsSync(f)) die(`${m ? m[2] : a} がありません`);
    if (statSync(f).isDirectory()) { const D = byName(readdirSync(f).filter((x) => SOUND.test(x)).map((name) => ({ name }))), O = D.filter((x) => /oto[\s_-]*\d/i.test(x.name)), U = O.length ? O : D; if (!U.length) die(`${a} の中に、音のファイルがありません`); for (const x of U) G.push({ g: decode(x.name, readFileSync(join(f, x.name)), die) }); continue; }
    const B = readFileSync(f); if (B.subarray(0, 2).toString("latin1") === "PK") { const Z = byName(unzip(B, basename(f), die)); if (!Z.length) die(`${basename(f)} の中に、音のファイルがありません`); for (const x of Z) G.push({ g: decode(x.name, x.b, die) }); } else G.push({ g: decode(basename(f), B, die), ...(n ? { n } : {}) });
  }
  const P = pair(G, pick, die), dir = resolve(o).replace(/\.\w+$/, "") + "_音", got = new Map<Wish, { q: Put; t: Tidy }>(); mkdirSync(dir, { recursive: true });
  for (const q of P) { const t = tidy(q.g.ch, q.g.sr, q.w.dur, q.only, q.w.hold); if (!t) { console.log(`◇ ${q.g.name}：音が入っていません（無音）。この所は、今のままにします`); continue; } const old = got.get(q.w), bad = (x: Tidy): number => x.faults.length * 100 + x.notes.length * 10 + Math.abs(x.dur - q.w.dur); if (old) console.log(`・${q.w.n}番に2つ届いたので、くせの少ない方を使います：${bad(t) < bad(old.t) ? q.g.name : old.q.g.name}`); if (!old || bad(t) < bad(old.t)) got.set(q.w, { q, t }); }
  if (!got.size) die("入れられる音がありませんでした"); const metas: FileAsset[] = [];
  for (const [w, { q, t }] of [...got].sort((a, b) => a[0].n - b[0].n)) {
    const id = `oto_${w.n}`, f = join(dir, `${id}.wav`); writeFileSync(f, Buffer.from(await wavBlob(t.ch, t.sr).arrayBuffer())); metas.push({ id, name: w.places[0]!.of, kind: "audio", mime: "audio/wav", dur: +t.dur.toFixed(3), sync: t.sync, file: f });
    const fault = t.faults.join("。"); if (plainStory) patchStory(raw, w, id, t.vol, fault); else patchProject(r.p, w, id, t.vol, fault); const cutBy = t.head + t.tail; console.log(`${w.n}　${q.g.name} → ${w.places.map((x) => `${x.at.toFixed(1)}秒「${x.of}」`).join("・")}　${t.dur.toFixed(2)}秒${t.from ? `（${(q.g.ch[0]!.length / q.g.sr).toFixed(1)}秒のうち、${t.from.map(([x, y]) => `${x.toFixed(2)}〜${y.toFixed(2)}秒`).join("と、")}を${t.from.length > 1 ? "つないで" : "切り出して"}使った）` : cutBy > 0.05 ? `（前${t.head.toFixed(2)}秒・後ろ${t.tail.toFixed(2)}秒を切った）` : ""}、大きさをそろえた`); console.log(fault ? `  ✗ 測れる条件：不合格。${fault}` : `  ○ 長さ・割れ・雑音：問題なし（はっきり鳴る所 ${t.live.toFixed(2)}秒）`); for (const d of doubts(voice(t.ch, t.sr), w.real, w.what)) console.log("  ▲ " + d); console.log(`  耳で確かめてほしい（まだ合格ではない）：${w.pass}`); for (const n of [...(q.how ? [q.how] : []), ...t.notes]) console.log("  ◇ " + n);
  }
  const keep = (L: unknown): Obj[] => (Array.isArray(L) ? (L as Obj[]) : []).filter((a) => !metas.some((m) => m.id === a.id));
  if (plainStory) { const from = dirname(resolve(src)), to = dirname(resolve(o)); raw.assets = [...keep(raw.assets).map((a) => (typeof a.file === "string" && from !== to ? { ...a, file: resolve(from, a.file) } : a)), ...metas.map((m) => ({ ...m, file: relative(to, m.file!) || m.file }))]; writeFileSync(resolve(o), JSON.stringify(raw)); }
  else { const A = [...r.assets.filter((a) => !metas.some((m) => m.id === a.id)), ...metas]; r.p.assets = [...r.p.assets.filter((a) => !metas.some((m) => m.id === a.id)), ...metas.map(({ file: _f, ...m }) => m)]; writeFileSync(resolve(o), write(r.p, A)); }
  const left = wishNotes(read(o).p); console.log(left.length ? `まだ頼む音（このままでも動画は完成します。頼み文は sounds ${o} 頼み文.txt、1つだけなら --again 番号）\n${left.map((l) => "  " + l).join("\n")}` : "頼んだ音は、全部入りました"); console.log("✓", o);
}
