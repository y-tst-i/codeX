import type { ChartLayer, Color, Ease, Key, Layer, ShapeLayer } from "../engine/types";
import { smooth } from "../engine/shapes";
import { area, body, box, circ, head, keys, line, list, on, split, str, to, txt, type Box, type C, type Ground, type Recipe, type Slot } from "./core";
import { big, ch, items, long, num, pr, t, tall, wideZ } from "./parts";

/* 図解の型。どれも「題を読む → 図が順に組み上がる → 大事な1つが強調色になる」の順で見せる */

/** 濃さを付ける。すでに濃さの付いた色はそのまま */
export const al = (c: Color, a: number): Color => (c.includes("/") && !c.startsWith("on(") ? c : `${c}/${a}`);
const ROUND = new Set(["pop", "kami", "studio", "crayon", "keynote", "neon", "rosen"]), INKED = new Set(["pop", "manga", "crayon"]);
/** 作風に合わせた角の丸みと線の太さ */
export const rad = (c: C, h: number): number => (ROUND.has(c.S.id) ? Math.min(h * 0.28, c.U * 0.03) : 0);
export const lw = (c: C): number => c.U * ({ rosen: 0.014, pop: 0.008, crayon: 0.009, manga: 0.007, riso: 0.007, neon: 0.007, deco: 0.0032, mincho: 0.0028, cinema: 0.0028 }[c.S.id] ?? 0.005);
/** 主役の色。地と同じになる作風では文字の色 */
export const hot = (k: Ground): Color => (k.ac === "$fg" ? "$fg" : k.ac);
/** 並べて使う色。地に溶ける色を、作風ごとに外してある */
export const hues = (c: C, k: Ground): Color[] => { const l: Color[] = c.S.id === "manga" ? [hot(k), "$d", k.fg === "$fg" ? "$fg" : "#ffffff"] : c.S.id === "blueprint" ? [hot(k), "$b", "$fg"] : c.S.id === "deco" ? [hot(k), k.bg === "$c" ? "$b" : "$c", "$fg"] : [hot(k), "$b", "$c", "$d"]; return l.filter((q, i) => q !== k.bg && l.indexOf(q) === i); };
/** 図の中の四角。tone: 1=主役、0=ふつう、-1=ひかえめ */
export function plate(c: C, k: Ground, b: Box, d: number, tone: 0 | 1 | -1 = 0, o: Partial<ShapeLayer> = {}): ShapeLayer {
  const ink = INKED.has(c.S.id);
  return box(c, b, tone > 0 ? hot(k) : ink ? (k.dark ? "#ffffff" : "$c") : al(k.fg, tone < 0 ? 0.09 : 0.14), { r: rad(c, b[3]), ...(ink ? { stroke: { color: "$fg", w: lw(c) * 0.8 } } : {}), in: { type: c.S.id === "mincho" || c.S.id === "cinema" ? "fade" : ROUND.has(c.S.id) ? "pop" : "wipeR", dur: 0.45, delay: d }, ...o });
}
/** 図の中の四角に乗せる文字の色 */
export const pink = (c: C, k: Ground, tone: 0 | 1 | -1 = 0): Color => (tone > 0 ? on(hot(k)) : INKED.has(c.S.id) ? on(k.dark ? "#ffffff" : "$c", "$fg") : k.fg);
/** 図の中の文字 */
export const cap = (c: C, text: string, b: Box, size: number, color: Color, d: number, o: Parameters<typeof txt>[4] = {}): Layer => txt(c, text, b, size, { font: "$body", weight: 700, color, align: "center", lh: 1.25, tsume: 0.3, tin: { type: "rise", by: "line", dur: 0.4, delay: d }, ...o });
/** 画面の座標でそのまま描く線。描かれていく */
export const stroke = (c: C, d: string, color: Color, w: number, at: number, dur = 0.7, o: Partial<ShapeLayer> = {}): ShapeLayer => c.L("shape", { shape: "path", d, vb: [c.w, c.h], x: c.w / 2, y: c.h / 2, w: c.w, h: c.h, fill: null, stroke: { color, w, cap: "round" }, trim: { to: to(0, 1, at, dur, "inOut") }, ...o } as never);
/** 矢印の先 */
export const tip = (c: C, x: number, y: number, deg: number, s: number, color: Color, d: number): ShapeLayer => c.L("shape", { shape: "triangle", x, y, w: s, h: s * 0.9, rot: deg + 90, fill: color, in: { type: "pop", dur: 0.3, delay: d } } as never);
/** 「見出し：説明」を分ける */
export const pair = (x: string): [string, string] => { const m = /[：:]/.exec(x); return m ? [x.slice(0, m.index).trim(), x.slice(m.index + 1).trim()] : [x.trim(), ""]; };
/** 「名前, 数, 数, …, *」の行を読む */
export const rows = (x: unknown): { label: string; n: number[]; hi?: boolean }[] => list(x).map((q) => { const p = q.split(/[,，、：:\t]/).map((z) => z.trim()), hi = /^[*＊]$/.test(p.at(-1) ?? ""); return { label: p[0] ?? "", n: p.slice(1).filter((z) => z && !/^[*＊]$/.test(z)).map((z) => parseFloat(z.replace(/[^\d.-]/g, "")) || 0), ...(hi ? { hi: true } : {}) }; });

/** 題を上に、図を下に */
function onTop(c: C, k: Ground, title: string, max = 0.1): [Layer[], Box] {
  const a = area(c); c.sfx(0.05, c.S.s.move, 0.7);
  if (!title) return [[], a];
  const h = a[3] * (c.P ? 0.15 : 0.2), g = a[3] * (c.P ? 0.05 : 0.07); return [[head(c, k, title, [a[0], a[1], a[2], h], big(c, title, max, 0.055), { v: "top" })], [a[0], a[1] + h + g, a[2], a[3] - h - g]];
}
/** 題と説明を片側に、図を反対側に。縦長では上下 */
function aside(c: C, k: Ground, title: string, note: string, r = 0.4): [Layer[], Box] {
  const a = area(c); c.sfx(0.05, c.S.s.move, 0.7);
  if (!title && !note) return [[], a];
  if (c.P) { const t = c.Q ? 0.22 : 0.16, h = a[3] * (note ? t + 0.11 : t + 0.01); return [[head(c, k, title, [a[0], a[1], a[2], a[3] * t], big(c, title, 0.115, 0.06), { v: "top" }), ...(note ? [body(c, k, note, [a[0], a[1] + a[3] * (t + 0.015), a[2], a[3] * 0.09], c.U * 0.042, { v: "top" })] : [])], [a[0], a[1] + h + a[3] * 0.02, a[2], a[3] * 0.98 - h]]; }
  const [l, g] = split(a, false, r, 0.05); return [[head(c, k, title, [l[0], l[1] + l[3] * (note ? 0.14 : 0.2), l[2], l[3] * (note ? 0.44 : 0.6)], big(c, title, 0.115, 0.055), { v: note ? "bot" : "mid" }), ...(note ? [body(c, k, note, [l[0], l[1] + l[3] * 0.63, l[2], l[3] * 0.32], c.U * 0.042, { v: "top" })] : [])], g];
}
const TITLE = (d: string): Slot => t("title", "見出し", d), NOTE = (d = ""): Slot => long("note", "説明", d);

