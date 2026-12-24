import { describe, expect, it } from "vitest";
import { readStory, storyProject, toStory } from "../../src/ai/story";
import { brandArt, brandFile, readBrand } from "../../src/engine/brand";
import { contrast, parseColor, resolve } from "../../src/engine/color";
import { logoFacts, svgFacts } from "../../src/engine/logo";
import { duration, hooks } from "../../src/engine/render";
import { sanitize } from "../../src/engine/sanitize";
import type { Brand, ImageLayer, Layer, Project, ShapeLayer, TextLayer } from "../../src/engine/types";
import { brandPalette, brandStyle, clear, groundAt, logoFits, logoMarks } from "../../src/kit/brand";
import { buildProject } from "../../src/kit/build";
import { brandProject, resizeProject, restyleProject } from "../../src/kit/edit";
import { faint, shown } from "../../src/kit/inspect";
import { RECIPES } from "../../src/kit/recipes";
import { STYLES } from "../../src/kit/styles";
import { makeTemplate, TEMPLATES } from "../../src/kit/templates";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const mk = (o: Partial<Brand["colors"]> & { main: string }, logo: object | null = { src: "lg", w: 400, h: 100, inks: [["#1b2150", 0.8], ["#ff6f59", 0.2]], show: "all" }): Brand => readBrand({ name: "見本社", colors: o, fonts: { head: "Zen Maru Gothic" }, ...(logo ? { logo } : {}) }).brand!;
const NAVY = mk({ main: "#1b2150", sub: "#ff6f59", accent: "#9fb4d8", paper: "#f3efe6" }), HONEY = mk({ main: "#f6b800", sub: "#3a2313", accent: "#e2572b", paper: "#fff9ea" }), ONE = mk({ main: "#1f8a5b" }), PALE = mk({ main: "#f7c9d4" }), GRAY = mk({ main: "#7d7d7d", sub: "#d0d0d0" }), SETS = { NAVY, HONEY, ONE, PALE, GRAY };
const LOGO = [{ id: "lg", name: "ロゴ", kind: "image" as const, mime: "image/png", w: 400, h: 100 }];
const lp = (h: string) => parseColor(h);

describe("会社の設定の読み込み", () => {
  it("書きまちがいは理由を残して飛ばし、会社の色が無ければ使わない", () => {
    expect(readBrand({ name: "x", colors: { sub: "#fff" } }).brand).toBeNull(); expect(readBrand("x").brand).toBeNull();
    const r = readBrand({ name: "見本", colors: { main: "#ABC", accent: "赤" }, fonts: { head: "ない書体" }, logo: { data: PNG, w: 300, h: 100, show: "いつも", at: "zz", size: 9 } }); expect(r.brand!.colors).toEqual({ main: "#aabbcc" }); expect(r.brand!.fonts).toEqual({}); expect(r.notes).toHaveLength(2);
    expect(r.brand!.logo).toMatchObject({ show: "end", at: "tr", size: 2, word: true, w: 300, h: 100 });
  });
  it("ファイルにして読み直しても、同じ設定になる。ロゴの絵も入る", () => {
    const f = brandFile(NAVY, { lg: PNG }), r = readBrand(JSON.parse(JSON.stringify(f))); expect({ ...r.brand!, logo: { ...r.brand!.logo!, src: "lg" }, id: NAVY.id }).toEqual(NAVY); expect(brandArt(f)).toMatchObject([{ data: PNG, mime: "image/png" }]); expect(JSON.stringify(f)).not.toContain('"was"');
  });
  it("ロゴの色：地と接している色だけを数える。背景つきは、その色を覚える", () => {
    const w = 60, h = 40, d = new Uint8Array(w * h * 4), put = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set(c, (y * w + x) * 4); }; put(10, 5, 50, 35, [200, 20, 30, 255]); put(20, 15, 40, 25, [255, 255, 255, 255]);
    const a = logoFacts(d, w, h); expect(a.back).toBeUndefined(); expect(a.inks.map(([c]) => c)).toEqual(["#c8141e"]); put(0, 0, w, h, [250, 250, 250, 255]); put(10, 5, 50, 35, [200, 20, 30, 255]); expect(logoFacts(d, w, h).back).toBe("#fafafa");
    expect(svgFacts('<svg viewBox="0 0 80 20"><path fill="#123456" d="M0 0"/></svg>')).toMatchObject({ w: 80, h: 20, inks: [["#123456", 1]] });
  });
});

