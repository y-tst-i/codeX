import { members } from "../engine/link";
import { accentScene } from "../engine/render";
import { applyLinks } from "../kit/link";
import { analyze } from "../audio/analyze";
import { withSong } from "../kit/song";
import { SFX, sfxInfo } from "../audio/library";
import { isKeyed, val } from "../engine/ease";
import { uid } from "../engine/rng";
import type { AssetMeta, Key, Layer, Num, Project, Scene, SfxCue } from "../engine/types";
import { buildScene, type SceneSpec } from "../kit/build";
import { copyLayers, rebuildKeep, resizeProject, restyleProject, retempoProject, retimeScene, stretchScene } from "../kit/edit";
import { capMax, spread } from "../kit/narrate";
import { recipeOf } from "../kit/recipes";
import { nameOf } from "./labels";
import { media, player } from "./player";
import { duration, edit, findLayer, get, P, sceneAt, sceneStarts, selLayers, time, toast, U, ui } from "./store";

export const curScene = (): number => sceneAt(P(), time());

/* ---------- 値を変える ---------- */
/** a.b.0.c のような道筋で読む・書く */
export function getPath(o: unknown, path: string): unknown { return path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o); }
export function setPath(o: unknown, path: string, v: unknown): void {
  const ks = path.split("."), last = ks.pop()!; let x = o as Record<string, unknown>;
  for (const k of ks) { if (!x[k] || typeof x[k] !== "object") x[k] = {}; x = x[k] as Record<string, unknown>; }
  if (v === undefined) delete x[last]; else x[last] = v;
}
/** キーフレームのある値を、いまの時刻で変える。キーが無い時刻なら、自動キーが入っていれば打ち、切ってあれば動き全体をずらす */
export function writeNum(o: unknown, path: string, v: number, t: number, auto = U().autoKey): void {
  const cur = getPath(o, path) as Num | undefined;
  if (!isKeyed(cur)) { if (auto && cur !== undefined && typeof cur === "number" && cur !== v) { setPath(o, path, t > 0.02 ? [{ t: 0, v: cur, e: "inOut" }, { t: +t.toFixed(4), v }] : v); return; } setPath(o, path, v); return; }
  const k = cur as Key[], i = k.findIndex((q) => Math.abs(q.t - t) < 0.018);
  if (i >= 0) { setPath(o, path, k.map((q, j) => (j === i ? { ...q, v } : q))); return; }
  // キーのある項目は、いまの時刻に新しいキーを打つ（多くの制作ソフトと同じ作法）
  setPath(o, path, [...k, { t: Math.max(0, +t.toFixed(4)), v, e: k.findLast((q) => q.t < t)?.e ?? "inOut" } as Key].sort((a, b) => a.t - b.t));
}
export function toggleKey(id: string, path: string, def: number): void {
  const f = findLayer(P(), id); if (!f) return; const t = +(time() - f.at - (f.l.start ?? 0)).toFixed(4), cur = getPath(f.l, path) as Num | undefined;
  edit("キーフレーム", (p) => {
    const l = findLayer(p, id)!.l;
    if (!isKeyed(cur)) { setPath(l, path, [{ t: Math.max(0, t), v: (cur as number | undefined) ?? def, e: "inOut" }]); return; }
    const k = cur as Key[], i = k.findIndex((q) => Math.abs(q.t - t) < 0.018);
    if (i >= 0) { const n = k.filter((_, j) => j !== i); setPath(l, path, n.length ? n : k[i]!.v); }
    else setPath(l, path, [...k, { t, v: +val(cur, t, def).toFixed(4), e: "inOut" } as Key].sort((a, b) => a.t - b.t));
  });
  if (!isKeyed(cur) && !U().open.includes(id)) ui({ open: [...U().open, id] });
}
export const eachSel = (label: string, f: (l: Layer, p: Project) => void, tag?: string): void => { const ids = selLayers(); if (ids.length) edit(label, (p) => { for (const id of ids) { const x = findLayer(p, id); if (x) f(x.l, p); } }, tag); };

