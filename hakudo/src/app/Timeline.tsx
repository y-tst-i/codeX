import { useEffect, useMemo, useRef, useState } from "react";
import { sfxInfo } from "../audio/library";
import { songAt } from "../audio/arrange";
import { isKeyed } from "../engine/ease";
import { accentScene, cueTimes, layerSpan } from "../engine/render";
import type { Key, Layer, Project } from "../engine/types";
import { addCaption, addCue, copySel, duplicateScene, getPath, moveScene, paste, removeSel, reorder, setPath, setSceneDur, splitScene } from "./commands";
import { L_TRANS, nameOf, songName } from "./labels";
import { media, player } from "./player";
import { duration, edit, findLayer, onTime, P, sceneStarts, seal, time, U, ui, use, useP, useScene, useTime, useUI, type Sel } from "./store";
import { Btn, Icon, Menu, useSize, type MenuItem } from "./ui";

const RH = 26;
const COL: Record<Layer["type"], string> = { text: "#5b8fd9", shape: "#c98a3c", image: "#5aa36b", gen: "#6d7480", particles: "#a86fa0", swarm: "#b56bb0", chart: "#3f9d9d", viz: "#b8a13a", solid: "#c26459", adjust: "#8a8a8a" };
/** キーフレームのある項目を集める */
export function keyed(l: Layer): { path: string; keys: Key[] }[] {
  const out: { path: string; keys: Key[] }[] = [], o = l as unknown as Record<string, unknown>;
  const visit = (x: Record<string, unknown>, pre: string, d: number) => { for (const [k, v] of Object.entries(x)) { if (isKeyed(v) && "v" in (v as Key[])[0]!) out.push({ path: pre + k, keys: v as Key[] }); else if (d && v && typeof v === "object" && !Array.isArray(v)) visit(v as Record<string, unknown>, pre + k + ".", d - 1); } };
  visit(o, "", 2); l.fx?.forEach((f, i) => { for (const [k, v] of Object.entries(f)) if (isKeyed(v)) out.push({ path: `fx.${i}.${k}`, keys: v as Key[] }); }); return out;
}
const PL: Record<string, string> = { x: "横の位置", y: "縦の位置", scale: "大きさ", rot: "回転", opacity: "濃さ", w: "幅", h: "高さ", r: "角丸", size: "文字の大きさ", ls: "字間", rx: "縦の傾き", ry: "横の傾き", sx: "横の伸び", sy: "縦の伸び", tx: "向き（縦）", ty: "向き（横）", tz: "向き（回転）" };
export const pathLabel = (s: string): string => PL[s] ?? (s.startsWith("trim") ? "線の" + (s.endsWith("from") ? "始まり" : s.endsWith("to") ? "終わり" : "ずれ") : s.startsWith("fx.") ? "効果" + (Number(s.split(".")[1]) + 1) + "・" + s.split(".")[2] : s);

type DragT = { k: "seek" | "scene" | "sceneEnd" | "bar" | "barL" | "barR" | "key" | "cue" | "cap" | "capR" | "capL" | "voice" | "row" | "loop"; x: number; id: string; v: number; v2: number; tag: string; path?: string; i?: number; moved: boolean; to?: number };
let dn = 0;

