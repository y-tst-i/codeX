import type { Brand, Color, Ease, Fill, Fx, Key, Layer, Palette, FontSet, Scene, ShapeLayer, TextAnim, TextLayer, Transition } from "../engine/types";

/** [x, y, 幅, 高さ]（px、左上が原点） */
export type Box = [number, number, number, number];
export type SlotKind = "text" | "long" | "items" | "num" | "pairs" | "image" | "images" | "choice" | "bool";
export interface Slot { k: string; label: string; kind: SlotKind; def: unknown; hint?: string; options?: [string, string][]; max?: number }

/** 場面を組む時の材料。大きさは画面の px、時間は秒 */
export interface C {
  w: number; h: number; U: number; /** 上下に積む組み方か（縦長と、正方形で積む方が読みやすい型） */ P: boolean; /** 投稿用の細長い縦（9:16 など） */ T: boolean; /** 正方形に近い */ Q: boolean; M: number;
  /** 1拍の長さ */
  b: number; dur: number; S: Style; i: number; seed: number;
  /** レイヤーを作る（id を自動で振る） */
  L: <T extends Layer["type"]>(type: T, o: Omit<Extract<Layer, { type: T }>, "type" | "id"> & { id?: string }) => Extract<Layer, { type: T }>;
  sfx: (t: number, sound: string, vol?: number, o?: { pan?: number; rate?: number }) => void;
  /** 会社の設定。この場面でロゴを使わない時は、logo が無い */
  brand?: Brand;
}
/** 地の色と、その上で使う色 */
export interface Ground { bg: Fill; layers: Layer[]; fg: Color; ac: Color; sub: Color; dark?: boolean }
export interface Style {
  id: string; label: string; desc: string;
  palette: Palette; fonts: FontSet; alts: { name: string; palette: Palette }[];
  ace: string; bpm: number; finish: Fx[]; trans: Transition[];
  ground: (c: C, v: number) => Ground;
  /** 見出しの組み方 */
  head: (c: C, k: Ground) => Partial<TextLayer>;
  body?: (c: C, k: Ground) => Partial<TextLayer>;
  kick: (c: C, k: Ground, text: string, x: number, y: number, align: "left" | "center" | "right", size: number, delay: number) => Layer[];
  /** 飾りの絵が、それぞれ何の絵か（hero の番号順）。題材を表さない形には「（模様）」を付ける */
  heroes: string[];
  /** 主役になる飾り。箱の中に描く */
  hero: (c: C, k: Ground, b: Box, v: number) => Layer[];
  card: (c: C, k: Ground, b: Box, delay: number) => Layer[];
  /** 場面の隅に置く小さな飾り */
  trim?: (c: C, k: Ground, v: number) => Layer[];
  num?: (c: C, k: Ground) => Partial<TextLayer>;
  /** 数字の幅（1文字、小数点）を文字の大きさに対する比で */
  dw?: [number, number];
  /** くらべる時の「前」の側の色 */
  dim?: Color;
  /** 上下に余分に空ける量（px） */
  pad?: (c: C) => [number, number];
  /** 札の上の文字色。書かなければ地と同じ */
  cardInk?: (k: Ground) => { fg: Color; ac: Color };
  mood?: string;
  /** 場面ぜんぶのコマ打ち（1秒のコマ数） */
  step?: number;
  s: { title: string; move: string; pop: string; data: string; trans: string[]; end: string; hit: string };
}
export interface Recipe {
  id: string; label: string; group: "はじめ" | "言葉" | "数字" | "図解" | "写真・商品" | "雰囲気" | "おわり"; desc: string;
  slots: Slot[]; beats: number;
  build: (c: C, k: Ground, s: Record<string, never>) => Layer[] | { layers: Layer[]; scene?: Partial<Scene>; /** 自分のカメラで動く舞台。地は画面に貼り付け、すみの飾りは置かない */ stage?: boolean };
  /** 地の種類を指定したい時 */
  ground?: number;
}

