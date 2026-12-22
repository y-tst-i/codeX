/** 曲の解析。拍・小節の頭・音の大きさ・周波数ごとの強さを求める。Web でも Node でも同じ結果になる */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]!; re[i] = re[j]!; re[j] = a; const b = im[i]!; im[i] = im[j]!; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half, xr = re[b]! * cr - im[b]! * ci, xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr; im[b] = im[a]! - xi; re[a] = re[a]! + xr; im[a] = im[a]! + xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));

export interface Analysis {
  bpm: number;
  /** 拍の時刻（曲の時間・秒） */
  beats: number[];
  /** beats のうち小節の頭になる番号のずれ（0〜3） */
  bar: number;
  /** 拍がどれだけはっきりしているか 0〜1 */
  conf: number;
  /** 0.05秒ごとの音の大きさ 0〜1 */
  level: Float32Array;
  /** 盛り上がりが切り替わる時刻 */
  sections: number[];
}
export function mono(chs: Float32Array[]): Float32Array {
  if (chs.length === 1) return chs[0]!;
  const a = chs[0]!, b = chs[1]!, o = new Float32Array(a.length);
  for (let i = 0; i < o.length; i++) o[i] = (a[i]! + b[i]!) * 0.5;
  return o;
}

export function analyze(chs: Float32Array[], sr: number, hint?: number): Analysis {
  const src = mono(chs), dec = Math.max(1, Math.round(sr / 22050)), r = sr / dec;
  const x = new Float32Array(Math.floor(src.length / dec));
  for (let i = 0; i < x.length; i++) { let s = 0; for (let k = 0; k < dec; k++) s += src[i * dec + k]!; x[i] = s / dec; }
  const N = 1024, hop = 220, win = hann(N), F = Math.max(1, Math.floor((x.length - N) / hop) + 1), fps = r / hop;
  // 帯域ごとの「音が立ち上がった量」
  const bands = 24, edge = Array.from({ length: bands + 1 }, (_, i) => Math.max(1, Math.round((30 * (9000 / 30) ** (i / bands) * N) / r)));
  for (let i = 1; i <= bands; i++) if (edge[i]! <= edge[i - 1]!) edge[i] = edge[i - 1]! + 1;
  const on = new Float32Array(F), low = new Float32Array(F), lev = new Float32Array(F);
  let prev = new Float32Array(bands);
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let f = 0; f < F; f++) {
    let e = 0;
    for (let i = 0; i < N; i++) { const v = x[f * hop + i] ?? 0; re[i] = v * win[i]!; im[i] = 0; e += v * v; }
    lev[f] = Math.sqrt(e / N);
    fft(re, im);
    const cur = new Float32Array(bands);
    for (let b = 0; b < bands; b++) {
      let s = 0; for (let k = edge[b]!; k < edge[b + 1]! && k < N / 2; k++) s += re[k]! * re[k]! + im[k]! * im[k]!;
      cur[b] = Math.log1p(80 * Math.sqrt(s / (edge[b + 1]! - edge[b]!)));
      const d = Math.max(0, cur[b]! - prev[b]!);
      if (f) { on[f]! += d; if (b < 7) low[f]! += d; }
    }
    prev = cur;
  }
  // 平均を引いて、山だけ残す
  const W = Math.round(fps * 0.5), o = new Float32Array(F);
  let sum = 0;
  for (let f = 0; f < F + W; f++) { sum += on[f] ?? 0; if (f >= 2 * W) sum -= on[f - 2 * W]!; const c = f - W; if (c >= 0 && c < F) o[c] = Math.max(0, on[c]! - (sum / Math.min(2 * W, f + 1)) * 1.05); }
  let sd = 0; for (const v of o) sd += v * v; sd = Math.sqrt(sd / F) || 1; for (let f = 0; f < F; f++) o[f]! /= sd;
  // テンポ：ずらして重ねた時にいちばん揃う間隔
  const ac = (lag: number) => { let s = 0; const a = Math.floor(lag), k = lag - a; for (let f = 0; f + a + 1 < F; f++) s += o[f]! * (o[f + a]! * (1 - k) + o[f + a + 1]! * k); return s / F; };
  let bpm = 120, best = -1;
  const score = (b: number) => { const L = (60 / b) * fps; return ac(L) + 0.55 * ac(L * 2) + 0.35 * ac(L * 4) + 0.2 * ac(L / 2); };
  const lo = hint ? hint * 0.94 : 60, hi = hint ? hint * 1.06 : 190;
  for (let b = lo; b <= hi; b += 0.25) { const pr = hint ? Math.exp(-0.5 * (Math.log2(b / hint) / 0.03) ** 2) : Math.exp(-0.5 * (Math.log2(b / 118) / 0.85) ** 2); const s = score(b) * pr; if (s > best) { best = s; bpm = b; } }
  // 拍をつなぐ道を1本選ぶ（動的計画法）
  const P = (60 / bpm) * fps, C = new Float32Array(F), back = new Int32Array(F).fill(-1);
  for (let f = 0; f < F; f++) {
    let m = -Infinity, mi = -1;
    for (let q = Math.round(P * 0.7); q <= Math.round(P * 1.35); q++) { const j = f - q; if (j < 0) break; const s = C[j]! - 60 * Math.log(q / P) ** 2; if (s > m) { m = s; mi = j; } }
    const local = o[f]! + 0.5 * Math.max(o[f - 1] ?? 0, o[f + 1] ?? 0);
    if (mi >= 0 && m > 0) { C[f] = local + m; back[f] = mi; } else C[f] = local;
  }
  let end = F - 1, mv = -1; for (let f = Math.max(0, F - Math.round(P * 1.2)); f < F; f++) if (C[f]! > mv) { mv = C[f]!; end = f; }
  const idx: number[] = []; for (let f = end; f >= 0; f = back[f]!) idx.unshift(f);
  // 窓の中心までの遅れを補正
  const lat = (N * 0.36) / r;
  let beats = idx.map((f) => (f * hop) / r + lat);
  // 最小二乗でテンポを詰める（一定テンポの曲なら格子に揃える）
  if (beats.length > 8) {
    const n = beats.length, k = Array.from({ length: n }, (_, i) => Math.round((beats[i]! - beats[0]!) / (60 / bpm)));
    const mk = k.reduce((a, b) => a + b, 0) / n, mt = beats.reduce((a, b) => a + b, 0) / n;
    let A = 0, B = 0; for (let i = 0; i < n; i++) { A += (k[i]! - mk) * (beats[i]! - mt); B += (k[i]! - mk) ** 2; }
    const per = A / B, t0 = mt - per * mk, err = Math.sqrt(beats.reduce((s, b, i) => s + (b - (t0 + per * k[i]!)) ** 2, 0) / n);
    if (err < 0.045) {
      const len = src.length / sr; let first = t0 - Math.floor(t0 / per) * per; if (per - first < 0.05) first -= per;
      beats = []; for (let i = 0; first + i * per < len; i++) beats.push(Math.max(0, first + i * per));
      bpm = 60 / per;
    }
  }
  const tot = Array.from({ length: 4 }, () => 0);
  beats.forEach((b, i) => { const f = Math.round(((b - lat) * r) / hop); for (let d = -2; d <= 2; d++) tot[i % 4]! += (low[f + d] ?? 0) + 0.4 * (o[f + d] ?? 0); });
  // 曲の切り替わりは小節の頭に来やすく、作った曲はたいてい頭の拍から始まる。その2つも手がかりにする
  const jump = [0, 0, 0, 0];
  for (let i = 4; i + 4 < beats.length; i++) { const e = (a: number, b: number) => { let s = 0, n = 0; for (let f = Math.round((a * r) / hop); f < (b * r) / hop && f < F; f++) { s += lev[f]!; n++; } return n ? s / n : 0; }; const p = e(beats[i - 4]!, beats[i]!), q = e(beats[i]!, beats[i + 4]!); jump[i % 4]! += Math.abs(q - p) ** 2; }
  const nT = Math.max(...tot) || 1, nJ = Math.max(...jump) || 1;
  const sc = tot.map((v, i) => v / nT + 0.45 * (jump[i]! / nJ) + (i === 0 && (beats[0] ?? 9) < 0.12 ? 0.3 : 0));
  const bar = sc.indexOf(Math.max(...sc));
  const step = Math.max(1, Math.round(0.05 * fps)), level = new Float32Array(Math.ceil((src.length / sr) * 20) + 1);
  let mx = 1e-6; for (let i = 0; i < level.length; i++) { let s = 0; for (let k = 0; k < step; k++) s = Math.max(s, lev[Math.round(i * 0.05 * fps) + k] ?? 0); level[i] = s; mx = Math.max(mx, s); }
  for (let i = 0; i < level.length; i++) level[i]! /= mx;
  const conf = Math.max(0, Math.min(1, (score(bpm) / (ac(0.0001) || 1)) * 1.4));
  return { bpm, beats, bar, conf, level, sections: sections(level, beats, bar) };
}
/** 小節ごとの音量の変わり目 */
function sections(level: Float32Array, beats: number[], bar: number): number[] {
  const heads = beats.filter((_, i) => i % 4 === bar), avg = (a: number, b: number) => { let s = 0, n = 0; for (let i = Math.round(a * 20); i < b * 20 && i < level.length; i++) { s += level[i]!; n++; } return n ? s / n : 0; };
  const out: number[] = [];
  for (let i = 1; i < heads.length - 1; i++) { const a = avg(heads[Math.max(0, i - 2)]!, heads[i]!), b = avg(heads[i]!, heads[Math.min(heads.length - 1, i + 2)]!); if (Math.abs(b - a) > 0.13 && (!out.length || heads[i]! - out[out.length - 1]! > 3)) out.push(heads[i]!); }
  return out;
}

/** t 秒の周波数ごとの強さ（0〜1、低い音から順） */
export function spectrumAt(x: Float32Array, sr: number, t: number, n: number): Float32Array {
  const N = 4096, re = new Float32Array(N), im = new Float32Array(N), s0 = Math.round(t * sr) - N / 2, out = new Float32Array(n);
  for (let i = 0; i < N; i++) re[i] = (x[s0 + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  fft(re, im);
  for (let b = 0; b < n; b++) {
    const f0 = 45 * (11000 / 45) ** (b / n), f1 = 45 * (11000 / 45) ** ((b + 1) / n), a = Math.max(1, Math.floor((f0 * N) / sr)), z = Math.max(a + 1, Math.ceil((f1 * N) / sr));
    let m = 0; for (let k = a; k < z; k++) m = Math.max(m, Math.hypot(re[k]!, im[k]!));
    const db = 20 * Math.log10((m * 2) / (N * 0.5) + 1e-9) + (b / n) * 16;
    out[b] = Math.max(0, Math.min(1, (db + 58) / 52)) ** 1.6;
  }
  for (let b = 1; b < n - 1; b++) out[b] = out[b]! * 0.7 + (out[b - 1]! + out[b + 1]!) * 0.15;
  return out;
}
