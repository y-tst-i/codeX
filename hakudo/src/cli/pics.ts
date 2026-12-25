import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { load } from "./load";
import { readPx, writePng } from "./png";
import { sheet, unzip } from "./sounds";
import { byName } from "../audio/aivis";
import type { AssetMeta, Project } from "../engine/types";
import { cutout, frameLike, overlap, plate, sharpness, type Cut, type Px } from "../kit/cutout";
import { openPics, PICS, picNotes, picSheet, pictures, putPic, refFile, refsOf, reshapes, type Pic, type PicWish } from "../kit/picture";
import { recipeOf } from "../kit/recipes";

/* 動画ごとの画像：足りない画像の頼み文を出す・届いた画像を直して測って入れる・だめな1枚だけを頼み直す */
type Die = (m: string) => never; type FileAsset = AssetMeta & { file?: string }; type Read = (f: string) => { p: Project; notes: string[]; assets: FileAsset[] }; type Obj = Record<string, unknown>;
const PIC = /\.(png|jpe?g|webp|avif|heic|gif|bmp|tiff?)$/i, number = (f: string): number | undefined => { const m = /(?:^|[^a-z])gazo?u?[\s_-]*0*(\d{1,2})/i.exec(f) ?? /^0*(\d{1,2})(?=\D)/.exec(f) ?? /(\d{1,2})番/.exec(f); return m ? Number(m[1]) : undefined; };
interface Got { name: string; b: Buffer; key?: string } interface Done { c: Cut; faults: string[]; notes: string[]; over: number; /** 画面に出すと、今の絵より悪くなる */ useless?: boolean }
const bytes = (a: FileAsset): Buffer | null => (a.file && existsSync(a.file) ? readFileSync(a.file) : a.data ? Buffer.from(a.data.slice(a.data.indexOf(",") + 1), "base64") : null);

/** 渡された物を集める。フォルダは中の画像だけ、zip は開いて使う。「番号=ファイル」「素材の id=ファイル」でも書ける */
function gather(L: string[], die: Die): Got[] {
  const G: Got[] = []; for (const a of L) {
    const m = existsSync(resolve(a)) ? null : /^([^=]{1,60})=(.+)$/s.exec(a), f = resolve(m ? m[2]! : a), key = m?.[1]; if (!existsSync(f)) die(`${m ? m[2] : a} がありません`);
    if (statSync(f).isDirectory()) { const D = byName(readdirSync(f).filter((x) => PIC.test(x)).map((name) => ({ name }))); if (!D.length) die(`${a} の中に、画像のファイルがありません`); for (const x of D) G.push({ name: x.name, b: readFileSync(join(f, x.name)) }); continue; }
    const b = readFileSync(f); if (b.subarray(0, 2).toString("latin1") === "PK") { const Z = byName(unzip(b, basename(f), die, PIC)); if (!Z.length) die(`${basename(f)} の中に、画像のファイルがありません`); G.push(...Z); } else G.push({ name: basename(f), b, ...(key ? { key } : {}) });
  } return G;
}
/** 直して、測る。w と h は、画面で映るいちばん大きい横と縦 */
function finish(px: Px, as: PicWish["as"], o: { w?: number; h?: number; clear?: boolean; ref?: Px | null; loose?: boolean } = {}): Done | null {
  const c = as === "thing" ? cutout(px, { ...(o.clear ? { clear: true } : {}) }) : plate(px); if (!c) return null; const faults = [...c.faults], notes = [...c.notes]; if (c.dead) return { c, faults, notes, over: 0, useless: true };
  let real = 1; if (as !== "thing") { real = sharpness(px); if (real < 0.93) notes.push(`横${Math.round(px.w * real)}pxくらいの絵を、広げた物に見える。細かさは、その大きさぶんしか無い`); }
  const W = c.box.w * real, H = c.box.h * real, over = o.w ? (as === "thing" ? Math.max(o.w, o.h ?? 0) / Math.max(W, H) : Math.max(o.w / W, (o.h ?? 0) / H)) : 0; if (over > 1.25) faults.push(as === "back" ? `動画で映す大きさ（横${o.w}px）に足りない。寄った時に、元の${over.toFixed(2)}倍に広がる` : `動画で映す大きさに足りない。元の${over.toFixed(2)}倍に広がる`); else if (over > 1.05) notes.push(`寄った時に、元の${over.toFixed(2)}倍に広がる。気になる時は、カメラの寄りを少し小さくする`);
  let useless = false; if (o.ref) { const k = overlap(c.img, o.ref); if (k < 0.9 && !o.loose) { faults.push(`前の姿と、形か角度が違う（重なり${Math.round(k * 100)}%）`); useless = true; } else notes.push(`前の姿との重なり ${Math.round(k * 100)}%`); c.img = frameLike(c.img, o.ref); }
  return { c, faults, notes, over, ...(useless ? { useless } : {}) };
}
const tell = (d: Done, as: PicWish["as"], pass?: string): void => { const s = d.c.after; console.log(d.faults.length ? `  ✗ 測れる条件：不合格。${d.faults.join("。")}` : `  ○ 測れる条件：合格${as === "thing" ? `（中の透け ${s.inner.toFixed(1)}%・外の薄い背景 ${s.haze.toFixed(1)}%・縁の違う色 ${s.stain.toFixed(1)}%）` : ""}${pass ? `。見て決める条件：${pass}` : ""}`); for (const n of d.notes) console.log("  ◇ " + n); };

