import { DEFAULT_PALETTE } from "../engine/sanitize";
import { uid } from "../engine/rng";
import type { Accent, Brand, Layer, Num, Project, Scene, SfxCue, Transition } from "../engine/types";
import type { C, Ground, Style } from "./core";
import { keys } from "./core";
import { ornament, READ, shown } from "./inspect";
import { brandStyle, fitWeight, readable, readableGround } from "./brand";
import { deepen } from "./depth";
import { RECIPES, recipeOf } from "./recipes";
import type { ShotSpec } from "./shot";
import { match, ROLES } from "./sound";
import { styleOf } from "./styles";

export interface SceneSpec {
  recipe?: string; slots?: Record<string, unknown>;
  /** 長さ。拍で書くと音楽に合う */
  beats?: number; dur?: number;
  /** 地の種類（作風ごとに3〜5種類） */
  ground?: number;
  /** 奥行きのカメラ。対応する型は、書かなければ付く。false で平らなまま（depth.ts） */
  deep?: boolean;
  trans?: Transition | "auto" | "cut"; /** 前の場面から残す物（kit/link.ts） */ link?: unknown; /** 見せ場の音の重ね方。true で、その場面のいちばん強い音の所に付く */ accent?: boolean | Accent; /** 見せ場の主役（kit/watch.ts） */ star?: Scene["star"]; /** わざと止める理由 */ still?: string; /** カメラの指示（kit/shot.ts） */ shot?: ShotSpec; name?: string; note?: string; say?: string;
  /** 型に足す・型を使わずに直接置くレイヤー */
  layers?: Layer[]; tune?: Record<string, unknown>; /** 会社のロゴをこの場面に出すか（書かなければ会社の設定どおり） */ logo?: boolean; bg?: Scene["bg"]; cam?: Scene["cam"]; fx?: Scene["fx"];
}
const last = (v: Num | undefined): number => (v === undefined ? 0 : typeof v === "number" ? v : v[v.length - 1]?.v ?? 0);
const heavy = (x: SfxCue): boolean => /^(hit|impact|boom|braam|kick|stamp)_/.test(x.sound);
/** その場面でいちばん強い、重い音。T を渡すと、その時刻の物だけを見る */
export const strongest = (l: SfxCue[], T?: number): SfxCue | undefined => l.filter((x) => (T === undefined ? heavy(x) || !l.some(heavy) : Math.abs(x.t - T) < 0.08 && heavy(x))).sort((p, q) => (q.vol ?? 1) - (p.vol ?? 1))[0];
/** 正方形で、左右に分けると言葉が切れる型。縦長と同じように上下に積む */
const STACKED = new Set("title3d ring venn circles pyramid cycle matrix list chat funnel radar gauge treemap explode app behind lyric viz info device product split stats steps flow price spread".split(" "));
export interface Frame { w: number; h: number; style: string; bpm: number; brand?: Brand }

