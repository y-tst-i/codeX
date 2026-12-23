import { val, isKeyed } from "../engine/ease";
import { linksOf, members } from "../engine/link";
import { isStage, project } from "../engine/render";
import type { Env, Layer, Num, Project, Scene } from "../engine/types";
import type { Find, Geo } from "./inspect";
import { faint, guess, ornament } from "./inspect";

/* 見る人の目で困る3つを調べる：見せ場で待っていた物が見えるか、場面が動いているか、切り替わった後に画面が空かないか */

export type Box = [x0: number, y0: number, x1: number, y1: number];
/** 線で描いた絵の、枠の中で実際に使っている広さ（枠を1とする）。画面いっぱいの枠に小さく描かれることがあるため */
const used = new Map<string, Box>();
function inkOf(l: Layer): Box | null {
  if (l.type !== "shape" || l.shape !== "path" || typeof l.d !== "string") return null; const [W, H] = l.vb ?? [100, 100], key = `${W} ${H} ${l.d}`, was = used.get(key); if (was) return was;
  let x = 0, y = 0, sx = 0, sy = 0; const X: number[] = [], Y: number[] = [], N = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 } as Record<string, number>;
  for (const [, c, a] of l.d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const C = c!.toUpperCase(), r = c !== C, n = N[C], v = (a!.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []).map(Number); if (n === undefined) return null; if (!n) { x = sx; y = sy; continue; }
    for (let i = 0; i + n <= v.length; i += n) { const q = v.slice(i, i + n), ox = r ? x : 0, oy = r ? y : 0; if (C === "H") x = ox + q[0]!; else if (C === "V") y = oy + q[0]!; else if (C === "A") { x = ox + q[5]!; y = oy + q[6]!; } else { for (let k = 0; k < n; k += 2) { X.push(ox + q[k]!); Y.push(oy + q[k + 1]!); } x = ox + q[n - 2]!; y = oy + q[n - 1]!; } X.push(x); Y.push(y); if (C === "M" && !i) { sx = x; sy = y; } }
  }
  if (!X.length) return null; const b: Box = [Math.min(...X) / W, Math.min(...Y) / H, Math.max(...X) / W, Math.max(...Y) / H]; used.set(key, b); return b;
}
/** 四隅。線の絵は、線のある所まで縮める */
function quad(p: Project, s: Scene, l: Layer, t: number, geo: Geo, t0: number): [number, number][] | null { const P = geo(p, s, l, t, t0 + t); if (!P || P.length !== 4) return P; const u = inkOf(l); if (!u) return P; const [A, B, C, D] = P as [[number, number], [number, number], [number, number], [number, number]], at = (a: number, b: number): [number, number] => [0, 1].map((k) => (A[k]! * (1 - a) + B[k]! * a) * (1 - b) + (D[k]! * (1 - a) + C[k]! * a) * b) as [number, number]; return [at(u[0], u[1]), at(u[2], u[1]), at(u[2], u[3]), at(u[0], u[3])]; }
export const boxOf = (p: Project, s: Scene, l: Layer, t: number, geo: Geo = guess, t0 = 0): Box | null => { const P = quad(p, s, l, t, geo, t0); return P && P.length ? [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))] : null; };
const clip = (b: Box, c: Box): Box => [Math.max(b[0], c[0]), Math.max(b[1], c[1]), Math.min(b[2], c[2]), Math.min(b[3], c[3])], area = (b: Box): number => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
/** 見る物になる絵（地・光・粒・線だけの物・仕上げは数えない） */
export function picture(p: Project, l: Layer): boolean {
  if (l.hidden || l.type === "text" || l.type === "gen" || l.type === "adjust" || l.type === "particles" || (l.blend && l.blend !== "normal")) return false; const q = l as { w?: Num; h?: Num };
  if (l.type === "shape") { if (["line", "scribble", "underline", "hill"].includes(l.shape)) return false; const f = l.fill === undefined ? "$a" : l.fill; if (!f || (typeof f === "string" && /\/0?\.[0-4]\d*$/.test(f))) return false; }
  return !(val(q.w, 0, 0) >= p.w * 0.95 && val(q.h, 0, 0) >= p.h * 0.95);
}
const content = (p: Project, s: Scene, l: Layer): boolean => (l.type === "text" ? !l.hidden && !!l.text.replace(/[\s*]/g, "") && !faint(l) && !ornament(s, l) : l.type === "swarm" || l.type === "viz" || picture(p, l));
/** 出始める時刻 */
const born = (l: Layer): number => { const a = l.start ?? 0; let t = 0; if (l.in && l.in.type !== "none") t = (l.in.delay ?? 0) + (l.in.dur ?? 0.6) * 0.3; if (l.type === "text" && l.tin && l.tin.type !== "none") t = Math.max(t, (l.tin.delay ?? 0) + (l.tin.dur ?? 0.6) * 0.4); const o = l.opacity; if (Array.isArray(o)) { const k = o.find((q) => q.v > 0.3); if (k && o[0]!.v <= 0.3) t = Math.max(t, k.t * 0.6); } for (const z of [l.scale, l.sx, l.sy]) if (Array.isArray(z) && Math.abs(z[0]!.v) < 0.1) { const j = z.findIndex((q) => Math.abs(q.v) > 0.3); if (j > 0) t = Math.max(t, z[j - 1]!.t + (z[j]!.t - z[j - 1]!.t) * 0.2); } return a + t; };
const nameOf = (s: Scene, i: number): string => `${i + 1}番目（${s.name ?? "場面"}）`;

