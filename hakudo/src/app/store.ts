import { useSyncExternalStore } from "react";
import { produce, setAutoFreeze } from "immer";
import type { Layer, Project, Scene } from "../engine/types";
import { accentScene, duration, sceneAt, sceneStarts } from "../engine/render";
import { follow } from "../kit/narrate";

setAutoFreeze(false);

export type Sel =
  | { kind: "layer"; ids: string[] } | { kind: "scene"; id: string } | { kind: "cue"; id: string } | { kind: "caption"; id: string }
  | { kind: "voice"; id: string } | { kind: "bgm" } | null;
export interface KeySel { layer: string; path: string; i: number }
export type Panel = "scenes" | "text" | "shape" | "back" | "solid" | "media" | "sound" | "style" | "ai";
export interface UI {
  view: "home" | "edit"; sel: Sel; key: KeySel | null; panel: Panel | null; insp: boolean;
  playing: boolean; autoKey: boolean; snap: boolean; safe: boolean; grid: boolean; loop: [number, number] | null;
  tlZoom: number; tlH: number; open: string[]; quality: "auto" | "full" | "half" | "third";
  zoom: number; editing: string | null; stab: "song" | "sfx" | "narr"; dialog: null | "export" | "help" | "projects" | "ease" | "ace" | "captions" | "brand"; /** 直す会社の id。新しく作る時は空 */ brand?: string;
  toast: { id: number; text: string; kind: "ok" | "bad"; undo?: boolean } | null; saved: "saved" | "saving" | "off"; busy: string | null;
}
interface State { p: Project; ui: UI }
interface Hist { p: Project; label: string; tag?: string; at: number }

const EMPTY: Project = { hakudo: 1, id: "none", name: "", w: 1920, h: 1080, fps: 30, seed: 1, palette: { bg: "#111111", fg: "#ffffff", a: "#e8432d", b: "#1f5fd0", c: "#f0b429", d: "#1d8a63" }, fonts: { head: "Zen Kaku Gothic New", body: "Zen Kaku Gothic New", num: "Inter" }, scenes: [], overlays: [], finish: [], audio: { bpm: 120, sfx: [], voice: [] }, captions: [], capStyle: {}, assets: [] };
let S: State = { p: EMPTY, ui: { view: "home", sel: null, key: null, panel: "scenes", insp: true, playing: false, autoKey: false, snap: true, safe: false, grid: false, loop: null, tlZoom: 70, tlH: Math.round(Math.max(230, Math.min(380, (typeof innerHeight === "number" ? innerHeight : 900) * 0.34))), open: [], quality: "auto", zoom: 0, editing: null, stab: "song", dialog: null, toast: null, saved: "saved", busy: null } };
let past: Hist[] = [], future: Hist[] = [];
const subs = new Set<() => void>(), docSubs = new Set<(p: Project) => void>();
const emit = () => { for (const f of [...subs]) f(); };

export const get = (): State => S;
export const P = (): Project => S.p;
export const U = (): UI => S.ui;
export const onDoc = (f: (p: Project) => void): (() => void) => { docSubs.add(f); return () => docSubs.delete(f); };
export const onAny = (f: () => void): (() => void) => { subs.add(f); return () => subs.delete(f); };
export function use<T>(f: (s: State) => T): T { return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => f(S)); }
export const useP = (): Project => use((s) => s.p);
export const useUI = <K extends keyof UI>(k: K): UI[K] => use((s) => s.ui[k]);

export function ui(patch: Partial<UI>): void { S = { ...S, ui: { ...S.ui, ...patch } }; emit(); }
let tn = 0, tt = 0;
export function toast(text: string, kind: "ok" | "bad" = "ok", undo = false): void { const id = ++tn; ui({ toast: { id, text, kind, undo } }); clearTimeout(tt); tt = setTimeout(() => { if (S.ui.toast?.id === id) ui({ toast: null }); }, kind === "bad" ? 8000 : 4200) as unknown as number; }

