import { hash, rng } from "./rng";
import type { ShapeLayer } from "./types";

type P = [number, number];
const f = (n: number) => (Math.round(n * 100) / 100).toString();
const poly = (p: P[], close = true) => p.map((q, i) => (i ? "L" : "M") + f(q[0]) + " " + f(q[1])).join("") + (close ? "Z" : "");
/** 点を通るなめらかな曲線（Catmull-Rom → ベジェ） */
export function smooth(p: P[], close: boolean, k = 1): string {
  const n = p.length;
  if (n < 2) return "";
  const at = (i: number): P => (close ? p[(i + n) % n]! : p[Math.max(0, Math.min(n - 1, i))]!);
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2), s = k / 6;
    d += `C${f(b[0] + (c[0] - a[0]) * s)} ${f(b[1] + (c[1] - a[1]) * s)} ${f(c[0] - (e[0] - b[0]) * s)} ${f(c[1] - (e[1] - b[1]) * s)} ${f(c[0])} ${f(c[1])}`;
  }
  return d + (close ? "Z" : "");
}
const ell = (cx: number, cy: number, rx: number, ry: number, sweep = 1) =>
  `M${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 ${sweep} ${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 ${sweep} ${f(cx + rx)} ${f(cy)}Z`;
function ngon(n: number, w: number, h: number, inner: number): P[] {
  const out: P[] = [];
  const m = inner < 1 ? n * 2 : n;
  for (let i = 0; i < m; i++) {
    const a = (i / m) * Math.PI * 2 - Math.PI / 2, r = inner < 1 && i % 2 ? inner : 1;
    out.push([w / 2 + (Math.cos(a) * r * w) / 2, h / 2 + (Math.sin(a) * r * h) / 2]);
  }
  return out;
}
export function rrect(w: number, h: number, r: number): string {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r < 0.1) return `M0 0H${f(w)}V${f(h)}H0Z`;
  const a = `A${f(r)} ${f(r)} 0 0 1 `;
  return `M${f(r)} 0H${f(w - r)}${a}${f(w)} ${f(r)}V${f(h - r)}${a}${f(w - r)} ${f(h)}H${f(r)}${a}0 ${f(h - r)}V${f(r)}${a}${f(r)} 0Z`;
}
/** 24×24 などの枠で書いた形を、箱の大きさに合わせる */
function unit(d: string, vw: number, vh: number, w: number, h: number): string {
  const kx = w / vw, ky = h / vh;
  let out = "";
  const re = /([A-Za-z])|(-?\d*\.?\d+(?:e-?\d+)?)/g;
  let cmd = "", idx = 0, m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    if (m[1]) { cmd = m[1]; idx = 0; out += cmd; continue; }
    const v = Number(m[2]);
    const c = cmd.toUpperCase();
    let k = idx % 2 ? ky : kx;
    if (c === "H") k = kx; else if (c === "V") k = ky;
    else if (c === "A") { const j = idx % 7; k = j === 0 || j === 5 ? kx : j === 1 || j === 6 ? ky : 1; }
    out += f(v * k) + " ";
    idx++;
  }
  return out;
}