/** 入れ物・光だけの名前。中身や結果ではない */
const SHELL = /^(?:[^、。]*の)?(?:光|湯気|煙|けむり|炎|ふた|フタ|蓋|箱|入れ物|容器|袋|包み|包装|カップ|幕|扉|ドア|影|シルエット|爆発|粒|きらめき|輝き)(?:が(?:開く|あく|立ち上がる|光る|あふれる)所?)?$/;
export const starScene = (p: Project): number => p.scenes.findIndex((s) => s.star);
/** 台本を検査する時に出す、見せ場の主役の一行。決まっていなければ直すよう伝える */
export function starNote(p: Project, geo: Geo = guess): { ok: boolean; text: string } | null {
  const i = starScene(p); if (i < 0) return p.scenes.length < 4 ? null : { ok: false, text: '見せ場の主役が決まっていません。見せ場の場面に "star":{"of":"絵の名前（tag）か title・number","what":"見る人が待っていた物"} を書いてください。入れ物・光・ふたではなく、中身や結果を選びます' };
  const s = p.scenes[i]!, q = members(s, s.star!.of).length ? starSpan(p, i, geo) : null; return { ok: true, text: `見せ場は${nameOf(s, i)}。主役は「${s.star!.what ?? s.star!.of}」${q && q.big > 0 ? `（最大で画面の${Math.round(q.big * 100)}%、大きく見えるのは${q.secs.toFixed(1)}秒）` : ""}。見る人がここまで待っていたのは、この物ですか` };
}
/** 見せ場の主役が、画面に大きく、長く出ているか。大きさは画面の割合 */
export function starSpan(p: Project, i: number, geo: Geo = guess, t0 = 0): { big: number; side: number; secs: number; from: number; text: boolean } {
  const s = p.scenes[i]!, L = members(s, s.star!.of), W: Box = [0, 0, p.w, p.h], text = L.length > 0 && L.every((l) => l.type === "text"), R: { t: number; a: number; side: number }[] = [];
  for (let t = 0; t < s.dur; t += 0.1) { const B = L.filter((l) => !(l.blend && l.blend !== "normal") && t >= born(l) && t < (l.end ?? s.dur) && val(l.opacity, t - (l.start ?? 0), 1) > 0.4).map((l) => boxOf(p, s, l, t, geo, t0)).filter((b): b is Box => !!b).map((b) => clip(b, W)).filter((b) => area(b) > 0); if (!B.length) { R.push({ t, a: 0, side: 0 }); continue; } const u: Box = [Math.min(...B.map((b) => b[0])), Math.min(...B.map((b) => b[1])), Math.max(...B.map((b) => b[2])), Math.max(...B.map((b) => b[3]))]; R.push({ t, a: area(u) / (p.w * p.h), side: Math.max(text ? (u[2] - u[0]) / p.w : (u[2] - u[0]) / Math.min(p.w, p.h), (u[3] - u[1]) / Math.min(p.w, p.h)) }); }
  const ok = R.filter((q) => q.a >= (text ? 0.04 : 0.07) && q.side >= (text ? 0.35 : 0.42)); return { big: Math.max(0, ...R.map((q) => q.a)), side: Math.max(0, ...R.map((q) => q.side)), secs: ok.length * 0.1, from: ok[0]?.t ?? s.dur, text };
}
/** カメラがどれだけ動くか（場面の初めから終わりまでに、主役の面の絵が画面の上を動く道のり。画面の短い辺を1とする） */
export function travel(p: Project, i: number): number {
  const s = p.scenes[i]!, q = { ...s, cam: { ...s.cam, hand: 0, shake: [], beat: 0 }, layers: [] } as Scene, stage = isStage(s), flat = { ...q, cam: { ...q.cam } }; let len = 0, was: [number, number][] | null = null; if (stage) flat.cam!.yaw ??= 0;
  for (let t = 0; t <= s.dur; t += 0.1) { const P = [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]].map(([u, v]): [number, number] => { if (stage) { const c = project(p, flat, p.w * u!, p.h * v!, 0, t, t, STATIC); return [c.x, c.y]; } const c = s.cam ?? {}, z = val(c.zoom, t, 1), r = (val(c.rot, t, 0) * Math.PI) / 180, x = (p.w * (u! - 0.5) - val(c.x, t, 0)) * z, y = (p.h * (v! - 0.5) - val(c.y, t, 0)) * z; return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]; }); if (was) len += P.reduce((m, [x, y], k) => m + Math.hypot(x - was![k]![0], y - was![k]![1]), 0) / 4; was = P; }
  return len / Math.min(p.w, p.h);
}
const STATIC = { beat: () => ({ since: 1, index: 0, len: 0.5 }), band: () => 0 } as unknown as Env;
/** 絵の中身がどれだけ動くか（カメラを止めて、絵の道のりを測る。字の出入りは数えない） */
export function motion(p: Project, i: number, geo: Geo = guess, t0 = 0): number {
  const s = p.scenes[i]!, f = { ...s, cam: {} } as Scene, W: Box = [0, 0, p.w, p.h], all = p.w * p.h; let top = 0;
  for (const l of s.layers) {
    if (l.type === "gen" ? l.w !== undefined || !["speed", "tunnel", "rays", "leak"].includes(l.gen) : !content(p, s, l)) continue; if (l.type === "gen") { top = Math.max(top, 0.3); continue; }
    // 形・線・写真・立体・グラフ・数字は、置き場所が同じでも中身が動く
    const q = l as unknown as Record<string, unknown>, trim = q.trim as { from?: Num; to?: Num } | undefined, a = l.start ?? 0, b = Math.min(s.dur, l.end ?? s.dur), w = boxOf(p, f, l, Math.min(b - 0.02, a + 0.5), geo, t0), large = !!w && area(clip(w, W)) > all * 0.04;
    if (large && ((l.type === "text" && !!l.count) || ["swarm", "viz", "chart", "solid"].includes(l.type) || !!q.morph || isKeyed(trim?.to) || isKeyed(trim?.from) || (l.loop && ["spin", "beat", "hop", "heart"].includes(l.loop.type)) || !!l.along || Array.isArray(q.d))) top = Math.max(top, 0.5);
    if (l.type === "text" || !large) continue; let len = 0, was: [number, number][] | null = null;
    for (let t = a; t < b; t += 0.1) { const P = quad(p, f, l, t, geo, t0); if (!P) break; const v = P.map(([x, y]): [number, number] => [Math.max(-p.w * 0.2, Math.min(p.w * 1.2, x)), Math.max(-p.h * 0.2, Math.min(p.h * 1.2, y))]); if (was) len += v.reduce((m, [x, y], k) => m + Math.hypot(x - was![k]![0], y - was![k]![1]), 0) / v.length; was = v; }
    top = Math.max(top, len / Math.min(p.w, p.h));
  }
  return top;
}
/** 型ではなく、自分で描いて足した絵がある場面か */
export const drawn = (p: Project, s: Scene): boolean => s.layers.some((l) => !new RegExp(`^${s.id}_`).test(l.id) && picture(p, l));
const lum = (c: string | undefined): number => { const m = /^#([0-9a-f]{6})/i.exec(c ?? "#000000"); if (!m) return 128; const n = parseInt(m[1]!, 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114; };
/** 切り替わってから、真ん中に見る物が出るまでの秒 */
export function hollow(p: Project, i: number, geo: Geo = guess, t0 = 0): number {
  const s = p.scenes[i]!, C: Box = [p.w * 0.2, p.h * 0.34, p.w * 0.8, p.h * 0.66]; if (linksOf(p, i).some((q) => q.kind === "fill")) return 0; const moved = new Set(linksOf(p, i).flatMap((q) => q.to.map((l) => l.id))); let best = s.dur;
  for (const l of s.layers) { if (!moved.has(l.id) && !content(p, s, l)) continue; if (moved.has(l.id) && !content(p, s, l)) continue; const t = moved.has(l.id) ? 0 : Math.max(0, born(l)); if (t >= best || t >= s.dur) continue; const b = boxOf(p, s, l, Math.min(s.dur - 0.02, t + 0.25), geo, t0); if (!b) { best = t; continue; } const v = clip(b, C); if (area(v) >= area(C) * (l.type === "text" ? 0.02 : 0.05)) best = t; }
  return best;
}
export function watch(p: Project, geo: Geo, starts: number[]): Find[] {
  const o: Find[] = [], n = p.scenes.length; let hand = false, moves = 0;
  p.scenes.forEach((s, i) => {
    const t0 = starts[i]!, add = (kind: Find["kind"], sev: 1 | 2 | 3, t: number, msg: string, fix: string, id?: string): void => { o.push({ kind, sev, t: +(t0 + t).toFixed(2), i, ...(id ? { id } : {}), msg: `${nameOf(s, i)}${msg}`, fix }); };
    if (s.star) {
      const L = members(s, s.star.of), w = s.star.what ?? ""; if (!L.length) add("star", 3, 0, `の主役（star）「${s.star.of}」が、この場面にありません`, `主役の絵の全部の図形に "tag":"${s.star.of}" を付けるか、star の of を直す`);
      else {
        const q = starSpan(p, i, geo, t0); if (!q.big && L.every((l) => l.parent)) return; // 親に付いた物は、描いた絵で確かめる
        if (q.secs < 0.8) add("star", 3, Math.min(q.from, s.dur * 0.5), `の主役「${w || s.star.of}」が、${q.big < 0.002 ? "見えません" : `小さいか、出ている時間が短すぎます（最大で画面の${Math.round(q.big * 100)}%、大きく見えるのは${q.secs.toFixed(1)}秒）`}`, "主役を画面の短い辺の半分くらいまで大きくし、1秒以上見せる（真上から見せる・寄る・ふたや光をどける）", "size");
        if (SHELL.test(w.trim())) add("star", 2, 0, `の主役が「${w}」です。入れ物や光だけでは、見る人が待っていた物が見えません`, "中身・出来上がり・答えの数字を、主役として大きく描く", "what");
      }
    }
    const own = drawn(p, s); hand ||= own; const cam = travel(p, i); if (cam >= 0.25) moves++;
    if (own && !s.still && s.dur >= 2.4 && i < n - 1 && cam < STILL && motion(p, i, geo, t0) < 0.25) add("still", 2, 0, `は、${s.dur.toFixed(1)}秒のあいだ、絵もカメラもほとんど動きません`, `"shot" を書く（注ぐ・歩く・運ぶなら follow、見せたい物があるなら push か orbit）。わざと止めるなら "still":"理由"`);
    if (!i) return; const tr = s.trans, next = !!s.star || i === n - 1 || s.recipe?.id === "title3d";
    if (tr?.type === "dip" && lum(tr.color) < 40) add("dark", next && (tr.dur ?? 0.6) <= 0.6 ? 1 : own || hand ? 3 : 2, 0, "に入る時、真っ黒を挟むので、画面が一瞬真っ暗になります", `trans を fade（dur 0.4）か "cut" に替えるか、link で前の物を残す。黒を挟むのは、見せ場の直前だけ`);
    if (own) { const g = hollow(p, i, geo, t0); if (g > HOLLOW && s.dur > 0.8) add("hollow", g > HOLLOW + 0.3 ? 3 : 2, 0, `に切り替わってから${g.toFixed(1)}秒、画面の真ん中に見る物がありません`, HOLLOW_FIX); }
  });
  if (hand && n >= 5 && !moves && !p.scenes.some((s) => s.still)) o.push({ kind: "still", sev: 2, t: 0, id: "film", msg: `カメラがしっかり動く場面が、${n}場面のうち1つもありません`, fix: `動きのある場面（注ぐ・運ぶ・開ける・近づく）を1〜2つ選び、"shot" を書く` });
  return o;
}
/** これより動かないと、止まって見える（画面の短い辺の何割か） */
const STILL = 0.12;
/** 切り替わってから、真ん中が空いていてよい秒 */
const HOLLOW = 0.5;
export const HOLLOW_FIX = "主役の文字・数字・絵の delay を 0.1 以下にするか、link で残した物を真ん中に置く";
