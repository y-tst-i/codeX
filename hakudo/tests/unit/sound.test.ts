import { describe, expect, it } from "vitest";
import { readStory, storyProject } from "../../src/ai/story";
import { sfxInfo } from "../../src/audio/library-index";
import { buildScene } from "../../src/kit/build";
import { RECIPES } from "../../src/kit/recipes";
import { even, meaning, RETIRED, soundNotes, soundSheet } from "../../src/kit/sound";
import { STYLES } from "../../src/kit/styles";

const make = (scenes: object[], o: object = {}) => { const r = readStory({ name: "音", style: "riso", song: null, scenes, ...o }), p = storyProject(r.story); return { p: p.project, notes: [...r.notes, ...p.notes] }; };
const pan = (o: object = {}) => ({ id: "pan1", type: "shape", shape: "rect", x: 1400, y: 600, w: 400, h: 400, fill: "$a", in: { type: "pop", dur: 0.6, delay: 0.5 }, tag: "pan", ...o });
const say = { recipe: "statement", beats: 8, slots: { kicker: "", text: "外はかりっと、\n中はじゅわっと。", note: "", hero: "none", v: "0" } };

describe("画面から選ぶ効果音", () => {
  it("外した8音は、どの作風と型でも鳴らず、役の名前も残らない", () => {
    expect(RETIRED.size).toBe(8); for (const id of RETIRED) expect(sfxInfo(id)).toBeTruthy(); // 前の作品のために、音は残す
    for (const st of STYLES) for (const r of RECIPES) for (const i of [0, 1, 2]) for (const c of buildScene({ w: 1920, h: 1080, style: st.id, bpm: 120 }, { recipe: r.id }, i, "s", st).sfx) { expect(RETIRED.has(c.sound), `${st.id} ${r.id} ${c.sound}`).toBe(false); expect(sfxInfo(c.sound), `${st.id} ${r.id} ${c.sound}`).toBeTruthy(); }
  });
  it("言葉は意味から選び、続く場面の題は同じ音にしない", () => {
    expect([meaning("朝7時、"), meaning("開店のお知らせ"), meaning("改札を出て、歩いて2分。"), meaning("1,200円"), meaning("中心から考える")]).toEqual(["k_bell", "door_open", "step_stone", "coins", undefined]);
    const { p } = make([0, 1, 2, 3].map((n) => ({ ...say, trans: "cut", slots: { ...say.slots, text: `ひとこと${n}` } }))), T = p.scenes.map((s) => p.audio.sfx.find((c) => c.sc === s.id)!.sound); T.slice(1).forEach((s, i) => expect(s).not.toBe(T[i]));
  });
  it("描いた絵の音は、絵が出る瞬間に合う。無音の絵は知らせる", () => {
    const { p, notes } = make([{ ...say, tune: { add: [pan()] }, sounds: [{ of: "pan", sound: "leather" }] }]), c = p.audio.sfx.find((x) => x.of === "pan")!; expect(notes).toEqual([]); expect(c.sound).toBe("leather"); expect(c.t).toBeGreaterThan(0.5); expect(c.t).toBeLessThan(0.9); expect(soundSheet(p)[0]).toContain("革の物を置く←絵「pan」"); expect(soundNotes(p)).toEqual([]);
    expect(soundNotes(make([{ ...say, tune: { add: [pan()] } }]).p).join()).toContain("「pan」");
  });
  it("言葉の途中を指すと、その字が出る時に鳴る。まだ無い音は鳴らさずに残す", () => {
    const { p } = make([{ ...say, sounds: [{ of: "かりっと", sound: "crumple" }, { of: "「じゅわっと」", need: "バターがとける音" }] }]), a = p.audio.sfx.find((c) => c.of === "かりっと")!, n = p.scenes[0]!.need!; expect(n).toHaveLength(1); expect(n[0]!.t).toBeGreaterThan(a.t); expect(p.audio.sfx.some((c) => c.of === "じゅわっと")).toBe(false); expect(soundSheet(p)[0]).toContain("まだ無い音：バターがとける音");
  });
  it("sound:null で、その言葉の自動の音が消える。手直しで消した物の音も消える", () => {
    const base = make([say]).p, title = base.audio.sfx[0]!; expect(title.of).toBeTruthy(); expect(make([{ ...say, sounds: [{ of: "外はかりっと", sound: null }] }]).p.audio.sfx.some((c) => c.of === title.of)).toBe(false);
    expect(make([{ ...say, tune: { remove: [title.of!.replace(/^.*(_\d+)$/, "$1")] } }]).p.audio.sfx.some((c) => c.of === title.of)).toBe(false);
  });
  it("無い名前・無い音・外した音は知らせる", () => {
    const { p, notes } = make([{ ...say, sounds: [{ of: "neko", sound: "leather" }, { of: "かりっと", sound: "nyan" }, { of: "じゅわっと", sound: "pop_soft" }] }]); expect(notes.join()).toMatch(/「neko」は見つかりません/); expect(notes.join()).toMatch(/「nyan」はありません/); expect(notes.join()).toMatch(/使わないと決めた音/); expect(p.audio.sfx.some((c) => c.sound === "nyan")).toBe(false);
  });
  it("聞こえにくい低い音は上げ、耳に付く音は下げ、重い一撃は変えない。静かな動画では小さい", () => {
    expect(even("leather", 1)).toBeGreaterThan(1.5); expect(even("chop", 1)).toBeLessThan(1); expect(even("impact_deep", 0.9)).toBe(0.9);
    const s = { ...say, tune: { add: [pan()] }, sounds: [{ of: "pan", sound: "leather" }] }, v = (o: object) => make([s], o).p.audio.sfx.find((c) => c.of === "pan")!.vol!; expect(v({ calm: true })).toBeLessThan(v({}) * 0.6);
  });
});
