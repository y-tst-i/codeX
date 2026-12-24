import { strFromU8, strToU8, unzip, zip } from "fflate";
import { ensureFonts } from "../engine/fonts";
import { Media } from "../engine/media";
import { fontNeeds } from "../engine/needs";
import { sanitize } from "../engine/sanitize";
import { uid } from "../engine/rng";
import type { AssetMeta, Project } from "../engine/types";
import { duration } from "../engine/render";
import { hosted } from "./host";
import { brandProject } from "../kit/edit";
import { dataBlob, measured } from "./measure";
import { media, player } from "./player";
import { get, loadProject, onDoc, P, toast, ui } from "./store";

export interface Saved { id: string; name: string; at: number; w: number; h: number; dur: number; thumb?: string; json: string }
interface BlobRow { key: string; blob: Blob; meta: AssetMeta }

/* ---------- ブラウザの中の保存場所 ---------- */
let dbp: Promise<IDBDatabase | null> | null = null;
const memP = new Map<string, Saved>(), memB = new Map<string, BlobRow>();
function db(): Promise<IDBDatabase | null> {
  return (dbp ??= new Promise((res) => {
    try {
      const r = indexedDB.open("hakudo", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("projects", { keyPath: "id" }); r.result.createObjectStore("blobs", { keyPath: "key" }); };
      r.onsuccess = () => res(r.result); r.onerror = () => { ui({ saved: "off" }); res(null); };
      setTimeout(() => res(null), 4000);
    } catch { ui({ saved: "off" }); res(null); }
  }));
}
const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
async function store(n: "projects" | "blobs", m: IDBTransactionMode = "readonly"): Promise<IDBObjectStore | null> { const d = await db(); return d ? d.transaction(n, m).objectStore(n) : null; }

export async function listProjects(): Promise<Saved[]> { const s = await store("projects"), a = s ? await req(s.getAll() as IDBRequest<Saved[]>) : [...memP.values()]; return a.sort((x, y) => y.at - x.at); }
export async function putProject(x: Saved): Promise<void> { const s = await store("projects", "readwrite"); if (s) await req(s.put(x)); else memP.set(x.id, x); }
export async function putBlob(key: string, blob: Blob, meta: AssetMeta): Promise<void> { const row = { key, blob, meta }; const s = await store("blobs", "readwrite"); if (s) await req(s.put(row)); else memB.set(key, row); }
export async function getBlob(key: string): Promise<BlobRow | undefined> { const s = await store("blobs"); return s ? req(s.get(key) as IDBRequest<BlobRow | undefined>) : memB.get(key); }
/** 名前の頭がそろった物を全部（会社の設定に使う） */
export async function allBlobs(head: string): Promise<BlobRow[]> { const s = await store("blobs"), a = s ? await req(s.getAll(IDBKeyRange.bound(head, head + "\uffff")) as IDBRequest<BlobRow[]>) : [...memB.values()].filter((r) => r.key.startsWith(head)); return a; }
export async function dropBlob(key: string): Promise<void> { const s = await store("blobs", "readwrite"); if (s) await req(s.delete(key)); memB.delete(key); }
export async function deleteProject(id: string): Promise<void> {
  const all = await listProjects(), gone = all.find((x) => x.id === id); if (!gone) return;
  const s = await store("projects", "readwrite"); if (s) await req(s.delete(id)); memP.delete(id);
  // ほかの作品でも使っていない素材だけ消す
  const used = new Set(all.filter((x) => x.id !== id).flatMap((x) => (JSON.parse(x.json) as Project).assets.map((a) => a.id)));
  for (const a of (JSON.parse(gone.json) as Project).assets) if (!used.has(a.id)) { const b = await store("blobs", "readwrite"); if (b) await req(b.delete(a.id)); memB.delete(a.id); }
}

/* ---------- 自動保存 ---------- */
let timer = 0, thumbAt = 0, thumb: string | undefined;
export async function saveNow(): Promise<void> {
  clearTimeout(timer); timer = 0; const p = P(); if (!p.scenes.length || p.id === "none") return;
  if (Date.now() - thumbAt > 15_000 || !thumb) { thumbAt = Date.now(); thumb = snap() ?? thumb; }
  try { await putProject({ id: p.id, name: p.name, at: Date.now(), w: p.w, h: p.h, dur: duration(p), thumb, json: JSON.stringify(p) }); if (P() === p && get().ui.saved !== "off") ui({ saved: "saved" }); }
  catch (e) { ui({ saved: "off" }); toast(`自動保存できませんでした：${(e as Error).message}。「ファイルに保存」を使ってください`, "bad"); }
}
function snap(): string | undefined {
  const c = player.canvas; if (!c || !c.width) return undefined;
  const k = Math.min(1, 360 / Math.max(c.width, c.height)), o = document.createElement("canvas"); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k);
  o.getContext("2d")!.drawImage(c, 0, 0, o.width, o.height); try { return o.toDataURL("image/jpeg", 0.8); } catch { return undefined; }
}
onDoc((p) => { if (p.id === "none") return; if (get().ui.saved !== "off") ui({ saved: "saving" }); clearTimeout(timer); timer = setTimeout(() => void saveNow(), 900) as unknown as number; });
addEventListener("visibilitychange", () => { if (document.hidden && timer) void saveNow(); });
addEventListener("beforeunload", (e) => { if (timer) { void saveNow(); if (get().ui.saved === "off") e.preventDefault(); } });

