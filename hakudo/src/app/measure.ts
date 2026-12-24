import { logoFacts } from "../engine/logo";
import type { Media } from "../engine/media";
import type { Brand, LogoArt } from "../engine/types";

/** data: の文字を、ファイルの中身に戻す（通信を使わない） */
export function dataBlob(u: string): Blob { const i = u.indexOf(","), h = u.slice(5, i), type = h.split(";")[0] ?? "", s = /;base64/i.test(h) ? atob(u.slice(i + 1)) : unescape(encodeURIComponent(decodeURIComponent(u.slice(i + 1)))), b = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) b[k] = s.charCodeAt(k); return new Blob([b], { type }); }
/** ロゴの色と形を調べる。絵そのものには手を付けない */
export function factsOf(img: CanvasImageSource, w: number, h: number): Pick<LogoArt, "w" | "h" | "inks" | "back"> { const k = Math.min(1, 200 / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k)); const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, c.width, c.height); const f = logoFacts(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); return { inks: f.inks, ...(f.back ? { back: f.back } : {}), w, h }; }
/** 大きさか色の分からないロゴがあれば、調べて埋めた設定を返す。直す所が無ければ null */
export function measured(b: Brand, m: Media): Brand | null {
  const L = b.logo; if (!L) return null; let n = 0; const f = (a: LogoArt): LogoArt => { const q = m.assets.get(a.src); if (!q?.img || (a.inks?.length && a.w > 1)) return a; n++; return { ...a, ...factsOf(q.img, q.meta.w ?? 1, q.meta.h ?? 1) }; };
  const a = f(L), l = L.light && f(L.light); return n ? { ...b, logo: { ...L, ...a, ...(l ? { light: l } : {}), ...(L.w <= 1 ? { word: a.w / a.h > 2.2 } : {}) } } : null;
}
