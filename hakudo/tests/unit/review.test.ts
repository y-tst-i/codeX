import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyStory, readStory, storyProject, toStory } from "../../src/ai/story";
import { mixdown } from "../../src/audio/mix";
import { cueTimes, dipTimes, isStage, project as cast } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import type { Project, ShapeLayer } from "../../src/engine/types";
import { DEEP } from "../../src/kit/depth";
import { inspect } from "../../src/kit/inspect";
import { recipeOf } from "../../src/kit/recipes";
import { STYLES } from "../../src/kit/styles";

const open = (f: string): Project => storyProject(readStory(JSON.parse(readFileSync(f, "utf8"))).story).project;
const slots = (id: string) => Object.fromEntries(recipeOf(id)!.slots.map((s) => [s.k, s.def]));
const film = (scenes: object[], o: object = {}): Project => storyProject(readStory({ name: "t", style: "swiss", bpm: 120, scenes, ...o }).story).project;

describe("自動の見直し", () => {
  it("わざと悪くした例の、小ささ・短さ・はみ出し・数字の切れ・残した物の重なりを全部見つける", () => {
    const F = inspect(open("work/review/warui.json")), k = (n: number) => F.filter((f) => f.i === n - 1).map((f) => f.kind);
    expect(k(1)).toEqual(expect.arrayContaining(["small", "out"])); expect(k(2)).toContain("short"); expect(k(3)).toContain("count"); expect(k(6)).toContain("overlap"); expect(F[0]!.sev).toBe(3);
    // 自分で足した字も計算に入っている
    expect(F.some((f) => f.text?.startsWith("花束を") && f.kind === "out")).toBe(true); expect(F.some((f) => f.text?.startsWith("駐車場") && f.kind === "small")).toBe(true);
  });
  it("よくできた見本には、直すほどの指摘を出さない", () => { for (const f of ["bakery", "walk"]) expect(inspect(open(`skill/examples/${f}.json`)).filter((x) => x.sev > 1).map((x) => x.msg)).toEqual([]); });
  it("空の場面・絵だけの場面・奇妙な値でも止まらない", () => { for (const s of [[], [{ type: "shape", shape: "rect", x: 1, y: 1, w: 0, h: 0 }], [{ type: "text", text: "", x: 0, y: 0 }], [{ type: "text", text: "あ", size: 0 }]]) expect(() => inspect(film([{ dur: 0.3, layers: s }, { recipe: "number", beats: 1, slots: slots("number") }]))).not.toThrow(); });
  it("ひと言ずつの型は、どの作風でも、囲んだ言葉の色が地と同じにならない", () => {
    for (const st of STYLES) { const s = film([{ recipe: "words", slots: { items: ["*あ*", "*い*", "*う*", "*え*", "*お*"] } }], { style: st.id }).scenes[0]!, T = s.layers.filter((l) => l.type === "text" && /[あ-お]/.test(l.text)); expect(T.length).toBe(5); T.slice(1).forEach((l) => { const b = s.layers.filter((q) => q.type === "shape" && q.start === l.start && q.depth === 0)[0] as ShapeLayer | undefined; if (b && l.type === "text" && l.em?.color) expect(`${st.id} ${String(l.em.color)}`).not.toBe(`${st.id} ${String(b.fill)}`); }); }
  });
});

