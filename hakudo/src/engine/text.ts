import { clamp, ease, prog, val } from "./ease";
import { paint, resolve, css } from "./color";
import { family, fontState, nearWeight, stack } from "./fonts";
import { hash, rng } from "./rng";
import { pointAt, polyOf } from "./path";
import type { Fill, FontSet, Palette, TextAnim, TextCurve, TextLayer } from "./types";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/* ---------- 文字の寸法 ---------- */
interface M { adv: number; lb: number; rb: number; asc: number; desc: number }
const EM = 200;
let mctx: Ctx | null = null;
const mcache = new Map<string, M>();
const kcache = new Map<string, number>();
let epoch = -1;

function measurer(): Ctx {
  if (!mctx) mctx = (typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(8, 8)).getContext("2d") as Ctx;
  if (epoch !== fontState.epoch) { mcache.clear(); kcache.clear(); lcache.clear(); epoch = fontState.epoch; }
  return mctx;
}
function metric(font: string, ch: string): M {
  const k = font + "\u0001" + ch;
  let m = mcache.get(k);
  if (m) return m;
  const c = mctx!;
  c.font = font;
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  const r = c.measureText(ch);
  m = { adv: r.width / EM, lb: -r.actualBoundingBoxLeft / EM, rb: (r.width - r.actualBoundingBoxRight) / EM, asc: r.actualBoundingBoxAscent / EM, desc: r.actualBoundingBoxDescent / EM };
  mcache.set(k, m);
  return m;
}
function kern(font: string, a: string, b: string): number {
  if (!/^[\x21-\x7e\u00a1-\u024f]$/.test(a) || !/^[\x21-\x7e\u00a1-\u024f]$/.test(b)) return 0;
  const k = font + "\u0001" + a + b;
  let v = kcache.get(k);
  if (v === undefined) {
    const c = mctx!;
    c.font = font;
    v = (c.measureText(a + b).width - c.measureText(a).width - c.measureText(b).width) / EM;
    kcache.set(k, v);
  }
  return v;
}

