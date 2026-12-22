import { describe, expect, it } from "vitest";
import { byName, wavPcm } from "../../src/audio/aivis";
import { fakeWav } from "../aivis-mock.mjs";
import { sceneStarts } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import type { Cast, Project } from "../../src/engine/types";
import { applyStory, toStory } from "../../src/ai/story";
import { allLines, draftSay, fileKey, follow, keyOf, linesOf, match, newNames, placeTakes, sheet, spokenSpan, stateOf, TELLER, type Take } from "../../src/kit/narrate";
import { retimeScene } from "../../src/kit/edit";
import { makeTemplate, TEMPLATES } from "../../src/kit/templates";

const cast: Cast[] = [{ ...TELLER, id: 1, label: "まお" }, { ...TELLER, name: "母", id: 2, label: "コハク" }];
const work = (says: string[]): Project => { const p = makeTemplate("launch"); says.forEach((s, i) => { if (s) p.scenes[i]!.say = s; }); p.audio.narr = { cast, fit: "grow", cap: false }; return p; };
const take = (src: string, dur: number, text: string, who = 0): Take => ({ src, from: 0.1, dur, text, key: keyOf({ who, text }, cast) });
const place = (p: Project, o: { fit: "grow" | "fit" | "keep"; cap: boolean } = { fit: "grow", cap: false }, dur = 1.5) => { const m = new Map<string, Take[]>(); allLines(p).forEach(({ s, l }, i) => m.set(s.id, [...(m.get(s.id) ?? []), take("a" + i, dur, l.text, l.who)])); return placeTakes(p, m, o); };

describe("読み上げる文を声に分ける", () => {
  it("1行が1つの声。強調の印は読まない", () => expect(linesOf("朝を、*光*で起こす。\n\n　\n二行目", cast)).toEqual([{ who: 0, text: "朝を、光で起こす。" }, { who: 0, text: "二行目" }]));
  it("決めた名前だけを声の指定として読む", () => expect(linesOf("母：おはよう\n日時：10月12日", cast)).toEqual([{ who: 1, text: "おはよう" }, { who: 0, text: "日時：10月12日" }]));
  it("まだ声の無い名前を見つける", () => { const p = work(["子：おはよう\n母：おはよう\n子：ねむい", "店主：「いらっしゃい」", "日時：10月"]); expect(newNames(p)).toEqual(["子", "店主"]); expect(newNames(work(["父：いってきます", "Q：いつ？", "場所：駅前"]))).toEqual(["父"]); });
  it("記号だけの行は読まない", () => expect(linesOf("……\n！？\n「」", cast)).toEqual([]));
});

