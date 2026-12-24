import { FONTS } from "./fonts";
import type { AssetMeta, Brand, BrandLogo, Corner, LogoArt, LogoShow } from "./types";

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x), HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const long = (h: string): string => (h.length === 4 ? "#" + [...h.slice(1)].map((c) => c + c).join("") : h).toLowerCase();

/* 会社の設定の読み込み */
export const SHOWS: [LogoShow, string][] = [["end", "最後の画面だけ"], ["ends", "最初と最後"], ["all", "全部の場面（すみ）と最後"], ["none", "出さない"]];
export const CORNERS: [Corner, string][] = [["tr", "右上"], ["tl", "左上"], ["br", "右下"], ["bl", "左下"]];
export const LOGO_ID = "brandlogo", LIGHT_ID = "brandlogo_light";
function art(x: Obj, src: string): LogoArt | null {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0), w = n(x.w), h = n(x.h);
  const inks = (Array.isArray(x.inks) ? x.inks : []).flatMap((q): [string, number][] => (Array.isArray(q) && typeof q[0] === "string" && HEX.test(q[0]) ? [[long(q[0]), Math.max(0, Math.min(1, Number(q[1]) || 0))]] : [])).slice(0, 5);
  return { src: typeof x.src === "string" && x.src ? x.src : src, w: w || 1, h: h || 1, ...(inks.length ? { inks } : {}), ...(typeof x.back === "string" && HEX.test(x.back) ? { back: long(x.back) } : {}) };
}
/** どんな形で書かれていても、使える会社の設定に直す。直した所は notes に残す。会社の色が無ければ null */
export function readBrand(x: unknown): { brand: Brand | null; notes: string[] } {
  const notes: string[] = []; if (!isObj(x)) return { brand: null, notes: ["会社の設定の形になっていません"] };
  const C = isObj(x.colors) ? x.colors : {}, F = isObj(x.fonts) ? x.fonts : {}, col = (k: string, label: string): Obj => { const v = C[k]; if (v === undefined || v === null || v === "") return {}; if (typeof v === "string" && HEX.test(v.trim())) return { [k]: long(v.trim()) }; notes.push(`会社の設定の${label}「${String(v)}」は色として読めません（#1a2b3c の形で書いてください）`); return {}; };
  const font = (k: string, label: string): Obj => { const v = F[k]; if (typeof v !== "string" || !v) return {}; if (FONTS.some((f) => f.family === v)) return { [k]: v }; notes.push(`会社の設定の${label}の書体「${v}」は無いので、作風の書体を使います（使える書体は list fonts で見られます）`); return {}; };
  const colors = { ...col("main", "会社の色"), ...col("sub", "2つ目の色"), ...col("accent", "目立たせる色"), ...col("paper", "明るい地"), ...col("ink", "字の色") } as Partial<Brand["colors"]>;
  if (!colors.main) { notes.push("会社の設定に、会社の色（colors.main）がありません"); return { brand: null, notes }; }
  const L = isObj(x.logo) ? x.logo : null, name = typeof x.name === "string" ? x.name.trim().slice(0, 60) : ""; let logo: BrandLogo | undefined;
  if (L && (L.src || L.data || L.file)) {
    const a = art(L, LOGO_ID)!, li = isObj(L.light) && (L.light.src || L.light.data || L.light.file) ? art(L.light, LIGHT_ID) : null;
    logo = { ...a, ...(li ? { light: li } : {}), show: SHOWS.some(([k]) => k === L.show) ? (L.show as LogoShow) : "end", at: CORNERS.some(([k]) => k === L.at) ? (L.at as Corner) : "tr", size: Math.max(0.5, Math.min(2, Number(L.size) || 1)), word: typeof L.word === "boolean" ? L.word : a.w / a.h > 2.2 };
  }
  const W = isObj(x.was) && isObj(x.was.palette) && isObj(x.was.fonts) ? (x.was as unknown as Brand["was"]) : undefined;
  return { brand: { id: typeof x.id === "string" && x.id ? x.id.slice(0, 40) : "b_" + slug(name || colors.main), name: name || "会社", colors: colors as Brand["colors"], fonts: { ...font("head", "見出し"), ...font("body", "本文"), ...font("num", "数字") }, ...(logo ? { logo } : {}), ...(W ? { was: W } : {}) }, notes };
}
const slug = (s: string): string => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return (h >>> 0).toString(36); };
/** 設定に入っているロゴの絵（data: の文字）。素材として足すために取り出す */
export type ArtAsset = AssetMeta & { data: string };
/** ほかの動画や Claude のチャットへ持って行くための、1つのファイル。ロゴの絵も中に入る */
export function brandFile(b: Brand, data: Record<string, string | undefined>): Record<string, unknown> {
  const art = ({ src, ...a }: LogoArt) => ({ ...a, ...(data[src] ? { data: data[src] } : {}) }), { was: _w, logo, ...o } = b; return { hakudo_brand: 1, ...o, ...(logo ? { logo: { ...art(logo), show: logo.show, at: logo.at, size: logo.size, word: logo.word, ...(logo.light ? { light: art(logo.light) } : {}) } } : {}) };
}
export function brandArt(x: unknown): ArtAsset[] {
  const L = isObj(x) && isObj(x.logo) ? x.logo : null; if (!L) return [];
  return ([[L, LOGO_ID, "ロゴ"], [L.light, LIGHT_ID, "ロゴ（暗い地用）"]] as const).flatMap(([q, id, name]) => { const d = isObj(q) && typeof q.data === "string" ? q.data : "", m = /^data:(image\/[\w+.-]+)[;,]/.exec(d); return m && isObj(q) ? [{ id: typeof q.src === "string" && q.src ? q.src : id, name, kind: "image" as const, mime: m[1]!, ...(typeof q.w === "number" && typeof q.h === "number" ? { w: q.w, h: q.h } : {}), data: d }] : []; });
}
