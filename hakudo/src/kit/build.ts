import { DEFAULT_PALETTE } from "../engine/sanitize";
import { uid } from "../engine/rng";
import type { Layer, Project, Scene, SfxCue, Transition } from "../engine/types";
import type { C, Ground, Style } from "./core";
import { keys } from "./core";
import { RECIPES, recipeOf } from "./recipes";
import { styleOf } from "./styles";

export interface SceneSpec {
  recipe?: string; slots?: Record<string, unknown>;
  /** 長さ。拍で書くと音楽に合う */
  beats?: number; dur?: number;
  /** 地の種類（作風ごとに3〜5種類） */
  ground?: number;
  trans?: Transition | "auto" | "cut"; name?: string; note?: string;
  /** 型に足す・型を使わずに直接置くレイヤー */
  layers?: Layer[]; bg?: Scene["bg"]; cam?: Scene["cam"]; fx?: Scene["fx"];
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
  const scene: Scene = {
    id, dur, name: sp.name ?? r?.label ?? "場面", bg: sp.bg ?? g.bg,
    layers: [...g.layers, ...res.layers, ...(sp.layers ?? []), ...(st.trim?.(c, g, i) ?? [])],
    cam: sp.cam ?? { zoom: keys([0, 1, "linear"], [20, 1.16]), ...(st.id === "cinema" ? { hand: 0.35 } : {}), ...(res.scene?.cam ?? {}) },
    ...(sp.fx ? { fx: sp.fx } : {}), ...(sp.note ? { note: sp.note } : {}), ...(r ? { recipe: { id: r.id, slots: { ...slots, _ground: gi } } } : {})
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
  return {
    hakudo: 1, id, name: sp.name, w, h, fps: sp.fps ?? 30, seed: 7, style: st.id, palette: { ...DEFAULT_PALETTE, ...st.palette, ...sp.palette }, fonts: { ...st.fonts, ...sp.fonts }, scenes, overlays: [], finish: structuredClone(sp.finish ?? st.finish),
    audio: { bpm, beat0: 0, sfx, voice: [], ...(sp.song ? { bgm: { src: sp.song, fadeOut: 1.4 } } : {}) }, captions: [], capStyle: sp.capStyle ?? {}, assets: []
  };
}
/** 型の中身・画面の比率・作風を変えて組み直す。型を使っていない場面はそのまま返す */
export function rebuildScene(p: Project, sc: Scene, i: number, over: { slots?: Record<string, unknown>; w?: number; h?: number; style?: string } = {}): { scene: Scene; sfx: SfxCue[] } | null {
  if (!sc.recipe || !recipeOf(sc.recipe.id)) return null;
  const { _ground, ...slots } = { ...sc.recipe.slots, ...over.slots } as Record<string, unknown>;
  const r = buildScene({ w: over.w ?? p.w, h: over.h ?? p.h, style: over.style ?? p.style ?? "swiss", bpm: p.audio.bpm }, { recipe: sc.recipe.id, slots, dur: sc.dur, ground: Number(_ground) || 0, trans: over.style ? "auto" : sc.trans ?? "cut", name: sc.name, note: sc.note }, i, sc.id);
  return r;
}
export { RECIPES, recipeOf };
