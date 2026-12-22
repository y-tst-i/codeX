import { describe, expect, it } from "vitest";
import { applyPatch, applyStory, pickJson, readStory, storyProject, toStory } from "../../src/ai/story";
import { sanitize } from "../../src/engine/sanitize";
import { rebuildKeep, resizeProject, restyleProject, retempoProject, stretchScene } from "../../src/kit/edit";
import { RECIPES } from "../../src/kit/recipes";
import { STYLES } from "../../src/kit/styles";
import { makeTemplate, TEMPLATES } from "../../src/kit/templates";
import { buildScene } from "../../src/kit/build";
import { duration } from "../../src/engine/render";
import type { Layer, Project } from "../../src/engine/types";

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
/** 数に NaN や無限が混ざっていないか */
const finite = (x: unknown, at = ""): string => { if (typeof x === "number") return Number.isFinite(x) ? "" : at; if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { const r = finite(v, `${at}.${k}`); if (r) return r; } return ""; };
describe("場面の型", () => {
  const sizes: [number, number][] = [[1920, 1080], [1080, 1920], [1080, 1080], [2560, 1080]];
  for (const r of RECIPES) it(`${r.id} は、どの作風・どの形・空の欄でも組める`, () => {
    for (const st of STYLES) for (const [w, h] of sizes) for (const empty of [false, true]) {
      const slots = empty ? Object.fromEntries(r.slots.filter((s) => ["text", "long", "items", "pairs", "num"].includes(s.kind)).map((s) => [s.k, s.kind === "items" || s.kind === "pairs" ? [] : s.kind === "num" ? 0 : ""])) : {};
      const x = buildScene({ w, h, style: st.id, bpm: st.bpm }, { recipe: r.id, slots, beats: r.beats }, 1, "s1"); expect(x.scene.layers.length).toBeGreaterThanOrEqual(empty ? 0 : 1); expect(finite(x)).toBe(""); expect(new Set(x.scene.layers.map((l) => l.id)).size).toBe(x.scene.layers.length);
    }
  });
});
describe("見本", () => { for (const t of TEMPLATES) it(`${t.name} は検査を直しなしで通る`, () => { const p = makeTemplate(t.id), r = sanitize(clone(p)); expect(r.notes).toEqual([]); expect(finite(p)).toBe(""); expect(duration(p)).toBeGreaterThan(10); }); });
describe("台本を読む", () => {
  it("前後の文・``` ・末尾のカンマ・途中切れを読む", () => {
    expect(pickJson('はい、こちらです。\n```json\n{"a":[1,2,],}\n```\nどうぞ')).toEqual({ a: [1, 2] });
    expect(pickJson('{"name":"x","scenes":[{"recipe":"title","slots":{"title":"あ"}},{"recipe":"li')).toMatchObject({ name: "x", scenes: [{ recipe: "title" }] });
    expect(() => pickJson("すみません、できません")).toThrow();
  });
  it("欄の名前違いは直し、書かれていない欄に見本の文を残さない", () => {
    const { story, notes } = readStory({ style: "riso", scenes: [{ recipe: "product", slots: { name: "塩バターパン", title: "かりっと", items: ["国産小麦"] } }, { recipe: "logo", slots: { name: "店" } }] });
    expect(story.scenes[0]!.slots).toMatchObject({ specs: ["国産小麦"] }); expect(story.scenes[1]!.slots).toMatchObject({ tag: "", url: "" }); expect(notes.length).toBe(2);
    const { project } = storyProject(story); expect(JSON.stringify(project)).not.toMatch(/HIKARI|拍に乗せる/);
  });
  it("でたらめな値でも落ちずに作品になる", () => { const { story } = readStory({ name: 5, style: "ない", w: "1920px", h: -4, song: 9, scenes: [{ recipe: "number", beats: 1e9, slots: { value: "1,234", dec: "x" } }, { recipe: "ない" }, null, { recipe: "chart", trans: { type: "?" }, slots: { items: "a" } }] }); const { project } = storyProject(story); expect(project.scenes.length).toBe(2); expect(finite(project)).toBe(""); });
});
describe("画面の揺れ", () => {
  const { project } = storyProject(readStory({ scenes: [{ recipe: "words", slots: { items: "あ\nい\nう" } }] }).story), sc = project.scenes[0]!; sc.cam = { ...sc.cam, shake: [{ at: 1, amt: 0.5 }] };
  it("場面を伸ばすと、揺れの時刻も同じ割合で動く", () => { expect(stretchScene(sc, sc.dur * 2).cam!.shake![0]!.at).toBe(2); });
  it("分けた後の、もう終わった揺れが頭に戻ってこない", () => { const q = structuredClone(project); q.scenes[0]!.cam!.shake = [{ at: -2, amt: 0.5 }]; expect(sanitize(q).project.scenes[0]!.cam!.shake![0]!.at).toBe(-2); });
});
describe("素材", () => { it("台本で呼んだ写真が、仮の絵に替わらない", () => { const { story } = readStory({ scenes: [{ recipe: "photo", slots: { src: "shop", text: "あ" } }] }), { project, notes } = storyProject(story, [{ id: "shop", name: "店.jpg", kind: "image", mime: "image/jpeg" }]); expect(notes).toEqual([]); expect(project.scenes[0]!.layers.some((l) => l.type === "image" && l.src === "shop")).toBe(true); }); });
describe("手直しを残す", () => {
  const base = (): Project => makeTemplate(TEMPLATES[0]!.id);
  const mark = (p: Project): { id: string; sc: number } => { const sc = p.scenes.findIndex((s) => s.layers.some((l) => l.type === "text")), l = p.scenes[sc]!.layers.find((x) => x.type === "text")!; l.x = 123; (l as { color?: string }).color = "#12ab34"; p.scenes[sc]!.layers.push({ id: "mine", type: "shape", shape: "star", x: 50, y: 50, w: 80, h: 80, fill: "$a" } as Layer); return { id: l.id, sc }; };
  const kept = (p: Project, m: { id: string; sc: number }) => { const s = p.scenes[m.sc]!, l = s.layers.find((x) => x.id === m.id) as Layer & { color?: string }; expect(l?.color).toBe("#12ab34"); expect(s.layers.some((x) => x.id === "mine")).toBe(true); return l; };
  it("欄を書き替えても", () => { const p = base(), m = mark(p), s = p.scenes[m.sc]!, r = rebuildKeep(p, s, m.sc, { slots: { ...s.recipe!.slots } }); expect(r).toBeTruthy(); p.scenes[m.sc] = r!.scene; expect(kept(p, m).x).toBe(123); });
  it("配色と作風を替えても", () => { const p = base(), m = mark(p); kept(restyleProject(p, p.style!, 1), m); });
  it("テンポを変えると、場面の長さが拍に合う", () => { const p = base(), m = mark(p), q = retempoProject(p, 90); kept(q, m); expect(q.audio.bpm).toBe(90); q.scenes.forEach((s, i) => expect(s.dur).toBeCloseTo((p.scenes[i]!.dur * p.audio.bpm) / 90, 2)); });
  it("画面の形を変えても、自分で足した物が画面の中にある", () => { const p = base(), m = mark(p), q = resizeProject(p, 1080, 1920), l = q.scenes[m.sc]!.layers.find((x) => x.id === "mine")!; expect(l.x as number).toBeGreaterThanOrEqual(0); expect(l.x as number).toBeLessThanOrEqual(1080); expect(q.w).toBe(1080); });
  it("台本の往復で、触っていない場面は変わらない", () => { const p = base(), m = mark(p), q = applyStory(p, readStory(toStory(p)).story); kept(q, m); expect(q.scenes.map((s) => s.id)).toEqual(p.scenes.map((s) => s.id)); });
  it("場面の直しは、壊れた指示でも作品を壊さない", () => { const p = base(), r = applyPatch(p, 0, { layers: [{ type: "text", text: "足した", x: "なに" }], set: 5 }); expect(finite(r.project)).toBe(""); expect(r.project.scenes.length).toBe(p.scenes.length); });
});
describe("検査", () => { it("壊した作品 400 通りで落ちない", () => { let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), junk = [null, -1, 1e99, "x", [], {}, NaN, true, "", "$zz", [[0, 1], ["a"]]]; for (let n = 0; n < 400; n++) { const p = clone(makeTemplate(TEMPLATES[n % TEMPLATES.length]!.id)) as unknown as Record<string, unknown>; for (let k = 0; k < 12; k++) { let o: Record<string, unknown> = p; for (let d = 0; d < 7; d++) { const ks = Object.keys(o); if (!ks.length) break; const q = ks[Math.floor(rnd() * ks.length)]!, v = o[q]; if (v && typeof v === "object" && rnd() < 0.86) o = v as Record<string, unknown>; else { o[q] = junk[Math.floor(rnd() * junk.length)]; break; } } } let r; try { r = sanitize(p); } catch (e) { expect((e as Error).message).toMatch(/場面|作品|シーン/); continue; } expect(finite(r.project)).toBe(""); } }); });
