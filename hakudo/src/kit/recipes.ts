import type { Ease, Layer, TextLayer } from "../engine/types";
import { area, body, box, circ, flat, fmt, grid, head, inset, keys, line, list, numW, on, pairs, split, steps, str, to, txt, type Box, type C, type Ground, type Recipe, type Slot } from "./core";

const t = (k: string, label: string, def: string, hint?: string): Slot => ({ k, label, kind: "text", def, hint });
const long = (k: string, label: string, def: string, hint?: string): Slot => ({ k, label, kind: "long", def, hint });
const items = (k: string, label: string, def: string[], hint = "1行に1つ", max = 6): Slot => ({ k, label, kind: "items", def, hint, max });
const pr = (k: string, label: string, def: { label: string; value: number; hi?: boolean }[], hint = "名前, 数値（強調する行は最後に , * ）"): Slot => ({ k, label, kind: "pairs", def, hint, max: 8 });
const num = (k: string, label: string, def: number): Slot => ({ k, label, kind: "num", def });
const img = (k: string, label: string): Slot => ({ k, label, kind: "image", def: "" });
const ch = (k: string, label: string, def: string, options: [string, string][]): Slot => ({ k, label, kind: "choice", def, options });
const VAR = (n: number): Slot => ch("v", "並べ方", "0", Array.from({ length: n }, (_, i) => [String(i), ["A", "B", "C", "D"][i]!]));
const HERO: Slot = ch("hero", "飾りの絵", "0", [["0", "1つ目"], ["1", "2つ目"], ["2", "3つ目"], ["3", "4つ目"], ["none", "なし"]]);

const isV = (c: C) => c.S.id === "mincho";
const heroOf = (c: C, k: Ground, b: Box, v: unknown): Layer[] => (v === "none" ? [] : c.S.hero(c, k, b, Number(v) || 0));
/** 短い間に出し切る動きに縮める */
const quick = (a: TextLayer["tin"], d: number): TextLayer["tin"] => (a ? { ...a, dur: Math.min(a.dur ?? 0.6, d * 0.4), gap: Math.min(a.gap ?? 0.03, d * 0.04) } : a);
/** 字数で見出しの大きさを決める */
const big = (c: C, text: string, max = 0.19, min = 0.075): number => { const n = Math.max(...text.replace(/\*/g, "").split("\n").map((s) => [...s].length)), k = c.P ? 1.02 : 1.35; return Math.max(min, Math.min(max, (k / Math.max(3, n)) * 0.98)) * c.U; };
const kick = (c: C, k: Ground, text: string, x: number, y: number, al: "left" | "center" | "right" = "left", d = 0.05): Layer[] => (text ? c.S.kick(c, k, text, x, y, al, c.U * 0.035, d) : []);
const full = (c: C): Box => [-c.w * 0.01, -c.h * 0.01, c.w * 1.02, c.h * 1.02];
const inkOf = (c: C, k: Ground) => c.S.cardInk?.(k) ?? { fg: k.fg, ac: k.ac };
/** 目を引く丸い札の色。地と主役の色を避ける */
const badge = (k: Ground): string => ["$a", "$b", "$c", "$fg"].find((q) => q !== flat(k) && q !== k.ac && q !== k.fg) ?? "$b";
/** 縦組みの見出し。右端から左へ流す */
const vhead = (c: C, k: Ground, text: string, b: Box, size: number, o: Partial<TextLayer> = {}): TextLayer => txt(c, text, b, size, { font: "$head", color: k.fg, em: { color: k.ac }, align: "left", vertical: true, ...c.S.head(c, k), ax: 1, x: b[0] + b[2], v: "top", ...o });
const image = (c: C, src: unknown, b: Box, o: object = {}): Layer => c.L("image", { ...(src ? { src: str(src) } : {}), x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, w: b[2], h: b[3], fit: "cover", kb: [1.02, 1.14], kbx: [0, 0.015], ...o } as never);
const cutScene = (z0 = 1, z1 = 1.045): { cam: { zoom: ReturnType<typeof keys> } } => ({ cam: { zoom: keys([0, z0, "linear"], [20, z0 + (z1 - z0) * 5]) } });