/** 親も一緒に動かす時は、子は親に付いて動くので、自分では動かさない */
export const rides = (p: Project, l: Layer, moving: { has(id: string): boolean }): boolean => { let q = l.parent, n = 0; while (q && n++ < 8) { if (moving.has(q)) return true; q = findLayer(p, q)?.l.parent; } return false; };

/* ---------- レイヤー ---------- */
type Loose<T> = T extends { id: string } ? Omit<T, "id"> & { id?: string } : never;
export type NewLayer = Loose<Layer>;
export function addLayer(x: NewLayer, where: "top" | "back" = "top", overlay = false): string {
  const p = P(), l = { ...x, id: uid("l") } as Layer, i = curScene();
  edit("レイヤーを足す", (d) => { const list = overlay || !d.scenes.length ? d.overlays : d.scenes[i]!.layers; if (where === "back") { let k = 0; while (k < list.length && list[k]!.type === "gen") k++; list.splice(k, 0, l); } else list.push(l); });
  void p; ui({ sel: { kind: "layer", ids: [l.id] }, key: null }); return l.id;
}
export function removeSel(): void {
  const s = U().sel, k = U().key;
  if (k) { edit("キーフレームを消す", (p) => { const l = findLayer(p, k.layer)?.l; if (!l) return; const v = getPath(l, k.path) as Key[]; if (!isKeyed(v)) return; const n = v.filter((_, i) => i !== k.i); setPath(l, k.path, n.length ? n : v[k.i]!.v); }); ui({ key: null }); return; }
  if (!s) return;
  if (s.kind === "layer") { const set = new Set(s.ids); edit(s.ids.length > 1 ? `${s.ids.length}個を消す` : "レイヤーを消す", (p) => { for (const sc of p.scenes) sc.layers = sc.layers.filter((l) => !set.has(l.id)); p.overlays = p.overlays.filter((l) => !set.has(l.id)); }); }
  else if (s.kind === "scene") { if (P().scenes.length < 2) { toast("最後の1場面は消せません", "bad"); return; } edit("場面を消す", (p) => { p.scenes = p.scenes.filter((x) => x.id !== s.id); p.audio.sfx = p.audio.sfx.filter((c) => c.sc !== s.id); if (p.scenes[0]) delete p.scenes[0].trans; }); player.seek(Math.min(time(), duration(P()) - 0.05)); }
  else if (s.kind === "cue") edit("効果音を消す", (p) => { const a = accentScene(p, s.id); if (a) delete a.accent; else p.audio.sfx = p.audio.sfx.filter((c) => c.id !== s.id); });
  else if (s.kind === "caption") edit("字幕を消す", (p) => { p.captions = p.captions.filter((c) => c.id !== s.id); });
  else if (s.kind === "voice") edit("声を消す", (p) => { p.audio.voice = p.audio.voice.filter((c) => c.id !== s.id); });
  else if (s.kind === "bgm") edit("曲を外す", (p) => { delete p.audio.bgm; delete p.audio.beats; });
}
export function duplicateSel(): void {
  const s = U().sel; if (!s) return;
  if (s.kind === "scene") { const i = P().scenes.findIndex((x) => x.id === s.id); duplicateScene(i); return; }
  if (s.kind !== "layer") return; const out: string[] = [];
  const src = s.ids.flatMap((id) => findLayer(P(), id)?.l ?? []), made = new Map(copyLayers(src, [...P().scenes.flatMap((x) => x.layers), ...P().overlays].map((l) => l.id)).map((c, i) => [src[i]!.id, c])), news = new Set([...made.values()].map((c) => c.id)); // 親と一緒に写した子は、親の分だけずれれば足りる
  edit("複製", (p) => { for (const id of s.ids) { const f = findLayer(p, id), c = made.get(id); if (!f || !c) continue; if (!news.has(c.parent ?? "")) { if (typeof c.x === "number") c.x += 30; if (typeof c.y === "number") c.y += 30; } f.list.splice(f.i + 1, 0, c); out.push(c.id); } }); ui({ sel: { kind: "layer", ids: out } });
}
interface Clip { layers?: Layer[]; scene?: Scene; sfx?: SfxCue[] }
let clip: Clip | null = null;
export function copySel(cut = false): void {
  const s = U().sel, p = P(); if (!s) return;
  if (s.kind === "layer") { clip = { layers: s.ids.flatMap((id) => findLayer(p, id) ?? []).sort((a, b) => a.i - b.i).map((f) => structuredClone(f.l)) }; toast(`${s.ids.length}個を${cut ? "切り取り" : "コピー"}ました`.replace("コピーまし", "コピーしまし")); }
  else if (s.kind === "scene") { clip = { scene: structuredClone(p.scenes.find((x) => x.id === s.id)!), sfx: p.audio.sfx.filter((c) => c.sc === s.id) }; toast("場面をコピーしました"); }
  if (cut) removeSel();
}
export function paste(): void {
  if (!clip) return; const i = curScene();
  if (clip.layers) { const c = copyLayers(clip.layers, (P().scenes[i]?.layers ?? P().overlays).map((l) => l.id)); edit("貼り付け", (p) => { (p.scenes[i]?.layers ?? p.overlays).push(...c); }); ui({ sel: { kind: "layer", ids: c.map((l) => l.id) } }); }
  else if (clip.scene) insertScene(clip.scene, clip.sfx ?? [], i + 1);
}
export function reorder(id: string, to: number): void { edit("重なり順", (p) => { const f = findLayer(p, id); if (!f) return; const [l] = f.list.splice(f.i, 1); f.list.splice(Math.max(0, Math.min(f.list.length, to)), 0, l!); }); }
export function nudgeOrder(d: 1 | -1 | "top" | "bottom"): void { eachSel("重なり順", (l, p) => { const f = findLayer(p, l.id)!; f.list.splice(f.i, 1); f.list.splice(d === "top" ? f.list.length : d === "bottom" ? 0 : Math.max(0, Math.min(f.list.length, f.i + d)), 0, l); }); }
export function selectAll(): void { const sc = P().scenes[curScene()]; if (sc) ui({ sel: { kind: "layer", ids: sc.layers.filter((l) => !l.locked && !l.hidden).map((l) => l.id) } }); }
export type Align = "l" | "c" | "r" | "t" | "m" | "b";
/** 画面に対して揃える。文字は見えている箱の端で揃う */
export function alignSel(a: Align, quad: (id: string) => { x0: number; x1: number; y0: number; y1: number } | null): void {
  const p0 = P(), M = Math.min(p0.w, p0.h) * 0.075;
  eachSel("揃える", (l, p) => {
    const q = quad(l.id), f = findLayer(p, l.id)!; if (!q) return; const t = time() - f.at - (l.start ?? 0);
    const dx = a === "l" ? M - q.x0 : a === "r" ? p.w - M - q.x1 : a === "c" ? p.w / 2 - (q.x0 + q.x1) / 2 : 0, dy = a === "t" ? M - q.y0 : a === "b" ? p.h - M - q.y1 : a === "m" ? p.h / 2 - (q.y0 + q.y1) / 2 : 0;
    if (dx) writeNum(l, "x", Math.round(val(l.x, t, p.w / 2) + dx), t, false); if (dy) writeNum(l, "y", Math.round(val(l.y, t, p.h / 2) + dy), t, false);
  });
}

