import type { ShapeKind, ShapeLayer } from "./types";
import { clamp, ease, val } from "./ease";
import { shapeD } from "./shapes";

/** 道（SVG のパス）を細かい点の列にした物 */
export interface Poly { x: Float32Array; y: Float32Array; n: number; L: number }
const cache = new Map<string, Poly>();
let probe: SVGPathElement | null = null;
export function polyOf(d: string, n = 480): Poly {
  const k = n + "|" + d; let p = cache.get(k);
  if (!p) {
    p = { x: new Float32Array(n + 1), y: new Float32Array(n + 1), n, L: 0 };
    probe ??= document.createElementNS("http://www.w3.org/2000/svg", "path"); probe.setAttribute("d", d);
    try { p.L = probe.getTotalLength(); for (let i = 0; i <= n; i++) { const q = probe.getPointAtLength((p.L * i) / n); p.x[i] = q.x; p.y[i] = q.y; } } catch { p.L = 0; }
    if (cache.size > 400) cache.clear();
    cache.set(k, p);
  }
  return p;
}
/** 道のり u（0〜1）の点と向き（ラジアン）。両端の外は、そのまま真っすぐ伸ばす */
export function pointAt(p: Poly, u: number): { x: number; y: number; a: number } {
  if (!p.L) return { x: 0, y: 0, a: 0 };
  const f = u * p.n, i = Math.max(0, Math.min(p.n - 1, Math.floor(f))), q = f - i, dx = p.x[i + 1]! - p.x[i]!, dy = p.y[i + 1]! - p.y[i]!;
  // 向きは前後の点も使ってなめらかにする
  const i0 = Math.max(0, i - 1), i1 = Math.min(p.n, i + 2);
  return { x: p.x[i]! + dx * q, y: p.y[i]! + dy * q, a: Math.atan2(p.y[i1]! - p.y[i0]!, p.x[i1]! - p.x[i0]!) };
}

/* ---------- 形の変化（モーフ） ---------- */
const N = 240, mcache = new Map<string, Float32Array>();
/** 輪郭を240点にする。右回り、真上から始まる向きにそろえて、変わる途中でねじれないようにする */
function outline(d: string): Float32Array {
  let o = mcache.get(d); if (o) return o;
  const cut = d.slice(1).search(/[Mm]/), q = polyOf(cut > 0 ? d.slice(0, cut + 1) : d, N), pt = Array.from({ length: N }, (_, i): [number, number] => [q.x[i]!, q.y[i]!]);
  let area = 0; for (let i = 0; i < N; i++) { const a = pt[i]!, b = pt[(i + 1) % N]!; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) pt.reverse();
  const cx = pt.reduce((s, p) => s + p[0], 0) / N, cy = pt.reduce((s, p) => s + p[1], 0) / N; let best = 9, at = 0;
  pt.forEach(([x, y], i) => { const e = Math.abs(Math.atan2(x - cx, cy - y)); if (e < best) { best = e; at = i; } });
  o = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const p = pt[(i + at) % N]!; o[i * 2] = p[0]; o[i * 2 + 1] = p[1]; }
  if (mcache.size > 400) mcache.clear(); mcache.set(d, o); return o;
}
export type MorphTo = ShapeKind | { shape: ShapeKind; n?: number; inner?: number; d?: string; vb?: [number, number]; r?: number };
/** 今どの形とどの形の間にいるか。f は行き過ぎることがある */
export function morphAt(l: ShapeLayer, t: number): { i: number; j: number; f: number } {
  const m = l.morph!, n = m.to.length + 1;
  if (m.p !== undefined) { const v = val(m.p, t, 0), i = Math.max(0, Math.min(n - 2, Math.floor(v + 1e-6))); return { i, j: i + 1, f: v - i }; }
  const dur = m.dur ?? 0.58, step = dur + (m.hold ?? 0.6), u = (t - (m.at ?? 0.8)) / step, total = m.loop ? n : n - 1;
  if (u <= 0) return { i: 0, j: Math.min(1, n - 1), f: 0 };
  let k = Math.floor(u); const f = ease(m.ease ?? "outBack", clamp(((u - k) * step) / dur)); if (!m.loop && k >= total) return { i: n - 2, j: n - 1, f: 1 };
  k %= n; return { i: k, j: (k + 1) % n, f };
}
export function morphD(l: ShapeLayer, w: number, h: number, r: number, t: number): { d: string; k: number; i: number; j: number; f: number } {
  const { i, j, f } = morphAt(l, t), seq: MorphTo[] = [{ shape: l.shape, n: l.n, inner: l.inner, d: l.d, vb: l.vb, r }, ...l.morph!.to];
  const at = (q: MorphTo): string => { const s = typeof q === "string" ? { shape: q } : q; return shapeD({ id: l.id, type: "shape", fill: "#000", seed: l.seed, ...s } as ShapeLayer, w, h, (s as { r?: number }).r ?? r, 0, 300, 0); };
  const A = at(seq[i]!), B = at(seq[j]!);
  if (Math.abs(f) < 1e-4) return { d: A, k: 1, i, j, f: 0 }; if (Math.abs(f - 1) < 1e-4) return { d: B, k: 1, i, j, f: 1 };
  const a = outline(A), b = outline(B); let d = "";
  for (let q = 0; q < N; q++) d += (q ? "L" : "M") + (a[q * 2]! + (b[q * 2]! - a[q * 2]!) * f).toFixed(2) + " " + (a[q * 2 + 1]! + (b[q * 2 + 1]! - a[q * 2 + 1]!) * f).toFixed(2);
  return { d: d + "Z", k: 1 + 0.07 * Math.sin(Math.PI * clamp(f)), i, j, f };
}

/** よく使う道。大きさ s（px）で作る */
export const PATHS: { id: string; label: string; d: (s: number) => string }[] = [
  { id: "arc", label: "弓なり", d: (s) => `M${-s} ${s * 0.25}Q0 ${-s * 0.75} ${s} ${s * 0.25}` },
  { id: "loop", label: "宙返り", d: (s) => { const o: string[] = []; for (let i = 0; i <= 60; i++) { const a = -Math.PI + (i / 60) * Math.PI * 2; o.push(`${(((112 * a - 150 * Math.sin(a)) / 352) * s).toFixed(1)} ${(((-74 * Math.cos(a)) / 200) * s).toFixed(1)}`); } return "M" + o.join("L"); } },
  { id: "wave", label: "波", d: (s) => `M${-s} 0C${-s * 0.75} ${-s * 0.5} ${-s * 0.6} ${-s * 0.5} ${-s / 3} 0S${s * 0.1} ${s * 0.5} ${s / 3} 0S${s * 0.8} ${-s * 0.5} ${s} 0` },
  { id: "s", label: "S字", d: (s) => `M${-s * 0.7} ${s * 0.6}C${s * 0.6} ${s * 0.6} ${-s * 0.6} ${-s * 0.6} ${s * 0.7} ${-s * 0.6}` },
  { id: "circle", label: "ひと回り", d: (s) => `M0 ${-s * 0.6}A${s * 0.6} ${s * 0.6} 0 1 1 ${-0.01} ${-s * 0.6}` },
  { id: "zig", label: "ジグザグ", d: (s) => `M${-s} ${s * 0.3}L${-s / 3} ${-s * 0.3}L${s / 3} ${s * 0.3}L${s} ${-s * 0.3}` }
];
