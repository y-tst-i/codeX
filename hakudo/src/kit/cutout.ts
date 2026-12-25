/* 外で作ってもらった画像を、動画にそのまま置ける形に整えて、測る。
   届く切り抜きには決まったくせがある：物の中が全体に1%ほど透ける、外側にごく薄い背景が残る、透明な所の下にでたらめな色が隠れている、余白が広い。どれも、ここで直してから使う */

/** 1画素が RGBA の4つの数で並ぶ絵 */
export interface Px { w: number; h: number; d: Uint8Array }
export interface Seen { /** 物の中で、透けている所（%） */ inner: number; /** 物から離れた所に残る、薄い背景（%） */ haze: number; /** 縁の色が、すぐ内側の色とかけ離れている所（%） */ stain: number; /** 縁に残った白い線（%） */ halo: number }
export interface Cut { img: Px; /** 物の大きさ（余白を除く） */ box: { w: number; h: number }; /** 直した所 */ notes: string[]; /** 直せないので、頼み直す所 */ faults: string[]; /** 使えない（背景を抜けない） */ dead?: boolean; before: Seen; after: Seen }
/** 周りに残す余白 */
export const PAD = 24;
const lum = (d: Uint8Array, i: number): number => d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114, pct = (x: number): string => (x < 0.1 ? "0.1%未満" : `${x.toFixed(1)}%`);

/** 種の画素から外へ広がり、いちばん近い種の番号と距離を返す。max より遠い所は -1 */
function near(w: number, h: number, seed: (i: number) => boolean, max: number, pass: (i: number) => boolean = () => true): { from: Int32Array; dist: Int16Array } {
  const n = w * h, from = new Int32Array(n).fill(-1), dist = new Int16Array(n).fill(-1); let Q: number[] = []; for (let i = 0; i < n; i++) if (seed(i)) { from[i] = i; dist[i] = 0; const x = i % w; if ((x && !seed(i - 1)) || (x < w - 1 && !seed(i + 1)) || (i >= w && !seed(i - w)) || (i < n - w && !seed(i + w))) Q.push(i); }
  for (let k = 1; k <= max && Q.length; k++) { const N: number[] = []; for (const i of Q) { const x = i % w; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (k % 2 && dx && dy) continue; const X = x + dx, j = i + dy * w + dx; if (X < 0 || X >= w || j < 0 || j >= n || dist[j]! >= 0 || !pass(j)) continue; dist[j] = k; from[j] = from[i]!; N.push(j); } } Q = N; }
  return { from, dist };
}
/** つながったかたまりごとに番号を付け、大きさを返す */
function blobs(w: number, h: number, on: (i: number) => boolean): { id: Int32Array; size: number[] } {
  const n = w * h, id = new Int32Array(n), size = [0], S: number[] = []; for (let s = 0; s < n; s++) { if (id[s] || !on(s)) continue; const k = size.length; let c = 0; id[s] = k; S.push(s); while (S.length) { const i = S.pop()!, x = i % w; c++; for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, i >= w], [i + w, i < n - w]] as const) if (ok && !id[j] && on(j)) { id[j] = k; S.push(j); } } size.push(c); }
  return { id, size };
}
/** 数の並びの、下から q の割合の所 */
const at = (H: Uint32Array, q: number): number => { let n = 0; for (const v of H) n += v; let c = 0; for (let i = 0; i < H.length; i++) { c += H[i]!; if (c >= n * q && c) return i; } return 0; };

