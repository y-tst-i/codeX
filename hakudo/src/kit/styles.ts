import type { Layer } from "../engine/types";
import { MORE_STYLES } from "./styles2";
import { box, circ, flat, inset, keys, line, on, steps, to, txt, type Box, type C, type Ground, type Style } from "./core";

const label = (c: C, k: Ground, text: string, x: number, y: number, align: "left" | "center" | "right", size: number, delay: number, o = {}) =>
  c.L("text", { text, x, y, ax: align === "left" ? 0 : align === "center" ? 0.5 : 1, ay: 0.5, align, size, font: "$body", weight: 700, color: k.fg, ls: 0.04, width: 0, tin: { type: "maskUp", by: "line", dur: 0.5, delay }, ...o });
const pick = <T,>(a: T[], v: number): T => a[((v % a.length) + a.length) % a.length]!;
const gen = (c: C, g: string, colors: string[], o = {}): Layer => c.L("gen", { gen: g as never, colors, depth: 0, ...o });

/* ================= 国際様式 ================= */
const swiss: Style = {
  id: "swiss", label: "国際様式", desc: "赤・黒・白と大きな文字。格子に沿った、迷いのない組み方。企業紹介、作品集、展示の告知に。",
  heroes: ["四分円と丸の組み合わせ（模様）", "四分円・丸・三角の組み合わせ（模様）", "三角・横線・四分円の組み合わせ（模様）", "横線と四分円の組み合わせ（模様）"],
  palette: { bg: "#f3f3f1", fg: "#0e0e10", a: "#e4002b", b: "#0e0e10", c: "#ffffff", d: "#b9bab6" }, fonts: { head: "Zen Kaku Gothic New", body: "Zen Kaku Gothic New", num: "Archivo", headWeight: 900, bodyWeight: 500 },
  alts: [{ name: "青", palette: { bg: "#f1f3f5", fg: "#0c1020", a: "#1240ff", b: "#0c1020", c: "#ffffff", d: "#b4bac4" } }, { name: "橙", palette: { bg: "#f5f4f0", fg: "#141210", a: "#ff5200", b: "#141210", c: "#ffffff", d: "#c0bcb4" } }, { name: "緑", palette: { bg: "#f0f3ef", fg: "#0d1410", a: "#00803e", b: "#0d1410", c: "#ffffff", d: "#b2bab4" } }],
  ace: "clean", bpm: 124, finish: [], trans: [{ type: "push", dir: "u", dur: 0.55, ease: "inOutExpo", lead: 0.5 }, { type: "cut" }, { type: "wipe", dir: "l", dur: 0.5, ease: "inOutExpo", lead: 0.5 }, { type: "cut" }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [], fg: "$fg", ac: "$a", sub: "$fg/0.72" },
    { bg: "$a", layers: [], fg: "#ffffff", ac: "on($a:$fg)", sub: "#ffffff/0.88", dark: true },
    { bg: "$fg", layers: [], fg: "#ffffff", ac: "on($fg:$a)", sub: "#ffffff/0.76", dark: true },
    { bg: "#ffffff", layers: [0.25, 0.5, 0.75].map((u, i) => c.L("shape", { shape: "rect", x: c.w * u, y: 0, ay: 0, w: Math.max(1.5, c.U * 0.0015), h: to(0, c.h, i * 0.08, 0.9), fill: "$fg/0.16", depth: 0 })), fg: "$fg", ac: "$a", sub: "$fg/0.72" }
  ], v),
  head: () => ({ ls: -0.035, lh: 1.06, tsume: 0.75, tin: { type: "maskUp", by: "char", dur: 0.65, gap: 0.022, ease: "outExpo" }, tout: { type: "maskUp", by: "line", dur: 0.28, gap: 0.03 } }),
  kick: (c, k, text, x, y, al, size, d) => [
    ...(al === "center" ? [] : [line(c, al === "left" ? x : x - size * 9, y - size * 1.05, size * 9, Math.max(3, size * 0.14), k.fg, d, {})]),
    label(c, k, text, x, y, al, size, d + 0.12, { ls: 0.01 })
  ],
  hero: (c, k, b, v) => {
    // 円・四半円・帯を正方形の升に入れ、拍で回す
    const n = b[2] > b[3] * 1.3 ? 3 : 2, m = b[3] > b[2] * 1.3 ? 3 : 2, s = Math.min(b[2] / n, b[3] / m), x0 = b[0] + (b[2] - s * n) / 2, y0 = b[1] + (b[3] - s * m) / 2, out: Layer[] = [];
    const fg = k.dark ? "#ffffff" : "$fg", ac = k.ac, set = [fg, ac, "$d", fg, ac, ac];
    for (let i = 0; i < n * m; i++) {
      const x = x0 + (i % n) * s + s / 2, y = y0 + Math.floor(i / n) * s + s / 2, q = (i * 5 + v * 3) % 7, col = set[(i * 2 + v) % set.length]!, dl = i * 0.06, rot = steps([0, 90, 90, 180, 180, 270, 270, 360].map((a) => a * (i % 2 ? 1 : -1)), c.b, 0.42, "outExpo");
      if (q === 6) continue;
      const base = { x, y, w: s, h: s, fill: col, in: { type: "scale", dur: 0.5, delay: dl, ease: "outExpo" } as const };
      if (q === 0 || q === 3) out.push(c.L("shape", { ...base, shape: "quarter", rot }));
      else if (q === 1) out.push(c.L("shape", { ...base, shape: "ellipse" }));
      else if (q === 2) out.push(c.L("shape", { ...base, shape: "rect", h: s / 6, y: y - s * (5 / 12), rot: 0, repeat: { n: 3, dy: s / 3 } }));
      else if (q === 4) out.push(c.L("shape", { ...base, shape: "triangle", rot }));
      else out.push(c.L("shape", { ...base, shape: "arc", w: s * 0.76, h: s * 0.76, fill: null, stroke: { color: col, w: s * 0.24, cap: "butt" }, arc: { from: 0, to: to(0, 270, dl, 0.9) }, in: undefined, rot }));
    }
    return out;
  },
  card: (c, k, b, d) => [line(c, b[0], b[1], b[2], Math.max(4, c.U * 0.006), k.fg, d)],
  num: () => ({ weight: 800, ls: -0.05 }), dw: [0.626, 0.318], mood: "tunnel",
  s: { title: "hit_title", move: "swish_flick", pop: "tick_wood", data: "tick", trans: ["whoosh_fast", "swoosh_in"], end: "boom_short", hit: "kick_deep" }
};

