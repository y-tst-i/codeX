import { useEffect, useRef, useState } from "react";
import { ease, EASE_NAMES } from "../engine/ease";
import type { Ease, EaseName, Key } from "../engine/types";
import { getPath, setPath } from "./commands";
import { L_EASE } from "./labels";
import { edit, findLayer, P, seal, useUI } from "./store";
import { opts, Pick } from "./ui";

/** 名前つきの動きに一番近い、つかんで直せる曲線 */
const BZ: Partial<Record<EaseName, [number, number, number, number]>> = { linear: [0, 0, 1, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], inOut: [0.42, 0, 0.58, 1], inCubic: [0.55, 0.06, 0.68, 0.19], outCubic: [0.22, 0.61, 0.36, 1], inOutCubic: [0.65, 0.05, 0.36, 1], inQuint: [0.76, 0.05, 0.86, 0.06], outQuint: [0.23, 1, 0.32, 1], inOutQuint: [0.86, 0, 0.07, 1], inExpo: [0.95, 0.05, 0.8, 0.04], outExpo: [0.19, 1, 0.22, 1], inOutExpo: [1, 0, 0, 1], inBack: [0.6, -0.28, 0.74, 0.05], outBack: [0.18, 0.89, 0.32, 1.28], inOutBack: [0.68, -0.55, 0.27, 1.55] };
const PRE: [string, Ease][] = [["一定", "linear"], ["やわらか", "inOut"], ["すっと止まる", "outExpo"], ["力強く", [0.7, 0, 0.1, 1]], ["行きすぎ", "outBack"], ["ばね", "spring"], ["カチッ", "snap"], ["止め", "hold"]];
export function EaseMini({ e, w = 34, h = 22 }: { e: Ease | undefined; w?: number; h?: number }) { const d = Array.from({ length: 25 }, (_, i) => `${i ? "L" : "M"}${(2 + ((w - 4) * i) / 24).toFixed(1)} ${(h - 4 - (h - 8) * ease(e, i / 24)).toFixed(1)}`).join(""); return <svg width={w} height={h} className="em"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>; }

/** 動き方の曲線。点をつかんで形を変えられる */
export function EaseGraph({ e, on, end, H = 190 }: { e: Ease | undefined; on: (e: Ease) => void; end?: () => void; H?: number }) {
  const r = useRef<SVGSVGElement>(null), [g, setG] = useState<0 | 1 | null>(null), [ph, setPh] = useState(0), W = 250, x = (v: number) => 24 + v * (W - 48), y = (v: number) => H - 42 - v * (H - 84), b = Array.isArray(e) ? e : BZ[e ?? "inOut"];
  useEffect(() => { let a = 0; const t0 = performance.now(), f = () => { const u = ((performance.now() - t0) / 1000) % 1.9; setPh(Math.min(1, u / 1.1)); a = requestAnimationFrame(f); }; if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setPh(1); return; } a = requestAnimationFrame(f); return () => cancelAnimationFrame(a); }, []);
  const mv = (ev: React.PointerEvent) => { if (g === null || !b) return; const q = r.current!.getBoundingClientRect(), u = Math.max(0, Math.min(1, ((ev.clientX - q.left) * (W / q.width) - 24) / (W - 48))), v = Math.max(-0.6, Math.min(1.6, (H - 42 - (ev.clientY - q.top) * (H / q.height)) / (H - 84))), n = [...b] as [number, number, number, number]; n[g * 2] = +u.toFixed(3); n[g * 2 + 1] = +v.toFixed(3); on(n); };
  const d = Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${x(i / 60).toFixed(1)} ${y(ease(e, i / 60)).toFixed(1)}`).join("");
  return <div className="eg"><svg ref={r} viewBox={`0 0 ${W} ${H}`} onPointerMove={mv} onPointerUp={() => { if (g !== null) { setG(null); end?.(); } }} role="img" aria-label="動き方の曲線">
    <path className="ax" d={`M${x(0)} ${y(1)}H${x(1)}V${y(0)}H${x(0)}ZM${x(0.25)} ${y(0)}V${y(1)}M${x(0.5)} ${y(0)}V${y(1)}M${x(0.75)} ${y(0)}V${y(1)}M${x(0)} ${y(0.5)}H${x(1)}`} />
    {b && <><path className="hl" d={`M${x(0)} ${y(0)}L${x(b[0])} ${y(b[1])}M${x(1)} ${y(1)}L${x(b[2])} ${y(b[3])}`} /></>}<path className="cv" d={d} /><circle className="dot" cx={x(ph)} cy={y(ease(e, ph))} r="4" />
    {b && ([0, 1] as const).map((i) => <circle key={i} className="h" cx={x(b[i * 2]!)} cy={y(b[i * 2 + 1]!)} r="7" onPointerDown={(ev) => { setG(i); r.current!.setPointerCapture(ev.pointerId); }} />)}</svg>
    <div className="tr2"><i style={{ left: `${Math.max(-6, Math.min(106, ease(e, ph) * 100))}%` }} /></div></div>;
}
export function EasePick({ e, on, end, label }: { e: Ease | undefined; on: (e: Ease) => void; end?: () => void; label?: string }) {
  const [o, set] = useState(false), v = Array.isArray(e) ? "custom" : e ?? "outExpo";
  return <div className="ep"><Pick label={label} v={v} on={(k) => { if (k !== "custom") { on(k as EaseName); end?.(); } }} o={[...(Array.isArray(e) ? [["custom", "自分で作った曲線"] as [string, string]] : []), ...opts(L_EASE).filter(([k]) => EASE_NAMES.includes(k))]} /><button type="button" className={"btn ic" + (o ? " on" : "")} aria-label="曲線を開く" title="曲線を見て直す" onClick={() => set(!o)}><EaseMini e={e ?? "outExpo"} /></button>{o && <div className="epb"><EaseGraph e={e ?? "outExpo"} on={on} end={end} /></div>}</div>;
}
/** 選んでいるキーフレームの値・時刻・動き方 */
export function KeyEase() {
  const k = useUI("key"), f = k ? findLayer(P(), k.layer) : null; if (!k || !f) return null; const ks = getPath(f.l, k.path) as Key[]; if (!Array.isArray(ks) || !ks[k.i]) return null; const q = ks[k.i]!, last = k.i === ks.length - 1;
  const set = (m: (x: Key) => void, tag = "ease") => edit("動き方", (p) => { const l = findLayer(p, k.layer)!.l, a = getPath(l, k.path) as Key[]; setPath(l, k.path, a.map((x, i) => { if (i !== k.i) return x; const n = { ...x }; m(n); return n; })); }, tag);
  if (last) return <p className="hint">最後のキーです。次のキーへの動き方は、1つ前のキーで決めます。</p>;
  return <div className="keye"><div className="prs">{PRE.map(([n, e]) => <button type="button" key={n} className={JSON.stringify(q.e ?? "inOut") === JSON.stringify(e) ? "on" : ""} onClick={() => { set((x) => { x.e = e; }); seal(); }}><EaseMini e={e} w={44} h={28} />{n}</button>)}</div><EaseGraph e={q.e ?? "inOut"} on={(e) => set((x) => { x.e = e; })} end={seal} />
    <button type="button" className="btn wide" onClick={() => { edit("動き方をそろえる", (p) => { const l = findLayer(p, k.layer)!.l, a = getPath(l, k.path) as Key[]; setPath(l, k.path, a.map((x) => ({ ...x, e: q.e ?? "inOut" }))); }); }}>この項目の全部のキーにあてる</button></div>;
}
