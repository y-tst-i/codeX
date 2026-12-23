import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { val } from "./ease";
import { resolve } from "./color";
import { family, fontState, nearWeight, stack } from "./fonts";
import { hash } from "./rng";
import type { Project, SolidLayer } from "./types";

/** 立体レイヤー。背景の透けた絵を1枚返し、2D 側が普通の画像として置く */
let R: THREE.WebGLRenderer | null = null;
let pm: THREE.PMREMGenerator | null = null;
const envs = new Map<string, THREE.Texture>();
const geos = new Map<string, THREE.BufferGeometry[]>();

/** 撮影スタジオのような照明を箱と面で組んで、映り込みの元にする */
function envMap(kind: string, pal: Project["palette"]): THREE.Texture {
  const key = kind + (kind === "sunset" ? pal.a + pal.b : "");
  let t = envs.get(key);
  if (t) return t;
  const s = new THREE.Scene();
  const room = (c: THREE.ColorRepresentation) => { const m = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide })); s.add(m); };
  const panel = (x: number, y: number, z: number, w: number, h: number, k: number, c: THREE.ColorRepresentation = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  if (kind === "soft") { room(0x9aa0a8); panel(0, 12, 2, 16, 16, 3.4); panel(-12, 2, 4, 8, 12, 1.6); panel(12, 0, 4, 8, 12, 1.1); panel(0, -12, 0, 20, 20, 0.5); }
  else if (kind === "rim") { room(0x07080a); panel(-9, 3, -7, 3, 14, 16); panel(9, 3, -7, 3, 14, 16); panel(0, 11, 0, 10, 2, 5); panel(0, 1, 13, 5, 5, 0.35); }
  else if (kind === "top") { room(0x1a1c20); panel(0, 12, 0, 12, 12, 9); panel(0, 3, 13, 12, 4, 0.5); }
  else if (kind === "sunset") { room(new THREE.Color(pal.a).multiplyScalar(0.25)); panel(-11, 3, 4, 8, 10, 6, new THREE.Color(pal.a).lerp(new THREE.Color("#fff"), 0.35)); panel(11, -1, 2, 8, 10, 3.2, new THREE.Color(pal.b).lerp(new THREE.Color("#fff"), 0.3)); panel(0, 12, 0, 8, 4, 5); }
  else { room(0x565b64); panel(-9, 7, 7, 7, 9, 7); panel(10, 2, 5, 3, 14, 5); panel(0, 13, -2, 16, 5, 5); panel(-3, -11, 6, 16, 5, 1.1); panel(3, 3, 14, 2.2, 7, 1.6); for (let i = 0; i < 5; i++) panel(-14, -4 + i * 2.6, -4, 9, 0.7, 3); }
  t = pm!.fromScene(s, 0.012).texture;
  envs.set(key, t);
  s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return t;
}