/** 両端がなだらかに消える山なみ */
const RANGE = "M0 100C10 99 14 86 22 74C28 65 31 61 36 68C41 75 44 60 50 42C54 30 57 24 61 32C66 43 69 58 74 62C79 66 82 78 88 90C92 97 96 99 100 100Z", RANGE2 = "M0 100C8 98 13 88 19 70C24 55 28 44 33 50C39 58 43 74 50 72C57 70 60 52 66 46C72 41 76 60 82 76C87 90 93 99 100 100Z";
/* ================= 活版・明朝 ================= */
const mincho: Style = {
  id: "mincho", label: "活版・縦組み", desc: "明朝の縦組みと余白。藍と朱だけの静かな画面。宿、和菓子、工芸、式典に。",
  heroes: ["大きな日と、かすむ山", "波と、小さな日", "墨で描いた輪と花びら", "青海波を詰めた丸（模様）"],
  palette: { bg: "#e2e5e2", fg: "#1b2230", a: "#2c4a74", b: "#8d9f6d", c: "#e3c0c4", d: "#b93a2b" }, fonts: { head: "Shippori Mincho B1", body: "Shippori Mincho B1", num: "Bodoni Moda", headWeight: 700, bodyWeight: 500 },
  alts: [{ name: "松葉", palette: { bg: "#e4e6dd", fg: "#1c241e", a: "#3c5a44", b: "#b59a55", c: "#d9d3b4", d: "#b4442c" } }, { name: "夜", palette: { bg: "#171c28", fg: "#e6e6df", a: "#8fa8cf", b: "#a8a27a", c: "#4a3f52", d: "#d3563f" } }, { name: "桜", palette: { bg: "#efe3e4", fg: "#2c2030", a: "#8a4c66", b: "#9aa77f", c: "#e5b3bd", d: "#b23a3a" } }],
  ace: "elegant", bpm: 80, finish: [{ type: "paper", amt: 0.55 }, { type: "roughen", amt: 0.7, size: 6 }], trans: [{ type: "ink", dur: 1.4, ease: "inOut", lead: 0.4 }, { type: "fade", dur: 1.1, ease: "inOut", lead: 0.5 }, { type: "softWipe", dir: "l", dur: 1.4, ease: "inOut", lead: 0.5 }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [], fg: "$fg", ac: "$d", sub: "$fg/0.8" },
    { bg: "$a", layers: [gen(c, "scales", ["$a", "#ffffff"], { opacity: 0.13, p1: 0.2 })], fg: "#f4f3ee", ac: "$c", sub: "#f4f3ee/0.86", dark: true },
    { bg: "$bg", layers: [gen(c, "mesh", ["$bg", "$c", "$bg", "$bg"], { speed: 0.4, opacity: 0.8 })], fg: "$fg", ac: "$d", sub: "$fg/0.8" }
  ], v),
  head: () => ({ ls: 0.08, lh: 1.7, tsume: 0, tin: { type: "blur", by: "char", dur: 1.3, gap: 0.09, ease: "outCubic" }, tout: { type: "fade", by: "all", dur: 0.5 } }),
  body: () => ({ lh: 2, ls: 0.05, tsume: 0, tin: { type: "fade", by: "line", dur: 1.1, gap: 0.25, delay: 0.9 } }),
  kick: (c, _k, text, x, y, al, size, d) => {
    // 朱の落款
    if ([...text].length > 4) { const q = size * 0.8, tw = [...text].length * size * 1.02, x0 = al === "left" ? x : al === "right" ? x - tw - q * 1.6 : x - (tw + q * 1.6) / 2; return [c.L("shape", { shape: "rect", x: x0 + q / 2, y, w: q, h: q, fill: "$d", in: { type: "stamp", dur: 0.35, delay: d + 0.3 } }), label(c, _k, text, x0 + q * 1.6, y, "left", size, d + 0.4, { font: "$head", weight: 600, tin: { type: "fade", by: "char", dur: 0.7, gap: 0.05, delay: d + 0.4 } })]; }
    const t = text, n = [...t].length, s = size * 2.3, cx = al === "left" ? x + s / 2 : al === "right" ? x - s / 2 : x;
    return [c.L("shape", { shape: "rect", x: cx, y, w: s, h: n > 2 ? s : s * 1.15, r: s * 0.08, fill: "$d", in: { type: "stamp", dur: 0.35, delay: d + 0.5 }, fx: [{ type: "roughen", amt: 3, size: 8 }] }),
      txt(c, n > 2 ? t.slice(0, 2) + "\n" + t.slice(2) : t, [cx - s / 2, y - s / 2, s, s], n > 2 ? s * 0.36 : s * 0.44, { font: "$head", weight: 800, color: "#ffffff", align: "center", vertical: true, lh: 1.08, fit: false, width: 0, in: { type: "stamp", dur: 0.35, delay: d + 0.5 } })];
  },
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, q = v % 4, ink = k.dark ? "#ffffff" : "$a";
    if (q === 0) return [
      circ(c, cx, cy - s * 0.06, s * 0.74, k.dark ? "$c" : "$d", { depth: 0.35, in: { type: "iris", dur: 1.6, ease: "inOut" } }),
      c.L("shape", { shape: "path", d: RANGE2, vb: [100, 100], x: cx + s * 0.06, y: cy + s * 0.27, w: s * 1.24, h: s * 0.36, fill: { type: "linear", angle: 90, stops: [[0, k.dark ? "#ffffff/0.75" : "$a/0.9"], [1, k.dark ? "#ffffff/0.05" : "$a/0.06"]] }, depth: 0.7, in: { type: "rise", dur: 1.8, delay: 0.4 } }),
      c.L("shape", { shape: "path", d: RANGE, vb: [100, 100], x: cx - s * 0.05, y: cy + s * 0.35, w: s * 1.16, h: s * 0.3, fill: { type: "linear", angle: 90, stops: [[0, k.dark ? "#ffffff/0.95" : "$fg/0.95"], [1, k.dark ? "#ffffff/0.05" : "$fg/0.05"]] }, depth: 1, in: { type: "rise", dur: 1.8, delay: 0.7 } })
    ];
    if (q === 1) return [c.L("shape", { shape: "wave", x: cx, y: cy - s * 0.24, w: w * 1.1, h: s * 0.09, n: 3, wobble: 0.6, fill: null, stroke: { color: ink, w: Math.max(2, s * 0.006) }, repeat: { n: 9, dy: s * 0.06, fade: 0.86, gap: 0.12 }, in: { type: "wipeR", dur: 2, ease: "inOut" } }), circ(c, cx + w * 0.22, cy - s * 0.3, s * 0.22, "$d", { depth: 0.35, in: { type: "fade", dur: 1.4, delay: 0.4 } })];
    if (q === 2) return [c.L("shape", { shape: "ellipse", x: cx, y: cy, w: s * 0.82, h: s * 0.82, fill: null, stroke: { color: ink, w: s * 0.055 }, trim: { from: 0.02, to: to(0.02, 0.93, 0.1, 1.9, "inOut") }, rot: -60, fx: [{ type: "roughen", amt: 9, size: 26 }] }), c.L("particles", { kind: "petals", x: cx, y: cy, w, h, n: 16, size: s * 0.028, colors: ["$c", "$d/0.8"], speed: 0.7 })];
    return [c.L("gen", { gen: "scales", colors: ["$bg", ink], x: cx, y: cy, w: s * 0.8, h: s * 0.8, r: s * 0.4, p1: 0.24, in: { type: "iris", dur: 1.6, ease: "inOut" } })];
  },
  card: (c, k, b, d) => [line(c, b[0], b[1], b[2], Math.max(1.5, c.U * 0.0018), k.fg + (k.fg.includes("/") ? "" : "/0.5"), d)],
  num: () => ({ weight: 500, ls: -0.01 }), dw: [0.63, 0.24], dim: "$bg", mood: "print",
  s: { title: "sting_soft", move: "swish_soft", pop: "drop", data: "tick_wood", trans: ["whoosh_cloth", "page"], end: "k_bell", hit: "boom_wide" }
};

