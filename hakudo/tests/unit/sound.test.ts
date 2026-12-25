import { describe, expect, it } from "vitest";
import { readStory, storyProject } from "../../src/ai/story";
import { SFX, sfxInfo } from "../../src/audio/library-index";
import { kindOf, METAL, realOf, sfxDoc } from "../../src/audio/sfx-about";
import { audible, tidy, voice } from "../../src/audio/made";
import { clash, doubts, fit, readReal, type Real } from "../../src/audio/sfx-fit";
import { accentCues, cueTimes, dipTimes } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import type { Project } from "../../src/engine/types";
import { buildScene } from "../../src/kit/build";
import { retempoProject } from "../../src/kit/edit";
import { RECIPES } from "../../src/kit/recipes";
import { even, meaning, RETIRED, soundCheck, soundNotes, soundPlan, soundSheet, spotAt, usedSounds, wordSounds } from "../../src/kit/sound";
import { LETTERS, reasonOf, twin } from "../../src/audio/word-fit";
import { STYLES } from "../../src/kit/styles";
import { askSheet, MOST, unheard, wishes, wishNotes } from "../../src/kit/wish";

const make = (scenes: object[], o: object = {}) => { const r = readStory({ name: "音", style: "riso", song: null, scenes, ...o }), p = storyProject(r.story); return { p: p.project, notes: [...r.notes, ...p.notes] }; };
const pan = (o: object = {}) => ({ id: "pan1", type: "shape", shape: "rect", x: 1400, y: 600, w: 400, h: 400, fill: "$a", in: { type: "pop", dur: 0.6, delay: 0.5 }, tag: "pan", ...o });
const say = { recipe: "statement", beats: 8, slots: { kicker: "", text: "外はかりっと、\n中はじゅわっと。", note: "", hero: "none", v: "0" } };

const need = { ...say, sounds: [{ of: "かりっと", need: "パンの耳を割る音", dur: 0.6 }, { of: "じゅわっと", sound: "tape", need: "バターがとける音" }] }, asset = (id: string) => ({ id, name: "かりっと", kind: "audio" as const, mime: "audio/wav", sync: 0.02 });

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
    const { p } = make([{ ...say, sounds: [{ of: "かりっと", sound: "crumple" }, { of: "「じゅわっと」", need: "バターがとける音" }] }]), a = p.audio.sfx.find((c) => c.of === "かりっと")!, n = p.scenes[0]!.need!; expect(n).toHaveLength(1); expect(n[0]!.t).toBeGreaterThan(a.t); expect(p.audio.sfx.some((c) => c.of === "じゅわっと")).toBe(false); expect(soundSheet(p)[0]).toContain("（まだ無音）←「じゅわっと」");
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

