import { recipeOf } from "../kit/recipes";
import { STYLES, styleOf } from "../kit/styles";
import type { Slot } from "../kit/core";
import { logoMarks, readable } from "../kit/brand";
import { buildProject, buildScene, strongest, type SceneSpec } from "../kit/build";
import { applyShot, readShot, SHOTS, type ShotSpec } from "../kit/shot";
import { DEEP } from "../kit/depth";
import { applyLinks, readLinks } from "../kit/link";
import { calm, resize, shift } from "../kit/retouch";
import { bindPics, carryPics, fillPics, readPics, type PicSpec } from "../kit/picture";
import { bindSounds, ground, readSounds, vary, type SoundSpec } from "../kit/sound";
import { toShape } from "../kit/shape";
import { rebuildKeep, resizeProject, restyleProject, retempoProject } from "../kit/edit";
import { follow } from "../kit/narrate";
import { sfxInfo, SONGS } from "../audio/library-index";
import { brandArt, readBrand, type ArtAsset } from "../engine/brand";
import { OPENS, readDraw, readMusic, sanitize, TRANS } from "../engine/sanitize";
import { uid } from "../engine/rng";
import type { Brand, DrawPlan, Layer, Music, Project, Scene, SfxCue, Transition } from "../engine/types";

export interface StoryScene extends SceneSpec { id?: string; /** 絵や言葉に付ける音（kit/sound.ts） */ sounds?: SoundSpec[]; /** この動画のために作ってもらう画像（kit/picture.ts） */ pics?: PicSpec[]; /** 動きと音だけを静かにする */ calm?: boolean }
export interface Story { name: string; style: string; alt: number; w: number; h: number; fps?: number; song: string | null; bpm?: number; music?: Music; /** 全部の場面を静かにする */ calm?: boolean; /** 前の動画で使った音の id。自動の小さな音は、これを避けて選ぶ */ before?: string[]; /** 会社の設定と、そのロゴの絵 */ brand?: Brand; art?: ArtAsset[]; /** 作ってもらう画像の、そろえる見た目 */ look?: string; /** 絵の作り方（kit/way.ts） */ draw?: DrawPlan; scenes: StoryScene[] }

