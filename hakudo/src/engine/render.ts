import { clamp, ease, prog, val } from "./ease";
import { css, gl3, paint, resolve } from "./color";
import { GL, type Target } from "./gl";
import { applyFx, fxParam, gaussian } from "./fx";
import { drawChart, drawImageLayer, drawParticles, drawShape, drawViz } from "./draw2d";
import { drawText, layoutText } from "./text";
import { hash, noise1, strSeed } from "./rng";
import { pointAt, polyOf } from "./path";
import { renderSolid } from "./solid";
import { captionLayer } from "./captions";
import type { Blend, Env, Fx, Layer, Move, Project, Scene, SfxCue, TextLayer } from "./types";

const BLEND: Record<Blend, number> = { normal: 0, multiply: 1, screen: 2, overlay: 3, add: 4, softLight: 5, hardLight: 6, difference: 7, darken: 8, lighten: 9, colorDodge: 10 };
const D = Math.PI / 180;

/* ---------- 時間 ---------- */
export function sceneStarts(p: Project): number[] {
  const out: number[] = [];
  let t = 0;
  for (const s of p.scenes) { out.push(t); t += s.dur; }
  return out;
}
/** 効果音の時刻を動画の時間に直す */
export function cueTimes(p: Project): (SfxCue & { at: number })[] {
  const st = sceneStarts(p), m = new Map(p.scenes.map((s, i) => [s.id, st[i]!]));
  return p.audio.sfx.filter((c) => !c.sc || m.has(c.sc)).map((c) => ({ ...c, at: c.t + (c.sc ? m.get(c.sc)! : 0) })).sort((a, b) => a.at - b.at);
}
export const duration = (p: Project): number => p.scenes.reduce((s, x) => s + x.dur, 0);
export function sceneAt(p: Project, t: number): number {
  const st = sceneStarts(p);
  for (let i = p.scenes.length - 1; i > 0; i--) if (t >= st[i]! - 1e-6) return i;
  return 0;
}
export const layerSpan = (l: Layer, sceneDur: number): [number, number] => [l.start ?? 0, l.end ?? sceneDur];

/* ---------- 箱と行列 ---------- */
export function boxOf(p: Project, l: Layer, t: number): { w: number; h: number } {
  switch (l.type) {
    case "text": { const o = layoutText(l, p.fonts, t); return { w: o.w, h: o.h }; }
    case "shape": t = keyTime(l, t); return { w: val(l.w, t, 200), h: val(l.h, t, 200) };
    case "image": return { w: val(l.w, t, 800), h: val(l.h, t, 500) };
    case "gen": return { w: val(l.w, t, p.w), h: val(l.h, t, p.h) };
    case "particles": return { w: l.w ?? p.w, h: l.h ?? p.h };
    case "chart": return { w: l.w ?? 900, h: l.h ?? 500 };
    case "viz": return { w: l.w ?? 1200, h: l.h ?? 300 };
    case "solid": return { w: l.w ?? Math.min(p.w, p.h) * 0.8, h: l.h ?? Math.min(p.w, p.h) * 0.8 };
    case "adjust": return { w: p.w, h: p.h };
  }
}

/** キーで付けた動きの時刻。くり返し・往復を反映する */
export function keyTime(l: Layer, t: number): number {
  const c = l.cycle; if (!c || !(c.dur > 0) || t <= 0) return t;
  const u = t / c.dur, k = Math.floor(u + 1e-9), f = u - k; return (c.type === "pingpong" && k % 2 ? 1 - f : f) * c.dur;
}
/** コマ打ちの時刻 */
const held = (t: number, fps: number | undefined): number => (fps && fps > 0 ? Math.floor(t * fps + 1e-4) / fps : t);

interface Mod { dx: number; dy: number; s: number; sx: number; sy: number; rot: number; a: number; blur: number; rx: number; ry: number; wipe: null | { t: string; p: number }; trim: number; flash: number; foot: boolean }
const mod0 = (): Mod => ({ dx: 0, dy: 0, s: 1, sx: 1, sy: 1, rot: 0, a: 1, blur: 0, rx: 0, ry: 0, wipe: null, trim: 1, flash: 0, foot: false });