/* ================= 孔版（リソグラフ） ================= */
const riso: Style = {
  id: "riso", label: "リソグラフ", desc: "2色の版がずれて重なる印刷の質感。催し、店、雑誌、飲食の告知に。",
  heroes: ["重なる2色の丸と、波・星（模様）", "大きな花", "湯気の立つ椀", "色紙を重ねた丸（模様）"],
  palette: { bg: "#f5f0e4", fg: "#1f3a9e", a: "#ff4d6b", b: "#2548c4", c: "#ffce2b", d: "#0fa37f" }, fonts: { head: "Dela Gothic One", body: "Zen Maru Gothic", num: "Bowlby One", headWeight: 400, bodyWeight: 700 },
  alts: [{ name: "緑と橙", palette: { bg: "#f4f0e2", fg: "#0b5d4a", a: "#ff6a2b", b: "#0b7a5e", c: "#ffd84a", d: "#3a55c9" } }, { name: "紫と黄", palette: { bg: "#f6f1e6", fg: "#4a2a84", a: "#ff7a3c", b: "#6a3fb8", c: "#ffd11f", d: "#1c9c8c" } }],
  ace: "pop", bpm: 100, finish: [{ type: "riso", amt: 0.8, shift: 3.4, grain: 0.9 }], trans: [{ type: "print", dir: "l", dur: 0.8, ease: "inOut", lead: 0.5 }, { type: "cut" }, { type: "bands", dir: "l", dur: 0.8, lead: 0.5 }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [], fg: "$fg", ac: "$a", sub: "$fg/0.92" },
    { bg: "$c", layers: [gen(c, "dots", ["$c", "$a/1"], { opacity: 0.22, p1: 0.03, p3: 1 })], fg: "$fg", ac: "$a", sub: "$fg" },
    { bg: "$a", layers: [gen(c, "stripes", ["$a", "$c"], { opacity: 0.2, p1: 0.05, angle: 45, speed: 0.4 })], fg: "$bg", ac: "$c", sub: "$bg", dark: true },
    { bg: "$b", layers: [gen(c, "dots", ["$b", "$bg"], { opacity: 0.16, p1: 0.04 })], fg: "$bg", ac: "$c", sub: "$bg", dark: true }
  ], v),
  head: (c) => ({ ls: -0.02, lh: 1.14, tsume: 0.6, tin: { type: "pop", by: "char", dur: 0.5, gap: 0.035 }, tout: { type: "drop", by: "char", dur: 0.25, gap: 0.01 }, loop: { type: "wiggle", amt: 0.18, speed: 0.4, phase: c.i } }),
  body: () => ({ weight: 700 }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, text, x, y, al, size * 1.05, d, { weight: 900, color: k.dark ? "$b" : "$bg", box: { color: k.dark ? "$c" : "$a", px: 0.7, py: 0.34, r: 0.6 }, rot: -2, tin: undefined, in: { type: "pop", dur: 0.45, delay: d } })],
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, q = v % 4, mul = k.dark ? ("screen" as const) : ("multiply" as const), A = k.dark ? "$c" : "$a", B = k.dark ? "$bg" : "$b";
    if (q === 0) return [
      circ(c, cx - s * 0.15, cy - s * 0.06, s * 0.62, A, { blend: mul, in: { type: "pop", dur: 0.6 }, loop: { type: "float", amt: 1.4 } }),
      circ(c, cx + s * 0.17, cy + s * 0.06, s * 0.52, "$c", { blend: mul, in: { type: "pop", dur: 0.6, delay: 0.1 }, loop: { type: "float", amt: 1.4, phase: 0.4 } }),
      c.L("shape", { shape: "wave", x: cx, y: cy + s * 0.3, w: s * 1.02, h: s * 0.07, n: 5, fill: null, stroke: { color: B, w: s * 0.03 }, blend: mul, repeat: { n: 3, dy: s * 0.075 }, in: { type: "wipeR", dur: 0.7, delay: 0.25 } }),
      c.L("shape", { shape: "burst", x: cx + s * 0.32, y: cy - s * 0.33, w: s * 0.24, h: s * 0.24, n: 14, inner: 0.55, fill: B, blend: mul, in: { type: "spin", dur: 0.6, delay: 0.3 }, loop: { type: "spin", amt: 0.5 } })
    ];
    if (q === 1) return [
      // 花
      c.L("shape", { shape: "leaf", x: cx, y: cy, w: s * 0.3, h: s * 0.3, ax: 0.5, ay: 0.5, fill: A, blend: mul, repeat: { n: 8, radial: s * 0.27, rot: to(-60, 0, 0, 1.2) }, in: { type: "scale", dur: 0.8 }, loop: { type: "spin", amt: 0.25 } }),
      circ(c, cx, cy, s * 0.32, "$c", { blend: mul, in: { type: "pop", dur: 0.5, delay: 0.3 }, loop: { type: "beat", amt: 1 } }),
      c.L("shape", { shape: "ellipse", x: cx, y: cy, w: s * 0.035, h: s * 0.035, fill: B, repeat: { n: 12, radial: s * 0.1 }, in: { type: "pop", dur: 0.5, delay: 0.5 } })
    ];
    if (q === 2) return [
      // 鉢と湯気のような形
      c.L("gen", { gen: "dots", colors: [k.dark ? "$b" : "$bg", A], x: cx, y: cy, w: s * 0.86, h: s * 0.86, r: s * 0.43, p1: 0.045, p3: 1, blend: mul, in: { type: "scale", dur: 0.7 } }),
      c.L("shape", { shape: "path", d: "M8 30H92C92 66 74 84 50 84C26 84 8 66 8 30ZM30 90H70V97H30Z", vb: [100, 100], x: cx, y: cy + s * 0.14, w: s * 0.66, h: s * 0.6, fill: B, blend: mul, in: { type: "rise", dur: 0.6, delay: 0.15 } }),
      c.L("shape", { shape: "path", d: "M20 100C0 75 40 60 20 35C8 18 22 6 26 0", vb: [40, 100], x: cx - s * 0.1, y: cy - s * 0.22, w: s * 0.09, h: s * 0.26, fill: null, stroke: { color: B, w: s * 0.03 }, trim: { to: keys([0, 0], [0.4, 0, "outCubic"], [1.1, 1]) }, repeat: { n: 3, dx: s * 0.13, gap: 0.12 }, loop: { type: "sway", amt: 0.6 } })
    ];
    return [
      // 鳥と太陽のような記号
      circ(c, cx, cy, s * 0.72, "$c", { blend: mul, in: { type: "scale", dur: 0.7 } }),
      c.L("shape", { shape: "quarter", x: cx - s * 0.13, y: cy + s * 0.02, w: s * 0.44, h: s * 0.44, fill: A, blend: mul, rot: steps([0, 90, 180, 270, 360], c.b * 2, 0.4), in: { type: "pop", dur: 0.5, delay: 0.15 } }),
      c.L("shape", { shape: "quarter", x: cx + s * 0.16, y: cy - s * 0.12, w: s * 0.32, h: s * 0.32, fill: B, blend: mul, rot: steps([180, 90, 0, -90, -180], c.b * 2, 0.4), in: { type: "pop", dur: 0.5, delay: 0.25 } })
    ];
  },
  card: (c, k, b, d) => [box(c, b, k.dark ? "$bg/0.14" : "$c", { r: c.U * 0.02, blend: k.dark ? "normal" : "multiply", in: { type: "pop", dur: 0.45, delay: d } })],
  num: () => ({ weight: 400, ls: -0.02 }), dw: [0.772, 0.379], dim: "$bg", mood: "metaball",
  s: { title: "pop_pluck", move: "swish_soft", pop: "pop_soft", data: "pluck", trans: ["card", "tear"], end: "bell_shop", hit: "clap_hands" }
};

/* ================= 映画 ================= */
const cinema: Style = {
  id: "cinema", label: "映画の予告", desc: "闇・煙・細い光と、字間を広く取った明朝。予告、記念映像、会の冒頭に。",
  heroes: ["日食", "金の細い輪と、舞うちり", "光をうけて溶ける玉（模様）"],
  palette: { bg: "#0b0c0f", fg: "#ece8df", a: "#d8964a", b: "#1f4650", c: "#6d2f22", d: "#8d9698" }, fonts: { head: "Zen Old Mincho", body: "Zen Old Mincho", num: "Bodoni Moda", headWeight: 700, bodyWeight: 500 },
  alts: [{ name: "冷たい", palette: { bg: "#090c12", fg: "#e6ebf0", a: "#9fc3d8", b: "#1a3350", c: "#2a2f45", d: "#7f8c98" } }, { name: "赤", palette: { bg: "#0e0909", fg: "#f0e6e0", a: "#d6402e", b: "#3a1414", c: "#5a2418", d: "#8f8580" } }],
  ace: "cinema", bpm: 90, finish: [{ type: "lens", amt: 0.03, ca: 0.012 }, { type: "vignette", amt: 0.55, size: 0.5 }, { type: "grain", amt: 0.42, size: 1.8 }], trans: [{ type: "dip", color: "#000000", dur: 0.9, ease: "linear", lead: 0.5 }, { type: "leak", dur: 1, ease: "linear", lead: 0.5, colors: ["$a", "$c"] }, { type: "fade", dur: 0.9, lead: 0.5 }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [gen(c, "smoke", ["#050608", "$b", "$bg", "$a"], { speed: 0.55, opacity: 0.62, scale0: 1.5, seed: 3 + c.i })], fg: "$fg", ac: "$a", sub: "$fg/0.8", dark: true },
    { bg: "$bg", layers: [gen(c, "leak", ["#000000", "$c", "$b", "$a"], { speed: 0.35, opacity: 0.5, seed: 9 + c.i }), c.L("particles", { kind: "dust", colors: ["$a", "$fg"], n: 70, size: c.U * 0.012, depth: 1.5, x: c.w / 2, y: c.h / 2 })], fg: "$fg", ac: "$a", sub: "$fg/0.8", dark: true },
    { bg: "#050608", layers: [gen(c, "radial", ["$b", "#0a1418", "#050608"], { p3: 0.8, p2: 0.32 })], fg: "$fg", ac: "$a", sub: "$fg/0.8", dark: true }
  ], v),
  head: (c) => ({ ls: keys([0, 0.1, "out"], [Math.max(2, c.dur), 0.2]), lh: 1.55, tsume: 0, tin: { type: "blur", by: "all", dur: 1.4, ease: "outCubic" }, tout: { type: "blur", by: "all", dur: 0.6 }, fx: [{ type: "glow", amt: 0.5, r: 30, thr: 0.4, tk: 0.5, color: "$a" }] }),
  body: () => ({ ls: 0.12, tsume: 0, lh: 1.9, tin: { type: "fade", by: "all", dur: 1.2, delay: 0.7 } }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, text, x, y, al, size * 0.98, d, { font: "$head", weight: 700, ls: 0.34, color: k.ac, tin: { type: "tracking", by: "all", dur: 1.4, delay: d } })],
  hero: (c, _k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, q = v % 3;
    if (q === 0) { // 日食
      const D = s * 0.62, z = keys([0, 0.96, "linear"], [c.dur + 2, 1.06]);
      return [
        c.L("shape", { shape: "ellipse", x: cx, y: cy, w: D * 2.1, h: D * 2.1, fill: { type: "radial", stops: [[0, "$a/0.95"], [0.44, "$a/0.85"], [0.52, "$a/0.34"], [0.7, "$a/0.09"], [1, "$a/0"]] }, blend: "screen", scale: z, in: { type: "fade", dur: 2.4 } }),
        c.L("shape", { shape: "ellipse", x: cx, y: cy, w: D * 1.03, h: D * 1.03, fill: "#fff1dc", scale: z, in: { type: "fade", dur: 2 }, fx: [{ type: "glow", amt: 1.3, r: 50, thr: 0.3, tk: 0.4, color: "$a" }] }),
        circ(c, keys([0, cx - D * 0.05, "linear"], [c.dur + 2, cx - D * 0.008]) as never, keys([0, cy + D * 0.03, "linear"], [c.dur + 2, cy + D * 0.004]) as never, D, "#040506", { scale: z })
      ];
    }
    if (q === 1) return [
      circ(c, cx, cy, s * 0.72, null, { stroke: { color: "$a", w: Math.max(2, s * 0.006) }, trim: { from: keys([0, 0.5, "inOut"], [2, 0]), to: keys([0, 0.5, "inOut"], [2, 1]) }, fx: [{ type: "glow", amt: 1.6, r: 40, thr: 0.1, tk: 0.3, color: "$a" }] }),
      c.L("shape", { shape: "ellipse", x: cx, y: cy, w: s * 0.72, h: s * 0.72, fill: { type: "radial", stops: [[0, "$a/0"], [0.8, "$a/0.03"], [1, "$a/0.22"]] }, in: { type: "fade", dur: 2, delay: 0.8 } })
    ];
    return [c.L("solid", { kind: "blob", mat: "chrome", light: "sunset", colors: ["$a"], x: cx, y: cy, w: s, h: s, turn: { y: 12, x: 5 }, in: { type: "fade", dur: 1.5 } })];
  },
  card: (c, _k, b, d) => [line(c, b[0], b[1], b[2], Math.max(1.5, c.U * 0.002), "$a/0.7", d)],
  trim: (c) => (c.P ? [] : [box(c, [0, 0, c.w, c.h * 0.106], "#000000", { depth: 0 }), box(c, [0, c.h * 0.894, c.w, c.h * 0.106], "#000000", { depth: 0 })]),
  num: () => ({ weight: 500, ls: -0.01 }), dw: [0.63, 0.24], dim: "#0a0b0d", mood: "smoke", pad: (c) => (c.P ? [0, 0] : [c.h * 0.075, c.h * 0.075]),
  s: { title: "impact_deep", move: "whoosh_deep", pop: "k_metal", data: "tick_glass", trans: ["riser_snatch", "whoosh_deep"], end: "braam_hit", hit: "impact_classic" }
};

