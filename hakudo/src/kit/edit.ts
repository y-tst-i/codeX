import { uid } from "../engine/rng";
import { duration } from "../engine/render";
import { DEFAULT_PALETTE } from "../engine/sanitize";
import type { Brand, Fill, Key, Layer, Num, Project, Scene, SfxCue } from "../engine/types";
import { brandFonts, brandPalette } from "./brand";
import { rebuildScene, type Over } from "./build";
import { bound, follow } from "./sound";
import { styleOf } from "./styles";

type Obj = Record<string, unknown>;
const eq = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Obj, y = b as Obj, k = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const q of k) if (!eq(x[q], y[q])) return false;
  return true;
};
const GEOM = new Set(["x", "y", "w", "h", "width", "height", "size", "clip", "z", "depth", "shadow", "tag"]);

/** 3方向のまとめ直し。base=組んだ時の姿、mine=いまの姿（手直しあり）、next=新しい条件で組んだ姿 */
function merge3<T extends { id: string }>(base: T[], mine: T[], next: T[], conv: (x: T) => T, same = base.length === next.length): T[] {
  const B = new Map(base.map((x) => [x.id, x as Obj])), M = new Map(mine.map((x) => [x.id, x as Obj]));
  const strip = (o: Obj) => Object.fromEntries(Object.entries(o).filter(([k]) => !GEOM.has(k)));
  let out = next.filter((n) => !(B.has(n.id) && !M.has(n.id))).map((n) => {
    const b = B.get(n.id), m0 = M.get(n.id), N = n as Obj;
    if (!b || !m0 || b.type !== N.type || eq(b, m0)) return n;
    if (!same && !eq(strip(b), strip(N))) return n;
    const m = conv(m0 as T) as Obj, r: Obj = { ...N };
    for (const k of new Set([...Object.keys(b), ...Object.keys(m0)])) if (!eq(b[k], m0[k])) { if (m0[k] === undefined) delete r[k]; else r[k] = m[k]; }
    return r as T;
  });
  // 重なり順を手で変えていたら、その順に合わせる
  const cm = mine.filter((x) => B.has(x.id)).map((x) => x.id), cb = base.filter((x) => M.has(x.id)).map((x) => x.id);
  if (cm.join() !== cb.join()) { const at = new Map(cm.map((id, i) => [id, i])); let last = -1; const key = new Map(out.map((x) => { const i = at.get(x.id); if (i !== undefined) last = i; return [x.id, i ?? last + 0.5] as const; })); out = [...out].sort((a, b) => key.get(a.id)! - key.get(b.id)!); }
  // 手で足した物は、もともと下にあった物のすぐ上へ
  mine.forEach((x, i) => { if (B.has(x.id)) return; let j = -1; for (let k = i - 1; k >= 0 && j < 0; k--) j = out.findIndex((o) => o.id === mine[k]!.id); out.splice(j + 1, 0, conv(x)); });
  return out;
}

export interface Rebuilt { scene: Scene; sfx: SfxCue[] }
/** 型の場面を新しい条件で組み直し、手で直した所（文字・位置・色・足した物・消した物）は残す */
export function rebuildKeep(p: Project, sc: Scene, i: number, over: Over = {}): Rebuilt | null {
  const at = sc.recipe?.at, base = rebuildScene(p, sc, i, {}, true);
  const next = rebuildScene(p, sc, i, { w: p.w, h: p.h, style: p.style, dur: sc.dur, bpm: p.audio.bpm, i, ...over });
  if (!base || !next) return null;
  // 奥行きの入・切だけなら、部品は1対1で同じ物
  const turn = over.deep !== undefined && over.deep !== (at?.deep === true) && !over.slots && !over.style;
  const mineSfx = p.audio.sfx.filter((c) => c.sc === sc.id);
  if (!at) return next;
  const W = over.w ?? p.w, H = over.h ?? p.h, conv = <T>(l: T): T => (W === at.w && H === at.h ? l : reframeLayer(l as unknown as Layer, at.w, at.h, W, H) as unknown as T);
  const s: Obj = { ...next.scene }, b = base.scene as unknown as Obj, m = sc as unknown as Obj;
  for (const k of ["bg", "cam", "air", "fx", "name", "note", "say", "accent", "star", "still", "logo"]) if (!eq(b[k], m[k])) { if (m[k] === undefined) delete s[k]; else s[k] = m[k]; }
  if (!over.style || over.style === at.style) { if (sc.trans) s.trans = sc.trans; else delete s.trans; }
  s.layers = merge3(base.scene.layers, sc.layers, next.scene.layers, conv, ...(turn ? [true] : []));
  const out = s as unknown as Scene, go = follow(sc, out); if (sc.need) out.need = sc.need.map(go);
  return { scene: out, sfx: merge3(base.sfx, mineSfx, next.sfx, (x) => x).map((c) => (bound(sc.id, c) ? go(c) : c)) };
}

