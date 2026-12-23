import { css, resolve } from "./color";
import { clamp, ease, val } from "./ease";
import { family, fontState, nearWeight, stack } from "./fonts";
import { hash, noise1 } from "./rng";
import { shapeD } from "./shapes";
import type { Env, FontSet, Palette, Project, SwarmLayer, SwarmTo } from "./types";

/**
 * 粒の群れ。散らばった粒が集まって、文字・形・写真になり、次の物へ組み替わる。
 * 粒の行き先は、目標の絵を細かい升目に切って決める。同じ時刻なら、いつも同じ並びになる
 */
interface Spots { x: Float32Array; y: Float32Array; r: Float32Array; c?: string[]; cell: number }
const cache = new Map<string, Spots>();

function spots(to: SwarmTo, l: SwarmLayer, W: number, H: number, n: number, set: FontSet, env: Env, id: number): Spots | null {
  const im = to.src ? env.image(to.src, l.id) : null, key = JSON.stringify([to, W, H, n, fontState.epoch, set.head, !!im, l.seed ?? 7]); const hit = cache.get(key); if (hit) return hit;
  const k = Math.min(1, 900 / Math.max(W, H)), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#000";
  if (to.src) { if (!im) return null; const z = env.imageSize(to.src) ?? { w, h }, s = Math.min(w / z.w, h / z.h); x.drawImage(im, (w - z.w * s) / 2, (h - z.h * s) / 2, z.w * s, z.h * s); }
  else if (to.text) {
    const L = to.text.split("\n"), fam = family(to.font ?? "$head", set), wt = nearWeight(fam, to.weight ?? 900), f = (z: number) => `${wt} ${z}px ${stack(fam)}`; x.font = f(100); const mw = Math.max(1, ...L.map((q) => x.measureText(q).width)), z = Math.min((w * 98) / mw, (h * 0.98) / (L.length * 1.12)); x.font = f(z); x.textAlign = "center"; x.textBaseline = "alphabetic"; L.forEach((q, i) => { const m = x.measureText(q); x.fillText(q, w / 2, h / 2 + (i - (L.length - 1) / 2) * z * 1.12 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); });
  } else { const s = Math.min(w, h); x.translate((w - s) / 2, (h - s) / 2); x.fill(new Path2D(shapeD({ id: "", type: "shape", shape: to.shape ?? "ellipse", n: to.n, inner: to.inner }, s, s, 0, 0, 1, 0))); }
  const px = x.getImageData(0, 0, w, h).data; let area = 0; for (let i = 3; i < px.length; i += 4) if (px[i]! > 110) area++; if (!area) return null;
  // 塗られた広さに合わせて升目を決め、足りなければ細かくする
  let cell = Math.sqrt(area / n), pts: [number, number, number, string?][] = [];
  for (let g = 0; g < 6; g++) { pts = []; const cols = Math.floor(w / cell), rows = Math.floor(h / cell), ox = (w - cols * cell) / 2, oy = (h - rows * cell) / 2; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const X = ox + (i + 0.5) * cell, Y = oy + (j + 0.5) * cell, o = (Math.min(h - 1, Math.floor(Y)) * w + Math.min(w - 1, Math.floor(X))) * 4; if (px[o + 3]! > 110) { if (to.src) { const lum = (px[o]! * 0.3 + px[o + 1]! * 0.59 + px[o + 2]! * 0.11) / 255; pts.push([X, Y, to.ink ? 1.15 * (1 - lum) + 0.1 : 1, to.ink ? undefined : `rgb(${px[o]},${px[o + 1]},${px[o + 2]})`]); } else pts.push([X, Y, 1]); } } if (pts.length >= n * 0.9 && pts.length <= n) break; cell *= Math.sqrt(pts.length / (n * 0.96)); }
  // 近い物どうしが入れ替わるよう、横の並びでそろえる
  const sd = (l.seed ?? 7) * 31 + id, ord = pts.map((_, i) => i).sort((a, b) => pts[a]![0] + (hash(a, sd) - 0.5) * w * 0.22 - pts[b]![0] - (hash(b, sd) - 0.5) * w * 0.22), S: Spots = { x: new Float32Array(n), y: new Float32Array(n), r: new Float32Array(n), cell: cell / k, ...(to.src && !to.ink ? { c: new Array<string>(n) } : {}) };
  for (let i = 0; i < n; i++) { const q = pts[ord[Math.floor((i * pts.length) / n)]!]!; S.x[i] = q[0] / k - W / 2; S.y[i] = q[1] / k - H / 2; S.r[i] = q[2]; if (S.c) S.c[i] = q[3]!; }
  if (cache.size > 60) cache.clear(); cache.set(key, S); return S;
}

export function swarmBox(l: SwarmLayer, p: Project): { w: number; h: number } { return { w: l.w ?? p.w * 0.8, h: l.h ?? p.h * 0.5 }; }