/** 台本に、届いた画像を書き足す */
function patchStory(x: Obj, w: PicWish, id: string, fault: string, first?: string): void {
  const S = ((x.story as Obj | undefined) ?? x).scenes as Obj[], L = w.found === "size" ? w.places.slice(0, 1) : w.places; for (const q of L) {
    const s = S[q.i]; if (!s) continue; const P = (Array.isArray(s.pics) ? s.pics : s.pics ? [s.pics] : []) as Obj[]; s.pics = P; let o = P.find((y) => y.need === w.what || (y.made === id && !!id)); if (!o) P.push((o = { need: w.what, ...(first ?? w.to ? { to: first ?? w.to } : {}), ...(w.swap ? { after: q.of } : {}), as: w.as })); if (id) o.made = id; if (fault) o.fault = fault; else delete o.fault;
  }
}
/** 空いている写真の枠の、欄の名前。自分で組んだ絵なら、名前を付けておく */
function emptySlot(x: Obj, w: PicWish): string | undefined { const s = (((x.story as Obj | undefined) ?? x).scenes as Obj[])[w.places[0]!.i]!, v = (s.slots ?? {}) as Obj, q = recipeOf(String(s.recipe ?? ""))?.slots.find((k) => (k.kind === "image" && !v[k.k]) || (k.kind === "images" && !(v[k.k] as unknown[] | undefined)?.length)); if (q) return q.k; const l = (Array.isArray(s.layers) ? (s.layers as Obj[]) : []).find((y) => y.type === "image" && !y.src); if (!l) return undefined; return (l.tag ??= l.id ?? `gazo${w.n}`) as string; }
function patchProject(p: Project, w: PicWish, id: string, fault: string): Project {
  let r = p; const L = w.found === "size" ? w.places.slice(0, 1) : w.places; for (const q of L) { const s = r.scenes[q.i]!, old = (s.pics ?? []).find((y) => y.what === w.what), e: Pic = { ...(old ?? { t: q.t, of: q.of, what: w.what, as: w.as, ...(w.to ? { to: w.to } : {}), ...(w.swap ? { swap: true } : {}), ...(w.ref ? { ref: w.ref } : {}), ...(w.found === "size" ? { was: w.to! } : {}) }), ...(id ? { made: id } : {}) }; delete e.fault; if (fault) e.fault = fault; r = { ...r, scenes: r.scenes.map((x, j) => (j === q.i ? { ...x, pics: [...(x.pics ?? []).filter((y) => y !== old), e] } : x)) }; if (id) r = putPic(r, q.i, e); } return r;
}