function applyMove(m: Mod, mv: Move, p: number, dir: 1 | -1, U: number): void {
  const k = mv.amt ?? 1;
  const back = mv.type === "pop";
  const e = dir === 1 ? ease(mv.ease ?? (back ? "outBack" : "outExpo"), p) : 1 - ease(mv.ease ?? "inCubic", 1 - p);
  const q = 1 - e, al = clamp(p * 2.5);
  switch (mv.type) {
    case "fade": m.a *= clamp(e); break;
    case "rise": m.dy += dir * q * U * 0.09 * k; m.a *= al; break;
    case "drop": m.dy -= dir * q * U * 0.09 * k; m.a *= al; break;
    case "left": m.dx += dir * q * U * 0.16 * k; m.a *= al; break;
    case "right": m.dx -= dir * q * U * 0.16 * k; m.a *= al; break;
    case "pop": m.s *= Math.max(0, e); m.a *= clamp(p * 5); break;
    case "scale": m.s *= Math.max(0, e); break;
    case "zoom": m.s *= 1 + dir * q * 0.35 * k; m.a *= al; break;
    case "blur": m.blur += q * U * 0.05 * k; m.a *= clamp(e); m.s *= 1 + q * 0.08; break;
    case "spin": m.rot += -dir * q * 180 * k; m.s *= Math.max(0, e); m.a *= al; break;
    case "flipX": m.rx += -dir * q * 95 * k; m.a *= clamp(p * 5); break;
    case "flipY": m.ry += dir * q * 95 * k; m.a *= clamp(p * 5); break;
    case "wipeL": case "wipeR": case "wipeU": case "wipeD": case "iris": m.wipe = { t: mv.type + (dir === -1 ? "-" : ""), p: clamp(e) }; break;
    case "draw": m.trim = clamp(e); m.a *= clamp(p * 8); break;
    case "stamp": m.s *= 1 + q * 0.9 * k; m.a *= clamp(p * 3); break;
    case "swing": m.rot += dir * q * 38 * k; m.a *= al; break;
    case "stretch": m.sx *= Math.max(0.001, e); break;
    case "bounce": {
      // 落ちてきて弾む。床に着くたびにつぶれる
      const y = ease("outBounce", p); let s = 0; for (const [at, amp] of [[1 / 2.75, 0.3], [2 / 2.75, 0.15], [2.5 / 2.75, 0.07]] as const) s = Math.max(s, amp * Math.max(0, 1 - Math.abs(p - at) / 0.055));
      m.dy -= (1 - y) * U * 0.62 * Math.abs(k); m.sy *= (1 - s) * (1 + 0.16 * clamp((1 / 2.75 - p) * 6) * clamp(p * 5)); m.sx /= m.sy; m.foot = true; m.a *= clamp(p * 8); break;
    }
    case "leap": {
      // 逆へ引いて溜めてから飛び出し、行き過ぎて収まる
      const g = Math.sign(k) || 1, K = Math.abs(k); let x: number, sx = 1, sy = 1, r = 0;
      if (p < 0.42) { const q0 = p / 0.42, z = q0 < 0.5 ? 2 * q0 * q0 : 1 - (-2 * q0 + 2) ** 2 / 2; x = -0.3 - 0.075 * z; sx = 1 + 0.22 * z; sy = 1 - 0.24 * z; r = -10 * z; }
      else if (p < 0.66) { const q0 = (p - 0.42) / 0.24, z = 1 + 2.1 * (q0 - 1) ** 3 + 1.1 * (q0 - 1) ** 2, v = Math.sin(Math.PI * Math.min(1, q0 / 0.6)), c0 = 1 - clamp(q0 * 4); x = -0.375 * (1 - z); sx = 1 + 0.22 * c0 + 0.5 * v; sy = 1 - 0.24 * c0 - 0.26 * v; r = -10 * c0 + 5 * v; }
      else { const u = ((p - 0.66) / 0.34) * 0.75, w = 0.13 * Math.exp(-7 * u) * Math.sin(17 * u); x = 0; sx = 1 - w; sy = 1 + w; }
      m.dx += dir * g * x * U * K; m.sx *= sx; m.sy *= sy; m.rot += g * r; m.foot = true; m.a *= clamp(p * 9); break;
    }
    case "jelly": { const s = p <= 0 ? 0 : 1 - Math.exp(-5.2 * p) * Math.cos(15 * p) * (1 - p ** 3); m.sy *= Math.max(0.001, 1 + (s - 1) * k); m.sx *= Math.max(0.001, clamp(p * 6) * (1 + (1 - s) * 0.45 * k)); m.foot = true; break; }
  }
}
const MOVE_DUR = 0.6, durOf = (m: Move, d = MOVE_DUR): number => m.dur ?? (m.type === "bounce" || m.type === "leap" ? 1.1 : m.type === "jelly" ? 0.9 : d);