/** 縁と透けを測る。直す前にも後にも、同じ測り方をする */
export function seen(p: Px): Seen {
  const { w, h, d } = p, n = w * h, a = (i: number): number => d[i * 4 + 3]!, out = near(w, h, (i) => a(i) <= 128, 8), into = near(w, h, (i) => a(i) > 128, 10), far = near(w, h, (i) => a(i) >= 247 && (out.dist[i]! < 0 || out.dist[i]! > 3), 14); let core = 0, thin = 0, haze = 0, edge = 0, stain = 0, ring = 0, white = 0;
  for (let i = 0; i < n; i++) {
    const A = a(i); if (A > 128 && out.dist[i]! < 0) { core++; if (A < 254) thin++; } if (A > 0 && into.dist[i]! < 0) haze++; const f = far.from[i]!; if (f < 0) continue;
    if (A > 12 && A < 240 && into.dist[i]! >= 0 && out.dist[i]! >= 0) { edge++; const e = Math.max(...[0, 1, 2].map((k) => Math.abs(d[i * 4 + k]! - d[f * 4 + k]!))); if (e > 90) stain++; }
    if (A >= 240 && out.dist[i]! > 0 && out.dist[i]! <= 2) { ring++; const q = i * 4, m = Math.max(d[q]!, d[q + 1]!, d[q + 2]!), s = m - Math.min(d[q]!, d[q + 1]!, d[q + 2]!); if (m > 232 && s < 24 && lum(d, f * 4) < 165) white++; }
  }
  return { inner: core ? (thin / core) * 100 : 0, haze: (haze / n) * 100, stain: edge ? (stain / edge) * 100 : 0, halo: ring ? (white / ring) * 100 : 0 };
}
/** 縁と透けの検査に通るか。通らない点を言葉で返す */
export const flaws = (s: Seen): string[] => [...(s.inner > 0.5 ? [`物の中が透けている（${pct(s.inner)}）`] : []), ...(s.haze > 0.02 ? [`外側に薄い背景が残っている（${pct(s.haze)}）`] : []), ...(s.stain > 8 ? [`縁に、物と違う色が残っている（縁の${pct(s.stain)}）`] : []), ...(s.halo > 12 ? [`縁に白い線が残っている（縁の${pct(s.halo)}）`] : [])];

/** 背景が塗られて届いた時、ふちから続く同じ色（1色か、市松模様の2色）だけを抜く。写真のような背景は抜かない */
function key(p: Px): Px | null {
  const { w, h, d } = p, B: number[] = []; for (let x = 0; x < w; x += 2) B.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += 2) B.push(y * w, y * w + w - 1); const gap = (i: number, c: number[]): number => Math.max(Math.abs(d[i * 4]! - c[0]!), Math.abs(d[i * 4 + 1]! - c[1]!), Math.abs(d[i * 4 + 2]! - c[2]!)), rgb = (i: number): number[] => [d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!];
  const best = (L: number[]): number[] | null => { let c: number[] | null = null, m = 0; for (let k = 0; k < L.length; k += Math.max(1, Math.floor(L.length / 60))) { const q = rgb(L[k]!), n = L.filter((i) => gap(i, q) <= 12).length; if (n > m) { m = n; c = q; } } return c; };
  const c1 = best(B); if (!c1) return null; const rest = B.filter((i) => gap(i, c1) > 12), c2 = rest.length > B.length * 0.2 ? best(rest) : null, C = c2 && Math.max(...c1) - Math.min(...c1) < 16 && Math.max(...c2) - Math.min(...c2) < 16 ? [c1, c2] : [c1], off = (i: number): number => Math.min(...C.map((c) => gap(i, c))); if (B.filter((i) => off(i) <= 14).length < B.length * 0.93) return null;
  const S = new Set(B.filter((i) => off(i) <= 14)), F = near(w, h, (i) => S.has(i), 32000, (i) => off(i) <= 16), o = new Uint8Array(d), soft = near(w, h, (i) => F.dist[i]! >= 0, 2); for (let i = 0; i < w * h; i++) o[i * 4 + 3] = F.dist[i]! >= 0 ? 0 : soft.dist[i]! > 0 && off(i) < 60 ? Math.round(((off(i) - 16) / 44) * 255) : 255; return { w, h, d: o };
}
/** 端の外へ続いている物は、切れている */
function cropped(p: Px): string[] { const { w, h, d } = p, on = (x: number, y: number): boolean => d[(y * w + x) * 4 + 3]! > 160, N = (n: number, f: (k: number) => boolean): number => { let c = 0; for (let k = 0; k < n; k++) if (f(k)) c++; return c / n; }; return ([["上", N(w, (x) => on(x, 0))], ["下", N(w, (x) => on(x, h - 1))], ["左", N(h, (y) => on(0, y))], ["右", N(h, (y) => on(w - 1, y))]] as const).filter(([, r]) => r > 0.012).map(([k]) => k); }