describe("会社の色", () => {
  it("会社の色は、変えずにそのまま入る。地と字は、どの作風でもはっきり読める", () => {
    for (const [n, b] of Object.entries(SETS)) for (const s of STYLES) { const p = brandPalette(b, s), at = `${n} ${s.id}`; expect(contrast(lp(p.fg), lp(p.bg)), at).toBeGreaterThan(5); if (n === "NAVY" || n === "HONEY") expect(Object.values(p), at).toContain(b.colors.main); expect(new Set([p.bg, p.a]).size, at).toBe(2); }
  });
  it("全部の型 × 全部の作風で、読めない字を作らない", () => {
    const bad: string[] = []; let n = 0;
    for (const b of [NAVY, HONEY, PALE]) for (const s of STYLES) {
      const p = buildProject({ name: "x", style: s.id, w: 1280, h: 720, brand: b, scenes: RECIPES.map((r) => ({ recipe: r.id })) });
      p.scenes.forEach((sc, i) => { for (const l of sc.layers) { if (l.type !== "text" || l.hidden || faint(l) || l.tag === "wall" || typeof l.color !== "string" || l.box || l.stroke) continue; const [a, z] = shown(p, i, l), t = Math.max(a, Math.min(z, a + (z - a) * 0.55)); if (typeof l.x !== "number" || typeof l.y !== "number" || (l.ax !== undefined && l.ax !== 0.5) || (l.ay !== undefined && l.ay !== 0.5) || sc.cam?.focus || sc.recipe!.id === "cycle" /* 光る瞬間は、上に重なる明るい字が見える */) continue; const g = groundAt(p, i, t, l.x, l.y - (l.curve?.type === "circle" ? (l.curve.r ?? 0) : 0), l); if (!g) continue; n++; const c = contrast(resolve(l.color, p.palette), g); if (c < 2.9) bad.push(`${b.colors.main} ${s.id} ${sc.recipe!.id} 「${l.text.slice(0, 8)}」 ${c.toFixed(1)}`); } });
    }
    expect(n).toBeGreaterThan(1500); expect(bad.slice(0, 12)).toEqual([]);
  });
  it("書体を替えても、太い見出しは太いまま。数字の並びの幅も書体に合わせる", () => { const pop = STYLES.find((s) => s.id === "pop")!, s = brandStyle(pop, NAVY); expect(s.fonts).toMatchObject({ head: "Zen Maru Gothic", num: "Zen Maru Gothic", headWeight: 900 }); expect(s.dw).not.toEqual(pop.dw); expect(brandStyle(pop, undefined)).toBe(pop); });
});

describe("会社の設定を付ける・外す", () => {
  const bare = (p: Project) => { const { brand: _b, ...o } = p; return o; };
  it("設定が無い作品は、何も変わらない。付けて外すと、元の見た目にそのまま戻る", () => { for (const t of TEMPLATES) { const p = makeTemplate(t.id); expect(JSON.stringify(p)).not.toContain('"brand"'); expect(logoMarks(p).layers).toEqual([]); expect(hooks.marks(p)).toEqual([]); const q = brandProject(p, NAVY); expect(q.brand?.id).toBe(NAVY.id); expect(q.palette).not.toEqual(p.palette); expect(bare(brandProject(brandProject(q, HONEY), null)), t.id).toEqual(bare(p)); } });
  it("手で直した所は、会社を替えても残る", () => { const p = brandProject(makeTemplate(TEMPLATES[0]!.id), NAVY), s = p.scenes[0]!, i = s.layers.findIndex((l) => l.type === "text"); (s.layers[i] as TextLayer).text = "手で直した字"; const l = brandProject(p, HONEY).scenes[0]!.layers[i] as TextLayer; expect(l.text).toBe("手で直した字"); });
  it("作風や画面の形を替えても、会社の色と書体のまま", () => { const p = brandProject(makeTemplate(TEMPLATES[0]!.id), NAVY); for (const q of [restyleProject(p, "pop"), resizeProject(p, 1080, 1920)]) { expect(q.fonts.head).toBe("Zen Maru Gothic"); expect(Object.values(q.palette)).toContain("#1b2150"); expect(q.brand?.name).toBe("見本社"); } });
  it("保存して開いても残る", () => { const p = brandProject(makeTemplate(TEMPLATES[0]!.id), NAVY); p.scenes[1]!.logo = false; p.assets.push(...LOGO); const q = sanitize(JSON.parse(JSON.stringify(p))).project; expect(q.brand).toEqual(p.brand); expect(q.scenes[1]!.logo).toBe(false); });
});

