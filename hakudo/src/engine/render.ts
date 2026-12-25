import { clamp, ease, prog, val } from "./ease";
import { css, gl3, paint, resolve } from "./color";
import { GL, type Target } from "./gl";
import { applyFx, fxParam, gaussian } from "./fx";
import { drawChart, drawImageLayer, drawParticles, drawShape, drawViz } from "./draw2d";
import { drawText, layoutText } from "./text";
import { fontState } from "./fonts";
import { hash, noise1, strSeed } from "./rng";
import { pointAt, polyOf } from "./path";
import { renderSolid } from "./solid";
import { drawSwarm, swarmBox } from "./swarm";
import { captionLayer } from "./captions";
import { above, between, dress, frameOf, lead, linksAt, linksOf, same, smooth, type Act, type Frame } from "./link";
import type { Blend, CastFx, Color, Env, Fill, Fx, Key, Layer, Move, Num, Project, Relief, Scene, SfxCue, ShapeLayer, TextLayer } from "./types";

const BLEND: Record<Blend, number> = { normal: 0, multiply: 1, screen: 2, overlay: 3, add: 4, softLight: 5, hardLight: 6, difference: 7, darken: 8, lighten: 9, colorDodge: 10 };
const D = Math.PI / 180;

/* ---------- 時間 ---------- */
export function sceneStarts(p: Project): number[] {
  const out: number[] = [];
  let t = 0;
  for (const s of p.scenes) { out.push(t); t += s.dur; }
  return out;
}
/** 見せ場で自動で重なる音。効果音の一覧（audio.sfx）には入らないので、音を数える時・調べる時は必ずいっしょに見る。"" なら、その音は重ねない */
export const accentCues = (s: Scene): SfxCue[] => { const a = s.accent; if (!a) return []; const t = a.t ?? 0, v = a.vol ?? 1, w = a.why ? { why: a.why } : {}; return ([{ id: s.id + "_al", sc: s.id, t, sound: a.low ?? "impact_punch", vol: 1.1 * v, ...w }, { id: s.id + "_ah", sc: s.id, t: t + 0.012, sound: a.high ?? "k_metal", vol: 0.8 * v, ...w }] as SfxCue[]).filter((c) => c.sound); };
/** 効果音の時刻を動画の時間に直す */
export function cueTimes(p: Project): (SfxCue & { at: number })[] {
  const st = sceneStarts(p), m = new Map(p.scenes.map((s, i) => [s.id, st[i]!]));
  return [...p.audio.sfx, ...p.scenes.flatMap(accentCues)].filter((c) => !c.sc || m.has(c.sc)).map((c) => ({ ...c, at: c.t + (c.sc ? m.get(c.sc)! : 0) })).sort((a, b) => a.at - b.at);
}
/** 音の印が見せ場の音なら、その場面。効果音の一覧（audio.sfx）には入っていない */
export const accentScene = (p: Project, id: string): Scene | undefined => p.scenes.find((s) => s.accent && (id === s.id + "_al" || id === s.id + "_ah"));
/** 見せ場の直前の静けさと、当たった瞬間に曲を下げる所 */
export const dipTimes = (p: Project): NonNullable<Project["audio"]["dips"]> => { const st = sceneStarts(p), hit = p.scenes.flatMap((s, i) => { const a = s.accent; if (!a) return []; const T = st[i]! + (a.t ?? 0), g = Math.min(a.gap ?? 0.3, T); return [...(g > 0.02 ? [{ t: T - g, dur: g, to: 0, gap: true, ...(a.fade ? { fade: a.fade } : {}) }] : []), { t: T, dur: 0.55, to: 1 - (a.duck ?? 0.45) }]; });
  // この動画のために作ってもらった音が鳴る間は、曲を少しだけ下げて、埋もれないようにする
  const own = cueTimes(p).flatMap((c) => { const a = p.assets.find((x) => x.id === c.sound && x.kind === "audio"); return a?.dur && p.scenes.some((s) => s.id === c.sc && s.need?.some((n) => n.made === c.sound)) ? [{ t: c.at, dur: Math.max(0.1, a.dur * 0.75 - (a.sync ?? 0)), to: 0.66, soft: true }] : []; });
  return [...hit, ...own]; };
export const duration = (p: Project): number => p.scenes.reduce((s, x) => s + x.dur, 0);
/** コマの時刻が場面の切れ目にほぼ重なる時は、切れ目ちょうどにそろえる。小数の端数でわずかに手前になると、次の場面の中身がまだ出ておらず、1コマだけ空になる */
export const onCut = (st: number[], t: number): number => st.find((s) => Math.abs(s - t) < 1e-6) ?? t;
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
    case "swarm": return swarmBox(l, p);
    case "chart": return { w: l.w ?? 900, h: l.h ?? 500 };
    case "viz": return { w: l.w ?? 1200, h: l.h ?? 300 };
    case "solid": return { w: l.w ?? Math.min(p.w, p.h) * 0.8, h: l.h ?? Math.min(p.w, p.h) * 0.8 };
    case "adjust": return { w: p.w, h: p.h };
  }
}
/** 基準点。省くと中央 */
export const anchorY = (l: Layer): number => l.ay ?? 0.5;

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

/** その時刻のカメラの位置・倍率・傾き（手持ち・拍・揺れを足したもの） */
interface CamNow { x: number; y: number; zoom: number; rot: number }
function camNow(p: Project, s: Scene, t: number, tAbs: number, env: Env): CamNow {
  const c = s.cam!, U = Math.min(p.w, p.h);
  let x = val(c.x, t, 0), y = val(c.y, t, 0), z = val(c.zoom, t, 1), r = val(c.rot, t, 0);
  if (c.hand) { x += noise1(t * 0.75, 11) * U * 0.014 * c.hand; y += noise1(t * 0.68, 23) * U * 0.012 * c.hand; r += noise1(t * 0.55, 37) * 0.45 * c.hand; z += noise1(t * 0.4, 41) * 0.006 * c.hand; }
  if (c.beat) z *= 1 + 0.03 * c.beat * Math.exp(-env.beat(tAbs).since * 6);
  for (const k of c.shake ?? []) {
    const q = prog(t, k.at, k.dur ?? 0.45);
    if (q > 0 && q < 1) { const a = (1 - q) ** 2 * U * 0.022 * k.amt; x += noise1((t - k.at) * 26, 51) * a; y += noise1((t - k.at) * 26, 67) * a; r += noise1((t - k.at) * 22, 71) * a * 0.03; }
  }
  return { x, y, zoom: z, rot: r };
}
/** 平らな場面のカメラ。depth の小さい層ほど動きが小さくなる */
function camMatrix(p: Project, s: Scene, depth: number, t: number, tAbs: number, env: Env): DOMMatrix {
  const M = new DOMMatrix(), c = s.cam;
  if (!c || depth === 0) return M;
  const q = camNow(p, s, t, tAbs, env), cx = p.w / 2, cy = p.h / 2;
  const zz = (1 + (q.zoom - 1) * depth) * Math.max(0.1, 1 + val(c.dolly, t, 0) * (1 - depth)), dr = q.rot * Math.min(1, depth);
  M.translateSelf(cx, cy); if (dr) M.rotateSelf(dr); M.scaleSelf(zz); M.translateSelf(-cx - q.x * depth, -cy - q.y * depth);
  return M;
}