export function drawSwarm(x: CanvasRenderingContext2D, l: SwarmLayer, p: Project, t: number, life: number, env: Env, tAbs: number): void {
  const { w: W, h: H } = swarmBox(l, p), pal: Palette = p.palette, n = Math.max(20, Math.min(6000, Math.round(l.n ?? 2200))), L = l.to, sd = l.seed ?? 7, U = Math.min(p.w, p.h), dur = l.dur ?? 1.1, hold = l.hold ?? 1.2, t0 = l.at ?? 0.1; if (!L.length) return;
  const T = L.map((q, i) => spots(q, l, W, H, n, p.fonts, env, i)); const cols = (l.colors?.length ? l.colors : ["$fg"]).map((c) => css(resolve(c, pal))), cs = (i: number, to: SwarmTo | undefined): string => { const own = to?.color; return own ? css(resolve(own, pal)) : cols[Math.floor(hash(i, sd + 4) * cols.length)]!; };
  const u = Math.max(0, t - t0), step = dur + hold, k = Math.min(L.length - 1, Math.floor(u / step)), q = clamp((u - k * step) / dur), tail = l.scatter ? clamp((t - (life - 0.9)) / 0.9) : 0, B = T[k]; if (!B) return; const A = k ? T[k - 1] : null;
  const beat = l.beat ? Math.exp(-env.beat(tAbs).since * 6) * l.beat : 0, sw = l.sweep === false ? -9 : ((u - k * step - dur * 0.95) / 0.7) * 1.4 - 0.2, sq = l.dot === "square", ln = l.dot === "line", R0 = B.cell * (sq ? 0.8 : 0.46), RA = A ? A.cell * (sq ? 0.8 : 0.46) : R0;
  const by = new Map<string, Path2D>(), put = (c: string): Path2D => { let o = by.get(c); if (!o) by.set(c, (o = new Path2D())); return o; };
  x.save(); x.translate(W / 2, H / 2);
  for (let i = 0; i < n; i++) {
    const h1 = hash(i, sd), h2 = hash(i, sd + 1), h3 = hash(i, sd + 2), bx = B.x[i]!, bz = B.y[i]!, lag = (bx / W + 0.5) * 0.28 + h3 * 0.24, e = clamp((q - lag) / 0.48), m = ease(k ? "inOutCubic" : "outExpo", e);
    // 出発点：前の物か、画面の外までの散らばり
    const an = h1 * 6.283, far = (0.35 + h2 * 0.75) * Math.max(p.w, p.h) * 0.62, sx = A ? A.x[i]! : Math.cos(an) * far * 1.25, sy = A ? A.y[i]! : Math.sin(an) * far * 0.8, dx = bx - sx, dy = bz - sy, arc = Math.sin(m * Math.PI) * (h2 - 0.5) * 0.7;
    let X = sx + dx * m - dy * arc, Y = sy + dy * m + dx * arc; const fly = A ? Math.sin(m * Math.PI) : 1 - m, dr = (0.06 + fly * 1.6) * U * 0.014; X += noise1(t * 0.55 + h1 * 40, 3) * dr; Y += noise1(t * 0.5 + h2 * 40, 5) * dr;
    let r = (RA * (A ? A.r[i]! : 0.55) * (1 - m) + R0 * B.r[i]! * m) * (1 - 0.35 * Math.sin(m * Math.PI)); const s = sw - (bx / W + 0.5) - (bz / H) * 0.25, gl = Math.exp(-s * s * 160); r *= 1 + gl * 0.55 + beat * (0.1 + h3 * 0.5);
    if (tail > 0) { const v = ease("in", clamp(tail * 1.5 - h3 * 0.5)); X += Math.cos(an) * v * U * 0.7; Y += Math.sin(an) * v * U * 0.5 - v * U * 0.15; r *= 1 - v; } if (!A && e <= 0 && q < 0.02) r *= clamp(t / 0.15); if (r < 0.15) continue;
    const c = A && e <= 0 ? (A.c?.[i] ?? cs(i, L[k - 1])) : B.c ? B.c[i]! : m > 0.5 || !A ? cs(i, L[k]) : cs(i, L[k - 1]), o = put(c); if (sq) o.rect(X - r / 2, Y - r / 2, r, r); else if (ln && fly > 0.02 && e > 0) { const v = Math.min(U * 0.05, Math.hypot(dx, dy) * 0.12) * Math.sin(m * Math.PI), a = Math.atan2(dy, dx), cx = Math.cos(a), cy = Math.sin(a); o.moveTo(X - cx * v - cy * r, Y - cy * v + cx * r); o.lineTo(X + cx * r, Y + cy * r); o.lineTo(X - cx * v + cy * r, Y - cy * v - cx * r); o.closePath(); o.moveTo(X + r, Y); o.arc(X, Y, r, 0, 6.2832); } else { o.moveTo(X + r, Y); o.arc(X, Y, r, 0, 6.2832); }
  }
  for (const [c, o] of by) { x.fillStyle = c; x.fill(o); } x.restore(); void val;
}