describe("会社のロゴ", () => {
  const story = (brand: Brand, over: object = {}, w = 1920, h = 1080) => { const p = buildProject({ name: "x", style: "swiss", w, h, brand, scenes: [{ recipe: "statement", slots: { hero: "none", v: "0" } }, { recipe: "number", ...over }, { recipe: "app" }, { recipe: "logo", slots: { name: "見本社" } }] }); p.assets = [...LOGO]; return p; };
  const pics = (L: Layer[]) => L.filter((l): l is ImageLayer => l.type === "image");
  it("形と色を変えない。まわりに余白を取り、画面からはみ出さない", () => {
    for (const s of STYLES) for (const [w, h] of [[1920, 1080], [1080, 1920], [1080, 1080]] as const) for (const at of ["tr", "tl", "br", "bl"] as const) {
      const p = brandProject(story({ ...NAVY, logo: { ...NAVY.logo!, at } }, {}, w, h), { ...NAVY, logo: { ...NAVY.logo!, at } }), q = restyleProject(p, s.id), m = logoMarks(q), own = pics(q.scenes[3]!.layers).find((l) => l.clean)!;
      for (const l of [...pics(m.layers), own]) { const a = l.w as number, b = l.h as number, X = l.x as number, Y = l.y as number, c = clear(a, b); expect(a / b).toBeCloseTo(4, 3); expect(l).toMatchObject({ clean: true, src: "lg", fit: "contain" }); for (const k of ["fx", "rot", "blend", "skx", "tint"]) expect(l).not.toHaveProperty(k); expect(X - a / 2 - c).toBeGreaterThan(0); expect(Y - b / 2 - c).toBeGreaterThan(0); expect(X + a / 2 + c).toBeLessThan(w); expect(Y + b / 2 + c).toBeLessThan(h); }
    }
  });
  it("地に沈む時は、暗い地用の版か札。札は、ロゴの色が全部見える色にする", () => {
    const dark = pics(logoMarks(story(NAVY)).layers), pl = logoMarks(story(NAVY)).layers.filter((l): l is ShapeLayer => l.type === "shape"); expect(dark.length).toBeGreaterThan(1); expect(pl.length).toBeGreaterThan(0); for (const l of pl) expect(logoFits(NAVY.logo!, resolve(l.fill as string, story(NAVY).palette))).toBe(true);
    const two: Brand = { ...NAVY, logo: { ...NAVY.logo!, light: { src: "lg2", w: 400, h: 100, inks: [["#ffffff", 1]] } } }, q = story(two); q.assets.push({ ...LOGO[0]!, id: "lg2" }); expect(pics(logoMarks(q).layers).map((l) => l.src)).toContain("lg2");
  });
  it("出す場面を選べる。字と重なる場面では出さず、知らせる", () => {
    const show = (s: "end" | "ends" | "all" | "none", over = {}) => { const p = story({ ...NAVY, logo: { ...NAVY.logo!, show: s } }, over); return { p, n: pics(logoMarks(p).layers).length, end: pics(p.scenes[3]!.layers).some((l) => l.clean) }; };
    expect(show("end")).toMatchObject({ n: 0, end: true }); expect(show("ends")).toMatchObject({ n: 1, end: true }); expect(show("none")).toMatchObject({ n: 0, end: false }); expect(show("end", { logo: true }).n).toBe(1); const all = show("all"); expect(all.n).toBeGreaterThan(1); for (const l of logoMarks(all.p).layers) { expect(l.start!).toBeGreaterThanOrEqual(0); expect(l.end ?? duration(all.p)).toBeLessThanOrEqual(duration(all.p)); }
    const off = show("all", { logo: false }); expect(pics(logoMarks(off.p).layers).some((l) => l.start! <= 4 && (l.end ?? 99) > 5)).toBe(false);
  });
  it("最後の画面：社名の入ったロゴなら、名前を重ねて書かない。別の名前は書く", () => { const T = (name: string) => buildProject({ name: "x", style: "swiss", w: 1920, h: 1080, brand: NAVY, scenes: [{ recipe: "logo", slots: { name, tag: "ひとこと" } }] }).scenes[0]!.layers.filter((l): l is TextLayer => l.type === "text").map((l) => l.text); expect(T("見本社")).toEqual(["ひとこと"]); expect(T("冬の市")).toEqual(["冬の市", "ひとこと"]); });
});

describe("台本から", () => {
  it("台本に会社の設定を書くと、全部の場面に効き、ロゴの絵が素材に入る", () => {
    const s = readStory({ name: "x", style: "kami", brand: { hakudo_brand: 1, name: "見本社", colors: { main: "#1b2150", sub: "#ff6f59" }, logo: { data: PNG, w: 400, h: 100, show: "all" } }, scenes: [{ recipe: "statement" }, { recipe: "logo", slots: { name: "見本社" }, logo: false }] }), r = storyProject(s.story); expect(r.project.brand?.colors.main).toBe("#1b2150"); expect(r.project.assets).toMatchObject([{ id: "brandlogo", data: PNG }]); expect(Object.values(r.project.palette)).toContain("#1b2150"); expect(r.project.scenes[1]!.logo).toBe(false); expect(toStory(r.project).scenes[1]).toMatchObject({ logo: false });
    expect(readStory({ brand: "ない.json", scenes: [{ recipe: "title" }] }).notes.join()).toContain("ない.json");
  });
});