describe("声を場面に並べる", () => {
  it("足りない場面だけ、拍に合わせて延びる", () => {
    const p = work(["短い", "", "一\n二\n三\n四"]), q = place(p), b = 60 / p.audio.bpm; expect(q.scenes[0]!.dur).toBeCloseTo(p.scenes[0]!.dur); expect(q.scenes[2]!.dur).toBeGreaterThan(p.scenes[2]!.dur); expect((q.scenes[2]!.dur / b) % 1).toBeCloseTo(0, 5);
    const st = sceneStarts(q); for (const v of q.audio.voice) { const i = q.scenes.findIndex((s) => s.id === v.sc); expect(v.t).toBeGreaterThanOrEqual(st[i]!); expect(v.t + v.dur!).toBeLessThanOrEqual(st[i]! + q.scenes[i]!.dur + 1e-6); }
    const V = q.audio.voice.filter((v) => v.sc === "s3"); for (let i = 1; i < V.length; i++) expect(V[i]!.t).toBeGreaterThan(V[i - 1]!.t + V[i - 1]!.dur!);
  });
  it("声にそろえると縮むが、読めない短さにはしない", () => { const p = work(["あ"]), q = place(p, { fit: "fit", cap: false }, 0.4); expect(q.scenes[0]!.dur).toBeLessThan(p.scenes[0]!.dur); expect(q.scenes[0]!.dur).toBeGreaterThanOrEqual((60 / p.audio.bpm) * 4); });
  it("そのままの時は長さを変えない", () => { const p = work(["一\n二\n三\n四"]); expect(place(p, { fit: "keep", cap: false }).scenes.map((s) => s.dur)).toEqual(p.scenes.map((s) => s.dur)); });
  it("やり直しても前の声と字幕は残らない", () => { const p = work(["一つ目の文です。二つ目の文です。"]), o = { fit: "grow", cap: true } as const, a = place(p, o), z = place(a, o); expect(a.captions).toHaveLength(2); expect(z.audio.voice).toHaveLength(1); expect(z.captions).toHaveLength(2); expect(new Set(z.captions.map((c) => c.vo))).toEqual(new Set([z.audio.voice[0]!.id])); });
  it("手で入れた声と字幕には触らない", () => { const p = work(["文"]); p.audio.voice.push({ id: "mine", src: "x", t: 3 }); p.captions.push({ id: "c", t: 1, end: 2, text: "手書き" }); const q = place(p, { fit: "grow", cap: true }); expect(q.audio.voice.some((v) => v.id === "mine")).toBe(true); expect(q.captions.some((c) => c.id === "c")).toBe(true); });
  it("効果音は、延びた場面のぶんだけ入れ替わる", () => { const p = work(["", "", "一\n二\n三\n四"]), q = place(p); expect(new Set(q.audio.sfx.map((c) => c.id)).size).toBe(q.audio.sfx.length); for (const c of q.audio.sfx) if (c.sc) expect(c.t).toBeLessThanOrEqual(q.scenes.find((s) => s.id === c.sc)!.dur); });
  it("文や声が変わると、変わったと分かる", () => { const p = work(["文です", "二つ目"]), q = place(p); expect(q.scenes.map((s) => stateOf(q, s)).slice(0, 3)).toEqual(["ok", "ok", "none"]); q.scenes[0]!.say = "別の文です"; expect(stateOf(q, q.scenes[0]!)).toBe("old"); q.audio.narr!.cast[0]!.speed = 1.4; expect(stateOf(q, q.scenes[1]!)).toBe("old"); expect(stateOf(p, p.scenes[0]!)).toBe("todo"); });
});

describe("場面と一緒に声と字幕が動く", () => {
  const base = () => place(work(["一つ目", "二つ目", "三つ目"]), { fit: "grow", cap: true });
  it("前の場面を延ばすと、後ろの声がずれる", () => { const p = base(), r = retimeScene(p, 0, p.scenes[0]!.dur + 2), q = follow(p, { ...p, scenes: [r.scene, ...p.scenes.slice(1)] }); expect(q.audio.voice[0]!.t).toBeCloseTo(p.audio.voice[0]!.t); expect(q.audio.voice[1]!.t).toBeCloseTo(p.audio.voice[1]!.t + 2); expect(q.captions[1]!.t).toBeCloseTo(p.captions[1]!.t + 2); expect(q.captions[1]!.end).toBeCloseTo(p.captions[1]!.end + 2); });
  it("並べ替えに付いていき、消した場面の声は無くなる", () => { const p = base(), [a, b, ...o] = p.scenes, q = follow(p, { ...p, scenes: [b!, a!, ...o] }); expect(q.audio.voice.find((v) => v.sc === "s2")!.t).toBeCloseTo(0.35); const z = follow(p, { ...p, scenes: [b!, ...o] }); expect(z.audio.voice.some((v) => v.sc === "s1")).toBe(false); expect(z.captions.every((c) => z.audio.voice.some((v) => v.id === c.vo))).toBe(true); });
  it("声を動かすと、その声の字幕も動く。二重には動かない", () => { const p = base(), voice = p.audio.voice.map((v, i) => (i ? v : { ...v, t: v.t + 0.5 })), q = follow(p, { ...p, audio: { ...p.audio, voice } }); expect(q.captions[0]!.t).toBeCloseTo(p.captions[0]!.t + 0.5); expect(q.captions[1]!.t).toBeCloseTo(p.captions[1]!.t); expect(follow(p, q)).toBe(q); });
  it("Claude の書き直しでも、残した場面の声は付いていく", () => { const p = base(), s = toStory(p); expect(s.scenes[0]!.say).toBe("一つ目"); s.scenes = [s.scenes[1]!, s.scenes[0]!, { ...s.scenes[2]!, say: "新しい文" }]; const q = applyStory(p, s); expect(q.audio.voice.find((v) => v.sc === "s2")!.t).toBeCloseTo(0.35); expect(q.scenes[2]!.say).toBe("新しい文"); expect(stateOf(q, q.scenes[2]!)).toBe("old"); expect(q.audio.voice).toHaveLength(3); });
  it("保存して開き直しても、つながりが残る", () => { const p = base(), q = sanitize(JSON.parse(JSON.stringify(p))).project; expect(q.audio.voice).toEqual(p.audio.voice); expect(q.captions).toEqual(p.captions); expect(q.audio.narr).toEqual(p.audio.narr); expect(q.scenes[0]!.say).toBe("一つ目"); });
});