/* ================= ポップ商店 ================= */
const pop: Style = {
  id: "pop", label: "ポップ商店", desc: "黄色と赤、太い文字と集中線。セール、発売、キャンペーンに。",
  heroes: ["ギザギザの札（中は空。tune で言葉を足す）", "買い物袋", "値札（中は空）"],
  palette: { bg: "#ffdd00", fg: "#17130f", a: "#e6002d", b: "#0046ff", c: "#ffffff", d: "#00a651" }, fonts: { head: "Dela Gothic One", body: "M PLUS 1p", num: "Bowlby One", headWeight: 400, bodyWeight: 800 },
  alts: [{ name: "桃と水色", palette: { bg: "#ff8fb8", fg: "#1c1230", a: "#1f3bff", b: "#00b7c7", c: "#ffffff", d: "#ffe14a" } }, { name: "橙と紺", palette: { bg: "#ff8a00", fg: "#101a3a", a: "#e3002b", b: "#101a3a", c: "#ffffff", d: "#ffe14a" } }],
  ace: "sale", bpm: 150, finish: [], trans: [{ type: "diagonal", dur: 0.6, lead: 0.6, colors: ["$a", "$c"] }, { type: "cut" }, { type: "bands", dir: "l", dur: 0.6, lead: 0.6, colors: ["$a", "$b", "$c"] }, { type: "cut" }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [gen(c, "rays", ["$bg", "#ffffff", "$bg"], { opacity: 0.55, p1: 14, speed: 1.2, p3: 0 })], fg: "$fg", ac: "$a", sub: "$fg" },
    { bg: "$a", layers: [gen(c, "rays", ["$a", "#000000", "$a"], { p1: 18, speed: -1, opacity: 0.2 })], fg: "#ffffff", ac: "$bg", sub: "#ffffff", dark: true },
    { bg: "$b", layers: [gen(c, "dots", ["$b", "#ffffff"], { opacity: 0.16, p1: 0.05, p3: 1 })], fg: "#ffffff", ac: "$bg", sub: "#ffffff", dark: true },
    { bg: "#ffffff", layers: [gen(c, "stripes", ["#ffffff", "$bg"], { angle: 45, p1: 0.12, speed: 0.8 })], fg: "$fg", ac: "$a", sub: "$fg" }
  ], v),
  head: (c, k) => ({ ls: -0.03, lh: 1.12, tsume: 0.7, italic: 6, stroke: { color: k.dark ? "$fg" : "#ffffff", w: c.U * 0.022 }, extrude: { color: k.dark ? "$fg" : "$a", depth: c.U * 0.016, angle: 50 }, tin: { type: "stamp", by: "char", dur: 0.3, gap: 0.035 }, tout: { type: "pop", by: "all", dur: 0.18 } }),
  body: () => ({ weight: 800, tin: { type: "pop", by: "line", dur: 0.35, gap: 0.08, delay: 0.3 } }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, text, x, y, al, size * 1.12, d, { weight: 900, color: k.dark ? "$fg" : "#ffffff", box: { color: k.dark ? "$bg" : "$fg", px: 0.55, py: 0.28, r: 0.1 }, rot: -4, tin: undefined, in: { type: "stamp", dur: 0.25, delay: d } })],
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, q = v % 3, A = k.dark ? "$bg" : "$a";
    const star = (dx: number, dy: number, z: number, d: number, col: string) => c.L("shape", { shape: "star", x: cx + dx * s, y: cy + dy * s, w: z * s, h: z * s, fill: col, stroke: { color: "$fg", w: s * 0.012 }, in: { type: "spin", dur: 0.4, delay: d }, loop: { type: "beat", amt: 1.6 }, depth: 1.4 });
    if (q === 0) return [
      c.L("shape", { shape: "burst", x: cx + s * 0.02, y: cy + s * 0.025, w: s * 0.94, h: s * 0.94, n: 22, inner: 0.82, fill: "$fg", rot: steps([0, 8, 0, 8, 0, 8, 0, 8], c.b), in: { type: "pop", dur: 0.35 } }),
      c.L("shape", { shape: "burst", x: cx, y: cy, w: s * 0.94, h: s * 0.94, n: 22, inner: 0.82, fill: A, stroke: { color: "$fg", w: s * 0.014 }, rot: steps([0, 8, 0, 8, 0, 8, 0, 8], c.b), in: { type: "pop", dur: 0.35 } }),
      star(-0.42, -0.36, 0.2, 0.15, "#ffffff"), star(0.43, -0.28, 0.15, 0.22, "$b"), star(0.36, 0.4, 0.22, 0.29, "#ffffff")
    ];
    if (q === 1) return [
      // 買い物袋
      c.L("shape", { shape: "path", d: "M12 30H88L95 100H5Z", vb: [100, 100], x: cx, y: cy + s * 0.08, w: s * 0.66, h: s * 0.7, fill: A, stroke: { color: "$fg", w: s * 0.02 }, in: { type: "drop", dur: 0.4, ease: "outBack" }, loop: { type: "beat", amt: 0.8 } }),
      c.L("shape", { shape: "path", d: "M30 48V22A20 20 0 0 1 70 22V48", vb: [100, 100], x: cx, y: cy + s * 0.02, w: s * 0.66, h: s * 0.7, fill: null, stroke: { color: "$fg", w: s * 0.03 }, in: { type: "drop", dur: 0.4, ease: "outBack" }, loop: { type: "beat", amt: 0.8 } }),
      star(-0.38, -0.2, 0.18, 0.2, "#ffffff"), star(0.4, -0.05, 0.24, 0.28, "$b"), star(0.3, -0.38, 0.13, 0.34, "#ffffff")
    ];
    return [
      // 値札
      c.L("shape", { shape: "path", d: "M4 30L30 4H92A6 6 0 0 1 98 10V90A6 6 0 0 1 92 96H30L4 70ZM22 42A8 8 0 1 0 22 58A8 8 0 1 0 22 42Z", vb: [100, 100], x: cx, y: cy, w: s * 0.92, h: s * 0.62, fill: A, stroke: { color: "$fg", w: s * 0.018 }, rot: steps([-6, 4, -6, 4, -6, 4, -6, 4], c.b, 0.3), in: { type: "pop", dur: 0.35 } }),
      star(0.4, -0.34, 0.2, 0.2, "#ffffff"), star(-0.36, 0.34, 0.16, 0.28, "$b")
    ];
  },
  card: (c, _k, b, d) => [box(c, [b[0] + c.U * 0.012, b[1] + c.U * 0.014, b[2], b[3]], "$fg", { r: c.U * 0.02, in: { type: "pop", dur: 0.3, delay: d } }), box(c, b, "#ffffff", { r: c.U * 0.02, stroke: { color: "$fg", w: c.U * 0.006 }, in: { type: "pop", dur: 0.3, delay: d } })],
  num: () => ({ weight: 400 }), dw: [0.772, 0.379], dim: "#ffffff", mood: "waves", cardInk: () => ({ fg: "$fg", ac: "$a" }),
  s: { title: "hit_punch", move: "whoosh_fast", pop: "pop_cork", data: "coin", trans: ["whoosh_fast", "swish_zing"], end: "crash_bright", hit: "hit_crit" }
};

