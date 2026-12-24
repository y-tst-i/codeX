import { val } from "../engine/ease";
import type { Layer, Project, Scene, TextLayer, Transition } from "../engine/types";
import { guess, plain, type Pts } from "./inspect";
import { half, wrap } from "./parts";

/* 「ここの字を大きく」「もっと静かに」のような感想を、頼まれた所だけに当てる。型の組み方・並び・時間は動かさない */
type Box = [number, number, number, number];
const box = (P: Pts): Box => [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))], norm = (s: string): string => s.normalize("NFKC").replace(/[\s*、。，．]/g, "");
/** 画面の言葉・番号（_3）・tag で、直す物を探す。同じ言葉を含む物が何枚かあれば、いちばん短い（ぴったりの）物 */
export function find(s: Scene, key: string): Layer[] {
  if (/^_\d+$/.test(key)) return s.layers.filter((l) => l.id === s.id + key); const tag = s.layers.filter((l) => l.tag === key); if (tag.length) return tag;
  const k = norm(key), T = s.layers.filter((l): l is TextLayer => l.type === "text" && !l.hidden && !!k && norm(plain(l)).includes(k)), n = Math.min(...T.map((l) => norm(plain(l)).length)); return T.filter((l) => norm(plain(l)).length === n);
}
/** 置いてある所から決まる、伸ばしてよい範囲。札の中なら札の内側、そうでなければ隣の物の手前まで */
function room(p: Project, s: Scene, l: TextLayer, t: number, b: Box): Box {
  const m = Math.min(p.w, p.h) * 0.06, tall = p.h > p.w * 1.5; let R: Box = [Math.min(m, b[0]), Math.min(tall ? p.h * 0.08 : m, b[1]), Math.max(p.w - m, b[2]), Math.max(tall ? p.h * 0.86 : p.h - m, b[3])]; const cx = (b[0] + b[2]) / 2, gap = Math.min(p.w, p.h) * 0.018;
  for (const o of s.layers) {
    if (o === l || o.hidden || o.parent || o.type === "gen" || o.type === "adjust" || o.type === "particles" || (o.start ?? 0) > t || (o.end ?? s.dur) < t || val(o.opacity, t - (o.start ?? 0), 1) < 0.4) continue; const P = guess(p, s, o, t, t); if (!P) continue; const q = box(P); if (q[2] - q[0] > p.w * 0.94 && q[3] - q[1] > p.h * 0.94) continue;
    if (o.type === "shape" && o.fill !== null && q[0] <= b[0] + 2 && q[1] <= b[1] + 2 && q[2] >= b[2] - 2 && q[3] >= b[3] - 2) { const x = (q[2] - q[0]) * 0.045, y = (q[3] - q[1]) * 0.07; R = [Math.max(R[0], Math.min(b[0], q[0] + x)), Math.max(R[1], Math.min(b[1], q[1] + y)), Math.min(R[2], Math.max(b[2], q[2] - x)), Math.min(R[3], Math.max(b[3], q[3] - y))]; continue; }
    if (o.type !== "text" && o.type !== "image" && o.type !== "chart" && !(o.type === "shape" && (q[2] - q[0]) * (q[3] - q[1]) < p.w * p.h * 0.2)) continue;
    const ox = Math.min(q[2], b[2]) - Math.max(q[0], b[0]), oy = Math.min(q[3], b[3]) - Math.max(q[1], b[1]); if (ox > 0 && oy > 0) continue;
    // 上下に並ぶ物は、いまの幅で重なる物だけでなく、広げた時に当たる物も見る
    if (q[3] <= b[1] + 1 && q[2] > R[0] && q[0] < R[2] && (ox > 0 || Math.abs((q[0] + q[2]) / 2 - cx) < p.w * 0.3)) R[1] = Math.max(R[1], Math.min(b[1], q[3] + gap)); else if (q[1] >= b[3] - 1 && (ox > 0 || Math.abs((q[0] + q[2]) / 2 - cx) < p.w * 0.3)) R[3] = Math.min(R[3], Math.max(b[3], q[1] - gap));
    else if (oy > 0) { if (q[2] <= b[0] + 1) R[0] = Math.max(R[0], Math.min(b[0], q[2] + gap)); else if (q[0] >= b[2] - 1) R[2] = Math.min(R[2], Math.max(b[2], q[0] - gap)); }
   
  }
  return R;
}
/** 書いた物だけの大きさを変える。値は、いまの見た目の何倍か。入りきらない時は、改行し直すか、入る所までにして知らせる */
export function resize(p: Project, i: number, want: Record<string, unknown>): { scene: Scene; notes: string[] } {
  const notes: string[] = []; let s = p.scenes[i]!; const at = `${i + 1}番目の場面`;
  for (const [key, v] of Object.entries(want)) {
    const k = Number(v), L = find(s, key); if (!Number.isFinite(k) || k < 0.2 || k > 5) { notes.push(`${at}の size「${key}」は、何倍かを数で書いてください（1.3 など）`); continue; } if (!L.length) { notes.push(`${at}に「${key}」は見つかりません（画面に出ている言葉か、scene で見られる番号で書いてください）`); continue; }
    // 何枚かで描いた絵は、ばらばらにならないよう、絵の真ん中を軸に、まとめて変える
    const G = L.filter((l) => !l.parent && typeof l.x === "number" && typeof l.y === "number"); if (G.length > 1 && G[0]!.type !== "text" && G[0]!.tag === key) { const X = G.map((l) => l.x as number), Y = G.map((l) => l.y as number), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2; s = { ...s, layers: s.layers.map((l) => (G.includes(l) ? ({ ...l, x: +(cx + ((l.x as number) - cx) * k).toFixed(2), y: +(cy + ((l.y as number) - cy) * k).toFixed(2), scale: typeof l.scale === "object" ? l.scale.map((q) => ({ ...q, v: q.v * k })) : +((l.scale ?? 1) * k).toFixed(3) } as Layer) : l)) }; continue; }
    for (const l of L) {
      const put = (n: Layer): void => { s = { ...s, layers: s.layers.map((x) => (x.id === l.id ? n : x)) }; };
      if (l.type !== "text" || typeof l.size !== "number" || l.vertical || l.curve) { put({ ...l, scale: typeof l.scale === "object" ? l.scale.map((q) => ({ ...q, v: q.v * k })) : +((l.scale ?? 1) * k).toFixed(3) } as Layer); continue; }
      const t = Math.min(s.dur - 0.05, Math.max(l.start ?? 0, Math.min(l.end ?? s.dur, s.dur) * 0.75)), lh = l.lh ?? 1.3, ls = 1 + Math.max(0, val(l.ls, 9, 0)), lines = (x: string): string[] => x.split("\n"), long = (x: string): number => Math.max(0.5, ...lines(x.replace("{n}", plain(l))).map(half)) * ls;
      const now = Math.min(l.size, l.fit && l.width ? (l.width * 0.99) / long(l.text) : 1e9, l.fit && l.height ? l.height / (lines(l.text).length * lh) : 1e9), goal = now * k, P = guess(p, s, l, t, t), ax = l.ax ?? 0.5, ay = l.ay ?? 0.5;
      if (!P || k <= 1) { put({ ...l, size: +goal.toFixed(1) }); continue; }
      const b = box(P), R = room(p, s, l, t, b), X = ax < 0.25 ? b[0] : ax > 0.75 ? b[2] : (b[0] + b[2]) / 2, W = ax < 0.25 ? R[2] - X : ax > 0.75 ? X - R[0] : 2 * Math.min(X - R[0], R[2] - X), Ht = R[3] - R[1];
      // 横に入りきらない時は、文節で改行し直した組み方もためし、いちばん大きくできる物を選ぶ
      const C = [l.text, ...(l.count ? [] : [1, 2, 3].flatMap((q) => [wrap(l.text, lines(l.text).length + q), wrap(l.text, lines(l.text).length + q, true)]))].map((x) => ({ x, z: Math.min(goal, (W * 0.99) / long(x), Ht / (lines(x).length * lh)) })), best = C.reduce((a, c) => (c.z > a.z * 1.04 ? c : a)), z = Math.max(now, best.z); if (z < now * 1.04) { notes.push(`${at}の「${key}」は、もう入る所いっぱいの大きさです（もっと大きくするなら、文字を減らすか、隣の物を外す）`); continue; }
      const n = lines(best.x).length, h = n * lh * z;
      let y = val(l.y, 0, p.h / 2); const top = y - h * ay; y += Math.max(0, R[1] - top - (z * (lh - 1)) / 2) - Math.max(0, top + h - R[3] - (z * (lh - 1)) / 2);
      put({ ...l, text: best.x, size: +z.toFixed(1), ...(typeof l.y === "number" || l.y === undefined ? { y: +y.toFixed(1) } : {}), ...(l.width ? { width: +Math.max(long(best.x) * z * 1.02, Math.min(l.width, W)).toFixed(1) } : {}), ...(l.height ? { height: +Math.max(h * 1.01, Math.min(l.height, Ht)).toFixed(1) } : {}) });
      if (z < goal * 0.95) notes.push(`${at}の「${key}」は、隣の物に当たらない ${(z / now).toFixed(2)}倍までにしました（もっと大きくするなら、文字を減らすか、隣の物を外す）`);
    }
  }
  return { scene: s, notes };
}
/** 書いた物だけを動かす。値は [右へ, 下へ]。画面の幅・高さを 1 とする */
export function shift(p: Project, i: number, want: Record<string, unknown>): { scene: Scene; notes: string[] } {
  const notes: string[] = []; let s = p.scenes[i]!; const at = `${i + 1}番目の場面`;
  for (const [key, v] of Object.entries(want)) {
    const [dx, dy] = Array.isArray(v) ? v.map(Number) : [NaN, NaN], L = find(s, key).filter((l) => !l.parent); if (!Number.isFinite(dx) || !Number.isFinite(dy)) { notes.push(`${at}の move「${key}」は、[右へ, 下へ] を画面の幅・高さの割合で書いてください（[0.05, 0] など）`); continue; } if (!L.length) { notes.push(`${at}に「${key}」は見つかりません（画面に出ている言葉か、scene で見られる番号で書いてください）`); continue; }
    const add = (q: Layer["x"], d: number, o: number): Layer["x"] => (Array.isArray(q) ? q.map((k) => ({ ...k, v: +(k.v + d).toFixed(2) })) : +((q ?? o) + d).toFixed(2));
    s = { ...s, layers: s.layers.map((l) => (L.includes(l) ? ({ ...l, x: add(l.x, dx! * p.w, p.w / 2), y: add(l.y, dy! * p.h, p.h / 2) } as Layer) : l)) };
  }
  return { scene: s, notes };
}

