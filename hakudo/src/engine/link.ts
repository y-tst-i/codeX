import { clamp, ease, val } from "./ease";
import type { Layer, Link, LinkKind, Num, Project, Scene } from "./types";

/* 場面のつなぎ。前の場面の物を消さずに残し、位置・大きさ・形を変えて、次の場面の一部にする */

const LAST = (v: Num | undefined, d: number): number => (v === undefined ? d : typeof v === "number" ? v : v.length ? v[v.length - 1]!.v : d);
/** 字の大きさ・箱の大きさから、まとまりの中でいちばん大きい物を選ぶための広さ */
const area = (l: Layer): number => {
  if (l.type === "text") { const L = l.text.replace(/\*/g, "").split("\n"), s = val(l.size, 0, 80); return s * s * L.length * Math.max(...L.map((q) => [...q].length)); }
  const q = l as { w?: Num; h?: Num; stroke?: { w: Num } | null }, k = LAST(l.scale, 1), w = LAST(q.w, 200) * LAST(l.sx, 1), h = LAST(q.h, 200) * LAST(l.sy, 1); return w * h * k * k;
};
/** まとまりの代表（いちばん大きい物。同じ大きさなら、上に見えている物） */
export const lead = (ls: Layer[]): Layer | undefined => ls.reduce<Layer | undefined>((a, l) => (!a || area(l) > area(a) * 0.999 ? l : a), undefined);
const textSize = (l: Layer): number => (l.type === "text" ? LAST(l.size, 80) * LAST(l.scale, 1) : 0);

/**
 * 名前で場面の物を選ぶ。id、「_3」（その場面の3番目）、自分で付けた名前（tag）のほか、
 * title＝いちばん大きい文字、number＝数字、image＝写真・画面、solid＝立体、hero＝飾りの絵 でも選べる
 */