const SR = 48000, tone = (sec: number, amp = 0.5, f = 1500): Float32Array => Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / SR) * Math.exp(-i / (sec * SR * 0.3))), quiet = (sec: number): Float32Array => new Float32Array(Math.round(sec * SR)), join = (...a: Float32Array[]): Float32Array => { const o = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let n = 0; for (const x of a) { o.set(x, n); n += x.length; } return o; };
describe("届いた音を整える", () => {
  it("前後の無音を切り、当たる瞬間を見つけ、小さい音も大きい音も同じ聞こえやすさにする", () => {
    const a = tidy([join(quiet(0.8), tone(0.5, 0.02), quiet(1.2))], SR, 0.5)!, b = tidy([tone(0.5, 0.9)], SR, 0.5)!; expect(a.head).toBeGreaterThan(0.78); expect(a.head).toBeLessThan(0.805); expect(a.tail).toBeGreaterThan(1); expect(a.sync).toBeLessThan(0.02); expect(a.notes.join()).toMatch(/^小さめに届いた.*上げて使った$/); expect(b.notes).toEqual([]);
    const lev = (t: typeof a) => audible(t.ch, t.sr) + 20 * Math.log10(t.vol); expect(Math.abs(lev(a) - lev(b))).toBeLessThan(1); for (const t of [a, b]) expect(Math.max(...t.ch[0]!.map(Math.abs))).toBeLessThanOrEqual(0.9);
  });
  it("頭の無音の途中にある小さなプツは切る。はっきり鳴る所が短すぎる時は知らせる", () => {
    const x = join(quiet(0.05), tone(0.003, 0.018, 4000), quiet(0.047), tone(0.05, 1), quiet(0.4)), t = tidy([x], SR, 0.2)!; expect(t.head).toBeGreaterThan(0.09); expect(t.head).toBeLessThan(0.105); expect(t.sync).toBeLessThan(0.02); expect(t.faults).toEqual([]); expect(tidy([x], SR, 0.2, undefined, 0.25)!.faults.join()).toMatch(/はっきり鳴るのが0\.0\d秒だけ/); expect(tidy([x], SR, 0.6)!.faults.join()).toMatch(/しかない/); expect(tidy([join(quiet(0.05), tone(0.04, 1), tone(0.09, 0.05), quiet(0.3))], SR, 0.5, undefined, 0.075)!.faults).toEqual([]); // 1回当たるだけの乾いた音は、短くてよい
    const soft = Float32Array.from({ length: SR }, (_, i) => 0.5 * Math.min(1, i / SR / 0.3) * Math.sin(i * 0.3)); expect(tidy([join(quiet(0.2), soft)], SR, 1)!.head).toBeLessThan(0.225); // だんだん大きくなる音の出だしは、切り落とさない
  });
  it("長く続く音は、あとで一番大きくなっても、最初に強くなる所を合わせる。鳴り続ける音は控えめにする", () => {
    const pour = (sec: number): Float32Array => Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => { const t = i / SR; return (t < 0.17 ? 0.14 : t < sec * 0.6 ? 0.4 : 0.5) * Math.sin(i * 0.3); }), a = tidy([pour(2.4)], SR, 2.4)!, b = tidy([pour(0.7)], SR, 0.7)!;
    expect(a.sync).toBeGreaterThan(0.14); expect(a.sync).toBeLessThan(0.2); const lev = (t: typeof a) => audible(t.ch, t.sr) + 20 * Math.log10(t.vol); expect(lev(b) - lev(a)).toBeGreaterThan(2); expect(lev(b) - lev(a)).toBeLessThan(4);
  });
  it("作ってもらった音が鳴る間だけ、曲を少し下げる。手持ちの音では下げない", () => {
    const s = { ...say, sounds: [{ of: "かりっと", need: "パンの耳を割る音", dur: 0.6, made: "oto_1", vol: 1 }, { of: "じゅわっと", sound: "crumple" }] }, r = readStory({ name: "音", style: "riso", song: null, scenes: [s] }), p = storyProject(r.story, [{ id: "oto_1", name: "x", kind: "audio", mime: "audio/wav", dur: 0.6, sync: 0.02 }]).project, c = p.audio.sfx.find((x) => x.sound === "oto_1")!;
    expect(dipTimes(p)).toEqual([expect.objectContaining({ t: c.t, to: 0.66, soft: true })]);
  });
  it("くり返しは最初の1回、長すぎる物は切り、無音は受け取らない。割れと雑音は知らせる", () => {
    const x = tone(0.3), r = tidy([join(x, quiet(0.6), x, quiet(0.6), x)], SR, 0.4)!; expect(r.dur).toBeLessThan(0.5); expect(r.notes.join()).toContain("3回鳴っていた");
    expect(tidy([Float32Array.from({ length: SR * 5 }, (_, i) => 0.3 * Math.sin(i * 0.2))], SR, 0.6)!.dur).toBeCloseTo(0.6, 1); expect(tidy([quiet(1)], SR)).toBeNull();
    expect(tidy([Float32Array.from({ length: SR / 2 }, (_, i) => Math.max(-1, Math.min(1, 3 * Math.sin(i * 0.2))))], SR)!.faults.join()).toContain("割れて");
    let s = 7; const noisy = join(quiet(1), tone(0.4), quiet(1)).map((v) => v + ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.06); expect(tidy([noisy], SR, 0.5)!.faults.join()).toContain("雑音");
  });
});
describe("長めに届いた音から、いい所を切り出す", () => {
  const tick = (amp: number): Float32Array => tone(0.02, amp, 3000), crackle = (n: number, amp: number): Float32Array => join(...Array.from({ length: n }, () => [tick(amp), quiet(0.03)]).flat());
  it("ずっと鳴る音は、出だしから頼んだ長さだけ使い、自然に消す", () => {
    const x = Float32Array.from({ length: SR * 2 }, (_, i) => 0.4 * Math.sin(i * 0.5) * Math.exp(-i / SR)), t = tidy([join(quiet(0.4), x)], SR, 0.8, undefined, 0.4)!; expect(t.from).toHaveLength(1); expect(t.from![0]![0]).toBeCloseTo(0.4, 1); expect(t.dur).toBeCloseTo(0.8, 1); expect(t.sync).toBeLessThan(0.03); expect(t.faults).toEqual([]); expect(Math.abs(t.ch[0]!.at(-1)!)).toBeLessThan(0.001);
  });
  it("強い出だしがすぐ消える時は、同じ音の細かく鳴る所をつなぐ。つなげる所が無ければ、短いと知らせる", () => {
    const x = join(quiet(0.3), tone(0.08, 0.7), quiet(0.9), crackle(12, 0.3), quiet(0.4)), t = tidy([x], SR, 0.6, undefined, 0.25)!; expect(t.from).toHaveLength(2); expect(t.from![0]![0]).toBeCloseTo(0.3, 1); expect(t.from![1]![0]).toBeGreaterThan(1.2); expect(t.dur).toBeGreaterThan(0.5); expect(t.dur).toBeLessThan(0.65); expect(t.faults).toEqual([]);
    expect(tidy([join(quiet(0.3), tone(0.08, 0.7), quiet(0.9), tick(0.02), quiet(1))], SR, 0.6, undefined, 0.25)!.faults).not.toEqual([]);
  });
  it("もう短く切ってある音は、切り直さない。途切れ途切れの音は不合格にする", () => {
    expect(tidy([join(tone(0.08, 0.7), crackle(8, 0.3))], SR, 0.6, undefined, 0.25)!.from).toBeUndefined(); expect(tidy([join(tick(0.5), quiet(0.25), tick(0.4), quiet(0.25), tick(0.4))], SR, 0.8, undefined, 0.4)!.faults.join()).toContain("途切れ途切れ");
  });
});
describe("この動画のために作ってもらう音", () => {
  it("台本の need を頼み文にする。仮の音があれば鳴らし、無ければ無音で知らせる", () => {
    const { p, notes } = make([need]), { pick } = wishes(p); expect(notes).toEqual([]); expect(pick.map((w) => [w.n, w.temp.length, w.dur, w.found])).toEqual([[1, 0, 0.6, false], [2, 1, 0.8, false]]);
    const t = askSheet(p)!; expect(t).toContain("効果音を2つ作って"); expect(t).toContain("oto_2.wav"); expect(t).toContain("パンの耳を割る音。"); expect(p.audio.sfx.some((c) => c.of === "かりっと")).toBe(false); expect(p.audio.sfx.find((c) => c.of === "じゅわっと")!.sound).toBe("tape"); expect(wishNotes(p).join()).toMatch(/今は無音.*今は仮の音/s);
  });
  it("音ごとに、合格の条件と「簡単／難しい」の印を付ける。印は台本でも決められる", () => {
    const { p } = make([{ ...say, sounds: [{ of: "かりっと", need: "木の板を台に置く音", dur: 0.5 }, { of: "じゅわっと", need: "バターがだんだんとける音", dur: 1, pass: "揚げ物に聞こえない" }] }]), { pick } = wishes(p); expect(pick.map((w) => [w.hard, w.hold])).toEqual([[false, 0.1], [true, 0.35]]);
    const t = askSheet(p)!; for (const x of ["（印：簡単）", "（印：難しい）", "Astra Ultra", "0.35秒以上続く。揚げ物に聞こえない。動画で使うのは、そのうちの約1秒。", "1回だけ鳴らして、響きが消えるまで切らない。", "-6〜-3dBFS", "-30dBFSより上", "2〜3秒ぶん", "次を全部満たしたら合格"]) expect(t).toContain(x);
    const easy = make([{ ...say, sounds: [{ of: "かりっと", need: "だんだんとける音", hard: false }, { of: "じゅわっと", sound: "tape" }] }]).p; expect(askSheet(easy)).not.toContain("Astra Ultra");
  });
  it("だめだった1つだけを頼み直す。今の音は残し、よいと決まれば一覧から消える", () => {
    const q = (fault?: string) => ({ ...need, sounds: need.sounds.map((s, i) => ({ ...s, made: `oto_${i + 1}`, ...(i || !fault ? {} : { fault }) })) }), go = (f?: string) => storyProject(readStory({ name: "音", style: "riso", song: null, scenes: [q(f)] }).story, [asset("oto_1"), asset("oto_2")]).project, a = go("短く切れて聞こえる"), t = askSheet(a)!;
    expect(t).toContain("oto_1.wav を、1つだけ作り直して"); expect(t).toContain("だめな点：短く切れて聞こえる。"); expect(t).not.toContain("oto_2.wav"); expect(a.audio.sfx.some((c) => c.sound === "oto_1")).toBe(true); expect(wishNotes(a)).toHaveLength(1); expect(askSheet(go())).toBeNull(); expect(askSheet(a, 2)).toBeNull();
  });
  it("need を書き忘れても、手持ちに合う音の無い言葉を見つける。音を書いた所と、意味の合う音がある所は拾わない", () => {
    const f = (o: object) => wishes(make([o]).p).pick; expect(f(say).every((w) => w.found)).toBe(true); expect(f(say).map((w) => w.places[0]!.of).sort()).toEqual(["かりっと", "じゅわっと"].sort()); expect(f({ ...say, sounds: [{ of: "かりっと", sound: "crumple" }] }).map((w) => w.places[0]!.of)).toEqual(["じゅわっと"]);
    expect(f({ ...say, slots: { ...say.slots, text: "開店のお知らせ" } })).toEqual([]); expect(f({ ...say, slots: { ...say.slots, text: "中心から考える" } })).toEqual([]);
    for (const text of ["海外でも人気", "北海道の牛乳", "小川さんの一日", "愛情を注ぐ", "検索エンジン"]) expect(f({ ...say, slots: { ...say.slots, text } }), text).toEqual([]); expect(f({ ...say, slots: { ...say.slots, text: "海を見に行く" } })).toHaveLength(1);
  });
  it("1本に4個まで。見せ場の物を優先し、番号は出てくる順", () => {
    const w = ["しゅわしゅわ", "海", "花火", "風鈴", "たき火"].map((text, i) => ({ ...say, slots: { ...say.slots, text }, ...(i === 4 ? { star: { of: "たき火" } } : {}) })), r = wishes(make(w).p); expect(r.pick).toHaveLength(MOST); expect(r.rest).toHaveLength(1); expect(r.pick.map((x) => x.n)).toEqual([1, 2, 3, 4]); expect(r.pick.some((x) => x.places[0]!.i === 4)).toBe(true);
  });
  it("届いた音は仮の音と入れ替わる。素材が無ければ、届く前の状態に戻る", () => {
    const q = { ...need, sounds: need.sounds.map((s, i) => (i ? { ...s, made: "oto_2", vol: 1.4 } : s)) }, story = readStory({ name: "音", style: "riso", song: null, scenes: [q] }).story, a = storyProject(story, [asset("oto_2")]).project, b = storyProject(story).project, of = (p: typeof a) => p.audio.sfx.filter((c) => c.of === "じゅわっと");
    expect(of(a).map((c) => [c.sound, c.vol])).toEqual([["oto_2", 1.4]]); expect(a.scenes[0]!.need!.map((n) => n.made)).toEqual([undefined, "oto_2"]); expect(wishNotes(a)).toHaveLength(1); expect(of(b).map((c) => c.sound)).toEqual(["tape"]); expect(of(b)[0]!.vol).toBeLessThan(1.4); expect(wishNotes(b)).toHaveLength(2);
  });
  it("曲を入れてテンポが変わっても、音と印が言葉といっしょに動く", () => {
    const { p } = make([{ recipe: "words", beats: 6, slots: { items: ["朝7時、", "焼きたて。"] }, sounds: [{ of: "焼きたて", sound: "k_plank" }] }, need]), q = retempoProject(p, p.audio.bpm * 0.9), gap = (z: typeof p) => z.audio.sfx.find((c) => c.of === "焼きたて")!.t - spotAt(z.scenes[0]!, "焼きたて")!;
    expect(spotAt(q.scenes[0]!, "焼きたて")!).toBeGreaterThan(spotAt(p.scenes[0]!, "焼きたて")! + 0.1); expect(Math.abs(gap(q) - gap(p))).toBeLessThan(0.01); expect(q.scenes[1]!.need).toHaveLength(2);
  });
});
describe("前の動画と違う小さな音", () => {
  const four = ["ひとつめ", "ふたつめ", "開店のお知らせ", "よっつめ"].map((text, i) => ({ ...say, slots: { ...say.slots, text }, ...(i === 3 ? { sounds: [{ of: "よっつめ", sound: "leather" }] } : {}) }));
  it("どの作風でも、切り替えと部品の音が替わる。意味の音と名指しした音は残る。書かなければ何も変わらない", () => {
    for (const st of STYLES) {
      const a = make([...four, { recipe: "steps" }, { recipe: "logo" }], { style: st.id }).p, B = usedSounds(a), b = make([...four, { recipe: "steps" }, { recipe: "logo" }], { style: st.id, before: B }).p, both = usedSounds(b).filter((s) => B.includes(s)); expect(b.audio.sfx).toHaveLength(a.audio.sfx.length); expect(both, st.id).toEqual(expect.arrayContaining(["door_open", "leather"])); expect(both.length, `${st.id} ${both.join()}`).toBeLessThanOrEqual(4); for (const c of b.audio.sfx) { expect(sfxInfo(c.sound)).toBeTruthy(); expect(RETIRED.has(c.sound)).toBe(false); }
    }
    expect(make(four, { before: [] }).p.audio.sfx.map((c) => c.sound)).toEqual(make(four).p.audio.sfx.map((c) => c.sound));
  });
});
describe("画面の物と、音の素性", () => {
  const img = { id: "img1", kind: "image", name: "hashi", w: 10, h: 10, src: "data:image/png;base64,iVBORw0KGgo=", what: "木の箸" }, photo = { id: "hashi", type: "image", src: "img1", x: 960, y: 600, w: 400, h: 300, tag: "hashi", in: { type: "pop", dur: 0.4, delay: 0.5 } };
  const go = (o: object, style = "riso"): ReturnType<typeof make>["p"] => { const r = readStory({ name: "音", style, song: null, scenes: [{ ...say, slots: { ...say.slots, text: "構えろ。" }, tune: { add: [photo] }, ...o }] }); return storyProject(r.story, [img as never]).project; };
  it("内蔵の音は、全部どれかの種類に入る。金属と出どころの一覧に、無い音は無い", () => {
    for (const s of SFX) expect(kindOf(s.id), s.id).toBeTruthy(); for (const id of METAL) expect(sfxInfo(id), id).toBeTruthy(); expect(realOf("creak")).toBe("木の扉のきしみ");
    expect(["toggle", "tape", "creak", "whoosh_deep"].map(kindOf)).toEqual(["elec", "code", "rec", "air"]); const d = sfxDoc(RETIRED); expect(d).toContain("creak｜きしむ（木の扉のきしみ）"); for (const s of SFX) expect(d.includes(`\n${s.id}｜`), s.id).toBe(!RETIRED.has(s.id));
  });
  it("本物らしい絵の横の電子音・コードの物の音・別の材質・別の物の音を知らせる。同じ材質の録音は何も言わない", () => {
    const say1 = (sound: string): string => soundNotes(go({ sounds: [{ of: "hashi", sound }] })).filter((x) => !/^(見立て|理由の無い)/.test(x)).join("\n");
    expect(say1("toggle")).toContain("電子音です"); expect(say1("tape")).toContain("コードで作った物の音です"); expect(say1("k_metal")).toMatch(/画面の「箸」の音ではありません/); expect(say1("creak")).toContain("木の扉のきしみ"); for (const ok of ["hit_wood", "swish_flick", "impact_deep"]) expect(say1(ok), ok).toBe("");
  });
  it("本物らしい絵の場面では、電子音とコードの物の音を自動で選ばない。アプリの画面では選んでよい", () => {
    for (const st of STYLES) for (const text of ["送信ボタンを、押す。", "ひらめいた！", "パチパチ、拍手。", "構えろ。"]) { for (const c of go({ slots: { ...say.slots, text } }, st.id).audio.sfx) if (!/_c0$/.test(c.id)) expect(["elec", "code"], `${st.id} ${text} ${c.sound}`).not.toContain(kindOf(c.sound)); }
  });
  it("見せ場の無音は、長すぎ・鳴りかけの音・動き出す物を知らせ、画面の暗転に合わせて消していける", () => {
    const two = (accent: object, a: object = {}) => make([{ ...say, slots: { ...say.slots, text: "静かに。" }, ...a }, { recipe: "words", beats: 6, slots: { items: ["来た。"] }, accent }]).p, N = (p: ReturnType<typeof two>): string => soundNotes(p).filter((x) => x.includes("無音")).join("\n");
    expect(N(two({ t: 0, gap: 0.66 }))).toContain("0.66秒あります"); expect(N(two({ t: 0, gap: 0.25, fade: 0.33 }))).toBe("");
    const p = two({ t: 0, gap: 0.25, fade: 0.33 }), s = p.scenes[0]!; expect(dipTimes(p).find((d) => d.gap)).toMatchObject({ dur: 0.25, to: 0, fade: 0.33 });
    expect(N({ ...p, audio: { ...p.audio, sfx: [...p.audio.sfx, { id: "x", sc: s.id, t: s.dur - 0.2, sound: "heartbeat" }] } })).toContain("鳴りかけて切れます");
  });
  it("後から頼み足した音には、空いている番号が付く。入っている音の番号は変わらない", () => {
    const st = readStory({ name: "音", style: "riso", song: null, scenes: [{ ...say, sounds: [{ of: "かりっと", need: "紙のふたをはがす音" }] }, { ...need, sounds: need.sounds.map((s, i) => ({ ...s, made: `oto_${i + 1}` })) }] }).story, p = storyProject(st, [asset("oto_1"), asset("oto_2")]).project, L = wishes(p).pick;
    expect(L.map((w) => [w.n, w.made])).toEqual([[3, undefined], [1, "oto_1"], [2, "oto_2"]]); expect(askSheet(p)).toContain("oto_3.wav"); expect(askSheet(p)).not.toContain("oto_1.wav");
  });
});
describe("見せ場に、音を重ねすぎない", () => {
  const img = { id: "img1", kind: "image", name: "men", w: 10, h: 10, src: "data:image/png;base64,iVBORw0KGgo=", what: "できたてのラーメン" }, shot = { type: "image", src: "img1", x: 960, y: 600, w: 1200, h: 700, tag: "men" };
  const go = (o: object, scenes?: object[]) => storyProject(readStory({ name: "音", style: "cinema", song: null, scenes: scenes ?? [{ ...say, slots: { ...say.slots, text: "できた。" }, tune: { add: [shot] }, star: { of: "men", what: "できたてのラーメン" }, ...o }] }).story, [img as never]).project;
  const heard = (p: Project): string[] => cueTimes(p).map((c) => c.sound), must = (p: Project): string => soundCheck(p).filter((q) => q.must).map((q) => q.text).join("\n"), put = (p: Project, sfx: object[], accent?: object): Project => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, ...(accent ? { accent } : {}) })), audio: { ...p.audio, sfx: sfx.map((c, i) => ({ id: `z${i}`, sc: "s1", ...c })) as Project["audio"]["sfx"] } });
  it("自動で重なる音も数えて、金属・楽器の音・重なりすぎ・主役の音の決め忘れを、必ず直す所に出す", () => {
    const t = must(put(go({}), [{ t: 0, sound: "sting_reveal" }, { t: 0, sound: "crash_bright" }], { t: 0 })); for (const w of ["「鉄片」（見せ場で自動で重なる音）は金属の音です", "「シンバル」は、コードで作った楽器の音です", "「姿を見せる」は、コードで作った楽器の音です", "4つの音が重なります", "が、本物なら何の音を出すかが決まっていません"]) expect(t).toContain(w);
  });
  it("写真の見せ場には、鉄片を自動で足さない。主役の音を決めたら、理由がある時だけ低い音を残す。文字だけの見せ場は今までどおり", () => {
    const need = { of: "men", at: 0.1, need: "熱い湯気が、ふわっと一気に立ちのぼる音", real: "湯気／湯気／立ちのぼる／中／近い／1.2秒" };
    expect(heard(go({ accent: true }))).not.toContain("k_metal"); const a = go({ accent: { t: 0.1 }, sounds: [need] }); expect(accentCues(a.scenes[0]!)).toEqual([]); expect(must(a)).toBe(""); expect(dipTimes(a).length).toBeGreaterThan(0);
    const b = go({ accent: { t: 0.1, low: "impact_deep", why: "器が画面いっぱいに迫る" }, sounds: [need] }); expect(accentCues(b.scenes[0]!).map((c) => c.sound)).toEqual(["impact_deep"]); expect(must(b)).toBe("");
    const words = go({}, [{ ...say, accent: true }]); expect(accentCues(words.scenes[0]!).map((c) => c.sound)).toContain("k_metal"); expect(sanitize(JSON.parse(JSON.stringify(b))).project.scenes[0]!.accent).toEqual(b.scenes[0]!.accent);
  });
  it("コードの音には、画面の何の勢いかの理由が要る。「迫力を出す」は理由にならない", () => {
    const N = (why?: string): string => must(go({ star: undefined, sounds: [{ of: "men", at: 0.5, sound: "impact_deep", ...(why ? { why } : {}) }] })); expect(N()).toContain("理由の無い、コードで作った音が1個"); expect(N("迫力を出す")).toContain("理由の無い"); expect(N("器が画面いっぱいに迫る")).toBe("");
  });
  it("まだ届いていない写真の場面も、写真の場面として選ぶ。名前だけの最後の場面もそろえる", () => {
    const P = { recipe: "photo", dur: 3, pics: [{ need: "大きく開いた傘", to: "src" }] }, p = go({}, [{ ...P, slots: { text: "雨。" } }, { ...P, slots: { text: "ひらく。" } }, { recipe: "logo", dur: 3, slots: { name: "アメノハ" } }]); for (const c of p.audio.sfx) if (!/_c0$/.test(c.id)) expect(["elec", "code", "inst"], c.sound).not.toContain(kindOf(c.sound));
  });
  it("作ってもらった音は止めない。外しすぎた時は、寂しい所を知らせる。頼んだ音は、鳴る物として数える", () => {
    const L = [{ ...say, dur: 4, trans: "cut", sounds: [{ of: say.slots.text, sound: null, why: "静か" }] }], long = go({}, [...L, ...L, ...L].map((x) => ({ ...x }))), T = (p: Project): string => soundNotes(p).join("\n"); expect(T({ ...long, audio: { ...long.audio, sfx: [] } })).toContain("効果音が1つもありません");
    const q = { ...long, scenes: long.scenes.map((s) => ({ ...s, need: [{ t: 1, of: "x", what: "雨の音", dur: 1 }] })), audio: { ...long.audio, sfx: [] } }; expect(T(q)).not.toContain("効果音が1つもありません");
    const base = go({}), mine = { ...put(base, [{ t: 1, sound: "oto_1", of: "men" }], { t: 0, low: "", high: "" }), assets: [...base.assets, asset("oto_1")] as Project["assets"] }; expect(must(mine)).not.toContain("この動画の音"); expect(must(mine).split("\n")).toHaveLength(1); expect(must(mine)).toContain("言葉「できた。」の音が決まっていません");
  });
  it("書き出す前の一覧に、鳴らす音と理由・頼む音・鳴らさない所と理由が並ぶ", () => {
    const t = soundPlan(go({ sounds: [{ of: "men", at: 0.5, need: "湯気が立ちのぼる音", real: "湯気／湯気／立ちのぼる／中" }, { of: "できた。", sound: null, why: "湯気の音で足りる" }] })); expect(t).toContain("頼む　　湯気が立ちのぼる音←湯気の、もれる音（湯気）"); expect(t).toContain("鳴らさない　「できた。」←湯気の音で足りる"); expect(t).toMatch(/合計　録音\d+・頼む音1/);
  });
});
describe("言葉の音は「鳴らす」から考える", () => {
  const img = { id: "img1", kind: "image", name: "kasa", w: 10, h: 10, src: "data:image/png;base64,iVBORw0KGgo=", what: "窓の外の景色" };
  const S = (text: string, sounds?: object[], o: object = {}) => ({ recipe: "photo", dur: 3, trans: "cut", slots: { text, src: "img1" }, ...(sounds ? { sounds } : {}), ...o }), go = (L: object[], o: object = {}): Project => storyProject(readStory({ name: "言葉", style: "keynote", song: null, scenes: L, ...o }).story, [img as never]).project;
  const must = (p: Project): string => soundCheck(p).filter((q) => q.must).map((q) => q.text).join("\n"), rain = { of: "image", at: 0.1, need: "窓に雨粒が当たる音", dur: 2, real: "窓に当たる雨粒／水とガラス／当たる／小／近い／2秒" }, own = (p: Project): string[] => p.scenes.map((s) => p.audio.sfx.find((c) => c.sc === s.id && !c.id.endsWith("_c0") && s.layers.some((l) => l.id === c.of && l.type === "text"))?.sound ?? "");
  it("「字は音がしない」「静かにする」だけでは外せない。この場面だけの理由なら外せる。重なると書いて、何も鳴っていなければ知らせる", () => {
    for (const why of ["字は音がしない", "名前は音がしない", "静かにする", "写真の動画だから", "字だから", "音はいらない", undefined]) expect(must(go([S("また、雨。", [rain, { of: "また、雨。", sound: null, ...(why ? { why } : {}) }])])), why).toContain("鳴らさない理由が");
    expect(must(go([S("また、雨。", [rain, { of: "また、雨。", sound: null, why: "字は音がしない。雨の音とぶつかって埋もれる" }])]))).toBe(""); expect(must(go([S("また、雨。", [{ of: "また、雨。", sound: null, why: "雨の音とぶつかる" }])]))).toContain("その前後に鳴る音がありません");
    expect(reasonOf("字は鳴らないので、雨の音と重なる")).toBe("雨の音と重なる"); expect(reasonOf("見せ場の前の静けさを作る")).toBe("見せ場の前の静けさを作る");
  });
  it("同じ時に鳴る物の音が兼ねるなら、鳴っている言葉に数える。鳴っていない音・つながりの無い書き方は通さない", () => {
    const w = { of: "また、雨。", with: "image", why: "雨の字に、窓の雨の音" }, p = go([S("また、雨。", [rain, w])]); expect(must(p)).toBe(""); expect(wordSounds(p)[0]).toMatchObject({ state: "with", faults: [] }); expect(own(p)).toEqual([""]); expect(soundPlan(p)).toContain("兼ねる　「また、雨。」は「写真」の音が兼ねる←雨の字に、窓の雨の音"); expect(soundPlan(p)).toContain("大事な言葉　1つ：鳴らす0・ほかの音が兼ねる1");
    expect(sanitize(JSON.parse(JSON.stringify(p))).project.scenes[0]!.mute).toEqual([{ of: w.of, why: w.why, with: "image" }]);
    expect(must(go([S("また、雨。", [{ ...rain, at: 2 }, w])]))).toContain("鳴っていません"); expect(must(go([S("また、雨。", [w])]))).toContain("には、音がありません"); expect(must(go([S("また、雨。", [rain, { of: w.of, with: "image" }])]))).toContain("理由が書いてありません");
  });
  it("大事な言葉の半分より多くが無音なら、必ず直す所に出す", () => {
    const off = (t: string) => S(t, [rain, { of: t, sound: null, why: "雨の音とぶつかって埋もれる" }]); expect(must(go([off("雨。"), off("風。"), S("傘。")]))).toContain("大事な言葉3つのうち、2つが無音です"); expect(must(go([off("雨。"), S("風。"), S("傘。")]))).toBe("");
  });
  it("写真の動画の自動の言葉の音は、何の音か決まらない録音だけ。続けて同じにせず、動画が変わると替わる", () => {
    const T = [["雨。", "風。", "傘。", "道。", "空。"], ["麦。", "粉。", "窯。", "皿。", "朝。"], ["海。", "船。", "網。", "魚。", "港。"]].map((L) => own(go(L.map((t) => S(t)))));
    for (const L of T) { for (const x of L) expect(LETTERS.has(x), x).toBe(true); for (let i = 1; i < L.length; i++) expect(twin(L[i]!)).not.toBe(twin(L[i - 1]!)); } expect(new Set(T.map(String)).size).toBeGreaterThan(1);
    const p = go(["雨。", "風。", "傘。"].map((t) => S(t)), { before: ["cloth", "leather"] }); for (const x of own(p)) expect(LETTERS.has(x), x).toBe(true); expect(own(p)).not.toContain("cloth");
  });
  it("見せ場では、自動の言葉の音を引っこめて主役の音を立てる", () => {
    const p = go([S("ひらく。", [{ ...rain, need: "傘が一気に開く音", real: "傘の布／布と金属／ばさっと開く／大", at: 0.05 }], { accent: { t: 0.05 }, star: { of: "image", what: "開いた傘" } })]); expect(own(p)).toEqual([""]); expect(must(p)).toBe(""); expect(soundNotes(p).join()).toContain("道具が外しました");
  });
  it("言葉の音にも同じ基準。コードの音は理由が要り、何の音かが分かる録音は、その物を書く", () => {
    const N = (o: object): string => must(go([S("ひらく。", [{ of: "ひらく。", ...o }])])); expect(N({ sound: "whoosh_soft" })).toContain("理由の無い"); expect(N({ sound: "whoosh_soft", real: "字／字／ふわっと現れる" })).toContain("理由の無い"); expect(N({ sound: "whoosh_soft", why: "字が画面の端から横切る" })).toBe("");
    expect(N({ sound: "book", why: "字がとじて止まる" })).toContain("何の音かが分かる録音"); expect(N({ sound: "cloth", why: "字がにじみから現れる" })).toBe(""); expect(own(go([S("歩く。", [{ of: "歩く。", real: "靴／石／歩く／中" }])]))[0] || go([S("歩く。", [{ of: "歩く。", real: "靴／石／歩く／中" }])]).audio.sfx[0]!.sound).toBe("step_stone");
    expect(fit(readReal("字／字／ふわっと現れる").real!, true).ok[0]).toBe("cloth"); expect(fit(readReal("字／字／落ちて止まる").real!, true).ok[0]).toBe("k_soft");
  });
});
describe("音の見立て", () => {
  const R = (s: string): Real => readReal(s).real!, wood = "木の箸2本／木／そろって当たる／小／近い／0.4秒", lid = "カップ麺のふた／紙／はがす／小／近い／1.2秒", glow = "明かりがつく／光／合図";
  it("物・材質・動きを読み、足りない所を言う", () => {
    expect(R(lid)).toEqual({ thing: "カップ麺のふた", mat: "紙", mats: ["紙"], act: "はがす", size: 0, near: "近い", sec: 1.2 }); expect(R("天板/金属と木/台に置く/大").mats.sort()).toEqual(["木", "金属"].sort()); expect(readReal("ふた／紙").bad).toEqual(["動き"]); expect(readReal("ふた").bad).toEqual(["材質", "動き"]);
  });
  it("直す前のカップ麺で合わなかった音を、全部合わないと言う。合っている音には何も言わない", () => {
    for (const [r, id, why] of [[glow, "toggle", "電子音"], [glow, "sparkle", "電子音"], [glow, "creak", "と分かる音"], [lid, "tape", "材質が違う"], [lid, "creak", "材質が違う"], [wood, "impact_metal", "材質が違う"], [wood, "k_metal", "材質が違う"], [wood, "k_wood", "大きさが違う"], [wood, "whoosh_fast", "物そのものの音ではない"]] as const) expect(clash(R(r), id, true), `${r} ${id}`).toContain(why);
    expect(clash(R("窓に当たる雨粒／水とガラス／当たる／小"), "k_glass", true)).toContain("材質が違う"); expect(clash(R("湯気の立つ器／光／合図"), "crash_bright", true)).toContain("楽器の音"); expect(clash(R("箸／木／ふり上げて動く／小"), "swish_zing", true)).toContain("刃物");
    for (const [r, id] of [["やかん／金属／ゆれる／中", "k_tin"], ["時計の針／時間／合図", "k_wood"], [glow, "whoosh_soft"], ["扉／木／開く／大", "door_open"], ["送信ボタン／電子／押す", "click"], ["食パン／食べ物／台に置く／中", "leather"]] as const) expect(clash(R(r), id, true), `${r} ${id}`).toBe("");
  });
  it("合う音だけを選ぶ。無ければ何も選ばず、惜しい音と理由を出す", () => {
    expect(fit(R("本／紙／置く"), true).ok.slice(0, 2).sort()).toEqual(["book_place", "card"]); for (const r of [lid, wood, "湯気／湯気／もれる／小"]) expect(fit(R(r), true).ok, r).toEqual([]); expect(fit(R(wood), true).near.length).toBeGreaterThan(0);
    const go = (o: object) => make([{ ...say, tune: { add: [pan()] }, sounds: [{ of: "pan", ...o }] }]), a = go({ real: "本／紙／台に置く" }), b = go({ real: wood }), c = go({ real: "ふた／紙／はがす／小／近い／1.2秒" }), d = go({ sound: null, why: "曲で足りる" }), S = (x: typeof a) => x.p.audio.sfx.filter((q) => q.of === "pan").map((q) => q.sound);
    expect(["card", "book_place"]).toContain(S(a)[0]); expect(a.p.audio.sfx.find((q) => q.of === "pan")!.real).toBe("本／紙／台に置く"); expect(S(b)).toEqual(["clapper"]); expect(S(c)).toEqual([]); expect(c.notes.join()).toContain("合う手持ちの音がありません"); expect(d.p.scenes[0]!.mute).toEqual([{ of: "pan", why: "曲で足りる" }]); expect(soundNotes(d.p).join()).not.toContain("「pan」"); expect(go({ real: "ふた／紙" }).notes.join()).toContain("動きが読み取れません");
  });
  it("飛び出して大きい音と、重なりすぎる所を知らせる", () => {
    const { p } = make([{ ...say, tune: { add: [pan()] }, sounds: [{ of: "pan", sound: "creak" }] }]), N = (q: typeof p) => soundNotes(q).join("\n"), up = { ...p, audio: { ...p.audio, sfx: p.audio.sfx.map((c) => (c.sound === "creak" ? { ...c, vol: 1.2 } : c)) } }; expect(N(p)).not.toContain("飛び出します"); expect(N(up)).toContain("飛び出します");
    const many = { ...p, audio: { ...p.audio, sfx: ["k_tin", "k_wood", "boom_deep", "braam_hit"].map((sound, i) => ({ id: `z${i}`, sc: "s1", t: 2 + i * 0.02, sound })) } }; expect(N(many)).toContain("4つの音が重なります");
  });
  it("頼み文に材質とまちがえやすい音が入る。届いた音は数字だけでは合格にせず、本人の印で一覧から消える", () => {
    const go = (o: object) => storyProject(readStory({ name: "音", style: "riso", song: null, scenes: [{ ...say, sounds: [{ of: "かりっと", need: "木の箸を2本、1回だけ打ち合わせる音", real: wood, ...o }] }] }).story, [asset("oto_1")]).project, t = askSheet(go({}))!;
    expect(t).toContain("鳴る物：木の箸2本（木・小さい）"); expect(t).toContain("金属の「キーン」"); expect(unheard(go({ made: "oto_1" }))).toHaveLength(1); expect(unheard(go({ made: "oto_1", heard: true }))).toEqual([]);
  });
  it("届いた音が、1つの高さに集まる・響きが長い・こもる時は、怪しい所として出す。乾いた短い音には出さない", () => {
    const sr = 48000, mk = (f: (t: number, i: number) => number, d = 0.6): Float32Array[] => [Float32Array.from({ length: Math.round(sr * d) }, (_, i) => f(i / sr, i))]; let z = 1; const rnd = (): number => ((z = (z * 16807) % 2147483647) / 2147483647) * 2 - 1, D = (ch: Float32Array[]): string => doubts(voice(ch, sr), R(wood), "").join("\n");
    expect(D(mk((t) => 0.5 * Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-t * 60)))).toContain("1つの高さ"); expect(D(mk((t) => 0.4 * rnd() * Math.exp(-t * 3), 1.2))).toContain("響きが"); expect(D(mk((t) => 0.4 * rnd() * Math.exp(-t * 90)))).toBe(""); expect(doubts(voice(mk((t) => 0.5 * Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-t * 8)), sr), R("鐘／金属／鳴る／小"), "")).toEqual([]);
  });
});
