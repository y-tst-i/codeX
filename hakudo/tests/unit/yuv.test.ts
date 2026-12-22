import { expect, it } from "vitest";
import { toI420 } from "../../src/export/yuv";
const px = (r: number, g: number, b: number) => { const a = new Uint8Array(16); for (let i = 0; i < 4; i++) a.set([r, g, b, 255], i * 4); return [...toI420(a, 2, 2)]; };
it("BT.709 標準レンジの基準色になる", () => { expect(px(255, 255, 255)).toEqual([235, 235, 235, 235, 128, 128]); expect(px(0, 0, 0)).toEqual([16, 16, 16, 16, 128, 128]); expect(px(255, 0, 0)).toEqual([63, 63, 63, 63, 102, 240]); expect(px(0, 255, 0)).toEqual([173, 173, 173, 173, 42, 26]); expect(px(0, 0, 255)).toEqual([32, 32, 32, 32, 240, 118]); });
it("上下が返る", () => { const a = new Uint8Array(2 * 4 * 4).fill(255); a.fill(0, 0, 16); const o = toI420(a, 2, 4); expect([...o.slice(0, 8)]).toEqual([235, 235, 235, 235, 16, 16, 16, 16]); });
