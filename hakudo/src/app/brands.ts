import { brandArt, brandFile, LIGHT_ID, LOGO_ID, readBrand } from "../engine/brand";
import { Media } from "../engine/media";
import { uid } from "../engine/rng";
import type { AssetMeta, Brand, LogoArt, Project } from "../engine/types";
import { brandProject } from "../kit/edit";
import { dataBlob, factsOf, measured } from "./measure";
import { allBlobs, dropBlob, putBlob } from "./persist";
import { media } from "./player";

/* 会社の設定の保存場所。作品とは別に、このブラウザの中に置く。1社が1つのまとまりで、ロゴの絵も一緒に入る */

/** 保存した会社。files はロゴの絵（素材の id → 絵） */
export interface Company { brand: Brand; files: Record<string, { blob: Blob; name: string }> }
const KEY = "brand:", NOW = "hk-brand";
const toData = (b: Blob): Promise<string> => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });

export async function readLogo(file: File, light: boolean): Promise<{ art: LogoArt; blob: Blob; name: string }> { const m = new Media(), meta = await Media.probe(file, file.name, "x"); if (meta.kind !== "image") throw new Error("ロゴは、画像（PNG・SVG・JPG・WebP）を選んでください"); const a = await m.add(meta, file), q = m.assets.get("x")!; return { art: { src: `${light ? LIGHT_ID : LOGO_ID}_${uid("g")}`, ...factsOf(q.img!, a.w!, a.h!) }, blob: file, name: file.name }; }

export async function listCompanies(): Promise<Company[]> { const o: Company[] = []; for (const r of await allBlobs(KEY)) try { o.push(await parse(JSON.parse(await r.blob.text()))); } catch (e) { console.error(e); } return o.sort((a, b) => a.brand.name.localeCompare(b.brand.name, "ja")); }
export async function saveCompany(c: Company): Promise<void> { const t = JSON.stringify(await pack(c)); await putBlob(KEY + c.brand.id, new Blob([t], { type: "application/json" }), { id: KEY + c.brand.id, name: c.brand.name, kind: "image", mime: "application/json" }); }
export const deleteCompany = (id: string): Promise<void> => dropBlob(KEY + id);
/** ファイルの形にする（ロゴの絵も中に入る） */
export async function pack(c: Company): Promise<Record<string, unknown>> { const d: Record<string, string> = {}; for (const [k, f] of Object.entries(c.files)) d[k] = await toData(f.blob); const o = brandFile(c.brand, d), L = c.brand.logo, q = o.logo as { src?: string; light?: { src?: string } } | undefined; if (q && L) { q.src = L.src; if (q.light && L.light) q.light.src = L.light.src; } return o; }
/** ファイルから読む。読めない時は理由つきで失敗する */
export async function parse(x: unknown): Promise<Company & { notes: string[] }> {
  const { brand, notes } = readBrand(x); if (!brand) throw new Error(notes[notes.length - 1] ?? "会社の設定を読めませんでした"); const files: Company["files"] = {}; for (const a of brandArt(x)) files[a.id] = { blob: dataBlob(a.data), name: a.name };
  if (brand.logo && !files[brand.logo.src]) { notes.push("ロゴの絵が入っていないので、ロゴなしで読みました"); delete brand.logo; } if (brand.logo?.light && !files[brand.logo.light.src]) delete brand.logo.light;
  if (brand.logo && (!brand.logo.inks?.length || brand.logo.w <= 1)) { const m = new Media(); for (const [id, f] of Object.entries(files)) await m.add({ id, name: f.name, kind: "image", mime: f.blob.type }, f.blob); return { brand: measured(brand, m) ?? brand, files, notes }; }
  return { brand, files, notes };
}
/** いま使う会社。次に作る動画にも効く */
export const current = (): string => { try { return localStorage.getItem(NOW) ?? ""; } catch { return ""; } };
export const setCurrent = (id: string): void => { try { if (id) localStorage.setItem(NOW, id); else localStorage.removeItem(NOW); } catch { /* 保存できない環境では、この作品だけに効く */ } };
/** 作品に会社の設定を着せる（null で外す）。ロゴの絵は素材として足す */
export async function dressUp(p: Project, c: Company | null): Promise<Project> {
  const old = new Set([p.brand?.logo?.src, p.brand?.logo?.light?.src]), keep = p.assets.filter((a) => !old.has(a.id)), L = c?.brand.logo, add: AssetMeta[] = [];
  for (const a of [L, L?.light]) { const f = a && c!.files[a.src]; if (!a || !f) continue; const meta: AssetMeta = { id: a.src, name: f.name || "ロゴ", kind: "image", mime: f.blob.type || "image/png" }, m = await media.add(meta, f.blob); await putBlob(a.src, f.blob, m); add.push(m); }
  return brandProject({ ...p, assets: [...keep, ...add] }, c?.brand ?? null);
}