/* ---------- 文字の輪郭を取り出す ---------- */
type Pt = [number, number];
/** 白黒の面から輪郭線をたどる（マーチングスクエア） */
function contours(a: Uint8ClampedArray, w: number, h: number): Pt[][] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[(y * w + x) * 4 + 3]!);
  const T = 127.5, next = new Map<number, number[]>(), pos = new Map<number, Pt>();
  // 辺の番号: 横の辺 = (y*(w+2)+x)*2, 縦の辺 = +1
  const W2 = w + 2, idH = (x: number, y: number) => ((y + 1) * W2 + (x + 1)) * 2, idV = (x: number, y: number) => ((y + 1) * W2 + (x + 1)) * 2 + 1;
  const put = (id: number, x: number, y: number) => { if (!pos.has(id)) pos.set(id, [x, y]); return id; };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const tl = at(x, y), tr = at(x + 1, y), bl = at(x, y + 1), br = at(x + 1, y + 1);
    const c = (tl > T ? 8 : 0) | (tr > T ? 4 : 0) | (br > T ? 2 : 0) | (bl > T ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const top = () => put(idH(x, y), x + (T - tl) / (tr - tl), y), bot = () => put(idH(x, y + 1), x + (T - bl) / (br - bl), y + 1);
    const lef = () => put(idV(x, y), x, y + (T - tl) / (bl - tl)), rig = () => put(idV(x + 1, y), x + 1, y + (T - tr) / (br - tr));
    const add = (p: number, q: number) => { const e = next.get(p); if (e) e.push(q); else next.set(p, [q]); };
    // 中身を右手に見る向きでたどる
    switch (c) {
      case 1: add(lef(), bot()); break; case 2: add(bot(), rig()); break; case 3: add(lef(), rig()); break;
      case 4: add(rig(), top()); break; case 5: add(lef(), top()); add(rig(), bot()); break; case 6: add(bot(), top()); break;
      case 7: add(lef(), top()); break; case 8: add(top(), lef()); break; case 9: add(top(), bot()); break;
      case 10: add(top(), rig()); add(bot(), lef()); break; case 11: add(top(), rig()); break; case 12: add(rig(), lef()); break;
      case 13: add(rig(), bot()); break; case 14: add(bot(), lef()); break;
    }
  }
  const out: Pt[][] = [];
  for (const s of [...next.keys()]) {
    let p = s; const ring: Pt[] = [];
    while (true) { const e = next.get(p); if (!e || !e.length) break; ring.push(pos.get(p)!); p = e.pop()!; if (p === s) break; }
    if (ring.length > 6) out.push(ring);
  }
  return out;
}
function simplify(p: Pt[], eps: number): Pt[] {
  // 閉じた線を2つに割って Douglas-Peucker
  const dp = (q: Pt[]): Pt[] => {
    if (q.length < 3) return q;
    const [a, b] = [q[0]!, q[q.length - 1]!], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9;
    let m = 0, k = 0;
    for (let i = 1; i < q.length - 1; i++) { const d = Math.abs((q[i]![0] - a[0]) * dy - (q[i]![1] - a[1]) * dx) / L; if (d > m) { m = d; k = i; } }
    return m > eps ? [...dp(q.slice(0, k + 1)).slice(0, -1), ...dp(q.slice(k))] : [a, b];
  };
  const h = Math.floor(p.length / 2);
  return [...dp(p.slice(0, h + 1)).slice(0, -1), ...dp([...p.slice(h), p[0]!]).slice(0, -1)];
}
const area = (p: Pt[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const inside = (q: Pt, p: Pt[]) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
function ringsToShapes(rings: Pt[][]): THREE.Shape[] {
  const sorted = rings.map((r) => ({ r, a: Math.abs(area(r)) })).filter((x) => x.a > 4).sort((a, b) => b.a - a.a);
  const outer: { r: Pt[]; s: THREE.Shape }[] = [];
  const depth = (p: Pt, self: Pt[]) => sorted.filter((o) => o.r !== self && inside(p, o.r)).length;
  for (const { r } of sorted) {
    const d = depth(r[0]!, r);
    if (d % 2 === 0) outer.push({ r, s: new THREE.Shape(r.map(([x, y]) => new THREE.Vector2(x, y))) });
    else { const o = [...outer].reverse().find((q) => inside(r[0]!, q.r)); o?.s.holes.push(new THREE.Path(r.map(([x, y]) => new THREE.Vector2(x, y)))); }
  }
  return outer.map((o) => o.s);
}
function glyphShapes(ch: string, fam: string, wt: number): { shapes: THREE.Shape[]; adv: number; em: number } {
  const Z = 256, pad = 48, c = document.createElement("canvas");
  c.width = Z * 1.6 + pad * 2; c.height = Z * 1.5 + pad * 2;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.font = `${wt} ${Z}px ${stack(fam)}`; x.textBaseline = "alphabetic"; x.fillStyle = "#000";
  const adv = x.measureText(ch).width;
  x.fillText(ch, pad, pad + Z * 1.05);
  const rings = contours(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height).map((r) => simplify(r, 0.55).map(([a, b]): Pt => [(a - pad) / Z, -(b - pad - Z * 1.05) / Z])).filter((r) => r.length > 2);
  // 面積の判定は px で行うため、いったん拡大して渡す
  const big = rings.map((r) => r.map(([a, b]): Pt => [a * Z, b * Z]));
  return { shapes: ringsToShapes(big), adv, em: Z };
}

const cached = (key: string, f: () => THREE.BufferGeometry[]): THREE.BufferGeometry[] => {
  let g = geos.get(key);
  if (!g) { g = f(); if (geos.size > 60) { const k = geos.keys().next().value!; geos.get(k)!.forEach((x) => x.dispose()); geos.delete(k); } geos.set(key, g); }
  return g;
};
// 面取りは外へだけ広げる。内へ削ると、短い辺の多い漢字で輪郭が交差して面が壊れる
const extrude = (s: THREE.Shape[], depth: number, bevel: number, seg = 5) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.5, bevelOffset: 0, bevelSegments: seg, curveSegments: 24 });
/** 大きさを 2 に揃えて中央へ */
function normalize(g: THREE.BufferGeometry, max = 2): THREE.BufferGeometry {
  g.computeBoundingBox();
  const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), k = max / Math.max(s.x, s.y);
  g.translate(-c.x, -c.y, -c.z); g.scale(k, k, k);
  return g;
}

