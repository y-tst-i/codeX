/** 放送・配信の基準（ITU-R BS.1770）で音量を測り、割れない範囲に収める */
interface Bq { b0: number; b1: number; b2: number; a1: number; a2: number }
function biquad(x: Float32Array, c: Bq): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i]!, o = c.b0 * v + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
/** K特性。係数は 48kHz 用（規格の表の値） */
const K1: Bq = { b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585 };
const K2: Bq = { b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621 };

/** 全体の音量（LUFS）。無音は -Infinity */
export function loudness(ch: Float32Array[], sr = 48000): number {
  const k = ch.slice(0, 2).map((c) => biquad(biquad(c, K1), K2)), W = Math.round(sr * 0.4), H = Math.round(sr * 0.1), n = ch[0]!.length;
  if (ch.length === 1) k.push(k[0]!);
  const P: number[] = [];
  const pre = k.map((c) => { const s = new Float64Array(n + 1); for (let i = 0; i < n; i++) s[i + 1] = s[i]! + c[i]! * c[i]!; return s; });
  if (n < W) { const p = pre.reduce((s, c) => s + c[n]! / Math.max(1, n), 0); return p > 0 ? -0.691 + 10 * Math.log10(p) : -Infinity; }
  for (let i = 0; i + W <= n; i += H) P.push(pre.reduce((s, c) => s + (c[i + W]! - c[i]!) / W, 0));
  const L = (p: number) => -0.691 + 10 * Math.log10(p), abs = P.filter((p) => p > 0 && L(p) > -70);
  if (!abs.length) return -Infinity;
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, th = L(avg(abs)) - 10, rel = abs.filter((p) => L(p) > th);
  return L(avg(rel.length ? rel : abs));
}

/** 標本の間の山も含めた最大値（4倍に補間して調べる） */
const TAPS = 12, PH = 4;
const FIR = (() => { const t: Float32Array[] = []; for (let p = 0; p < PH; p++) { const f = new Float32Array(TAPS); let s = 0; for (let i = 0; i < TAPS; i++) { const x = i - TAPS / 2 + 1 - p / PH, w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (TAPS / 2 + 0.5)); f[i] = (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w; s += f[i]!; } for (let i = 0; i < TAPS; i++) f[i]! /= s; t.push(f); } return t; })();
function peaks(ch: Float32Array[]): Float32Array {
  const n = ch[0]!.length, o = new Float32Array(n);
  for (const c of ch) for (let i = 0; i < n; i++) {
    let m = Math.abs(c[i]!);
    if (m > 0.35) for (let p = 1; p < PH; p++) { const f = FIR[p]!; let s = 0; for (let k = 0; k < TAPS; k++) s += (c[i + k - TAPS / 2 + 1] ?? 0) * f[k]!; m = Math.max(m, Math.abs(s)); }
    if (m > o[i]!) o[i] = m;
  }
  return o;
}
export const truePeak = (ch: Float32Array[]): number => { let m = 0; for (const v of peaks(ch)) if (v > m) m = v; return m; };

/** 先読みつきのリミッター。山が来る前から少しずつ下げるので、割れも急な音量変化も出ない */
export function limit(ch: Float32Array[], ceil = 0.891, sr = 48000): void {
  const pk = peaks(ch), n = pk.length, W = Math.round(sr * 0.004), need = new Float32Array(n);
  let any = false;
  for (let i = 0; i < n; i++) { const g = pk[i]! > ceil ? ceil / pk[i]! : 1; need[i] = g; if (g < 1) any = true; }
  if (!any) return;
  // 前後 W の最小値を取り、W で平均する（平均後も必ず必要な下げ幅以下になる）
  const dq = new Int32Array(n), mn = new Float32Array(n); let h = 0, t = 0;
  for (let i = 0; i < n + W; i++) { if (i < n) { while (t > h && need[dq[t - 1]!]! >= need[i]!) t--; dq[t++] = i; } const c = i - W; if (c >= 0) { while (dq[h]! < c - W) h++; mn[c] = need[dq[h]!]!; } }
  // 戻りはゆっくり
  const rel = Math.exp(-1 / (sr * 0.09)); let e = 1; for (let i = 0; i < n; i++) { e = mn[i]! < e ? mn[i]! : 1 - (1 - e) * rel; if (e > mn[i]!) e = mn[i]!; mn[i] = e; }
  let sum = 0; const L = 2 * W + 1; const at = (i: number) => mn[Math.max(0, Math.min(n - 1, i))]!;
  for (let i = -W; i <= W; i++) sum += at(i);
  for (let i = 0; i < n; i++) { const g = Math.min(sum / L, need[i]!); for (const c of ch) c[i]! *= g; sum += at(i + W + 1) - at(i - W); }
}
export const db = (x: number): number => 10 ** (x / 20);