describe("奥行きの飾り", () => {
  // ふちに付いた地の飾り（すみの塊・丸）が、カメラの動きでふちから離れ、主役のそばを漂わないこと
  for (const [w, h] of [[1920, 1080], [1080, 1920]] as const) it(`ふちの飾りは、ふちから離れない（${w}×${h}・全部の作風）`, () => {
    const bad: string[] = [], F = (40 / 36) * Math.max(w, h), num = (v: unknown): v is number => typeof v === "number"; let seen = 0;
    for (const st of STYLES) for (let g = 0; g < 3; g++) { const p = film(DEEP.map((r) => ({ recipe: r, slots: slots(r), ground: g })), { style: st.id, w, h }); for (const s of p.scenes) { if (!isStage(s)) continue;
      for (const l of s.layers.slice(0, s.layers.findIndex((q) => q.type === "text"))) {
        if ((l.type !== "shape" && l.type !== "solid") || l.depth === 0 || l.parent || l.tag === "hero" || (l.type === "shape" && (l.shape === "hill" || l.shape === "line"))) continue; const q = l as ShapeLayer; if (!num(q.x) || !num(q.y) || !num(q.w) || !num(q.h) || (q.z !== undefined && !num(q.z))) continue;
        const Z = q.z ?? F * (1 / Math.max(0.05, q.depth ?? 1) - 1), k = (F + (Z as number)) / F, x0 = q.x - q.w * (q.ax ?? 0.5), y0 = q.y - q.h * (q.ay ?? 0.5), x1 = x0 + q.w, y1 = y0 + q.h; if (/b$/.test(q.id) || (x0 > 2 && y0 > 2 && x1 < w - 2 && y1 < h - 2)) continue; seen++;
        for (let t = 0; t < s.dur; t += 0.2) { const c = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => cast(p, s, w / 2 + (x! - w / 2) * k, h / 2 + (y! - h / 2) * k, Z as number, t, t, {} as never)), X = c.map((v) => v.x), Y = c.map((v) => v.y), off = Math.max(x0 < 2 ? Math.min(...X) : 0, y0 < 2 ? Math.min(...Y) : 0, x1 > w - 2 ? w - Math.max(...X) : 0, y1 > h - 2 ? h - Math.max(...Y) : 0); if (off > 12 && Math.max(...X) > 0 && Math.max(...Y) > 0 && Math.min(...X) < w && Math.min(...Y) < h) { bad.push(`${st.id} ${g} ${s.recipe!.id} ${l.id} ${t.toFixed(1)}秒 ${Math.round(off)}px`); break; } }
      } } }
    expect(seen).toBeGreaterThan(5); expect(bad).toEqual([]);
  });
});

describe("見せ場の音", () => {
  const p = film([{ recipe: "title", beats: 8, slots: slots("title") }, { recipe: "number", beats: 8, slots: slots("number"), accent: true }]), s = p.scenes[1]!;
  it("true と書けば、いちばん強い音の所に付き、重い音と高い音が重なる", () => { expect(s.accent?.low).toBeTruthy(); const T = 4 + s.accent!.t!, near = cueTimes(p).filter((c) => Math.abs(c.at - T) < 0.03); expect(near.map((c) => c.sound)).toEqual(expect.arrayContaining([s.accent!.low, "k_metal"])); expect(near.filter((c) => c.sound === s.accent!.low)).toHaveLength(1); expect(dipTimes(p)[0]).toMatchObject({ gap: true, to: 0 }); expect(sanitize(JSON.parse(JSON.stringify(p))).project.scenes[1]!.accent).toEqual(s.accent); });
  it("台本の行き来で残り、false で外せる", () => { const t = toStory(p); expect(t.scenes[1]!.accent).toEqual(s.accent); expect(applyStory(p, readStory(t).story).scenes[1]!.accent).toEqual(s.accent); const off = { ...t, scenes: t.scenes.map((x) => ({ ...x, accent: false })) }; expect(applyStory(p, readStory(off).story).scenes[1]!.accent).toBeUndefined(); expect(dipTimes(film([{ recipe: "title", slots: slots("title") }]))).toEqual([]); });
  it("直前は音が消え、当たった後は曲が下がって戻る", () => {
    const n = 48000 * 4, tone = (f: number) => Float32Array.from({ length: n }, (_, i) => Math.sin((i * f * Math.PI * 2) / 48000) * 0.3), S = { pcm: () => ({ ch: [tone(220)], sr: 48000 }), sfx: () => ({ ch: [new Float32Array(48000).fill(0).map((_, i) => (i < 24000 ? 0.05 * Math.sin(i / 9) : 0))], sr: 48000, sync: 0.4 }) }, a = { bpm: 120, sfx: [], voice: [], bgm: { src: "a", fadeOut: 0 } };
    const m = mixdown({ ...a, dips: [{ t: 1.7, dur: 0.3, to: 0, gap: true }, { t: 2, dur: 0.5, to: 0.55 }] }, 4, S, 0, [{ t: 2, sound: "x" }]), r = (x: number, y: number) => Math.sqrt(m.ch[0].slice(x * 48000, y * 48000).reduce((q, v) => q + v * v, 0) / ((y - x) * 48000)); expect(r(1.72, 1.98)).toBeLessThan(0.001); expect(r(2.1, 2.45) / r(1, 1.5)).toBeGreaterThan(0.45); expect(r(2.1, 2.45) / r(1, 1.5)).toBeLessThan(0.7); expect(r(3.2, 3.8) / r(1, 1.5)).toBeGreaterThan(0.97);
  });
});
