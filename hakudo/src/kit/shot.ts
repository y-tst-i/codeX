import { focal } from "../engine/render";
import { members } from "../engine/link";
import type { Camera, Ease, Key, Layer, Project, Scene } from "../engine/types";
import { boxOf, picture, type Box } from "./watch";

/** 台本に書くカメラの指示。題材の名前（tag）だけを書けば、寄る場所・速さ・奥行きは、置いてある絵から決める */
export type ShotType = "follow" | "push" | "pull" | "orbit" | "rise";
export interface ShotSpec { type: ShotType; /** 見る物の名前。書かなければ、見せ場の主役か、いちばん大きい絵 */ on?: string; /** follow で順に見る物 */ path?: string[]; /** 着く時刻（場面の頭からの秒） */ at?: number[]; /** 寄る倍率 */ amt?: number }
export const SHOTS: Record<ShotType, string> = { follow: "物を順に追いかけて、最後に全体へ引く", push: "回り込みながら、主役へ寄っていく", pull: "主役の接写から、全体へ引く", orbit: "主役の周りを、横へ回り込む", rise: "見下ろす所から、正面へ下りる" };
export function readShot(x: unknown): ShotSpec | null {
  const o = (typeof x === "string" ? { type: x } : x && typeof x === "object" && !Array.isArray(x) ? x : {}) as Record<string, unknown>; if (typeof o.type !== "string" || !(o.type in SHOTS)) return null;
  const S = (v: unknown) => (Array.isArray(v) ? v.filter((q): q is string => typeof q === "string" && !!q) : []), N = Array.isArray(o.at) ? o.at.filter((q): q is number => typeof q === "number" && q >= 0 && q < 600) : [];
  return { type: o.type as ShotType, ...(typeof o.on === "string" && o.on ? { on: o.on } : {}), ...(S(o.path).length ? { path: S(o.path).slice(0, 5) } : {}), ...(N.length ? { at: N } : {}), ...(typeof o.amt === "number" && o.amt >= 1 && o.amt <= 4 ? { amt: o.amt } : {}) };
}
/** 見る点（画面での位置）と、倍率と、向き */
interface At { t: number; x: number; y: number; k: number; yaw: number; pitch: number; e?: Ease }
const mid = (b: Box): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], size = (b: Box): number => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const hit = (a: Box, b: Box): number => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const union = (B: Box[]): Box => [Math.min(...B.map((b) => b[0])), Math.min(...B.map((b) => b[1])), Math.max(...B.map((b) => b[2])), Math.max(...B.map((b) => b[3]))];
/** 絵の面の1点が、そのカメラで画面のどこに写るか */
function seen(p: Project, q: At, X: number, Y: number): [number, number] {
  const F = focal(p, 40), a = (q.yaw * Math.PI) / 180, b = (q.pitch * Math.PI) / 180, dx = X - p.w / 2 - q.x, dy = Y - p.h / 2 - q.y, dz = -F * (1 - 1 / q.k), x = dx * Math.cos(a) + dz * Math.sin(a), z0 = -dx * Math.sin(a) + dz * Math.cos(a), w = 1 + (dy * Math.sin(b) + z0 * Math.cos(b)) / F; return [p.w / 2 + x / w, p.h / 2 + (dy * Math.cos(b) - z0 * Math.sin(b)) / w];
}
/** 画面のふちまである絵が、その向きでも画面を埋めているか */
function covers(p: Project, q: At): boolean {
  const P = [[0, 0], [p.w, 0], [p.w, p.h], [0, p.h]].map(([X, Y]) => seen(p, q, X!, Y!));
  return [[0, 0], [p.w, 0], [p.w, p.h], [0, p.h]].every(([x, y]) => P.every((A, i) => { const B = P[(i + 1) % 4]!; return (B[0] - A[0]) * (y! - A[1]) - (B[1] - A[1]) * (x! - A[0]) >= -p.w; }));
}
/**
 * 場面にカメラの動きを付ける。最後は、台本で置いたとおりの全体の構図に戻る。
 * 文字は画面に貼り付けたままにして、寄っても切れないようにする。主役と重ならない絵は奥へ離し、動いた時に前後がずれて見えるようにする
 */