/* ---------- 舞台（本物の遠近） ---------- */
/** 奥行きを持つ場面か。z を書いた物があるか、カメラが舞台の動きをする時 */
export const isStage = (s: Scene | null): boolean => !!s && (s.layers.some((l) => l.z !== undefined || l.lie) || (["z", "yaw", "pitch", "lens", "horizon"] as const).some((k) => s.cam?.[k] !== undefined));
/** レンズの長さ（px）。画面の長い辺を 36mm の幅と見なす */
export const focal = (p: Project, lens: number): number => (Math.max(3, lens) / 36) * Math.max(p.w, p.h);
type H3 = [number, number, number, number, number, number, number, number, number];
interface Eye { hz: number; F: number; tx: number; ty: number; tz: number; zoom: number; cy: number; sy: number; cp: number; sp: number; cr: number; sr: number }
function eyeAt(c: Ctx1): Eye {
  const s = c.scene!, t = c.tc ?? c.tl, cam = s.cam ?? {}, q = s.cam ? camNow(c.p, s, t, c.tAbs, c.env) : { x: 0, y: 0, zoom: 1, rot: 0 }, a = val(cam.yaw, t, 0) * D, b = val(cam.pitch, t, 0) * D, r = q.rot * D;
  const hz = (val(cam.horizon, t, 0.5) - 0.5) * c.p.h;
  return { hz, F: focal(c.p, val(cam.lens, t, 40)), tx: c.p.w / 2 + q.x, ty: c.p.h / 2 + hz + q.y, tz: val(cam.z, t, 0), zoom: q.zoom, cy: Math.cos(a), sy: Math.sin(a), cp: Math.cos(b), sp: Math.sin(b), cr: Math.cos(r), sr: Math.sin(r) };
}
/** 舞台の点（またはベクトル）を画面へ。戻り値は [x·w, y·w, w]。one は点なら1、向きなら0 */
function cast3(p: Project, e: Eye, X: number, Y: number, Z: number, one: 0 | 1): [number, number, number] {
  if (one) { X -= e.tx; Y -= e.ty; Z -= e.tz; }
  const x = X * e.cy + Z * e.sy, z0 = -X * e.sy + Z * e.cy, y1 = Y * e.cp - z0 * e.sp, z = Y * e.sp + z0 * e.cp, w = one + z / e.F, y = y1 + e.hz * w, u = e.zoom * (x * e.cr - y * e.sr), v = e.zoom * (x * e.sr + y * e.cr);
  return [u + (p.w / 2) * w, v + (p.h / 2) * w, w];
}
/** 場面の中の点が、画面のどこに・どの倍率で映るか（編集画面と検査でも使う） */
export function project(p: Project, s: Scene, X: number, Y: number, Z: number, tl: number, tAbs: number, env: Env): { x: number; y: number; k: number } {
  const e = eyeAt({ p, layers: s.layers, scene: s, dur: s.dur, tAbs, tl, env }), [x, y, w] = cast3(p, e, X, Y, Z, 1); return { x: x / w, y: y / w, k: e.zoom / w };
}
/** 奥行き z と、見た目どおりに置くための基準の奥行き（キーがある時は、ピント面にいちばん近い値） */
const zOf = (c: Ctx1, l: Layer, t: number, F: number): [number, number] => {
  let z = 0, r = 0, has = false, q: Layer | undefined = l, g = 0; while (q && g++ < 8) { if (q.z !== undefined) { z += val(q.z, keyTime(q, q === l ? t : c.tl - (q.start ?? 0)), 0); r += Array.isArray(q.z) ? q.z.reduce((a, k) => (Math.abs(k.v) < Math.abs(a) ? k.v : a), Infinity) : q.z; has = true; } const id: string | undefined = q.parent; q = id ? c.layers.find((x) => x.id === id) : undefined; }
  const d = l.depth ?? 1; if (has || d === 1) return [z, Number.isFinite(r) ? r : 0]; const f = F * (1 / Math.max(0.05, d) - 1); return [f, f];
};
/** 置き場所。M は平らに描ける時の行列、H は遠近のある時の 3×3（箱の座標 → 画面）。w は遠さ（1=ピント面） */
interface Place { M: DOMMatrix; H?: H3; w: number; k: number }
const mulH = (h: H3, x: number, y: number): [number, number, number] => [h[0] * x + h[1] * y + h[2], h[3] * x + h[4] * y + h[5], h[6] * x + h[7] * y + h[8]];
function place(c: Ctx1, l: Layer, t: number, life: number, m: Mod, box: { w: number; h: number }): Place | null {
  const q = place0(c, l, t, life, m, box), G = c.G; if (!q || !G) return q; const h = q.H, k = Math.hypot(G.a, G.b);
  if (!h) return { ...q, M: G.multiply(q.M) };
  return { ...q, k: q.k * k, H: [G.a * h[0] + G.c * h[3] + G.e * h[6], G.a * h[1] + G.c * h[4] + G.e * h[7], G.a * h[2] + G.c * h[5] + G.e * h[8], G.b * h[0] + G.d * h[3] + G.f * h[6], G.b * h[1] + G.d * h[4] + G.f * h[7], G.b * h[2] + G.d * h[5] + G.f * h[8], h[6], h[7], h[8]] };
}
function place0(c: Ctx1, l: Layer, t: number, life: number, m: Mod, box: { w: number; h: number }): Place | null {
  if (!c.scene || !isStage(c.scene) || l.depth === 0) return { M: worldMatrix(c, l, t, life, m, box), w: 1, k: 1 };
  // x・y・大きさは「カメラが動く前に見える通り」で書いてある。奥の物ほど実際は大きく遠い所にあるとみなす
  const e = eyeAt(c), tk = keyTime(l, t), F0 = focal(c.p, val(c.scene.cam?.lens, 0, 40)), [z, zr] = zOf(c, l, t, F0), w0 = l.lie || l.world ? 1 : Math.max(0.12, 1 + zr / F0), y0 = c.p.h * val(c.scene.cam?.horizon, 0, 0.5), M = new DOMMatrix([w0, 0, 0, w0, (c.p.w / 2) * (1 - w0), y0 * (1 - w0)]).multiply(planeMatrix(c, l, t, life, m, box)), A = M.transformPoint({ x: (l.ax ?? 0.5) * box.w, y: anchorY(l) * box.h });
  // 板の横と縦の向き
  const rx = (val(l.rx, tk, 0) + m.rx) * D, ry = (val(l.ry, tk, 0) + m.ry) * D; let u: number[], v: number[];
  switch (l.lie) { case "floor": u = [1, 0, 0]; v = [0, 0, -1]; break; case "ceil": u = [1, 0, 0]; v = [0, 0, -1]; break; case "left": u = [0, 0, 1]; v = [0, 1, 0]; break; case "right": u = [0, 0, -1]; v = [0, 1, 0]; break; default: u = [Math.cos(ry), 0, -Math.sin(ry)]; v = [Math.sin(rx) * Math.sin(ry), Math.cos(rx), Math.sin(rx) * Math.cos(ry)]; }
  const o = cast3(c.p, e, A.x, A.y, z, 1), U = cast3(c.p, e, u[0]!, u[1]!, u[2]!, 0), V = cast3(c.p, e, v[0]!, v[1]!, v[2]!, 0);
  // 画面 = o + U·(X-Ax) + V·(Y-Ay)、X,Y は M で動かした後の板の上の座標
  const row = (i: 0 | 1 | 2): [number, number, number] => { const a = U[i] * M.a + V[i] * M.b, b = U[i] * M.c + V[i] * M.d; return [a, b, o[i] + U[i] * (M.e - A.x) + V[i] * (M.f - A.y)]; };
  const H = [...row(0), ...row(1), ...row(2)] as H3, ws = [[0, 0], [box.w, 0], [0, box.h], [box.w, box.h]].map(([x, y]) => mulH(H, x!, y!)[2]), lo = Math.min(...ws), hi = Math.max(...ws);
  if (hi < 0.03) return null;
  if (hi - lo < 1e-4 * hi) return { M: new DOMMatrix([H[0] / hi, H[3] / hi, H[1] / hi, H[4] / hi, H[2] / hi, H[5] / hi]), w: hi, k: e.zoom / hi };
  return { M, H, w: o[2], k: (e.zoom * Math.hypot(M.a, M.b)) / Math.max(0.3, lo) };
}

function localMatrix(p: Project, l: Layer, t: number, m: Mod, box: { w: number; h: number }, group = false): DOMMatrix {
  const M = new DOMMatrix();
  t = keyTime(l, t);
  const s = val(l.scale, t, 1) * m.s;
  let X = val(l.x, t, p.w / 2) + m.dx, Y = val(l.y, t, p.h / 2) + m.dy, r = val(l.rot, t, 0) + m.rot;
  if (l.along?.d) { const q = pointAt(polyOf(l.along.d), val(l.along.p, t, 0)); X += q.x; Y += q.y; if (l.along.turn !== false) r += q.a / D; }
  if (m.foot) Y += (1 - m.sy) * box.h * (1 - anchorY(l)) * s; // 足元を軸につぶす
  M.translateSelf(X, Y);
  if (r) M.rotateSelf(r);
  const sk = val(l.skew, t, 0);
  if (sk) M.skewXSelf(sk);
  M.scaleSelf(s * val(l.sx, t, 1) * m.sx, s * val(l.sy, t, 1) * m.sy);
  if (!group) M.translateSelf(-(l.ax ?? 0.5) * box.w, -anchorY(l) * box.h);
  return M;
}
interface Ctx1 { p: Project; layers: Layer[]; scene: Scene | null; dur: number; tAbs: number; tl: number; env: Env;
  /** コマ打ちのレイヤーでも、カメラは滑らかに動かすための時刻 */ tc?: number; free?: boolean;
  /** 場面のつなぎ：置いた後に掛ける行列・薄さ・ここでは描かない物 */ G?: DOMMatrix; al?: number; skip?: Set<string>; /** 仕上げの後に描く物だけを描く */ clean?: boolean }
