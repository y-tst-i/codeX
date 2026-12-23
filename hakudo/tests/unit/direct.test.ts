import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyStory, readStory, storyProject, toStory } from "../../src/ai/story";
import { ACE_MOODS, aceBrief, aceSheet } from "../../src/audio/ace";
import type { Analysis } from "../../src/audio/analyze";
import { duration, sceneStarts } from "../../src/engine/render";
import type { Project } from "../../src/engine/types";
import { blanks, heroes, review } from "../../src/kit/direct";
import { withSong } from "../../src/kit/song";
import { STYLES } from "../../src/kit/styles";

const make = (scenes: unknown[], o: object = {}) => { const s = readStory({ name: "x", style: "kami", song: null, bpm: 100, scenes, ...o }), r = storyProject(s.story); return { p: r.project, notes: [...s.notes, ...r.notes] }; };
const T = (text: string, o: object = {}) => ({ recipe: "statement", beats: 8, slots: { kicker: "", text, note: "" }, ...o });
const an = (bpm: number, conf = 0.8): Analysis => ({ bpm, beats: Array.from({ length: 200 }, (_, i) => 0.1 + (i * 60) / bpm), bar: 0, conf, level: new Float32Array(1), sections: [] });
const whole = (p: Project) => { for (const t of [...sceneStarts(p), duration(p)]) { const b = (t * p.audio.bpm) / 60; expect(Math.abs(b - Math.round(b))).toBeLessThan(0.02); } };
describe("曲に合わせる", () => {
  const p = make([T("あ"), T("い", { beats: 6 }), T("う", { beats: 10 })]).p;
  it("テンポが近ければ、拍の数を保つ", () => { const q = withSong(p, { src: "song" }, an(106), 60); expect(q.audio.bpm).toBe(106); expect(duration(q)).toBeCloseTo((24 * 60) / 106, 2); whole(q); });
  it("大きく違えば、秒数を保って一番近い拍で切る（半分に数えた時も）", () => { for (const b of [50, 72, 140, 200]) { const q = withSong(p, { src: "song" }, an(b), 60); expect(Math.abs(duration(q) - duration(p)), String(b)).toBeLessThan((60 / b) * 1.6); whole(q); } });
  it("拍がはっきりしない長い曲は、つなぎ直さない", () => { expect(withSong(p, { src: "song" }, an(100, 0.1), 60).audio.bgm?.fit).toBeUndefined(); expect(withSong(p, { src: "song" }, an(100, 0.1), 5).audio.bgm?.fit).toBe(true); });
});
describe("曲の指示", () => {
  const music = { caption: "Warm kalimba", lyrics: "[Instrumental]\n[Climax]", key: "G major" }, p = make([T("あ", { note: "つかみ" }), T("い")], { music }).p;
  it("台本から作品へ、作品から台本へ残る", () => { expect(p.audio.music).toEqual(music); const s = toStory(p); expect(s.music).toEqual(music); expect(applyStory(p, readStory(s, s).story).audio.music).toEqual(music); });
  it("指示書は、書いた所だけ入れ替わる", () => { const m = ACE_MOODS.find((x) => x.id === "warm")!, t = aceBrief(p, p.audio.music!, m); for (const x of ["Warm kalimba", "[Climax]", "G major", "つかみ", "v1.5 XL"]) expect(t).toContain(x); expect(aceBrief(p, {}, m)).toContain(m.caption); expect(aceSheet({ ...p, audio: { ...p.audio, bgm: { src: "song:explain" } } }, m).bpm).toBe(100); });
  it("おかしな指示は捨てる", () => { const q = make([T("あ")], { music: { caption: 5, bpm: 9999, lyrics: "  " } }).p; expect(q.audio.music).toBeUndefined(); });
  it("無い曲の名前は知らせる", () => expect(make([T("あ")], { song: "nai" }).notes.join()).toContain("曲「nai」はありません"));
});
describe("組んだ後の手直し（tune）", () => {
  it("番号で直す・足す・消す・カメラを付ける", () => { const id = make([T("あ")]).p.scenes[0]!.layers.map((l) => l.id.replace(/^s1/, "")), n = make([T("あ")]).p.scenes[0]!.layers.length, r = make([T("あ", { tune: { set: [{ id: id.at(-1), opacity: 0.4 }], add: [{ type: "particles", kind: "dust" }], remove: [id[0]], scene: { cam: { zoom: 1.2 } } } })]), s = r.p.scenes[0]!; expect(r.notes).toEqual([]); expect(s.layers.length).toBe(n); expect(s.layers.at(-2)!.opacity).toBe(0.4); expect(s.cam?.zoom).toBe(1.2); });
  it("無い番号は知らせる", () => expect(make([T("あ", { tune: { set: [{ id: "_99", x: 1 }] } })]).notes.join()).toContain("_99"));
  it("曲に合わせて長さが変わっても残る", () => { const p = make([T("あ", { tune: { scene: { cam: { zoom: 1.2 } }, add: [{ id: "mine", type: "particles", kind: "dust" }] } }), T("い")]).p, s = withSong(p, { src: "song" }, an(140), 60).scenes[0]!; expect(s.cam?.zoom).toBe(1.2); expect(s.layers.some((l) => l.id === "mine")).toBe(true); });
});
describe("演出の点検", () => {
  it("気になる所を挙げる", () => { const r = review(make([{ recipe: "logo", beats: 4, slots: { name: "店", tag: "", url: "" } }, T("とても長い文を短い時間で読ませようとしている場面なので読み終わらないはずです。", { beats: 2 }), T("あ"), T("い")]).p).join("\n"); expect(r).toContain("最初の場面"); expect(r).toContain("文字が多め"); expect(r).toContain("同じ型"); expect(r).toContain("文字だけの場面"); });
  it("見本の台本では何も言わない", () => { for (const f of ["bakery", "walk"]) { const s = readStory(JSON.parse(readFileSync(`skill/examples/${f}.json`, "utf8"))), r = storyProject(s.story); expect([...s.notes, ...r.notes], f).toEqual([]); expect(review(r.project), f).toEqual([]); } });
  it("飾りの絵の名前は、描かれる絵の数と順番に合っている", () => {
    const shape = (style: string, v: string) => JSON.stringify(make([{ recipe: "title", beats: 8, slots: { kicker: "", title: "あ", sub: "", hero: v, v: "0" } }], { style }).p.scenes[0]!.layers, (k, x: unknown) => (k === "id" ? undefined : x));
    for (const S of STYLES) { const n = S.heroes.length, all = ["0", "1", "2", "3"].map((v) => shape(S.id, v)); expect(new Set(all).size, S.id).toBe(n); for (let v = n; v < 4; v++) expect(all[v], `${S.id} ${v}`).toBe(all[v % n]); }
  });
  it("題材を表さない模様の飾りを挙げる", () => {
    const h = (style: string, hero: string) => make([{ recipe: "title", beats: 8, slots: { kicker: "", title: "パン屋", sub: "", hero, v: "0" } }], { style }).p;
    expect(review(h("riso", "0")).join()).toContain("題材を表さない模様"); for (const v of ["2", "none"]) expect(review(h("riso", v)).join(), v).not.toContain("模様"); expect(review(h("swiss", "0")).join()).not.toContain("模様"); expect(heroes(h("riso", "2"))).toEqual([{ i: 0, name: "湯気の立つ椀" }]); expect(heroes(h("riso", "none"))).toEqual([]);
  });
  it("差し替える所を拾う", () => expect(blanks(make([T("○○ベーカリー"), T("い", { say: "電話は、○○まで" })]).p).length).toBe(2));
  it("日付や番地の ○ が1つでも拾い、印の ○ は拾わない", () => expect(blanks(make([T("○月○日から"), T("○時〜○時"), T("○ 参加は無料")]).p).length).toBe(2));
  it("最後の場面は、出たままで終わる", () => { const p = make([T("あ"), T("い")]).p; expect(p.scenes[1]!.layers.some((l) => l.out || (l.type === "text" && l.tout))).toBe(false); });
});
describe("コマンド", () => {
  it("曲を渡すと、拍に合わせた作品ができる", () => {
    const d = mkdtempSync(join(tmpdir(), "hk-")), sr = 22050, n = sr * 24, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) { const t = i / sr, u = t % 0.5, v = t % 2; b.writeInt16LE(Math.round(9000 * Math.sin(2 * Math.PI * 60 * u) * Math.exp(-18 * u) + 7000 * Math.sin(2 * Math.PI * 440 * v) * Math.exp(-12 * v)), 44 + i * 2); } writeFileSync(join(d, "a.wav"), b);
    const t = execFileSync("node", ["skill/scripts/hakudo.mjs", "music", "skill/examples/bakery.json", join(d, "a.wav"), join(d, "o.json")]).toString(), p = JSON.parse(readFileSync(join(d, "o.json"), "utf8")) as Project; expect(t).toContain("120.0拍"); expect(p.audio.bpm).toBeCloseTo(120, 0); expect(p.audio.bgm?.src).toBe("song"); expect(p.assets[0]).toMatchObject({ id: "song", kind: "audio" }); whole(p);
  });
});
