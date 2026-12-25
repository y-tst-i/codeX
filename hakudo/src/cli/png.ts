import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";
import type { Px } from "../kit/cutout";

/* 画像の読み書き。PNG はここだけで、ほかの形式は ffmpeg で PNG にしてから読む */
const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), paeth = (a: number, b: number, c: number): number => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };
export const isPng = (b: Buffer): boolean => b.subarray(0, 8).equals(SIG);
function own(b: Buffer): Px | null {
  if (!isPng(b)) return null; let p = 8, w = 0, h = 0, bits = 0, type = 0, lace = 0, plte: Buffer | null = null, trns: Buffer | null = null; const Z: Buffer[] = [];
  while (p + 8 <= b.length) { const n = b.readUInt32BE(p), k = b.toString("latin1", p + 4, p + 8), q = b.subarray(p + 8, p + 8 + n); if (k === "IHDR") { w = q.readUInt32BE(0); h = q.readUInt32BE(4); bits = q[8]!; type = q[9]!; lace = q[12]!; } else if (k === "PLTE") plte = q; else if (k === "tRNS") trns = q; else if (k === "IDAT") Z.push(q); else if (k === "IEND") break; p += n + 12; }
  const C = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type]; if (!C || lace || !w || !h || w * h > 1.2e8 || (bits < 8 && type !== 3 && type !== 0)) return null; const raw = inflateSync(Buffer.concat(Z), { maxOutputLength: 1 << 30 }), bpp = Math.max(1, (C * bits) >> 3), line = Math.ceil((w * C * bits) / 8), cur = Buffer.alloc(line), old = Buffer.alloc(line), d = new Uint8Array(w * h * 4); if (raw.length < (line + 1) * h) return null;
  for (let y = 0; y < h; y++) {
    const s = y * (line + 1), f = raw[s]!; for (let i = 0; i < line; i++) { const x = raw[s + 1 + i]!, a = i >= bpp ? cur[i - bpp]! : 0, u = old[i]!, c = i >= bpp ? old[i - bpp]! : 0; cur[i] = f === 0 ? x : f === 1 ? x + a : f === 2 ? x + u : f === 3 ? x + ((a + u) >> 1) : x + paeth(a, u, c); } old.set(cur);
    const v = (i: number): number => (bits === 16 ? cur[i * 2]! : bits === 8 ? cur[i]! : (cur[(i * bits) >> 3]! >> (8 - bits - ((i * bits) & 7))) & ((1 << bits) - 1)); for (let x = 0; x < w; x++) { const q = (y * w + x) * 4; if (type === 3) { const k = v(x); d[q] = plte?.[k * 3] ?? 0; d[q + 1] = plte?.[k * 3 + 1] ?? 0; d[q + 2] = plte?.[k * 3 + 2] ?? 0; d[q + 3] = trns?.[k] ?? 255; } else if (type === 0 || type === 4) { const g = bits < 8 ? (v(x) * 255) / ((1 << bits) - 1) : v(x * C); d[q] = d[q + 1] = d[q + 2] = g; d[q + 3] = type === 4 ? v(x * 2 + 1) : trns && bits <= 8 && v(x) === trns[1] ? 0 : 255; } else { d[q] = v(x * C); d[q + 1] = v(x * C + 1); d[q + 2] = v(x * C + 2); d[q + 3] = type === 6 ? v(x * 4 + 3) : trns && trns.length >= 6 && bits === 8 && d[q] === trns[1] && d[q + 1] === trns[3] && d[q + 2] === trns[5] ? 0 : 255; } }
  }
  return { w, h, d };
}
/** 名前に頼らず、中身を見て読む */
export function readPx(name: string, b: Buffer, die: (m: string) => never): Px {
  const o = (() => { try { return own(b); } catch { return null; } })(); if (o) return o; const c = spawnSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-frames:v", "1", "-pix_fmt", "rgba", "-c:v", "png", "-f", "image2pipe", "-"], { input: b, maxBuffer: 1 << 29 });
  if (c.error && (c.error as NodeJS.ErrnoException).code === "ENOENT") return die(`${name}：PNG のほかの形式を読むには ffmpeg が必要です。ChatGPT に「PNGで渡して」と頼み直すか、ffmpeg のある環境で入れてください`); return (c.stdout?.length ? own(c.stdout) : null) ?? die(`${name} は、画像として読めませんでした（中身が壊れているか、画像ではないファイルです）`);
}
const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = (b: Buffer): number => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function writePng(p: Px): Buffer {
  const { w, h, d } = p; let solid = true; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) { solid = false; break; } const C = solid ? 3 : 4, line = w * C, raw = Buffer.alloc((line + 1) * h), cur = Buffer.alloc(line), old = Buffer.alloc(line), t = Buffer.alloc(line);
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) for (let k = 0; k < C; k++) cur[x * C + k] = d[(y * w + x) * 4 + k]!; let best = Infinity; for (const f of [1, 2, 3, 4]) { let e = 0; for (let i = 0; i < line; i++) { const a = i >= C ? cur[i - C]! : 0, u = old[i]!, c = i >= C ? old[i - C]! : 0, v = (cur[i]! - (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : paeth(a, u, c))) & 255; t[i] = v; e += v < 128 ? v : 256 - v; } if (e < best) { best = e; raw[y * (line + 1)] = f; t.copy(raw, y * (line + 1) + 1); } } old.set(cur); }
  const part = (k: string, q: Buffer): Buffer => { const x = Buffer.concat([Buffer.from(k, "latin1"), q]), o = Buffer.alloc(x.length + 8); o.writeUInt32BE(q.length, 0); x.copy(o, 4); o.writeUInt32BE(crc(x), x.length + 4); return o; }, H = Buffer.alloc(13); H.writeUInt32BE(w, 0); H.writeUInt32BE(h, 4); H[8] = 8; H[9] = solid ? 2 : 6; return Buffer.concat([SIG, part("IHDR", H), part("IDAT", deflateSync(raw, { level: 9 })), part("IEND", Buffer.alloc(0))]);
}
/** 縮めた写し。見て確かめる絵を作る時に使う */
export function shrink(p: Px, w: number, h: number): Px { const o: Px = { w, h, d: new Uint8Array(w * h * 4) }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X0 = Math.floor((x * p.w) / w), X1 = Math.max(X0 + 1, Math.floor(((x + 1) * p.w) / w)), Y0 = Math.floor((y * p.h) / h), Y1 = Math.max(Y0 + 1, Math.floor(((y + 1) * p.h) / h)); let r = 0, g = 0, b = 0, a = 0, n = 0; for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) { const q = (Y * p.w + X) * 4, k = p.d[q + 3]!; r += p.d[q]! * k; g += p.d[q + 1]! * k; b += p.d[q + 2]! * k; a += k; n++; } const q = (y * w + x) * 4; if (a) { o.d[q] = r / a; o.d[q + 1] = g / a; o.d[q + 2] = b / a; o.d[q + 3] = a / n; } } return o; }
/** 開かずに、画像の横と縦だけを読む（PNG・JPEG・WebP） */
export function sizeOf(f: string): { w: number; h: number } | null {
  try {
    const b = readFileSync(f); if (isPng(b)) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b[0] === 0xff && b[1] === 0xd8) { let p = 2; while (p + 9 < b.length) { if (b[p] !== 0xff) { p++; continue; } const m = b[p + 1]!; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(p + 7), h: b.readUInt16BE(p + 5) }; p += m === 0xff ? 1 : m === 1 || (m >= 0xd0 && m <= 0xd9) ? 2 : 2 + b.readUInt16BE(p + 2); } return null; }
    if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") { const k = b.toString("latin1", 12, 16); if (k === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) }; if (k === "VP8L") { const n = b.readUInt32LE(21); return { w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) }; } if (k === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }; }
  } catch { /* 読めない時は、開いた時に分かる */ } return null;
}