/** 部品ごとの形・位置・色番号 */
interface Part { g: THREE.BufferGeometry; p?: [number, number, number]; r?: [number, number, number]; s?: number; c: number }
function build(l: SolidLayer, p: Project, t: number): Part[] {
  const th = l.thick ?? 0.32, bv = l.bevel ?? 0.05, n = l.n ?? 0, sd = l.seed ?? 1;
  const one = (key: string, f: () => THREE.BufferGeometry): Part[] => [{ g: cached(key, () => [f()])[0]!, c: 0 }];
  switch (l.kind) {
    case "text": {
      const fam = family(l.font ?? "$head", p.fonts), wt = nearWeight(fam, l.weight ?? 900), text = l.text || "動";
      const lines = text.split("\n");
      const gs = cached(`text|${text}|${fam}|${wt}|${th}|${bv}|${fontState.epoch}`, () => {
        const out: THREE.BufferGeometry[] = [];
        const shaped = lines.map((ln) => [...ln].map((ch) => (ch.trim() ? glyphShapes(ch, fam, wt) : { shapes: [], adv: 256 * 0.35, em: 256 })));
        const widths = shaped.map((r) => r.reduce((s, g) => s + g.adv, 0));
        shaped.forEach((row, i) => { let x = -widths[i]! / 2; for (const g of row) { if (g.shapes.length) { const e = extrude(g.shapes, th * 256, bv * 256, 4); e.translate(x, -i * 256 * 1.12, 0); out.push(e); } x += g.adv; } });
        // 全体を 2 に揃える
        const box = new THREE.Box3(); out.forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox!); });
        const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), k = 2.6 / Math.max(s.x, s.y * 1.1);
        out.forEach((g) => { g.translate(-c.x, -c.y, -c.z); g.scale(k, k, k); });
        return out;
      });
      return gs.map((g, i) => ({ g, c: i }));
    }
    case "svg": return one(`svg|${l.d}|${th}|${bv}`, () => {
      const vb = l.vb ?? [100, 100];
      const r = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb[0]} ${vb[1]}"><path fill-rule="evenodd" d="${(l.d ?? "M50 0L100 100L0 100Z").replace(/[^\d\s.,eE+\-a-zA-Z]/g, "")}"/></svg>`);
      const u = Math.max(...vb), g = extrude(r.paths.flatMap((q) => q.toShapes()), th * u * 0.5, bv * u * 0.5);
      g.scale(1, -1, 1);
      // y を反転したので面の向きを戻す
      const ix = g.index; if (ix) { for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); } } else for (const nm of ["position", "normal", "uv"]) { const at = g.getAttribute(nm) as THREE.BufferAttribute, z = at.itemSize; for (let i = 0; i < at.count; i += 3) for (let k = 0; k < z; k++) { const a = at.array[i * z + k]!; at.array[i * z + k] = at.array[(i + 2) * z + k]!; at.array[(i + 2) * z + k] = a; } }
      g.computeVertexNormals();
      return normalize(g);
    });
    case "sphere": return one("sphere", () => new THREE.SphereGeometry(1, 96, 64));
    case "torus": return one(`torus|${th}`, () => new THREE.TorusGeometry(0.72, 0.28 * (th / 0.32), 48, 128));
    case "box": return one(`box|${bv}`, () => new RoundedBoxGeometry(1.35, 1.35, 1.35, 8, Math.max(0.01, bv * 2.2)));
    case "knot": return one(`knot|${th}|${n}`, () => new THREE.TorusKnotGeometry(0.62, 0.2 * (th / 0.32), 320, 32, 2, n || 3));
    case "coin": return one(`coin|${th}`, () => {
      const T = th * 0.55, c = (r: number, d: number, b: number) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); return extrude([s], d, b, 4).translate(0, 0, -d / 2); };
      const rim = new THREE.Shape(); rim.absarc(0, 0, 1, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 0.86, 0, Math.PI * 2, true); rim.holes.push(h);
      const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.24 : 0.52; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      return mergeGeometries([c(0.9, T * 0.7, 0.02), extrude([rim], T, 0.03, 4).translate(0, 0, -T / 2), extrude([st], T * 0.95, 0.03, 3).translate(0, 0, -T * 0.475)].map((g) => (g.index ? g.toNonIndexed() : g)))!;
    });
    case "blob": {
      // 毎コマ形が変わるので、法線は計算し直す
      const g = cached("blobbase", () => [new THREE.IcosahedronGeometry(1, 40)])[0]!.clone(), a = g.getAttribute("position") as THREE.BufferAttribute, v = new THREE.Vector3();
      const w = 0.2 * ((l.thick ?? 0.32) / 0.32);
      const f = (q: THREE.Vector3) => 1 + w * (Math.sin(q.x * 2.3 + t * 1.1 + sd) * 0.5 + Math.sin(q.y * 2.9 - t * 0.9 + sd * 2) * 0.5 + Math.sin(q.z * 2.5 + q.x * 1.7 + t * 0.7) * 0.5);
      const nr = g.getAttribute("normal") as THREE.BufferAttribute, e = 0.01, A = new THREE.Vector3(), B = new THREE.Vector3(), u = new THREE.Vector3(), w2 = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).normalize();
        u.set(-v.y, v.x, 0.001).normalize().cross(v).normalize(); w2.crossVectors(v, u);
        const P = v.clone().multiplyScalar(f(v)); A.copy(v).addScaledVector(u, e).normalize(); A.multiplyScalar(f(A)).sub(P); B.copy(v).addScaledVector(w2, e).normalize(); B.multiplyScalar(f(B)).sub(P);
        A.cross(B).normalize(); if (A.dot(v) < 0) A.negate();
        nr.setXYZ(i, A.x, A.y, A.z); a.setXYZ(i, P.x * 0.86, P.y * 0.86, P.z * 0.86);
      }
      g.userData.temp = true;
      return [{ g, c: 0 }];
    }
    case "gem": return one("gem", () => { const pts: [number, number][] = [[0, 0.52], [0.56, 0.52], [1, 0.2], [0, -0.95]]; const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 8).toNonIndexed(); g.computeVertexNormals(); return g; });
    case "cylinder": return one(`cyl|${bv}`, () => { const b = Math.max(0.01, bv * 1.6), s: THREE.Vector2[] = [new THREE.Vector2(0, -0.9)]; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; s.push(new THREE.Vector2(0.7 - b + Math.sin(a) * b, -0.9 + b - Math.cos(a) * b)); } for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; s.push(new THREE.Vector2(0.7 - b + Math.cos(a) * b, 0.9 - b + Math.sin(a) * b)); } s.push(new THREE.Vector2(0, 0.9)); return new THREE.LatheGeometry(s, 96); });
    case "cone": return one("cone", () => new THREE.ConeGeometry(0.85, 1.7, 96, 1));
    case "capsule": case "pill": return one("capsule|" + l.kind, () => new THREE.CapsuleGeometry(l.kind === "pill" ? 0.42 : 0.55, l.kind === "pill" ? 1.05 : 0.8, 24, 64));
    case "ribbon": return one(`ribbon|${n}|${sd}`, () => {
      const N = 260, W = 0.36, pos: number[] = [], ix: number[] = [], k = n || 2;
      const C = (u: number) => new THREE.Vector3(Math.sin(u * Math.PI * 2) * 0.85, Math.sin(u * Math.PI * 2 * k + sd) * 0.42, Math.cos(u * Math.PI * 2) * 0.85);
      for (let i = 0; i <= N; i++) { const u = i / N, c = C(u), a = u * Math.PI * 2, up = new THREE.Vector3(Math.sin(a) * Math.sin(a * 1 + sd), Math.cos(a + sd) * 0.9 + 0.35, Math.cos(a) * Math.sin(a * 1 + sd)).normalize().multiplyScalar(W); for (let j = 0; j <= 8; j++) { const v = j / 8 - 0.5; pos.push(c.x + up.x * v * 2, c.y + up.y * v * 2, c.z + up.z * v * 2); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) { const a = i * 9 + j; ix.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
    });
    case "spring": return one(`spring|${n}|${th}`, () => { const turns = n || 5; const cv = new (class extends THREE.Curve<THREE.Vector3> { override getPoint(u: number, o = new THREE.Vector3()) { const a = u * Math.PI * 2 * turns; return o.set(Math.cos(a) * 0.55, (u - 0.5) * 1.9, Math.sin(a) * 0.55); } })(); const r = 0.12 * (th / 0.32), caps = [0, 1].map((u) => { const q = cv.getPoint(u); return new THREE.SphereGeometry(r, 24, 16).translate(q.x, q.y, q.z); }); return mergeGeometries([new THREE.TubeGeometry(cv, 90 * turns, r, 24, false), ...caps])!; });
    case "stack": { const m = n || 4, g = cached(`stack|${m}|${bv}`, () => [new RoundedBoxGeometry(1.7, 0.2, 1.7, 6, 0.08)])[0]!; return Array.from({ length: m }, (_, i) => ({ g, c: i, p: [0, (i - (m - 1) / 2) * (0.34 + 0.05 * Math.sin(t * 1.4 + i * 0.7)), 0] as [number, number, number], r: [0, i * 0.14 + Math.sin(t * 0.6 + i) * 0.08, 0] as [number, number, number] })); }
    case "grid": { const m = n || 5, g = cached("gridbox", () => [new RoundedBoxGeometry(1, 1, 1, 4, 0.12)])[0]!, s = 1.9 / m, out: Part[] = []; for (let x = 0; x < m; x++) for (let z = 0; z < m; z++) { const h = Math.sin(t * 1.8 + (x + z) * 0.75 + hash(x * m + z, sd)) * 0.22; out.push({ g, s: s * 0.86, c: Math.floor(hash(x * m + z, sd + 5) * 4), p: [(x - (m - 1) / 2) * s, h, (z - (m - 1) / 2) * s] }); } return out; }
    case "cluster": {
      const m = n || 9, S = cached("cl", () => [new THREE.SphereGeometry(1, 64, 48), new RoundedBoxGeometry(1.6, 1.6, 1.6, 6, 0.22), new THREE.TorusGeometry(0.75, 0.32, 32, 72), new THREE.CapsuleGeometry(0.5, 0.95, 16, 40), new THREE.ConeGeometry(0.9, 1.7, 64)]);
      return Array.from({ length: m }, (_, i) => { const a = i * 2.39996, r = 0.28 + 0.72 * Math.sqrt((i + 0.4) / m), k = 0.15 + hash(i, sd) * 0.17; return { g: S[Math.floor(hash(i, sd + 2) * 5)]!, c: i, s: k, p: [Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02 + Math.sin(t * (0.7 + hash(i, 4)) + i) * 0.06, (hash(i, sd + 8) - 0.5) * 0.9] as [number, number, number], r: [t * 0.4 * (hash(i, 6) - 0.3) + i, t * 0.5 * (hash(i, 7) - 0.5) + i * 2, i] as [number, number, number] }; });
    }
  }
}

