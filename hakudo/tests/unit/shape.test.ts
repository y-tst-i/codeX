import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readStory, storyProject } from "../../src/ai/story";
import type { Brand, Layer, Project, TextLayer } from "../../src/engine/types";
import { readBrand } from "../../src/engine/brand";
import { contrast, resolve } from "../../src/engine/color";
import { groundAt } from "../../src/kit/brand";
import { inspect } from "../../src/kit/inspect";
import { wrap } from "../../src/kit/parts";
import { shapeSize } from "../../src/kit/shape";
import { STYLES } from "../../src/kit/styles";

const open = (x: object): { p: Project; notes: string[] } => { const s = readStory(structuredClone(x)), r = storyProject(s.story); return { p: r.project, notes: [...s.notes, ...r.notes] }; };
const text = (p: Project, i: number, k: string): TextLayer => p.scenes[i]!.layers.find((l): l is TextLayer => l.type === "text" && l.text.replace(/[\s*]/g, "").includes(k))!;
const DAY = { name: "会員デー", style: "kami", song: null, scenes: [
  { recipe: "statement", beats: 8, slots: { kicker: "会員のみなさまへ", text: "年に一度の、\n*会員デー*。", note: "12月の、たった3日間", hero: "none", v: "0" } },
  { recipe: "number", beats: 8, slots: { label: "会員なら、店のもの全部", value: 30, unit: "％引き", note: "アプリの会員証を見せるだけ", dec: 0 } },
  { recipe: "app", beats: 14, slots: { frame: "phone", title: "来る日は、\nアプリで決める。", app: "会員アプリ", ask: "いつ来ますか？", input: "12月26日 2人", button: "席をとる", found: "3つ空いています", items: ["午前の回：10時から", "昼の回：13時から"], done: "予約できました" } },
  { recipe: "list", beats: 12, slots: { title: "当日のお楽しみ", items: ["新しい味をひと足先に", "親子で作る教室"] } }] };
const same = (a: Layer[], b: Layer[], but = ""): void => a.forEach((l, i) => { if (l.id !== but) expect(b[i], l.id).toEqual(l); });

describe("横・縦・正方形の作り分け", () => {
  it("短い辺をそろえて、形を替える。元からその形なら、そのまま", () => { expect(shapeSize("tall", 1920, 1080)).toEqual([1080, 1920]); expect(shapeSize("square", 1920, 1080)).toEqual([1080, 1080]); expect(shapeSize("wide", 1080, 1080)).toEqual([1920, 1080]); expect(shapeSize("tall", 720, 1280)).toEqual([720, 1280]); });
  it("shape を書かない台本は、前と同じ物になる", () => { const a = open(DAY), b = open({ ...DAY, shape: "wide" }); expect(a.p.scenes).toEqual(b.p.scenes); expect([a.p.w, a.p.h]).toEqual([1920, 1080]); expect(open({ ...DAY, shape: "丸" }).notes.join()).toContain("tall＝縦長"); });
  it("縦では、数字が画面の幅いっぱいになり、長い単位は下の段へ", () => {
    const w = open(DAY).p, t = open({ ...DAY, shape: "tall" }).p, n = (p: Project) => p.scenes[1]!.layers.find((l): l is TextLayer => l.type === "text" && !!l.count)!; expect([t.w, t.h]).toEqual([1080, 1920]); expect(n(t).size as number).toBeGreaterThan((n(w).size as number) * 1.2);
    expect(text(t, 1, "％引き").y as number).toBeGreaterThan(n(t).y as number); expect(inspect(t).filter((x) => x.sev > 1)).toEqual([]); expect(inspect(open({ ...DAY, shape: "square" }).p).filter((x) => x.sev > 1)).toEqual([]);
  });
  it("文節で改行し直す。強調と、書いた人の改行は残す", () => { expect(wrap("毎日の30分が、\n*自分の時間*に変わる。", 4)).toBe("毎日の\n30分が、\n*自分の時間*に\n変わる。"); expect(wrap("アプリの会員証を見せるだけ", 2)).toBe("アプリの会員証を\n見せるだけ"); expect(wrap("答えは、\n*椅子の高さ*でした。", 4)).not.toMatch(/で\n/); });
  it("形ごとの上書きは、その形だけに効く", () => {
    const x = structuredClone(DAY) as unknown as { scenes: Record<string, unknown>[]; shape?: string }; x.scenes[0]!.tall = { slots: { note: "12月26日から" } }; x.scenes[3]!.square = { skip: true };
    expect(text(open(x).p, 0, "たった3日間")).toBeTruthy(); expect(open(x).p.scenes).toHaveLength(4); expect(text(open({ ...x, shape: "tall" }).p, 0, "12月26日から")).toBeTruthy(); expect(open({ ...x, shape: "square" }).p.scenes).toHaveLength(3); expect(open({ ...x, w: 1080, h: 1920 }).p.scenes[0]).toEqual(open({ ...x, shape: "tall" }).p.scenes[0]);
  });
  it("番号で直した所は、組み直しても同じ言葉に、同じ割合で当たる", () => {
    const a = open(DAY).p, l = text(a, 1, "アプリの会員証"), x = structuredClone(DAY) as unknown as { scenes: Record<string, unknown>[] }; x.scenes[1]!.tune = { set: [{ id: l.id.slice(2), size: (l.size as number) * 0.8, color: "$a" }] };
    const t0 = text(open({ ...DAY, shape: "tall" }).p, 1, "アプリの会員証"), t1 = text(open({ ...x, shape: "tall" }).p, 1, "アプリの会員証"); expect(t1.color).toBe("$a"); expect(t1.size as number).toBeCloseTo((t0.size as number) * 0.8, 0);
  });
  it("見本の台本は、3つの形とも、直すほどの指摘が出ない", () => { for (const f of ["bakery", "walk"]) for (const shape of ["wide", "tall", "square"]) { const r = open({ ...JSON.parse(readFileSync(`skill/examples/${f}.json`, "utf8")), shape }); expect(r.notes, f + shape).toEqual([]); expect(inspect(r.p).filter((x) => x.sev > 1).map((x) => x.msg), f + shape).toEqual([]); } });
  it("縦と正方形でも、文字の強調の印が画面に出ない", () => { for (const st of STYLES) for (const shape of ["tall", "square"]) for (const s of open({ ...DAY, style: st.id, shape }).p.scenes) for (const l of s.layers) if (l.type === "text") for (const r of l.text.split("\n")) expect((r.match(/\*/g) ?? []).length % 2, st.id + r).toBe(0); });
});