/** 型から1場面を組み立てる。sfx は場面に紐づいた時刻で返す */
export function buildScene(f: Frame, sp: SceneSpec, i: number, id = uid("s"), st: Style = brandStyle(styleOf(f.style), f.brand)): { scene: Scene; sfx: SfxCue[] } {
  const b = 60 / f.bpm, r = sp.recipe ? recipeOf(sp.recipe) : undefined, dur = sp.dur ?? (sp.beats ?? r?.beats ?? 8) * b, U = Math.min(f.w, f.h), Q = f.h <= f.w * 1.05 && f.h > f.w * 0.85;
  let n = 0, sfx: SfxCue[] = [];
  const c: C = {
    w: f.w, h: f.h, U, P: f.h > f.w * 1.05 || (Q && STACKED.has(r?.id ?? "")), T: f.h > f.w * 1.5, Q, M: U * 0.075, b, dur, S: { ...st, s: { ...st.s, ...ROLES } }, i, seed: i + 1,
    L: ((type: string, o: object) => { const q = { id: `${id}_${++n}`, type, ...o } as Record<string, unknown>; for (const k of Object.keys(q)) if (q[k] === undefined) delete q[k]; return q; }) as unknown as C["L"],
    sfx: (t, sound, vol = 1, o = {}) => { if (t < dur - 0.05) sfx.push({ id: `${id}_c${sfx.length + 1}`, sc: id, t: Math.max(0, +t.toFixed(3)), sound, ...(vol === 1 ? {} : { vol: +vol.toFixed(2) }), ...o }); },
    ...(f.brand ? { brand: sp.logo === false || f.brand.logo?.show === "none" ? { ...f.brand, logo: undefined } : f.brand } : {})
  };
  const gi = sp.ground ?? r?.ground ?? i, g0 = st.ground(c, gi), g: Ground = f.brand ? readableGround(g0, st.palette) : g0;
  const slots = { ...Object.fromEntries((r?.slots ?? []).map((s) => [s.k, s.def])), ...(sp.slots ?? {}) };
  const out = r ? r.build(c, g, slots as never) : [], res = Array.isArray(out) ? { layers: out, scene: {} as Partial<Scene>, stage: false } : out;
  // 自分のカメラで動く舞台では、地は画面に貼り付ける。作風のすみに置く絵（太陽・雲・札など）は、題材と関係ないので外す
  if (res.stage) { const big = (l: Layer): boolean => l.type === "gen" || l.type === "adjust" || (l.type === "shape" && (!!l.repeat || (last(l.w) >= c.w * 0.9 && last(l.h) >= c.h * 0.9))); g.layers = g.layers.filter((l) => !l.parent && big(l)).map((l) => ({ ...l, depth: 0 })); }
  const trim = res.stage ? [] : st.trim?.(c, g, i) ?? [], D = r && sp.deep !== false ? deepen(c, r.id, g, g.layers, res.layers, trim) : null;
  const scene: Scene = {
    id, dur, name: sp.name ?? r?.label ?? "場面", bg: sp.bg ?? g.bg,
    layers: [...(D?.back ?? g.layers), ...(D?.body ?? res.layers), ...(sp.layers ?? []), ...(D?.trim ?? trim)],
    cam: sp.cam ?? { zoom: keys([0, 1, "linear"], [20, 1.16]), ...(st.id === "cinema" ? { hand: 0.35 } : {}), ...(res.scene?.cam ?? {}), ...(D?.cam ?? {}) },
    ...(D ? { air: D.air } : {}),
    ...(st.step ? { step: st.step } : {}), ...(sp.fx ? { fx: sp.fx } : {}), ...(sp.note ? { note: sp.note } : {}), ...(sp.star ? { star: sp.star } : {}), ...(sp.still ? { still: sp.still } : {}), ...(sp.logo !== undefined ? { logo: sp.logo } : {}), ...(sp.say ? { say: sp.say } : {}), ...(r ? { recipe: { id: r.id, slots: { ...slots, _ground: gi }, at: { w: f.w, h: f.h, dur, bpm: f.bpm, style: st.id, i, ...(D ? { deep: true } : {}) } } } : {})
  };
  if (f.brand) scene.layers = fitWeight(scene.layers, styleOf(f.style).fonts, st.fonts); if (f.brand) scene.layers = readable({ w: f.w, h: f.h, palette: st.palette, fonts: st.fonts, brand: f.brand, scenes: [scene] } as unknown as Project, 0).layers;
  const tr = sp.trans === "auto" || (sp.trans === undefined && i > 0) ? st.trans[(i - 1 + st.trans.length) % st.trans.length] : sp.trans === "cut" ? undefined : sp.trans;
  const turn = tr && tr.type !== "cut" && i > 0 ? st.s.trans[(i - 1) % st.s.trans.length]! : undefined; sfx = match(st, i, res.layers, sfx, turn);
  if (tr && turn) {
    scene.trans = { ...tr }; const d = tr.dur ?? 0.6, at = d * (0.5 - (tr.lead ?? 0));
    sfx.unshift({ id: `${id}_c0`, sc: id, t: +at.toFixed(3), sound: turn, vol: 0.7 });
  }
  if (sp.accent) {
    // いちばん強い音の所を山にする。もとの重い音はそのまま下の音に使い、短い高い音を足す
    const a: Accent = typeof sp.accent === "object" ? { ...sp.accent } : {}, top = strongest(sfx, a.t);
    if (a.t === undefined) a.t = top?.t ?? 0; if (top && heavy(top) && (!a.low || a.low === top.sound)) { a.low = top.sound; sfx.splice(sfx.indexOf(top), 1); } scene.accent = a;
  }
  return { scene, sfx };
}
export interface ProjectSpec { name: string; style: string; w?: number; h?: number; fps?: number; bpm?: number; palette?: Partial<Project["palette"]>; fonts?: Partial<Project["fonts"]>; scenes: SceneSpec[]; finish?: Project["finish"]; capStyle?: Project["capStyle"]; song?: string; brand?: Brand }
/** 場面の並びから、そのまま描けるプロジェクトを作る */
export function buildProject(sp: ProjectSpec, id = uid("p")): Project {
  const st = brandStyle(styleOf(sp.style), sp.brand), w = sp.w ?? 1920, h = sp.h ?? 1080, bpm = sp.bpm ?? st.bpm, scenes: Scene[] = [], sfx: SfxCue[] = [];
  sp.scenes.forEach((s, i) => { const r = buildScene({ w, h, style: st.id, bpm, ...(sp.brand ? { brand: sp.brand } : {}) }, s, i, `s${i + 1}`, st); scenes.push(r.scene); sfx.push(...r.sfx); });
  // 最後に出る言葉を読み終わる前に切り替わりが始まる時は、切れ目ちょうどから切り替える（ひと言ずつ・順位など）
  scenes.forEach((s, i) => { const a = sp.scenes[i]!.trans, tr = s.trans; if (!i || !tr || !tr.lead || (a !== undefined && a !== "auto")) return; const q = { scenes } as Project, tight = scenes[i - 1]!.layers.some((l) => { if (l.type !== "text" || (typeof l.end === "number" && l.end < scenes[i - 1]!.dur - 0.01) || ornament(scenes[i - 1]!, l)) return false; const [on, off] = shown(q, i - 1, l), n = [...l.text.replace(/[\s*]/g, "")].length; return off - on < Math.min(1.2, 0.35 + n / READ); }); if (tight) { const d = tr.dur ?? 0.6, was = tr.lead; delete tr.lead; const c = sfx.find((x) => x.id === `${s.id}_c0`); if (c) c.t = +(c.t + d * was).toFixed(3); } });
  // 最後の場面は、文字も絵も出たままで終わる（再生が終わった後に残る絵になるため）
  const z = scenes.length > 1 ? scenes[scenes.length - 1] : undefined; if (z?.recipe) for (const l of z.layers) { delete l.out; if (l.type === "text") delete l.tout; }
  return {
    hakudo: 1, id, name: sp.name, w, h, fps: sp.fps ?? 30, seed: 7, style: st.id, palette: { ...DEFAULT_PALETTE, ...st.palette, ...(sp.brand ? {} : sp.palette) }, fonts: { ...st.fonts, ...(sp.brand ? {} : sp.fonts) }, ...(sp.brand ? { brand: sp.brand } : {}), scenes, overlays: [], finish: structuredClone(sp.finish ?? st.finish),
    audio: { bpm, beat0: 0, sfx, voice: [], ...(sp.song ? { bgm: { src: sp.song, fadeOut: 1.4, fit: true } } : {}) }, captions: [], capStyle: sp.capStyle ?? {}, assets: []
  };
}
export interface Over { slots?: Record<string, unknown>; w?: number; h?: number; style?: string; dur?: number; bpm?: number; i?: number; deep?: boolean; /** 会社の設定を替える。null で外す */ brand?: Brand | null }
/** 型の中身・画面の比率・作風・長さを変えて組み直す（手で直した所は残らない。残すのは edit.ts の rebuildKeep） */
export function rebuildScene(p: Project, sc: Scene, i: number, over: Over = {}, exact = false): { scene: Scene; sfx: SfxCue[] } | null {
  if (!sc.recipe || !recipeOf(sc.recipe.id)) return null;
  const { _ground, ...slots } = { ...sc.recipe.slots, ...over.slots } as Record<string, unknown>, at = exact ? sc.recipe.at : undefined;
  const style = over.style ?? at?.style ?? p.style ?? "swiss", dur = over.dur ?? at?.dur ?? sc.dur, brand = over.brand === undefined ? p.brand : over.brand ?? undefined, k = over.i ?? at?.i ?? i;
  return buildScene({ w: over.w ?? at?.w ?? p.w, h: over.h ?? at?.h ?? p.h, style, bpm: over.bpm ?? at?.bpm ?? p.audio.bpm, ...(brand ? { brand } : {}) }, { recipe: sc.recipe.id, slots, dur, deep: over.deep ?? sc.recipe.at?.deep === true, ground: Number(_ground) || 0, trans: over.style && over.style !== p.style ? "auto" : sc.trans ?? "cut", name: sc.name, note: sc.note, say: sc.say, logo: sc.logo }, k, sc.id);
}
export { RECIPES, recipeOf };
