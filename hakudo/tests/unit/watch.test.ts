import { describe, expect, it } from "vitest";
import { readStory, storyProject, toStory } from "../../src/ai/story";
import { isStage, onCut } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import type { Layer, Num, Project } from "../../src/engine/types";
import { inspect } from "../../src/kit/inspect";
import { SHOTS, type ShotType } from "../../src/kit/shot";
import { boxOf, starNote, travel } from "../../src/kit/watch";
import { recipeOf } from "../../src/kit/recipes";

const slots = (id: string, o = {}) => ({ ...Object.fromEntries(recipeOf(id)!.slots.map((s) => [s.k, s.def])), ...o });
const film = (scenes: object[], o: object = {}) => storyProject(readStory({ name: "t", style: "swiss", bpm: 120, scenes, ...o }).story);
const cup = (o: object = {}): Layer[] => [{ id: "c1", type: "shape", shape: "rect", tag: "cup", x: 1350, y: 640, w: 320, h: 420, fill: "$a", ...o } as Layer, { id: "c2", type: "shape", shape: "ellipse", tag: "cup", x: 1350, y: 430, w: 320, h: 60, fill: "$b" } as Layer];
const pot: Layer = { id: "p1", type: "shape", shape: "rect", tag: "pot", x: 1450, y: 130, w: 300, h: 160, fill: "$c" } as Layer, word: Layer = { id: "w", type: "text", text: "お湯を注ぐ", x: 480, y: 540, size: 120 } as Layer;
const kinds = (p: Project, i: number) => inspect(p).filter((f) => f.i === i).map((f) => f.kind), rest = [{ recipe: "title", beats: 6, slots: slots("title") }, { recipe: "logo", beats: 6, slots: slots("logo") }];

describe("見せ場の主役", () => {
  it("決めていなければ伝え、決めれば大きさと長さを測る", () => {
    const S = [{ dur: 3, layers: [pot, word] }, { dur: 3, layers: cup() }, ...rest]; expect(starNote(film(S).project)!.ok).toBe(false);
    const p = film([S[0]!, { ...S[1], star: { of: "cup", what: "できた一杯" } }, ...rest]).project, n = starNote(p)!; expect(n.ok).toBe(true); expect(n.text).toContain("できた一杯"); expect(n.text).toMatch(/画面の\d+%/); expect(kinds(p, 1)).not.toContain("star");
  });
  it("小さい・出ていない・入れ物だけの主役を見つける", () => {
    const one = (l: Layer[], star: unknown) => inspect(film([{ dur: 3, layers: [word] }, { dur: 3, layers: l, star }, ...rest]).project).filter((f) => f.kind === "star");
    expect(one([{ ...pot, tag: "men", w: 90, h: 60 } as Layer, word], "men")[0]!.sev).toBe(3); expect(one([{ ...pot, tag: "men", w: 900, h: 700, x: 960, y: 540, start: 2.6 } as Layer], "men")[0]!.sev).toBe(3); expect(one(cup(), "men")[0]!.msg).toContain("ありません");
    expect(one(cup(), { of: "cup", what: "金色の光" })[0]!.sev).toBe(2); expect(one(cup(), { of: "cup", what: "ふたが開く所" })).toHaveLength(1); expect(one(cup(), { of: "cup", what: "箱の中の指輪" })).toHaveLength(0); expect(one([{ ...word, x: 960, size: 260 } as Layer], "title")).toHaveLength(0); expect(one([word], "title")[0]!.sev).toBe(3);
  });
  it("画面いっぱいの枠に小さく描いた絵は、線のある所だけの大きさで測る", () => {
    const l = { id: "d", type: "shape", shape: "path", vb: [1920, 1080], x: 960, y: 540, w: 1920, h: 1080, d: "M900 500 L1000 500 l0 80 h-100 z", fill: "$a" } as unknown as Layer, p = film([{ dur: 3, layers: [l] }]).project; expect(boxOf(p, { ...p.scenes[0]!, cam: {} }, p.scenes[0]!.layers[0]!, 0)!.map(Math.round)).toEqual([900, 500, 1000, 580]);
  });
  it("保存と台本の行き来で残る", () => { const p = film([{ dur: 3, layers: cup(), star: { of: "cup", what: "一杯" }, still: "静けさ" }]).project; expect(sanitize(JSON.parse(JSON.stringify(p))).project.scenes[0]).toMatchObject({ star: { of: "cup", what: "一杯" }, still: "静けさ" }); expect(toStory(p).scenes[0]).toMatchObject({ star: { of: "cup" }, still: "静けさ" }); });
});