function material(l: SolidLayer, col: THREE.Color): THREE.Material {
  const P = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ color: col, side: l.kind === "ribbon" ? THREE.DoubleSide : THREE.FrontSide, ...o });
  switch (l.mat ?? "satin") {
    case "matte": return P({ roughness: 0.86, metalness: 0, envMapIntensity: 0.9 });
    case "clay": return P({ roughness: 1, metalness: 0, sheen: 0.6, sheenRoughness: 0.6, sheenColor: col.clone().lerp(new THREE.Color("#fff"), 0.5), envMapIntensity: 0.95 });
    case "gloss": return P({ roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.05 });
    case "chrome": return P({ color: col.clone().lerp(new THREE.Color("#fff"), 0.82), roughness: 0.05, metalness: 1, envMapIntensity: 1.5 });
    case "gold": return P({ color: new THREE.Color("#ffc45a"), roughness: 0.27, metalness: 1, envMapIntensity: 1.7, emissive: new THREE.Color("#b06a10"), emissiveIntensity: 0.34 });
    case "glass": return P({ color: col.clone().lerp(new THREE.Color("#fff"), 0.4), roughness: 0.05, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, iridescence: 0.5, iridescenceIOR: 1.35, side: THREE.DoubleSide, depthWrite: l.kind !== "text" });
    case "holo": return P({ color: new THREE.Color("#e9ecf5"), roughness: 0.14, metalness: 0.92, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520, envMapIntensity: 1.35 });
    case "toon": { const m = new THREE.MeshToonMaterial({ color: col, gradientMap: ramp(), side: l.kind === "ribbon" ? THREE.DoubleSide : THREE.FrontSide }); return m; }
    default: return P({ roughness: 0.42, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.35, envMapIntensity: 1 });
  }
}
let rampTex: THREE.DataTexture | null = null;
function ramp(): THREE.DataTexture {
  if (!rampTex) { rampTex = new THREE.DataTexture(new Uint8Array([110, 110, 200, 255]), 4, 1, THREE.RedFormat); rampTex.minFilter = rampTex.magFilter = THREE.NearestFilter; rampTex.needsUpdate = true; }
  return rampTex;
}

