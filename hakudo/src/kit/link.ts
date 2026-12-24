import { val } from "../engine/ease";
import { lead, linkKind, members } from "../engine/link";
import type { Key, Layer, Link, Loop, Num, Project, Scene } from "../engine/types";
import { styleOf } from "./styles";

/** 台本に書くつなぎ。at を書くと、前の場面の物をそのまま写して置く（同じ絵を描き直さなくてよい） */
export interface LinkSpec extends Partial<Omit<Link, "from">> {
  from: string;
  /** 置く場所。scale は前の場面での大きさの何倍か、rot は向き（度） */
  at?: { x?: number; y?: number; scale?: number; rot?: number };
  /** この場面にいる間の動き */
  loop?: Loop;
}
const isKeys = (v: unknown): v is Key[] => Array.isArray(v) && v.length > 0 && typeof v[0] === "object" && v[0] !== null && "t" in v[0] && "v" in v[0];
const last = (v: Num | undefined, d: number): number => (v === undefined ? d : typeof v === "number" ? v : v[v.length - 1]?.v ?? d);
interface Pose { x: number; y: number; s: number; r: number }
const turn = (x: number, y: number, deg: number): [number, number] => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
/** 動きが終わった時の置き場所。親の動きも含める */
function pose(p: Project, s: Scene, l: Layer): Pose {
  let q: Pose = { x: last(l.x, p.w / 2), y: last(l.y, p.h / 2), s: last(l.scale, 1), r: last(l.rot, 0) }, id = l.parent, g = 0;
  while (id && g++ < 8) { const P = s.layers.find((z) => z.id === id); if (!P) break; const S = last(P.scale, 1), R = last(P.rot, 0), [dx, dy] = turn(q.x - val(P.x, 0, p.w / 2), q.y - val(P.y, 0, p.h / 2), R); q = { x: last(P.x, p.w / 2) + dx * S, y: last(P.y, p.h / 2) + dy * S, s: q.s * S, r: q.r + R }; id = P.parent; }
  return q;
}
/** 動きの終わりの姿で止める */
const settle = (v: unknown): unknown => (isKeys(v) ? v[v.length - 1]!.v : Array.isArray(v) ? v.map(settle) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, settle(x)])) : v);
const PER: Partial<Record<Loop["type"], number>> = { hop: 0.85, heart: 0.9, wiggle: 6 };
/** 前の場面の物を、続きの姿のまま次の場面へ写す */
export function carry(p: Project, i: number, n: LinkSpec): { layers: Layer[]; tag: string } | null {
  const A = p.scenes[i - 1], B = p.scenes[i]; if (!A || !B) return null; const ls = members(A, n.from), a = lead(ls); if (!a) return null;
  const tag = n.to && n.to !== "bg" ? n.to : a.tag && members(A, a.tag).length === ls.length ? a.tag : `mono_${n.from.replace(/\W/g, "")}`, pa = pose(p, A, a), at = n.at ?? {}, X = at.x ?? pa.x, Y = at.y ?? pa.y, k = at.scale ?? 1, th = at.rot === undefined ? 0 : at.rot - pa.r;
  const L0 = { x: X, y: Y, s: pa.s * k, r: pa.r + th }, idOf = (j: number) => `${B.id}_k_${tag}${j}`, lid = idOf(ls.indexOf(a)), tie = ls.length > 1 && !!(n.loop ?? a.loop);
  const layers = ls.map((l, j) => {
    const q = pose(p, A, l), [dx, dy] = turn(q.x - pa.x, q.y - pa.y, th); let r: Pose = { x: X + dx * k, y: Y + dy * k, s: q.s * k, r: q.r + th }; const o = settle(structuredClone(l)) as Layer & Record<string, unknown>, t = A.dur - (l.start ?? 0);
    for (const w of ["in", "out", "tin", "tout", "start", "end", "parent", "lag", "along", "cycle"]) delete o[w];
    if (o.type === "text" && o.count) o.count = { ...o.count, from: o.count.to };
    if (l.loop) { if (l.loop.type === "spin") r = { ...r, r: r.r + t * (l.loop.speed ?? 1) * 45 * (l.loop.amt ?? 1) }; else o.loop = { ...l.loop, phase: +(((l.loop.phase ?? 0) + t * (l.loop.speed ?? 1) * (PER[l.loop.type] ?? 1)) % 1000).toFixed(4) }; }
    if (l === a) { if (n.loop) o.loop = n.loop; } else if (tie) { const [ux, uy] = turn(r.x - L0.x, r.y - L0.y, -L0.r); r = { x: L0.x + ux / L0.s, y: L0.y + uy / L0.s, s: r.s / L0.s, r: r.r - L0.r }; o.parent = lid; if (n.loop || JSON.stringify(l.loop) === JSON.stringify(a.loop)) delete o.loop; }
    const f = (v: number) => +v.toFixed(3); o.id = idOf(j); o.tag = tag; o.x = f(r.x); o.y = f(r.y); if (Math.abs(r.s - 1) > 1e-4) o.scale = f(r.s); else delete o.scale; if (Math.abs(r.r) > 1e-3) o.rot = f(r.r); else delete o.rot; return o as Layer;
  });
  return { layers, tag };
}
/** 物が残る切り替えに合わない、画面ごと立体で動く切り替え */
const WILD = new Set(["cube", "flip", "page", "shatter", "spin", "zoom", "warp", "whip", "glitch", "stretch", "hole", "split"]);
const KINDS = ["move", "morph", "fill"];
/** 台本の書き方をそろえる。"pan" とだけ書けば、同じ名前どうしをつなぐ */
export function readLinks(x: unknown): LinkSpec[] {
  return (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]).slice(0, 8).flatMap((q: unknown): LinkSpec[] => {
    if (typeof q === "string" && q.trim()) return [{ from: q.trim(), to: q.trim() }]; if (!q || typeof q !== "object") return []; const o = q as Record<string, unknown>, from = typeof o.from === "string" ? o.from : typeof o.tag === "string" ? o.tag : ""; if (!from) return [];
    const at = o.at && typeof o.at === "object" ? Object.fromEntries(Object.entries(o.at).filter(([, v]) => typeof v === "number" && Number.isFinite(v))) : undefined, out: Record<string, unknown> = { from, ...(typeof o.to === "string" ? { to: o.to } : {}), ...(at ? { at } : {}), ...(KINDS.includes(o.kind as string) ? { kind: o.kind } : {}), ...(o.loop ? { loop: typeof o.loop === "string" ? { type: o.loop } : o.loop } : {}) }; for (const k of ["dur", "lead", "arc", "spin", "ease"]) if (o[k] !== undefined) out[k] = o[k]; return [out as unknown as LinkSpec];
  });
}
/** 台本のつなぎを作品に入れる。前の場面から順に見るので、同じ物を何場面でも続けて残せる */
export function applyLinks(p0: Project, specs: { link?: unknown; trans?: unknown }[]): { project: Project; notes: string[] } {
  const p: Project = { ...p0, scenes: p0.scenes.map((s) => ({ ...s })), audio: { ...p0.audio, sfx: [...p0.audio.sfx] } }, notes: string[] = [];
  specs.forEach((x, i) => {
    const L = readLinks(x.link), s = p.scenes[i]; if (!L.length || !s) return; if (!i) { notes.push("最初の場面には、つなぐ相手がありません"); return; } const done: Link[] = [];
    for (const n of L) {
      const { at, loop, ...r } = n, no = (t: string) => notes.push(`${i + 1}番目の場面のつなぎ：${t}（scene で番号と名前を見られます）`); if (!members(p.scenes[i - 1], n.from).length) { no(`前の場面に「${n.from}」はありません`); continue; }
      if (r.to === "bg" || r.kind === "fill") { done.push({ ...r, to: "bg", kind: "fill" } as Link); continue; }
      if (at || !r.to) { const c = carry(p, i, n); if (!c) continue; if (!s.layers.some((l) => l.tag === c.tag)) s.layers = [...s.layers, ...c.layers]; done.push({ ...r, to: c.tag } as Link); continue; }
      if (!members(s, r.to).length) { no(`この場面に「${r.to}」はありません`); continue; } if (loop) for (const l of members(s, r.to).slice(0, 1)) s.layers = s.layers.map((q) => (q === l ? ({ ...q, loop } as Layer) : q)); done.push(r as Link);
    }
    if (!done.length) return; s.link = done; const auto = x.trans === undefined || x.trans === "auto", fill = done.some((n) => linkKind(n) === "fill");
    if (auto && !fill && (!s.trans || WILD.has(s.trans.type))) s.trans = { ...(styleOf(p.style).trans.find((t) => t.type !== "cut" && !WILD.has(t.type)) ?? { type: "fade", dur: 0.4, lead: 0.5, ease: "inOut" }) }; else if (fill) delete s.trans;
    // 物が動いて残る切り替えでは、画面が替わる音ではなく、その物が動く音を鳴らす
    const S = styleOf(p.style).s, c0 = p.audio.sfx.findIndex((c) => c.id === `${s.id}_c0`), snd = fill ? S.trans[(i - 1) % S.trans.length]! : S.move; if (c0 < 0) p.audio.sfx.push({ id: `${s.id}_c0`, sc: s.id, t: 0, sound: snd, vol: 0.6 }); else if (!fill) p.audio.sfx[c0] = { ...p.audio.sfx[c0]!, sound: snd };
  });
  return { project: p, notes };
}