function modOf(p: Project, l: Layer, t: number, life: number, tAbs: number, env: Env): Mod {
  const m = mod0(), U = Math.min(p.w, p.h);
  if (l.in && l.in.type !== "none") applyMove(m, l.in, prog(t, l.in.delay ?? 0, durOf(l.in)), 1, U);
  if (l.out && l.out.type !== "none") {
    const d = durOf(l.out, 0.4), q = prog(t, life - d - (l.out.delay ?? 0), d);
    if (q > 0) applyMove(m, l.out, 1 - q, -1, U);
  }
  const L = l.loop;
  if (L && L.type !== "none") {
    const a = L.amt ?? 1, s = L.speed ?? 1, ph = L.phase ?? 0, w = (t * s + ph) * Math.PI * 2;
    switch (L.type) {
      case "float": m.dy += Math.sin(w * 0.28) * U * 0.012 * a; m.rot += Math.sin(w * 0.21 + 1) * 0.8 * a; break;
      case "sway": m.rot += Math.sin(w * 0.35) * 4 * a; break;
      case "spin": m.rot += t * s * 45 * a; break;
      case "pulse": m.s *= 1 + Math.sin(w * 0.8) * 0.03 * a; break;
      case "wiggle": m.dx += noise1(t * s * 6 + ph, 3) * U * 0.008 * a; m.dy += noise1(t * s * 6 + ph, 8) * U * 0.008 * a; m.rot += noise1(t * s * 5 + ph, 5) * 1.6 * a; break;
      case "hop": {
        // その場で弾み続ける。着地でつぶれ、飛ぶ時に伸びる
        const q = (((t * s * 0.85 + ph) % 1) + 1) % 1, c = 0.1; let sy: number;
        if (q < c || q > 1 - c) { const d = (q < c ? q : 1 - q) / c; sy = 0.62 + 0.62 * d * d; } else { const z = Math.abs((2 * (q - c)) / (1 - 2 * c) - 1); m.dy -= U * 0.1 * a * (1 - z * z); sy = 1 + 0.24 * z ** 3; }
        sy = 1 + (sy - 1) * Math.min(1.4, Math.abs(a)); m.sy *= sy; m.sx /= sy; m.foot = true; break;
      }
      case "heart": { const q = (((t * s * 0.9 + ph) % 1) + 1) % 1, b = (x: number) => (x < 0 || x > 0.2 ? 0 : Math.sin((x / 0.2) * Math.PI)); m.s *= 1 + a * (0.13 * b(q) + 0.09 * b(q - 0.22)); break; }
      case "beat": m.s *= 1 + 0.085 * a * Math.exp(-env.beat(tAbs).since * 7); break;
      case "beatShake": { const b = env.beat(tAbs), k = Math.exp(-b.since * 9) * U * 0.012 * a; m.dx += Math.sin(b.index * 2.4) * k; m.dy += Math.cos(b.index * 1.7) * k; break; }
      case "beatFlash": m.a *= clamp(1 - 0.75 * a * (1 - Math.exp(-env.beat(tAbs).since * 5))); break;
    }
  }
  if (l.stop?.jit) { const f = Math.round(t * l.stop.fps), k = l.stop.jit, h = strSeed(l.id) % 997; m.dx += (hash(f, h) - 0.5) * U * 0.009 * k; m.dy += (hash(f, h + 1) - 0.5) * U * 0.008 * k; m.rot += (hash(f, h + 2) - 0.5) * 5 * k; m.s *= 1 + (hash(f, h + 3) - 0.5) * 0.05 * k; }
  return m;
}

/** カメラ。depth の小さい層ほど動きが小さくなる（2.5D） */
function camMatrix(p: Project, s: Scene, depth: number, t: number, life: number, tAbs: number, env: Env): DOMMatrix {
  const M = new DOMMatrix(), c = s.cam;
  if (!c || depth === 0) return M;
  const U = Math.min(p.w, p.h), cx = p.w / 2, cy = p.h / 2;
  let x = val(c.x, t, 0), y = val(c.y, t, 0), z = val(c.zoom, t, 1), r = val(c.rot, t, 0);
  if (c.hand) { x += noise1(t * 0.75, 11) * U * 0.014 * c.hand; y += noise1(t * 0.68, 23) * U * 0.012 * c.hand; r += noise1(t * 0.55, 37) * 0.45 * c.hand; z += noise1(t * 0.4, 41) * 0.006 * c.hand; }
  if (c.beat) z *= 1 + 0.03 * c.beat * Math.exp(-env.beat(tAbs).since * 6);
  for (const k of c.shake ?? []) {
    const q = prog(t, k.at, k.dur ?? 0.45);
    if (q > 0 && q < 1) { const a = (1 - q) ** 2 * U * 0.022 * k.amt; x += noise1((t - k.at) * 26, 51) * a; y += noise1((t - k.at) * 26, 67) * a; r += noise1((t - k.at) * 22, 71) * a * 0.03; }
  }
  void life;
  const zz = (1 + (z - 1) * depth) * Math.max(0.1, 1 + val(c.dolly, t, 0) * (1 - depth)), dr = r * Math.min(1, depth);
  M.translateSelf(cx, cy); if (dr) M.rotateSelf(dr); M.scaleSelf(zz); M.translateSelf(-cx - x * depth, -cy - y * depth);
  return M;
}

