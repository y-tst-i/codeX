import { contrast, hex, lum, mix, parseColor, resolve, type RGBA } from "../engine/color";
import { isKeyed, val } from "../engine/ease";
import { CORNERS } from "../engine/brand";
import { FONTS } from "../engine/fonts";
import { duration, hooks, isStage, sceneStarts } from "../engine/render";
import type { Brand, Color, Corner, Fill, Layer, LogoArt, Palette, Project, Scene, TextLayer } from "../engine/types";
import type { Ground, Style } from "./core";
import { DIGITS } from "./digits";
import { faint, guess, shown, type Pts } from "./inspect";

/* 会社の色・書体・ロゴ。作風の組み方と動きはそのままで、色と書体を会社の物に入れ替え、読めない組み合わせだけを直す。設定が無い時は、何もしない */

const WHITE: RGBA = [255, 255, 255, 1], BLACK: RGBA = [0, 0, 0, 1];
const rgb = (h: string): RGBA => parseColor(h), sat = (c: RGBA): number => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;

/* ---------- 色 ---------- */
/** 色みを保ったまま、白か黒を混ぜて、求める明るさにする */
export function toLum(h: string, L: number): string {
  const c = rgb(h), l = lum(c); if (Math.abs(l - L) < 0.004) return h; const q = L > l ? WHITE : BLACK; let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (L > l === lum(mix(c, q, m)) < L) a = m; else b = m; } return hex(mix(c, q, (a + b) / 2)).slice(0, 7);
}
const cr = (a: string, b: string): number => contrast(rgb(a), rgb(b));
/** 作風の配色の役目（地・字・主役・2色目…）に、会社の色を当てはめる。会社の色そのものは変えず、足りない色だけを同じ色みから作る */
export function brandPalette(b: Brand, st: Pick<Style, "palette">): Palette {
  const o = st.palette, { main, sub, accent } = b.colors, ink0 = b.colors.ink ?? toLum(main, Math.min(0.02, lum(rgb(main)))), paper0 = b.colors.paper ?? hex(mix(rgb(main), WHITE, 0.965)).slice(0, 7), [ink, paper] = lum(rgb(ink0)) <= lum(rgb(paper0)) ? [ink0, paper0] : [paper0, ink0];
  const bgo = rgb(o.bg), lo = lum(bgo), so = sat(bgo), own = [main, sub, accent].filter((q): q is string => !!q), L = (h: string): number => lum(rgb(h));
  let bg: string, fg: string, first = main;
  if (lo < 0.2) {
    // 暗い作風：会社の色が十分に暗ければ、それをそのまま地にする。明るい色なら、同じ色みの暗い地を敷く
    const deep = own.find((q) => L(q) < 0.1 && cr(q, paper) >= 7); bg = deep ?? (L(ink) < 0.035 ? ink : toLum(ink, 0.02)); fg = L(paper) > 0.6 ? paper : "#ffffff";
    first = own.find((q) => q !== bg && cr(q, bg) >= 3) ?? toLum(main, 0.42);
  } else if (so > 0.2) {
    // 色の地の作風：明るい会社の色を地にする。無ければ、うすめた会社の色
    const field = own.find((q) => L(q) > 0.34 && L(q) < 0.86 && cr(q, ink) >= 5); bg = field ?? toLum(sub ?? main, 0.62); fg = ink;
    first = own.find((q) => q !== bg && cr(q, bg) >= 1.9) ?? ink;
  } else { bg = lo > 0.84 ? paper : toLum(paper, Math.min(L(paper), lo)); fg = L(ink) < 0.09 ? ink : toLum(ink, 0.05); }
  /** 会社の色から作る濃淡。にごらない（色みの残る）物を選び、もう使った色とは離す */
  const tint = (l: number, used: string[]): string => own.map((q) => { const h = toLum(q, l), c = rgb(h); return [h, sat(c) - (used.some((u) => { const v = rgb(u); return Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]) < 64; }) ? 0.6 : 0) + (q === main ? 0.05 : 0)] as const; }).reduce((a, q) => (q[1] > a[1] ? q : a))[0];
  const rest = own.filter((q) => q !== first && q !== bg), away = (h: string, k = 1.25): string => { if (cr(h, bg) >= k) return h; const go = (d: number): string | null => { let l = L(h); for (let i = 0; i < 14; i++) { l += d; if (l < 0 || l > 0.93) return null; const q = toLum(h, l); if (cr(q, bg) >= k) return q; } return null; }; return go(0.07) ?? go(-0.05) ?? h; };
  const slot: Partial<Palette> = { a: first }, gray = (h: string): boolean => sat(rgb(h)) < 0.13;
  // 2色目。もとが黒の作風（スイス・漫画）では、字と同じくらい濃い時だけ会社の2色目を使う
  if (o.b === o.fg || (gray(o.b) && L(o.b) < 0.05)) { const q = rest.find((x) => cr(x, bg) >= 4.5); slot.b = q ?? fg; if (q) rest.splice(rest.indexOf(q), 1); }
  else { const q = rest.shift(); let l = L(o.b); if (!q && cr(toLum(main, l), first) < 1.5) l = L(first) > 0.3 ? L(first) * 0.35 : Math.min(0.75, L(first) + 0.3); slot.b = q ?? away(tint(l, [first, bg])); }
  // 3・4色目。残りの会社の色は、明るさの近い役目へ。無い所は、会社の色の濃淡
  const free = (["c", "d"] as const).filter((k) => { if (L(o[k]) > 0.93) { slot[k] = "#ffffff"; return false; } if (gray(o[k])) { slot[k] = away(toLum(hex(mix(rgb(ink), rgb(paper), 0.5)), L(o[k])), 1.15); return false; } return true; });
  for (const q of rest) { const k = free.sort((x, y) => Math.abs(L(o[x]) - L(q)) - Math.abs(L(o[y]) - L(q))).shift(); if (k) slot[k] = q; }
  free.forEach((k) => { slot[k] = away(tint(L(o[k]), [bg, ...Object.values(slot)])); });
  return { bg, fg, a: slot.a!, b: slot.b!, c: slot.c!, d: slot.d! };
}
/** 太い1種類しか無い書体（デラゴシックなど）。別の書体に替える時は、同じくらい太い字にする */
const HEAVY = new Set(["Dela Gothic One", "RocknRoll One", "Reggae One", "Potta One", "Mochiy Pop One", "Anton", "Archivo Black", "Bowlby One", "Bangers", "Rampart One"]);
export const brandFonts = (b: Brand, st: Pick<Style, "fonts">): Project["fonts"] => { const num = b.fonts.num ?? b.fonts.head; return { ...st.fonts, ...(b.fonts.head ? { head: b.fonts.head, ...(HEAVY.has(st.fonts.head) && !HEAVY.has(b.fonts.head) ? { headWeight: 900 } : {}) } : {}), ...(b.fonts.body ? { body: b.fonts.body } : b.fonts.head && FONTS.find((f) => f.family === b.fonts.head)?.tag.startsWith("和") && !FONTS.find((f) => f.family === b.fonts.head)!.tag.includes("デザイン") ? { body: b.fonts.head } : {}), ...(num ? { num } : {}) }; };
/** 会社の色と書体を着た作風 */
export function brandStyle(st: Style, b: Brand | undefined): Style { if (!b) return st; const fonts = brandFonts(b, st); return { ...st, palette: brandPalette(b, st), fonts, ...(fonts.num !== st.fonts.num ? { dw: DIGITS[fonts.num] ?? [0.66, 0.32] } : {}) }; }