/** 立体と人物で、1つの描画器を使い回す */
export function threeRenderer(): THREE.WebGLRenderer {
  if (!R) {
    R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.setClearColor(0, 0);
    pm = new THREE.PMREMGenerator(R);
  }
  return R;
}
export function renderSolid(l: SolidLayer, p: Project, t: number, w: number, h: number, scale: number): HTMLCanvasElement | null {
  const R = threeRenderer();
  const W = Math.min(4096, Math.max(8, Math.round(w * scale))), H = Math.min(4096, Math.max(8, Math.round(h * scale)));
  R.setPixelRatio(1); const cur = R.getSize(new THREE.Vector2()); if (cur.x !== W || cur.y !== H) R.setSize(W, H, false);
  const sc = new THREE.Scene(), light = l.light ?? "studio", toon = l.mat === "toon";
  if (!toon) sc.environment = envMap(light, p.palette);
  const fov = l.fov ?? 26, cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 100), dist = 1.5 / Math.tan((fov * Math.PI) / 360) / Math.min(1, W / H);
  cam.position.set(0, 0, dist);
  const key = new THREE.DirectionalLight(0xffffff, toon ? 2.6 : light === "rim" ? 0.4 : light === "soft" ? 0.9 : 1.7);
  key.position.set(-2.4, 4.2, 4.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; key.shadow.camera.left = key.shadow.camera.bottom = -2.4; key.shadow.camera.right = key.shadow.camera.top = 2.4;
  sc.add(key); if (toon) sc.add(new THREE.AmbientLight(0xffffff, 1.1));
  const D = Math.PI / 180, g = new THREE.Group();
  const lean = l.kind === "stack" || l.kind === "grid" ? 24 : 0;
  g.rotation.set((val(l.tx, t, lean) + (l.turn?.x ?? 0) * t) * D, (val(l.ty, t, l.kind === "stack" || l.kind === "grid" ? 40 : 0) + (l.turn?.y ?? 0) * t) * D, (val(l.tz, t, 0) + (l.turn?.z ?? 0) * t) * D);
  g.scale.setScalar(val(l.size, t, 1));
  const cols = (l.colors?.length ? l.colors : l.kind === "text" ? ["$a"] : ["$a", "$b", "$c", "$d"]).map((c) => { const q = resolve(c, p.palette); return new THREE.Color().setRGB(q[0] / 255, q[1] / 255, q[2] / 255, THREE.SRGBColorSpace); });
  const mats = cols.map((c) => material(l, c)), parts = build(l, p, t);
  for (const q of parts) {
    const m = new THREE.Mesh(q.g, mats[q.c % mats.length]!);
    if (q.p) m.position.set(...q.p); if (q.r) m.rotation.set(...q.r); if (q.s) m.scale.setScalar(q.s);
    m.castShadow = m.receiveShadow = l.mat !== "glass"; g.add(m);
  }
  sc.add(g);
  let floor: THREE.Mesh | null = null;
  if (l.shadow3) { floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.3 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.14; floor.receiveShadow = true; sc.add(floor); cam.position.y = 0.5; cam.lookAt(0, -0.05, 0); }
  R.render(sc, cam);
  mats.forEach((m) => m.dispose()); key.shadow.dispose(); key.dispose();
  for (const q of parts) if (q.g.userData.temp) q.g.dispose();
  if (floor) { floor.geometry.dispose(); (floor.material as THREE.Material).dispose(); }
  return R.domElement;
}
