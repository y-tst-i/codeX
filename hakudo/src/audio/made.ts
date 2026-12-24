import { fft } from "./analyze";
import { limit, truePeak } from "./dsp";
import { clipped } from "./pick";

/* 外で作ってもらった効果音を、動画にそのまま置ける形に整える。前後の無音を切り、大きさを内蔵の音にそろえ、当たる瞬間を見つける */

/** 内蔵の音の、聞こえやすさの真ん中（dB）。scripts/sfx/ear.py と同じ測り方をした時の値 */
export const EAR0 = -16.07;
/** 整えた後の聞こえやすさ。この動画の主役の音なので、内蔵の音をそろえる目安（kit/sound.ts の even の 3）より少し前に出す */
const AIM = 6;
const dB = (x: number): number => 20 * Math.log10(Math.max(x, 1e-9)), F = 0.005;
export interface Hit { from: number; to: number; top: number }

/** 5ミリ秒ごとの大きさ */
function level(ch: Float32Array[], sr: number): Float32Array {
  const w = Math.max(1, Math.round(sr * F)), n = Math.ceil(ch[0]!.length / w), o = new Float32Array(n);
  for (let k = 0; k < n; k++) { let m = 0; for (const c of ch) { let e = 0; const z = Math.min(c.length, (k + 1) * w); for (let i = k * w; i < z; i++) e += c[i]! * c[i]!; m = Math.max(m, e / w); } o[k] = Math.sqrt(m); }
  return o;
}
/** 鳴っている所を、静かな切れ目（gap 秒）で分ける。時刻は秒 */
export function hits(ch: Float32Array[], sr: number, gap = 0.3): Hit[] {
  const L = level(ch, sr), top = Math.max(...L); if (top < 1e-4) return [];
  const floor = [...L].sort((a, b) => a - b)[Math.floor(L.length * 0.1)]!, th = Math.max(top * 0.005, Math.min(top * 0.25, floor * 3)), R: Hit[] = [];
  for (let i = 0; i < L.length; i++) { if (L[i]! < th) continue; const last = R.at(-1), t = i * F; if (last && t - last.to < gap) { last.to = t + F; last.top = Math.max(last.top, L[i]!); } else R.push({ from: t, to: t + F, top: L[i]! }); }
  return R.filter((r) => r.top > top * 0.06);
}
/** 耳での聞こえやすさ（dB）。大きいスピーカーと、低い音の出ないスマホの、真ん中 */
export function audible(ch: Float32Array[], sr: number): number {
  let N = 1; while (N < ch[0]!.length) N <<= 1; N = Math.max(N, 4096); const re = new Float32Array(N), im = new Float32Array(N); for (const c of ch) for (let i = 0; i < c.length; i++) re[i]! += c[i]! / ch.length; fft(re, im);
  const A = (f: number): number => (1.2589 * 12194 ** 2 * f ** 4) / ((f ** 2 + 20.6 ** 2) * Math.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2));
  const lev = (H: (f: number) => number): number => {
    const a = new Float32Array(N), b = new Float32Array(N); for (let k = 0; k < N; k++) { const g = H(Math.max(1, (Math.min(k, N - k) * sr) / N)); a[k] = re[k]! * g; b[k] = -im[k]! * g; } fft(a, b); // 共役を取って同じ変換にかけると、元に戻る
    const w = Math.round(sr * 0.05); let s = 0, m = 0; for (let i = 0; i < N + w; i++) { if (i < N) s += (a[i]! / N) ** 2; if (i >= w) s -= (a[i - w]! / N) ** 2; m = Math.max(m, s); } return 10 * Math.log10(m / w + 1e-12);
  };
  return (lev(A) + lev((f) => A(f) / Math.sqrt(1 + (400 / f) ** 6))) / 2;
}