/** 横の動きの加速度に、減衰する振り子が遅れて応える角度（度） */
function inertia(c: Ctx1, l: Layer, t: number, life: number): number {
  const w = (l.drag!.hz ?? 1.75) * Math.PI * 2, z = w * 0.25, wd = w * 0.968, T = 4 / z, n = 40, dt = T / n, cc: Ctx1 = { ...c, scene: null, free: true }, off = c.tl - t;
  const X = (u: number) => worldMatrix({ ...cc, tl: off + u }, l, u, life, modOf(c.p, l, u, life, c.tAbs, c.env), { w: 0, h: 0 }).e;
  let a = 0, x0 = X(t + dt), x1 = X(t);
  for (let i = 0; i < n; i++) { const x2 = X(t - (i + 1) * dt), s = i * dt; a += ((x0 - 2 * x1 + x2) / (dt * dt)) * Math.exp(-z * s) * (Math.sin(wd * s) / wd) * dt; x0 = x1; x1 = x2; }
  return Math.max(-80, Math.min(80, (-a * (l.drag!.amt ?? 1) * 5.3) / Math.min(c.p.w, c.p.h) / D));
}
/** カメラを掛ける前の、板の上での置き場所（親の動きも含む） */
function planeMatrix(c: Ctx1, l: Layer, t: number, life: number, m: Mod, box: { w: number; h: number }): DOMMatrix {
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
    const pb = localMatrix(c.p, P, pt, pm, pm.foot ? boxOf(c.p, P, pt) : { w: 0, h: 0 }, true);
    M = pb.multiply(new DOMMatrix().translateSelf(-val(P.x, 0, c.p.w / 2), -val(P.y, 0, c.p.h / 2))).multiply(M);
    par = P.parent; T -= P.lag ?? 0;
  }
  return M;
}
function worldMatrix(c: Ctx1, l: Layer, t: number, life: number, m: Mod, box: { w: number; h: number }): DOMMatrix {
  const M = planeMatrix(c, l, t, life, m, box);
  return c.scene ? camMatrix(c.p, c.scene, l.depth ?? 1, c.tc ?? c.tl, c.tAbs, c.env).multiply(M) : M;
}

/** 編集画面の選択枠に使う四隅（プロジェクトの px）。tl はシーン内の時刻 */
export function layerQuad(p: Project, layers: Layer[], scene: Scene | null, l: Layer, tl: number, tAbs: number, env: Env): { pts: [number, number][]; M: DOMMatrix; w: number; h: number } {
  const dur = scene ? scene.dur : duration(p), [s, e] = layerSpan(l, dur), t = tl - s;
  const c: Ctx1 = { p, layers, scene, dur, tAbs, tl, env };
  const b = boxOf(p, l, t), m = mod0();
  const q = place(c, l, t, e - s, m, b), M = q?.M ?? new DOMMatrix();
  const pts = ([[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]] as const).map(([x, y]): [number, number] => { if (q?.H) { const r = mulH(q.H, x, y), w = Math.max(0.05, r[2]); return [r[0] / w, r[1] / w]; } const r = M.transformPoint({ x, y }); return [r.x, r.y]; });
  return { pts, M, w: b.w, h: b.h };
}

interface Mood { /** 板の遠さ（1/w）を画面の座標から出す係数と、霞の始まり・終わり・強さ */ far?: number[]; range?: number[]; a: number; col: [number, number, number, number] }
/** 奥から手前へ。z も depth も書いていない並び（字幕・全体の効果など）は、その場所から動かさない */
function byDepth(c: Ctx1): Layer[] {
  const o: Layer[] = [], F = focal(c.p, 40); let run: Layer[] = []; const end = () => { if (run.length > 1) { const k = new Map(run.map((l) => [l, zOf(c, l, c.tl - (l.start ?? 0), F)[0] + (l.lie === "floor" || l.lie === "ceil" ? boxOf(c.p, l, 0).h * val(l.scale, 0, 1) : 0)])); run = run.map((l, i) => [l, i] as const).sort((a, b) => k.get(b[0])! - k.get(a[0])! || a[1] - b[1]).map((q) => q[0]); } o.push(...run); run = []; };
  for (const l of c.layers) { if (l.type !== "adjust" && (l.z !== undefined || (l.parent && c.layers.find((x) => x.id === l.parent)?.z !== undefined))) run.push(l); else { end(); o.push(l); } } end(); return o;
}

/** 絵の中身（置き場所や濃さは別）が、この時刻で止まっているか */
/** 箱の外へはみ出して描かれる分（左・上・右・下）。くり返し・影・太い線・文字の飾りが切れないように取る */
export function bleed(l: Layer, b: { w: number; h: number }, t: number, cap = 4000): [number, number, number, number] {
  const base = l.type === "text" ? Math.max(b.h, 40) * 0.25 : l.type === "particles" ? Math.max(b.w, b.h) * 0.12 : Math.max(8, Math.min(b.w, b.h) * 0.06), m: [number, number, number, number] = [base, base, base, base], grow = (L: number, T: number, R: number, B: number) => { m[0] = Math.max(m[0], L); m[1] = Math.max(m[1], T); m[2] = Math.max(m[2], R); m[3] = Math.max(m[3], B); };
  let e = 0; if ("stroke" in l && l.stroke) { e = val(l.stroke.w, t, 4) * 0.75; grow(e, e, e, e); }
  if (l.type === "shape" && l.repeat && l.repeat.n > 1) {
    const R = l.repeat, n = Math.min(600, R.n), cx = b.w / 2, cy = b.h / 2; let x0 = 0, y0 = 0, x1 = b.w, y1 = b.h;
    for (let i = 0; i < n; i++) { const lt = t - i * (R.gap ?? 0); if (R.gap && lt < 0) break; const dx = val(R.dx, lt, 0), dy = val(R.dy, lt, 0), rot = (val(R.rot, lt, 0) * Math.PI) / 180, k = val(R.scale, lt, 1) ** i, rad = R.radial, a = rad !== undefined ? (i / n) * Math.PI * 2 + rot : rot * i, ox = rad !== undefined ? Math.sin(a) * rad : R.cols ? (i % R.cols) * dx : i * dx, oy = rad !== undefined ? -Math.cos(a) * rad : R.cols ? Math.floor(i / R.cols) * dy : i * dy, c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)), hw = (cx * c + cy * q) * k + e, hh = (cx * q + cy * c) * k + e; x0 = Math.min(x0, cx + ox - hw); x1 = Math.max(x1, cx + ox + hw); y0 = Math.min(y0, cy + oy - hh); y1 = Math.max(y1, cy + oy + hh); }
    grow(8 - x0, 8 - y0, x1 - b.w + 8, y1 - b.h + 8);
  }
  if ("shadow" in l && l.shadow) { const r = (l.shadow.blur ?? 24) * 1.2, x = l.shadow.x ?? 0, y = l.shadow.y ?? 12, [L, T, R, B] = l.type === "shape" && l.repeat ? m : [e, e, e, e]; grow(L + r - x, T + r - y, R + r + x, B + r + y); }
  if (l.type === "text" && l.extrude) { const d = val(l.extrude.depth, t, 0) * 1.1; grow(d, d, d, d); }
  return m.map((v) => Math.min(cap, v)) as [number, number, number, number];
}
function stillAt(l: Layer, t: number, life: number, m: Mod): boolean {
  if (m.wipe || m.trim < 1 || (l.type !== "text" && l.type !== "shape")) return false; if (l.type === "shape" && l.stroke?.dashSpeed) return false;
  const tk = keyTime(l, t); if (l.type === "text") { if (l.tloop || l.curve?.speed) return false; const n = [...l.text].length, i = l.tin, o = l.tout; if (i && i.type !== "none" && t < (i.delay ?? 0) + (i.dur ?? 0.7) + Math.max(0.04, i.gap ?? 0.04) * n + 0.6) return false; if (o && o.type !== "none" && t > life - (o.delay ?? 0) - (o.dur ?? 0.5) - Math.max(0.04, o.gap ?? 0.04) * n - 0.6) return false; if (l.count && t < (l.count.delay ?? 0) + (l.count.dur ?? 1.2) + 0.1) return false; if (l.box?.grow && t < 2.5) return false; }
  const OUT = new Set(["x", "y", "z", "scale", "sx", "sy", "rot", "rx", "ry", "skew", "opacity", "along", "in", "out", "loop"]);
  const ok = (v: unknown): boolean => !v || typeof v !== "object" ? true : Array.isArray(v) ? v.length && typeof v[0] === "object" && v[0] && "t" in v[0] ? tk >= (v[v.length - 1] as Key).t || tk <= (v[0] as Key).t : v.every(ok) : Object.values(v).every(ok);
  if (l.type === "shape" && l.morph) return false; return Object.entries(l).every(([k, v]) => OUT.has(k) || ok(v));
}

