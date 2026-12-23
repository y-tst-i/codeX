import { parseColor as parseRgb, resolve } from "./color";
import { val } from "./ease";
import { hash } from "./rng";
import type { ArtLayer, Project } from "./types";

/**
 * 景色の絵。1枚ずつ奥行きを変えて置けるよう、部品に分けて描く。
 * 色は時間帯（time）で決まるので、同じ部品でも朝と夜で別の絵になる。
 */
type X2 = CanvasRenderingContext2D;
export interface Tone { top: string; mid: string; low: string; sun: string; far: string; back: string; near: string; ink: string; ground: string; lit: string; light: string; dark: boolean }
export const TONES: Record<string, Tone> = {
  dawn: { top: "#27356f", mid: "#8f6fa6", low: "#ffbf8f", sun: "#fff0c8", far: "#8b7aa8", back: "#5a5287", near: "#332d55", ink: "#1b1733", ground: "#5b527e", lit: "#ffc79a", light: "#ffdc9c", dark: true },
  morning: { top: "#74b4ea", mid: "#bfe2f4", low: "#fff1d6", sun: "#ffffff", far: "#b4cfe0", back: "#86a9c4", near: "#4d6f8f", ink: "#24384f", ground: "#d9d5c7", lit: "#fff3d6", light: "#fff2cc", dark: false },
  day: { top: "#2f8fe0", mid: "#7cc6f2", low: "#e2f5fb", sun: "#ffffff", far: "#a6cfe4", back: "#6fa7c2", near: "#3c6f86", ink: "#1f3d4d", ground: "#cfd6cf", lit: "#ffffff", light: "#fff7dc", dark: false },
  dusk: { top: "#3a2f73", mid: "#d15f7d", low: "#ffb866", sun: "#fff0b8", far: "#a5648c", back: "#6a3f74", near: "#3a2350", ink: "#1e122f", ground: "#6d4468", lit: "#ffb27a", light: "#ffd98c", dark: true },
  night: { top: "#060a1f", mid: "#10204b", low: "#2c4585", sun: "#f3f0dc", far: "#22366e", back: "#17244f", near: "#0d1531", ink: "#060a1a", ground: "#1b2547", lit: "#5f7fc4", light: "#ffcd74", dark: true },
  midnight: { top: "#04060f", mid: "#090f26", low: "#172448", sun: "#e9ecf5", far: "#141f42", back: "#0f1733", near: "#080c1f", ink: "#03050d", ground: "#11182f", lit: "#4a68a8", light: "#ffc56a", dark: true },
  rain: { top: "#46525f", mid: "#717f8c", low: "#a9b4ba", sun: "#dfe5e6", far: "#8b99a4", back: "#5f6d79", near: "#38434e", ink: "#1c242c", ground: "#66727b", lit: "#c2d0d6", light: "#ffd99a", dark: true },
  snow: { top: "#8fa9c4", mid: "#c3d3e2", low: "#f1f3f5", sun: "#ffffff", far: "#c1d0de", back: "#93a9bf", near: "#566d86", ink: "#2c3c50", ground: "#eef2f6", lit: "#ffffff", light: "#ffdf9f", dark: false }
};
export const TIMES = [...Object.keys(TONES), "paper"] as const;
/** 時間帯の色。paper は作品の配色だけで描く（作風に合わせた色面の絵になる） */
export function toneOf(time: string | undefined, p: Project): Tone {
  const t = TONES[time ?? "day"]; if (t) return t;
  const h = (c: string) => hex(resolve(c, p.palette)), bg = h("$bg"), fg = h("$fg"), a = h("$a"), b = h("$b"), c = h("$c"), m = (x: string, y: string, k: number) => mixRgb(x, y, k), dark = lum(bg) < 0.4;
  return { top: m(bg, b, 0.2), mid: m(bg, b, 0.08), low: bg, sun: a, far: m(bg, b, 0.24), back: m(bg, b, 0.5), near: m(b, fg, 0.5), ink: fg, ground: m(bg, fg, 0.12), lit: dark ? m(bg, "#ffffff", 0.3) : "#ffffff", light: c, dark };
}
const hex = (q: readonly number[]): string => "#" + [0, 1, 2].map((i) => Math.round(Math.max(0, Math.min(255, q[i]!))).toString(16).padStart(2, "0")).join("");
export const lum = (c: string): number => { const [r, g, b] = parseRgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const mixRgb = (a: string, b: string, k: number): string => { const p = parseRgb(a), q = parseRgb(b); return hex([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]); };
export const mix = (a: string, b: string, k: number): string => mixRgb(a, b, Math.max(0, Math.min(1, k)));
export const al = (c: string, a: number): string => { const [r, g, b] = parseRgb(c); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`; };

/** 描くための道具。単位は1080画面の px に近い u */
export class Pen {
  private i = 0;
  constructor(public x: X2, public w: number, public h: number, public T: Tone, public sd: number, public u: number, public k: number) {}
  r(a = 0, b = 1): number { return a + (b - a) * hash(this.i++, this.sd); }
  at(n: number, a = 0, b = 1): number { return a + (b - a) * hash(n, this.sd + 101); }
  lin(x0: number, y0: number, x1: number, y1: number, ...s: [number, string][]): CanvasGradient { const g = this.x.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of s) g.addColorStop(o, c); return g; }
  rect(x: number, y: number, w: number, h: number, f: string | CanvasGradient, r = 0): this { this.x.fillStyle = f; this.x.beginPath(); if (r) this.x.roundRect(x, y, w, h, r); else this.x.rect(x, y, w, h); this.x.fill(); return this; }
  poly(p: [number, number][], f: string | CanvasGradient): this { const x = this.x; x.fillStyle = f; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); return this; }
  dot(cx: number, cy: number, r: number, f: string | CanvasGradient, sy = 1): this { this.x.fillStyle = f; this.x.beginPath(); this.x.ellipse(cx, cy, r, r * sy, 0, 0, 7); this.x.fill(); return this; }
  line(p: [number, number][], c: string, w: number, cap: CanvasLineCap = "round"): this { const x = this.x; x.strokeStyle = c; x.lineWidth = w; x.lineCap = cap; x.lineJoin = "round"; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); return this; }
  /** ぼんやり光る */
  glow(cx: number, cy: number, r: number, c: string, a = 1, sy = 1): this { const x = this.x; x.save(); x.globalCompositeOperation = "lighter"; x.translate(cx, cy); x.scale(1, sy); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, al(c, a)); g.addColorStop(0.18, al(c, a * 0.55)); g.addColorStop(0.5, al(c, a * 0.16)); g.addColorStop(1, al(c, 0)); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.restore(); return this; }
  /** 今あるものの上にだけ、粒の陰を散らす。ang の向きへ濃くなる */
  grain(x0: number, y0: number, w: number, h: number, c: string, a: number, ang = 90, dens = 1, from = 0.25): this {
    const x = this.x, s = Math.max(1 / this.k, 1.5 * this.u), n = Math.min(26000, Math.round(((w * h) / (s * s)) * 0.3 * dens)), dx = Math.cos((ang * Math.PI) / 180), dy = Math.sin((ang * Math.PI) / 180); x.save(); x.globalCompositeOperation = "source-atop"; x.fillStyle = al(c, a); x.beginPath();
    for (let i = 0; i < n; i++) { const u = hash(i, this.sd + 7), v = hash(i, this.sd + 8), q = ((u - 0.5) * dx + (v - 0.5) * dy) / (Math.abs(dx) + Math.abs(dy)) + 0.5; if (hash(i, this.sd + 9) > Math.max(0, (q - from) / (1 - from)) ** 1.5) continue; x.rect(x0 + u * w, y0 + v * h, s, s); }
    x.fill(); x.restore(); return this;
  }
  /** 今あるものの上にだけ色を重ねる */
  atop(f: () => void, op: GlobalCompositeOperation = "source-atop"): this { this.x.save(); this.x.globalCompositeOperation = op; f(); this.x.restore(); return this; }
  text(s: string, cx: number, cy: number, size: number, c: string, weight = 700, align: CanvasTextAlign = "center", font = "Zen Kaku Gothic New"): this { const x = this.x; x.fillStyle = c; x.font = `${weight} ${size}px "${font}", "Hk Sans", sans-serif`; x.textAlign = align; x.textBaseline = "middle"; x.fillText(s, cx, cy); return this; }
}
const noise = (x: number, s: number): number => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return hash(i, s) * (1 - k) + hash(i + 1, s) * k; };
const fbm = (x: number, s: number, o = 4): number => { let v = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { v += noise(x, s + i * 13) * a; n += a; x *= 2.03; a *= 0.5; } return v / n; };

export type ArtIn = Omit<ArtLayer, "p1" | "lit"> & { p1?: number; lit?: number };
export type Paint = (p: Pen, l: ArtIn, t: number) => void;
/** [名前, 標準の横幅, 標準の高さ（どちらも画面の短い辺が1）, 描き方, 時間で変わるか] */
export const ART: Record<string, { name: string; w: number; h: number; draw: Paint; live?: boolean; flat?: boolean; /** 光や葉が箱の外へはみ出す分の余白（1080画面の px） */ bleed?: number }> = {};
export const def = (id: string, name: string, w: number, h: number, draw: Paint, o: { live?: boolean; flat?: boolean; bleed?: number } = {}): void => { ART[id] = { name, w, h, draw, ...o }; };

/* ---------- 空 ---------- */
def("sky", "空", 0, 0, (p, l) => {
  const { w, h, T, u } = p, sx = (l.p1 ?? (T === TONES.day || T === TONES.morning ? 0.78 : 0.68)) * w, sy = (l.p2 ?? (T === TONES.dawn ? 0.62 : T === TONES.dusk ? 0.58 : 0.24)) * h, night = T === TONES.night || T === TONES.midnight;
  p.rect(0, 0, w, h, p.lin(0, 0, 0, h, [0, T.top], [0.42, T.mid], [0.78, T.low], [1, mix(T.low, T.sun, 0.25)]));
  if (T !== TONES.rain && sy > -h) { if (night) { p.glow(sx, sy, 300 * u, T.sun, 0.34); p.dot(sx, sy, 44 * u, T.sun); p.atop(() => { p.dot(sx + 14 * u, sy - 8 * u, 9 * u, al(T.far, 0.14)); p.dot(sx - 14 * u, sy + 12 * u, 12 * u, al(T.far, 0.12)); }); } else { p.glow(sx, sy, 620 * u, T.sun, T.dark ? 0.75 : 0.6); p.dot(sx, sy, (T.dark ? 62 : 46) * u, mix(T.sun, "#ffffff", 0.4)); } }
  if (T.dark && T !== TONES.rain) { const n = night ? 190 : 46; for (let i = 0; i < n; i++) { const y = p.at(i * 3) ** 1.5 * h * 0.62, a = p.at(i * 3 + 1, 0.15, 0.95) * (1 - y / (h * 0.75)); p.dot(p.at(i * 3 + 2) * w, y, (p.at(i * 3 + 400) ** 4 * 2.1 + 0.7) * u, al("#ffffff", a)); } }
  // 地平線の近くにたなびく薄い雲。下の縁に光が当たる
  const nC = T === TONES.day ? 4 : 9; for (let i = 0; i < nC; i++) { const y = h * p.at(900 + i, 0.4, 0.86), W = w * p.at(930 + i, 0.18, 0.6), x = w * p.at(960 + i, -0.1, 0.95), H = p.at(990 + i, 5, 20) * u, x2 = p.x; x2.fillStyle = al(T.dark ? mix(T.mid, T.low, 0.45) : "#ffffff", 0.34); x2.beginPath(); x2.moveTo(x, y); x2.bezierCurveTo(x + W * 0.3, y - H * 1.5, x + W * 0.6, y - H, x + W, y); x2.bezierCurveTo(x + W * 0.7, y + H * 0.5, x + W * 0.35, y + H * 0.6, x, y); x2.fill(); if (T.dark) p.line([[x + W * 0.16, y + H * 0.28], [x + W * 0.8, y + H * 0.22]], al(T.sun, night ? 0.05 : 0.3), 2 * u); }
  p.grain(0, 0, w, h, T.top, 0.16, -90, 0.7, 0.35).grain(0, 0, w, h, "#ffffff", 0.05, 90, 0.4, 0.4);
}, { flat: true });
/** もくもくした雲 */
def("cloud", "雲", 1.7, 0.42, (p, l) => {
  const { w, h, T } = p, n = Math.round(l.n ?? 3), lit = mix(T.low, "#ffffff", T.dark ? 0.2 : 0.85), sh = mix(T.mid, T.low, 0.4);
  for (let c = 0; c < n; c++) {
    const W = (w / n) * p.r(0.75, 1.15), x0 = (w * c) / n + p.r(-0.06, 0.06) * w, H = h * p.r(0.55, 0.95), y0 = h * p.r(0.86, 0.97), m = 8, O = document.createElement("canvas"); O.width = p.x.canvas.width; O.height = p.x.canvas.height; const q = O.getContext("2d")!; q.setTransform(p.x.getTransform()); const P = new Pen(q, w, h, T, p.sd + c * 17, p.u, p.k), balls = Array.from({ length: m }, (_, i) => { const u = (i + 0.5) / m, e = Math.sin(u * Math.PI) ** 0.7, r = H * (0.2 + 0.26 * e) * p.r(0.8, 1.15); return [x0 + W * (0.08 + 0.84 * u), y0 - r * 0.75 - H * 0.42 * e * p.r(0.5, 1), r] as const; });
    for (const [x, y, r] of balls) P.dot(x, y, r, lit); P.rect(x0 + W * 0.05, y0 - H * 0.3, W * 0.9, H * 0.3, lit, H * 0.15);
    P.atop(() => { P.rect(x0 - W, y0 - H * 1.2, W * 3, H * 1.3, P.lin(0, y0 - H * 0.75, 0, y0, [0, al(sh, 0)], [1, al(sh, 0.95)])); for (const [x, y, r] of balls) P.dot(x + r * 0.28, y + r * 0.42, r * 0.8, al(sh, 0.32)); for (const [x, y, r] of balls) P.dot(x - r * 0.1, y - r * 0.12, r * 0.72, al(lit, 0.6)); }); P.grain(x0, y0 - H, W, H, mix(sh, T.top, 0.3), 0.5, 70, 0.8, 0.35);
    p.x.save(); p.x.setTransform(1, 0, 0, 1, 0, 0); p.x.drawImage(O, 0, 0); p.x.restore();
  }
});

/* ---------- 遠景 ---------- */
def("mountain", "山なみ", 2.4, 0.5, (p, l) => {
  const { w, h, T } = p, c = [T.far, T.back, T.near][Math.max(0, Math.min(2, Math.round(l.n ?? 1) - 1))]!, rough = l.p1 ?? 1, f = (x: number) => h * (0.08 + 0.8 * (1 - fbm((x / w) * 3.2 * rough + p.sd, p.sd, 5)) ** 1.1), x2 = p.x, pts: [number, number][] = []; for (let i = 0; i <= 160; i++) pts.push([(w * i) / 160, f((w * i) / 160)]);
  p.poly([...pts, [w, h], [0, h]], p.lin(0, 0, 0, h, [0, c], [1, mix(c, T.low, 0.45)])); void x2;
  // 光の当たる斜面
  p.atop(() => { for (let i = 1; i < 160; i++) { const [a, b] = pts[i]!; if (b < pts[i - 1]![1] && b < pts[i + 1]![1] && b < h * 0.55) { const L = h * p.r(0.18, 0.4); p.poly([[a, b], [a - L * 0.7, b + L], [a - L * 0.24, b + L * 0.7], [a - L * 0.05, b + L * 1.1], [a + L * 0.1, b + L * 0.45]], al(mix(c, T.lit, 0.55), 0.3)); } } }); p.grain(0, 0, w, h * 0.8, T.ink, 0.2, 0, 0.7, 0.2);
});
def("fuji", "富士山", 1.9, 0.62, (p) => {
  const { w, h, T } = p, c = mix(T.far, T.back, 0.4), x = p.x, side = (s: number): [number, number][] => Array.from({ length: 30 }, (_, i) => { const u = i / 29; return [w / 2 + s * (w * 0.036 + w * 0.46 * u ** 1.55), h * (0.05 + 0.95 * u ** 0.86)]; });
  p.poly([...side(-1).reverse(), ...side(1)], p.lin(0, 0, 0, h, [0, c], [1, mix(c, T.low, 0.6)])); p.atop(() => { const s: [number, number][] = [[w * 0.3, 0], [w * 0.7, 0]]; for (let i = 0; i <= 14; i++) s.push([w * (0.7 - (0.4 * i) / 14), h * (0.24 + (i % 2 ? 0.1 : 0) + p.r(0, 0.05))]); p.poly(s, mix(T.lit, "#ffffff", 0.4)); x.globalAlpha = 0.3; p.poly([[w * 0.5, 0], [w, h], [w * 0.62, h], [w * 0.52, h * 0.4]], T.back); x.globalAlpha = 1; }); p.grain(0, 0, w, h, T.back, 0.4, 20, 0.8, 0.3);
});
def("hill", "丘", 2.6, 0.34, (p, l) => {
  const { w, h, T } = p, g = l.p2 ?? 1, c = mix([T.far, T.back, T.near][Math.max(0, Math.min(2, Math.round(l.n ?? 2) - 1))]!, "#4f9a5b", g * (T.dark ? 0.16 : 0.5)), f = (x: number) => h * (0.12 + 0.5 * fbm((x / w) * 2.1 + p.sd, p.sd, 2)); const q: [number, number][] = Array.from({ length: 81 }, (_, i) => [(w * i) / 80, f((w * i) / 80)]);
  for (let i = 0; i < (l.p1 ?? 26); i++) { const x = p.r() * w, r = p.r(0.035, 0.09) * h; p.dot(x, f(x) - r * 0.4, r, mix(c, T.ink, 0.22), 1.25); }
  p.poly([...q, [w, h], [0, h]], p.lin(0, 0, 0, h, [0, mix(c, T.lit, 0.14)], [1, c])); p.grain(0, 0, w, h, T.ink, 0.22, 100, 0.8, 0.2);
});
def("sea", "海・川の水面", 0, 0.4, (p) => {
  const { w, h, T, u } = p; p.rect(0, 0, w, h, p.lin(0, 0, 0, h, [0, mix(T.low, T.mid, 0.35)], [0.35, mix(T.mid, T.back, 0.4)], [1, mix(T.top, T.near, 0.5)]));
  for (let i = 0; i < 230; i++) { const v = p.r() ** 1.9, y = v * h, L = (6 + 130 * v) * u * p.r(0.4, 1.3), x = p.r() < 0.55 ? w * 0.66 + (p.r() + p.r() - 1) * w * (0.07 + 0.2 * v) : p.r() * w; p.line([[x - L / 2, y], [x + L / 2, y]], al(p.r() < 0.6 ? T.sun : T.lit, p.r(0.12, 0.6)), (0.8 + 3.2 * v) * u); }
  p.grain(0, 0, w, h, T.top, 0.25, 90, 0.7, 0.2);
}, { flat: true });

/** ビルの窓の明かり。まばらに見えるよう、階と列の癖を付ける */
function windows(p: Pen, x: number, y: number, w: number, h: number, cw: number, ch: number, lit: number, id: number, c: string, off: string): void { const nx = Math.max(1, Math.floor(w / cw)), ny = Math.max(1, Math.floor(h / ch)), gx = w / nx, gy = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = hash(id * 97 + j * 31 + i, p.sd + 5), row = hash(id * 13 + j, p.sd + 6); const on = q * 0.72 + row * 0.28 < lit; p.x.fillStyle = on ? al(c, 0.55 + 0.45 * hash(i + j * 7, id)) : off; p.x.fillRect(x + i * gx + gx * 0.18, y + j * gy + gy * 0.24, gx * 0.64, gy * 0.5); } }
def("city", "ビル街", 2.5, 0.62, (p, l, t) => {
  const { w, h, T, u } = p, lv = Math.max(1, Math.min(3, Math.round(l.n ?? 2))), base = [mix(T.far, T.low, 0.2), T.back, T.near][lv - 1]!, sz = [70, 120, 210][lv - 1]! * u * (l.p1 ?? 1), lit = val(l.lit, t, T.dark ? 0.34 : 0); let x = -sz * p.r(0, 0.8), id = 0;
  while (x < w) {
    const W = sz * p.r(0.6, 1.35), env = 0.5 + 0.5 * fbm((x / w) * 3 + p.sd, p.sd + 3, 2), H = h * Math.min(0.96, p.r(0.34, 0.86) * (0.6 + 0.55 * env)), y = h - H, c = mix(base, p.r() < 0.5 ? T.low : T.ink, p.r(0, 0.13)), k = p.r(); id++;
    p.rect(x, y, W, H, p.lin(0, y, 0, h, [0, c], [1, mix(c, T.low, T.dark ? 0.2 : 0.34)]));
    if (k < 0.24) { p.rect(x + W * 0.18, y - sz * 0.16, W * 0.64, sz * 0.18, c); p.rect(x + W * 0.4, y - sz * 0.5, 3 * u, sz * 0.4, c); if (T.dark) p.glow(x + W * 0.4, y - sz * 0.5, 16 * u, "#ff4a3c", 0.9).dot(x + W * 0.4 + u, y - sz * 0.5, 2.6 * u, "#ff6a58"); }
    else if (k < 0.45) p.rect(x + W * 0.12, y - sz * 0.13, W * 0.3, sz * 0.14, mix(c, T.ink, 0.15)); else if (k < 0.55) p.poly([[x, y + 1], [x + W, y + 1], [x + W, y - sz * 0.34]], c);
    if (k > 0.72) { p.rect(x + W, y + sz * 0.2, W * 0.24, H, mix(c, T.ink, 0.28)); }
    p.rect(x + W * 0.8, y, W * 0.2, H, al(T.ink, 0.16)); p.rect(x, y, Math.max(1.5 * u, W * 0.02), H, al(T.lit, 0.24));
    windows(p, x + W * 0.09, y + sz * 0.13, W * 0.68, H, [10, 17, 30][lv - 1]! * u, [13, 22, 38][lv - 1]! * u, lit * p.r(0.5, 1.6), id, p.r() < 0.72 ? T.light : mix(T.light, "#cfe6ff", 0.7), al(T.dark ? T.ink : T.top, T.dark ? 0.2 : 0.15)); x += W + (k > 0.72 ? W * 0.24 : 0) + p.r(-0.04, 0.12) * sz;
  }
  p.grain(0, 0, w, h, T.ink, 0.22, 60, 0.6, 0.25);
});
def("town", "住宅街", 2.3, 0.34, (p, l, t) => {
  const { w, h, T, u } = p, S = 190 * u * (l.p1 ?? 1), lit = val(l.lit, t, T.dark ? 0.5 : 0), base = mix(T.back, T.near, 0.45); let x = -S * 0.5;
  while (x < w) {
    const W = S * p.r(0.8, 1.35), two = p.r() < 0.72, H = h * (two ? p.r(0.56, 0.68) : p.r(0.34, 0.42)), y = h - H, wall = mix(base, [T.lit, T.far, T.low][Math.floor(p.r() * 3)]!, p.r(0.12, 0.4)), roof = mix(T.ink, [T.near, "#7a3b34", "#3b5368"][Math.floor(p.r() * 3)]!, 0.45), g = p.r() < 0.6, R = S * p.r(0.24, 0.36);
    p.rect(x, y, W, H, p.lin(0, y, 0, h, [0, wall], [1, mix(wall, T.ink, 0.22)])); p.rect(x + W * 0.72, y, W * 0.28, H, al(T.ink, 0.2)); if (g) p.poly([[x - W * 0.07, y + 2 * u], [x + W * 0.5, y - R], [x + W * 1.07, y + 2 * u]], roof); else p.poly([[x - W * 0.07, y + 2 * u], [x + W * 0.13, y - R * 0.8], [x + W * 0.87, y - R * 0.8], [x + W * 1.07, y + 2 * u]], roof);
    p.line([[x - W * 0.07, y + 4 * u], [x + W * 1.07, y + 4 * u]], al(T.lit, 0.22), 2 * u, "butt"); if (p.r() < 0.35) { p.line([[x + W * 0.7, y - R * 0.5], [x + W * 0.7, y - R * 1.35]], T.ink, 2 * u).line([[x + W * 0.62, y - R * 1.3], [x + W * 0.78, y - R * 1.3]], T.ink, 1.6 * u).line([[x + W * 0.64, y - R * 1.15], [x + W * 0.76, y - R * 1.15]], T.ink, 1.6 * u); }
    const row = two ? [0.16, 0.6] : [0.3]; for (const r of row) for (const c of [0.12, 0.44]) { const on = p.r() < lit, X = x + W * c, Y = y + H * r, ww = W * 0.22, hh = H * (two ? 0.24 : 0.4); if (on) p.glow(X + ww / 2, Y + hh / 2, S * 0.42, T.light, 0.3); p.rect(X - 3 * u, Y - 3 * u, ww + 6 * u, hh + 6 * u, mix(wall, T.ink, 0.45)); p.rect(X, Y, ww, hh, on ? mix(T.light, "#ffffff", 0.18) : mix(T.top, T.ink, 0.3)); p.rect(X + ww / 2 - 1.5 * u, Y, 3 * u, hh, mix(wall, T.ink, 0.45)); } x += W * p.r(1.02, 1.2);
  }
  p.grain(0, 0, w, h, T.ink, 0.25, 70, 0.7, 0.2);
});
/** 木。n: 1=丸い 2=針葉樹 3=桜 4=枯れ木 5=いちょう */
function tree(p: Pen, cx: number, by: number, H: number, kind: number, id: number): void {
  const { T, u } = p, leaf = kind === 3 ? mix("#f6b9cb", T.low, T.dark ? 0.12 : 0.05) : kind === 5 ? mix("#eab02f", T.low, 0.1) : mix(T.dark ? "#1f4a44" : "#4f9a56", T.near, T.dark ? 0.55 : 0.2), dk = kind === 3 ? mix(leaf, "#a24a74", 0.45) : mix(leaf, T.ink, 0.5), hi = mix(leaf, T.lit, T.dark ? 0.3 : 0.45), bark = mix(T.ink, "#5b3c2c", 0.35), r = (a: number, b: number, n: number) => a + (b - a) * hash(id * 31 + n, p.sd + 44);
  if (kind === 2) { p.rect(cx - H * 0.02, by - H * 0.14, H * 0.04, H * 0.14, bark); for (let i = 0; i < 6; i++) { const v = i / 6, y = by - H * (0.1 + 0.15 * i), W = H * 0.27 * (1 - v * 0.8); p.poly([[cx - W, y], [cx, y - H * 0.27], [cx + W, y]], i % 2 ? leaf : mix(leaf, dk, 0.35)); p.poly([[cx + W * 0.12, y], [cx, y - H * 0.27], [cx + W, y]], al(dk, 0.55)); } return; }
  const br = (x: number, y: number, a: number, L: number, w: number, d: number): void => { const X = x + Math.cos(a) * L, Y = y + Math.sin(a) * L; p.line([[x, y], [X, Y]], bark, w); if (d > 0) for (let i = 0; i < (d > 2 ? 3 : 2); i++) br(X, Y, a + r(-0.75, 0.75, d * 7 + i + Math.round(X)), L * r(0.62, 0.8, d + i * 3), w * 0.62, d - 1); };
  br(cx, by, -Math.PI / 2 + r(-0.05, 0.05, 1), H * 0.3, H * 0.055, kind === 4 ? 5 : 2); if (kind === 4) return;
  const B = Array.from({ length: 15 }, (_, i) => { const a = i * 2.4, q = Math.sqrt(i / 15); return [cx + Math.cos(a) * q * H * 0.31 + r(-0.03, 0.03, i) * H, by - H * 0.64 + Math.sin(a) * q * H * 0.25, H * r(0.11, 0.17, i + 40)] as const; });
  for (const [x, y, q] of B) p.dot(x + q * 0.14, y + q * 0.22, q * 1.04, dk); for (const [x, y, q] of B) p.dot(x, y, q * 0.94, leaf); for (const [x, y, q] of B) if (y < by - H * 0.56) p.dot(x - q * 0.24, y - q * 0.28, q * 0.52, al(hi, 0.75));
  for (let i = 0; i < 80; i++) { const [x, y, q] = B[i % 15]!, a = r(0, 6.28, i + 200), d = q * r(0.7, 1.15, i + 300); p.dot(x + Math.cos(a) * d, y + Math.sin(a) * d, r(2, 5, i) * u * (H / (520 * u)), i % 3 ? leaf : hi); }
}
def("tree", "木", 0.7, 0.95, (p, l) => { tree(p, p.w / 2, p.h * 0.995, p.h * 0.97, Math.round(l.n ?? 1), 1); p.grain(0, 0, p.w, p.h, p.T.ink, 0.3, 50, 0.9, 0.3); });
def("trees", "並木", 2.4, 0.42, (p, l) => { const n = Math.round(l.p1 ?? 9), k = Math.round(l.n ?? 1); for (let i = 0; i < n; i++) tree(p, p.w * ((i + 0.5) / n + p.at(i, -0.3, 0.3) / n), p.h, p.h * p.at(i + 50, 0.72, 0.98), k, i); p.grain(0, 0, p.w, p.h, p.T.ink, 0.3, 60, 0.8, 0.25); });
def("bush", "植え込み", 2.0, 0.16, (p) => { const { w, h, T } = p, c = mix(T.dark ? "#1c4038" : "#458a4f", T.near, T.dark ? 0.55 : 0.2), n = Math.ceil(w / (h * 0.55)); for (let k = 0; k < 2; k++) for (let i = 0; i <= n; i++) p.dot((w * i) / n + p.r(-0.1, 0.1) * h, h * (k ? 0.72 : 0.56), h * p.r(0.36, 0.5), k ? c : mix(c, T.lit, 0.16)); p.rect(0, h * 0.72, w, h * 0.28, c); p.grain(0, 0, w, h, T.ink, 0.4, 90, 1, 0.1); });
def("grass", "手前の草", 2.0, 0.2, (p) => { const { w, h, T, u } = p, x = p.x; for (let i = 0; i < 300; i++) { const a = p.r() * w, H = h * p.r(0.35, 1), b = p.r(-0.28, 0.28) * H, q = p.r(2, 6) * u; x.fillStyle = mix(mix(T.near, "#3f7a49", T.dark ? 0.12 : 0.4), T.ink, p.r(0, 0.6)); x.beginPath(); x.moveTo(a - q, h); x.quadraticCurveTo(a - q * 0.3 + b * 0.3, h - H * 0.6, a + b, h - H); x.quadraticCurveTo(a + q * 0.6 + b * 0.3, h - H * 0.5, a + q, h); x.fill(); } });
/** 手前にかかる枝。画面の額縁に使う */
def("branch", "手前の枝", 0.95, 0.6, (p, l) => { const { w, h, T, u } = p, k = Math.round(l.n ?? 1), leaf = k === 3 ? mix("#f3a9c0", T.ink, T.dark ? 0.35 : 0.08) : k === 5 ? "#d99a25" : mix(T.ink, "#3d7a48", T.dark ? 0.18 : 0.5), x = p.x; for (let b = 0; b < 4; b++) { let X = -10, Y = h * (0.05 + b * 0.12), a = p.r(0.05, 0.5); for (let i = 0; i < 15; i++) { const L = w * 0.075, nx = X + Math.cos(a) * L, ny = Y + Math.sin(a) * L; p.line([[X, Y], [nx, ny]], T.ink, (9 - i * 0.5) * u); for (let j = 0; j < 5; j++) { const q = p.r(0, 6.28), s = p.r(12, 26) * u; x.save(); x.translate(nx + p.r(-26, 26) * u, ny + p.r(-22, 30) * u); x.rotate(q); x.fillStyle = mix(leaf, T.ink, p.r(0, 0.4)); if (k === 3) { for (let m = 0; m < 5; m++) { x.rotate(1.2566); x.beginPath(); x.ellipse(s * 0.42, 0, s * 0.42, s * 0.28, 0, 0, 7); x.fill(); } } else { x.beginPath(); x.ellipse(0, 0, s, s * 0.38, 0, 0, 7); x.fill(); } x.restore(); } X = nx; Y = ny; a += p.r(-0.28, 0.3); } } });

/* ---------- 描いた絵をしまっておき、同じ物は描き直さない ---------- */
const kept = new Map<string, HTMLCanvasElement>(); let keptPx = 0;
export const artBox = (l: ArtLayer, p: Project): { w: number; h: number } => { const d = ART[l.kind], S = Math.min(p.w, p.h); return { w: l.w ?? (d && d.w ? d.w * S : p.w * 1.12), h: l.h ?? (d && d.h ? d.h * S : p.h * 1.12) }; };
export function renderArt(l: ArtLayer, p: Project, t: number, box: { w: number; h: number }, k: number): HTMLCanvasElement | null {
  const d = ART[l.kind]; if (!d) return null;
  // 寄っていく間に毎コマ描き直さないよう、細かさは段階で決める
  const S = Math.min(p.w, p.h) / 1080, u = S * (l.w && d.w ? l.w / (d.w * S * 1080) : 1), e = (d.bleed ?? 0) * u, bw = box.w + e * 2, bh = box.h + e * 2;
  const step = 1.35, q = Math.min(step ** Math.ceil(Math.log(Math.max(0.05, k * 1.02)) / Math.log(step)), 4096 / bw, 4096 / bh, Math.sqrt(1.1e7 / (bw * bh))), W = Math.max(2, Math.round(bw * q)), H = Math.max(2, Math.round(bh * q));
  const cs = (l.colors ?? []).map((c) => hex(resolve(c, p.palette))), moving = d.live || Array.isArray(l.lit) || Array.isArray(l.p1), pal = l.time === "paper" ? Object.values(p.palette).join() : "", key = `${l.kind}|${l.time}|${W}x${H}|${Math.round(box.w)}|${l.seed ?? 1}|${l.n}|${typeof l.p1 === "number" ? l.p1 : ""}|${l.p2}|${typeof l.lit === "number" ? l.lit : ""}|${l.text}|${cs}|${pal}`;
  let c = kept.get(key);
  if (c && !moving) { kept.delete(key); kept.set(key, c); return c; }
  c ??= document.createElement("canvas"); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext("2d")!; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.scale(W / bw, H / bh); x.translate(e, e);
  d.draw(new Pen(x, box.w, box.h, toneOf(l.time, p), l.seed ?? 1, u, q), { ...l, p1: l.p1 === undefined ? undefined : val(l.p1, t, 0), lit: l.lit === undefined ? undefined : val(l.lit, t, 1), colors: cs.length ? cs : undefined }, t);
  if (!kept.has(key)) { kept.set(key, c); keptPx += W * H; while (keptPx > 9e7 && kept.size > 1) { const [o, v] = kept.entries().next().value!; kept.delete(o); keptPx -= v.width * v.height; v.width = v.height = 0; } }
  return c;
}