/** 返事の文章から JSON を取り出す。前後の説明や ``` が付いていても読む。途中で切れていたら閉じて読む */
export function pickJson(s: string): unknown {
  const a = s.search(/[{[]/); if (a < 0) throw new Error("返事の中に台本が見つかりませんでした");
  let d = 0, q = false, esc = false, end = -1; const st: string[] = [];
  for (let i = a; i < s.length; i++) { const c = s[i]!; if (q) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === "{" || c === "[") { d++; st.push(c === "{" ? "}" : "]"); } else if (c === "}" || c === "]") { d--; st.pop(); if (!d) { end = i + 1; break; } } }
  const tidy = (x: string) => x.replace(/,\s*([}\]])/g, "$1");
  if (end > 0) { try { return JSON.parse(s.slice(a, end)); } catch { try { return JSON.parse(tidy(s.slice(a, end))); } catch { throw new Error("返事の形が崩れていて読めませんでした。もう一度試してください"); } } }
  let cut = s.slice(a); for (let k = 0; k < 40; k++) { const j = Math.max(cut.lastIndexOf("}"), cut.lastIndexOf("]")); if (j < 1) break; cut = cut.slice(0, j + 1); const z: string[] = []; let qq = false, ee = false; for (const c of cut) { if (qq) { if (ee) ee = false; else if (c === "\\") ee = true; else if (c === '"') qq = false; continue; } if (c === '"') qq = true; else if (c === "{") z.push("}"); else if (c === "[") z.push("]"); else if (c === "}" || c === "]") z.pop(); } try { return JSON.parse(tidy(cut + z.reverse().join(""))); } catch { cut = cut.slice(0, j); } }
  throw new Error("返事が途中で切れていました。短くしてもう一度試してください");
}
const num = (v: unknown, d: number, a: number, b: number): number => { const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN; return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const text = (v: unknown, max: number): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").replace(/\\n/g, "\n").slice(0, max);
function slotValue(s: Slot, v: unknown): unknown {
  switch (s.kind) {
    case "text": return text(v, 120); case "long": return text(Array.isArray(v) ? v.join("\n") : v, 600);
    case "num": return typeof v === "string" ? parseFloat(v.replace(/[,，]/g, "")) || 0 : num(v, Number(s.def) || 0, -1e12, 1e12);
    case "bool": return v === true || v === "true"; case "image": return typeof v === "string" ? v : ""; case "images": return (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\n,、]/) : []).map((x) => text(x, 80).trim()).filter(Boolean).slice(0, s.max ?? 9);
    case "choice": return (s.options ?? []).some(([k]) => k === String(v)) ? String(v) : s.def;
    case "items": { const a = (Array.isArray(v) ? v : typeof v === "string" ? v.split("\n") : []).map((x) => (x && typeof x === "object" ? [(x as { label?: unknown; title?: unknown; text?: unknown }).label ?? (x as { title?: unknown }).title ?? (x as { text?: unknown }).text, (x as { value?: unknown; body?: unknown; note?: unknown }).value ?? (x as { body?: unknown }).body ?? (x as { note?: unknown }).note].filter((q) => q !== undefined && q !== "").join("：") : text(x, 200))).filter(Boolean).slice(0, s.max ?? 8); return a.length ? a : s.def; }
    case "pairs": { const a = (Array.isArray(v) ? v : []).flatMap((x) => (x && typeof x === "object" ? [{ label: text((x as { label?: unknown }).label, 60), value: num((x as { value?: unknown }).value, 0, -1e12, 1e12), ...((x as { hi?: unknown }).hi ? { hi: true } : {}), ...((x as { note?: unknown }).note ? { note: text((x as { note?: unknown }).note, 60) } : {}) }] : [])).slice(0, s.max ?? 8); return a.length ? a : s.def; }
  }
}
function trans(v: unknown): SceneSpec["trans"] {
  const t = typeof v === "string" ? { type: v } : v; if (!t || typeof t !== "object") return undefined; const x = t as Transition; if (x.type === ("auto" as string)) return "auto"; if (x.type === "cut") return "cut"; if (!(TRANS as readonly string[]).includes(x.type)) return undefined;
  return { type: x.type, dur: num(x.dur, 0.6, 0.1, 2), lead: num(x.lead, 0.4, 0, 1), ...(["l", "r", "u", "d"].includes(x.dir as string) ? { dir: x.dir } : {}), ...(typeof x.color === "string" ? { color: x.color } : {}), ...((OPENS as readonly string[]).includes(x.shape as string) ? { shape: x.shape } : {}) };
}
/** どんな JSON が来ても、作れる台本に直す。直した所は notes に残す */
const WORDS = new Set<string>(["text", "long", "items", "pairs"]), MANY = new Set<string>(["items", "pairs"]);
/** 欄の名前違いは近い欄に回し、書かれなかった文字の欄は空にする（見本の文が作品に紛れ込まないように） */
function fill(id: string, slots: Slot[], given: Record<string, unknown>, partial: boolean, i: number, notes: string[]): Record<string, unknown> {
  const o: Record<string, unknown> = {}, miss = () => slots.filter((k) => o[k.k] === undefined && WORDS.has(k.kind)), at = `${i + 1}番目の場面（${id}）`;
  for (const k of slots) if (given[k.k] !== undefined && given[k.k] !== null) o[k.k] = slotValue(k, given[k.k]);
  for (const [k, v] of Object.entries(given)) { if (slots.some((q) => q.k === k) || k.startsWith("_")) continue; const c = miss().filter((q) => MANY.has(q.kind) === Array.isArray(v)); if (c.length) { o[c[0]!.k] = slotValue(c[0]!, v); notes.push(`${at}の欄「${k}」は無いので「${c[0]!.k}」に入れました`); } else notes.push(`${at}に欄「${k}」はありません（使えるのは ${slots.map((q) => q.k).join("、")}）`); }
  if (!partial) { const m = miss(); for (const k of m) o[k.k] = MANY.has(k.kind) ? [] : ""; if (m.length) notes.push(`${at}で書かれていない欄を空にしました：${m.map((k) => `${k.k}（${k.label}）`).join("、")}`); }
  return o;
}
/** 見せ場の主役。名前だけでも、{of, what} でも書ける */
const readStar = (v: unknown): Scene["star"] | null => { if (typeof v === "string") return v.trim() ? { of: v.trim() } : null; const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {}; return typeof o.of === "string" && o.of.trim() ? { of: o.of.trim(), ...(typeof o.what === "string" && o.what.trim() ? { what: o.what.trim() } : {}) } : null; };
function shotOf(v: unknown, i: number, notes?: string[]): ShotSpec | null { if (v === undefined || v === null || v === false) return null; const s = readShot(v); if (!s) notes?.push(`${i + 1}番目の場面の shot は、${Object.keys(SHOTS).join("・")} のどれかで書いてください`); return s; }
export function readStory(x: unknown, base?: Partial<Story>): { story: Story; notes: string[] } {
  const o0 = (Array.isArray(x) ? { scenes: x } : x && typeof x === "object" ? ("story" in x ? (x as { story: unknown }).story : x) : {}) as Record<string, unknown>, notes: string[] = [];
  // 形（横・縦・正方形）の作り分けは、読む前に済ませる
  if (Array.isArray(o0.scenes)) { const q = toShape(o0, (y) => storyProject(readStory(y).story).project); notes.push(...q.notes); return ((r) => ({ story: r.story, notes: [...notes, ...r.notes] }))(readFlat(q.raw, base)); }
  return readFlat(o0, base);
}
function readFlat(o: Record<string, unknown>, base?: Partial<Story>): { story: Story; notes: string[] } {
  const notes: string[] = [];
  const style = STYLES.some((s) => s.id === o.style) ? (o.style as string) : (o.style !== undefined && notes.push(`作風「${String(o.style)}」はないので、近い物に替えました`), base?.style ?? "swiss");
  if (typeof o.song === "string" && o.song !== "none" && !SONGS.some((s) => s.id === (o.song as string).replace(/^song:/, ""))) notes.push(`曲「${o.song}」はありません。使えるのは ${SONGS.map((s) => s.id).join("、")}`);
  const song = o.song === null || o.song === "none" ? null : typeof o.song === "string" ? (SONGS.some((s) => s.id === (o.song as string).replace(/^song:/, "")) ? o.song.replace(/^song:/, "") : base?.song ?? null) : base?.song === undefined ? null : base.song;
  const scenes = (Array.isArray(o.scenes) ? o.scenes : []).slice(0, 60).flatMap((s: unknown, i: number): StoryScene[] => {
    if (!s || typeof s !== "object") return []; const q = s as Record<string, unknown>, r = typeof q.recipe === "string" ? recipeOf(q.recipe) : undefined, layers = Array.isArray(q.layers) ? (q.layers as Layer[]) : undefined;
    // 何も置いていない場面は、元の作品にある時だけ残す
    const blank = !!layers && !r && typeof q.id === "string" && !!base?.scenes?.some((x) => x.id === q.id && !x.recipe);
    if (!r && !layers?.length && !blank) { notes.push(`${i + 1}番目の場面の型「${String(q.recipe ?? "")}」はないので飛ばしました`); return []; }
    const given = (q.slots && typeof q.slots === "object" ? q.slots : {}) as Record<string, unknown>;
    return [{ ...(typeof q.id === "string" ? { id: q.id } : {}), ...(r ? { recipe: r.id, slots: fill(r.id, r.slots, given, typeof q.id === "string", i, notes) } : {}), beats: q.dur !== undefined && q.beats === undefined ? undefined : num(q.beats, r?.beats ?? 8, 1, 128), ...(q.dur !== undefined && q.beats === undefined ? { dur: num(q.dur, 4, 0.3, 120) } : {}), ...(q.ground !== undefined ? { ground: Math.round(num(q.ground, i, 0, 9)) } : {}), trans: trans(q.trans), ...(typeof q.deep === "boolean" ? { deep: q.deep } : {}), ...(typeof q.calm === "boolean" ? { calm: q.calm } : {}), ...(typeof q.accent === "boolean" || (q.accent && typeof q.accent === "object" && !Array.isArray(q.accent)) ? { accent: q.accent as SceneSpec["accent"] } : {}), ...(readStar(q.star) ? { star: readStar(q.star)! } : {}), ...(typeof q.still === "string" && q.still.trim() ? { still: q.still.trim() } : {}), ...(typeof q.logo === "boolean" ? { logo: q.logo } : {}), ...(shotOf(q.shot, i, notes) ? { shot: shotOf(q.shot, i)! } : {}), ...(readLinks(q.link).length ? { link: readLinks(q.link) } : {}), ...(readSounds(q.sounds).length ? { sounds: readSounds(q.sounds) } : {}), ...(readPics(q.pics) ? { pics: readPics(q.pics)! } : {}), ...(typeof q.name === "string" ? { name: q.name } : {}), ...(typeof q.note === "string" ? { note: q.note } : {}), ...(q.say !== undefined ? { say: text(Array.isArray(q.say) ? q.say.join("\n") : q.say, 2000) } : {}), ...(layers ? { layers } : {}), ...(q.tune && typeof q.tune === "object" && !Array.isArray(q.tune) ? { tune: q.tune as Record<string, unknown> } : {}), ...(q.bg ? { bg: q.bg as Scene["bg"] } : {}), ...(q.cam ? { cam: q.cam as Scene["cam"] } : {}), ...(Array.isArray(q.fx) ? { fx: q.fx as Scene["fx"] } : {}) }];
  });
  if (!scenes.length) throw new Error("台本に場面が1つもありませんでした");
  const br = o.brand && typeof o.brand === "object" ? readBrand(o.brand) : null, art = br?.brand ? brandArt(o.brand) : []; if (typeof o.brand === "string") notes.push(`会社の設定「${o.brand}」のファイルが見つかりませんでした。設定なしで作りました`); notes.push(...(br?.notes ?? []));
  const even = (n: number) => Math.round(n / 2) * 2, before = (Array.isArray(o.before) ? o.before : typeof o.before === "string" ? o.before.split(/[,、\s]+/) : []).filter((x): x is string => typeof x === "string" && !!sfxInfo(x)).slice(0, 80);
  return { story: { name: text(o.name, 80) || base?.name || "新しい動画", style, alt: Math.round(num(o.alt, base?.alt ?? -1, -1, styleOf(style).alts.length - 1)), w: even(num(o.w, base?.w ?? 1920, 64, 7680)), h: even(num(o.h, base?.h ?? 1080, 64, 7680)), ...(o.fps ? { fps: num(o.fps, 30, 1, 120) } : {}), song, ...(o.bpm ? { bpm: num(o.bpm, 120, 40, 220) } : base?.bpm ? { bpm: base.bpm } : {}), ...(Object.keys(readMusic(o.music)).length ? { music: readMusic(o.music) } : base?.music ? { music: base.music } : {}), ...(br?.brand ? { brand: br.brand } : base?.brand ? { brand: base.brand } : {}), ...(art.length ? { art } : base?.art ? { art: base.art } : {}), ...(o.calm === true ? { calm: true } : {}), ...(before.length ? { before } : {}), ...(typeof o.look === "string" && o.look.trim() ? { look: o.look.trim().slice(0, 200) } : base?.look ? { look: base.look } : {}), ...(readDraw(o.draw) ?? base?.draw ? { draw: readDraw(o.draw) ?? base!.draw! } : {}), scenes }, notes };
}
/** 台本から作品を組み立てる */
export function storyProject(s0: Story, assets: Project["assets"] = []): { project: Project; notes: string[] } {
  const s: Story = { ...s0, scenes: fillPics(carryPics(s0.scenes), assets) };
  const song = s.song ? SONGS.find((x) => x.id === s.song) : undefined, st = styleOf(s.style);
  const p = buildProject({ name: s.name, style: s.style, w: s.w, h: s.h, fps: s.fps, bpm: song?.bpm ?? s.bpm ?? st.bpm, scenes: s.scenes, ...(song ? { song: "song:" + song.id } : {}), ...(s.brand ? { brand: s.brand } : s.alt >= 0 ? { palette: st.alts[s.alt]?.palette } : {}) });
  p.assets = [...assets, ...(s.art ?? []).filter((a) => !assets.some((q) => q.id === a.id))]; if (s.music) p.audio.music = s.music; if (s.look) p.look = s.look; if (s.draw) p.draw = s.draw; let r = sanitize(p); const notes = [...r.notes];
  // 型で組んだ後の手直し。「_3」と書くと、その場面の3番目の物を指す
  s.scenes.forEach((x, i) => { if (!x.tune || !r.project.scenes[i]) return; const sc = r.project.scenes[i]!, full = (id: unknown) => (typeof id === "string" && /^_\d+$/.test(id) ? sc.id + id : id), t = x.tune as Patch, set = (Array.isArray(t.set) ? t.set : []).map((u) => ({ ...u, id: full(u?.id) as string }));
    for (const id of [...set.map((u) => u.id), ...(Array.isArray(t.remove) ? t.remove.map(full) : [])]) if (!sc.layers.some((l) => l.id === id)) notes.push(`${i + 1}番目の場面の手直し：「${String(id)}」はありません（scene で番号を見られます）`);
    const { slots: _s, ...rest } = t, cam = t.scene?.cam; if (cam && sc.recipe?.at?.deep && Object.keys(cam).every((k) => ["hand", "shake", "beat"].includes(k))) rest.scene = { ...t.scene, cam: { ...sc.cam, ...cam } }; // 揺れだけを書いた時は、型の奥行きのカメラを残して足す
    r = applyPatch(r.project, i, { ...rest, set, ...(Array.isArray(t.remove) ? { remove: t.remove.map(full) } : {}), ...(Array.isArray(t.order) ? { order: t.order.map(full) } : {}) }); notes.push(...r.notes); });
  // 「もう少し右に」は残す物が決まる前に、「ここの字を大きく」は、残した物の置き場所も決まってから当てる
  const nudge = (name: "move" | "size", f: typeof resize): void => s.scenes.forEach((x, i) => { const z = (x.tune as Record<string, unknown> | undefined)?.[name]; if (!z || typeof z !== "object" || Array.isArray(z) || !r.project.scenes[i]) return; const k = f(r.project, i, z as Record<string, unknown>); notes.push(...k.notes); r = sanitize({ ...r.project, scenes: r.project.scenes.map((q, j) => (j === i ? k.scene : q)) }); notes.push(...r.notes); });
  nudge("move", shift);
  if (s.calm || s.scenes.some((x) => x.calm)) r = { ...r, project: calm(r.project, (i) => s.scenes[i]?.calm ?? !!s.calm) };
  if (s.scenes.some((x) => x.link)) { const k = applyLinks(r.project, s.scenes); notes.push(...k.notes); r = sanitize(k.project); notes.push(...r.notes); }
  nudge("size", resize);
  // カメラの指示は、手直しと、残した物の置き場所が決まってから当てる
  s.scenes.forEach((x, i) => { if (!x.shot || !r.project.scenes[i]) return; const k = applyShot(r.project, i, x.shot); notes.push(...k.notes); r = sanitize({ ...r.project, scenes: r.project.scenes.map((q, j) => (j === i ? k.scene : q)) }); notes.push(...r.notes); });
  // 頼んだ画像の予定を先に入れる。音は、画像が届いた後の姿（本物らしい絵か）に合わせて選ぶ
  if (s.scenes.some((x) => x.pics)) { const k = bindPics(r.project, s.scenes); notes.push(...k.notes); r = sanitize(k.project); notes.push(...r.notes); }
  { const k = bindSounds(r.project, s.scenes, (i) => s.scenes[i]?.calm ?? !!s.calm); notes.push(...k.notes); r = sanitize(vary(ground(k.project, s.before), s.before ?? [])); notes.push(...r.notes); }
  // 残した物や手直しで置き場所の変わった字を、会社の色でもう一度見る
  if (s.brand) { r = { ...r, project: { ...r.project, scenes: r.project.scenes.map((_, i) => readable(r.project, i)) } }; notes.push(...logoMarks(r.project).notes); }
  return { project: r.project, notes };
}
/** いまの作品を台本の形に戻す（書き直しを頼む時に渡す） */
export function toStory(p: Project): Story {
  const b = 60 / p.audio.bpm, st = styleOf(p.style), alt = st.alts.findIndex((a) => JSON.stringify(a.palette) === JSON.stringify(p.palette));
  return { name: p.name, style: st.id, alt, w: p.w, h: p.h, song: p.audio.bgm?.src.startsWith("song:") ? p.audio.bgm.src.slice(5) : null, bpm: p.audio.bpm, ...(p.audio.music ? { music: p.audio.music } : {}), ...(p.look ? { look: p.look } : {}), ...(p.draw ? { draw: p.draw } : {}), scenes: p.scenes.map((s) => { const { _ground, ...slots } = s.recipe?.slots ?? {}; return { id: s.id, beats: +(s.dur / b).toFixed(2), ...(s.recipe ? { recipe: s.recipe.id, slots, ground: Number(_ground) || 0, ...(DEEP.includes(s.recipe.id) && !s.recipe.at?.deep ? { deep: false } : {}) } : { name: s.name ?? "自由な場面", layers: [] }), ...(s.trans ? { trans: { type: s.trans.type, dur: s.trans.dur, lead: s.trans.lead } } : { trans: "cut" as const }), ...(s.link ? { link: s.link } : {}), ...(s.accent ? { accent: s.accent } : {}), ...(s.star ? { star: s.star } : {}), ...(s.still ? { still: s.still } : {}), ...(s.logo !== undefined ? { logo: s.logo } : {}), ...(s.note ? { note: s.note } : {}), ...(s.say ? { say: s.say } : {}) }; }) };
}
/** 書き直した台本を、いまの作品に重ねる。同じ id の場面は、手で直した所を残したまま中身だけ替える */
export function applyStory(p0: Project, s: Story): Project {
  let p: Project = JSON.parse(JSON.stringify(p0)); const was = toStory(p0);
  if (s.style !== was.style || s.alt !== was.alt) p = restyleProject(p, s.style, s.alt);
  if (s.w !== p.w || s.h !== p.h) p = resizeProject(p, s.w, s.h);
  const song = s.song !== was.song && s.song ? SONGS.find((x) => x.id === s.song) : undefined, bpm = song?.bpm ?? (s.bpm && s.bpm !== was.bpm ? s.bpm : p.audio.bpm);
  if (Math.abs(bpm - p.audio.bpm) > 0.01) p = retempoProject(p, bpm);
  if (song) p.audio.bgm = { src: "song:" + song.id, fadeOut: 1.4, fit: true }; else if (s.song === null && was.song) delete p.audio.bgm;
  const by = new Map(p.scenes.map((x) => [x.id, x])), used = new Set<string>(), scenes: Scene[] = [], cues: SfxCue[] = p.audio.sfx.filter((c) => !c.sc), b = 60 / p.audio.bpm;
  s.scenes.forEach((x, i) => {
    const o = x.id && !used.has(x.id) ? by.get(x.id) : undefined, dur = x.dur ?? (x.beats ? x.beats * b : undefined);
    if (o && (!x.recipe || o.recipe?.id === x.recipe)) {
      used.add(o.id); const slots = { ...x.slots, ...(x.ground !== undefined ? { _ground: x.ground } : {}) }, same = !o.recipe || (Object.entries(slots).every(([k, v]) => JSON.stringify(o.recipe!.slots[k]) === JSON.stringify(v)) && Math.abs((dur ?? o.dur) - o.dur) < 0.02 && (x.deep === undefined || !DEEP.includes(o.recipe.id) || x.deep === !!o.recipe.at?.deep));
      const r = same ? null : rebuildKeep(p, o, i, { slots, ...(dur ? { dur } : {}), ...(x.deep !== undefined ? { deep: x.deep } : {}) }), sc: Scene = r?.scene ?? { ...o, dur: o.recipe ? o.dur : dur ?? o.dur }; if (x.note) sc.note = x.note; if (x.star) sc.star = x.star; if (x.still) sc.still = x.still; if (x.logo !== undefined) sc.logo = x.logo; if (x.accent === false) delete sc.accent; else if (x.accent && (x.accent !== true || !sc.accent)) sc.accent = x.accent === true ? { t: strongest(p.audio.sfx.filter((c) => c.sc === o.id))?.t ?? 0 } : { ...x.accent }; if (x.say !== undefined) { if (x.say.trim()) sc.say = x.say; else delete sc.say; } if (x.trans === "cut") delete sc.trans; else if (x.trans && x.trans !== "auto" && x.trans.type !== o.trans?.type) sc.trans = x.trans;
      scenes.push(sc); cues.push(...(r?.sfx ?? p.audio.sfx.filter((c) => c.sc === o.id)));
    } else { const r = buildScene({ w: p.w, h: p.h, style: s.style, bpm: p.audio.bpm, ...(p.brand ? { brand: p.brand } : {}) }, x, i, uid("s")); scenes.push(r.scene); cues.push(...r.sfx); }
  });
  p = { ...p, scenes, audio: { ...p.audio } }; if (p.scenes[0]) delete p.scenes[0].trans; p.audio.sfx = cues; if (s.music) p.audio.music = s.music; if (s.draw) p.draw = s.draw; p.name = s.name;
  const q = sanitize(follow(p0, p)).project, z = s.scenes.some((x) => x.link) ? sanitize(applyLinks(q, s.scenes.map((x, i) => (q.scenes[i]?.link && JSON.stringify(q.scenes[i]!.link) === JSON.stringify(x.link) ? {} : x))).project).project : q;
  const u = s.scenes.some((x) => x.pics) ? sanitize(bindPics(z, s.scenes).project).project : z; return s.scenes.some((x) => x.sounds) ? sanitize(bindSounds(u, s.scenes).project).project : u;
}