/* ---------- 型を使っていない物の組み直し ---------- */
const mapNum = (v: Num | undefined, f: (x: number) => number): Num | undefined => (v === undefined ? undefined : typeof v === "number" ? f(v) : v.map((k) => ({ ...k, v: f(k.v) })));
const maxOf = (v: Num | undefined, d: number): number => (v === undefined ? d : typeof v === "number" ? v : Math.max(...v.map((k) => k.v)));
/** 画面いっぱいの物は新しい画面を覆い、それ以外は並びを保ったまま、はみ出さない大きさにする */
export function reframeLayer(l: Layer, w: number, h: number, W: number, H: number): Layer {
  const o = structuredClone(l) as Layer & Obj, kx = W / w, ky = H / h, U = Math.min(W, H) / Math.min(w, h), s0 = Math.sqrt(Math.min(kx, ky) * U);
  const lw = maxOf((l as { w?: Num }).w, NaN), lh = maxOf((l as { h?: Num }).h, NaN), full = (l.type === "adjust" || l.type === "gen" || l.type === "particles") && !Number.isFinite(lw) && !Number.isFinite(lh);
  if (!l.parent) { o.x = mapNum(l.x, (x) => W / 2 + (x - w / 2) * kx); o.y = mapNum(l.y, (y) => H / 2 + (y - h / 2) * ky); if (o.x === undefined) delete o.x; if (o.y === undefined) delete o.y; }
  if (full) return o;
  if (Number.isFinite(lw) && Number.isFinite(lh) && lw >= w * 0.98 && lh >= h * 0.98) { o.w = mapNum((l as { w?: Num }).w, (v) => v * kx) as never; o.h = mapNum((l as { h?: Num }).h, (v) => v * ky) as never; return o; }
  const wide = l.type === "text" ? (l.width || 0) : Number.isFinite(lw) ? lw : 0, s = wide ? Math.min(s0, (W * 0.88) / wide) : s0, q = (v: number) => v * s;
  if (l.type === "text") {
    const t = o as Extract<Layer, { type: "text" }>; t.size = mapNum(l.size ?? 80, q)!; if (l.width) t.width = Math.min(W * 0.9, l.width * Math.max(s, Math.min(kx, 1))); if (l.height) t.height = l.height * Math.max(s, Math.min(ky, 1.6));
    if (l.stroke) t.stroke = { ...l.stroke, w: mapNum(l.stroke.w, q)! }; if (l.extrude) t.extrude = { ...l.extrude, depth: mapNum(l.extrude.depth, q)! };
    if (!l.width && !l.vertical) { t.width = W * 0.9; t.fit = true; }
    return t;
  }
  if (l.type === "shape" && lw >= w * 0.98) { o.w = mapNum(l.w, (v) => v * kx) as never; o.h = mapNum(l.h, q) as never; }
  else { for (const k of ["w", "h", "r"] as const) { const v = (l as { w?: Num; h?: Num; r?: Num })[k]; if (v !== undefined) (o as Obj)[k] = mapNum(v, q); }; }
  if (l.type === "shape" && l.stroke) (o as Extract<Layer, { type: "shape" }>).stroke = { ...l.stroke, w: mapNum(l.stroke.w, q)! };
  if (l.type === "solid") for (const k of ["tx", "ty"] as const) if (l[k] !== undefined) (o as Obj)[k] = l[k];
  if (l.type === "chart" && l.fsize) (o as Obj).fsize = l.fsize * s;
  if (l.clip) o.clip = { ...l.clip, x: mapNum(l.clip.x, q)!, y: mapNum(l.clip.y, q)!, w: mapNum(l.clip.w, q)!, h: mapNum(l.clip.h, q)! };
  return o;
}

