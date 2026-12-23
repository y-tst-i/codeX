import { DEFAULT_PALETTE } from "../engine/sanitize";
import { uid } from "../engine/rng";
import type { Layer, Project, Scene, SfxCue, Transition } from "../engine/types";
import type { C, Ground, Style } from "./core";
import { keys } from "./core";
import { deepen } from "./depth";
import { RECIPES, recipeOf } from "./recipes";
import { styleOf } from "./styles";

export interface SceneSpec {
  recipe?: string; slots?: Record<string, unknown>;
  /** 長さ。拍で書くと音楽に合う */
  beats?: number; dur?: number;
  /** 地の種類（作風ごとに3〜5種類） */
  ground?: number;
  /** 奥行きのカメラ。対応する型は、書かなければ付く。false で平らなまま（depth.ts） */
  deep?: boolean;
  trans?: Transition | "auto" | "cut"; /** 前の場面から残す物（kit/link.ts） */ link?: unknown; name?: string; note?: string; say?: string;
  /** 型に足す・型を使わずに直接置くレイヤー */
  layers?: Layer[]; tune?: Record<string, unknown>; bg?: Scene["bg"]; cam?: Scene["cam"]; fx?: Scene["fx"];
}
export interface Frame { w: number; h: number; style: string; bpm: number }