/* ---------- 場面のつなぎで使う、形と色の途中 ---------- */
const colorOf = (l: Layer): Color | null => { const f: Fill | null | undefined = l.type === "shape" ? l.fill ?? l.stroke?.color : l.type === "text" ? l.color ?? "$fg" : l.type === "solid" ? l.colors?.[0] ?? "$a" : null; return !f ? null : typeof f === "string" ? f : f.stops[0]?.[1] ?? null; };
/** 2つの色の間。片方が無い時は、もう片方の色のまま薄くする */
function blendColor(p: Project, a: Color | null, b: Color | null, k: number): string {
  const u = resolve(a ?? b ?? "#000000", p.palette), v = resolve(b ?? a ?? "#000000", p.palette), m = (i: 0 | 1 | 2) => u[i] + (v[i] - u[i]) * k, al = (a ? u[3] : 0) + ((b ? v[3] : 0) - (a ? u[3] : 0)) * k;
  return "#" + [m(0), m(1), m(2)].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("") + "/" + clamp(al).toFixed(3);
}
const pickShape = (l: ShapeLayer): Partial<ShapeLayer> => Object.fromEntries((["shape", "n", "inner", "d", "vb", "seed"] as const).filter((q) => l[q] !== undefined).map((q) => [q, l[q]]));
/** 丸・線・図形が、別の形へ変わる途中。線は細い帯とみなす */
function midShape(p: Project, a: ShapeLayer, b: ShapeLayer, ta: number, tb: number, fa: Frame, fb: Frame, f: Frame, k: number): ShapeLayer {
  const side = (l: ShapeLayer, t: number, q: Frame) => { const s = q.w / Math.max(1, val(l.w, t, 200)), sw = l.stroke ? val(l.stroke.w, t, 0) * s : 0, line = l.shape === "line"; return { line, sw: line ? 0 : sw, h: line ? Math.max(1, sw) : q.h, r: line ? sw / 2 : val(l.r, t, 0) * s, fill: line ? colorOf(l) : l.fill ? colorOf({ ...l, stroke: null } as ShapeLayer) : null, ink: line || !l.stroke ? null : colorOf({ ...l, fill: l.stroke.color } as ShapeLayer), shape: line ? { shape: "rect" as const } : pickShape(l), op: val(l.opacity, t, 1) }; };
  const A = side(a, ta, fa), B = side(b, tb, fb), m = (u: number, v: number) => u + (v - u) * k, h = Math.exp(m(Math.log(A.h), Math.log(B.h))), sa = A.shape.shape, sb = B.shape.shape, plain = sa === sb && (sa === "rect" || sa === "ellipse"), sw = m(A.sw, B.sw);
  return { id: "link", type: "shape", ...A.shape, x: f.x, y: f.y, rot: f.r, w: f.w, h: A.line || B.line ? h : f.h, r: plain ? m(A.r, B.r) : A.r, opacity: clamp(m(A.op, B.op)), fill: A.fill || B.fill ? blendColor(p, A.fill, B.fill, clamp(k)) : null, ...(sw > 0.05 ? { stroke: { color: blendColor(p, A.ink, B.ink, clamp(k)), w: sw } } : {}), ...(plain ? {} : { morph: { to: [{ ...B.shape, shape: sb!, r: B.r }], p: k } }), ...((k < 0.5 ? a : b).fx ? { fx: (k < 0.5 ? a : b).fx } : {}) } as ShapeLayer;
}

/* ---------- 描画本体 ---------- */
export interface RenderOpts { scale?: number; blur?: number; shutter?: number; transparent?: boolean; hide?: string; captions?: boolean }

/** 仕上げの後に重ねる物を、型の側から受け取る口（kit/brand.ts が入れる） */
export const hooks: { marks: (p: Project) => Layer[] } = { marks: () => [] };

