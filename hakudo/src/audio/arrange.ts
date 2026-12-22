import type { AudioSpec } from "../engine/types";
import { fft } from "./analyze";

/** 曲のどこを、動画のいつ鳴らすか。at は動画の時刻、head は拍の格子での曲の時刻、from は実際に読み始める曲の時刻（継ぎ目で拍がずれないよう少しだけ直す） */
export interface Part { at: number; head: number; from: number; len: number }
interface Song { ch: Float32Array[]; sr: number }
interface Look { heads: number[]; bar: number; hit: number; end: number; d: (a: number, b: number) => number; ax: Float32Array; ar: number }

const SL = 8, CH = 12, BD = 10, DIM = CH + BD;
const looks = new WeakMap<Float32Array, Map<string, Look | null>>();

/** 小節ごとの和音と音色を調べて、どの小節どうしが似ているかを比べられるようにする */
function look(p: Song, bpm: number, off: number, beat0: number, beats?: number[]): Look | null {
  const bar = 240 / bpm, dur = p.ch[0]!.length / p.sr, heads: number[] = [];
  if (beats?.length) { let i = beats.findIndex((b) => b >= off - 0.03); for (; i >= 0 && i < beats.length; i += 4) heads.push(beats[i]!); } else for (let t = off + (beat0 % (bar / 4)); t < dur - 0.05; t += bar) heads.push(t);
  const dec = Math.max(1, Math.round(p.sr / 11025)), ar = p.sr / dec, l = p.ch[0]!, r = p.ch[1] ?? l, x = new Float32Array(Math.floor(l.length / dec));
  for (let i = 0; i < x.length; i++) { let s = 0; for (let k = 0; k < dec; k++) s += l[i * dec + k]! + r[i * dec + k]!; x[i] = s / (2 * dec); }
  // 音量の流れ（0.05秒ごと）から、最後の一打と、響きが消える所を探す
  const W = Math.round(ar * 0.05), E = new Float32Array(Math.floor(x.length / W)); let mx = 1e-6;
  for (let i = 0; i < E.length; i++) { let s = 0; for (let k = 0; k < W; k++) s += x[i * W + k]! ** 2; E[i] = Math.sqrt(s / W); }
  const srt = [...E].sort((a, b) => a - b); mx = srt[Math.floor(srt.length * 0.8)] || 1e-6;
  let e = E.length - 1; while (e > 0 && E[e]! < mx * 0.02) e--; let h = e; while (h > 0 && E[h]! < mx * 0.5) h--;
  const end = (e + 1) * 0.05, last = h * 0.05; let hi = 0; for (let i = 0; i < heads.length; i++) if (heads[i]! <= last + 0.06) hi = i;
  if (hi < 4) return null;
  const N = 2048, re = new Float32Array(N), im = new Float32Array(N), F = new Float32Array(heads.length * SL * DIM), G = new Float32Array(heads.length);
  heads.forEach((t0, bi) => {
    for (let s = 0; s < SL; s++) {
      const c = Math.round((t0 + ((s + 0.5) / SL) * bar) * ar) - N / 2, o = (bi * SL + s) * DIM;
      for (let i = 0; i < N; i++) { re[i] = (x[c + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; } fft(re, im);
      for (let k = 8; k < N / 2; k++) { const f = (k * ar) / N, m = re[k]! ** 2 + im[k]! ** 2; if (f > 100 && f < 2200) F[o + (((Math.round(12 * Math.log2(f / 440)) % 12) + 12) % 12)]! += Math.sqrt(m); F[o + CH + Math.min(BD - 1, Math.floor((Math.log2(f / 40) / 7.1) * BD))]! += m; }
      let q = 0; for (let k = 0; k < CH; k++) q += F[o + k]! ** 2; q = Math.sqrt(q) || 1; for (let k = 0; k < CH; k++) F[o + k]! /= q; for (let k = 0; k < BD; k++) { const v = Math.log10(1e-3 + F[o + CH + k]!); F[o + CH + k] = v; G[bi]! += v / (BD * SL); }
    }
  });
  const d = (a: number, b: number): number => { if (a < 0 || b < 0 || a >= heads.length || b >= heads.length) return 1; let s = 0; for (let k = 0; k < SL; k++) { const u = (a * SL + k) * DIM, v = (b * SL + k) * DIM; let dot = 0, df = 0; for (let j = 0; j < CH; j++) dot += F[u + j]! * F[v + j]!; for (let j = CH; j < DIM; j++) df += Math.abs(F[u + j]! - F[v + j]!); s += 1 - dot + (0.35 * df) / BD; } return s / SL; };
  return { heads, bar, hit: hi, end, d, ax: x, ar };
}
/** 継ぎ目の前後で打点が重なるように、±20ミリ秒の中で合わせる */
function nudge(L: Look, a: number, b: number): number {
  const { ax: x, ar } = L, st = Math.round(ar * 0.002), n = Math.round(0.45 / 0.002), env = (t: number) => { const o = new Float32Array(n + 24), s = Math.round((t - 0.1) * ar) - 12 * st; for (let i = 0; i < o.length; i++) { let m = 0; for (let k = 0; k < st; k++) m += Math.abs(x[s + i * st + k] ?? 0); o[i] = m; } for (let i = o.length - 1; i > 0; i--) o[i] = Math.max(0, o[i]! - o[i - 1]!); return o; };
  const A = env(a), B = env(b); let best = -1, at = 0, zero = 0; for (let g = -10; g <= 10; g++) { let s = 0; for (let i = 12; i < n + 12; i++) s += A[i]! * B[i + g]!; if (!g) zero = s; if (s > best) { best = s; at = g; } }
  return Math.abs(at) === 10 || best < zero * 1.1 ? 0 : at * 0.002; // はっきり良くなる時だけ動かす
}
/** 似た小節どうしをつないで、曲を動画の長さに伸ばす・縮める。曲の最後の一打が、動画の終わりの少し前に来るようにする */
export function arrange(p: Song, a: Pick<AudioSpec, "bpm" | "beat0" | "beats" | "bgm">, total: number): Part[] {
  const b = a.bgm!, off = b.offset ?? 0, dur = p.ch[0]!.length / p.sr, one: Part[] = [{ at: 0, head: off, from: off, len: Math.max(0, dur - off) }];
  if (!b.fit || total < 4) return one;
  const key = [a.bpm, off, a.beat0 ?? 0, a.beats?.length, a.beats?.[0]].join(); let m = looks.get(p.ch[0]!); if (!m) { m = new Map(); looks.set(p.ch[0]!, m); } if (!m.has(key)) { if (m.size > 6) m.clear(); m.set(key, look(p, a.bpm || 120, off, a.beat0 ?? 0, a.beats)); }
  const L = m.get(key), over = () => { const o = [...one], s = one[0]!.len; if (s > 1) for (let t = s; t < total - 0.05; t += s) o.push({ at: t, head: off, from: off, len: s }); return o; };
  if (!L) return over();
  const { heads: H, bar, hit } = L, lead = H[0]! - off; let k = Math.floor((total - 0.9 - (H[hit]! - off)) / bar); if (L.end - off + k * bar < total - 0.35) k++;
  if (k === 0) return one; const n = hit + 1, S = n + k; if (S < 3) return dur - off >= total ? one : over();
  // 何番目に どの小節を鳴らすか を、継ぎ目がいちばん目立たない道で決める
  const C = new Float32Array(S * n).fill(1e9), from = new Int16Array(S * n).fill(-1), J = new Float32Array(n * n);
  for (let c = 0; c < n; c++) for (let q = 0; q < n; q++) { const g = q - (c + 1), w = Math.abs(g); J[c * n + q] = g === 0 ? 0 : L.d(c + 1, q) * 1.4 + L.d(c, q - 1) + 0.3 + (w < 4 ? 0.3 : 0) + (w % 4 === 0 ? 0 : w % 2 === 0 ? 0.12 : 0.35) + (c < 1 ? 0.4 : 0); }
  C[0] = 0;
  for (let s = 1; s < S; s++) for (let q = 1; q < n; q++) for (let c = 0; c < n; c++) { const v = C[(s - 1) * n + c]! + J[c * n + q]!; if (v < C[s * n + q]!) { C[s * n + q] = v; from[s * n + q] = c; } }
  if (C[S * n - 1]! > 1e8) return dur - off >= total ? one : over();
  const seq: number[] = []; for (let s = S - 1, q = n - 1; s >= 0; s--) { seq.unshift(q); q = from[s * n + q]!; }
  const out: Part[] = [{ at: 0, head: off, from: off, len: 0 }]; let t = lead;
  for (let s = 1; s < S; s++) { t += H[seq[s - 1]! + 1]! - H[seq[s - 1]!]!; if (seq[s] !== seq[s - 1]! + 1) { const u = out[out.length - 1]!; u.len = t - u.at; out.push({ at: t, head: H[seq[s]!]!, from: Math.max(0, H[seq[s]!]! + nudge(L, H[seq[s - 1]! + 1]!, H[seq[s]!]!)), len: 0 }); } }
  const z = out[out.length - 1]!; z.len = Math.max(0, dur - z.from); return out;
}
/** 動画の時刻に鳴っている曲の時刻。鳴っていなければ -1 */
export function songAt(ps: Part[], t: number): number { for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]!; if (t >= p.at || i === 0) return t - p.at < p.len ? p.from + t - p.at : -1; } return -1; }
