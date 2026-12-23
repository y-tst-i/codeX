import { val } from "./ease";
import { gl3, resolve } from "./color";
import type { GL, Target } from "./gl";
import type { Color, Fx, FxType, Palette } from "./types";

export interface ParamDef { k: string; label: string; min?: number; max?: number; step?: number; def: number | string | boolean; kind?: "num" | "color" | "bool" | "angle" }
export interface FxDef { label: string; group: "ぼかし・光" | "色" | "質感" | "ゆがみ" | "形"; params: ParamDef[]; layerOnly?: boolean }
const N = (k: string, label: string, def: number, min: number, max: number, step = 0.01): ParamDef => ({ k, label, def, min, max, step });
const C = (k: string, label: string, def: string): ParamDef => ({ k, label, def, kind: "color" });

export const FX_DEFS: Record<FxType, FxDef> = {
  blur: { label: "ぼかし", group: "ぼかし・光", params: [N("r", "半径", 12, 0, 160, 1)] },
  dirBlur: { label: "方向ぼかし", group: "ぼかし・光", params: [N("len", "長さ", 80, 0, 600, 1), N("angle", "角度", 0, -180, 180, 1)] },
  zoomBlur: { label: "放射ぼかし", group: "ぼかし・光", params: [N("amt", "強さ", 0.2, 0, 1), N("cx", "中心X", 0.5, 0, 1), N("cy", "中心Y", 0.5, 0, 1)] },
  glow: { label: "発光", group: "ぼかし・光", params: [N("amt", "強さ", 0.7, 0, 3), N("r", "広がり", 42, 2, 200, 1), N("thr", "しきい値", 0.55, 0, 1), C("color", "色", "$a"), N("tk", "色の混ぜ具合", 0, 0, 1)] },
  shadow: { label: "影", group: "ぼかし・光", layerOnly: true, params: [C("color", "色", "#000000/0.35"), N("r", "ぼけ", 30, 0, 160, 1), N("x", "X", 0, -200, 200, 1), N("y", "Y", 18, -200, 200, 1)] },
  sweep: { label: "光沢の帯", group: "ぼかし・光", layerOnly: true, params: [N("pos", "位置", 0.5, 0, 1), N("w", "幅", 0.12, 0.02, 0.6), N("angle", "角度", 20, -90, 90, 1), N("amt", "強さ", 0.7, 0, 2), C("color", "色", "#ffffff")] },
  rays: { label: "光の筋", group: "ぼかし・光", params: [N("amt", "強さ", 0.8, 0, 3), N("cx", "光の中心X", 0.5, -0.5, 1.5), N("cy", "光の中心Y", 0.3, -0.5, 1.5), N("len", "長さ", 0.5, 0.05, 1), N("thr", "しきい値", 0.6, 0, 1), C("color", "色", "#ffffff")] },
  film: { label: "映画の仕上げ", group: "ぼかし・光", params: [N("hal", "光のにじみ", 0.7, 0, 2), N("tone", "色の寄せ", 0.7, 0, 2), N("ct", "締まり", 0.25, 0, 1), N("r", "にじみの広さ", 26, 4, 120, 1)] },
  reflect: { label: "床・水面の映り込み", group: "質感", params: [N("y", "境目の高さ", 0.7, 0, 1), N("amt", "強さ", 0.6, 0, 1), N("ripple", "ゆらぎ", 0.6, 0, 4), N("fade", "手前で消える速さ", 0.5, 0, 3), N("speed", "速さ", 1, 0, 6)] },
  paint: { label: "筆の跡", group: "質感", params: [N("r", "筆の太さ", 7, 1, 24, 0.5), N("amt", "強さ", 1, 0, 1)] },
  adjust: { label: "色調補正", group: "色", params: [N("ex", "露出", 0, -2, 2), N("br", "明るさ", 0, -0.5, 0.5), N("ct", "コントラスト", 1.08, 0.3, 2), N("sa", "彩度", 1, 0, 2.5), N("hu", "色相", 0, -180, 180, 1), N("tp", "色温度", 0, -1, 1)] },
  duotone: { label: "2色刷り", group: "色", params: [C("dark", "暗い所", "$fg"), C("light", "明るい所", "$bg"), C("mid", "中間", ""), N("mix", "混ぜ具合", 1, 0, 1)] },
  tint: { label: "色かぶせ", group: "色", params: [C("color", "色", "$a"), N("amt", "強さ", 0.5, 0, 1)] },
  vignette: { label: "周辺減光", group: "色", params: [N("amt", "強さ", 0.45, 0, 1), N("size", "大きさ", 0.55, 0, 1.4), C("color", "色", "#000000")] },
  posterize: { label: "階調を減らす", group: "色", params: [N("n", "段数", 5, 2, 24, 1)] },
  grain: { label: "フィルム粒子", group: "質感", params: [N("amt", "強さ", 0.35, 0, 1.5), N("size", "粒の大きさ", 1.6, 1, 6, 0.1)] },
  halftone: { label: "網点", group: "質感", params: [N("size", "点の間隔", 12, 4, 60, 1), N("angle", "角度", 30, 0, 90, 1), C("ink", "インク", "$fg"), C("paper", "紙", "$bg"), { k: "color", label: "元の色を使う", def: false, kind: "bool" }, N("mix", "混ぜ具合", 1, 0, 1)] },
  riso: { label: "孔版印刷", group: "質感", params: [N("amt", "強さ", 0.9, 0, 1.6), N("shift", "版ずれ", 3, 0, 20, 0.5), N("grain", "かすれ", 1, 0, 2)] },
  roughen: { label: "インクのにじみ", group: "質感", params: [N("amt", "強さ", 3, 0, 20, 0.1), N("size", "細かさ", 9, 2, 60, 1), N("speed", "揺れの速さ", 0, 0, 24, 1)] },
  paper: { label: "紙の質感", group: "質感", params: [N("amt", "強さ", 0.8, 0, 2), N("size", "大きさ", 1, 0.3, 4)] },
  scanlines: { label: "走査線", group: "質感", params: [N("amt", "強さ", 0.35, 0, 1), N("gap", "間隔", 4, 2, 20, 1)] },
  rgbShift: { label: "色ずれ", group: "ゆがみ", params: [N("amt", "幅", 6, 0, 80, 0.5), N("angle", "角度", 0, -180, 180, 1)] },
  glitch: { label: "グリッチ", group: "ゆがみ", params: [N("amt", "強さ", 0.6, 0, 2), N("speed", "速さ", 12, 1, 30, 1)] },
  displace: { label: "ゆらぎ", group: "ゆがみ", params: [N("amt", "強さ", 24, 0, 300, 1), N("size", "大きさ", 180, 10, 900, 5), N("speed", "速さ", 0.4, 0, 4)] },
  wave: { label: "波", group: "ゆがみ", params: [N("amt", "高さ", 14, 0, 200, 1), N("len", "波長", 260, 20, 1600, 5), N("speed", "速さ", 3, 0, 20, 0.1), N("angle", "角度", 90, -180, 180, 1)] },
  lens: { label: "レンズ", group: "ゆがみ", params: [N("amt", "ふくらみ", 0.12, -0.8, 1.2), N("ca", "色収差", 0.02, 0, 0.2, 0.002)] },
  pixelate: { label: "モザイク", group: "ゆがみ", params: [N("size", "大きさ", 18, 1, 200, 1)] },
  mirror: { label: "鏡・万華鏡", group: "ゆがみ", params: [N("n", "枚数（1=左右）", 1, 1, 16, 1), N("angle", "向き", 0, -180, 180, 1), N("speed", "回る速さ", 0, -4, 4, 0.05), N("zoom", "寄り", 1, 0.2, 4, 0.05)] },
  goo: { label: "くっつく（液体）", group: "形", layerOnly: true, params: [N("r", "くっつく広さ", 18, 2, 90, 1), N("cut", "太り方", 0.5, 0.1, 0.9)] },
  outline: { label: "ふち", group: "形", layerOnly: true, params: [C("color", "色", "#ffffff"), N("w", "太さ", 10, 0, 60, 0.5)] },
  echo: { label: "残像", group: "形", layerOnly: true, params: [N("n", "枚数", 5, 1, 12, 1), N("gap", "間隔(秒)", 0.045, 0.01, 0.4, 0.005), N("fade", "薄まり方", 0.6, 0.1, 1), N("shrink", "小さくなり方", 1, 0.5, 1)] }
};
export function fxParam(f: Fx, k: string, t: number): number {
  const d = FX_DEFS[f.type]?.params.find((p) => p.k === k)?.def;
  return val(f[k] as never, t, typeof d === "number" ? d : 0);
}
const D = Math.PI / 180;

