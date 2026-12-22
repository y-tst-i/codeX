import { describe, expect, it } from "vitest";
import { arrange, songAt } from "../../src/audio/arrange";
// 120拍・10小節の作り物の曲。2小節ごとに和音が変わり、10小節目の頭で終わって響きが消える
const SR = 22050, BAR = 2, x = new Float32Array(SR * 22), tone = [220, 262, 330, 294];
for (let i = 0; i < x.length; i++) { const t = i / SR, b = Math.floor(t / BAR), h = b >= 9 ? 0 : Math.floor(b / 2) % 2, since = b >= 9 ? t - 18 : t % 0.5; x[i] = 0.3 * Math.sin(2 * Math.PI * tone[h * 2]! * t) * (b >= 9 ? Math.exp(-since * 2.2) : 1) + 0.5 * Math.sin(2 * Math.PI * 60 * since) * Math.exp(-since * 18); }
const song = { ch: [x], sr: SR }, spec = { bpm: 120, beat0: 0, bgm: { src: "s", fit: true } };
describe("曲を動画の長さに合わせる", () => {
  for (const T of [12, 16, 26, 31, 44, 63]) it(`${T}秒`, () => {
    const p = arrange(song, spec, T), z = p[p.length - 1]!, hit = z.at + 18 - z.head;
    expect(p[0]!.at).toBe(0); for (let i = 1; i < p.length; i++) { expect(p[i]!.at).toBeCloseTo(p[i - 1]!.at + p[i - 1]!.len, 6); expect(p[i]!.at % BAR).toBeCloseTo(0, 6); expect(p[i]!.head % BAR).toBeCloseTo(0, 6); expect(Math.abs(p[i]!.from - p[i]!.head)).toBeLessThan(0.02); }
    expect(hit).toBeLessThanOrEqual(T - 0.9); expect(hit).toBeGreaterThan(T - 0.9 - BAR); // 最後の一打が、終わりの直前の小節に来る
  });
  it("合わせない設定では、そのまま鳴らす", () => { expect(arrange(song, { ...spec, bgm: { src: "s", offset: 1 } }, 40)).toEqual([{ at: 0, head: 1, from: 1, len: 21 }]); });
  it("曲の時刻を引ける", () => { const p = arrange(song, spec, 31); expect(songAt(p, 0.5)).toBeCloseTo(0.5); expect(songAt(p, p[1]!.at + 0.25)).toBeCloseTo(p[1]!.from + 0.25); expect(songAt([{ at: 0, head: 0, from: 0, len: 5 }], 6)).toBe(-1); });
});