describe("カメラの指示（shot）", () => {
  const T = Object.keys(SHOTS) as ShotType[], spec = (t: ShotType) => (t === "follow" ? { type: t, path: ["pot", "cup"] } : { type: t, on: "cup" });
  for (const t of T) it(`${t}：しっかり動き、最後は置いたとおりの構図に戻り、文字は画面に貼り付いたまま`, () => {
    const { project: p, notes } = film([{ dur: 4, layers: [pot, ...cup(), word], shot: spec(t) }, ...rest]), s = p.scenes[0]!; expect(notes).toEqual([]); expect(isStage(s)).toBe(true); expect(travel(p, 0)).toBeGreaterThan(0.12); expect(s.layers.find((l) => l.id === "w")!.depth).toBe(0); expect(kinds(p, 0).filter((k) => ["still", "overlap", "out"].includes(k))).toEqual([]);
    if (t !== "push") { const z = s.cam!.z as { v: number }[], k = 1 / (1 - z.at(-1)!.v / ((40 / 36) * 1920)); expect(k).toBeGreaterThan(1); expect(k).toBeLessThan(1.15); expect(Math.abs((s.cam!.x as { v: number }[]).at(-1)!.v)).toBeLessThan(1); }
    // 1つの物は、ばらばらにならない
    const Z = s.layers.filter((l) => l.tag === "cup").map((l) => l.z); expect(new Set(Z).size).toBe(1); expect(s.layers.filter((l) => l.tag === "cup").every((l) => l.dof === 0)).toBe(true);
  });
  it("ふちまである絵は、どの向きでも画面を埋めたまま", () => {
    const table = { id: "t", type: "shape", shape: "rect", x: 960, y: 980, w: 1920, h: 200, fill: "$d" } as Layer; for (const t of T) { const p = film([{ dur: 4, layers: [table, pot, ...cup()], shot: spec(t) }]).project, s = p.scenes[0]!; for (let u = 0; u < 4; u += 0.25) { const b = boxOf(p, s, s.layers.find((l) => l.id === "t")!, u)!; expect(`${t} ${u} ${b[0] <= 8 && b[2] >= 1912 && b[3] >= 1072}`).toBe(`${t} ${u} true`); } }
  });
  it("ボタンの字と台は一緒に貼り付き、絵に描き込んだ字は絵と一緒に動く", () => {
    const b = [{ id: "b1", type: "shape", shape: "rect", x: 480, y: 800, w: 520, h: 120, fill: "$b" }, { id: "b2", type: "text", text: "申し込む", x: 480, y: 800, size: 60 }, { id: "m", type: "text", text: "麺", tag: "cup", x: 1350, y: 640, size: 120 }] as Layer[], s = film([{ dur: 4, layers: [...cup(), ...b], shot: { type: "pull", on: "cup" } }]).project.scenes[0]!, q = (id: string) => s.layers.find((l) => l.id === id)!; expect([q("b1").depth, q("b2").depth, q("m").depth, q("m").z]).toEqual([0, 0, undefined, 0]);
  });
  it("字が横でも下でも、寄った主役は字に重ならず、床の上の字も切れない", () => {
    const tall = [{ id: "f", type: "shape", shape: "rect", x: 540, y: 1650, w: 1080, h: 560, fill: "$d" }, { id: "c1", type: "shape", shape: "rect", tag: "cup", x: 540, y: 1050, w: 420, h: 500, fill: "$a" }, { id: "w", type: "text", text: "いれたて", x: 540, y: 1560, size: 130 }] as Layer[];
    for (const [w, h, L] of [[1920, 1080, [...cup(), word]], [1080, 1920, tall]] as const) for (const t of T.filter((q) => q !== "follow")) {
      const p = film([{ dur: 4, layers: L, shot: { type: t, on: "cup" } }], { w, h }).project, s = p.scenes[0]!, W = s.layers.find((l) => l.id === "w")!; expect(W.depth).toBe(0); const b = boxOf(p, s, W, 2)!;
      for (let u = 0; u < 4; u += 0.2) { const c = boxOf(p, s, s.layers.find((l) => l.id === "c1")!, u)!, x = Math.min(b[2], c[2]) - Math.max(b[0], c[0]), y = Math.min(b[3], c[3]) - Math.max(b[1], c[1]); expect(`${t} ${w} ${u.toFixed(1)} ${Math.min(x, y) < 24}`).toBe(`${t} ${w} ${u.toFixed(1)} true`); }
    }
  });
  it("無い名前・知らない種類・follow の相手が足りない時は、直し方を伝えて止まらない", () => { expect(film([{ dur: 3, layers: cup(), shot: { type: "push", on: "nai" } }]).notes.join()).toContain("「nai」はありません"); expect(readStory({ scenes: [{ dur: 3, layers: cup(), shot: "zoom" }] }).notes.join()).toContain("follow"); expect(film([{ dur: 3, layers: cup(), shot: { type: "follow", path: ["cup"] } }]).notes.join()).toContain("2つ以上"); });
  it("揺れだけを書き足しても、型の奥行きのカメラは残る", () => { const s = film([{ recipe: "statement", beats: 8, slots: slots("statement"), tune: { scene: { cam: { shake: [{ at: 0.5, amt: 1 }] } } } }]).project.scenes[0]!; expect(Array.isArray(s.cam!.yaw as Num)).toBe(true); expect(s.cam!.shake).toHaveLength(1); });
});

