import { inflateSync } from "fflate";
import { embedded } from "./embed";

/**
 * 人物データ（public/people.bin）。体は MakeHuman / MPFB、服と髪は MakeHuman system assets、動きは Quaternius の
 * Universal Animation Library 1・2（すべて CC0）と自作。作り方は scripts/people/ にある。
 */
export interface Body { id: string; name: string; h: number; nv: number; nt: number; joints: Float32Array; pos: Float32Array; nor: Float32Array; tri: Uint16Array; reg: Uint8Array; sh: Uint8Array; si: Uint8Array; sw: Float32Array; leg: number; /** 陰の付け方に使う、ならした向き */ soft: Float32Array; face: Face }
/** 顔の前面。e は目の間隔の半分、z は前面の高さの表 */
export interface Face { e: number; st: number; y0: number; ey: number; my: number; nx: number; ny: number; z: Int16Array }
export interface Act { id: string; name: string; n: number; dur: number; loop: boolean; beats: number; stride: number; q: Float32Array; h: Float32Array }
export interface People { bones: string[]; parent: Int8Array; body: Map<string, Body>; act: Map<string, Act> }

let data: People | null = null, job: Promise<People> | null = null;
export const people = (): People | null => data;
export function loadPeople(): Promise<People> { return (job ??= embedded("people.bin").then((u) => (data = parse(inflateSync(u)))).catch((e) => { job = null; throw e; })); }

