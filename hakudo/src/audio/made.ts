import { fft } from "./analyze";
import { limit, truePeak } from "./dsp";
import { clipped } from "./pick";
import type { Voice } from "./sfx-fit";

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

/** 長めに作ってもらった音から、いい所を want 秒だけ切り出す。1か所で足りなければ、強い出だしに、同じ音の細かく鳴る所をつなぐ。at は使った所（秒） */
export function cut(src: Float32Array[], sr: number, want: number, hold: number): { ch: Float32Array[]; at: [number, number][] } | null {
  const L = level(src, sr), n = L.length, top = Math.max(...L), W = Math.min(n, Math.round(want / F)), w = Math.round(sr * F), N = src[0]!.length; if (top < 1e-4) return null;
  const most = (a: number, z: number): number => { let m = 0; for (let i = Math.max(0, a); i < Math.min(n, z); i++) m = Math.max(m, L[i]!); return m; }, busy = (a: number, z: number, t: number): number => { let s = 0; for (let i = a; i < Math.min(n, z); i++) s += Math.max(0, 1 + dB(L[i]! / t) / 30); return s / W; };
  const long = (a: number): number => { const z = Math.min(n, a + W), t = most(a, z) * 0.1; let x = a, y = z - 1; while (x < z && L[x]! < t) x++; while (y > x && L[y]! < t) y--; return (y - x + 1) * F; };
  // 急に大きくなる所が、音の出だしの候補。いちばん大きい所の半分より小さい物は使わない
  const go: number[] = []; for (let i = 0; i < n; i++) if (L[i]! >= top * 0.25 && most(i, i + 6) >= top * 0.5 && L[i]! >= 3 * Math.max(most(i - 6, i - 1), top * 0.001) && !(go.length && i - go.at(-1)! < 6)) go.push(i); if (!go.length) go.push(Math.max(0, L.findIndex((v) => v >= top * 0.05)));
  const score = (k: number): number => busy(k, k + W, top) + 0.5 * (1 + dB(most(k, k + 6) / top) / 6), best = (K: number[]): number => K.reduce((a, b) => (score(b) > score(a) * 1.05 ? b : a)), ok = go.filter((k) => long(k) >= hold);
  const take = (A: [number, number][], fade: number): { ch: Float32Array[]; at: [number, number][] } => {
    const x = Math.round(sr * 0.012), P = A.map(([a, z]) => [Math.max(0, a * w), Math.min(N, z * w)] as const), len = P.reduce((s, [a, z]) => s + z - a, 0) - x * (P.length - 1);
    return { at: P.map(([a, z]) => [a / sr, z / sr]), ch: src.map((c) => { const o = new Float32Array(len); let p = 0; P.forEach(([a, z], j) => { for (let i = a; i < z; i++) { const u = i - a, v = z - 1 - i; o[p + u]! += c[i]! * (j && u < x ? Math.sin((Math.PI / 2) * (u / x)) : 1) * (j < P.length - 1 && v < x ? Math.sin((Math.PI / 2) * (v / x)) : 1); } p += z - a - x; }); const f = Math.round(len * fade); for (let i = 0; i < f; i++) o[len - 1 - i]! *= Math.sin((Math.PI / 2) * (i / f)) ** 2; return o; }) };
  };
  const k = best(ok.length ? ok : go), a = Math.max(0, k - 2); if (ok.length || hold < 0.2) return take([[a, a + W]], most(a + Math.round(W * 0.8), a + W) > top * 0.02 ? 0.35 : 0.1);
  // 強い出だしが消える所まで
  let z = k + 2; while (z < Math.min(n, k + W) && most(z, z + 6) >= top * 0.056) z++; z += 2; const R = W - (z - a), t2 = Math.max(most(0, a - 6), most(z + 6, n)); if (R < 8 || t2 < top * 0.1) return take([[a, a + W]], 0.1);
  let at = -1, sum = 0; for (let i = 0; i + 8 < n; i++) { if (i + R > a - 6 && i < z + 6) continue; const b = busy(i, i + R, t2); if (b > sum * 1.02) { sum = b; at = i; } } if (at < 0) return take([[a, a + W]], 0.1);
  while (at < n - 8 && L[at]! < t2 * 0.06) at++; return take([[a, z], [at, Math.min(n, at + R)]], 0.15);
}

