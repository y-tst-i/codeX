import type { Ease, EaseName, Key, Num } from "./types";

/** 3次ベジェ（CSS の cubic-bezier と同じ） */
export function bezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const e = ((ax * t + bx) * t + cx) * t - x;
    if (Math.abs(e) < 1e-6) return ((ay * t + by) * t + cy) * t;
    const d = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(d) < 1e-6) break;
    t -= e / d;
  }
  let lo = 0, hi = 1;
  t = x;
  for (let i = 0; i < 40; i++) {
    const e = ((ax * t + bx) * t + cx) * t;
    if (Math.abs(e - x) < 1e-7) break;
    if (e < x) lo = t; else hi = t;
    t = (lo + hi) / 2;
  }
  return ((ay * t + by) * t + cy) * t;
}

function spring(x: number, freq: number, damp: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // 終点で必ず 1 になるように、減衰振動へ (1-x) の重みを掛ける
  return 1 - Math.exp(-damp * x) * Math.cos(freq * x) * (1 - x * x * x);
}

const N: Record<EaseName, (x: number) => number> = {
  linear: (x) => x,
  hold: (x) => (x >= 1 ? 1 : 0),
  in: (x) => bezier(0.5, 0, 0.9, 0.5, x),
  out: (x) => bezier(0.16, 0.7, 0.3, 1, x),
  inOut: (x) => bezier(0.65, 0, 0.35, 1, x),
  inCubic: (x) => x ** 3,
  outCubic: (x) => 1 - (1 - x) ** 3,
  inOutCubic: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  inQuint: (x) => x ** 5,
  outQuint: (x) => 1 - (1 - x) ** 5,
  inOutQuint: (x) => (x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2),
  inExpo: (x) => (x <= 0 ? 0 : 2 ** (10 * x - 10)),
  outExpo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  inOutExpo: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  inBack: (x) => 2.4 * x ** 3 - 1.4 * x * x,
  outBack: (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2,
  inOutBack: (x) => {
    const c = 2.2;
    return x < 0.5 ? ((2 * x) ** 2 * ((c + 1) * 2 * x - c)) / 2 : ((2 * x - 2) ** 2 * ((c + 1) * (x * 2 - 2) + c) + 2) / 2;
  },
  outElastic: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-10 * x) * Math.sin(((x * 10 - 0.75) * 2 * Math.PI) / 3) + 1),
  outBounce: (x) => {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  },
  spring: (x) => spring(x, 11, 6),
  springSoft: (x) => spring(x, 8, 5),
  springHard: (x) => spring(x, 17, 7.5),
  // 速く入って、行き過ぎずにぴたりと止まる（印刷物を置く感じ）
  snap: (x) => bezier(0.05, 0.85, 0.1, 1, x)
};

export const EASE_NAMES = Object.keys(N) as EaseName[];

export function ease(e: Ease | undefined, x: number): number {
  const c = x < 0 ? 0 : x > 1 ? 1 : x;
  if (!e) return N.out(c);
  if (Array.isArray(e)) return bezier(e[0], e[1], e[2], e[3], c);
  return (N[e] ?? N.out)(c);
}

/** 値を取り出す。t はレイヤーの開始からの秒 */
export function val(n: Num | undefined, t: number, d: number): number {
  if (n === undefined || n === null) return d;
  if (typeof n === "number") return Number.isFinite(n) ? n : d;
  return keyed(n, t, d);
}

function keyed(k: Key[], t: number, d: number): number {
  const len = k.length;
  if (!len) return d;
  if (t <= k[0]!.t) return k[0]!.v;
  if (t >= k[len - 1]!.t) return k[len - 1]!.v;
  let i = 1;
  while (i < len && k[i]!.t <= t) i++;
  const a = k[i - 1]!, b = k[i]!;
  const span = b.t - a.t;
  if (span <= 0) return b.v;
  return a.v + (b.v - a.v) * ease(a.e ?? "inOut", (t - a.t) / span);
}

export const isKeyed = (n: unknown): n is Key[] => Array.isArray(n) && n.length > 0 && typeof n[0] === "object";
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, x: number): number => a + (b - a) * x;
/** 区間 [a,b] での進み具合 0〜1 */
export const prog = (t: number, a: number, dur: number): number => (dur <= 0 ? (t >= a ? 1 : 0) : clamp((t - a) / dur));
