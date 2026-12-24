import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { CORNERS, readBrand, SHOWS } from "../engine/brand";
import { contrast, parseColor } from "../engine/color";
import { logoFacts, svgFacts, type LogoFacts } from "../engine/logo";
import type { Brand } from "../engine/types";
import { pickJson } from "../ai/story";
import { brandStyle } from "../kit/brand";
import { STYLES } from "../kit/styles";

/* 会社の設定のファイルを読む。ロゴは、設定の中に入っていても、となりのファイルでもよい */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x), IMG: Record<string, string> = { png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** PNG を画素に戻す（8ビットの普通の PNG だけ。それ以外は null） */
function png(b: Buffer): { w: number; h: number; d: Uint8Array } | null {
  if (b.toString("latin1", 1, 4) !== "PNG") return null; let p = 8, w = 0, h = 0, ct = 0, pal: Buffer | null = null, tr: Buffer | null = null; const z: Buffer[] = [];
  while (p < b.length) { const n = b.readUInt32BE(p), k = b.toString("latin1", p + 4, p + 8), q = b.subarray(p + 8, p + 8 + n); p += 12 + n; if (k === "IHDR") { w = q.readUInt32BE(0); h = q.readUInt32BE(4); ct = q[9]!; if (q[8] !== 8 || q[12]) return null; } else if (k === "PLTE") pal = q; else if (k === "tRNS") tr = q; else if (k === "IDAT") z.push(q); else if (k === "IEND") break; }
  const ch = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[ct]; if (!ch || w * h > 6e7) return null; const r = inflateSync(Buffer.concat(z)), L = w * ch, o = new Uint8Array(w * h * 4); let up = new Uint8Array(L);
  for (let y = 0; y < h; y++) {
    const f = r[y * (L + 1)]!, s = r.subarray(y * (L + 1) + 1, (y + 1) * (L + 1)), c = new Uint8Array(L);
    for (let i = 0; i < L; i++) { const a = i >= ch ? c[i - ch]! : 0, u = up[i]!, e = i >= ch ? up[i - ch]! : 0, q = a + u - e, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - e); c[i] = s[i]! + (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? u : e) : 0); }
    for (let x = 0; x < w; x++) { const i = x * ch, j = (y * w + x) * 4; if (ct === 3) { const k = c[i]!; o[j] = pal![k * 3]!; o[j + 1] = pal![k * 3 + 1]!; o[j + 2] = pal![k * 3 + 2]!; o[j + 3] = tr?.[k] ?? 255; } else if (ch <= 2) { o[j] = o[j + 1] = o[j + 2] = c[i]!; o[j + 3] = ch === 2 ? c[i + 1]! : 255; } else { o[j] = c[i]!; o[j + 1] = c[i + 1]!; o[j + 2] = c[i + 2]!; o[j + 3] = ch === 4 ? c[i + 3]! : 255; } } up = c;
  }
  return { w, h, d: o };
}
/** 大きな絵は間引いてから数える */
function facts(b: Buffer, ext: string): LogoFacts | null {
  if (ext === "svg") return svgFacts(b.toString("utf8")); const q = ext === "png" ? png(b) : null; if (!q) return null; const k = Math.max(1, Math.max(q.w, q.h) / 240), w = Math.max(1, Math.round(q.w / k)), h = Math.max(1, Math.round(q.h / k)), d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.min(q.h - 1, Math.floor((y + 0.5) * k)) * q.w + Math.min(q.w - 1, Math.floor((x + 0.5) * k))) * 4; d.set(q.d.subarray(i, i + 4), (y * w + x) * 4); } return { ...logoFacts(d, w, h), w: q.w, h: q.h };
}
/** SVG は大きさだけを書き、色は動画を作る時に画面で調べる（文字から数えた色は、おおよそなので） */
const known = (k: LogoFacts | null, e: string): Partial<LogoFacts> => (!k ? {} : e === "svg" ? { w: k.w, h: k.h } : k);
/** 設定のファイルを、ロゴの絵まで入った1つの形にする */
export function loadBrand(f: string, die: (m: string) => never): Obj {
  const abs = resolve(f); if (!existsSync(abs)) die(`会社の設定 ${f} がありません`); return inlineBrand(pickJson(readFileSync(abs, "utf8")) as Obj, dirname(abs), die);
}
export function inlineBrand(x: Obj, dir: string, die: (m: string) => never): Obj {
  const one = (q: Obj): Obj => {
    if (typeof q.data === "string") { const m = /^data:image\/([\w+.-]+);base64,(.*)$/s.exec(q.data), e = m?.[1] === "svg+xml" ? "svg" : m?.[1] ?? ""; if (q.inks || !m) return q; return { ...q, ...known(facts(Buffer.from(m[2]!, "base64"), e), e) }; }
    if (typeof q.file !== "string") return q; const p = isAbsolute(q.file) ? q.file : join(dir, q.file), e = extname(p).slice(1).toLowerCase(); if (!existsSync(p)) die(`ロゴ ${q.file} がありません`); if (!IMG[e]) die(`ロゴ ${q.file} の形式には対応していません（png・svg・jpg・webp）`); const b = readFileSync(p), { file: _f, ...o } = q; return { ...o, name: basename(p), data: `data:${IMG[e]};base64,${b.toString("base64")}`, ...known(facts(b, e), e) };
  };
  return isObj(x.logo) ? { ...x, logo: { ...one(x.logo), ...(isObj(x.logo.light) ? { light: one(x.logo.light) } : {}) } } : x;
}
/** 決めた設定の中身を、言葉で見せる */
export function tellBrand(x: Obj): { brand: Brand; text: string } | null {
  const { brand: b, notes } = readBrand(x); if (!b) return null; const L = b.logo, S = STYLES.map((s) => { const p = brandStyle(s, b).palette; return `  ${s.id.padEnd(9)} 地 ${p.bg}　字 ${p.fg}　主役 ${p.a}　2色目 ${p.b}　（字の読みやすさ ${contrast(parseColor(p.fg), parseColor(p.bg)).toFixed(1)}）`; });
  return { brand: b, text: [`「${b.name}」の設定`, `色　会社の色 ${b.colors.main}${b.colors.sub ? `　2つ目 ${b.colors.sub}` : ""}${b.colors.accent ? `　目立たせる色 ${b.colors.accent}` : ""}${b.colors.paper ? `　明るい地 ${b.colors.paper}` : ""}${b.colors.ink ? `　字 ${b.colors.ink}` : ""}`, `書体　見出し ${b.fonts.head ?? "作風のまま"}　本文 ${b.fonts.body ?? "おまかせ"}　数字 ${b.fonts.num ?? "おまかせ"}`, L ? `ロゴ　${L.w}×${L.h}　色 ${L.inks?.map(([c]) => c).join("・") ?? "（動画を作る時に調べます）"}${L.back ? `　背景つき（${L.back}）。透明な背景の PNG か SVG だと、どの地にもなじみます` : ""}${L.light ? "　暗い地用の版あり" : ""}\n　　　出す場面：${SHOWS.find(([k]) => k === L.show)![1]}　すみの位置：${CORNERS.find(([k]) => k === L.at)![1]}${L.word ? "　社名の入ったロゴ（最後の画面で名前を重ねて書かない）" : ""}` : "ロゴ　なし", ...notes.map((n) => "・" + n), "", "作風ごとの当てはめ", ...S].join("\n") };
}
