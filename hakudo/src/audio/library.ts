import type { Media } from "../engine/media";
import { cueTimes } from "../engine/render";
import type { Project } from "../engine/types";
import type { MixSource, Pcm } from "./mix";
import { embedded } from "../engine/embed";
import { sfxInfo, songInfo } from "./library-index";

export { SFX, SFX_CATS, sfxInfo, SONGS, songInfo, type SfxInfo, type Song } from "./library-index";

let bin: Promise<Uint8Array> | null = null;
const cache = new Map<string, Promise<Pcm & { sync: number }>>(), ready = new Map<string, Pcm & { sync: number }>();
export function loadSfx(id: string, media: Media): Promise<Pcm & { sync: number }> {
  let p = cache.get(id);
  if (!p) {
    const s = sfxInfo(id);
    const a = s ? undefined : own(id, media); if (a) return Promise.resolve(a);
    if (!s) return Promise.reject(new Error(`効果音「${id}」はありません`));
    p = (async () => { bin ??= embedded("sfx.bin"); const u = await bin; const d = await media.decode(new Blob([u.slice(s.at, s.at + s.len)], { type: "audio/mpeg" }), s.label); const v = { ...d, sync: s.sync }; ready.set(id, v); return v; })();
    cache.set(id, p); p.catch(() => cache.delete(id));
  }
  return p;
}
let songBin: Promise<Uint8Array> | null = null;
const songJobs = new WeakMap<Media, Map<string, Promise<void>>>();
/** 内蔵の曲を「song:名前」という素材として使えるようにする */
export function loadSong(src: string, media: Media): Promise<void> {
  const s = songInfo(src);
  if (!s) return Promise.reject(new Error(`曲「${src}」はありません`));
  if (media.assets.get(src)?.pcm) return Promise.resolve();
  let m = songJobs.get(media); if (!m) songJobs.set(media, (m = new Map()));
  let j = m.get(src);
  if (!j) { j = (async () => { songBin ??= embedded("songs.bin"); const u = await songBin; await media.add({ id: src, name: s.name, kind: "audio", mime: "audio/mpeg" }, new Blob([u.slice(s.at, s.at + s.len)], { type: "audio/mpeg" })); })(); m.set(src, j); j.catch(() => m!.delete(src)).then(() => m!.delete(src)); }
  return j;
}
/** 作品で使う曲と効果音を全部読み込む */
export async function ensureAudio(p: Project, media: Media): Promise<MixSource> {
  const src = p.audio.bgm?.src;
  if (src?.startsWith("song:")) await loadSong(src, media);
  return mixSource(cueTimes(p).map((c) => c.sound), media);
}
const mine = new WeakMap<Float32Array, Pcm & { sync: number }>();
function own(id: string, media: Media): (Pcm & { sync: number }) | undefined { const a = media.assets.get(id), p = a?.pcm; if (!p) return undefined; let v = mine.get(p.ch[0]!); if (!v) mine.set(p.ch[0]!, (v = { ...p, sync: a.meta.sync ?? 0 })); return v; }
/** 使う効果音を先に全部読み込み、ミックスに渡せる形にする */
export async function mixSource(sounds: Iterable<string>, media: Media): Promise<MixSource> {
  await Promise.all([...new Set(sounds)].filter((s) => sfxInfo(s)).map((s) => loadSfx(s, media)));
  // 内蔵の音に無い id は、この動画のために入れた音（素材）
  return { pcm: (id) => media.assets.get(id)?.pcm, sfx: (id) => ready.get(id) ?? own(id, media) };
}