const swapSfx = (p: Project, sfx: Map<string, SfxCue[]>): SfxCue[] => [...p.audio.sfx.filter((c) => !c.sc || !sfx.has(c.sc)), ...[...sfx.values()].flat()];
/** 画面の大きさ（縦・横・正方形など）を変える。型の場面は組み直し、それ以外は配置を写す */
export function resizeProject(p: Project, W: number, H: number): Project {
  if (W === p.w && H === p.h) return p;
  const sfx = new Map<string, SfxCue[]>();
  const scenes = p.scenes.map((s, i) => { const r = rebuildKeep(p, s, i, { w: W, h: H }); if (r) { sfx.set(s.id, r.sfx); return r.scene; } return { ...s, layers: s.layers.map((l) => reframeLayer(l, p.w, p.h, W, H)) }; });
  const cs = p.capStyle.size ? { ...p.capStyle, size: (p.capStyle.size * Math.min(W, H)) / Math.min(p.w, p.h) } : p.capStyle;
  return { ...p, w: W, h: H, scenes, overlays: p.overlays.map((l) => reframeLayer(l, p.w, p.h, W, H)), audio: { ...p.audio, sfx: swapSfx(p, sfx) }, capStyle: cs };
}
/** 作風を丸ごと着せ替える */
export function restyleProject(p: Project, style: string, alt = -1): Project {
  const st = styleOf(style), pal = alt >= 0 ? st.alts[alt]?.palette ?? st.palette : st.palette, sfx = new Map<string, SfxCue[]>();
  const q: Project = { ...p, style: st.id, palette: { ...DEFAULT_PALETTE, ...(p.brand ? brandPalette(p.brand, st) : pal) }, fonts: p.brand ? brandFonts(p.brand, st) : { ...st.fonts }, finish: structuredClone(st.finish) };
  const scenes = p.scenes.map((s, i) => { const r = rebuildKeep(q, s, i, { style: st.id }); if (!r) return s; sfx.set(s.id, r.sfx); if (i === 0) delete r.scene.trans; return r.scene; });
  return { ...q, scenes, audio: { ...p.audio, sfx: swapSfx(p, sfx) } };
}
/** 会社の設定を付ける・替える・外す（null）。型から作った場面は組み直し、手で直した所は残す */
export function brandProject(p: Project, brand: Brand | null): Project {
  const st = styleOf(p.style), sfx = new Map<string, SfxCue[]>(), was = p.brand?.was, { was: _w, ...b0 } = brand ?? ({} as Brand), b: Brand | null = brand ? { ...b0, was: was ?? { ...(p.style ? { style: p.style } : {}), palette: p.palette, fonts: p.fonts } } : null, back = !b && was && was.style === p.style ? was : null;
  const scenes = p.scenes.map((s, i) => { const r = rebuildKeep(p, s, i, { brand: b }); if (!r) return s; sfx.set(s.id, r.sfx); if (s.link) r.scene.link = s.link; return r.scene; });
  const { brand: _b, ...q } = p; return { ...q, palette: b ? brandPalette(b, st) : back?.palette ?? { ...DEFAULT_PALETTE, ...st.palette }, fonts: b ? brandFonts(b, st) : back?.fonts ?? { ...st.fonts }, ...(b ? { brand: b } : {}), scenes, audio: { ...p.audio, sfx: swapSfx(p, sfx) } };
}
const times = (v: unknown, k: number): unknown => (Array.isArray(v) && v.length && typeof v[0] === "object" && v[0] && "t" in v[0] && "v" in v[0] ? (v as Key[]).map((q) => ({ ...q, t: q.t * k })) : v);
/** レイヤーの中の時刻をまとめて伸び縮みさせる */
export function stretchLayer(l: Layer, k: number): Layer {
  const o = Object.fromEntries(Object.entries(l).map(([n, v]) => [n, times(v, k)])) as unknown as Layer;
  if (l.start) o.start = l.start * k; if (l.end != null) o.end = l.end * k;
  if (l.fx) o.fx = l.fx.map((f) => Object.fromEntries(Object.entries(f).map(([n, v]) => [n, times(v, k)])) as never);
  return o;
}
/** テンポを変える。拍数はそのままで、場面の長さと動きを新しいテンポに合わせる */
export function retempoProject(p: Project, bpm: number, durs?: number[]): Project {
  const k = p.audio.bpm / bpm, sfx = new Map<string, SfxCue[]>(), q: Project = { ...p, audio: { ...p.audio, bpm } };
  const scenes = p.scenes.map((s, i) => { const dur = durs?.[i] ?? s.dur * k; const r = rebuildKeep(q, { ...s, dur }, i, { dur, bpm }); if (r) { sfx.set(s.id, r.sfx); return r.scene; } return stretchScene(s, dur); });
  const D0 = duration(p), D1 = scenes.reduce((a, s) => a + s.dur, 0), g = D0 > 0 ? D1 / D0 : 1;
  // 型でない場面の効果音は、その場面の伸び縮みに合わせる
  const cue = (c: SfxCue): SfxCue => { const i = c.sc ? p.scenes.findIndex((s) => s.id === c.sc) : -1; return i < 0 ? { ...c, t: c.t * g } : { ...c, t: (c.t * scenes[i]!.dur) / p.scenes[i]!.dur }; };
  return { ...q, scenes, overlays: p.overlays.map((l) => stretchLayer(l, g)), audio: { ...q.audio, sfx: [...p.audio.sfx.filter((c) => !c.sc || !sfx.has(c.sc)).map(cue), ...[...sfx.values()].flat()] } };
}
export function stretchScene(s: Scene, dur: number): Scene { const k = dur / s.dur, cam = s.cam && Object.fromEntries(Object.entries(s.cam).map(([n, v]) => [n, n === "shake" ? (v as { at: number }[]).map((q) => ({ ...q, at: q.at * k })) : times(v, k)])); return { ...s, dur, layers: s.layers.map((l) => stretchLayer(l, k)), ...(s.need ? { need: s.need.map((q) => ({ ...q, t: q.t * k })) } : {}), ...(cam ? { cam } : {}) }; }
/** 場面の長さを変える。型の場面は動きも組み直す */
export function retimeScene(p: Project, i: number, dur: number): { scene: Scene; sfx: SfxCue[] | null } {
  const s = p.scenes[i]!, r = rebuildKeep(p, { ...s, dur }, i, { dur });
  return r ? { scene: r.scene, sfx: r.sfx } : { scene: { ...s, dur }, sfx: null };
}
export const fillText = (f: Fill | undefined | null): string => (typeof f === "string" ? f : f ? "グラデーション" : "なし");
/** レイヤーをまとめて写す。一緒に写した親や型抜きの相手は写した方につなぎ直し、行き先（here）に相手がいないつながりは外す */
export function copyLayers(ls: Layer[], here: Iterable<string>): Layer[] {
  const to = new Map(ls.map((l) => [l.id, uid("l")])), ok = new Set(here);
  return ls.map((l) => { const c = { ...structuredClone(l), id: to.get(l.id)! }; for (const k of ["parent", "matte"] as const) { const v = c[k]; if (!v) continue; const n = to.get(v) ?? (ok.has(v) ? v : undefined); if (n) c[k] = n; else delete c[k]; } return c; });
}