/* ---------- 文節での改行と禁則 ---------- */
const NO_START = /^[、。，．・：；？！!?,.:;゛゜ヽヾゝゞ々ー）］｝〕〉》」』】〙〗)\]}’”ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ％%…‥〜～]/;
const NO_END = /[（［｛〔〈《「『【〘〖(\[{‘“¥￥$＄#]$/;
const PARTICLE = /^[ぁ-ん]{1,3}$/;
let segG: Intl.Segmenter | null = null, segW: Intl.Segmenter | null = null;
export function graphemes(s: string): string[] {
  segG ??= new Intl.Segmenter("ja", { granularity: "grapheme" });
  return Array.from(segG.segment(s), (x) => x.segment);
}
/** 行を分けてよい固まり（文節に近い単位）にする */
export function phrases(s: string): string[] {
  segW ??= new Intl.Segmenter("ja", { granularity: "word" });
  const out: string[] = [];
  for (const { segment: w } of segW.segment(s)) {
    const p = out[out.length - 1];
    const joinable = p !== undefined && !/\s$/.test(p);
    if (joinable && (NO_START.test(w) || NO_END.test(p) || /^\s+$/.test(w)
      || (PARTICLE.test(w) && /[\p{L}\p{N}」』）)]$/u.test(p) && !/[はがをにでともへ、。]$/.test(p.length > 1 ? p : "x"))
      || (/[ァ-ヴー]$/.test(p) && /^[ァ-ヴー]/.test(w)) || (/[0-9０-９.,]$/.test(p) && /^[0-9０-９.,%％]|^[年月日時分秒円万億個本回倍人件社枚分]/.test(w))
      || (/[0-9]$/.test(p) && /^[:：〜~]/.test(w)) || (/[0-9][:：〜~]$/.test(p) && /^[0-9]/.test(w))
      || (/[A-Za-z0-9.'’&@/-]$/.test(p) && /^[A-Za-z0-9.'’&@/-]/.test(w)))) out[out.length - 1] = p + w;
    else out.push(w);
  }
  return out;
}

/* ---------- 組版 ---------- */
export interface Glyph { ch: string; x: number; y: number; w: number; i: number; word: number; line: number; em: boolean; vr: number; font: string; size: number; ox: number; oy: number }
export interface Line { x: number; y: number; w: number; h: number; from: number; to: number }
export interface Layout { glyphs: Glyph[]; lines: Line[]; w: number; h: number; size: number; words: number; vertical: boolean }
const lcache = new Map<string, Layout>();

const isCJK = (c: string) => /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/.test(c);
const V_ROT = /[ー〜～（）［］｛｝〔〕〈〉《》「」『』【】…‥―—–\-=＝:：;；|(){}\[\]<>]/;
const V_TOPR = /[、。，．]/;
const V_SMALL = /[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]/;

interface Run { ch: string; em: boolean }
export function parseEm(s: string): Run[] {
  const out: Run[] = [];
  let em = false;
  const g = graphemes(s);
  for (let i = 0; i < g.length; i++) {
    if (g[i] === "\\" && g[i + 1] === "*") { out.push({ ch: "*", em }); i++; continue; }
    if (g[i] === "*") { em = !em; continue; }
    out.push({ ch: g[i]!, em });
  }
  return out;
}

export function textOf(l: TextLayer, t: number): string {
  if (!l.count || !l.text.includes("{n}")) return l.text;
  const c = l.count;
  const p = Math.min(1, ease(c.ease ?? "outCubic", prog(t, c.delay ?? 0, c.dur ?? 1.4))); // 行き過ぎる動きでも、本当の値は超えない
  const v = c.from + (c.to - c.from) * p;
  let s = v.toFixed(c.dec ?? 0);
  if (c.sep !== false) {
    const [a, b] = s.split(".");
    s = a!.replace(/\B(?=(\d{3})+$)/g, ",") + (b ? "." + b : "");
  }
  return l.text.replace("{n}", s);
}

/** キーで変わる太さを、その時刻の太さに直す */
const fixed = (l: TextLayer, t: number): TextLayer & { vw?: boolean } => (Array.isArray(l.weight) ? { ...l, weight: Math.round(val(l.weight, t, 700) / 5) * 5, vw: true } : l);

export function layoutText(l: TextLayer & { vw?: boolean }, set: FontSet, t: number): Layout {
  measurer(); l = fixed(l, t);
  const raw = textOf(l, t);
  const size = val(l.size, t, 80), ls = val(l.ls, t, 0);
  const key = JSON.stringify([raw, l.font, l.weight, l.vw, size, ls, l.width, l.height, l.fit, l.lh, l.align, l.tsume, l.vertical, l.em?.scale, l.em?.weight, l.em?.font, set, !!l.count]);
  const hit = lcache.get(key);
  if (hit) return hit;
  let out: Layout;
  if (l.fit && (l.width || l.height)) {
    // 幅と高さに収まる一番大きい文字を探す。改行は書いたとおりに保つのを優先し、小さくなりすぎる時だけ折り返す
    const hard = raw.split("\n").length, search = (one: boolean): Layout => {
      const ok = (o: Layout) => fits(o, l) && (!one || o.lines.length <= hard);
      let lo = 6, hi = size, r = compose(raw, l, set, hi, ls);
      if (ok(r)) return r;
      for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2, o = compose(raw, l, set, mid, ls); if (ok(o)) { lo = mid; r = o; } else hi = mid; }
      return ok(r) ? r : compose(raw, l, set, lo, ls);
    };
    const kept = search(true);
    out = kept.size >= size * 0.62 || kept.lines.length === hard && raw.length <= 6 ? kept : search(false);
  } else out = compose(raw, l, set, size, ls);
  if (lcache.size > 600) lcache.clear();
  lcache.set(key, out);
  return out;
}
const natural = (o: Layout) => o.lines.reduce((m, x) => Math.max(m, o.vertical ? x.h : x.w), 0);
function fits(o: Layout, l: TextLayer): boolean {
  if (o.vertical) return (!l.height || natural(o) <= l.height + 0.5) && (!l.width || o.w <= l.width + 0.5);
  return (!l.width || natural(o) <= l.width + 0.5) && (!l.height || o.h <= l.height + 0.5);
}

/** 折り返した時に最後の行だけ短くならないよう、行数を変えずに幅を詰める */
function compose(raw: string, l: TextLayer, set: FontSet, size: number, ls: number): Layout {
  const a = compose0(raw, l, set, size, ls), lim = l.vertical ? l.height : l.width, hard = raw.split("\n").length;
  if (!lim || a.lines.length === hard || a.lines.length > 5 || hard > 1) return a;
  let lo = lim * 0.45, hi = lim, best = 0;
  for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, b = compose0(raw, l, set, size, ls, m); if (b.lines.length === a.lines.length) { hi = m; best = m; } else lo = m; }
  return best ? compose0(raw, l, set, size, ls, best + 1) : a;
}
function compose0(raw: string, l: TextLayer, set: FontSet, size: number, ls: number, tight = 0): Layout {
  const fam = family(l.font, set);
  const baseW = (l.weight as number | undefined) ?? (l.font === "$head" ? set.headWeight ?? 900 : set.bodyWeight ?? 500), vw = (l as { vw?: boolean }).vw;
  const emFam = l.em?.font ? family(l.em.font, set) : fam;
  const f0 = `${nearWeight(fam, baseW, vw)} ${EM}px ${stack(fam)}`;
  const f1 = `${nearWeight(emFam, l.em?.weight ?? baseW, vw && !l.em?.weight)} ${EM}px ${stack(emFam)}`;
  const emS = l.em?.scale ?? 1;
  const ts = l.tsume ?? 0.55;
  const lh = l.lh ?? (l.vertical ? 1.5 : 1.25);
  const V = !!l.vertical;
  const limit = tight || (V ? l.height ?? 0 : l.width ?? 0);
  const digit = l.count ? Math.max(..."0123456789".split("").map((d) => metric(f0, d).adv)) : 0;

  interface G { ch: string; em: boolean; adv: number; dx: number; word: number; font: string; s: number }
  const lines: { g: G[]; len: number }[] = [];
  let word = 0;
  for (const para of raw.split("\n")) {
    const runs = parseEm(para);
    const plain = runs.map((r) => r.ch).join("");
    // 固まりごとに寸法を出す
    const chunks: G[][] = [];
    let ri = 0;
    for (const ph of phrases(plain)) {
      const arr: G[] = [];
      for (const ch of graphemes(ph)) {
        const r = runs[ri++]!;
        const font = r.em ? f1 : f0, s = r.em ? emS : 1;
        const m = metric(font, ch);
        let adv = m.adv, dx = 0;
        if (V) {
          const up = !isCJK(ch) || V_ROT.test(ch);
          adv = up ? Math.max(0.3, m.adv) : /[、。]/.test(ch) ? 0.62 : V_SMALL.test(ch) ? 1 - 0.18 * ts : 1 - ts * Math.max(0, Math.min(0.16, 1 - (m.asc + m.desc)) - 0.06);
        } else if (ch === "\u3000") adv = 1;
        else if (isCJK(ch) && ts > 0) {
          // 左右の空きを詰める。0.045em は必ず残す
          const L = Math.max(0, m.lb - 0.045) * ts, R = Math.max(0, m.rb - 0.045) * ts;
          adv -= L + R; dx = -L;
        } else if (digit && /\d/.test(ch)) { dx = (digit - m.adv) / 2; adv = digit; }
        arr.push({ ch, em: r.em, adv: adv * s, dx: dx * s, word, font, s });
      }
      word++;
      chunks.push(arr);
    }
    const width = (g: G[]) => {
      let w = 0;
      for (let i = 0; i < g.length; i++) {
        const a = g[i]!;
        w += a.adv + ls + (!V && i + 1 < g.length ? kern(a.font, a.ch, g[i + 1]!.ch) * a.s : 0);
      }
      return (w - (g.length ? ls : 0)) * size;
    };
    let cur: G[] = [];
    const flush = () => {
      while (cur.length && /^\s$/.test(cur[cur.length - 1]!.ch) && cur[cur.length - 1]!.ch !== "\u3000") cur.pop();
      lines.push({ g: cur, len: width(cur) });
      cur = [];
    };
    for (const ch of chunks) {
      if (limit && cur.length && width([...cur, ...ch.filter((g, i) => !(i === ch.length - 1 && /^\s$/.test(g.ch)))]) > limit + 0.5) flush();
      if (limit && width(ch) > limit) {
        // 1つの固まりが行より長い時だけ、字の間で折る（禁則つき）
        for (const g of ch) {
          if (cur.length && width([...cur, g]) > limit && !NO_START.test(g.ch) && !NO_END.test(cur[cur.length - 1]!.ch)) flush();
          cur.push(g);
        }
      } else cur.push(...ch);
    }
    flush();
  }

  const glyphs: Glyph[] = [], L: Line[] = [];
  const longest = lines.reduce((m, x) => Math.max(m, x.len), 0);
  const step = lh * size;
  let W: number, H: number;
  if (V) { H = l.height && !l.fit ? l.height : longest; W = Math.max(size, step * lines.length - (lh - 1) * size); }
  else { W = l.width || longest; H = Math.max(size, step * lines.length); }
  // 大きくした強調がある行は、上の行に重ならないように下げる
  const drop: number[] = []; let dy = 0;
  if (!V) { for (const ln of lines) { dy += 0.8 * size * Math.max(0, ...ln.g.map((g) => g.s - 1)); drop.push(dy); } H += dy; }
  let gi = 0;
  lines.forEach((ln, li) => {
    const from = gi;
    if (V) {
      // 右の行から左へ
      const cx = W - size / 2 - li * step;
      let y = l.align === "center" ? (H - ln.len) / 2 : l.align === "right" ? H - ln.len : 0;
      L.push({ x: cx - size / 2, y, w: size, h: ln.len, from, to: from + ln.g.length });
      for (const g of ln.g) {
        const fs = size * g.s, m = metric(g.font, g.ch);
        const rot = !isCJK(g.ch) || V_ROT.test(g.ch);
        const a = (g.adv + ls) * size;
        if (rot) glyphs.push({ ch: g.ch, x: cx - 0.36 * fs, y, w: g.adv * size, i: gi++, word: g.word, line: li, em: g.em, vr: 1, font: g.font, size: fs, ox: cx, oy: y + (g.adv * size) / 2 });
        else {
          const shift = V_TOPR.test(g.ch) ? 0.56 : V_SMALL.test(g.ch) ? 0.1 : 0;
          const up = V_TOPR.test(g.ch) ? 0.55 : V_SMALL.test(g.ch) ? 0.08 : 0;
          const base = y + (g.adv * size) / 2 + ((m.asc - m.desc) / 2) * fs;
          glyphs.push({ ch: g.ch, x: cx - (m.adv * fs) / 2 + shift * fs, y: (up ? y + 0.88 * fs - up * fs + (g.adv - 1) * fs * 0.5 : base), w: g.adv * size, i: gi++, word: g.word, line: li, em: g.em, vr: 0, font: g.font, size: fs, ox: cx, oy: y + (g.adv * size) / 2 });
        }
        y += a;
      }
    } else {
      let x = l.align === "center" ? (W - ln.len) / 2 : l.align === "right" ? W - ln.len : 0;
      const top = li * step + drop[li]!;
      const base = top + (step - size) / 2 + 0.875 * size;
      L.push({ x, y: top + (step - size) / 2, w: ln.len, h: size, from, to: from + ln.g.length });
      ln.g.forEach((g, i) => {
        const fs = size * g.s;
        glyphs.push({ ch: g.ch, x: x + g.dx * size, y: base, w: g.adv * size, i: gi++, word: g.word, line: li, em: g.em, vr: 0, font: g.font, size: fs, ox: x + (g.adv * size) / 2, oy: base - 0.37 * size });
        x += (g.adv + ls + (i + 1 < ln.g.length ? kern(g.font, g.ch, ln.g[i + 1]!.ch) * g.s : 0)) * size;
      });
    }
  });
  return { glyphs, lines: L, w: W, h: H, size, words: word, vertical: V };
}

/* ---------- 文字の動き ---------- */
interface S { dx: number; dy: number; sx: number; sy: number; rot: number; a: number; blur: number; clip: boolean; ch?: string; pivot: "c" | "b"; split: number; outline: number; vis: boolean; lf: number }
const rest = (): S => ({ dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, a: 1, blur: 0, clip: false, pivot: "c", split: 0, outline: 0, vis: true, lf: 0 });
const SCR = "アカサタナハマヤラワ01374589ABCDEFHKLMNRSTXZ＃＋／：".split("");

export function ranks(n: number, order: TextAnim["order"], seed: number): number[] {
  const r = Array.from({ length: n }, (_, i) => i);
  if (order === "rev") return r.map((i) => n - 1 - i);
  if (order === "center") return r.map((i) => Math.abs(i - (n - 1) / 2));
  if (order === "edge") return r.map((i) => (n - 1) / 2 - Math.abs(i - (n - 1) / 2));
  if (order === "random") {
    const g = rng(seed), o = [...r];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(g() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!]; }
    const out = new Array<number>(n);
    o.forEach((x, i) => { out[x] = i; });
    return out;
  }
  return r;
}
const DEF: Partial<Record<TextAnim["type"], { by: TextAnim["by"]; dur: number; gap: number; ease: TextAnim["ease"] }>> = {
  fade: { by: "char", dur: 0.5, gap: 0.03, ease: "out" }, rise: { by: "char", dur: 0.6, gap: 0.028, ease: "outQuint" }, drop: { by: "char", dur: 0.6, gap: 0.028, ease: "outQuint" },
  maskUp: { by: "char", dur: 0.7, gap: 0.024, ease: "outExpo" }, maskDown: { by: "char", dur: 0.7, gap: 0.024, ease: "outExpo" }, maskSide: { by: "line", dur: 0.7, gap: 0.09, ease: "outExpo" },
  blur: { by: "char", dur: 0.8, gap: 0.035, ease: "outCubic" }, pop: { by: "char", dur: 0.45, gap: 0.03, ease: "outBack" }, type: { by: "char", dur: 0.01, gap: 0.055, ease: "linear" },
  scramble: { by: "char", dur: 0.5, gap: 0.035, ease: "linear" }, tracking: { by: "all", dur: 1.1, gap: 0, ease: "outExpo" }, flip: { by: "char", dur: 0.6, gap: 0.03, ease: "outBack" },
  rotate: { by: "char", dur: 0.7, gap: 0.03, ease: "outExpo" }, stamp: { by: "char", dur: 0.22, gap: 0.09, ease: "inCubic" }, wave: { by: "char", dur: 0.8, gap: 0.04, ease: "spring" },
  stretch: { by: "char", dur: 0.6, gap: 0.03, ease: "outExpo" }, slide: { by: "line", dur: 0.7, gap: 0.08, ease: "outExpo" }, split: { by: "all", dur: 0.7, gap: 0.05, ease: "outExpo" },
  random: { by: "char", dur: 0.9, gap: 0.02, ease: "outExpo" }, outline: { by: "char", dur: 0.8, gap: 0.03, ease: "linear" }, elastic: { by: "char", dur: 1, gap: 0.035, ease: "outElastic" }
};
export function animLength(a: TextAnim | undefined, units: number): number {
  if (!a || a.type === "none") return 0;
  const d = DEF[a.type]!;
  return (a.delay ?? 0) + (a.dur ?? d.dur) + (a.gap ?? d.gap) * Math.max(0, units - 1);
}
function apply(s: S, a: TextAnim, p: number, dir: 1 | -1, size: number, step: number, seed: number, V: boolean, t: number): void {
  const d = DEF[a.type]!, k = a.amt ?? 1;
  const e = dir === 1 ? ease(a.ease ?? d.ease, p) : 1 - ease(a.ease ?? "inCubic", 1 - p);
  const q = 1 - e;
  if (dir === 1 && p <= 0 && a.type !== "tracking") { s.vis = false; return; }
  if (dir === -1 && p <= 0) { s.vis = false; return; }
  const quick = clamp(p * 3);
  switch (a.type) {
    case "fade": s.a *= clamp(e); break;
    case "rise": s.dy += dir * q * size * 0.55 * k; s.a *= quick; break;
    case "drop": s.dy -= dir * q * size * 0.55 * k; s.a *= quick; break;
    case "maskUp": if (V) s.dx += dir * q * step * 1.02; else s.dy += dir * q * step * 1.02; s.clip = true; break;
    case "maskDown": if (V) s.dx -= dir * q * step * 1.02; else s.dy -= dir * q * step * 1.02; s.clip = true; break;
    case "maskSide": s.lf = -dir * q; s.clip = true; break;
    case "blur": s.blur += Math.abs(q) * size * 0.28 * k; s.a *= clamp(e); s.sx *= 1 + q * 0.14 * k; s.sy *= 1 + q * 0.14 * k; break;
    case "pop": s.sx *= Math.max(0, e); s.sy *= Math.max(0, e); break;
    case "type": break;
    case "scramble": if (p < 1) { s.ch = SCR[Math.floor(hash(Math.floor(t * 18) * 31 + seed, 5) * SCR.length)]; s.a *= 0.35 + 0.65 * p; } break;
    case "tracking": s.a *= clamp(e * 1.3); s.split = -q * 0.5 * k; break;
    case "flip": s.sy *= e; s.a *= quick; s.pivot = "c"; break;
    case "rotate": s.rot += dir * q * 0.9 * k; s.dy += dir * q * size * 0.7 * k; s.a *= quick; s.pivot = "b"; break;
    case "stamp": s.sx *= 1 + q * 1.4 * k; s.sy *= 1 + q * 1.4 * k; s.a *= clamp(p * 2); break;
    case "wave": s.dy += dir * q * size * 0.9 * k; s.a *= quick; break;
    case "stretch": s.sy *= Math.max(0.001, dir === 1 ? e : e) * (1 + q * 0.6 * k); s.sx *= 1 - q * 0.45 * k; s.pivot = "b"; break;
    case "slide": if (V) s.dy += dir * q * size * 2.4 * k; else s.dx += dir * q * size * 2.4 * k; s.a *= quick; break;
    case "split": s.split = dir * q * k; s.a *= quick; break;
    case "random": { const an = hash(seed, 3) * 6.283; s.dx += Math.cos(an) * q * size * 1.6 * k; s.dy += Math.sin(an) * q * size * 1.6 * k; s.rot += (hash(seed, 4) - 0.5) * q * 3 * k; s.a *= quick; break; }
    case "outline": s.outline = p; break;
    case "elastic": s.sx *= Math.max(0, e); s.sy *= Math.max(0, e); break;
  }
}