export function members(s: Scene | undefined, key: string): Layer[] {
  if (!s || !key) return []; const L = s.layers.filter((l) => !l.hidden && l.type !== "adjust"), by = L.filter((l) => l.tag === key); if (by.length) return by;
  const id = L.find((l) => l.id === key || l.id === s.id + key); if (id) return [id];
  switch (key) {
    case "title": { const t = L.filter((l) => l.type === "text").sort((a, b) => textSize(b) - textSize(a))[0]; return t ? [t] : []; }
    case "number": { const t = L.find((l) => l.type === "text" && l.count); return t ? [t] : []; }
    case "image": case "solid": { const t = lead(L.filter((l) => l.type === key)); return t ? [t] : []; }
  }
  return [];
}
export const linkKind = (n: Link): LinkKind => n.kind ?? (n.to === "bg" ? "fill" : "move");
const DUR = { move: 0.9, morph: 0.9, fill: 0.8 }, LEAD = { move: 0.45, morph: 0.45, fill: 0.7 };
/** つなぎが動く時間。戻り値は [切れ目の何秒前から, 長さ] */
export function linkSpan(n: Link, before: number, after: number): [number, number] {
  const k = linkKind(n), d = n.dur ?? DUR[k], a = clamp(n.lead ?? LEAD[k]) * d; return [Math.min(a, before * 0.9), Math.min(a, before * 0.9) + Math.min(d - a, after * 0.9)];
}
export interface Act { i: number; n: Link; kind: LinkKind; from: Layer[]; to: Layer[]; /** 進み具合（動き方を掛けた後） */ k: number; /** 進み具合（時間どおり） */ u: number }
/** 相手がそろっているつなぎ */
export function linksOf(p: Project, i: number): { n: Link; kind: LinkKind; from: Layer[]; to: Layer[] }[] {
  const s = p.scenes[i], A = p.scenes[i - 1]; if (!s?.link || !A) return [];
  return s.link.flatMap((n) => { const kind = linkKind(n), from = members(A, n.from), to = kind === "fill" ? [] : members(s, n.to); return from.length && (kind === "fill" || to.length) ? [{ n, kind, from, to }] : []; });
}
/** いま動いているつなぎ */
export function linksAt(p: Project, st: number[], T: number): Act[] {
  const o: Act[] = [];
  for (let i = 1; i < p.scenes.length; i++) {
    if (!p.scenes[i]!.link?.length || T < st[i]! - p.scenes[i - 1]!.dur || T > st[i]! + p.scenes[i]!.dur) continue;
    for (const q of linksOf(p, i)) { const [a, d] = linkSpan(q.n, p.scenes[i - 1]!.dur, p.scenes[i]!.dur), u = (T - st[i]! + a) / d; if (u >= 0 && u < 1) o.push({ i, ...q, u, k: ease(q.n.ease ?? (q.kind === "fill" ? [0.6, 0, 0.35, 1] : [0.62, 0, 0.18, 1]), u) }); }
  }
  return o;
}
/** つながっている物は、入る動き・出る動きを外す（ずっとそこにある物だから） */
export function dress(p: Project, i: number): Layer[] {
  const s = p.scenes[i]!, inn = new Set(linksOf(p, i).flatMap((q) => q.to.map((l) => l.id))), out = new Set(linksOf(p, i + 1).flatMap((q) => q.from.map((l) => l.id))); if (!inn.size && !out.size) return s.layers;
  return s.layers.map((l) => {
    const a = inn.has(l.id), b = out.has(l.id); if (!a && !b) return l; const o = { ...l } as Layer & { tin?: unknown; tout?: unknown };
    if (a) { delete o.in; delete o.tin; delete o.start; } if (b) { delete o.out; delete o.tout; delete o.end; } return o;
  });
}
/** つながっている物より上に重なっている物（字など）。つなぎの間も、上に描くため */
export function above(s: Scene, ls: Layer[]): Layer[] { const ids = new Set(ls.map((l) => l.id)), at = s.layers.reduce((m, l, i) => (ids.has(l.id) ? i : m), -1); return at < 0 ? [] : s.layers.filter((l, i) => i > at && !ids.has(l.id)); }
/** 同じ物か（途中で入れ替えても分からないか） */
export const same = (A: Layer[], B: Layer[]): boolean => A.length === B.length && A.every((a, i) => { const b = B[i]!; return a.type === b.type && (["text", "shape", "d", "src", "kind", "gen", "sample"] as const).every((k) => (a as unknown as Record<string, unknown>)[k] === (b as unknown as Record<string, unknown>)[k]); });

/* ---------- 置き場所の途中 ---------- */
/** 画面の上での置き場所。中心・大きさ（px）・向き（度） */
export interface Frame { x: number; y: number; w: number; h: number; r: number }
export function frameOf(q: [number, number][]): Frame {
  const [a, b, c, d] = q as [[number, number], [number, number], [number, number], [number, number]];
  return { x: (a[0] + b[0] + c[0] + d[0]) / 4, y: (a[1] + b[1] + c[1] + d[1]) / 4, w: Math.max(0.5, Math.hypot(b[0] - a[0], b[1] - a[1])), h: Math.max(0.5, Math.hypot(d[0] - a[0], d[1] - a[1])), r: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
}
/** 途中の置き場所。まっすぐではなく、少し上へふくらんで動く */
export function between(a: Frame, b: Frame, k: number, arc = 0.12, spin = 0): Frame {
  const dx = b.x - a.x, dy = b.y - a.y, D = Math.hypot(dx, dy), q = arc * 4 * k * (1 - k), up = dx >= 0 ? 1 : -1, g = (u: number, v: number) => Math.exp(Math.log(u) + (Math.log(v) - Math.log(u)) * k), t = ((((b.r - a.r) % 360) + 540) % 360) - 180;
  return { x: a.x + dx * k + (D ? (dy * up) * q : 0), y: a.y + dy * k - (D ? Math.abs(dx) * q : 0), w: g(a.w, b.w), h: g(a.h, b.h), r: a.r + t * k + 360 * spin * k };
}
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