/* ---------- 開く ---------- */
export async function open(p: Project, blobs?: Map<string, Blob>): Promise<void> {
  thumb = undefined; thumbAt = 0; const missing: string[] = [];
  media.clear();
  // 1つのファイルに絵ごと入っている素材（会社のロゴなど）を取り出す
  for (const a of p.assets) if (a.data) { try { blobs = (blobs ?? new Map<string, Blob>()).set(a.id, dataBlob(a.data)); } catch (e) { console.error(e); } delete a.data; }
  await Promise.all(p.assets.map(async (a) => { const b = blobs?.get(a.id) ?? (await getBlob(a.id))?.blob; if (!b) { missing.push(a.name); return; } try { await media.add(a, b); if (blobs) await putBlob(a.id, b, a); } catch (e) { missing.push(a.name); console.error(e); } }));
  const lg = p.brand && measured(p.brand, media); if (lg) p = brandProject(p, lg);
  void ensureFonts(fontNeeds(p)); loadProject(p); player.welcome();
  if (missing.length) toast(`素材が見つかりません：${missing.slice(0, 3).join("、")}${missing.length > 3 ? ` ほか${missing.length - 3}件` : ""}`, "bad");
}
export async function openSaved(id: string): Promise<void> { const s = (await listProjects()).find((x) => x.id === id); if (!s) throw new Error("見つかりませんでした"); await open(sanitize(JSON.parse(s.json)).project); }

/** ページに埋め込まれた素材（data: の文字）を取り出す */
export const embedded = (json: string): Map<string, Blob> => new Map(Object.entries(JSON.parse(json || "{}") as Record<string, string>).map(([id, u]) => [id, dataBlob(u)]));
/** ファイル・貼り付けた文字から開く。.hakudo（素材入り）、JSON、作品が入った HTML（Claude のチャットで作った物）を受け付ける */
export async function openFile(f: Blob): Promise<string[]> {
  const u = new Uint8Array(await f.arrayBuffer()); let json: string; const blobs = new Map<string, Blob>();
  if (u[0] === 0x50 && u[1] === 0x4b) {
    const z = await new Promise<Record<string, Uint8Array>>((a, b) => unzip(u, (e, r) => (e ? b(e) : a(r))));
    if (!z["project.json"]) throw new Error("HAKUDO のファイルではないようです");
    json = strFromU8(z["project.json"]); const p = JSON.parse(json) as Project;
    for (const a of p.assets ?? []) { const d = z["assets/" + a.id]; if (d) blobs.set(a.id, new Blob([d as BlobPart], { type: a.mime })); }
  } else json = strFromU8(u);
  if (/^\s*(\ufeff)?<!doctype html/i.test(json.slice(0, 200))) {
    const at: Record<string, string> = {}; for (const m of json.matchAll(/<script type="application\/json" id="hk-(project|assets)">([^<]*)<\/script>/g)) at[m[1]!] = m[2]!;
    if (!at.project) throw new Error("この HTML には作品が入っていません");
    json = at.project; if (at.assets) for (const [k, v] of embedded(at.assets)) blobs.set(k, v);
  }
  return openJson(json, blobs);
}
export async function openJson(json: string, blobs = new Map<string, Blob>()): Promise<string[]> {
  let x: unknown; try { x = JSON.parse(json); } catch { throw new Error("ファイルの中身を読めませんでした（JSON の形が崩れています）"); }
  const { project, notes } = sanitize(x); if (!project.scenes.length) throw new Error("場面が1つも入っていません");
  const known = (await listProjects()).some((s) => s.id === project.id); if (known) project.id = uid("p");
  await open(project, blobs); await saveNow(); return notes;
}
export async function packFile(p: Project): Promise<Blob> {
  const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = { "project.json": [strToU8(JSON.stringify(p, null, 1)), { level: 6 }] };
  for (const a of p.assets) { const b = media.assets.get(a.id)?.blob; if (b) files["assets/" + a.id] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }]; }
  return new Blob([(await new Promise<Uint8Array>((r, x) => zip(files, (e, d) => (e ? x(e) : r(d))))) as BlobPart], { type: "application/zip" });
}
/** 素材を読み込んで作品に足す */
export async function importAsset(f: File): Promise<AssetMeta> { const id = uid("m"), m0 = await Media.probe(f, f.name, id), m = await media.add(m0, f); await putBlob(id, f, m); return m; }


/* アーティファクトが新しい版に変わっても、開いていた作品に戻れるようにする */
export function hot(): void { if (hosted()) window.claude?.hot?.snapshot(() => ({ id: P().id })); }