/* ---------- 場面 ---------- */
export function insertScene(sc: Scene, sfx: SfxCue[], i: number, label = "場面を貼り付け"): void {
  const id = uid("s"), n = { ...structuredClone(sc), id, layers: sc.layers.map((l) => ({ ...structuredClone(l), id: l.id.startsWith(sc.id + "_") ? id + l.id.slice(sc.id.length) : uid("l") })) };
  const map = new Map(sc.layers.map((l, k) => [l.id, n.layers[k]!.id])); for (const l of n.layers) { if (l.parent) l.parent = map.get(l.parent) ?? l.parent; if (l.matte) l.matte = map.get(l.matte) ?? l.matte; } if (n.link) n.link = n.link.map((q) => ({ ...q, to: map.get(q.to) ?? q.to }));
  edit(label, (p) => { p.scenes.splice(i, 0, n); p.audio.sfx.push(...sfx.map((c) => ({ ...c, id: c.id.startsWith(sc.id + "_") ? id + c.id.slice(sc.id.length) : uid("c"), sc: id }))); });
  ui({ sel: { kind: "scene", id } }); player.seek(sceneStarts(P())[i]! + Math.min(1, n.dur * 0.5));
}
export const duplicateScene = (i: number): void => { const s = P().scenes[i]; if (s) insertScene(s, P().audio.sfx.filter((c) => c.sc === s.id), i + 1, "場面を複製"); };
/** 前の場面の物を、同じ場所に置いて残す */
export function linkFrom(i: number, from: string): void {
  const p = P(), old = p.scenes[i]!.link ?? [], base = p.scenes[i - 1]!.layers.some((l) => l.tag === from) ? from : "残した物"; let to = base, n = 2; while (members(p.scenes[i], to).length) to = `${base}${n++}`;   // もう一度押すと、2つ目に分かれる
  const q = applyLinks({ ...p, scenes: p.scenes.map((s, j) => (j === i ? { ...s, link: undefined } : s)) }, p.scenes.map((_, j) => (j === i ? { link: [{ from, to, at: {} }], trans: "auto" } : {}))).project, s = q.scenes[i]!;
  edit("つなぎを足す", (d) => { const o = d.scenes[i]!; o.link = [...old, ...(s.link ?? [])]; o.layers = s.layers; if (s.trans) o.trans = s.trans; else delete o.trans; d.audio.sfx = q.audio.sfx; });
}
/** 型から新しい場面を足す */
export function addScene(sp: SceneSpec, at = curScene() + 1): void {
  const p = P(), i = Math.min(at, p.scenes.length), r = buildScene({ w: p.w, h: p.h, style: p.style ?? "swiss", bpm: p.audio.bpm, ...(p.brand ? { brand: p.brand } : {}) }, { ground: sp.recipe && recipeOf(sp.recipe)?.ground === undefined ? i % 3 : undefined, ...sp }, i);
  edit("場面を足す", (d) => { d.scenes.splice(i, 0, r.scene); d.audio.sfx.push(...r.sfx); });
  ui({ sel: { kind: "scene", id: r.scene.id }, key: null }); player.seek(sceneStarts(P())[i]! + Math.min(r.scene.dur * 0.55, 1.6));
}
export function addBlankScene(): void { const p = P(), sc: Scene = { id: uid("s"), name: "空の場面", dur: (60 / p.audio.bpm) * 8, bg: "$bg", layers: [] }, i = curScene() + 1; edit("空の場面を足す", (d) => { d.scenes.splice(i, 0, sc); }); ui({ sel: { kind: "scene", id: sc.id } }); player.seek(sceneStarts(P())[i]!); }
export function moveScene(from: number, to: number): void { if (from === to) return; edit("場面を並べ替え", (p) => { const [s] = p.scenes.splice(from, 1); p.scenes.splice(to, 0, s!); if (p.scenes[0]) delete p.scenes[0].trans; }); }
const put = (label: string, i: number, r: { scene: Scene; sfx: SfxCue[] | null } | null, tag?: string): void => { if (r) edit(label, (p) => { p.scenes[i] = r.scene; if (r.sfx) p.audio.sfx = [...p.audio.sfx.filter((c) => c.sc !== r.scene.id), ...r.sfx]; }, tag); };
export const setSceneDur = (i: number, dur: number): void => put("場面の長さ", i, retimeScene(P(), i, Math.max(0.2, dur)));
/** 型の場面の、奥行きのカメラを入れる・外す（手直しは残す） */
export const setDeep = (i: number, deep: boolean): void => { const p = P(), s = p.scenes[i]; if (s) put("奥行きのカメラ", i, rebuildKeep(p, s, i, { deep })); };
export const setSlots = (i: number, slots: Record<string, unknown>, tag?: string): void => { const p = P(), s = p.scenes[i]; if (s) put("場面の中身", i, rebuildKeep(p, s, i, { slots }), tag); };
/** 再生位置で場面を2つに分ける */
export function splitScene(): void {
  const p = P(), i = curScene(), s = p.scenes[i]!, at = time() - sceneStarts(p)[i]!; if (at < 0.15 || s.dur - at < 0.15) { toast("分ける位置を場面の途中に置いてください", "bad"); return; }
  const id = uid("s"), B: Scene = { ...structuredClone(s), id, dur: s.dur - at, layers: [] }; delete B.trans; delete B.recipe;
  const keep = s.layers.filter((l) => l.end == null || l.end > at), ids = new Map(keep.map((l) => [l.id, uid("l")])), ref = (c: Record<string, unknown>, k: string) => { const v = c[k]; if (typeof v === "string") { if (ids.has(v)) c[k] = ids.get(v); else delete c[k]; } };
  B.layers = keep.map((l) => { const c = structuredClone(l); c.id = ids.get(l.id)!; ref(c as unknown as Record<string, unknown>, "parent"); ref(c as unknown as Record<string, unknown>, "matte"); c.start = (l.start ?? 0) - at; if (l.end != null) c.end = l.end - at; return c; });
  if (B.cam) B.cam = Object.fromEntries(Object.entries(B.cam).map(([k, v]) => [k, k === "shake" ? (v as { at: number }[]).map((q) => ({ ...q, at: q.at - at })) : isKeyed(v) ? (v as Key[]).map((q) => ({ ...q, t: q.t - at })) : v])) as Scene["cam"];
  edit("場面を分ける", (d) => { const a = d.scenes[i]!; a.dur = at; delete a.recipe; for (const l of a.layers) if (l.end == null || l.end > at) { delete l.out; delete l.end; } d.scenes.splice(i + 1, 0, B); for (const c of d.audio.sfx) if (c.sc === s.id && c.t >= at) { c.sc = id; c.t -= at; } });
}

