import { describe, expect, it } from "vitest";
import { readStory, storyProject } from "../../src/ai/story";
import { val } from "../../src/engine/ease";
import { project } from "../../src/engine/render";
import type { Env, ImageLayer, Layer, Project, TextLayer } from "../../src/engine/types";
import { buildProject } from "../../src/kit/build";
import { inspect } from "../../src/kit/inspect";
import { STYLES } from "../../src/kit/styles";
import { hollow, travel } from "../../src/kit/watch";

const NO = { beat: () => ({ since: 1, index: 0, len: 0.5 }), band: () => 0 } as unknown as Env;
const mk = (recipe: string, slots: Record<string, unknown> = {}, w = 1920, h = 1080, style = "swiss", beats?: number): Project => buildProject({ name: "t", style, w, h, scenes: [{ recipe, slots, ...(beats ? { beats } : {}) }] }, "p");
const L = (p: Project): Layer[] => p.scenes[0]!.layers;
const at = (p: Project, l: Layer, t: number): { x: number; y: number; k: number } => { const u = t - (l.start ?? 0); return project(p, p.scenes[0]!, val(l.x, u, 0), val(l.y, u, 0), val(l.z, u, 0), t, t, NO); };
const SIZES = [[1920, 1080], [1080, 1920], [1080, 1080], [2560, 1080]] as const;