const SOFT_IN = new Set(["none", "fade", "blur", "wipeL", "wipeR", "wipeU", "wipeD", "iris", "draw"]), SOFT_TIN = new Set(["none", "fade", "blur", "rise", "maskUp", "maskDown", "maskSide", "type", "slide"]), CALM_TR = new Set(["cut", "fade", "dip", "blur", "iris", "hole"]), JOLT = new Set(["glitch", "rgbShift", "zoomBlur", "dirBlur", "wave", "displace"]);
/** 動きと音だけを静かにする。言葉・大きさ・並び・色・場面の長さは変えない */
export function calm(p: Project, on: (i: number) => boolean): Project {
  const ids = new Set(p.scenes.filter((_, i) => on(i)).map((s) => s.id));
  const layer = (l0: Layer): Layer => {
    const l = { ...l0 } as Layer & { in?: { type: string; dur?: number; amt?: number; ease?: unknown; delay?: number } };
    if (l.in && !SOFT_IN.has(l.in.type)) l.in = { type: "fade", delay: l.in.delay ?? 0, dur: Math.min(0.9, (l.in.dur ?? 0.6) * 1.3) } as never;
    if (l.loop) { if (["float", "sway", "spin"].includes(l.loop.type)) l.loop = { ...l.loop, amt: (l.loop.amt ?? 1) * 0.4 }; else delete l.loop; } delete l.drag; if (l.fx) { l.fx = l.fx.filter((f) => !JOLT.has(f.type)); if (!l.fx.length) delete l.fx; }
    if (l.type === "text") { delete l.tloop; if (l.tin && !SOFT_TIN.has(l.tin.type)) l.tin = { type: "fade", by: l.tin.by ?? "char", delay: l.tin.delay ?? 0, dur: Math.min(0.9, (l.tin.dur ?? 0.5) * 1.3), ...(l.tin.gap !== undefined ? { gap: l.tin.gap } : {}) } as never; }
    if (l.type === "particles") l.opacity = typeof l.opacity === "object" ? l.opacity.map((q) => ({ ...q, v: q.v * 0.5 })) : (l.opacity ?? 1) * 0.5; return l;
  };
  const scenes = p.scenes.map((s): Scene => {
    if (!ids.has(s.id)) return s; const n: Scene = { ...s, layers: s.layers.map(layer) }; delete n.accent; if (n.cam) { const { shake: _s, beat: _b, ...c } = n.cam; n.cam = { ...c, ...(c.hand ? { hand: c.hand * 0.35 } : {}) }; }
    if (n.fx) { n.fx = n.fx.filter((f) => !JOLT.has(f.type)); if (!n.fx.length) delete n.fx; } if (n.trans && !n.link && !CALM_TR.has(n.trans.type)) n.trans = { type: "fade", dur: Math.max(0.7, n.trans.dur ?? 0.6), lead: n.trans.lead ?? 0.4 } as Transition; return n;
  });
  return { ...p, scenes, audio: { ...p.audio, sfx: p.audio.sfx.map((c) => (c.sc && ids.has(c.sc) ? { ...c, vol: +((c.vol ?? 1) * 0.45).toFixed(3) } : c)) } };
}

