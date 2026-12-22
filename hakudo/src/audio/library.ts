import type { Media } from "../engine/media";
import index from "./sfx-index.json";
import type { MixSource, Pcm } from "./mix";

export interface SfxInfo { id: string; cat: string; label: string; src: string; dur: number; sync: number; peaks: number[]; at: number; len: number }
export const SFX = index as SfxInfo[];
export const SFX_CATS = [...new Set(SFX.map((s) => s.cat))];
const BY = new Map(SFX.map((s) => [s.id, s]));
export const sfxInfo = (id: string): SfxInfo | undefined => BY.get(id);
export interface Song { id: string; name: string; bpm: number; key: string; dur: number; mood: string; beats?: number[]; bar?: number }

let bin: Promise<Uint8Array> | null = null;
/** 埋め込んだデータ（1ファイル版）か、public フォルダのファイルを読む */
export async function embedded(name: string): Promise<Uint8Array> {
  const el = document.getElementById("hk-" + name);
  if (el?.textContent) { const s = atob(el.textContent.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  const r = await fetch(import.meta.env.BASE_URL + name);
  if (!r.ok) throw new Error(`内蔵データ ${name} を読めませんでした`);
  return new Uint8Array(await r.arrayBuffer());
}
const cache = new Map<string, Promise<Pcm & { sync: number }>>(), ready = new Map<string, Pcm & { sync: number }>();
export function loadSfx(id: string, media: Media): Promise<Pcm & { sync: number }> {
  let p = cache.get(id);
  if (!p) {
    const s = BY.get(id);
    if (!s) return Promise.reject(new Error(`効果音「${id}」はありません`));
    p = (async () => { bin ??= embedded("sfx.bin"); const u = await bin; const d = await media.decode(new Blob([u.slice(s.at, s.at + s.len)], { type: "audio/mpeg" }), s.label); const v = { ...d, sync: s.sync }; ready.set(id, v); return v; })();
    cache.set(id, p); p.catch(() => cache.delete(id));
  }
  return p;
}
/** 使う効果音を先に全部読み込み、ミックスに渡せる形にする */
export async function mixSource(sounds: Iterable<string>, media: Media): Promise<MixSource> {
  await Promise.all([...new Set(sounds)].filter((s) => BY.has(s)).map((s) => loadSfx(s, media)));
  return { pcm: (id) => media.assets.get(id)?.pcm, sfx: (id) => ready.get(id) };
}
