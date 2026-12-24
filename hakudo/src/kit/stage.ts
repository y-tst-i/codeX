import type { Camera, Color, Ease, Key, Layer } from "../engine/types";
import { area, circ, flat, head, keys, list, on, split, str, txt, box, type Box, type C, type Ground, type Recipe } from "./core";
import { path, type Shot } from "./depth";
import { hot, hues, pair, rad } from "./diagrams";
import { big, ch, image, img, imgs, items, long, t, VAR } from "./parts";

/* 奥行きの舞台の上で、カメラが芝居をする型。絵も言葉も、渡された物だけを使う（作風の飾りの絵は足さない） */

/** 拍ちょうどに切り上げる */
const beat = (c: C, x: number): number => Math.ceil(x / c.b - 0.01) * c.b;
const wide = (s: string): number => [...s.replace(/\*/g, "")].reduce((a, q) => a + (/[ -~]/.test(q) ? 0.6 : 1), 0);
/** 溜めてから一気に動き、ゆっくり止まる */
const PULL: Ease = [0.1, 0.92, 0.14, 1], FLY: Ease = [0.1, 0.75, 0.2, 1];
/** 見る点（主役の面の上の x・y）を画面の真ん中に置いたまま、回り込むカメラ */
const orbit = (c: C, S: Shot[]): Camera => { const F = (40 / 36) * Math.max(c.w, c.h), R = Math.PI / 180; let p = -1; return path(c, S.map(([t0, k, yaw, pitch, x, y, e]): Shot => { const t = Math.max(t0, p + 0.02) /* 短い場面でも、時刻は必ず前へ進む */; p = t; const z = F * (1 - 1 / k); return [t, k, yaw, pitch, x - z * Math.tan(yaw * R), y + (z * Math.tan(pitch * R)) / Math.cos(yaw * R), e]; })); };
/** 画面の下の、字を置く所。絵の上でも読めるよう、地の色を敷く */
const veil = (c: C, col: Color, h: number, o: Key[] | number): Layer => c.L("shape", { shape: "rect", x: c.w / 2, y: c.h + 2, ay: 1, w: c.w * 1.02, h: c.h * h, depth: 0, opacity: o, fill: { type: "linear", angle: 90, stops: [[0, `${col}/0`], [0.55, `${col}/0.8`], [1, `${col}/0.96`]] } } as never);

