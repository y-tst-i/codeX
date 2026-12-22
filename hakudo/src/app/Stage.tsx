import { useEffect, useReducer, useRef, useState } from "react";
import { family, nearWeight, stack } from "../engine/fonts";
import { isKeyed, val } from "../engine/ease";
import { layerQuad, layerSpan } from "../engine/render";
import type { Key, Layer, Num as KNum, Project } from "../engine/types";
import { addLayer, copySel, duplicateSel, eachSel, nudgeOrder, paste, removeSel, rides, setText, writeNum } from "./commands";
import { importAsset } from "./persist";
import { media, player } from "./player";
import { duration, edit, findLayer, P, sceneAt, sceneStarts, seal, selLayers, time, toast, U, ui, use, useP, useUI } from "./store";
import { solidOf, Menu, useSize, type MenuItem } from "./ui";

type Pt = [number, number];
const inside = (q: Pt[], x: number, y: number): boolean => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [a, b] = q[i]!, [e, f] = q[j]!; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) c = !c; } return c; };
export const bbox = (q: Pt[]): { x0: number; x1: number; y0: number; y1: number } => ({ x0: Math.min(...q.map((p) => p[0])), x1: Math.max(...q.map((p) => p[0])), y0: Math.min(...q.map((p) => p[1])), y1: Math.max(...q.map((p) => p[1])) });
/** いまの時刻でのレイヤーの四隅。出ていない時は null */
export function quadOf(id: string, l0?: Layer): Pt[] | null {
  const p = P(), f = findLayer(p, id); if (!f) return null; const t = time(), tl = t - f.at, l = l0 ?? f.l, [a, b] = layerSpan(l, f.scene ? f.scene.dur : duration(p));
  if (f.scene && (tl < -1e-6 || tl > f.scene.dur + 1e-6)) return null; if (tl < a - 1e-6 || tl > b + 1e-6) return null;
  try { return layerQuad(p, l0 ? f.list.map((x) => (x.id === id ? l0 : x)) : f.list, f.scene, l, tl, t, media.env).pts; } catch { return null; }
}
const bg = (l: Layer): boolean => l.type === "adjust" || l.type === "particles" || (l.type === "gen" && l.w === undefined);
const hits = (x: number, y: number, all = false): string[] => { const p = P(), t = time(), sc = p.scenes[sceneAt(p, t)], ls = [...p.overlays.slice().reverse(), ...(sc?.layers.slice().reverse() ?? [])]; return ls.filter((l) => !l.hidden && !l.locked && (all || !bg(l))).filter((l) => { const q = quadOf(l.id); if (!q) return false; const b = bbox(q); if (!all && b.x1 - b.x0 > p.w * 0.98 && b.y1 - b.y0 > p.h * 0.98) return false; const m = Math.min(p.w, p.h) * 0.006; return inside(q, x, y) || (Math.min(b.x1 - b.x0, b.y1 - b.y0) < m * 4 && x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m); }).map((l) => l.id); };
const shifted = (v: KNum | undefined, d: number, def: number): KNum => (v === undefined ? def + d : typeof v === "number" ? v + d : v.map((k) => ({ ...k, v: k.v + d })));
/** x・y を動かした時に、画面でどれだけ動くか（傾き・親・カメラのぶんを戻すため） */
function inverse(l: Layer): (dx: number, dy: number) => Pt {
  const p = P(), q = quadOf(l.id, l); if (!q) return (a, b) => [a, b]; const c = (z: Pt[]): Pt => [(z[0]![0] + z[2]![0]) / 2, (z[0]![1] + z[2]![1]) / 2], o = c(q), a = c(quadOf(l.id, { ...l, x: shifted(l.x, 10, p.w / 2) } as Layer) ?? q), b = c(quadOf(l.id, { ...l, y: shifted(l.y, 10, p.h / 2) } as Layer) ?? q);
  const m = [(a[0] - o[0]) / 10, (b[0] - o[0]) / 10, (a[1] - o[1]) / 10, (b[1] - o[1]) / 10] as const, d = m[0] * m[3] - m[1] * m[2]; if (Math.abs(d) < 1e-6) return (x, y) => [x, y]; return (x, y) => [(m[3] * x - m[1] * y) / d, (m[0] * y - m[2] * x) / d];
}
const local = (l: Layer): number => { const f = findLayer(P(), l.id); return f ? time() - f.at - (l.start ?? 0) : 0; };
let dragN = 0;
interface Drag { kind: "move" | "size" | "side" | "rot" | "box" | "pan"; x: number; y: number; orig: Map<string, Layer>; inv: Map<string, (x: number, y: number) => Pt>; q0?: Pt[]; h?: number; moved: boolean; tag: string; under: string[]; box0?: ReturnType<typeof bbox>; cand?: { x: number[]; y: number[] }; add: boolean; sx: number; sy: number }

