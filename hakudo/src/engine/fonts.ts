import type { FontSet } from "./types";

export interface FontInfo { label?: string; family: string; weights: number[]; tag: "和ゴシック" | "和明朝" | "和デザイン" | "欧サンセリフ" | "欧デザイン" | "欧セリフ" | "等幅" | "内蔵" | "追加"; jp: boolean }

/** 選べる書体。すべて Google Fonts の OFL（商用利用・動画での利用が可能）の書体 */
export const FONTS: FontInfo[] = [
  { family: "Noto Sans JP", weights: [300, 400, 500, 700, 900], tag: "和ゴシック", jp: true },
  { family: "Zen Kaku Gothic New", weights: [300, 400, 500, 700, 900], tag: "和ゴシック", jp: true },
  { family: "IBM Plex Sans JP", weights: [300, 400, 500, 700], tag: "和ゴシック", jp: true },
  { family: "M PLUS 1p", weights: [300, 400, 500, 700, 800, 900], tag: "和ゴシック", jp: true },
  { family: "BIZ UDPGothic", weights: [400, 700], tag: "和ゴシック", jp: true },
  { family: "Zen Maru Gothic", weights: [300, 400, 500, 700, 900], tag: "和ゴシック", jp: true },
  { family: "Kosugi Maru", weights: [400], tag: "和ゴシック", jp: true },
  { family: "Shippori Mincho B1", weights: [400, 500, 600, 700, 800], tag: "和明朝", jp: true },
  { family: "Zen Old Mincho", weights: [400, 500, 700, 900], tag: "和明朝", jp: true },
  { family: "Noto Serif JP", weights: [300, 400, 500, 700, 900], tag: "和明朝", jp: true },
  { family: "Zen Antique", weights: [400], tag: "和明朝", jp: true },
  { family: "Kaisei Decol", weights: [400, 500, 700], tag: "和明朝", jp: true },
  { family: "Dela Gothic One", weights: [400], tag: "和デザイン", jp: true },
  { family: "RocknRoll One", weights: [400], tag: "和デザイン", jp: true },
  { family: "Reggae One", weights: [400], tag: "和デザイン", jp: true },
  { family: "Potta One", weights: [400], tag: "和デザイン", jp: true },
  { family: "Mochiy Pop One", weights: [400], tag: "和デザイン", jp: true },
  { family: "DotGothic16", weights: [400], tag: "和デザイン", jp: true },
  { family: "Yusei Magic", weights: [400], tag: "和デザイン", jp: true },
  { family: "Rampart One", weights: [400], tag: "和デザイン", jp: true },
  { family: "Stick", weights: [400], tag: "和デザイン", jp: true },
  { family: "Hina Mincho", weights: [400], tag: "和デザイン", jp: true },
  { family: "Yuji Syuku", weights: [400], tag: "和デザイン", jp: true },
  { family: "Inter", weights: [300, 400, 500, 600, 700, 800, 900], tag: "欧サンセリフ", jp: false },
  { family: "Archivo", weights: [400, 500, 600, 700, 800, 900], tag: "欧サンセリフ", jp: false },
  { family: "Manrope", weights: [300, 400, 500, 600, 700, 800], tag: "欧サンセリフ", jp: false },
  { family: "Outfit", weights: [300, 400, 500, 600, 700, 800, 900], tag: "欧サンセリフ", jp: false },
  { family: "Figtree", weights: [400, 500, 600, 700, 800, 900], tag: "欧サンセリフ", jp: false },
  { family: "Barlow Condensed", weights: [400, 500, 600, 700, 800], tag: "欧サンセリフ", jp: false },
  { family: "Oswald", weights: [400, 500, 600, 700], tag: "欧サンセリフ", jp: false },
  { family: "Anton", weights: [400], tag: "欧デザイン", jp: false },
  { family: "Archivo Black", weights: [400], tag: "欧デザイン", jp: false },
  { family: "Unbounded", weights: [400, 600, 700, 900], tag: "欧デザイン", jp: false },
  { family: "Syne", weights: [500, 600, 700, 800], tag: "欧デザイン", jp: false },
  { family: "Bowlby One", weights: [400], tag: "欧デザイン", jp: false },
  { family: "Righteous", weights: [400], tag: "欧デザイン", jp: false },
  { family: "Playfair Display", weights: [400, 600, 700, 900], tag: "欧セリフ", jp: false },
  { family: "Cormorant Garamond", weights: [400, 500, 600, 700], tag: "欧セリフ", jp: false },
  { family: "Bodoni Moda", weights: [400, 500, 600, 700, 800, 900], tag: "欧セリフ", jp: false },
  { family: "Cinzel", weights: [400, 500, 600, 700, 800, 900], tag: "欧セリフ", jp: false },
  { family: "DM Serif Display", weights: [400], tag: "欧セリフ", jp: false },
  { family: "Instrument Serif", weights: [400], tag: "欧セリフ", jp: false },
  { family: "IBM Plex Mono", weights: [400, 500, 600, 700], tag: "等幅", jp: false },
  { family: "JetBrains Mono", weights: [400, 500, 700, 800], tag: "等幅", jp: false },
  { family: "Hakudo Sans", weights: [300, 400, 500, 700, 900], tag: "内蔵", jp: true }
];
const BY = new Map(FONTS.map((f) => [f.family, f]));
export const fontInfo = (f: string): FontInfo | undefined => BY.get(f);