/* ================= 計器 ================= */
const tech: Style = {
  id: "tech", label: "計器・図面", desc: "明るい灰に方眼と等幅の数字。サービス紹介、技術、データの説明に。",
  heroes: ["数字の動く計器", "積み上がるブロック", "重なる4枚の層"],
  palette: { bg: "#e5e8e6", fg: "#0d1a19", a: "#ff4b14", b: "#0a6b60", c: "#c6cdc9", d: "#83918d" }, fonts: { head: "IBM Plex Sans JP", body: "IBM Plex Sans JP", num: "IBM Plex Mono", headWeight: 700, bodyWeight: 500 },
  alts: [{ name: "黄", palette: { bg: "#eceae0", fg: "#17170f", a: "#d9a800", b: "#44543a", c: "#d2cfc0", d: "#908d7c" } }, { name: "夜", palette: { bg: "#101616", fg: "#e4eae7", a: "#ff6a2e", b: "#4cc0ab", c: "#26312f", d: "#7b8a86" } }, { name: "青図", palette: { bg: "#1d4f9e", fg: "#f1f6fb", a: "#ffd23f", b: "#9cc5f2", c: "#2f62b3", d: "#a9c3e6" } }],
  ace: "tech", bpm: 128, finish: [], trans: [{ type: "tiles", dur: 0.7, lead: 0.5 }, { type: "slide", dir: "l", dur: 0.6, ease: "inOutExpo", lead: 0.5 }, { type: "blinds", dir: "l", dur: 0.6, lead: 0.5 }, { type: "cut" }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [gen(c, "grid", ["$bg", "$d"], { opacity: 0.5, p1: 0.083 })], fg: "$fg", ac: "$a", sub: "$fg/0.78" },
    { bg: "$fg", layers: [gen(c, "grid", ["$fg", "$b"], { opacity: 0.55, p1: 0.083 })], fg: "$bg", ac: "$a", sub: "$bg/0.8", dark: true },
    { bg: "$bg", layers: [gen(c, "topo", ["$bg", "$d", "$c"], { opacity: 0.55, p1: 14, speed: 0.6 })], fg: "$fg", ac: "$a", sub: "$fg/0.78" }
  ], v),
  head: () => ({ ls: -0.01, lh: 1.22, tsume: 0.45, tin: { type: "maskSide", by: "char", dur: 0.55, gap: 0.02 }, tout: { type: "fade", by: "all", dur: 0.2 } }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, `[ ${text} ]`, x, y, al, size * 0.86, d, { font: "$num", weight: 500, color: k.ac, tin: { type: "scramble", by: "char", dur: 0.3, gap: 0.025, delay: d } })],
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, q = v % 3, f = k.fg, lw = Math.max(1.5, s * 0.004);
    const ticks = (r: number, n: number, len: number, ww: number, col: string, sp: number) => c.L("shape", { shape: "rect", x: cx, y: cy, w: ww, h: len, fill: col, repeat: { n, radial: r, gap: 0.004 }, loop: { type: "spin", amt: sp }, in: { type: "fade", dur: 0.6 } });
    if (q === 0) return [
      ticks(s * 0.44, 120, s * 0.022, lw, f, 0.12), ticks(s * 0.44, 12, s * 0.045, lw * 2, k.ac, 0.12),
      c.L("shape", { shape: "arc", x: cx, y: cy, w: s * 0.74, h: s * 0.74, fill: null, stroke: { color: k.ac, w: s * 0.035, cap: "butt" }, arc: { from: 0, to: steps([0, 120, 190, 250, 300, 290, 310, 300], c.b, 0.5, "outExpo") }, rot: -140 }),
      c.L("shape", { shape: "arc", x: cx, y: cy, w: s * 0.58, h: s * 0.58, fill: null, stroke: { color: f, w: s * 0.012, cap: "butt", dash: [s * 0.012, s * 0.012] }, arc: { from: 0, to: to(0, 300, 0.2, 1.4) }, rot: 30, loop: { type: "spin", amt: -0.4 } }),
      c.L("text", { text: "{n}", count: { from: 0, to: 98.4, dec: 1, dur: 1.8 }, font: "$num", weight: 600, size: s * 0.15, color: f, x: cx, y: cy - s * 0.01, align: "center" }),
      c.L("text", { text: "SYNC / 拍", font: "$num", weight: 500, size: s * 0.035, color: k.sub, x: cx, y: cy + s * 0.11, align: "center" })
    ];
    if (q === 1) return [
      c.L("solid", { kind: "grid", mat: "satin", light: "soft", colors: [k.dark ? "$b" : "$fg", "$a", "$b", "$c"], x: cx, y: cy, w: s * 1.15, h: s * 1.15, n: 6, tx: 32, ty: keys([0, 28, "outExpo"], [1.6, 45], [c.dur + 2, 56]), in: { type: "rise", dur: 0.8 } })
    ];
    return [
      c.L("solid", { kind: "stack", mat: "satin", light: "soft", colors: ["$fg", "$b", "$c", "$a"], x: cx, y: cy, w: s * 1.1, h: s * 1.1, n: 4, tx: 30, ty: keys([0, 10, "outExpo"], [1.6, 42], [c.dur + 2, 50]), in: { type: "rise", dur: 0.8 } }),
      line(c, cx + s * 0.3, cy - s * 0.24, s * 0.2, lw, f, 0.5), line(c, cx + s * 0.3, cy + s * 0.2, s * 0.2, lw, f, 0.65)
    ];
  },
  card: (c, k, b, d) => [box(c, b, k.dark ? "$bg/0.07" : "#ffffff/0.72", { r: c.U * 0.006, stroke: { color: k.dark ? "$bg/0.3" : "$fg/0.32", w: Math.max(1.5, c.U * 0.0018) }, in: { type: "wipeR", dur: 0.5, delay: d } })],
  trim: (c, k) => {
    const m = c.M * 0.62, s = c.U * 0.024, w = Math.max(1.5, c.U * 0.002);
    return [...([[m, m], [c.w - m, m], [m, c.h - m], [c.w - m, c.h - m]] as const).map(([x, y]) => c.L("shape", { shape: "plus", x, y, w: s, h: s, inner: w / s, fill: k.fg, depth: 0, in: { type: "spin", dur: 0.5 } })),
      ...(c.P ? [] : [c.L("text", { text: `HKD-${String(c.i + 1).padStart(3, "0")}`, font: "$num", weight: 500, size: c.U * 0.018, color: k.sub, x: c.w - m - s, y: m, ax: 1, align: "right", depth: 0, tin: { type: "scramble", by: "char", dur: 0.4 } })])];
  },
  num: () => ({ weight: 600, ls: -0.05 }), dw: [0.6, 0.6], dim: "$c", mood: "topo",
  s: { title: "glitch_data", move: "swish_flick", pop: "tap_tone", data: "tick", trans: ["scroll", "swish_flick"], end: "confirm", hit: "boom_deep" }
};