/** 文字を沿わせる線。s は行の真ん中からの距離（px）。返すのは箱の真ん中を原点にした位置 */
function curveOf(c: TextCurve, L: Layout, t: number): { at: (s: number) => { x: number; y: number; a: number }; len: number } {
  const off = val(c.off, t, 0), flow = (c.speed ?? 0) * t * L.size;
  if (c.type === "circle") { const r = c.r ?? (L.w + L.size * 0.4) / (Math.PI * 2), len = Math.PI * 2 * r; return { len, at: (s) => { const a = (s + flow) / r + off * Math.PI * 2; return { x: Math.sin(a) * r, y: -Math.cos(a) * r, a }; } }; }
  if (c.type === "wave") { const A = val(c.amt, t, 0.5) * L.size, k = ((c.n ?? 1.5) * Math.PI * 2) / Math.max(1, L.w), ph = off * Math.PI * 2 + (c.speed ?? 0) * t * 2; return { len: L.w * 1.6, at: (s) => ({ x: s, y: Math.sin(s * k + ph) * A, a: Math.atan(Math.cos(s * k + ph) * A * k) }) }; }
  if (c.type === "path") { const P = polyOf(c.d || "M-400 0L400 0"); return { len: P.L, at: (s) => pointAt(P, (c.fill ? ((((s + flow) / P.L + off) % 1) + 1) % 1 : s / P.L + 0.5 + off + flow / P.L)) }; }
  const b = val(c.amt, t, 0.5) * Math.PI; if (Math.abs(b) < 1e-3) return { len: L.w, at: (s) => ({ x: s, y: 0, a: 0 }) };
  // 弓なり。両端と真ん中の高さの平均が元の行に来るように置く
  const r = L.w / b, sag = r * (1 - Math.cos(b / 2)); return { len: L.w, at: (s) => { const a = (s + flow) / r + off * Math.PI * 2; return { x: Math.sin(a) * r, y: r * (1 - Math.cos(a)) - sag * 0.5, a }; } };
}

