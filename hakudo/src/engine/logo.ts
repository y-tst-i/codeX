/* ロゴの絵を調べる。どの地の上でなら見えるかを決めるために、使われている色と、背景が透けているかだけを見る（絵は変えない） */
export interface LogoFacts { w: number; h: number; inks: [string, number][]; back?: string }
const hx = (r: number, g: number, b: number): string => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/** 近い色をまとめて、多い順に */
function group(px: [number, number, number, number][]): [string, number][] {
  const G: { r: number; g: number; b: number; n: number }[] = []; let all = 0;
  for (const [r, g, b, n] of px.sort((x, y) => y[3] - x[3])) { all += n; const q = G.find((c) => Math.hypot(c.r - r, c.g - g, c.b - b) < 64); if (q) { q.n += n; } else G.push({ r, g, b, n }); }
  return G.sort((x, y) => y.n - x.n).map((c): [string, number] => [hx(c.r, c.g, c.b), +(c.n / Math.max(1, all)).toFixed(3)]).filter(([, k], i) => !i || k >= 0.03).slice(0, 5);
}
/** 画素（RGBA）から */
export function logoFacts(d: ArrayLike<number>, w: number, h: number): LogoFacts {
  const at = (x: number, y: number): [number, number, number, number] => { const i = (y * w + x) * 4; return [d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!]; }, E: [number, number, number, number][] = [];
  for (let x = 0; x < w; x++) E.push(at(x, 0), at(x, h - 1)); for (let y = 0; y < h; y++) E.push(at(0, y), at(w - 1, y));
  const full = E.filter((c) => c[3] > 245), solid = full.length > E.length * 0.97, m = solid ? ([0, 1, 2].map((k) => full.reduce((a, c) => a + c[k]!, 0) / full.length) as [number, number, number]) : null;
  // 地と接している所の色だけを数える（形の内側にある白い字などは、地の色に左右されない）
  const off = (x: number, y: number): boolean => { if (x < 0 || y < 0 || x >= w || y >= h) return !m; const c = at(x, y); return c[3] < 128 || (!!m && Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2]) < 40); };
  const bins = new Map<number, [number, number, number, number]>(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (off(x, y) || ![[-3, 0], [3, 0], [0, -3], [0, 3]].some(([a, b]) => off(x + a!, y + b!))) continue; const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4), q = bins.get(k); if (q) { const n = q[3]; q[0] = (q[0] * n + c[0]) / (n + 1); q[1] = (q[1] * n + c[1]) / (n + 1); q[2] = (q[2] * n + c[2]) / (n + 1); q[3]++; } else bins.set(k, [c[0], c[1], c[2], 1]); }
  return { w, h, inks: group([...bins.values()]), ...(m ? { back: hx(...m) } : {}) };
}
/** SVG の文字から（画面の無い環境用）。塗りと線に書かれた色を数える */
export function svgFacts(s: string): LogoFacts {
  const root = /<svg[^>]*>/i.exec(s)?.[0] ?? "", vb = /viewBox=["']([^"']+)/i.exec(root)?.[1]?.trim().split(/[\s,]+/).map(Number), n = (k: string) => parseFloat(new RegExp(`\\s${k}=["']([\\d.]+)(?:px)?["']`, "i").exec(root)?.[1] ?? ""), w = vb?.[2] || n("width") || 100, h = vb?.[3] || n("height") || 100;
  const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", red: "#ff0000", blue: "#0000ff", navy: "#000080", green: "#008000", orange: "#ffa500", yellow: "#ffff00", gray: "#808080", grey: "#808080" }, C: [number, number, number, number][] = [];
  const add = (v: string) => { v = (NAMED[v.trim().toLowerCase()] ?? v.trim()); let q = /^#([0-9a-f]{3})$/i.exec(v); if (q) v = "#" + [...q[1]!].map((c) => c + c).join(""); q = /^#([0-9a-f]{6})/i.exec(v); const p = /^rgba?\(([^)]+)/i.exec(v); const c = q ? [0, 2, 4].map((i) => parseInt(q![1]!.slice(i, i + 2), 16)) : p ? p[1]!.split(/[\s,/]+/).map(Number) : null; if (c) C.push([c[0]!, c[1]!, c[2]!, 1]); };
  for (const m of s.matchAll(/(?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*([^"';}>]+)/gi)) if (!/^(none|url|current|inherit|transparent)/i.test(m[1]!.trim())) add(m[1]!);
  const shapes = (s.match(/<(path|rect|circle|ellipse|polygon|text)\b[^>]*>/gi) ?? []), bare = shapes.filter((t) => !/fill\s*[=:]/i.test(t)).length; if (bare && !/<(g|svg)[^>]*fill\s*[=:]/i.test(s) && !/<style/i.test(s)) for (let i = 0; i < bare; i++) C.push([0, 0, 0, 1]);
  return { w, h, inks: group(C) };
}
