import type { Color, Fill, Palette } from "./types";

export type RGBA = [number, number, number, number];
const cache = new Map<string, RGBA>();

export function parseColor(s: string): RGBA {
  const hit = cache.get(s);
  if (hit) return hit;
  let out: RGBA = [0, 0, 0, 1];
  const h = s.trim();
  if (h[0] === "#") {
    const [x, al] = h.slice(1).split("/") as [string, string?];
    const f = x.length <= 4 ? [...x].map((c) => c + c).join("") : x;
    const n = (i: number) => parseInt(f.slice(i, i + 2), 16);
    out = [n(0) || 0, n(2) || 0, n(4) || 0, (f.length >= 8 ? (Number.isNaN(n(6)) ? 255 : n(6)) / 255 : 1) * (al === undefined ? 1 : Number(al) || 0)];
  } else {
    const m = /rgba?\(([^)]+)\)/.exec(h);
    if (m) {
      const p = m[1]!.split(/[,\s/]+/).filter(Boolean).map(Number);
      out = [p[0] || 0, p[1] || 0, p[2] || 0, p[3] ?? 1];
    } else if (h === "white") out = [255, 255, 255, 1];
    else if (h === "transparent") out = [0, 0, 0, 0];
  }
  if (cache.size > 4000) cache.clear();
  cache.set(s, out);
  return out;
}

/** "$a/0.5" のような配色の名前を実際の色にする */
export function resolve(c: Color | undefined, p: Palette, d = "#000000"): RGBA {
  if (!c) return parseColor(d);
  if (c[0] === "$") {
    const [name, al] = c.slice(1).split("/");
    const base = parseColor((p as unknown as Record<string, string>)[name!] ?? d);
    return al ? [base[0], base[1], base[2], base[3] * Number(al)] : base;
  }
  return parseColor(c);
}
export const css = (c: RGBA): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${+c[3].toFixed(4)})`;
export const gl3 = (c: RGBA): [number, number, number] => [c[0] / 255, c[1] / 255, c[2] / 255];
export function hex(c: RGBA): string {
  return "#" + [c[0], c[1], c[2]].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}
export const mix = (a: RGBA, b: RGBA, x: number): RGBA => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x, a[3] + (b[3] - a[3]) * x];
/** 明るさ 0〜1（WCAG の相対輝度） */
export function lum(c: RGBA): number {
  const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function contrast(a: RGBA, b: RGBA): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** 塗りを canvas で使える形にする。box は塗る範囲（グラデーションの基準） */
export function paint(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, f: Fill | undefined | null, p: Palette, box: { x: number; y: number; w: number; h: number }, d = "#000000"): string | CanvasGradient {
  if (!f) return css(resolve(undefined, p, d));
  if (typeof f === "string") return css(resolve(f, p, d));
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  let g: CanvasGradient;
  if (f.type === "radial") g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(box.w, box.h) / 2 || 1);
  else {
    const a = ((f.angle ?? 90) * Math.PI) / 180;
    const L = Math.abs(box.w * Math.cos(a)) + Math.abs(box.h * Math.sin(a));
    const dx = (Math.cos(a) * L) / 2, dy = (Math.sin(a) * L) / 2;
    g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  }
  for (const [o, c] of f.stops) g.addColorStop(Math.max(0, Math.min(1, o)), css(resolve(c, p)));
  return g;
}