function localMatrix(p: Project, l: Layer, t: number, m: Mod, box: { w: number; h: number }, group = false): DOMMatrix {
  const M = new DOMMatrix();
  t = keyTime(l, t);
  const s = val(l.scale, t, 1) * m.s;
  let X = val(l.x, t, p.w / 2) + m.dx, Y = val(l.y, t, p.h / 2) + m.dy, r = val(l.rot, t, 0) + m.rot;
  if (l.along?.d) { const q = pointAt(polyOf(l.along.d), val(l.along.p, t, 0)); X += q.x; Y += q.y; if (l.along.turn !== false) r += q.a / D; }
  if (m.foot) Y += (1 - m.sy) * box.h * (1 - (l.ay ?? 0.5)) * s; // 足元を軸につぶす
  M.translateSelf(X, Y);
  if (r) M.rotateSelf(r);
  const sk = val(l.skew, t, 0);
  if (sk) M.skewXSelf(sk);
  M.scaleSelf(s * val(l.sx, t, 1) * m.sx, s * val(l.sy, t, 1) * m.sy);
  if (!group) M.translateSelf(-(l.ax ?? 0.5) * box.w, -(l.ay ?? 0.5) * box.h);
  return M;
}
interface Ctx1 { p: Project; layers: Layer[]; scene: Scene | null; dur: number; tAbs: number; tl: number; env: Env;
  /** コマ打ちのレイヤーでも、カメラは滑らかに動かすための時刻 */ tc?: number; free?: boolean }
/** 横の動きの加速度に、減衰する振り子が遅れて応える角度（度） */
function inertia(c: Ctx1, l: Layer, t: number, life: number): number {
  const w = (l.drag!.hz ?? 1.75) * Math.PI * 2, z = w * 0.25, wd = w * 0.968, T = 4 / z, n = 40, dt = T / n, cc: Ctx1 = { ...c, scene: null, free: true }, off = c.tl - t;
  const X = (u: number) => worldMatrix({ ...cc, tl: off + u }, l, u, life, modOf(c.p, l, u, life, c.tAbs, c.env), { w: 0, h: 0 }).e;
  let a = 0, x0 = X(t + dt), x1 = X(t);
  for (let i = 0; i < n; i++) { const x2 = X(t - (i + 1) * dt), s = i * dt; a += ((x0 - 2 * x1 + x2) / (dt * dt)) * Math.exp(-z * s) * (Math.sin(wd * s) / wd) * dt; x0 = x1; x1 = x2; }
  return Math.max(-80, Math.min(80, (-a * (l.drag!.amt ?? 1) * 5.3) / Math.min(c.p.w, c.p.h) / D));
}
function worldMatrix(c: Ctx1, l: Layer, t: number, life: number, m: Mod, box: { w: number; h: number }): DOMMatrix {
  if (l.drag && !c.free) m = { ...m, rot: m.rot + inertia(c, l, t, life) };
  let M = localMatrix(c.p, l, t, m, box);
  let par = l.parent, guard = 0, T = c.tl - (l.lag ?? 0);
  while (par && guard++ < 8) {
    const P = c.layers.find((x) => x.id === par);
    if (!P) break;
    const [ps, pe] = layerSpan(P, c.dur), pt = held(T - ps, P.stop?.fps);
    let pm = modOf(c.p, P, pt, pe - ps, c.tAbs, c.env);
    if (P.drag && !c.free) pm = { ...pm, rot: pm.rot + inertia({ ...c, tl: T }, P, pt, pe - ps) };
    // 親の基準点を原点にして重ねる
    const pb = localMatrix(c.p, P, pt, pm, { w: 0, h: 0 }, true);
    M = pb.multiply(new DOMMatrix().translateSelf(-val(P.x, 0, c.p.w / 2), -val(P.y, 0, c.p.h / 2))).multiply(M);
    par = P.parent; T -= P.lag ?? 0;
  }
  return c.scene ? camMatrix(c.p, c.scene, l.depth ?? 1, c.tc ?? c.tl, life, c.tAbs, c.env).multiply(M) : M;
}

/** 編集画面の選択枠に使う四隅（プロジェクトの px）。tl はシーン内の時刻 */
export function layerQuad(p: Project, layers: Layer[], scene: Scene | null, l: Layer, tl: number, tAbs: number, env: Env): { pts: [number, number][]; M: DOMMatrix; w: number; h: number } {
  const dur = scene ? scene.dur : duration(p), [s, e] = layerSpan(l, dur), t = tl - s;
  const c: Ctx1 = { p, layers, scene, dur, tAbs, tl, env };
  const b = boxOf(p, l, t), m = mod0();
  const M = worldMatrix(c, l, t, e - s, m, b);
  const pts = ([[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]] as const).map(([x, y]): [number, number] => { const q = M.transformPoint({ x, y }); return [q.x, q.y]; });
  return { pts, M, w: b.w, h: b.h };
}