/** グラフを1つ置く型を作る */
function chartR(id: string, label: string, desc: string, slots: Slot[], mk: (s: Record<string, never>, c: C) => { data: ChartLayer["data"]; series?: string[]; unit?: string; max?: number; values?: boolean; r?: number }, kind: ChartLayer["kind"], o: { side?: number; sq?: boolean; beats?: number; snd?: (i: number) => number } = {}): Recipe {
  return { id, label, group: "図解", desc, beats: o.beats ?? 12, slots, build: (c, k, s) => {
    const m = mk(s, c), note = str((s as Record<string, unknown>).note), [h, g0] = o.side ? aside(c, k, str(s.title), note, o.side) : onTop(c, k, str(s.title)), n = m.data.length, st = c.b * 0.75;
    const foot = !o.side && note ? c.U * 0.075 : 0, z = Math.min(g0[2], g0[3]), g: Box = o.sq ? [g0[0] + (g0[2] - Math.min(g0[2], z * 1.35)) / 2, g0[1], Math.min(g0[2], z * 1.35), g0[3]] : [g0[0], g0[1], g0[2], g0[3] - foot];
    for (let i = 0; i < Math.min(8, n); i++) c.sfx(st + 0.15 + (o.snd?.(i) ?? i * 0.14), m.data[i]!.hi ? c.S.s.pop : c.S.s.data, m.data[i]!.hi ? 0.9 : 0.5, { rate: 1 + i * 0.05 });
    return [...h, c.L("chart", { kind, data: m.data, ...(m.series?.length ? { series: m.series } : {}), ...(m.unit ? { unit: m.unit } : {}), ...(m.max !== undefined ? { max: m.max } : {}), ...(m.values === false ? { values: false } : {}), x: g[0] + g[2] / 2, y: g[1] + g[3] / 2, w: g[2], h: g[3], start: st, hi: hot(k), color: al(k.fg, 0.26), ink: k.fg, r: m.r ?? rad(c, c.U * 0.07), fsize: Math.max(c.U * 0.034, Math.min(c.U * 0.05, g[3] * 0.078)) }),
      ...(foot ? [txt(c, note, [g0[0], g0[1] + g0[3] - foot * 0.8, g0[2], foot * 0.8], c.U * 0.032, { font: "$body", weight: 500, color: k.sub, v: "bot", tin: { type: "fade", by: "all", delay: 1 } })] : [])];
  } };
}

