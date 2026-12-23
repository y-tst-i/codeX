import type { Analysis } from "./analyze";
/** 何曲かある時に、動画に一番合う1曲を数字で選ぶ。良し悪しの好みは分からないので、使えない曲をはじくのが役目 */
export interface Take { name: string; len: number; an: Analysis; clip: number }
export interface Mark { score: number; why: string[] }
export const clipped = (ch: Float32Array[]): number => { let n = 0, k = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { k++; if (Math.abs(c[i]!) >= 0.999) n++; } return k ? n / k : 0; };
export function mark(t: Take, want: { bpm: number; dur: number }): Mark {
  const why: string[] = [], L = t.an.level, S = 1 / 0.05, a = Math.round(1.5 * S), z = Math.min(L.length, Math.round((Math.min(want.dur, t.len) - 3) * S)); let score = 100, run = 0, gap = 0;
  // 半分・倍に数えた時は、同じテンポとみなす
  const off = Math.min(...[0.5, 1, 2].map((k) => Math.abs((t.an.bpm * k) / want.bpm - 1))); if (off > 0.03) { score -= Math.min(30, off * 120); if (off > 0.12) why.push(`テンポが頼んだ物と違う（1分に${t.an.bpm.toFixed(0)}拍）`); }
  if (t.an.conf < 0.25) { score -= 25; why.push("拍がはっきりしない"); } else score += Math.min(1, t.an.conf) * 10;
  if (t.len < want.dur - 0.5) { score -= Math.min(40, (want.dur - t.len) * 4); why.push(`動画より${(want.dur - t.len).toFixed(1)}秒短い`); }
  for (let i = a; i < z; i++) { run = L[i]! < 0.04 ? run + 1 : 0; gap = Math.max(gap, run / S); } if (gap > 0.6) { score -= Math.min(40, gap * 15); why.push(`途中で${gap.toFixed(1)}秒、音が消える`); }
  if (t.clip > 0.001) { score -= Math.min(20, t.clip * 2000); why.push("音が割れている所がある"); }
  return { score: Math.round(score), why };
}
