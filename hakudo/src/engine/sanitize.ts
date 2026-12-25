import { EASE_NAMES } from "./ease";
import { FX_DEFS } from "./fx";
import { readBrand } from "./brand";
import { FONTS } from "./fonts";
import { GEN, TR } from "./glsl";

import { MORE_CHARTS } from "./charts";
import { uid } from "./rng";
import type { BuiltAt, DrawPlan, Ease, Fx, Key, Layer, Link, Move, Narr, Num, Palette, Project, Scene, TextAnim, Transition, Music } from "./types";

/**
 * 読み込んだ JSON を必ず描ける形に直す。AI が書いた物や手で直した物は、
 * 値の抜け・型違い・綴り違いがよくあるので、捨てずに直せる所は直し、直した内容を notes に残す。
 */
export const SHAPES = ["rect", "ellipse", "polygon", "star", "burst", "line", "arrow", "ring", "arc", "path", "check", "cross", "heart", "bubble", "blob", "wave", "triangle", "plus", "pin", "bolt", "cloud", "scribble", "underline", "circleMark", "leaf", "drop", "moon", "hill", "quarter"] as const;
export const GENS = Object.keys(GEN);
export const TRANS = ["cut", ...Object.keys(TR)];
export const MOVES = ["none", "fade", "rise", "drop", "left", "right", "pop", "scale", "zoom", "blur", "spin", "flipX", "flipY", "wipeL", "wipeR", "wipeU", "wipeD", "iris", "draw", "stamp", "swing", "stretch", "bounce", "leap", "jelly"] as const;
export const TEXT_LOOPS = ["wave", "boil", "hop"] as const;
export const CURVES = ["arc", "circle", "wave", "path"] as const;
export const OPENS = ["circle", "star", "heart", "diamond", "hex"] as const;
export const TEXT_ANIMS = ["none", "fade", "rise", "drop", "maskUp", "maskDown", "maskSide", "blur", "pop", "type", "scramble", "tracking", "flip", "rotate", "stamp", "wave", "stretch", "slide", "split", "random", "outline", "elastic"] as const;
export const LOOPS = ["none", "float", "sway", "spin", "pulse", "beat", "beatShake", "beatFlash", "wiggle", "hop", "heart"] as const;
export const PARTICLES = ["confetti", "dust", "snow", "sparks", "burst", "petals", "bubbles", "stars", "shards", "rain", "embers"] as const;
export const CHARTS = ["bar", "hbar", "line", "area", "ring", "progress", "dots", ...MORE_CHARTS] as const;
export const VIZ = ["bars", "mirror", "wave", "circle", "dots", "blocks"] as const;
export const SOLIDS = ["text", "sphere", "torus", "box", "knot", "coin", "blob", "ribbon", "gem", "cylinder", "cone", "capsule", "stack", "svg", "spring", "grid", "pill", "cluster"] as const;
export const MATS = ["satin", "matte", "clay", "gloss", "chrome", "gold", "glass", "holo", "toon"] as const;
export const LIGHTS = ["studio", "soft", "rim", "top", "sunset"] as const;
export const FRAMES = ["none", "browser", "phone", "tablet", "polaroid", "card", "film"] as const;
export const SAMPLES = ["photo", "dash", "chat", "shop", "map", "feed", "site"] as const;
export const BLENDS = ["normal", "multiply", "screen", "overlay", "add", "softLight", "hardLight", "difference", "darken", "lighten", "colorDodge"] as const;
export const LAYER_TYPES = ["text", "shape", "image", "gen", "particles", "swarm", "chart", "viz", "solid", "adjust"] as const;
export const LIES = ["floor", "ceil", "left", "right"] as const;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(\/(0|1|0?\.\d+))?$/i, TOK = /^\$(bg|fg|a|b|c|d)(\/(0|1|0?\.\d+))?$/, RGB = /^rgba?\([\d.,%\s/]+\)$/i;
const ON = /^on\([$#\w:,()/.]+\)(?:\/[\d.]+)?$/i;
export const isColor = (s: unknown): s is string => typeof s === "string" && (HEX.test(s) || TOK.test(s) || RGB.test(s) || ON.test(s));
const num = (x: unknown, d: number, a = -1e6, b = 1e6): number => { const v = typeof x === "string" ? parseFloat(x) : x; return typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const EZ = new Set<string>(EASE_NAMES);
const EZ_ALIAS: Record<string, Ease> = { "ease-in": "in", "ease-out": "out", "ease-in-out": "inOut", ease: "inOut", easeIn: "in", easeOut: "out", easeInOut: "inOut", bounce: "outBounce", elastic: "outElastic", back: "outBack", expo: "outExpo", easeOutExpo: "outExpo", easeOutBack: "outBack", easeInOutCubic: "inOutCubic", easeOutCubic: "outCubic", none: "linear", step: "hold" };
export function fixEase(e: unknown): Ease | undefined {
  if (typeof e === "string") return EZ.has(e) ? (e as Ease) : EZ_ALIAS[e];
  if (Array.isArray(e) && e.length === 4 && e.every((x) => typeof x === "number" && Number.isFinite(x))) return [Math.min(1, Math.max(0, e[0])), e[1], Math.min(1, Math.max(0, e[2])), e[3]];
  return undefined;
}

export class Fixer {
  notes: string[] = [];
  private ids = new Set<string>();
  note(s: string): void { if (this.notes.length < 60 && !this.notes.includes(s)) this.notes.push(s); }
  /** 一番近い候補を選ぶ。無ければ既定値 */
  pick<T extends string>(x: unknown, list: readonly T[], d: T, what: string): T {
    if (x == null) return d;
    if (list.includes(x as T)) return x as T;
    const s = String(x).toLowerCase().replace(/[-_\s]/g, ""), hit = list.find((v) => v.toLowerCase() === s) ?? list.find((v) => s.includes(v.toLowerCase()) && v.length > 3);
    this.note(`${what}「${String(x)}」は無いので「${hit ?? d}」にしました`);
    return hit ?? d;
  }
  num(o: Obj, k: string, a: number, b: number): void {
    const x = o[k];
    if (x === undefined) return;
    if (x === null) { delete o[k]; return; }
    const keys = Array.isArray(x) ? x : isObj(x) && Array.isArray(x.keys) ? (x.keys as unknown[]) : null;
    if (!keys) { const v = num(x, NaN, a, b); if (Number.isNaN(v)) { this.note(`${k} の値が数字ではないので外しました`); delete o[k]; } else o[k] = v; return; }
    const out: Key[] = [];
    for (const q of keys) {
      const t = Array.isArray(q) ? q[0] : isObj(q) ? q.t ?? q.time : undefined, v = Array.isArray(q) ? q[1] : isObj(q) ? q.v ?? q.value : undefined, e = Array.isArray(q) ? q[2] : isObj(q) ? q.e ?? q.ease : undefined;
      const tt = num(t, NaN, -3600, 3600), vv = num(v, NaN, a, b);
      if (!Number.isNaN(tt) && !Number.isNaN(vv)) { const ez = fixEase(e); out.push(ez ? { t: tt, v: vv, e: ez } : { t: tt, v: vv }); }
    }
    out.sort((p, q) => p.t - q.t);
    if (!out.length) delete o[k]; else o[k] = out as Num;
  }
  /** 写真の奥行き・灯り・動く所 */
  relief(o: Obj): void {
    const r = o.relief; if (!isObj(r) || typeof r.map !== "string") { this.note("relief には奥行きの絵（map）が要るので外しました"); delete o.relief; return; }
    for (const [k, a, b] of [["x", -400, 400], ["y", -400, 400], ["d0", 0, 1], ["amb", 0, 4], ["blur", 0, 60], ["focus", 0, 1]] as const) if (r[k] !== undefined) this.num(r, k, a, b);
    if (r.bump !== undefined) r.bump = num(r.bump, 0.5, 0, 4);
    if (r.lights !== undefined) r.lights = (Array.isArray(r.lights) ? r.lights : []).filter(isObj).slice(0, 3).map((q) => { for (const [k, a, b] of [["x", -5, 6], ["y", -5, 6], ["z", -2, 6], ["amt", 0, 20], ["gloss", 0, 8], ["size", 0.02, 10]] as const) if (q[k] !== undefined) this.num(q, k, a, b); this.color(q, "color"); return q; });
    if (r.stir !== undefined) { const s = r.stir; if (!isObj(s)) delete r.stir; else { s.type = this.pick(s.type, ["flow", "sway", "ripple"], "sway", "動き"); this.num(s, "amt", 0, 400); this.num(s, "angle", -7200, 7200); if (s.speed !== undefined) s.speed = num(s.speed, 1, -40, 40); if (s.size !== undefined) s.size = num(s.size, 10, 0, 400); } }
  }
  color(o: Obj, k: string, grad = false): void {
    const x = o[k];
    if (x === undefined || x === null) return;
    if (isColor(x)) return;
    if (grad && isObj(x) && Array.isArray(x.stops)) {
      const st = (x.stops as unknown[]).map((s) => (Array.isArray(s) ? s : isObj(s) ? [s.at ?? s.pos ?? s.t, s.color ?? s.c] : null)).filter((s): s is [number, string] => !!s && isColor(s[1])).map(([a, c]): [number, string] => [num(a, 0, 0, 1), c]).sort((p, q) => p[0] - q[0]);
      if (st.length > 1) { o[k] = { type: x.type === "radial" ? "radial" : "linear", angle: num(x.angle, 90), stops: st }; return; }
      if (st.length === 1) { o[k] = st[0]![1]; return; }
    }
    if (typeof x === "string") {
      const s = x.trim(), m = /^([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(s), nm: Record<string, string> = { white: "#ffffff", black: "#000000", red: "#e5342b", blue: "#2458e6", bg: "$bg", fg: "$fg", a: "$a", b: "$b", c: "$c", d: "$d", transparent: "#000000/0" };
      if (m) { o[k] = "#" + s; return; }
      if (nm[s.toLowerCase()]) { o[k] = nm[s.toLowerCase()]; return; }
    }
    this.note(`色「${typeof x === "string" ? x : k}」を読めないので既定の色にしました`);
    delete o[k];
  }
  private id(x: unknown, p: string): string { let s = typeof x === "string" && x ? x : uid(p); while (this.ids.has(s)) s = uid(p); this.ids.add(s); return s; }
  move(x: unknown): Move | undefined {
    if (typeof x === "string") x = { type: x };
    if (!isObj(x)) return undefined;
    const m = { type: this.pick(x.type, MOVES, "fade", "動き") } as Move;
    if (x.dur !== undefined) m.dur = num(x.dur, 0.6, 0.02, 20); if (x.delay !== undefined) m.delay = num(x.delay, 0, 0, 60); if (x.amt !== undefined) m.amt = num(x.amt, 1, -10, 10);
    const e = fixEase(x.ease); if (e) m.ease = e;
    return m;
  }
  anim(x: unknown): TextAnim | undefined {
    if (typeof x === "string") x = { type: x };
    if (!isObj(x)) return undefined;
    const a = { type: this.pick(x.type, TEXT_ANIMS, "maskUp", "文字の動き") } as TextAnim;
    if (x.by !== undefined) a.by = this.pick(x.by, ["char", "word", "line", "all"] as const, "char", "文字の単位");
    if (x.order !== undefined) a.order = this.pick(x.order, ["fwd", "rev", "center", "edge", "random"] as const, "fwd", "順番");
    if (x.dur !== undefined) a.dur = num(x.dur, 0.6, 0.02, 20); if (x.gap !== undefined) a.gap = num(x.gap, 0.03, 0, 5); if (x.amt !== undefined) a.amt = num(x.amt, 1, -10, 10); if (x.delay !== undefined) a.delay = num(x.delay, 0, 0, 60);
    const e = fixEase(x.ease); if (e) a.ease = e;
    return a;
  }
  fx(x: unknown): Fx[] {
    if (!Array.isArray(x)) return [];
    const out: Fx[] = [];
    for (let f of x as unknown[]) {
      if (typeof f === "string") f = { type: f };
      if (!isObj(f)) continue;
      const names = Object.keys(FX_DEFS), hit = names.find((n) => n.toLowerCase() === String(f && (f as Obj).type).toLowerCase());
      if (!hit) { this.note(`効果「${String(f.type)}」は無いので外しました`); continue; }
      const o: Obj = { ...f, type: hit };
      for (const d of FX_DEFS[hit as Fx["type"]].params) { if (d.kind === "color") { if (o[d.k] === "") continue; this.color(o, d.k); } else if (d.kind === "bool") { if (o[d.k] !== undefined) o[d.k] = !!o[d.k]; } else this.num(o, d.k, -1e4, 1e4); }
      out.push(o as unknown as Fx);
      if (out.length >= 12) break;
    }
    return out;
  }

  layer(x: unknown, W: number, H: number): Layer | null {
    if (!isObj(x)) return null;
    const o: Obj = structuredClone(x);
    if (!LAYER_TYPES.includes(o.type as never)) {
      const ty = String(o.type ?? "");
      if (SHAPES.includes(ty as never)) { o.shape = ty; o.type = "shape"; } else if (/video|photo|img|picture/i.test(ty)) o.type = "image"; else if (/background|bg|shader/i.test(ty)) o.type = "gen"; else if (/3d|mesh/i.test(ty)) o.type = "solid"; else if (typeof o.text === "string") o.type = "text";
      else { this.note(`レイヤーの種類「${ty}」は無いので外しました`); return null; }
    }
    o.id = this.id(o.id, "l");
    if (o.name !== undefined && typeof o.name !== "string") delete o.name; if (o.tag !== undefined) { if (typeof o.tag === "string" && o.tag.trim()) o.tag = o.tag.trim().slice(0, 40); else delete o.tag; }
    if (o.start !== undefined) o.start = num(o.start, 0, -3600, 3600);
    if (o.end !== undefined && o.end !== null) { o.end = num(o.end, 1e6, 0, 3600); if ((o.end as number) <= ((o.start as number) ?? 0)) { this.note("終わりが始まりより前のレイヤーを、最後まで表示に直しました"); o.end = null; } }
    const BIG = Math.max(W, H) * 8;
    for (const k of ["x", "y"]) this.num(o, k, -BIG, BIG);
    for (const k of ["ax", "ay"]) if (o[k] !== undefined) o[k] = num(o[k], 0.5, -3, 4);
    for (const k of ["scale", "sx", "sy"]) this.num(o, k, -60, 60);
    for (const k of ["rot", "rx", "ry", "skew"]) this.num(o, k, -7200, 7200);
    this.num(o, "opacity", 0, 1);
    if (o.depth !== undefined) o.depth = num(o.depth, 1, 0, 5);
    if (Array.isArray(o.z) || isObj(o.z) || o.z !== undefined) this.num(o, "z", -20000, 60000);
    if (o.lie !== undefined) { if (o.lie === "wall" || o.lie === null) delete o.lie; else o.lie = this.pick(o.lie, LIES, "floor", "置き方"); } if (o.world !== undefined) o.world = !!o.world; if (o.clean !== undefined) { if (o.clean === true) o.clean = true; else delete o.clean; } if (o.haze !== undefined) o.haze = num(o.haze, 1, 0, 4); if (o.dof !== undefined) o.dof = num(o.dof, 1, 0, 4);
    if (o.cast !== undefined) { const c = (Array.isArray(o.cast) ? o.cast : [o.cast]).map((q) => (typeof q === "string" ? { type: q } : q)).filter(isObj).slice(0, 3).map((q) => { const r: Obj = { type: this.pick(q.type, ["shadow", "reflect", "contact"] as const, "shadow", "影") }; for (const [k, a, b] of [["len", -6, 6], ["skew", -6, 6], ["alpha", 0, 1], ["blur", 0, 200], ["y", -4000, 4000]] as const) if (q[k] !== undefined) r[k] = num(q[k], 0, a, b); if (q.color !== undefined) { r.color = q.color; this.color(r, "color"); } return r; }); if (c.length) o.cast = c; else delete o.cast; }
    if (o.blend !== undefined) o.blend = this.pick(o.blend, BLENDS, "normal", "重ね方");
    for (const k of ["in", "out"]) if (o[k] !== undefined) { const m = this.move(o[k]); if (m) o[k] = m; else delete o[k]; }
    if (o.loop !== undefined) { const q = typeof o.loop === "string" ? { type: o.loop } : o.loop; if (isObj(q)) o.loop = { type: this.pick(q.type, LOOPS, "none", "続く動き"), ...(q.amt != null ? { amt: num(q.amt, 1, -20, 20) } : {}), ...(q.speed != null ? { speed: num(q.speed, 1, -20, 20) } : {}), ...(q.phase != null ? { phase: num(q.phase, 0) } : {}) }; else delete o.loop; }
    if (o.fx !== undefined) { const f = this.fx(o.fx); if (f.length) o.fx = f; else delete o.fx; }
    if (o.clip !== undefined) { const c = o.clip; if (isObj(c)) { c.type = c.type === "ellipse" ? "ellipse" : "rect"; for (const k of ["x", "y", "w", "h", "r"]) this.num(c, k, -BIG, BIG); for (const k of ["x", "y"]) c[k] ??= 0; for (const k of ["w", "h"]) c[k] ??= 1e4; } else delete o.clip; }
    if (o.lag !== undefined) o.lag = num(o.lag, 0, 0, 10);
    if (o.along !== undefined) { const a = o.along; if (isObj(a) && typeof a.d === "string" && /^\s*[Mm]/.test(a.d)) { a.d = a.d.slice(0, 6000); this.num(a, "p", -5, 5); a.p ??= [{ t: 0, v: 0, e: "inOut" }, { t: 2, v: 1 }]; if (a.turn !== undefined) a.turn = !!a.turn; } else { this.note("動く道が読めないので外しました"); delete o.along; } }
    if (o.stop !== undefined) { const s = typeof o.stop === "number" ? { fps: o.stop } : o.stop; if (isObj(s)) o.stop = { fps: num(s.fps, 8, 1, 60), ...(s.jit != null ? { jit: num(s.jit, 1, 0, 10) } : {}) }; else delete o.stop; }
    if (o.drag !== undefined) { const s = o.drag === true ? {} : typeof o.drag === "number" ? { amt: o.drag } : o.drag; if (isObj(s)) o.drag = { ...(s.amt != null ? { amt: num(s.amt, 1, -10, 10) } : {}), ...(s.hz != null ? { hz: num(s.hz, 1.75, 0.2, 8) } : {}) }; else delete o.drag; }
    if (o.cycle !== undefined) { const s = o.cycle; if (isObj(s) && num(s.dur, 0, 0, 600) > 0.02) o.cycle = { type: s.type === "pingpong" ? "pingpong" : "loop", dur: num(s.dur, 2, 0.02, 600) }; else delete o.cycle; }
    const shadow = () => { if (o.shadow !== undefined) { if (isObj(o.shadow)) { this.color(o.shadow, "color"); o.shadow.color ??= "#000000/0.35"; for (const k of ["blur", "x", "y"]) if (o.shadow[k] !== undefined) o.shadow[k] = num(o.shadow[k], 0, -500, 500); } else if (o.shadow === true) o.shadow = { color: "#000000/0.35" }; else delete o.shadow; } };
    const S = Math.min(W, H);
    switch (o.type) {
      case "text": {
        o.text = String(o.text ?? "").slice(0, 2000);
        if (o.font !== undefined && typeof o.font !== "string") delete o.font;
        if (typeof o.font === "string" && !o.font.startsWith("$") && !o.font.startsWith("Hk ") && !FONTS.some((f) => f.family === o.font)) { this.note(`書体「${o.font}」は無いので本文の書体にしました`); o.font = "$body"; }
        if (o.fit !== undefined) o.fit = !!o.fit;
        if (o.weight === "bold") o.weight = 700; this.num(o, "weight", 100, 900);
        if (o.tloop !== undefined) { const q = typeof o.tloop === "string" ? { type: o.tloop } : o.tloop; if (isObj(q)) o.tloop = { type: this.pick(q.type, TEXT_LOOPS, "wave", "続く文字の動き"), ...(q.amt != null ? { amt: num(q.amt, 1, -10, 10) } : {}), ...(q.speed != null ? { speed: num(q.speed, 1, -10, 10) } : {}), ...(q.gap != null ? { gap: num(q.gap, 0.1, 0, 10) } : {}) }; else delete o.tloop; }
        if (o.curve !== undefined) { const q = typeof o.curve === "string" ? { type: o.curve } : o.curve; if (isObj(q)) { q.type = this.pick(q.type, CURVES, "arc", "文字の線"); this.num(q, "amt", -10, 10); this.num(q, "off", -100, 100); for (const [k, a, b] of [["r", 1, BIG], ["n", 0.1, 40], ["speed", -40, 40]] as const) if (q[k] !== undefined) q[k] = num(q[k], 1, a, b); if (q.type === "path" && (typeof q.d !== "string" || !/^\s*[Mm]/.test(q.d))) q.type = "arc"; if (q.fill !== undefined) q.fill = !!q.fill; o.curve = q; } else delete o.curve; }
        this.num(o, "size", 2, 4000); this.num(o, "ls", -0.6, 6); this.color(o, "color", true);
        if (o.align !== undefined) o.align = this.pick(o.align, ["left", "center", "right"] as const, "center", "揃え");
        for (const [k, a, b] of [["width", 0, BIG], ["height", 0, BIG], ["lh", 0.5, 5], ["tsume", 0, 1], ["italic", -45, 45]] as const) if (o[k] !== undefined) o[k] = num(o[k], 0, a, b);
        if (o.stroke !== undefined) { if (isObj(o.stroke)) { this.color(o.stroke, "color"); o.stroke.color ??= "$fg"; this.num(o.stroke, "w", 0, 400); o.stroke.w ??= 6; } else delete o.stroke; }
        if (o.extrude !== undefined) { if (isObj(o.extrude)) { this.color(o.extrude, "color"); o.extrude.color ??= "$a"; this.num(o.extrude, "depth", 0, 600); o.extrude.depth ??= 12; } else delete o.extrude; }
        if (o.box !== undefined) { if (isObj(o.box)) { this.color(o.box, "color"); o.box.color ??= "$a"; } else delete o.box; }
        if (o.em !== undefined) { if (isObj(o.em)) { this.color(o.em, "color"); this.color(o.em, "marker"); if (o.em.scale !== undefined) o.em.scale = num(o.em.scale, 1, 0.3, 4); } else delete o.em; }
        if (o.count !== undefined) { if (isObj(o.count)) { const c = o.count; c.from = num(c.from, 0, -1e15, 1e15); c.to = num(c.to, 100, -1e15, 1e15); if (c.dur !== undefined) c.dur = num(c.dur, 1.2, 0.05, 60); if (c.delay !== undefined) c.delay = num(c.delay, 0, 0, 60); if (c.dec !== undefined) c.dec = Math.round(num(c.dec, 0, 0, 6)); const e = fixEase(c.ease); if (e) c.ease = e; else delete c.ease; if (!String(o.text).includes("{n}")) o.text = "{n}" + String(o.text); } else delete o.count; }
        shadow(); for (const k of ["tin", "tout"]) if (o[k] !== undefined) { const a = this.anim(o[k]); if (a) o[k] = a; else delete o[k]; }
        break;
      }
      case "shape": {
        o.shape = this.pick(o.shape, SHAPES, "rect", "図形"); if (o.shape === "path" && typeof o.d !== "string") { o.shape = "rect"; }
        this.num(o, "w", 0, BIG); this.num(o, "h", 0, BIG); this.num(o, "r", 0, BIG); this.color(o, "fill", true);
        if (o.stroke) { if (isObj(o.stroke)) { this.color(o.stroke, "color", true); o.stroke.color ??= "$fg"; this.num(o.stroke, "w", 0, BIG); o.stroke.w ??= 4; if (o.stroke.dash && (!Array.isArray(o.stroke.dash) || !o.stroke.dash.every((v) => typeof v === "number"))) delete o.stroke.dash; } else delete o.stroke; }
        if (o.fill === undefined && !o.stroke) o.fill = "$a";
        if (o.n !== undefined) o.n = Math.round(num(o.n, 6, 2, 200)); if (o.inner !== undefined) o.inner = num(o.inner, 0.5, 0.02, 1);
        if (o.morph !== undefined) { const m = o.morph, list = isObj(m) ? (Array.isArray(m.to) ? m.to : m.to ? [m.to] : []) : [], to = list.map((q) => (typeof q === "string" ? (SHAPES.includes(q as never) ? q : null) : isObj(q) && SHAPES.includes(q.shape as never) ? { ...q, ...(q.n !== undefined ? { n: Math.round(num(q.n, 5, 2, 60)) } : {}), ...(q.inner !== undefined ? { inner: num(q.inner, 0.5, 0.02, 1) } : {}) } : null)).filter(Boolean).slice(0, 12); if (isObj(m) && to.length) { for (const [k, a, b] of [["at", 0, 600], ["hold", 0, 60], ["dur", 0.02, 60]] as const) if (m[k] !== undefined) m[k] = num(m[k], 0.6, a, b); this.num(m, "p", 0, 20); const e = fixEase(m.ease); if (e) m.ease = e; else delete m.ease; if (m.colors !== undefined) this.cols(m); m.to = to; m.loop = !!m.loop; o.morph = m; } else { this.note("変わる先の形が読めないので外しました"); delete o.morph; } }
        if (isObj(o.trim)) for (const k of ["from", "to", "off"]) this.num(o.trim, k, -20, 20); else delete o.trim;
        if (isObj(o.arc)) { for (const k of ["from", "to"]) this.num(o.arc, k, -7200, 7200); o.arc.from ??= 0; o.arc.to ??= 270; } else delete o.arc;
        if (isObj(o.repeat)) { const r = o.repeat; r.n = Math.round(num(r.n, 1, 1, 600)); for (const k of ["dx", "dy", "rot", "scale", "fade"]) this.num(r, k, -BIG, BIG); if (r.cols !== undefined) r.cols = Math.round(num(r.cols, 1, 1, 600)); if (r.gap !== undefined) r.gap = num(r.gap, 0, 0, 10); } else delete o.repeat;
        shadow(); break;
      }
      case "image": this.num(o, "w", 0, BIG); this.num(o, "h", 0, BIG); if (o.frame !== undefined) o.frame = this.pick(o.frame, FRAMES, "none", "枠"); if (o.sample !== undefined) o.sample = this.pick(o.sample, SAMPLES, "photo", "見本"); this.color(o, "frameColor"); for (const k of ["kb", "kbx", "kby"]) if (o[k] !== undefined && !(Array.isArray(o[k]) && (o[k] as unknown[]).length === 2 && (o[k] as unknown[]).every((v) => typeof v === "number"))) delete o[k]; if (o.r !== undefined) o.r = num(o.r, 0, 0, BIG); this.num(o, "speed", 0, 16); if (o.speed === 0) o.speed = 0.05; if (o.from !== undefined) o.from = num(o.from, 0, 0, 36000); if (o.relief !== undefined) this.relief(o); shadow(); break;
      case "gen": o.gen = this.pick(o.gen ?? o.kind, GENS, "mesh", "背景"); for (const k of ["w", "h", "r"]) this.num(o, k, 0, BIG); for (const k of ["p1", "p2", "p3"]) this.num(o, k, -1e4, 1e4); this.num(o, "angle", -7200, 7200); if (o.speed !== undefined) o.speed = num(o.speed, 1, -20, 20); if (o.scale0 !== undefined) o.scale0 = num(o.scale0, 1, 0.05, 20); this.cols(o); break;
      case "particles": o.kind = this.pick(o.kind, PARTICLES, "dust", "粒子"); if (o.n !== undefined) o.n = Math.round(num(o.n, 80, 1, 900)); if (o.size !== undefined) o.size = num(o.size, S * 0.014, 0.5, S); if (o.speed !== undefined) o.speed = num(o.speed, 1, 0, 20); for (const k of ["w", "h"]) if (o[k] !== undefined) o[k] = num(o[k], W, 1, BIG); this.cols(o); break;
      case "swarm": {
        const to = (Array.isArray(o.to) ? o.to : o.to ? [o.to] : o.text ? [o.text] : []).map((q) => (typeof q === "string" ? { text: q } : isObj(q) ? { ...(typeof q.text === "string" ? { text: q.text.slice(0, 200) } : {}), ...(typeof q.font === "string" ? { font: q.font } : {}), ...(q.weight !== undefined ? { weight: num(q.weight, 900, 100, 1000) } : {}), ...(SHAPES.includes(q.shape as never) ? { shape: q.shape } : {}), ...(typeof q.src === "string" ? { src: q.src } : {}), ...(q.ink ? { ink: true } : {}), ...(typeof q.color === "string" ? { color: q.color } : {}), ...(q.n !== undefined ? { n: Math.round(num(q.n, 5, 2, 60)) } : {}), ...(q.inner !== undefined ? { inner: num(q.inner, 0.5, 0.02, 1) } : {}) } : null)).filter((q) => q && (q.text || ("shape" in q && q.shape) || ("src" in q && q.src))).slice(0, 12);
        o.to = to.length ? to : [{ shape: "star" }]; delete o.text; o.n = Math.round(num(o.n, 2200, 20, 6000)); for (const k of ["w", "h"]) if (o[k] !== undefined) o[k] = num(o[k], W, 1, BIG); for (const [k, d] of [["at", 0.1], ["dur", 1.1], ["hold", 1.2]] as const) if (o[k] !== undefined) o[k] = num(o[k], d, k === "dur" ? 0.1 : 0, 600); if (o.dot !== undefined) o.dot = this.pick(o.dot, ["round", "square", "line"] as const, "round", "粒の形"); if (o.beat !== undefined) o.beat = num(o.beat, 0, 0, 3); this.cols(o); break;
      }
      case "chart": {
        o.kind = this.pick(o.kind, CHARTS, "bar", "グラフ");
        const d = (Array.isArray(o.data) ? o.data : []).map((q, i) => (typeof q === "number" ? { label: String(i + 1), value: q } : isObj(q) ? { label: String(q.label ?? q.name ?? i + 1), value: num(q.value ?? q.v, 0, -1e15, 1e15), ...(q.hi || q.highlight ? { hi: true } : {}), ...Object.fromEntries((["v2", "x", "y", "from", "to"] as const).filter((k) => q[k] != null).map((k) => [k, num(q[k], 0, -1e15, 1e15)])), ...(Array.isArray(q.parts) ? { parts: q.parts.slice(0, 40).map((v) => num(v, 0, -1e15, 1e15)) } : {}) } : null)).filter(Boolean);
        if (o.series !== undefined) o.series = Array.isArray(o.series) ? o.series.map((s) => String(s).slice(0, 40)).slice(0, 40) : undefined; if (!o.series) delete o.series;
        o.data = d.length ? d.slice(0, 200) : [{ label: "A", value: 40 }, { label: "B", value: 70, hi: true }];
        for (const k of ["w", "h", "fsize", "max", "dec", "dur", "gap", "r", "thick"]) if (o[k] !== undefined) o[k] = num(o[k], 0, 0, 1e15); if (o.dec !== undefined) o.dec = Math.min(6, Math.round(o.dec as number)); for (const k of ["color", "hi", "ink"]) this.color(o, k); if (o.unit !== undefined) o.unit = String(o.unit).slice(0, 12); const e = fixEase(o.ease); if (e) o.ease = e; else delete o.ease; break;
      }
      case "viz": o.kind = this.pick(o.kind, VIZ, "bars", "波形"); for (const k of ["w", "h"]) if (o[k] !== undefined) o[k] = num(o[k], W * 0.7, 1, BIG); if (o.n !== undefined) o.n = Math.round(num(o.n, 48, 4, 256)); this.color(o, "color", true); break;
      case "solid": o.kind = this.pick(o.kind, SOLIDS, "sphere", "立体"); if (o.mat !== undefined) o.mat = this.pick(o.mat, MATS, "satin", "質感"); if (o.light !== undefined) o.light = this.pick(o.light, LIGHTS, "studio", "照明"); for (const k of ["w", "h"]) if (o[k] !== undefined) o[k] = num(o[k], S * 0.8, 4, BIG); for (const k of ["size", "tx", "ty", "tz"]) this.num(o, k, -7200, 7200); if (o.n !== undefined) o.n = Math.round(num(o.n, 4, 1, 60)); if (o.thick !== undefined) o.thick = num(o.thick, 0.32, 0.01, 3); if (o.bevel !== undefined) o.bevel = num(o.bevel, 0.05, 0, 0.5); if (o.text !== undefined) o.text = String(o.text).slice(0, 40); if (o.turn !== undefined && !isObj(o.turn)) delete o.turn; this.cols(o); break;
      case "adjust": o.fx ??= [{ type: "adjust" }]; break;
    }
    return o as unknown as Layer;
  }
  private cols(o: Obj): void { if (o.colors === undefined) return; const c = Array.isArray(o.colors) ? o.colors.filter(isColor) : []; if (c.length) o.colors = c; else delete o.colors; }

  links(x: unknown): Link[] {
    return (Array.isArray(x) ? x : []).filter(isObj).slice(0, 8).flatMap((q): Link[] => {
      if (typeof q.from !== "string" || !q.from || (typeof q.to !== "string" && q.kind !== "fill")) return []; const o: Link = { from: q.from.slice(0, 80), to: q.kind === "fill" ? "bg" : String(q.to).slice(0, 80) }, e = fixEase(q.ease);
      if (q.kind !== undefined) o.kind = this.pick(q.kind, ["move", "morph", "fill"] as const, "move", "つなぎ方"); for (const [k, a, b] of [["dur", 0.1, 5], ["lead", 0, 1], ["arc", -2, 2], ["spin", -10, 10]] as const) if (q[k] !== undefined) o[k] = num(q[k], 0, a, b); if (e) o.ease = e; return [o];
    });
  }
  trans(x: unknown): Transition | undefined {
    if (typeof x === "string") x = { type: x };
    if (!isObj(x)) return undefined;
    const t = { type: this.pick(x.type, TRANS as Transition["type"][], "fade", "転換") } as Transition;
    if (x.dur !== undefined) t.dur = num(x.dur, 0.6, 0.05, 6); if (x.lead !== undefined) t.lead = num(x.lead, 0, 0, 1); if (x.shape !== undefined) t.shape = this.pick(x.shape, OPENS, "circle", "開く形");
    if (x.dir !== undefined) t.dir = this.pick(({ left: "l", right: "r", up: "u", down: "d" } as Record<string, string>)[String(x.dir)] ?? x.dir, ["l", "r", "u", "d"] as const, "l", "向き");
    const e = fixEase(x.ease); if (e) t.ease = e;
    this.color(x, "color"); if (isColor(x.color)) t.color = x.color; if (Array.isArray(x.colors)) { const c = x.colors.filter(isColor); if (c.length) t.colors = c; }
    return t;
  }
  scene(x: unknown, W: number, H: number): Scene | null {
    if (!isObj(x)) return null;
    const s: Scene = { id: this.id(x.id, "s"), dur: num(x.dur ?? x.duration, 3, 0.1, 600), layers: [] };
    if (typeof x.name === "string") s.name = x.name.slice(0, 80); if (typeof x.note === "string") s.note = x.note.slice(0, 1000); if (typeof x.say === "string" && x.say.trim()) s.say = x.say.slice(0, 2000);
    if (x.bg !== undefined) { const o: Obj = { bg: structuredClone(x.bg) }; this.color(o, "bg", true); if (o.bg) s.bg = o.bg as Scene["bg"]; }
    const all = Array.isArray(x.layers) ? x.layers : []; if (all.length > 400) this.note(`「${s.name ?? "場面"}」のレイヤーは400枚までなので、手前の${all.length - 400}枚を外しました。形をまとめて減らしてください`);
    for (const l of all.slice(0, 400)) { const q = this.layer(l, W, H); if (q) s.layers.push(q); }
    const ids = new Set(s.layers.map((l) => l.id));
    for (const l of s.layers) { if (l.matte && !ids.has(l.matte)) { delete l.matte; this.note("型抜きの相手が無いので外しました"); } if (l.parent && (!ids.has(l.parent) || l.parent === l.id)) delete l.parent; }
    const t = this.trans(x.trans ?? x.transition); if (t && t.type !== "cut") s.trans = t; const ln = this.links(x.link); if (ln.length) s.link = ln;
    if (isObj(x.star) && typeof x.star.of === "string" && x.star.of) s.star = { of: x.star.of.slice(0, 60), ...(typeof x.star.what === "string" && x.star.what ? { what: x.star.what.slice(0, 80) } : {}) }; if (Array.isArray(x.mute)) { const Q = (x.mute as unknown[]).filter(isObj).filter((q) => typeof q.of === "string" && !!q.of).slice(0, 24).map((q) => ({ of: (q.of as string).slice(0, 60), ...(typeof q.why === "string" && q.why ? { why: q.why.slice(0, 80) } : {}), ...(typeof q.with === "string" && q.with ? { with: q.with.slice(0, 60) } : {}) })); if (Q.length) s.mute = Q; } if (Array.isArray(x.need)) { const N = (x.need as unknown[]).filter(isObj).filter((q) => typeof q.of === "string" && typeof q.what === "string").slice(0, 24).map((q) => ({ t: num(q.t, 0, 0, 600), of: (q.of as string).slice(0, 60), what: (q.what as string).slice(0, 120), ...(q.dur === undefined ? {} : { dur: num(q.dur, 0.8, 0.1, 6) }), ...(typeof q.made === "string" && q.made ? { made: q.made } : {}), ...(typeof q.hard === "boolean" ? { hard: q.hard } : {}), ...(q.hold === undefined ? {} : { hold: num(q.hold, 0.05, 0, 6) }), ...(typeof q.pass === "string" && q.pass ? { pass: q.pass.slice(0, 80) } : {}), ...(typeof q.real === "string" && q.real ? { real: q.real.slice(0, 80) } : {}), ...(q.heard === true ? { heard: true } : {}), ...(typeof q.fault === "string" && q.fault ? { fault: q.fault.slice(0, 200) } : {}) })); if (N.length) s.need = N; } if (Array.isArray(x.pics)) s.pics = (x.pics as unknown[]).filter(isObj).filter((q) => typeof q.of === "string" && typeof q.what === "string").slice(0, 12).map((q) => { const o: Obj = { t: num(q.t, 0, 0, 600), of: (q.of as string).slice(0, 60), what: (q.what as string).slice(0, 300) }; if (["thing", "back", "photo"].includes(String(q.as))) o.as = q.as; for (const [k, n] of [["to", 60], ["ref", 60], ["was", 60], ["thing", 40], ["view", 200], ["temp", 40], ["pass", 200], ["made", 60], ["fault", 200]] as const) if (typeof q[k] === "string" && q[k]) o[k] = (q[k] as string).slice(0, n); for (const k of ["swap", "clear"]) if (q[k] === true) o[k] = true; if (typeof q.hard === "boolean") o.hard = q.hard; return o as NonNullable<Scene["pics"]>[number]; }); if (typeof x.still === "string" && x.still) s.still = x.still.slice(0, 80); if (typeof x.logo === "boolean") s.logo = x.logo;
    if (isObj(x.accent)) { const q: NonNullable<Scene["accent"]> = {}; for (const [k, lo, hi] of [["t", 0, 600], ["gap", 0, 1.5], ["fade", 0, 2], ["duck", 0, 1], ["vol", 0, 3]] as const) if (x.accent[k] !== undefined) { const v = num(x.accent[k], NaN, lo, hi); if (!Number.isNaN(v)) q[k] = v; } for (const k of ["low", "high"] as const) if (x.accent[k] === null) q[k] = ""; else if (typeof x.accent[k] === "string") q[k] = (x.accent[k] as string).slice(0, 60); if (typeof x.accent.why === "string" && x.accent.why) q.why = x.accent.why.slice(0, 80); s.accent = q; }
    if (isObj(x.cam)) { const c: Obj = structuredClone(x.cam); for (const k of ["x", "y"]) this.num(c, k, -1e5, 1e5); this.num(c, "zoom", 0.05, 30); this.num(c, "rot", -7200, 7200); this.num(c, "focus", 0, 5); this.num(c, "dof", 0, 20); this.num(c, "dolly", -5, 20); for (const k of ["hand", "beat"]) if (c[k] !== undefined) c[k] = num(c[k], 0, 0, 10); if (c.shake !== undefined) c.shake = (Array.isArray(c.shake) ? c.shake : []).filter(isObj).map((q) => ({ at: num(q.at, 0, -3600, 3600), amt: num(q.amt, 1, 0, 10), dur: num(q.dur, 0.45, 0.05, 10) })); for (const [k, a, b] of [["z", -20000, 60000], ["yaw", -89, 89], ["pitch", -89, 89], ["lens", 3, 400]] as const) this.num(c, k, a, b); this.num(c, "horizon", -1, 2); s.cam = c as Scene["cam"]; }
    if (x.air !== undefined) { const a = x.air; if (isObj(a)) { const q: Obj = { color: a.color, amt: a.amt }; if (q.color === undefined) delete q.color; else this.color(q, "color"); if (q.amt === undefined) delete q.amt; else this.num(q, "amt", 0, 1); for (const k of ["from", "to"]) if (a[k] !== undefined) q[k] = num(a[k], k === "from" ? 1 : 4, 0, 60); s.air = q as Scene["air"]; } }
    if (x.step !== undefined && x.step !== null) s.step = num(x.step, 12, 1, 60);
    if (x.fx !== undefined) { const f = this.fx(x.fx); if (f.length) s.fx = f; }
    if (isObj(x.recipe) && typeof x.recipe.id === "string") { const a = x.recipe.at; s.recipe = { id: x.recipe.id, slots: isObj(x.recipe.slots) ? (plain(x.recipe.slots) as Record<string, unknown>) : {}, ...(isObj(a) && [a.w, a.h, a.dur, a.bpm, a.i].every((v) => typeof v === "number" && Number.isFinite(v)) && typeof a.style === "string" ? { at: { w: a.w, h: a.h, dur: a.dur, bpm: a.bpm, i: a.i, style: a.style, ...(a.deep === true ? { deep: true } : {}) } as BuiltAt } : {}) }; }
    return s;
  }
}

/** 頼んで届いた画像（pics の made）のファイルが無い時に、届く前の絵へ戻す */
function dropPics(S: Scene[], ids: Set<string>): void {
  for (const s of S) for (const q of s.pics ?? []) {
    if (!q.made || ids.has(q.made)) continue; const id = q.made; if (q.temp) for (const l of s.layers) if (l.tag === q.temp) delete l.hidden; for (const z of S) { if (q.swap) z.layers = z.layers.filter((l) => !(l.type === "image" && l.src === id)); for (const l of z.layers) if (l.type === "image" && l.src === id) { if (q.was && ids.has(q.was)) l.src = q.was; else { delete l.src; if (!z.recipe) l.hidden = true; } } const v = z.recipe?.slots; for (const k of Object.keys(v ?? {})) v![k] = Array.isArray(v![k]) ? (v![k] as unknown[]).filter((x) => x !== id) : v![k] === id ? q.was ?? "" : v![k]; }
    delete q.made; delete q.fault;
  }
}

/** 曲の指示を読む。文字の長さと数の範囲をそろえる */
/** 絵の作り方。by だけを書いた文字も読む */
export function readDraw(v: unknown): DrawPlan | undefined {
  const o = typeof v === "string" ? { by: v } : isObj(v) ? v : {}, by = o.by, S = (x: unknown): string | undefined => (typeof x === "string" && x.trim() ? x.trim().slice(0, 160) : undefined), q = o as Obj;
  if (by !== "image" && by !== "code" && by !== "mix") return undefined; return { by, ...(S(q.of) ? { of: S(q.of)! } : {}), ...(S(q.why) ? { why: S(q.why)! } : {}) };
}
export function readMusic(x: unknown): Music { const o = isObj(x) ? x : {}, t = (k: string, n: number) => (typeof o[k] === "string" && (o[k] as string).trim() ? { [k]: (o[k] as string).trim().slice(0, n) } : {}), b = Number(o.bpm); return { ...t("mood", 20), ...t("caption", 900), ...t("lyrics", 4000), ...t("key", 20), ...(b >= 40 && b <= 220 ? { bpm: Math.round(b) } : {}) }; }
/** 数でない数（NaN・無限）を捨てて写す */
function plain(x: unknown, d = 0): unknown { return Array.isArray(x) ? (d > 6 ? [] : x.slice(0, 500).map((v) => plain(v, d + 1)).filter((v) => v !== undefined)) : isObj(x) ? (d > 6 ? {} : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v, d + 1)]).filter((e) => e[1] !== undefined))) : typeof x === "number" ? (Number.isFinite(x) ? x : undefined) : typeof x === "function" || typeof x === "symbol" ? undefined : x; }
export const DEFAULT_PALETTE: Palette = { bg: "#f2efe8", fg: "#16181c", a: "#e8432d", b: "#1f5fd0", c: "#f0b429", d: "#1d8a63" };
const narr = (n: Obj): Narr => ({ fit: n.fit === "fit" || n.fit === "keep" ? n.fit : "grow", cap: n.cap === true, cast: (Array.isArray(n.cast) ? n.cast : []).filter(isObj).slice(0, 12).map((c) => ({ name: String(c.name ?? "").slice(0, 20), id: Math.round(num(c.id, 0, 0, 4294967295)), label: String(c.label ?? "").slice(0, 80), speed: num(c.speed, 1.05, 0.5, 2), inton: num(c.inton, 1, 0, 2), tempo: num(c.tempo, 1, 0, 2), pitch: num(c.pitch, 0, -0.15, 0.15) })) });
export function sanitize(x: unknown): { project: Project; notes: string[] } {
  if (!isObj(x)) throw new Error("プロジェクトの形になっていません（JSON のいちばん外側は { } です）");
  if (!Array.isArray(x.scenes)) throw new Error("シーン（scenes）がありません");
  const f = new Fixer(), W = Math.round(num(x.w ?? x.width, 1920, 64, 8192) / 2) * 2, H = Math.round(num(x.h ?? x.height, 1080, 64, 8192) / 2) * 2;
  const pal = { ...DEFAULT_PALETTE }, px = isObj(x.palette) ? x.palette : {};
  for (const k of Object.keys(pal) as (keyof Palette)[]) if (typeof px[k] === "string" && HEX.test(px[k] as string)) pal[k] = px[k] as string;
  const fx = isObj(x.fonts) ? x.fonts : {}, font = (k: string, d: string) => { const v = fx[k]; if (typeof v !== "string") return d; if (FONTS.some((q) => q.family === v) || v.startsWith("Hk ")) return v; f.note(`書体「${v}」は無いので「${d}」にしました`); return d; };
  const scenes = x.scenes.slice(0, 200).map((s) => f.scene(s, W, H)).filter((s): s is Scene => !!s);
  if (!scenes.length) throw new Error("描ける場面が1つもありません");
  const au = isObj(x.audio) ? x.audio : {}, total = scenes.reduce((s, q) => s + q.dur, 0);
  const list = (k: string) => (Array.isArray(au[k]) ? (au[k] as unknown[]) : []).filter(isObj);
  const assets = (Array.isArray(x.assets) ? x.assets : []).filter(isObj).filter((a) => typeof a.id === "string" && ["image", "video", "audio", "font", "svg"].includes(String(a.kind))) as unknown as Project["assets"];
  // 言葉の所で入れ替わる後の姿（_ato）のファイルが無くなったら、前の姿を最後まで出す
  for (const q of scenes) for (const l of q.layers) { if (l.type !== "image" || !l.id.endsWith("_ato") || assets.some((a) => a.id === l.src)) continue; const o = q.layers.find((y) => y.id === l.id.slice(0, -4)); if (!o) continue; if (l.end === undefined) delete o.end; else o.end = l.end; if (l.out) o.out = l.out; }
  const bg = isObj(au.bgm) && typeof au.bgm.src === "string" ? au.bgm : null, opt = (o: Obj, k: string, a: number, b: number) => (o[k] === undefined ? {} : { [k]: num(o[k], 0, a, b) });
  const link = (c: Obj) => (typeof c.sc === "string" && scenes.some((q) => q.id === c.sc) ? { sc: c.sc } : {});
  const br = x.brand === undefined || x.brand === null ? null : readBrand(x.brand); for (const n of br?.notes ?? []) f.note(n);
  const project: Project = {
    hakudo: 1, id: typeof x.id === "string" ? x.id : uid("p"), name: String(x.name ?? x.title ?? "無題").slice(0, 120), w: W, h: H, fps: [24, 25, 30, 50, 60].includes(Number(x.fps)) ? Number(x.fps) : 30,
    seed: Math.round(num(x.seed, 7, 0, 1e9)), ...(typeof x.style === "string" ? { style: x.style } : {}), palette: pal,
    fonts: { head: font("head", "Zen Kaku Gothic New"), body: font("body", "Zen Kaku Gothic New"), num: font("num", "Archivo"), headWeight: num(fx.headWeight, 900, 100, 900), bodyWeight: num(fx.bodyWeight, 500, 100, 900) },
    ...(typeof x.look === "string" && x.look.trim() ? { look: x.look.trim().slice(0, 200) } : {}), ...(readDraw(x.draw) ? { draw: readDraw(x.draw)! } : {}), ...(br?.brand ? { brand: br.brand } : {}), scenes, overlays: (Array.isArray(x.overlays) ? x.overlays : []).map((l) => f.layer(l, W, H)).filter((l): l is Layer => !!l), finish: f.fx(x.finish),
    audio: {
      ...(bg ? { bgm: { src: bg.src as string, ...(typeof bg.name === "string" ? { name: bg.name } : {}), vol: num(bg.vol, 1, 0, 4), offset: num(bg.offset, 0, 0, 3600), fadeIn: num(bg.fadeIn, 0, 0, 30), fadeOut: num(bg.fadeOut, 1.2, 0, 30), ...(bg.fit === true || bg.loop === true ? { fit: true } : {}), ...(bg.end !== undefined && num(bg.end, 0, 0, 36000) > 0 ? { end: num(bg.end, 0, 0, 36000) } : {}) } } : {}),
      bpm: num(au.bpm, 120, 30, 300), beat0: num(au.beat0, 0, 0, 600), ...(Array.isArray(au.beats) && au.beats.every((b) => typeof b === "number") ? { beats: au.beats as number[] } : {}),
      sfx: list("sfx").filter((c) => typeof c.sound === "string").slice(0, 400).map((c) => ({ id: f["id"](c.id, "c"), t: num(c.t, 0, 0, Math.max(1, total)), sound: c.sound as string, ...(typeof c.sc === "string" && scenes.some((q) => q.id === c.sc) ? { sc: c.sc } : {}), ...opt(c, "vol", 0, 4), ...opt(c, "pan", -1, 1), ...opt(c, "rate", 0.25, 4), ...(typeof c.of === "string" && c.of ? { of: c.of.slice(0, 60) } : {}), ...(typeof c.real === "string" && c.real ? { real: c.real.slice(0, 80) } : {}), ...(typeof c.why === "string" && c.why ? { why: c.why.slice(0, 80) } : {}) })),
      voice: list("voice").filter((c) => typeof c.src === "string").map((c) => ({ id: f["id"](c.id, "v"), src: c.src as string, t: num(c.t, 0, 0, 3600), ...opt(c, "vol", 0, 4), ...opt(c, "from", 0, 3600), ...opt(c, "dur", 0, 3600), ...(typeof c.text === "string" ? { text: c.text } : {}), ...link(c), ...(typeof c.key === "string" ? { key: c.key } : {}) })),
      ...(isObj(au.narr) ? { narr: narr(au.narr) } : {}), ...(Object.keys(readMusic(au.music)).length ? { music: readMusic(au.music) } : {}), ...opt(au, "sfxVol", 0, 4), ...opt(au, "voiceVol", 0, 4), ...opt(au, "duck", 0, 1), ...opt(au, "lufs", -40, -6)
    },
    captions: (Array.isArray(x.captions) ? x.captions : []).filter(isObj).map((c) => ({ id: f["id"](c.id, "k"), t: num(c.t ?? c.start, 0, 0, 3600), end: num(c.end, 0, 0, 3600), text: String(c.text ?? ""), ...link(c), ...(typeof c.vo === "string" ? { vo: c.vo } : {}) })).filter((c) => c.text && c.end > c.t).sort((a, b) => a.t - b.t),
    capStyle: isObj(x.capStyle) ? (x.capStyle as Project["capStyle"]) : {}, assets
  };
  const ids = new Set(assets.map((a) => a.id));
  dropPics(project.scenes, ids);
  for (const s of [...project.scenes, { layers: project.overlays }]) for (const l of s.layers) if (l.type === "image") { if (l.src && !ids.has(l.src)) delete l.src; if (l.relief && !ids.has(l.relief.map)) delete l.relief; }
  for (const s of project.scenes) for (const q of s.need ?? []) if (q.made && !ids.has(q.made)) { delete q.made; delete q.fault; delete q.heard; }
  return { project, notes: f.notes };
}