/** 切り抜きの絵を整える。clear は、ガラスや水のように透けてよい物 */
export function cutout(src: Px, o: { clear?: boolean } = {}): Cut | null {
  let p = src; const notes: string[] = [], faults: string[] = [], n = p.w * p.h; let holes = 0; for (let i = 3; i < n * 4; i += 4) if (p.d[i]! < 128) holes++;
  if (holes < n * 0.002) { const k = key(p); if (!k) { const s = seen(p); return { img: p, box: { w: p.w, h: p.h }, notes, faults: ["背景が透明ではない（写真のような背景が付いていて、抜けない）"], dead: true, before: s, after: s }; } p = k; notes.push("背景が塗られていたので、ここで抜いた。縁の細かい所を、見て確かめる"); }
  const { w, h } = p, d = new Uint8Array(p.d), A = (i: number): number => d[i * 4 + 3]!, before = seen(p), cutAt = cropped(p), out = near(w, h, (i) => A(i) <= 128, 6), into = near(w, h, (i) => A(i) > 128, 10), Hin = new Uint32Array(256), Hout = new Uint32Array(256); let solid = 0;
  for (let i = 0; i < n; i++) if (A(i) > 128) { solid++; if (out.dist[i]! < 0) Hin[A(i)]!++; } else if (into.dist[i]! < 0) Hout[A(i)]!++; if (solid < 400) return null;
  // 中の透け：物の中がそろって少しだけ薄い時は、そこを「透けない」に合わせ直す
  const mid = at(Hin, 0.5), low = at(Hin, 0.01), hi = low >= 235 ? low : mid >= 235 ? 244 : 255, lo = Math.min(40, Math.max(8, at(Hout, 0.999) + 3)), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.max(0, Math.min(1, (A(i) - lo) / (hi - lo)));
  // 離れた所のちりと、外へにじむ光を消す
  const b = blobs(w, h, (i) => a[i]! > 0.5), big = Math.max(...b.size), keep = b.size.map((s, k) => k > 0 && s >= Math.max(40, big * 0.0004)), body = near(w, h, (i) => keep[b.id[i]!]!, 10); let glow = 0, dust = 0; for (let i = 0; i < n; i++) if (a[i]! > 0 && body.dist[i]! < 0) { if (a[i]! > 0.5) dust++; else if (a[i]! > 0.06) glow++; a[i] = 0; }
  // 縁の色：半分透けた所には、すぐ内側の色を使う。白・黒・緑の縁や、隠れていたでたらめな色が出ない
  const edge = near(w, h, (i) => a[i]! < 0.5, 6), pure = near(w, h, (i) => a[i]! > 0.97 && (edge.dist[i]! < 0 || edge.dist[i]! > 2), 16), full = near(w, h, (i) => a[i]! > 0.97, 16), c = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const q = i * 4, s = a[i]!; c[q + 3] = Math.round(s * 255); const deep = s > 0 && edge.dist[i]! < 0, f = pure.from[i]! >= 0 ? pure.from[i]! : full.from[i]!; if (deep || f < 0) { if (s > 0) for (let k = 0; k < 3; k++) c[q + k] = d[q + k]!; continue; } if (s === 0 && full.dist[i]! > 4) continue; const own = s > 0.97 ? (edge.dist[i] === 1 ? 0.5 : 1) : Math.max(0, Math.min(1, (s - 0.55) / 0.42)) * 0.5; for (let k = 0; k < 3; k++) c[q + k] = Math.round(d[f * 4 + k]! * (1 - own) + d[q + k]! * own); }
  // 余白を切りそろえる
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let i = 0; i < n; i++) if (a[i]! > 0.05) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } const bw = x1 - x0 + 1, bh = y1 - y0 + 1, W = bw + PAD * 2, H = bh + PAD * 2, img: Px = { w: W, h: H, d: new Uint8Array(W * H * 4) };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x + x0 - PAD, Y = y + y0 - PAD; if (X >= 0 && X < w && Y >= 0 && Y < h) img.d.set(c.subarray((Y * w + X) * 4, (Y * w + X) * 4 + 4), (y * W + x) * 4); }
  const after = seen(img), room = 1 - (bw * bh) / (w * h);
  if (hi < 255 && before.inner > 0.5 && after.inner <= 0.5) notes.push(`物の中が全体に${Math.max(1, Math.round((1 - hi / 255) * 100))}%ほど透けていたのを、透けないように直した`); if (before.haze > 0.02) notes.push(`外側に残っていた薄い背景（画面の${pct(before.haze)}）を消した`); if (glow > n * 0.002) notes.push("物の外へにじんでいた光か影を消した（影と光は、動画の側で付ける）"); if (dust) notes.push("離れた所のちりを消した"); if (room > 0.5) notes.push(`余白が広かった（画面の${Math.round(room * 100)}%）ので、切りそろえた`);
  if (cutAt.length) faults.push(`物の${cutAt.join("・")}が、画像の端で切れている`); for (const f of flaws(after)) { if (o.clear && f.startsWith("物の中")) notes.push(`${f}。水やガラスの透け方として、そのまま使う`); else faults.push(f); }
  return { img, box: { w: bw, h: bh }, notes, faults, before, after };
}