export class Renderer {
  readonly g: GL;
  private batch: HTMLCanvasElement; private bx: CanvasRenderingContext2D; private dirty = false;
  private tmp: HTMLCanvasElement; private tx: CanvasRenderingContext2D;
  /** 遠近のある板を描く紙（大きさは板ごとに変わる） */
  private px: CanvasRenderingContext2D;
  private s = 1; W = 0; H = 0;
  private hide?: string;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.g = new GL(canvas);
    const mk = () => { const c = document.createElement("canvas"); return [c, c.getContext("2d", { willReadFrequently: false })!] as const; };
    [this.batch, this.bx] = mk();
    [this.tmp, this.tx] = mk();
    this.px = mk()[1];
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
    const total = duration(p), st = sceneStarts(p), T = onCut(st, Math.min(t, Math.max(0, total - 1e-4)));
    let out: Target | null = null;
    // 場面のつなぎ。残る物は両方の場面から外しておき、最後に1つだけ描く
    const acts = linksAt(p, st, T), wide = acts.find((a) => a.kind === "fill"), skip = new Map<number, Set<string>>(), off = (i: number, ls: Layer[]) => { const s = skip.get(i) ?? new Set<string>(); for (const l of ls) s.add(l.id); skip.set(i, s); };
    const over = new Map<string, { i: number; ls: Layer[]; al: number }>();
    // 前の場面の字や絵は、次の地が見えてくるのに合わせて消す（先に消すと、残る物だけがぽつんと映る）
    const gone = (a: Act): number => { const tr = p.scenes[a.i]!.trans; if (a.kind === "fill" || !tr || tr.type === "cut") return smooth(0, 0.4, a.k); const d = Math.min(tr.dur ?? 0.6, p.scenes[a.i]!.dur + p.scenes[a.i - 1]!.dur); return smooth(0.22, 0.72, ease(tr.ease ?? "inOut", clamp((T - st[a.i]! + d * (tr.lead ?? 0)) / d))); };
    for (const a of acts) {
      off(a.i - 1, a.from); off(a.i, a.to); const x = above(p.scenes[a.i - 1]!, a.from), y = a.kind === "fill" ? [] : above(p.scenes[a.i]!, a.to);
      if (x.length) { off(a.i - 1, x); const o0 = over.get("a" + a.i); if (!o0 || o0.ls.length < x.length) over.set("a" + a.i, { i: a.i - 1, ls: x, al: 1 - gone(a) }); }
      if (y.length) { off(a.i, y); const o0 = over.get("b" + a.i); if (!o0 || o0.ls.length < y.length) over.set("b" + a.i, { i: a.i, ls: y, al: T >= st[a.i]! ? 1 : 0 }); }
    }
    if (wide) out = this.scene(p, wide.i - 1, T - st[wide.i - 1]!, T, env, o, skip.get(wide.i - 1));
    // 転換の途中か
    for (let i = 1; i < p.scenes.length && !out; i++) {
      const tr = p.scenes[i]!.trans;
      if (!tr || tr.type === "cut" || (p.scenes[i]!.link && linksOf(p, i).some((q) => q.kind === "fill"))) continue;
      const d = Math.min(tr.dur ?? 0.6, p.scenes[i]!.dur + p.scenes[i - 1]!.dur), a = st[i]! - d * (tr.lead ?? 0);
      if (T >= a && T < a + d) {
        const k = ease(tr.ease ?? "inOut", (T - a) / d);
        const A = this.scene(p, i - 1, T - st[i - 1]!, T, env, o, skip.get(i - 1)), B = this.scene(p, i, Math.max(0, T - st[i]!), T, env, o, skip.get(i));
        const v = { l: [-1, 0], r: [1, 0], u: [0, 1], d: [0, -1] }[tr.dir ?? (tr.type === "liquid" ? "d" : "l")];
        const cs = tr.colors ?? ["$a", "$b", "$c"];
        const c = (x: string | undefined, dd: string) => gl3(resolve(x ?? dd, p.palette));
        out = this.g.target(this.W, this.H);
        this.g.time = t;
        this.g.draw("tr:" + tr.type, out, { A: A.tex, B: B.tex, p: k, d: v, asp: this.W / this.H, sh: Math.max(0, ["circle", "star", "heart", "diamond", "hex"].indexOf(tr.shape ?? "circle")), c0: c(tr.color, tr.type === "flash" ? "#ffffff" : tr.type === "cube" || tr.type === "flip" ? "#08090b" : "$fg"), c1: c(cs[0], "$a"), c2: c(cs[1], "$b"), c3: c(cs[2], "$c") });
        this.g.free(A, B);
      }
    }
    if (!out) { const i = sceneAt(p, T); out = this.scene(p, i, T - (st[i] ?? 0), T, env, o, skip.get(i)); }
    for (const a of acts) out = this.link(p, a, st, T, env, o, out, skip.get(a.i));
    // つながっている物の上に重なっている字などは、つなぎの間も上に描く
    for (const v of over.values()) { const s = p.scenes[v.i]!, on = new Set(v.ls.map((l) => l.id)), moved = new Set(acts.flatMap((a) => (a.i === v.i ? a.to : a.i - 1 === v.i ? a.from : [])).map((l) => l.id)), L = dress(p, v.i); if (v.al > 0.002) out = this.layers({ p, layers: L, scene: s, dur: s.dur, tAbs: T, tl: held(T - st[v.i]!, s.step), env, al: v.al, skip: new Set(L.filter((l) => !on.has(l.id) || moved.has(l.id)).map((l) => l.id)) }, out); }
    if (p.overlays.length) out = this.layers({ p, layers: p.overlays, scene: null, dur: total, tAbs: T, tl: T, env }, out);
    if (o.captions !== false) {
      const cap = captionLayer(p, T);
      if (cap) out = this.layers({ p, layers: cap, scene: null, dur: total, tAbs: T, tl: T, env }, out);
    }
    this.g.time = t;
    for (const f of p.finish) out = applyFx(this.g, out, f, p.palette, T, this.s);
    return this.marks(p, st, T, total, env, out, skip);
  }

  /** 仕上げの後に、色も形もそのまま描く物（会社のロゴ）。場面の中に置いた物は、切り替わりの間は薄くする */
  private marks(p: Project, st: number[], T: number, total: number, env: Env, out: Target, skip: Map<number, Set<string>>): Target {
    const i = sceneAt(p, T), s = p.scenes[i], u = (j: number): number => { const tr = p.scenes[j]?.trans; if (!j || !tr || tr.type === "cut") return T >= (st[j] ?? 0) ? 1 : 0; const d = Math.min(tr.dur ?? 0.6, p.scenes[j]!.dur + p.scenes[j - 1]!.dur); return clamp((T - st[j]! + d * (tr.lead ?? 0)) / d); };
    if (s?.layers.some((l) => l.clean)) { const al = (i ? smooth(0.6, 1, u(i)) : 1) * (p.scenes[i + 1] ? 1 - smooth(0, 0.4, u(i + 1)) : 1); if (al > 0.002) out = this.layers({ p, layers: dress(p, i), scene: s, dur: s.dur, tAbs: T, tl: T - st[i]!, env, al, clean: true, ...(skip.get(i) ? { skip: skip.get(i)! } : {}) }, out); }
    const M = hooks.marks(p); return M.length ? this.layers({ p, layers: M, scene: null, dur: total, tAbs: T, tl: T, env, clean: true }, out) : out;
  }

  /** 残る物を、2つの場面の間の置き場所・形・色で描く */
  private link(p: Project, a: Act, st: number[], T: number, env: Env, o: RenderOpts, out: Target, skip?: Set<string>): Target {
    const g = this.g, sa = p.scenes[a.i - 1]!, sb = p.scenes[a.i]!, cut = T >= st[a.i]!, ctx = (s: Scene, i: number, tl: number): Ctx1 => ({ p, layers: dress(p, i), scene: s, dur: s.dur, tAbs: T, tl: held(tl, s.step), env });
    const ca = ctx(sa, a.i - 1, T - st[a.i - 1]!), cb = ctx(sb, a.i, Math.max(0, T - st[a.i]!)), find = (c: Ctx1, ls: Layer[]) => ls.map((l) => c.layers.find((q) => q.id === l.id)!).filter((l) => l.id !== this.hide);
    const A = find(ca, a.from), B = find(cb, a.to), la = lead(A), lb = lead(B); if (!la || (a.kind !== "fill" && !lb)) return out;
    const fr = (c: Ctx1, l: Layer): Frame => frameOf(layerQuad(p, c.layers, c.scene, l, c.tl, T, env).pts), fa = fr(ca, la), k = a.k, n = a.n;
    const map = (u: Frame, v: Frame, s: number): DOMMatrix => new DOMMatrix().translateSelf(v.x, v.y).rotateSelf(v.r - u.r).scaleSelf(s).translateSelf(-u.x, -u.y), size = (f: Frame) => Math.sqrt(f.w * f.h);
    const group = (c: Ctx1, ls: Layer[], G: DOMMatrix, al: number) => {
      if (al <= 0.002) return; const all = ls.filter((l) => !l.hidden), s = new Set(all), L = isStage(c.scene) ? byDepth(c).filter((l) => s.has(l)) : all;
      for (const l of L) { const [b, e] = layerSpan(l, c.dur), t = held(c.tl - b, l.stop?.fps); if (t >= 0) out = this.one({ ...c, G, al }, l, t, e - b, out); }
    };
    const below = (ls: Layer[], l: Layer) => ls.slice(0, ls.indexOf(l)), upper = (ls: Layer[], l: Layer) => ls.slice(ls.indexOf(l) + 1);
    const solo = (l: Layer, to: Target): Target => this.one({ p, layers: [l], scene: null, dur: 1, tAbs: T, tl: 0, env }, l, 0, 1, to);
    if (a.kind === "fill") {
      // 形が丸くなりながら画面を覆い、色が次の地へ変わり、中から次の場面が見えてくる
      const D = Math.hypot(p.w, p.h) * 1.06, sh = la.type === "shape" && la.shape !== "line" ? la : null, f0: Frame = sh ? fa : { ...fa, w: Math.min(fa.w, fa.h) * 0.4, h: Math.min(fa.w, fa.h) * 0.4 }, f = between(f0, { x: p.w / 2, y: p.h / 2, w: D, h: D, r: fa.r }, k, n.arc ?? 0, n.spin), bg = typeof sb.bg === "string" ? sb.bg : sb.bg?.stops[0]?.[1] ?? "$bg", c0 = colorOf(la) ?? bg;
      const s: ShapeLayer = { id: "link", type: "shape", shape: "ellipse", x: f.x, y: f.y, w: f.w, h: f.h, rot: f.r, fill: blendColor(p, c0, bg, smooth(0.25, 0.85, k)), ...(sh ? { ...pickShape(sh), r: val(sh.r, ca.tl, 0) * (f.w / Math.max(1, val(sh.w, ca.tl, 200))), morph: { to: ["ellipse"], p: smooth(0.05, 0.75, k) } } : {}) };
      const G = map(fa, f, size(f) / size(f0)), away = 1 - smooth(0.1, 0.5, k); group(ca, below(A, la), G, away);
      if (sh) { if (k < 0.25) group(ca, [la], G, 1); out = solo({ ...s, opacity: smooth(0, 0.25, k) }, out); } else { group(ca, [la], G, 1 - smooth(0, 0.35, k)); out = solo({ ...s, opacity: smooth(0, 0.15, k) }, out); }
      group(ca, upper(A, la), G, away);
      const al = smooth(0.4, 0.95, k); if (al > 0) { this.flush(out); let m = g.target(this.W, this.H); m = solo({ ...s, fill: "#ffffff", opacity: 1 }, m); this.flush(m); const b = this.scene(p, a.i, Math.max(0, T - st[a.i]!), T, env, o, skip), r = g.target(this.W, this.H); g.draw("fx:mask", r, { A: b.tex, B: m.tex, inv: 0 }); g.draw("fx:copy", out, { A: r.tex, al }, "over"); g.free(b, r, m); }
      this.flush(out); return out;
    }
    const fb = fr(cb, lb!), f0 = between(fa, fb, k, n.arc, n.spin), f = la.type === "text" || n.spin || a.kind === "morph" ? f0 : { ...f0, r: f0.r + 8 * Math.sin(Math.PI * clamp(k)) * clamp((fb.x - fa.x) / (p.w * 0.3), -1, 1) }, Ga = map(fa, f, size(f) / size(fa)), Gb = map(fb, f, size(f) / size(fb));
    if (a.kind === "morph" && la.type === "shape" && lb!.type === "shape") {
      const q = midShape(p, la, lb as ShapeLayer, ca.tl - (la.start ?? 0), cb.tl, fa, fb, f, k), x = 1 - smooth(0.15, 0.55, k), y = smooth(0.5, 0.9, k);
      group(ca, below(A, la), Ga, x); group(cb, below(B, lb), Gb, y); out = solo(q, out); group(ca, upper(A, la), Ga, x); group(cb, upper(B, lb), Gb, y);
    } else if (same(A, B)) { if (cut) group(cb, B, Gb, 1); else group(ca, A, Ga, 1); }
    else { group(ca, A, Ga, 1 - smooth(0.55, 0.8, k)); group(cb, B, Gb, smooth(0.3, 0.62, k)); }
    this.flush(out); return out;
  }

  private scene(p: Project, i: number, tl: number, tAbs: number, env: Env, o: RenderOpts, skip?: Set<string>): Target {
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
    out = this.layers({ p, layers: dress(p, i), scene: sc, dur: sc.dur, tAbs, tl, env, ...(skip ? { skip } : {}) }, out);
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
    for (const l of isStage(c.scene) ? byDepth(c) : c.layers) {
      if (l.hidden || l.id === this.hide || mattes.has(l.id) || c.skip?.has(l.id) || !!l.clean !== !!c.clean) continue;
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
    const { p, env, tAbs } = c, g = this.g, tk = keyTime(l, t), W = this.W, H = this.H;
    const m = modOf(p, l, t, life, tAbs, env);
    let alpha = clamp(val(l.opacity, tk, 1) * m.a) * (c.al ?? 1);
    const sc = c.scene, cam = sc?.cam, dep = l.depth ?? 1, tc = c.tc ?? c.tl;
    if (alpha <= 0.001) return out;
    const fx = (l.fx ?? []).filter((f) => f.on !== false);
    if (l.type === "adjust") {
      this.flush(out);
      g.time = tAbs;
      let q = g.target(W, H);
      g.draw("fx:copy", q, { A: out.tex, al: 1 });
      for (const f of fx) q = applyFx(g, q, f, p.palette, t, this.s);
      const r = g.target(W, H);
      g.draw("fx:copy", r, { A: out.tex, al: 1 - alpha });
      g.draw("fx:copy", r, { A: q.tex, al: alpha }, "add");
      g.free(out, q);
      return r;
    }
    const stage = isStage(sc) && dep !== 0, box = boxOf(p, l, t), pl = place(c, l, t, life, m, box); if (!pl) return out;
    // カメラのすぐ前を通り過ぎる物は、ぶつかる前に薄くする
    if (stage && !l.lie) { const q = pl.w * Math.max(1e-3, val(cam?.focus, tc, 1)); if (q < 0.34) { alpha *= clamp((q - 0.1) / 0.24); if (alpha <= 0.001) return out; } }
    if (cam?.dof !== undefined && dep !== 0 && !l.lie) {
      const f = val(cam.focus, tc, 1), k = Math.max(0, val(cam.dof, tc, 0)) * Math.min(p.w, p.h) * 0.02;
      m.blur += (stage ? Math.min(2.2, Math.abs(1 / Math.max(0.2, pl.w) - f)) * 1.3 : Math.abs(dep - f)) * k * (l.dof ?? 1);
    }
    const rx = stage ? 0 : val(l.rx, tk, 0) + m.rx, ry = stage ? 0 : val(l.ry, tk, 0) + m.ry;
    const blend = l.blend ?? "normal", mood = dep === 0 ? null : this.mood(c, l, pl), live = l.type === "image" && !!l.relief;
    for (const q of l.cast ? (Array.isArray(l.cast) ? l.cast : [l.cast]) : []) this.shade(c, l, t, life, m, q, pl, box, alpha, out);
    const needGPU = fx.length > 0 || l.type === "gen" || !!pl.H || Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05 || !!l.matte || blend !== "normal" || m.blur > 0.4 || live;
    if (stage && !live && !fx.length && !l.matte && (blend === "normal" || blend === "add") && l.type !== "gen" && (l.type === "image" || pl.H || m.blur > 0.4 || mood) && !(l.type === "text" && !pl.H && m.blur <= 0.4 && !(mood && (mood.a > 0.004)))) { this.sprite(c, l, t, life, m, pl, box, alpha, mood, out, blend === "add"); return out; }
    if (!needGPU) {
      if (mood && mood.a > 0.004) {
        // 霞だけなら、別の紙に描いて色を重ね、そのまま写す
        const x = this.tx, g0 = l.type === "text" ? box.h * 0.3 : 60, [mL, mT, mR, mB] = bleed(l, box, t, p.w).map((v) => Math.max(g0, v)) as [number, number, number, number], qs = [[-mL, -mT], [box.w + mR, -mT], [-mL, box.h + mB], [box.w + mR, box.h + mB]].map(([a, b]) => pl.M.transformPoint({ x: a!, y: b! })), X0 = Math.max(0, Math.floor(Math.min(...qs.map((v) => v.x)) * this.s)), Y0 = Math.max(0, Math.floor(Math.min(...qs.map((v) => v.y)) * this.s)), X1 = Math.min(W, Math.ceil(Math.max(...qs.map((v) => v.x)) * this.s)), Y1 = Math.min(H, Math.ceil(Math.max(...qs.map((v) => v.y)) * this.s)), w = X1 - X0, h = Y1 - Y0; if (w <= 0 || h <= 0) return out;
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(X0, Y0, w, h); x.save(); x.beginPath(); x.rect(X0, Y0, w, h); x.clip(); this.paint(x, c, l, t, life, m, pl.M); x.restore();
        x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-atop"; x.globalAlpha = mood.a; x.fillStyle = css(mood.col); x.fillRect(X0, Y0, w, h); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
        this.bx.setTransform(1, 0, 0, 1, 0, 0); this.bx.globalAlpha = alpha; this.bx.drawImage(this.tmp, X0, Y0, w, h, X0, Y0, w, h); this.bx.globalAlpha = 1;
      } else { this.bx.save(); this.bx.globalAlpha = alpha; this.paint(this.bx, c, l, t, life, m, pl.M); this.bx.restore(); }
      this.dirty = true;
      return out;
    }
    this.flush(out);
    g.time = tAbs;
    let q = this.raster(c, l, t, life, m, fx, "layer");
    if (Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05) {
      const ce = pl.M.transformPoint({ x: (l.ax ?? 0.5) * box.w, y: anchorY(l) * box.h });
      const r = g.target(W, H);
      g.draw("quad:copy", r, { A: q.tex, al: 1, M: this.tilt(ce.x * this.s, ce.y * this.s, rx * D, ry * D) }, "none", true);
      g.free(q); q = r;
    }
    if (m.blur > 0.4) { const b = gaussian(g, q.tex, W, H, m.blur * this.s); const r = g.target(W, H); g.draw("fx:copy", r, { A: b.tex, al: 1 }); g.free(q, b); q = r; }
    for (const f of fx) if (f.type !== "echo") q = applyFx(g, q, f, p.palette, t, this.s);
    if (mood && (mood.a > 0.004 || mood.far)) q = this.tinge(q, mood);
    if (l.matte) {
      const ml = c.layers.find((x) => x.id === l.matte);
      if (ml) {
        const [ma, mb] = layerSpan(ml, c.dur), mt = c.tl - ma;
        const mm = modOf(p, ml, mt, mb - ma, tAbs, env);
        const k = c.tl >= ma ? this.raster(c, ml, mt, mb - ma, mm, [], "matte") : g.target(W, H);
        const r = g.target(W, H);
        g.draw("fx:mask", r, { A: q.tex, B: k.tex, inv: l.matteInvert ? 1 : 0 });
        g.free(q, k); q = r;
      }
    }
    if (blend === "normal" || blend === "add") { g.draw("fx:copy", out, { A: q.tex, al: alpha }, blend === "add" ? "add" : "over"); g.free(q); return out; }
    const r = g.target(W, H);
    g.draw("fx:blend", r, { A: out.tex, B: q.tex, al: alpha, mode: { int: BLEND[blend] } });
    g.free(out, q);
    return r;
  }

  private keep = new WeakMap<Layer, { key: string; at: object }>();
  /** 板を1枚の絵にして、ぼけ・霞ごと1回で貼る。中身が動かない間は GPU の絵を使い回す */
  private sprite(c: Ctx1, l: Layer, t: number, life: number, m: Mod, pl: Place, b: { w: number; h: number }, alpha: number, mood: Mood | null, out: Target, add: boolean): void {
    const g = this.g, { p } = c, M = pl.M, H: H3 = pl.H ?? [M.a, M.c, M.e, M.b, M.d, M.f, 0, 0, 1], k0 = Math.max(0.02, pl.H ? pl.k : Math.hypot(M.a, M.b)) * this.s; let x = 0, y = 0, w = b.w, h = b.h, q: { tex: WebGLTexture; w: number; h: number } | null = null;
    if (l.type === "solid") {
      const mg = 4, W0 = Math.max(2, Math.ceil(Math.min(3000, (w + mg * 2) * Math.min(k0, 3)))), kk = W0 / (w + mg * 2), HH = Math.max(2, Math.ceil((h + mg * 2) * kk)); if (HH > 4096 || W0 * HH > 5e6) { const r = this.raster(c, l, t, life, m, [], "layer"); if (m.blur > 0.4) { const z = gaussian(g, r.tex, this.W, this.H, m.blur * this.s); g.draw("fx:copy", r, { A: z.tex, al: 1 }); g.free(z); } const f = mood ? this.tinge(r, mood) : r; g.draw("fx:copy", out, { A: f.tex, al: alpha }, add ? "add" : "over"); g.free(f); return; }
      const cx = this.sheet(W0, HH); cx.save(); this.paint(cx, c, l, t, life, m, new DOMMatrix([kk / this.s, 0, 0, kk / this.s, (mg * kk) / this.s, (mg * kk) / this.s])); cx.restore(); x = y = -mg; w = W0 / kk; h = HH / kk; q = { tex: g.upload("plane", this.px.canvas as HTMLCanvasElement, true), w: W0, h: HH };
    } else {
      const still = stillAt(l, t, life, m), [mL, mT, mR, mB] = bleed(l, b, t, p.w), st = 1.35, ks = still ? st ** Math.ceil(Math.log(k0 * 1.04) / Math.log(st)) : k0; w += mL + mR; h += mT + mB; const k = Math.min(ks, 4096 / w, 4096 / h, Math.sqrt(7e6 / (w * h))), W0 = Math.max(2, Math.ceil(w * k)), HH = Math.max(2, Math.ceil(h * k)), key = `${W0}x${HH}|${this.pid(p)}`;
      const draw = (): HTMLCanvasElement => { const cx = this.sheet(W0, HH); cx.save(); this.paint(cx, c, l, t, life, m, new DOMMatrix([k / this.s, 0, 0, k / this.s, (mL * k) / this.s, (mT * k) / this.s])); cx.restore(); return this.px.canvas as HTMLCanvasElement; };
      if (still) { let e = this.keep.get(l); const nu = !e || e.key !== key; if (nu) this.keep.set(l, (e = { key, at: e?.at ?? {} })); q = g.keep(e!.at, draw, nu); } else q = { tex: g.upload("plane", draw(), true), w: W0, h: HH };
      x = -mL; y = -mT; w = W0 / k; h = HH / k;
    }
    if (!q) return; this.flush(out); g.time = c.tAbs;
    g.draw("quad:sprite", out, { A: q.tex, al: alpha, bl: m.blur > 0.4 ? (m.blur * this.s * 1.7 * q.w) / Math.max(1, w * k0) : 0, ts: [q.w, q.h], M: this.quad(H, p, x, y, w, h), col: mood ? gl3(mood.col) : [0, 0, 0], amt: mood?.a ?? 0, iw: mood?.far ? [mood.far[0]! / this.s, mood.far[1]! / this.s, mood.far[2]!] : [0, 0, 0], rg: mood?.range ?? [0, 0, 0] }, add ? "add" : "over", true);
  }
  private sheet(W: number, H: number): CanvasRenderingContext2D { const x = this.px, C = x.canvas; if (C.width !== W || C.height !== H) { C.width = W; C.height = H; } x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); return x; }
  private pids = new WeakMap<object, number>(); private pn = 0;
  /** 配色と書体が同じ間だけ、作った絵を使い回すための番号 */
  private pid(p: Project): string { const f = (o: object) => { let n = this.pids.get(o); if (!n) this.pids.set(o, (n = ++this.pn)); return n; }; return `${f(p.palette)}.${f(p.fonts)}.${fontState.epoch}`; }

  /** この層が受ける霞の濃さ */
  private mood(c: Ctx1, l: Layer, pl: Place): Mood | null {
    const s = c.scene, k = l.haze ?? 1, H = pl.H; if (!s || k <= 0 || !s.air) return null;
    const t = c.tc ?? c.tl, w = isStage(s) ? pl.w : 1 / Math.max(0.05, l.depth ?? 1), A = s.air, f = A?.from ?? 1, q = clamp((w - f) / Math.max(0.05, (A?.to ?? 4) - f));
    const D3 = H ? H[0] * (H[4] * H[8] - H[5] * H[7]) - H[1] * (H[3] * H[8] - H[5] * H[6]) + H[2] * (H[3] * H[7] - H[4] * H[6]) : 0;
    return { ...(A && H && Math.abs(D3) > 1e-12 ? { far: [(H[3] * H[7] - H[4] * H[6]) / D3, (H[1] * H[6] - H[0] * H[7]) / D3, (H[0] * H[4] - H[1] * H[3]) / D3], range: [f, A.to ?? 4, val(A.amt, t, 0.8) * k] } : {}), a: A ? clamp(val(A.amt, t, 0.8) * (1 - (1 - q) ** 1.8) * k) : 0, col: resolve(A?.color ?? "$bg", c.p.palette) };
  }
  private tinge(q: Target, m: Mood): Target {
    const g = this.g, r = g.target(this.W, this.H);
    g.draw("fx:mood", r, { A: q.tex, col: gl3(m.col), amt: m.a, iw: m.far ? [m.far[0]! / this.s, m.far[1]! / this.s, m.far[2]!] : [0, 0, 0], rg: m.range ?? [0, 0, 0] });
    g.free(q); return r;
  }
  /** 床に落ちる影・映り込み・足もとの丸い影 */
  private shade(c: Ctx1, l: Layer, t: number, life: number, m: Mod, q: CastFx, pl: Place, b: { w: number; h: number }, alpha: number, out: Target): void {
    if (l.type === "gen" || l.type === "adjust" || l.lie) return; const { p } = c, g = this.g, x = this.tx, W = this.W, H = this.H, s = this.s; let M = pl.M;
    // 斜めの板は、足もとの所でまっすぐな板とみなす
    if (pl.H) { const ax = (l.ax ?? 0.5) * b.w, ay = b.h, q0 = mulH(pl.H, ax, ay), qx = mulH(pl.H, ax + 1, ay), qy = mulH(pl.H, ax, ay - 1), f = (v: number[]): [number, number] => [v[0]! / Math.max(0.05, v[2]!), v[1]! / Math.max(0.05, v[2]!)], [ox, oy] = f(q0), [xx, xy] = f(qx), [yx, yy] = f(qy), a = xx - ox, bb = xy - oy, cc = ox - yx, d = oy - yy; M = new DOMMatrix([a, bb, cc, d, ox - a * ax - cc * ay, oy - bb * ax - d * ay]); }
    const k = Math.hypot(M.a, M.b), ce = M.transformPoint({ x: (l.ax ?? 0.5) * b.w, y: b.h }), fx = ce.x, fy = ce.y + (q.y ?? 0) * k, a = (q.alpha ?? (q.type === "reflect" ? 0.35 : 0.42)) * alpha, col = resolve(q.color ?? "#05060c", p.palette);
    if (q.type === "contact") {
      const w = b.w * 0.5 * k * (q.len ?? 1) * s, B = this.bx; B.save(); B.setTransform(1, 0, 0, 0.2, 0, 0); const G = B.createRadialGradient(fx * s, (fy * s) / 0.2, 0, fx * s, (fy * s) / 0.2, w); for (const [o, v] of [[0, 1], [0.45, 0.62], [1, 0]] as const) G.addColorStop(o, css([col[0], col[1], col[2], a * v])); B.fillStyle = G; B.fillRect(fx * s - w, (fy * s) / 0.2 - w, w * 2, w * 2); B.restore(); this.dirty = true; return;
    }
    const L = q.type === "reflect" ? q.len ?? 1 : q.len ?? 0.4, sk = q.skew ?? 0; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.save();
    // 足もとの線を軸に、上下を返して縮め、横へ流す
    this.paint(x, c, l, t, life, m, new DOMMatrix([1, 0, -sk * Math.sign(L || 1), -L, sk * Math.sign(L || 1) * fy, fy + L * fy]).multiply(M)); x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0); if (q.type === "shadow") { x.globalCompositeOperation = "source-in"; x.fillStyle = css([col[0], col[1], col[2], 1]); x.fillRect(0, 0, W, H); }
    // 足もとから離れるほど薄く
    const top = b.h * k * Math.abs(L), G = x.createLinearGradient(0, fy * s, 0, (fy + Math.sign(L || 1) * top) * s); G.addColorStop(0, "rgba(0,0,0,1)"); G.addColorStop(1, q.type === "reflect" ? "rgba(0,0,0,0)" : "rgba(0,0,0,0.25)"); x.globalCompositeOperation = "destination-in"; x.fillStyle = G; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "source-over";
    this.flush(out); const r = (q.blur ?? (q.type === "reflect" ? 3 : 7)) * s, T = g.upload("cast", this.tmp); if (r > 0.4) { const B = gaussian(g, T, W, H, r); g.draw("fx:copy", out, { A: B.tex, al: a }, "over"); g.free(B); } else g.draw("fx:copy", out, { A: T, al: a }, "over");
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
      const cc = i ? { ...c, tl: c.tl - (t - te) } : c, b = boxOf(c.p, l, te), pl = place(cc, l, te, life, mm, b); if (!pl) continue;
      if (l.type === "gen") this.gen(cc, l, te, mm, q, al, pl);
      else if (l.type === "image" && l.relief && this.photo(cc, l, l.relief, te, mm, q, al, pl, b)) continue;
      else if (pl.H) this.plane(cc, l, te, life, mm, q, al, pl, b);
      else {
        const x = this.tx;
        x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.W, this.H);
        x.save();
        this.paint(x, cc, l, te, life, mm, pl.M);
        x.restore();
        g.draw("fx:copy", q, { A: g.upload(slot, this.tmp), al }, "over");
      }
    }
    return q;
  }
  private maps = new WeakMap<object, { d: HTMLCanvasElement; n: HTMLCanvasElement; kd: object; kn: object }>(); private pics = new WeakMap<object, object>();
  /** 奥行きの絵から、面の向きの絵を作っておく（最初の1回だけ） */
  private facing(im: CanvasImageSource & object, w: number, h: number): { d: HTMLCanvasElement; n: HTMLCanvasElement; kd: object; kn: object } {
    let e = this.maps.get(im); if (e) return e; const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, d = mk(), n = mk(), x = d.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, w, h);
    const S = x.getImageData(0, 0, w, h).data; let a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = S[i * 4]! / 255;
    const at = (v: number, m: number) => (v < 0 ? 0 : v >= m ? m - 1 : v); for (let r = 0; r < 3; r++) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let k = -2; k <= 2; k++) s += a[j * w + at(i + k, w)]!; b[j * w + i] = s / 5; } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let k = -2; k <= 2; k++) s += b[at(j + k, h) * w + i]!; a[j * w + i] = s / 5; } }
    const y = n.getContext("2d")!, I = y.createImageData(w, h), O = I.data, K = 0.5 * w * 0.35; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = -(a[j * w + at(i + 1, w)]! - a[j * w + at(i - 1, w)]!) * K, Y = (a[at(j + 1, h) * w + i]! - a[at(j - 1, h) * w + i]!) * K, L = Math.hypot(X, Y, 1), o = (j * w + i) * 4; O[o] = ((X / L) * 0.5 + 0.5) * 255; O[o + 1] = ((Y / L) * 0.5 + 0.5) * 255; O[o + 2] = S[o + 2]!; O[o + 3] = 255; }
    y.putImageData(I, 0, 0); e = { d, n, kd: {}, kn: {} }; this.maps.set(im, e); return e;
  }
  /** 奥行きの絵を持つ写真。写真の画素から画面へ、1回だけの縮小で写す。素材がまだ無い時は false */
  private photo(c: Ctx1, l: Extract<Layer, { type: "image" }>, r: Relief, t: number, m: Mod, q: Target, al: number, pl: Place, b: { w: number; h: number }): boolean {
    const { p, env } = c, g = this.g, im = l.src ? env.image(l.src, l.id) : null, dm = env.image(r.map, l.id), z = l.src ? env.imageSize(l.src) : null, y = env.imageSize(r.map); if (!im || !dm || !z || !y) return false;
    const kk = Math.min(1, 4096 / Math.max(z.w, z.h)), W = Math.round(z.w * kk), H = Math.round(z.h * kk), dk = Math.min(1, 1400 / Math.max(y.w, y.h)); let key = this.pics.get(im as object); if (!key) this.pics.set(im as object, (key = {}));
    const A = g.keep(key, () => { const x = this.sheet(W, H); x.imageSmoothingQuality = "high"; x.drawImage(im as CanvasImageSource, 0, 0, W, H); return this.px.canvas as HTMLCanvasElement; })!, F = this.facing(dm as CanvasImageSource & object, Math.max(2, Math.round(y.w * dk)), Math.max(2, Math.round(y.h * dk))), Dm = g.keep(F.kd, () => F.d)!, Nm = g.keep(F.kn, () => F.n)!;
    const v = (n: Num | undefined, d: number): number => val(n, t, d), L = (r.lights ?? []).slice(0, 3), a = [0, 1, 2].map((i) => { const o = L[i]; return o ? [v(o.x, 0.2), v(o.y, 0.2), v(o.z, 0.6), Math.max(0, v(o.amt, 1))] : [0, 0, 1, 0]; }), k = [0, 1, 2].map((i) => { const o = L[i]; return [...gl3(resolve(o?.color ?? "#ffd9a0", p.palette)), o ? v(o.gloss, 0.6) : 0]; }), sz = [0, 1, 2].map((i) => Math.max(0.02, v(L[i]?.size, 0.8)));
    const s = r.stir, an = v(s?.angle, 90) * D, amt = v(s?.amt, 0), M = pl.M, X = this.quad(pl.H ?? [M.a, M.c, M.e, M.b, M.d, M.f, 0, 0, 1], p, 0, 0, b.w, b.h), out = l.clip || m.wipe ? g.target(this.W, this.H) : q;
    g.draw("quad:photo", out, { A: A.tex, D: Dm.tex, N: Nm.tex, al, ts: [z.w, z.h], sh: [v(r.x, 0) / z.w, -v(r.y, 0) / z.h], d0: v(r.d0, 0.5), amb: v(r.amb, 1), bump: r.bump ?? 0.5, foc: v(r.focus, 0.5), blr: v(r.blur, 0), mode: { int: s && amt ? { flow: 1, sway: 2, ripple: 3 }[s.type] : 0 }, fl: [(Math.cos(an) * amt) / z.w, (-Math.sin(an) * amt) / z.h], sp: s?.speed ?? 1, sz: s?.size ?? 10, a0: a[0]!, b0: k[0]!, a1: a[1]!, b1: k[1]!, a2: a[2]!, b2: k[2]!, ls: [l.fit === "cover" ? -sz[0]! : sz[0]!, sz[1]!, sz[2]!], M: X }, "over", true);
    if (out !== q) {
      const x = this.tx; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.W, this.H); x.save(); x.scale(this.s, this.s); x.transform(M.a, M.b, M.c, M.d, M.e, M.f); this.clipTo(x, l, t, m, b); x.fillStyle = "#fff"; x.fillRect(-1, -1, b.w + 2, b.h + 2); x.restore();
      const o = g.target(this.W, this.H); g.draw("fx:mask", o, { A: out.tex, B: g.upload("genmask", this.tmp), inv: 0 }); g.draw("fx:copy", q, { A: o.tex, al: 1 }, "over"); g.free(out, o);
    }
    return true;
  }
  /** 遠近のついた板。箱の大きさの紙に描いてから、四角形として貼る */
  private plane(c: Ctx1, l: Layer, t: number, life: number, m: Mod, q: Target, al: number, pl: Place, b: { w: number; h: number }): void {
    const [mL, mT, mR, mB] = bleed(l, b, t, c.p.w), w = b.w + mL + mR, h = b.h + mT + mB, k = Math.min(pl.k * this.s, 4096 / w, 4096 / h, Math.sqrt(7e6 / (w * h))), W = Math.max(2, Math.ceil(w * k)), H = Math.max(2, Math.ceil(h * k)), C = this.px.canvas, x = this.px;
    if (C.width !== W || C.height !== H) { C.width = W; C.height = H; } x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.save(); this.paint(x, c, l, t, life, m, new DOMMatrix([k / this.s, 0, 0, k / this.s, (mL * k) / this.s, (mT * k) / this.s])); x.restore();
    this.g.draw("quad:copy", q, { A: this.g.upload("plane", C as HTMLCanvasElement, true), al, M: this.quad(pl.H!, c.p, -mL, -mT, W / k, H / k) }, "over", true);
  }
  /** 0〜1 の四角 → 箱の中の範囲 → 画面、の 4×4 行列 */
  private quad(H: H3, p: Project, x: number, y: number, w: number, h: number): number[] {
    const f = (u: number, v: number, o: number) => { const X = H[0] * u + H[1] * v + H[2] * o, Y = H[3] * u + H[4] * v + H[5] * o, Z = H[6] * u + H[7] * v + H[8] * o; return [(2 * X) / p.w - Z, Z - (2 * Y) / p.h, 0, Z]; };
    return [...f(w, 0, 0), ...f(0, h, 0), 0, 0, 1, 0, ...f(x, y, 1)];
  }

  private gen(c: Ctx1, l: Extract<Layer, { type: "gen" }>, t: number, m: Mod, q: Target, al: number, pl: Place): void {
    const { p } = c, g = this.g, b = boxOf(p, l, t), M = pl.M, s = this.s;
    const k = pl.H ? Math.min(2, Math.max(0.2, pl.k)) : Math.min(1.5, Math.max(0.1, Math.hypot(M.a, M.b)));
    const lo = l.gen === "steam" ? 0.5 : 1, w = Math.min(4096, b.w * s * k * lo), h = Math.min(4096, b.h * s * k * lo); // 湯気はやわらかいので半分の細かさで足りる
    const f = g.target(w, h);
    const cs = l.colors?.length ? l.colors : ["$bg", "$a", "$b", "$c"];
    const col = (i: number) => gl3(resolve(cs[i % cs.length], p.palette));
    const save = g.time, sd = g.seed;
    g.time = t * (l.speed ?? 1); g.seed = l.seed ?? 1;
    g.draw("gen:" + l.gen, f, { c0: col(0), c1: col(1), c2: col(2), c3: col(3), size: [b.w, b.h], p1: val(l.p1, t, 0), p2: val(l.p2, t, 0), p3: val(l.p3, t, 0), zoom: l.scale0 ?? 1, ang: val(l.angle, t, l.gen === "linear" || l.gen === "print" ? 90 : 0) * D, rad: val(l.r, t, 0) });
    g.time = save; g.seed = sd;
    // クリップ・拭き取りがある時は 2D の型で抜く
    const X = new DOMMatrix([2 / p.w, 0, 0, -2 / p.h, -1, 1]).multiply(M).multiply(new DOMMatrix().scaleSelf(b.w, b.h));
    const mat = pl.H ? this.quad(pl.H, p, 0, 0, b.w, b.h) : [X.a, X.b, 0, 0, X.c, X.d, 0, 0, 0, 0, 1, 0, X.e, X.f, 0, 1];
    if (pl.H) { g.mip(f.tex, true); g.draw("quad:copy", q, { A: f.tex, al, M: mat }, "over", true); g.mip(f.tex, false); g.free(f); return; }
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

  private paint(x: CanvasRenderingContext2D, c: Ctx1, l: Layer, t: number, life: number, m: Mod, M: DOMMatrix): void {
    const { p, env, tAbs } = c, b = boxOf(p, l, t);
    x.setTransform(this.s, 0, 0, this.s, 0, 0);
    x.transform(M.a, M.b, M.c, M.d, M.e, M.f);
    this.clipTo(x, l, t, m, b);
    const tk = keyTime(l, t);
    switch (l.type) {
      case "text": drawText(x, l, p.palette, p.fonts, t, life, strSeed(l.id) % 9973); break;
      case "shape": drawShape(x, m.trim < 1 ? { ...l, trim: { ...l.trim, to: m.trim * val(l.trim?.to, tk, 1) } } : l, p.palette, tk); break;
      case "image": drawImageLayer(x, l, p.palette, p.fonts, env, t, life); break;
      case "particles": drawParticles(x, l, p.palette, t, p.w, p.h); break;
      case "swarm": drawSwarm(x, l, p, t, life, env, tAbs); break;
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