export interface Tidy { ch: Float32Array[]; sr: number; dur: number; /** 当たる瞬間（秒）。ここが、画面の動きに合う */ sync: number; /** 切った長さ（秒） */ head: number; tail: number; /** 鳴らす時の大きさ。ファイルに入りきらない分を、ここで足す */ vol: number; /** はっきり鳴り続ける長さ（秒） */ live: number; notes: string[]; /** 合格にできない点 */ faults: string[] }
/** 1つの音を整えて、測れる条件を調べる。want は頼んだ長さ（秒）、only は使う所、hold ははっきり鳴り続けてほしい長さ（秒） */
export function tidy(src: Float32Array[], sr: number, want = 0.8, only?: Hit, hold = 0.03): Tidy | null {
  const all = hits(src, sr), notes: string[] = [], faults: string[] = []; if (!all.length) return null;
  let h = only; if (!h) { const top = Math.max(...all.map((x) => x.top)), loud = all.filter((x) => x.top > top * 0.3); h = loud[0]!; if (loud.length > 1) notes.push(`${loud.length}回鳴っていたので、最初の1回だけを使った`); }
  const N = src[0]!.length, sq = clipped(src); if (sq > 0.001) faults.push("音が割れている");
  // 鳴り始め。はっきり聞こえる最初の所から、つながって小さくなっていく所までさかのぼる。離れた所の小さな「プツ」は、頭の無音の一部とみなす
  const Q = level(src, sr), f0 = Math.floor(h.from / F), f1 = Math.min(Q.length, Math.ceil(h.to / F)), big = Math.max(...Q.slice(f0, f1)); let k0 = f0; while (k0 < f1 - 1 && Q[k0]! < big * 0.05) k0++; const loud0 = k0; while (k0 > f0 && Q[k0 - 1]! >= big * 0.01) k0--;
  let pk = 0; const a0 = Math.max(0, Math.round((k0 - 1) * F * sr)), z0 = Math.min(N, Math.round(h.to * sr)); for (const c of src) for (let i = a0; i < z0; i++) pk = Math.max(pk, Math.abs(c[i]!)); let a = a0; while (a < loud0 * F * sr && !src.some((c) => Math.abs(c[a]!) > pk / 60)) a++; a = Math.max(0, a - Math.round(0.002 * sr));
  const cap = Math.max(want * 2, want + 0.8), long = z0 - a > cap * sr, z = long ? a + Math.round(cap * sr) : Math.min(N, z0 + Math.round(0.04 * sr)), n = z - a; if (long) notes.push(`長かったので、${cap.toFixed(1)}秒で消えるようにした`);
  const ch = src.slice(0, 2).map((c) => { let m = 0; for (let i = a; i < z; i++) m += c[i]!; m /= n; const o = new Float32Array(n), fi = Math.min(Math.round(0.002 * sr), a), fo = Math.round(long ? n * 0.4 : Math.min(n * 0.2, 0.05 * sr)); for (let i = 0; i < n; i++) { const e = Math.min(1, fi ? i / fi : 1), q = Math.min(1, (n - 1 - i) / Math.max(1, fo)); o[i] = (c[i + a]! - m) * e * q * q * (3 - 2 * q); } return o; });
  // 大きさ。細かくはじける音は、とがった先を少しだけ丸めて上げる
  const gain = (g: number): void => { for (const c of ch) for (let i = 0; i < n; i++) c[i]! *= g; }, need = AIM + EAR0 - audible(ch, sr), room = dB(0.89) - dB(truePeak(ch)), up = Math.min(need, room + 3); gain(10 ** (up / 20)); if (up > room) limit(ch, 0.89, sr);
  const vol = +Math.min(2, 0.9 * 10 ** ((need - up) / 20)).toFixed(2); if (need - up > 11) notes.push("低い音か、とても短い音なので、スマホでは聞こえにくい");
  const L = level(ch, sr), top = Math.max(...L), at = L.indexOf(top), half = L.findIndex((v) => v >= top * 0.5), sync = at * F <= 0.25 ? Math.min(half * F, n / sr) : 0;
  // はっきり鳴り続ける長さ。いちばん大きい所から20dB以内の、最初から最後まで（細かく切れる音は、切れ目も入れて数える）
  const live = +((L.findLastIndex((v) => v >= top * 0.1) - L.findIndex((v) => v >= top * 0.1) + 1) * F).toFixed(3); if (n / sr < want * 0.4) faults.push(`全体で${(n / sr).toFixed(2)}秒しかない（頼んだのは約${want}秒）`); else if (live < hold) faults.push(`はっきり鳴るのが${live.toFixed(2)}秒だけで、短く切れて聞こえる（${hold}秒以上続いてほしい）`);
  const out = Q.filter((_, i) => i * F < h!.from - 0.02 || i * F > h!.to + 0.02); if (out.length > 20 && all.length === 1) { const s = [...out].sort((x, y) => x - y)[Math.floor(out.length / 2)]!; if (s > h.top * 0.02) faults.push("後ろで、別の音か雑音が鳴っている"); }
  return { ch, sr, dur: n / sr, sync: +sync.toFixed(3), head: a / sr, tail: Math.max(0, (N - z) / sr), vol, live, notes, faults };
}