/* ---------- 作品全体 ---------- */
export const setSize = (w: number, h: number): void => { edit("画面の大きさ", resizeProject(P(), w, h)); ui({ zoom: 0 }); };
export const setStyle = (id: string, alt = -1): void => edit("作風", restyleProject(P(), id, alt));
export const setBpm = (bpm: number): void => { const t = time() * (P().audio.bpm / bpm); edit("テンポ", retempoProject(P(), Math.max(40, Math.min(220, bpm)))); player.seek(t); };

/* ---------- 音 ---------- */
export function addCue(sound: string, at = time()): void {
  const p = P(), i = sceneAt(p, at), c: SfxCue = { id: uid("c"), sc: p.scenes[i]?.id, t: +(at - (sceneStarts(p)[i] ?? 0)).toFixed(3), sound };
  edit("効果音を足す", (d) => { d.audio.sfx.push(c); }); ui({ sel: { kind: "cue", id: c.id } });
}
export const similarSfx = (id: string): string[] => { const c = sfxInfo(id)?.cat; return SFX.filter((s) => s.cat === c).map((s) => s.id); };
/** 読み込んだ曲を入れて、拍を調べ、テンポと場面の切れ目を合わせる */
export async function useSong(m: { src: string; name?: string; bpm?: number }, fit = true): Promise<void> {
  const a = media.assets.get(m.src)?.pcm; ui({ busy: "曲の拍を調べています" }); await new Promise((r) => setTimeout(r, 30));
  try {
    const an = m.bpm ? null : a ? analyze(a.ch, a.sr) : null, q = withSong(P(), m, an, a ? a.ch[0]!.length / a.sr : undefined, fit), bpm = q.audio.bpm;
    edit("曲を入れる", q);
    toast(`曲を入れました（1分に${Math.round(bpm * 10) / 10}拍）${fit ? "。場面の切れ目も拍に合わせました" : ""}`);
    if (an && an.conf < 0.25) toast("拍がはっきりしない曲です。ずれている時は「音」でテンポを直してください", "bad");
  } finally { ui({ busy: null }); }
}
export function addVoice(m: AssetMeta, t = time()): void { const id = uid("v"); edit("声を入れる", (p) => { if (!p.assets.some((a) => a.id === m.id)) p.assets.push(m); p.audio.voice.push({ id, src: m.id, t: +t.toFixed(3) }); }); ui({ sel: { kind: "voice", id } }); }
/** 声の長さに場面を合わせる（1つの声が1場面の時） */
export function fitSceneToVoice(id: string): void { const p = P(), v = p.audio.voice.find((x) => x.id === id); if (!v) return; const i = sceneAt(p, v.t + 0.01), st = sceneStarts(p)[i]!, len = v.dur ?? media.assets.get(v.src)?.meta.dur ?? 0, b = 60 / p.audio.bpm, d = Math.ceil((v.t - st + len + b * 0.75) / b) * b; setSceneDur(i, d); }

