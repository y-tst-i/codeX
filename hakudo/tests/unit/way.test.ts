import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyStory, readStory, storyProject, toStory } from "../../src/ai/story";
import { rough } from "../../src/cli/pics";
import { sanitize } from "../../src/engine/sanitize";
import type { ImageLayer, Project } from "../../src/engine/types";
import { inspect } from "../../src/kit/inspect";
import { openPics, pictures, picSheet } from "../../src/kit/picture";
import { makeTemplate, TEMPLATES } from "../../src/kit/templates";
import { badWhy, drawNotes, waiting } from "../../src/kit/way";

const make = (o: Record<string, unknown>, assets: Project["assets"] = []): Project => storyProject(readStory({ name: "試し", style: "swiss", ...o }).story, assets).project;
const T = (text: string): Record<string, unknown> => ({ type: "text", text, x: 1400, y: 540, size: 80 }), I = (tag: string, more: Record<string, unknown> = {}): Record<string, unknown> => ({ type: "image", tag, x: 600, y: 540, w: 800, h: 900, ...more });
const pic = (need: string, to = "cup", more: Record<string, unknown> = {}): Record<string, unknown> => ({ need, to, view: "少し上から", thing: "カップ", ...more });
const why = "麺と汁の質感で、お腹をすかせる", D = { by: "image", of: "カップ麺", why };
const example = (n: string): Project => { const x = readStory(JSON.parse(readFileSync(`skill/examples/${n}.json`, "utf8"))); return storyProject(x.story, []).project; };

