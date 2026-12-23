import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import form from "./space-form.json";
import { space } from "../space-mock.mjs";
import { pageScript, readTake } from "../../src/audio/aivis-page";
import type { Analysis } from "../../src/audio/analyze";
import { clipped, mark } from "../../src/audio/pick";
import { compose, fillForm, SpaceError, XL } from "../../src/audio/space";
import type { Project } from "../../src/engine/types";
import { TELLER } from "../../src/kit/narrate";

const O = { caption: "Warm folk", lyrics: "[Instrumental]", bpm: 107, key: "G major", duration: 27 }, HK = "skill/scripts/hakudo.mjs";
const run = (a: string[], env: Record<string, string> = {}): Promise<{ code: number; text: string }> => new Promise((r) => execFile("node", [HK, ...a], { env: { ...process.env, HTTPS_PROXY: "", https_proxy: "", ...env } }, (e, o, x) => r({ code: e ? Number(e.code) : 0, text: String(o) + String(x) })));
/** 決まったテンポで、低い音を打つ WAV */
const beat = (sec: number, bpm: number, gap?: [number, number]): Buffer => { const sr = 22050, n = Math.round(sr * sec), b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); const T = 60 / bpm; for (let i = 0; i < n; i++) { const t = i / sr, u = t % T; b.writeInt16LE(gap && t > gap[0] && t < gap[1] ? 0 : Math.round(1500 * Math.sin(2 * Math.PI * 220 * t) + 12000 * Math.sin(2 * Math.PI * 60 * u) * Math.exp(-18 * u)), 44 + i * 2); } return b; };
describe("公式デモに曲を頼む", () => {
  it("欄の名前で当てはめ、モデルは XL にする", () => { const v = fillForm(form, O); expect(v).toHaveLength(form.length); expect(v.slice(0, 2)).toEqual([XL, "custom"]); expect(v.slice(4, 9)).toEqual(["Warm folk", "[Instrumental]", 107, "G major", "4"]); expect(v[15]).toBe(27); expect(v[30]).toBe("mp3"); });
  it("並びが変わっても入る。XL が無ければ、別のモデルでは作らない", () => { const f = [...form].reverse(), v = fillForm(f, O); expect(v[f.findIndex((p) => p.label === "Prompt")]).toBe("Warm folk"); expect(() => fillForm(form.map((p, i) => (i ? p : { ...p, type: { enum: ["acestep-v15-turbo"] } })), O)).toThrow("XL"); });
  it("できた曲を受け取る（同じ曲は1つに数える）", async () => { const m = await space([Buffer.from("AAA"), Buffer.from("BBB")]); try { const r = await compose(O, { base: m.url, token: "t0" }); expect(r.map((x) => Buffer.from(x).toString())).toEqual(["AAA", "BBB"]); expect(m.got[0]!.auth).toBe("Bearer t0"); } finally { await m.close(); } });
  it("無料枠が無い・つながらない時は、わけを返す", async () => { const m = await space([], "quota"); try { await expect(compose(O, { base: m.url })).rejects.toThrow("無料枠"); } finally { await m.close(); } await expect(compose(O, { base: m.url })).rejects.toBeInstanceOf(SpaceError); });
  it("命令は、だめな時に 3 で終わり、次の手を伝える", async () => { const m = await space([], "quota"); try { const r = await run(["compose", "skill/examples/walk.json", join(mkdtempSync(join(tmpdir(), "hk-")), "a.mp3")], { HAKUDO_SPACE: m.url }); expect(r.code).toBe(3); expect(r.text).toContain("ブラウザで作る"); expect(m.got[0]!.data[0]).toBe(XL); } finally { await m.close(); } });
});
describe("何曲かから選ぶ", () => {
  const an = (bpm: number, conf = 0.8, level = new Float32Array(600).fill(0.5)): Analysis => ({ bpm, beats: [], bar: 0, conf, level, sections: [] }), W = { bpm: 107, dur: 25 }, M = (o: object = {}, a = an(107)) => mark({ name: "a", len: 29, an: a, clip: 0, ...o }, W);
  it("短い・途切れる・割れる・拍が無い・テンポ違いは下がる", () => { const g = M(), hole = new Float32Array(600).fill(0.5).fill(0, 200, 240); expect(g.why).toEqual([]); for (const [x, w] of [[M({ len: 18 }), "短い"], [M({}, an(107, 0.8, hole)), "消える"], [M({ clip: 0.02 }), "割れ"], [M({}, an(107, 0.1)), "はっきり"], [M({}, an(140)), "テンポ"]] as const) { expect(x.score).toBeLessThan(g.score); expect(x.why.join()).toContain(w); } });
  it("半分・倍に数えた曲は、同じテンポとみなす", () => { expect(M({}, an(53.5)).why).toEqual([]); expect(M({}, an(214)).score).toBe(M().score); expect(clipped([Float32Array.of(1, 0, -1, 0)])).toBe(0.5); });
  it("命令に何曲か渡すと、合う曲が入る", async () => { const d = mkdtempSync(join(tmpdir(), "hk-")), f = (n: string, b: Buffer) => { writeFileSync(join(d, n), b); return join(d, n); }, r = await run(["music", "skill/examples/walk.json", f("short.wav", beat(9, 107)), f("hole.wav", beat(29, 107, [10, 13])), f("good.wav", beat(29, 107)), join(d, "o.json")]); expect(r.text).toContain("曲：good.wav"); expect(JSON.parse(readFileSync(join(d, "o.json"), "utf8")).assets[0].file).toContain("good"); });
});
describe("ブラウザの AivisSpeech で作った声", () => {
  it("命令は1行で、文がそのまま入り、決めた声が使われる", () => { const s = pageScript([{ text: 'これは"引用"\\と</script>', who: 0 }], [{ ...TELLER, id: 5 }]); expect(s).not.toContain("\n"); expect(() => new Function(s)).not.toThrow(); expect(s).toContain('"id":5'); expect(pageScript([], [TELLER])).toContain('"id":null'); });
  it("違うファイルは断る", () => { expect(() => readTake({ a: 1 })).toThrow(); expect(readTake({ hakudoVoice: 1, cast: [{ id: 3, label: "まお" }], lines: [{ who: 0, text: "あ", wav: "QQ==" }] }).lines).toHaveLength(1); });
  it("同じ文でも、人物が違えば取り違えない。声が無ければ入れずに知らせる", async () => {
    const d = mkdtempSync(join(tmpdir(), "hk-")), f = join(d, "s.json"), o = join(d, "o.json"), k = join(d, "t.json"), cast = [{ ...TELLER, id: 5, label: "語り手" }, { ...TELLER, name: "母", id: 12, label: "母の声" }], wav = (sec: number) => beat(sec, 100).toString("base64"), story = (say: string) => writeFileSync(f, JSON.stringify({ name: "x", style: "pop", song: null, bpm: 100, scenes: [{ recipe: "statement", beats: 8, say, slots: { text: "朝" } }] }));
    const take = (lines: object[]) => writeFileSync(k, JSON.stringify({ hakudoVoice: 1, cast, lines })), both = [{ who: 0, text: "おはよう", wav: wav(1) }, { who: 1, text: "おはよう", wav: wav(2) }];
    story("母：おはよう"); take(both); expect((await run(["voice", f, o, "--take", k])).code).toBe(0); const p = JSON.parse(readFileSync(o, "utf8")) as Project; expect(p.audio.voice).toHaveLength(1); expect(p.audio.voice[0]!.key).toContain("12|"); expect(p.assets[0]!.dur).toBeCloseTo(2, 1);
    take(both.slice(0, 1)); const r = await run(["voice", f, o, "--take", k]); expect(r.code).not.toBe(0); expect(r.text).toContain("声の無い文");
  });
  it("人物の声を決めていないと知らせ、決めれば名前は読まない", async () => { const d = mkdtempSync(join(tmpdir(), "hk-")), f = join(d, "s.json"), o = join(d, "p.js"); writeFileSync(f, JSON.stringify({ name: "x", style: "pop", song: null, bpm: 100, scenes: [{ recipe: "statement", beats: 8, say: "母：おはよう\nいってきます", slots: { text: "朝" } }] })); const a = await run(["voice", f, o, "--page"]); expect(a.text).toContain("母=番号"); const b = await run(["voice", f, o, "--page", "--cast", "母=12"]); expect(b.text).not.toContain("母=番号"); const s = readFileSync(o, "utf8"); expect(s).toContain('[1,"おはよう"],[0,"いってきます"]'); expect(s).toContain('"id":12'); });
});
