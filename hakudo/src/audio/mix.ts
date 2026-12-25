import type { AudioSpec } from "../engine/types";
import { arrange } from "./arrange";
import { db, limit, loudness, truePeak } from "./dsp";

export const SR = 48000;
export interface Pcm { ch: Float32Array[]; sr: number }
export interface MixSource { pcm(id: string): Pcm | undefined; sfx(id: string): (Pcm & { sync: number }) | undefined }
export interface Mixed { ch: [Float32Array, Float32Array]; lufs: number; peak: number }

/** 曲ごとの元の大きさの違いをならすための倍率。同じ音は一度だけ測る */
const lv = new WeakMap<Float32Array, number>();
function trimTo(p: Pcm, target: number): number {
  let l = lv.get(p.ch[0]!);
  if (l === undefined) { l = loudness(p.ch, p.sr); lv.set(p.ch[0]!, l); }
  return Number.isFinite(l) ? db(Math.max(-24, Math.min(24, target - l))) : 1;
}
/** 途中の値を滑らかに読む */
const at = (c: Float32Array, x: number): number => { const i = Math.floor(x), f = x - i; if (f === 0) return c[i] ?? 0; const a = c[i - 1] ?? 0, b = c[i] ?? 0, d = c[i + 1] ?? 0, e = c[i + 2] ?? 0; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); };

