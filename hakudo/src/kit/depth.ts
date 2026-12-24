import { val } from "../engine/ease";
import type { Camera, Ease, Key, Layer, Num, Scene } from "../engine/types";
import { flat, type C, type Ground } from "./core";

/** 型の場面に付ける奥行き。層ごとの遠さと、舞台のカメラと、奥のかすみ */
export interface Deep { back: Layer[]; body: Layer[]; trim: Layer[]; cam: Camera; air: Scene["air"] }
export type Shot = [t: number, k: number, yaw: number, pitch: number, x: number, y: number, e?: Ease];
/** 項目1つ分の、出る時刻と置き場所 */
interface Item { t: number; x: number; y: number; w: number; h: number }

const r3 = (v: number) => +v.toFixed(3), num = (v: Num | undefined, d: number): number => (v === undefined ? d : typeof v === "number" ? v : v[v.length - 1]?.v ?? d);
/** 標準のレンズ（40mm）の長さ（px） */
const focal = (c: C): number => (40 / 36) * Math.max(c.w, c.h);
/** カメラの通り道。k=主役の面での倍率、yaw・pitch=向き、x・y=見る点のずれ（px） */
export function path(c: C, S: Shot[]): Camera {
  const F = focal(c), of = (f: (s: Shot) => number): Key[] => S.map((s) => ({ t: r3(s[0]), v: r3(f(s)), ...(s[6] ? { e: s[6] } : {}) }));
  // ピントは、いつも主役の面に合わせる
  return { zoom: 1, focus: of((s) => s[1]), z: of((s) => F * (1 - 1 / s[1])), yaw: of((s) => s[2]), pitch: of((s) => s[3]), x: of((s) => s[4]), y: of((s) => s[5]) };
}
/** 層を奥行き z に置く。画面に貼り付いた物と、親に付いて動く物はそのまま */
const at = (z: number, ls: Layer[]): Layer[] => ls.map((l) => (l.depth === 0 || l.parent || z === 0 ? l : { ...l, z }));
/** 札の中の層。台紙から、絵、字の順に手前へ浮かせる */
const lift = (l: Layer, w: number): number => (l.type === "text" ? -110 : num((l as { w?: Num }).w, w) < w * 0.6 ? -85 : 0);
/** 奥から飛んできて手前へ1歩出て、次の番が来たら決まった場所へ下がる */
const fly = (t: number, next: number, ls: Layer[], z: number, front: number, w: number): Layer[] => ls.map((l) => {
  if (l.depth === 0 || l.parent) return l; const o = lift(l, w), a = Math.max(0, t - (l.start ?? 0)), b = Math.max(a + 0.7, next - (l.start ?? 0));
  return { ...cast(l), z: [...(a > 0.001 ? [{ t: 0, v: z + o, e: "hold" as const }] : []), { t: r3(a), v: z + o, e: "outExpo" as const }, { t: r3(a + 0.6), v: o - front, e: "hold" as const }, { t: r3(b), v: o - front, e: "inOut" as const }, { t: r3(b + 0.5), v: o }] };
});
const start = (l: Layer): number => (l.start ?? 0) + Math.min(l.in?.delay ?? 9, l.type === "text" ? l.tin?.delay ?? 9 : 9, l.in || (l.type === "text" && l.tin) ? 9 : 0);
/** 同じ番号の付いた物をまとめる */
function itemsOf(c: C, ls: Layer[]): { of: Map<string, Layer[]>; at: Item[] } {
  const of = new Map<string, Layer[]>(); for (const l of ls) if (l.tag?.startsWith("item")) of.set(l.tag, [...(of.get(l.tag) ?? []), l]);
  const at = [...of.values()].map((g): Item => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const l of g) { const q = l as { w?: Num; h?: Num; width?: number; height?: number }, w = num(q.w, q.width ?? 0), h = num(q.h, q.height ?? 0), x = num(l.x, c.w / 2) - w * (l.ax ?? 0.5), y = num(l.y, c.h / 2) - h * (l.ay ?? 0.5); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }
    const t = Math.min(...g.map(start)); return { t: t < 9 ? t : 0, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  });
  return { of, at };
}
/** 画面に収まっていてほしい物。字は少し内側、札は端まで */
interface Keep { x0: number; y0: number; x1: number; y1: number; z: number; rest: number; t: number; m: number; tag?: string }
const wide1 = (s: string): number => [...s.replace(/\*/g, "")].reduce((a, ch) => a + (/[ -~]/.test(ch) ? 0.62 : 1), 0);
function keepOf(c: C, l: Layer): Keep | null {
  if (l.depth === 0 || l.parent || (l.type !== "text" && l.type !== "chart" && !(l.type === "shape" && l.tag?.startsWith("item")))) return null;
  const q = l as { w?: Num; h?: Num }; let w = num(q.w, 0), h = num(q.h, 0);
  if (l.type === "text") { const L = l.text.replace("{n}", l.count ? String(l.count.to) : "").split("\n"), a = Math.max(...L.map(wide1)) * num(l.size, 40), b = L.length * num(l.size, 40) * (l.lh ?? 1.3); [w, h] = l.vertical ? [b, a] : [a, b]; if (l.width) w = Math.min(w, l.width); if (l.height) h = Math.min(h, l.height); }
  const x = num(l.x, c.w / 2) - w * (l.ax ?? 0.5), y = num(l.y, c.h / 2) - h * (l.ay ?? 0.5), z = num(l.z, 0);
  return { x0: x, y0: y, x1: x + w, y1: y + h, z, rest: z, t: l.start ?? 0, m: l.type === "text" ? 0.042 : 0.022, tag: l.tag };
}
/** 舞台の点が、そのカメラで画面のどこに映るか */
function look(c: C, S: Shot, X: number, Y: number, z: number, rest: number): [number, number] {
  const F = focal(c), w0 = 1 + rest / F, a = (S[2] * Math.PI) / 180, b = (S[3] * Math.PI) / 180, dx = (X - c.w / 2) * w0 - S[4], dy = (Y - c.h / 2) * w0 - S[5], dz = z - F * (1 - 1 / S[1]), x = dx * Math.cos(a) + dz * Math.sin(a), z0 = -dx * Math.sin(a) + dz * Math.cos(a), w = 1 + (dy * Math.sin(b) + z0 * Math.cos(b)) / F;
  return [c.w / 2 + x / w, c.h / 2 + (dy * Math.cos(b) - z0 * Math.sin(b)) / w];
}
/** その向きで、もう出ている字と札が全部画面に入るか */
export const inside = (c: C, S: Shot, K: Keep[]): boolean => K.every((q) => [[q.x0, q.y0], [q.x1, q.y0], [q.x0, q.y1], [q.x1, q.y1]].every(([X, Y]) => { const [x, y] = look(c, S, X!, Y!, q.z, q.rest), m = q.m * Math.min(c.w, c.h) * 1.4; return x >= m && x <= c.w - m && y >= m * 0.6 && y <= c.h - m * 0.6; }));
/** 入りきらない時は、寄る点を戻し、それでも足りなければ引く */
function fit(c: C, S: Shot, K: Keep[]): Shot {
  for (let k = S[1]; k > 0.72; k -= 0.01) for (const u of [1, 0.8, 0.6, 0.4, 0.2, 0]) { const q = [S[0], k, S[2], S[3], S[4] * u, S[5] * u, S[6]] as Shot; if (inside(c, q, K)) return q; }
  return [S[0], Math.min(S[1], 0.96), S[2] * 0.4, 0, 0, 0, S[6]];
}
const keeps = (c: C, ls: Layer[]): Keep[] => ls.flatMap((l) => keepOf(c, l) ?? []);