describe("絵の作り方を、先に決める", () => {
  it("決めた事は、台本・作品・書き直しのどれでも残る", () => {
    const p = make({ draw: D, scenes: [{ dur: 3, layers: [T("夜。")] }] }); expect(p.draw).toEqual(D); expect(sanitize(JSON.parse(JSON.stringify(p))).project.draw).toEqual(D); expect(toStory(p).draw).toEqual(D); expect(applyStory(p, { ...toStory(p), draw: { by: "mix", of: "a", why } }).draw!.by).toBe("mix"); expect(make({ draw: "絵", scenes: [{ recipe: "title" }] }).draw).toBeUndefined();
  });
  it("決めていない台本は、必ず直す。組み上がった作品には言わない", () => { const p = make({ scenes: [{ recipe: "title" }] }); expect(drawNotes(p).must[0]).toContain("決まっていない"); expect(drawNotes(p, false)).toEqual({ line: "", must: [], soft: [] }); });
  it("作る側の都合と、どの動画にも言える理由は、理由にしない", () => {
    for (const w of ["画像が手元に無いので、図形で描く", "写真が用意できないから", "時間がかかるので", "画像を待たずに、すぐ作れるから"]) expect(badWhy({ by: "code", why: w }), w).toContain("理由にならない");
    for (const w of ["きれいだから", "写真の方がきれいで分かりやすいから", "とても見栄えが良くなるため"]) expect(badWhy({ by: "image", why: w }), w).toContain("どの動画にも");
    for (const w of ["写真に写せない、水の粒のふるえが主役", "数字の伸びを、棒が伸びる動きで見せる", "画像がなくても伝わる数字の話で、比べる動きが主役"]) expect(badWhy({ by: "code", why: w }), w).toBeNull(); expect(badWhy({ by: "image", why })).toBeNull(); expect(badWhy({ by: "mix" })).toContain("書かれていない");
  });
  it("決めた事と、中身のずれを知らせる", () => {
    const words = [{ dur: 4, layers: [T("夜。")] }], shot = { dur: 4, layers: [I("cup", { loop: { type: "float" } }), T("夜。")], pics: [pic("閉じたカップ")] };
    expect(drawNotes(make({ draw: D, scenes: words })).must[0]).toContain("画像が1枚も無い"); expect(drawNotes(make({ draw: D, scenes: [shot, ...words, ...words] })).soft[0]).toContain("12秒のうち 4秒だけ"); expect(drawNotes(make({ draw: { ...D, by: "code" }, scenes: [shot] })).soft[0]).toContain("画像を頼んでいる"); expect(drawNotes(make({ draw: { ...D, by: "code" }, scenes: words })).ask).toBeTruthy(); expect(drawNotes(make({ draw: D, scenes: [shot] }))).toMatchObject({ must: [], soft: [] });
  });
  it("画像を置いただけで止まっている所を見つける。湯気・光・運ばれる物があれば言わない。画面いっぱいの画像の後ろは、数えない", () => {
    const S = (...more: Record<string, unknown>[]): string => drawNotes(make({ draw: D, scenes: [{ dur: 3, layers: [I("cup"), ...more, T("夜。")], pics: [pic("カップ")] }] })).soft.join(), steam = { type: "gen", gen: "steam", x: 600, y: 300, w: 600, h: 600 };
    expect(S()).toContain("止まっている"); expect(S({ type: "shape", shape: "rect", x: 960, y: 1000, w: 900, h: 20 })).toContain("止まっている"); expect(S(steam)).toBe(""); expect(S({ type: "shape", shape: "ellipse", x: 300, y: 300, w: 900, h: 900, opacity: [{ t: 0, v: 0 }, { t: 1, v: 1 }] })).toBe("");
    const full = (a: unknown[]): string => drawNotes(sanitize({ ...make({ draw: D, scenes: [{ dur: 3, layers: a }] }, [{ id: "bg", name: "bg.png", kind: "image", mime: "image/png", w: 2400, h: 1350 }]) }).project).soft.join(), bg = { type: "image", src: "bg", x: 960, y: 540, w: 1920, h: 1080 }; expect(full([steam, bg])).toContain("止まっている"); expect(full([bg, steam])).toBe("");
  });
  it("見本21本と、付いている例3本に、直す所を出さない", () => { for (const t of TEMPLATES) expect(drawNotes(makeTemplate(t.id), false), t.id).toEqual({ line: "", must: [], soft: [] }); for (const n of ["bakery", "walk", "cupmen"]) expect(drawNotes(example(n)), n).toMatchObject({ must: [], soft: [] }); });
});
describe("画像は、動画を作る前に頼む", () => {
  const pour = (more: Record<string, unknown> = {}): Project => make({ draw: D, scenes: [{ dur: 3, layers: [I("cup"), T("封が開いた。")], pics: [pic("ふたを開けたカップ")] }, { dur: 4, layers: [I("cup"), T("湯は、注がれた。")], pics: [pic("湯の入ったカップ", "cup", { after: "注がれた" })] }], ...more });
  it("画像が主役なら、届くまで仕上げにしない。コードで描く動画は、待たない", () => { expect(waiting(pour())).toBe(2); expect(waiting(pour({ draw: { ...D, by: "code" } }))).toBe(0); expect(picSheet(pour())).toContain("画像がそろったら、動画を仕上げます"); expect(picSheet(pour({ draw: { ...D, by: "code" } }))).not.toContain("画像がそろったら"); });
  it("後の姿だけを書いた場面には、前の場面で頼んだ前の姿が入る", () => { const p = pour(), w = pictures(p).pick; expect(w.map((x) => [x.what, x.places.map((q) => q.i)])).toEqual([["ふたを開けたカップ", [0, 1]], ["湯の入ったカップ", [1]]]); });
  it("仮の絵は、同じ場所と大きさに番号つきで置く。頼みは「まだ」のまま、元の作品は変えない", () => {
    const p = pour(), was = JSON.stringify(p), { p: q, n } = rough(p); expect(n).toBe(2); expect(JSON.stringify(p)).toBe(was); expect(q.name).toContain("仮の絵"); expect(openPics(q).length).toBe(2); expect(waiting(q)).toBe(2);
    const im = q.scenes[1]!.layers.filter((l): l is ImageLayer => l.type === "image"); expect(im.map((l) => l.src)).toEqual(["kari_1", "kari_2"]); expect([im[0]!.x, im[0]!.w, im[0]!.hidden]).toEqual([600, 800, false]); expect(im[0]!.end).toBeCloseTo((im[1]!.in as { delay: number }).delay + 0.8, 1);
    const svg = Buffer.from(q.assets.find((a) => a.id === "kari_2")!.data!.split(",")[1]!, "base64").toString(); expect(svg).toContain(">2</text>"); expect(svg).toContain("仮の絵"); expect(sanitize(JSON.parse(JSON.stringify(q))).project.assets.length).toBe(2);
  });
  it("待っている間も、仮の絵で重なりと主役を調べられる", () => { const p = example("cupmen"), bad = (x: Project): number => inspect(x).filter((f) => f.sev > 2).length; expect(bad(p)).toBeGreaterThan(0); expect(bad(rough(p).p)).toBe(0); });
  it("8枚を超えた分は、この回の分が届いてから、次の回で頼む", () => {
    const S = (k: number): Project => make({ draw: D, scenes: Array.from({ length: 11 }, (_, i) => ({ dur: 2, layers: [I("cup"), T(`場面${i + 1}`)], pics: [pic(`絵${i + 1}`, "cup", { thing: undefined, ...(i < k ? { made: `gazo_${i + 1}` } : {}) })] })) }, Array.from({ length: k }, (_, i) => ({ id: `gazo_${i + 1}`, name: `gazo_${i + 1}.png`, kind: "image" as const, mime: "image/png", w: 900, h: 1000 })));
    expect([pictures(S(0)).pick.length, pictures(S(0)).rest.length]).toEqual([8, 3]); expect(openPics(S(7)).map((w) => w.n)).toEqual([8]); expect(openPics(S(8)).map((w) => [w.n, w.what])).toEqual([[9, "絵9"], [10, "絵10"], [11, "絵11"]]);
  });
});