/* ================= 切り紙 ================= */
const kami: Style = {
  id: "kami", label: "切り紙", desc: "色紙を重ねた丸い形とやわらかい影。解説、子ども向け、暮らしの案内に。",
  heroes: ["土から出た芽", "家", "時計", "ふきだしとハート"],
  palette: { bg: "#a8d6dc", fg: "#1f333c", a: "#ee5f38", b: "#27787a", c: "#ffcf57", d: "#ffffff" }, fonts: { head: "Zen Maru Gothic", body: "Zen Maru Gothic", num: "Figtree", headWeight: 900, bodyWeight: 700 },
  alts: [{ name: "夕方", palette: { bg: "#f6b98f", fg: "#3a2436", a: "#c93f55", b: "#5b4a86", c: "#ffe08a", d: "#ffffff" } }, { name: "森", palette: { bg: "#cfe0a8", fg: "#21362a", a: "#e2762f", b: "#2f6b48", c: "#f7d65a", d: "#ffffff" } }],
  ace: "warm", bpm: 108, finish: [{ type: "paper", amt: 0.7, size: 1.1 }], trans: [{ type: "slide", dir: "u", dur: 0.7, ease: "inOutQuint", lead: 0.5 }, { type: "iris", dur: 0.75, color: "$c", lead: 0.5 }, { type: "slide", dir: "l", dur: 0.7, ease: "inOutQuint", lead: 0.5 }],
  ground: (c, v) => {
    const sh = { color: "#0c2a33/0.28", blur: c.U * 0.02, x: 0, y: c.U * 0.006 }, u = c.U;
    const hill = (y: number, col: string, seed: number, dl: number, dep: number) => c.L("shape", { shape: "hill", x: c.w / 2, y: c.h - y, ay: 0, w: c.w * 1.3, h: y + c.h * 0.2, n: 6, seed, fill: col, shadow: sh, depth: dep, in: { type: "rise", dur: 0.9, delay: dl, amt: 3 } });
    return pick([
      { bg: "$bg", layers: [circ(c, c.w - u * 0.1, u * 0.08, u * 0.24, "$c", { shadow: sh, depth: 0.12, in: { type: "pop", dur: 0.6, delay: 0.1 } }), hill(u * 0.17, "$b", 4, 0.05, 0.3), hill(u * 0.09, "$c", 8, 0.13, 0.55)], fg: "$fg", ac: "$a", sub: "$fg" },
      { bg: "$c", layers: [c.L("shape", { shape: "blob", x: c.w * 1.02, y: c.h * 1.02, w: u * 0.62, h: u * 0.62, fill: "$a", shadow: sh, seed: 3, depth: 0.35, in: { type: "pop", dur: 0.7 } }), c.L("shape", { shape: "blob", x: -u * 0.03, y: -u * 0.04, w: u * 0.36, h: u * 0.36, fill: "$d", shadow: sh, seed: 6, depth: 0.35, in: { type: "pop", dur: 0.7, delay: 0.1 } })], fg: "$fg", ac: "$a", sub: "$fg" },
      { bg: "$b", layers: [c.L("shape", { shape: "cloud", x: c.w - u * 0.12, y: u * 0.11, w: u * 0.36, h: u * 0.22, fill: "$d", shadow: sh, depth: 0.35, in: { type: "left", dur: 0.8, amt: 2 }, loop: { type: "float" } }), hill(u * 0.1, "$bg", 12, 0.1, 0.55)], fg: "#ffffff", ac: "$c", sub: "#ffffff", dark: true }
    ], v);
  },
  head: () => ({ ls: 0, lh: 1.26, tsume: 0.45, tin: { type: "elastic", by: "char", dur: 0.9, gap: 0.035 }, tout: { type: "drop", by: "char", dur: 0.25, gap: 0.012 } }),
  body: () => ({ weight: 700, lh: 1.6 }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, text, x, y, al, size, d, { weight: 900, color: "$fg", box: { color: "$d", px: 0.9, py: 0.42, r: 1 }, shadow: { color: "#0c2a33/0.2", blur: size * 0.5, y: size * 0.12 }, tin: undefined, in: { type: "pop", dur: 0.5, delay: d } })],
  hero: (c, _k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, q = v % 4, sh = { color: "#0c2a33/0.3", blur: s * 0.05, x: 0, y: s * 0.018 };
    const disc = (col: string) => circ(c, cx, cy, s * 0.92, col, { shadow: sh, in: { type: "pop", dur: 0.6 } });
    if (q === 0) return [disc("$d"), // 芽
      c.L("shape", { shape: "path", d: "M50 100V44", vb: [100, 100], x: cx, y: cy + s * 0.06, w: s * 0.5, h: s * 0.56, fill: null, stroke: { color: "$b", w: s * 0.04 }, trim: { to: to(0, 1, 0.25, 0.7) } }),
      c.L("shape", { shape: "leaf", x: cx + s * 0.005, y: cy + s * 0.05, ax: 0, ay: 1, w: s * 0.27, h: s * 0.27, fill: "$b", shadow: sh, in: { type: "scale", dur: 0.6, delay: 0.6, ease: "outBack" }, loop: { type: "sway", amt: 1 } }),
      c.L("shape", { shape: "leaf", x: cx - s * 0.005, y: cy + s * 0.13, ax: 0, ay: 1, w: s * 0.22, h: s * 0.22, sx: -1, fill: "$c", shadow: sh, in: { type: "scale", dur: 0.6, delay: 0.75, ease: "outBack" }, loop: { type: "sway", amt: 1, phase: 0.5 } }),
      c.L("shape", { shape: "hill", x: cx, y: cy + s * 0.34, w: s * 0.6, h: s * 0.12, n: 5, seed: 2, fill: "$a", shadow: sh, in: { type: "rise", dur: 0.5, delay: 0.2 } })];
    if (q === 1) return [disc("$bg"), // 家
      c.L("shape", { shape: "rect", x: cx, y: cy + s * 0.12, w: s * 0.44, h: s * 0.34, fill: "$d", shadow: sh, in: { type: "rise", dur: 0.6, delay: 0.15 } }),
      c.L("shape", { shape: "triangle", x: cx, y: cy - s * 0.17, w: s * 0.6, h: s * 0.27, fill: "$a", shadow: sh, in: { type: "drop", dur: 0.6, delay: 0.35, ease: "outBounce" } }),
      c.L("shape", { shape: "rect", x: cx - s * 0.09, y: cy + s * 0.185, w: s * 0.12, h: s * 0.21, r: s * 0.015, fill: "$b", in: { type: "scale", dur: 0.4, delay: 0.6 } }),
      c.L("shape", { shape: "rect", x: cx + s * 0.1, y: cy + s * 0.08, w: s * 0.12, h: s * 0.12, r: s * 0.015, fill: "$c", in: { type: "scale", dur: 0.4, delay: 0.7 } })];
    if (q === 2) return [disc("$c"), // 時計
      circ(c, cx, cy, s * 0.7, "$d", { shadow: sh, in: { type: "pop", dur: 0.5, delay: 0.12 } }),
      c.L("shape", { shape: "rect", x: cx, y: cy, w: s * 0.018, h: s * 0.055, r: s * 0.01, fill: "$fg", repeat: { n: 12, radial: s * 0.285, gap: 0.02 } }),
      c.L("shape", { shape: "rect", x: cx, y: cy, ax: 0.5, ay: 0.92, w: s * 0.035, h: s * 0.2, r: s * 0.02, fill: "$fg", shadow: sh, rot: steps([-60, -30, 0, 30, 60, 90, 120, 150], c.b, 0.3) }),
      c.L("shape", { shape: "rect", x: cx, y: cy, ax: 0.5, ay: 0.94, w: s * 0.024, h: s * 0.29, r: s * 0.014, fill: "$a", shadow: sh, rot: steps([0, 90, 180, 270, 360, 450, 540, 630], c.b, 0.3) }),
      circ(c, cx, cy, s * 0.055, "$fg", {})];
    return [disc("$b"), // 吹き出しと心
      c.L("shape", { shape: "bubble", x: cx - s * 0.07, y: cy - s * 0.05, w: s * 0.5, h: s * 0.4, r: s * 0.1, fill: "$d", shadow: sh, in: { type: "pop", dur: 0.5, delay: 0.15 }, loop: { type: "float", amt: 0.8 } }),
      c.L("shape", { shape: "heart", x: cx - s * 0.07, y: cy - s * 0.085, w: s * 0.2, h: s * 0.19, fill: "$a", in: { type: "pop", dur: 0.5, delay: 0.35 }, loop: { type: "beat", amt: 1.8 } }),
      c.L("shape", { shape: "bubble", x: cx + s * 0.2, y: cy + s * 0.2, w: s * 0.28, h: s * 0.22, r: s * 0.07, fill: "$c", sx: -1, shadow: sh, in: { type: "pop", dur: 0.5, delay: 0.5 }, loop: { type: "float", amt: 0.8, phase: 0.5 } })];
  },
  card: (c, _k, b, d) => [box(c, b, "$d", { r: c.U * 0.034, shadow: { color: "#0c2a33/0.24", blur: c.U * 0.026, y: c.U * 0.008 }, in: { type: "pop", dur: 0.5, delay: d } })],
  num: () => ({ weight: 900, ls: -0.03 }), dw: [0.655, 0.286], mood: "waves", pad: (c) => [0, c.U * 0.045], cardInk: () => ({ fg: "$fg", ac: "$a" }),
  s: { title: "pop_pluck", move: "swish_soft", pop: "pop_bubble", data: "drop", trans: ["page", "card"], end: "twinkle", hit: "thump_soft" }
};

/* ================= 立体スタジオ ================= */
const studio: Style = {
  id: "studio", label: "立体スタジオ", desc: "光の回る立体物を主役にした、製品発表の画面。新商品、アプリ、ブランドに。",
  heroes: ["立体のカプセル", "立体の輪", "浮かぶいろいろな立体（模様）", "溶ける玉（模様）"],
  palette: { bg: "#d6dae0", fg: "#11141b", a: "#2447ff", b: "#ff6430", c: "#f5f6f8", d: "#a5aebb" }, fonts: { head: "Noto Sans JP", body: "Noto Sans JP", num: "Outfit", headWeight: 900, bodyWeight: 500 },
  alts: [{ name: "珊瑚", palette: { bg: "#ecd9d2", fg: "#241412", a: "#f0452e", b: "#1c6a72", c: "#fbf5f2", d: "#c9a79c" } }, { name: "若葉", palette: { bg: "#d5e0d4", fg: "#10201a", a: "#0f8a50", b: "#ffb000", c: "#f4f8f2", d: "#a2b6a6" } }, { name: "黒", palette: { bg: "#17191d", fg: "#f2f3f5", a: "#ff5a2a", b: "#3f74ff", c: "#2b2f36", d: "#7a818c" } }],
  ace: "launch", bpm: 120, finish: [{ type: "grain", amt: 0.1 }], trans: [{ type: "zoom", dur: 0.7, ease: "inOut", lead: 0.5 }, { type: "cut" }, { type: "slide", dir: "l", dur: 0.65, ease: "inOutExpo", lead: 0.5 }, { type: "flash", dur: 0.5, lead: 0.3 }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [gen(c, "radial", ["$c", "$bg", "$d"], { p3: 1.25, p2: -0.1 })], fg: "$fg", ac: "$a", sub: "$fg/0.75" },
    { bg: "$a", layers: [gen(c, "radial", ["#ffffff", "$a", "$fg"], { p3: 1.9, p2: -0.95, opacity: 0.55 })], fg: "#ffffff", ac: "#ffffff", sub: "#ffffff/0.86", dark: true },
    { bg: "$fg", layers: [gen(c, "radial", ["$a", "$fg", "$fg"], { p3: 1.1, p2: 0.75, opacity: 0.6 })], fg: "#ffffff", ac: "$b", sub: "#ffffff/0.78", dark: true },
    { bg: "$b", layers: [gen(c, "radial", ["#ffffff", "$b", "$b"], { p3: 1.9, p2: -0.95, opacity: 0.5 })], fg: "$fg", ac: "#ffffff", sub: "$fg/0.85" }
  ], v),
  head: () => ({ ls: -0.03, lh: 1.16, tsume: 0.7, tin: { type: "rise", by: "char", dur: 0.8, gap: 0.028, ease: "outExpo" }, tout: { type: "blur", by: "all", dur: 0.25 } }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, text, x, y, al, size, d, { color: on(flat(k), "$a"), weight: 700 })],
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, s = Math.min(w, h) * 1.12, cx = x + w / 2, cy = y + h / 2;
    const o = pick([
      { kind: "pill", mat: "gloss", colors: ["$a"], tz: 28 }, { kind: "torus", mat: "satin", colors: ["$b"] }, { kind: "cluster", mat: "gloss", colors: ["$a", "$b", "$c", "$d"], n: 11 },
      { kind: "blob", mat: "holo", colors: ["$c"] }, { kind: "knot", mat: "gloss", colors: ["$b"] }, { kind: "spring", mat: "satin", colors: ["$a"], tz: 20 }, { kind: "ribbon", mat: "satin", colors: ["$b"] }
    ] as const, v);
    const cols = k.dark && o.colors[0] === "$a" ? ["$b", "$c", "$a", "$d"] : [...o.colors];
    return [
      c.L("shape", { shape: "ellipse", x: cx, y: cy + s * 0.41, w: s * 0.62, h: s * 0.09, fill: { type: "radial", stops: [[0, "#000000/0.32"], [1, "#000000/0"]] }, in: { type: "scale", dur: 1.1 } }),
      c.L("solid", { ...o, colors: cols, light: "studio", x: cx, y: cy, w: s, h: s, tx: keys([0, 50, "outExpo"], [1.5, 16], [c.dur + 1.5, 10]), ty: keys([0, -150, "outExpo"], [1.5, 24], [c.dur + 1.5, 70]), size: keys([0, 0.2, "outBack"], [0.9, 1]), loop: { type: "float", amt: 0.9 } } as never)
    ];
  },
  card: (c, k, b, d) => [box(c, b, k.dark ? "#ffffff/0.1" : "$c/0.85", { r: c.U * 0.03, shadow: { color: "#0a1024/0.14", blur: c.U * 0.04, y: c.U * 0.014 }, in: { type: "rise", dur: 0.7, delay: d } })],
  num: () => ({ weight: 800, ls: -0.05 }), dw: [0.671, 0.304], mood: "silk", cardInk: (k) => (k.dark ? { fg: k.fg, ac: k.ac } : { fg: "$fg", ac: "$a" }),
  s: { title: "boom_deep", move: "whoosh_airy", pop: "tap_tone", data: "tick_glass", trans: ["whoosh_soft", "whoosh_fast"], end: "logo_bloom", hit: "impact_punch" }
};

