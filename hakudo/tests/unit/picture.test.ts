import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readStory, storyProject } from "../../src/ai/story";
import { readPx, sizeOf, writePng } from "../../src/cli/png";
import { sanitize } from "../../src/engine/sanitize";
import type { ImageLayer, Project } from "../../src/engine/types";
import { cutout, flaws, frameLike, overlap, plate, seen, sharpness, type Px } from "../../src/kit/cutout";
import { change, picNotes, picSheet, pictures, putPic, spare } from "../../src/kit/picture";

const die = (m: string): never => { throw new Error(m); };
const px = (w: number, h: number, f: (x: number, y: number) => number[]): Px => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 4); return { w, h, d }; };
const noise = (x: number, y: number): number => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
/** 届く切り抜きのくせを付けた、赤い丸：中が252、外にごく薄い背景、縁に水色、離れた所にちり */
const messy = px(400, 460, (x, y) => { const r = Math.hypot(x - 200, y - 230); if (Math.hypot(x - 30, y - 30) < 1.5) return [255, 255, 255, 200]; if (r < 148) return [190 + noise(x, y) * 20, 40, 45, 252]; if (r < 152) return [120, 220, 240, ((152 - r) / 4) * 250]; return [90, 180, 255, noise(x, y) < 0.4 ? 4 : 0]; });
const A = (id: string, w: number, h: number, what?: string): Project["assets"][number] => ({ id, name: `${id}.png`, kind: "image", mime: "image/png", w, h, ...(what ? { what } : {}) });
const T = (text: string, y = 900): Record<string, unknown> => ({ type: "text", text, x: 960, y, size: 80 }), I = (src: string, w: number, h: number, more: Record<string, unknown> = {}): Record<string, unknown> => ({ type: "image", src, x: 960, y: 500, w, h, ...more });
const make = (scenes: unknown[], assets: Project["assets"], more: Record<string, unknown> = {}): Project => storyProject(readStory({ name: "試し", style: "swiss", scenes, ...more }).story, assets).project;
const cup = [A("cup2", 900, 1100, "ふたを開けたカップ"), A("bg", 1600, 900, "夜の台所")];
const noodle = (more: Record<string, unknown> = {}, bg = 1600): Project => make([{ dur: 3, layers: [I("bg", bg, bg * 0.5625), I("cup2", 700, 855), T("封印は、解かれた。")] }, { dur: 4, layers: [I("bg", 1920, 1080), I("cup2", 700, 855), T("湯は、注がれた。")], ...more }], cup);

