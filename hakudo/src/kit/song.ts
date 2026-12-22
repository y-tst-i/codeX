import type { Analysis } from "../audio/analyze";
import { duration } from "../engine/render";
import type { Project } from "../engine/types";
import { retempoProject } from "./edit";

/** 曲を作品に入れる。拍を調べた結果（an）があれば、場面の切れ目を曲のテンポに合わせる。画面とコマンドの両方から使う */
export function withSong(p: Project, m: { src: string; name?: string; bpm?: number }, an: Analysis | null, len?: number, fit = true): Project {
  const bpm = m.bpm ?? an?.bpm ?? p.audio.bpm, off = an ? an.beats[an.bar] ?? 0 : 0, far = Math.abs(bpm / p.audio.bpm - 1) > 0.12, b = 60 / bpm;
  // テンポが近ければ拍の数を保つ。大きく違えば（半分・倍に数えた時も）秒数を保ち、一番近い拍で切る
  const q = fit && Math.abs(bpm - p.audio.bpm) > 0.01 ? retempoProject(p, bpm, far ? p.scenes.map((s) => Math.max(1, Math.round(s.dur / b)) * b) : undefined) : p;
  const D = duration(q), rest = len === undefined ? D : len - off, clear = !an || an.conf >= 0.25;
  return { ...q, audio: { ...q.audio, bgm: { src: m.src, ...(m.name ? { name: m.name } : {}), offset: +off.toFixed(4), fadeOut: 1.4, ...(clear || rest < D - 0.5 ? { fit: true } : {}) }, bpm, beat0: 0, ...(an ? { beats: an.beats.map((b) => +b.toFixed(4)) } : { beats: undefined }) } };
}