/* ================= 音盤 ================= */
const onban: Style = {
  id: "onban", label: "音盤", desc: "拍で切り替わる濃い色面と円盤。曲の紹介、ライブ、歌詞、配信の番組に。",
  heroes: ["ジャケットとレコード", "再生ボタンと音の輪", "動く丸と四分円（模様）"],
  palette: { bg: "#111112", fg: "#f5f3ec", a: "#ff3b1f", b: "#ffc400", c: "#00a47c", d: "#3f5bff" }, fonts: { head: "M PLUS 1p", body: "M PLUS 1p", num: "Unbounded", headWeight: 900, bodyWeight: 700 },
  alts: [{ name: "青と桃", palette: { bg: "#0e1024", fg: "#f7f3f5", a: "#ff5c8a", b: "#5ad1ff", c: "#ffd34d", d: "#5a46ff" } }, { name: "茶と緑", palette: { bg: "#1c1410", fg: "#f6efe2", a: "#e8752a", b: "#efd9a0", c: "#4f8a5b", d: "#a23b2c" } }],
  ace: "breaks", bpm: 140, finish: [{ type: "grain", amt: 0.22, size: 1.5 }], trans: [{ type: "cut" }, { type: "iris", dur: 0.45, color: "$b", lead: 0.5 }, { type: "cut" }, { type: "whip", dir: "l", dur: 0.5, ease: "inOut", lead: 0.5 }],
  ground: (c, v) => pick([
    { bg: "$bg", layers: [], fg: "$fg", ac: "$a", sub: "$fg/0.85", dark: true },
    { bg: "$a", layers: [gen(c, "rings", ["$a", "#000000", "$a", "#000000"], { p1: 0.14, p2: 0.5, p3: 0.35, speed: 0.6, opacity: 0.07 })], fg: "$fg", ac: "$bg", sub: "$fg", dark: true },
    { bg: "$b", layers: [gen(c, "stripes", ["$b", "#000000"], { angle: 30, p1: 0.16, speed: 0.8, opacity: 0.06 })], fg: "$bg", ac: "$a", sub: "$bg" },
    { bg: "$c", layers: [gen(c, "checker", ["$c", "#000000"], { p1: 0.26, angle: 45, opacity: 0.09 })], fg: "$fg", ac: "$b", sub: "$fg", dark: true },
    { bg: "$d", layers: [gen(c, "dots", ["$d", "#ffffff"], { opacity: 0.18, p1: 0.045 })], fg: "$fg", ac: "$b", sub: "$fg", dark: true }
  ], v),
  head: () => ({ ls: -0.045, lh: 1.04, tsume: 0.8, tin: { type: "stretch", by: "char", dur: 0.45, gap: 0.022, ease: "outExpo" }, tout: { type: "stretch", by: "all", dur: 0.16 }, loop: { type: "beat", amt: 0.5 } }),
  body: () => ({ weight: 700 }),
  kick: (c, k, text, x, y, al, size, d) => [label(c, k, text, x, y, al, size, d, { weight: 800, color: k.fg, tin: { type: "maskUp", by: "char", dur: 0.35, gap: 0.015, delay: d } })],
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, cy = y + h / 2, q = v % 3, ink = k.dark ? "$fg" : "$bg", A = k.ac; let s = Math.min(w, h), cx = x + w / 2;
    if (q === 0) { const S0 = s * 0.72, wide = true, sx = cx - s * 0.13, sleeve = flat(k) === "$a" ? "$b" : "$a", bx = sx - S0 / 2, by = cy - S0 / 2, sb: Box = [bx, by, S0, S0]; cx += s * 0.15; const s0 = s; s = s0 * 0.7; return [ // 盤とジャケット
      circ(c, cx, cy, s * 0.96, "#0a0a0b", { stroke: { color: "#ffffff/0.2", w: Math.max(1.5, s * 0.004) }, in: { type: "scale", dur: 0.5 }, loop: { type: "beat", amt: 0.6 } }),
      c.L("shape", { shape: "ellipse", x: cx, y: cy, w: s * 0.9, h: s * 0.9, fill: null, stroke: { color: "#ffffff/0.11", w: Math.max(1, s * 0.0022) }, repeat: { n: 26, scale: 0.968 }, loop: { type: "beat", amt: 0.6 } }),
      c.L("shape", { shape: "arc", x: cx, y: cy, w: s * 0.7, h: s * 0.7, fill: null, stroke: { color: "#ffffff/0.16", w: s * 0.23, cap: "butt" }, arc: { from: 20, to: 48 }, loop: { type: "spin", amt: 0.06 } }),
      circ(c, cx, cy, s * 0.34, "$a", { in: { type: "scale", dur: 0.5, delay: 0.1 }, loop: { type: "beat", amt: 0.6 } }),
      c.L("shape", { shape: "arc", x: cx, y: cy, w: s * 0.24, h: s * 0.24, fill: null, stroke: { color: "$b", w: s * 0.03, cap: "butt" }, arc: { from: 0, to: 210 }, loop: { type: "spin", amt: 4.4 } }),
      circ(c, cx, cy, s * 0.03, "$fg", {}),
      ...(wide ? [box(c, sb, sleeve, { in: { type: "right", dur: 0.6, amt: 1.5 }, shadow: { color: "#000000/0.4", blur: s0 * 0.04, x: s0 * 0.012, y: s0 * 0.012 } }),
        c.L("shape", { shape: "quarter", x: bx + S0 * 0.26, y: by + S0 * 0.26, w: S0 * 0.44, h: S0 * 0.44, fill: "$fg", rot: steps([0, 90, 180, 270, 360, 450, 540, 630], c.b, 0.25), in: { type: "right", dur: 0.6, amt: 1.5 } }),
        circ(c, bx + S0 * 0.74, by + S0 * 0.26, S0 * 0.44, "$d", { in: { type: "right", dur: 0.6, amt: 1.5 } }),
        circ(c, bx + S0 * 0.26, by + S0 * 0.74, S0 * 0.44, "$bg", { in: { type: "right", dur: 0.6, amt: 1.5 } }),
        c.L("shape", { shape: "quarter", x: bx + S0 * 0.74, y: by + S0 * 0.74, w: S0 * 0.44, h: S0 * 0.44, fill: "$c", rot: steps([180, 270, 360, 450, 540, 630, 720, 810], c.b, 0.25), in: { type: "right", dur: 0.6, amt: 1.5 } })] : [])]; }
    if (q === 1) return [c.L("viz", { kind: "circle", x: cx, y: cy, w: s * 1.15, h: s * 1.15, n: 84, color: A, thick: 0.55, gain: 1.1 }), circ(c, cx, cy, s * 0.56, ink, { loop: { type: "beat", amt: 2 } }), c.L("shape", { shape: "triangle", x: cx + s * 0.02, y: cy, w: s * 0.16, h: s * 0.18, rot: 90, fill: A, loop: { type: "beat", amt: 2 } })];
    return [0, 1, 2, 3].flatMap((i) => { const z = s * 0.46, X = cx + (i % 2 ? 1 : -1) * z * 0.52, Y = cy + (i > 1 ? 1 : -1) * z * 0.52, col = ["$a", "$b", "$fg", "$d"][(i + v) % 4]!; return [c.L("shape", { shape: i % 3 === 0 ? "ellipse" : i % 3 === 1 ? "quarter" : "burst", n: 16, x: X, y: Y, w: z, h: z, fill: col, rot: steps([0, 90, 180, 270, 360, 450, 540, 630], c.b, 0.25), in: { type: "pop", dur: 0.3, delay: i * c.b * 0.25 }, loop: { type: "beat", amt: 1.4 } })]; });
  },
  card: (c, k, b, d) => [box(c, b, k.dark ? "$fg/0.1" : "$bg/0.1", { r: 0, in: { type: "wipeR", dur: 0.3, delay: d } })],
  num: () => ({ weight: 900, ls: -0.06 }), dw: [0.946, 0.33], dim: "$bg", mood: "rings",
  s: { title: "kick_deep", move: "swish_zing", pop: "snap", data: "tick", trans: ["whoosh_fast", "fall_tape"], end: "crash_bright", hit: "impact_punch" }
};

