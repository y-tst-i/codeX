import { clamp, ease, prog, val } from "./ease";
import { css, gl3, paint, resolve } from "./color";
import { GL, type Target } from "./gl";
import { applyFx, fxParam, gaussian } from "./fx";
import { drawChart, drawImageLayer, drawParticles, drawShape, drawViz } from "./draw2d";
import { drawText, layoutText } from "./text";
import { noise1, strSeed } from "./rng";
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
    case "shape": return { w: val(l.w, t, 200), h: val(l.h, t, 200) };
    case "image": return { w: val(l.w, t, 800), h: val(l.h, t, 500) };
    case "gen": return { w: val(l.w, t, p.w), h: val(l.h, t, p.h) };
    case "particles": return { w: l.w ?? p.w, h: l.h ?? p.h };
    case "chart": return { w: l.w ?? 900, h: l.h ?? 500 };
    case "viz": return { w: l.w ?? 1200, h: l.h ?? 300 };
    case "solid": return { w: l.w ?? Math.min(p.w, p.h) * 0.8, h: l.h ?? Math.min(p.w, p.h) * 0.8 };
    case "adjust": return { w: p.w, h: p.h };
  }
}

interface Mod { dx: number; dy: number; s: number; sx: number; sy: number; rot: number; a: number; blur: number; rx: number; ry: number; wipe: null | { t: string; p: number }; trim: number; flash: number }
const mod0 = (): Mod => ({ dx: 0, dy: 0, s: 1, sx: 1, sy: 1, rot: 0, a: 1, blur: 0, rx: 0, ry: 0, wipe: null, trim: 1, flash: 0 });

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
  }
}
const MOVE_DUR = 0.6;

function modOf(p: Project, l: Layer, t: number, life: number, tAbs: number, env: Env): Mod {
  const m = mod0(), U = Math.min(p.w, p.h);
  if (l.in && l.in.type !== "none") applyMove(m, l.in, prog(t, l.in.delay ?? 0, l.in.dur ?? MOVE_DUR), 1, U);
  if (l.out && l.out.type !== "none") {
    const d = l.out.dur ?? 0.4, q = prog(t, life - d - (l.out.delay ?? 0), d);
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
      case "beat": m.s *= 1 + 0.085 * a * Math.exp(-env.beat(tAbs).since * 7); break;
      case "beatShake": { const b = env.beat(tAbs), k = Math.exp(-b.since * 9) * U * 0.012 * a; m.dx += Math.sin(b.index * 2.4) * k; m.dy += Math.cos(b.index * 1.7) * k; break; }
      case "beatFlash": m.a *= clamp(1 - 0.75 * a * (1 - Math.exp(-env.beat(tAbs).since * 5))); break;
    }
  }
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
  const zz = 1 + (z - 1) * depth, dr = r * Math.min(1, depth);
  M.translateSelf(cx, cy); if (dr) M.rotateSelf(dr); M.scaleSelf(zz); M.translateSelf(-cx - x * depth, -cy - y * depth);
  return M;
}

function localMatrix(p: Project, l: Layer, t: number, m: Mod, box: { w: number; h: number }, group = false): DOMMatrix {
  const M = new DOMMatrix();
  M.translateSelf(val(l.x, t, p.w / 2) + m.dx, val(l.y, t, p.h / 2) + m.dy);
  const r = val(l.rot, t, 0) + m.rot;
  if (r) M.rotateSelf(r);
  const sk = val(l.skew, t, 0);
  if (sk) M.skewXSelf(sk);
  const s = val(l.scale, t, 1) * m.s;
  M.scaleSelf(s * val(l.sx, t, 1) * m.sx, s * val(l.sy, t, 1) * m.sy);
  if (!group) M.translateSelf(-(l.ax ?? 0.5) * box.w, -(l.ay ?? 0.5) * box.h);
  return M;
}
interface Ctx1 { p: Project; layers: Layer[]; scene: Scene | null; dur: number; tAbs: number; tl: number; env: Env }
function worldMatrix(c: Ctx1, l: Layer, t: number, life: number, m: Mod, box: { w: number; h: number }): DOMMatrix {
  let M = localMatrix(c.p, l, t, m, box);
  let par = l.parent, guard = 0;
  while (par && guard++ < 8) {
    const P = c.layers.find((x) => x.id === par);
    if (!P) break;
    const [ps, pe] = layerSpan(P, c.dur), pt = c.tl - ps;
    const pm = modOf(c.p, P, pt, pe - ps, c.tAbs, c.env);
    // 親の基準点を原点にして重ねる
    const pb = localMatrix(c.p, P, pt, pm, { w: 0, h: 0 }, true);
    M = pb.multiply(new DOMMatrix().translateSelf(-val(P.x, 0, c.p.w / 2), -val(P.y, 0, c.p.h / 2))).multiply(M);
    par = P.parent;
  }
  return c.scene ? camMatrix(c.p, c.scene, l.depth ?? 1, c.tl, life, c.tAbs, c.env).multiply(M) : M;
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
        const v = { l: [-1, 0], r: [1, 0], u: [0, 1], d: [0, -1] }[tr.dir ?? "l"];
        const cs = tr.colors ?? ["$a", "$b", "$c"];
        const c = (x: string | undefined, dd: string) => gl3(resolve(x ?? dd, p.palette));
        out = this.g.target(this.W, this.H);
        this.g.time = t;
        this.g.draw("tr:" + tr.type, out, { A: A.tex, B: B.tex, p: k, d: v, asp: this.W / this.H, c0: c(tr.color, tr.type === "flash" ? "#ffffff" : "$fg"), c1: c(cs[0], "$a"), c2: c(cs[1], "$b"), c3: c(cs[2], "$c") });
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
      out = this.one(c, l, c.tl - a, b - a, out);
    }
    this.flush(out);
    return out;
  }

  private one(c: Ctx1, l: Layer, t: number, life: number, out: Target): Target {
    const { p, env, tAbs } = c, g = this.g;
    const m = modOf(p, l, t, life, tAbs, env);
    const alpha = clamp(val(l.opacity, t, 1) * m.a);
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
    const rx = val(l.rx, t, 0) + m.rx, ry = val(l.ry, t, 0) + m.ry;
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
    switch (l.type) {
      case "text": drawText(x, l, p.palette, p.fonts, t, life, strSeed(l.id) % 9973); break;
      case "shape": drawShape(x, m.trim < 1 ? { ...l, trim: { ...l.trim, to: m.trim * val(l.trim?.to, t, 1) } } : l, p.palette, t); break;
      case "image": drawImageLayer(x, l, p.palette, p.fonts, env, t, life); break;
      case "particles": drawParticles(x, l, p.palette, t, p.w, p.h); break;
      case "chart": drawChart(x, l, p.palette, p.fonts, t); break;
      case "viz": drawViz(x, l, p.palette, env, tAbs); break;
      case "solid": {
        const k = Math.hypot(M.a, M.b) * this.s;
        const img = renderSolid(l, p, t, b.w, b.h, Math.min(2, k));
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
