import { describe, expect, it } from "vitest";
import { readStory, storyProject, toStory } from "../../src/ai/story";
import { above, between, dress, lead, linkSpan, linksAt, linksOf, members, same } from "../../src/engine/link";
import { sceneStarts } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import { review } from "../../src/kit/direct";
import type { Layer, Project } from "../../src/engine/types";

const maru = (id: string, x: number, o = {}) => ({ id, tag: "maru", type: "shape", shape: "ellipse", x, y: 500, w: 200, h: 200, fill: "$a", in: { type: "pop" }, ...o });
const make = (scenes: unknown[], o = {}) => storyProject(readStory({ name: "t", style: "swiss", bpm: 120, scenes, ...o }).story);
const two = (link: unknown, b: unknown[] = [{ type: "text", text: "い" }], a: unknown[] = [maru("m1", 400), maru("m2", 460, { w: 60, h: 60, fill: "$b" })]): { project: Project; notes: string[] } => make([{ beats: 4, layers: a }, { beats: 4, layers: b, link }]);

describe("場面のつなぎ", () => {
  it("名前だけ書くと、前の場面の物が同じ場所に写って残る", () => {
    const { project: p, notes } = two("maru", [{ type: "text", text: "い" }]); expect(notes.join()).toContain("この場面に「maru」はありません"); expect(p.scenes[1]!.link).toBeUndefined();
    const q = two([{ from: "maru", at: {} }]).project, ls = members(q.scenes[1], "maru"); expect(ls.map((l) => [l.x, l.y])).toEqual([[400, 500], [460, 500]]); expect(ls.every((l) => !l.in)).toBe(true); expect(linksOf(q, 1)).toHaveLength(1); expect(same(...(linksOf(q, 1).map((k) => [k.from, k.to])[0] as [Layer[], Layer[]]))).toBe(true);
  });
  it("置き場所・大きさ・向きを変えても、まとまりの中の並びは崩れない", () => {
    const p = two([{ from: "maru", at: { x: 1000, y: 300, scale: 2, rot: 90 } }]).project, [a, b] = members(p.scenes[1], "maru") as [Layer, Layer];
    expect([a.x, a.y, a.scale, a.rot]).toEqual([1000, 300, 2, 90]); expect(b.x).toBeCloseTo(1000); expect(b.y).toBeCloseTo(420); expect(b.scale).toBe(2);
  });
  it("この場面での動きを付けると、代表に付き、ほかは一緒に動く。次の場面へも続けて残せる", () => {
    const p = make([{ beats: 4, layers: [maru("m1", 400), maru("m2", 460, { w: 60, h: 60 })] }, { beats: 4, layers: [{ type: "text", text: "い" }], link: [{ from: "maru", at: { x: 900, scale: 0.5 }, loop: "hop" }] }, { beats: 4, layers: [{ type: "text", text: "う" }], link: [{ from: "maru", at: { x: 500, scale: 2 } }, { from: "maru", to: "maru2", at: { x: 1500 } }] }]).project;
    const [a, b] = members(p.scenes[1], "maru") as [Layer, Layer]; expect(a.loop?.type).toBe("hop"); expect(b.parent).toBe(a.id); expect(b.loop).toBeUndefined();
    const [c, d] = members(p.scenes[2], "maru") as [Layer, Layer]; expect([c.x, c.scale ?? 1]).toEqual([500, 1]); expect(d.parent).toBe(c.id); expect(d.x).toBeCloseTo(560); expect(members(p.scenes[2], "maru2")).toHaveLength(2); expect(new Set(p.scenes[2]!.layers.map((l) => l.id)).size).toBe(p.scenes[2]!.layers.length);
  });
  it("型の物は、名前で選べる", () => {
    const p = make([{ recipe: "title", beats: 4, slots: { kicker: "小", title: "大きい字", sub: "下", hero: "0", v: "0" } }, { recipe: "number", beats: 4, slots: { label: "人", value: 30, unit: "人", note: "" }, link: [{ from: "hero", to: "number" }] }]).project;
    expect(members(p.scenes[0], "title").map((l) => (l as { text: string }).text)).toEqual(["大きい字"]); expect(members(p.scenes[0], "hero").length).toBeGreaterThan(0); expect(members(p.scenes[1], "number")).toHaveLength(1); { const l = p.scenes[1]!.layers.find((q) => q.type === "text")!; expect(members(p.scenes[1], l.id.slice(p.scenes[1]!.id.length))[0]).toBe(l); } expect(p.scenes[1]!.link).toEqual([{ from: "hero", to: "number" }]);
  });
  it("つながっている物だけ、入る動き・出る動きを外す", () => {
    const p = two([{ from: "maru", to: "sikaku", kind: "morph" }], [{ id: "k", tag: "sikaku", type: "shape", shape: "rect", in: { type: "pop" }, start: 0.4 }, { id: "z", type: "shape", shape: "star", in: { type: "pop" } }], [maru("m1", 400, { out: { type: "fade" } })]).project, B = dress(p, 1);
    expect(dress(p, 0)[0]!.out).toBeUndefined(); expect(B[0]!.in).toBeUndefined(); expect(B[0]!.start).toBeUndefined(); expect(B[1]!.in).toBeDefined(); expect(above(p.scenes[1]!, [p.scenes[1]!.layers[0]!]).map((l) => l.id)).toEqual(["z"]);
  });
  it("切れ目をはさんで動き、始まりと終わりは元の場所に重なる", () => {
    const p = two([{ from: "maru", at: { x: 1000 }, dur: 0.8, lead: 0.5 }]).project, st = sceneStarts(p), c = st[1]!; expect(linkSpan(p.scenes[1]!.link![0]!, 2, 2)).toEqual([0.4, 0.8]);
    expect(linksAt(p, st, c - 0.41)).toHaveLength(0); expect(linksAt(p, st, c - 0.4 + 1e-6)[0]!.k).toBeCloseTo(0, 3); expect(linksAt(p, st, c + 0.399)[0]!.k).toBeCloseTo(1, 2); expect(linksAt(p, st, c + 0.41)).toHaveLength(0);
    const a = { x: 0, y: 0, w: 100, h: 50, r: 170 }, b = { x: 400, y: 100, w: 200, h: 200, r: -170 }; { const y = between(a, b, 0); expect([y.x, y.y, Math.round(y.w), Math.round(y.h), y.r]).toEqual([0, 0, 100, 50, 170]); } const z = between(a, b, 1); expect([z.x, z.y, Math.round(z.w), Math.round(z.h)]).toEqual([400, 100, 200, 200]); expect(z.r).toBeCloseTo(190); expect(between(a, b, 0.5).y).toBeLessThan(50);
  });
  it("広がる時は次の場面の地になり、場面の切り替えは使わない", () => {
    const p = two([{ from: "maru", to: "bg" }]).project; expect(p.scenes[1]!.link).toEqual([{ from: "maru", to: "bg", kind: "fill" }]); expect(p.scenes[1]!.trans).toBeUndefined(); expect(lead(members(p.scenes[0], "maru"))?.id).toBe("m1");
  });
  it("相手がいないつなぎは知らせ、働かせない。壊れた書き方でも読める", () => {
    const { project: p, notes } = two([{ from: "nai", to: "bg" }, 3, null, { to: "x" }]); expect(notes.join()).toContain("前の場面に「nai」はありません"); expect(p.scenes[1]!.link).toBeUndefined();
    const q = structuredClone(two([{ from: "maru", at: {} }]).project); q.scenes[0]!.layers = []; expect(linksOf(q, 1)).toHaveLength(0); expect(dress(q, 1)).toBe(q.scenes[1]!.layers); expect(review(q).join()).toContain("つなぎの相手「maru」が、前の場面に見つかりません");
    expect(sanitize({ scenes: [{ dur: 1 }, { dur: 1, link: [{ from: "a", to: "b", kind: "x", dur: 99, arc: "1" }, { from: 1 }, "z"] }] }).project.scenes[1]!.link).toMatchObject([{ from: "a", to: "b", dur: 5 }]);
  });
  it("保存しても、台本に戻しても残る", () => {
    const p = two([{ from: "maru", at: { x: 900 } }]).project, r = sanitize(JSON.parse(JSON.stringify(p))).project; expect(r.scenes[1]!.link).toEqual(p.scenes[1]!.link); expect(toStory(p).scenes[1]!.link).toEqual(p.scenes[1]!.link);
  });
});