export const RECIPES: Recipe[] = [
  /* ===== はじめ ===== */
  {
    id: "title", label: "題字", group: "はじめ", desc: "作品の題と短い説明。飾りの絵つき", beats: 8,
    slots: [t("kicker", "小見出し", "2026年 春"), long("title", "題", "動きで\n伝える"), long("sub", "説明", "はじめての人にも、\nひと目で届くように。"), HERO, VAR(3)],
    build: (c, k, s) => {
      const a = area(c), v = Number(s.v) || 0, title = str(s.title), sub = str(s.sub); c.sfx(0.05, c.S.s.title, 0.9);
      if (isV(c)) {
        const [l, r] = split(a, c.P, c.P ? 0.42 : 0.56, 0.04);
        const z = big(c, title, 0.135, 0.07), tb: Box = c.P ? [r[0] + r[2] * 0.3, r[1], r[2] * 0.7, r[3] * 0.98] : [r[0] + r[2] * 0.32, r[1] + r[3] * 0.06, r[2] * 0.68, r[3] * 0.88];
        return [...heroOf(c, k, l, s.hero), vhead(c, k, title, tb, z), ...(sub ? [txt(c, sub, [r[0] + (c.P ? 0 : r[2] * 0.02), tb[1] + tb[3] * 0.14, r[2] * 0.28, tb[3] * 0.84], c.U * 0.036, { font: "$body", color: k.sub, vertical: true, align: "left", ls: 0.14, lh: 2, v: "top", tin: { type: "fade", by: "line", dur: 1.2, gap: 0.3, delay: 1.1 } })] : []), ...kick(c, k, str(s.kicker), c.P ? a[0] : tb[0] - c.U * 0.02, c.P ? a[1] + a[3] * 0.97 : a[1] + a[3] * 0.93)];
      }
      if (v === 1) { // 中央
        const hb: Box = inset(a, -c.U * 0.02);
        return [...heroOf(c, k, c.P ? [a[0], a[1], a[2], a[3] * 0.5] : [c.w / 2 - c.h * 0.5, c.h * 0.0, c.h, c.h * 0.62], s.hero), ...kick(c, k, str(s.kicker), c.w / 2, a[1] + a[3] * (c.P ? 0.56 : 0.6), "center"), head(c, k, title.replace(/\n/g, c.P ? "\n" : ""), c.P ? [hb[0], a[1] + a[3] * 0.6, hb[2], a[3] * 0.27] : [hb[0], a[1] + a[3] * 0.645, hb[2], a[3] * 0.24], big(c, title, 0.2), { align: "center" }), ...(sub ? [body(c, k, sub.replace(/\n/g, ""), [a[0], a[1] + a[3] * 0.9, a[2], a[3] * 0.1], c.U * 0.042, { align: "center" })] : [])];
      }
      if (v === 2) { // 画面いっぱいの文字。絵は後ろに大きく
        const z = big(c, title, 0.3, 0.1) * 1.5;
        return [...heroOf(c, k, c.P ? [c.w * 0.12, c.h * 0.08, c.w * 0.98, c.h * 0.5] : [c.w * 0.5, -c.h * 0.08, c.w * 0.54, c.h * 0.96], s.hero), ...kick(c, k, str(s.kicker), a[0], a[1] + c.U * 0.03), head(c, k, title, [a[0], a[1] + a[3] * 0.24, a[2], a[3] * 0.62], z, { v: "bot" }), ...(sub ? [body(c, k, sub.replace(/\n/g, ""), [a[0], a[1] + a[3] * 0.9, a[2] * 0.8, a[3] * 0.1], c.U * 0.042, { v: "bot" })] : [])];
      }
      const [l, r] = c.P ? split(a, true, 0.52, 0.03) : split(a, false, 0.54, 0.03), tx = c.P ? r : l, hx = c.P ? l : r;
      return [...heroOf(c, k, hx, s.hero), ...kick(c, k, str(s.kicker), tx[0], tx[1] + tx[3] * (c.P ? 0.05 : 0.17)), head(c, k, title, [tx[0], tx[1] + tx[3] * (c.P ? 0.12 : 0.24), tx[2], tx[3] * (c.P ? 0.58 : 0.46)], big(c, title, c.P ? 0.18 : 0.165), { v: c.P ? "top" : "mid" }), ...(sub ? [body(c, k, sub, [tx[0], tx[1] + tx[3] * (c.P ? 0.75 : 0.74), tx[2], tx[3] * 0.24], c.U * 0.044, { v: "top" })] : [])];
    }
  },
  {
    id: "title3d", label: "立体の題字", group: "はじめ", desc: "文字そのものが立体になって回り込む", beats: 8,
    slots: [t("kicker", "小見出し", "新発売"), long("title", "題（短く）", "拍動"), t("sub", "説明", "動きを、拍に乗せる。"), ch("mat", "質感", "satin", [["satin", "つや消し"], ["gloss", "つやあり"], ["chrome", "鏡面"], ["gold", "金"], ["holo", "虹色"], ["clay", "粘土"], ["glass", "ガラス"], ["matte", "石"]])],
    build: (c, k, s) => {
      const a = area(c), sz = c.P ? a[2] * 1.45 : Math.min(c.w * 1.02, c.h * 1.75); c.sfx(0.05, c.S.s.hit); c.sfx(0, "sub_swell", 0.4);
      return { layers: [
        c.L("shape", { shape: "ellipse", x: c.w / 2, y: a[1] + a[3] * 0.79, w: sz * 0.62, h: sz * 0.05, fill: { type: "radial", stops: [[0, "#000000/0.36"], [1, "#000000/0"]] }, in: { type: "scale", dur: 1 } }),
        c.L("solid", { kind: "text", text: str(s.title) || "動", mat: (str(s.mat) || "satin") as never, light: c.S.id === "cinema" && !["gold", "chrome"].includes(str(s.mat)) ? "sunset" : "studio", colors: [k.ac === "$a" || k.ac === "$b" || k.ac === "$c" ? k.ac : "$c"], x: c.w / 2, y: a[1] + a[3] * 0.44, w: sz, h: sz * 0.74, thick: 0.34, bevel: 0.035, tx: keys([0, -40, "outExpo"], [1.5, 7], [c.dur + 2, 3]), ty: keys([0, -85, "outExpo"], [1.7, -20], [c.dur + 2, 24]), size: keys([0, 0.4, "outBack"], [0.8, 1]) }),
        ...kick(c, k, str(s.kicker), c.w / 2, a[1] + c.U * 0.035, "center", 0.6),
        ...(s.sub ? [body(c, k, str(s.sub), [a[0], a[1] + a[3] * 0.86, a[2], a[3] * 0.12], c.U * 0.05, { align: "center", color: k.fg, weight: 700 })] : [])
      ], scene: { cam: { zoom: keys([0, 1.12, "outExpo"], [1.4, 1], [c.dur + 1, 1.03]), shake: [{ at: 0.02, amt: 0.6 }] } } };
    }
  },
  {
    id: "words", label: "ひと言ずつ", group: "はじめ", desc: "短い言葉が拍ごとに画面いっぱいに切り替わる", beats: 8,
    slots: [items("items", "言葉", ["見る", "止まる", "気になる", "伝わる"], "1行に1つ。2〜6字がよく効く", 8)],
    build: (c, k, s) => {
      const L = list(s.items), n = Math.max(1, L.length), d = c.dur / n, cols: [string, string][] = [[k.bg as string, k.fg], ["$a", "#ffffff"], ["$fg", "$bg"], ["$c", "$fg"], ["$b", "#ffffff"]];
      return { layers: L.flatMap((w, i) => {
        const [bg, fg] = c.S.id === "cinema" ? [["#050608", "$fg"], ["$b", "$fg"], ["$c", "$fg"]][i % 3]! as [string, string] : isV(c) ? [["$bg", "$fg"], ["$a", "#f4f3ee"], ["$c", "$fg"]][i % 3]! as [string, string] : typeof k.bg === "string" ? cols[i % 5]! : cols[1]!, st = i * d, en = i === n - 1 ? null : st + d;
        c.sfx(st, i === n - 1 ? c.S.s.hit : c.S.s.title, i === n - 1 ? 1 : 0.75);
        const o = { start: st, ...(en === null ? {} : { end: en }) };
        return [box(c, full(c), bg, { ...o, depth: 0 }),
          ...(i % 2 && !isV(c) && c.S.id !== "cinema" ? [circ(c, c.w * (i % 4 === 1 ? 0.84 : 0.16), c.h * 0.5, c.U * 1.1, null, { ...o, stroke: { color: fg + (fg.includes("/") ? "" : "/0.16"), w: c.U * 0.08 }, in: { type: "scale", dur: 0.6 }, depth: 0.35 })] : []),
          isV(c) ? txt(c, w, inset(area(c), c.U * 0.02), c.U * 0.24, { font: "$head", color: fg, align: "center", vertical: true, ...c.S.head(c, k), tout: undefined, tin: quick(c.S.head(c, k).tin, d), ...o }) : head(c, k, w, inset([0, 0, c.w, c.h], c.M * (c.S.id === "pop" ? 1.7 : 1)), c.U * 0.62, { align: "center", color: fg, ...o, tout: undefined, tin: quick(c.S.head(c, k).tin, d), scale: keys([0, 1, "linear"], [d, 1.05]), ...(c.S.id === "pop" ? { stroke: { color: `on(${fg})`, w: c.U * 0.03 }, extrude: { color: `on(${fg})`, depth: c.U * 0.02, angle: 50 } } : {}) })];
      }), scene: { cam: { shake: L.map((_, i) => ({ at: i * d, amt: isV(c) || c.S.id === "cinema" ? 0.15 : 0.5, dur: 0.3 })) } } };
    }
  },
  {
    id: "countdown", label: "数え下ろし", group: "はじめ", desc: "3、2、1 と拍で切り替わる", beats: 4, slots: [num("from", "いくつから", 3), t("end", "最後の言葉", "開始")],
    build: (c, k, s) => {
      const n = Math.max(1, Math.min(9, Number(s.from) || 3)), d = c.dur / (n + 1);
      return Array.from({ length: n + 1 }, (_, i) => { const o = { start: i * d, ...(i < n ? { end: (i + 1) * d } : {}) }, last = i === n; c.sfx(i * d, last ? c.S.s.hit : c.S.s.data, last ? 1 : 0.9);
        return [box(c, full(c), last ? "$a" : i % 2 ? "$fg" : (k.bg as string), { ...o, depth: 0 }), c.L("shape", { shape: "arc", x: c.w / 2, y: c.h / 2, w: c.U * 0.74, h: c.U * 0.74, fill: null, stroke: { color: last ? "#ffffff" : i % 2 ? "$bg" : k.ac, w: c.U * 0.035, cap: "butt" }, arc: { from: 0, to: keys([0, 0, "linear"], [d, 359]) }, ...o, hidden: last }), head(c, k, last ? str(s.end) : String(n - i), inset([0, 0, c.w, c.h], c.M * 1.5), c.U * (last ? 0.36 : 0.46), { font: last ? "$head" : "$num", align: "center", color: last ? "#ffffff" : i % 2 ? "$bg" : k.fg, weight: 900, ...o, tin: { type: "stamp", by: "all", dur: 0.22 }, tout: undefined })]; }).flat();
    }
  },
  /* ===== 言葉 ===== */
  {
    id: "statement", label: "ひとことを大きく", group: "言葉", desc: "伝えたい一文を大きく置く。*囲む*と強調", beats: 8,
    slots: [t("kicker", "小見出し", ""), long("text", "文", "毎日の30分が、\n*自分の時間*に変わる。"), t("note", "補足", ""), HERO, VAR(3)],
    build: (c, k, s) => {
      const a = area(c), v = Number(s.v) || 0, x = str(s.text); c.sfx(0.05, c.S.s.move, 0.8);
      if (isV(c)) return [...heroOf(c, k, c.P ? [a[0], a[1] + a[3] * 0.62, a[2], a[3] * 0.38] : [a[0], a[1], a[2] * 0.5, a[3]], s.hero), vhead(c, k, x, c.P ? [a[0], a[1], a[2] * 0.96, a[3] * 0.62] : [a[0] + a[2] * 0.42, a[1] + a[3] * 0.08, a[2] * 0.54, a[3] * 0.84], big(c, x, 0.1, 0.05)), ...kick(c, k, str(s.kicker), a[0], a[1] + a[3] * 0.94)];
      const hb: Box = v === 1 ? (c.P ? [a[0], a[1] + a[3] * 0.56, a[2], a[3] * 0.44] : [a[0] + a[2] * 0.58, a[1], a[2] * 0.42, a[3]]) : [0, 0, 0, 0];
      const tb: Box = v === 1 ? (c.P ? [a[0], a[1] + a[3] * 0.08, a[2], a[3] * 0.44] : [a[0], a[1] + a[3] * 0.16, a[2] * 0.56, a[3] * 0.66]) : v === 2 ? [a[0], a[1] + a[3] * 0.36, a[2], a[3] * 0.54] : [a[0], a[1] + a[3] * 0.14, a[2], a[3] * 0.72], al = v === 0 ? "center" : "left";
      return [...(v === 1 ? heroOf(c, k, hb, s.hero) : v === 2 ? heroOf(c, k, c.P ? [c.w * 0.45, c.h * 0.05, c.w * 0.62, c.w * 0.62] : [c.w * 0.66, -c.h * 0.12, c.h * 0.78, c.h * 0.78], s.hero) : []), ...kick(c, k, str(s.kicker), al === "center" ? c.w / 2 : a[0], a[1] + c.U * 0.03, al), head(c, k, x, tb, big(c, x, v === 1 ? 0.12 : 0.17, 0.07) * (v === 1 ? 0.9 : 1), { align: al as never, v: v === 2 ? "bot" : "mid" }), ...(s.note ? [body(c, k, str(s.note), [a[0], a[1] + a[3] * 0.9, a[2] * (v === 1 && !c.P ? 0.56 : 1), a[3] * 0.1], c.U * 0.038, { align: al as never })] : [])];
    }
  },
  {
    id: "question", label: "問いかけ", group: "言葉", desc: "大きな「？」と問い", beats: 8, slots: [t("kicker", "小見出し", "こんなこと、ありませんか"), long("text", "問い", "作りたいのに、\n時間が*足りない*")],
    build: (c, k, s) => {
      const a = area(c), x = str(s.text), q = c.U * (c.P ? 1.0 : 1.15); c.sfx(0.05, "question", 0.8); c.sfx(0.05, c.S.s.move, 0.5);
      return [c.L("text", { text: "？", font: "$head", weight: 900, size: q, color: k.ac + (k.ac.includes("/") ? "" : c.S.id === "cinema" || isV(c) ? "/0.2" : "/1"), x: c.P ? c.w * 0.7 : c.w * 0.82, y: c.P ? a[1] + a[3] * 0.26 : c.h * 0.5, align: "center", depth: 0.5, in: { type: "spin", dur: 0.7, amt: 0.25 }, loop: { type: "sway", amt: 1.4 }, tsume: 0 }),
        ...kick(c, k, str(s.kicker), a[0], a[1] + (c.P ? a[3] * 0.56 : a[3] * 0.2)), isV(c) && !c.P ? vhead(c, k, x, [a[0] + a[2] * 0.2, a[1] + a[3] * 0.08, a[2] * 0.44, a[3] * 0.84], big(c, x, 0.1, 0.05)) : head(c, k, x, c.P ? [a[0], a[1] + a[3] * 0.6, a[2], a[3] * 0.34] : [a[0], a[1] + a[3] * 0.28, a[2] * 0.66, a[3] * 0.54], big(c, x, c.P ? 0.14 : 0.13, 0.07), { v: c.P ? "top" : "mid" })];
    }
  },
  {
    id: "quote", label: "声・引用", group: "言葉", desc: "お客さまの声や引用文と、その名前", beats: 10, slots: [long("text", "文", "もう前のやり方には\n戻れません。"), t("name", "名前", "東京都・30代"), img("src", "写真（任意）")],
    build: (c, k, s) => {
      const a = area(c), x = str(s.text), p = !!s.src, tx = p && !c.P ? split(a, false, 0.36)[1] : a; c.sfx(0.05, c.S.s.pop, 0.8);
      return [...(p ? [image(c, s.src, c.P ? [a[0], a[1], a[2], a[3] * 0.4] : split(a, false, 0.36)[0], { r: c.U * 0.02, in: { type: "wipeU", dur: 0.8 } })] : []),
        c.L("text", { text: "“", font: "Playfair Display", weight: 900, size: c.U * 0.46, color: k.ac, x: tx[0] - c.U * 0.015, y: (p && c.P ? a[1] + a[3] * 0.44 : tx[1] + tx[3] * 0.06), ax: 0, ay: 0, lh: 0.8, in: { type: "drop", dur: 0.6 }, depth: 0.7 }),
        head(c, k, x, p && c.P ? [a[0], a[1] + a[3] * 0.58, a[2], a[3] * 0.28] : [tx[0], tx[1] + tx[3] * 0.32, tx[2], tx[3] * 0.44], big(c, x, 0.1, 0.055), { lh: 1.4 }),
        line(c, tx[0], tx[1] + tx[3] * 0.885, c.U * 0.07, Math.max(3, c.U * 0.004), k.ac, 0.5), txt(c, str(s.name), [tx[0] + c.U * 0.09, tx[1] + tx[3] * 0.845, tx[2] - c.U * 0.09, tx[3] * 0.08], c.U * 0.04, { font: "$body", color: k.sub, weight: 700, tin: { type: "fade", by: "all", dur: 0.6, delay: 0.7 } })];
    }
  },
  {
    id: "list", label: "箇条書き", group: "言葉", desc: "見出しと、拍ごとに1つずつ出る項目", beats: 12, slots: [t("title", "見出し", "3つの約束"), items("items", "項目", ["はじめの設定は1分だけ", "いつでもやめられる", "困ったら人が答える"])],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 6), n = Math.max(1, L.length), [l, r] = c.P ? split(a, true, 0.24, 0.05) : split(a, false, 0.36, 0.06), st = c.b, gp = Math.min(c.b * 2, (c.dur - c.b * 3) / n), rh = r[3] / Math.max(n, c.P ? 4 : 3.4), y0 = c.P ? r[1] : r[1] + (r[3] - rh * n) / 2; c.sfx(0.05, c.S.s.title, 0.7);
      return [isV(c) && !c.P ? vhead(c, k, str(s.title), [l[0] + l[2] * 0.2, l[1] + l[3] * 0.08, l[2] * 0.6, l[3] * 0.84], c.U * 0.1) : head(c, k, str(s.title), c.P ? l : [l[0], l[1] + l[3] * 0.1, l[2], l[3] * 0.8], big(c, str(s.title), c.P ? 0.15 : 0.12, 0.07), { v: c.P ? "bot" : "mid" }),
        ...L.flatMap((x, i) => {
          const y = y0 + rh * i, d = st + gp * i, z = Math.min(rh * 0.38, c.U * 0.066), nx = rh * 0.86; c.sfx(d, c.S.s.pop, 0.8, { rate: 1 + i * 0.06 });
          const card: Box = [r[0], y + rh * 0.07, r[2], rh * 0.86];
          return [...c.S.card(c, k, card, d), txt(c, String(i + 1), [card[0] + rh * 0.12, card[1], nx * 0.8, card[3]], Math.min(rh * 0.5, c.U * 0.09), { font: "$num", color: inkOf(c, k).ac, align: "center", weight: 800, ...(c.S.num?.(c, k) ?? {}), in: { type: "pop", dur: 0.45, delay: d + 0.06 } }), txt(c, x, [card[0] + nx + rh * 0.12, card[1], card[2] - nx - rh * 0.24, card[3]], z, { font: "$body", color: inkOf(c, k).fg, weight: 700, em: { color: inkOf(c, k).ac }, lh: 1.35, tin: { type: "rise", by: "line", dur: 0.5, delay: d + 0.12 } })];
        })];
    }
  },
  {
    id: "steps", label: "手順", group: "言葉", desc: "番号のついた手順を線でつなぐ", beats: 12, slots: [t("title", "見出し", "使い方は、3つだけ"), items("items", "手順", ["選ぶ", "書く", "書き出す"], "1行に1つ。短く", 5)],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), gp = Math.min(c.b * 2, (c.dur - c.b * 3) / n), st = c.b, D = Math.min(c.U * 0.22, (c.P ? a[3] * 0.72 : a[2]) / n / 1.5); c.sfx(0.05, c.S.s.move, 0.7);
      const at = (i: number): [number, number] => (c.P ? [a[0] + D * 0.62, a[1] + a[3] * 0.3 + (a[3] * 0.66 * (i + 0.5)) / n] : [a[0] + (a[2] * (i + 0.5)) / n, a[1] + a[3] * 0.56]), [x0, y0] = at(0), [x1, y1] = at(n - 1), len = c.P ? y1 - y0 : x1 - x0, tr = L.slice(1).reduce((ks, _, i) => { ks.push([st + gp * (i + 0.45), i / (n - 1), "outCubic"], [st + gp * (i + 1), (i + 1) / (n - 1)]); return ks; }, [[0, 0]] as [number, number, "outCubic"?][]);
      return [head(c, k, str(s.title), c.P ? [a[0], a[1], a[2], a[3] * 0.22] : [a[0], a[1] + a[3] * 0.04, a[2], a[3] * 0.24], big(c, str(s.title), 0.11, 0.06), { align: c.P ? "left" : "center" }),
        ...(n > 1 ? [c.L("shape", { shape: "line", x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: len, h: 10, rot: c.P ? 90 : 0, fill: null, stroke: { color: k.ac, w: c.U * 0.012, cap: "round" }, trim: { to: keys(...tr) } })] : []),
        ...L.flatMap((x, i) => { const [X, Y] = at(i), d = st + gp * i; c.sfx(d, c.S.s.pop, 0.9, { rate: 1 + i * 0.08 });
          return [circ(c, X, Y, D, i === n - 1 ? k.ac : c.S.id === "pop" || c.S.id === "kami" ? "#ffffff" : typeof k.bg === "string" ? k.bg : "$bg", { stroke: { color: k.ac, w: D * 0.07 }, in: { type: "pop", dur: 0.45, delay: d } }), c.L("text", { text: String(i + 1), font: "$num", weight: 800, size: D * 0.46, color: i === n - 1 ? on(k.ac) : c.S.id === "pop" || c.S.id === "kami" ? "$fg" : k.fg, x: X, y: Y, align: "center", in: { type: "pop", dur: 0.45, delay: d } }),
            txt(c, x, c.P ? [X + D * 0.85, Y - D * 0.6, a[2] - D * 1.5, D * 1.2] : [X - a[2] / n / 2 + c.U * 0.02, Y + D * 0.68, a[2] / n - c.U * 0.04, a[3] * 0.24], c.U * (c.P ? 0.066 : 0.06), { font: "$body", color: k.fg, weight: 700, align: c.P ? "left" : "center", v: c.P ? "mid" : "top", lh: 1.35, tin: { type: "rise", by: "line", dur: 0.45, delay: d + 0.12 } })]; })];
    }
  },
  {
    id: "compare", label: "くらべる", group: "言葉", desc: "前と後、2つを並べて見せる", beats: 10, slots: [t("la", "左の見出し", "これまで"), long("a", "左の中身", "3時間かけて\n手作業"), t("lb", "右の見出し", "これから"), long("b", "右の中身", "*3分*で\n完成")],
    build: (c, k, s) => {
      const d = c.b * 3, H = c.P ? c.h * 0.5 : c.h, W = c.P ? c.w : c.w * 0.5, dim = c.S.dim ?? "$d"; c.sfx(0.05, c.S.s.move, 0.6); c.sfx(d, c.S.s.hit, 1);
      const A: Box = [0, 0, W, H], B: Box = c.P ? [0, H, W, H * 1.02] : [W, 0, W * 1.02, H], pa = (b: Box, first: boolean): Box => c.P ? [c.M, b[1] + H * (first ? 0.24 : 0.1), c.w - 2 * c.M, H * 0.62] : [b[0] + c.M, c.M, W - 2 * c.M, c.h - 2 * c.M], x = pa(A, true), y = pa(B, false), bgB = c.S.id === "cinema" ? "$b" : c.S.id === "studio" || c.S.id === "rosen" ? "$b" : "$a";
      const two = (b: Box, lab: string, tx: string, fg: string, dl: number, col: string) => [txt(c, lab, [b[0], b[1] + b[3] * 0.06, b[2], b[3] * 0.16], c.U * 0.052, { font: "$body", weight: 800, color: fg, align: "center", opacity: 0.85, tin: { type: "rise", by: "line", dur: 0.5, delay: dl } }), head(c, k, tx, [b[0], b[1] + b[3] * 0.24, b[2], b[3] * 0.6], big(c, tx, 0.13, 0.06) * (c.P ? 1.1 : 0.78), { align: "center", color: fg, em: { color: col, scale: 1.35 }, ...(c.S.id === "pop" ? { stroke: undefined, extrude: undefined } : {}), tin: { ...c.S.head(c, k).tin!, delay: dl + 0.1 } })];
      return { layers: [box(c, [A[0] - 20, A[1] - 20, A[2] + 20, A[3] + 40], dim, { depth: 0 }), ...two(x, str(s.la), str(s.a), on(dim), 0.1, on(dim)), c.L("shape", { shape: "rect", x: B[0], y: B[1], ax: 0, ay: 0, w: c.P ? c.w * 1.02 : to(0, W * 1.02, d - 0.1, 0.5), h: c.P ? to(0, H * 1.02, d - 0.1, 0.5) : c.h * 1.02, fill: bgB, depth: 0 }), ...two(y, str(s.lb), str(s.b), on(bgB), d + 0.05, on(bgB, "$c", "$bg", "$fg"))], scene: { cam: { shake: [{ at: d, amt: 0.6 }] } } };
    }
  },
  {
    id: "marquee", label: "流れる文字", group: "言葉", desc: "巨大な文字の列が左右に流れ、中央に言葉", beats: 8, slots: [t("roll", "流す言葉", "DESIGN IN MOTION"), long("text", "中央の言葉", "とまらない。")],
    build: (c, k, s) => {
      const n = c.P ? 9 : 5, rh = c.h / n, w = str(s.roll) || "MOTION", rep = Array.from({ length: Math.ceil(26 / Math.max(3, [...w].length)) + 1 }, () => w).join("　"); c.sfx(0.05, c.S.s.move, 0.8);
      return [...Array.from({ length: n }, (_, i) => c.L("text", { text: rep, font: "$head", weight: 900, size: rh * 0.86, lh: 1, color: i % 2 ? k.fg : k.ac, ...(i % 2 ? {} : { stroke: { color: k.fg, w: Math.max(2, c.U * 0.0026), only: true } }), opacity: 0.9, tsume: 0, x: i % 2 ? keys([0, 0, "linear"], [20, -c.w * 2.4]) : keys([0, -c.w * 1.1, "linear"], [20, c.w * 0.2]), y: rh * (i + 0.5), ax: 0, width: 0, depth: 0.35, in: { type: i % 2 ? "left" : "right", dur: 0.7, delay: i * 0.04, amt: 2 } })),
        ...(s.text ? [box(c, c.P ? [0, c.h * 0.4, c.w, c.h * 0.2] : [c.w * 0.14, c.h * 0.32, c.w * 0.72, c.h * 0.36], k.ac === "$fg" ? "$fg" : k.ac === "#ffffff" ? "$fg" : k.ac, { in: { type: "wipeR", dur: 0.6, delay: 0.35 }, rot: c.S.id === "swiss" || c.S.id === "tech" ? 0 : -2 }), head(c, k, str(s.text), c.P ? [c.M, c.h * 0.42, c.w - 2 * c.M, c.h * 0.16] : [c.w * 0.18, c.h * 0.35, c.w * 0.64, c.h * 0.3], c.U * 0.16, { align: "center", color: on(k.ac === "$fg" || k.ac === "#ffffff" ? "$fg" : k.ac), em: { color: on(k.ac, "$c") }, stroke: undefined, extrude: undefined, rot: c.S.id === "swiss" || c.S.id === "tech" ? 0 : -2, tin: { ...c.S.head(c, k).tin!, delay: 0.55 } })] : [])];
    }
  },
  {
    id: "cards", label: "3枚の札", group: "言葉", desc: "見出しと説明の組を、札で並べる", beats: 12, slots: [t("title", "見出し", "できること"), items("items", "札（見出し：説明）", ["集める：散らばった情報を1か所に", "整える：形をそろえて見やすく", "届ける：必要な人へ自動で"], "1行に1つ。「見出し：説明」", 4)],
    build: (c0, k, s) => {
      const c = c0.w < c0.h * 1.2 ? { ...c0, P: true } : c0;
      const a = area(c), L = list(s.items).slice(0, 4), n = Math.max(1, L.length), g: Box = [a[0], a[1] + a[3] * (c.P ? 0.2 : 0.28), a[2], a[3] * (c.P ? 0.8 : 0.72)], B = grid(g, n, c.P ? 1 : n, c.U * 0.03), dark = inkOf(c, k).fg; c.sfx(0.05, c.S.s.title, 0.7);
      return [head(c, k, str(s.title), [a[0], a[1], a[2], a[3] * (c.P ? 0.16 : 0.2)], big(c, str(s.title), 0.11, 0.06), { align: c.P ? "left" : "center" }), ...L.flatMap((x, i) => { const [h, d = ""] = x.split(/[：:]/), b = B[i]!, dl = c.b * (1 + i * 1.5), p = Math.min(b[2], b[3]) * 0.1, ic = Math.min(b[3] * (c.P ? 0.62 : 0.36), b[2] * 0.6); c.sfx(dl, c.S.s.pop, 0.8, { rate: 1 + i * 0.07 });
        const ib: Box = c.P ? [b[0] + p, b[1] + (b[3] - ic) / 2, ic, ic] : [b[0] + (b[2] - ic) / 2, b[1] + p, ic, ic], tb: Box = c.P ? [ib[0] + ic + p, b[1] + b[3] * 0.16, b[2] - ic - 3 * p, b[3] * 0.3] : [b[0] + p, b[1] + p + ic + p * 0.6, b[2] - 2 * p, b[3] * 0.16], db: Box = c.P ? [tb[0], b[1] + b[3] * 0.5, tb[2], b[3] * 0.38] : [b[0] + p, tb[1] + tb[3] + p * 0.3, b[2] - 2 * p, b[1] + b[3] - tb[1] - tb[3] - p * 1.1];
        return [...c.S.card(c, k, b, dl), ...c.S.hero({ ...c, b: c.b * 2 }, { ...k, ...(c.S.id === "pop" || c.S.id === "kami" ? { dark: false } : {}) }, ib, i).map((q) => ({ ...q, start: dl })), txt(c, h!.trim(), tb, c.U * 0.062, { font: "$head", weight: 900, color: dark, align: c.P ? "left" : "center", tin: { type: "rise", by: "line", dur: 0.5, delay: dl + 0.15 } }), ...(d ? [txt(c, d.trim(), db, c.U * 0.042, { font: "$body", weight: 500, color: dark, opacity: 0.88, align: c.P ? "left" : "center", v: "top", lh: 1.5, tin: { type: "fade", by: "all", dur: 0.6, delay: dl + 0.3 } })] : [])]; })];
    }
  },
  /* ===== 数字 ===== */
  {
    id: "number", label: "数字を大きく", group: "数字", desc: "ひとつの数字が数え上がる", beats: 8, slots: [t("label", "上の言葉", "利用した人のうち"), num("value", "数字", 92), t("unit", "単位", "％"), t("note", "下の言葉", "が「続けたい」と答えました"), num("dec", "小数の桁", 0)],
    build: (c, k, s) => {
      const a = area(c), v = Number(s.value) || 0, dec = Number(s.dec) || 0, digits = fmt(v, dec), unit = str(s.unit), uz = 0.36, W = a[2], cw = numW(c, digits, 1) + (unit ? [...unit].length * uz + 0.1 : 0), z = Math.min(c.U * (c.P ? 0.5 : 0.54), W / cw), nw = numW(c, digits, z), uw = unit ? ([...unit].length * uz + 0.07) * z : 0, x0 = c.w / 2 - (nw + uw) / 2, y = a[1] + a[3] * 0.5, d = Math.min(1.6, c.dur * 0.4);
      for (let i = 0; i < 6; i++) c.sfx(0.1 + (d * i) / 7, c.S.s.data, 0.45, { rate: 1 + i * 0.05 }); c.sfx(d, c.S.s.hit, 0.9);
      return { layers: [txt(c, str(s.label), [a[0], y - z * 0.5 - c.U * 0.12, a[2], c.U * 0.1], c.U * 0.056, { font: "$body", weight: 700, color: k.fg, align: "center", v: "bot", tin: { type: "rise", by: "line", dur: 0.5 } }),
        c.L("text", { text: "{n}", count: { from: 0, to: v, dur: d, dec, sep: true, ease: "outExpo" }, font: "$num", weight: 800, size: z, lh: 1, color: k.ac, x: x0 + nw / 2, y, align: "center", tsume: 0, ...(c.S.num?.(c, k) ?? {}), in: { type: "rise", dur: 0.6 }, loop: { type: "beat", amt: 0.35 }, ...(c.S.id === "pop" ? { stroke: { color: "$fg", w: c.U * 0.02 }, extrude: { color: "$fg", depth: c.U * 0.02, angle: 50 } } : {}) }),
        ...(unit ? [c.L("text", { text: unit, font: "$head", weight: 900, size: z * uz, color: k.fg, x: x0 + nw + z * 0.07, y: y + z * 0.36 - z * uz * 0.5, ax: 0, in: { type: "pop", dur: 0.4, delay: d * 0.6 } })] : []),
        ...(s.note ? [txt(c, str(s.note), [a[0], y + z * 0.5 + c.U * 0.03, a[2], c.U * 0.13], c.U * 0.056, { font: "$body", weight: 700, color: k.fg, align: "center", v: "top", tin: { type: "rise", by: "line", dur: 0.5, delay: d * 0.8 } })] : [])], scene: { cam: { zoom: keys([0, 1, "linear"], [d, 1.03, "outExpo"], [d + 0.3, 1.07], [c.dur + 1, 1.09]), shake: [{ at: d, amt: 0.35 }] } } };
    }
  },
  {
    id: "stats", label: "数字を並べる", group: "数字", desc: "2〜4個の数字を並べて見せる", beats: 10, slots: [t("title", "見出し", "数字で見る1年"), items("items", "数字（値 単位：説明）", ["128 万人：利用者", "4.8 点：平均の評価", "32 地域：お届け先"], "1行に1つ。「値 単位：説明」", 4)],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 4), n = Math.max(1, L.length), B = grid([a[0], a[1] + a[3] * (c.P ? 0.2 : 0.34), a[2], a[3] * (c.P ? 0.78 : 0.56)], n, c.P ? 1 : n, c.U * 0.05); c.sfx(0.05, c.S.s.title, 0.6);
      return [head(c, k, str(s.title), [a[0], a[1], a[2], a[3] * (c.P ? 0.15 : 0.22)], big(c, str(s.title), 0.1, 0.055)), ...L.flatMap((x, i) => { const [v = "", note = ""] = x.split(/[：:]/), m = /(-?[\d,.]+)\s*(.*)/.exec(v.trim()), val = parseFloat((m?.[1] ?? "0").replace(/,/g, "")), dec = (m?.[1]?.split(".")[1] ?? "").length, u = m?.[2] ?? "", b = B[i]!, dl = c.b * (0.5 + i), z = Math.min(b[3] * 0.5, (b[2] / Math.max(1.9, numW(c, fmt(val, dec), 1) + [...u].length * 0.34 + 0.1)) * 0.98, c.U * 0.26); c.sfx(dl + 0.1, c.S.s.pop, 0.8, { rate: 1 + i * 0.08 });
        const y = b[1] + b[3] * 0.4, nw = numW(c, fmt(val, dec), z);
        return [line(c, b[0], b[1], b[2], Math.max(3, c.U * 0.004), k.fg, dl), c.L("text", { text: "{n}", count: { from: 0, to: val, dec, dur: 1.2, sep: true, delay: dl }, font: "$num", weight: 800, size: z, lh: 1, color: k.ac, x: b[0], y, ax: 0, align: "left", tsume: 0, ...(c.S.num?.(c, k) ?? {}), in: { type: "rise", dur: 0.6, delay: dl } }), ...(u ? [txt(c, u, [b[0] + nw + z * 0.08, y - z * 0.5, b[2] - nw - z * 0.08, z * 0.9], z * 0.34, { font: "$head", weight: 900, color: k.fg, v: "bot", lh: 1.2, in: { type: "fade", dur: 0.5, delay: dl + 0.3 } })] : []), txt(c, note.trim(), [b[0], y + z * 0.6, b[2], b[3] * 0.3], c.U * 0.048, { font: "$body", weight: 700, color: k.sub, v: "top", tin: { type: "rise", by: "line", dur: 0.5, delay: dl + 0.25 } })]; })];
    }
  },
  {
    id: "chart", label: "グラフ", group: "数字", desc: "棒・横棒・折れ線・面・輪", beats: 12, slots: [t("title", "見出し", "使う人は、増え続けている"), ch("kind", "種類", "bar", [["bar", "棒"], ["hbar", "横棒"], ["line", "折れ線"], ["area", "面"], ["ring", "輪"], ["progress", "達成度"]]), pr("data", "データ", [{ label: "2022", value: 12 }, { label: "2023", value: 28 }, { label: "2024", value: 47 }, { label: "2025", value: 86, hi: true }]), t("unit", "単位", "万人"), t("note", "出典・補足", "")],
    build: (c, k, s) => {
      const a = area(c), D = pairs(s.data), n = D.length, ring = s.kind === "ring", [l, r] = c.P ? split(a, true, 0.24, 0.05) : ring ? split(a, false, 0.42) : [[a[0], a[1], a[2], a[3] * 0.22] as Box, [a[0], a[1] + a[3] * 0.28, a[2], a[3] * (s.note ? 0.62 : 0.7)] as Box], gp = Math.min(0.24, c.b * 0.5); c.sfx(0.05, c.S.s.move, 0.6); D.forEach((d, i) => c.sfx(c.b * 0.5 + i * gp + 0.12, d.hi ? c.S.s.pop : c.S.s.data, d.hi ? 1 : 0.6, { rate: 1 + i * 0.07 }));
      const same = k.ac === "$fg";
      return [head(c, k, str(s.title), l, big(c, str(s.title), c.P ? 0.1 : 0.085, 0.05), { v: c.P || !ring ? "top" : "mid" }), c.L("chart", { kind: (str(s.kind) || "bar") as never, data: D.map(({ label, value, hi }) => ({ label, value, ...(hi ? { hi } : {}) })), x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, w: r[2], h: r[3], start: c.b * 0.5, unit: str(s.unit), hi: k.ac, color: k.fg + (k.fg.includes("/") ? "" : "/0.28"), ink: k.fg, gap: gp, dur: 0.9, fsize: Math.max(c.U * 0.036, Math.min(c.U * 0.052, (r[2] / Math.max(3, n)) * 0.17)), r: c.S.id === "kami" || c.S.id === "studio" ? c.U * 0.02 : 0, ease: c.S.id === "kami" || c.S.id === "pop" ? "outBack" : "outExpo", ...(same ? {} : {}) }), ...(s.note ? [txt(c, str(s.note), [a[0], a[1] + a[3] * 0.95, a[2], a[3] * 0.05], c.U * 0.026, { font: "$body", color: k.sub, tin: { type: "fade", by: "all", delay: 1 } })] : [])];
    }
  },
  {
    id: "ratio", label: "割合を点で", group: "数字", desc: "100個の点のうち、いくつかを光らせる", beats: 10, slots: [num("value", "割合（％）", 72), long("text", "説明", "10人のうち7人が\n*朝に見る*"), t("note", "補足", "")],
    build: (c, k, s) => { const a = area(c), [l, r] = split(a, c.P, 0.48, 0.07), z = Math.min(l[2], l[3]) * 0.94, v = Number(s.value) || 0; c.sfx(0.1, "scroll", 0.6); c.sfx(1, c.S.s.pop, 0.9);
      return [c.L("chart", { kind: "dots", data: [{ label: "", value: v }], x: l[0] + l[2] / 2, y: l[1] + l[3] / 2, w: z, h: z, hi: k.ac, ink: k.fg }), txt(c, `${v}%`, [r[0], r[1] + r[3] * (c.P ? 0 : 0.12), r[2], r[3] * 0.34], c.U * 0.26, { font: "$num", weight: 800, color: k.ac, lh: 1, ...(c.S.num?.(c, k) ?? {}), tin: { type: "maskUp", by: "char", dur: 0.6, gap: 0.05, delay: 0.5 } }), head(c, k, str(s.text), [r[0], r[1] + r[3] * (c.P ? 0.36 : 0.5), r[2], r[3] * 0.34], big(c, str(s.text), 0.085, 0.045), { v: "top", tin: { ...c.S.head(c, k).tin!, delay: 0.8 } }), ...(s.note ? [body(c, k, str(s.note), [r[0], r[1] + r[3] * 0.88, r[2], r[3] * 0.1], c.U * 0.026)] : [])]; }
  },
  {
    id: "ranking", label: "順位", group: "数字", desc: "3位から1位へ順に発表", beats: 12, slots: [t("title", "見出し", "人気の3つ"), items("items", "1位から順に", ["塩バターパン", "黒ごまあんぱん", "栗のデニッシュ"], "1位から順に3つ", 3)],
    build: (c, k, s) => { const a = area(c), L = list(s.items).slice(0, 3), g: Box = [a[0], a[1] + a[3] * 0.24, a[2], a[3] * 0.76], rh = g[3] / 3; c.sfx(0.05, c.S.s.title, 0.7);
      return { layers: [...(c.S.id === "pop" || c.S.id === "kami" || c.S.id === "riso" ? [c.L("particles", { kind: "confetti", x: c.w / 2, y: c.h / 2, start: c.b * (1 + (L.length - 1) * 2.5), n: 140, size: c.U * 0.018, depth: 1.4 })] : []), head(c, k, str(s.title), [a[0], a[1], a[2], a[3] * 0.19], big(c, str(s.title), 0.13, 0.07)), ...L.flatMap((x, i) => { const order = L.length - 1 - i, dl = c.b * (1 + order * 2.5), b: Box = [g[0], g[1] + rh * i + rh * 0.06, g[2], rh * 0.86], first = i === 0, z = Math.min(rh * (first ? 0.44 : 0.34), c.U * (first ? 0.1 : 0.075)); c.sfx(dl, first ? c.S.s.hit : c.S.s.pop, first ? 1 : 0.85); if (first) c.sfx(dl, "riser_snatch", 0.5);
        return [box(c, b, first ? (k.ac === "$fg" ? "$fg" : k.ac) : k.fg + (k.fg.includes("/") ? "" : "/0.12"), { r: c.S.id === "swiss" || c.S.id === "tech" ? 0 : c.U * 0.018, in: { type: "wipeR", dur: 0.45, delay: dl } }), txt(c, String(i + 1), [b[0] + rh * 0.1, b[1], rh * 0.7, b[3]], rh * 0.6, { font: "$num", weight: 900, color: first ? on(k.ac) : on(flat(k), k.ac), align: "center", in: { type: "stamp", dur: 0.3, delay: dl + 0.1 } }), txt(c, x, [b[0] + rh * 0.95, b[1], b[2] - rh * 1.1, b[3]], z, { font: "$head", weight: 900, color: first ? on(k.ac) : k.fg, tin: { type: "slide", by: "char", dur: 0.4, gap: 0.02, delay: dl + 0.12 } })]; })], scene: { cam: { shake: [{ at: c.b * (1 + (L.length - 1) * 2.5), amt: 0.6 }] } } }; }
  },
  {
    id: "timeline", label: "年表", group: "数字", desc: "年と出来事を線でつなぐ", beats: 14, slots: [t("title", "見出し", "これまでの歩み"), items("items", "年：出来事", ["2018：3人で創業", "2021：全国へお届け", "2024：利用者100万人", "2026：海外へ"], "1行に1つ。「年：出来事」", 5)],
    build: (c, k, s) => { const a = area(c), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), y = a[1] + a[3] * 0.56, lw = c.U * (c.S.id === "rosen" ? 0.03 : 0.009), gp = Math.min(c.b * 2, (c.dur - c.b * 2) / n), st = c.b * 0.8, col = k.ac === "$fg" ? "$fg" : k.ac; c.sfx(0.05, c.S.s.move, 0.7);
      const at = (i: number): [number, number] => (c.P ? [a[0] + c.U * 0.06, a[1] + a[3] * (0.26 + (0.7 * (i + 0.4)) / n)] : [a[0] + (a[2] * (i + 0.5)) / n, y]), X = c.P ? a[0] + c.U * 0.06 : 0, len = c.P ? a[3] * 0.72 : c.w, tk: [number, number, Ease?][] = [[0, 0, "outCubic"], ...L.flatMap((_, i): [number, number, Ease?][] => { const [px, py] = at(i), q = c.P ? (py - (a[1] + a[3] * 0.24)) / len : px / len; return [[st + gp * i, q, "hold"], ...((i < n - 1 ? [[st + gp * (i + 1) - 0.4, q, "inOut"]] : [[st + gp * n, q, "inOut"], [st + gp * n + 0.8, 1]]) as [number, number, Ease?][])]; })];
      return [head(c, k, str(s.title), [a[0], a[1], a[2], a[3] * 0.19], big(c, str(s.title), 0.11, 0.06)), c.L("shape", { shape: "line", x: c.P ? X : 0, y: c.P ? a[1] + a[3] * 0.24 : y, ax: 0, w: len, h: lw, rot: c.P ? 90 : 0, fill: null, stroke: { color: col, w: lw, cap: "butt" }, trim: { to: keys(...tk) } }),
        ...L.flatMap((x, i) => { const [yr = "", ev = ""] = x.split(/[：:]/), [px, py] = at(i), d = st + gp * i, w = a[2] / n - c.U * 0.03, D = c.U * (c.S.id === "rosen" ? 0.058 : 0.034); c.sfx(d, c.S.s.pop, 0.9, { rate: 1 + i * 0.06 });
          return [circ(c, px, py, D, c.S.id === "rosen" ? "#ffffff" : col, { stroke: { color: c.S.id === "rosen" ? "$fg" : typeof k.bg === "string" ? k.bg : "$bg", w: D * 0.2 }, in: { type: "pop", dur: 0.4, delay: d } }), txt(c, yr.trim(), c.P ? [px + c.U * 0.09, py - c.U * 0.075, a[2] * 0.7, c.U * 0.08] : [px - w / 2, py - c.U * 0.17, w, c.U * 0.12], c.U * 0.09, { font: "$num", weight: 800, color: k.ac === "$fg" ? k.fg : k.ac, align: c.P ? "left" : "center", v: "bot", lh: 1, tin: { type: "maskUp", by: "char", dur: 0.4, gap: 0.03, delay: d + 0.05 } }), txt(c, ev.trim(), c.P ? [px + c.U * 0.09, py + c.U * 0.012, a[2] - c.U * 0.18, c.U * 0.12] : [px - w / 2, py + c.U * 0.06, w, a[3] * 0.24], c.U * (c.P ? 0.052 : 0.048), { font: "$body", weight: 700, color: k.fg, align: c.P ? "left" : "center", v: "top", lh: 1.4, tin: { type: "rise", by: "line", dur: 0.45, delay: d + 0.15 } })]; })]; }
  },
  /* ===== 写真・商品 ===== */
  {
    id: "photo", label: "写真を全面に", group: "写真・商品", desc: "写真や動画を敷いて、下に言葉", beats: 8, slots: [img("src", "写真・動画"), t("kicker", "小見出し", ""), long("text", "言葉", "朝の光で、\n目を覚ます。"), VAR(3)],
    build: (c, k, s) => { const a = area(c), v = Number(s.v) || 0; c.sfx(0, c.S.s.move, 0.7); const im = image(c, s.src, full(c), { depth: 0.5, kb: v % 2 ? [1.16, 1.04] : [1.04, 1.18], ...(s.src ? {} : { sample: "photo" }) });
      return { layers: [im, c.L("shape", { shape: "rect", x: c.w / 2, y: c.h / 2, w: c.w, h: c.h, depth: 0, fill: { type: "linear", angle: 90, stops: v === 1 ? [[0, "#000000/0.32"], [1, "#000000/0.32"]] : [[0.3, "#000000/0"], [1, "#000000/0.72"]] } }), ...kick(c, { ...k, fg: "#ffffff", dark: true, sub: "#ffffff" }, str(s.kicker), v === 1 ? c.w / 2 : a[0], v === 1 ? a[1] + a[3] * 0.2 : a[1] + a[3] * (c.P ? 0.6 : 0.52), v === 1 ? "center" : "left"),
        isV(c) || v === 2 ? vhead(c, k, str(s.text), [a[0], a[1] + a[3] * 0.06, a[2], a[3] * 0.8], c.U * 0.085, { color: "#ffffff", ...(isV(c) ? {} : { ls: 0.04, lh: 1.5, tsume: 0 }) }) : head(c, k, str(s.text), v === 1 ? inset(a, 0, a[3] * 0.25) : [a[0], a[1] + a[3] * (c.P ? 0.64 : 0.58), a[2], a[3] * (c.P ? 0.34 : 0.4)], big(c, str(s.text), 0.12, 0.06), { color: "#ffffff", em: { color: "$c" }, v: v === 1 ? "mid" : "bot", align: v === 1 ? "center" : "left" })], scene: { cam: { hand: 0.4 } } }; }
  },
  {
    id: "split", label: "写真と文", group: "写真・商品", desc: "片側に写真、片側に文", beats: 10, slots: [img("src", "写真・動画"), t("kicker", "小見出し", "ここが変わった"), long("title", "見出し", "手ざわりまで、\nつくり直した。"), long("text", "説明", "素材を選び直し、\n角の丸みを0.2mm単位で見直しました。"), VAR(2)],
    build: (c, k, s) => { const v = Number(s.v) || 0, P = c.P, im: Box = P ? [0, 0, c.w, c.h * 0.46] : v ? [c.w * 0.5, 0, c.w * 0.5, c.h] : [0, 0, c.w * 0.5, c.h], tb: Box = P ? [c.M, c.h * 0.5, c.w - 2 * c.M, c.h * 0.34] : [v ? c.M : c.w * 0.5 + c.M, c.M, c.w * 0.5 - 2 * c.M, c.h - 2 * c.M]; c.sfx(0.05, c.S.s.move, 0.8);
      return [image(c, s.src, im, { in: { type: P ? "wipeD" : v ? "wipeL" : "wipeR", dur: 0.8, ease: "inOutExpo" }, depth: 0.7, ...(s.src ? {} : { sample: "photo" }) }), ...kick(c, k, str(s.kicker), tb[0], tb[1] + tb[3] * (P ? 0.06 : 0.2), "left", 0.35), head(c, k, str(s.title), [tb[0], tb[1] + tb[3] * (P ? 0.16 : 0.28), tb[2], tb[3] * (P ? 0.4 : 0.32)], big(c, str(s.title), 0.1, 0.05) * (P ? 1 : 0.86), { v: P ? "top" : "mid", tin: { ...c.S.head(c, k).tin!, delay: 0.4 } }), body(c, k, str(s.text), [tb[0], tb[1] + tb[3] * (P ? 0.62 : 0.66), tb[2], tb[3] * 0.34], c.U * 0.042, { v: "top" })]; }
  },
  {
    id: "gallery", label: "写真を並べる", group: "写真・商品", desc: "3〜4枚の写真が順に入る", beats: 10, slots: [img("a", "写真1"), img("b", "写真2"), img("c", "写真3"), img("d", "写真4"), t("text", "言葉", "季節をひとつずつ")],
    build: (c, k, s) => { const a = area(c), g: Box = c.P ? [a[0], a[1], a[2], a[3] * 0.82] : [a[0], a[1], a[2], a[3] * 0.8], gap = c.U * 0.022, src = [s.a, s.b, s.c, s.d], B: Box[] = c.P ? [[g[0], g[1], g[2], g[3] * 0.4], [g[0], g[1] + g[3] * 0.4 + gap, g[2] * 0.5 - gap / 2, g[3] * 0.3], [g[0] + g[2] * 0.5 + gap / 2, g[1] + g[3] * 0.4 + gap, g[2] * 0.5 - gap / 2, g[3] * 0.3], [g[0], g[1] + g[3] * 0.7 + 2 * gap, g[2], g[3] * 0.3 - 2 * gap]] : [[g[0], g[1], g[2] * 0.4, g[3]], [g[0] + g[2] * 0.4 + gap, g[1], g[2] * 0.34 - gap, g[3] * 0.55 - gap / 2], [g[0] + g[2] * 0.4 + gap, g[1] + g[3] * 0.55 + gap / 2, g[2] * 0.34 - gap, g[3] * 0.45 - gap / 2], [g[0] + g[2] * 0.74 + gap, g[1], g[2] * 0.26 - gap, g[3]]], M = ["wipeU", "wipeR", "wipeL", "wipeD"] as const, sm = ["photo", "map", "shop", "photo"];
      return [...B.map((b, i) => { c.sfx(c.b * i, i ? c.S.s.pop : c.S.s.move, 0.7); return image(c, src[i], b, { in: { type: M[i], dur: 0.7, delay: c.b * i, ease: "outExpo" }, r: c.S.id === "kami" || c.S.id === "studio" ? c.U * 0.03 : 0, depth: 0.8 + i * 0.1, kb: i % 2 ? [1.14, 1.02] : [1.02, 1.14], ...(src[i] ? {} : { sample: sm[i] }) }); }), head(c, k, str(s.text), [a[0], a[1] + a[3] * 0.84, a[2], a[3] * 0.16], big(c, str(s.text), 0.09, 0.05), { v: "bot", tin: { ...c.S.head(c, k).tin!, delay: c.b * 2 } })]; }
  },
  {
    id: "device", label: "画面を見せる", group: "写真・商品", desc: "スマホやパソコンの画面を傾けて見せる", beats: 12, slots: [img("src", "画面の写真・録画"), ch("frame", "機器", "browser", [["browser", "パソコン"], ["phone", "スマホ"], ["tablet", "タブレット"]]), t("kicker", "小見出し", "ひと目でわかる"), long("title", "見出し", "今日の数字が、\nここに集まる。"), items("notes", "指し示す言葉", ["売上をその場で確認", "新規の伸びも一目で"], "1行に1つ。2つまで", 2)],
    build: (c, k, s) => { const a = area(c), ph = s.frame === "phone", [l, r] = c.P ? split(a, true, 0.3, 0.03) : split(a, false, ph ? 0.5 : 0.36, 0.05), N = list(s.notes).slice(0, 2), H = ph ? Math.min(r[3] * 1.02, r[2] * 1.9) : 0, D: Box = ph ? [r[0] + r[2] / 2 - H * 0.245, r[1] + r[3] / 2 - H / 2, H * 0.49, H] : c.P ? [a[0] - c.w * 0.02, r[1] + r[3] * 0.1, a[2] + c.w * 0.04, (a[2] + c.w * 0.04) * 0.68] : [r[0], r[1] + r[3] / 2 - r[2] * 0.34, r[2] + c.M * 0.7, (r[2] + c.M * 0.7) * 0.66]; c.sfx(0.05, c.S.s.move, 0.8); c.sfx(0.5, "open", 0.6); N.forEach((_, i) => c.sfx(c.b * (3 + i * 2), c.S.s.pop, 0.9));
      const layers: Layer[] = [image(c, s.src, D, { frame: (str(s.frame) || "browser") as never, kb: undefined, kbx: undefined, ...(s.src ? {} : { sample: ph ? "chat" : "dash" }), shadow: { color: "#000000/0.32", blur: c.U * 0.07, y: c.U * 0.03 }, rx: keys([0, 26, "outExpo"], [1.4, 7], [c.dur + 2, 4]), ry: keys([0, ph ? 40 : -34, "outExpo"], [1.4, ph ? 14 : -13], [c.dur + 2, ph ? 6 : -6]), in: { type: "rise", dur: 1, amt: 3 }, depth: 1.15 }),
        ...kick(c, k, str(s.kicker), l[0], l[1] + l[3] * (c.P ? 0.12 : 0.24), "left", 0.2), head(c, k, str(s.title), [l[0], l[1] + l[3] * (c.P ? 0.26 : 0.32), l[2], l[3] * (c.P ? 0.7 : 0.4)], big(c, str(s.title), 0.1, 0.05) * (c.P ? 1 : 0.82), { v: c.P ? "top" : "mid" })];
      N.forEach((x, i) => { const d = c.b * (3 + i * 2), X = ph ? D[0] + D[2] * (i ? 0.02 : 0.98) : D[0] + D[2] * (i ? 0.72 : 0.36), Y = D[1] + D[3] * (ph ? (i ? 0.66 : 0.34) : i ? 0.9 : 0.16), w = Math.min(c.U * 0.5, a[2] * 0.5); layers.push(txt(c, x, [Math.min(c.w - c.M * 0.4 - w, Math.max(c.M * 0.4, X - w / 2)), Y - c.U * 0.04, w, c.U * 0.08], c.U * 0.04, { font: "$body", weight: 800, color: on(k.ac === "#ffffff" || k.ac === "$fg" ? "$fg" : k.ac), align: "center", width: 0, height: 0, fit: false, box: { color: k.ac === "#ffffff" || k.ac === "$fg" ? "$fg" : k.ac, px: 0.7, py: 0.42, r: c.S.id === "swiss" || c.S.id === "tech" ? 0 : 0.5 }, shadow: undefined, in: { type: "pop", dur: 0.4, delay: d }, loop: { type: "float", amt: 0.6, phase: i * 0.4 }, depth: 1.5 })); });
      return layers; }
  },
  {
    id: "product", label: "商品を主役に", group: "写真・商品", desc: "立体物（または商品写真）を中央に、名前と特長", beats: 12, slots: [img("src", "商品の切り抜き画像（任意）"), ch("kind", "画像がない時の立体", "pill", [["pill", "カプセル"], ["sphere", "球"], ["torus", "輪"], ["box", "箱"], ["cylinder", "筒"], ["blob", "しずく"], ["coin", "硬貨"], ["gem", "宝石"], ["cluster", "あつまり"], ["stack", "重ね板"], ["spring", "ばね"], ["knot", "結び"], ["ribbon", "帯"]]), ch("mat", "質感", "gloss", [["gloss", "つやあり"], ["satin", "つや消し"], ["clay", "粘土"], ["chrome", "鏡面"], ["gold", "金"], ["glass", "ガラス"], ["holo", "虹色"], ["matte", "石"]]), t("name", "名前", "HIKARI 01"), long("title", "売り文句", "光で起こす、\n目覚まし時計。"), items("specs", "特長", ["30分かけて明るく", "音は10種類", "コードなしで7日"], "1行に1つ。3つまで", 3)],
    build: (c, k, s) => { const a = area(c), z = c.P ? a[2] * 0.98 : a[3] * 1.02, cx = c.w * (c.P ? 0.5 : 0.5), cy = c.P ? a[1] + a[3] * 0.4 : c.h * 0.5, SP = list(s.specs).slice(0, 3), col = k.ac === "$a" || k.ac === "$b" || k.ac === "$c" ? k.ac : "$b"; c.sfx(0.05, c.S.s.hit, 0.8); SP.forEach((_, i) => c.sfx(c.b * (3 + i), c.S.s.pop, 0.8, { rate: 1 + i * 0.08 }));
      const obj: Layer = s.src ? image(c, s.src, [cx - z / 2, cy - z / 2, z, z], { fit: "contain", kb: undefined, kbx: undefined, in: { type: "zoom", dur: 1 }, loop: { type: "float" }, fx: [{ type: "shadow", r: c.U * 0.05, y: c.U * 0.03 }], ry: keys([0, -40, "outExpo"], [1.4, -6], [c.dur + 2, 10]) }) : c.L("solid", { kind: (str(s.kind) || "pill") as never, mat: (str(s.mat) || "gloss") as never, light: c.S.id === "cinema" ? "sunset" : "studio", colors: s.kind === "cluster" || s.kind === "stack" ? [col, "$c", "$a", "$b"] : [col], x: cx, y: cy, w: z * 1.1, h: z * 1.1, tz: 24, tx: keys([0, 60, "outExpo"], [1.6, 14], [c.dur + 2, 8]), ty: keys([0, -200, "outExpo"], [1.8, 10], [c.dur + 2, 80]), size: keys([0, 0.1, "outBack"], [0.9, 0.96]), loop: { type: "float", amt: 0.8 } });
      return [c.L("text", { text: str(s.name), font: "$num", weight: 900, size: Math.min(c.U * 0.4, (c.w * 1.5) / Math.max(3, [...str(s.name)].length)), color: k.fg + (k.fg.includes("/") ? "" : "/0.1"), x: keys([0, c.w * 0.56, "linear"], [20, c.w * 0.2]), y: cy, align: "center", depth: 0.3, ls: -0.04, in: { type: "fade", dur: 0.9 } }),
        c.L("shape", { shape: "ellipse", x: cx, y: cy + z * 0.45, w: z * 0.6, h: z * 0.08, fill: { type: "radial", stops: [[0, "#000000/0.3"], [1, "#000000/0"]] }, in: { type: "scale", dur: 1 } }), obj,
        ...kick(c, k, str(s.name), a[0], a[1] + (c.P ? 0 : c.U * 0.03), "left", 0.4), head(c, k, str(s.title), c.P ? [a[0], a[1] + a[3] * 0.72, a[2], a[3] * 0.18] : [a[0], a[1] + a[3] * 0.62, a[2] * 0.44, a[3] * 0.38], big(c, str(s.title), 0.095, 0.05) * (c.P ? 1 : 0.86), { v: "bot", tin: { ...c.S.head(c, k).tin!, delay: 0.5 } }),
        ...SP.flatMap((x, i) => { const d = c.b * (3 + i), b: Box = c.P ? [a[0] + (a[2] / SP.length) * i, a[1] + a[3] * 0.92, a[2] / SP.length - c.U * 0.02, a[3] * 0.1] : [a[0] + a[2] * 0.76, a[1] + a[3] * (0.16 + i * 0.22), a[2] * 0.24, a[3] * 0.18]; return [line(c, b[0], b[1], b[2], Math.max(2, c.U * 0.0028), k.fg, d), txt(c, x, [b[0], b[1] + c.U * 0.018, b[2], b[3] - c.U * 0.018], c.U * (c.P ? 0.038 : 0.044), { font: "$body", weight: 700, color: k.fg, v: "top", lh: 1.35, tin: { type: "rise", by: "line", dur: 0.45, delay: d + 0.12 } })]; })]; }
  },
  {
    id: "price", label: "値段", group: "写真・商品", desc: "元の値段を消して、新しい値段を打ち出す", beats: 8, slots: [t("name", "商品名", "冬の毛布"), num("old", "元の値段", 5980), num("now", "今の値段", 2980), t("unit", "単位", "円"), t("badge", "丸の中の言葉", "半額")],
    build: (c, k, s) => { const a = area(c), d = c.b * 2, now = Number(s.now) || 0, old = Number(s.old) || 0, f = (n: number) => n.toLocaleString("en-US"), n = f(now), z = Math.min(c.U * 0.42, (a[2] * 0.94) / (numW(c, n, 1) + 0.45)), y = a[1] + a[3] * 0.64, nw = numW(c, n, z), x0 = c.w / 2 - (nw + z * 0.38) / 2, bs = c.U * 0.3; c.sfx(0.05, c.S.s.move, 0.8); if (old) c.sfx(c.b, "pen", 0.9); c.sfx(d, c.S.s.hit); c.sfx(d + 0.05, "coins", 0.8); c.sfx(d + c.b, "purchase", 0.7);
      return { layers: [head(c, k, str(s.name), [a[0], a[1] + a[3] * 0.02, a[2] * (c.P ? 0.7 : 1), a[3] * 0.18], big(c, str(s.name), 0.12, 0.06), { align: c.P ? "left" : "center" }), ...(old ? [txt(c, f(old) + str(s.unit), [a[0], a[1] + a[3] * 0.24, a[2], a[3] * 0.13], c.U * 0.09, { font: "$num", weight: 700, color: k.fg, align: "center", opacity: keys([0, 1, "hold"], [d, 1, "linear"], [d + 0.3, 0.55]), tin: { type: "rise", by: "line", dur: 0.4 } }), c.L("shape", { shape: "line", x: c.w / 2, y: a[1] + a[3] * 0.305, w: c.U * 0.46, h: 10, rot: -5, fill: null, stroke: { color: k.ac === "$fg" ? "$fg" : k.ac, w: c.U * 0.013, cap: "round" }, trim: { to: to(0, 1, c.b, 0.25, "outCubic") } })] : []),
        txt(c, f(now), [x0, y - z * 0.6, nw + z * 0.1, z * 1.2], z, { font: "$num", weight: 900, color: k.ac === "$fg" ? k.fg : k.ac, start: d, lh: 1, align: "center", fit: false, width: 0, ...(c.S.num?.(c, k) ?? {}), x: x0 + nw / 2, ax: 0.5, in: { type: "stamp", dur: 0.28 }, loop: { type: "beat", amt: 0.7 }, ...(c.S.id === "pop" ? { stroke: { color: "$fg", w: c.U * 0.024 }, extrude: { color: "$fg", depth: c.U * 0.022, angle: 50 } } : {}) }), txt(c, str(s.unit), [x0 + nw + z * 0.07, y - z * 0.4, z * 0.5, z * 0.76], z * 0.32, { font: "$head", weight: 900, color: k.fg, v: "bot", start: d, in: { type: "pop", dur: 0.3, delay: 0.1 } }),
        ...(s.badge ? [c.L("shape", { shape: "burst", n: 18, inner: 0.86, x: c.P ? c.w - c.M - bs * 0.35 : a[0] + a[2] * 0.9, y: a[1] + a[3] * (c.P ? 0.1 : 0.2), w: bs, h: bs, fill: badge(k), start: d + c.b, in: { type: "spin", dur: 0.4 }, loop: { type: "sway", amt: 1.4 }, depth: 1.3 }), txt(c, str(s.badge), [(c.P ? c.w - c.M - bs * 0.35 : a[0] + a[2] * 0.9) - bs * 0.38, a[1] + a[3] * (c.P ? 0.1 : 0.2) - bs * 0.3, bs * 0.76, bs * 0.6], bs * 0.34, { font: "$head", weight: 900, color: on(badge(k)), align: "center", start: d + c.b, in: { type: "pop", dur: 0.3, delay: 0.1 }, rot: -8, depth: 1.3 })] : [])], scene: { cam: { shake: [{ at: d, amt: 1 }], beat: 0.5 } } }; }
  },
  /* ===== 雰囲気 ===== */
  {
    id: "mood", label: "間（ま）", group: "雰囲気", desc: "動く背景に短い言葉だけ。場面の息つぎに", beats: 8, slots: [t("text", "言葉", "息をととのえる。"), ch("bg", "背景", "auto", [["auto", "作風に合わせる"], ["silk", "絹"], ["mesh", "色の溶け合い"], ["ribbons", "帯"], ["waves", "重なる波"], ["metaball", "しずく"], ["smoke", "煙"], ["caustic", "水面"], ["topo", "等高線"], ["scales", "青海波"], ["bokeh", "玉ぼけ"], ["print", "刷りのぼかし"], ["sky", "空"], ["rings", "輪"], ["tunnel", "奥へ"], ["terrazzo", "石片"]])],
    build: (c, k, s) => { const g = !s.bg || s.bg === "auto" ? c.S.mood ?? "silk" : str(s.bg), dk = ["silk", "mesh", "ribbons", "smoke", "caustic", "print", "waves"].includes(g); c.sfx(0, "whoosh_long", 0.5);
      const col: Record<string, string[]> = { silk: ["$b", "$a", "$c"], mesh: ["$a", "$b", "$c", "$d"], ribbons: ["$bg", "$a", "$b", "$c"], waves: ["$bg", "$c", "$a", "$b"], metaball: ["$bg", "$a", "$c"], smoke: ["$bg", "$b", "$bg", "$a"], caustic: ["$a", "$b", "$bg"], topo: ["$bg", "$fg", "$c"], scales: ["$bg", "$a"], bokeh: ["$fg", "$a", "$b", "$c"], print: ["$bg", "$a", "$b"], sky: ["$b", "$a", "$c", "$c"], rings: ["$a", "$b", "$c", "$d"], tunnel: ["$a", "$fg", "$a"], terrazzo: ["$bg", "$a", "$b", "$c"] };
      const extra: Record<string, object> = { topo: { p2: 1 }, sky: { p2: 0.25, p3: -0.08 } };
      return [c.L("gen", { gen: g as never, colors: col[g] ?? ["$bg", "$a", "$b", "$c"], depth: 0, speed: 0.9, ...(extra[g] ?? {}) }), ...(s.text ? [isV(c) ? vhead(c, k, str(s.text), [c.w * 0.3, c.h * 0.16, c.w * 0.4 + c.U * 0.05, c.h * 0.7], c.U * 0.075, { color: dk ? "#ffffff" : "$fg", x: c.w / 2 + c.U * 0.04 }) : head(c, k, str(s.text), inset(area(c), 0, c.h * 0.2), big(c, str(s.text), 0.1, 0.05), { align: "center", color: dk || g === "bokeh" || g === "rings" ? "#ffffff" : g === "tunnel" ? on("$a") : on(col[g]?.[0] ?? "$bg"), stroke: undefined, extrude: undefined, fx: undefined, ...(["rings", "ribbons", "waves", "terrazzo", "scales", "metaball"].includes(g) ? { color: "$fg", box: { color: "$bg", px: 0.55, py: 0.3, r: c.S.id === "kami" ? 0.6 : 0 } } : {}), ...(dk && g !== "waves" && g !== "ribbons" ? { shadow: { color: "#000000/0.28", blur: c.U * 0.03, y: 0 } } : {}) })] : [])]; }
  },
  {
    id: "lyric", label: "歌詞", group: "雰囲気", desc: "行が順に入れ替わる。歌や詩に", beats: 16, slots: [items("items", "行", ["夜が明ける前に", "窓をあけて", "街の音を*拾う*", "ここから始まる"], "1行に1つ", 8), HERO],
    build: (c, k, s) => { const L = list(s.items), n = Math.max(1, L.length), d = c.dur / n, a = area(c); return [...(s.hero === "none" ? [] : heroOf(c, k, c.P ? [a[0], a[1], a[2], a[3] * 0.5] : [c.w * 0.54, c.h * 0.08, c.w * 0.44, c.h * 0.84], s.hero)), ...L.map((x, i) => { c.sfx(i * d, c.S.s.move, 0.35); const hz = s.hero !== "none" && !c.P; const o = { start: i * d, ...(i < n - 1 ? { end: (i + 1) * d + 0.02 } : {}) }, al = ["left", "left", "right", "center"][i % 4] as "left";
      return isV(c) ? vhead(c, k, x, hz ? [a[0] + a[2] * 0.1 * (i % 3), a[1] + a[3] * 0.06 * (i % 2), a[2] * 0.3, a[3] * 0.85] : [a[0] + a[2] * (0.1 + 0.2 * (i % 3)), a[1] + a[3] * 0.06 * (i % 2), a[2] * 0.4, a[3] * 0.85], c.U * 0.1, o) : head(c, k, x, c.P ? [a[0], a[1] + a[3] * 0.54, a[2], a[3] * 0.4] : hz ? [a[0], a[1] + a[3] * [0.12, 0.4, 0.28, 0.2][i % 4]!, a[2] * 0.52, a[3] * 0.45] : [a[0], a[1] + a[3] * [0.1, 0.42, 0.3, 0.25][i % 4]!, a[2], a[3] * 0.45], big(c, x, hz ? 0.15 : 0.2, 0.09), { align: hz ? "left" : al, ...o }); })]; }
  },
  {
    id: "viz", label: "音を見せる", group: "雰囲気", desc: "曲に合わせて動く波形と曲名", beats: 16, slots: [t("title", "曲名", "Morning Loop"), t("artist", "作った人", "HAKUDO"), ch("kind", "波形", "mirror", [["mirror", "上下"], ["bars", "棒"], ["circle", "円"], ["wave", "線"], ["blocks", "目盛り"], ["dots", "点"]]), img("src", "ジャケット（任意）")],
    build: (c, k, s) => { const a = area(c), sq = c.P ? a[2] * 0.82 : a[3] * 0.62, kd = str(s.kind) || "mirror", cir = kd === "circle";
      const art: Box = c.P ? [c.w / 2 - sq / 2, a[1], sq, sq] : [a[0], a[1] + a[3] * 0.02, sq, sq], tx: Box = c.P ? [a[0], art[1] + sq + c.U * 0.05, a[2], a[3] * 0.16] : [a[0] + sq + c.U * 0.07, a[1] + a[3] * 0.08, a[2] - sq - c.U * 0.07, a[3] * 0.4];
      return [...(cir ? [c.L("viz", { kind: "circle", n: 96, x: art[0] + sq / 2, y: art[1] + sq / 2, w: sq * 1.7, h: sq * 1.7, color: k.ac, thick: 0.5, gain: 1.2 })] : []), ...(s.src ? [image(c, s.src, art, { kb: undefined, loop: { type: "beat", amt: 0.5 }, r: cir ? sq / 2 : 0, in: { type: "zoom", dur: 0.7 } })] : c.S.hero(c, k, art, 0)), head(c, k, str(s.title), [tx[0], tx[1], tx[2], tx[3] * 0.62], big(c, str(s.title), 0.13, 0.06), { v: "bot", align: c.P ? "center" : "left" }), body(c, k, str(s.artist), [tx[0], tx[1] + tx[3] * 0.68, tx[2], tx[3] * 0.3], c.U * 0.042, { v: "top", align: c.P ? "center" : "left" }),
        ...(cir ? [] : [c.L("viz", { kind: kd as never, n: c.P ? 40 : 72, x: c.w / 2, y: a[1] + a[3] * 0.87, w: a[2], h: a[3] * 0.26, color: k.ac, gain: 1.1 })])]; }
  },
  {
    id: "info", label: "日時・場所", group: "おわり", desc: "催しの日時や場所を表で見せる", beats: 12, slots: [t("title", "見出し", "秋の朝市"), items("items", "項目（名前：中身）", ["日時：10月12日（日）7:00〜11:00", "場所：駅前広場", "入場：無料"], "1行に1つ。「名前：中身」", 5), HERO],
    build: (c, k, s) => { const a = area(c), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), [l, r] = c.P ? split(a, true, 0.42, 0.03) : split(a, false, 0.42, 0.06), hb: Box = c.P ? [l[0], l[1], l[2], l[3] * 0.62] : [l[0], l[1] + l[3] * 0.3, l[2], l[3] * 0.7], tb: Box = c.P ? [l[0], l[1] + l[3] * 0.66, l[2], l[3] * 0.34] : [l[0], l[1], l[2], l[3] * 0.27], rh = Math.min(r[3] / n, c.U * 0.2), y0 = r[1] + (r[3] - rh * n) * (c.P ? 0 : 0.5); c.sfx(0.05, c.S.s.title, 0.8);
      return [...heroOf(c, k, hb, s.hero), head(c, k, str(s.title), tb, big(c, str(s.title), 0.14, 0.07)), ...L.flatMap((x, i) => { const j = x.search(/[：:]/), nm = j > 0 ? x.slice(0, j) : "", v = j > 0 ? x.slice(j + 1) : x, y = y0 + rh * i, d = c.b * (1 + i), lw = r[2] * (nm ? 0.22 : 0); c.sfx(d, c.S.s.pop, 0.7, { rate: 1 + i * 0.05 }); return [line(c, r[0], y, r[2], Math.max(2, c.U * 0.0028), k.fg, d), ...(nm ? [txt(c, nm, [r[0], y, lw, rh], c.U * 0.042, { font: "$body", weight: 700, color: k.ac === "$fg" ? k.fg : k.ac, tin: { type: "fade", by: "all", dur: 0.4, delay: d + 0.1 } })] : []), txt(c, v.trim(), [r[0] + lw, y + rh * 0.08, r[2] - lw, rh * 0.84], c.U * 0.062, { font: "$body", weight: 700, color: k.fg, lh: 1.3, tin: { type: "rise", by: "line", dur: 0.45, delay: d + 0.12 } })]; })]; }
  },
  {
    id: "cta", label: "行動をうながす", group: "おわり", desc: "最後のひと押し。ボタンと宛先", beats: 10, slots: [long("title", "言葉", "今日から、\nはじめよう。"), t("button", "ボタン", "無料で試す"), t("url", "宛先", "example.com"), t("note", "補足", "")],
    build: (c, k, s) => { const a = area(c), d = c.b * 2, bw = c.U * 0.56, bh = c.U * 0.125, y = a[1] + a[3] * 0.7, x = c.w / 2, col = k.ac === "$fg" ? "$fg" : k.ac === "#ffffff" ? "#ffffff" : k.ac, tc = on(col); c.sfx(0.05, c.S.s.title, 0.9); c.sfx(d, c.S.s.pop); c.sfx(d + c.b * 2, "click", 1); c.sfx(d + c.b * 2 + 0.05, c.S.s.end, 0.8);
      const press = keys([0, 1, "hold"], [d + c.b * 2 - 0.1, 1, "outCubic"], [d + c.b * 2, 0.93, "outBack"], [d + c.b * 2 + 0.25, 1]);
      return [head(c, k, str(s.title), [a[0], a[1] + a[3] * 0.1, a[2], a[3] * 0.46], big(c, str(s.title), 0.17, 0.08), { align: "center" }), ...(s.button ? [box(c, [x - bw / 2, y - bh / 2, bw, bh], col, { r: c.S.id === "swiss" || c.S.id === "tech" || isV(c) ? 0 : bh / 2, scale: press, in: { type: "pop", dur: 0.45, delay: d }, shadow: { color: "#000000/0.22", blur: c.U * 0.03, y: c.U * 0.012 } }), txt(c, str(s.button), [x - bw * 0.42, y - bh * 0.4, bw * 0.84, bh * 0.8], bh * 0.42, { font: "$head", weight: 800, color: tc, align: "center", scale: press, in: { type: "pop", dur: 0.45, delay: d } }), circ(c, x, y, bh, null, { start: d + c.b * 2, stroke: { color: col, w: keys([0, c.U * 0.02, "outExpo"], [0.7, 0]) }, scale: keys([0, 1, "outExpo"], [0.7, 6]), depth: 1 })] : []), ...(s.url ? [txt(c, str(s.url), [a[0], y + bh * 0.8, a[2], c.U * 0.08], c.U * 0.05, { font: "$num", weight: 600, color: k.fg, align: "center", tin: { type: "fade", by: "all", dur: 0.6, delay: d + 0.4 } })] : []), ...(s.note ? [txt(c, str(s.note), [a[0], a[1] + a[3] * 0.94, a[2], a[3] * 0.06], c.U * 0.024, { font: "$body", color: k.sub, align: "center", tin: { type: "fade", by: "all", delay: 1 } })] : [])]; }
  },
  {
    id: "logo", label: "しめの名前", group: "おわり", desc: "名前と一言で終わる。ロゴ画像も置ける", beats: 10, slots: [img("src", "ロゴ画像（任意）"), t("name", "名前", "HAKUDO"), t("tag", "一言", "動きを、拍に乗せる。"), t("url", "宛先", ""), HERO],
    build: (c, k, s) => { const a = area(c), hs = c.U * (c.P ? 0.46 : 0.36), y = a[1] + a[3] * 0.34, nm = str(s.name), no = s.hero === "none" && !s.src; c.sfx(0.05, c.S.s.end, 0.95);
      const nb: Box = [a[0], a[1] + a[3] * (no ? 0.32 : 0.58), a[2], a[3] * (no ? 0.3 : 0.18)];
      return { layers: [...(s.src ? [image(c, s.src, [c.w / 2 - hs * 0.8, y - hs / 2, hs * 1.6, hs], { fit: "contain", kb: undefined, kbx: undefined, in: { type: "zoom", dur: 0.9 } })] : heroOf(c, k, [c.w / 2 - hs / 2, y - hs / 2, hs, hs], s.hero)), head(c, k, nm, nb, big(c, nm, no ? 0.26 : 0.13, 0.06), { align: "center", ...(isV(c) ? { ls: 0.3 } : {}), tin: { ...c.S.head(c, k).tin!, delay: 0.25 }, tout: undefined, loop: undefined }), ...(s.tag ? [body(c, k, str(s.tag), [a[0], nb[1] + nb[3] + c.U * 0.015, a[2], c.U * 0.08], c.U * 0.046, { align: "center" })] : []), ...(s.url ? [txt(c, str(s.url), [a[0], nb[1] + nb[3] + c.U * 0.11, a[2], c.U * 0.06], c.U * 0.032, { font: "$num", weight: 600, color: k.ac === "$fg" ? k.fg : k.ac, align: "center", tin: { type: "fade", by: "all", dur: 0.6, delay: 1 } })] : [])], scene: cutScene(1.06, 1.07) }; }
  },
  {
    id: "credits", label: "流れる一覧", group: "おわり", desc: "名前の一覧が下から流れる", beats: 16, slots: [t("title", "見出し", "つくった人"), items("items", "役割：名前", ["企画：山田", "映像：佐藤", "音楽：ACE-Step 1.5 XL", "効果音：Kenney / earshot", "協力：みなさん"], "1行に1つ。「役割：名前」", 30)],
    build: (c, k, s) => { const L = list(s.items), z = c.U * 0.052, rh = z * 2.1, H = rh * (L.length + 3), y = keys([0, c.h * 0.62, "linear"], [c.dur, -H + c.h * 0.55]);
      const yy = (o: number) => y.map((q) => ({ ...q, v: q.v + o })); return [txt(c, str(s.title), [c.M, 0, c.w - 2 * c.M, z * 2], z * 1.5, { font: "$head", weight: 900, color: k.ac === "$fg" ? k.fg : k.ac, align: "center", y: yy(0) }), ...L.flatMap((x, i) => { const [a = "", b = ""] = x.split(/[：:]/), o = rh * (i + 2); return b ? [c.L("text", { text: a.trim(), font: "$body", weight: 500, size: z * 0.8, color: k.sub, x: c.w / 2 - c.U * 0.03, y: yy(o), ax: 1, align: "right" }), c.L("text", { text: b.trim(), font: "$body", weight: 700, size: z, color: k.fg, x: c.w / 2 + c.U * 0.03, y: yy(o), ax: 0, width: c.w / 2 - c.U * 0.03 - c.M, height: rh, fit: true })] : [c.L("text", { text: a.trim(), font: "$body", weight: 700, size: z, color: k.fg, x: c.w / 2, y: yy(o), align: "center" })]; })]; }
  }
];
export const recipeOf = (id: string): Recipe | undefined => RECIPES.find((r) => r.id === id);
export { steps };