/* ---------- 3段で広がる ---------- */
interface Card { pic?: string; name: string }
/** 同じ札が隣り合わないよう、いちばん離れた物から配る */
function deal(n: number, seed: number): (x: number, y: number, want?: number) => number {
  const used: [number, number, number][] = []; let q = seed * 7919 + 13;
  return (x, y, want) => {
    let best = want ?? 0, bs = -1; if (want === undefined) for (let i = 0; i < n; i++) { q = (q * 16807) % 2147483647; const d = Math.min(3.2, ...used.filter((u) => u[0] === i).map((u) => Math.hypot(u[1] - x, u[2] - y))) + (q % 1000) / 4000; if (d > bs) { bs = d; best = i; } }
    used.push([best, x, y]); return best;
  };
}
const spread: Recipe = {
  id: "spread", label: "3段で広がる", group: "写真・商品", desc: "画面いっぱいの1枚から、拍に合わせて3回引く。1枚 → 9枚 → 全部。種類の多さや、広がりを見せる見せ場に", beats: 16,
  slots: [t("one", "1枚の時の言葉", "ひとつの景色が、"), t("nine", "9枚の時の言葉", "9つになって、"), t("all", "全部の時の言葉", "町ぜんぶになる。"), items("items", "札の名前（絵が無い札は、この字が大きく出る）", ["朝の駅", "昼の公園", "夕方の坂", "夜の灯り", "雨の窓", "春の川", "夏の空", "秋の森", "冬の湯気"], "1行に1つ。1つ目が最初の1枚。9つあると、9枚が全部ちがう札になる", 9), imgs("pics", "札の絵（名前と同じ順）", 9), ch("fit", "絵の置き方", "cover", [["cover", "札いっぱいに（写真）"], ["contain", "全体が見えるように（切り抜き・ロゴ）"]])],
  build: (c, k, s) => {
    const P = list(s.pics).slice(0, 9), N = list(s.items).slice(0, 9), K: Card[] = Array.from({ length: Math.max(1, P.length, N.length) }, (_, i) => ({ pic: P[i], name: N[i] ?? "" })), cut = s.fit === "contain";
    const u = 1 / 3, w = c.w * u, h = c.h * u, g = c.U * 0.046, r = c.S.id === "swiss" || c.S.id === "tech" ? 0 : c.U * 0.013, [nx, ny] = c.P ? [6, 8] : [8, 6], F = (40 / 36) * Math.max(c.w, c.h);
    // 引く時刻は拍の上。短すぎる場面では、割合で決める
    const n = c.dur / c.b, at = [0.125, 0.375, 0.625].map((q) => Math.max(1, Math.round(n * q)) * c.b), T = at[0]! >= 0.8 && at[1]! - at[0]! >= 1.1 && at[2]! - at[1]! >= 1.1 ? at : [0.13, 0.38, 0.64].map((q) => c.dur * q), [t1, t2, t3] = T as [number, number, number];
    const k0 = 1.045 / u, k1 = c.P ? 1.75 : 1.95, k2 = c.P ? 0.6 : 0.66, u1 = c.P ? 0.12 : 0.085, u2 = c.P ? 0.12 : 0.095, k3 = c.P ? 0.19 : 0.185, up = (a: number, q: number) => (a * c.h) / q;
    const S: Shot[] = [[0, k0, 0, 0, 0, 0, "inOut"], [t1 - 0.3, k0 * 1.01, 0, 0, 0, 0, "inOut"], [t1 - 0.02, k0 * 1.08, 0, 0, 0, 0, PULL], [t1 + 0.8, k1, 7, -2, 0, up(u1, k1), "linear"], [t2 - 0.35, k1 / 1.04, 10, -2, 0, up(u1, k1), "inOut"], [t2 - 0.02, k1 / 0.88, 9, -1, 0, up(u1 * 0.7, k1), PULL], [t2 + 0.65, k2, -7, 2, 0, up(u2, k2), "linear"], [t3 - 0.45, k2 / 1.03, -10, 2, 0, up(u2, k2), "inOut"], [t3 - 0.02, k2 / (c.P ? 0.84 : 0.7), -9, 1, 0, up(0.06, k2), [0.05, 0.94, 0.1, 1]], [t3 + 0.7, k3, 12, 5, 0, up(0.05, k3), "linear"], [c.dur + 0.4, k3 / 1.07, -6, 2, 0, up(0.05, k3)]];
    const cols = hues(c, k).filter((q) => q !== flat(k)), C0 = cols.length ? cols : [hot(k)], give = deal(K.length, c.seed), L: Layer[] = [];
    const face = (i: number, x: number, y: number, col: Color, o: object, tag: string, far = false): void => {
      const q = K[i]!, X = c.w / 2 + x, Y = c.h / 2 + y;
      if (q.pic) { L.push(c.L("image", { src: q.pic, x: X, y: Y, w, h, r, fit: cut ? "contain" : "cover", ...(cut ? { frame: "card", frameColor: col } : {}), tag, name: `札 ${q.name || i + 1}`, ...o } as never)); return; }
      L.push(c.L("shape", { shape: "rect", x: X, y: Y, w, h, r, fill: col, tag, ...o } as never)); if (q.name && !far) L.push(txt(c, q.name, [X - w * 0.43, Y - h * 0.36, w * 0.86, h * 0.72], Math.min(h * 0.34, (w * 0.8) / Math.max(2, wide(q.name))), { font: "$head", weight: 900, color: on(col), em: { color: on(col) }, align: "center", lh: 1.2, width: 0, height: 0, fit: false, tag, ...o }));
    };
    const name = (i: number, X: number, Y: number, a: number, tag: string): Layer => txt(c, K[i]!.name, [c.w / 2 + X - w * 0.46, c.h / 2 + Y + h * 0.3, w * 0.92, h * 0.17], Math.min(c.U * (c.P ? 0.078 : 0.05), (w * 0.76) / Math.max(2, wide(K[i]!.name))), { font: "$body", weight: 800, color: flat(k), align: "center", width: 0, height: 0, fit: false, box: { color: on(flat(k)), px: 0.55, py: 0.26, r: r ? 0.5 : 0 }, start: +a.toFixed(3), end: +(t3 + 0.1).toFixed(3), z: 0, tag, in: { type: "fade", dur: 0.25 }, out: { type: "fade", dur: 0.15 } });
    const color = (x: number, y: number): Color => C0[(((C0.length === 2 ? x + y : x + 2 * y) % C0.length) + C0.length) % C0.length]!;
    // 1枚目と、まわりの8枚
    give(0, 0, 0); const near = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as [number, number][];
    near.forEach(([x, y], j) => {
      const i = give(x, y, K.length >= 9 ? j + 1 : undefined), a = t2 - 0.06 + 0.02 * j, X = x * (w + g), Y = y * (h + g); face(i, X, Y, color(x, y), { start: +a.toFixed(3), z: keys([0, -F * 1.17, FLY], [0.5, 0]), ry: keys([0, x * 60, "outCubic"], [0.55, 0]), rx: keys([0, -y * 42, "outCubic"], [0.55, 0]) }, `item${j + 2}`);
      if (K[i]!.pic && K[i]!.name) L.push(name(i, X, Y, a + 0.45, `item${j + 2}`));
    });
    // 残り。内側から順に飛び込み、拍に合わせて波が広がる
    for (let y = -ny; y <= ny; y++) for (let x = -nx; x <= nx; x++) {
      if (Math.max(Math.abs(x), Math.abs(y)) < 2) continue; const q = Math.hypot(x / nx, y / ny), a = t3 - 0.17 + 0.26 * q, z = -F * 1.7 * q ** 2, Z: [number, number, Ease?][] = [[0, Math.max(-19500, -F * 6), [0.1, 0.7, 0.15, 1]], [0.42, z, "hold"]];
      for (let b = t3 + c.b * 2; b < c.dur - 0.3; b += c.b * 2) { const v = b - a + 0.3 * q; if (v > 0.6) Z.push([v, z, "outCubic"], [v + 0.14, z - F * 0.2, "inOut"], [v + 0.55, z, "hold"]); }
      face(give(x, y), x * (w + g), y * (h + g), color(x, y), { start: +a.toFixed(3), z: keys(...Z), ry: +((30 * x) / nx).toFixed(1), rx: +((-26 * y) / ny).toFixed(1), world: true }, "wall", Math.abs(x) > 5 || Math.abs(y) > 4);
    }
    face(0, 0, 0, color(0, 0), { z: 0 }, "hero");
    if (K[0]!.pic && K[0]!.name) L.push(name(0, 0, 0, t2 + 0.4, "hero"));
    const W = [str(s.one), str(s.nine), str(s.all)], b: Box = c.P ? [c.M, c.h * 0.7, c.w - 2 * c.M, c.h * 0.12] : [c.M, c.h * 0.74, c.w - 2 * c.M, c.h * 0.2], from = [t1 + 0.1, t2 + 0.15, t3 + 0.3], to = [t2 - 0.3, t3 - 0.4, undefined] /* 引く前の溜めで札と重ならないよう、先に消す */, v = c.P ? 0.52 : 0.42;
    if (W[2]) L.push(veil(c, flat(k), v, keys([0, 0, "hold"], [t3 - 0.05, 0, "out"], [t3 + 0.3, 1])));
    W.forEach((q, i) => { if (q) L.push(head(c, k, q, b, big(c, q, [0.1, 0.11, 0.14][i], 0.06), { v: "bot", align: "left", vertical: undefined, depth: 0, start: +from[i]!.toFixed(3), ...(to[i] ? { end: +to[i]!.toFixed(3) } : {}), tin: { ...c.S.head(c, k).tin!, dur: 0.45, gap: 0.02, delay: 0 }, ...(to[i] ? { tout: { type: "fade", by: "all", dur: 0.12 } } : {}) })); });
    c.sfx(0.05, c.S.s.title, 0.6); c.sfx(t1 - 0.02, "boom_short", 0.8); c.sfx(t1, "whoosh_heavy", 0.55); c.sfx(t2 - 0.45, "suck_in", 0.4); c.sfx(t2 - 0.02, "impact_punch", 0.9); c.sfx(t2, "whoosh_deep", 0.7); c.sfx(t3 - 1, "riser_rush", 0.6); c.sfx(t3 - 0.02, "impact_deep", 1); c.sfx(t3 - 0.02, "boom_wide", 0.9); c.sfx(t3, "whoosh_long", 0.7);
    return { stage: true, layers: L, scene: { cam: { ...orbit(c, S), dof: 0.3, rot: keys([0, 0, "hold"], [t1 - 0.02, 0, PULL], [t1 + 0.8, -2, "linear"], [t2 - 0.02, -2.4, PULL], [t2 + 0.65, 2, "linear"], [t3 - 0.02, 2.4, PULL], [t3 + 0.7, -4, "linear"], [c.dur + 0.4, -1]), shake: [{ at: +t2.toFixed(2), amt: 0.5, dur: 0.3 }, { at: +t3.toFixed(2), amt: 1.2, dur: 0.5 }] } } };
  }
};