export function applyShot(p: Project, i: number, sp: ShotSpec): { scene: Scene; notes: string[] } {
  const s = p.scenes[i]!, notes: string[] = [], T = s.dur * 0.8, big = (b: Box) => b[2] - b[0] >= p.w * 0.9 && b[3] - b[1] >= p.h * 0.9;
  const raw = { ...s, cam: {}, layers: s.layers.map(({ z: _, ...l }) => (void _, l as Layer)) }, B = new Map(raw.layers.map((l) => [l.id, boxOf(p, raw, l, Math.max(l.start ?? 0, Math.min(T, (l.end ?? s.dur) - 0.05)))]));
  const area = (key: string): Box | null => { const b = members(s, key).map((l) => B.get(l.id)).filter((q): q is Box => !!q && !big(q)); return b.length ? union(b) : null; };
  const pics = s.layers.filter((l) => picture(p, l) && B.get(l.id) && !big(B.get(l.id)!)), first = pics.length ? pics.reduce((a, l) => (size(B.get(l.id)!) > size(B.get(a.id)!) ? l : a)) : undefined, star = s.star?.of;
  const want = sp.type === "follow" ? sp.path ?? [] : [sp.on ?? star ?? (members(s, "hero").length ? "hero" : first?.tag ?? first?.id ?? "")], G = want.map((n) => { const b = n ? area(n) : null; if (!b) notes.push(`${i + 1}番目の場面のカメラ：この場面に「${n}」はありません（描いた絵の全部の図形に、同じ "tag" を付けてください）`); return b; }).filter((b): b is Box => !!b);
  if (sp.type === "follow" && G.length < 2) { notes.push(`${i + 1}番目の場面のカメラ：follow には、順に見る物を "path" に2つ以上書いてください`); if (!G.length) return { scene: s, notes }; } if (!G.length) return { scene: s, notes };
  // 主役のそばにある物は、主役と同じ面に置く。離れた物だけを奥へ
  const near = new Set<string>(), goal = new Set(want.flatMap((n) => members(s, n).map((l) => l.id))), deep = s.layers.some((l) => l.z !== undefined); for (const id of goal) near.add(id);
  const goalSize = size(union(G)), first0 = Math.min(...s.layers.map((l, k) => (goal.has(l.id) ? k : 999))); for (let more = true; more; ) { more = false; for (const l of s.layers) { const b = B.get(l.id); if (near.has(l.id) || !b || big(b) || (l.blend && l.blend !== "normal") || (s.layers.indexOf(l) < first0 && size(b) > goalSize * 2)) continue; if ((l.tag && s.layers.some((q) => q.tag === l.tag && near.has(q.id))) || [...near].some((id) => { const q = B.get(id); return id === l.parent || (!!q && hit(q, b) > 0.05 * Math.min(size(q), size(b))); })) { near.add(l.id); more = true; } } }
  const band = (b: Box): boolean => b[2] - b[0] >= p.w * 0.9 || b[3] - b[1] >= p.h * 0.9; // 床・壁・空。字や物が載る地で、物ではない
  const over = (l: Layer): boolean => { const b = B.get(l.id); return !!b && s.layers.slice(0, s.layers.indexOf(l)).some((q) => { const c = B.get(q.id); return q.type !== "text" && !!c && !band(c) && !(q.blend && q.blend !== "normal") && hit(b, c) > size(b) * 0.6; }); };
  // 字だけを載せた台（ボタンなど）は、字と一緒に画面へ貼り付ける
  const plate = (l: Layer): boolean => { const b = B.get(l.id); if (l.type !== "shape" || near.has(l.id) || !b || big(b) || (l.blend && l.blend !== "normal")) return false; let on = false; for (const q of s.layers) { const c = B.get(q.id); if (q === l || !c || big(c) || (q.blend && q.blend !== "normal") || hit(b, c) < 0.03 * Math.min(size(b), size(c))) continue; if (q.type === "text") { if (hit(b, c) > size(c) * 0.6 && size(b) < size(c) * (band(b) ? 1.6 : 5)) on = true; } else if (picture(p, q)) return false; } return on; }, plates = new Set(s.layers.filter(plate).map((l) => l.id));
  const words: Box[] = []; let first1 = s.dur;
  let edge = false; const last = Math.max(...s.layers.map((l, k) => (goal.has(l.id) ? k : -1)));
  const soft = (l: Layer): Layer => ({ ...l, dof: l.dof ?? 0 }) as Layer; // 主役の面・光・湯気には、奥行きのぼけを掛けない（見た目が変わらず、描く時間だけ延びる）
  const layers = s.layers.map((l, k): Layer => {
    if (l.depth === 0) return l; if (l.parent) return near.has(l.parent) ? soft(l) : l; const b = B.get(l.id); if (plates.has(l.id) || (l.type === "text" && !l.tag && (!over(l) || s.layers.some((q) => plates.has(q.id) && hit(b!, B.get(q.id)!) > size(b!) * 0.6)))) { if (b) { words.push(b); if (l.type === "text") first1 = Math.min(first1, (l.start ?? 0) + Math.min(l.in?.delay ?? 9, l.tin?.delay ?? 9, l.in || l.tin ? 9 : 0)); } const { z: _, ...q } = l; void _; return { ...q, depth: 0 }; }
    if (b && big(b)) { const { z: _, ...q } = l; void _; return { ...q, depth: 0 } as Layer; } if (b && (b[0] <= 2 || b[1] <= 2 || b[2] >= p.w - 2 || b[3] >= p.h - 2)) edge ||= l.type !== "text" && !(l.blend && l.blend !== "normal");
    if (deep || l.z !== undefined) return l; if (l.type === "particles" && k > last) return soft({ ...l, z: -240 }); return k < last && !near.has(l.id) && !(b && b[2] - b[0] >= p.w * 0.9) ? ((l.blend && l.blend !== "normal") || l.fx?.some((f) => f.type === "blur") ? soft({ ...l, z: 520 }) : { ...l, z: 520 }) : soft({ ...l, z: 0 });
  });
  // 寄る時は、貼り付けた字を避けた残りの場所に主役を収める（字の横なら横へ、上下なら上下へ寄せる）。入り切らない分は、寄るのをやめる
  const m = Math.min(p.w, p.h) * 0.015, room = (b: Box): Box => { const R: Box = [-p.w, -p.h, p.w * 2, p.h * 2]; for (const q of words) { const x0 = b[0] - q[2], x1 = q[0] - b[2], y0 = b[1] - q[3], y1 = q[1] - b[3], v = Math.max(x0, x1, y0, y1); if (v < -m) continue; if (v === x0) R[0] = Math.max(R[0], q[2] + m); else if (v === x1) R[2] = Math.min(R[2], q[0] - m); else if (v === y0) R[1] = Math.max(R[1], q[3] + m); else R[3] = Math.min(R[3], q[1] - m); } return R; };
  const d = s.dur, close = (b: Box, u = 1): number => sp.amt ?? Math.max(1.3, Math.min(2.3, (p.h * 0.62 * u) / Math.max(1, b[3] - b[1]), (p.w * 0.62 * u) / Math.max(1, b[2] - b[0])));
  /** 主役 b を k 倍で見る。free：まだ字が出ていないので、避けなくてよい */
  const on = (b: Box, k: number, t: number, yaw = 0, pitch = 0, e: Ease = "inOut", free = false): At => {
    const R = free ? ([-p.w, -p.h, p.w * 2, p.h * 2] as Box) : room(b), W: [number, number] = [p.w, p.h], c = mid(b), out = (n: number): [number, number] => [0, 1].map((a): number => {
      const S = W[a]!, h = ((b[a + 2]! - b[a]!) / 2) * n, lo = R[a]! + h, hi = R[a + 2]! - h, side = R[a]! > 0 || R[a + 2]! < S, C = side ? Math.min(Math.max(c[a]!, Math.min(lo, hi)), Math.max(lo, hi)) : free ? c[a]! : S / 2, L = (S / 2) * (1 - 1 / n); return Math.max(-L, Math.min(L, c[a]! - S / 2 - (C - S / 2) / n)); }) as [number, number];
    const fits = (n: number): boolean => { const o = out(n); return [0, 1].every((a) => { const S = W[a]!, h = ((b[a + 2]! - b[a]!) / 2) * n, C = S / 2 + (c[a]! - S / 2 - o[a]!) * n; return C - h >= R[a]! - 1 && C + h <= R[a + 2]! + 1; }); };
    let n = k; while (n > 1.06 && !fits(n)) n -= 0.03; n = Math.max(n, 1.06); const [x, y] = out(n), A: At = { t, x, y, k: n, yaw, pitch, e };
    // 斜めから見ると、寄るほど主役が横や下へずれる。その分を打ち消して、決めた場所に置く
    const to = c.map((q, a) => W[a]! / 2 + (q - W[a]! / 2 - [x, y][a]!) * n); for (let j = 0; j < 6; j++) { const [X, Y] = seen(p, A, c[0], c[1]); A.x += (X - to[0]!) / n; A.y += (Y - to[1]!) / n; } return A;
  }, all = (t: number, k: number, yaw = 0, pitch = 0, e: Ease = "linear"): At => ({ t, x: 0, y: 0, k, yaw, pitch, e });
  const g = G[0]!, z = G[G.length - 1]!, at = (k: number, v: number) => sp.at?.[k] ?? v; let K: At[];
  switch (sp.type) {
    // 1つ目を見せてから、順に追い、着いた所で少し待って、全体へ引く
    case "follow": { const n = G.length, U = d * 0.5; K = G.flatMap((b, j) => { const t = at(j, j ? (U * j) / Math.max(1, n - 1) : 0), k = close(b, j === n - 1 ? 0.85 : 1); return [on(b, k, t, j ? 1.5 : -5, 0, "linear"), ...(j < n - 1 ? [on(b, k * 1.03, t + Math.min(0.35, d * 0.08), j ? 1 : -4, 0, "inOut")] : [on(b, k * 1.02, t + d * 0.08, 2, 0, "inOut")])]; }); const e = at(n, d * 0.84); K.push(all(Math.max(e, K[K.length - 1]!.t + 0.4), 1.05, -2), all(d + 0.3, 1.03, -3)); break; }
    case "push": {
      // 字が後から出る時は、出るまでに近くまで寄り、字と一緒に少し下がって場所を空ける
      const k = on(g, Math.min(close(g), sp.amt ?? 1.55), 0).k, full = Math.max(1.3, Math.min(sp.amt ?? 1.7, (p.h * 0.7) / Math.max(1, g[3] - g[1]))), hold = first1 > d * 0.3 && full > k * 1.08; K = [all(0, 1.02, -9, 2, "outCubic"), all(at(0, d * 0.18), 1.06, -6, 1, "inOut")];
      if (hold) { const T1 = Math.max(at(1, first1 - 0.12), d * 0.24); K.push(on(g, full, T1, 1, 0, "outExpo", true), on(g, k, T1 + 0.45, 2, 0, "linear"), on(g, k * 1.04, d + 0.3, 5)); } else K.push(on(g, k, at(1, d * 0.86), 3, 0, "linear"), on(g, k * 1.02, d + 0.3, 4)); break;
    }
    case "pull": { const k = close(g, 1.3); K = [on(g, k * 1.04, 0, 6, 0, "linear"), on(g, k, at(0, d * 0.16), 5, 0, "inOut"), all(at(1, d * 0.66), 1.05, -2), all(d + 0.3, 1.02, -3)]; break; }
    case "orbit": K = [on(g, 1.24, 0, -14, 3, "outCubic"), on(g, 1.16, at(0, d * 0.4), -4, 1, "linear"), all(d + 0.3, 1.08, 6)]; break;
    default: K = [on(z, 1.5, 0, -4, 15, "outCubic"), on(z, 1.25, at(0, d * 0.45), 0, 4, "inOut"), all(at(1, d * 0.85), 1.05, 2, 0.5), all(d + 0.3, 1.03, 3)];
  }
  if (edge) K = K.map((q) => { let k = q.k; while (k < q.k + 0.6 && !covers(p, { ...q, k })) k += 0.02; return { ...q, k }; });
  const F = focal(p, 40), r = (v: number) => +v.toFixed(3), key = (f: (q: At) => number): Key[] => K.map((q) => ({ t: r(q.t), v: r(f(q)), ...(q.e ? { e: q.e } : {}) })), { hand, shake, beat } = s.cam ?? {};
  const cam: Camera = { zoom: 1, z: key((q) => F * (1 - 1 / q.k)), x: key((q) => q.x), y: key((q) => q.y), yaw: key((q) => q.yaw), pitch: key((q) => q.pitch), focus: key((q) => q.k), dof: 0.35, ...(hand ? { hand } : {}), ...(shake ? { shake } : {}), ...(beat ? { beat } : {}) };
  return { scene: { ...s, layers, cam }, notes };
}