/* ---------- 1場面だけの手直し ---------- */
export interface Patch { set?: (Partial<Layer> & { id: string })[]; add?: Layer[]; remove?: string[]; order?: string[]; scene?: Partial<Pick<Scene, "bg" | "cam" | "fx" | "trans" | "link" | "dur" | "name" | "step" | "say">>; slots?: Record<string, unknown>; sfx?: { t: number; sound: string; vol?: number }[] }
/** 変える所だけを書いた差分を、場面に当てる */
export function applyPatch(p0: Project, i: number, x: unknown): { project: Project; notes: string[] } {
  if (!x || typeof x !== "object") throw new Error("返事の形が違っていました"); const q = x as Patch; let p: Project = JSON.parse(JSON.stringify(p0)); const id = p.scenes[i]!.id;
  if (q.slots && p.scenes[i]!.recipe) { const rc = recipeOf(p.scenes[i]!.recipe!.id), v = Object.fromEntries((rc?.slots ?? []).filter((s) => q.slots![s.k] !== undefined).map((s) => [s.k, slotValue(s, q.slots![s.k])])); if (q.slots._ground !== undefined) v._ground = Math.round(num(q.slots._ground, 0, 0, 9)); const r = rebuildKeep(p, p.scenes[i]!, i, { slots: v }); if (r) { p = { ...p, scenes: p.scenes.map((s, j) => (j === i ? r.scene : s)), audio: { ...p.audio, sfx: [...p.audio.sfx.filter((c) => c.sc !== id), ...r.sfx] } }; } }
  const s = p.scenes[i]!, L = s.layers;
  for (const u of Array.isArray(q.set) ? q.set : []) { const j = L.findIndex((l) => l.id === u?.id); if (j < 0) continue; const n = { ...L[j]!, ...u } as Record<string, unknown>; for (const k of Object.keys(n)) if (n[k] === null && k !== "fill") delete n[k]; L[j] = n as unknown as Layer; }
  if (Array.isArray(q.remove)) s.layers = L.filter((l) => !q.remove!.includes(l.id));
  for (const a of Array.isArray(q.add) ? q.add : []) if (a && typeof a === "object") { const n = { ...a, id: a.id && !p.scenes.some((z) => z.layers.some((l) => l.id === a.id)) ? a.id : uid("l") } as Layer; s.layers.push(n); }
  if (Array.isArray(q.order)) { const k = new Map(q.order.map((z, j) => [z, j])); s.layers = s.layers.map((l, j) => [l, k.get(l.id) ?? j] as const).sort((a, b) => a[1] - b[1]).map(([l]) => l); }
  if (q.scene && typeof q.scene === "object") for (const k of ["bg", "cam", "fx", "trans", "link", "dur", "name", "step", "say"] as const) if (q.scene[k] !== undefined) { if (q.scene[k] === null) delete (s as unknown as Record<string, unknown>)[k]; else (s as unknown as Record<string, unknown>)[k] = q.scene[k]; }
  for (const c of Array.isArray(q.sfx) ? q.sfx : []) if (c && typeof c.sound === "string") p.audio.sfx.push({ id: uid("c"), sc: id, t: num(c.t, 0, 0, s.dur), sound: c.sound, ...(c.vol ? { vol: num(c.vol, 1, 0, 2) } : {}) });
  return sanitize(p);
}
