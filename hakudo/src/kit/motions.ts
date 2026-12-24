import type { Color, Key, Layer, ShapeKind } from "../engine/types";
import { smooth } from "../engine/shapes";
import { area, body, box, circ, flat, head, inset, keys, line, list, on, split, str, to, txt, type Box, type Recipe } from "./core";
import { al, cap, hot, hues, lw, pair, pink, plate, rad, stroke } from "./diagrams";
import { big, ch, full, HERO, heroOf, image, img, items, kick, long, t, tall, wideZ } from "./parts";

/* 動きそのものが見どころの型 */
const SHAPES: ShapeKind[] = ["ellipse", "star", "rect", "heart", "polygon", "blob", "burst", "drop"];
/** 拍ごとに v を順に切り替える。d 秒で変わる */
const hop = (n: number, step: number, d: number, dur: number, e: Key["e"] = "outBack"): Key[] => { const o: Key[] = [{ t: 0, v: 0, e: "hold" }]; for (let i = 1; i < n && i * step < dur; i++) o.push({ t: i * step, v: i - 1, e }, { t: i * step + d, v: i, e: "hold" }); return o; };

export const MOTIONS: Recipe[] = [
  {
    id: "shapes", label: "形が変わる題字", group: "はじめ", desc: "1つの形が次々に別の形へ変わり、言葉も一緒に入れ替わる", beats: 12,
    slots: [items("items", "言葉（2〜6個）", ["考える", "つくる", "届ける", "喜ばれる"], "1行に1つ", 6), t("note", "下の言葉", "")],
    build: (c, k, s) => {
      const L = list(s.items).slice(0, 6), n = Math.max(1, L.length), a = area(c), step = c.dur / n, S = Math.min(a[2] * (c.P ? 1 : 0.6), a[3] * (c.P ? 0.62 : 1)), cx = c.w / 2, cy = a[1] + a[3] * (s.note ? 0.45 : 0.5), pal = hues(c, k), cols = L.map((_, i) => pal[i % pal.length]!), sh = Array.from({ length: n }, (_, i) => SHAPES[(i + c.i) % SHAPES.length]!), z = Math.min(S * 0.2, (S * 0.62) / Math.max(2, ...L.map((x) => [...x.replace(/\*/g, "")].length)));
      L.forEach((_, i) => c.sfx(i * step, i ? c.S.s.pop : c.S.s.title, 0.9, { rate: 1 + i * 0.06 }));
      return [c.L("shape", { shape: sh[0]!, x: cx, y: cy, w: S, h: S, n: 6, inner: 0.62, r: S * 0.06, fill: cols[0]!, ...(n > 1 ? { morph: { to: sh.slice(1).map((q) => ({ shape: q, n: q === "burst" ? 14 : q === "star" ? 6 : 6, inner: q === "burst" ? 0.78 : 0.68, r: S * 0.06 })), p: hop(n, step, 0.58, c.dur), colors: cols } } : {}), in: { type: "pop", dur: 0.5 }, rot: keys([0, -4, "linear"], [c.dur + 1, 5]), loop: { type: "beat", amt: 0.5 } } as never),
        ...L.map((x, i) => txt(c, x, [cx - S * 0.36, cy - S * 0.2, S * 0.72, S * 0.4], z, { font: "$head", weight: 900, color: on(cols[i]!), em: { color: on(cols[i]!) }, align: "center", lh: 1.1, start: i * step, ...(i < n - 1 ? { end: (i + 1) * step + 0.04 } : {}), tin: { type: "pop", by: "char", dur: 0.32, gap: 0.025, delay: i ? 0.14 : 0.2 }, ...(i < n - 1 ? { tout: { type: "fade", by: "all", dur: 0.12 } as const } : {}) })),
        ...(s.note ? [txt(c, str(s.note), [a[0], a[1] + a[3] * 0.92, a[2], a[3] * 0.08], c.U * 0.045, { font: "$body", weight: 600, color: k.sub, align: "center", tin: { type: "rise", by: "line", delay: 0.6 } })] : [])];
    }
  },
  {
    id: "weight", label: "太さが脈打つ題字", group: "はじめ", desc: "同じ言葉が何段も並び、拍に合わせて太くなったり細くなったりする", beats: 8,
    slots: [t("word", "言葉（短く）", "うごけ、文字"), t("note", "下の言葉", "")],
    build: (c, k, s) => {
      const w = str(s.word) || "うごけ", n = c.P ? 9 : 5, m = Math.max(2, [...w].length), z = Math.min((c.w * 0.94) / (m * 0.99), (c.h * (c.P ? 0.8 : 0.94)) / n), y0 = c.h / 2 - ((n - 1) * z) / 2, mid = (n - 1) / 2; c.sfx(0.05, c.S.s.title, 0.8); for (let b = 1; b * c.b * 2 < c.dur; b++) c.sfx(b * c.b * 2, c.S.s.data, 0.4);
      return [...Array.from({ length: n }, (_, i) => { const main = i === mid, ph = Math.abs(i - mid) * 0.09, q: Key[] = [{ t: 0, v: 100, e: "outCubic" }]; for (let b = 0; b * c.b < c.dur + 1; b++) q.push({ t: 0.05 + b * c.b + ph, v: b % 2 ? 180 : 880, e: "inOut" });
        return c.L("text", { text: w, font: "Hakudo Sans", weight: q, size: z * 0.94, lh: 1, tsume: 0, x: c.w / 2, y: y0 + i * z, align: "center", color: main ? (k.ac === "$fg" ? k.fg : k.ac) : al(k.fg, Math.max(0.16, 0.7 - Math.abs(i - mid) * 0.16)), in: { type: "wipeR", dur: 0.6, delay: Math.abs(i - mid) * 0.07 } }); }),
        ...(s.note ? [txt(c, str(s.note), [c.M, c.h - c.M - c.U * 0.09, c.w - 2 * c.M, c.U * 0.09], c.U * 0.045, { font: "$body", weight: 700, color: on(hot(k)), align: "center", box: { color: hot(k), px: 0.6, py: 0.3, grow: true }, tin: { type: "maskUp", by: "char", delay: c.b * 2 } })] : [])];
    }
  },
  {
    id: "ring", label: "回る文字の輪", group: "はじめ", desc: "文字が輪になって回り、その中に絵や写真、下に題", beats: 8,
    slots: [t("round", "輪にする言葉", "OPEN・2026.04.12・"), long("title", "題", "春、開店"), img("src", "真ん中の写真（任意）"), HERO],
    build: (c, k, s) => {
      const a = area(c), P = c.P, [l, r] = P ? split(a, true, 0.6, 0.02) : split(a, false, 0.5, 0.04), S = Math.min(l[2], l[3]) * 0.98, cx = l[0] + l[2] / 2, cy = l[1] + l[3] / 2, z = S * 0.092, rr = S / 2 - z * 0.62, D = S * 0.66, ib: Box = [cx - D / 2, cy - D / 2, D, D]; c.sfx(0.05, c.S.s.title, 0.9); c.sfx(0.1, c.S.s.move, 0.5);
      return [...(s.src ? [image(c, s.src, ib, { r: D / 2, kb: [1.05, 1.16], in: { type: "zoom", dur: 0.7 } })] : heroOf(c, k, inset(ib, D * 0.06), s.hero)),
        c.L("text", { text: str(s.round) || "・", font: "$head", weight: 800, size: z, tsume: 0, ls: 0.06, color: k.fg, x: cx, y: cy, align: "center", curve: { type: "circle", r: rr, speed: 0.55, fill: true }, tin: { type: "fade", by: "char", dur: 0.3, gap: 0.03 }, in: { type: "spin", dur: 1.1, amt: 0.4 } }),
        head(c, k, str(s.title), P ? r : [r[0], r[1] + r[3] * 0.18, r[2], r[3] * 0.64], big(c, str(s.title), P ? 0.2 : 0.17), { align: P ? "center" : "left", tin: { ...c.S.head(c, k).tin!, delay: 0.35 } })];
    }
  },
  {
    id: "wavy", label: "波うつ題字", group: "はじめ", desc: "文字が1つずつ波に乗って揺れ続ける。楽しい告知に", beats: 8,
    slots: [t("kicker", "小見出し", "この夏だけ"), long("title", "題", "わいわい\n水あそび"), t("sub", "説明", "8月3日・4日　川べりの広場で"), ch("type", "揺れ方", "wave", [["wave", "波"], ["hop", "順に跳ねる"], ["boil", "手描きのゆれ"]])],
    build: (c, k, s) => { const a = area(c), z = big(c, str(s.title), 0.27, 0.1), W = lw(c) * 2.2, cols = hues(c, k); c.sfx(0.05, c.S.s.title, 1); c.sfx(0.4, c.S.s.pop, 0.6);
      const wv = (y: number, i: number): Layer => c.L("shape", { shape: "wave", x: c.w / 2, y, w: c.w * 1.3, h: c.U * 0.05, n: 7, fill: null, stroke: { color: cols[i % cols.length]!, w: W, cap: "round" }, trim: { to: to(0, 1, 0.1 + i * 0.1, 1, "inOut") }, loop: { type: "sway", amt: 1.2, speed: 0.8, phase: i * 0.3 } } as never);
      return [...[0.05, 0.085].map((u, i) => wv(c.h * u, i)), ...[0.915, 0.95].map((u, i) => wv(c.h * u, i + 1)), ...kick(c, k, str(s.kicker), c.w / 2, a[1] + a[3] * (c.P ? 0.2 : 0.1), "center"), head(c, k, str(s.title), [a[0], a[1] + a[3] * (c.P ? 0.26 : 0.18), a[2], a[3] * (c.P ? 0.42 : 0.6)], z, { align: "center", vertical: undefined, tin: { type: "pop", by: "char", dur: 0.45, gap: 0.05, ease: "outBack" }, tloop: { type: (str(s.type) || "wave") as "wave", amt: s.type === "boil" ? 1.6 : 0.62, speed: 0.9 } }), ...(s.sub ? [body(c, k, str(s.sub), [a[0], a[1] + a[3] * (c.P ? 0.7 : 0.82), a[2], a[3] * 0.1], c.U * 0.046, { align: "center", tin: { type: "rise", by: "line", dur: 0.5, delay: c.b * 1.5 } })] : [])]; }
  },
  {
    id: "chat", label: "会話", group: "言葉", desc: "吹き出しが交互に出る。やり取りや、よくある悩みに", beats: 14,
    slots: [t("title", "見出し", ""), items("items", "発言（頭に > で右側）", ["明日の集まり、何時から？", "> 10時だよ", "場所どこだっけ", "> 予定表に、ぜんぶ入ってる", "*神*"], "1行に1つ。自分（右側）は頭に >", 7)],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 7), n = Math.max(1, L.length), hh = s.title ? a[3] * 0.2 : 0, g: Box = [a[0] + (c.P ? 0 : a[2] * 0.12), a[1] + hh, c.P ? a[2] : a[2] * 0.76, a[3] - hh], rh = Math.min(g[3] / n, c.U * 0.19), y0 = g[1] + (g[3] - rh * n) / 2, z = Math.min(rh * 0.38, c.U * 0.062), gp = Math.min(c.b * 2, (c.dur - c.b * 1.5) / n), white = k.dark || INK(c.S.id) || (typeof k.bg === "string" && k.bg !== "$bg" && k.bg !== "#ffffff"), bg = white ? "#ffffff" : al(k.fg, 0.1);
      return [...(s.title ? [head(c, k, str(s.title), [a[0], a[1], a[2], a[3] * 0.15], big(c, str(s.title), 0.1, 0.055), { v: "top" as const })] : []), ...L.flatMap((x0, i) => { const me = /^[>＞]/.test(x0), x = x0.replace(/^[>＞]\s*/, ""), len = [...x.replace(/\*/g, "")].reduce((w, q) => w + (q.charCodeAt(0) < 256 ? 0.6 : 1.02), 0), w = Math.min(g[2] * 0.86, len * z + rh * 0.62), h = rh * 0.78, X = me ? g[0] + g[2] - w : g[0], y = y0 + rh * i, d = c.b * 0.3 + i * gp, fill = me ? hot(k) : bg, tc = me ? on(hot(k)) : on(white ? "#ffffff" : flat(k), "$fg", "$bg"), mv = { type: "pop", dur: 0.4, delay: d, ease: "outBack" } as const; c.sfx(d, c.S.s.pop, 0.8, { rate: me ? 1.15 : 0.95 });
        return [c.L("shape", { shape: "bubble", x: me ? X + w : X, y: y, ax: 0, ay: 0, w, h: h / 0.82, r: Math.min(h * 0.42, c.S.id === "swiss" || c.S.id === "tech" ? 0.01 : 999), ...(me ? { sx: -1 } : {}), fill, ...(INK(c.S.id) ? { stroke: { color: "$fg", w: lw(c) * 0.8 } } : {}), in: { type: "rise", dur: 0.35, delay: d, amt: 0.5 } } as never), cap(c, x, [X + rh * 0.24, y + h * 0.1, w - rh * 0.48, h * 0.8], z, tc, 0, { tin: undefined, in: { ...mv, type: "rise", dur: 0.35, amt: 0.5, ease: "outExpo" }, em: { color: tc, marker: undefined }, weight: 700 })]; })];
    }
  },
  {
    id: "qa", label: "質問と答え", group: "言葉", desc: "質問が先に出て、間を置いて答えが返る", beats: 12,
    slots: [long("q", "質問", "途中で、\nやめられますか？"), long("a", "答え", "*いつでも*やめられます。\n違約金はありません。")],
    build: (c, k, s) => {
      const a = area(c), [l, r] = c.P ? split(a, true, 0.44, 0.06) : [[a[0], a[1] + a[3] * 0.02, a[2], a[3] * 0.42] as Box, [a[0], a[1] + a[3] * 0.54, a[2], a[3] * 0.44] as Box], z = c.U * (c.P ? 0.18 : 0.2), d = c.b * 3; c.sfx(0.05, c.S.s.title, 0.8); c.sfx(d, c.S.s.hit, 0.9);
      const row = (b: Box, m: string, x: string, at: number, hi: boolean): Layer[] => { const y = c.P ? b[1] + z / 2 : b[1] + b[3] / 2, tb: Box = c.P ? [b[0], b[1] + z * 1.2, b[2], b[3] - z * 1.2] : [b[0] + z * 1.35, b[1], b[2] - z * 1.35, b[3]]; return [plate(c, k, [b[0], y - z / 2, z, z], at, hi ? 1 : 0, { r: rad(c, z) ? z / 2 : 0, in: { type: "pop", dur: 0.45, delay: at } }), cap(c, m, [b[0] + z * 0.1, y - z * 0.4, z * 0.8, z * 0.8], z * 0.56, pink(c, k, hi ? 1 : 0), at + 0.08, { font: "$num", weight: 800 }), head(c, k, x, tb, big(c, x, 0.105, 0.05), { v: c.P ? "top" : "mid", tin: { ...c.S.head(c, k).tin!, delay: at + 0.12 } })]; };
      return [...row(l, "Q", str(s.q), 0.05, false), ...(c.P ? [] : [line(c, a[0], a[1] + a[3] * 0.49, a[2], lw(c) * 0.6, al(k.fg, 0.3), d - 0.4)]), ...row(r, "A", str(s.a), d, true)];
    }
  },
  {
    id: "search", label: "検索窓", group: "言葉", desc: "検索窓に文字が打ち込まれ、候補が開き、答えが出る", beats: 12,
    slots: [t("query", "打ち込む言葉", "肩こり 5分で"), items("items", "候補", ["肩こり 5分で 楽になる", "肩こり 5分で 立ったまま", "肩こり 5分で 会社で"], "0〜4個", 4), long("answer", "最後に出す答え", "答えは、\n*椅子の高さ*でした。")],
    build: (c, k, s) => {
      const a = area(c), q = str(s.query), Q = [...q], L = list(s.items).slice(0, 4), W = Math.min(a[2], c.U * 1.25), H = c.U * 0.13, x = c.w / 2 - W / 2, y = a[1] + a[3] * (c.P ? 0.12 : 0.08), z = Math.min(H * 0.42, (W * 0.72) / Math.max(4, Q.length)), t0 = 0.4, gp = Math.min(0.11, (c.dur * 0.3) / Math.max(1, Q.length)), t1 = t0 + Q.length * gp + 0.15, t2 = Math.max(t1 + c.b * 2, c.dur * 0.5), rh = H * 0.72, ink = "#1a1c20", r = c.S.id === "swiss" || c.S.id === "tech" ? 0 : H * 0.36; for (let i = 0; i < Q.length; i++) c.sfx(t0 + i * gp, "tick", 0.45, { rate: 0.94 + ((i * 7) % 5) * 0.03 }); c.sfx(t1, c.S.s.move, 0.5); c.sfx(t2, c.S.s.hit, 0.9);
      const open = L.length ? keys([0, H, "hold"], [t1, H, "outExpo"], [t1 + 0.4, H + rh * L.length + H * 0.2, "hold"], [t2 - 0.3, H + rh * L.length + H * 0.2, "inOut"], [t2, H]) : H;
      return [c.L("shape", { shape: "rect", x: c.w / 2, y, ay: 0, w: W, h: open, r, fill: "#ffffff", stroke: { color: INK(c.S.id) ? "$fg" : "#1a1c20/0.14", w: INK(c.S.id) ? lw(c) : Math.max(1.5, c.U * 0.002) }, shadow: { color: "#0a1024/0.2", blur: c.U * 0.05, y: c.U * 0.015 }, in: { type: "rise", dur: 0.5 } }),
        c.L("shape", { shape: "ring", x: x + H * 0.5, y: y + H * 0.46, w: H * 0.3, h: H * 0.3, inner: 0.72, fill: hot(k) === "#ffffff" ? ink : hot(k), in: { type: "pop", dur: 0.4, delay: 0.1 } }), c.L("shape", { shape: "rect", x: x + H * 0.66, y: y + H * 0.63, w: H * 0.17, h: H * 0.055, r: H * 0.03, rot: 45, fill: hot(k) === "#ffffff" ? ink : hot(k), in: { type: "pop", dur: 0.4, delay: 0.1 } }),
        c.L("text", { text: q, font: "$body", weight: 700, size: z, tsume: 0, color: ink, x: x + H * 1, y: y + H / 2, ax: 0, tin: { type: "type", by: "char", gap: gp, dur: 0.02, delay: t0 } }), c.L("shape", { shape: "rect", x: keys(...Q.flatMap((_, i): [number, number, "hold"][] => [[i ? t0 + i * gp : 0, x + H * 1.04 + W_(Q.slice(0, i)) * z, "hold"]]), [t0 + Q.length * gp, x + H * 1.04 + W_(Q) * z]), y: y + H / 2, w: Math.max(2, H * 0.025), h: z * 1.2, fill: ink, opacity: Array.from({ length: Math.ceil(c.dur / 0.5) + 1 }, (_, i) => ({ t: i * 0.5, v: i % 2 ? 0 : 1, e: "hold" as const })) }),
        ...L.map((v, i) => txt(c, v, [x + H * 1, y + H + rh * i, W - H * 1.3, rh], z * 0.82, { font: "$body", weight: 500, color: "#1a1c20/0.78", start: t1, end: t2 - 0.12, tin: { type: "rise", by: "line", dur: 0.3, delay: 0.1 + i * 0.07 }, tout: { type: "fade", by: "all", dur: 0.15 } })),
        ...(s.answer ? [head(c, k, tall(c, str(s.answer), 4), [a[0], y + H * (c.T ? 2.2 : 1.7), a[2], a[1] + a[3] - y - H * (c.T ? 2.2 : 1.7)], c.T ? wideZ(c, k, tall(c, str(s.answer), 4), a[2], 0.21) : big(c, str(s.answer), 0.16, 0.07), { align: "center", start: t2, v: c.P ? "top" : "mid" })] : [])];
    }
  },
  {
    id: "code", label: "打ち込む画面", group: "言葉", desc: "黒い窓に文字が打ち込まれていく。技術や手順の紹介に", beats: 14,
    slots: [t("title", "窓の名前", "はじめかた"), items("items", "行（頭に $ で命令、# で注釈）", ["# 3行で始められます", "$ install hakudo", "準備ができました", "$ hakudo open", "http://localhost で開きました"], "1行に1つ", 9), t("note", "下の言葉", "")],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 9), n = Math.max(1, L.length), bh = s.note ? a[3] * 0.86 : a[3], bar = c.U * 0.075, z = Math.min(((bh - bar) * 0.8) / n / 1.75, (a[2] * 0.88) / (Math.max(8, ...L.map((x) => W_([...x]))) * 1.02), c.U * 0.062), rh = z * 1.75, y0 = a[1] + bar + (bh - bar - rh * n) / 2, tot = L.reduce((q, x) => q + Math.max(4, /^\$/.test(x) ? [...x].length : 4), 0), sp = Math.min(0.09, (c.dur * 0.72) / tot); let at = 0.5;
      return [box(c, [a[0], a[1], a[2], bh], "#14171c", { r: c.U * 0.02, stroke: { color: "#ffffff/0.14", w: Math.max(1.5, c.U * 0.002) }, shadow: { color: "#000000/0.35", blur: c.U * 0.07, y: c.U * 0.025 }, in: { type: "rise", dur: 0.6 } }), box(c, [a[0], a[1], a[2], bar], "#23272e", { r: c.U * 0.02, in: { type: "rise", dur: 0.6 } }), ...["#ff6158", "#ffbd2e", "#28c941"].map((q, i) => circ(c, a[0] + bar * (0.5 + i * 0.36), a[1] + bar / 2, bar * 0.22, q, { in: { type: "rise", dur: 0.6 } })), txt(c, str(s.title), [a[0] + bar * 2, a[1], a[2] - bar * 4, bar], bar * 0.36, { font: "$body", weight: 600, color: "#ffffff/0.7", align: "center", in: { type: "rise", dur: 0.6 } }),
        ...L.map((x, i) => { const cmd = /^\$/.test(x), note = /^#/.test(x), len = cmd ? [...x].length : 4, d = at; at += len * sp + 0.12; if (cmd) for (let q = 1; q < len; q += 2) c.sfx(d + q * sp, "tick", 0.35, { rate: 0.95 + ((q * 3) % 5) * 0.03 }); else c.sfx(d, c.S.s.data, 0.5); return c.L("text", { text: x.replace(/[*{}]/g, "\\$&").replace(/\\/g, ""), font: "IBM Plex Mono", weight: cmd ? 600 : 500, size: z, tsume: 0, color: cmd ? "#ffffff" : note ? "#ffffff/0.5" : "#7ee0a8", x: a[0] + a[2] * 0.055, y: y0 + rh * (i + 0.5), ax: 0, tin: cmd ? { type: "type", by: "char", gap: sp, dur: 0.02, delay: d } : { type: "fade", by: "all", dur: 0.2, delay: d } }); }),
        ...(s.note ? [txt(c, str(s.note), [a[0], a[1] + a[3] * 0.9, a[2], a[3] * 0.1], c.U * 0.044, { font: "$body", weight: 700, color: k.fg, align: "center", tin: { type: "rise", by: "line", delay: 1.2 } })] : [])];
    }
  },
  {
    id: "panels", label: "分割画面", group: "写真・商品", desc: "画面が帯に分かれ、上下から写真が入る。中央に言葉", beats: 10,
    slots: [img("a", "写真1"), img("b", "写真2"), img("c", "写真3"), img("d", "写真4"), long("text", "言葉", "4つの季節を、\nこの町で。")],
    build: (c, k, s) => {
      const n = c.P ? 3 : 4, src = [s.a, s.b, s.c, s.d], g = c.U * 0.012, sm = ["photo", "shop", "map", "feed"]; c.sfx(0, c.S.s.move, 0.9); c.sfx(0.18, c.S.s.move, 0.6, { rate: 1.12 }); c.sfx(c.b * 2, c.S.s.hit, 0.8);
      const z = big(c, str(s.text), 0.13, 0.065), a = area(c), col = hot(k) === "#ffffff" ? "$fg" : hot(k);
      return [...Array.from({ length: n }, (_, i) => { const b: Box = c.P ? [0, (c.h / n) * i + (i ? g / 2 : 0), c.w, c.h / n - (i && i < n - 1 ? g : g / 2)] : [(c.w / n) * i + (i ? g / 2 : 0), 0, c.w / n - (i && i < n - 1 ? g : g / 2), c.h], d = i * 0.09; return image(c, src[i], b, { ...(src[i] ? {} : { sample: sm[i] }), depth: 0, kb: i % 2 ? [1.18, 1.04] : [1.04, 1.18], ...(c.P ? { x: to((i % 2 ? 1.5 : -0.5) * c.w, b[0] + b[2] / 2, d, 0.75) } : { y: to((i % 2 ? 1.5 : -0.5) * c.h, b[1] + b[3] / 2, d, 0.75) }) }); }),
        ...(s.text ? [txt(c, str(s.text), [a[0], a[1] + a[3] * 0.25, a[2], a[3] * 0.5], z, { font: "$head", weight: 900, color: on(col), em: { color: on(col) }, align: "center", lh: 1.42, box: { color: col, px: 0.28, py: 0.1, line: true, grow: true }, tin: { type: "maskUp", by: "char", dur: 0.4, gap: 0.02, delay: c.b * 2 + 0.2 }, depth: 1.15 })] : [])];
    }
  },
  {
    id: "beforeafter", label: "写真の前と後", group: "写真・商品", desc: "境目の線が動いて、前と後の写真を見くらべる", beats: 12,
    slots: [img("a", "前の写真"), img("b", "後の写真"), t("la", "前の名前", "まえ"), t("lb", "後の名前", "あと"), t("title", "下の言葉", "壁を1枚、塗っただけ。")],
    build: (c, k, s) => {
      const X = keys([0, c.w * 0.98, "hold"], [c.b, c.w * 0.98, "inOut"], [c.b * 3.4, c.w * 0.16, "inOut"], [c.b * 6, c.w * 0.68, "inOut"], [c.b * 8.4, c.w * 0.32, "inOut"], [c.b * 10, c.w * 0.36]), F = full(c), wx = X.map((q) => ({ ...q, v: q.v - F[0] })), D = c.U * 0.085, tag = (x: string, side: 0 | 1, d: number): Layer[] => (x ? [txt(c, x, [side ? c.w - c.M - c.U * 0.4 : c.M, c.M, c.U * 0.4, c.U * 0.09], c.U * 0.05, { font: "$body", weight: 800, color: side ? on(hot(k)) : "#ffffff", align: side ? "right" : "left", depth: 0, box: { color: side ? hot(k) : "#101216/0.8", px: 0.5, py: 0.25, r: rad(c, 40) ? 0.4 : 0 }, in: { type: "fade", dur: 0.4, delay: d } })] : []); c.sfx(0.02, c.S.s.title, 0.6); [c.b, c.b * 3.6, c.b * 6.2].forEach((q) => c.sfx(q, c.S.s.move, 0.7));
      return { layers: [image(c, s.b, F, { ...(s.b ? {} : { sample: "photo" }), kb: [1.02, 1.08] }), image(c, s.a, F, { ...(s.a ? {} : { sample: "photo", fx: [{ type: "adjust", sat: 0.12, bright: -0.1 }] }), kb: [1.02, 1.08], clip: { type: "rect", x: 0, y: 0, w: wx, h: F[3] } }), c.L("shape", { shape: "rect", x: X, y: c.h / 2, w: Math.max(3, c.U * 0.006), h: c.h * 1.1, fill: "#ffffff" }), circ(c, 0, c.h / 2, D, "#ffffff", { x: X, shadow: { color: "#000000/0.35", blur: c.U * 0.03, y: c.U * 0.006 } }), ...[-1, 1].map((q) => c.L("shape", { shape: "triangle", x: X.map((v) => ({ ...v, v: v.v + q * D * 0.2 })), y: c.h / 2, w: D * 0.24, h: D * 0.2, rot: q * 90, fill: "#15171b" })), ...tag(str(s.la), 0, 0.3), ...tag(str(s.lb), 1, c.b * 1.6),
        ...(s.title ? [c.L("shape", { shape: "rect", x: c.w / 2, y: c.h, ay: 1, w: c.w * 1.1, h: c.h * 0.4, depth: 0, fill: { type: "linear", angle: 90, stops: [[0, "#000000/0"], [1, "#000000/0.72"]] } }), head(c, k, str(s.title), [area(c)[0], area(c)[1] + area(c)[3] * (c.P ? 0.84 : 0.8), area(c)[2], area(c)[3] * (c.P ? 0.16 : 0.2)], big(c, str(s.title), 0.095, 0.05), { color: "#ffffff", em: { color: "$c" }, v: "bot", vertical: undefined, align: "center" })] : [])], scene: { cam: {} } };
    }
  },
  {
    id: "telop", label: "人の紹介", group: "写真・商品", desc: "写真や動画の下に、名前と肩書きの帯。話している人に", beats: 10,
    slots: [img("src", "写真・動画"), t("role", "肩書き", "パン職人"), t("name", "名前", "森 しずか"), long("text", "話した言葉（任意）", "「朝4時の台所が、\nいちばん好きなんです」")],
    build: (c, k, s) => {
      const a = area(c), col = hot(k) === "#ffffff" ? "$fg" : hot(k), zn = c.U * 0.09, nw = Math.max(c.U * 0.42, W_([...str(s.name)]) * zn + c.U * 0.09), rw = W_([...str(s.role)]) * zn * 0.46 + c.U * 0.06, h1 = zn * 1.5, h2 = zn * 0.86, y = c.P ? a[1] + a[3] * 0.97 - h1 : c.h - c.M - h1; c.sfx(0.4, c.S.s.move, 0.8); c.sfx(0.75, c.S.s.pop, 0.6);
      return { layers: [image(c, s.src, full(c), { depth: 0.6, kb: [1.03, 1.12], ...(s.src ? {} : { sample: "photo" }) }), c.L("shape", { shape: "rect", x: c.w / 2, y: c.h / 2, w: c.w, h: c.h, depth: 0, fill: { type: "linear", angle: 90, stops: [[0.35, "#000000/0"], [1, "#000000/0.6"]] } }), ...(s.text ? [head(c, k, str(s.text), c.P ? [a[0], a[1] + a[3] * 0.56, a[2], a[3] * 0.24] : [c.w * 0.46, a[1] + a[3] * 0.1, c.w * 0.54 - c.M, a[3] * 0.6], big(c, str(s.text), 0.085, 0.045), { color: "#ffffff", em: { color: "$c" }, v: c.P ? "bot" : "mid", vertical: undefined, tin: { type: "rise", by: "line", dur: 0.6, gap: 0.18, delay: c.b * 2 }, shadow: { color: "#000000/0.5", blur: c.U * 0.03, x: 0, y: 2 } })] : []),
        c.L("shape", { shape: "rect", ax: 0, ay: 0, x: a[0], y, w: to(0, nw, 0.35, 0.6), h: h1, fill: col, depth: 0, r: rad(c, h1) * 0.6 }), txt(c, str(s.name), [a[0] + c.U * 0.045, y, nw - c.U * 0.07, h1], zn, { font: "$head", weight: 900, color: on(col), depth: 0, tin: { type: "maskUp", by: "char", dur: 0.45, gap: 0.03, delay: 0.6 } }), ...(s.role ? [c.L("shape", { shape: "rect", ax: 0, ay: 0, x: a[0], y: y - h2, w: to(0, rw, 0.55, 0.5), h: h2, fill: "#101216", depth: 0 }), txt(c, str(s.role), [a[0] + c.U * 0.03, y - h2, rw - c.U * 0.045, h2], zn * 0.46, { font: "$body", weight: 700, color: "#ffffff", depth: 0, tin: { type: "maskUp", by: "char", dur: 0.4, gap: 0.02, delay: 0.75 } })] : [])], scene: { cam: { hand: 0.35 } } };
    }
  },
  {
    id: "route", label: "道を進む", group: "雰囲気", desc: "曲がりくねった道を印が進み、着くたびに言葉が出る", beats: 16,
    slots: [t("title", "見出し", "1日のまわり方"), items("items", "立ち寄る所（名前：説明）", ["朝市：とれたての朝ごはん", "灯台：海を見おろす", "古い町：昼は小さな食堂で", "夕日の浜：終わりはここ"], "2〜5か所。「名前：説明」", 5)],
    build: (c, k, s) => {
      const a = area(c), L = list(s.items).slice(0, 5), n = Math.max(1, L.length), hh = s.title ? a[3] * (c.P ? 0.13 : 0.2) : 0, g: Box = [a[0], a[1] + hh, a[2], a[3] - hh], W = c.U * 0.034, st = c.b, tr = Math.min(1.1, (c.dur * 0.5) / n), stay = Math.max(0.2, (c.dur - st - c.b * 2 - tr * n) / n), pt = (i: number): [number, number] => (c.P ? [g[0] + g[2] * (i % 2 ? 0.8 : 0.2), g[1] + g[3] * ((i + 0.55) / n)] : [g[0] + g[2] * ((i + 0.5) / n), g[1] + g[3] * (i % 2 ? 0.7 : 0.3)]), pts: [number, number][] = [c.P ? [g[0] + g[2] * 0.5, g[1] - g[3] * 0.02] : [-c.U * 0.1, g[1] + g[3] * 0.62], ...(L.length ? L.map((_, i) => pt(i)) : [(c.P ? [g[0] + g[2] * 0.5, g[1] + g[3]] : [c.w + c.U * 0.1, g[1] + g[3] * 0.4]) as [number, number]])], d = smooth(pts, false, 0.6), P0: Key[] = [{ t: 0, v: 0, e: "hold" }], U: Key[] = [], col = hot(k), D = c.U * 0.09; if (s.title) c.sfx(0.05, c.S.s.title, 0.6);
      // 道のりの比は、点どうしの直線の長さで見積もる（曲がりは同じくらいなので十分近い）
      const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1])), sum = seg.reduce((x, y) => x + y, 0) || 1; let u = 0, T = st; const stops: number[] = [];
      seg.forEach((q) => { P0.push({ t: T, v: u, e: "inOut" }); u += q / sum; T += tr; P0.push({ t: T, v: u, e: "hold" }); stops.push(T); c.sfx(T - tr, c.S.s.move, 0.45); c.sfx(T, c.S.s.pop, 0.9, { rate: 1 + stops.length * 0.05 }); T += stay; }); U.push(...P0);
      return [...(s.title ? [head(c, k, str(s.title), [a[0], a[1], a[2] * (c.P ? 1 : 0.6), hh * 0.8], big(c, str(s.title), 0.1, 0.055), { v: "top" as const })] : []), stroke(c, d, al(k.fg, 0.16), W, 0, 0.01, { trim: undefined }), stroke(c, d, k.dark ? "#ffffff/0.9" : "#ffffff", W * 0.12, 0, 0.01, { trim: undefined, stroke: { color: k.dark ? al(k.fg, 0.7) : "#ffffff", w: W * 0.14, dash: [W * 0.6, W * 0.7] } }), stroke(c, d, col, W * 0.42, 0, 1, { trim: { to: U } }),
        ...L.flatMap((x, i) => { const [nm, ex] = pair(x), [X, Y] = pt(i), q = stops[i]!, z = c.U * 0.062, up = c.P || i % 2 === 0, bw = c.P ? g[2] * 0.6 : (g[2] / n) * 0.96, bx = c.P ? (i % 2 ? X - D * 1.7 - bw : X + D * 1.7) : X - bw / 2, al2 = c.P ? (i % 2 ? "right" : "left") : "center", ty = c.P ? Y - z * 1.25 : up ? Y - D * 0.9 - z * 2.3 : Y + D * 0.8; return [circ(c, X, Y, D * 0.62, typeof k.bg === "string" ? k.bg : "$bg", { stroke: { color: al(k.fg, 0.5), w: lw(c) } }), circ(c, X, Y, D * 0.62, col, { in: { type: "pop", dur: 0.4, delay: q } }), circ(c, X, Y, D * 0.62, null, { stroke: { color: col, w: lw(c) }, scale: keys([0, 1, "hold"], [q, 1, "outCubic"], [q + 0.8, 2.6]), opacity: keys([0, 0, "hold"], [q, 1, "outCubic"], [q + 0.8, 0]) }), cap(c, nm, [bx, ty, bw, z * 1.3], z, k.fg, q + 0.05, { font: "$head", weight: 900, align: al2 as "left" }), ...(ex ? [cap(c, ex, [bx, ty + z * 1.35, bw, z * 1.1], z * 0.62, k.sub, q + 0.15, { weight: 500, align: al2 as "left" })] : [])]; }),
        c.L("shape", { shape: "pin", x: 0, y: 0, ay: 1, w: D * 0.86, h: D * 1.15, fill: "$fg", stroke: { color: typeof k.bg === "string" ? k.bg : "#ffffff", w: lw(c) }, along: { d, p: P0, turn: false }, drag: { amt: 0.6 }, in: { type: "drop", dur: 0.5, delay: st * 0.4 } } as never)];
    }
  },
  {
    id: "kaleido", label: "万華鏡", group: "雰囲気", desc: "色と形が鏡に映って回る。区切りや音楽の場面に", beats: 8,
    slots: [t("text", "言葉", "色で、遊ぶ。"), ch("n", "鏡の数", "8", [["6", "6枚"], ["8", "8枚"], ["10", "10枚"], ["12", "12枚"]])],
    build: (c, _k, s) => {
      const D = Math.max(c.w, c.h), col = ["$a", "$b", "$c", "$d"], sh: ShapeKind[] = ["quarter", "triangle", "ellipse", "leaf", "star", "ring", "rect", "drop"]; c.sfx(0, "whoosh_long", 0.6); c.sfx(0.05, c.S.s.title, 0.6);
      return [c.L("gen", { gen: "mesh", colors: ["$a", "$b", "$c", "$d"], depth: 0, speed: 1.3 }), ...Array.from({ length: 18 }, (_, i) => { const r = D * (0.05 + 0.033 * i), a0 = i * 2.4, sz = D * (0.05 + 0.032 * ((i * 7) % 3) + i * 0.0025); return c.L("shape", { shape: sh[i % sh.length]!, x: c.w / 2 + Math.cos(a0) * r, y: c.h / 2 + Math.sin(a0) * r, w: sz, h: sz, inner: 0.5, fill: col[(i + 1) % 4] as Color, depth: 0, rot: keys([0, 0, "linear"], [c.dur + 1, (i % 2 ? 1 : -1) * 200]), scale: keys(...Array.from({ length: Math.ceil(c.dur / c.b / 2) + 2 }, (_, q): [number, number, "outBack"] => [q * c.b * 2, q % 2 ? 1.35 : 0.8, "outBack"])) } as never); }),
        c.L("adjust", { fx: [{ type: "mirror", n: Number(s.n) || 8, speed: 0.22, angle: 20, zoom: keys([0, 0.6, "outExpo"], [1.2, 1, "linear"], [c.dur + 1, 1.25]) }] } as never), ...(s.text ? [txt(c, str(s.text), inset(area(c), 0, c.h * 0.2), big(c, str(s.text), 0.12, 0.06), { font: "$head", weight: 900, color: "$fg", em: { color: "$a" }, align: "center", box: { color: "$bg", px: 0.6, py: 0.45, r: rad(c, 40) ? 0.6 : 0, grow: true, line: true }, lh: 1.5, tin: { type: "maskUp", by: "char", dur: 0.5, gap: 0.03, delay: 0.55 } })] : [])];
    }
  }
];
/** 文字の幅のめやす（全角を1とする） */
function W_(q: string[]): number { return q.reduce((w, x) => w + (x === " " ? 0.3 : /[\u0020-\u00ff]/.test(x) ? 0.58 : 1), 0); }
function INK(id: string): boolean { return id === "pop" || id === "manga" || id === "crayon"; }