export const DIAGRAMS: Recipe[] = [
  {
    id: "venn", label: "重なり", group: "図解", desc: "2〜3個の円が寄ってきて、重なった所に答えが出る", beats: 10,
    slots: [TITLE("3つが重なる所に"), items("items", "円の名前", ["早い", "安い", "うまい"], "2〜3個", 3), long("center", "重なった所", "ここ"), NOTE("どれか1つなら、ほかの店にもあります。")],
    build: (c, k, s) => {
      const [h, g] = aside(c, k, str(s.title), str(s.note)), L = list(s.items).slice(0, 3), n = L.length, two = n < 3, S = two ? Math.min(g[2] * 0.98, g[3] * 1.45) : Math.min(g[2], g[3] * 1.02), D = S * (two ? 0.6 : 0.58), R = S * (two ? 0.19 : 0.2), cx = g[0] + g[2] / 2, cy = g[1] + g[3] / 2 + (two ? 0 : R * 0.22), A = two ? [180, 0] : [-90, 150, 30], H = hues(c, k), cols = [H[0]!, H[1 % H.length]!, H[2 % H.length]!], st = c.b * 0.75;
      L.forEach((_, i) => c.sfx(st + i * 0.22, c.S.s.pop, 0.75, { rate: 1 + i * 0.08 })); c.sfx(st + 0.9 + c.b, c.S.s.hit, 0.8);
      return [...h, ...L.flatMap((x, i) => { const a = (A[i]! * Math.PI) / 180, X = cx + Math.cos(a) * R, Y = cy + Math.sin(a) * R, d = st + i * 0.22, ink = INKED.has(c.S.id), lx = cx + Math.cos(a) * R * (two ? 1.75 : 1.72), ly = cy + Math.sin(a) * R * (two ? 1 : 1.68);
        return [circ(c, 0, 0, D, k.dark ? al(cols[i]!, 0.42) : al(cols[i]!, 0.34), { x: to(cx + Math.cos(a) * R * 2.6, X, d, 0.9), y: to(cy + Math.sin(a) * R * 2.6, Y, d, 0.9), stroke: { color: ink ? "$fg" : cols[i]!, w: lw(c) }, in: { type: "fade", dur: 0.3, delay: d } }), cap(c, x, [lx - D * 0.24, ly - D * 0.15, D * 0.48, D * 0.3], D * 0.13, k.fg, d + 0.45, { weight: 800, font: "$head" })]; }),
        ...(s.center ? [circ(c, cx, cy, D * 0.44, k.fg, { in: { type: "pop", dur: 0.5, delay: st + 0.9 + c.b, ease: "outBack" }, loop: { type: "beat", amt: 0.6 } }), txt(c, str(s.center), [cx - D * 0.19, cy - D * 0.16, D * 0.38, D * 0.32], D * 0.14, { font: "$head", weight: 900, color: on(k.fg), align: "center", lh: 1.15, in: { type: "pop", dur: 0.5, delay: st + 0.95 + c.b }, loop: { type: "beat", amt: 0.6 } })] : [])];
    }
  },
  {
    id: "circles", label: "入れ子の円", group: "図解", desc: "大きな円の中に小さな円。全体から自分の持ち場までの広さを見せる", beats: 10,
    slots: [TITLE("ねらうのは、ここ"), items("items", "外側から順に", ["市場ぜんたい：1兆円", "届けられる人：1200億円", "3年でとる分：60億円"], "「名前：大きさ」", 4), NOTE("")],
    build: (c, k, s) => {
      const [h, g] = aside(c, k, str(s.title), str(s.note)), L = list(s.items).slice(0, 4), n = Math.max(1, L.length), D0 = Math.min(g[2], g[3]), cx = g[0] + g[2] / 2, y1 = g[1] + (g[3] + D0) / 2, st = c.b * 0.75;
      return [...h, ...L.flatMap((x, i) => { const [a, v] = pair(x), last = i === n - 1, D = D0 * (1 - (i * 0.62) / Math.max(1, n - 1 || 1)), next = last ? 0 : D0 * (1 - ((i + 1) * 0.62) / (n - 1)), d = st + i * c.b * 0.75, band = last ? D * 0.7 : D - next, ty = y1 - D + (last ? D * 0.15 : band * 0.16), tw = last ? D * 0.8 : Math.min(D * 0.62, 2 * Math.sqrt(Math.max(1, (band * 0.5) * (D - band * 0.5)))), th = band * (last ? 1 : 0.72), col = last ? on(hot(k)) : k.fg; c.sfx(d, last ? c.S.s.hit : c.S.s.pop, 0.8, { rate: 0.9 + i * 0.08 });
        return [circ(c, cx, y1, D, last ? hot(k) : al(k.fg, 0.08 + i * 0.05), { ay: 1, ...(last ? {} : { stroke: { color: al(k.fg, 0.5), w: lw(c) * 0.6 } }), in: { type: "scale", dur: 0.7, delay: d, ease: "outBack" }, ...(last ? { loop: { type: "beat", amt: 0.5 } as const } : {}) }), cap(c, a, [cx - tw / 2, ty, tw, th * (v ? 0.42 : 1)], Math.min(c.U * 0.044, th * 0.34), col, d + 0.3, { v: v ? "bot" : "mid" }), ...(v ? [cap(c, v, [cx - tw / 2, ty + th * 0.46, tw, th * 0.52], Math.min(c.U * 0.07, th * 0.44), last ? col : k.fg, d + 0.38, { font: "$head", weight: 900, v: "top" })] : [])]; })];
    }
  },
  {
    id: "pyramid", label: "ピラミッド", group: "図解", desc: "下の段から積み上がる。土台と頂点の関係を見せる", beats: 10,
    slots: [long("title", "見出し", "土台があって、\nはじめて届く"), items("items", "上の段から順に", ["体験", "使いやすさ", "正しく動く", "安全"], "3〜5段。上から", 5), NOTE("")],
    build: (c, k, s) => {
      const [h, g] = aside(c, k, str(s.title), str(s.note)), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), W = Math.min(g[2], g[3] * 1.25), H = Math.min(g[3], W * 0.84), cx = g[0] + g[2] / 2, y0 = g[1] + (g[3] - H) / 2, gap = H * 0.022, rh = (H - gap * (n - 1)) / n, top = 0.24, ww = (u: number) => W * (top + (1 - top) * u), st = c.b * 0.75;
      return [...h, ...L.flatMap((x, i) => { const y = y0 + i * (rh + gap), a = ww((y - y0) / H), b = ww((y - y0 + rh) / H), o = n - 1 - i, d = st + o * c.b * 0.5, hi = i === 0, ink = INKED.has(c.S.id); c.sfx(d, hi ? c.S.s.hit : c.S.s.pop, hi ? 0.9 : 0.7, { rate: 0.9 + o * 0.08 });
        return [c.L("shape", { shape: "path", d: `M${(b - a) / 2} 0H${(b + a) / 2}L${b} ${rh}H0Z`, vb: [b, rh], x: cx, y: y + rh / 2, w: b, h: rh, fill: hi ? hot(k) : ink ? "#ffffff" : al(k.fg, 0.1 + i * 0.05), ...(ink ? { stroke: { color: "$fg", w: lw(c) * 0.8 } } : {}), in: { type: "drop", dur: 0.55, delay: d, ease: "outBack", amt: 0.8 } } as never), cap(c, x, [cx - a * 0.46, y + rh * 0.12, a * 0.92, rh * 0.76], Math.min(rh * 0.36, c.U * 0.062), hi ? on(hot(k)) : ink ? "$fg" : k.fg, d + 0.2, { font: "$head", weight: 800 })]; })];
    }
  },
  {
    id: "cycle", label: "めぐり", group: "図解", desc: "3〜6個の段階が輪になって回り続ける", beats: 12,
    slots: [long("title", "見出し", "使うほど、\nよくなる"), items("items", "段階", ["作る", "届ける", "聞く", "直す"], "3〜6個", 6), t("center", "真ん中の言葉", "1週間"), NOTE("")],
    build: (c, k, s) => {
      const [h, g] = aside(c, k, str(s.title), str(s.note)), L = list(s.items).slice(0, 6), n = Math.max(2, L.length), S = Math.min(g[2], g[3]), nd = S * (n > 4 ? 0.23 : 0.27), R = (S - nd) / 2, cx = g[0] + g[2] / 2, cy = g[1] + g[3] / 2, st = c.b * 0.75, gp = c.b * 0.75, P = (deg: number): [number, number] => { const a = ((deg - 90) * Math.PI) / 180; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; }, pad = ((nd * 0.62) / R) * (180 / Math.PI), Z = L.length || 1, F = 360 / Z, end = st + gp * Z;
      return [...h, ...L.flatMap((_, i) => { const a = i * F + pad, b = (i + 1) * F - pad - 3, [x1, y1] = P(a), [x2, y2] = P(b), d = st + gp * i + 0.25, W = lw(c) * 1.3; return [stroke(c, `M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`, al(k.fg, 0.55), W, d, 0.4), tip(c, x2, y2, b + 3, W * 4.6, k.fg, d + 0.32)]; }),
        ...L.flatMap((x, i) => { const [X, Y] = P(i * F), d = st + gp * i, ink = INKED.has(c.S.id), span = Z * c.b; c.sfx(d, c.S.s.pop, 0.75, { rate: 1 + i * 0.07 });
          // 組み上がったあとは、拍ごとに1つずつ順に光る
          const lit: Key[] = [{ t: 0, v: 0, e: "hold" }]; for (let q = end + i * c.b; q < c.dur; q += span) lit.push({ t: q, v: 0, e: "outCubic" }, { t: q + 0.12, v: 1, e: "linear" }, { t: q + c.b * 0.8, v: 1, e: "outCubic" }, { t: q + c.b, v: 0, e: "hold" });
          return [circ(c, X, Y, nd, ink ? "#ffffff" : al(k.fg, 0.14), { stroke: { color: ink ? "$fg" : al(k.fg, 0.5), w: lw(c) * 0.7 }, in: { type: "pop", dur: 0.45, delay: d } }), circ(c, X, Y, nd, hot(k), { opacity: lit, scale: lit.map((q) => ({ ...q, v: 1 + q.v * 0.08 })) }), cap(c, x, [X - nd * 0.42, Y - nd * 0.3, nd * 0.84, nd * 0.6], nd * 0.24, ink ? "$fg" : k.fg, d + 0.15, { font: "$head", weight: 800 }), cap(c, x, [X - nd * 0.42, Y - nd * 0.3, nd * 0.84, nd * 0.6], nd * 0.24, on(hot(k)), 0, { font: "$head", weight: 800, tin: undefined, opacity: lit })]; }),
        ...(s.center ? [cap(c, str(s.center), [cx - R * 0.55, cy - R * 0.36, R * 1.1, R * 0.72], S * 0.13, hot(k), end, { font: "$head", weight: 900, tin: { type: "pop", by: "char", dur: 0.4, gap: 0.04, delay: end } })] : [])];
    }
  },
  {
    id: "flow", label: "流れ図", group: "図解", desc: "矢羽根がつながって、左から右へ工程が進む", beats: 12,
    slots: [TITLE("申し込みから、3日で届く"), items("items", "工程（名前：説明）", ["申し込む：1分で終わります", "確かめる：担当が電話します", "用意する：その日のうちに", "届く：玄関まで運びます"], "3〜5個。「名前：説明」", 5), ch("hi", "目立たせる所", "last", [["last", "最後"], ["first", "最初"], ["none", "なし"]])],
    build: (c, k, s) => {
      const [h, g] = onTop(c, k, str(s.title)), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), st = c.b * 0.75, gp = Math.min(c.b, (c.dur * 0.6) / n), hiI = s.hi === "none" ? -1 : s.hi === "first" ? 0 : n - 1, ink = INKED.has(c.S.id);
      return [...h, ...L.flatMap((x, i) => { const [a, d2] = pair(x), d = st + i * gp, hi = i === hiI, fill = hi ? hot(k) : ink ? "#ffffff" : al(k.fg, 0.1 + i * 0.035), tc = hi ? on(hot(k)) : ink ? "$fg" : k.fg; c.sfx(d, hi ? c.S.s.hit : c.S.s.pop, 0.75, { rate: 1 + i * 0.06 });
        if (c.P) { const rh = g[3] / n, bh = rh * 0.8, q = bh * 0.16, y = g[1] + rh * i; return [c.L("shape", { shape: "path", d: `M0 0L${g[2] / 2} ${q}L${g[2]} 0V${bh}L${g[2] / 2} ${bh + q}L0 ${bh}Z`, vb: [g[2], bh + q], x: g[0] + g[2] / 2, y: y + (bh + q) / 2, w: g[2], h: bh + q, fill, ...(ink ? { stroke: { color: "$fg", w: lw(c) * 0.8 } } : {}), in: { type: "drop", dur: 0.45, delay: d, amt: 0.5 } } as never), cap(c, a, [g[0] + g[2] * 0.06, y + q + bh * 0.08, g[2] * 0.88, bh * (d2 ? 0.4 : 0.72)], Math.min(bh * 0.3, c.U * 0.075), tc, d + 0.15, { font: "$head", weight: 900 }), ...(d2 ? [cap(c, d2, [g[0] + g[2] * 0.06, y + q + bh * 0.5, g[2] * 0.88, bh * 0.36], Math.min(bh * 0.2, c.U * 0.044), tc, d + 0.25, { weight: 500 })] : [])]; }
        const w = g[2] / n, bh = Math.min(g[3] * 0.42, w * 0.62), q = Math.min(bh * 0.28, w * 0.16), y = g[1] + g[3] * 0.1, X = g[0] + w * i, W = w + q * 0.72; return [c.L("shape", { shape: "path", d: i ? `M0 0H${W - q}L${W} ${bh / 2}L${W - q} ${bh}H0L${q} ${bh / 2}Z` : `M0 0H${W - q}L${W} ${bh / 2}L${W - q} ${bh}H0Z`, vb: [W, bh], x: X + W / 2 - (i === n - 1 ? q * 0.36 : 0), y: y + bh / 2, w: W - (i === n - 1 ? q * 0.72 : 0), h: bh, fill, ...(ink ? { stroke: { color: "$fg", w: lw(c) * 0.8 } } : {}), in: { type: "wipeR", dur: 0.4, delay: d } } as never), cap(c, a, [X + q * (i ? 1.15 : 0.4), y + bh * 0.16, w - q * (i ? 1.3 : 0.7), bh * 0.68], Math.min(bh * 0.24, c.U * 0.062), tc, d + 0.15, { font: "$head", weight: 900 }), ...(d2 ? [cap(c, d2, [X + q * 0.4, y + bh + g[3] * 0.07, w - q * 0.9, g[3] * 0.34], c.U * 0.04, k.sub, d + 0.28, { align: "left", v: "top", weight: 500, lh: 1.5 })] : [])]; })];
    }
  },
  {
    id: "tree", label: "枝分かれ", group: "図解", desc: "1つの問いを、枝に分けていく。原因や選択肢の整理に", beats: 14,
    slots: [TITLE("売上は、3つに分けられる"), t("root", "おおもと", "売上"), items("items", "枝（名前：中身、中身）", ["来る人：新しい人、2回目の人", "買う割合：見やすさ、試しやすさ", "買う額：組み合わせ、値段"], "2〜4本。「名前：中身、中身」", 4)],
    build: (c, k, s) => {
      const [h, g] = onTop(c, k, str(s.title)), L = list(s.items).slice(0, 4).map((x) => { const [a, b] = pair(x); return { a, b: b.split(/[、,]/).map((q) => q.trim()).filter(Boolean).slice(0, 3) }; }), m = L.reduce((q, x) => q + Math.max(1, x.b.length), 0) || 1, rh = g[3] / m, W = [0.2, 0.27, 0.36], gx = g[2] * (1 - 0.83) / 2, x0 = g[0], x1 = x0 + g[2] * W[0]! + gx, x2 = x1 + g[2] * W[1]! + gx, cy = g[1] + g[3] / 2, W0 = lw(c), bh = Math.min(rh * 0.72, c.U * 0.12), st = c.b * 0.6, out: Layer[] = [], over: Layer[] = [], rh0 = Math.min(g[3] * 0.3, c.U * 0.2); let row = 0;
      const elbow = (xa: number, ya: number, xb: number, yb: number, d: number, col: Color) => { const mx = (xa + xb) / 2; out.push(stroke(c, `M${xa} ${ya}H${mx}V${yb}H${xb}`, col, W0, d, 0.4, { stroke: { color: col, w: W0, cap: "butt" } })); };
      over.push(plate(c, k, [x0, cy - rh0 / 2, g[2] * W[0]!, rh0], st, 1), cap(c, str(s.root), [x0 + g[2] * 0.012, cy - rh0 * 0.4, g[2] * W[0]! - g[2] * 0.024, rh0 * 0.8], Math.min(rh0 * 0.34, c.U * 0.07), on(hot(k)), st + 0.1, { font: "$head", weight: 900 })); c.sfx(st, c.S.s.pop, 0.9);
      L.forEach((x, i) => { const q = Math.max(1, x.b.length), y = g[1] + rh * (row + q / 2), d = st + 0.4 + i * c.b * 0.9; elbow(x0 + g[2] * W[0]!, cy, x1, y, d, al(k.fg, 0.6)); over.push(plate(c, k, [x1, y - bh * 0.6, g[2] * W[1]!, bh * 1.2], d + 0.25), cap(c, x.a, [x1 + bh * 0.15, y - bh * 0.5, g[2] * W[1]! - bh * 0.3, bh], bh * 0.46, pink(c, k), d + 0.35, { font: "$head", weight: 800 })); c.sfx(d + 0.25, c.S.s.pop, 0.7, { rate: 1.1 + i * 0.06 });
        x.b.forEach((z, j) => { const yy = g[1] + rh * (row + j + 0.5), e = d + 0.55 + j * 0.12; elbow(x1 + g[2] * W[1]!, y, x2, yy, e, al(k.fg, 0.4)); over.push(plate(c, k, [x2, yy - bh / 2, g[2] * W[2]!, bh], e + 0.25, -1), cap(c, z, [x2 + bh * 0.15, yy - bh * 0.42, g[2] * W[2]! - bh * 0.3, bh * 0.84], bh * 0.4, pink(c, k, -1), e + 0.35, { weight: 600 })); c.sfx(e + 0.25, c.S.s.data, 0.4, { rate: 1.2 + j * 0.1 }); }); row += q; });
      return [...h, ...out, ...over];
    }
  },
  {
    id: "fishbone", label: "原因の骨", group: "図解", desc: "結果に向かって、原因が骨のように集まる", beats: 14,
    slots: [TITLE("なぜ、遅れるのか"), t("result", "結果（頭）", "納期の遅れ"), items("items", "原因（名前：中身、中身）", ["人：慣れていない、足りない", "道具：古い、数が少ない", "進め方：確認が多い、口約束", "材料：届かない、品切れ"], "2〜6本", 6)],
    build: (c, k, s) => {
      const [h, g] = onTop(c, k, str(s.title)), L = list(s.items).slice(0, 6), n = Math.max(1, L.length), W = lw(c) * 1.4, st = c.b * 0.6, P = c.P;
      if (P) { const sx = g[0] + g[2] * 0.08, hh = g[3] * 0.13, y1 = g[1] + g[3] - hh, rh = (y1 - g[1]) / n; c.sfx(st, c.S.s.move, 0.6);
        return [...h, stroke(c, `M${sx} ${g[1]}V${y1}`, k.fg, W * 1.4, st, 1), plate(c, k, [g[0], y1, g[2], hh], st + 0.9, 1), cap(c, str(s.result), [g[0] + hh * 0.2, y1 + hh * 0.1, g[2] - hh * 0.4, hh * 0.8], hh * 0.46, on(hot(k)), st + 1, { font: "$head", weight: 900 }), ...L.flatMap((x, i) => { const [a, b] = pair(x), y = g[1] + rh * i, d = st + 0.3 + i * c.b * 0.6; c.sfx(d, c.S.s.pop, 0.7, { rate: 1 + i * 0.05 }); return [stroke(c, `M${sx + g[2] * 0.14} ${y + rh * 0.28}L${sx} ${y + rh * 0.62}`, al(k.fg, 0.7), W, d, 0.35), cap(c, a, [sx + g[2] * 0.17, y + rh * 0.06, g[2] * 0.7, rh * 0.4], Math.min(rh * 0.3, c.U * 0.07), hot(k), d + 0.1, { align: "left", font: "$head", weight: 900 }), ...(b ? [cap(c, b.replace(/[、,]/g, "・"), [sx + g[2] * 0.17, y + rh * 0.48, g[2] * 0.72, rh * 0.36], Math.min(rh * 0.22, c.U * 0.045), k.fg, d + 0.25, { align: "left", v: "top", weight: 500 })] : [])]; })]; }
      const cy = g[1] + g[3] / 2, hw = g[2] * 0.2, x1 = g[0] + g[2] - hw, m = Math.ceil(n / 2), sw = (x1 - g[0] - g[2] * 0.02) / m, rise = g[3] * 0.4; c.sfx(st, c.S.s.move, 0.6);
      return [...h, stroke(c, `M${g[0]} ${cy}H${x1}`, k.fg, W * 1.4, st, 0.9), plate(c, k, [x1, cy - g[3] * 0.17, hw, g[3] * 0.34], st + 0.75, 1), cap(c, str(s.result), [x1 + hw * 0.08, cy - g[3] * 0.14, hw * 0.84, g[3] * 0.28], Math.min(hw * 0.17, c.U * 0.07), on(hot(k)), st + 0.85, { font: "$head", weight: 900 }),
        ...L.flatMap((x, i) => { const [a, b] = pair(x), up = i % 2 === 0, col = Math.floor(i / 2), jx = g[0] + sw * (col + 1) - sw * 0.06, tx = jx - sw * 0.34, ty = cy + (up ? -rise : rise), d = st + 0.5 + i * c.b * 0.6, sub = b.split(/[、,]/).map((q) => q.trim()).filter(Boolean).slice(0, 2), lh = c.U * 0.085; c.sfx(d, c.S.s.pop, 0.7, { rate: 1 + i * 0.05 });
          return [stroke(c, `M${tx} ${ty}L${jx} ${cy}`, k.fg, W, d, 0.4), cap(c, a, [tx - sw * 0.5, up ? ty - lh * 0.95 : ty + lh * 0.02, sw * 0.96, lh * 0.92], c.U * 0.056, hot(k), d + 0.15, { font: "$head", weight: 900, v: up ? "bot" : "top" }), ...sub.flatMap((z, j) => { const u = 0.3 + j * 0.34, px = tx + (jx - tx) * u, py = ty + (cy - ty) * u, wd = sw * 0.5; return [line(c, px - wd, py, wd, W * 0.6, al(k.fg, 0.5), d + 0.3 + j * 0.1), cap(c, z, [px - wd - sw * 0.085, py - c.U * 0.056, wd, c.U * 0.05], c.U * 0.036, k.fg, d + 0.4 + j * 0.1, { weight: 600, align: "right", v: "bot" })]; })]; })];
    }
  },
  {
    id: "matrix", label: "位置どり", group: "図解", desc: "縦横2本の軸の上に、競合や選択肢を置く", beats: 12,
    slots: [long("title", "見出し", "空いているのは、\nここでした"), t("xl", "横の左", "安い"), t("xr", "横の右", "高い"), t("yt", "縦の上", "かんたん"), t("yb", "縦の下", "むずかしい"), items("items", "置く物（名前, 横, 縦, *）", ["A社, 78, 30", "B社, 62, 52", "C社, 24, 22", "D社, 84, 74", "私たち, 22, 84, *"], "0〜100。強調する物は最後に *", 8), NOTE("")],
    build: (c, k, s) => {
      const [h, g0] = aside(c, k, str(s.title), str(s.note), 0.38), D = rows(s.items), z = c.U * 0.038, p = c.U * 0.06, g: Box = [g0[0] + p * 1.4, g0[1] + p, g0[2] - p * 2.8, g0[3] - p * 2], cx = g[0] + g[2] / 2, cy = g[1] + g[3] / 2, W = lw(c), st = c.b * 0.6, ord = [...D].sort((a, b) => Number(!!a.hi) - Number(!!b.hi));
      return [...h, box(c, [cx, g[1], g[2] / 2, g[3] / 2], al(k.fg, 0.05), { in: { type: "fade", dur: 0.6, delay: st } }), stroke(c, `M${g[0]} ${cy}H${g[0] + g[2]}`, k.fg, W, st, 0.6), stroke(c, `M${cx} ${g[1] + g[3]}V${g[1]}`, k.fg, W, st + 0.15, 0.6), tip(c, g[0] + g[2], cy, 0, W * 4, k.fg, st + 0.5), tip(c, cx, g[1], -90, W * 4, k.fg, st + 0.65),
        cap(c, str(s.xl), [g[0] - p * 1.4, cy - z * 2.4, p * 3, z * 1.8], z, k.sub, st + 0.4, { align: "left", v: "bot" }), cap(c, str(s.xr), [g[0] + g[2] - p * 1.6, cy - z * 2.4, p * 3, z * 1.8], z, k.sub, st + 0.4, { align: "right", v: "bot" }), cap(c, str(s.yt), [cx - g[2] * 0.3, g[1] - p, g[2] * 0.6, p * 0.8], z, k.sub, st + 0.5), cap(c, str(s.yb), [cx - g[2] * 0.3, g[1] + g[3] + p * 0.2, g[2] * 0.6, p * 0.8], z, k.sub, st + 0.5),
        ...ord.flatMap((q, i) => { const X = g[0] + g[2] * Math.max(0.05, Math.min(0.95, (q.n[0] ?? 50) / 100)), Y = g[1] + g[3] * (1 - Math.max(0.06, Math.min(0.94, (q.n[1] ?? 50) / 100))), d = st + 0.8 + i * c.b * 0.5 + (q.hi ? c.b * 0.7 : 0), r = c.U * (q.hi ? 0.085 : 0.036); c.sfx(d, q.hi ? c.S.s.hit : c.S.s.data, q.hi ? 0.95 : 0.6, { rate: 1 + i * 0.05 });
          return [circ(c, X, Y, r, q.hi ? hot(k) : al(k.fg, 0.5), { in: { type: "pop", dur: 0.5, delay: d, ease: "outBack" }, ...(q.hi ? { loop: { type: "beat", amt: 1.4 } as const } : {}) }), ...(q.hi ? [circ(c, X, Y, r, null, { stroke: { color: hot(k), w: W }, scale: keys([0, 1, "hold"], [d, 1, "outCubic"], [d + 1, 2.6]), opacity: keys([0, 0, "hold"], [d, 1, "outCubic"], [d + 1, 0]) })] : []), cap(c, q.label, [X - c.U * 0.17, Y + r * 0.6, c.U * 0.34, c.U * (q.hi ? 0.08 : 0.055)], c.U * (q.hi ? 0.062 : 0.038), q.hi ? (k.ac === "$fg" ? k.fg : k.ac) : k.fg, d + 0.15, { v: "top", weight: q.hi ? 900 : 600, ...(q.hi ? { font: "$head" } : {}) })]; })];
    }
  },
  {
    id: "mindmap", label: "ひろがり", group: "図解", desc: "真ん中の言葉から、枝が四方へ伸びる", beats: 12,
    slots: [t("center", "真ん中", "朝ごはん"), items("items", "枝", ["パン", "季節の果物", "コーヒー", "家族の時間", "散歩の帰り", "手みやげ"], "3〜8個", 8)],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 8), n = Math.max(1, L.length), cx = c.w / 2, cy = a[1] + a[3] / 2, rx = a[2] * (c.P ? 0.34 : 0.38), ry = a[3] * (c.P ? 0.4 : 0.38), cw = c.U * (c.Q ? 0.3 : 0.42), chh = c.U * (c.Q ? 0.16 : 0.2), bw = Math.min(c.U * (c.P ? 0.36 : 0.42), a[2] * (c.Q ? 0.27 : 0.32)), bh = c.U * 0.105, st = c.b, gp = Math.min(c.b * 0.5, 0.35), W = lw(c), cols = [hot(k), "$b", "$c", "$d"]; c.sfx(0.05, c.S.s.title, 0.8);
      const up = Math.ceil(n / 2), at = (i: number): [number, number, number] => {
        if (!c.P) { const u = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2; return [Math.max(a[0] + bw / 2, Math.min(a[0] + a[2] - bw / 2, cx + Math.cos(u) * rx)), cy + Math.sin(u) * ry, u]; }
        // 縦長は上下に分けて、2つずつの段で並べる
        const top = i < up, m = top ? up : n - up, j = top ? i : i - up, r = Math.floor(j / 2), R = Math.ceil(m / 2), alone = j === m - 1 && m % 2 === 1, y = chh * 1.25 + ((ry + chh * 0.6 - chh * 1.25) * (r + 1)) / R, X = alone ? cx : cx + (j % 2 ? 1 : -1) * a[2] * 0.25, Y = cy + (top ? -y : y); return [X, Y, Math.atan2(Y - cy, X - cx)];
      };
      return [...L.flatMap((_, i) => { const [X, Y, u] = at(i), d = st + i * gp, bend = (i % 2 ? 1 : -1) * c.U * 0.07; return [stroke(c, `M${cx} ${cy}Q${((cx + X) / 2 - Math.sin(u) * bend).toFixed(1)} ${((cy + Y) / 2 + Math.cos(u) * bend).toFixed(1)} ${X.toFixed(1)} ${Y.toFixed(1)}`, al(k.fg, 0.55), W * 1.2, d, 0.45)]; }),
        plate(c, k, [cx - cw / 2, cy - chh / 2, cw, chh], 0.1, 1, { r: chh / 2, loop: { type: "beat", amt: 0.6 } }), cap(c, str(s.center), [cx - cw * 0.44, cy - chh * 0.38, cw * 0.88, chh * 0.76], c.U * 0.085, on(hot(k)), 0.2, { font: "$head", weight: 900, loop: { type: "beat", amt: 0.6 } }),
        ...L.flatMap((x, i) => { const [X, Y] = at(i), d = st + i * gp + 0.35, lp = { type: "float", amt: 0.5, speed: 0.8, phase: i * 0.37 } as const; c.sfx(d, c.S.s.pop, 0.7, { rate: 1 + i * 0.05 }); return [box(c, [X - bw / 2, Y - bh / 2, bw, bh], k.dark ? "$bg" : "#ffffff", { r: ROUND.has(c.S.id) || INKED.has(c.S.id) ? bh / 2 : 0, stroke: { color: INKED.has(c.S.id) ? "$fg" : cols[i % 4]!, w: W }, in: { type: "pop", dur: 0.45, delay: d }, loop: lp }), cap(c, x, [X - bw * 0.44, Y - bh * 0.4, bw * 0.88, bh * 0.8], bh * 0.46, on(k.dark ? "$bg" : "#ffffff", "$fg"), d + 0.1, { weight: 800, loop: lp })]; })]; 
    }
  },
  {
    id: "journey", label: "気持ちの山と谷", group: "図解", desc: "場面ごとの気持ちの上がり下がりを、1本の線で見せる", beats: 14,
    slots: [TITLE("つまずくのは、待つ時間でした"), items("items", "場面（名前, 高さ0〜100, *）", ["知る, 55", "店に行く, 72", "並んで待つ, 18, *", "食べる, 90", "また来る, 78"], "強調する所は最後に *", 7), t("up", "上の言葉", "うれしい"), t("down", "下の言葉", "つらい")],
    build: (c, k, s) => {
      const [h, g] = onTop(c, k, str(s.title)), D = rows(s.items).slice(0, 7), n = Math.max(1, D.length), z = c.U * 0.044, gx = c.U * 0.07, w = g[2] - gx * 2, H = g[3] - z * 3.4, y0 = g[1] + z * 1.2, X = (i: number) => g[0] + gx * 1.4 + (n > 1 ? (w * i) / (n - 1) : w / 2), Y = (v: number) => y0 + H * (1 - Math.max(0, Math.min(100, v)) / 100), pts = D.map((q, i): [number, number] => [X(i), Y(q.n[0] ?? 50)]), st = c.b * 0.75, span = Math.min(c.dur * 0.55, c.b * n), W = lw(c) * 1.8; c.sfx(st, c.S.s.move, 0.6);
      return [...h, stroke(c, `M${g[0]} ${Y(50)}H${g[0] + g[2]}`, al(k.fg, 0.3), lw(c) * 0.6, st, 0.6, { stroke: { color: al(k.fg, 0.35), w: lw(c) * 0.6, dash: [lw(c) * 3, lw(c) * 3] }, trim: undefined, in: { type: "fade", dur: 0.6, delay: st } }), cap(c, str(s.up), [g[0], y0 - z * 0.9, c.U * 0.3, z * 1.4], z * 0.8, k.sub, st, { align: "left" }), cap(c, str(s.down), [g[0], y0 + H - z * 0.6, c.U * 0.3, z * 1.4], z * 0.8, k.sub, st, { align: "left" }),
        ...(n > 1 ? [stroke(c, smooth(pts, false, 0.5), k.fg, W, st, span, { trim: { to: to(0, 1, st, span, "linear") } })] : []), ...D.flatMap((q, i) => { const [x, y] = pts[i]!, d = st + (span * i) / Math.max(1, n - 1), r = c.U * (q.hi ? 0.062 : 0.034), hc = q.hi ? hot(k) : k.fg, v0 = q.n[0] ?? 50, near = [D[i - 1], D[i + 1]].filter(Boolean).map((z) => z!.n[0] ?? 50), low = near.length ? near.reduce((p, z) => p + z, 0) / near.length > v0 : v0 < 50, bw = Math.min((w / Math.max(1, n - 1)) * 0.96, c.U * 0.36); c.sfx(d, q.hi ? c.S.s.hit : c.S.s.pop, q.hi ? 0.9 : 0.65, { rate: v0 < 50 ? 0.85 : 1.15 }); return [circ(c, x, y, r, hc, { stroke: { color: typeof k.bg === "string" ? k.bg : "$bg", w: r * 0.16 }, in: { type: "pop", dur: 0.4, delay: d } }), cap(c, q.label, [Math.max(g[0], Math.min(g[0] + g[2] - bw, x - bw / 2)), low ? y + r * 0.7 : y - r * 0.7 - z * 1.7, bw, z * 1.7], z * (q.hi ? 1.25 : 1), q.hi && k.ac !== "$fg" ? k.ac : k.fg, d + 0.12, { v: low ? "top" : "bot", weight: q.hi ? 900 : 700 })]; })];
    }
  },
  chartR("schedule", "予定表", "期間の帯が順に伸びる。計画や日程に", [TITLE("発売までの段取り"), items("cols", "目盛り（月など）", ["4月", "5月", "6月", "7月", "8月", "9月"], "1行に1つ", 12), items("items", "作業（名前, 始め, 終わり, *）", ["企画, 0, 1.5", "設計, 1, 3", "製作, 2.5, 4.5", "試験, 4, 5", "発売, 5, 6, *"], "目盛り1つ分が1。頭は0", 8), NOTE("")], (s) => { const cols = list(s.cols); return { data: rows(s.items).map((q) => ({ label: q.label, value: 0, from: q.n[0] ?? 0, to: q.n[1] ?? (q.n[0] ?? 0) + 1, ...(q.hi ? { hi: true } : {}) })), series: cols, max: cols.length || undefined }; }, "gantt", { snd: (i) => 0.35 + i * 0.16 }),
  chartR("funnel", "しぼり込み", "上から下へ、人数がしぼられていく", [long("title", "見出し", "100人が見て、\n5人が買う"), pr("data", "段階", [{ label: "見た人", value: 12000 }, { label: "店に来た人", value: 5400 }, { label: "試した人", value: 1800 }, { label: "買った人", value: 640, hi: true }]), t("unit", "単位", "人"), NOTE("")], (s) => ({ data: rowsOf(s.data), unit: str(s.unit) }), "funnel", { side: 0.36, snd: (i) => i * 0.32 }),
  chartR("radar", "くらべる網", "5つ前後の観点で、2つを重ねてくらべる", [long("title", "見出し", "使いやすさは、\n前の1.5倍"), items("items", "観点（名前, こちら, くらべる相手）", ["速さ, 82, 60", "安さ, 64, 72", "安心, 90, 55", "使いやすさ, 86, 52", "広さ, 58, 66"], "0〜100", 8), t("la", "こちらの名前", "新しい型"), t("lb", "相手の名前", "前の型"), NOTE("")], (s) => { const D = rows(s.items), two = D.some((q) => q.n.length > 1); return { data: D.map((q) => ({ label: q.label, value: q.n[0] ?? 0, ...(two ? { v2: q.n[1] ?? 0 } : {}), ...(q.hi ? { hi: true } : {}) })), max: 100, series: two ? [str(s.la), str(s.lb)] : [] }; }, "radar", { side: 0.36, sq: true, snd: (i) => i * 0.05 }),
  chartR("gauge", "メーター", "針が振れて、数字で止まる", [long("title", "見出し", "満足した人は、\n8割近く"), num("value", "数字", 78), num("max", "満点", 100), t("unit", "単位", "%"), t("label", "下の言葉", "満足度"), NOTE("")], (s) => ({ data: [{ label: str(s.label), value: Number(s.value) || 0, hi: true }], max: Math.max(1, Number(s.max) || 100), unit: str(s.unit) }), "gauge", { side: 0.36, sq: true, beats: 8, snd: () => 0.5 }),
  {
    id: "people", label: "人の数で", group: "図解", desc: "10人のうち何人かを、人の絵で見せる", beats: 8,
    slots: [num("value", "何人", 7), num("all", "全部で", 10), long("title", "言葉", "10人に*7人*が、\nまた来たいと答えた"), NOTE("")],
    build: (c, k, s) => { const a = area(c), n = Math.max(1, Math.min(100, Number(s.all) || 10)), v = Math.max(0, Math.min(n, Number(s.value) || 0)), gh = a[3] * (c.P ? 0.42 : 0.5); c.sfx(0.05, c.S.s.move, 0.7); for (let i = 0; i < Math.min(v, 10); i++) c.sfx(0.9 + i * (n > 20 ? 0.03 : 0.16), c.S.s.data, 0.6, { rate: 1 + i * 0.05 });
      return [c.L("chart", { kind: "picto", data: [{ label: "", value: v }], max: n, x: a[0] + a[2] / 2, y: a[1] + gh / 2 + a[3] * (c.P ? 0.06 : 0), w: a[2], h: gh, hi: hot(k), ink: k.fg }), head(c, k, tall(c, str(s.title), 3), [a[0], a[1] + gh + a[3] * (c.P ? 0.12 : 0.06), a[2], a[3] * (c.T ? 0.36 : c.P ? 0.3 : s.note ? 0.32 : 0.42)], c.T ? wideZ(c, k, tall(c, str(s.title), 3), a[2], 0.16) : big(c, str(s.title), 0.12, 0.06), { align: "center" }), ...(s.note ? [body(c, k, str(s.note), [a[0], a[1] + a[3] * 0.9, a[2], a[3] * 0.1], c.U * 0.036, { align: "center" })] : [])]; }
  },
  chartR("share", "内訳の帯", "帯の中の割合が、年ごとにどう変わったか", [TITLE("お店の売上が、6割をこえた"), items("series", "内訳の名前", ["店", "通販", "卸", "その他"], "左から順に", 5), items("items", "行（名前, 数, 数, …）", ["2024年, 38, 34, 18, 10", "2025年, 47, 28, 16, 9", "2026年, 61, 21, 12, 6, *"], "", 6), NOTE("")], (s) => ({ data: rows(s.items).map((q) => ({ label: q.label, value: 0, parts: q.n.length ? q.n : [1], ...(q.hi ? { hi: true } : {}) })), series: list(s.series), r: 0 }), "stack", { snd: (i) => i * 0.16 }),
  chartR("combo", "棒と折れ線", "量は棒、割合は線。2つの数を1枚で見せる", [TITLE("売上も、利益率も上がった"), items("items", "行（名前, 棒, 線, *）", ["1月, 40, 12", "2月, 58, 13", "3月, 55, 16", "4月, 76, 21", "5月, 74, 28", "6月, 98, 37, *"], "", 12), t("lb", "棒の名前", "売上"), t("la", "線の名前", "利益率"), t("unit", "棒の単位", ""), NOTE("")], (s) => ({ data: rows(s.items).map((q) => ({ label: q.label, value: q.n[0] ?? 0, v2: q.n[1] ?? 0, ...(q.hi ? { hi: true } : {}) })), series: [str(s.la), str(s.lb)], unit: str(s.unit) }), "combo", { snd: (i) => 0.25 + i * 0.12 }),
  chartR("plot", "散らばり", "点を1つずつ置いて、右上がり・右下がりを見せる", [TITLE("近いほど、よく来る"), items("items", "点（名前, 横, 縦, *）", ["中央店, 12, 82", "東店, 20, 74", "西店, 27, 77", "南店, 34, 62", "北店, 41, 66", "川店, 48, 52", "山店, 55, 47", "森店, 63, 50", "海店, 72, 35", "空店, 83, 28", "新店, 58, 78, *"], "強調する点は最後に *", 60), t("x", "横の軸", "駅からの分数"), t("y", "縦の軸", "来る回数"), NOTE("")], (s) => ({ data: rows(s.items).map((q) => ({ label: q.label, value: 0, x: q.n[0] ?? 0, y: q.n[1] ?? 0, ...(q.hi ? { hi: true } : {}) })), series: [str(s.x), str(s.y)] }), "scatter", { snd: (i) => 0.35 + i * 0.12 }),
  chartR("bubble", "大きさの円", "位置と大きさ、3つの数を1枚で見せる", [TITLE("伸びているのは、総菜"), items("items", "円（名前, 横, 縦, 大きさ, *）", ["弁当, 20, 40, 30", "総菜, 48, 74, 80, *", "飲み物, 72, 34, 45", "菓子, 84, 74, 20"], "", 12), t("x", "横の軸", "手間"), t("y", "縦の軸", "もうけ"), NOTE("")], (s) => ({ data: rows(s.items).map((q) => ({ label: q.label, value: q.n[2] ?? 10, x: q.n[0] ?? 0, y: q.n[1] ?? 0, ...(q.hi ? { hi: true } : {}) })), series: [str(s.x), str(s.y)] }), "bubble", { snd: (i) => 0.35 + i * 0.18 }),
  chartR("heat", "濃さの表", "曜日と時間など、2つの軸の混み具合を色の濃さで", [TITLE("混むのは、金曜の夜"), items("cols", "横の目盛り", ["11時", "13時", "15時", "17時", "19時", "21時"], "1行に1つ", 24), items("items", "行（名前, 数, 数, …）", ["月, 30, 42, 12, 20, 38, 18", "火, 28, 45, 14, 24, 40, 20", "水, 34, 50, 18, 26, 46, 26", "木, 32, 48, 20, 30, 55, 34", "金, 40, 58, 28, 52, 98, 86"], "", 12), NOTE("")], (s) => ({ data: rows(s.items).map((q) => ({ label: q.label, value: 0, parts: q.n.length ? q.n : [0] })), series: list(s.cols), values: false }), "heat", { snd: (i) => 0.3 + i * 0.15 }),
  chartR("treemap", "面積の図", "内訳を面積で。大きい順に敷きつめる", [long("title", "見出し", "毎月の支出の\n4割は、住まい"), pr("data", "内訳", [{ label: "住まい", value: 42, hi: true }, { label: "食費", value: 24 }, { label: "通信", value: 11 }, { label: "交通", value: 9 }, { label: "服", value: 7 }, { label: "趣味", value: 7 }]), t("unit", "単位", "%"), NOTE("")], (s) => ({ data: rowsOf(s.data), unit: str(s.unit) }), "treemap", { side: 0.34, snd: (i) => i * 0.11 }),
  {
    id: "explode", label: "分解図", group: "図解", desc: "重なった部品が上下に離れて、1枚ずつ名前が出る", beats: 14,
    slots: [long("title", "見出し", "4つの層で、\n音を守る"), items("items", "上の層から順に（名前：説明）", ["布：息が抜ける", "綿：低い音を吸う", "空気の層：響きを止める", "木の板：支える"], "2〜5枚。「名前：説明」", 5), NOTE("")],
    build: (c, k, s) => {
      const [h, g] = aside(c, k, str(s.title), str(s.note), 0.34), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), W = Math.min(g[2] * (c.P ? 0.56 : 0.54), g[3] * 0.8), hh = W * 0.46, th = W * 0.05, X = g[0] + W / 2, cy = g[1] + g[3] / 2, sp = Math.min((g[3] - hh - th) / Math.max(1, n - 1), hh * 0.95), t0 = c.b * 2, d0 = 0.9, cols = [hot(k), "$b", "$c", "$d", al(k.fg, 1)], close = th * 1.3, U = c.U; c.sfx(0.1, c.S.s.pop, 0.8); c.sfx(t0, c.S.s.move, 0.9);
      const Y = (i: number) => { const q = i - (n - 1) / 2; return [cy - th / 2 + q * close, cy - th / 2 + q * sp] as const; };
      return { layers: [...h, ...L.flatMap((_, j) => { const i = n - 1 - j, [a, b] = Y(i), y = keys([0, a, "hold"], [t0, a, "inOutBack" as Ease], [t0 + d0, b]), col = cols[i % 5]!, B: [number, number] = [W, hh + th], face = (d: string, fill: Color, shade?: string): Layer[] => [c.L("shape", { shape: "path", d, vb: B, x: X, y, w: B[0], h: B[1], fill, in: { type: "drop", dur: 0.5, delay: 0.1 + j * 0.09, amt: 0.5 } } as never), ...(shade ? [c.L("shape", { shape: "path", d, vb: B, x: X, y, w: B[0], h: B[1], fill: shade, in: { type: "drop", dur: 0.5, delay: 0.1 + j * 0.09, amt: 0.5 } } as never)] : [])];
        return [...face(`M0 ${hh / 2}L${W / 2} ${hh}V${hh + th}L0 ${hh / 2 + th}Z`, col, "#000000/0.22"), ...face(`M${W} ${hh / 2}L${W / 2} ${hh}V${hh + th}L${W} ${hh / 2 + th}Z`, col, "#000000/0.4"), ...face(`M${W / 2} 0L${W} ${hh / 2}L${W / 2} ${hh}L0 ${hh / 2}Z`, col, `#ffffff/${i ? 0.08 : 0.16}`)]; }),
        ...L.flatMap((x, i) => { const [a, b] = pair(x), y = Y(i)[1], d = t0 + d0 * 0.7 + i * c.b * 0.6, lx = X + W * 0.46, tx = g[0] + W + U * 0.05, tw = g[0] + g[2] - tx, z = Math.min(U * 0.056, sp * 0.34); c.sfx(d, c.S.s.data, 0.8, { rate: 1 + i * 0.08 }); return [line(c, lx, y, tx - lx - U * 0.012, lw(c) * 0.7, k.fg, d, { trim: { to: to(0, 1, d, 0.35) } }), cap(c, a, [tx, y - z * 1.35, tw, z * 1.5], z, k.ac === "$fg" ? k.fg : i === 0 ? k.ac : k.fg, d + 0.12, { align: "left", v: b ? "bot" : "mid", font: "$head", weight: 900, ...(b ? {} : { y }) }), ...(b ? [cap(c, b, [tx, y + z * 0.22, tw, z * 1.3], z * 0.68, k.sub, d + 0.2, { align: "left", v: "top", weight: 500 })] : [])]; })], scene: { cam: { zoom: keys([0, 1.06, "linear"], [t0, 1.04, "inOut"], [t0 + d0, 1], [c.dur + 1, 1.02]) } } };
    }
  }
];
function rowsOf(x: unknown): { label: string; value: number; hi?: boolean }[] { return (Array.isArray(x) ? x : list(x)).map((q) => { if (typeof q === "string") { const r = rows([q])[0]!; return { label: r.label, value: r.n[0] ?? 0, ...(r.hi ? { hi: true } : {}) }; } const o = q as Record<string, unknown>; return { label: String(o.label ?? ""), value: Number(o.value) || 0, ...(o.hi ? { hi: true } : {}) }; }).filter((q) => q.label || q.value); }