describe("言葉で変わったのに、絵が変わらない所", () => {
  it("変わったと言い切る言葉だけを拾い、打ち消し・禁止・別の意味は拾わない", () => {
    for (const [t, a] of [["湯は、注がれた。", "湯が入って"], ["封印は、解かれた。", "開いた"], ["パンが焼けた！", "焼けた"], ["りんごを、切る", "切った"], ["花が、咲いた。", "咲いた"], ["卵をのせる。", "卵がのった"]] as const) expect(change(t)?.after, t).toContain(a);
    for (const t of ["開けるな。", "三分は、裏切らない。", "まだ、切らない。", "愛情を注ぐ。", "店を開ける。", "湯を注ぎし者", "役割", "時間を割く", "親切な店", "焼きたて", "締め切り", "明日を、思い切った。", "目を注ぐ。"]) expect(change(t), t).toBeNull();
  });
  it("前の場面と同じ絵のままなら、後の姿を頼む。頼まないと書けば、拾わない。後の絵があれば、拾わない", () => {
    const { pick } = pictures(noodle()), w = pick.find((x) => x.found === "state")!; expect(w.what).toBe("「ふたを開けたカップ」と同じ物の、湯が入って、中身がひたった後の姿"); expect([w.to, w.ref, w.swap, w.hard, w.places[0]!.i]).toEqual(["cup2", "cup2", true, true, 1]); expect(w.places[0]!.t).toBeGreaterThan(0.3);
    expect(pictures(noodle({ pics: false })).pick.some((x) => x.found === "state")).toBe(false);
    const both = make([{ dur: 3, layers: [I("cup2", 700, 855), T("カップがある。")] }, { dur: 4, layers: [I("cup2", 700, 855, { end: 2 }), I("cup3", 700, 855, { start: 1.2 }), T("湯は、注がれた。")] }], [...cup, A("cup3", 900, 1100)]); expect(pictures(both).pick).toEqual([]);
    const one = pictures(make([{ dur: 4, layers: [I("cup2", 700, 855), T("湯は、注がれた。")] }], cup)); expect(one.pick).toEqual([]); expect(one.hints[0]).toContain("絵が1枚しか無い");
  });
});
describe("寄った時に足りない背景と、空いた写真の枠", () => {
  it("カメラの寄りまで入れて、元の何倍に広げるかを測る。足りていれば拾わない。引き伸ばした絵は、元の細かさで測る", () => {
    const w = pictures(noodle({}, 2240)).pick.find((x) => x.found === "size")!; expect(w.over).toBeCloseTo(1.4, 1); expect(w.w).toBeGreaterThanOrEqual(2240); expect(w.places.length).toBe(2); expect(w.as).toBe("back"); expect(w.hard).toBe(true);
    const z = (cam: unknown, a = 1920): Project => make([{ dur: 3, cam, layers: [I("b", 1920, 1080), T("夜。")] }], [A("b", a, (a * 9) / 16)]); expect(pictures(z({})).pick).toEqual([]); expect(pictures(z({ zoom: [{ t: 0, v: 1 }, { t: 3, v: 1.3 }] })).pick[0]!.over).toBeCloseTo(1.3, 1);
    const p = z({}, 2400); expect(pictures(p).pick).toEqual([]); p.assets[0]!.real = 1600; expect(pictures(p).pick[0]!.over).toBeCloseTo(1.2, 1);
  });
  it("型の写真の欄が空なら知らせる。本物の物なら本人の写真を、と添える", () => { const p = make([{ recipe: "photo", slots: { title: "朝の店" } }], []); const L = pictures(p).pick; expect(L[0]?.found).toBe("empty"); expect(picNotes(p)[0]).toContain("本人の写真"); });
});
describe("頼み文", () => {
  const P = (more: Record<string, unknown>[] = []): Project => make([{ dur: 3, layers: [{ type: "image", tag: "cup", x: 960, y: 500, w: 800, h: 900 }, T("深夜0時。")], pics: [{ need: "ふたの閉じたカップ麺", to: "cup", thing: "カップ", view: "正面より少し上から。ふたは平ら" }, ...more] }, { dur: 3, layers: [{ type: "image", tag: "cup", x: 960, y: 500, w: 800, h: 900 }, { type: "image", tag: "oku", x: 960, y: 540, w: 2112, h: 1188 }, T("封が開く。")], pics: [{ need: "ふたを開けたカップ麺", to: "cup", thing: "カップ", view: "正面より少し上から。ふたは奥へ開く", pass: "麺が見える" }, { need: "夜の台所", to: "oku", as: "back", hard: false }] }], [], { look: "電球色の光が左上から1つ" });
  it("最初の1枚で見た目を決め、角度と形・同じ物・大きさ・余白・合格の条件・印を書く", () => {
    const p = P(), { pick } = pictures(p), s = picSheet(p)!; expect(pick.map((w) => [w.n, w.as, w.hard])).toEqual([[1, "thing", false], [2, "thing", false], [3, "back", false]]);
    for (const t of ["画像を3枚作って", "最初に gazo_1.png だけを作って、見た目を決めて", "手本に添えて", "見る角度と形：正面より少し上から。ふたは奥へ開く", "gazo_1.png と同じ物。形、角度、色、大きさをそろえる", "電球色の光が左上から1つ", "余白は、上下左右とも5%くらい", "本当に透明なPNG", "引き伸ばさない", "麺が見える", "横2200px", "文字、ロゴ、透かし"]) expect(s, t).toContain(t); expect(s.split("――――――――――").length).toBe(9); expect(s).toContain("gazo_3.png：3.0秒");
  });
  it("だめだった1枚だけを頼み直す。後の姿の絵には、前の姿を見本に添える", () => {
    const p = noodle({ pics: [{ need: "湯の入ったカップ", to: "cup2", after: "注がれた", fault: "ふたの角度が違う" }] }), w = pictures(p).pick.find((x) => x.swap)!, s = picSheet(p, w.n)!; expect(s).toContain("1枚だけ作り直して"); expect(s).toContain("ふたの角度が違う。ここを直す"); expect(s).toContain("添えた cup2.png が、変わる前の姿"); expect(s).not.toContain("夜の台所"); expect(picNotes(p).join()).toContain("使えなかった");
  });
  it("前の姿もこれから作る時は、その番号にそろえる。角度は、同じ物の1枚に書けば足りる。形の変わる物には、形をそろえろと書かない", () => {
    const Q = (need: string, after: string): Project => make([{ dur: 3, layers: [{ type: "image", tag: "wan", x: 960, y: 500, w: 800, h: 900 }, { type: "shape", shape: "ellipse", tag: "kari", x: 960, y: 500, w: 300, h: 300 }, T(`湯が、${after}。`)], pics: [{ need: "空の椀", to: "wan", thing: "椀", view: "30度上から", temp: "kari" }, { need, to: "wan", after, thing: "椀", view: "1枚目と同じ" }] }], []), p = Q("湯の入った椀", "注がれた"), { pick } = pictures(p), s = picSheet(p)!; expect([pick[1]!.from, pick[1]!.view]).toEqual([1, "30度上から"]); expect(s).toContain("gazo_1.png が、変わる前の姿。gazo_1.png を先に作り"); expect(s).toContain("gazo_1.png と重ねた時に、外側の形がそろう"); expect(picNotes(p)[0]).toContain("描いた仮の絵"); expect(picSheet(Q("花が咲いた椀", "咲いた"))).not.toContain("外側の形がそろう");
  });
  it("角度が書かれていない物は、頼む前に決めるよう知らせる", () => { expect(picNotes(P([{ need: "黒いやかん", to: "cup" }])).join("\n")).toContain("角度と形が決まっていない"); });
});
describe("届いた画像を、動画に入れる", () => {
  const S = (made: Record<string, unknown> = {}): unknown[] => [{ dur: 3, layers: [{ type: "image", tag: "cup", x: 960, y: 500, w: 800, h: 900 }, T("湯は、注がれた。")], pics: [{ need: "カップ", to: "cup", ...made }] }], im = (p: Project, i = 0): ImageLayer[] => p.scenes[i]!.layers.filter((l): l is ImageLayer => l.type === "image");
  it("届くまでは、その絵を出さずに完成する。届いたら、切らずに収めて出す。ファイルが無くなれば、届く前に戻る", () => {
    const a = make(S(), []); expect(im(a)[0]!.hidden).toBe(true); const b = make(S({ made: "gazo_1" }), [A("gazo_1", 700, 800)]); expect([im(b)[0]!.src, im(b)[0]!.hidden, im(b)[0]!.fit]).toEqual(["gazo_1", undefined, "contain"]); expect(pictures(b).pick.every((w) => w.made)).toBe(true); expect(picNotes(b)).toEqual([]);
    const lost = sanitize({ ...JSON.parse(JSON.stringify(b)), assets: [] }).project; expect(im(lost)[0]!.hidden).toBe(true); expect(lost.scenes[0]!.pics![0]!.made).toBeUndefined();
  });
  it("描いた仮の絵は、届くまで出て、届いたら消える。ファイルが無くなれば、また出る", () => {
    const K = (made?: string): Project => make([{ dur: 3, layers: [{ type: "image", tag: "cup", x: 960, y: 500, w: 800, h: 900 }, { type: "shape", shape: "ellipse", tag: "kari", x: 960, y: 500, w: 300, h: 300 }, T("朝。")], pics: [{ need: "カップ", to: "cup", temp: "kari", ...(made ? { made } : {}) }] }], made ? [A(made, 700, 800)] : []), kari = (p: Project): boolean => !p.scenes[0]!.layers.find((l) => l.tag === "kari")!.hidden; expect(kari(K())).toBe(true); const p = K("gazo_1"); expect(kari(p)).toBe(false); expect(kari(sanitize({ ...JSON.parse(JSON.stringify(p)), assets: [] }).project)).toBe(true); const q = K(), e = { ...q.scenes[0]!.pics![0]!, made: "gazo_1" }; expect(kari(putPic(q, 0, e))).toBe(false);
  });
  it("後の姿は、言葉の出る所で、同じ場所に重ねて入れ替える。無くなれば、前の姿に戻る", () => {
    const p = noodle({ pics: [{ need: "湯の入ったカップ", to: "cup2", after: "注がれた", made: "gazo_1" }] }); expect(im(p, 1).filter((l) => l.src === "gazo_1")).toEqual([]);
    const q = make([{ dur: 3, layers: [I("cup2", 700, 855), T("封印は、解かれた。")] }, { dur: 4, layers: [I("cup2", 700, 855), T("湯は、注がれた。")], pics: [{ need: "湯の入ったカップ", to: "cup2", after: "注がれた", made: "gazo_1" }] }], [...cup, A("gazo_1", 900, 1100)]), L = im(q, 1); expect(L.map((l) => l.src)).toEqual(["cup2", "gazo_1"]); expect([L[1]!.x, L[1]!.w]).toEqual([L[0]!.x, L[0]!.w]); expect(L[1]!.in?.type).toBe("fade"); expect(L[1]!.in!.delay!).toBeGreaterThan(0.3);
    const lost = sanitize({ ...JSON.parse(JSON.stringify(q)), assets: cup }).project; expect(im(lost, 1).map((l) => l.src)).toEqual(["cup2"]);
  });
  it("大きい背景は、使っている全部の場面で替わる。元の絵は、もう積まない。無くなれば、元の絵に戻る", () => {
    const p0 = noodle({}, 2240), w = pictures(p0).pick.find((x) => x.found === "size")!, e = { t: 0, of: "夜", what: w.what, as: "back" as const, to: "bg", was: "bg", made: "gazo_1" }, p1 = { ...p0, assets: [...p0.assets, A("gazo_1", 2400, 1350)], scenes: p0.scenes.map((s, i) => (i ? s : { ...s, pics: [e] })) }, p = putPic(p1, 0, e); expect(p.scenes.map((_, i) => im(p, i)[0]!.src)).toEqual(["gazo_1", "gazo_1"]); expect([...spare(p)]).toEqual(["bg"]); expect(pictures(p).pick.filter((x) => x.found === "size")).toEqual([]);
    const lost = sanitize({ ...JSON.parse(JSON.stringify(p)), assets: p0.assets }).project; expect(im(lost)[0]!.src).toBe("bg");
    const st = make([{ dur: 3, layers: [I("bg", 2240, 1260), T("夜。")], pics: [{ need: "大きい台所", to: "bg", as: "back", made: "gazo_1" }] }, { dur: 3, layers: [I("bg", 1920, 1080), T("朝。")] }], [...cup, A("gazo_1", 2400, 1350)]); expect([im(st)[0]!.src, im(st, 1)[0]!.src]).toEqual(["gazo_1", "gazo_1"]);
  });
  it("型の写真の欄にも入る。置く所が違えば知らせる", () => { const p = make([{ recipe: "photo", slots: { title: "朝の店" }, pics: [{ need: "店の外観", to: "src", made: "gazo_1" }] }], [A("gazo_1", 1600, 900)]); const slot = p.scenes[0]!.recipe!.slots; expect(Object.values(slot)).toContain("gazo_1"); expect(storyProject(readStory({ name: "x", scenes: S({ to: "nai" }) }).story).notes.join()).toContain("置く所「nai」"); });
});
describe("届いた画像の、透けと縁を直す", () => {
  it("中の透け・外の薄い背景・縁の違う色・離れたちりを直し、余白を切りそろえる。形は変えない", () => {
    expect(flaws(seen(messy)).length).toBeGreaterThanOrEqual(3); const c = cutout(messy)!; expect(c.faults).toEqual([]); expect(flaws(c.after)).toEqual([]); expect(c.after.inner).toBe(0); expect(c.after.haze).toBe(0); expect(Math.abs(c.box.w - 302)).toBeLessThanOrEqual(3); expect(c.img.w).toBe(c.box.w + 48); expect(overlap(px(400, 400, (x, y) => (Math.hypot(x - 200, y - 200) < 150 ? [9, 9, 9, 255] : [0, 0, 0, 0])), c.img)).toBeGreaterThan(0.98); expect(c.notes.join()).toMatch(/透けていた.*薄い背景.*ちり/);
    const mid = ((c.img.h >> 1) * c.img.w + (c.img.w >> 1)) * 4; expect(c.img.d[mid + 1]).toBe(40); /* 中の色は、そのまま */
  });
  it("白く塗られた背景は抜く。写真のような背景は抜けないと知らせる。端で切れた物は不合格", () => {
    const ball = (bg: (x: number, y: number) => number[], cy = 200): Px => px(400, 400, (x, y) => (Math.hypot(x - 200, y - cy) < 120 ? [180, 60, 30, 255] : bg(x, y))); const w = cutout(ball(() => [255, 255, 255, 255]))!; expect(w.dead).toBeUndefined(); expect(w.notes[0]).toContain("塗られていた"); expect(Math.abs(w.box.w - 240)).toBeLessThanOrEqual(4);
    expect(cutout(ball((x, y) => [(((x >> 4) + (y >> 4)) & 1 ? 255 : 204), ((x >> 4) + (y >> 4)) & 1 ? 255 : 204, ((x >> 4) + (y >> 4)) & 1 ? 255 : 204, 255]))!.dead).toBeUndefined(); expect(cutout(ball((x, y) => [noise(x, y) * 255, x / 2, y / 2, 255]))!.dead).toBe(true);
    expect(cutout(ball(() => [0, 0, 0, 0], 60))!.faults.join()).toContain("上が、画像の端で切れている"); expect(cutout(px(50, 50, () => [0, 0, 0, 0]))).toBeNull();
  });
  it("ガラスや水は、透けたまま使う", () => { const g = px(300, 300, (x, y) => (Math.hypot(x - 150, y - 150) < 100 ? [200, 220, 230, 170] : [0, 0, 0, 0])); expect(cutout(g)!.faults.join()).toContain("透けている"); const c = cutout(g, { clear: true })!; expect(c.faults).toEqual([]); expect(c.img.d[((c.img.h >> 1) * c.img.w + (c.img.w >> 1)) * 4 + 3]).toBeLessThan(200); });
  it("背景に透明な所があれば知らせる。引き伸ばした絵を見分ける", () => {
    expect(plate(px(100, 100, (x) => [9, 9, 9, x < 5 ? 0 : 255])).faults[0]).toContain("透明な所"); const g = (x: number, y: number): number[] => { const v = 90 + 60 * noise(x, y) + 40 * noise(x >> 1, y >> 1); return [v, v, v, 255]; }, a = px(600, 300, g); expect(sharpness(a)).toBe(1);
    const k = 1.5, S = (x: number, y: number): number => a.d[(Math.min(299, Math.max(0, y)) * 600 + Math.min(599, Math.max(0, x))) * 4]!, cub = (t: number): number => { const s = Math.abs(t); return s < 1 ? 1.5 * s ** 3 - 2.5 * s * s + 1 : s < 2 ? -0.5 * s ** 3 + 2.5 * s * s - 4 * s + 2 : 0; }, up = px(900, 450, (x, y) => { const X = (x + 0.5) / k - 0.5, Y = (y + 0.5) / k - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y); let v = 0; for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) v += S(x0 + i, y0 + j) * cub(X - x0 - i) * cub(Y - y0 - j); return [v, v, v, 255]; }); expect(sharpness(up)).toBeLessThan(0.8); expect(sharpness(up)).toBeGreaterThan(0.5);
  });
  it("形の違う絵は重なりが小さい。前の姿と同じ余白にそろえる", () => { const o = (w: number, h: number, rx: number, ry: number): Px => px(w, h, (x, y) => (((x - w / 2) / rx) ** 2 + ((y - h / 2) / ry) ** 2 < 1 ? [90, 90, 90, 255] : [0, 0, 0, 0])), a = o(300, 400, 100, 150), b = o(500, 600, 200, 300); expect(overlap(a, b)).toBeGreaterThan(0.97); expect(overlap(a, o(400, 400, 150, 120))).toBeLessThan(0.85); const f = frameLike(b, a); expect(f.w / f.h).toBeCloseTo(300 / 400, 1); });
  it("PNG を読み書きする。色数の少ない PNG も読む。開かずに大きさが分かる", () => {
    const b = writePng(messy), r = readPx("a.png", b, die); expect(r.w).toBe(400); expect(Buffer.from(r.d).equals(Buffer.from(messy.d))).toBe(true); const f = join(mkdtempSync(join(tmpdir(), "hk-")), "a.png"); writeFileSync(f, b); expect(sizeOf(f)).toEqual({ w: 400, h: 460 });
    const chunk = (k: string, d: Buffer): Buffer => { const o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length, 0); o.write(k, 4, "latin1"); d.copy(o, 8); return o; }, H = Buffer.from([0, 0, 0, 4, 0, 0, 0, 1, 2, 3, 0, 0, 0]), pal = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", H), chunk("PLTE", Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255])), chunk("tRNS", Buffer.from([255, 0])), chunk("IDAT", deflateSync(Buffer.from([0, 0b00011000]))), chunk("IEND", Buffer.alloc(0))]); expect([...readPx("p.png", pal, die).d]).toEqual([255, 0, 0, 255, 0, 255, 0, 0, 0, 0, 255, 255, 255, 0, 0, 255]);
  });
});