export default function Timeline() {
  const p = useP(), sel = useUI("sel"), zoom = useUI("tlZoom"), si = useScene(), open = useUI("open"), key = useUI("key"), loop = useUI("loop"), box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), size = useSize(box), D = duration(p), st = useMemo(() => sceneStarts(p), [p]), z = zoom, W = Math.max(size.w, D * z + 160), drag = useRef<DragT | null>(null), [ghost, setGhost] = useState<{ row?: string; to?: number; dur?: [string, number] } | null>(null), [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null), [cur, setCur] = useState<string | null>(null);
  const sc = p.scenes[si], beats = useMemo(() => { void p.audio; media.setAudio(p.audio, duration(p)); return media.beats(Math.max(20, D + 1)); }, [p.audio, D]);
  const ph = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = (t: number) => { if (ph.current) ph.current.style.transform = `translateX(${t * z}px)`; if (U().playing && box.current) { const b = box.current, x = t * z; if (x > b.scrollLeft + b.clientWidth - 60 || x < b.scrollLeft) b.scrollLeft = x - 80; } }; f(time()); return onTime(f); }, [z]);
  useEffect(() => { const e = box.current!; const f = (ev: WheelEvent) => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); const b = e.getBoundingClientRect(), x = ev.clientX - b.left + e.scrollLeft, k = Math.exp(-ev.deltaY * 0.005), n = Math.max(4, Math.min(700, U().tlZoom * k)), t = x / U().tlZoom; ui({ tlZoom: n }); requestAnimationFrame(() => { e.scrollLeft = t * n - (ev.clientX - b.left); }); } else if (ev.shiftKey && ev.deltaY) { e.scrollLeft += ev.deltaY; ev.preventDefault(); } }; e.addEventListener("wheel", f, { passive: false }); return () => e.removeEventListener("wheel", f); }, []);
  // 最初に開いた時は、全体が見える拡大率にする
  const pid = p.id; useEffect(() => { if (size.w > 100 && D > 0) ui({ tlZoom: Math.max(6, (size.w - 40) / D) }); }, [pid, size.w > 100]); // eslint-disable-line

  const tAt = (e: { clientX: number }): number => { const b = box.current!.getBoundingClientRect(); return (e.clientX - b.left + box.current!.scrollLeft) / z; };
  /** 拍・場面の切れ目・再生位置に吸い付ける */
  const snap = (t: number, off = false, extra: number[] = []): number => { if (!U().snap || off) return Math.round(t * p.fps) / p.fps; const th = 8 / z; let best = t, bd = th; for (const c of [...beats, ...st, D, time(), ...extra]) { const d = Math.abs(c - t); if (d < bd) { bd = d; best = c; } } return best; };
  const start = (e: React.PointerEvent, k: DragT["k"], id: string, v: number, v2 = 0, more: Partial<DragT> = {}) => { if (e.button) return; e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { k, x: e.clientX, id, v, v2, tag: "tl" + ++dn, moved: false, ...more }; if (k === "seek") { player.pause(); player.seek(tAt(e)); } };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return; if (d.k === "seek") { player.seek(snap(tAt(e), e.altKey || !e.shiftKey && !U().snap)); return; } if (!d.moved && Math.abs(e.clientX - d.x) < 4 && d.k !== "row") return; d.moved = true; const dt = (e.clientX - d.x) / z, off = e.altKey;
    if (d.k === "loop") { const a = snap(d.v), b = snap(tAt(e)); ui({ loop: Math.abs(b - a) > 0.05 ? [Math.min(a, b), Math.max(a, b)] : null }); return; }
    if (d.k === "scene") { const x = tAt(e); let to = 0; p.scenes.forEach((s, i) => { if (x > st[i]! + s.dur / 2) to = i + (i < d.v ? 1 : 0); }); to = Math.max(0, Math.min(p.scenes.length - 1, to)); d.to = to; setGhost({ to }); return; }
    if (d.k === "sceneEnd") { const n = Math.max(0.2, snap(d.v + d.v2 + dt, off) - d.v); setGhost({ dur: [d.id, n] }); d.to = n; return; }
    if (d.k === "bar" || d.k === "barL" || d.k === "barR") {
      const f = findLayer(P(), d.id); if (!f) return; const S = f.scene ? f.scene.dur : D, at = f.at;
      edit(d.k === "bar" ? "時間を動かす" : "長さを変える", (q) => { const l = findLayer(q, d.id)!.l; if (d.k === "barL") { const n = Math.max(0, Math.min(d.v2 - 0.1, snap(at + d.v + dt, off) - at)); l.start = +n.toFixed(4); if (!l.start) delete l.start; } else if (d.k === "barR") { const n = Math.max(d.v + 0.1, Math.min(S, snap(at + d.v2 + dt, off) - at)); if (n >= S - 0.02) delete l.end; else l.end = +n.toFixed(4); } else { const len = d.v2 - d.v; let n = snap(at + d.v + dt, off) - at; const e2 = snap(at + d.v2 + dt, off) - at - len; if (Math.abs(e2 - (d.v + dt)) < Math.abs(n - (d.v + dt))) n = e2; n = Math.max(-len + 0.1, Math.min(S - 0.1, n)); l.start = +n.toFixed(4); if (!l.start) delete l.start; if (d.i || n + len < S - 0.02) l.end = +Math.min(S, n + len).toFixed(4); else delete l.end; } }, d.tag); return;
    }
    if (d.k === "key") { const f = findLayer(P(), d.id); if (!f) return; const at = f.at + (f.l.start ?? 0), n = Math.max(0, snap(at + d.v + dt, off) - at); edit("キーを動かす", (q) => { const l = findLayer(q, d.id)!.l, ks = getPath(l, d.path!) as Key[]; if (!isKeyed(ks)) return; const i = U().key?.i ?? d.i!, k0 = ks[i]!; const nk = ks.map((k, j) => (j === i ? { ...k, t: +n.toFixed(4) } : k)).sort((a, b) => a.t - b.t), ni = nk.findIndex((k) => k.t === +n.toFixed(4) && k.v === k0.v); setPath(l, d.path!, nk); queueMicrotask(() => ui({ key: { layer: d.id, path: d.path!, i: Math.max(0, ni) } })); }, d.tag); return; }
    if (d.k === "cue") { edit("効果音を動かす", (q) => { const h = accentScene(q, d.id); if (h) { const b0 = sceneStarts(q)[q.scenes.findIndex((s) => s.id === h.id)] ?? 0; h.accent!.t = +Math.max(0, Math.min(h.dur - 0.05, snap(b0 + d.v + dt, off) - b0)).toFixed(3); return; } const c = q.audio.sfx.find((x) => x.id === d.id); if (!c) return; const base = c.sc ? sceneStarts(P())[P().scenes.findIndex((s) => s.id === c.sc)] ?? 0 : 0, n = Math.max(0, snap(base + d.v + dt, off)); c.t = +(n - base).toFixed(3); }, d.tag); return; }
    if (d.k === "cap" || d.k === "capL" || d.k === "capR") { edit("字幕の時間", (q) => { const c = q.captions.find((x) => x.id === d.id); if (!c) return; if (d.k === "capL") c.t = +Math.max(0, Math.min(d.v2 - 0.15, snap(d.v + dt, off))).toFixed(3); else if (d.k === "capR") c.end = +Math.max(d.v + 0.15, snap(d.v2 + dt, off)).toFixed(3); else { const n = Math.max(0, snap(d.v + dt, off)); c.t = +n.toFixed(3); c.end = +(n + d.v2 - d.v).toFixed(3); } }, d.tag); return; }
    if (d.k === "voice") { edit("声を動かす", (q) => { const c = q.audio.voice.find((x) => x.id === d.id); if (c) c.t = +Math.max(0, snap(d.v + dt, off)).toFixed(3); }, d.tag); return; }
    if (d.k === "row") { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-row]"), id = el?.dataset.row; if (id && id !== d.id) { const f = findLayer(P(), id), me = findLayer(P(), d.id); if (f && me && f.list === me.list) { d.to = f.i; setGhost({ row: id }); } } }
  };
  const up = () => { const d = drag.current; drag.current = null; setGhost(null); if (!d) return; seal(); if (!d.moved) return; if (d.k === "scene" && d.to !== undefined) moveScene(d.v, d.to); if (d.k === "sceneEnd" && d.to) setSceneDur(p.scenes.findIndex((s) => s.id === d.id), d.to); if (d.k === "row" && d.to !== undefined) reorder(d.id, d.to); if (d.k === "cap" || d.k === "capL") edit("字幕の時間", (q) => { q.captions.sort((a, b) => a.t - b.t); }, undefined); };
  const isSel = (id: string): boolean => sel?.kind === "layer" ? sel.ids.includes(id) : !!sel && "id" in sel && sel.id === id;
  const pick = (e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }, id: string) => { const add = e.shiftKey || e.metaKey || e.ctrlKey, s = U().sel; const ids = s?.kind === "layer" ? s.ids : []; ui({ sel: { kind: "layer", ids: add ? (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]) : ids.includes(id) && ids.length > 1 ? ids : [id] }, key: null, insp: true }); };
  const rows: { l: Layer; at: number; S: number; ov: boolean }[] = [...p.overlays.slice().reverse().map((l) => ({ l, at: 0, S: D, ov: true })), ...(sc ? sc.layers.slice().reverse().map((l) => ({ l, at: st[si]!, S: sc.dur, ov: false })) : [])];
  const cues = cueTimes(p), H = (n: number, y = 0) => ({ height: n, ...(y ? { marginTop: y } : {}) });
  const ctxScene = (e: React.MouseEvent, i: number) => { e.preventDefault(); const s = p.scenes[i]!; ui({ sel: { kind: "scene", id: s.id } }); setMenu({ x: e.clientX, y: e.clientY, items: [{ label: "複製", key: "⌘D", i: "copy", on: () => duplicateScene(i) }, { label: "コピー", key: "⌘C", on: () => copySel() }, { label: "この後ろに貼り付け", key: "⌘V", on: paste }, { label: "再生位置で分ける", key: "S", i: "split", on: splitScene }, { label: "この場面だけくり返す", i: "loop", on: () => { ui({ loop: [st[i]!, st[i]! + s.dur] }); player.seek(st[i]!); void player.play(); } }, "-", { label: "消す", key: "Del", i: "trash", bad: true, on: removeSel }] }); };
  const bw = 60 / p.audio.bpm;
  return <div className="tl" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <div className="tlh" ref={head} style={{ width: size.w && innerWidth < 720 ? 104 : 176 }}>
      <div className="tr" style={H(24)}><TimeRead /></div>
      <div className="tr" style={H(46)}><Icon n="scenes" s={15} /><span>場面</span></div>
      <div className="scr" onScroll={(e) => { const q = box.current!.querySelector(".scr")!; q.scrollTop = e.currentTarget.scrollTop; }}>
        {rows.map(({ l, ov }, i) => { const ks = keyed(l), op = open.includes(l.id); return <div key={l.id}>{(i === 0 || rows[i - 1]!.ov !== ov) && <div className="grp">{ov ? "全体に重ねる物" : `「${sc?.name ?? ""}」の中身`}</div>}<div data-row={l.id} className={"tr ly" + (isSel(l.id) ? " on" : "") + (ghost?.row === l.id ? " to" : "") + (l.hidden ? " off" : "")} style={H(RH)} onPointerDown={(e) => { pick(e, l.id); if (!(e.target as HTMLElement).closest("button")) start(e, "row", l.id, 0); }} onDoubleClick={() => { if (l.type === "text") ui({ editing: l.id }); }}>
          <button type="button" className="tw" aria-label="キーを開く" style={{ visibility: ks.length ? "visible" : "hidden" }} onClick={() => ui({ open: op ? open.filter((x) => x !== l.id) : [...open, l.id] })}><Icon n={op ? "down" : "right"} s={12} /></button>
          <i style={{ background: COL[l.type] }} /><span title={nameOf(l)}>{nameOf(l)}</span>
          <button type="button" className={"eb" + (l.hidden ? " st" : "")} aria-label={l.hidden ? "見せる" : "隠す"} title={l.hidden ? "見せる" : "隠す"} onClick={() => edit(l.hidden ? "見せる" : "隠す", (q) => { const x = findLayer(q, l.id)!.l; if (x.hidden) delete x.hidden; else x.hidden = true; })}><Icon n={l.hidden ? "eyeoff" : "eye"} s={14} /></button>
          <button type="button" className={"eb" + (l.locked ? " st" : "")} aria-label={l.locked ? "固定を外す" : "固定する"} title={l.locked ? "固定を外す" : "固定する"} onClick={() => edit("固定", (q) => { const x = findLayer(q, l.id)!.l; if (x.locked) delete x.locked; else x.locked = true; })}><Icon n={l.locked ? "lock" : "unlock"} s={14} /></button>
        </div>{op && ks.map((k) => <div key={k.path} className="tr pr" style={H(20)}><span>{pathLabel(k.path)}</span></div>)}</div>; })}
        {!rows.length && <div className="grp">まだ何もありません。左から文字や図形を足せます</div>}
      </div>
      <div className="tr" style={H(26)}><Icon n="cc" s={15} /><span>字幕</span><button type="button" className="eb st" aria-label="字幕を足す" title="再生位置に字幕を足す" onClick={() => addCaption()}><Icon n="plus" s={14} /></button></div>
      <div className="tr" style={H(26)}><Icon n="vol" s={15} /><span>効果音</span><button type="button" className="eb st" aria-label="効果音を足す" title="効果音の一覧を開く" onClick={() => ui({ panel: "sound" })}><Icon n="plus" s={14} /></button></div>
      {p.audio.voice.length > 0 && <div className="tr" style={H(26)}><Icon n="mic" s={15} /><span>声</span></div>}
      <div className={"tr" + (sel?.kind === "bgm" ? " on" : "")} style={H(34)} onClick={() => ui({ sel: p.audio.bgm ? { kind: "bgm" } : null, panel: p.audio.bgm ? U().panel : "sound", insp: true })}><Icon n="sound" s={15} /><span>{p.audio.bgm ? songName(p.audio.bgm.src, p.audio.bgm.name) : "曲なし"}</span></div>
    </div>
    <div className="tlb" ref={box}>
      <div className="in" style={{ width: W }}>
        <Ruler w={size.w} W={W} z={z} beats={beats} box={box} D={D} fps={p.fps} onDown={(e) => { if (e.shiftKey) { start(e, "loop", "", tAt(e)); } else start(e, "seek", "", 0); }} loop={loop} />
        <div className="scn" style={H(46)}>
          {p.scenes.map((s, i) => { const du = ghost?.dur?.[0] === s.id ? ghost.dur[1] : s.dur, sh = ghost?.dur ? p.scenes.findIndex((x) => x.id === ghost.dur![0]) : -1, x = st[i]! + (sh >= 0 && i > sh ? ghost!.dur![1] - p.scenes[sh]!.dur : 0); return <div key={s.id} className={"sc" + (isSel(s.id) ? " on" : "") + (i === si ? " cur" : "") + (ghost?.to === i ? " to" : "")} style={{ left: x * z, width: Math.max(4, du * z - 2) }} title={`${s.name ?? ""}　${s.dur.toFixed(2)}秒（${+(s.dur / bw).toFixed(2)}拍）`}
            onPointerDown={(e) => { ui({ sel: { kind: "scene", id: s.id }, key: null, insp: true }); if (!U().playing && (time() < st[i]! || time() >= st[i]! + s.dur)) player.seek(st[i]! + Math.min(s.dur * 0.5, 1.2)); start(e, "scene", s.id, i); }} onContextMenu={(e) => ctxScene(e, i)}>
            {s.trans && s.trans.type !== "cut" && <em title={"入り方：" + L_TRANS[s.trans.type]} style={{ width: Math.max(10, (s.trans.dur ?? 0.6) * z * (1 - (s.trans.lead ?? 0))) }} />}
            <b>{s.name ?? "場面"}</b><small>{+(du / bw).toFixed(1)}拍</small>
            <u onPointerDown={(e) => start(e, "sceneEnd", s.id, st[i]!, s.dur)} /></div>; })}
        </div>
        <div className="scr" onScroll={(e) => { head.current!.querySelector(".scr")!.scrollTop = e.currentTarget.scrollTop; }}>
          {rows.map(({ l, at, S, ov }, i) => { const [a, b] = layerSpan(l, S), ks = keyed(l), op = open.includes(l.id), x = at + Math.max(0, a), w = Math.min(S, b) - Math.max(0, a), all = [...new Set(ks.flatMap((k) => k.keys.map((q) => q.t)))]; return <div key={l.id}>{(i === 0 || rows[i - 1]!.ov !== ov) && <div className="grp" />}<div className={"tk" + (isSel(l.id) ? " on" : "")} style={H(RH)} onPointerDown={(e) => { if (e.target === e.currentTarget) start(e, "seek", "", 0); }}>
            <div className={"bar" + (isSel(l.id) ? " on" : "") + (l.hidden ? " off" : "")} style={{ left: x * z, width: Math.max(3, w * z), "--c": COL[l.type] } as React.CSSProperties} onPointerDown={(e) => { pick(e, l.id); if (!l.locked) start(e, "bar", l.id, a, b, { i: l.end != null ? 1 : 0 }); }}>
              {w * z > 50 && <span>{nameOf(l)}</span>}{!op && all.map((t) => (a + t < S ? <s key={t} style={{ left: (a + t - Math.max(0, a)) * z }} /> : null))}
              {!l.locked && <><u className="l" onPointerDown={(e) => { pick(e, l.id); start(e, "barL", l.id, a, b); }} /><u onPointerDown={(e) => { pick(e, l.id); start(e, "barR", l.id, a, b); }} /></>}</div></div>
            {op && ks.map((k) => <div key={k.path} className="tk pr" style={H(20)}>{k.keys.map((q, j) => { const on = key?.layer === l.id && key.path === k.path && key.i === j; return <button type="button" key={j} className={"kf" + (on ? " on" : "")} aria-label={`${pathLabel(k.path)} ${q.v}`} title={`${q.t.toFixed(2)}秒：${+q.v.toFixed(3)}（ダブルクリックで動き方）`} style={{ left: (at + a + q.t) * z }} onPointerDown={(e) => { ui({ sel: { kind: "layer", ids: [l.id] }, key: { layer: l.id, path: k.path, i: j }, insp: true }); start(e, "key", l.id, q.t, 0, { path: k.path, i: j }); }} onDoubleClick={() => { ui({ dialog: "ease" }); }} />; })}</div>)}</div>; })}
        </div>
        <div className="tk" style={H(26)} onDoubleClick={(e) => { if (e.target === e.currentTarget) addCaption(tAt(e)); }}>{p.captions.map((c) => <div key={c.id} className={"cap" + (isSel(c.id) ? " on" : "")} style={{ left: c.t * z, width: Math.max(4, (c.end - c.t) * z - 1) }} title={c.text} onPointerDown={(e) => { ui({ sel: { kind: "caption", id: c.id }, insp: true }); start(e, "cap", c.id, c.t, c.end); }}><span>{c.text.replace(/\*/g, "")}</span><u className="l" onPointerDown={(e) => start(e, "capL", c.id, c.t, c.end)} /><u onPointerDown={(e) => start(e, "capR", c.id, c.t, c.end)} /></div>)}</div>
        <div className="tk" style={H(26)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/sfx"); if (id) { e.stopPropagation(); addCue(id, snap(tAt(e))); } }}>{cues.map((c) => { const hit = accentScene(p, c.id); if (hit && c.id.endsWith("_ah")) return null; const s = hit ? { label: "見せ場の音" } : sfxInfo(c.sound); return <button type="button" key={c.id} className={"cue" + (hit ? " hit" : "") + (isSel(c.id) ? " on" : "")} style={{ left: c.at * z }} aria-label={s?.label ?? c.sound} title={`${s?.label ?? c.sound}　${c.at.toFixed(2)}秒`} onPointerDown={(e) => { ui({ sel: { kind: "cue", id: c.id }, insp: true }); start(e, "cue", c.id, c.t); }}>{(cur === c.id || isSel(c.id)) && <span>{s?.label}</span>}<i style={{ height: 6 + 14 * Math.min(1, c.vol ?? 1) }} onPointerEnter={() => setCur(c.id)} onPointerLeave={() => setCur(null)} /></button>; })}</div>
        {p.audio.voice.length > 0 && <div className="tk" style={H(26)}>{p.audio.voice.map((v) => { const d = v.dur ?? (media.assets.get(v.src)?.meta.dur ?? 1) - (v.from ?? 0); return <div key={v.id} className={"cap vo" + (isSel(v.id) ? " on" : "")} style={{ left: v.t * z, width: d * z }} onPointerDown={(e) => { ui({ sel: { kind: "voice", id: v.id }, insp: true }); start(e, "voice", v.id, v.t); }}><span>{v.text ?? p.assets.find((a) => a.id === v.src)?.name ?? "声"}</span></div>; })}</div>}
        <Wave p={p} w={size.w} W={W} z={z} D={D} box={box} on={sel?.kind === "bgm"} />
        <div className="end" style={{ left: D * z }} />
        <div className="ph" ref={ph}><i /></div>
      </div>
    </div>
    {menu && <Menu at={menu} items={menu.items} close={() => setMenu(null)} />}
  </div>;
}
function TimeRead() { const t = useTime(12), p = useP(), bar = Math.floor(t / (240 / p.audio.bpm)) + 1, b = Math.floor((t % (240 / p.audio.bpm)) / (60 / p.audio.bpm)) + 1; return <span className="bb" title="小節と拍">{bar}小節 {b}拍目</span>; }
/** 見えている範囲だけを描く目盛り（長い動画でも重くならないように） */
function useWin(box: React.RefObject<HTMLDivElement | null>): number { const [x, set] = useState(0); useEffect(() => { const e = box.current!; let r = 0; const f = () => { cancelAnimationFrame(r); r = requestAnimationFrame(() => set(e.scrollLeft)); }; e.addEventListener("scroll", f); return () => e.removeEventListener("scroll", f); }, []); return x; } // eslint-disable-line
function Ruler({ w, W, z, beats, box, D, fps, onDown, loop }: { w: number; W: number; z: number; beats: number[]; box: React.RefObject<HTMLDivElement | null>; D: number; fps: number; onDown: (e: React.PointerEvent) => void; loop: [number, number] | null }) {
  const c = useRef<HTMLCanvasElement>(null), x0 = useWin(box); void W;
  useEffect(() => { const e = c.current!, r = devicePixelRatio || 1; e.width = Math.max(1, w * r); e.height = 24 * r; const g = e.getContext("2d")!; g.scale(r, r); g.clearRect(0, 0, w, 24); const step = [1 / fps, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * z > 54) ?? 300; g.font = "11px system-ui,sans-serif"; g.textBaseline = "top"; const bs = beats.length > 1 ? (beats[1]! - beats[0]!) * z : 0; if (bs > 5) beats.forEach((b, i) => { const x = b * z - x0; if (x < -2 || x > w || b > D + 0.01) return; g.fillStyle = i % 4 ? "#ffffff30" : "#ffffff80"; g.fillRect(Math.round(x), i % 4 ? 19 : 15, 1, 9); }); for (let t = Math.floor(x0 / z / step) * step; t * z - x0 < w; t += step) { const x = t * z - x0; g.fillStyle = "#ffffff"; g.globalAlpha = 0.62; const m = Math.floor(t / 60 + 1e-6), s = +(t - m * 60).toFixed(2); g.fillText(`${m}:${String(Math.floor(s)).padStart(2, "0")}${step < 1 ? "." + String(Math.round((s % 1) * 100)).padStart(2, "0") : ""}`, x + 3, 2); g.globalAlpha = 1; } }, [w, z, beats, x0, D, fps]);
  return <div className="rul" onPointerDown={onDown} title="クリックで移動。Shift を押しながら引くと、くり返す範囲になります"><canvas ref={c} style={{ width: w, height: 24, left: x0 }} />{loop && <div className="lp" style={{ left: loop[0] * z, width: (loop[1] - loop[0]) * z }} />}</div>;
}
function Wave({ p, w, W, z, D, box, on }: { p: Project; w: number; W: number; z: number; D: number; box: React.RefObject<HTMLDivElement | null>; on: boolean }) {
  const c = useRef<HTMLCanvasElement>(null), x0 = useWin(box), src = p.audio.bgm?.src, busy = use((s) => s.ui.busy), saved = use((s) => s.ui.saved); void W;
  const pk = useMemo(() => { const a = src ? media.assets.get(src)?.pcm : null; if (!a) return null; const x = a.ch[0]!, n = Math.ceil((x.length / a.sr) * 100), o = new Float32Array(n), s = a.sr / 100; for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.floor(i * s); k < (i + 1) * s; k += 4) m = Math.max(m, Math.abs(x[k] ?? 0)); o[i] = m; } let mx = 0.01; for (const v of o) mx = Math.max(mx, v); return { o, mx, d: x.length / a.sr }; }, [src, busy, saved, media.assets.get(src ?? "")?.pcm]); // eslint-disable-line
  useEffect(() => { const e = c.current!, r = devicePixelRatio || 1; e.width = Math.max(1, w * r); e.height = 34 * r; const g = e.getContext("2d")!; g.scale(r, r); g.clearRect(0, 0, w, 34); if (!pk) return; const off = p.audio.bgm?.offset ?? 0, ps = media.parts(); g.fillStyle = on ? "#e9e9e6" : "#9a9a96"; for (let x = 0; x < w; x += 2) { const t = (x + x0) / z; if (t > D) break; const s = ps ? songAt(ps, t) : t + off; if (s < 0) continue; const a = Math.floor(s * 100), b = Math.max(a + 1, Math.floor((s + 2 / z) * 100)); let m = 0; for (let i = a; i < b; i += Math.max(1, Math.floor((b - a) / 12))) m = Math.max(m, pk.o[i] ?? 0); const h = Math.max(1, (m / pk.mx) * 30); g.fillRect(x, 17 - h / 2, 1.3, h); } }, [pk, w, z, x0, D, on, p.audio]);
  return <div className="tk wv" style={{ height: 34 }} onPointerDown={() => ui({ sel: p.audio.bgm ? { kind: "bgm" } : null, insp: true })}><canvas ref={c} style={{ width: w, height: 34, left: x0 }} />{!src && <span className="no">左の「音」から曲を選ぶと、拍に合わせて動かせます</span>}</div>;
}
export { Btn }; export type { Sel };
