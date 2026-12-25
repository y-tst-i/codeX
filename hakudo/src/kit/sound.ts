import { sfxInfo } from "../audio/library-index";
import { kindOf, METAL, realOf } from "../audio/sfx-about";
import { clash, fit, readReal } from "../audio/sfx-fit";
import { members } from "../engine/link";
import { animLength } from "../engine/text";
import type { Key, Layer, Project, Scene, SfxCue, TextLayer } from "../engine/types";
import type { Style } from "./core";
import { plain } from "./inspect";
import { find } from "./retouch";

/* 効果音を、画面にある物・言葉・動きから選ぶ。型は「題が出る」「1つずつ出る」のような役だけを出し、何を鳴らすかは、その時に動き出す物を見てここで決める */

/** 本人が聞いて外した音。自動では鳴らさず、一覧にも出さない。前に作った作品が鳴らなくならないよう、音そのものは残してある */
export const RETIRED = new Set(["tick_wood", "tick_glass", "tap_tone", "switch", "pop_soft", "pop_bubble", "pop_pluck", "glass_ring"]);
type Role = "title" | "move" | "pop" | "data" | "end" | "hit";
/** 型に渡す役の名前。match が本当の音に替える */
export const ROLES = { title: "@title", move: "@move", pop: "@pop", data: "@data", end: "@end", hit: "@hit" } as const satisfies Record<Role, string>;

/** 言葉の意味から選ぶ音。画面の言葉に当てはまる物があれば、作風の音より先に使う。電子音は、電子の物の時だけ */
const MEAN: [RegExp, string][] = [
  [/(朝|昼|夜|正午|夜明け).{0,3}[0-9０-９一二三四五六七八九十]+時|鐘の音|時報/, "k_bell"], [/時刻|時間割|営業時間|スケジュール|カウントダウン/, "scroll"],
  [/開店|開業|オープン|入り?口|ようこそ|いらっしゃい/, "door_open"], [/[0-9０-９]\s*円|[¥￥]|割引|半額|値下げ|お得|貯金|節約/, "coins"],
  [/写真|撮影|カメラ/, "camera"], [/徒歩|歩いて|歩く|歩こう|散歩|足音|一歩/, "step_stone"], [/雪道|雪原|初雪|積も/, "step_snow"], [/草原|芝生|公園|森/, "step_grass"],
  [/読む|読書|本屋|絵本|小説|図書|めくる/, "page"], [/書く|書き込|手書き|手紙|メモ|日記|署名|お?申し?込/, "pen"], [/おみやげ|お土産|贈り物|プレゼント|包む|包装/, "crumple"], [/梱包|荷物|発送|お届け|配送|宅配/, "tape"],
  [/切る|切り取|カット|裁断/, "slice"], [/刻む|仕込み|下ごしらえ/, "chop"], [/煮る|煮込|鍋|スープ|だし/, "pot"], [/ごはん|定食|お皿|ランチ|カフェ|喫茶/, "k_plate"], [/生地|毛布|シャツ|着る|洋服|肌ざわり/, "cloth"],
  [/承認|認定|合格|証明|公認/, "stamp_press"], [/拍手|おめでとう|ありがとう/, "clap_hands"], [/鍵|施錠|ロック/, "latch"], [/ノック/, "knock"], [/入力|打ち込/, "type_run"], [/通知/, "notify"], [/メール|送信/, "send"]
];
/** 意味で決まらない言葉に使う、作風ごとの小さな音。題が続いても同じ音にならないよう、場面ごとに順に使う */
const WORDS: Record<string, string[]> = {
  swiss: ["swish_flick", "chop", "thump_soft"], mincho: ["book_place", "cloth", "stamp_press"], riso: ["book_place", "cloth", "leather"], cinema: ["whoosh_airy", "hit_drop", "cloth"], pop: ["thump_soft", "swoosh_in", "snap"], tech: ["click", "thump_soft", "latch"],
  kami: ["cloth", "leather", "book_place"], studio: ["leather", "whoosh_soft", "hit_drop"], onban: ["snap", "thump_soft", "swish_flick"], rosen: ["latch", "swoosh_in", "thump_soft"], keynote: ["leather", "whoosh_soft", "cloth"], crayon: ["pen", "book_place", "k_wood"],
  deco: ["leather", "cloth", "latch"], pixel: ["type_key", "hit_drop", "thump_soft"], neon: ["whoosh_airy", "thump_soft", "glitch_short"], ukiyo: ["k_plank", "cloth", "leather"], manga: ["snap", "hit_drop", "swoosh_in"], blueprint: ["pen", "cloth", "book_open"]
};
/** 出方そのものに音がある物 */
const WAY: Partial<Record<string, string>> = { type: "type_key", stamp: "stamp_press", flip: "page", scramble: "glitch_short", outline: "pen" };
/** 物が見えて「出た」と感じる瞬間。動きの長さの何割か */
const LAND: Partial<Record<string, number>> = { pop: 0.3, stamp: 0.7, drop: 0.55, bounce: 0.45, leap: 0.6, left: 0.4, right: 0.4, rise: 0.35, swing: 0.4, zoom: 0.4, draw: 0.1 };
/** 字の下線や囲みのような、言葉の一部として描く線 */
const MARK = new Set(["line", "underline", "scribble", "circleMark"]);

