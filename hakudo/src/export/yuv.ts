/** 下の行から並んだ RGBA を、放送・配信と同じ BT.709 標準レンジ（16〜235）の I420 にする。ブラウザ任せの変換だと、編集ソフトで濃さが変わることがある */
export function toI420(s: Uint8Array, W: number, H: number): Uint8Array<ArrayBuffer> {
  const cw = W >> 1, ch = H >> 1, o = new Uint8Array(W * H + 2 * cw * ch), U = W * H, V = U + cw * ch, R = new Uint32Array(s.buffer, s.byteOffset, W * H);
  for (let y = 0; y < H; y += 2) {
    let a = (H - 1 - y) * W, b = a - W, p = y * W, q = p + W, u = U + (y >> 1) * cw, v = V + (y >> 1) * cw;
    for (let x = 0; x < W; x += 2) {
      const c0 = R[a++]!, c1 = R[a++]!, c2 = R[b++]!, c3 = R[b++]!;
      const r0 = c0 & 255, g0 = (c0 >> 8) & 255, b0 = (c0 >> 16) & 255, r1 = c1 & 255, g1 = (c1 >> 8) & 255, b1 = (c1 >> 16) & 255, r2 = c2 & 255, g2 = (c2 >> 8) & 255, b2 = (c2 >> 16) & 255, r3 = c3 & 255, g3 = (c3 >> 8) & 255, b3 = (c3 >> 16) & 255;
      o[p++] = (11966 * r0 + 40254 * g0 + 4064 * b0 + 1081344) >> 16; o[p++] = (11966 * r1 + 40254 * g1 + 4064 * b1 + 1081344) >> 16;
      o[q++] = (11966 * r2 + 40254 * g2 + 4064 * b2 + 1081344) >> 16; o[q++] = (11966 * r3 + 40254 * g3 + 4064 * b3 + 1081344) >> 16;
      const r = r0 + r1 + r2 + r3, g = g0 + g1 + g2 + g3, l = b0 + b1 + b2 + b3;
      o[u++] = (-6596 * r - 22189 * g + 28785 * l + 33685504) >> 18; o[v++] = (28785 * r - 26145 * g - 2640 * l + 33685504) >> 18;
    }
  }
  return o;
}
export const BT709: VideoColorSpaceInit = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false };