/** 項目を1つずつ見せる。出た項目が手前へ1歩出て、カメラが回り込む。出ている字は、いつも画面の中に残る */
function tour(c: C, body: Layer[], o: { front?: number; far?: number } = {}): { body: Layer[]; cam: Camera } {
  const { of, at: I } = itemsOf(c, body), n = I.length, last = I[n - 1]?.t ?? 0, end = last + Math.max(0.9, c.b * 2), first = (I[0]?.t ?? 0) + 0.7, front = o.front ?? 150, T = [...of.keys()];
  const g = new Map(T.flatMap((key, i) => fly(I[i]!.t, i < n - 1 ? I[i + 1]!.t : end, of.get(key)!, o.far ?? 1500, front, I[i]!.w).map((l) => [l.id, l] as const))), ls = body.map((l) => g.get(l.id) ?? at(220, [l])[0]!);
  const K = keeps(c, ls), seen = (i: number, act: boolean): Keep[] => K.filter((q) => !q.tag || T.indexOf(q.tag) <= i).map((q) => (act && q.tag && q.tag === T[i] ? { ...q, z: q.z - front } : q));
  const yaw = (i: number) => (n > 1 ? 5 - (9 * i) / (n - 1) : 3), S: Shot[] = [fit(c, [0, 0.82, 24, 7, 0, 0, "outCubic"], seen(0, true))];
  const A = I.map((q, i) => fit(c, [0, 1.32, yaw(i), 1, (q.x - c.w / 2) * 0.8, (q.y - c.h / 2) * 0.6, "linear"], seen(i, true)));
  A.forEach((q, i) => { const a = i ? I[i]!.t + 0.55 : first, p = A[i - 1]; if (p) S.push([I[i]!.t - 0.05, p[1], yaw(i - 1) - 0.8, 1, p[4], p[5], "inOut"]); S.push([Math.max(a, S[S.length - 1]![0] + 0.1), ...(q.slice(1) as [number, number, number, number, number, Ease])]); });
  const p = S[S.length - 1]!, e = Math.max(end, p[0] + 0.2), all = seen(n, false); S.push([e, p[1], p[2] - 0.8, 1, p[4], p[5], "inOut"], fit(c, [e + 0.9, 1.02, -4, 0, 0, 0, "linear"], all), fit(c, [Math.max(c.dur, e + 1.4) + 0.6, 1.04, 4, 0, 0, 0], all));
  return { body: ls, cam: path(c, S) };
}