/** 文字を描く。ctx は「箱の左上が原点」になっている前提 */
export function drawText(ctx: Ctx, l: TextLayer, pal: Palette, set: FontSet, t: number, life: number, seed: number, shift = 0): void {
  l = fixed(l, t);
  const L = layoutText(l, set, t);
  if (!L.glyphs.length) return;
  const cv = l.curve ? curveOf(l.curve, L, t) : null;
  if (cv && l.curve!.fill && !shift && l.curve!.type !== "arc") { const w = L.w + L.size * 0.35, n = Math.min(24, Math.max(1, Math.floor((cv.len + w * 0.12) / w))), gap = l.curve!.type === "wave" ? w : cv.len / n; for (let i = 1; i < n; i++) drawText(ctx, l, pal, set, t, life, seed, i * gap); }
  const { size, glyphs } = L;
  const step = (l.lh ?? (l.vertical ? 1.5 : 1.25)) * size;
  const unitOf = (a: TextAnim | undefined, g: Glyph): number => {
    const by = a?.by ?? DEF[a?.type ?? "fade"]?.by ?? "char";
    return by === "char" ? g.i : by === "word" ? g.word : by === "line" ? g.line : 0;
  };
  const count = (a: TextAnim | undefined): number => {
    const by = a?.by ?? DEF[a?.type ?? "fade"]?.by ?? "char";
    return by === "char" ? glyphs.length : by === "word" ? L.words : by === "line" ? L.lines.length : 1;
  };
  const I = l.tin && l.tin.type !== "none" ? l.tin : undefined, O = l.tout && l.tout.type !== "none" ? l.tout : undefined;
  const nI = count(I), nO = count(O);
  const rI = I ? ranks(nI, I.order, seed) : [], rO = O ? ranks(nO, O.order, seed + 9) : [];
  const oLen = O ? animLength({ ...O, delay: 0 }, nO) : 0;
  const oStart = life - oLen - (O?.delay ?? 0);
  const st = glyphs.map((g): S => {
    const s = rest();
    if (I) {
      const d = DEF[I.type]!, u = unitOf(I, g);
      apply(s, I, prog(t, (I.delay ?? 0) + rI[u]! * (I.gap ?? d.gap), I.dur ?? d.dur), 1, size, step, seed + u * 7, L.vertical, t);
    }
    if (O && s.vis) {
      const d = DEF[O.type]!, u = unitOf(O, g);
      const p = prog(t, oStart + rO[u]! * (O.gap ?? d.gap), O.dur ?? d.dur);
      if (p > 0) apply(s, O, 1 - p, -1, size, step, seed + u * 7, L.vertical, t);
    }
    return s;
  });

  // 語・行・全体で動かす時は、字ごとではなく、かたまりの真ん中から大きさを変える
  for (const [A, on] of [[I, true], [O, !!O && t > oStart]] as const) {
    if (!A || !on || (A.by ?? DEF[A.type]!.by) === "char") continue;
    const m = new Map<number, [number, number, number, number]>();
    for (const g of glyphs) { const u = unitOf(A, g), q = m.get(u); if (q) { q[0] = Math.min(q[0], g.ox); q[1] = Math.max(q[1], g.ox); q[2] = Math.min(q[2], g.oy); q[3] = Math.max(q[3], g.oy); } else m.set(u, [g.ox, g.ox, g.oy, g.oy]); }
    glyphs.forEach((g, i) => { const s = st[i]!, q = m.get(unitOf(A, g))!; if (s.vis && s.pivot === "c") { s.dx += (g.ox - (q[0] + q[1]) / 2) * (s.sx - 1); s.dy += (g.oy - (q[2] + q[3]) / 2) * (s.sy - 1); } });
    break;
  }

  const W = l.tloop;
  if (W) glyphs.forEach((g, i) => {
    const s = st[i]!, a = W.amt ?? 1, sp = W.speed ?? 1; if (!s.vis) return;
    if (W.type === "wave") { const q = Math.sin(t * sp * 4 - g.i * (W.gap ?? 0.62)); s.dy -= q * size * 0.3 * a; s.sy *= 1 + 0.05 * Math.max(0, q) * a; }
    else if (W.type === "boil") { const f = Math.floor(t * 8 * sp); s.dx += (hash(f * 7 + g.i, 11) - 0.5) * size * 0.05 * a; s.dy += (hash(f * 7 + g.i, 12) - 0.5) * size * 0.05 * a; s.rot += (hash(f * 7 + g.i, 13) - 0.5) * 0.1 * a; }
    else { const T = Math.max(1.2, glyphs.length * (W.gap ?? 0.09) + 0.9), q = (((t * sp - g.i * (W.gap ?? 0.09)) % T) + T) % T / 0.45; if (q < 1) { s.dy -= Math.sin(q * Math.PI) * size * 0.34 * a; const k = q < 0.12 || q > 0.88 ? 0.86 : 1.07; s.sy *= k; s.sx /= k; s.pivot = "b"; } }
  });
  if (cv) glyphs.forEach((g, i) => {
    // 登場の動きは、線の向きに合わせて回してから足す
    const s = st[i]!, q = cv.at(g.ox - L.w / 2 + shift), n = g.oy - L.h / 2 + s.dy, c = Math.cos(q.a), z = Math.sin(q.a);
    if (s.clip) { s.a *= clamp(1 - Math.abs(L.vertical ? s.dx : s.dy) / step); s.clip = false; }
    const X = L.w / 2 + q.x + c * s.dx - z * n, Y = L.h / 2 + q.y + z * s.dx + c * n; s.dx = X - g.ox; s.dy = Y - g.oy; s.rot += q.a;
  });

  const box = { x: 0, y: 0, w: L.w, h: L.h };
  const col: Fill = l.color ?? "$fg";
  // 帯・マーカーは文字の下
  if (!cv) drawBoxes(ctx, l, L, pal, t, I, rI);

  const place = (g: Glyph, s: S, half: 0 | 1 | -1, f: (ox: number, oy: number) => void) => {
    ctx.save();
    if (s.clip) {
      const ln = L.lines[g.line]!, pad = size * 0.22;
      ctx.beginPath();
      if (L.vertical) ctx.rect(ln.x - pad, ln.y - pad, ln.w + pad * 2, ln.h + pad * 2);
      else ctx.rect(ln.x - pad, ln.y - size * 0.12, ln.w + pad * 2, ln.h + size * 0.28);
      ctx.clip();
      if (s.lf) {
        // 行の長さぶんだけ横（縦組みは縦）へずらす
        const far = L.vertical ? ln.h + pad * 2 : ln.w + pad * 2;
        s = L.vertical ? { ...s, dy: s.dy + s.lf * far } : { ...s, dx: s.dx + s.lf * far };
      }
    }
    let sx = s.split && half === 0 ? 0 : s.split * half * size * 0.9;
    if (s.split < 0 && half === 0) sx = (g.ox - L.w / 2) * -s.split;
    if (half !== 0) {
      const ln = L.lines[g.line]!;
      ctx.beginPath();
      const mid = ln.y + ln.h * 0.52;
      if (half === 1) ctx.rect(-1e4, ln.y - size, 2e4, mid - ln.y + size); else ctx.rect(-1e4, mid, 2e4, size * 2);
      ctx.clip();
    }
    if (s.a < 1) ctx.globalAlpha *= Math.max(0, s.a);
    if (s.blur > 0.3) ctx.filter = `blur(${s.blur.toFixed(2)}px)`;
    const px = g.ox, py = s.pivot === "b" ? g.oy + g.size * 0.37 : g.oy;
    const moved = s.dx || s.dy || sx || s.rot || s.sx !== 1 || s.sy !== 1 || g.vr || l.italic;
    let ox = 0, oy = 0;
    if (moved) {
      ctx.translate(px + s.dx + sx, py + s.dy);
      if (s.rot) ctx.rotate(s.rot);
      ctx.scale(s.sx, s.sy);
      if (l.italic) ctx.transform(1, 0, -Math.tan((l.italic * Math.PI) / 180), 1, 0, 0);
      if (g.vr) { ctx.rotate(Math.PI / 2); ox = 0; oy = 0; } else { ox = px; oy = py; }
    }
    ctx.font = g.font.replace(`${EM}px`, `${g.size}px`);
    f(ox, oy);
    ctx.restore();
  };
  const xy = (g: Glyph, ox: number, oy: number): [number, number] => (g.vr ? [-g.w / 2, 0.36 * g.size] : [g.x - ox, g.y - oy]);
  const each = (f: (g: Glyph, s: S, ox: number, oy: number) => void) => {
    glyphs.forEach((g, i) => {
      const s = st[i]!;
      if (!s.vis || s.a <= 0.002 || /^\s$/.test(g.ch)) return;
      if (s.split > 0 || (s.split < 0 && O && t > oStart)) { place(g, s, 1, (x, y) => f(g, s, x, y)); place(g, s, -1, (x, y) => f(g, s, x, y)); }
      else place(g, s, 0, (x, y) => f(g, s, x, y));
    });
  };
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";

  if (l.extrude) {
    const d = val(l.extrude.depth, t, size * 0.12), a = ((l.extrude.angle ?? 45) * Math.PI) / 180;
    const n = Math.max(1, Math.ceil(d / Math.max(1, size / 90)));
    ctx.fillStyle = css(resolve(l.extrude.color, pal));
    each((g, s, ox, oy) => {
      const [x, y] = xy(g, ox, oy);
      for (let i = n; i > 0; i--) ctx.fillText(s.ch ?? g.ch, x + (Math.cos(a) * d * i) / n, y + (Math.sin(a) * d * i) / n);
    });
  }
  const sw = l.stroke ? val(l.stroke.w, t, 0) : 0;
  if (l.shadow) {
    ctx.save();
    const c = resolve(l.shadow.color, pal);
    // 影だけを描く（本体は画面の外に置く）
    each((g, s, ox, oy) => {
      const [x, y] = xy(g, ox, oy);
      const m = ctx.getTransform();
      const k = Math.hypot(m.a, m.b);
      ctx.shadowColor = css(c); ctx.shadowBlur = (l.shadow!.blur ?? 0) * k;
      ctx.shadowOffsetX = 20000 + (l.shadow!.x ?? 0) * k; ctx.shadowOffsetY = (l.shadow!.y ?? 0) * k;
      ctx.setTransform(m.a, m.b, m.c, m.d, m.e - 20000, m.f);
      ctx.fillStyle = "#000";
      ctx.fillText(s.ch ?? g.ch, x, y);
    });
    ctx.restore();
  }
  if (l.stroke && sw > 0 && !l.stroke.only) {
    ctx.strokeStyle = css(resolve(l.stroke.color, pal)); ctx.lineWidth = sw * 2;
    each((g, s, ox, oy) => { const [x, y] = xy(g, ox, oy); ctx.strokeText(s.ch ?? g.ch, x, y); });
  }
  const emCol = l.em?.color;
  const main = paint(ctx, col, pal, box);
  each((g, s, ox, oy) => {
    const [x, y] = xy(g, ox, oy);
    const c = g.em && emCol ? css(resolve(emCol, pal)) : typeof col === "string" || (!ox && !oy && !g.vr) ? main : paint(ctx, col, pal, { x: -ox, y: -oy, w: L.w, h: L.h });
    if (l.stroke?.only) { ctx.strokeStyle = css(resolve(l.stroke.color, pal)); ctx.lineWidth = sw; ctx.strokeText(s.ch ?? g.ch, x, y); return; }
    ctx.fillStyle = c;
    if (s.outline > 0 && s.outline < 1) {
      const al = ctx.globalAlpha;
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(1, size * 0.012);
      ctx.globalAlpha = al * clamp(s.outline * 3); ctx.strokeText(s.ch ?? g.ch, x, y);
      ctx.globalAlpha = al * clamp((s.outline - 0.5) * 2); ctx.fillText(s.ch ?? g.ch, x, y);
      ctx.globalAlpha = al;
    } else ctx.fillText(s.ch ?? g.ch, x, y);
  });
  // タイプ打ちのカーソル
  if (I?.type === "type") {
    const last = st.reduce((m, s, i) => (s.vis ? i : m), -1);
    const g = glyphs[Math.max(0, last)]!;
    const done = (I.delay ?? 0) + glyphs.length * (I.gap ?? DEF.type?.gap ?? 0.05);
    // 打ち終えたら、少し点滅してから消える
    if (last < glyphs.length - 1 || (t < done + 1.3 && Math.floor(t * 2.2) % 2 === 0)) {
      ctx.fillStyle = main;
      const x = last < 0 ? g.ox - g.w / 2 : g.ox + g.w / 2 + size * 0.06;
      ctx.fillRect(x, L.lines[g.line]!.y + size * 0.02, Math.max(2, size * 0.055), size * 0.96);
    }
  }
}