describe("カメラが芝居をする型", () => {
  it("地は画面に貼り付き、作風の飾りの絵は入らない", () => {
    for (const id of ["spread", "app", "behind"]) for (const s of STYLES) { const ls = L(mk(id, {}, 1920, 1080, s.id)); for (const l of ls) expect(l.depth === 0 || l.z !== undefined || !!l.parent, `${id} ${s.id} ${l.id} ${l.type}`).toBe(true); expect(ls.length).toBeLessThanOrEqual(400); }
  });
  it("検査で、直す・たぶん直すが出ない（全部の作風と大きさ）", () => {
    for (const [id, sl] of [["spread", {}], ["app", {}], ["app", { frame: "browser" }], ["behind", {}], ["behind", { v: "1" }]] as const) for (const [w, h] of SIZES) for (const s of STYLES) expect(inspect(mk(id, sl, w, h, s.id)).filter((f) => f.sev > 1).map((f) => `${id} ${w}x${h} ${s.id} ${f.msg}`)).toEqual([]);
  });
  it("弱い3つ：カメラが動き、切り替わってすぐ真ん中に見る物があり、真っ黒を挟まない", () => {
    for (const [id, sl] of [["spread", {}], ["app", {}], ["app", { frame: "browser" }], ["behind", { src: "x" }]] as const) for (const [w, h] of SIZES) for (const s of STYLES) { const p = buildProject({ name: "t", style: s.id, w, h, scenes: [{ recipe: "statement", slots: {} }, { recipe: id, slots: sl }] }, "p"), at0 = `${id} ${w}x${h} ${s.id}`; expect(travel(p, 1), `${at0} 動き`).toBeGreaterThanOrEqual(0.12); expect(hollow(p, 1), `${at0} 空き`).toBeLessThanOrEqual(0.5); }
  });
  it("3段で広がる：最初の1枚が画面を覆い、9枚が収まり、最後は画面の外まで続く", () => {
    for (const [w, h] of SIZES) {
      const p = mk("spread", {}, w, h), ls = L(p), hero = ls.find((l) => l.tag === "hero" && l.type === "shape") as Layer & { w: number; h: number }, a = at(p, hero, 0.2); expect(hero.w * a.k).toBeGreaterThanOrEqual(w); expect(hero.h * a.k).toBeGreaterThanOrEqual(h);
      const near = ls.filter((l) => l.type === "shape" && /^item/.test(l.tag ?? "")); expect(near.length).toBe(8); const t = p.scenes[0]!.dur * 0.55; for (const l of near) { const q = at(p, l, t); expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(w); expect(q.y).toBeGreaterThan(0); expect(q.y).toBeLessThan(h * 0.8); }
      const wall = ls.filter((l) => l.type === "shape" && l.tag === "wall").map((l) => at(p, l, p.scenes[0]!.dur - 0.2)); expect(wall.length).toBe(212) /* 9枚の後に、20倍を超える数が続く */; expect(Math.min(...wall.map((q) => q.x))).toBeLessThan(w * 0.1); expect(Math.max(...wall.map((q) => q.x))).toBeGreaterThan(w * 0.9);
    }
  });
  it("3段で広がる：9枚は全部ちがい、壁では同じ札が隣り合わない", () => {
    const N = Array.from({ length: 9 }, (_, i) => `札${i}`), ls = L(mk("spread", { items: N })).filter((l): l is TextLayer => l.type === "text" && N.includes(l.text)); expect(ls.length).toBe(99); expect(new Set(ls.filter((l) => l.tag !== "wall").map((l) => l.text)).size).toBe(9);
    const X = [...new Set(ls.map((l) => Math.round(val(l.x, 0, 0))))].sort((a, b) => a - b), Y = [...new Set(ls.map((l) => Math.round(val(l.y, 0, 0))))].sort((a, b) => a - b), g = new Map(ls.map((l) => [`${X.indexOf(Math.round(val(l.x, 0, 0)))},${Y.indexOf(Math.round(val(l.y, 0, 0)))}`, l.text])); expect(g.size).toBe(99);
    for (const [k, v] of g) { const [x, y] = k.split(",").map(Number) as [number, number]; expect(g.get(`${x + 1},${y}`)).not.toBe(v); expect(g.get(`${x},${y + 1}`)).not.toBe(v); }
  });
  it("3段で広がる：絵が1枚でも、名前だけでも、短くしても組める", () => {
    for (const s of [{ pics: ["a"], items: [] }, { items: ["ひとつ"] }, { items: [], one: "", nine: "", all: "" }, { pics: Array.from({ length: 20 }, (_, i) => `p${i}`) }]) for (const b of [4, 8, 16, 32]) { const p = mk("spread", s, 1920, 1080, "pop", b); expect(L(p).length).toBeLessThanOrEqual(400); expect(JSON.stringify(p)).not.toContain("null"); const z = p.scenes[0]!.cam!.z as { t: number }[]; for (let i = 1; i < z.length; i++) expect(z[i]!.t, `${b}拍`).toBeGreaterThanOrEqual(z[i - 1]!.t); }
  });
  it("アプリの操作：結果が出た後は寄り、名前・補足・知らせがスマホでも読める大きさになる。横の言葉は残る", () => {
    for (const [w, h, lim] of [[1920, 1080, 0.045], [1080, 1920, 0.042], [1080, 1080, 0.03]] as const) { const p = mk("app", {}, w, h, "kami"), f = (t: string) => L(p).find((l) => l.type === "text" && l.text === t)! as TextLayer, U = Math.min(w, h), end = p.scenes[0]!.dur - 0.3, px = (l: TextLayer, t: number) => val(l.size, 0, 0) * at(p, l, t).k; for (const t of ["川べりの席", "10時"]) expect(px(f(t), f("予約できました").start! - 0.3) / U, `${w}x${h} ${t}`).toBeGreaterThan(lim); expect(px(f("予約できました"), end) / U, `${w}x${h} 知らせ`).toBeGreaterThan(lim * 1.35); expect(f("行きたい日を、\n入れるだけ。").depth, `${w}x${h}`).toBe(0); }
  });
  it("アプリの操作：打つ → 押す → 結果 → 知らせ の順に出て、知らせは終わる前に読める", () => {
    for (const b of [8, 14, 24]) for (const frame of ["phone", "browser"]) { const p = mk("app", { frame, input: "カップ麺 しょうゆ", found: "見つかりました", done: "入れました", items: ["あ：1", "い：2"] }, 1920, 1080, "swiss", b), f = (t: string) => L(p).find((l) => l.type === "text" && l.text === t)! as TextLayer, on = (t: string) => f(t).start ?? 0; expect(on("カップ麺 しょうゆ")).toBeGreaterThan(0); expect(on("見つかりました")).toBeGreaterThan(on("カップ麺 しょうゆ")); expect(on("入れました")).toBeGreaterThan(on("い")); if (b >= 14) expect(p.scenes[0]!.dur - on("入れました")).toBeGreaterThan(1.2); }
    expect(L(mk("app", { done: "" })).some((l) => l.tag === "hero")).toBe(false);
  });
  it("絵のうしろに言葉：言葉は絵より奥、先に出て、後から絵が隠す", () => {
    const p = mk("behind", { src: "x", back: "y", word: "できたて" }), w = L(p).find((l) => l.tag === "behind")!, h = L(p).find((l) => l.tag === "hero")! as ImageLayer, b = L(p).find((l) => l.type === "image" && l.src === "y")!; expect(val(w.z, 0, 0)).toBeGreaterThan(val(h.z, 0, 0)); expect(val(b.z, 0, 0)).toBeGreaterThan(val(w.z, 0, 0)); expect(h.start).toBeGreaterThan(0.6); expect(h.fit).toBe("contain");
  });
  it("台本の pics は、素材の id の配列として受け取る", () => {
    const r = storyProject(readStory({ name: "t", style: "swiss", scenes: [{ recipe: "spread", slots: { pics: ["a", " b ", "", 3], items: ["い", "ろ"], fit: "contain" } }] }).story), s = r.project.scenes[0]!; expect(s.recipe!.slots.pics).toEqual(["a", "b", "3"]);
  });
});