export function shapeD(l: ShapeLayer, w: number, h: number, r: number, from: number, to: number, t: number): string {
  const n = l.n ?? 0, seed = l.seed ?? 1;
  switch (l.shape) {
    case "rect": return rrect(w, h, r);
    case "ellipse": return ell(w / 2, h / 2, w / 2, h / 2);
    case "polygon": return poly(ngon(n || 6, w, h, 1));
    case "triangle": return poly([[w / 2, 0], [w, h], [0, h]]);
    case "star": return poly(ngon(n || 5, w, h, l.inner ?? 0.45));
    case "burst": return poly(ngon(n || 20, w, h, l.inner ?? 0.84));
    case "line": return `M0 ${f(h / 2)}L${f(w)} ${f(h / 2)}`;
    case "arrow": {
      if (l.fill) { const b = l.inner ?? 0.42, hw = Math.min(h * 1.05, w * 0.6); return poly([[0, h * (0.5 - b / 2)], [w - hw, h * (0.5 - b / 2)], [w - hw, 0], [w, h / 2], [w - hw, h], [w - hw, h * (0.5 + b / 2)], [0, h * (0.5 + b / 2)]]); }
      return `M0 ${f(h / 2)}L${f(w)} ${f(h / 2)}M${f(w - h * 0.5)} 0L${f(w)} ${f(h / 2)}L${f(w - h * 0.5)} ${f(h)}`;
    }
    case "ring": { const k = l.inner ?? 0.7; return ell(w / 2, h / 2, w / 2, h / 2) + ell(w / 2, h / 2, (w / 2) * k, (h / 2) * k, 0); }
    case "arc": {
      const a = ((from - 90) * Math.PI) / 180, span = Math.max(-359.9, Math.min(359.9, to - from)), b = a + (span * Math.PI) / 180;
      const x0 = w / 2 + (Math.cos(a) * w) / 2, y0 = h / 2 + (Math.sin(a) * h) / 2, x1 = w / 2 + (Math.cos(b) * w) / 2, y1 = h / 2 + (Math.sin(b) * h) / 2;
      const arc = `A${f(w / 2)} ${f(h / 2)} 0 ${Math.abs(span) > 180 ? 1 : 0} ${span > 0 ? 1 : 0} ${f(x1)} ${f(y1)}`;
      return l.fill ? `M${f(w / 2)} ${f(h / 2)}L${f(x0)} ${f(y0)}${arc}Z` : `M${f(x0)} ${f(y0)}${arc}`;
    }
    case "quarter": return `M0 0A${f(w)} ${f(h)} 0 0 1 ${f(w)} ${f(h)}L0 ${f(h)}Z`;
    case "path": return unit(l.d ?? "", l.vb?.[0] ?? w, l.vb?.[1] ?? h, w, h);
    case "check": return poly([[w * 0.06, h * 0.55], [w * 0.38, h * 0.88], [w * 0.95, h * 0.12]], false);
    case "cross": return `M0 0L${f(w)} ${f(h)}M${f(w)} 0L0 ${f(h)}`;
    case "plus": { const k = l.inner ?? 0.32, a = (1 - k) / 2, b = (1 + k) / 2; return poly([[w * a, 0], [w * b, 0], [w * b, h * a], [w, h * a], [w, h * b], [w * b, h * b], [w * b, h], [w * a, h], [w * a, h * b], [0, h * b], [0, h * a], [w * a, h * a]]); }
    case "heart": return unit("M50 92C20 68 2 50 2 28C2 12 14 3 27 3C38 3 46 9 50 19C54 9 62 3 73 3C86 3 98 12 98 28C98 50 80 68 50 92Z", 100, 95, w, h);
    case "bubble": { const b = h * 0.82, q = Math.min(r || h * 0.2, b / 2, w / 2); return `M${f(q)} 0H${f(w - q)}A${f(q)} ${f(q)} 0 0 1 ${f(w)} ${f(q)}V${f(b - q)}A${f(q)} ${f(q)} 0 0 1 ${f(w - q)} ${f(b)}H${f(w * 0.32)}L${f(w * 0.17)} ${f(h)}L${f(w * 0.19)} ${f(b)}H${f(q)}A${f(q)} ${f(q)} 0 0 1 0 ${f(b - q)}V${f(q)}A${f(q)} ${f(q)} 0 0 1 ${f(q)} 0Z`; }
    case "blob": {
      const m = n || 7, wob = l.wobble ?? 0.16;
      return smooth(Array.from({ length: m }, (_, i): P => {
        const a = (i / m) * Math.PI * 2, k = 1 - wob + wob * Math.sin(hash(i, seed) * 6.28 + t * (0.7 + hash(i, seed + 3) * 0.8));
        return [w / 2 + (Math.cos(a) * k * w) / 2, h / 2 + (Math.sin(a) * k * h) / 2];
      }), true);
    }
    case "wave": {
      const c = n || 3, m = c * 8, ph = t * (l.wobble ?? 0);
      return smooth(Array.from({ length: m + 1 }, (_, i): P => [(i / m) * w, h / 2 + (Math.sin((i / m) * c * Math.PI * 2 + ph) * h) / 2]), false);
    }
    case "pin": return unit("M50 100C50 100 92 60 92 38A42 38 0 1 0 8 38C8 60 50 100 50 100ZM50 54A16 16 0 1 0 50 22A16 16 0 1 0 50 54Z", 100, 100, w, h);
    case "bolt": return unit("M58 0L10 56H42L34 100L90 38H54L58 0Z", 100, 100, w, h);
    case "cloud": return unit("M26 78A20 20 0 0 1 24 38A28 28 0 0 1 76 32A23 23 0 0 1 78 78Z", 100, 80, w, h);
    case "leaf": return `M0 ${f(h)}C0 ${f(h * 0.35)} ${f(w * 0.4)} 0 ${f(w)} 0C${f(w)} ${f(h * 0.62)} ${f(w * 0.62)} ${f(h)} 0 ${f(h)}Z`;
    case "drop": return unit("M50 0C50 0 90 46 90 66A40 34 0 1 1 10 66C10 46 50 0 50 0Z", 100, 100, w, h);
    case "moon": return unit("M72 6A48 48 0 1 0 94 70A40 40 0 0 1 72 6Z", 100, 100, w, h);
    case "hill": { const m = n || 5; const p = Array.from({ length: m }, (_, i): P => [(i / (m - 1)) * w, h * (0.1 + 0.6 * hash(i, seed))]); return smooth(p, false) + `L${f(w)} ${f(h)}L0 ${f(h)}Z`; }
    case "underline": { const g = rng(seed); return smooth(Array.from({ length: 6 }, (_, i): P => [(i / 5) * w, h * (0.35 + 0.3 * Math.sin(i * 1.1 + seed) + (g() - 0.5) * 0.2)]), false); }
    case "circleMark": { const g = rng(seed); return smooth(Array.from({ length: 22 }, (_, i): P => { const a = -2.2 + (i / 21) * Math.PI * 2.22, k = 0.94 + (i / 21) * 0.09 + (g() - 0.5) * 0.035; return [w / 2 + (Math.cos(a) * k * w) / 2, h / 2 + (Math.sin(a) * k * h) / 2]; }), false); }
    case "scribble": { const m = n || 9, g = rng(seed); return smooth(Array.from({ length: m * 2 }, (_, i): P => [((Math.floor(i / 2) + (i % 2) * 0.7) / m) * w * 0.98, i % 2 ? h * (0.04 + g() * 0.12) : h * (0.84 + g() * 0.14)]), false); }
  }
}

const lens = new Map<string, number>();
let probe: SVGPathElement | null = null;
export function pathLength(d: string): number {
  let L = lens.get(d);
  if (L === undefined) {
    probe ??= document.createElementNS("http://www.w3.org/2000/svg", "path");
    probe.setAttribute("d", d);
    try { L = probe.getTotalLength(); } catch { L = 0; }
    if (lens.size > 2000) lens.clear();
    lens.set(d, L);
  }
  return L;
}