/* ---------- アプリの操作 ---------- */
const POINTER = "M2 1L2 19.5L6.6 15.3L9.6 22.3L12.9 20.9L9.9 14L16 13.6Z";
const app: Recipe = {
  id: "app", label: "アプリの操作", group: "写真・商品", desc: "スマホやパソコンの画面で、打ち込む → ボタンを押す → 結果が出る、までを、カメラが追いかける。サービスの使い方に", beats: 14,
  slots: [ch("frame", "機器", "phone", [["phone", "スマホ"], ["browser", "パソコン"]]), long("title", "横に出す言葉", "行きたい日を、\n入れるだけ。"), t("app", "画面の名前", "みちくさ予約"), t("ask", "欄の上の問い", "いつ行きますか？"), t("input", "打ち込む言葉", "10月12日 2人"), t("button", "ボタン", "空きを見る"), t("found", "結果の見出し", "3つ空いています"), items("items", "結果（名前：補足）", ["川べりの席：10時", "窓ぎわの席：11時", "庭の席：13時"], "1行に1つ。3つまで。1つ目が選ばれる", 3), imgs("pics", "結果の絵（任意・同じ順）", 3), t("done", "選んだ後の知らせ（空なら結果で終わる）", "予約できました")],
  build: (c, k, s) => {
    const a = area(c), ph = s.frame !== "browser", up = c.P || (!ph && c.w < c.h * 1.3), ttl = str(s.title), [l, r] = !ttl ? [a, a] : up ? split(a, true, 0.17, 0.03) : split(a, false, ph ? 0.44 : 0.36, 0.04);
    const H = ph ? Math.min(up ? r[3] * 1.1 : c.h * 0.95, r[2] * 1.9) : Math.min(r[3], (r[2] + (ttl && !up ? c.M * 0.4 : 0)) * (up ? 1.1 : 0.72)), W = ph ? H * (up ? 0.62 : 0.54) : r[2] + (ttl && !up ? c.M * 0.4 : 0), D: Box = [r[0] + (r[2] - W) / 2 + (ttl && !up && !ph ? c.M * 0.2 : 0), up ? r[1] + Math.max(0, (r[3] - H) / 2) : (c.h - H) / 2, W, H], bz = ph ? W * 0.026 : 0, bar = ph ? 0 : H * 0.065, B: Box = [D[0] + bz, D[1] + bz + bar, W - 2 * bz, H - 2 * bz - bar], R = ph ? W * 0.12 : c.U * 0.016;
    const A = on("#ffffff", hot(k), "$a", "$b", "#15181d"), ink = "#15181d", pad = B[2] * (ph ? 0.075 : 0.05), x0 = B[0] + pad, iw = B[2] - 2 * pad, Y = (f: number) => B[1] + B[3] * f, hh = B[3], z = (f: number) => Math.min(ph ? B[2] * f * 1.55 : hh * f, c.U * 0.075);
    const q = str(s.input), Q = [...q], N = list(s.items).slice(0, 3).map(pair), P = list(s.pics).slice(0, 3), fin = str(s.done);
    // 欄を押す → 打つ → ボタンを押す → 結果 → 1つ選ぶ → 知らせ
    const gp0 = Math.min(0.1, 1.3 / Math.max(1, Q.length)), a0 = 0.55, b0 = beat(c, a0 + 0.2 + Q.length * gp0 + 0.55), c0 = fin && N.length ? beat(c, b0 + 1.3 + N.length * 0.15) : b0, f = Math.min(1, c.dur / (c0 + (fin ? 1.9 : 2.4))), [tf, tb, tc] = [a0 * f, b0 * f, c0 * f], gp = gp0 * f, ts = tf + 0.18 * f, te = ts + Q.length * gp;
    const fld: Box = ph ? [x0, Y(0.215), iw, hh * 0.082] : [x0, Y(0.3), iw * 0.7, hh * 0.125], btn: Box = ph ? [x0, Y(0.315), iw, hh * 0.082] : [x0 + iw * 0.72, Y(0.3), iw * 0.28, hh * 0.125], rr = Math.min(R * 0.6, fld[3] * 0.3), fs = Math.min(fld[3] * 0.44, (fld[2] * 0.86) / Math.max(4, wide(q))), low = ph ? 0.425 : 0.475;
    const Z = { z: 0 } as const, T = (tx: string, b: Box, size: number, o: Parameters<typeof txt>[4] = {}): Layer => txt(c, tx, b, size, { font: "$body", weight: 700, color: ink, lh: 1.3, ...Z, ...o }), rect = (b: Box, fill: Color, o: object = {}): Layer => box(c, b, fill, { ...Z, ...o });
    const cell = (i: number): Box => ph ? [x0, Y(0.51 + i * 0.157), iw, hh * 0.14] : [x0 + (iw * 1.03 * i) / Math.max(1, N.length), Y(0.575), (iw * 1.03) / Math.max(1, N.length) - iw * 0.03, hh * 0.375], one = cell(0);
    const press = (at: number): Key[] => keys([0, 1, "hold"], [Math.max(0.01, at - 0.07), 1, "out"], [at, 0.94, "outBack"], [at + 0.22, 1]), L: Layer[] = [];
    // 機器
    L.push(rect(D, ph ? "#17191e" : "#ffffff", { r: R, shadow: { color: "#000000/0.34", blur: c.U * 0.07, y: c.U * 0.03 } })); if (ph) L.push(rect(B, "#ffffff", { r: R - bz }), rect([B[0] + B[2] * 0.36, B[1] + bz * 0.9, B[2] * 0.28, bz * 2], "#17191e", { r: bz })); else L.push(rect([D[0], D[1], W, bar], "#e9ebef", { r: R }), rect([D[0], D[1] + bar / 2, W, bar / 2], "#e9ebef"), ...[0, 1, 2].map((i) => circ(c, D[0] + bar * (0.6 + i * 0.5), D[1] + bar / 2, bar * 0.28, "#15181d/0.2", Z)));
    L.push(T(str(s.app), [x0, Y(ph ? 0.05 : 0.03), iw, hh * (ph ? 0.065 : 0.1)], z(0.048), { color: A, weight: 900 }), rect([x0, Y(ph ? 0.12 : 0.145), iw, Math.max(1.5, c.U * 0.0018)], `${ink}/0.12`), T(str(s.ask), [x0, Y(ph ? 0.135 : 0.175), iw, hh * (ph ? 0.07 : 0.1)], z(0.056), { weight: 800 }));
    L.push(rect(fld, "#f3f4f7", { r: rr, stroke: { color: `${ink}/0.16`, w: Math.max(2, c.U * 0.0026) } }), rect(fld, `${ink}/0`, { r: rr, stroke: { color: A, w: c.U * 0.0046 }, start: +tf.toFixed(3) }), T(q, [fld[0] + fld[2] * 0.055, fld[1], fld[2] * 0.89, fld[3]], fs, { width: 0, height: 0, fit: false, tsume: 0, tag: "input", start: +tf.toFixed(3), tin: { type: "type", by: "char", gap: gp, dur: 0.02, delay: ts - tf } }));
    L.push(rect(btn, A, { r: rr, scale: press(tb), tag: "button" }), T(str(s.button), [btn[0] + btn[2] * 0.05, btn[1], btn[2] * 0.9, btn[3]], Math.min(btn[3] * 0.42, z(0.05)), { align: "center", color: on(A), weight: 800, scale: press(tb) }));
    // 結果が出るまでの、空の枠
    if (N.length) L.push(rect([x0, Y(low + 0.012), iw * 0.5, hh * 0.035], `${ink}/0.07`, { r: rr * 0.4, end: tb + 0.2 }), ...N.map((_, i) => rect(cell(i), `${ink}/0.05`, { r: rr, end: tb + 0.25 + i * 0.1 })));
    if (s.found) L.push(T(str(s.found), [x0, Y(low - 0.01), iw, hh * 0.08], z(0.05), { weight: 900, start: tb + 0.18, tin: { type: "maskUp", by: "char", dur: 0.35, gap: 0.015 } }));
    N.forEach(([n1, n2], i) => {
      const b = cell(i), d = tb + 0.25 + i * 0.1, m = { in: { type: "rise", dur: 0.4, amt: 0.6 }, start: +d.toFixed(3), tag: `item${i + 1}` } as const, pic = P[i], pz = ph ? b[3] * 0.8 : b[3] * 0.56, sc = i === 0 && fin ? { scale: keys([0, 1, "hold"], [tc - d - 0.07, 1, "out"], [tc - d, 0.96, "outBack"], [tc - d + 0.22, 1]) } : {};
      L.push(rect(b, "#ffffff", { r: rr, stroke: { color: `${ink}/0.14`, w: Math.max(2, c.U * 0.0024) }, ...m, ...sc })); if (i === 0 && fin) L.push(rect(b, `${ink}/0`, { r: rr, stroke: { color: A, w: c.U * 0.0055 }, start: +tc.toFixed(3) }));
      if (pic) L.push(c.L("image", { src: pic, x: ph ? b[0] + b[3] * 0.5 : b[0] + b[2] / 2, y: ph ? b[1] + b[3] / 2 : b[1] + b[3] * 0.33, w: ph ? pz : b[2] * 0.8, h: pz, fit: "contain", r: rr * 0.6, ...Z, ...m, ...sc } as never));
      const tb0: Box = ph ? [b[0] + (pic ? b[3] * 0.98 : b[2] * 0.06), b[1], b[2] - (pic ? b[3] * 0.98 : b[2] * 0.06) - b[2] * 0.05, b[3]] : [b[0] + b[2] * 0.07, b[1] + b[3] * (pic ? 0.62 : 0.18), b[2] * 0.86, b[3] * (pic ? 0.36 : 0.64)];
      L.push(T(n1, [tb0[0], tb0[1] + tb0[3] * (n2 ? 0.1 : 0.2), tb0[2], tb0[3] * (n2 ? 0.46 : 0.6)], z(ph ? 0.052 : 0.07), { weight: 800, align: ph ? "left" : "center", ...m, ...sc })); if (n2) L.push(T(n2, [tb0[0], tb0[1] + tb0[3] * 0.54, tb0[2], tb0[3] * 0.38], z(ph ? 0.045 : 0.058), { weight: 700, color: `${ink}/0.72`, align: ph ? "left" : "center", ...m, ...sc }));
    });
    // 選んだ後の知らせ
    if (fin) { const o = { start: +(tc + 0.25).toFixed(3), tag: "hero" }, W1 = B[2] * (ph ? 0.92 : 0.62), H1 = hh * (ph ? 0.3 : 0.5), n: Box = [B[0] + (B[2] - W1) / 2, B[1] + hh * (ph ? 0.64 : 0.53) - H1 / 2, W1, H1]; L.push(rect(B, `${ink}/0.4`, { r: ph ? R - bz : 0, start: o.start, in: { type: "fade", dur: 0.25 } }), rect(n, "#ffffff", { r: rr * 1.4, shadow: { color: "#000000/0.3", blur: c.U * 0.05, y: c.U * 0.02 }, in: { type: "pop", dur: 0.45 }, ...o }), circ(c, n[0] + W1 / 2, n[1] + H1 * 0.36, H1 * 0.4, A, { ...Z, in: { type: "pop", dur: 0.45, delay: 0.08 }, ...o }), c.L("shape", { shape: "check", x: n[0] + W1 / 2, y: n[1] + H1 * 0.36, w: H1 * 0.18, h: H1 * 0.15, fill: null, stroke: { color: on(A), w: H1 * 0.036, cap: "round" }, trim: { to: keys([0, 0, "hold"], [0.25, 0, "out"], [0.55, 1]) }, ...Z, ...o } as never), T(fin, [n[0] + W1 * 0.06, n[1] + H1 * 0.64, W1 * 0.88, H1 * 0.24], z(ph ? 0.074 : 0.085), { align: "center", weight: 900, start: o.start, tag: o.tag, tin: { type: "maskUp", by: "char", dur: 0.35, gap: 0.02, delay: 0.2 } })); }
    // 指・矢印
    const off: [number, number] = [D[0] + W * (ph ? 0.965 : 0.97), fld[1] + fld[3] * (ph ? 0.95 : 1.9)], mid = (b: Box, u = 0.5, v = 0.55): [number, number] => [b[0] + b[2] * u, b[1] + b[3] * v], pts: [number, [number, number]][] = [[tf, mid(fld, 0.62)], [tb, ph ? mid(btn, 0.84) : mid(btn, 0.8, 0.72)] /* 字を隠さない所を押す */, ...(fin && N.length ? [[tc, ph ? mid(one, 0.86) : mid(one, 0.8, 0.78)] as [number, [number, number]]] : [])], out: [number, number] = [D[0] + W * 0.86, D[1] + H * 0.8], go = (i: 0 | 1): Key[] => { const o: [number, number, Ease?][] = [[0, out[i], "inOut"]]; pts.forEach(([u, p], j) => { o.push([Math.max(0.02 * (j + 1), u - 0.1), p[i], "hold"]); if (j === 0) { o.push([u + 0.12 * f, p[i], "inOut"], [u + 0.5 * f, off[i], "hold"], [Math.max(u + 0.6 * f, tb - 0.65 * f - 0.1), off[i], "inOut"]); return; } const nx = pts[j + 1]; if (nx) o.push([Math.max(u + 0.25, nx[0] - 0.65 * f - 0.1), p[i], "inOut"]); }); return keys(...o); };
    for (const [u, p] of pts) L.push(circ(c, p[0], p[1], c.U * 0.13, `${A}/0.35`, { ...Z, start: +u.toFixed(3), end: +(u + 0.45).toFixed(3), scale: keys([0, 0.15, "outCubic"], [0.42, 1]), opacity: keys([0, 0.9, "in"], [0.42, 0]) }));
    const tap = keys([0, 1, "hold"], ...pts.flatMap(([u]): [number, number, Ease][] => [[u - 0.08, 1, "out"], [u, 0.78, "outBack"], [u + 0.2, 1, "hold"]])), bye = pts[pts.length - 1]![0] + 0.35, cur = { x: go(0), y: go(1), scale: tap, opacity: keys([0, 1, "hold"], [bye, 1, "out"], [bye + 0.25, 0]), ...Z };
    L.push(ph ? circ(c, 0, 0, c.U * 0.062, "#15181d/0.3", { ...cur, stroke: { color: "#ffffff", w: c.U * 0.005 }, shadow: { color: "#000000/0.35", blur: c.U * 0.015 } } as never) : c.L("shape", { shape: "path", d: POINTER, vb: [24, 24], ax: 0.09, ay: 0.05, w: c.U * 0.062, h: c.U * 0.062, fill: "#15181d", stroke: { color: "#ffffff", w: c.U * 0.004 }, shadow: { color: "#000000/0.35", blur: c.U * 0.012, y: c.U * 0.004 }, ...cur } as never));
    // 結果が出たら、機器の下半分まで寄る。横の言葉は画面に貼り付けて残す
    const near = !ph ? 1 : up ? Math.min(1.34, (c.w * 0.88) / W) : Math.min(1.56, (c.w * (ttl ? 0.47 : 0.6)) / W), foot = up ? a[1] + a[3] + c.h * 0.02 : c.h * 0.965, nx = up || !ttl ? 0 : c.w * 0.97 - (W * near) / 2 - c.w / 2, near0: [number, number] = near > 1 ? [D[0] + W / 2 - c.w / 2 - nx / near, D[1] + H - c.h / 2 - (foot - c.h / 2) / near] : [0, 0];
    if (near > 1 && up && ttl) L.push(c.L("shape", { shape: "rect", x: c.w / 2, y: -2, ay: 0, w: c.w * 1.02, h: l[1] + l[3] * 1.5, depth: 0, opacity: keys([0, 0, "hold"], [tb + 0.1, 0, "out"], [tb + 0.5, 1]), fill: { type: "linear", angle: 90, stops: [[0, flat(k)], [0.74, flat(k)], [1, `${flat(k)}/0`]] } } as never));
    if (ttl) L.push(head(c, k, ttl, up ? l : [l[0], l[1] + l[3] * 0.24, l[2], l[3] * 0.52], big(c, ttl, 0.115, 0.055) * (up ? 0.9 : 0.86), { vertical: undefined, v: up ? "top" : "mid", ...(near > 1 ? { depth: 0 } : Z), start: +(tb + 0.55).toFixed(3), tin: { ...c.S.head(c, k).tin!, dur: 0.5, gap: 0.022, delay: 0 } }));
    // カメラ：欄に寄る → ボタンへ → 結果に合わせて全体へ引く → 知らせへ少し寄る
    const fd = ph ? 0 : (c.h * 0.08) / 2.4, see = (b: Box, u = 0.5): [number, number] => [b[0] + b[2] * u - c.w / 2, b[1] + b[3] / 2 - c.h / 2], kf = Math.min(2.5, (c.w * 0.8) / fld[2]), [fx, fy] = see(fld, 0.46), [fx2] = see(fld, 0.54), [bx, by] = see(btn), end = fin && N.length ? tc : tb + 1.6, v = ph && !up ? Math.min(1, (1.6 * c.h) / c.w) : 0.8;
    const S: Shot[] = [[0, kf * 0.9, 10 * v, 3, fx, fy, "outCubic"], [tf, kf, 5 * v, 1.5, fx, fy - fd, "linear"], [te, kf * 1.04, 3 * v, 1, fx2, fy - fd, "inOut"], [Math.max(te + 0.2, tb - 0.1), Math.min(kf, 2.1), 1, 0.5, bx, by, "hold"], [tb + 0.08, Math.min(kf, 2.1), 1, 0.5, bx, by, PULL], [tb + 0.95, near, -7 * v, 1.5, ...near0, "linear"], [Math.max(tb + 1.1, end - 0.1), near * 1.02, -4 * v, 1, ...near0, "inOut"], [Math.max(tb + 1.7, end + 0.5), near * 1.04, -2 * v, 0.5, ...near0, "linear"], [Math.max(c.dur, end + 1.2) + 0.4, near * 1.02, 4 * v, 0, ...near0]];
    c.sfx(0.05, c.S.s.move, 0.5); c.sfx(tf, "click", 0.7); Q.forEach((_, i) => c.sfx(ts + i * gp, "type_key", 0.45, { rate: +(0.95 + ((i * 7) % 5) * 0.025).toFixed(3) })); c.sfx(tb, "click", 1); c.sfx(tb + 0.1, c.S.s.move, 0.7); N.forEach((_, i) => c.sfx(tb + 0.27 + i * 0.1, c.S.s.pop, 0.6, { rate: 1 + i * 0.08 })); if (fin) { if (N.length) c.sfx(tc, "click", 1); c.sfx(tc + 0.3, "success", 0.9); }
    return { stage: true, layers: L, scene: { cam: { ...orbit(c, S), dof: 0 } } };
  }
};

