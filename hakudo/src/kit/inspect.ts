import { isKeyed, val } from "../engine/ease";
import { isStage, layerSpan, project, sceneStarts } from "../engine/render";
import { animLength } from "../engine/text";
import type { Env, Layer, Num, Project, Scene, TextAnim, TextLayer } from "../engine/types";
import { recipeOf } from "./recipes";
import { watch } from "./watch";

/** 見つけた所。sev 3=直す 2=たぶん直す 1=気にとめる */
export interface Find { kind: "small" | "short" | "overlap" | "out" | "edge" | "count" | "sink" | "empty" | "blank" | "black" | "freeze" | "loud" | "quiet" | "sync" | "len" | "star" | "still" | "dark" | "hollow"; sev: 1 | 2 | 3; /** 作品の頭からの秒 */ t: number; i?: number; id?: string; text?: string; msg: string; fix: string }
export type Pts = [number, number][];
/** レイヤーの四隅を画面の px で返す（文字は、行間を除いた字の部分だけ）。画面のある環境では本物の文字の幅、無い環境では字の数からの見積もり */
export type Geo = (p: Project, s: Scene, l: Layer, tl: number, tAbs: number) => Pts | null;

const NOENV = { beat: () => ({ since: 1, index: 0, len: 0.5 }), band: () => 0 } as unknown as Env, last = (v: Num | undefined, d: number): number => (v === undefined ? d : typeof v === "number" ? v : v[v.length - 1]?.v ?? d);
export const plain = (l: TextLayer): string => l.text.replace(/\*/g, "").replace("{n}", l.count ? (l.count.sep !== false ? Math.round(l.count.to).toLocaleString("en-US") : String(l.count.to)) : ""), wide = (s: string): number => [...s].reduce((a, c) => a + (/[ -~]/.test(c) ? 0.6 : 1), 0), count = (s: string): number => [...s.replace(/[\s、。・：:「」『』,.…—\-–?!？！“”"'’‘（）()\[\]/／→↓←↑×]/g, "")].length;
/** 字の数から見積もった四隅（画面の無い環境用） */
export const guess: Geo = (p, s, l, tl, tAbs) => {
  if (l.parent) return null; const q = l as { w?: Num; h?: Num }, t = tl - (l.start ?? 0); let w = val(q.w, t, 0), h = val(q.h, t, 0);
  if (l.type === "text") { const z = val(l.size, t, 80), L = plain(l).split("\n"); const lh = l.lh ?? 1.3; let a = 0, n = 0; for (const r of L) { const x = wide(r) * z * (1 + val(l.ls, t, 0)); const k = l.width && !l.fit ? Math.max(1, Math.ceil(x / l.width - 0.02)) : 1; a = Math.max(a, k > 1 ? l.width! : x); n += k; } h = n * z * lh; w = a; if (l.vertical) [w, h] = [h, w]; if (l.fit) { const k = Math.min(1, l.width ? l.width / w : 1, l.height ? l.height / h : 1); w *= k; h *= k; } }
  if (!w || !h) return null; const k = val(l.scale, t, 1); w *= k; h *= k;
  const x = val(l.x, t, p.w / 2) - w * (l.ax ?? 0.5), y = val(l.y, t, p.h / 2) - h * (l.ay ?? 0.5), g = l.type === "text" && !l.vertical ? (val(l.size, t, 80) * k * ((l.lh ?? 1.3) - 1)) / 2 : 0, C: Pts = [[x, y + g], [x + w, y + g], [x + w, y + h - g], [x, y + h - g]]; if (l.depth === 0) return C;
  if (isStage(s)) { const F = (40 / 36) * Math.max(p.w, p.h), z = val(l.z, t, 0), r = l.world ? 1 : 1 + (Array.isArray(l.z) ? l.z.reduce((a, q) => (Math.abs(q.v) < Math.abs(a) ? q.v : a), Infinity) : z) / F; return C.map(([a, b]) => { const c = project(p, s, p.w / 2 + (a - p.w / 2) * r, p.h / 2 + (b - p.h / 2) * r, z, tl, tAbs, NOENV); return [c.x, c.y]; }); }
  const c = s.cam ?? {}, zoom = val(c.zoom, tl, 1), d = l.depth ?? 1, Z = 1 + (zoom - 1) * d, cx = val(c.x, tl, 0) * d, cy = val(c.y, tl, 0) * d; return C.map(([a, b]) => [p.w / 2 + (a - p.w / 2 - cx) * Z, p.h / 2 + (b - p.h / 2 - cy) * Z]);
};

type Box = [number, number, number, number];
const box = (P: Pts): Box => [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))], area = (b: Box): number => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const cross = (a: Box, b: Box): number => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]), inset = (b: Box, x: number, y: number): Box => [b[0] + x, b[1] + y, b[2] - x, b[3] - y];
/** 同じ文字をくり返して流す型や、画面の外から流れ込む型は、はみ出すのが正しい */
const FLOW = new Set(["marquee", "credits", "ring", "kaleido", "wavy", "chat"]);
/** 読ませた後で、わざと隠したり遠くへ引いたりする型 */
const ONCE = new Set(["spread", "app", "behind"]);
/** その文字を、いつまで見えていればよいか（読み終わる時刻）。ふつうの型では、ずっと */
export const readBy = (s: Scene, l: TextLayer, [on, off]: [number, number]): number => (ONCE.has(s.recipe?.id ?? "") && l.z !== undefined ? Math.max(on + 0.1, Math.min(off - 0.05, on + Math.min(0.35 + count(plain(l)) / READ, 6) * 0.6)) : Infinity);
/** 作風が付ける飾りの文字（図面の番号など）。読ませる物ではない */
const slotText = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : Array.isArray(v) ? v.map(slotText).join("\n") : v && typeof v === "object" ? Object.values(v).map(slotText).join("\n") : "");
export const ornament = (s: Scene, l: TextLayer): boolean => { if (!s.recipe || !new RegExp(`^${s.id}_\\d+$`).test(l.id) || l.count) return false; const n = (x: string) => x.replace(/[\s*・：:]/g, ""), a = n(slotText(Object.entries(s.recipe.slots).filter(([k]) => !k.startsWith("_")).map(([, v]) => v))), b = n(l.text); return !b || !a.includes(b); };
/** 1秒に読める字の数 */
export const READ = 13;
const tinSpan = (a: TextAnim, s: string): number => { const by = a.by ?? (["maskSide", "slide"].includes(a.type) ? "line" : ["tracking", "split"].includes(a.type) ? "all" : "char"); return animLength(a, by === "line" ? s.split("\n").length : by === "all" ? 1 : by === "word" ? Math.ceil([...s].length / 3) : [...s].length); };
/** その文字が、そろって読める時間（場面の中の秒） */
export function shown(p: Project, i: number, l: Layer): [number, number] {
  const s = p.scenes[i]!, n = p.scenes[i + 1], tr = s.trans && s.trans.type !== "cut" ? s.trans : null, tn = n?.trans && n.trans.type !== "cut" ? n.trans : null, [a, b] = layerSpan(l, s.dur);
  const own = i && tr ? (tr.dur ?? 0.6) * (1 - (tr.lead ?? 0)) * 0.6 : 0, end = n && tn ? s.dur - (tn.dur ?? 0.6) * (tn.lead ?? 0) : s.dur; let on = Math.max(a, own), off = Math.min(b, end);
  if (l.in && l.in.type !== "none") on = Math.max(on, a + (l.in.delay ?? 0) + (l.in.dur ?? 0.6) * 0.5); if (l.out && l.out.type !== "none") off = Math.min(off, b - (l.out.dur ?? 0.5));
  if (l.type === "text") { const u = plain(l); if (l.tin && l.tin.type !== "none") on = Math.max(on, a + tinSpan(l.tin, u) * 0.85); if (l.tout && l.tout.type !== "none") off = Math.min(off, b - tinSpan(l.tout, u)); }
  return [on, off];
}
/** 地に薄く敷いただけの大きな字 */
export const faint = (l: TextLayer): boolean => last(l.opacity, 1) < 0.3 || (typeof l.color === "string" && Number(/\/([\d.]+)$/.exec(l.color)?.[1] ?? 1) < 0.35);
/** 文字の上に乗ると読めなくなる物か。乗った時に隠す広さの割合も返す */
function solid(p: Project, l: Layer, t: number): number {
  if (l.type === "text" || l.type === "adjust" || l.type === "gen" || l.type === "particles" || l.type === "swarm" || l.type === "viz" || (l.blend && l.blend !== "normal") || val(l.opacity, t, 1) < 0.5) return 0;
  if (l.type === "image" || l.type === "chart") return l.type === "image" ? 1 : 0; if (l.type === "solid") return l.kind === "text" ? 0.45 : 0.7;
  if (["line", "arrow", "scribble", "underline", "circleMark", "arc", "ring", "check", "cross"].includes(l.shape)) return 0; const f = l.fill === undefined ? "$a" : l.fill; if (!f || (typeof f === "string" && /\/0?\.[0-4]/.test(f)) || (typeof f !== "string" && f.stops.some((q) => /\/0?\.?[0-4]?\d*$/.test(String(q[1])) && String(q[1]).includes("/")))) return 0;
  if (val(l.w, t, 200) >= p.w * 0.95 && val(l.h, t, 200) >= p.h * 0.95) return 0; return l.shape === "rect" ? 1 : l.shape === "ellipse" || l.shape === "bubble" ? 0.86 : 0.72;
}
const short = (s: string): string => { const t = s.replace(/\s+/g, " ").trim(); return [...t].length > 14 ? [...t].slice(0, 13).join("") + "…" : t; };