const keysOf = (v: unknown): Key[] => (Array.isArray(v) && v.length > 1 && typeof v[0] === "object" ? (v as Key[]) : []);
/** その物が動き出す時刻（場面の頭から）。はじめから止まって置いてあれば undefined */
export function onset(l: Layer): number | undefined {
  const s = l.start ?? 0; if (l.type === "text" && l.tin && l.tin.type !== "none") return s + (l.tin.delay ?? 0); if (l.in && l.in.type !== "none") return s + (l.in.delay ?? 0);
  const q = l as unknown as Record<string, unknown>, T = ["opacity", "scale", "sx", "sy", "w", "h", "x", "y", "rot"].map((k) => q[k]).concat([(q.trim as { to?: unknown } | undefined)?.to]).flatMap((v) => { const K = keysOf(v), i = K.findIndex((k, j) => K[j + 1] && K[j + 1]!.v !== k.v); return i < 0 ? [] : [K[i]!.t]; });
  return T.length ? s + Math.min(...T) : s > 0 ? s : undefined;
}
const drawn = (l: Layer): boolean => !l.hidden && !["gen", "adjust", "particles", "swarm", "viz"].includes(l.type), size = (l: TextLayer): number => (typeof l.size === "number" ? l.size : 60);
/** 時刻 t に動き出す言葉と物 */
function around(body: Layer[], t: number): { word?: TextLayer; all: string; thing?: Layer } {
  const L = body.filter((l) => { const o = drawn(l) ? onset(l) : undefined; return o !== undefined && o > t - 0.13 && o < t + 0.3; }), W = L.filter((l): l is TextLayer => l.type === "text" && !!plain(l).trim()).sort((a, b) => size(b) - size(a));
  return { word: W[0], all: W.map(plain).join(" "), thing: L.find((l) => l.type !== "text" && !(l.type === "shape" && MARK.has(l.shape))) };
}
/** 音ごとの聞こえやすさの差をならす。低くて聞こえにくい音は上げ、耳に付きやすい音は下げる。腹に響かせる重い音は、そのまま */
export const even = (id: string, vol: number): number => { const e = /^(hit|impact|boom|braam|kick|riser|rise|sub|fall|sting|logo)_/.test(id) ? 3 : sfxInfo(id)?.ear ?? 0; return +(vol * 10 ** (Math.max(-4, Math.min(9, 3 - e)) / 20)).toFixed(2); };
export const meaning = (s: string): string | undefined => MEAN.find(([r]) => r.test(s))?.[1];

/** 写真や本物らしい絵の横では、作り物に聞こえる種類（audio/sfx-about.ts） */
const FAKE = new Set<string>(["elec", "code"]), photo = (L: Layer[]): boolean => L.some((l) => l.type === "image" && !l.hidden && !!l.src);
/** 画面の操作を見せる型。電子音が、その物の音になる */
export const SCREEN = new Set<string | undefined>(["app", "device", "chat"]);
const lifelike = (s: Scene): boolean => !SCREEN.has(s.recipe?.id) && photo(s.layers);
/** 何の音かがはっきり分かる録音。画面にその物が無ければ、別の物の音に聞こえる */
const SURE: [RegExp, RegExp][] = [[/^(creak|door_open|door_slam)$/, /扉|ドア|戸|門|開店|開業|オープン|入り?口|ようこそ|いらっしゃい|きし/], [/^latch$/, /鍵|施錠|ロック|金具|留め|扉|箱/], [/^coins?$/, /円|[¥￥]|お金|硬貨|小銭|割引|半額|値|得|貯|節約/], [/^pot$/, /鍋|煮|スープ|だし|やかん/], [/^step_/, /歩|足|走|道|駅|散|雪|草|森|公園/]];
/** 型が出した役を、画面に合う音に替える。i は何番目の場面か、trans はこの場面の切り替えの音 */
export function match(st: Style, i: number, body: Layer[], cues: SfxCue[], trans?: string): SfxCue[] {
  const P = WORDS[st.id] ?? ["thump_soft", "cloth", "book_place"], used = new Map<string, number>(); let nth = 0; const at = (k: number): string => { const n = P.length; for (let j = 0; j < n; j++) { const s = P[(i + k + j) % n]!; if (s !== trans) return s; } return P[(i + k) % n]!; };
  const out = cues.map((c): SfxCue => {
    const a = around(body, c.t), role = c.sound.startsWith("@") ? (c.sound.slice(1) as Role) : undefined, list = role === "pop" || role === "data", word = !!a.word && (list ? !a.thing : true), of = (word ? a.word : a.thing ?? a.word)?.id, o: SfxCue = { ...c, ...(of ? { of } : {}) };
    if (!role) return o; const own = st.s[role];
    if (!word || role === "end") return { ...o, sound: list && (own === trans || i % 3 === 2) ? at(2) : own }; // 一覧の音も、3場面に1回は替える
    // 言葉。意味 → 出方 → 作風の小さな音、の順に決め、物の音より小さく鳴らす
    const m = meaning(list ? a.all : plain(a.word!)); if (role === "hit") return { ...o, sound: m ?? own };
    const big = role === "title" && i % (P.length + 1) === 0 && own !== trans; return { ...o, sound: m ?? WAY[a.word!.tin?.type ?? ""] ?? (big ? own : at(list ? 2 : nth++)), vol: +((c.vol ?? 1) * (big && !m ? 0.85 : 0.65)).toFixed(2) };
  });
  // 同じ音が続く時は、だんだん控えめにし、高さをわずかに揺らす。階段のように上がっていく高さは、電子音らしく聞こえるので使わない
  return out.map((c, j) => { if (!cues[j]!.sound.startsWith("@")) return c; c = { ...c, vol: even(c.sound, c.vol ?? 1) }; const n = used.get(c.sound) ?? 0; used.set(c.sound, n + 1); const { rate: _r, ...o } = c, r = 1 + (((n * 7) % 5) - 2) * 0.02; return { ...o, ...(n ? { vol: +((c.vol ?? 1) * Math.max(0.68, 1 - n * 0.12)).toFixed(2), ...(r !== 1 ? { rate: +r.toFixed(3) } : {}) } : {}) }; });
}