/* ---------- 動きの部品 ---------- */
export const keys = (...k: [number, number, Ease?][]): Key[] => k.map(([t, v, e]) => (e ? { t, v, e } : { t, v }));
/** a から v へ t0 から d 秒で動く */
export const to = (a: number, v: number, t0: number, d: number, e: Ease = "outExpo"): Key[] => (t0 > 0 ? [{ t: 0, v: a, e: "hold" }, { t: t0, v: a, e }, { t: t0 + d, v }] : [{ t: 0, v: a, e }, { t: d, v }]);
/** 拍ごとに値を進める */
export const steps = (vals: number[], b: number, d = 0.34, e: Ease = "outBack"): Key[] => { const o: Key[] = [{ t: 0, v: vals[0]!, e: "hold" }]; for (let i = 1; i < vals.length; i++) { o.push({ t: i * b, v: vals[i - 1]!, e }, { t: i * b + d, v: vals[i]!, e: "hold" }); } return o; };
export const T_UP: TextAnim = { type: "maskUp", by: "char", dur: 0.7, gap: 0.028 };

/* ---------- 置く部品 ---------- */
export const inset = (b: Box, x: number, y = x): Box => [b[0] + x, b[1] + y, b[2] - 2 * x, b[3] - 2 * y];
/** 文字を置いてよい範囲。縦長は投稿サイトの表示に隠れない所まで */
export const area = (c: C): Box => { const [t, b] = c.S.pad?.(c) ?? [0, 0]; return c.P && c.h / c.w > 1.5 ? [c.M, c.h * 0.1 + t * 0.4, c.w - 2 * c.M, c.h * 0.73 - (t + b) * 0.4] : [c.M, c.M + t, c.w - 2 * c.M, c.h - 2 * c.M - t - b]; };
/** 数字の並びの幅 */
export const numW = (c: C, s: string, z: number): number => { const [d, p] = c.S.dw ?? [0.65, 0.3]; return [...s].reduce((w, ch) => w + (/[.,]/.test(ch) ? p : d) + Number((c.S.num?.(c, { bg: "", layers: [], fg: "", ac: "", sub: "" })?.ls as number) || 0), 0) * z; };
export const fmt = (n: number, dec = 0): string => n.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, (m, _g, off: number, all: string) => (all.lastIndexOf(".") >= 0 && off > all.lastIndexOf(".") ? m : ","));
/** 地の上で読める色。候補があれば先に試す */
export const on = (bg: Fill | Color, ...cand: Color[]): Color => { const b = typeof bg === "string" ? bg : "$bg"; return cand.length ? `on(${b}:${cand.join(",")})` : `on(${b})`; };
export const flat = (k: Ground): Color => (typeof k.bg === "string" ? k.bg : "$bg");
/** 横長なら左右、縦長なら上下に分ける。r は1つ目の割合 */
export function split(b: Box, P: boolean, r = 0.5, gap = 0.05): [Box, Box] {
  const [x, y, w, h] = b;
  if (P) { const g = h * gap, a = (h - g) * r; return [[x, y, w, a], [x, y + a + g, w, h - a - g]]; }
  const g = w * gap, a = (w - g) * r; return [[x, y, a, h], [x + a + g, y, w - a - g, h]];
}
export function grid(b: Box, n: number, cols: number, gx: number, gy = gx): Box[] {
  const rows = Math.ceil(n / cols), w = (b[2] - gx * (cols - 1)) / cols, h = (b[3] - gy * (rows - 1)) / rows;
  return Array.from({ length: n }, (_, i) => [b[0] + (i % cols) * (w + gx), b[1] + Math.floor(i / cols) * (h + gy), w, h]);
}
/** 箱の中に、はみ出さない大きさで文字を置く */
export function txt(c: C, text: string, b: Box, size: number, o: Partial<TextLayer> & { v?: "top" | "mid" | "bot" } = {}): TextLayer {
  const { v = "mid", ...r } = o, al = r.align ?? "left", ax = al === "left" ? 0 : al === "center" ? 0.5 : 1, ay = v === "top" ? 0 : v === "mid" ? 0.5 : 1;
  return c.L("text", { text, size, align: al, ax, ay, x: b[0] + b[2] * ax, y: b[1] + b[3] * ay, width: b[2], height: b[3], fit: true, ...r });
}
export const head = (c: C, k: Ground, text: string, b: Box, size: number, o: Partial<TextLayer> & { v?: "top" | "mid" | "bot" } = {}): TextLayer => txt(c, text, b, size, { font: "$head", color: k.fg, em: { color: k.ac }, lh: 1.16, tsume: 0.5, ...c.S.head(c, k), ...edge(c, k, typeof o.color === "string" ? o.color : undefined), ...o });
/** 縁取りのある作風で文字色だけを変えた時、縁と影が文字に溶けないようにする */
const edge = (c: C, k: Ground, color?: Color): Partial<TextLayer> => { const h = c.S.head(c, k); if (!color || !h.stroke || color === k.fg) return {}; const e = color.startsWith("on(") ? color.slice(3, color.lastIndexOf(")")).split(":")[0]! : `on(${color})`; return { stroke: { ...h.stroke, color: e }, ...(h.extrude ? { extrude: { ...h.extrude, color: e } } : {}) }; };
export const body = (c: C, k: Ground, text: string, b: Box, size: number, o: Partial<TextLayer> & { v?: "top" | "mid" | "bot" } = {}): TextLayer => txt(c, text, b, size, { font: "$body", color: k.sub, em: { color: k.ac }, lh: 1.55, tsume: 0.25, tin: { type: "rise", by: "line", dur: 0.6, gap: 0.08, delay: c.b * 0.75 }, ...(c.S.body?.(c, k) ?? {}), ...o });
export const box = (c: C, b: Box, fill: Fill | null, o: Partial<ShapeLayer> = {}): ShapeLayer => c.L("shape", { shape: "rect", x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, w: b[2], h: b[3], fill, ...o } as never);
export const circ = (c: C, x: number, y: number, d: number, fill: Fill | null, o: Partial<ShapeLayer> = {}): ShapeLayer => c.L("shape", { shape: "ellipse", x, y, w: d, h: d, fill, ...o } as never);
export const line = (c: C, x: number, y: number, len: number, w: number, color: Color, delay = 0, o: Partial<ShapeLayer> = {}): ShapeLayer => c.L("shape", { shape: "line", ax: 0, x, y, w: len, h: w, fill: null, stroke: { color, w, cap: "butt" }, trim: { to: to(0, 1, delay, 0.8) }, ...o } as never);
export const list = (x: unknown): string[] => (Array.isArray(x) ? x.map((q) => (typeof q === "string" ? q : q && typeof q === "object" ? String((q as { text?: unknown; label?: unknown }).text ?? (q as { label?: unknown }).label ?? "") : String(q))) : typeof x === "string" ? x.split("\n") : []).map((s) => s.trim()).filter(Boolean);
export const pairs = (x: unknown): { label: string; value: number; hi?: boolean; note?: string }[] => (Array.isArray(x) ? x : typeof x === "string" ? x.split("\n") : []).map((q) => { if (typeof q === "string") { const [a, b, d] = q.split(/[,:，：\t]/); return { label: (a ?? "").trim(), value: parseFloat(b ?? "0") || 0, ...(d?.trim() ? { hi: true } : {}) }; } const o = q as Record<string, unknown>; return { label: String(o.label ?? ""), value: Number(o.value) || 0, ...(o.hi ? { hi: true } : {}), ...(o.note ? { note: String(o.note) } : {}) }; }).filter((q) => q.label || q.value);
/** 項目の部品をひとまとめにし、番号の名前を付ける（item1, item2 …） */
export const item = (i: number, ls: Layer[]): Layer[] => ls.map((l) => ({ ...l, tag: `item${i + 1}` }));
export const str = (x: unknown): string => (x === undefined || x === null ? "" : String(x));