export default function Stage() {
  const p = useP(), sel = useUI("sel"), editing = useUI("editing"), playing = useUI("playing"), safe = useUI("safe"), grid = useUI("grid"), zoom = useUI("zoom"), wrap = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), size = useSize(wrap), [, tick] = useReducer((x: number) => x + 1, 0), drag = useRef<Drag | null>(null), [lines, setLines] = useState<{ x?: number; y?: number }>({}), [mq, setMq] = useState<[number, number, number, number] | null>(null), [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [over, setOver] = useState(false);
  const pad = size.w < 520 ? 12 : 28, fit = Math.max(0.02, Math.min((size.w - pad * 2) / p.w, (size.h - pad * 2) / p.h)), z = zoom || fit, W = p.w * z, H = p.h * z;
  useEffect(() => { player.attach(cv.current!); const f = () => tick(); player.onDraw.add(f); return () => { player.onDraw.delete(f); player.detach(); }; }, []);
  useEffect(() => { player.setBox(W * Math.min(2, devicePixelRatio || 1)); }, [W]);
  useEffect(() => { const e = wrap.current!, f = (ev: WheelEvent) => { if (!(ev.ctrlKey || ev.metaKey)) return; ev.preventDefault(); const cur = U().zoom || fit; ui({ zoom: Math.max(0.05, Math.min(4, cur * Math.exp(-ev.deltaY * 0.004))) }); }; e.addEventListener("wheel", f, { passive: false }); return () => e.removeEventListener("wheel", f); }, [fit]);
  const pt = (e: { clientX: number; clientY: number }): Pt => { const b = cv.current!.getBoundingClientRect(); return [(e.clientX - b.left) / z, (e.clientY - b.top) / z]; };
  const ids = sel?.kind === "layer" ? sel.ids : [], quads = playing ? [] : ids.map((id) => ({ id, q: quadOf(id) })).filter((x): x is { id: string; q: Pt[] } => !!x.q), one = quads.length === 1 && ids.length === 1 ? quads[0]! : null, oneL = one ? findLayer(p, one.id)?.l : null;

  const begin = (e: React.PointerEvent, kind: Drag["kind"], h?: number) => {
    if (e.button === 1) kind = "pan"; else if (e.button) return; if (editing) { return; }
    e.stopPropagation(); wrap.current!.setPointerCapture(e.pointerId); if (U().playing) player.pause();
    const [x, y] = pt(e), under = hits(x, y), add = e.shiftKey || e.ctrlKey || e.metaKey; let pick = selLayers();
    if (kind === "move") { const onSel = under.some((id) => pick.includes(id)); if (!onSel || add) { const id = under[0]; if (id) { pick = add ? (pick.includes(id) ? pick.filter((q) => q !== id) : [...pick, id]) : [id]; ui({ sel: pick.length ? { kind: "layer", ids: pick } : null, key: null, insp: true }); } else kind = "box"; } }
    const orig = new Map<string, Layer>(), inv = new Map<string, (x: number, y: number) => Pt>(); if (kind !== "box" && kind !== "pan") for (const id of pick) { const l = findLayer(P(), id)?.l; if (l && !l.locked) { orig.set(id, structuredClone(l)); inv.set(id, inverse(l)); } }
    const qs = [...orig.keys()].map((id) => quadOf(id)).filter((q): q is Pt[] => !!q), all = qs.flat(), M = Math.min(p.w, p.h) * 0.075, cand = { x: [0, p.w / 2, p.w, M, p.w - M], y: [0, p.h / 2, p.h, M, p.h - M] };
    if (kind === "move") { const sc = p.scenes[sceneAt(p, time())]; for (const l of [...(sc?.layers ?? []), ...p.overlays]) if (!orig.has(l.id) && !bg(l) && !l.hidden) { const q = quadOf(l.id); if (!q) continue; const b = bbox(q); if (b.x1 - b.x0 > p.w * 0.95) continue; cand.x.push(b.x0, (b.x0 + b.x1) / 2, b.x1); cand.y.push(b.y0, (b.y0 + b.y1) / 2, b.y1); } }
    drag.current = { kind, x, y, orig, inv, q0: qs[0], h, moved: false, tag: "drag" + ++dragN, under, box0: all.length ? bbox(all) : undefined, cand, add, sx: e.clientX, sy: e.clientY };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return; const [x, y] = pt(e); if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return; d.moved = true; let dx = x - d.x, dy = y - d.y;
    if (d.kind === "pan") { wrap.current!.scrollBy(d.sx - e.clientX, d.sy - e.clientY); d.sx = e.clientX; d.sy = e.clientY; return; }
    if (d.kind === "box") { setMq([Math.min(x, d.x), Math.min(y, d.y), Math.abs(dx), Math.abs(dy)]); return; }
    if (d.kind === "move") {
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const g: { x?: number; y?: number } = {};
      if (U().snap && !e.altKey && d.box0 && d.cand) { const th = 7 / z, b = d.box0; let bx = th, by = th, ax = 0, ay = 0; for (const c of d.cand.x) for (const q of [b.x0, (b.x0 + b.x1) / 2, b.x1]) { const k = c - (q + dx); if (Math.abs(k) < bx) { bx = Math.abs(k); ax = k; g.x = c; } } for (const c of d.cand.y) for (const q of [b.y0, (b.y0 + b.y1) / 2, b.y1]) { const k = c - (q + dy); if (Math.abs(k) < by) { by = Math.abs(k); ay = k; g.y = c; } } dx += ax; dy += ay; }
      setLines(g);
      edit("動かす", (D) => { for (const [id, o] of d.orig) { if (rides(D, o, d.orig)) continue; const l = findLayer(D, id)!.l, t = local(o), [ix, iy] = d.inv.get(id)!(dx, dy); Object.assign(l, { x: structuredClone(o.x), y: structuredClone(o.y) }); writeNum(l, "x", Math.round((val(o.x, t, D.w / 2) + ix) * 10) / 10, t); writeNum(l, "y", Math.round((val(o.y, t, D.h / 2) + iy) * 10) / 10, t); } }, d.tag); return;
    }
    const [id, o] = [...d.orig][0] ?? []; if (!id || !o || !d.q0) return; const q = d.q0, c: Pt = [(q[0]![0] + q[2]![0]) / 2, (q[0]![1] + q[2]![1]) / 2], t = local(o);
    if (d.kind === "rot") { let a = val(o.rot, t, 0) + ((Math.atan2(y - c[1], x - c[0]) - Math.atan2(d.y - c[1], d.x - c[0])) * 180) / Math.PI; a = ((a + 540) % 360) - 180; if (e.shiftKey) a = Math.round(a / 15) * 15; else if (U().snap && Math.abs(a / 90 - Math.round(a / 90)) < 0.02) a = Math.round(a / 90) * 90; edit("回す", (D) => { const l = findLayer(D, id)!.l; if (o.rot === undefined) delete l.rot; else l.rot = structuredClone(o.rot); writeNum(l, "rot", Math.round(a * 10) / 10, t); }, d.tag); return; }
    // 大きさ：つかんだ角の反対側を動かさない（Alt で中心から）
    const h = d.h!, anchor: Pt = e.altKey ? c : d.kind === "size" ? q[(h + 2) % 4]! : [(q[(h + 2) % 4]![0] + q[(h + 3) % 4]![0]) / 2, (q[(h + 2) % 4]![1] + q[(h + 3) % 4]![1]) / 2], from: Pt = d.kind === "size" ? q[h]! : [(q[h]![0] + q[(h + 1) % 4]![0]) / 2, (q[h]![1] + q[(h + 1) % 4]![1]) / 2];
    const vx = from[0] - anchor[0], vy = from[1] - anchor[1], n2 = vx * vx + vy * vy || 1, f = Math.max(0.03, ((x - anchor[0]) * vx + (y - anchor[1]) * vy) / n2);
    edit("大きさを変える", (D) => {
      const F = findLayer(D, id)!, l = structuredClone(o) as Layer & Record<string, unknown>, keyed = ["w", "h", "size"].some((k) => isKeyed((o as unknown as Record<string, unknown>)[k]));
      const mul = (k: string, by = f) => { const v = (o as unknown as Record<string, unknown>)[k]; if (typeof v === "number") (l as Record<string, unknown>)[k] = Math.max(1, Math.round(v * by * 10) / 10); };
      if (d.kind === "side") { const hor = h % 2 === 1; if (o.type === "text") { const w0 = Math.hypot(q[1]![0] - q[0]![0], q[1]![1] - q[0]![1]); (l as { width?: number }).width = Math.max(20, Math.round((o.width || w0) * f)); } else mul(hor ? "w" : "h"); }
      else if (keyed || o.type === "adjust" || o.type === "particles" || (o.type === "solid" && o.w === undefined)) { l.scale = structuredClone(o.scale); if (l.scale === undefined) delete l.scale; writeNum(l, "scale", Math.max(0.02, Math.round(val(o.scale, t, 1) * f * 1000) / 1000), t); }
      else if (o.type === "text") { mul("size"); if (o.size === undefined) l.size = Math.round(80 * f); if (o.width) mul("width"); if (o.height) mul("height"); if (o.stroke && typeof o.stroke.w === "number") (l as { stroke: unknown }).stroke = { ...o.stroke, w: +(o.stroke.w * f).toFixed(1) }; if (o.extrude && typeof o.extrude.depth === "number") (l as { extrude: unknown }).extrude = { ...o.extrude, depth: +(o.extrude.depth * f).toFixed(1) }; }
      else { const dw = o.type === "gen" ? D.w : 200, dh = o.type === "gen" ? D.h : 200, ob = o as { w?: KNum; h?: KNum }; (l as { w?: KNum }).w = Math.max(1, Math.round((typeof ob.w === "number" ? ob.w : dw) * f)); (l as { h?: KNum }).h = Math.max(1, Math.round((typeof ob.h === "number" ? ob.h : dh) * f)); if ("r" in o) mul("r"); }
      F.list[F.i] = l as Layer;
      // 留めておく点がずれた分を戻す
      const nq = quadOf2(D, id, l as Layer); if (nq) { const na: Pt = e.altKey ? [(nq[0]![0] + nq[2]![0]) / 2, (nq[0]![1] + nq[2]![1]) / 2] : d.kind === "size" ? nq[(h + 2) % 4]! : [(nq[(h + 2) % 4]![0] + nq[(h + 3) % 4]![0]) / 2, (nq[(h + 2) % 4]![1] + nq[(h + 3) % 4]![1]) / 2], [ix, iy] = d.inv.get(id)!(anchor[0] - na[0], anchor[1] - na[1]); if (Math.abs(ix) + Math.abs(iy) > 0.05) { l.x = shifted(o.x, ix, D.w / 2); l.y = shifted(o.y, iy, D.h / 2); const r = (v: KNum) => (typeof v === "number" ? Math.round(v * 10) / 10 : v); l.x = r(l.x); l.y = r(l.y); } }
    }, d.tag);
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; setLines({}); if (!d) return; seal();
    if (d.kind === "box") { if (d.moved && mq) { const [a, b, w, h] = mq, sc = p.scenes[sceneAt(p, time())], got = [...(sc?.layers ?? []), ...p.overlays].filter((l) => !bg(l) && !l.hidden && !l.locked).filter((l) => { const q = quadOf(l.id); if (!q) return false; const k = bbox(q); return k.x1 > a && k.x0 < a + w && k.y1 > b && k.y0 < b + h && !(k.x1 - k.x0 > p.w * 0.98 && k.y1 - k.y0 > p.h * 0.98); }).map((l) => l.id); ui({ sel: got.length ? { kind: "layer", ids: got } : null }); } else { const sc = p.scenes[sceneAt(p, time())]; ui({ sel: sc ? { kind: "scene", id: sc.id } : null, key: null }); } setMq(null); return; }
    // 動かさずに選択済みの物を押したら、その下に隠れている物へ順に移る
    if (d.kind === "move" && !d.moved && !d.add) { const cur = selLayers(); if (cur.length > 1) { if (d.under[0]) ui({ sel: { kind: "layer", ids: [d.under[0]] } }); } else if (e.altKey) { const i = d.under.indexOf(cur[0]!); const n = d.under[(i + 1) % d.under.length]; if (n) ui({ sel: { kind: "layer", ids: [n] } }); } }
  };
  const drop = async (e: React.DragEvent) => { e.preventDefault(); setOver(false); const fs = [...e.dataTransfer.files], [x, y] = pt(e); for (const f of fs) { try { const m = await importAsset(f); edit("素材を足す", (d) => { d.assets.push(m); }); if (m.kind === "image" || m.kind === "video") addLayer(imageLayer(P(), m.id, m.w ?? 1000, m.h ?? 1000, x, y)); else toast(`「${m.name}」を素材に入れました`); } catch (er) { toast((er as Error).message, "bad"); } } };
  const L = editing ? findLayer(p, editing)?.l : null, eq = L ? quadOf(L.id) : null, hs = 10 / z, items: MenuItem[] = [{ label: "コピー", key: "⌘C", on: () => copySel(), i: "copy", off: !ids.length }, { label: "貼り付け", key: "⌘V", on: paste }, { label: "複製", key: "⌘D", on: duplicateSel, off: !ids.length }, "-", { label: "一番手前へ", key: "⇧]", on: () => nudgeOrder("top"), i: "up", off: !ids.length }, { label: "一番奥へ", key: "⇧[", on: () => nudgeOrder("bottom"), i: "dn", off: !ids.length }, { label: "動かないようにする", on: () => eachSel("固定", (l) => { l.locked = true; }), i: "lock", off: !ids.length }, "-", { label: "消す", key: "Del", on: removeSel, i: "trash", bad: true, off: !ids.length }];
  const cx = (q: Pt[]): Pt => [(q[0]![0] + q[1]![0]) / 2, (q[0]![1] + q[1]![1]) / 2], port = p.h > p.w;
  return <div className={"stage" + (over ? " over" : "")} ref={wrap} onPointerDown={(e) => begin(e, "move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => void drop(e)}
    onDoubleClick={(e) => { const [x, y] = pt(e), id = hits(x, y).find((q) => { const l = findLayer(P(), q)?.l; return l?.type === "text"; }); if (id) ui({ editing: id, sel: { kind: "layer", ids: [id] } }); }}
    onContextMenu={(e) => { e.preventDefault(); const [x, y] = pt(e), id = hits(x, y)[0] ?? hits(x, y, true)[0]; if (id && !selLayers().includes(id)) ui({ sel: { kind: "layer", ids: [id] } }); setMenu({ x: e.clientX, y: e.clientY }); }}>
    <div className="paper" style={{ width: W, height: H, margin: "auto" }}>
      <canvas ref={cv} style={{ width: W, height: H }} />
      <svg className="ov" viewBox={`0 0 ${p.w} ${p.h}`} width={W} height={H}>
        {grid && <g className="gl">{[1 / 3, 2 / 3].map((k) => <g key={k}><line x1={p.w * k} x2={p.w * k} y1={0} y2={p.h} /><line y1={p.h * k} y2={p.h * k} x1={0} x2={p.w} /></g>)}<line x1={p.w / 2} x2={p.w / 2} y1={0} y2={p.h} className="mid" /><line y1={p.h / 2} y2={p.h / 2} x1={0} x2={p.w} className="mid" /></g>}
        {safe && (port && p.h / p.w > 1.5 ? <g className="sa"><path d={`M0 0H${p.w}V${p.h}H0ZM${p.w * 0.06} ${p.h * 0.1}V${p.h * 0.8}H${p.w * 0.85}V${p.h * 0.1}Z`} fillRule="evenodd" /></g> : <g className="sa"><rect x={p.w * 0.035} y={p.h * 0.035} width={p.w * 0.93} height={p.h * 0.93} /><rect x={p.w * 0.05} y={p.h * 0.05} width={p.w * 0.9} height={p.h * 0.9} /></g>)}
        {lines.x !== undefined && <line className="sn" x1={lines.x} x2={lines.x} y1={-2000} y2={p.h + 2000} />}{lines.y !== undefined && <line className="sn" y1={lines.y} y2={lines.y} x1={-2000} x2={p.w + 2000} />}
        {!editing && quads.map(({ id, q }) => <polygon key={id} className="sel" points={q.map((c) => c.join()).join(" ")} />)}
        {!editing && one && oneL && !oneL.locked && (() => { const q = one.q, b = bbox(q), small = (b.x1 - b.x0) * z < 34 || (b.y1 - b.y0) * z < 22, top = cx(q), c: Pt = [(q[0]![0] + q[2]![0]) / 2, (q[0]![1] + q[2]![1]) / 2], dx = top[0] - c[0], dy = top[1] - c[1], n = Math.hypot(dx, dy) || 1, r: Pt = [top[0] + (dx / n) * (26 / z), top[1] + (dy / n) * (26 / z)], sides = oneL.type === "text" ? (oneL.vertical ? [] : [1, 3]) : ["adjust", "particles", "solid"].includes(oneL.type) ? [] : [0, 1, 2, 3]; return <g className="hd">
          <line x1={top[0]} y1={top[1]} x2={r[0]} y2={r[1]} /><circle cx={r[0]} cy={r[1]} r={hs * 0.55} onPointerDown={(e) => begin(e, "rot")} className="rot" />
          {!small && sides.map((s) => { const a = q[s]!, d = q[(s + 1) % 4]!; return <circle key={s} cx={(a[0] + d[0]) / 2} cy={(a[1] + d[1]) / 2} r={hs * 0.42} onPointerDown={(e) => begin(e, "side", s)} className={s % 2 ? "ew" : "ns"} />; })}
          {q.map((c2, i) => <rect key={i} x={c2[0] - hs / 2} y={c2[1] - hs / 2} width={hs} height={hs} onPointerDown={(e) => begin(e, "size", i)} className={i % 2 ? "ne" : "nw"} />)}</g>; })()}
        {mq && <rect className="mq" x={mq[0]} y={mq[1]} width={mq[2]} height={mq[3]} />}
      </svg>
      {L?.type === "text" && eq && <InlineText key={L.id} l={L} q={eq} z={z} p={p} />}
    </div>
    {menu && <Menu at={menu} close={() => setMenu(null)} items={items} />}
    {over && <div className="dropmsg">ここに放すと、画面に置きます</div>}
  </div>;
}
/** edit の途中（まだ確定していない作品）で四隅を求める */
function quadOf2(p: Project, id: string, l: Layer): Pt[] | null { const f = findLayer(p, id); if (!f) return null; try { return layerQuad(p, f.list, f.scene, l, time() - f.at, time(), media.env).pts; } catch { return null; } }
export function imageLayer(p: Project, src: string, w: number, h: number, x = p.w / 2, y = p.h / 2): Omit<Extract<Layer, { type: "image" }>, "id"> { const k = Math.min((p.w * 0.7) / w, (p.h * 0.7) / h); return { type: "image", src, x: Math.round(x), y: Math.round(y), w: Math.round(w * k), h: Math.round(h * k), in: { type: "scale", dur: 0.6 } }; }

function InlineText({ l, q, z, p }: { l: Extract<Layer, { type: "text" }>; q: Pt[]; z: number; p: Project }) {
  const r = useRef<HTMLTextAreaElement>(null), [v, set] = useState(l.text), b = bbox(q), t = time() - (findLayer(p, l.id)?.at ?? 0) - (l.start ?? 0), fam = family(l.font, p.fonts), col = typeof l.color === "string" ? solidOf(l.color, p.palette) : solidOf("$fg", p.palette);
  const done = () => { ui({ editing: null }); setText(l.id, v); };
  useEffect(() => { r.current?.focus(); r.current?.select(); }, []);
  const size = val(l.size, t, 80) * val(l.scale, t, 1) * z, wd = Math.max(120, (b.x1 - b.x0) * z + size);
  return <textarea ref={r} className="inline" value={v} aria-label="文字を直す" onChange={(e) => set(e.target.value)} onBlur={done} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); done(); } }}
    style={{ left: l.align === "center" ? ((b.x0 + b.x1) / 2) * z - wd / 2 : l.align === "right" ? b.x1 * z - wd + size * 0.1 : b.x0 * z, top: b.y0 * z, width: l.vertical ? Math.max(60, (b.x1 - b.x0) * z + size) : wd, height: (b.y1 - b.y0) * z + size * 1.3, fontFamily: stack(fam), fontWeight: nearWeight(fam, (isKeyed(l.weight) ? val(l.weight, t, 700) : l.weight as number | undefined) ?? (l.font === "$head" ? p.fonts.headWeight ?? 900 : p.fonts.bodyWeight ?? 500)), fontSize: Math.max(12, size), lineHeight: l.lh ?? 1.3, color: col, textAlign: l.align ?? "left", letterSpacing: `${val(l.ls, t, 0)}em`, writingMode: l.vertical ? "vertical-rl" : undefined }} />;
}
export const useSceneStart = (): number => use((s) => sceneStarts(s.p)[sceneAt(s.p, time())] ?? 0);
export type { Key };