describe("言葉での直し", () => {
  const edit = (i: number, o: object, shape = "wide"): { p: Project; notes: string[] } => { const x = structuredClone(DAY) as unknown as { scenes: Record<string, unknown>[] }; Object.assign(x.scenes[i]!, o); return open({ ...x, shape }); };
  it("大きくしたのは頼んだ字だけ。ほかの物も場面も変わらない", () => {
    for (const shape of ["wide", "tall", "square"]) { const a = open({ ...DAY, shape }).p, b = edit(0, { tune: { size: { "たった3日間": 1.5 } } }, shape).p, l = text(a, 0, "たった3日間"), m = text(b, 0, "たった3日間"); expect((m.size as number) / (l.size as number)).toBeCloseTo(1.5, 0); same(a.scenes[0]!.layers, b.scenes[0]!.layers, l.id); expect(b.scenes.slice(1)).toEqual(a.scenes.slice(1)); expect(inspect(b).filter((x) => x.sev > 1)).toEqual([]); }
  });
  it("入らない時は改行し直し、それでも入らなければ、変えずに知らせる", () => { expect(text(edit(3, { tune: { size: { "当日のお楽しみ": 1.5 } } }).p, 3, "当日のお楽しみ").text).toBe("当日の\nお楽しみ"); const r = edit(3, { tune: { size: { "無い言葉": 1.5, "当日のお楽しみ": 40 } } }); expect(r.notes.join()).toContain("見つかりません"); expect(r.notes.join()).toContain("何倍か"); expect(edit(3, { tune: { size: { "新しい味": 3 } } }).notes.join()).toMatch(/いっぱい|までにしました/); });
  it("動かしたのは頼んだ物だけ", () => { const a = open(DAY).p, r = edit(0, { tune: { move: { "たった3日間": [0.1, -0.05], "会員のみなさまへ": "右" } } }), l = text(a, 0, "たった3日間"), m = text(r.p, 0, "たった3日間"); expect((m.x as number) - (l.x as number)).toBeCloseTo(192, 0); expect((m.y as number) - (l.y as number)).toBeCloseTo(-54, 0); same(a.scenes[0]!.layers, r.p.scenes[0]!.layers, l.id); expect(r.notes.join()).toContain("[右へ, 下へ]"); });
  it("何枚かで描いた絵は、形を保ったまま大きくなる", () => { const add = [{ id: "a1", tag: "pan", type: "shape", shape: "rect", x: 1000, y: 500, w: 100, h: 100, fill: "$a" }, { id: "a2", tag: "pan", type: "shape", shape: "rect", x: 1100, y: 500, w: 50, h: 50, fill: "$b" }], L = edit(0, { tune: { add, size: { pan: 2 } } }).p.scenes[0]!.layers.filter((l) => l.tag === "pan"); expect(L.map((l) => [l.x, l.scale])).toEqual([[950, 2], [1150, 2]]); });
  it("静かにしても、言葉・大きさ・位置・色・長さは同じで、動きと音だけがやわらぐ", () => {
    const a = open(DAY).p, b = open({ ...DAY, calm: true }).p, K = ["text", "x", "y", "size", "width", "height", "color", "fill", "w", "h", "start", "end"]; a.scenes.forEach((s, i) => { expect(b.scenes[i]!.dur).toBe(s.dur); s.layers.forEach((l, k) => { for (const q of K) expect((b.scenes[i]!.layers[k] as unknown as Record<string, unknown>)[q]).toEqual((l as unknown as Record<string, unknown>)[q]); }); });
    expect(b.scenes.every((s) => !s.trans || ["cut", "fade", "dip", "blur", "iris", "hole"].includes(s.trans.type))).toBe(true); expect(b.audio.sfx.every((c, i) => (c.vol ?? 1) < (a.audio.sfx[i]!.vol ?? 1))).toBe(true); expect(edit(1, { calm: true }).p.scenes[0]).toEqual(a.scenes[0]);
  });
});

describe("朱色の地の字", () => {
  it("黄色の会社のアプリの場面で、題が白くはっきり見える", () => {
    const brand = readBrand({ name: "見本社", colors: { main: "#f6b800", sub: "#3a2313", accent: "#e2572b", paper: "#fff9ea" }, fonts: { head: "Zen Maru Gothic" } }).brand as Brand;
    for (const shape of ["wide", "tall", "square"]) { const p = open({ ...DAY, brand, shape }).p, l = text(p, 2, "来る日は"), G = groundAt(p, 2, 6, l.x as number, l.y as number, l)!; expect(l.color).toBe("#ffffff"); expect(contrast(resolve(l.color as string, p.palette), G)).toBeGreaterThan(3); expect(text(p, 0, "年に一度").color).not.toBe("#ffffff"); }
  });
});