function parse(u: Uint8Array): People {
  const b = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer, dv = new DataView(b); if (new TextDecoder().decode(new Uint8Array(b, 0, 4)) !== "HKPP") throw new Error("人物のデータが壊れています");
  const jl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, jl))) as { bones: string[]; parent: number[]; people: { id: string; name: string; h: number; nv: number; nt: number; lo: number[]; hi: number[]; joints: number[][]; pos: number; tri: number; reg: number; sh: number; si: number; sw: number; face: Omit<Face, "z"> & { z: number } }[]; acts: { id: string; name: string; n: number; dur: number; loop: number; beats?: number; stride?: number; q: number; h: number }[] }, o = 8 + jl, nb = H.bones.length;
  const body = new Map<string, Body>(), act = new Map<string, Act>();
  for (const p of H.people) {
    const q = new Uint16Array(b, o + p.pos, p.nv * 3), pos = new Float32Array(p.nv * 3), S = new Uint8Array(b, o + p.si, p.nv * 4), W = new Uint8Array(b, o + p.sw, p.nv * 4), si = new Uint8Array(p.nv * 4), sw = new Float32Array(p.nv * 4), tri = new Uint16Array(b.slice(o + p.tri, o + p.tri + p.nt * 6));
    for (let i = 0; i < p.nv; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.lo[k]! + (q[k * p.nv + i]! / 65535) * (p.hi[k]! - p.lo[k]!); let s = 0; for (let k = 0; k < 4; k++) s += W[k * p.nv + i]!; for (let k = 0; k < 4; k++) { si[i * 4 + k] = S[k * p.nv + i]!; sw[i * 4 + k] = W[k * p.nv + i]! / (s || 1); } }
    const joints = new Float32Array(p.joints.flat()), J = (n: string) => { const i = H.bones.indexOf(n) * 3; return [joints[i]!, joints[i + 1]!, joints[i + 2]!] as const; }, d = (a: readonly number[], c: readonly number[]) => Math.hypot(a[0]! - c[0]!, a[1]! - c[1]!, a[2]! - c[2]!);
    const reg = new Uint8Array(b.slice(o + p.reg, o + p.reg + p.nv)), nor = normals(pos, tri), face: Face = { ...p.face, z: new Int16Array(b.slice(o + p.face.z, o + p.face.z + p.face.nx * p.face.ny * 2)) };
    body.set(p.id, { id: p.id, name: p.name, h: p.h, nv: p.nv, nt: p.nt, joints, pos, nor, soft: soften(pos, nor, tri, reg, face), face, tri, reg, sh: new Uint8Array(b.slice(o + p.sh, o + p.sh + p.nv)), si, sw, leg: d(J("thigh_l"), J("calf_l")) + d(J("calf_l"), J("foot_l")) });
  }
  for (const a of H.acts) {
    // 前のコマとの差で入っているので足し戻す
    const Q = new Int16Array(b, o + a.q, a.n * nb * 4), h0 = new Int16Array(b, o + a.h, a.n * 3), q = new Float32Array(a.n * nb * 4), h = new Float32Array(a.n * 3);
    for (let k = 0; k < nb * 4; k++) { let v = 0; for (let i = 0; i < a.n; i++) { v = ((v + Q[k * a.n + i]!) << 16) >> 16; q[i * nb * 4 + k] = v / 32767; } }
    for (let k = 0; k < 3; k++) { let v = 0; for (let i = 0; i < a.n; i++) { v = ((v + h0[k * a.n + i]!) << 16) >> 16; h[i * 3 + k] = v / 8192; } }
    act.set(a.id, { id: a.id, name: a.name, n: a.n, dur: a.dur, loop: !!a.loop, beats: a.beats ?? 0, stride: a.stride ?? 0, q, h });
  }
  return { bones: H.bones, parent: new Int8Array(H.parent), body, act };
}
/** 同じ場所の点どうしを結ぶ番号。tag が違う物は別の点とみなす */
function weld(p: Float32Array, tag?: Uint8Array): Int32Array { const n = p.length / 3, id = new Int32Array(n), m = new Map<string, number>(); for (let i = 0; i < n; i++) { const k = `${Math.round(p[i * 3]! * 300)},${Math.round(p[i * 3 + 1]! * 300)},${Math.round(p[i * 3 + 2]! * 300)},${tag ? tag[i]! : 0}`, j = m.get(k); if (j === undefined) { m.set(k, i); id[i] = i; } else id[i] = j; } return id; }
/** 面の向きの平均を取る */
function normals(p: Float32Array, t: Uint16Array): Float32Array {
  const n = p.length / 3, id = weld(p);
  const a = new Float32Array(p.length); for (let i = 0; i < t.length; i += 3) { const A = t[i]! * 3, B = t[i + 1]! * 3, C = t[i + 2]! * 3, ux = p[B]! - p[A]!, uy = p[B + 1]! - p[A + 1]!, uz = p[B + 2]! - p[A + 2]!, vx = p[C]! - p[A]!, vy = p[C + 1]! - p[A + 1]!, vz = p[C + 2]! - p[A + 2]!, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [A, B, C]) { const k = id[q / 3]! * 3; a[k]! += x; a[k + 1]! += y; a[k + 2]! += z; } }
  const o = new Float32Array(p.length); for (let i = 0; i < n; i++) { const k = id[i]! * 3, l = Math.hypot(a[k]!, a[k + 1]!, a[k + 2]!) || 1; o[i * 3] = a[k]! / l; o[i * 3 + 1] = a[k + 1]! / l; o[i * 3 + 2] = a[k + 2]! / l; }
  return o;
}
/** 顔をひとつの丸い面とみなした時の向き。鼻や口の細かい陰が出ず、絵らしい陰になる */
export function faceNormal(f: Face, x: number, y: number, z: number): [number, number, number] { const zf = f.z[(f.ny >> 1) * f.nx + (f.nx >> 1)]! / 1000, a = x / (f.e * 2.5), b = (y - (f.ey + f.my) / 2 - f.e * 0.3) / (f.e * 4), c = Math.max(0.12, (z - (zf - f.e * 2.6)) / (f.e * 2.7)), l = Math.hypot(a, b, c); return [a / l, b / l, c / l]; }
/** 陰が大きな面にまとまるよう、となりどうしで向きをならす。色の違う所とは混ぜない */
function soften(p: Float32Array, nor: Float32Array, t: Uint16Array, reg: Uint8Array, f: Face): Float32Array {
  const n = p.length / 3, id = weld(p, reg); let a = nor.slice();
  for (let k = 0; k < 7; k++) { const s = new Float32Array(p.length); for (let i = 0; i < t.length; i += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const q = t[i + j]! * 3; x += a[q]!; y += a[q + 1]!; z += a[q + 2]!; } for (let j = 0; j < 3; j++) { const q = id[t[i + j]!]! * 3; s[q]! += x; s[q + 1]! += y; s[q + 2]! += z; } } const o = new Float32Array(p.length); for (let i = 0; i < n; i++) { const q = id[i]! * 3, l = Math.hypot(s[q]!, s[q + 1]!, s[q + 2]!) || 1; o[i * 3] = s[q]! / l; o[i * 3 + 1] = s[q + 1]! / l; o[i * 3 + 2] = s[q + 2]! / l; } a = o; }
  const chin = f.my - f.e * 1.25, zf = f.z[(f.ny >> 1) * f.nx + (f.nx >> 1)]! / 1000;
  for (let i = 0; i < n; i++) { const q = i * 3, y = p[q + 1]!, z = p[q + 2]!; let k = 0.22, x = a[q]!, v = a[q + 1]!, w = a[q + 2]!; if (reg[i] === 0 && y > chin) { const g = Math.min(1, (y - chin) / (f.e * 0.3)) * Math.min(1, Math.max(0, (z - (zf - f.e * 2.6)) / (f.e * 0.9))), m = faceNormal(f, p[q]!, y, z); x += (m[0] - x) * g; v += (m[1] - v) * g; w += (m[2] - w) * g; k *= 1 - g; } x += nor[q]! * k; v += nor[q + 1]! * k; w += nor[q + 2]! * k; const l = Math.hypot(x, v, w) || 1; a[q] = x / l; a[q + 1] = v / l; a[q + 2] = w / l; }
  return a;
}