/* ---------- 描画本体 ---------- */
export interface RenderOpts { scale?: number; blur?: number; shutter?: number; transparent?: boolean; hide?: string; captions?: boolean }

export class Renderer {
  readonly g: GL;
  private batch: HTMLCanvasElement; private bx: CanvasRenderingContext2D; private dirty = false;
  private tmp: HTMLCanvasElement; private tx: CanvasRenderingContext2D;
  private s = 1; W = 0; H = 0;
  private hide?: string;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.g = new GL(canvas);
    const mk = () => { const c = document.createElement("canvas"); return [c, c.getContext("2d", { willReadFrequently: false })!] as const; };
    [this.batch, this.bx] = mk();
    [this.tmp, this.tx] = mk();
  }
  private size(w: number, h: number): void {
    if (this.W === w && this.H === h) return;
    this.W = w; this.H = h;
    this.canvas.width = w; this.canvas.height = h;
    for (const c of [this.batch, this.tmp]) { c.width = w; c.height = h; }
    this.dirty = false;
  }

  /** 時刻 t の絵を canvas に描く。同じ (project, t, opts) なら毎回同じ絵になる */
  render(p: Project, t: number, env: Env, o: RenderOpts = {}): void {
    const s = (this.s = o.scale ?? 1);
    this.size(Math.max(2, Math.round((p.w * s) / 2) * 2), Math.max(2, Math.round((p.h * s) / 2) * 2));
    this.hide = o.hide;
    this.g.seed = p.seed % 97;
    const n = Math.max(1, Math.round(o.blur ?? 1));
    let out: Target;
    if (n === 1) out = this.compose(p, t, env, o);
    else {
      // シャッターが開いている間を n 回に分けて描いて平均する
      const sh = ((o.shutter ?? 180) / 360) / p.fps;
      const acc = this.g.target(this.W, this.H, true);
      for (let i = 0; i < n; i++) {
        const f = this.compose(p, Math.max(0, t + ((i + 0.5) / n - 0.5) * sh), env, o);
        this.g.draw("fx:accum", acc, { A: f.tex, w: 1 / n }, "add");
        this.g.free(f);
      }
      out = acc;
    }
    this.g.time = t;
    this.g.draw("fx:present", null, { A: out.tex, op: o.transparent ? 0 : 1 });
    this.g.free(out);
  }

  private compose(p: Project, t: number, env: Env, o: RenderOpts): Target {
    const total = duration(p), T = Math.min(t, Math.max(0, total - 1e-4));
    const st = sceneStarts(p);
    let out: Target | null = null;
    // 転換の途中か
    for (let i = 1; i < p.scenes.length && !out; i++) {
      const tr = p.scenes[i]!.trans;
      if (!tr || tr.type === "cut") continue;
      const d = Math.min(tr.dur ?? 0.6, p.scenes[i]!.dur + p.scenes[i - 1]!.dur), a = st[i]! - d * (tr.lead ?? 0);
      if (T >= a && T < a + d) {
        const k = ease(tr.ease ?? "inOut", (T - a) / d);
        const A = this.scene(p, i - 1, T - st[i - 1]!, T, env, o), B = this.scene(p, i, Math.max(0, T - st[i]!), T, env, o);
        const v = { l: [-1, 0], r: [1, 0], u: [0, 1], d: [0, -1] }[tr.dir ?? (tr.type === "liquid" ? "d" : "l")];
        const cs = tr.colors ?? ["$a", "$b", "$c"];
        const c = (x: string | undefined, dd: string) => gl3(resolve(x ?? dd, p.palette));
        out = this.g.target(this.W, this.H);
        this.g.time = t;
        this.g.draw("tr:" + tr.type, out, { A: A.tex, B: B.tex, p: k, d: v, asp: this.W / this.H, sh: Math.max(0, ["circle", "star", "heart", "diamond", "hex"].indexOf(tr.shape ?? "circle")), c0: c(tr.color, tr.type === "flash" ? "#ffffff" : tr.type === "cube" || tr.type === "flip" ? "#08090b" : "$fg"), c1: c(cs[0], "$a"), c2: c(cs[1], "$b"), c3: c(cs[2], "$c") });
        this.g.free(A, B);
      }
    }
    if (!out) { const i = sceneAt(p, T); out = this.scene(p, i, T - (st[i] ?? 0), T, env, o); }
    if (p.overlays.length) out = this.layers({ p, layers: p.overlays, scene: null, dur: total, tAbs: T, tl: T, env }, out);
    if (o.captions !== false) {
      const cap = captionLayer(p, T);
      if (cap) out = this.layers({ p, layers: cap, scene: null, dur: total, tAbs: T, tl: T, env }, out);
    }
    this.g.time = t;
    for (const f of p.finish) out = applyFx(this.g, out, f, p.palette, T, this.s);
    return out;
  }

  private scene(p: Project, i: number, tl: number, tAbs: number, env: Env, o: RenderOpts): Target {
    const sc = p.scenes[i];
    let out = this.g.target(this.W, this.H);
    if (!sc) return out;
    tl = held(tl, sc.step);
    if (!o.transparent) {
      this.bx.setTransform(1, 0, 0, 1, 0, 0);
      this.bx.fillStyle = paint(this.bx, sc.bg ?? "$bg", p.palette, { x: 0, y: 0, w: this.W, h: this.H });
      this.bx.fillRect(0, 0, this.W, this.H);
      this.dirty = true;
    }
    out = this.layers({ p, layers: sc.layers, scene: sc, dur: sc.dur, tAbs, tl, env }, out);
    this.g.time = tAbs;
    for (const f of sc.fx ?? []) out = applyFx(this.g, out, f, p.palette, tl, this.s);
    return out;
  }

  private flush(dst: Target): void {
    if (!this.dirty) return;
    this.g.draw("fx:copy", dst, { A: this.g.upload("batch", this.batch), al: 1 }, "over");
    this.bx.setTransform(1, 0, 0, 1, 0, 0);
    this.bx.clearRect(0, 0, this.W, this.H);
    this.dirty = false;
  }

  private layers(c: Ctx1, out: Target): Target {
    const mattes = new Set(c.layers.map((l) => l.matte).filter(Boolean) as string[]);
    for (const l of c.layers) {
      if (l.hidden || l.id === this.hide || mattes.has(l.id)) continue;
      const [a, b] = layerSpan(l, c.dur);
      const open = l.end == null || l.end >= c.dur - 1e-6;
      if (c.tl < a || (!open && c.tl >= b)) continue;
      const t = held(c.tl - a, l.stop?.fps);
      out = this.one(l.stop ? { ...c, tl: t + a, tc: c.tl } : c, l, t, b - a, out);
    }
    this.flush(out);
    return out;
  }

  private one(c: Ctx1, l: Layer, t: number, life: number, out: Target): Target {
    const { p, env, tAbs } = c, g = this.g, tk = keyTime(l, t);
    const m = modOf(p, l, t, life, tAbs, env);
    const alpha = clamp(val(l.opacity, tk, 1) * m.a);
    const cam = c.scene?.cam, dep = l.depth ?? 1;
    if (cam?.dof !== undefined && dep !== 0) m.blur += Math.abs(dep - val(cam.focus, c.tc ?? c.tl, 1)) * Math.max(0, val(cam.dof, c.tc ?? c.tl, 0)) * Math.min(p.w, p.h) * 0.02;
    if (alpha <= 0.001) return out;
    const fx = (l.fx ?? []).filter((f) => f.on !== false);
    if (l.type === "adjust") {
      this.flush(out);
      g.time = tAbs;
      let q = g.target(this.W, this.H);
      g.draw("fx:copy", q, { A: out.tex, al: 1 });
      for (const f of fx) q = applyFx(g, q, f, p.palette, t, this.s);
      const r = g.target(this.W, this.H);
      g.draw("fx:copy", r, { A: out.tex, al: 1 - alpha });
      g.draw("fx:copy", r, { A: q.tex, al: alpha }, "add");
      g.free(out, q);
      return r;
    }
    const rx = val(l.rx, tk, 0) + m.rx, ry = val(l.ry, tk, 0) + m.ry;
    const blend = l.blend ?? "normal";
    const needGPU = fx.length > 0 || l.type === "gen" || Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05 || !!l.matte || blend !== "normal" || m.blur > 0.4;
    if (!needGPU) {
      this.bx.save();
      this.bx.globalAlpha = alpha;
      this.paint(this.bx, c, l, t, life, m);
      this.bx.restore();
      this.dirty = true;
      return out;
    }
    this.flush(out);
    g.time = tAbs;
    let q = this.raster(c, l, t, life, m, fx, "layer");
    if (Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05) {
      const box = boxOf(p, l, t), M = worldMatrix(c, l, t, life, m, box);
      const ce = M.transformPoint({ x: (l.ax ?? 0.5) * box.w, y: (l.ay ?? 0.5) * box.h });
      const r = g.target(this.W, this.H);
      g.draw("quad:copy", r, { A: q.tex, al: 1, M: this.tilt(ce.x * this.s, ce.y * this.s, rx * D, ry * D) }, "none", true);
      g.free(q); q = r;
    }
    if (m.blur > 0.4) { const b = gaussian(g, q.tex, this.W, this.H, m.blur * this.s); const r = g.target(this.W, this.H); g.draw("fx:copy", r, { A: b.tex, al: 1 }); g.free(q, b); q = r; }
    for (const f of fx) if (f.type !== "echo") q = applyFx(g, q, f, p.palette, t, this.s);
    if (l.matte) {
      const ml = c.layers.find((x) => x.id === l.matte);
      if (ml) {
        const [ma, mb] = layerSpan(ml, c.dur), mt = c.tl - ma;
        const mm = modOf(p, ml, mt, mb - ma, tAbs, env);
        const k = c.tl >= ma ? this.raster(c, ml, mt, mb - ma, mm, [], "matte") : g.target(this.W, this.H);
        const r = g.target(this.W, this.H);
        g.draw("fx:mask", r, { A: q.tex, B: k.tex, inv: l.matteInvert ? 1 : 0 });
        g.free(q, k); q = r;
      }
    }
    if (blend === "normal" || blend === "add") { g.draw("fx:copy", out, { A: q.tex, al: alpha }, blend === "add" ? "add" : "over"); g.free(q); return out; }
    const r = g.target(this.W, this.H);
    g.draw("fx:blend", r, { A: out.tex, B: q.tex, al: alpha, mode: { int: BLEND[blend] } });
    g.free(out, q);
    return r;
  }

  /** レイヤー1枚を画面と同じ大きさの絵にする */
  private raster(c: Ctx1, l: Layer, t: number, life: number, m: Mod, fx: Fx[], slot: string): Target {
    const g = this.g, q = g.target(this.W, this.H);
    const echo = fx.find((f) => f.type === "echo");
    const n = echo ? Math.round(fxParam(echo, "n", t)) : 0;
    for (let i = n; i >= 0; i--) {
      const te = t - i * (echo ? fxParam(echo, "gap", t) : 0);
      if (te < 0) continue;
      const al = i ? fxParam(echo!, "fade", t) ** i : 1;
      const mm = i ? modOf(c.p, l, te, life, c.tAbs, c.env) : m;
      if (i) mm.s *= fxParam(echo!, "shrink", t) ** i;
      const cc = i ? { ...c, tl: c.tl - (t - te) } : c;
      if (l.type === "gen") this.gen(cc, l, te, life, mm, q, al);
      else {
        const x = this.tx;
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.W, this.H);
        x.save();
        this.paint(x, cc, l, te, life, mm);
        x.restore();
        g.draw("fx:copy", q, { A: g.upload(slot, this.tmp), al }, "over");
      }
    }
    return q;
  }

  private gen(c: Ctx1, l: Extract<Layer, { type: "gen" }>, t: number, life: number, m: Mod, q: Target, al: number): void {
    const { p } = c, g = this.g, b = boxOf(p, l, t), M = worldMatrix(c, l, t, life, m, b), s = this.s;
    const k = Math.min(1.5, Math.max(0.1, Math.hypot(M.a, M.b)));
    const w = Math.min(4096, b.w * s * k), h = Math.min(4096, b.h * s * k);
    const f = g.target(w, h);
    const cs = l.colors?.length ? l.colors : ["$bg", "$a", "$b", "$c"];
    const col = (i: number) => gl3(resolve(cs[i % cs.length], p.palette));
    const save = g.time, sd = g.seed;
    g.time = t * (l.speed ?? 1); g.seed = l.seed ?? 1;
    g.draw("gen:" + l.gen, f, { c0: col(0), c1: col(1), c2: col(2), c3: col(3), size: [b.w, b.h], p1: val(l.p1, t, 0), p2: val(l.p2, t, 0), p3: val(l.p3, t, 0), zoom: l.scale0 ?? 1, ang: val(l.angle, t, l.gen === "linear" || l.gen === "print" ? 90 : 0) * D, rad: val(l.r, t, 0) });
    g.time = save; g.seed = sd;
    // クリップ・拭き取りがある時は 2D の型で抜く
    const X = new DOMMatrix([2 / p.w, 0, 0, -2 / p.h, -1, 1]).multiply(M).multiply(new DOMMatrix().scaleSelf(b.w, b.h));
    const mat = [X.a, X.b, 0, 0, X.c, X.d, 0, 0, 0, 0, 1, 0, X.e, X.f, 0, 1];
    if (l.clip || m.wipe) {
      const r = g.target(this.W, this.H);
      g.draw("quad:copy", r, { A: f.tex, al, M: mat }, "over", true);
      const x = this.tx;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.W, this.H);
      x.save(); x.scale(s, s); x.transform(M.a, M.b, M.c, M.d, M.e, M.f);
      this.clipTo(x, l, t, m, b); x.fillStyle = "#fff"; x.fillRect(-1, -1, b.w + 2, b.h + 2); x.restore();
      const r2 = g.target(this.W, this.H);
      g.draw("fx:mask", r2, { A: r.tex, B: g.upload("genmask", this.tmp), inv: 0 });
      g.draw("fx:copy", q, { A: r2.tex, al: 1 }, "over");
      g.free(r, r2, f);
      return;
    }
    g.draw("quad:copy", q, { A: f.tex, al, M: mat }, "over", true);
    g.free(f);
  }

  private clipTo(x: CanvasRenderingContext2D, l: Layer, t: number, m: Mod, b: { w: number; h: number }): void {
    if (l.clip) {
      const c = l.clip, X = val(c.x, t, 0), Y = val(c.y, t, 0), w = Math.max(0, val(c.w, t, b.w)), h = Math.max(0, val(c.h, t, b.h));
      x.beginPath();
      if (c.invert) x.rect(-1e5, -1e5, 2e5, 2e5);
      if (c.type === "ellipse") x.ellipse(X + w / 2, Y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else x.roundRect(X, Y, w, h, Math.max(0, Math.min(val(c.r, t, 0), w / 2, h / 2)));
      x.clip("evenodd");
    }
    if (m.wipe) {
      const { t: k, p } = m.wipe, pad = Math.max(b.w, b.h) * 0.06, w = b.w + pad * 2, h = b.h + pad * 2, rev = k.endsWith("-");
      x.beginPath();
      if (k.startsWith("iris")) x.arc(b.w / 2, b.h / 2, (Math.hypot(b.w, b.h) / 2) * p, 0, 7);
      else {
        const kind = rev ? { wipeL: "wipeR", wipeR: "wipeL", wipeU: "wipeD", wipeD: "wipeU" }[k.slice(0, -1)]! : k;
        // wipeR = 左から右へ出る
        if (kind === "wipeR") x.rect(-pad, -pad, w * p, h);
        else if (kind === "wipeL") x.rect(-pad + w * (1 - p), -pad, w * p, h);
        else if (kind === "wipeD") x.rect(-pad, -pad, w, h * p);
        else x.rect(-pad, -pad + h * (1 - p), w, h * p);
      }
      x.clip();
    }
  }

  private paint(x: CanvasRenderingContext2D, c: Ctx1, l: Layer, t: number, life: number, m: Mod): void {
    const { p, env, tAbs } = c, b = boxOf(p, l, t), M = worldMatrix(c, l, t, life, m, b);
    x.setTransform(this.s, 0, 0, this.s, 0, 0);
    x.transform(M.a, M.b, M.c, M.d, M.e, M.f);
    this.clipTo(x, l, t, m, b);
    const tk = keyTime(l, t);
    switch (l.type) {
      case "text": drawText(x, l, p.palette, p.fonts, t, life, strSeed(l.id) % 9973); break;
      case "shape": drawShape(x, m.trim < 1 ? { ...l, trim: { ...l.trim, to: m.trim * val(l.trim?.to, tk, 1) } } : l, p.palette, tk); break;
      case "image": drawImageLayer(x, l, p.palette, p.fonts, env, t, life); break;
      case "particles": drawParticles(x, l, p.palette, t, p.w, p.h); break;
      case "chart": drawChart(x, l, p.palette, p.fonts, t); break;
      case "viz": drawViz(x, l, p.palette, env, tAbs); break;
      case "solid": {
        const k = Math.hypot(M.a, M.b) * this.s;
        const img = renderSolid(l, p, tk, b.w, b.h, Math.min(2, k));
        if (img) { x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, b.w, b.h); }
        break;
      }
    }
  }

  /** 画面全体の板を (cx,cy) を軸に傾けて、遠近をつけて置く行列（列優先） */
  private tilt(cx: number, cy: number, rx: number, ry: number): number[] {
    const W = this.W, H = this.H, f = Math.max(W, H) * 1.35;
    const cX = Math.cos(rx), sX = Math.sin(rx), cY = Math.cos(ry), sY = Math.sin(ry);
    // 板の点 (u,v)∈[0,1] → 画面 px → 軸まわりの回転 → 透視投影
    // X = x cosY + y sinX sinY, Y = y cosX, Z = -x sinY + y sinX cosY（奥が正）
    const col = (x: number, y: number, one: number) => {
      const X = x * cY + y * sX * sY, Y = y * cX, Z = -(x * sY) + y * sX * cY;
      // 画面座標 = c + f/(f+Z)*(X,Y)。同次座標で w = (f+Z)/f
      const w = one + Z / f, px = X + cx * w, py = Y + cy * w;
      return [(px / W) * 2 - w, w - (py / H) * 2, 0, w];
    };
    const a = col(W, 0, 0), b = col(0, H, 0), o = col(-cx, -cy, 1);
    return [...a, ...b, 0, 0, 1, 0, ...o];
  }
  /** 描いた絵を取り出す（ポスター・サムネイル用） */
  async blob(type = "image/png", q?: number): Promise<Blob> {
    return new Promise((res, rej) => this.canvas.toBlob((b) => (b ? res(b) : rej(new Error("画像にできませんでした"))), type, q));
  }
}
export { css };
export type { TextLayer };
