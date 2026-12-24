import type { Layer, Project } from "../engine/types";
import { reframeLayer } from "./edit";
import { half } from "./parts";

/* 1つの台本から、横長・縦長・正方形を作り分ける。型の場面はその形で組み直し、手で置いた物の座標だけを移す。形ごとに変えたい所は、場面に "tall":{…} のように書く */
export type Shape = "wide" | "tall" | "square";
export const SHAPES: Record<Shape, string> = { wide: "横長 16:9", tall: "縦長 9:16", square: "正方形 1:1" };
type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v), isShape = (v: unknown): v is Shape => typeof v === "string" && Object.hasOwn(SHAPES, v);
export const shapeOf = (w: number, h: number): Shape => (h > w * 1.2 ? "tall" : h > w * 0.85 ? "square" : "wide");
/** 短い辺をそろえて、その形の大きさを決める。もうその形なら変えない */
export function shapeSize(to: Shape, w: number, h: number): [number, number] { if (shapeOf(w, h) === to) return [w, h]; const U = Math.min(w, h), L = Math.round((U * 8) / 9) * 2; return to === "wide" ? [L, U] : to === "tall" ? [U, L] : [U, U]; }
const GEO = new Set(["x", "y", "w", "h", "size", "width", "height", "r"]), words = (l: Layer): string => (l.type === "text" ? l.text.replace(/[\s*]/g, "") : "");
/** 番号で指した物を、組み直した場面の中で探す。並びが変わっても、同じ言葉・同じ種類の物に当てる */
function twin(a: Layer, A: Layer[], B: Layer[]): Layer | undefined {
  const same = (b: Layer | undefined): boolean => !!b && b.type === a.type && words(b) === words(a), b = B.find((l) => l.id === a.id); if (same(b)) return b;
  const L = B.filter(same), k = A.filter((l) => l.type === a.type && words(l) === words(a)).indexOf(a); return L[k] ?? L[0];
}
/** 場面ごとの上書きを重ねる。slots と tune は中身ごとに、ほかは丸ごと */
function over(s: Obj, o: Obj): Obj {
  const r: Obj = { ...s, ...o }; if (obj(s.slots) && obj(o.slots) && (o.recipe === undefined || o.recipe === s.recipe)) r.slots = { ...s.slots, ...o.slots };
  if (obj(s.tune) && obj(o.tune)) { const a = s.tune, b = o.tune, cat = (k: string): Obj => (Array.isArray(a[k]) && Array.isArray(b[k]) ? { [k]: [...(a[k] as unknown[]), ...(b[k] as unknown[])] } : {}); r.tune = { ...a, ...b, ...cat("set"), ...cat("add"), ...cat("remove"), ...Object.fromEntries(["size", "move"].filter((k) => obj(a[k]) && obj(b[k])).map((k) => [k, { ...(a[k] as Obj), ...(b[k] as Obj) }])) }; }
  return r;
}
/** 台本（読む前の JSON）を、頼まれた形にする。build は、手直しの比率を求めるために、型だけを組んだ作品を返す */
export function toShape(raw: Obj, build: (x: Obj) => Project): { raw: Obj; notes: string[] } {
  const notes: string[] = [], S = Array.isArray(raw.scenes) ? raw.scenes.filter(obj) : [], n = (v: unknown, d: number): number => { const q = Number(v); return Number.isFinite(q) && q >= 64 ? q : d; }, w = n(raw.w, 1920), h = n(raw.h, 1080);
  if (raw.shape !== undefined && !isShape(raw.shape)) notes.push(`形「${String(raw.shape)}」はありません（使えるのは ${Object.entries(SHAPES).map(([k, v]) => `${k}＝${v}`).join("、")}）`);
  const to = isShape(raw.shape) ? raw.shape : shapeOf(w, h), [W, H] = shapeSize(to, w, h), moved = W !== w || H !== h, special = S.some((s) => Object.keys(SHAPES).some((k) => obj(s[k])));
  if (!moved && !special) { const { shape: _s, ...rest } = raw; return { raw: rest, notes }; }
  const bare = (s: Obj): Obj => { const { tune: _t, shot: _c, link: _l, star: _a, wide: _w, tall: _p, square: _q, ...r } = s; return r; }, geo = moved && S.some((s) => obj(s.tune) && Array.isArray(s.tune.set) && s.tune.set.some((u) => obj(u) && Object.keys(u).some((k) => GEO.has(k))));
  const base = { ...raw, scenes: S.map(bare) } as Obj; delete base.shape; const A = geo ? build(base) : null, B = geo ? build({ ...base, w: W, h: H }) : null, mv = (l: unknown): unknown => (obj(l) ? reframeLayer(l as unknown as Layer, w, h, W, H) : l), U = Math.min(W, H) / Math.min(w, h);
  const scenes = S.flatMap((s0, i) => {
    let s: Obj = { ...s0 }; for (const k of Object.keys(SHAPES)) delete s[k];
    if (moved) {
      if (Array.isArray(s.layers)) s.layers = s.layers.map(mv);
      if (Array.isArray(s.link)) s.link = s.link.map((l) => (obj(l) && obj(l.at) ? { ...l, at: { ...l.at, ...(typeof l.at.x === "number" ? { x: W / 2 + ((l.at.x - w / 2) * W) / w } : {}), ...(typeof l.at.y === "number" ? { y: H / 2 + ((l.at.y - h / 2) * H) / h } : {}) } } : l));
      if (obj(s.tune)) {
        const t: Obj = { ...s.tune }; if (Array.isArray(t.add)) t.add = t.add.map(mv);
        if (Array.isArray(t.set)) t.set = t.set.flatMap((u): unknown[] => {
          if (!obj(u)) return []; const La = A?.scenes[i], Lb = B?.scenes[i]; if (!La || !Lb) return [u]; const id = typeof u.id === "string" && /^_\d+$/.test(u.id) ? La.id + u.id : u.id, a = La.layers.find((l) => l.id === id), b = a && twin(a, La.layers, Lb.layers); if (!a || !b) { notes.push(`${i + 1}番目の場面の手直し「${String(u.id)}」は、${SHAPES[to]}には当てはまる物が無いので外しました`); return []; }
          const o: Obj = { ...u, id: b.id }, P = a as unknown as Obj, Q = b as unknown as Obj;
          for (const k of Object.keys(u)) { if (!GEO.has(k) || u[k] === null) continue; const v = u[k], p = P[k], q = Q[k]; if (typeof v === "number" && typeof p === "number" && typeof q === "number") o[k] = +(k === "x" ? q + ((v - p) * W) / w : k === "y" ? q + ((v - p) * H) / h : p ? (q * v) / p : v * U).toFixed(2); else delete o[k]; }
          // 字は、言葉の途中で折り返さない大きさと、画面からはみ出さない位置に収める
          if (b.type === "text" && !b.vertical) { const long = Math.max(1, ...(typeof o.text === "string" ? o.text : b.text).split("\n").map(half)), room = Math.min(W * 0.9, Number(o.width ?? b.width) || W * 0.9), z = Number(o.size ?? b.size) || 0; if (z && typeof o.size === "number") o.size = +Math.min(z, Math.max((room * 0.97) / long, U * 20)).toFixed(2); if (typeof o.x === "number") { const tw = Math.min(room, long * (Number(o.size) || z)), ax = b.ax ?? 0.5, m = W * 0.05; o.x = +Math.max(m + tw * ax, Math.min(W - m - tw * (1 - ax), o.x)).toFixed(2); } }
          return [o];
        }); s.tune = t;
      }
    }
    const o = s0[to]; if (obj(o)) { if (o.skip === true) return []; s = over(s, o); } return [s];
  });
  const { shape: _s, ...rest } = raw; return { raw: { ...rest, w: W, h: H, scenes }, notes };
}