export function picsCommand(rest: string[], read: Read, die: Die, write: (p: Project, a: FileAsset[]) => string): void {
  const clean = rest.indexOf("--clean"), clear = rest.indexOf("--clear"); if (clear >= 0) rest.splice(clear, 1);
  if (clean >= 0) { // 台本なしで、もらった画像を整えるだけ
    rest.splice(clean, 1); if (rest.length < 2) die("使い方: pics --clean 画像… 出力するフォルダ [--clear ガラスや水]"); let to = ""; const dir = resolve((to = rest.pop()!)); if (existsSync(dir) && !statSync(dir).isDirectory()) die("最後に、出力するフォルダの名前を書いてください"); mkdirSync(dir, { recursive: true }); let bad = 0; const G = gather(rest, die); for (const g of G) {
      const px = readPx(g.name, g.b, die); let solid = true; for (let i = 3; i < px.d.length; i += 4) if (px.d[i]! < 128) { solid = false; break; } let as: PicWish["as"] = "thing", d = finish(px, "thing", { clear: clear >= 0 }); if (solid && d?.c.dead) { as = "back"; d = finish(px, "back"); } if (!d) { console.log(`✗ ${g.name}：何も写っていません`); bad++; continue; }
      const f = join(dir, g.name.replace(/\.\w+$/, "") + ".png"); writeFileSync(f, writePng(d.c.img)); console.log(`${g.name}　${px.w}×${px.h} → ${as === "back" ? `背景 ${d.c.box.w}×${d.c.box.h}` : `物の大きさ ${d.c.box.w}×${d.c.box.h}`}`); tell(d, as); if (d.faults.length) bad++;
    } console.log(`${G.length}枚のうち、${G.length - bad}枚が合格\n✓ ${to}`); return;
  }
  const g = rest.indexOf("--again"), again = g >= 0 ? rest.splice(g, 2)[1] ?? die("--again の後に、頼み直す画像の番号を書いてください") : undefined, src = rest[0] ?? die("使い方: pics 台本.json [頼み文.txt] ／ pics 台本.json 届いた画像… 出力.json ／ pics 台本.json --again 番号 だめな点 [頼み直し文.txt] ／ pics --clean 画像… フォルダ");
  const raw = load(src) as Obj, full = raw.hakudo === 1, o = rest.length > 1 ? rest.at(-1)! : undefined, r = read(src); fine(r.p, r.assets); const { pick, rest: over, hints } = pictures(r.p), S = raw.story && typeof raw.story === "object" ? (raw.story as Obj) : raw, plainStory = !full && Array.isArray(S.scenes) && S.scenes.length === r.p.scenes.length, label = (w: PicWish): string => `${w.n}（${w.places[0]!.of}）`;
  /** 頼み文と、添える画像を書き出す */
  const hand = (p: Project, out: string | undefined, only?: number): void => { const dir = out ? resolve(out).replace(/\.\w+$/, "") + "_添える画像" : undefined, L = openPics(p).filter((w) => only === undefined || w.n === only), R = refsOf(p, L), s = picSheet(p, only, dir ? basename(dir) : undefined); if (!s) return; if (!out) { console.log("\n" + s); return; } sheet(out, s); console.log("✓", out); if (!R.length || !dir) return; mkdirSync(dir, { recursive: true }); for (const a of R) { const f = r.assets.find((x) => x.id === a.id) ?? a; if ((f as FileAsset).file) copyFileSync((f as FileAsset).file!, join(dir, refFile(a))); else { const b = bytes(f); if (b) writeFileSync(join(dir, refFile(a)), b); } } console.log(`✓ ${join(dirname(out), basename(dir))}（${R.map(refFile).join("、")}。頼み文といっしょに渡す）`); };
  if (again !== undefined) { // だめだった1枚だけを、だめな点を書いて頼み直す
    const w = pick.find((x) => x.n === Number(again)) ?? die(`${again}番の画像は頼んでいません。頼んだのは ${pick.map(label).join("・") || "ありません"} です`), out = rest.slice(1).find((x) => /\.txt$/i.test(x)), why = rest.slice(1).filter((x) => x !== out).join("。").trim(); if (!w.made && !w.fault) die(`${label(w)} は、まだ届いていません。頼み文は pics 台本.json 頼み文.txt で出ます`);
    const fault = [...new Set([w.fault, why].filter(Boolean))].join("。") || die("だめな点を書いてください（例：--again 2 \"ふたの角度が違う\"）"), html = !/\.(json|hakudo)$/i.test(src); if (plainStory) patchStory(raw, w, w.made ?? "", fault); const q = plainStory ? r.p : patchProject(r.p, w, w.made ?? "", fault);
    if (!html) writeFileSync(resolve(src), plainStory ? JSON.stringify(raw) : write(q, r.assets)); console.log(`${w.n}　${w.places[0]!.at.toFixed(1)}秒「${w.places[0]!.of}」だけの、頼み直し文`); const n = html ? q : read(src).p; if (!html) fine(n, r.assets); hand(n, out, w.n); return;
  }
  if (!o || /\.txt$/i.test(o)) {
    if (!pick.length) { console.log("足りない画像は見つかりませんでした。この動画だけの画像も作るなら、場面の pics に need を書いてください"); for (const h of hints) console.log("・" + h); return; }
    console.log(`この動画のために作ってもらう画像（${pick.length}枚）`); for (const l of picNotes(r.p)) console.log("  " + l); for (const w of pick.filter((x) => x.made && !x.fault)) console.log(`  ${label(w)}：もう入っています`); for (const w of over) console.log(`・${PICS}枚を超えるので、頼みません：${w.places[0]!.at.toFixed(1)}秒「${w.places[0]!.of}」${w.what}`); for (const h of hints) console.log("・" + h);
    hand(r.p, o); return;
  }
  if (extname(o).toLowerCase() !== ".json") die("最後に、出力する .json の名前を書いてください"); const G = gather(rest.slice(1, -1), die), dir = resolve(o).replace(/\.\w+$/, "") + "_画像", metas: FileAsset[] = [], swapped = new Map<string, FileAsset>(); mkdirSync(dir, { recursive: true });
  // 番号か、今ある素材の id か、順番で、入れる所を決める
  const P: { w: PicWish; g: Got; how: string }[] = [], left: Got[] = [], over2: { a: FileAsset; g: Got }[] = [];
  for (const x of G) { const n = x.key && /^\d{1,2}$/.test(x.key) ? Number(x.key) : undefined, a = x.key && n === undefined ? r.p.assets.find((y) => y.id === x.key || y.name === x.key) : undefined; if (x.key && n === undefined) { if (!a) die(`素材「${x.key}」はありません。あるのは ${r.p.assets.filter((y) => y.kind === "image").map((y) => y.id).join("・") || "ありません"}`); over2.push({ a: r.assets.find((y) => y.id === a!.id) ?? a!, g: x }); continue; } const k = n ?? number(x.name), w = pick.find((y) => y.n === k); if (w) P.push({ w, g: x, how: n === undefined && !/gazo?u?[\s_-]*\d/i.test(x.name) ? "名前の番号だけで決めた。違う絵なら、「番号=ファイル」で指定し直す" : "" }); else if (n) die(`${n}番の画像は頼んでいません。頼んだのは ${pick.map(label).join("・") || "ありません"} です`); else left.push(x); }
  const wait = pick.filter((w) => (!w.made || w.fault) && !P.some((q) => q.w === w)); if (left.length && left.length === wait.length) left.forEach((x, i) => P.push({ w: wait[i]!, g: x, how: left.length > 1 ? "名前に番号が無いので、順番で入れた。絵を見て確かめる" : "" })); else if (left.length) die(`どの画像か決められないファイルがあります：${left.map((x) => x.name).join("、")}\n「番号=ファイル」の形で書いてください。待っている画像は ${wait.map((x) => `${x.n}（${x.what.slice(0, 24)}…）`).join("・") || "もうありません"}。今ある素材と入れ替えるなら「素材の id=ファイル」`);
  const got = new Map<PicWish, { g: Got; d: Done; how: string }>(), score = (d: Done): number => (d.c.dead ? 1000 : 0) + d.faults.length * 100 + d.notes.length;
  for (const { w, g: x, how } of P.sort((a, b) => Number(a.w.swap) - Number(b.w.swap))) { const ref = w.swap && w.ref ? r.assets.find((a) => a.id === w.ref) ?? r.p.assets.find((a) => a.id === w.ref) : undefined, rb = ref ? bytes(ref) : null, mae = w.from ? [...got].find(([y]) => y.n === w.from)?.[1].d : undefined, d = finish(readPx(x.name, x.b, die), w.as, { w: w.w, h: w.h, clear: w.clear, loose: reshapes(w), ref: rb ? readPx(ref!.name, rb, die) : mae && !mae.useless ? mae.c.img : null }); if (!d) { console.log(`◇ ${x.name}：何も写っていません。この所は、今のままにします`); continue; } const old = got.get(w); if (old) console.log(`・${w.n}番に2枚届いたので、くせの少ない方を使います：${score(d) < score(old.d) ? x.name : old.g.name}`); if (!old || score(d) < score(old.d)) got.set(w, { g: x, d, how }); }
  let p = r.p; const add = (m: FileAsset): void => { p = { ...p, assets: [...p.assets.filter((a) => a.id !== m.id), (({ file: _f, ...q }) => q)(m)] }; };
  for (const [w, { g: x, d, how }] of [...got].sort((a, b) => a[0].n - b[0].n)) {
    const px = d.c.img, at = w.places.map((q) => `${q.at.toFixed(1)}秒「${q.of}」`).join("・"); console.log(`${w.n}　${x.name} → ${w.places.length > 3 ? `${w.places[0]!.at.toFixed(1)}秒「${w.places[0]!.of}」ほか${w.places.length - 1}か所` : at}　${w.as === "thing" ? `物の大きさ ${d.c.box.w}×${d.c.box.h}` : `${px.w}×${px.h}`}`); tell(d, w.as, w.pass ?? "本物に見え、ほかの絵と光と質感がそろう"); if (how) console.log("  ◇ " + how); const slot = plainStory && w.found === "empty" ? emptySlot(raw, w) : undefined; if (d.useless) { console.log("  → 使えないので、今の絵のままにします"); if (plainStory) patchStory(raw, w, w.made ?? "", d.faults.join("。"), slot); else p = patchProject(p, w, w.made ?? "", d.faults.join("。")); continue; }
    if (w.found === "size" && w.over && d.over >= w.over - 0.02) { console.log("  → 今の絵より細かくならないので、今の絵のままにします"); continue; }
    const id = `gazo_${w.n}`, f = join(dir, `${id}.png`), m: FileAsset = { id, name: `${id}.png`, kind: "image", mime: "image/png", w: px.w, h: px.h, what: w.what.slice(0, 120), file: f }; writeFileSync(f, writePng(px)); metas.push(m); add(m); const fault = d.faults.join("。"); if (plainStory) patchStory(raw, w, id, fault, slot); else p = patchProject(p, w, id, fault);
  }
  // 今ある素材の、入れ替え
  for (const { a, g: x } of over2) { const px = readPx(x.name, x.b, die); let hole = false; for (let i = 3; i < px.d.length; i += 4) if (px.d[i]! < 128) { hole = true; break; } const as = hole ? "thing" : "back", d = finish(px, as); console.log(`${a.id}　${x.name} と入れ替え　${d ? `${as === "thing" ? "物の大きさ " : ""}${d.c.box.w}×${d.c.box.h}` : ""}`); if (!d) { console.log("  ◇ 何も写っていません。今のままにします"); continue; } tell(d, as); const f = join(dir, `${a.id.replace(/[^\w-]/g, "_")}.png`), m: FileAsset = { id: a.id, name: a.name, kind: "image", mime: "image/png", w: d.c.img.w, h: d.c.img.h, ...(a.what ? { what: a.what } : {}), file: f }; writeFileSync(f, writePng(d.c.img)); swapped.set(a.id, m); add(m); }
  if (!metas.length && !swapped.size) console.log("入れられる画像がありませんでした。今の絵のままで、動画は完成します"); const fresh = [...metas, ...swapped.values()], keep = <T extends { id?: unknown }>(L: T[]): T[] => L.filter((a) => !fresh.some((m) => m.id === a.id));
  if (plainStory) { const from = dirname(resolve(src)), to = dirname(resolve(o)); raw.assets = [...keep((Array.isArray(raw.assets) ? raw.assets : []) as Obj[]).map((a) => (typeof a.file === "string" && from !== to ? { ...a, file: resolve(from, a.file) } : a)), ...fresh.map((m) => ({ ...m, file: relative(to, m.file!) || m.file }))]; writeFileSync(resolve(o), JSON.stringify(raw)); } else writeFileSync(resolve(o), write(p, [...keep(r.assets), ...fresh]));
  const n = read(o); fine(n.p, n.assets); for (const t of n.notes.filter((y) => /pics：/.test(y))) console.log("・" + t); const N = picNotes(n.p); console.log(N.length ? `まだ頼む画像（このままでも動画は完成します。頼み文は pics ${o} 頼み文.txt、1枚だけなら --again 番号）\n${N.map((l) => "  " + l).join("\n")}` : "頼んだ画像は、全部入りました"); console.log("✓", o);
}
/** 画面いっぱいに映す絵が、小さい絵を広げた物でないかを見ておく */
function fine(p: Project, A: FileAsset[]): void { for (const a of p.assets) { if (a.kind !== "image" || !/png|jpeg|webp/.test(a.mime) || (a.w ?? 0) < 900 || !p.scenes.some((s) => s.layers.some((l) => l.type === "image" && l.src === a.id))) continue; const b = bytes(A.find((x) => x.id === a.id) ?? a); if (!b) continue; try { const px = readPx(a.name, b, () => { throw 0; }); let hole = false; for (let i = 3; i < px.d.length; i += 64) if (px.d[i]! < 128) { hole = true; break; } if (hole) continue; const k = sharpness(px); if (k < 0.93) a.real = Math.round(px.w * k); } catch { /* 開けない形式は、そのまま */ } } }