/* ================= 路線図 ================= */
const rosen: Style = {
  id: "rosen", label: "路線図", desc: "太い線が駅をつないで進む。会社の歩み、手順、旅、地域の案内に。",
  heroes: ["路線図", "路線図（別の引き方）"],
  palette: { bg: "#f6f7f7", fg: "#191d22", a: "#e4002e", b: "#0077c8", c: "#f5a000", d: "#009e58" }, fonts: { head: "BIZ UDPGothic", body: "BIZ UDPGothic", num: "Figtree", headWeight: 700, bodyWeight: 400 },
  alts: [{ name: "夜行", palette: { bg: "#14181f", fg: "#f1f3f5", a: "#ff4d5e", b: "#38a5ff", c: "#ffbf3a", d: "#2ecb83" } }, { name: "渋め", palette: { bg: "#eeebe3", fg: "#2a2723", a: "#a33327", b: "#2f5f74", c: "#c98a24", d: "#55773f" } }],
  ace: "clean", bpm: 108, finish: [], trans: [{ type: "push", dir: "l", dur: 0.7, ease: "inOutQuint", lead: 0.5 }, { type: "push", dir: "u", dur: 0.7, ease: "inOutQuint", lead: 0.5 }],
  ground: (c, v) => {
    const t = c.U * 0.02, y = c.h - t * 1.35, band = (col: string, dy: number, d: number) => c.L("shape", { shape: "rect", x: 0, y: y + dy, ax: 0, w: to(0, c.w, d, 0.9, "inOutQuint"), h: t, fill: col, depth: 0 });
    return pick([
      { bg: "$bg", layers: [band("$a", 0, 0)], fg: "$fg", ac: "$a", sub: "$fg/0.8" },
      { bg: "$b", layers: [], fg: "#ffffff", ac: "$c", sub: "#ffffff/0.9", dark: true },
      { bg: "$bg", layers: [band("$d", 0, 0), band("$c", -t * 1.5, 0.1)], fg: "$fg", ac: "$d", sub: "$fg/0.8" },
      { bg: "$a", layers: [], fg: "#ffffff", ac: "$fg", sub: "#ffffff/0.92", dark: true }
    ], v);
  },
  head: () => ({ ls: -0.01, lh: 1.24, tsume: 0.5, tin: { type: "slide", by: "word", dur: 0.6, gap: 0.05 }, tout: { type: "fade", by: "all", dur: 0.2 } }),
  kick: (c, k, text, x, y, al, size, d) => {
    // 駅の番号札
    const s = size * 2.4, cx = al === "left" ? x + s / 2 : al === "right" ? x - s / 2 : x - size * 2.4, col = k.dark ? "#ffffff" : k.ac;
    return [c.L("shape", { shape: "rect", x: cx, y, w: s, h: s, r: s * 0.24, fill: "#ffffff", stroke: { color: col === "#ffffff" ? "$fg" : col, w: s * 0.11 }, in: { type: "pop", dur: 0.4, delay: d } }),
      c.L("text", { text: String(c.i + 1).padStart(2, "0"), x: cx, y, align: "center", font: "$num", weight: 900, size: s * 0.44, color: k.dark ? "$fg" : "$fg", in: { type: "pop", dur: 0.4, delay: d } }),
      label(c, k, text, al === "right" ? cx - s * 0.8 : cx + s * 0.78, y, al === "right" ? "right" : "left", size, d + 0.15)];
  },
  hero: (c, k, b, v) => {
    const [x, y, w, h] = b, lw = Math.min(w, h) * 0.05, X = (u: number) => x + u * w, Y = (u: number) => y + u * h, f = (n: number) => n.toFixed(1), r = lw * 2.2;
    // 横と縦だけの、角の丸い線
    const route = (p: [number, number][]) => { const q = p.map(([a, d]): [number, number] => [a * w, d * h]); let s = `M${f(q[0]![0])} ${f(q[0]![1])}`; for (let i = 1; i < q.length - 1; i++) { const [a, m, z] = [q[i - 1]!, q[i]!, q[i + 1]!], d1 = Math.hypot(m[0] - a[0], m[1] - a[1]), d2 = Math.hypot(z[0] - m[0], z[1] - m[1]), rr = Math.min(r, d1 / 2, d2 / 2); s += `L${f(m[0] - ((m[0] - a[0]) / d1) * rr)} ${f(m[1] - ((m[1] - a[1]) / d1) * rr)}Q${f(m[0])} ${f(m[1])} ${f(m[0] + ((z[0] - m[0]) / d2) * rr)} ${f(m[1] + ((z[1] - m[1]) / d2) * rr)}`; } const e = q[q.length - 1]!; return s + `L${f(e[0])} ${f(e[1])}`; };
    const sets: [number, number][][][] = [
      [[[0, 0.2], [0.34, 0.2], [0.34, 0.62], [0.72, 0.62], [0.72, 0.3], [1, 0.3]], [[0, 0.8], [0.52, 0.8], [0.52, 0.2], [1, 0.12]], [[0.18, 0], [0.18, 0.62], [0.5, 0.94], [1, 0.94]]],
      [[[0, 0.5], [0.3, 0.5], [0.45, 0.2], [0.8, 0.2], [0.8, 1]], [[0.1, 1], [0.1, 0.3], [0.6, 0.3], [0.6, 0.72], [1, 0.72]], [[0, 0.12], [0.36, 0.12], [0.36, 0.86], [1, 0.86]]]
    ];
    const cols = k.dark ? ["#ffffff", "$c", "$fg"] : ["$a", "$b", "$c"], set = sets[v % 2]!, st: [number, number][] = v % 2 ? [[0.1, 0.5], [0.36, 0.3], [0.6, 0.3], [0.8, 0.72], [0.8, 0.86]] : [[0.18, 0.2], [0.34, 0.4], [0.52, 0.62], [0.72, 0.62], [0.52, 0.8]];
    return [...set.map((p, i) => c.L("shape", { shape: "path", d: route(p), vb: [w, h], x: x + w / 2, y: y + h / 2, w, h, fill: null, stroke: { color: cols[i]!, w: lw, cap: "round" }, trim: { to: to(0, 1, 0.12 * i, 1.5, "inOut") } })),
      ...st.map(([a, d], i) => circ(c, X(a), Y(d), lw * 2, "#ffffff", { stroke: { color: "$fg", w: lw * 0.34 }, in: { type: "pop", dur: 0.4, delay: 0.5 + i * 0.16 }, ...(i === 2 ? { loop: { type: "beat", amt: 2 } as const } : {}) }))];
  },
  card: (c, k, b, d) => [box(c, b, k.dark ? "#ffffff/0.14" : "#ffffff", { r: c.U * 0.02, stroke: k.dark ? null : { color: "$fg/0.14", w: Math.max(2, c.U * 0.0022) }, in: { type: "rise", dur: 0.5, delay: d } })],
  num: () => ({ weight: 800, ls: -0.04 }), dw: [0.652, 0.27], dim: "#d9dee2", mood: "ribbons", cardInk: (k) => (k.dark ? { fg: k.fg, ac: k.ac } : { fg: "$fg", ac: "$a" }),
  s: { title: "bong", move: "swish_soft", pop: "select", data: "tap_tone", trans: ["whoosh_soft", "swoosh_out"], end: "confirm2", hit: "boom_short" }
};

export const STYLES: Style[] = [studio, swiss, mincho, riso, pop, cinema, tech, kami, onban, rosen, ...MORE_STYLES];
export const styleOf = (id: string | undefined): Style => STYLES.find((s) => s.id === id) ?? swiss;
export { inset };
