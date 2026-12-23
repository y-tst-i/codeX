import { describe, expect, it } from "vitest";
import { applyStory, readStory, storyProject, toStory } from "../../src/ai/story";
import { isKeyed, val } from "../../src/engine/ease";
import { isStage, project as cast } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import type { Num, Project, Scene, TextLayer } from "../../src/engine/types";
import { rebuildKeep } from "../../src/kit/edit";
import { DEEP } from "../../src/kit/depth";
import { recipeOf } from "../../src/kit/recipes";
import { STYLES } from "../../src/kit/styles";

const slots = (id: string) => Object.fromEntries(recipeOf(id)!.slots.map((s) => [s.k, s.def]));
const make = (style: string, w: number, h: number, o = {}): Project => storyProject(readStory({ name: "t", style, w, h, bpm: 120, scenes: DEEP.map((r) => ({ recipe: r, slots: slots(r), ...o })) }).story).project;
const wide = (s: string) => [...s].reduce((a, c) => a + (/[ -~]/.test(c) ? 0.62 : 1), 0);
const camAt = (s: Scene, k: "yaw" | "pitch" | "z", t: number) => val(s.cam?.[k] as Num | undefined, t, 0);

describe("奥行きのカメラ", () => {
  it("対応する型には書かなくても付き、false と書けば平らなまま", () => {
    const p = make("swiss", 1920, 1080), q = make("swiss", 1920, 1080, { deep: false }); expect(p.scenes.every((s) => isStage(s) && s.recipe?.at?.deep)).toBe(true); expect(q.scenes.some((s) => isStage(s) || s.air || s.recipe?.at?.deep)).toBe(false);
    expect(make("swiss", 1920, 1080).scenes[0]!.layers.map((l) => l.type)).toEqual(q.scenes[0]!.layers.map((l) => l.type)); expect(storyProject(readStory({ style: "swiss", scenes: [{ recipe: "quote", slots: slots("quote") }] }).story).project.scenes[0]!.recipe?.at?.deep).toBeUndefined();
  });
  // どの作風・どの向きでも、入り終わった後は、出ている字が全部画面に入っていて、傾きは5度以内
  for (const [w, h] of [[1920, 1080], [1080, 1920], [1080, 1080]] as const) it(`字が読める（${w}×${h}・全部の作風）`, () => {
    const bad: string[] = [];
    for (const st of STYLES) { const p = make(st.id, w, h); p.scenes.forEach((s, i) => { for (const u of [0.45, 0.6, 0.75, 0.95]) { const t = s.dur * u, yaw = Math.abs(camAt(s, "yaw", t)), pit = Math.abs(camAt(s, "pitch", t)); if (yaw > 6 || pit > 2) bad.push(`${st.id} ${DEEP[i]} ${u} 傾き ${yaw.toFixed(1)} ${pit.toFixed(1)}`);
      for (const l of s.layers) { if (l.type !== "text" || l.depth === 0 || l.parent || (l.start ?? 0) + (l.in?.delay ?? 0) + (l.tin?.delay ?? 0) > t - 0.6) continue; const q = l as TextLayer, L = q.text.replace("{n}", String(q.count?.to ?? "")).split("\n"), z0 = q.size as number; let a = Math.max(...L.map(wide)) * z0 * 0.94, b = L.length * z0; if (q.vertical) [a, b] = [b, a]; if (q.width) a = Math.min(a, q.width); if (q.height) b = Math.min(b, q.height);
        if (isKeyed(l.x) || isKeyed(l.y)) continue; const X = (l.x as number) - a * (l.ax ?? 0.5), Y = (l.y as number) - b * (l.ay ?? 0.5), F = (40 / 36) * Math.max(w, h), Z = val(l.z, t - (l.start ?? 0), 0), r = Array.isArray(l.z) ? l.z[l.z.length - 1]!.v : (l.z ?? 0), k = 1 + (r as number) / F;
        for (const [x, y] of [[X, Y], [X + a, Y], [X, Y + b], [X + a, Y + b]]) { const c = cast(p, s, w / 2 + (x! - w / 2) * k, h / 2 + (y! - h / 2) * k, Z, t, t, {} as never); if (c.x < -2 || c.x > w + 2 || c.y < -2 || c.y > h + 2) { bad.push(`${st.id} ${DEEP[i]} ${u}「${q.text}」 ${c.x.toFixed(0)},${c.y.toFixed(0)}`); break; } } } } }); }
    expect(bad).toEqual([]);
  });
  it("奥行きのない古い作品は、中身を直しても平らなまま。入れる・外すは手直しを残す", () => {
    const p = make("kami", 1920, 1080, { deep: false }), i = DEEP.indexOf("cards"), s = p.scenes[i]!; s.layers[s.layers.length - 1]!.rot = 7;
    const a = rebuildKeep(p, s, i, { slots: { title: "別の見出し" } })!.scene; expect(isStage(a)).toBe(false); expect(a.layers.at(-1)!.rot).toBe(7);
    const b = rebuildKeep(p, s, i, { deep: true })!.scene; expect(isStage(b)).toBe(true); expect(b.air).toBeDefined(); expect(b.layers.find((l) => l.rot === 7)?.z).toBeDefined(); const c = rebuildKeep({ ...p, scenes: p.scenes.map((x, j) => (j === i ? b : x)) }, b, i, { deep: false })!.scene; expect(isStage(c)).toBe(false); expect(c.air).toBeUndefined();
  });
  it("保存と台本の行き来で残る", () => {
    const p = make("pop", 1920, 1080), q = make("pop", 1920, 1080, { deep: false }); expect(sanitize(JSON.parse(JSON.stringify(p))).project.scenes[0]!.recipe!.at!.deep).toBe(true); expect(toStory(p).scenes[0]).not.toHaveProperty("deep"); expect(toStory(q).scenes[0]).toMatchObject({ deep: false });
    const s = toStory(q); expect(applyStory(q, readStory(s).story).scenes.some(isStage)).toBe(false); const on = { ...s, scenes: s.scenes.map((x, i) => (i === 2 ? { ...x, deep: true } : x)) }; expect(applyStory(q, readStory(on).story).scenes.map(isStage).indexOf(true)).toBe(2);
  });
});