function drawBoxes(ctx: Ctx, l: TextLayer, L: Layout, pal: Palette, t: number, I: TextAnim | undefined, rI: number[]): void {
  const size = L.size;
  const grow = (li: number) => {
    if (!I) return 1;
    return ease("outExpo", prog(t, (I.delay ?? 0) + Math.min(li, rI.length) * 0.08 - 0.06, 0.55));
  };
  if (l.box) {
    const px = (l.box.px ?? 0.28) * size, py = (l.box.py ?? 0.1) * size, r = (l.box.r ?? 0) * size;
    ctx.fillStyle = css(resolve(l.box.color, pal));
    const draw = (x: number, y: number, w: number, h: number, k: number) => {
      if (k <= 0 || w <= 0) return;
      ctx.beginPath();
      if (L.vertical) ctx.roundRect(x, y, w, h * k, r); else ctx.roundRect(x, y, w * k, h, r);
      ctx.fill();
    };
    if (l.box.line === false) draw(-px, -py, L.w + px * 2, L.h + py * 2, l.box.grow === false ? 1 : grow(0));
    else L.lines.forEach((ln, i) => ln.to > ln.from && draw(ln.x - px, ln.y - py, ln.w + px * 2, ln.h + py * 2, l.box!.grow === false ? 1 : grow(i)));
  }
  if (l.em?.marker) {
    ctx.fillStyle = css(resolve(l.em.marker, pal));
    let run: Glyph[] = [];
    let k = 0;
    const end = () => {
      if (!run.length) return;
      const a = run[0]!, b = run[run.length - 1]!;
      const p = ease("outExpo", prog(t, (I?.delay ?? 0) + 0.35 + k * 0.18, 0.6));
      if (L.vertical) ctx.fillRect(a.ox + size * 0.12, a.oy - a.w / 2, size * 0.42, (b.oy + b.w / 2 - a.oy + a.w / 2) * p);
      else ctx.fillRect(a.ox - a.w / 2 - size * 0.04, a.oy + size * 0.1, (b.ox + b.w / 2 - a.ox + a.w / 2 + size * 0.08) * p, size * 0.34);
      k++; run = [];
    };
    for (const g of L.glyphs) {
      if (g.em && (!run.length || run[run.length - 1]!.line === g.line)) run.push(g);
      else { end(); if (g.em) run.push(g); }
    }
    end();
  }
}