export interface Tidy { /** 長い音から切り出した時の、使った所（秒） */ from?: [number, number][]; ch: Float32Array[]; sr: number; dur: number; /** 当たる瞬間（秒）。ここが、画面の動きに合う */ sync: number; /** 切った長さ（秒） */ head: number; tail: number; /** 鳴らす時の大きさ。ファイルに入りきらない分を、ここで足す */ vol: number; /** はっきり鳴り続ける長さ（秒） */ live: number; notes: string[]; /** 合格にできない点 */ faults: string[] }
/** 1つの音を整えて、測れる条件を調べる。want は頼んだ長さ（秒）、only は使う所、hold ははっきり鳴り続けてほしい長さ（秒） */
export function tidy(src: Float32Array[], sr: number, want = 0.8, only?: Hit, hold = 0.03): Tidy | null {
  const all = hits(src, sr), notes: string[] = [], faults: string[] = []; if (!all.length) return null;
  if (!only) { // 長めに届いた物は、いい所を切り出してから整える
    const V = level(src, sr), t = Math.max(...V), first = all.find((x) => x.top > t * 0.3)!, on = [...V].filter((v) => v >= t * 0.01), peak = dB(Math.max(...src.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)))), mean = dB(Math.sqrt(on.reduce((s, v) => s + v * v, 0) / on.length)); let span = 0; { let x = -1, y = -1; for (let i = Math.floor(first.from / F); i < Math.min(V.length, Math.ceil(first.to / F)); i++) if (V[i]! >= first.top * 0.1) { if (x < 0) x = i; y = i; } span = (y - x + 1) * F; }
    const low = mean < -42 || peak < -14 ? `小さめに届いた（いちばん大きい所が${peak.toFixed(0)}dBFS、鳴っている間の平均が${mean.toFixed(0)}dBFS）。こちらで上げて使った` : "", far = all.at(-1)!.to - all[0]!.from, c = far > Math.max(want * 1.5, want + 0.3) && (first.to - first.from > want * 1.5 || span < hold) ? cut(src, sr, want, hold) : null;
    if (c) { const r = tidy(c.ch, sr, want, { from: 0, to: c.ch[0]!.length / sr, top: t }, hold); if (r) { if (clipped(src) > 0.001 && !r.faults.some((x) => x.includes("割れ"))) r.faults.unshift("音が割れている"); if (low) r.notes.push(low); return { ...r, from: c.at }; } }
    if (low) notes.push(low);
  }
  let h = only; if (!h) { const top = Math.max(...all.map((x) => x.top)), loud = all.filter((x) => x.top > top * 0.3); h = loud[0]!; if (loud.length > 1) notes.push(`${loud.length}回鳴っていたので、最初の1回だけを使った`); }
  const N = src[0]!.length, sq = clipped(src); if (sq > 0.001) faults.push("音が割れている");
  // 鳴り始め。はっきり聞こえる最初の所から、つながって小さくなっていく所までさかのぼる。離れた所の小さな「プツ」は、頭の無音の一部とみなす
  const Q = level(src, sr), f0 = Math.floor(h.from / F), f1 = Math.min(Q.length, Math.ceil(h.to / F)), big = Math.max(...Q.slice(f0, f1)); let k0 = f0; while (k0 < f1 - 1 && Q[k0]! < big * 0.05) k0++; const loud0 = k0; while (k0 > f0 && Q[k0 - 1]! >= big * 0.01) k0--;
  let pk = 0; const a0 = Math.max(0, Math.round((k0 - 1) * F * sr)), z0 = Math.min(N, Math.round(h.to * sr)); for (const c of src) for (let i = a0; i < z0; i++) pk = Math.max(pk, Math.abs(c[i]!)); let a = a0; while (a < loud0 * F * sr && !src.some((c) => Math.abs(c[a]!) > pk / 60)) a++; a = Math.max(0, a - Math.round(0.002 * sr));
  const cap = Math.max(want * 2, want + 0.8), long = z0 - a > cap * sr, z = long ? a + Math.round(cap * sr) : Math.min(N, z0 + Math.round(0.04 * sr)), n = z - a; if (long) notes.push(`長かったので、${cap.toFixed(1)}秒で消えるようにした`);
  const ch = src.slice(0, 2).map((c) => { let m = 0; for (let i = a; i < z; i++) m += c[i]!; m /= n; const o = new Float32Array(n), fi = Math.min(Math.round(0.002 * sr), a), fo = Math.round(long ? n * 0.4 : Math.min(n * 0.2, 0.05 * sr)); for (let i = 0; i < n; i++) { const e = Math.min(1, fi ? i / fi : 1), q = Math.min(1, (n - 1 - i) / Math.max(1, fo)); o[i] = (c[i + a]! - m) * e * q * q * (3 - 2 * q); } return o; });
  // 大きさ。細かくはじける音は、とがった先を少しだけ丸めて上げる
  const gain = (g: number): void => { for (const c of ch) for (let i = 0; i < n; i++) c[i]! *= g; }, need = AIM + EAR0 - audible(ch, sr), room = dB(0.89) - dB(truePeak(ch)), up = Math.min(need, room + 3 + Math.max(0, Math.min(3, need - room - 3 - 6.9))); gain(10 ** (up / 20)); if (up > room) limit(ch, 0.89, sr);
  if (need - up > 11) notes.push("低い音か、とても短い音なので、スマホでは聞こえにくい");
  const L = level(ch, sr), top = Math.max(...L), half = L.findIndex((v) => v >= top * 0.5), sync = half * F <= 0.25 ? Math.min(half * F, n / sr) : 0; // 長く続く音は、いちばん大きい所が後ろにあっても、最初に強くなる所を合わせる
  // はっきり鳴り続ける長さ。いちばん大きい所から20dB以内の、最初から最後まで（細かく切れる音は、切れ目も入れて数える）
  const live = +((L.findLastIndex((v) => v >= top * 0.1) - L.findIndex((v) => v >= top * 0.1) + 1) * F).toFixed(3), sum = L.filter((v) => v >= top * 0.1).length * F;
  // 注ぐ音のように鳴り続ける物は、同じ大きさでも強く聞こえるので、少し下げる
  const vol = +Math.min(2, 0.9 * 10 ** ((need - up - Math.max(0, Math.min(3, 2 * Math.log2(sum / 0.8)))) / 20)).toFixed(2); if (n / sr < (hold < 0.2 ? Math.min(want * 0.4, 0.11) : want * 0.4)) /* 1回当たるだけの乾いた音は、短くて当たり前 */ faults.push(`全体で${(n / sr).toFixed(2)}秒しかない（頼んだのは約${want}秒）`); else if (live < (hold < 0.2 ? Math.min(hold, 0.03) : hold)) faults.push(`はっきり鳴るのが${live.toFixed(2)}秒だけで、短く切れて聞こえる（${hold}秒以上続いてほしい）`); else if (sum < hold * 0.25) faults.push(`途切れ途切れで、はっきり鳴る所が合わせて${sum.toFixed(2)}秒しかない`);
  const out = Q.filter((_, i) => i * F < h!.from - 0.02 || i * F > h!.to + 0.02); if (out.length > 20 && all.length === 1) { const s = [...out].sort((x, y) => x - y)[Math.floor(out.length / 2)]!; if (s > h.top * 0.02) faults.push("後ろで、別の音か雑音が鳴っている"); }
  return { ch, sr, dur: n / sr, sync: +sync.toFixed(3), head: a / sr, tail: Math.max(0, (N - z) / sr), vol, live, notes, faults };
}
/** 整えた音の、測れる姿（audio/sfx-fit.ts の doubts で、頼んだ物とくらべる） */
export function voice(ch: Float32Array[], sr: number): Voice {
  let N = 4096; while (N < ch[0]!.length) N <<= 1; const re = new Float32Array(N), im = new Float32Array(N), n = ch[0]!.length; for (const c of ch) for (let i = 0; i < n; i++) re[i]! += (c[i]! / ch.length) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); fft(re, im);
  const P = new Float64Array(N / 2), hz = sr / N; let all = 0, mid = 0, k = 0; for (let i = 1; i < N / 2; i++) { P[i] = re[i]! ** 2 + im[i]! ** 2; all += P[i]!; mid += P[i]! * i * hz; if (i * hz > 300 && P[i]! > (P[k] ?? 0)) k = i; }
  let band = 0; for (let i = Math.ceil(k * 0.97); i <= k * 1.03 && i < N / 2; i++) band += P[i]!; const L = level(ch, sr), top = Math.max(...L), p = L.indexOf(top); return { tone: all ? band / all : 0, hz: k * hz, mid: all ? mid / all : 0, ring: (L.findLastIndex((v) => v >= top * 0.1) - p + 1) * F };
}