export function addCustomFont(family: string, label?: string): void {
  if (!BY.has(family)) {
    const f: FontInfo = { family, label, weights: [400, 700], tag: "追加", jp: true };
    FONTS.push(f); BY.set(family, f);
  }
}

/** "$head" などを実際の書体名にする */
export function family(name: string | undefined, set: FontSet): string {
  if (!name || name === "$body") return set.body;
  if (name === "$head") return set.head;
  if (name === "$num") return set.num;
  return name;
}
/** 書体に無い太さを頼まれたら、一番近い太さにする（ブラウザの疑似太字で崩れるのを防ぐ） */
export function nearWeight(fam: string, w: number): number {
  const f = BY.get(fam);
  if (!f) return w;
  return f.weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
}
export function stack(fam: string): string {
  const jp = BY.get(fam)?.jp;
  // 欧文書体の時は、和文が来たら Zen Kaku → 内蔵の順で補う
  return jp ? `"${fam}", "Hakudo Sans", sans-serif` : `"${fam}", "Zen Kaku Gothic New", "Hakudo Sans", sans-serif`;
}

const linked = new Set<string>();
export const fontState = { epoch: 0, offline: false, failed: new Set<string>() };

function link(fam: string): void {
  if (linked.has(fam) || typeof document === "undefined") return;
  linked.add(fam);
  const f = BY.get(fam);
  if (!f || f.tag === "追加" || f.tag === "内蔵") return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.crossOrigin = "anonymous";
  const w = f.weights.length > 1 ? `:wght@${f.weights.join(";")}` : "";
  l.href = `https://fonts.googleapis.com/css2?family=${fam.replace(/ /g, "+")}${w}&display=block`;
  l.dataset.font = fam;
  document.head.appendChild(l);
  (l as HTMLLinkElement & { ready?: Promise<void> }).ready = new Promise((res) => {
    l.onload = () => res();
    l.onerror = () => { fontState.offline = true; fontState.failed.add(fam); res(); };
    setTimeout(res, 9000);
  });
}

const done = new Set<string>();
export interface FontNeed { family: string; weight: number; text: string }

/** 使う文字まで指定して書体を読み込む（分割配信の和文書体で、初めて出る文字が遅れて変わるのを防ぐ） */
export async function ensureFonts(needs: FontNeed[], timeout = 12000): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const by = new Map<string, { family: string; weight: number; chars: Set<string> }>();
  const add = (fam: string, weight: number, text: string) => {
    const w = nearWeight(fam, weight), k = `${w}|${fam}`;
    let e = by.get(k);
    if (!e) by.set(k, (e = { family: fam, weight: w, chars: new Set() }));
    for (const c of text) if (!done.has(k + c)) e.chars.add(c);
  };
  for (const n of needs) {
    add(n.family, n.weight, n.text);
    if (!BY.get(n.family)?.jp && /[^\u0000-\u024f]/.test(n.text)) add("Zen Kaku Gothic New", n.weight, n.text);
    add("Hakudo Sans", n.weight, n.text);
  }
  const jobs = [...by.values()].filter((e) => e.chars.size);
  if (!jobs.length) return;
  for (const e of jobs) link(e.family);
  await Promise.all([...document.querySelectorAll<HTMLLinkElement & { ready?: Promise<void> }>("link[data-font]")].map((l) => l.ready));
  const load = Promise.all(jobs.map(async (e) => {
    const text = [...e.chars].join("");
    try {
      await document.fonts.load(`${e.weight} 48px "${e.family}"`, text);
      for (const c of e.chars) done.add(`${e.weight}|${e.family}` + c);
    } catch { fontState.failed.add(e.family); }
  }));
  await Promise.race([load, new Promise((r) => setTimeout(r, timeout))]);
  fontState.epoch++;
}