/** 台本で、絵や言葉を名指しして付ける音。need は、この動画のために作ってもらう音。sound もあれば仮の音として鳴らし、無ければ鳴らさずに残す */
export interface SoundSpec { of: string; sound?: string[] | null; need?: string; /** 作ってもらう音の長さ（秒） */ dur?: number; /** 届いた音の素材の id。無くなったら、sound か無音に戻る */ made?: string; /** 難しい音（true）・簡単な音（false）。省くと文から決める */ hard?: boolean; /** はっきり鳴り続けてほしい秒数 */ hold?: number; /** 聞いて決める、合格の条件 */ pass?: string; /** 入っている音の、だめな点 */ fault?: string; /** 音の見立て。「物／材質／動き／大きさ／近さ／秒」 */ real?: string; /** 本人が聞いて、よいと決めた */ heard?: boolean; /** 鳴らさないと決めた理由 */ why?: string; /** sound も need も書いていないので、見立てから選ぶ */ pick?: boolean; at?: number | "in" | "move" | "out"; vol?: number; rate?: number }
export function readSounds(x: unknown): SoundSpec[] {
  const n = (v: unknown, a: number, b: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : undefined);
  return (Array.isArray(x) ? x : x && typeof x === "object" ? [x] : []).slice(0, 24).flatMap((q: unknown): SoundSpec[] => {
    if (!q || typeof q !== "object") return []; const o = q as Record<string, unknown>, of = typeof o.of === "string" ? o.of.replace(/^[「"]|[」"]$/g, "").trim() : ""; if (!of) return []; const need = typeof o.need === "string" && o.need.trim() ? o.need.trim().slice(0, 120) : undefined, S = (Array.isArray(o.sound) ? o.sound : [o.sound]).filter((s): s is string => typeof s === "string" && !!s && s !== "none").slice(0, 3);
    return [{ of, sound: S.length ? S : null, ...(need ? { need } : {}), ...(n(o.dur, 0.1, 6) !== undefined ? { dur: n(o.dur, 0.1, 6)! } : {}), ...(typeof o.made === "string" && o.made ? { made: o.made } : {}), ...(typeof o.hard === "boolean" ? { hard: o.hard } : {}), ...(n(o.hold, 0, 6) !== undefined ? { hold: n(o.hold, 0, 6)! } : {}), ...(typeof o.pass === "string" && o.pass.trim() ? { pass: o.pass.trim().slice(0, 80) } : {}), ...(typeof o.fault === "string" && o.fault.trim() ? { fault: o.fault.trim().slice(0, 200) } : {}), ...(typeof o.real === "string" && o.real.trim() ? { real: o.real.trim().slice(0, 80), ...(o.sound === undefined && !need ? { pick: true } : {}) } : {}), ...(o.heard === true ? { heard: true } : {}), ...(typeof o.why === "string" && o.why.trim() ? { why: o.why.trim().slice(0, 80) } : {}), ...(n(o.at, 0, 600) !== undefined ? { at: n(o.at, 0, 600)! } : ["in", "move", "out"].includes(o.at as string) ? { at: o.at as "in" } : {}), ...(n(o.vol, 0, 2) !== undefined ? { vol: n(o.vol, 0, 2)! } : {}), ...(n(o.rate, 0.5, 2) !== undefined ? { rate: n(o.rate, 0.5, 2)! } : {}) }];
  });
}
const norm = (s: string): string => s.normalize("NFKC").replace(/[\s*、。，．]/g, ""), CUT = "切り替え";
/** 言葉の途中を指した時は、その字が出る時刻 */
export function wordAt(l: TextLayer, key: string): number {
  const o = onset(l) ?? 0, a = l.tin; if (!a || a.type === "none") return o + (l.in ? (l.in.dur ?? 0.6) * 0.3 : 0); const full = plain(l), by = a.by ?? "char", at = Math.max(0, [...norm(full.slice(0, 400))].join("").indexOf(norm(key))), n = by === "char" ? at : by === "line" ? Math.max(0, full.split("\n").findIndex((r) => norm(r).includes(norm(key)))) : 0;
  return o + (animLength({ ...a, delay: 0 }, n + 1) - animLength({ ...a, delay: 0 }, 1)) + animLength({ ...a, delay: 0 }, 1) * 0.25;
}
function when(s: Scene, L: Layer[], q: SoundSpec): number | undefined {
  if (typeof q.at === "number") return Math.min(q.at, s.dur - 0.05); const T = L.filter((l): l is TextLayer => l.type === "text"); if (T.length && T.length === L.length && q.at === undefined) return Math.min(...T.map((l) => wordAt(l, q.of)));
  if (q.at === "out") { const o = L.find((l) => l.out && l.out.type !== "none"); return o ? Math.max(0, (o.end ?? s.dur) - (o.out!.dur ?? 0.5)) : undefined; }
  if (q.at !== "in" && (s.link ?? []).some((n) => L.some((l) => l.tag === n.to || l.id === n.to))) return 0.05;
  const O = L.flatMap((l) => { const o = onset(l); return o === undefined ? [] : [o + (q.at === "move" || !l.in ? 0.05 : (l.in.dur ?? 0.6) * (LAND[l.in.type] ?? 0.3))]; }); return O.length ? Math.min(...O) : undefined;
}
/** 「of」で指した言葉か絵が、その場面で出る時刻 */
export function spotAt(s: Scene, of: string): number | undefined { const F = find(s, of), L = F.length ? F : members(s, of); return L.length ? when(s, L, { of }) : undefined; }
/** 場面を組み直して言葉や絵の出る時刻が変わった時に、名指しで付けた音と、まだ無い音の印を、いっしょに動かす */
export function follow(a: Scene, b: Scene): <T extends { t: number; of?: string }>(x: T) => T {
  const m = new Map<string, number>(), by = (of: string): number => { let d = m.get(of); if (d === undefined) { const p = spotAt(a, of), q = spotAt(b, of); m.set(of, (d = p === undefined || q === undefined ? 0 : q - p)); } return d; };
  return (x) => { const d = x.of ? by(x.of) : 0; return Math.abs(d) < 0.005 ? x : { ...x, t: +Math.max(0, Math.min(b.dur - 0.05, x.t + d)).toFixed(3) }; };
}
/** 台本の sounds で付けた音か */
export const bound = (sc: string, c: SfxCue): boolean => new RegExp(`^${sc}_s\\d+$`).test(c.id);
const auto = (s: Scene, c: SfxCue): boolean => new RegExp(`^${s.id}_c\\d+$`).test(c.id);
/** 台本の sounds を作品に入れる。言葉に付けた時は、その言葉の自動の音と入れ替わる。quiet の場面は小さく鳴らす */
export function bindSounds(p0: Project, specs: { sounds?: SoundSpec[] }[], quiet: (i: number) => boolean = () => false): { project: Project; notes: string[] } {
  const notes: string[] = [], p: Project = { ...p0, scenes: [...p0.scenes], audio: { ...p0.audio, sfx: [...p0.audio.sfx] } };
  p.scenes.forEach((s0, i) => {
    const Q = specs[i]?.sounds, ids = new Set(s0.layers.map((l) => l.id)), no = (t: string): void => { notes.push(`${i + 1}番目の場面の sounds：${t}`); };
    // 手直しで消した物の音は、いっしょに消す
    let C = p.audio.sfx.filter((c) => c.sc === s0.id && !(auto(s0, c) && c.of && !ids.has(c.of))); const rest = p.audio.sfx.filter((c) => c.sc !== s0.id); if (!Q) { p.audio.sfx = [...rest, ...C]; return; }
    C = C.filter((c) => !new RegExp(`^${s0.id}_s\\d+$`).test(c.id)); const s: Scene = { ...s0 }, need: NonNullable<Scene["need"]> = [], mute: NonNullable<Scene["mute"]> = [], mine: SfxCue[] = [], g = quiet(i) ? 0.45 : 1; let n = 0;
    for (const q0 of Q) {
      const q = { ...q0 }; if (q.of === CUT) { const c = C.find((x) => x.id === `${s.id}_c0`); if (!c) { no("この場面に切り替えの音はありません"); continue; } if (!q.sound) C = C.filter((x) => x !== c); else c.sound = q.sound[0]!; if (q.vol !== undefined) c.vol = q.vol * g; continue; }
      const F = find(s, q.of), L = F.length ? F : members(s, q.of); if (!L.length) { no(`「${q.of}」は見つかりません（画面に出ている言葉か、絵の tag で書いてください）`); continue; }
      const R = q.real ? readReal(q.real) : undefined; if (R && !R.real) no(`「${q.of}」の real の${R.bad.join("・")}が読み取れません（「物／材質／動き／大きさ／近さ／秒」。例：紙のふた／紙／はがす／小／近い／1.2秒）`);
      if (q.pick && R?.real) { const f = fit(R.real, lifelike(s), RETIRED); if (f.ok[0]) q.sound = [f.ok[0]]; else no(R.real.act === "合図" || R.real.mat === "光" ? `「${q.of}」は実際には音がしない物です。鳴らすなら、動きと衝撃の音か、小さな録音を sound に書く。要らなければ "sound":null` : `「${q.of}」（${R.real.thing}）に合う手持ちの音がありません${f.near.length ? `（惜しい音：${f.near.map((x) => `${name(x.id)}＝${x.why}`).join("、")}）` : ""}。主役の音なら need で頼む。ちがうなら "sound":null と why を書いて鳴らさない`); }
      if (!q.pick && !q.need && !q.sound) mute.push({ of: q.of, ...(q.why ? { why: q.why } : {}) });
      const own = new Set(L.map((l) => l.id)), text = L.every((l) => l.type === "text"), whole = text && L.some((l) => norm(plain(l as TextLayer)) === norm(q.of) || norm(plain(l as TextLayer)).startsWith(norm(q.of))), T = when(s, L, q);
      if (T === undefined) { no(`「${q.of}」は動き出す所が無いので、at に秒を書いてください`); continue; } const t = +Math.max(0, T).toFixed(3);
      C = C.filter((c) => !(auto(s, c) && c.of && own.has(c.of) && (!text || whole || Math.abs(c.t - t) < 0.1)));
      const eye = (k: number): Partial<SfxCue> => (q.real && !k ? { real: q.real } : {}), asset = (id: string): boolean => p0.assets.some((a) => a.id === id && a.kind === "audio"), made = q.made && asset(q.made) ? q.made : undefined; if (q.made && !made) delete q.vol; // 届いた音に合わせた大きさは、仮の音には使わない
      if (q.need) need.push({ t, of: q.of, what: q.need, ...(q.dur ? { dur: q.dur } : {}), ...(q.hard !== undefined ? { hard: q.hard } : {}), ...(q.hold !== undefined ? { hold: q.hold } : {}), ...(q.pass ? { pass: q.pass } : {}), ...(q.real ? { real: q.real } : {}), ...(made ? { made, ...(q.fault ? { fault: q.fault } : q.heard ? { heard: true } : {}) } : {}) }); if (made) { mine.push({ id: `${s.id}_s${++n}`, sc: s.id, t, sound: made, vol: +((q.vol ?? 0.9) * g).toFixed(2), ...(q.rate ? { rate: q.rate } : {}), of: q.of }); continue; }
      (q.sound ?? []).forEach((id, k) => { if (asset(id)) { mine.push({ id: `${s.id}_s${++n}`, sc: s.id, t, sound: id, vol: +((q.vol ?? 0.9) * (k ? 0.8 : 1) * g).toFixed(2), ...(q.rate ? { rate: q.rate } : {}), of: q.of }); return; } if (!sfxInfo(id)) { no(`効果音「${id}」はありません（list sfx で見られます）`); return; } if (RETIRED.has(id)) no(`効果音「${id}」は、使わないと決めた音です`); mine.push({ id: `${s.id}_s${++n}`, sc: s.id, t, sound: id, vol: even(id, (q.vol ?? (text ? 0.65 : 0.9)) * (k ? 0.8 : 1) * g), ...(q.rate ? { rate: q.rate } : {}), of: q.of, ...eye(k) }); });
    }
    // 物の音と言葉の音が重なる所は、言葉を引っこめる
    const things = mine.filter((c) => find(s, c.of!).some((l) => l.type !== "text")); C = C.map((c) => (auto(s, c) && c.id !== `${s.id}_c0` && s.layers.some((l) => l.id === c.of && l.type === "text") && things.some((m) => Math.abs(m.t - c.t) < 0.3) ? { ...c, vol: +((c.vol ?? 1) * 0.7).toFixed(2) } : c));
    if (need.length) s.need = need; else delete s.need; if (mute.length) s.mute = mute; else delete s.mute; p.scenes[i] = s; p.audio.sfx = [...rest, ...C, ...mine];
  });
  return { project: p, notes };
}