/** 引き伸ばした絵かどうか。広げた絵は、画素と画素の間を埋めた所のぼけが、決まった間隔でくり返す。その間隔から、元の大きさの割合を返す（1=広げた跡が見えない）。広げた後に細かい粒を足した絵は、見分けられない */
export function sharpness(p: Px): number {
  const { w, h, d } = p; if (w < 300 || h < 200) return 1; const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = lum(d, i * 4);
  const peak = (n: number, m: number, at: (i: number, j: number) => number): Map<number, number> => { // n の向きに、2回差を取った大きさの平均を並べ、くり返しの強さを周波数ごとに見る
    const v = new Float64Array(n), N = 8192, re = new Float64Array(N), im = new Float64Array(N); for (let i = 1; i < n - 1; i++) { let q = 0; for (let j = 0; j < m; j++) q += Math.abs(2 * L[at(i, j)]! - L[at(i - 1, j)]! - L[at(i + 1, j)]!); v[i] = Math.log(q / m + 0.02); } v[0] = v[1]!; v[n - 1] = v[n - 2]!;
    let run = 0; const pre = [0, ...v].map((x) => (run += x)); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 8), b = Math.min(n, i + 9), z = v[i]! - (pre[b]! - pre[a]!) / (b - a); re[i % N]! += Math.max(-0.7, Math.min(0.7, z)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))); }
    fft(re, im); const M = Array.from({ length: N / 2 + 1 }, (_, k) => Math.hypot(re[k]!, im[k]!)), base = [...M].slice(N / 16).sort((a, b) => a - b)[Math.floor((N / 2 - N / 16) / 2)]!, o = new Map<number, number>(); for (let k = Math.floor(N * 0.075); k <= N * 0.48; k++) if (M[k]! > base * 15 && M[k]! >= (M[k - 1] ?? 0) && M[k]! >= (M[k + 1] ?? 0)) o.set(k / N, M[k]! / base); return o;
  };
  const X = peak(w, h, (i, j) => j * w + i), Y = peak(h, w, (i, j) => i * w + j); let best = 0, r = 1; for (const [f, a] of X) { if (Math.abs(f * 16 - Math.round(f * 16)) < 0.03) continue; /* 8画素ごとの升目（JPEG と、画像を作る道具のくせ） */ for (const [g, b] of Y) if (Math.abs(f - g) < 0.004 && Math.min(a, b) > best) { best = Math.min(a, b); r = 1 - f; } } if (r < 1) return r;
  // ちょうど2倍は、間隔に出ない。中くらいの細かさはあるのに、いちばん細かい方が全く無い絵を、2倍に広げた物と見る
  const N = 256, P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let c = 0; for (let q = 0; q < 64; q++) for (let z = 0; z < 4; z++) { const y = Math.floor((q / 63) * (h - 1)), x = Math.floor((z / 3) * (w - N)); let m = 0; for (let i = 0; i < N; i++) m += L[y * w + x + i]! / N; for (let i = 0; i < N; i++) { re[i] = (L[y * w + x + i]! - m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))); im[i] = 0; } fft(re, im); for (let k = 0; k < N / 2; k++) P[k]! += re[k]! ** 2 + im[k]! ** 2; c++; }
  const dB = (a: number, b: number): number => { let q = 0; for (let k = a; k < b; k++) q += 10 * Math.log10(P[k]! / c + 1e-6); return q / (b - a); }, mid = dB(52, 62), top = dB(100, 120); return top < 14.5 && mid - top > 11 ? 0.5 : 1;
}
function fft(re: Float64Array, im: Float64Array): void { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } } for (let L = 2; L <= n; L <<= 1) for (let i = 0; i < n; i += L) for (let k = 0; k < L / 2; k++) { const a = (-2 * Math.PI * k) / L, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + L / 2, x = re[q]! * c - im[q]! * s, y = re[q]! * s + im[q]! * c; re[q] = re[p]! - x; im[q] = im[p]! - y; re[p]! += x; im[p]! += y; } }