/** ぼかし。大きい半径は縮めた絵でぼかして、速さと滑らかさを両立する */
export function gaussian(g: GL, src: WebGLTexture, W: number, H: number, r: number): Target {
  const k = r > 40 ? 4 : r > 12 ? 2 : 1;
  const w = W / k, h = H / k;
  let a = g.target(w, h);
  g.draw("fx:copy", a, { A: src, al: 1 });
  for (let i = 0; i < 2; i++) {
    const b = g.target(w, h);
    g.draw("fx:gauss", b, { A: a.tex, dir: i ? [0, 1] : [1, 0], r: r / k });
    g.free(a); a = b;
  }
  return a;
}

/** 効果を1つ掛ける。src は使い終わったら戻す */
export function applyFx(g: GL, src: Target, f: Fx, pal: Palette, t: number, s: number): Target {
  if (f.on === false) return src;
  const W = src.w, H = src.h, P = (k: string) => fxParam(f, k, t);
  const def = (k: string) => FX_DEFS[f.type].params.find((p) => p.k === k)?.def as string;
  const col = (k: string) => resolve((f[k] as Color) || def(k), pal);
  const run = (key: string, u: Record<string, never> | Record<string, unknown>): Target => {
    const o = g.target(W, H);
    g.draw("fx:" + key, o, { A: src.tex, ...(u as Record<string, number>) });
    g.free(src);
    return o;
  };
  switch (f.type) {
    case "blur": { const r = P("r") * s; if (r < 0.3) return src; const b = gaussian(g, src.tex, W, H, r); const o = g.target(W, H); g.draw("fx:copy", o, { A: b.tex, al: 1 }); g.free(src, b); return o; }
    case "dirBlur": { const a = P("angle") * D, L = P("len") * s; return L < 0.5 ? src : run("dirBlur", { dir: [Math.cos(a) * L, -Math.sin(a) * L] }); }
    case "zoomBlur": return P("amt") < 0.002 ? src : run("zoomBlur", { ce: [P("cx"), 1 - P("cy")], amt: P("amt") });
    case "glow": {
      const amt = P("amt"); if (amt < 0.005) return src;
      const br = g.target(W, H); g.draw("fx:bright", br, { A: src.tex, thr: P("thr") });
      const b = gaussian(g, br.tex, W, H, P("r") * s), b2 = gaussian(g, br.tex, W, H, P("r") * 2.8 * s);
      const o1 = g.target(W, H), tint = gl3(col("color")), tk = P("tk");
      g.draw("fx:glowAdd", o1, { A: src.tex, B: b.tex, amt: amt * 0.5, tint, tk });
      const o = g.target(W, H); g.draw("fx:glowAdd", o, { A: o1.tex, B: b2.tex, amt: amt * 0.34, tint, tk });
      g.free(src, br, b, b2, o1); return o;
    }
    case "shadow": { const c = col("color"), b = gaussian(g, src.tex, W, H, Math.max(0.5, P("r") * s)); const o = g.target(W, H); g.draw("fx:shadow", o, { A: src.tex, B: b.tex, col: [...gl3(c), c[3]], off: [(P("x") * s) / W, (-P("y") * s) / H] }); g.free(src, b); return o; }
    case "outline": { const c = col("color"); return P("w") * s < 0.3 ? src : run("outline", { col: [...gl3(c), c[3]], w: P("w") * s }); }
    case "sweep": return run("sweep", { pos: P("pos"), w: P("w"), an: P("angle") * D, amt: P("amt"), col: gl3(col("color")) });
    case "rays": return P("amt") < 0.01 ? src : run("rays", { ce: [P("cx"), 1 - P("cy")], amt: P("amt"), len: P("len"), thr: P("thr"), col: gl3(col("color")) });
    case "film": { const br = g.target(W, H); g.draw("fx:bright", br, { A: src.tex, thr: 0.62 }); const b = gaussian(g, br.tex, W, H, P("r") * 0.45 * s), h = gaussian(g, br.tex, W, H, P("r") * 1.9 * s), o = g.target(W, H); g.draw("fx:film", o, { A: src.tex, B: b.tex, C: h.tex, hal: P("hal"), ton: P("tone"), cts: P("ct") }); g.free(src, br, b, h); return o; }
    case "reflect": return P("amt") < 0.01 ? src : run("reflect", { y0: 1 - P("y"), amt: P("amt"), rip: P("ripple"), fade: P("fade"), sp: P("speed"), sc: s });
    case "paint": return P("r") * s < 0.6 ? src : run("paint", { r: P("r") * s, amt: P("amt") });
    case "adjust": return run("adjust", { ex: P("ex"), br: P("br"), ct: P("ct"), sa: P("sa"), hu: P("hu") * D, tp: P("tp") });
    case "duotone": { const m = f.mid as string; return run("duotone", { dk: gl3(col("dark")), lt: gl3(col("light")), md: m ? gl3(resolve(m, pal)) : [0, 0, 0], useM: m ? 1 : 0, mixk: P("mix") }); }
    case "tint": return run("tint", { col: gl3(col("color")), amt: P("amt") });
    case "vignette": return run("vignette", { amt: P("amt"), sz: P("size"), col: gl3(col("color")) });
    case "posterize": return run("posterize", { n: Math.max(1, P("n")) });
    case "grain": return run("grain", { amt: P("amt"), sz: Math.max(1, P("size") * s) });
    case "halftone": return run("halftone", { sz: Math.max(2.5, P("size") * s), an: P("angle") * D, ink: gl3(col("ink")), pap: gl3(col("paper")), useCol: f.color ? 1 : 0, mixk: P("mix") });
    case "riso": return run("riso", { amt: P("amt"), sh: P("shift") * s, gr: P("grain"), sc: s });
    case "roughen": return run("roughen", { amt: P("amt"), sz: Math.max(1, P("size")), sp: P("speed"), sc: s });
    case "paper": return run("paper", { amt: P("amt"), sz: P("size") * s });
    case "scanlines": return run("scanlines", { amt: P("amt"), gap: Math.max(2, P("gap") * s) });
    case "rgbShift": { const a = P("angle") * D, k = P("amt") * s; return k < 0.2 ? src : run("rgbShift", { dir: [Math.cos(a) * k, -Math.sin(a) * k] }); }
    case "glitch": return run("glitch", { amt: P("amt"), sp: P("speed") });
    case "displace": return run("displace", { amt: P("amt") * s, sz: P("size") * s, sp: P("speed") });
    case "wave": return run("wave", { amt: P("amt") * s, len: P("len") * s, sp: P("speed"), an: P("angle") * D });
    case "lens": return run("lens", { amt: P("amt"), ca: P("ca") });
    case "pixelate": return run("pixelate", { sz: P("size") * s });
    case "mirror": return run("mirror", { n: Math.round(P("n")), an: P("angle") * D + t * P("speed"), zm: Math.max(0.05, P("zoom")) });
    case "goo": { const r = P("r") * s; if (r < 0.5) return src; const b = gaussian(g, src.tex, src.w, src.h, r), o = g.target(src.w, src.h); g.draw("fx:goo", o, { A: b.tex, cut: 1 - P("cut"), sm: 0.06 }); g.free(b, src); return o; }
    default: return src;
  }
}