/* ---------- 絵のうしろに言葉 ---------- */
const behind: Recipe = {
  id: "behind", label: "絵のうしろに言葉", group: "写真・商品", desc: "大きな言葉が先に立ち、その手前に主役の絵が立つ。カメラが回り込み、背景・言葉・絵が別々の奥行きで動く。商品や人の登場に", beats: 12,
  slots: [img("src", "主役の切り抜き画像（背景の抜けた絵）"), img("back", "背景の写真（任意）"), t("word", "うしろの大きな言葉（2〜5字）", "できたて"), t("kicker", "小見出し", ""), long("title", "手前の言葉", "朝いちばんの、\nひとつを。"), VAR(2)],
  build: (c, k, s) => {
    const a = area(c), F = (40 / 36) * Math.max(c.w, c.h), w = str(s.word), bk = !!s.back, side = s.v === "1" && !c.P, L: Layer[] = [], t1 = Math.min(beat(c, 1.05 + wide(w) * 0.03), c.dur * 0.36), t2 = Math.min(t1 + Math.max(0.6, c.b * 2), c.dur * 0.5), cx = side ? c.w * 0.69 : c.w / 2;
    if (bk) L.push(c.L("image", { src: str(s.back), x: c.w / 2, y: c.h / 2, w: c.w * 1.5, h: c.h * 1.34, fit: "cover", z: F * 1.2, dof: 0 } as never), c.L("shape", { shape: "rect", x: c.w / 2, y: c.h / 2, w: c.w, h: c.h, depth: 0, fill: "#000000/0.2" } as never), ...(str(s.title) || s.kicker ? [veil(c, "#000000", c.P ? 0.42 : 0.5, keys([0, 0, "hold"], [t2, 0, "out"], [t2 + 0.4, 0.85]))] : []) /* 字の下の暗がりは、奥の写真だけにかける */);
    const n = Math.max(1.7, wide(w)), z = Math.min(c.h * (c.P ? 0.3 : 0.5), (c.w * (c.w > c.h * 1.2 ? 0.86 : 0.8)) / n), y = c.P ? c.h * 0.26 - z * 0.2 : Math.max(c.h * 0.29, c.h * 0.05 + z * 0.55), white = "#ffffff";
    if (w) L.push(head(c, k, w, [c.w * 0.03, y - z * 0.7, c.w * 0.94, z * 1.4], z, { vertical: undefined, align: "center", lh: 1, width: 0, height: 0, fit: false, ls: 0, ...(bk ? { color: white, em: { color: white } } : { color: hot(k), em: { color: hot(k) } }), z: F * 0.42, dof: 0, tag: "behind", tin: { ...c.S.head(c, k).tin!, dur: 0.5, gap: 0.05, delay: 0.05 } }));
    const S0: Box = c.P ? [c.w * 0.06, c.h * 0.26, c.w * 0.88, c.h * 0.44] : [cx - c.w * 0.3, c.h * 0.27, c.w * 0.6, c.h * 0.7], [sx, sy] = [S0[0] + S0[2] / 2, S0[1] + S0[3] / 2], rise = keys([0, sy + c.h * 0.95, PULL], [0.75, sy]), st = +(t1 - 0.12).toFixed(3);
    L.push(image(c, s.src, s.src ? S0 : [sx - S0[3] * 0.4, S0[1], S0[3] * 0.8, S0[3]], { ...(s.src ? { fit: "contain" } : { sample: "photo", r: rad(c, c.U * 0.1) }), kb: undefined, kbx: undefined, z: 0, dof: 0, fx: [{ type: "shadow", color: "#000000/0.42", r: c.U * 0.045, y: c.U * 0.02 } as never], tag: "hero", start: st, y: rise }));
    const fg = bk ? white : k.fg, tt = str(s.title), b: Box = c.P ? [a[0], c.h * 0.715, a[2], c.h * 0.115] : side ? [a[0], a[1] + a[3] * 0.62, a[2] * 0.5, a[3] * 0.38] : [a[0], a[1] + a[3] * 0.62, a[2] * 0.33, a[3] * 0.38];
    if (tt || s.kicker) { L.push(...(s.kicker ? c.S.kick(c, bk ? { ...k, fg: white, sub: white, dark: true } : k, str(s.kicker), b[0], b[1] - c.U * 0.05, "left", c.U * 0.035, t2).map((l) => ({ ...l, depth: 0 })) : []), head(c, k, tt, b, big(c, tt, side ? 0.115 : 0.09, 0.05) * (c.P ? 1 : 0.9), { vertical: undefined, align: "left", v: "bot", depth: 0, ...(bk ? { color: white, em: { color: white } } : { color: fg }), start: +t2.toFixed(3), tin: { ...c.S.head(c, k).tin!, dur: 0.5, gap: 0.022, delay: 0 } })); }
    const zw = F * 0.42, aim = (yaw: number): number => zw * Math.tan((yaw * Math.PI) / 180) * 0.95, top = w ? (y - c.h / 2) * 1.42 * (c.P ? 0.85 : 0.6) : 0 /* 言葉だけの間は、言葉を画面の真ん中に見る */, S: Shot[] = [[0, 1.16, -9, 3, aim(-9), top, "linear"], [t1 - 0.14, 1.12, -7, 2.4, aim(-7), top * 0.94, PULL], [t1 + 0.85, 1, 7, 1, 0, 0, "linear"], [c.dur + 0.4, 1.05, -8, 0, 0, 0]];
    c.sfx(0.05, c.S.s.title, 0.9); c.sfx(t1 - 0.35, "suck_in", 0.35); c.sfx(t1, c.S.s.hit, 1); c.sfx(t1, "whoosh_heavy", 0.6); if (tt) c.sfx(t2, c.S.s.pop, 0.6);
    return { stage: true, layers: L, scene: { cam: { ...orbit(c, S), dof: 0 } } };
  }
};
export const STAGES: Recipe[] = [spread, app, behind];
export type { Ground };