/** 役どころの似た音の組。前の動画と同じ音が続く時は、この中で替える */
const KIN = ["whoosh_soft whoosh_airy whoosh_cloth swish_soft swoosh_out", "swish_flick swoosh_in whoosh_fast swish_zing", "book_place leather cloth book_open", "card book page tear tape crumple whoosh_cloth", "thump_soft hit_drop k_wood k_plank hit_wood", "latch click tick chop snap type_key", "stamp_press thump_soft hit_drop k_wood k_plank book_place", "k_metal k_tin hit_metal k_plate k_glass", "drop pluck pop_cork bong", "bell_shop bell_desk twinkle k_bell", "sting_soft sting_reveal logo_motif logo_duo logo_bloom logo_door", "confirm confirm2 select success", "coin coins purchase", "impact_punch impact_metal impact_classic impact_deep braam_hit", "boom_short boom_deep kick_deep boom_wide boom_heavy", "hit_title hit_punch hit_wood hit_crit", "glitch_short glitch_data glitch_stutter glitch_dropout glitch_burst", "riser_snatch suck_in riser_rush", "scroll toggle type_run", "crash_bright impact_metal logo_bloom", "clap_hands snap", "pen scissors tape", "fall_tape fall_air", "sweep_noise riser_air"].map((s) => s.split(" "));
/** 自動で付いた小さな音のうち、前の動画（before）で使った物を、似た別の音に替える。言葉の意味や出方で決まった音と、台本で名指しした音は、その物の音なので替えない */
export function vary(p: Project, before: string[]): Project {
  const B = new Set(before); if (!B.size) return p; const used = new Set(p.audio.sfx.map((c) => c.sound)), to = new Map<string, string>(), by = new Map(p.scenes.map((s) => [s.id, s]));
  const kin = (id: string): string => { let r = to.get(id); if (r) return r; r = id; for (const free of [true, false]) { for (const g of KIN) { const k = g.indexOf(id); if (k < 0) continue; const hit = [...g.slice(k + 1), ...g.slice(0, k)].find((x) => !B.has(x) && !RETIRED.has(x) && (!free || !used.has(x))); if (hit) { r = hit; break; } } if (r !== id) break; } to.set(id, r); used.add(r); return r; };
  return { ...p, audio: { ...p.audio, sfx: p.audio.sfx.map((c) => {
    const s = c.sc ? by.get(c.sc) : undefined; if (!s || !B.has(c.sound) || !auto(s, c)) return c; const ok = (n: string): boolean => !lifelike(s) || !FAKE.has(kindOf(n) ?? ""); const T = s.layers.filter((l): l is TextLayer => l.type === "text"), w = T.find((l) => l.id === c.of);
    if (c.id !== `${s.id}_c0` && (T.some((l) => meaning(plain(l)) === c.sound) || (w?.tin && WAY[w.tin.type] === c.sound))) return c; const n = kin(c.sound); return n === c.sound || !ok(n) ? c : { ...c, sound: n, vol: +(((c.vol ?? 1) * even(n, 1)) / even(c.sound, 1)).toFixed(2) };
  }) } };
}
/** 自動で付いた音のうち、本物らしい絵の横で作り物に聞こえる物を、物を鳴らした小さな音に替える。絵を後から足した場面にも効くように、台本を全部入れた後に通す */
export function ground(p: Project): Project {
  const T = ["cloth", "book_place", "k_soft"], by = new Map(p.scenes.map((s) => [s.id, s])); let n = 0;
  return { ...p, audio: { ...p.audio, sfx: p.audio.sfx.map((c) => { const s = c.sc ? by.get(c.sc) : undefined; if (!s || c.id === `${s.id}_c0` || !auto(s, c) || !FAKE.has(kindOf(c.sound) ?? "") || !lifelike(s)) return c; const to = T[n++ % T.length]!; return { ...c, sound: to, vol: +(((c.vol ?? 1) * even(to, 1)) / even(c.sound, 1)).toFixed(2) }; }) } };
}
/** 次の動画の before に書く、この動画で使った内蔵の音 */
export const usedSounds = (p: Project): string[] => [...new Set(p.audio.sfx.map((c) => c.sound))].filter((s) => sfxInfo(s));

