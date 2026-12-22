import { GENS, SHAPES, SOLIDS, TEXT_ANIMS, TRANS, MATS, PARTICLES } from "../src/engine/sanitize";
import { FX_DEFS } from "../src/engine/fx";
import { buildProject } from "../src/kit/build";
import { RECIPES } from "../src/kit/recipes";
import { STYLES } from "../src/kit/styles";

const base = { w: 1280, h: 720, palette: { bg: "#f1eee6", fg: "#17191d", a: "#e2412b", b: "#1c57c9", c: "#f2b632", d: "#178a68" }, fonts: { head: "Zen Kaku Gothic New", body: "Zen Kaku Gothic New", num: "Archivo" } };
const one = (layers: unknown[], extra: Record<string, unknown> = {}) => ({ ...base, scenes: [{ dur: 4, layers, ...(extra.scene as object) }], ...extra });
const sample = [{ type: "gen", gen: "mesh", depth: 0 }, { type: "shape", shape: "ellipse", w: 420, h: 420, x: 900, y: 330, fill: "$a" }, { type: "text", text: "拍で動く\nHAKUDO", font: "$head", size: 170, align: "left", ax: 0, x: 90, y: 360, weight: 900 }];
export const gens = () => ({ cells: GENS.map((g) => ({ p: one([{ type: "gen", gen: g, p1: g === "print" ? 0.5 : g === "sky" ? 1 : g === "floor" ? 0.05 : undefined, p2: g === "sky" ? 0.4 : g === "topo" ? 1 : undefined, p3: g === "sky" ? -0.1 : undefined }]), t: 1.5, label: g })), cols: 6, w: 300 });
export const shapes = () => ({ cells: SHAPES.map((s) => ({ p: one([{ type: "shape", shape: s, w: 460, h: s === "line" || s === "underline" || s === "wave" || s === "arrow" ? 160 : 460, r: 40, fill: ["line", "wave", "check", "cross", "underline", "circleMark", "scribble", "arc"].includes(s) ? null : "$b", stroke: ["line", "wave", "check", "cross", "underline", "circleMark", "scribble", "arc"].includes(s) ? { color: "$a", w: 22 } : null, d: "M10 90L50 10L90 90L50 65Z", vb: [100, 100] }]), t: 1, label: s })), cols: 8, w: 220 });
export const texts = (t = 0.42) => ({ cells: TEXT_ANIMS.map((a) => ({ p: one([{ type: "text", text: "動きの*基本*\nMotion 01", font: "$head", size: 170, em: { color: "$a" }, tin: { type: a, by: "char" } }]), t, label: a })), cols: 6, w: 300 });
export const fxs = () => ({ cells: Object.keys(FX_DEFS).map((f) => ({ p: one(f === "sweep" || f === "outline" || f === "shadow" || f === "echo" || f === "roughen" ? [{ type: "gen", gen: "mesh" }, { ...sample[2], x: f === "echo" ? [{ t: 0, v: -500, e: "outExpo" }, { t: 1.2, v: 90 }] : 90, fx: [{ type: f }] }] : sample, f === "sweep" || f === "outline" || f === "shadow" || f === "echo" || f === "roughen" ? {} : { finish: [{ type: f }] }), t: f === "echo" ? 0.2 : 1.03, label: f })), cols: 6, w: 300 });
export const trans = (p = 0.45) => ({ cells: TRANS.slice(1).map((k) => ({ p: { ...base, scenes: [{ dur: 2, layers: sample }, { dur: 2, bg: "$b", trans: { type: k, dur: 1, ease: "linear" }, layers: [{ type: "gen", gen: "dots", colors: ["$b", "$c"] }, { type: "text", text: "次の場面", font: "$head", size: 240, color: "#ffffff" }] }] }, t: 2 + p, label: k })), cols: 6, w: 300 });
export const solids = (mat?: string) => ({ cells: SOLIDS.map((k, i) => ({ p: one([{ type: "gen", gen: "radial", colors: ["#ffffff", "#e9e6df", "#cfcac0"] }, { type: "solid", kind: k, text: "拍動", mat: mat ?? MATS[i % MATS.length], w: 700, h: 700, ty: 28, tx: 14, d: "M50 5L61 39L97 39L68 60L79 95L50 74L21 95L32 60L3 39L39 39Z", vb: [100, 100] }]), t: 1, label: k + " / " + (mat ?? MATS[i % MATS.length]) })), cols: 6, w: 300 });
export const parts = () => ({ cells: PARTICLES.map((k) => ({ p: one([{ type: "particles", kind: k, size: 16, n: 120 }], { palette: { ...base.palette, bg: "#17191d" } }), t: 0.35, label: k })), cols: 5, w: 340 });
export const charts = () => {
  const d = [{ label: "1月", value: 32 }, { label: "2月", value: 48 }, { label: "3月", value: 41 }, { label: "4月", value: 66 }, { label: "5月", value: 92, hi: true }];
  const im = ["photo", "dash", "chat", "shop", "map", "feed", "site"], fr = ["polaroid", "browser", "phone", "phone", "tablet", "card", "browser"];
  return { cells: [...["bar", "hbar", "line", "area", "ring", "progress", "dots"].map((k) => ({ p: one([{ type: "chart", kind: k, data: d, w: 900, h: 520, unit: "%" }]), t: 3, label: k })), ...im.map((s, i) => ({ p: one([{ type: "image", sample: s, frame: fr[i], w: fr[i] === "phone" ? 320 : 900, h: fr[i] === "phone" ? 660 : 560, shadow: { color: "#000000/0.35" } }]), t: 3, label: s })), ...["bars", "mirror", "wave", "circle", "blocks", "dots"].map((k) => ({ p: one([{ type: "viz", kind: k, w: 1000, h: 500 }]), t: 1.05, label: k }))], cols: 5, w: 340 };
};

