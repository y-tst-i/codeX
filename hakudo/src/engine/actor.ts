import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { val } from "./ease";
import { resolve } from "./color";
import { hash } from "./rng";
import { blendPose, faceNormal, loadPeople, people, poseAt, skin, turnHead, type Act, type Body, type People, type Pose } from "./people";
import { threeRenderer } from "./solid";
import { ACT_FOOT, ACT_H, LOOKS, WHO } from "./cast-list";
import type { ActorLayer, Color, Project } from "./types";

export { ACT_FOOT, ACT_H, ACT_W, ACTS, actorBox, LOOKS, PROPS, WHO } from "./cast-list";
const REG = ["skin", "hair", "top", "bottom", "shoes", "inner", "acc"] as const;
type Cols = Record<(typeof REG)[number], Color>;
const BASE: Cols = { skin: "#f0c3a2", hair: "#2a211f", top: "$a", bottom: "#39435f", shoes: "#f4f1ea", inner: "#f4f1ea", acc: "$c" };
const DRESS: Record<string, Partial<Cols>> = { suit: { top: "#2d3447", bottom: "#2d3447", shoes: "#17181d", inner: "#f4f1ea", hair: "#26211f" }, office: { top: "#f4f1ea", bottom: "#3a3f58", shoes: "#1d1d24", hair: "#3a2620" }, girl: { top: "$b", bottom: "#e9e2d2", hair: "#33221f", shoes: "#d9604a" }, boy: { top: "$c", bottom: "#4a5b86" }, worker: { top: "#f4f1ea", bottom: "$b", shoes: "#5b4232", acc: "#e9b949" }, elder: { top: "#8a7a63", bottom: "#4b4a4f", acc: "#5a4a3c", hair: "#c9c5bf", skin: "#e6b794" }, woman: { hair: "#2b1d1c" }, man: { inner: "#f4f1ea" } };