/** 物のある所（透明でない所）の四角 */
export function bounds(p: Px): { x: number; y: number; w: number; h: number } | null { let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1; for (let i = 0; i < p.w * p.h; i++) if (p.d[i * 4 + 3]! > 96) { const x = i % p.w, y = (i / p.w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; }
/** 2枚の絵の、外側の形がどれだけ重なるか（0〜1）。横幅と底をそろえて比べる。角度や形の違う絵は小さくなる */
export function overlap(a: Px, b: Px): number { const A = bounds(a), B = bounds(b); if (!A || !B) return 0; const N = 160, k = B.w / A.w, H = Math.max(A.h, B.h / k), on = (p: Px, x: number, y: number): boolean => x >= 0 && y >= 0 && x < p.w && y < p.h && p.d[(Math.floor(y) * p.w + Math.floor(x)) * 4 + 3]! > 128; let i = 0, u = 0; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const x = ((c + 0.5) / N) * A.w, up = ((r + 0.5) / N) * H, s = on(a, A.x + x, A.y + A.h - up), t = on(b, B.x + x * k, B.y + B.h - up * k); if (s || t) u++; if (s && t) i++; } return u ? i / u : 0; }
/** 余白の取り方を、見本の絵と同じにする。同じ場所に置いた時に、ぴったり重なる */
export function frameLike(p: Px, ref: Px): Px { const A = bounds(p), B = bounds(ref); if (!A || !B) return p; const k = A.w / B.w, W = Math.round(ref.w * k), H = Math.round(ref.h * k), ox = Math.round(B.x * k) - A.x, oy = Math.round((B.y + B.h) * k) - (A.y + A.h), o: Px = { w: W, h: H, d: new Uint8Array(W * H * 4) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x - ox, Y = y - oy; if (X >= 0 && Y >= 0 && X < p.w && Y < p.h) o.d.set(p.d.subarray((Y * p.w + X) * 4, (Y * p.w + X) * 4 + 4), (y * W + x) * 4); } return o; }
/** 背景の絵を整える。すみまで塗られているかを見る */
export function plate(src: Px): Cut { const n = src.w * src.h, d = new Uint8Array(src.d); let hole = 0; for (let i = 3; i < n * 4; i += 4) { if (d[i]! < 200) hole++; d[i] = 255; } const z: Seen = { inner: 0, haze: 0, stain: 0, halo: 0 }; return { img: { w: src.w, h: src.h, d }, box: { w: src.w, h: src.h }, notes: [], faults: hole > n * 0.001 ? [`背景なのに、透明な所がある（${pct((hole / n) * 100)}）`] : [], before: z, after: z }; }