/** 文字の小ささ・表示時間・重なり・はみ出しを、置き場所の計算だけで調べる。型の文字も、自分で足した文字も、前の場面から残した物も同じに扱う */
export function inspect(p: Project, geo: Geo = guess): Find[] {
  const o: Find[] = [], st = sceneStarts(p), U = Math.min(p.w, p.h), land = p.w > p.h * 1.05;
  p.scenes.forEach((s, i) => {
    // 奥行きの順に並べ替わるのは、z の付いた物が続いている間だけ
    const run: number[] = []; let r0 = 0; for (const l of s.layers) { if (l.z === undefined) r0++; run.push(l.z === undefined ? r0++ : r0); }
    const flow = FLOW.has(s.recipe?.id ?? ""), name = `${i + 1}番目（${s.name ?? recipeOf(s.recipe?.id ?? "")?.label ?? "場面"}）`, L = s.layers, T: { l: TextLayer; k: number; on: number; off: number; s: string; n: number }[] = [];
    L.forEach((l, k) => { if (l.type !== "text" || faint(l) || l.tloop?.type === "wave" || l.curve || l.tag === "wall" /* 壁を埋める札の字は、模様 */) return; const x = plain(l), n = count(x); if (!n || ornament(s, l)) return; const [on, off] = shown(p, i, l); T.push({ l, k, on, off, s: x, n }); });
    for (const q of T) {
      const add = (kind: Find["kind"], sev: 1 | 2 | 3, t: number, msg: string, fix: string): void => { o.push({ kind, sev, t: +(st[i]! + t).toFixed(2), i, id: q.l.id, text: short(q.s), msg: `${name}の「${short(q.s)}」${msg}`, fix }); };
      const len = q.off - q.on, need = Math.min(0.35 + q.n / READ, 6); /* 6字までのひと言は、0.15秒で読める */ if (len < (q.n <= 6 ? 0.15 : need * 0.55)) { if (!flow && q.n > 1 && !(/^[\d:.,%]+$/.test(q.s) && T.filter((z) => /^[\d:.,%]+$/.test(z.s)).length > 5)) /* 次々に入れ替わる数字は、1つずつ読ませる物ではない */ add("short", len < (q.n <= 6 ? 0.08 : need * 0.35) ? 3 : 2, Math.max(0, q.on), `は、そろって読めるのが${Math.max(0, len).toFixed(1)}秒だけです（${q.n}字なら${need.toFixed(1)}秒ほしい）`, "beats を増やすか、文を短くするか、出る順番を早める"); }
      const c = q.l.count; if (c) { const done = (q.l.start ?? 0) + (c.delay ?? 0) + (c.dur ?? 1.2), rest = q.off - done; if (rest < 0.4) add("count", rest < 0 ? 3 : 2, Math.min(done, s.dur), rest < 0 ? "は、数字が決まる前に切り替わります" : `は、数字が決まってから${rest.toFixed(1)}秒で切り替わります`, "数え上げを短くするか、beats を増やす"); }
      if (len <= 0) continue; /* 引いていく札・後で窓が開く画面・絵のうしろに立つ言葉は、読み終わるまで見えていればよい */ const read = readBy(s, q.l, [q.on, q.off]), ts = read < Infinity ? [q.on + 0.05, read] : len > 0.6 ? [q.on + 0.05, (q.on + q.off) / 2, q.off - 0.1] : [(q.on + q.off) / 2], size = val(q.l.size, ts[0]! - (q.l.start ?? 0), 80); let small = Infinity, out = 0, side = "", ot = 0, near = Infinity, nt = 0, hit = 0, by = "", ht = 0;
      for (const t of ts) {
        const P = geo(p, s, q.l, t, st[i]! + t); if (!P) continue; const e = Math.hypot(P[3]![0] - P[0]![0], P[3]![1] - P[0]![1]), w = Math.hypot(P[1]![0] - P[0]![0], P[1]![1] - P[0]![1]), rows = Math.max(1, Math.round((e / size - 1) / (q.l.lh ?? 1.3)) + 1), b = box(P), px = q.l.vertical ? Math.min(size * 1.3, w) : e / (1 + (rows - 1) * (q.l.lh ?? 1.3)); small = Math.min(small, px);
        const g = inset(b, Math.min(px * 0.08, (b[2] - b[0]) * 0.1), Math.min(px * 0.08, (b[3] - b[1]) * 0.1)), D: [number, string][] = [[-g[0], "左"], [-g[1], "上"], [g[2] - p.w, "右"], [g[3] - p.h, "下"]]; const far = g[2] < 0 || g[3] < 0 || g[0] > p.w || g[1] > p.h;
        const m = D.reduce((a, c1) => (c1[0] > a[0] ? c1 : a)); if (!far) { if (m[0] > out) { out = m[0]; side = m[1]; ot = t; } if (-m[0] < near) { near = -m[0]; nt = t; } }
        if (far) { out = Infinity; ot = t; side = "外"; }
        if (!flow) L.forEach((z, k) => { if (z === q.l || z.parent === q.l.id || q.l.parent === z.id) return; const [a, d] = shown(p, i, z); if (t < a || t > d) return;
          const txt = z.type === "text" ? 1 : 0, f = txt ? (count(plain(z as TextLayer)) && val(z.opacity, t, 1) > 0.3 ? 1 : 0) : solid(p, z, t - (z.start ?? 0)); if (!f || (txt && plain(z as TextLayer) === plain(q.l))) return; const dz = last(z.z, 0) - last(q.l.z, 0), above = isStage(s) && run[k] === run[q.k] && Math.abs(dz) > 1 ? dz < 0 : k > q.k; if (!txt && !above) return; if (txt && k < q.k) return;
          const Z = geo(p, s, z, t, st[i]! + t); if (!Z) return; let zb = box(Z); const kx = (1 - f) / 2; zb = inset(zb, (zb[2] - zb[0]) * kx, (zb[3] - zb[1]) * kx); if (txt) zb = inset(zb, px * 0.05, Math.min(px * 0.08, (zb[3] - zb[1]) * 0.1));
          const r = cross(g, zb) / Math.max(1, Math.min(area(g), txt ? area(zb) : Infinity)); if (r > hit) { hit = r; ht = t; by = txt ? `「${short(plain(z as TextLayer))}」` : (s.link ?? []).some((n) => n.to === z.tag || n.to === z.id) ? "前の場面から残した物" : z.type === "image" ? "写真" : z.type === "solid" ? "立体" : "図形"; } });
      }
      if (Number.isFinite(small)) { const r = small / U, lim = land ? 0.026 : 0.021; if (r < lim) add("small", r < lim * 0.7 ? 2 : 1, ts[0]!, `は小さすぎます（画面の短い辺の${(r * 100).toFixed(1)}%。スマホで見ると約${((small / p.w) * (land ? 65 : 65)).toFixed(1)}mm）`, "文字を大きくするか、無くてもよい文なら消す"); }
      /* 絵に描き込んだ字は、寄った時に画面から出てよい（名札 tag の付いた字か、最後に収まって、読める長さだけ中にある字） */ const ride = !!s.cam?.z && last(q.l.z, 1) === 0 && out > 0 && (!!q.l.tag || (() => { let inn = 0, end = false; for (let t = q.on + 0.05; t < q.off; t += 0.1) { const P = geo(p, s, q.l, t, st[i]! + t); if (!P) continue; const b = box(P); end = b[0] >= -2 && b[1] >= -2 && b[2] <= p.w + 2 && b[3] <= p.h + 2; if (end) inn += 0.1; } return end && inn >= need * 0.7; })()); if (!flow && !ride && !(isKeyed(q.l.x) || isKeyed(q.l.y))) { if (out > U * 0.004) add("out", 3, ot, out === Infinity ? "は、画面の外にあります" : `が、画面の${side}に${Math.round(out)}px はみ出します`, "文を短くするか、位置を内側へ動かす"); else if (near < U * 0.022) add("edge", 1, nt, `が、画面の端に近すぎます（${Math.max(0, Math.round(near))}px）`, "端から5%ほど離す"); }
      if (hit > 0.12) add("overlap", hit > 0.3 ? 3 : 2, ht, `に、${by}が重なります（${Math.round(Math.min(1, hit) * 100)}%）`, "どちらかを動かす。残した物なら link の at で置き場所を変える");
    }
  });
  o.push(...watch(p, geo, st)); return tidy(o);
}
/** 同じ物の同じ指摘は、いちばん重い1つにまとめ、重い順・時間順に並べる */
export function tidy(o: Find[]): Find[] {
  const m = new Map<string, Find>(); for (const f of o) { const k = [f.kind, f.i, f.id ?? f.t].join("|"), q = m.get(k); if (!q || f.sev > q.sev) m.set(k, f); } return [...m.values()].sort((a, b) => b.sev - a.sev || a.t - b.t);
}
/** 人が読む形にする */
export const say = (f: Find): string => `${["", "△", "▲", "✗"][f.sev]} ${f.t.toFixed(1)}秒　${f.msg}${f.fix ? `　→ ${f.fix}` : ""}`;