it("切れ目のわずかに手前の時刻は、次の場面の頭にそろえる", () => { expect(onCut([0, 17.333333333333336], 520 / 30)).toBe(17.333333333333336); expect(onCut([0, 5], 4.99)).toBe(4.99); });

describe("止まった場面・一瞬の真っ暗・真ん中の空き", () => {
  it("自分で描いた絵が動かない場面を見つけ、理由があれば黙る", () => { const S = { dur: 4, layers: [...cup(), word], cam: { zoom: 1 } }; expect(kinds(film([S, ...rest]).project, 0)).toContain("still"); expect(kinds(film([{ ...S, still: "間を作る" }, ...rest]).project, 0)).not.toContain("still"); expect(kinds(film([{ ...S, layers: [...cup({ x: [{ t: 0, v: 400 }, { t: 3, v: 1350 }] })] }, ...rest]).project, 0)).not.toContain("still"); });
  it("途中の黒い切り替えは直させ、見せ場の直前だけは許す", () => { const dip = { type: "dip", dur: 0.4, color: "#000000", lead: 0.5 }, S = (o: object) => film([{ dur: 3, layers: cup() }, { dur: 3, layers: cup(), trans: dip, ...o }, ...rest]).project, f = (p: Project) => inspect(p).find((x) => x.kind === "dark"); expect(f(S({}))!.sev).toBe(3); expect(f(S({ star: "cup" }))!.sev).toBe(1); expect(f(S({ trans: { ...dip, color: "#ffffff" } }))).toBeUndefined(); });
  it("映画の作風のおまかせの切り替えは、黒を挟まない", () => { const p = film(Array.from({ length: 6 }, () => ({ recipe: "statement", beats: 6, slots: slots("statement") })), { style: "cinema" }).project; expect(p.scenes.some((s) => s.trans?.type === "dip")).toBe(false); });
  it("切り替わった後、数字が遅れて出る場面を見つける", () => { const n = (delay: number) => film([{ dur: 3, layers: cup() }, { dur: 3, layers: [{ id: "h", type: "text", text: "残り時間", x: 960, y: 200, size: 80 }, { id: "r", type: "shape", shape: "ellipse", x: 960, y: 560, w: 900, h: 900, fill: null, stroke: { color: "$a", w: 10 } }, { id: "k", type: "shape", shape: "rect", x: 960, y: 980, w: 90, h: 30 }, { id: "n", type: "text", text: "180", x: 960, y: 560, size: 420, in: { type: "stamp", dur: 0.35, delay } }] }, ...rest]).project; expect(kinds(n(0.5), 1)).toContain("hollow"); expect(kinds(n(0), 1)).not.toContain("hollow"); });
});
