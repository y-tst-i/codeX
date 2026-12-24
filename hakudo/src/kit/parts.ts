import type { Layer, TextLayer } from "../engine/types";
import { flat, keys, str, txt, type Box, type C, type Ground, type Slot, type Style } from "./core";

/* 型を組む時に共通で使う小道具 */
export const t = (k: string, label: string, def: string, hint?: string): Slot => ({ k, label, kind: "text", def, hint });
export const long = (k: string, label: string, def: string, hint?: string): Slot => ({ k, label, kind: "long", def, hint });
export const items = (k: string, label: string, def: string[], hint = "1行に1つ", max = 6): Slot => ({ k, label, kind: "items", def, hint, max });
export const pr = (k: string, label: string, def: { label: string; value: number; hi?: boolean }[], hint = "名前, 数値（強調する行は最後に , * ）"): Slot => ({ k, label, kind: "pairs", def, hint, max: 8 });
export const num = (k: string, label: string, def: number): Slot => ({ k, label, kind: "num", def });
export const img = (k: string, label: string): Slot => ({ k, label, kind: "image", def: "" });
/** 絵を何枚か、順番に */
export const imgs = (k: string, label: string, max = 9): Slot => ({ k, label, kind: "images", def: [], max });
export const ch = (k: string, label: string, def: string, options: [string, string][]): Slot => ({ k, label, kind: "choice", def, options });
export const VAR = (n: number): Slot => ch("v", "並べ方", "0", Array.from({ length: n }, (_, i) => [String(i), ["A", "B", "C", "D"][i]!]));
export const HERO: Slot = ch("hero", "飾りの絵", "0", [["0", "1つ目"], ["1", "2つ目"], ["2", "3つ目"], ["3", "4つ目"], ["none", "なし"]]);

export const isV = (c: C) => c.S.id === "mincho";
/** 飾りの絵が何の絵か。使わない時は空 */
export const heroName = (S: Style, v: unknown): string => (v === "none" ? "" : S.heroes[(Number(v) || 0) % S.heroes.length]!);
export const heroOf = (c: C, k: Ground, b: Box, v: unknown): Layer[] => (v === "none" ? [] : c.S.hero(c, k, b, Number(v) || 0).map((l) => ({ ...l, tag: "hero" })));
/** 短い間に出し切る動きに縮める */
export const quick = (a: TextLayer["tin"], d: number): TextLayer["tin"] => (a ? { ...a, dur: Math.min(a.dur ?? 0.6, d * 0.4), gap: Math.min(a.gap ?? 0.03, d * 0.04) } : a);
/** 字数で見出しの大きさを決める */
export const big = (c: C, text: string, max = 0.19, min = 0.075): number => { const n = Math.max(...text.replace(/\*/g, "").split("\n").map((s) => [...s].length)), k = c.P ? 1.02 : 1.35; return Math.max(min, Math.min(max, (k / Math.max(3, n)) * 0.98)) * c.U; };
export const kick = (c: C, k: Ground, text: string, x: number, y: number, al: "left" | "center" | "right" = "left", d = 0.05): Layer[] => (text ? c.S.kick(c, k, text, x, y, al, c.U * 0.035, d) : []);
export const full = (c: C): Box => [-c.w * 0.01, -c.h * 0.01, c.w * 1.02, c.h * 1.02];
/** 札の上に絵を置く時の地。札が明るい（暗い）作風では、地の明るさも合わせる */
export const cardGround = (c: C, k: Ground): Ground => { const i = c.S.id; return i === "pop" || i === "kami" ? { ...k, dark: false } : i === "crayon" || i === "ukiyo" || i === "manga" ? { ...k, bg: "#ffffff", fg: "$fg", ac: "$a", sub: "$fg/0.85", dark: false } : i === "pixel" ? { ...k, bg: "$bg", fg: "$fg", ac: "$c", dark: true } : k; };
export const inkOf = (c: C, k: Ground) => c.S.cardInk?.(k) ?? { fg: k.fg, ac: k.ac };
/** 目を引く丸い札の色。地と主役の色を避ける */
export const badge = (k: Ground): string => ["$a", "$b", "$c", "$fg"].find((q) => q !== flat(k) && q !== k.ac && q !== k.fg) ?? "$b";
/** 縦組みの見出し。右端から左へ流す */
export const vhead = (c: C, k: Ground, text: string, b: Box, size: number, o: Partial<TextLayer> = {}): TextLayer => txt(c, text, b, size, { font: "$head", color: k.fg, em: { color: k.ac }, align: "left", vertical: true, ...c.S.head(c, k), ax: 1, x: b[0] + b[2], v: "top", ...o });
export const image = (c: C, src: unknown, b: Box, o: object = {}): Layer => c.L("image", { ...(src ? { src: str(src) } : {}), x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, w: b[2], h: b[3], fit: "cover", kb: [1.02, 1.14], kbx: [0, 0.015], ...o } as never);
export const cutScene = (z0 = 1, z1 = 1.045): { cam: { zoom: ReturnType<typeof keys> } } => ({ cam: { zoom: keys([0, z0, "linear"], [20, z0 + (z1 - z0) * 5]) } });