/** 模様の地。大きな壁として奥に立て、カメラと一緒に傾ける。色のぼかしだけの地は、画面に貼り付けたまま */
const WALL = new Set(["dots", "stripes", "grid", "scales", "rings", "topo", "rays"]), WIDE = 2.6;
const wall = (c: C, l: Layer): Layer[] => {
  if (l.type === "gen" && l.depth === 0 && WALL.has(l.gen) && l.w === undefined) { const { depth: _, ...q } = l; void _; return [{ ...q, z: 900, w: c.w * WIDE, h: c.h * WIDE, scale0: (l.scale0 ?? 1) / WIDE } as Layer]; }
  // 山なみは、カメラが引いても端や下が見えないよう、横に広げて足元を埋める
  if (l.type === "shape" && l.shape === "hill" && typeof l.w === "number" && typeof l.h === "number" && typeof l.y === "number") { const w = l.w * 2, { shadow: _, ...q } = l; void _; return [{ ...l, w, n: (l.n ?? 6) * 2 - 1 }, { ...q, id: `${l.id}b`, shape: "rect", w, y: l.y + l.h * 0.74, h: c.h, ay: 0 } as Layer]; }
  return [l.depth !== undefined || l.parent ? l : { ...l, z: 900 }];
};
type Box = [x0: number, y0: number, x1: number, y1: number];
const boxAt = (c: C, S: Shot, x0: number, y0: number, x1: number, y1: number, z: number, rest: number): Box => { const q = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => look(c, S, x!, y!, z, rest)), X = q.map((v) => v[0]), Y = q.map((v) => v[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
const over = (a: Box, b: Box): number => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
/** 地の飾り（すみの塊・雲・日・山なみ）に、主役のそばを通らせない。
 * カメラが動く間に、ふちに付いていた物がふちから離れるか、字や主役に近づく時は、奥行きを浅くし、それでもだめなら画面に貼り付ける */
export function settle(c: C, cam: Camera, ls: Layer[], K: Keep[]): Layer[] {
  const F = focal(c), end = Math.max(...[cam.z, cam.yaw].flatMap((q) => (Array.isArray(q) ? q.map((k) => k.t) : [0]))), T = Array.from({ length: Math.ceil(end / 0.1) + 1 }, (_, i) => i * 0.1), S = T.map((t): Shot => [t, 1 / (1 - val(cam.z, t, 0) / F), val(cam.yaw, t, 0), val(cam.pitch, t, 0), val(cam.x, t, 0), val(cam.y, t, 0)]);
  const far = (l: Layer) => (l.z !== undefined ? num(l.z, 0) : F * (1 / Math.max(0.05, l.depth ?? 1) - 1)), pad = Math.min(c.w, c.h) * 0.05, done = new Map<string, number | null>();
  const fits = (b: Box, z: number, hill: boolean): boolean => {
    const flat = K.map((q) => over(b, [q.x0 - pad, q.y0 - pad, q.x1 + pad, q.y1 + pad]));
    return S.every((s) => {
      const q = boxAt(c, s, ...b, z, z); if (q[2] <= 0 || q[3] <= 0 || q[0] >= c.w || q[1] >= c.h) return true;
      if (!hill && ((b[0] < 2 && q[0] > 2) || (b[1] < 2 && q[1] > 2) || (b[2] > c.w - 2 && q[2] < c.w - 2) || (b[3] > c.h - 2 && q[3] < c.h - 2))) return false;
      return K.every((k, i) => { const a = boxAt(c, s, k.x0 - pad, k.y0 - pad, k.x1 + pad, k.y1 + pad, k.z, k.rest); return over(q, a) / Math.max(1, (a[2] - a[0]) * (a[3] - a[1])) <= flat[i]! / Math.max(1, (k.x1 - k.x0 + pad * 2) * (k.y1 - k.y0 + pad * 2)) + (hill ? 0.1 : 0.03); });
    });
  };
  return ls.map((l) => {
    const q = l as { w?: Num; h?: Num }, w = num(q.w, 0), h = num(q.h, 0); if (l.depth === 0 || l.parent || l.type === "text" || l.type === "gen" || !w || !h) return l;
    const id = l.id.replace(/b$/, ""), x = num(l.x, c.w / 2) - w * (l.ax ?? 0.5), y = num(l.y, c.h / 2) - h * (l.ay ?? 0.5), z0 = far(l), hill = l.type === "shape" && l.shape === "hill"; // 山なみは地面。ふちから離れることはない
    if (!done.has(id)) done.set(id, [z0, 900, 450, 200].find((z) => z <= z0 && fits([x, y, x + w, y + h], z, hill)) ?? (hill ? 200 : null));
    const z = done.get(id); if (z === z0) return l; const { depth: _, z: __, ...r } = l; void _; void __; return (z === null || z === undefined ? { ...r, depth: 0 } : { ...r, z }) as Layer;
  });
}
/** 影のある台紙は、浮いて見えるように影を広げる */
const cast = (l: Layer): Layer => { const q = l as { shadow?: { color: string; blur?: number; y?: number } }; return q.shadow ? ({ ...l, shadow: { ...q.shadow, blur: (q.shadow.blur ?? 0) * 1.9, y: (q.shadow.y ?? 0) * 3 } } as Layer) : l; };

type Make = (c: C, body: Layer[]) => { body: Layer[]; cam: Camera };
/** 1つ目の向きから斜めに入り、あとは出ている字が全部入る所へ寄る */
const enter = (c: C, ls: Layer[], first: Shot, ...S: Shot[]): { body: Layer[]; cam: Camera } => { const K = keeps(c, ls); return { body: ls, cam: path(c, [first, ...S.map((q) => fit(c, q, K))]) }; };
/** 題とひとこと。斜めから入り、読む間は正面近くでゆっくり漂う。絵は奥に置く */
const drift = (yaw: number): Make => (c, body) => {
  const T = Math.min(1.5, c.dur * 0.4);
  return enter(c, body.map((l) => at(l.tag === "hero" ? 520 : 0, [l])[0]!), [0, 0.86, yaw, 3, 0, 0, "outCubic"], [T, 1.02, yaw * 0.24, 0.6, 0, 0, "linear"], [Math.max(c.dur, T + 1), 1.05, yaw * -0.24, 0, 0, 0]);
};
const MAKE: Record<string, Make> = {
  title: drift(20), statement: drift(-20),
  // 数字は遠くから手前へ来て、決まった時刻に止まる。上下の言葉は少し奥
  number: (c, body) => {
    const d = Math.min(1.6, c.dur * 0.4);
    return enter(c, body.map((l) => at((l.type === "text" && l.count) || (l.type === "text" && l.ax === 0) ? -280 : 220, [l])[0]!), [0, 0.62, -28, 9, 0, 0, "outCubic"], [d, 0.97, -5, 1.5, 0, 0, "outExpo"], [d + 0.3, 1.04, -4, 1, 0, 0, "linear"], [Math.max(c.dur, d + 1), 1.06, 5, 0, 0, 0]);
  },
  cards: (c, body) => tour(c, body),
  steps: (c, body) => tour(c, body, { front: 200, far: 1100 }),
  stats: (c, body) => tour(c, body, { front: 170 }),
  list: (c, body) => tour(c, body, { front: 140 }),
  // グラフは斜めから起き上がり、育ち切ったら、いちばん見せたい棒の側へ回り込む
  chart: (c, body) => {
    const g = body.find((l) => l.type === "chart"), D = g?.type === "chart" ? g.data : [], h = D.findIndex((q) => q.hi), s = g?.type === "chart" && ["bar", "line", "area"].includes(g.kind) && h >= 0 && D.length > 1 ? (2 * h) / (D.length - 1) - 1 : 0, T = Math.min(1.9, c.dur * 0.35), U = Math.max(T + 0.8, Math.min(c.dur * 0.55, 3.4));
    return enter(c, body.map((l) => at(l.type === "chart" ? 0 : 220, [l])[0]!), [0, 0.78, 34, 9, 0, 0, "outCubic"], [T, 1.01, 5, 1.2, 0, 0, "linear"], [U, 1.02, 4, 1, 0, 0, "inOut"], [U + 0.9, 1.06, -4.5 * (s || 1), 0, s * c.w * 0.03, 0, "linear"], [Math.max(c.dur, U + 1.5) + 0.5, 1.07, -2 * (s || 1), 0, s * c.w * 0.03, 0]);
  }
};
/** 奥行きのカメラが付く型 */
export const DEEP = Object.keys(MAKE);
/** 型の場面に奥行きを付ける。かすませるのは奥の物だけ。主役の絵と字には、かすみを掛けず、絵はぼかしもしない。
 * 対応していない型は null（平らなまま） */
export function deepen(c: C, id: string, k: Ground, back: Layer[], body: Layer[], trim: Layer[]): Deep | null {
  const f = MAKE[id]; if (!f) return null; const m = f(c, body);
  return { back: settle(c, m.cam, back.flatMap((l) => wall(c, l)), keeps(c, m.body)), body: m.body.map((l) => (l.depth === 0 ? l : { ...l, haze: 0, ...(l.tag === "hero" ? { dof: 0 } : {}) })), trim: at(320, trim), cam: { ...m.cam, dof: 0.5 }, air: { color: flat(k), amt: 0.4, from: 1.12, to: 1.8 } };
}