/** 動き1つの、進み具合 u（くり返す物は1で1周）の姿 */
export interface Pose { q: Float32Array; h: Float32Array }
export function poseAt(a: Act, u: number, o: Pose = { q: new Float32Array(a.q.length / a.n), h: new Float32Array(3) }): Pose {
  u = a.loop ? u - Math.floor(u) : Math.max(0, Math.min(1, u)); const f = u * (a.n - 1), i = Math.min(a.n - 2, Math.floor(f)), k = a.n < 2 ? 0 : f - i, m = o.q.length, A = i * m, B = (i + 1) * m;
  for (let b = 0; b < m; b += 4) { let d = 0; for (let j = 0; j < 4; j++) d += a.q[A + b + j]! * a.q[B + b + j]!; const s = d < 0 ? -k : k; let l = 0; for (let j = 0; j < 4; j++) { const v = a.q[A + b + j]! * (1 - k) + a.q[B + b + j]! * s; o.q[b + j] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let j = 0; j < 4; j++) o.q[b + j]! *= l; }
  for (let j = 0; j < 3; j++) o.h[j] = a.h[i * 3 + j]! * (1 - k) + a.h[(i + 1) * 3 + j]! * k;
  return o;
}
export function blendPose(a: Pose, b: Pose, k: number): Pose {
  const q = new Float32Array(a.q.length), h = new Float32Array(3); for (let i = 0; i < q.length; i += 4) { let d = 0; for (let j = 0; j < 4; j++) d += a.q[i + j]! * b.q[i + j]!; const s = d < 0 ? -k : k; let l = 0; for (let j = 0; j < 4; j++) { const v = a.q[i + j]! * (1 - k) + b.q[i + j]! * s; q[i + j] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let j = 0; j < 4; j++) q[i + j]! *= l; }
  for (let j = 0; j < 3; j++) h[j] = a.h[j]! * (1 - k) + b.h[j]! * k; return { q, h };
}
/** 頭だけ別の方へ向ける（度）。首で4割、頭で残りを回す */
export function turnHead(P: People, p: Pose, yaw: number, pitch: number): void {
  const mul = (i: number, y: number, x: number) => { const cy = Math.cos(y / 2), sy = Math.sin(y / 2), cx = Math.cos(x / 2), sx = Math.sin(x / 2), ax = cy * sx, ay = sy * cx, az = -sy * sx, aw = cy * cx, k = i * 4, bx = p.q[k]!, by = p.q[k + 1]!, bz = p.q[k + 2]!, bw = p.q[k + 3]!; p.q[k] = aw * bx + ax * bw + ay * bz - az * by; p.q[k + 1] = aw * by - ax * bz + ay * bw + az * bx; p.q[k + 2] = aw * bz + ax * by - ay * bx + az * bw; p.q[k + 3] = aw * bw - ax * bx - ay * by - az * bz; }, D = Math.PI / 180;
  mul(P.bones.indexOf("neck_01"), yaw * D * 0.4, pitch * D * 0.4); mul(P.bones.indexOf("head"), yaw * D, pitch * D);
}
/** 骨の姿から、体の全部の点の位置と向きを出す。戻り値は骨ごとの位置（持ち物を付けるのに使う） */
export function skin(P: People, B: Body, p: Pose, pos: Float32Array, nor: Float32Array, soft: Float32Array, big = 1): { at: Float32Array; m: Float32Array } {
  const nb = P.bones.length, m = new Float32Array(nb * 9), at = new Float32Array(nb * 3), J = B.joints;
  for (let b = 0; b < nb; b++) {
    const x = p.q[b * 4]!, y = p.q[b * 4 + 1]!, z = p.q[b * 4 + 2]!, w = p.q[b * 4 + 3]!, k = b * 9;
    m[k] = 1 - 2 * (y * y + z * z); m[k + 1] = 2 * (x * y - z * w); m[k + 2] = 2 * (x * z + y * w); m[k + 3] = 2 * (x * y + z * w); m[k + 4] = 1 - 2 * (x * x + z * z); m[k + 5] = 2 * (y * z - x * w); m[k + 6] = 2 * (x * z - y * w); m[k + 7] = 2 * (y * z + x * w); m[k + 8] = 1 - 2 * (x * x + y * y);
    const a = P.parent[b]!, c = b * 3; if (a < 0) { for (let j = 0; j < 3; j++) at[c + j] = J[c + j]! + p.h[j]! * B.leg; continue; }
    const g = a * 9, dx = J[c]! - J[a * 3]!, dy = J[c + 1]! - J[a * 3 + 1]!, dz = J[c + 2]! - J[a * 3 + 2]!; for (let j = 0; j < 3; j++) at[c + j] = at[a * 3 + j]! + m[g + j * 3]! * dx + m[g + j * 3 + 1]! * dy + m[g + j * 3 + 2]! * dz;
  }
  // 平行移動を先にまとめておく：v' = R v + (at - R J)
  const T = new Float32Array(nb * 3); for (let b = 0; b < nb; b++) { const k = b * 9, c = b * 3; for (let j = 0; j < 3; j++) T[c + j] = at[c + j]! - m[k + j * 3]! * J[c]! - m[k + j * 3 + 1]! * J[c + 1]! - m[k + j * 3 + 2]! * J[c + 2]!; }
  // 頭を少し大きくする（絵としての収まりがよい）
  const hb = P.bones.indexOf("head"); if (big !== 1) { const k = hb * 9, c = hb * 3; for (let j = 0; j < 9; j++) m[k + j]! *= big; for (let j = 0; j < 3; j++) T[c + j] = at[c + j]! - m[k + j * 3]! * J[c]! - m[k + j * 3 + 1]! * J[c + 1]! - m[k + j * 3 + 2]! * J[c + 2]!; }
  const V = B.pos, N = B.nor, M = B.soft, I = B.si, W = B.sw;
  for (let i = 0, a = 0, c = 0; i < B.nv; i++, a += 3, c += 4) {
    const x = V[a]!, y = V[a + 1]!, z = V[a + 2]!, u = N[a]!, v = N[a + 1]!, w = N[a + 2]!, r = M[a]!, s = M[a + 1]!, h = M[a + 2]!; let X = 0, Y = 0, Z = 0, A = 0, E = 0, C = 0, F = 0, G = 0, H = 0;
    for (let j = 0; j < 4; j++) { const q = W[c + j]!; if (q < 0.004) continue; const b = I[c + j]!, k = b * 9, t = b * 3; X += q * (m[k]! * x + m[k + 1]! * y + m[k + 2]! * z + T[t]!); Y += q * (m[k + 3]! * x + m[k + 4]! * y + m[k + 5]! * z + T[t + 1]!); Z += q * (m[k + 6]! * x + m[k + 7]! * y + m[k + 8]! * z + T[t + 2]!); A += q * (m[k]! * u + m[k + 1]! * v + m[k + 2]! * w); E += q * (m[k + 3]! * u + m[k + 4]! * v + m[k + 5]! * w); C += q * (m[k + 6]! * u + m[k + 7]! * v + m[k + 8]! * w); F += q * (m[k]! * r + m[k + 1]! * s + m[k + 2]! * h); G += q * (m[k + 3]! * r + m[k + 4]! * s + m[k + 5]! * h); H += q * (m[k + 6]! * r + m[k + 7]! * s + m[k + 8]! * h); }
    pos[a] = X; pos[a + 1] = Y; pos[a + 2] = Z; const l = Math.hypot(A, E, C) || 1; nor[a] = A / l; nor[a + 1] = E / l; nor[a + 2] = C / l; soft[a] = F; soft[a + 1] = G; soft[a + 2] = H;
  }
  return { at, m };
}
