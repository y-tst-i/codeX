/** GIF を作る。コマごとに色を選び直し、誤差を隣へ散らして階調の縞を抑える */
export class GifWriter {
  parts: Uint8Array[] = [];
  private acc = 0;
  constructor(readonly w: number, readonly h: number, readonly fps: number) {
    const le = (v: number) => [v & 255, v >> 8];
    this.parts.push(new Uint8Array([71, 73, 70, 56, 57, 97, ...le(w), ...le(h), 0x70, 0, 0, 0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0]));
  }
  frame(idx: Uint8Array, pal: Uint8Array): void {
    this.acc += 100 / this.fps; const d = Math.max(2, Math.round(this.acc)); this.acc -= d;
    const le = (v: number) => [v & 255, v >> 8];
    this.parts.push(new Uint8Array([0x21, 0xf9, 4, 4, ...le(d), 0, 0, 0x2c, 0, 0, 0, 0, ...le(this.w), ...le(this.h), 0x87]), pal, lzw(idx));
  }
  blob(): Blob { return new Blob([...(this.parts as BlobPart[]), new Uint8Array([0x3b])], { type: "image/gif" }); }
}
function lzw(idx: Uint8Array): Uint8Array {
  const out: number[] = [8], buf = new Uint8Array(255); let n = 0, acc = 0, bits = 0, size = 9, next = 258;
  const byte = (b: number) => { buf[n++] = b; if (n === 255) { out.push(255); for (let i = 0; i < 255; i++) out.push(buf[i]!); n = 0; } };
  const put = (c: number) => { acc |= c << bits; bits += size; while (bits >= 8) { byte(acc & 255); acc >>>= 8; bits -= 8; } };
  const H = 1 << 14, key = new Int32Array(H).fill(-1), val = new Int16Array(H);
  put(256); let cur = idx[0]!;
  for (let i = 1; i < idx.length; i++) {
    const c = idx[i]!, k = (cur << 8) | c; let h = ((c << 6) ^ cur) & (H - 1);
    while (key[h] !== -1 && key[h] !== k) h = (h + 1) & (H - 1);
    if (key[h] === k) { cur = val[h]!; continue; }
    put(cur);
    if (next < 4096) { key[h] = k; val[h] = next++; if (next > 1 << size && size < 12) size++; }
    else { put(256); key.fill(-1); size = 9; next = 258; }
    cur = c;
  }
  put(cur); put(257); if (bits > 0) byte(acc & 255);
  if (n) { out.push(n); for (let i = 0; i < n; i++) out.push(buf[i]!); } out.push(0);
  return Uint8Array.from(out);
}
/** 中央値で箱を割っていく方法で 256 色を選ぶ */
function palette(px: Uint8ClampedArray): Uint8Array {
  const hist = new Map<number, number>(), step = Math.max(4, Math.floor(px.length / 4 / 60000) * 4);
  for (let i = 0; i < px.length; i += step) { const k = ((px[i]! >> 3) << 10) | ((px[i + 1]! >> 3) << 5) | (px[i + 2]! >> 3); hist.set(k, (hist.get(k) ?? 0) + 1); }
  type Q = [number, number, number, number]; const all: Q[] = [...hist].map(([k, n]) => [(k >> 10) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4, n]);
  const info = (b: Q[]) => { const r = [0, 1, 2].map((c) => { let lo = 255, hi = 0; for (const q of b) { lo = Math.min(lo, q[c]!); hi = Math.max(hi, q[c]!); } return (hi - lo) * [1, 1.2, 0.8][c]!; }), ax = r.indexOf(Math.max(...r)); return { b, ax, w: r[ax]! * Math.sqrt(b.reduce((s, q) => s + q[3], 0)) }; };
  const boxes = [info(all)];
  while (boxes.length < 256) { let bi = -1, bw = 0; boxes.forEach((x, i) => { if (x.b.length > 1 && x.w > bw) { bw = x.w; bi = i; } }); if (bi < 0) break; const x = boxes[bi]!, s = x.b.sort((p, q) => p[x.ax]! - q[x.ax]!), half = s.reduce((a, q) => a + q[3], 0) / 2; let a = 0, k = 0; while (k < s.length - 1 && a + s[k]![3] <= half) a += s[k++]![3]; k = Math.max(1, k); boxes[bi] = info(s.slice(0, k)); boxes.push(info(s.slice(k))); }
  const out = new Uint8Array(768); boxes.forEach(({ b }, i) => { let r = 0, g = 0, l = 0, n = 0; for (const q of b) { r += q[0] * q[3]; g += q[1] * q[3]; l += q[2] * q[3]; n += q[3]; } out[i * 3] = r / (n || 1); out[i * 3 + 1] = g / (n || 1); out[i * 3 + 2] = l / (n || 1); });
  return out;
}
export function encodeGif(g: GifWriter, px: Uint8ClampedArray): void {
  const pal = palette(px), { w, h } = g, idx = new Uint8Array(w * h), cache = new Int16Array(32768).fill(-1), er = new Float32Array((w + 2) * 6);
  const near = (r: number, G: number, b: number): number => { const k = ((r >> 3) << 10) | ((G >> 3) << 5) | (b >> 3); let c = cache[k]!; if (c >= 0) return c; let bd = 1e9; c = 0; for (let i = 0; i < 256; i++) { const x = r - pal[i * 3]!, y = G - pal[i * 3 + 1]!, z = b - pal[i * 3 + 2]!, d = x * x * 0.9 + y * y * 1.3 + z * z * 0.6; if (d < bd) { bd = d; c = i; } } return (cache[k] = c); };
  const row = (w + 2) * 3, cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let y = 0; y < h; y++) {
    const A = (y & 1) * row, B = row - A; er.fill(0, B, B + row);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, e = A + (x + 1) * 3, r = cl(px[i]! + er[e]! * 0.8), G = cl(px[i + 1]! + er[e + 1]! * 0.8), b = cl(px[i + 2]! + er[e + 2]! * 0.8), c = near(r, G, b); idx[y * w + x] = c;
      for (let k = 0; k < 3; k++) { const d = (k === 0 ? r : k === 1 ? G : b) - pal[c * 3 + k]!, f = B + (x + 1) * 3 + k; er[e + 3 + k]! += d * 0.4375; er[f - 3]! += d * 0.1875; er[f]! += d * 0.3125; er[f + 3]! += d * 0.0625; }
    }
  }
  g.frame(idx, pal);
}