/* ---------- 字幕 ---------- */
export function addCaption(t = time()): void { const p = P(), id = uid("t"), D = duration(p), next = p.captions.filter((c) => c.t > t + 0.05).sort((a, b) => a.t - b.t)[0]; edit("字幕を足す", (d) => { d.captions.push({ id, t: +t.toFixed(2), end: +Math.min(D, next ? next.t : D, t + 2.4).toFixed(2), text: "ここに字幕" }); d.captions.sort((a, b) => a.t - b.t); }); ui({ sel: { kind: "caption", id } }); }
export function parseSrt(s: string): { t: number; end: number; text: string }[] {
  const T = (x: string) => { const m = x.trim().replace(",", ".").split(":").map(Number); return m.reduce((a, b) => a * 60 + b, 0); };
  return s.replace(/\r/g, "").replace(/^\uFEFF?WEBVTT[^\n]*\n/, "").split(/\n\s*\n/).flatMap((b) => { const L = b.trim().split("\n"), i = L.findIndex((x) => x.includes("-->")); if (i < 0) return []; const [a, z] = L[i]!.split("-->"); const t = T(a!), end = T(z!.trim().split(/\s/)[0]!), text = L.slice(i + 1).join("\n").replace(/<[^>]+>/g, "").trim(); return Number.isFinite(t) && Number.isFinite(end) && text ? [{ t, end, text }] : []; });
}
export const toSrt = (p: Project): string => { const f = (t: number) => { const ms = Math.round(t * 1000), z = (n: number, l = 2) => String(n).padStart(l, "0"); return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)},${z(ms % 1000, 3)}`; }; return p.captions.map((c, i) => `${i + 1}\n${f(c.t)} --> ${f(c.end)}\n${c.text}\n`).join("\n"); };
/** 台本を文ごとに分け、文字数に比例した長さで並べる。声があればその区間に収める */
export function scriptToCaptions(text: string, from = 0, to = duration(P())): { t: number; end: number; text: string }[] {
  return spread(text, from, to, capMax(P()));
}
export function setCaptions(list: { t: number; end: number; text: string }[]): void { edit("字幕を入れる", (p) => { p.captions = list.map((c) => ({ ...c, id: uid("t") })).sort((a, b) => a.t - b.t); }); toast(`字幕を${list.length}枚入れました`); }

/* ---------- 文字の編集 ---------- */
/** 画面の上で文字を直した時、型の中身が元ならそちらも一緒に直す */
export function setText(id: string, text: string): void {
  const p = P(), f = findLayer(p, id); if (!f || (f.l.type !== "text" && f.l.type !== "solid")) return; const old = f.l.text ?? ""; if (old === text) return;
  const r = f.scene?.recipe, slot = r && recipeOf(r.id)?.slots.find((s) => (s.kind === "text" || s.kind === "long") && r.slots[s.k] === old), list = r && recipeOf(r.id)?.slots.find((s) => s.kind === "items" && Array.isArray(r.slots[s.k]) && (r.slots[s.k] as unknown[]).includes(old));
  if (r && slot) { setSlots(f.si, { [slot.k]: text }); return; }
  if (r && list) { setSlots(f.si, { [list.k]: (r.slots[list.k] as unknown[]).map((x) => (x === old ? text : x)) }); return; }
  edit("文字を直す", (d) => { (findLayer(d, id)!.l as { text?: string }).text = text; });
}
export { nameOf, stretchScene, get };
