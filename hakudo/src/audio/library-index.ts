import index from "./sfx-index.json" with { type: "json" };
import songs from "./songs.json" with { type: "json" };

/** 内蔵の効果音と曲の目録。画面のない所（コマンドラインなど）でも読める */
export interface SfxInfo { id: string; cat: string; label: string; src: string; dur: number; sync: number; peaks: number[]; at: number; len: number; /** 耳での聞こえやすさ（dB。全体の真ん中が 0）。scripts/sfx/ear.py */ ear?: number }
export const SFX = index as SfxInfo[];
export const SFX_CATS = [...new Set(SFX.map((s) => s.cat))];
const BY = new Map(SFX.map((s) => [s.id, s]));
export const sfxInfo = (id: string): SfxInfo | undefined => BY.get(id);
/** 内蔵の曲。頭（0秒）が小節の頭になるように切ってある */
export interface Song { id: string; name: string; mood: string; bpm: number; key: string; dur: number; at: number; len: number }
export const SONGS = songs as Song[];
export const songInfo = (src: string | undefined): Song | undefined => (src?.startsWith("song:") ? SONGS.find((s) => "song:" + s.id === src) : undefined);