/** 型から1場面を組み立てる。sfx は場面に紐づいた時刻で返す */
export function buildScene(f: Frame, sp: SceneSpec, i: number, id = uid("s"), st: Style = styleOf(f.style)): { scene: Scene; sfx: SfxCue[] } {
  const b = 60 / f.bpm, r = sp.recipe ? recipeOf(sp.recipe) : undefined, dur = sp.dur ?? (sp.beats ?? r?.beats ?? 8) * b, U = Math.min(f.w, f.h);
  let n = 0; const sfx: SfxCue[] = [];
  const c: C = {
    w: f.w, h: f.h, U, P: f.h > f.w * 1.05, M: U * 0.075, b, dur, S: st, i, seed: i + 1,
    L: ((type: string, o: object) => { const q = { id: `${id}_${++n}`, type, ...o } as Record<string, unknown>; for (const k of Object.keys(q)) if (q[k] === undefined) delete q[k]; return q; }) as unknown as C["L"],
    sfx: (t, sound, vol = 1, o = {}) => { if (t < dur - 0.05) sfx.push({ id: `${id}_c${sfx.length + 1}`, sc: id, t: Math.max(0, +t.toFixed(3)), sound, ...(vol === 1 ? {} : { vol: +vol.toFixed(2) }), ...o }); }
  };
  const gi = sp.ground ?? r?.ground ?? i, g: Ground = st.ground(c, gi);
  const slots = { ...Object.fromEntries((r?.slots ?? []).map((s) => [s.k, s.def])), ...(sp.slots ?? {}) };
  const out = r ? r.build(c, g, slots as never) : [], res = Array.isArray(out) ? { layers: out, scene: {} as Partial<Scene> } : out;
  const trim = st.trim?.(c, g, i) ?? [], D = r && sp.deep !== false ? deepen(c, r.id, g, g.layers, res.layers, trim) : null;
  const scene: Scene = {
    id, dur, name: sp.name ?? r?.label ?? "場面", bg: sp.bg ?? g.bg,
    layers: [...(D?.back ?? g.layers), ...(D?.body ?? res.layers), ...(sp.layers ?? []), ...(D?.trim ?? trim)],
    cam: sp.cam ?? { zoom: keys([0, 1, "linear"], [20, 1.16]), ...(st.id === "cinema" ? { hand: 0.35 } : {}), ...(res.scene?.cam ?? {}), ...(D?.cam ?? {}) },
    ...(D ? { air: D.air } : {}),
    ...(st.step ? { step: st.step } : {}), ...(sp.fx ? { fx: sp.fx } : {}), ...(sp.note ? { note: sp.note } : {}), ...(sp.say ? { say: sp.say } : {}), ...(r ? { recipe: { id: r.id, slots: { ...slots, _ground: gi }, at: { w: f.w, h: f.h, dur, bpm: f.bpm, style: st.id, i, ...(D ? { deep: true } : {}) } } } : {})
  };
  const tr = sp.trans === "auto" || (sp.trans === undefined && i > 0) ? st.trans[(i - 1 + st.trans.length) % st.trans.length] : sp.trans === "cut" ? undefined : sp.trans;
  if (tr && tr.type !== "cut" && i > 0) {
    scene.trans = { ...tr }; const d = tr.dur ?? 0.6, at = d * (0.5 - (tr.lead ?? 0));
    sfx.unshift({ id: `${id}_c0`, sc: id, t: +at.toFixed(3), sound: st.s.trans[(i - 1) % st.s.trans.length]!, vol: 0.7 });
  }
  return { scene, sfx };
}
export interface ProjectSpec { name: string; style: string; w?: number; h?: number; fps?: number; bpm?: number; palette?: Partial<Project["palette"]>; fonts?: Partial<Project["fonts"]>; scenes: SceneSpec[]; finish?: Project["finish"]; capStyle?: Project["capStyle"]; song?: string }
/** 場面の並びから、そのまま描けるプロジェクトを作る */
export function buildProject(sp: ProjectSpec, id = uid("p")): Project {
  const st = styleOf(sp.style), w = sp.w ?? 1920, h = sp.h ?? 1080, bpm = sp.bpm ?? st.bpm, scenes: Scene[] = [], sfx: SfxCue[] = [];
  sp.scenes.forEach((s, i) => { const r = buildScene({ w, h, style: st.id, bpm }, s, i, `s${i + 1}`, st); scenes.push(r.scene); sfx.push(...r.sfx); });
  // 最後の場面は、文字も絵も出たままで終わる（再生が終わった後に残る絵になるため）
  const z = scenes.length > 1 ? scenes[scenes.length - 1] : undefined; if (z?.recipe) for (const l of z.layers) { delete l.out; if (l.type === "text") delete l.tout; }
  return {
    hakudo: 1, id, name: sp.name, w, h, fps: sp.fps ?? 30, seed: 7, style: st.id, palette: { ...DEFAULT_PALETTE, ...st.palette, ...sp.palette }, fonts: { ...st.fonts, ...sp.fonts }, scenes, overlays: [], finish: structuredClone(sp.finish ?? st.finish),
    audio: { bpm, beat0: 0, sfx, voice: [], ...(sp.song ? { bgm: { src: sp.song, fadeOut: 1.4, fit: true } } : {}) }, captions: [], capStyle: sp.capStyle ?? {}, assets: []
  };
}
export interface Over { slots?: Record<string, unknown>; w?: number; h?: number; style?: string; dur?: number; bpm?: number; i?: number; deep?: boolean }
/** 型の中身・画面の比率・作風・長さを変えて組み直す（手で直した所は残らない。残すのは edit.ts の rebuildKeep） */
export function rebuildScene(p: Project, sc: Scene, i: number, over: Over = {}, exact = false): { scene: Scene; sfx: SfxCue[] } | null {
  if (!sc.recipe || !recipeOf(sc.recipe.id)) return null;
  const { _ground, ...slots } = { ...sc.recipe.slots, ...over.slots } as Record<string, unknown>, at = exact ? sc.recipe.at : undefined;
  const style = over.style ?? at?.style ?? p.style ?? "swiss", dur = over.dur ?? at?.dur ?? sc.dur, k = over.i ?? at?.i ?? i;
  return buildScene({ w: over.w ?? at?.w ?? p.w, h: over.h ?? at?.h ?? p.h, style, bpm: over.bpm ?? at?.bpm ?? p.audio.bpm }, { recipe: sc.recipe.id, slots, dur, deep: over.deep ?? sc.recipe.at?.deep === true, ground: Number(_ground) || 0, trans: over.style && over.style !== p.style ? "auto" : sc.trans ?? "cut", name: sc.name, note: sc.note, say: sc.say }, k, sc.id);
}
export { RECIPES, recipeOf };