/** 太さを決め打ちした字を、替えた書体に合わせる */
export function fitWeight(L: Layer[], from: Project["fonts"], to: Project["fonts"]): Layer[] { const F: Record<string, [string | undefined, string | undefined]> = { $head: [from.head, to.head], $num: [from.num ?? from.head, to.num ?? to.head] }; return L.map((l) => { const q = l.type === "text" && l.font ? F[l.font] : undefined; return q && l.type === "text" && (l.weight === 400 || (l.weight === undefined && l.font === "$num")) && q[0] !== q[1] && HEAVY.has(q[0] ?? "") && !HEAVY.has(q[1] ?? "") ? { ...l, weight: 900 } : l; }); }

/* ---------- 読めない組み合わせを直す ---------- */
const flatFill = (f: Fill, p: Palette): RGBA[] => (typeof f === "string" ? [resolve(f, p)] : f.stops.map(([, c]) => resolve(c, p)));
const over = (g: RGBA, c: RGBA, k = 1): RGBA => { const m = mix(g, [c[0], c[1], c[2], 1], Math.min(1, c[3] * k)); m[3] = 1; return m; };
const worst = (c: RGBA, G: RGBA[]): number => Math.min(...G.map((g) => contrast(over(g, c), g)));
/** 目に映るはっきりさ（0〜108。APCA の式）。朱色や橙の地では、比率の上では黒い字が勝っても、目には白い字の方がはっきり見える */
const Ys = (c: RGBA): number => { const y = 0.2126729 * (c[0] / 255) ** 2.4 + 0.7151522 * (c[1] / 255) ** 2.4 + 0.072175 * (c[2] / 255) ** 2.4; return y < 0.022 ? y + (0.022 - y) ** 1.414 : y; };
const seen = (c: RGBA, G: RGBA[]): number => Math.min(...G.map((g) => { const b = Ys(g), t = Ys(over(g, c)); return 114 * (b > t ? Math.max(0, b ** 0.56 - t ** 0.57) : Math.max(0, t ** 0.62 - b ** 0.65)); }));
/** 沈んで見える字か。ほかに、はっきり見える白か明るい地の色がある時だけ、そう言う */
const sinks = (c: RGBA, G: RGBA[], p: Palette): boolean => seen(c, G) < 42 && ["$bg", "#ffffff"].some((q) => worst(resolve(q, p), G) >= 3 && seen(resolve(q, p), G) > seen(c, G) * 1.5);
const lift = (G: RGBA[], p: Palette): Color => (seen(resolve("$bg", p), G) > 58 ? "$bg" : "#ffffff");
/** 地の色に対して、字・差し色が読めるようにする */
export function readableGround(k: Ground, p: Palette): Ground {
  const G = flatFill(k.bg, p).map((c) => over(WHITE, c)), al = (c: Color): string => /\/[\d.]+$/.exec(c)?.[0] ?? "", ok = (c: Color, n: number) => worst(resolve(c, p), G) >= n, best = (): Color => ["$fg", "$bg", "#ffffff"].reduce((a, c) => (worst(resolve(c, p), G) > worst(resolve(a, p), G) * 1.05 ? c : a));
  const dim = sinks(resolve(k.fg, p), G, p), fg = dim ? lift(G, p) : ok(k.fg, 4.2) ? k.fg : best(), sub = ok(k.sub, 3.6) && !dim ? k.sub : fg + (al(k.sub) && worst(resolve(fg, p), G) > 7 ? al(k.sub) : ""), ac = ok(k.ac, 1.5) && k.ac !== fg ? k.ac : ["$a", "$b", "$c", "$d"].find((c) => ok(c, 2) && resolve(c, p).join() !== resolve(fg, p).join()) ?? fg;
  return { ...k, fg, sub, ac, dark: G.every((g) => lum(g) < 0.22) ? true : G.every((g) => lum(g) > 0.4) ? false : k.dark };
}
/** 地の色を1つの色で。グラデーションは平均 */
export const groundOf = (k: Ground, p: Palette): RGBA => flatFill(k.bg, p).map((c) => over(WHITE, c)).reduce((m, c, i) => mix(m, c, 1 / (i + 1)));
/** 描かれる順（奥行きのある場面では、z の付いた物の続きを奥から） */
function drawn(s: Scene, t: number): Layer[] {
  if (!isStage(s)) return s.layers; const o: Layer[] = []; let run: Layer[] = []; const z = (l: Layer) => val(l.z, Math.max(0, t - (l.start ?? 0)), 0), put = () => { o.push(...run.map((l, i) => [l, i] as const).sort((a, b) => z(b[0]) - z(a[0]) || a[1] - b[1]).map(([l]) => l)); run = []; };
  for (const l of s.layers) if (l.z === undefined) { put(); o.push(l); } else run.push(l); put(); return o;
}
const inQuad = (P: Pts, x: number, y: number): [number, number] | null => { const [a, b, , d] = P as [[number, number], [number, number], [number, number], [number, number]], ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - a[0], vy = d[1] - a[1], D = ux * vy - uy * vx; if (Math.abs(D) < 1e-6) return null; const px = x - a[0], py = y - a[1], u = (px * vy - py * vx) / D, v = (ux * py - uy * px) / D; return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [u, v] : null; };
function fillAt(f: Fill, u: number, v: number, p: Palette): RGBA {
  if (typeof f === "string") return resolve(f, p); const a = ((f.angle ?? 90) * Math.PI) / 180, k = f.type === "radial" ? Math.hypot(u - 0.5, v - 0.5) * 2 : 0.5 + ((u - 0.5) * Math.cos(a) + (v - 0.5) * Math.sin(a)) / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))), S = f.stops, i = S.findIndex(([o]) => o >= k);
  if (i <= 0) return resolve(S[i < 0 ? S.length - 1 : 0]![1], p); const [o0, c0] = S[i - 1]!, [o1, c1] = S[i]!; return mix(resolve(c0, p), resolve(c1, p), (k - o0) / Math.max(1e-6, o1 - o0));
}
const LINE = new Set(["line", "arrow", "scribble", "underline", "circleMark", "arc", "ring", "check", "cross", "wave", "plus"]);
/** 画面の1点の、その物より下にある地の色。写真の上など、決められない時は null */
export function groundAt(p: Project, i: number, t: number, x: number, y: number, before?: Layer, gk?: number): RGBA | null {
  const s = p.scenes[i]!, bg = s.bg ?? "$bg"; let g: RGBA | null = over(WHITE, fillAt(bg, x / p.w, y / p.h, p.palette));
  for (const l of drawn(s, t)) {
    if (l === before) break; if (l.hidden || l.clean || l.parent || (l.blend && l.blend !== "normal") || ["text", "adjust", "particles", "swarm", "viz", "chart", "solid"].includes(l.type)) continue;
    const [a, b] = [l.start ?? 0, l.end ?? s.dur]; if (t < a || t > b) continue; const u = t - a, op = val(l.opacity, u, 1); if (op < 0.04) continue;
    if (l.type === "gen") { if (op >= 0.5 && l.colors?.length) { const c = (l.gen === "radial" && l.colors.length > 2 ? l.colors.slice(1) : l.colors).map((q) => resolve(q, p.palette)); g = over(g ?? WHITE, gk === undefined ? c.reduce((m, q, k) => mix(m, q, 1 / (k + 1))) : c[gk % c.length]!, op); } continue; }
    const P = guess(p, s, l, t, t); if (!P) continue; const q = inQuad(P, x, y); if (!q) continue;
    if (l.type === "image") { if (l.fit === "contain") { if (l.frame === "card") g = over(g ?? WHITE, resolve(l.frameColor ?? "#ffffff", p.palette), op); } else if (op > 0.3) g = null; continue; }
    if (l.type !== "shape" || l.repeat || LINE.has(l.shape)) continue; if (l.shape !== "rect" && Math.hypot(q[0] - 0.5, q[1] - 0.5) > (l.shape === "ellipse" ? 0.5 : 0.36)) continue;
    const f = l.fill === undefined ? "$a" : l.fill; if (!f) continue; const c = fillAt(f, q[0], q[1], p.palette), k = c[3] * op; if (g) g = over(g, c, op); else if (k > 0.8) g = over(WHITE, c, 1);
  }
  return g;
}
const TOK = ["$a", "$b", "$c", "$d"];
/** 字の色だけを見直す。地の色と会社の色はそのまま残し、読めない字を、読める色に替える */
export function readable(p: Project, i: number): Scene {
  const s = p.scenes[i]!, pal = p.palette, U = Math.min(p.w, p.h);
  return { ...s, layers: s.layers.map((l0) => {
    if (l0.tag === "wall" || l0.hidden) return l0; const l = l0 as Layer;
    if (l.type === "chart") { const G = groundAt(p, i, s.dur * 0.6, val(l.x, s.dur * 0.6, p.w / 2), val(l.y, s.dur * 0.6, p.h / 2), l); if (!G) return l; const ink = l.ink ?? "$fg", hi = l.hi ?? "$a", c = { ...l }; if (worst(resolve(ink, pal), [G]) < 4) c.ink = pickText([G], pal); if (typeof hi === "string" && worst(resolve(hi, pal), [G]) < 1.7) c.hi = TOK.find((q) => worst(resolve(q, pal), [G]) >= 2.2) ?? pickText([G], pal); return c; }
    // 立体と地が同じ色で、形が見えなくなる時
    if (l.type === "solid" && l.colors?.length && !["chrome", "gold", "glass", "holo"].includes(l.mat ?? "")) { const G = groundAt(p, i, s.dur * 0.6, val(l.x, s.dur * 0.6, p.w / 2), val(l.y, s.dur * 0.6, p.h / 2), l); if (!G || contrast(resolve(l.colors[0]!, pal), G) >= 1.8) return l; const cs = [...l.colors.slice(1), ...TOK, "$bg"], c = cs.find((q) => contrast(resolve(q, pal), G) >= 2.2) ?? cs.find((q) => contrast(resolve(q, pal), G) >= 1.8); return c ? { ...l, colors: [c, ...l.colors.slice(1).map((q) => (q === c ? l.colors![0]! : q))] } : l; }
    if (l.type !== "text" || faint(l) || typeof l.color !== "string" || isKeyed(l.color as never)) return l;
    // 点いたり消えたりする字は、いちばんはっきり出ている時の地で見る
    const [a, b] = shown(p, i, l), op = (q: number): number => val(l.opacity, Math.max(0, q - (l.start ?? 0)), 1), t = isKeyed(l.opacity as never) ? Array.from({ length: 25 }, (_, k) => a + ((b - a) * (k + 0.5)) / 25).reduce((m, q) => (op(q) > op(m) + 0.05 ? q : m), a + (b - a) * 0.55) : a + (b - a) * 0.55, P = guess(p, s, l, t, t); if (!P) return l;
    const box = l.box?.color ? over(WHITE, resolve(l.box.color, pal)) : null, at = (u: number, v: number): [number, number] => [0, 1].map((k) => (P[0]![k]! * (1 - u) + P[1]![k]! * u) * (1 - v) + (P[3]![k]! * (1 - u) + P[2]![k]! * u) * v) as [number, number];
    const ring = l.curve?.type === "circle" ? l.curve.r : 0, G = box ? [box] : ([[0.5, 0.5], [0.14, 0.5], [0.86, 0.5]] as const).map(([u, v], j) => { const m = at(0.5, 0.5), [x, y] = ring ? [m[0] + [0, -ring, ring][j]!, m[1] - (j ? 0 : ring)] : at(u, v); return groundAt(p, i, t, Math.max(1, Math.min(p.w - 1, x)), Math.max(1, Math.min(p.h - 1, y)), l); }).filter((g): g is RGBA => !!g); if (!G.length) return l;
    const small = val(l.size, t, 80) < U * 0.05, need = small ? 4.3 : 3, st = l.stroke && !l.stroke.only ? over(G[0]!, resolve(l.stroke.color, pal)) : null, ok = (c: Color, n = need): boolean => { const q = resolve(c, pal), w = worst(q, G); return (w >= n && !sinks(q, G, pal)) || (w >= 3 && seen(q, G) >= 58) || (!!st && contrast(q, st) >= n); }, o: TextLayer = { ...l }; let n = 0;
    if (l.stroke?.only) { if (worst(resolve(l.stroke.color, pal), G) < 2) { o.stroke = { ...l.stroke, color: pickText(G, pal) }; n++; } } else if (!ok(l.color)) { o.color = pickText(G, pal); n++; }
    // 縁取りが字と同じ色になって、つぶれるのを防ぐ
    if (l.stroke && !l.stroke.only && st && contrast(over(G[0]!, resolve(o.color as string, pal)), st) < 2.2) { o.stroke = { ...l.stroke, color: pickText([over(WHITE, resolve(o.color as string, pal))], pal) }; n++; }
    // 強調の色。読めない時と、ほかの字と同じ色になって強調が消える時に、会社の別の色（足りなければ、その濃淡）へ
    if (l.em?.color && typeof l.em.color === "string") { const base = resolve(o.color as string, pal), GE = st ? [over(G[0]!, resolve(o.stroke!.color, pal))] : G, ok2 = (c: Color, n: number): boolean => worst(resolve(c, pal), GE) >= n, nd = small ? 4 : 3, near = (c: RGBA): boolean => Math.hypot(c[0] - base[0], c[1] - base[1], c[2] - base[2]) < 70, mk = typeof l.em.marker === "string" ? over(G[0]!, resolve(l.em.marker, pal)) : null; if (mk) { if (contrast(resolve(l.em.color, pal), mk) < nd) { o.em = { ...l.em, color: pickText([mk], pal) }; n++; } } else if (!ok2(l.em.color, small ? 3.6 : 2.5) || near(resolve(l.em.color, pal))) { const c = [...TOK.filter((q) => ok2(q, nd)).map((q) => [q, sat(resolve(q, pal))] as const), ...shades(p.brand, GE, nd)].filter(([q]) => !near(resolve(q, pal))).sort((x, y) => y[1] - x[1])[0]?.[0]; o.em = { ...l.em, color: c ?? (o.color as string) }; n++; } }
    else if (typeof l.em?.marker === "string" && contrast(resolve(o.color as string, pal), over(G[0]!, resolve(l.em.marker, pal))) < (small ? 4 : 3)) { o.em = { ...l.em, color: pickText([over(G[0]!, resolve(l.em.marker, pal))], pal) }; n++; }
    return n ? o : l;
  }) };
}
/** 会社の色を、地の上で読める濃さまで動かした物 */
const shades = (b: Brand | undefined, G: RGBA[], need: number): (readonly [string, number])[] => (b ? [b.colors.accent, b.colors.sub, b.colors.main] : []).flatMap((h) => { if (!h) return []; const L = lum(rgb(h)), up = G.reduce((a, g) => a + lum(g), 0) / G.length < 0.2; for (let i = 1; i < 14; i++) { const q = toLum(h, up ? Math.min(0.9, L + i * 0.05) : Math.max(0, L - i * 0.03)); if (worst(rgb(q), G) >= need) return [[q, sat(rgb(q)) - Math.abs(lum(rgb(q)) - L) * 1.5] as const]; } return []; }).sort((x, y) => y[1] - x[1]);
const pickText = (G: RGBA[], p: Palette): Color => (sinks(resolve("$fg", p), G, p) ? lift(G, p) : ["$fg", "$bg", "#ffffff", "#000000"].reduce((a, c, i) => (worst(resolve(c, p), G) > worst(resolve(a, p), G) * (i === 3 ? 1.6 : 1.12) ? c : a)));