/** 打つ音・刻む音は、続いて鳴るのが自然 */
const KEYS = new Set(["type_key", "tick", "click"]);
export const soundName = (id: string): string => sfxInfo(id)?.label ?? id;
const SAY: Partial<Record<string, string>> = { elec: "［電子音］", code: "［コードで作った物の音］" };
const name = soundName, about = (id: string): string => { const r = realOf(id); return name(id) + (SAY[kindOf(id) ?? ""] ?? "") + (r ? `［本当は${r}］` : ""); }, cut = (s: string): string => { const x = s.replace(/\s+/g, ""); return [...x].length > 14 ? [...x].slice(0, 13).join("") + "…" : x; };
/** その音が、画面の何の音か */
export function whatOf(s: Scene, c: SfxCue): string {
  if (c.id === `${s.id}_c0`) return "場面の切り替え"; const l = s.layers.find((x) => x.id === c.of), T = l?.type === "text" ? l : undefined; if (T) return `言葉「${cut(plain(T))}」`; if (l) return l.tag && !/^item\d/.test(l.tag) ? `絵「${l.tag}」` : "型の絵";
  if (c.of) return s.layers.some((x) => x.tag === c.of && x.type !== "text") ? `絵「${c.of}」` : `言葉「${cut(c.of)}」`; return s.recipe && auto(s, c) ? "型の動き" : "手で置いた音";
}
/** 場面ごとの、音と画面の対応 */
export function soundSheet(p: Project): string[] {
  const eye = (s: Scene, c: SfxCue): string => { const r = c.real ? readReal(c.real).real : undefined; if (!r) return ""; const w = clash(r, c.sound, lifelike(s)); return `〔${r.thing}・${r.act}→${w ? `✗${w}` : "○"}〕`; };
  const label = (id: string): string => { const a = p.assets.find((x) => x.id === id); return a ? `この動画の音「${a.name}」` : about(id); };
  let t0 = 0; return p.scenes.map((s, i) => {
    const C = [...p.audio.sfx.filter((c) => c.sc === s.id).map((c) => ({ t: c.t, x: `${label(c.sound)}${eye(s, c)}${(s.need ?? []).some((n) => !n.made && n.of === c.of) ? "（仮の音）" : ""}←${whatOf(s, c)}` })), ...(s.accent ? [{ t: s.accent.t ?? 0, x: `${name(s.accent.low ?? "impact_punch")}＋${name(s.accent.high ?? "k_metal")}←見せ場` }] : []), ...(s.need ?? []).filter((n) => !n.made && !p.audio.sfx.some((c) => c.sc === s.id && c.of === n.of)).map((n) => ({ t: n.t, x: `（まだ無音）←「${cut(n.of)}」` }))].sort((a, b) => a.t - b.t), r = `${i + 1}番目　${C.length ? C.map((c) => `${(t0 + c.t).toFixed(1)}秒 ${c.x}`).join("／") : "音なし"}`; t0 += s.dur; return r;
  });
}
/** 画面の物と、音の素性の食い違い */
function misfits(p: Project, s: Scene, i: number, at: number): string[] {
  const A = new Map(p.assets.map((a) => [a.id, a])), words = [...s.layers.flatMap((l) => (l.hidden ? [] : l.type === "text" ? [plain(l)] : l.type === "image" && l.src ? [A.get(l.src)?.what ?? "", l.tag ?? ""] : [])), ...(s.star?.what ? [s.star.what] : []), s.name ?? "", s.note ?? ""].join(" "), real = lifelike(s), soft = /割り?箸|箸|木の[台板箱皿器匙]|木製|紙|布|パン|麺|ごはん|ふた|蓋/.exec(words)?.[0];
  const seen = new Set<string>(); return p.audio.sfx.filter((c) => c.sc === s.id && c.id !== `${s.id}_c0` && !seen.has(c.sound) && !!seen.add(c.sound)).flatMap((c) => {
    const k = kindOf(c.sound), T = `${i + 1}番目　${(at + c.t).toFixed(1)}秒「${name(c.sound)}」`, r = c.real ? readReal(c.real).real : undefined; if (!k) return [];
    if (r) { const w = clash(r, c.sound, real); if (!w) return []; const f = fit(r, real, RETIRED), light = r.act === "合図" || r.mat === "光"; return [`${T}は「${r.thing}」に合いません：${w}。${f.ok.length ? `合うのは ${f.ok.slice(0, 3).map((x) => `${x}（${name(x)}）`).join("・")}` : light ? "外すか、動きと衝撃の音をごく控えめに使う" : "合う手持ちの音は無いので、外す。主役の音なら need で頼む"}`]; }
    if (real && k === "elec") return [`${T}は電子音です。本物らしい絵の横では浮きます。外すか、同じ物の録音に替える（大事な所で、合う録音が無ければ need で頼む）`];
    if (real && k === "code") return [`${T}は、コードで作った物の音です。本物らしい絵の横では機械の音に聞こえます。外して、大事な所なら need で頼む`];
    if (real && soft && METAL.has(c.sound)) return [`${T}は金属の音です（${realOf(c.sound) ?? name(c.sound)}）。画面の「${soft}」の音ではありません。外すか、need で頼む`];
    const g = SURE.find(([r]) => r.test(c.sound)); return g && !g[1].test(words) && (real || !auto(s, c)) ? [`${T}は、本当は「${realOf(c.sound) ?? name(c.sound)}」の音です。画面にその物が無ければ、別の物の音に聞こえます。外すか、need で頼む`] : [];
  });
}
/** 手で置いた、物の音か電子音 */
const placed = (s: Scene, c: SfxCue): boolean => c.sc === s.id && c.id !== `${s.id}_c0` && !auto(s, c) && !!kindOf(c.sound) && (kindOf(c.sound) !== "air" || METAL.has(c.sound));
/** 動画全体のそろい。見立ての書き忘れ・飛び出す音・一度に鳴りすぎる所・作風に合わない電子音の数 */
function whole(p: Project): string[] {
  let t0 = 0; const o: string[] = [], all: { at: number; c: SfxCue; s: Scene }[] = [], none: string[] = []; for (const s of p.scenes) {
    const C = p.audio.sfx.filter((c) => c.sc === s.id), told = new Set(C.filter((c) => c.real).map((c) => c.of ?? c.id)); for (const c of C) { all.push({ at: t0 + c.t, c, s }); if (lifelike(s) && placed(s, c) && !told.has(c.of ?? c.id)) none.push(`${(t0 + c.t).toFixed(1)}秒「${name(c.sound)}」`); } t0 += s.dur; }
  if (none.length) o.push(`見立て（real）の無い音が${none.length}個あります：${none.slice(0, 8).join("・")}${none.length > 8 ? "ほか" : ""}。選ぶ前に「物／材質／動き／大きさ／近さ／秒」を書くと、合うかを調べられます`);
  // 耳での大きさ。物の音どうしで、1つだけ飛び出していないか
  for (const { at, c, s } of all) if (placed(s, c)) { const e = (sfxInfo(c.sound)?.ear ?? 0) + 20 * Math.log10(Math.max(c.vol ?? 1, 0.01)); if (e > 5) o.push(`${at.toFixed(1)}秒「${name(c.sound)}」が、ほかの物の音より大きく飛び出します（vol を ${(((c.vol ?? 1) * 10 ** ((2 - e) / 20))).toFixed(2)} くらいに）`); }
  all.sort((a, b) => a.at - b.at); for (let i = 0; i < all.length; i++) { const G = all.filter((x) => x.at >= all[i]!.at - 1e-6 && x.at < all[i]!.at + 0.12); if (G.length >= 4) { o.push(`${all[i]!.at.toFixed(1)}秒に、${G.length}つの音が重なります（${G.map((x) => name(x.c.sound)).join("・")}）。主役の1つと、支える1つに減らす`); i += G.length - 1; } }
  return o;
}
/** 見せ場の直前の無音が、画面と合っているか。暗転か静止に重なる短い無音だけが、わざとに聞こえる */
function hush(p: Project): string[] {
  let t0 = 0; const S = p.scenes.map((s) => { const at = t0; t0 += s.dur; return { s, at }; }); return S.flatMap(({ s, at }, i) => {
    const a = s.accent; if (!a) return []; const g = a.gap ?? 0.3, T = at + (a.t ?? 0), z = T - g, o: string[] = [], H = `${i + 1}番目：見せ場の直前（${z.toFixed(1)}〜${T.toFixed(1)}秒）の無音`; if (g < 0.02) return [];
    if (g > 0.4) o.push(`${H}が${g.toFixed(2)}秒あります。曲が途切れて聞こえるので、gap を 0.3 以下にする`);
    const F = S.filter((q) => q.at < T - 0.05 && q.at + q.s.dur > z), cues = F.flatMap((q) => p.audio.sfx.filter((c) => c.sc === q.s.id && q.at + c.t > z - 0.12 && q.at + c.t < T - 0.06)); if (cues.length) o.push(`${H}で、「${[...new Set(cues.map((c) => name(c.sound)))].join("」「")}」が鳴りかけて切れます。その音を外すか、鳴り終わってから無音にする`);
    const wake = F.flatMap((q) => q.s.layers.filter((l) => { const n = drawn(l) ? onset(l) : undefined; return n !== undefined && n > 0.05 && q.at + n > z + 0.02 && q.at + n < T - 0.06; })); if (wake.length) o.push(`${H}の間に、画面では新しい物が動き出します。動きが止まるか暗くなってから、無音にする`);
    return o;
  });
}
/** 音の気になる所。描いた絵が無音・同じ音の繰り返し・使わないと決めた音・画面の物と合わない音・置き所の悪い無音 */
export function soundNotes(p: Project): string[] {
  const o: string[] = [], n = new Map<string, number>(); let last = "", run = 0, at = 0;
  p.scenes.forEach((s, i) => {
    const C = p.audio.sfx.filter((c) => c.sc === s.id).sort((a, b) => a.t - b.t), has = new Set([...C.map((c) => c.of), ...(s.need ?? []).map((x) => x.of), ...(s.mute ?? []).map((x) => x.of)]), tags = new Map<string, Layer[]>();
    for (const l of s.layers) if (l.tag && l.type !== "text" && drawn(l) && !new RegExp(`^${s.id}_\\d+$`).test(l.id)) tags.set(l.tag, [...(tags.get(l.tag) ?? []), l]);
    const mute = [...tags].filter(([k, L]) => !has.has(k) && !L.some((l) => has.has(l.id)) && L.some((l) => onset(l) !== undefined)).map(([k]) => `「${k}」`); if (mute.length) o.push(`${i + 1}番目：描いた絵${mute.join("")}が動く時の音がありません（音のする物なら sounds に書く。音のしない物なら、そのままでよい）`);
    for (const c of C) { if (c.id !== `${s.id}_c0`) n.set(c.sound, (n.get(c.sound) ?? 0) + 1); run = c.sound === last ? run + 1 : 1; last = c.sound; if (run === 5 && !KEYS.has(c.sound)) o.push(`${i + 1}番目：「${name(c.sound)}」が5回続きます（途中を sound:null で休ませるか、別の音にする）`); if (RETIRED.has(c.sound)) o.push(`${i + 1}番目：「${name(c.sound)}」は、使わないと決めた音です`); }
  });
  p.scenes.forEach((s, i) => { o.push(...misfits(p, s, i, at)); at += s.dur; }); o.push(...hush(p), ...whole(p));
  for (const [k, v] of n) if (v >= 8 && !KEYS.has(k)) o.push(`「${name(k)}」が全部で${v}回鳴ります（耳につくので、半分を別の音にするか休ませる）`); return [...new Set(o)];
}