describe("書き出した音声を文に当てる", () => {
  const p = work(["朝が来た。光が差す。\nさあ、起きよう。", "", "おはよう、世界。"]), L = allLines(p);
  it("数が同じなら順番どおり", () => expect(match(["1.wav", "2.wav", "3.wav"], L)!.map((x) => x.text)).toEqual(L.map((x) => x.l.text)));
  it("「。」で分かれて書き出されても、ファイル名の文で当てる", () => { const m = match(["001_まお（ノーマル）_朝が来た….wav", "002_まお（ノーマル）_光が差す….wav", "003_まお（ノーマル）_さあ起きよう….wav", "004_まお（ノーマル）_おはよう世界….wav"], L)!; expect(m.map((x) => x.text)).toEqual(["朝が来た。", "光が差す。", "さあ、起きよう。", "おはよう、世界。"]); expect(m.map((x) => x.s.id)).toEqual(["s1", "s1", "s1", "s3"]); });
  it("場面ごとに1つずつの時は、場面に当てる", () => expect(match(["a.wav", "b.wav"], L)!.map((x) => x.s.id)).toEqual(["s1", "s3"]));
  it("決められない時は当てない", () => { expect(match(["x1.wav", "x2.wav", "x3.wav", "x4.wav", "x5.wav"], L)).toBeNull(); expect(match(["001_まお_朝が来た.wav"], L)).toBeNull(); });
  it("番号の順に並べる", () => expect(byName(["10_b.wav", "2_a.wav", "1_c.wav"].map((name) => ({ name }))).map((x) => x.name)).toEqual(["1_c.wav", "2_a.wav", "10_b.wav"]));
  it("読み込ませる文は、1行が1つ。声が2つ以上の時は名前を付ける", () => expect(sheet(work(["母：1,000円です", "はい"]))).toBe("コハク,1000円です\r\nまお,はい"));
  it("ファイルから入れた声も、文が同じ間は「できた」", () => { const q = placeTakes(p, new Map([["s3", [{ src: "f", from: 0, dur: 1, text: "おはよう、世界。", key: fileKey("おはよう、世界。") }]]])); expect(stateOf(q, q.scenes[2]!)).toBe("ok"); });
});

describe("音と下書き", () => {
  it("WAV を読み、前後の無音を外す", () => { const b = fakeWav("こんにちは"), w = wavPcm(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), s = spokenSpan(w.ch, w.sr); expect(w.sr).toBe(44100); expect(s.from).toBeGreaterThan(0.12); expect(s.from).toBeLessThan(0.2); expect(s.dur).toBeGreaterThan(1); expect(s.dur).toBeLessThan(1.25); });
  it("壊れた WAV は断る", () => expect(() => wavPcm(new ArrayBuffer(100))).toThrow());
  it("どの見本でも、読める下書きができる", () => { for (const t of TEMPLATES) for (const s of makeTemplate(t.id).scenes) { const d = draftSay(s); expect(d).not.toMatch(/\*|undefined|NaN|。。/); } });
});