/* ---------- 描く材料。kind は 0=服 1=肌 2=髪 3=陰を付けない（目や口） ---------- */
const VS = `attribute vec3 tone,soft; attribute float occ,kind; varying vec3 vN,vG,vP,vC; varying float vO,vK; uniform float uGrow; uniform mat4 uLS; varying vec4 vL;
void main(){ vec3 p=position+normal*uGrow; vec4 w=modelMatrix*vec4(p,1.); mat3 m=mat3(modelMatrix); vN=normalize(m*soft); vG=normalize(m*normal); vP=w.xyz; vC=tone; vO=occ; vK=kind; vL=uLS*w; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FS = `precision highp float; varying vec3 vN,vG,vP,vC; varying float vO,vK; varying vec4 vL; uniform vec3 uL,uR,uLit,uDark,uInk; uniform float uMode,uRim,uShOn,uTex,uH; uniform sampler2D uSh;
float unp(vec4 v){ return dot(v,vec4(1.,1./255.,1./65025.,1./16581375.)); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float tap(vec2 u,float z){ return step(z,unp(texture2D(uSh,u))); }
float shadow(vec3 n){ if(uShOn<.5) return 1.; vec3 q=vL.xyz/vL.w*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 1.; float z=q.z-.0035; float s=0.; for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){ vec2 g=q.xy*2048.+vec2(i,j)*1.25-.5,f=fract(g),b=(floor(g)+.5)/2048.; vec2 e=vec2(1./2048.,0.); s+=mix(mix(tap(b,z),tap(b+e.xy,z),f.x),mix(tap(b+e.yx,z),tap(b+e.xx,z),f.x),f.y); } return smoothstep(.3,.7,s/25.); }
void main(){ if(uMode>8.5){ gl_FragColor=vec4(uInk,1.); return; }
 vec3 n=normalize(vN),g=normalize(vG); bool back=!gl_FrontFacing; if(back){ n=-n; g=-g; } vec3 v=normalize(cameraPosition-vP); float d=dot(n,uL),f=1.-max(0.,dot(g,v)),ao=mix(.7,1.,smoothstep(.15,.9,vO)); vec3 c;
 float r=back?0.:smoothstep(.55,.8,f)*smoothstep(-.1,.5,dot(g,uR)),hair=step(1.5,vK)*step(vK,2.5),skn=step(.5,vK)*step(vK,1.5);
 if(vK>2.5){ gl_FragColor=vec4(clamp(uMode>1.5&&uMode<2.5?uInk:vC*mix(uDark,uLit,.8),0.,1.),1.); return; }
 float sh=shadow(n);
 if(uMode<.5||uMode>3.5){ float k; if(uMode>3.5){ float q=clamp(d*.75+.42,0.,1.)*mix(.35,1.,sh); k=smoothstep(-.16,.16,q-h2(floor(gl_FragCoord.xy/uTex))*.92+.02); k=mix(k,smoothstep(.3,.8,q),.35); } else k=smoothstep(-.02,.035,d)*sh;
   float ring=hair*smoothstep(.03,.0,abs(dot(n,normalize(uL+vec3(0.,.5,.15)))-.875+.022*sin(vP.x*9.+vP.z*7.)+.012*sin(vP.x*23.))-.045)*.42; vec3 da=mix(uDark,uLit,skn*.28); da.r+=skn*.05; c=vC*mix(da,uLit,k)*mix(1.,ao,.6); c=mix(c,mix(c,uLit,.3),ring); c*=1.-.1*smoothstep(.75,0.,vP.y/uH)*(1.-skn); c+=uLit*r*uRim*.5*mix(vec3(1.),vC,.5); }
 else if(uMode<1.5){ float k=clamp(d*.5+.5,0.,1.); c=vC*(.86+.3*k*k); c=mix(c,uLit,clamp(r*uRim*(.6+.6*smoothstep(.6,.97,f)),0.,1.)); }
 else if(uMode<2.5){ float k=smoothstep(-.02,.03,d)*sh; c=mix(mix(uLit,uInk,.16),uLit,k); if(hair>.5) c=mix(uLit,uInk,.82); }
 else { float k=clamp(d*.55+.45,0.,1.); k=k*k*(3.-2.*k)*mix(.45,1.,sh); vec3 h=normalize(uL+v); c=vC*mix(uDark,uLit,k)*ao+uLit*pow(max(0.,dot(n,h)),14.)*.1+uLit*pow(f,3.)*.22; }
 gl_FragColor=vec4(clamp(c,0.,1.),1.); }`;
let mat: THREE.ShaderMaterial | null = null, ink: THREE.ShaderMaterial | null = null, dep: THREE.MeshDepthMaterial | null = null, shT: THREE.WebGLRenderTarget | null = null;
const mk = (side: THREE.Side) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side, toneMapped: false, uniforms: { uGrow: { value: 0 }, uLS: { value: new THREE.Matrix4() }, uL: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uLit: { value: new THREE.Vector3(1, 1, 1) }, uDark: { value: new THREE.Vector3(0.5, 0.5, 0.6) }, uInk: { value: new THREE.Vector3() }, uMode: { value: 0 }, uRim: { value: 0 }, uShOn: { value: 1 }, uTex: { value: 2 }, uH: { value: 16 }, uSh: { value: null } } });

/* ---------- 持ち物 ---------- */
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), geo = new Map<string, THREE.BufferGeometry>();
const G = (k: string, f: () => THREE.BufferGeometry) => { let g = geo.get(k); if (!g) geo.set(k, (g = f())); return g; };
type Piece = [THREE.BufferGeometry, THREE.Matrix4, "a" | "b" | "c" | "d"];
function propPieces(kind: string, act: string, grip: THREE.Vector3, other: THREE.Vector3, head: THREE.Vector3, down: THREE.Vector3): Piece[] {
  const at = (x: THREE.Vector3, r?: THREE.Matrix4) => (r ? r.clone() : new THREE.Matrix4()).setPosition(x), up = V3(0, 1, 0);
  const facing = (o: THREE.Vector3) => { const z = head.clone().sub(o).normalize().addScaledVector(V3(0, 0, -1), act === "phone" ? 0 : 0.75).normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z); };
  switch (kind) {
    case "phone": { const r = facing(grip), z = V3().setFromMatrixColumn(r, 2), y = V3().setFromMatrixColumn(r, 1), o = grip.clone().addScaledVector(y, 0.35).addScaledVector(z, 0.12); return [[G("phone", () => new RoundedBoxGeometry(0.72, 1.45, 0.09, 3, 0.04)), at(o, r), "b"], [G("scr", () => new THREE.PlaneGeometry(0.62, 1.3)), at(o.clone().addScaledVector(z, 0.055), r), "d"]]; }
    case "book": { const o = grip.clone().add(other).multiplyScalar(0.5), r = facing(o); return [[G("book", () => new RoundedBoxGeometry(2.4, 1.6, 0.16, 2, 0.05)), at(o, r), "a"]]; }
    case "umbrella": { const t = grip.clone().add(V3(0.15, 6.4, 0.2)); return [[G("ushaft", () => new THREE.CylinderGeometry(0.06, 0.06, 8.2, 10).translate(0, 2.7, 0)), at(grip), "b"], [G("utop", () => { const N = 8, R0 = 5.6, pos: number[] = [], ix: number[] = [], M = 10, K = N * 6; for (let i = 0; i <= M; i++) for (let j = 0; j <= K; j++) { const u = i / M, a = (j / K) * Math.PI * 2, s = 1 - 0.075 * Math.abs(Math.sin((a * N) / 2)) ** 0.6 * u * u * 0 - 0.06 * (1 - Math.abs(Math.cos((a * N) / 2))) * u * u, r = R0 * Math.sin(u * 1.18) / Math.sin(1.18) * s; pos.push(Math.cos(a) * r, 2.6 * (Math.cos(u * 1.18) - 1) / (1 - Math.cos(1.18)) * (1 + 0.1 * (1 - s) * 10 * u), Math.sin(a) * r); } for (let i = 0; i < M; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j; ix.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }), at(t), "a"]]; }
    case "bag": { const o = grip.clone().addScaledVector(down, -0.5); return [[G("bag", () => new RoundedBoxGeometry(0.75, 2.3, 2.7, 3, 0.16).translate(0, -2.5, 0)), at(o), "a"], [G("bagh", () => new THREE.TorusGeometry(0.75, 0.07, 8, 28, Math.PI).rotateY(Math.PI / 2).translate(0, -1.4, 0).scale(1, 0.98, 1)), at(o), "b"]]; }
    case "mic": { const d = head.clone().add(V3(0, -0.5, 0.9)).sub(grip).normalize(), q = new THREE.Quaternion().setFromUnitVectors(up, d), r = new THREE.Matrix4().makeRotationFromQuaternion(q); return [[G("micb", () => new THREE.CylinderGeometry(0.17, 0.12, 1.7, 14)), at(grip.clone().addScaledVector(d, 0.35), r), "b"], [G("mich", () => new THREE.SphereGeometry(0.29, 18, 14)), at(grip.clone().addScaledVector(d, 1.35), r), "c"]]; }
    case "cup": return [[G("cup", () => new THREE.CylinderGeometry(0.42, 0.32, 1.05, 20)), at(grip.clone().add(V3(0, 0.25, 0.1))), "a"], [G("cupl", () => new THREE.CylinderGeometry(0.45, 0.45, 0.12, 20)), at(grip.clone().add(V3(0, 0.82, 0.1))), "c"]];
    case "lantern": return [[G("lan", () => new THREE.SphereGeometry(0.95, 20, 16).scale(1, 1.2, 1)), at(grip.clone().add(V3(0, -1.9, 0))), "d"], [G("lanh", () => new THREE.CylinderGeometry(0.04, 0.04, 1, 6)), at(grip.clone().add(V3(0, -0.45, 0))), "b"]];
    case "flower": { const o: Piece[] = [[G("wrap", () => new THREE.ConeGeometry(0.85, 2.2, 18, 1, true).rotateX(Math.PI)), at(grip.clone().add(V3(0, 0.6, 0.15))), "c"]]; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.62 * Math.sqrt(i / 9); o.push([G("fl", () => new THREE.IcosahedronGeometry(0.36, 1)), at(grip.clone().add(V3(Math.cos(a) * r, 1.85 + 0.12 * (i % 3), 0.15 + Math.sin(a) * r))), i % 3 ? "a" : "d"]); } return o; }
    case "sign": { const o = grip.clone().add(V3(0, 0, 0.1)); return [[G("pole", () => new THREE.CylinderGeometry(0.09, 0.09, 6, 8).translate(0, 1.6, 0)), at(o), "b"], [G("board", () => new RoundedBoxGeometry(5.4, 3.4, 0.16, 2, 0.06).translate(0, 5.6, 0)), at(o), "c"]]; }
  }
  return [];
}

/* ---------- 動きの時刻 ---------- */
const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** 頭からその時刻までに横へ動いた道のり（px） */
function travel(l: ActorLayer, t: number): number { if (!Array.isArray(l.x)) return 0; const n = Math.min(900, Math.max(1, Math.ceil(t * 40))); let d = 0, a = val(l.x, 0, 0); for (let i = 1; i <= n; i++) { const b = val(l.x, (t * i) / n, 0); d += Math.abs(b - a); a = b; } return d; }
/** 進んでいる向き。止まっている間は、最後に動いた向き（まだなら、これから動く向き） */
function heading(l: ActorLayer, t: number): number { if (!Array.isArray(l.x)) return 0; const s = (u: number) => Math.sign(val(l.x, u + 0.02, 0) - val(l.x, u - 0.02, 0)); for (let u = t; u > -0.05; u -= 0.05) { const k = s(Math.max(0.02, u)); if (k) return k; } for (let u = t; u < t + 4; u += 0.05) { const k = s(u + 0.02); if (k) return k; } return 0; }

/** beat は曲の頭からの拍（小数）。動画の時刻 tAbs からの経過で踊りの位相を決める */
export interface ActorCtx { beat: (t: number) => number; tAbs: number; /** カメラの回り込みと見下ろし（度） */ cam?: [number, number] }
export function actorPose(P: People, l: ActorLayer, B: Body, t: number, c: ActorCtx, pxLeg: number, o: { act?: string; phase?: number; rate?: number } = {}): Pose {
  const list = o.act ? [{ t: 0, act: o.act }] : l.acts?.length ? [{ t: -1e9, act: l.act ?? "stand", blend: 0 }, ...l.acts] : [{ t: 0, act: l.act ?? "stand" }], sp = (l.speed ?? 1) * (o.rate ?? 1), ph = (l.phase ?? 0) + (o.phase ?? 0);
  const one = (q: { t: number; act: string }): Pose => {
    const a: Act = P.act.get(q.act) ?? P.act.get("stand")!, u = t - Math.max(0, q.t); let k: number;
    if (a.beats) k = (c.beat(c.tAbs) * sp) / a.beats + ph;
    else if (a.stride && l.pace !== false && !o.act && Array.isArray(l.x) && travel(l, 1e3) > 4) k = (travel(l, t) - travel(l, Math.max(0, q.t))) / (a.stride * pxLeg) + ph;
    else k = (u * sp) / a.dur + (a.loop ? ph : 0);
    return poseAt(a, k);
  };
  let i = 0; while (i + 1 < list.length && list[i + 1]!.t <= t) i++;
  const cur = list[i]!, b = (cur as { blend?: number }).blend ?? 0.35; let r = one(cur);
  if (i > 0 && b > 0 && t - cur.t < b) { const k = clamp((t - cur.t) / b); r = blendPose(one(list[i - 1]!), r, k * k * (3 - 2 * k)); }
  void B; return r;
}

/** その時刻の動きの名前 */
const actAt = (l: ActorLayer, t: number): string => { let a = l.act ?? "stand"; for (const q of l.acts ?? []) if (q.t <= t) a = q.act; return a; };
const TALK = new Set(["talk", "sittalk", "phone", "sing", "present"]), JOY = new Set(["cheer", "dance", "jumpdance", "disco", "stepclap", "wave", "twist", "pump", "sway", "hail", "clap", "sing", "leapup"]), SHUT = new Set(["sitsleep", "stretch", "bow"]), DOWN = new Set(["sitdown"]);
const feelOf = (a: string): NonNullable<ActorLayer["feel"]> => (SHUT.has(a) ? "closed" : DOWN.has(a) ? "sad" : a === "sing" ? "sing" : TALK.has(a) ? "talk" : JOY.has(a) ? "joy" : "calm");

/** 点を集めて1つの形にする。三角形は、点の向きに沿ってふくらませて細かく割る（近くで見ても角ばらない） */
class Mesh3 {
  private n = 0; private m = 0; pos = new Float32Array(3e5); nor = new Float32Array(3e5); soft = new Float32Array(3e5); tone = new Float32Array(3e5); occ = new Float32Array(1e5); kind = new Float32Array(1e5); ix = new Uint32Array(6e5);
  private room(v: number, i: number): void { if ((this.n + v) * 3 > this.pos.length) { const g = (a: Float32Array, w: number) => { const b = new Float32Array(Math.ceil((this.n + v) * 1.6) * w); b.set(a); return b; }; this.pos = g(this.pos, 3); this.nor = g(this.nor, 3); this.soft = g(this.soft, 3); this.tone = g(this.tone, 3); this.occ = g(this.occ, 1); this.kind = g(this.kind, 1); } if (this.m + i > this.ix.length) { const b = new Uint32Array(Math.ceil((this.m + i) * 1.6)); b.set(this.ix); this.ix = b; } }
  body(B: Body, p: Float32Array, n: Float32Array, s: Float32Array, rgb: number[][], L: number): void {
    const V = L === 1 ? B.nv : (B.nt * (L + 1) * (L + 2)) / 2; this.room(V, B.nt * 3 * L * L); const kd = (r: number) => (r === 0 ? 1 : r === 1 ? 2 : 0), T = B.tri;
    if (L === 1) { const o = this.n; this.pos.set(p, o * 3); this.nor.set(n, o * 3); this.soft.set(s, o * 3); for (let i = 0; i < B.nv; i++) { const r = B.reg[i]!, g = rgb[r]!, q = (o + i) * 3; this.tone[q] = g[0]!; this.tone[q + 1] = g[1]!; this.tone[q + 2] = g[2]!; this.occ[o + i] = B.sh[i]! / 255; this.kind[o + i] = kd(r); } for (let i = 0; i < T.length; i++) this.ix[this.m + i] = T[i]! + o; this.n += B.nv; this.m += T.length; return; }
    let o = this.n, m = this.m; const P = this.pos, N = this.nor, S = this.soft, C = this.tone, c = new Float32Array(30), n1 = L + 1;
    for (let q = 0; q < T.length; q += 3) {
      const A = T[q]! * 3, E = T[q + 1]! * 3, F = T[q + 2]! * 3, r = B.reg[T[q]!]!, g = rgb[r]!, k = kd(r), w = (a: number, b: number) => (p[b]! - p[a]!) * n[a]! + (p[b + 1]! - p[a + 1]!) * n[a + 1]! + (p[b + 2]! - p[a + 2]!) * n[a + 2]!;
      const ab = w(A, E), ba = w(E, A), bc = w(E, F), cb = w(F, E), ca = w(F, A), ac = w(A, F);
      for (let j = 0; j < 3; j++) {
        const a = p[A + j]!, b = p[E + j]!, d = p[F + j]!, na = n[A + j]!, nb = n[E + j]!, nd = n[F + j]!, x1 = (2 * a + b - ab * na) / 3, x2 = (2 * b + a - ba * nb) / 3, x3 = (2 * b + d - bc * nb) / 3, x4 = (2 * d + b - cb * nd) / 3, x5 = (2 * d + a - ca * nd) / 3, x6 = (2 * a + d - ac * na) / 3, e = (x1 + x2 + x3 + x4 + x5 + x6) / 6, v = (a + b + d) / 3;
        c[j] = a; c[3 + j] = b; c[6 + j] = d; c[9 + j] = x1; c[12 + j] = x2; c[15 + j] = x3; c[18 + j] = x4; c[21 + j] = x5; c[24 + j] = x6; c[27 + j] = e + (e - v) / 2;
      }
      const o0 = o, oa = B.sh[T[q]!]! / 255, ob = B.sh[T[q + 1]!]! / 255, oc = B.sh[T[q + 2]!]! / 255;
      for (let i = 0; i <= L; i++) for (let j = 0; j <= L - i; j++) {
        const v = i / L, z = j / L, u = 1 - v - z, uu = u * u, vv = v * v, zz = z * z, O = o * 3;
        for (let h = 0; h < 3; h++) { P[O + h] = c[h]! * uu * u + c[3 + h]! * vv * v + c[6 + h]! * zz * z + 3 * (c[9 + h]! * uu * v + c[12 + h]! * u * vv + c[15 + h]! * vv * z + c[18 + h]! * v * zz + c[21 + h]! * zz * u + c[24 + h]! * z * uu) + 6 * c[27 + h]! * u * v * z; N[O + h] = n[A + h]! * u + n[E + h]! * v + n[F + h]! * z; S[O + h] = s[A + h]! * u + s[E + h]! * v + s[F + h]! * z; C[O + h] = g[h]!; }
        this.occ[o] = oa * u + ob * v + oc * z; this.kind[o++] = k;
      }
      const at = (i: number, j: number) => o0 + i * n1 - (i * (i - 1)) / 2 + j;
      for (let i = 0; i < L; i++) for (let j = 0; j < L - i; j++) { this.ix[m++] = at(i, j); this.ix[m++] = at(i + 1, j); this.ix[m++] = at(i, j + 1); if (j < L - i - 1) { this.ix[m++] = at(i + 1, j); this.ix[m++] = at(i + 1, j + 1); this.ix[m++] = at(i, j + 1); } }
    }
    this.n = o; this.m = m;
  }
  /** 顔に貼る小さな形 */
  patch(p: Float32Array, s: Float32Array, ix: number[], g: readonly number[], kind: number): void { const v = p.length / 3; this.room(v, ix.length); const o = this.n; this.pos.set(p, o * 3); this.nor.set(s, o * 3); this.soft.set(s, o * 3); for (let i = 0; i < v; i++) { const q = (o + i) * 3; this.tone[q] = g[0]!; this.tone[q + 1] = g[1]!; this.tone[q + 2] = g[2]!; this.occ[o + i] = 1; this.kind[o + i] = kind; } for (let i = 0; i < ix.length; i++) this.ix[this.m + i] = ix[i]! + o; this.n += v; this.m += ix.length; }
  done(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), f = (a: Float32Array, w: number) => new THREE.BufferAttribute(a.subarray(0, this.n * w), w); g.setAttribute("position", f(this.pos, 3)); g.setAttribute("normal", f(this.nor, 3)); g.setAttribute("soft", f(this.soft, 3)); g.setAttribute("tone", f(this.tone, 3)); g.setAttribute("occ", f(this.occ, 1)); g.setAttribute("kind", f(this.kind, 1)); g.setIndex(new THREE.BufferAttribute(this.ix.subarray(0, this.m), 1)); return g; }
}

/** 目・眉・口。顔の前面の高さに沿わせ、頭の骨と一緒に動かす。単位は目の間隔の半分 */
function drawFace(out: Mesh3, B: Body, P: People, j: { at: Float32Array; m: Float32Array }, big: number, feel: NonNullable<ActorLayer["feel"]>, t: number, skinC: readonly number[], hairC: readonly number[], who: string, turn: (f: Float32Array, v: boolean) => void): void {
  const F = B.face, e = F.e, hb = P.bones.indexOf("head"), k = hb * 9, J = hb * 3, m = j.m, bj = B.joints;
  const zAt = (x: number, y: number) => { const u = Math.max(0, Math.min(F.nx - 1.001, x / F.st + (F.nx >> 1))), v = Math.max(0, Math.min(F.ny - 1.001, (y - F.y0) / F.st)), a = Math.floor(u), b = Math.floor(v), q = u - a, w = v - b, g = (i: number, h: number) => F.z[h * F.nx + i]! / 1000; return (g(a, b) * (1 - q) + g(a + 1, b) * q) * (1 - w) + (g(a, b + 1) * (1 - q) + g(a + 1, b + 1) * q) * w; };
  const put = (pts: [number, number][], ix: number[], col: readonly number[], lift: number, kind: number) => {
    const p = new Float32Array(pts.length * 3), s = new Float32Array(pts.length * 3);
    pts.forEach(([x, y], i) => { const X = x * e, Y = F.ey + y * e, Z = zAt(X, Y) + lift, n = faceNormal(F, X, Y, Z), a = X - bj[J]!, b = Y - bj[J + 1]!, c = Z - bj[J + 2]!, r = 1 / big; for (let h = 0; h < 3; h++) { p[i * 3 + h] = j.at[J + h]! + m[k + h * 3]! * a + m[k + h * 3 + 1]! * b + m[k + h * 3 + 2]! * c; s[i * 3 + h] = (m[k + h * 3]! * n[0] + m[k + h * 3 + 1]! * n[1] + m[k + h * 3 + 2]! * n[2]) * r; } });
    turn(p, false); turn(s, true); out.patch(p, s, ix, col, kind);
  };
  const oval = (cx: number, cy: number, rx: number, ry: number, col: readonly number[], lift: number, kind = 3, sq = 2) => { const pts: [number, number][] = [[cx, cy]], ix: number[] = [], M = 28, R = Math.max(rx, ry) > 0.4 ? 3 : 1; for (let r = 1; r <= R; r++) for (let i = 0; i < M; i++) { const a = (i / M) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = r / R; pts.push([cx + Math.sign(c) * Math.abs(c) ** (2 / sq) * rx * w, cy + Math.sign(s) * Math.abs(s) ** (2 / sq) * ry * w]); } for (let i = 0; i < M; i++) { const n = (i + 1) % M; ix.push(0, 1 + i, 1 + n); for (let r = 0; r < R - 1; r++) { const a = 1 + r * M, b = a + M; ix.push(a + i, b + i, b + n, a + i, b + n, a + n); } } put(pts, ix, col, lift, kind); };
  if (feel === "none") { for (const s of [-1, 1]) oval(s, 0, 0.62, 0.42, skinC, 0.012, 1); return; }
  /** 曲線の筆。w は太さ、両端は細くなる */
  const brush = (f: (u: number) => [number, number], w: number, col: readonly number[], lift: number, taper = 0.55) => { const M = 14, pts: [number, number][] = [], ix: number[] = []; for (let i = 0; i <= M; i++) { const u = i / M, [x, y] = f(u), [a, b] = f(Math.min(1, u + 0.02)), [c, d] = f(Math.max(0, u - 0.02)), L = Math.hypot(a - c, b - d) || 1, nx = -(b - d) / L, ny = (a - c) / L, h = (w / 2) * (1 - taper + taper * Math.sin(Math.PI * Math.min(1, Math.max(0, u * 0.9 + 0.05)))); pts.push([x + nx * h, y + ny * h], [x - nx * h, y - ny * h]); if (i) { const o = i * 2; ix.push(o - 2, o - 1, o, o - 1, o + 1, o); } } put(pts, ix, col, lift, 3); };
  const fem = who === "woman" || who === "office" || who === "girl", old = who === "elder", kid = who === "girl" || who === "boy", dk = [0.13, 0.1, 0.12], mix = (a: readonly number[], b: readonly number[], q: number) => a.map((x, i) => x + (b[i]! - x) * q), brow = mix(hairC, dk, old ? 0.1 : 0.35), my = (F.my - F.ey) / e;
  // まばたき。3秒前後に1回、ときどき2回続ける
  const cyc = 3.1, n = Math.floor(t / cyc), u = t - n * cyc - hash(n, 5) * 1.6, bl = (x: number) => (x > 0 && x < 0.17 ? Math.sin((x / 0.17) * Math.PI) : 0), shut = Math.min(1, bl(u) + (hash(n, 9) > 0.72 ? bl(u - 0.24) : 0));
  const joy = feel === "joy" || feel === "smile", closed = feel === "closed" || feel === "joy", open = closed ? 0 : 1 - shut, sad = feel === "sad", wow = feel === "surprise", lid = sad ? 0.62 : 1, by = (wow ? 0.22 : joy ? 0.07 : 0) + 0.02 * Math.sin(t * 0.9);
  for (const s of [-1, 1]) {
    oval(s, 0.0, 0.62, 0.42, skinC, 0.012, 1);
    const ry = (kid ? 0.29 : fem ? 0.27 : 0.235) * (wow ? 1.12 : 1), rx = kid ? 0.165 : fem ? 0.155 : 0.14;
    if (open > 0.25) { oval(s, -0.02, rx, ry * open * lid, dk, 0.03, 3, 2.2); oval(s + 0.055, 0.075 * open, 0.05, 0.062 * open, [1, 1, 1], 0.042); if (fem) brush((q) => [s + s * (-0.2 + 0.52 * q), ry * open * lid * (0.86 + 0.42 * Math.sin(q * Math.PI * 0.72)) - 0.02 - 0.13 * q * q], 0.075, dk, 0.036, 0.7); else brush((q) => [s + (-0.2 + 0.4 * q), ry * open * lid * (0.92 + 0.2 * Math.sin(q * Math.PI))], 0.05, dk, 0.036, 0.8); }
    else brush((q) => [s + (-0.25 + 0.5 * q), (joy ? 0.02 + 0.15 * Math.sin(q * Math.PI) : -0.02 - 0.11 * Math.sin(q * Math.PI))], 0.07, dk, 0.034, 0.7);
    brush((q) => [s * (0.56 + 0.92 * q), 0.66 + by + (sad ? 0.17 - 0.24 * q : 0.02 + 0.13 * Math.sin(q * 2.3)) - (sad ? 0 : 0.03 * q)], fem ? 0.1 : old ? 0.2 : 0.155, brow, 0.03, 0.75);
    if (kid || (fem && joy)) oval(s * 1.35, -0.62, 0.3, 0.17, mix(skinC, [0.96, 0.45, 0.42], 0.32), 0.02);
  }
  oval(0, my, 0.8, 0.34, skinC, 0.012, 1);
  // 鼻は小さな影だけ
  brush((q) => [0.08 + 0.1 * Math.sin(q * Math.PI), my * 0.44 - 0.2 * q], 0.06, mix(skinC, [0.55, 0.25, 0.25], 0.32), 0.02, 0.8);
  const lip = mix(skinC, [0.55, 0.12, 0.14], fem ? 0.72 : 0.62), sp = Math.abs(Math.sin(t * 9.2) * Math.sin(t * 5.3 + 1)) * (Math.sin(t * 1.7) > -0.75 ? 1 : 0);
  if (feel === "talk" || feel === "sing" || wow || feel === "joy") { const o = wow ? 0.5 : feel === "joy" ? 0.55 : feel === "sing" ? 0.35 + 0.6 * sp : 0.12 + 0.6 * sp, w = wow ? 0.2 : 0.3 + (feel === "joy" ? 0.12 : 0); if (o > 0.2) { oval(0, my - 0.06, w, 0.27 * o + 0.02, [0.42, 0.1, 0.13], 0.03, 3, 2.4); if (feel === "joy") oval(0, my + 0.045, w * 0.8, 0.05, [1, 0.98, 0.95], 0.042, 3, 3); else oval(0, my - 0.06 - 0.13 * o, w * 0.62, 0.09 * o, [0.86, 0.36, 0.38], 0.04); } else brush((q) => [-0.3 + 0.6 * q, my - 0.05 * Math.sin(q * Math.PI)], 0.07, lip, 0.03, 0.6); }
  else brush((q) => [-0.32 + 0.64 * q, my + (sad ? 0.09 : feel === "smile" ? -0.16 : -0.06) * Math.sin(q * Math.PI) + (feel === "smile" ? 0.05 : 0)], 0.07, lip, 0.03, 0.6);
}

/** 箱（w×h px）のうち、見えている範囲 view だけを倍率 k で描く */
export function renderActor(l: ActorLayer, p: Project, t: number, box: { w: number; h: number }, view: [number, number, number, number], k: number, c: ActorCtx): HTMLCanvasElement | null {
  const P = people(); if (!P) { void loadPeople(); return null; }
  const R = threeRenderer(), W = Math.max(2, Math.min(4096, Math.round(view[2] * k))), H = Math.max(2, Math.min(4096, Math.round(view[3] * k))), cur = R.getSize(new THREE.Vector2());
  R.setPixelRatio(1); if (cur.x !== W || cur.y !== H) R.setSize(W, H, false);
  const S = val(l.size, t, Math.min(p.w, p.h) * 0.62), B0 = P.body.get(l.who ?? "woman") ?? P.body.get("woman")!, HH = l.crowd ? 16.7 : B0.h, px = S / HH;
  const hex = (x: Color): [number, number, number] => { const q = resolve(x, p.palette); return [q[0] / 255, q[1] / 255, q[2] / 255]; }, look = l.look ?? "flat", mono = look === "shade" ? hex(l.color ?? "$fg") : null;
  // 向き
  const hd = l.face === undefined && P.act.get(l.act ?? "")?.stride ? heading(l, t) : 0, face = (l.face !== undefined ? val(l.face, t, 0) : hd ? hd * 78 : 18) - (c.cam?.[0] ?? 0);
  const cr = l.crowd, N = cr ? Math.max(1, Math.min(60, Math.round(cr.n))) : 1, sd = cr?.seed ?? 1, D = Math.PI / 180;
  const list = Array.from({ length: N }, (_, i) => {
    const who = cr?.who?.length ? cr.who[Math.floor(hash(i, sd + 3) * cr.who.length)]! : cr && !l.who ? WHO[Math.floor(hash(i, sd + 3) * 7)]! : l.who ?? "woman", B = P.body.get(who) ?? B0;
    // 重なりが片寄らないよう、横は等間隔から少しずらし、奥行きは散らす
    const x = cr ? ((i + 0.5) / N - 0.5 + (hash(i, sd) - 0.5) * 0.7 / N) * (cr.w ?? 3) * HH : 0, z = cr ? -hash(i, sd + 1) * (cr.d ?? 1) * HH : 0;
    return { i, who, B, x, z };
  }).sort((a, b) => a.z - b.z);
  const pieces: Piece[] = [], cy = Math.cos(face * D), sy = Math.sin(face * D), root = new THREE.Matrix4(), buf = new Mesh3(), lv = S * k < 260 || N > 14 ? 1 : S * k < 800 ? 2 : S * k < 1900 ? 3 : 4, big = l.head ?? 1.1;
  for (const q of list) {
    const B = q.B, ps = new Float32Array(B.nv * 3), ns = new Float32Array(B.nv * 3), so = new Float32Array(B.nv * 3), act = cr?.acts?.length ? cr.acts[Math.floor(hash(q.i, sd + 5) * cr.acts.length)]! : undefined, an = act ?? actAt(l, t);
    const pose = actorPose(P, l, B, t, c, B.leg * px, cr ? { act: act ?? l.act ?? "stand", phase: P.act.get(act ?? l.act ?? "stand")?.beats ? Math.round(hash(q.i, sd + 6)) * 0.5 + (hash(q.i, sd + 7) - 0.5) * 0.035 : hash(q.i, sd + 6), rate: 1 } : {});
    if (l.headY !== undefined || l.headX !== undefined) turnHead(P, pose, val(l.headY, t, 0), val(l.headX, t, 0));
    const j = skin(P, B, pose, ps, ns, so, big), a = cr ? face + (hash(q.i, sd + 8) - 0.5) * 24 : face, ca = cr ? Math.cos(a * D) : cy, sa = cr ? Math.sin(a * D) : sy;
    if (!cr && l.prop && l.prop !== "none") {
      const J = (n: string) => { const i = P.bones.indexOf(n) * 3; return V3(j.at[i], j.at[i + 1], j.at[i + 2]); }, gr = (s: string) => J("hand_" + s).lerp(J("middle_01_" + s), 0.95).lerp(J("index_02_" + s), 0.3);
      root.makeRotationY(face * D); const hh = J("head").add(V3(0, 0.9, 0.6)); pieces.push(...propPieces(l.prop, an, gr(an === "drink" ? "l" : "r"), gr("l"), hh, V3(0, -1, 0)).map(([g, m, x]): Piece => [g, root.clone().multiply(m), x]));
    }
    const cs = { ...BASE, ...DRESS[q.who], ...(l.colors ?? {}) } as Cols; if (cr && !l.colors?.top) cs.top = (["$a", "$b", "$c", "$d", "#f4f1ea"] as const)[Math.floor(hash(q.i, sd + 9) * 5)]!;
    const rgb = mono ? REG.map(() => mono) : REG.map((r) => hex(cs[r])), turn = (f: Float32Array, dx: number, dz: number) => { for (let i = 0; i < f.length; i += 3) { const x = f[i]!, z = f[i + 2]!; f[i] = x * ca + z * sa + dx; f[i + 2] = -x * sa + z * ca + dz; } };
    turn(ps, q.x, q.z); turn(ns, 0, 0); turn(so, 0, 0);
    buf.body(B, ps, ns, so, rgb, lv);
    if (N <= 14) drawFace(buf, B, P, j, big, mono ? "none" : l.feel ?? feelOf(an), t + q.i * 1.7 + hash(q.i, sd + 11) * 3, rgb[0]!, rgb[1]!, q.who, (f, v) => turn(f, v ? 0 : q.x, v ? 0 : q.z));
  }
  const g = buf.done();
  mat ??= mk(THREE.DoubleSide); ink ??= mk(THREE.BackSide); const U = mat.uniforms, la = val(l.light, t, look === "shade" ? 40 : 125) * D, lz = (l.lightZ ?? 42) * D;
  U.uL!.value.set(Math.cos(la) * Math.cos(lz), Math.sin(la) * Math.cos(lz), Math.sin(lz)).normalize(); U.uR!.value.set(Math.cos(la), Math.sin(la), -0.25).normalize();
  U.uLit!.value.set(...(l.lit ? hex(l.lit) : look === "line" ? hex("#ffffff") : [1, 1, 1])); U.uDark!.value.set(...hex(l.dark ?? "#8d8bb5")); U.uInk!.value.set(...hex(l.line?.color ?? "#15161b")); U.uMode!.value = LOOKS.indexOf(look); U.uRim!.value = l.rim ?? (look === "shade" ? 0.9 : 0); U.uTex!.value = Math.max(1, (Math.min(p.w, p.h) / 1080) * 1.6 * Math.min(2, k / Math.max(0.01, (k * box.h) / box.h))); U.uH!.value = HH;
  const sc = new THREE.Scene(), m = new THREE.Mesh(g, mat); m.frustumCulled = false; sc.add(m); const tmp: THREE.BufferGeometry[] = [];
  const pc = { a: mono ?? hex(l.propColor ?? "$a"), b: mono ?? hex("#23242b"), c: mono ?? hex("#f4f1ea"), d: mono ? (look === "shade" ? hex(l.lit ?? "#ffffff") : mono) : hex("#ffe9b0") };
  for (const [pg, pm, x] of pieces) { const q = pg.clone(), n = q.getAttribute("position").count, tn = new Float32Array(n * 3); for (let i = 0; i < n; i++) tn.set(pc[x], i * 3); q.setAttribute("tone", new THREE.BufferAttribute(tn, 3)); q.setAttribute("soft", q.getAttribute("normal")); q.setAttribute("kind", new THREE.BufferAttribute(new Float32Array(n), 1)); q.setAttribute("occ", new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); const h = new THREE.Mesh(q, mat); h.matrixAutoUpdate = false; h.matrix.copy(pm); h.frustumCulled = false; sc.add(h); tmp.push(q); }
  // 自分の影
  const useSh = look !== "shade"; U.uShOn!.value = useSh ? 1 : 0;
  if (useSh) {
    shT ??= new THREE.WebGLRenderTarget(2048, 2048, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); dep ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    const vw = view[2] / px, vh = view[3] / px, w = Math.min(HH * (0.85 + (cr ? (cr.w ?? 3) / 2 : 0)), Math.max(vw, vh) / 2 + HH * 0.22), lc = new THREE.OrthographicCamera(-w, w, w, -w, 1, HH * 9), mid = V3(Math.max(-HH, Math.min(HH, (view[0] + view[2] / 2 - box.w / 2) / px)) * (w < HH * 0.8 ? 1 : 0), w < HH * 0.8 ? (ACT_FOOT * box.h - view[1] - view[3] / 2) / px : HH * 0.55, 0); lc.position.copy(mid).addScaledVector(U.uL!.value as THREE.Vector3, HH * 4.5); lc.lookAt(mid); lc.updateMatrixWorld(); lc.updateProjectionMatrix();
    U.uLS!.value.multiplyMatrices(lc.projectionMatrix, lc.matrixWorldInverse); sc.overrideMaterial = dep; R.setRenderTarget(shT); R.setClearColor(0xffffff, 1); R.clear(); R.render(sc, lc); R.setRenderTarget(null); R.setClearColor(0, 0); sc.overrideMaterial = null; U.uSh!.value = shT.texture;
  }
  if (look === "line" || l.line) { const w = ((l.line?.w ?? Math.max(2, S * 0.006)) / px) * 1.0; for (const q of Object.keys(ink.uniforms)) ink.uniforms[q]!.value = q === "uGrow" ? w : q === "uMode" ? 9 : mat.uniforms[q]!.value; for (const o of [...sc.children]) { const e = new THREE.Mesh((o as THREE.Mesh).geometry, ink); e.matrixAutoUpdate = false; e.matrix.copy((o as THREE.Mesh).matrix); e.frustumCulled = false; sc.add(e); } }
  // カメラ。箱の高さがちょうど収まる遠さに置く
  const bh = ACT_H * HH, bw = (box.w / box.h) * bh, dist = 4.2 * HH, cam = new THREE.PerspectiveCamera((2 * Math.atan(bh / 2 / dist)) / D, bw / bh, HH * 0.5, HH * 14), mid = V3(0, (ACT_FOOT - 0.5) * bh, 0), ti = (val(l.tilt, t, cr ? 5 : 0) + (c.cam?.[1] ?? 0)) * D;
  cam.position.set(0, mid.y + Math.sin(ti) * dist, Math.cos(ti) * dist); cam.lookAt(mid); cam.setViewOffset(box.w * k, box.h * k, view[0] * k, view[1] * k, view[2] * k, view[3] * k); cam.updateProjectionMatrix();
  R.render(sc, cam); g.dispose(); tmp.forEach((x) => x.dispose()); return R.domElement;
}
