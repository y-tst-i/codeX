import { describe, expect, it } from "vitest";
import { LAYER_DOC, recipeDoc, storyGuide } from "../../src/ai/catalog";
import { project, isStage } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import { swarmBox } from "../../src/engine/swarm";
import type { Env, Scene, SwarmLayer } from "../../src/engine/types";
import { RECIPES } from "../../src/kit/recipes";

const mk = (layers: unknown[], scene: Record<string, unknown> = {}) => sanitize({ hakudo: 1, name: "x", w: 1920, h: 1080, fps: 30, scenes: [{ id: "s", dur: 4, bg: "$bg", layers, ...scene }] });
const env = { beat: () => ({ since: 1, index: 0, len: 0.5 }) } as unknown as Env;
const at = (s: Scene, X: number, Y: number, Z: number, t = 0) => project(mk([]).project, s, X, Y, Z, t, t, env);

describe("奥行きのカメラ", () => {
  const S = (cam: object): Scene => mk([{ id: "a", type: "shape", shape: "rect", z: 0 }], { cam }).project.scenes[0]!;
  it("z を書いた場面だけが、本物の遠近になる", () => {
    expect(isStage(mk([{ type: "text", text: "あ" }]).project.scenes[0]!)).toBe(false); expect(isStage(S({}))).toBe(true); expect(isStage(mk([{ type: "text", text: "あ" }], { cam: { yaw: 10 } }).project.scenes[0]!)).toBe(true);
  });
  it("ピントの面は等倍、奥は小さく中央に寄る", () => {
    const a = at(S({}), 1500, 800, 0), b = at(S({}), 1500, 800, 2000); expect([a.x, a.y, a.k]).toEqual([1500, 800, 1]); expect(b.k).toBeLessThan(1); expect(b.x).toBeGreaterThan(960); expect(b.x).toBeLessThan(1500);
  });
  it("前へ進むと大きく、横から見ると左右で大きさが変わる", () => {
    expect(at(S({ z: 500 }), 1500, 800, 0).k).toBeGreaterThan(1); const s = S({ yaw: 30 }), l = at(s, 300, 540, 0).k, r = at(s, 1600, 540, 0).k; expect(Math.abs(l - r)).toBeGreaterThan(0.1); expect(at(s, 960, 540, 0).x).toBeCloseTo(960, 3);
  });
  it("おかしな値は直す", () => { const c = S({ yaw: "x", pitch: 9999, lens: 0, z: 1e9 }).cam!; for (const k of ["yaw", "pitch", "lens", "z"] as const) expect(c[k] === undefined || Number.isFinite(c[k] as number)).toBe(true); });
});
describe("粒の群れ", () => {
  it("言葉・形をまとめて受け取り、数を範囲に収める", () => {
    const l = mk([{ type: "swarm", to: ["ひかる", { text: "名前", color: "$a" }, { shape: "heart" }, { nope: 1 }], n: 99999 }]).project.scenes[0]!.layers[0] as SwarmLayer;
    expect(l.to).toEqual([{ text: "ひかる" }, { text: "名前", color: "$a" }, { shape: "heart" }]); expect(l.n).toBe(6000); expect(swarmBox(l, mk([]).project)).toEqual({ w: 1536, h: 540 });
  });
  it("行き先が無くても壊れない", () => { const l = mk([{ type: "swarm" }]).project.scenes[0]!.layers[0] as SwarmLayer; expect(l.to.length).toBe(1); });
});
describe("外した部品", () => {
  it("人物・景色・物語の型は、型の一覧にも書き方の説明にも出ない", () => {
    expect(RECIPES.some((r) => r.id === "drama")).toBe(false); expect(RECIPES.length).toBe(69);
    for (const d of [LAYER_DOC, recipeDoc(), storyGuide()]) expect(d).not.toMatch(/actor|umbrella|platform|物語の一場面|駅のホーム/);
  });
  it("昔の作品に入っていても、知らせて読み飛ばす", () => { const r = mk([{ type: "actor", who: "suit" }, { type: "art", kind: "city" }, { type: "text", text: "残る" }]); expect(r.project.scenes[0]!.layers.map((l) => l.type)).toEqual(["text"]); expect(r.notes.length).toBeGreaterThan(0); });
});