/** 作品に手を入れる。同じ tag が続く間は、取り消しの1回分にまとめる */
export function edit(label: string, f: ((p: Project) => void) | Project, tag?: string): void {
  let next = typeof f === "function" ? produce(S.p, (d) => { f(d as Project); }) : f;
  if (next === S.p) return; next = follow(S.p, next); // 場面と一緒に、その場面の声と字幕も動かす
  const last = past[past.length - 1], now = Date.now();
  if (!(tag && last?.tag === tag && now - last.at < 60_000)) past.push({ p: S.p, label, tag, at: now }); else last.at = now;
  if (past.length > 200) past.shift();
  future = []; S = { ...S, p: next }; fixSel(); emit(); for (const f2 of docSubs) f2(next);
}
/** ドラッグなどの一続きの操作が終わったしるし */
export const seal = (): void => { const l = past[past.length - 1]; if (l) delete l.tag; };
function jump(from: Hist[], to: Hist[]): string | null { const h = from.pop(); if (!h) return null; to.push({ p: S.p, label: h.label, at: Date.now() }); S = { ...S, p: h.p }; fixSel(); emit(); for (const f of docSubs) f(S.p); return h.label; }
export const undo = (): void => { const l = jump(past, future); if (l) toast(`「${l}」を取り消しました`); };
export const redo = (): void => { const l = jump(future, past); if (l) toast(`「${l}」をやり直しました`); };
export const canUndo = (): boolean => past.length > 0;
export const canRedo = (): boolean => future.length > 0;
export function loadProject(p: Project): void { S = { p, ui: { ...S.ui, view: "edit", sel: null, key: null, loop: null, playing: false, editing: null, dialog: null, open: [] } }; past = []; future = []; emit(); for (const f of docSubs) f(p); }

function fixSel(): void {
  const u = S.ui, s = u.sel; let sel = s;
  if (s?.kind === "layer") { const ids = s.ids.filter((id) => findLayer(S.p, id)); sel = ids.length === s.ids.length ? s : ids.length ? { kind: "layer", ids } : null; }
  else if (s?.kind === "scene" && !S.p.scenes.some((x) => x.id === s.id)) sel = null;
  else if (s?.kind === "cue" && !S.p.audio.sfx.some((x) => x.id === s.id) && !accentScene(S.p, s.id)) sel = null;
  else if (s?.kind === "caption" && !S.p.captions.some((x) => x.id === s.id)) sel = null;
  else if (s?.kind === "voice" && !S.p.audio.voice.some((x) => x.id === s.id)) sel = null;
  if (sel !== s) S = { ...S, ui: { ...u, sel, key: null } };
}

export interface Found { l: Layer; list: Layer[]; i: number; scene: Scene | null; si: number; at: number }
/** レイヤーを探す。at はそのレイヤーが入っている場面の始まり */
export function findLayer(p: Project, id: string): Found | null {
  let at = 0;
  for (let si = 0; si < p.scenes.length; si++) { const sc = p.scenes[si]!, i = sc.layers.findIndex((l) => l.id === id); if (i >= 0) return { l: sc.layers[i]!, list: sc.layers, i, scene: sc, si, at }; at += sc.dur; }
  const i = p.overlays.findIndex((l) => l.id === id);
  return i < 0 ? null : { l: p.overlays[i]!, list: p.overlays, i, scene: null, si: -1, at: 0 };
}
export const selLayers = (): string[] => (S.ui.sel?.kind === "layer" ? S.ui.sel.ids : []);
export { duration, sceneAt, sceneStarts };

/* 再生位置は毎コマ変わるので、React とは別に配る */
let T = 0; const tSubs = new Set<(t: number) => void>();
export const time = (): number => T;
export function setTime(t: number): void { T = t; for (const f of tSubs) f(t); }
export const onTime = (f: (t: number) => void): (() => void) => { tSubs.add(f); return () => tSubs.delete(f); };
/** 停止中・操作中だけ時刻に合わせて描き直したい部品のためのフック（再生中は間引く） */
export function useTime(fps = 8): number { return useSyncExternalStore((cb) => { let last = 0; return onTime(() => { const n = performance.now(); if (!S.ui.playing || n - last > 1000 / fps) { last = n; cb(); } }); }, () => T); }
/** いま居る場面の番号。場面が変わった時だけ描き直す */
export function useScene(): number { return useSyncExternalStore((cb) => { const a = onTime(cb); const b = onAny(cb); return () => { a(); b(); }; }, () => (S.p.scenes.length ? sceneAt(S.p, T) : 0)); }