/* ---------- ロゴ ---------- */
/** その地の上で、ロゴがそのまま見えるか。いちばん多い色がはっきり見え、ほかの色も消えない事 */
export function logoFits(a: LogoArt, G: RGBA | null): boolean {
  if (!G || !a.inks?.length || a.back) return false; const big = Math.max(...a.inks.map(([, k]) => k)); return a.inks.every(([c, k]) => contrast(rgb(c), G) >= (k >= big * 0.6 ? 2.4 : k > 0.06 ? 1.5 : 1));
}
export interface Mark { art: LogoArt; plate: string | null }
/** 地に合わせて、ロゴの版と、下に敷く札の色を決める。ロゴの色と形は変えない */
export function logoOn(b: Brand, pal: Palette, G: (RGBA | null)[]): Mark {
  const L = b.logo!, fit = (a: LogoArt | undefined) => !!a && G.every((g) => logoFits(a, g)); if (fit(L)) return { art: L, plate: null }; if (fit(L.light)) return { art: L.light!, plate: null };
  if (L.back) return { art: L, plate: L.back }; const plate = ["#ffffff", b.colors.paper ?? "#ffffff", hex(resolve("$fg", pal)).slice(0, 7), hex(resolve("$bg", pal)).slice(0, 7), "#111111"].find((c) => logoFits(L, rgb(c))) ?? "#ffffff"; return { art: L, plate };
}
/** 決まった広さに、縦横の比を保って収める */
export const logoSize = (a: LogoArt, area: number, maxW: number, maxH: number): [number, number] => { const r = a.w / Math.max(1, a.h), w = Math.sqrt(area * r), k = Math.min(1, maxW / w, maxH / (w / r)); return [w * k, (w / r) * k]; };
/** ロゴのまわりに空ける余白 */
export const clear = (w: number, h: number): number => Math.max(Math.min(w, h) * 0.32, Math.max(w, h) * 0.05);
type Rect = [number, number, number, number];
const memo = new WeakMap<Project, { layers: Layer[]; notes: string[]; at: Corner | null; boxes: Rect[] }>();
const LOOKS = Array.from({ length: 14 }, (_, k) => 0.05 + k * 0.071);
/** すみに出すロゴ。どの場面でも同じすみに置き、字や主役と重なる場面では出さない */
export function logoMarks(p: Project): { layers: Layer[]; notes: string[]; at: Corner | null; boxes: Rect[] } {
  const hit = memo.get(p); if (hit) return hit; const none = { layers: [], notes: [], at: null, boxes: [] }, done = (r: { layers: Layer[]; notes: string[]; at: Corner | null; boxes: Rect[] }) => { memo.set(p, r); return r; };
  const b = p.brand, L = b?.logo; if (!b || !L || !p.scenes.length || !p.assets.some((a) => a.id === L.src)) return done(none);
  const n = p.scenes.length, own = (s: Scene) => s.layers.some((l) => l.clean && l.type === "image" && (l.src === L.src || l.src === L.light?.src)), want = p.scenes.flatMap((s, i) => ((s.logo ?? (L.show === "all" || (L.show === "ends" && i === 0) || (L.show !== "none" && i === n - 1))) && !own(s) ? [i] : [])); if (!want.length) return done(none);
  const U = Math.min(p.w, p.h), tall = p.h / p.w > 1.5, [w, h] = logoSize(L, (U * 0.105 * L.size) ** 2, p.w * 0.3 * Math.min(1.3, L.size), U * 0.13 * L.size), c = clear(w, h), mx = U * 0.045 + c, my = tall ? p.h * 0.1 : U * 0.045 + c, // 上下の黒い帯（映画の作風）をまたがないように、帯の内側へ
    bar = (top: boolean): number => Math.max(0, ...want.flatMap((i) => p.scenes[i]!.layers.flatMap((l) => { if (l.type !== "shape" || l.shape !== "rect" || typeof l.w !== "number" || typeof l.h !== "number" || l.w < p.w * 0.99 || l.h > p.h * 0.25 || typeof l.y !== "number") return []; const a = l.y - l.h / 2, b = l.y + l.h / 2; return top ? (a <= 1 ? [b] : []) : b >= p.h - 1 ? [p.h - a] : []; }))), bt = bar(true), bb = bar(false),
    rect = (k: Corner): Rect => { const x = k[1] === "r" ? p.w - mx - w : mx, y = k[0] === "t" ? my + bt : p.h - (tall ? p.h * 0.17 : my) - bb - h; return [x, y, x + w, y + h]; };
  // 字・主役の物と重なるか（hard）、飾りの形のふちにかかるか（soft）。場面の中で何度か見る
  const hits = (i: number, k: Corner, soft = false): boolean => { const s = p.scenes[i]!, stage = isStage(s), [x0, y0, x1, y1] = rect(k), R: Rect = [x0 - c, y0 - c, x1 + c, y1 + c]; return s.layers.some((l) => { if (l.hidden || l.tag === "wall" || l.type === "gen" || l.type === "adjust" || val(l.opacity, s.dur / 2, 1) < 0.25) return false; const word = l.type === "text", front = stage && l.z !== undefined && l.depth !== 0 && l.type === "shape" && l.shape === "rect", thing = l.type === "chart" || l.type === "solid" || l.type === "image" || !!l.tag || front; if (word ? soft || faint(l) || !l.text.trim() : soft === thing) return false; if (l.type === "shape" && !l.stroke && (l.fill === null || (typeof l.fill === "string" && resolve(l.fill, p.palette)[3] < 0.07))) return false; const [a, z] = shown(p, i, l); if (z - a < 0.1) return false; return LOOKS.some((u) => { const t = a + (z - a) * u, P = guess(p, s, l, t, t); if (!P) return false; const X = P.map((q) => q[0]), Y = P.map((q) => q[1]), B: Rect = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; // 地の写真や大きな色面の、すっかり中に入るなら重なりと見ない。手前にある物（スマホなど）は、どこにかかっても重なり
      if (!word && !front && B[0] <= R[0] && B[1] <= R[1] && B[2] >= R[2] && B[3] >= R[3]) return false; return B[0] < R[2] && B[2] > R[0] && B[1] < R[3] && B[3] > R[1]; }); }); };
  const busy = (i: number, k: Corner): boolean => hits(i, k), score = (k: Corner): number => want.filter((i) => busy(i, k)).length, soft = (k: Corner): number => want.filter((i) => hits(i, k, true)).length, S0 = [L.at, ...CORNERS.map(([k]) => k).filter((k) => k !== L.at)].map((k) => [k, score(k)] as const), lo = Math.min(...S0.map((q) => q[1])), at = S0[0]![1] === lo ? L.at : S0.filter((q) => q[1] === lo).map(([k]) => [k, soft(k)] as const).reduce((a, q) => (q[1] < a[1] ? q : a))[0], [x0, y0, x1, y1] = rect(at), st = sceneStarts(p), D = duration(p), nm = CORNERS.find(([k]) => k === at)![1], notes: string[] = [], runs: { a: number; b: number; m: Mark }[] = [];
  if (at !== L.at) notes.push(`ロゴ：${CORNERS.find(([k]) => k === L.at)![1]}では字と重なるので、${nm}に置きました`);
  for (const i of want) {
    if (busy(i, at) && p.scenes[i]!.logo !== true) { notes.push(`ロゴ：${i + 1}番目の場面は、字や主役と重なるので出していません（出すなら、その場面に logo: true）`); continue; }
    const s = p.scenes[i]!, G = [0.2, 0.55, 0.9].flatMap((u) => [[x0, y0], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]].flatMap(([x, y]) => [0, 1, 2].map((k) => groundAt(p, i, s.dur * u, x!, y!, undefined, k)))), m = logoOn(b, p.palette, s.layers.some((l) => l.tag === "wall") ? [null] : G), q = runs[runs.length - 1]; if (q && q.b === i - 1 && q.m.art === m.art && q.m.plate === m.plate) q.b = i; else runs.push({ a: i, b: i, m });
  }
  const layers = runs.flatMap((r, j): Layer[] => { const s = r.a ? st[r.a]! : 0.3, e = r.b < n - 1 ? st[r.b + 1]! : D, o = { clean: true, depth: 0, start: +s.toFixed(3), end: r.b < n - 1 ? +e.toFixed(3) : null, in: { type: "fade", dur: 0.35 }, ...(r.b < n - 1 ? { out: { type: "fade", dur: 0.2 } } : {}), locked: true } as const, [aw, ah] = r.m.art === L ? [w, h] : logoSize(r.m.art, w * h, w * 1.15, h * 1.15), X = (x0 + x1) / 2, Y = (y0 + y1) / 2; return [...(r.m.plate ? [{ id: `brandplate_${j}`, type: "shape", shape: "rect", x: X, y: Y, w: aw + c * 2, h: ah + c * 2, r: Math.min(c * 0.6, U * 0.012), fill: r.m.plate, ...o } as unknown as Layer] : []), { id: `brandmark_${j}`, type: "image", src: r.m.art.src, x: X, y: Y, w: aw, h: ah, fit: "contain", ...o } as unknown as Layer]; });
  return done({ layers, notes, at, boxes: [[x0 - c, y0 - c, x1 + c, y1 + c]] });
}
hooks.marks = (p) => (p.brand?.logo ? logoMarks(p).layers : []);
