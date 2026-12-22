import { describe, expect, it } from "vitest";
import { MOVE_REFS } from "../../src/ai/moves";
import { applyStory, storyProject } from "../../src/ai/story";
import { LAYER_DOC, storyGuide } from "../../src/ai/catalog";
import { CHART_SAMPLES } from "../../src/app/samples";
import { morphAt, PATHS, pointAt, type Poly } from "../../src/engine/path";
import { CHARTS, LOOPS, MOVES, sanitize, TEXT_ANIMS, TRANS } from "../../src/engine/sanitize";
import type { Layer, Project, ShapeLayer } from "../../src/engine/types";
import { RECIPES } from "../../src/kit/recipes";
import { STYLES } from "../../src/kit/styles";

const proj = (layers: unknown[], scene: Record<string, unknown> = {}) => ({ name: "x", w: 1920, h: 1080, fps: 30, scenes: [{ id: "s", dur: 3, bg: "$bg", layers, ...scene }] });
const read = (l: Record<string, unknown>, scene = {}) => { const r = sanitize(proj([{ id: "a", x: 0, y: 0, ...l }], scene)); return { l: r.project.scenes[0]!.layers[0] as Layer & Record<string, any>, s: r.project.scenes[0]!, n: r.notes }; };
/** 折れ線を等間隔の点にする（ブラウザーの中では SVG の計算で作る物の代わり） */
const poly = (pts: [number, number][], n = 200): Poly => { const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1])), L = seg.reduce((a, b) => a + b, 0), x = new Float32Array(n + 1), y = new Float32Array(n + 1); for (let k = 0; k <= n; k++) { let d = (L * k) / n, i = 0; while (i < seg.length - 1 && d > seg[i]!) d -= seg[i++]!; const f = d / seg[i]!, A = pts[i]!, B = pts[i + 1]!; x[k] = A[0] + (B[0] - A[0]) * f; y[k] = A[1] + (B[1] - A[1]) * f; } return { x, y, n, L }; };
describe("道に沿う", () => {
  const p = poly([[0, 0], [100, 0], [100, 100]]);
  it("始まり・途中・終わりの位置と向き", () => {
    const a = pointAt(p, 0), m = pointAt(p, 0.25), z = pointAt(p, 1), v = pointAt(p, 0.9); expect([a.x, a.y]).toEqual([0, 0]); expect(m.x).toBeCloseTo(50, 1); expect(m.y).toBeCloseTo(0, 1); expect(z.x).toBeCloseTo(100, 1); expect(z.y).toBeCloseTo(100, 1); expect(v.a).toBeCloseTo(Math.PI / 2, 2);
  });
  it("同じ速さで進み、両端の外は真っすぐ伸びる", () => { for (let i = 1; i < 9; i++) { if (i === 4) continue; const a = pointAt(p, i / 10), b = pointAt(p, (i + 1) / 10); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(20, 1); } expect(pointAt(p, -0.1).x).toBeCloseTo(-20, 1); expect(pointAt(p, 1.1).y).toBeCloseTo(120, 1); });
  it("長さの無い道では止まったまま", () => expect(pointAt({ x: new Float32Array(3), y: new Float32Array(3), n: 2, L: 0 }, 0.5)).toEqual({ x: 0, y: 0, a: 0 }));
  it("用意した道の書き方が壊れていない", () => { for (const q of PATHS) expect(q.d(300), q.label).toMatch(/^M[-\d. ]+[A-Za-z][-\d. A-Za-z]+$/); });
});
describe("形が変わる", () => {
  const l = (o: Record<string, unknown> = {}) => ({ type: "shape", shape: "rect", w: 200, h: 200, morph: { to: ["star", "heart"], at: 0.5, hold: 0.5, dur: 0.5, ...o } }) as unknown as ShapeLayer;
  it("始まる前・途中・終わった後", () => { const s = l({ ease: "linear" }); expect(morphAt(s, 0)).toMatchObject({ i: 0, f: 0 }); const m = morphAt(s, 0.75); expect([m.i, m.j]).toEqual([0, 1]); expect(m.f).toBeGreaterThan(0); expect(m.f).toBeLessThan(1); const e = morphAt(s, 9); expect(e.f === 0 ? e.i : e.j).toBe(2); });
  it("くり返しは最初の形に戻る", () => { const s = l({ loop: true }), seen = new Set<number>(); for (let t = 0; t < 12; t += 0.1) { const m = morphAt(s, t); seen.add(m.f < 0.5 ? m.i : m.j); } expect([...seen].sort()).toEqual([0, 1, 2]); });
});
describe("増やした欄の検査", () => {
  it("正しい書き方はそのまま通る", () => {
    for (const l of [{ type: "text", text: "あ", size: 80, tloop: { type: "wave", amt: 1 }, curve: { type: "arc", amt: 0.5 }, weight: [{ t: 0, v: 100 }, { t: 1, v: 900 }] }, { type: "shape", shape: "rect", w: 10, h: 10, morph: { to: ["star"], at: 0, hold: 1, dur: 1 }, along: { d: "M0 0L9 9", p: [{ t: 0, v: 0 }, { t: 1, v: 1 }], turn: true }, stop: { fps: 8, jit: 1 }, drag: { amt: 1 }, cycle: { type: "pingpong", dur: 1 } }]) { const r = read(l); expect(r.n).toEqual([]); for (const k of Object.keys(l)) expect(r.l[k], k).toBeDefined(); }
    const s = read({ type: "shape", shape: "rect", w: 9, h: 9 }, { step: 12, cam: { dof: 1, focus: 0.4, dolly: [{ t: 0, v: 0 }, { t: 1, v: 1 }] } }); expect(s.n).toEqual([]); expect(s.s.step).toBe(12); expect(s.s.cam).toMatchObject({ dof: 1, focus: 0.4 });
  });
  it("おかしな値は、直すか捨てる", () => { const r = read({ type: "text", text: "あ", size: 80, tloop: { type: "zzz" }, curve: { type: "zzz" }, in: { type: "zzz" }, cycle: { type: "pingpong", dur: -3 }, stop: { fps: "x" } }); expect(JSON.stringify(r.l)).not.toMatch(/zzz|NaN/); expect(r.n.length).toBeGreaterThan(0); });
  it("動き・入り方の名前がすべて通る", () => { for (const m of MOVES) expect(read({ type: "shape", shape: "rect", w: 9, h: 9, in: { type: m } }).n, m).toEqual([]); for (const m of LOOPS) expect(read({ type: "shape", shape: "rect", w: 9, h: 9, loop: { type: m } }).n, m).toEqual([]); for (const m of TEXT_ANIMS) expect(read({ type: "text", text: "あ", size: 9, tin: { type: m } }).n, m).toEqual([]); });
  for (const [k, o] of Object.entries(CHART_SAMPLES)) it(`グラフ ${k} の見本は直しなしで通る`, () => { expect((CHARTS as readonly string[]).includes(k)).toBe(true); const r = read({ type: "chart", kind: k, w: 900, h: 500, ...o }); expect(r.n).toEqual([]); expect(r.l.data.length).toBe(o!.data!.length); });
});
describe("番号の表", () => {
  it("番号は重ならず、書いてある型・作風・入り方は実在する", () => {
    expect(new Set(MOVE_REFS.map((m) => m.n)).size).toBe(MOVE_REFS.length); const R = new Set(RECIPES.map((r) => r.id)), S = new Set(STYLES.map((s) => s.id));
    for (const m of MOVE_REFS) { expect(m.n).toBeGreaterThan(0); expect(m.n).toBeLessThanOrEqual(264); for (const x of m.r?.split(" ") ?? []) expect(R.has(x), `#${m.n} ${x}`).toBe(true); if (m.s) expect(S.has(m.s), `#${m.n} ${m.s}`).toBe(true); for (const x of m.t?.match(/[a-zA-Z]+/g) ?? []) if (x !== "shape") expect(TRANS.includes(x) || x === "star", `#${m.n} ${x}`).toBe(true); }
  });
});
describe("Claude への書き方", () => {
  it("入り方・型・作風の名前が、全部のっている", () => { const g = storyGuide(), L = LAYER_DOC; for (const t of TRANS) expect(g.includes(t), t).toBe(true); for (const r of RECIPES) expect(g.includes(r.id), r.id).toBe(true); for (const s of STYLES) expect(g.includes(s.id), s.id).toBe(true); for (const k of ["along", "morph", "curve", "tloop", "cycle", "stop{", "drag{", "dolly", ...CHARTS]) expect(L.includes(k), k).toBe(true); });
  it("台本の say と入り方の形が、場面まで届く", () => { const { project: p } = storyProject({ name: "x", style: "pop", scenes: [{ recipe: "title", slots: { title: "あ" } }, { recipe: "list", slots: { title: "い" }, say: "母：おはよう", trans: { type: "iris", shape: "heart" } }] } as never) as { project: Project }; expect(p.scenes[1]!.say).toBe("母：おはよう"); expect(JSON.stringify(p.scenes.map((s) => s.trans))).toContain("heart"); expect(typeof applyStory).toBe("function"); });
});