/** 1つの作風で全部の型 */
export const style = (id = "swiss", portrait = 0, from = 0, n = 40, frac = 0.62) => ({ cells: RECIPES.slice(from, from + n).map((r, i) => { const p = buildProject({ name: "t", style: id, w: portrait ? 1080 : 1920, h: portrait ? 1920 : 1080, scenes: [{ recipe: r.id, ground: i, slots: { hero: String(i % 4), v: String(i % 3) } }] }); return { p, t: p.scenes[0]!.dur * frac, label: r.id }; }), cols: portrait ? 10 : 6, w: portrait ? 180 : 300 });
/** 1つの型で全部の作風 */
export const recipe = (id = "title", portrait = 0, frac = 0.62) => ({ cells: STYLES.flatMap((s) => [0, 1, 2].map((v) => { const p = buildProject({ name: "t", style: s.id, w: portrait ? 1080 : 1920, h: portrait ? 1920 : 1080, scenes: [{ recipe: id, ground: v, slots: { hero: String(v), v: String(v) } }] }); return { p, t: p.scenes[0]!.dur * frac, label: s.id + " " + v }; })), cols: portrait ? 10 : 6, w: portrait ? 180 : 300 });
/** 気になる組み合わせだけを大きめに */
export const pickOf = (list = "studio:title", portrait = 0, frac = 0.62, cols = 4, w = 450) => ({ cells: String(list).split(",").map((q) => { const [st, rc, g = "0", h = "0", v = "0"] = q.split(":"); const p = buildProject({ name: "t", style: st!, w: portrait ? 1080 : 1920, h: portrait ? 1920 : 1080, scenes: [{ recipe: rc, ground: Number(g), slots: { hero: h, v } }] }); return { p, t: p.scenes[0]!.dur * frac, label: q }; }), cols, w });
import { makeTemplate, TEMPLATES } from "../src/kit/templates";
/** 見本を通しで。1場面につき n 枚 */
export const template = (id = "launch", n = 4, cols = 8) => { const p = makeTemplate(id); let t0 = 0; const cells = p.scenes.flatMap((s) => { const a = t0; t0 += s.dur; return Array.from({ length: n }, (_, i) => ({ p, t: a + (s.dur * (i + 0.5)) / n, label: `${s.recipe?.id} ${(a + (s.dur * (i + 0.5)) / n).toFixed(2)}` })); }); return { cells, cols, w: p.h > p.w ? 180 : p.w === p.h ? 200 : 228 }; };
export const covers = () => ({ cells: TEMPLATES.map((x) => { const p = makeTemplate(x.id), i = x.cover ?? 0; return { p, t: p.scenes.slice(0, i).reduce((a, s) => a + s.dur, 0) + p.scenes[i]!.dur * 0.7, label: x.id }; }), cols: 5, w: 340 });
/** 見本の決まった時刻だけを大きく。"launch@7.5,sale@4.8" */
export const frames = (list = "launch@7.5", cols = 3, w = 600) => ({ cells: String(list).split(",").map((q) => { const [id, t] = q.split("@"); return { p: makeTemplate(id!), t: Number(t), label: q }; }), cols, w });