/** 曲・声・効果音を1本にまとめる。声が入る所は曲を下げ、最後に音量を揃えて割れを防ぐ */
export function mixdown(a: AudioSpec, dur: number, S: MixSource, from = 0, cues: { t: number; sound: string; vol?: number; pan?: number; rate?: number }[] = a.sfx): Mixed {
  const n = Math.max(1, Math.round((dur - from) * SR)), L = new Float32Array(n), R = new Float32Array(n), O = Math.round(from * SR);
  const voice = new Float32Array(n);
  for (const v of a.voice) {
    const p = S.pcm(v.src); if (!p) continue;
    const g = trimTo(p, -16) * (v.vol ?? 1) * (a.voiceVol ?? 1), s = Math.round(v.t * SR) - O, k = p.sr / SR, f0 = (v.from ?? 0) * p.sr, len = Math.min(p.ch[0]!.length / k - f0 / k, v.dur !== undefined ? v.dur * SR : Infinity), l = p.ch[0]!, r = p.ch[1] ?? l;
    for (let i = Math.max(0, -s); i < len && s + i < n; i++) { const e = Math.min(1, i / 96, (len - i) / 480) * g, x = f0 + i * k, A = at(l, x) * e, B = at(r, x) * e; L[s + i]! += A; R[s + i]! += B; voice[s + i]! += (A + B) * 0.5; }
  }
  // 声の大きさをなぞって、曲を下げる量を作る
  let duck: Float32Array | null = null;
  if (a.voice.length) {
    duck = new Float32Array(n).fill(1);
    const D = 1 - Math.min(0.95, a.duck ?? 0.62), look = Math.round(SR * 0.09), W = 480;
    let g = 1, hold = 0;
    const up = 1 - Math.exp(-W / (SR * 0.38)), dn = 1 - Math.exp(-W / (SR * 0.055)), gs: number[] = [];
    for (let b = 0; b * W < n + look; b++) { let e = 0; for (let i = b * W; i < (b + 1) * W; i++) { const v = voice[i] ?? 0; e += v * v; } if (Math.sqrt(e / W) > 0.018) hold = 26; else hold--; const to = hold > 0 ? D : 1; g += (to - g) * (to < g ? dn : up); gs.push(g); }
    for (let i = 0; i < n; i++) { const q = (i + look) / W, j = Math.floor(q), f = q - j; duck[i] = (gs[j] ?? g) * (1 - f) + (gs[j + 1] ?? g) * f; }
  }
  // 見せ場の前後で曲を下げる。ふちは耳障りにならないよう滑らかに
  let dip: Float32Array | null = null; const gaps = (a.dips ?? []).filter((q) => q.gap);
  const dive = (q: { t: number; dur: number; to: number }, T: number, inn: number, out: number): number => { const x = T - q.t; if (x < -inn || x > q.dur + out) return 1; const k = x < 0 ? 1 + x / inn : x <= q.dur ? 1 : 1 - (x - q.dur) / out; return 1 - (1 - q.to) * k * k * (3 - 2 * k); };
  if (a.dips?.length) { dip = new Float32Array(n); for (let i = 0; i < n; i++) { const T = from + i / SR; let g = 1; for (const q of a.dips) g = Math.min(g, q.gap ? dive(q, T, q.fade ?? 0.05, 0.004) : dive(q, T, q.soft ? 0.08 : 0.004, 0.5)); dip[i] = g; } }
  const b = a.bgm, bp = b && S.pcm(b.src);
  if (b && bp) {
    const g = trimTo(bp, -16) * (b.vol ?? 1), k = bp.sr / SR, len = bp.ch[0]!.length, l = bp.ch[0]!, r = bp.ch[1] ?? l, fi = (b.fadeIn ?? 0) * SR, fo = Math.max(1, (b.fadeOut ?? 1.2) * SR), fin = Math.min(dur, b.end ?? dur), tot = fin * SR, ps = arrange(bp, a, fin), X = 0.035 * SR, Z = 0.002 * SR;
    // 継ぎ目は小節の頭の直前で入れ替える（頭の打音は、次の部分の物をそのまま鳴らす）
    ps.forEach((q, j) => { const t0 = q.at * SR, t1 = (q.at + q.len) * SR, A = j ? t0 - X - Z : t0, B = j < ps.length - 1 ? t1 - Z : t1; for (let i = Math.max(0, Math.ceil(A) - O); i < n && i + O < B; i++) {
      const T = i + O, x = q.from * bp.sr + (T - t0) * k; let e = g; if (x < 0) continue; if (x >= len - 1) break;
      if (j && T < t0 - Z) e *= Math.sin((((T - A) / X) * Math.PI) / 2); if (j < ps.length - 1 && T > B - X) e *= Math.sin((((B - T) / X) * Math.PI) / 2);
      if (fi && T < fi) e *= Math.sin(((T / fi) * Math.PI) / 2);
      if (tot - T < fo) { const q = Math.max(0, (tot - T) / fo); e *= q * q * (3 - 2 * q); }
      if (duck) e *= duck[i]!; if (dip) e *= dip[i]!;
      L[i]! += at(l, x) * e; R[i]! += at(r, x) * e;
    } });
  }
  for (const c of cues) {
    const p = S.sfx(c.sound); if (!p) continue;
    const rate = c.rate ?? 1, k = (p.sr / SR) * rate, s = Math.round((c.t - p.sync / rate) * SR) - O, g = (c.vol ?? 1) * (a.sfxVol ?? 1) * 0.72, pan = Math.max(-1, Math.min(1, c.pan ?? 0)), gl = g * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2, gr = g * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2, l = p.ch[0]!, r = p.ch[1] ?? l, len = l.length / k;
    for (let i = Math.max(0, -s); i < len && s + i < n; i++) { let e = s < 0 && i + s < 96 ? (i + s) / 96 : 1; for (const q of gaps) e *= dive(q, from + (s + i) / SR, q.fade ?? 0.05, 0.004); L[s + i]! += at(l, i * k) * gl * e; R[s + i]! += at(r, i * k) * gr * e; }
  }
  const ch: [Float32Array, Float32Array] = [L, R], target = a.lufs ?? -14, now = loudness(ch);
  if (Number.isFinite(now)) { const g = db(Math.max(-30, Math.min(20, target - now))); for (const c of ch) for (let i = 0; i < n; i++) c[i]! *= g; limit(ch); const af = loudness(ch); if (Number.isFinite(af) && target - af > 0.3) { const q = db(Math.min(4, target - af)); for (const c of ch) for (let i = 0; i < n; i++) c[i]! *= q; limit(ch); } }
  const last = Math.min(n, 480); for (const c of ch) for (let i = 0; i < last; i++) c[n - 1 - i]! *= i / last;
  return { ch, lufs: loudness(ch), peak: truePeak(ch) };
}

export function wavBlob(ch: Float32Array[], sr = SR): Blob {
  const n = ch[0]!.length, C = ch.length, b = new DataView(new ArrayBuffer(44 + n * C * 2)), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); b.setUint32(4, 36 + n * C * 2, true); w(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, C, true); b.setUint32(24, sr, true); b.setUint32(28, sr * C * 2, true); b.setUint16(32, C * 2, true); b.setUint16(34, 16, true); w(36, "data"); b.setUint32(40, n * C * 2, true);
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) { b.setInt16(o, Math.max(-1, Math.min(1, ch[c]![i]!)) * 32767, true); o += 2; }
  return new Blob([b.buffer as ArrayBuffer], { type: "audio/wav" });
}
