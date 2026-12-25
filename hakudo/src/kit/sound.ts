import { sfxInfo } from "../audio/library-index";
import { byCode, kindOf, METAL, realOf } from "../audio/sfx-about";
import { clash, fit, isSign, readReal } from "../audio/sfx-fit";
import { CLASHES, LETTERS, reasonOf, twin, wayOf } from "../audio/word-fit";
import { members } from "../engine/link";
import { accentCues } from "../engine/render";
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
const FAKE = new Set<string>(["elec", "code", "inst"]), photo = (L: Layer[]): boolean => L.some((l) => l.type === "image" && !l.hidden && !!l.src);
/** 画面の操作を見せる型。電子音が、その物の音になる */
export const SCREEN = new Set<string | undefined>(["app", "device", "chat"]);
/** 写真や本物らしい絵の場面か。頼んだ画像がまだ届いていない場面も、届いた後の姿で考える */
const lifelike = (s: Scene): boolean => !SCREEN.has(s.recipe?.id) && (photo(s.layers) || !!s.pics?.length);
/** 音の世界をそろえる。半分より多くが本物らしい絵の動画では、字や名前だけの場面も、本物の側に合わせる */
const trueTo = (p: Project, s: Scene): boolean => lifelike(s) || (!SCREEN.has(s.recipe?.id) && p.scenes.filter(lifelike).length * 2 > p.scenes.length);
/** 何の音かがはっきり分かる録音。画面にその物が無ければ、別の物の音に聞こえる */
const SURE: [RegExp, RegExp][] = [[/^(creak|door_open|door_slam)$/, /扉|ドア|戸|門|開店|開業|オープン|入り?口|ようこそ|いらっしゃい|きし/], [/^latch$/, /鍵|施錠|ロック|金具|留め|扉|箱/], [/^coins?$/, /円|[¥￥]|お金|硬貨|小銭|割引|半額|値|得|貯|節約/], [/^pot$/, /鍋|煮|スープ|だし|やかん/], [/^step_/, /歩|足|走|道|駅|散|雪|草|森|公園/], [/^swish_zing$/, /刀|剣|刃|包丁|ナイフ|はさみ|斬|切れ味|金属|銀/]];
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
export interface SoundSpec { of: string; sound?: string[] | null; need?: string; /** 作ってもらう音の長さ（秒） */ dur?: number; /** 届いた音の素材の id。無くなったら、sound か無音に戻る */ made?: string; /** 難しい音（true）・簡単な音（false）。省くと文から決める */ hard?: boolean; /** はっきり鳴り続けてほしい秒数 */ hold?: number; /** 聞いて決める、合格の条件 */ pass?: string; /** 入っている音の、だめな点 */ fault?: string; /** 音の見立て。「物／材質／動き／大きさ／近さ／秒」 */ real?: string; /** 本人が聞いて、よいと決めた */ heard?: boolean; /** 鳴らさないと決めた理由。コードで作った音を鳴らす時は、画面の何の勢いか */ why?: string; /** 言葉の時に使う。同じ時に鳴る物の音が、この言葉の音も兼ねる。その物の名前 */ with?: string; /** sound も need も書いていないので、見立てから選ぶ */ pick?: boolean; at?: number | "in" | "move" | "out"; vol?: number; rate?: number }
export function readSounds(x: unknown): SoundSpec[] {
  const n = (v: unknown, a: number, b: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : undefined);
  return (Array.isArray(x) ? x : x && typeof x === "object" ? [x] : []).slice(0, 24).flatMap((q: unknown): SoundSpec[] => {
    if (!q || typeof q !== "object") return []; const o = q as Record<string, unknown>, of = typeof o.of === "string" ? o.of.replace(/^[「"]|[」"]$/g, "").trim() : ""; if (!of) return []; const need = typeof o.need === "string" && o.need.trim() ? o.need.trim().slice(0, 120) : undefined, S = (Array.isArray(o.sound) ? o.sound : [o.sound]).filter((s): s is string => typeof s === "string" && !!s && s !== "none").slice(0, 2);
    return [{ of, sound: S.length ? S : null, ...(need ? { need } : {}), ...(n(o.dur, 0.1, 6) !== undefined ? { dur: n(o.dur, 0.1, 6)! } : {}), ...(typeof o.made === "string" && o.made ? { made: o.made } : {}), ...(typeof o.hard === "boolean" ? { hard: o.hard } : {}), ...(n(o.hold, 0, 6) !== undefined ? { hold: n(o.hold, 0, 6)! } : {}), ...(typeof o.pass === "string" && o.pass.trim() ? { pass: o.pass.trim().slice(0, 80) } : {}), ...(typeof o.fault === "string" && o.fault.trim() ? { fault: o.fault.trim().slice(0, 200) } : {}), ...(typeof o.real === "string" && o.real.trim() ? { real: o.real.trim().slice(0, 80), ...(o.sound === undefined && !need && !o.with ? { pick: true } : {}) } : {}), ...(typeof o.with === "string" && o.with.trim() && !S.length && !need ? { with: o.with.replace(/^[「"]|[」"]$/g, "").trim().slice(0, 60) } : {}), ...(o.heard === true ? { heard: true } : {}), ...(typeof o.why === "string" && o.why.trim() ? { why: o.why.trim().slice(0, 80) } : {}), ...(n(o.at, 0, 600) !== undefined ? { at: n(o.at, 0, 600)! } : ["in", "move", "out"].includes(o.at as string) ? { at: o.at as "in" } : {}), ...(n(o.vol, 0, 2) !== undefined ? { vol: n(o.vol, 0, 2)! } : {}), ...(n(o.rate, 0.5, 2) !== undefined ? { rate: n(o.rate, 0.5, 2)! } : {}) }];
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
      if (q.pick && R?.real) { const f = fit(R.real, trueTo(p, s), RETIRED); if (f.ok[0]) q.sound = [f.ok[0]]; else no(isSign(R.real) || R.real.mat === "光" ? `「${q.of}」は実際には音がしない物です。鳴らすなら、動きと衝撃の音か、小さな録音を sound に書く。要らなければ "sound":null` : `「${q.of}」（${R.real.thing}）に合う手持ちの音がありません${f.near.length ? `（惜しい音：${f.near.map((x) => `${name(x.id)}＝${x.why}`).join("、")}）` : ""}。主役の音なら need で頼む。ちがうなら "sound":null と why を書いて鳴らさない`); }
      if (!q.pick && !q.need && !q.sound) mute.push({ of: q.of, ...(q.why ? { why: q.why } : {}), ...(q.with ? { with: q.with } : {}) });
      const own = new Set(L.map((l) => l.id)), text = L.every((l) => l.type === "text"), whole = text && L.some((l) => norm(plain(l as TextLayer)) === norm(q.of) || norm(plain(l as TextLayer)).startsWith(norm(q.of))), T = when(s, L, q);
      if (T === undefined) { if (!q.pick && !q.need && !q.sound) continue; no(`「${q.of}」は動き出す所が無いので、at に秒を書いてください`); continue; } const t = +Math.max(0, T).toFixed(3);
      C = C.filter((c) => !(auto(s, c) && c.of && own.has(c.of) && (!text || whole || Math.abs(c.t - t) < 0.1)));
      const eye = (k: number): Partial<SfxCue> => ({ ...(q.real && !k ? { real: q.real } : {}), ...(q.why ? { why: q.why } : {}) }), asset = (id: string): boolean => p0.assets.some((a) => a.id === id && a.kind === "audio"), made = q.made && asset(q.made) ? q.made : undefined; if (q.made && !made) delete q.vol; // 届いた音に合わせた大きさは、仮の音には使わない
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
    const s = c.sc ? by.get(c.sc) : undefined; if (!s || !B.has(c.sound) || !auto(s, c)) return c; const T = s.layers.filter((l): l is TextLayer => l.type === "text"), w = T.find((l) => l.id === c.of), ok = (n: string): boolean => !trueTo(p, s) || !FAKE.has(kindOf(n) ?? "");
    if (w && trueTo(p, s)) return c; // 写真の動画の言葉は、選ぶ時（ground）に避けている
    if (c.id !== `${s.id}_c0` && (T.some((l) => meaning(plain(l)) === c.sound) || (w?.tin && WAY[w.tin.type] === c.sound))) return c; const n = kin(c.sound); return n === c.sound || !ok(n) ? c : { ...c, sound: n, vol: +(((c.vol ?? 1) * even(n, 1)) / even(c.sound, 1)).toFixed(2) };
  }) } };
}
/** 風を切って通る音。当たる音の前後に重なっても、1つの動きに聞こえる */
const PASS = /^(whoosh|swish|swoosh)_/, SOFTLY = /割り?箸|箸|木の[台板箱皿器匙]|木製|紙|布|パン|麺|ごはん|ふた|蓋/, NEAR = 0.12;
const hard = (c: SfxCue): boolean => !PASS.test(c.sound) && (c.vol ?? 1) > 0.02;
/** 画面に出ている言葉と、絵の名前 */
const onScreen = (p: Project, s: Scene): string => { const A = new Map(p.assets.map((a) => [a.id, a])); return [...s.layers.flatMap((l) => (l.hidden ? [] : l.type === "text" ? [plain(l)] : l.type === "image" && l.src ? [A.get(l.src)?.what ?? "", l.tag ?? ""] : [])), ...(s.star?.what ? [s.star.what] : []), s.name ?? "", s.note ?? ""].join(" "); };
const LEFT = "見せ場の音と重なるので、道具が外した", wordOf = (s: Scene, c: SfxCue): TextLayer | undefined => s.layers.find((l): l is TextLayer => l.id === c.of && l.type === "text");
/** 自動で付いた音を、画面に合わせて整える。本物らしい絵の横で作り物に聞こえる物は、物を鳴らした小さな音に替える。見せ場には、金属の高い音をむやみに重ねず、同じ瞬間の自動の音を2つまでに減らす。主役の音を決めた見せ場では、理由（accent の why）が無い限り、低い音も重ねない。写真の動画の言葉には、意味で決まった録音が無ければ、字の動きに合う小さな録音を、続けて同じにならないように選ぶ。絵を後から足した場面にも効くように、台本を全部入れた後に通す。before は、前の動画で使った音 */
export function ground(p: Project, before: string[] = []): Project {
  const T = ["cloth", "book_place", "k_soft"], by = new Map(p.scenes.map((s) => [s.id, s])), taken = new Map<string, number>(), turn = [...p.scenes.map((s) => { const l = mainWord(s); return l ? plain(l) : ""; }).join("")].reduce((a, c) => (a * 31 + c.codePointAt(0)!) % 9973, 7); let n = 0, k = 0;
  // 前後の場面の言葉と、同じ音にしない
  const nth = new Map<number, string>(), twinOf = (i: number): string | undefined => { const s = p.scenes[i], c = s && p.audio.sfx.find((x) => x.sc === s.id && bound(s.id, x) && find(s, x.of!).some((l) => l.type === "text")); return c && twin(c.sound); };
  for (const c of p.audio.sfx) if (c.sc && by.has(c.sc) && !auto(by.get(c.sc)!, c)) taken.set(twin(c.sound), (taken.get(twin(c.sound)) ?? 0) + 1);
  const sfx = p.audio.sfx.map((c) => {
    const s = c.sc ? by.get(c.sc) : undefined; if (!s || !trueTo(p, s)) return c; if (c.sound === "swish_zing" && (auto(s, c) || c.id === `${s.id}_c0`) && !SURE.find(([r]) => r.test("swish_zing"))![1].test(onScreen(p, s))) return { ...c, sound: "swish_flick" };
    const l = c.id !== `${s.id}_c0` && auto(s, c) ? wordOf(s, c) : undefined;
    if (l) { if (kindOf(c.sound) === "rec" && meaning(plain(l)) === c.sound) return c; const P = wayOf(l.tin?.type).list, i0 = (turn + k++) % P.length, j = p.scenes.indexOf(s), next = [j - 1, j + 1].map((q) => nth.get(q) ?? twinOf(q)), cost = (x: string): number => (next.includes(twin(x)) ? 100 : 0) + (before.some((b) => twin(b) === twin(x)) ? 10 : 0) + (taken.get(twin(x)) ?? 0), to = [...P.slice(i0), ...P.slice(0, i0)].sort((a, b) => cost(a) - cost(b))[0]!; nth.set(j, twin(to)); taken.set(twin(to), (taken.get(twin(to)) ?? 0) + 1); return { ...c, sound: to, vol: +(((c.vol ?? 1) * even(to, 1)) / even(c.sound, 1)).toFixed(2) }; }
    if (c.id === `${s.id}_c0` || !auto(s, c) || !FAKE.has(kindOf(c.sound) ?? "")) return c; const to = kindOf(c.sound) === "inst" ? "k_soft" : T[n++ % T.length]!; return { ...c, sound: to, vol: +(((c.vol ?? 1) * even(to, 1)) / even(c.sound, 1)).toFixed(2) };
  }), drop = new Set<SfxCue>();
  const scenes = p.scenes.map((s) => {
    if (!s.accent) return s; const t = s.accent.t ?? 0, C = sfx.filter((c) => c.sc === s.id && Math.abs(c.t - t) < NEAR), own = C.some((c) => bound(s.id, c)) || (s.need ?? []).some((q) => Math.abs(q.t - t) < 0.4);
    const real = trueTo(p, s), accent = { ...s.accent, ...(s.accent.high === undefined && (own || real || SOFTLY.test(onScreen(p, s))) ? { high: "" } : {}), ...(own && real && !s.accent.why ? { low: "", high: "" } : {}) }, r = { ...s, accent } as Scene; let room = 2 - accentCues(r).length - C.filter((c) => bound(s.id, c)).length;
    const off = (c: SfxCue): void => { drop.add(c); const l = wordOf(s, c); if (l && real) r.mute = [...(r.mute ?? []), { of: plain(l).trim().slice(0, 60), why: LEFT }]; };
    // 主役の音がある見せ場では、自動の言葉の音を引っこめて、主役を立てる
    if (own && real) for (const c of sfx) if (c.sc === s.id && auto(s, c) && c.id !== `${s.id}_c0` && Math.abs(c.t - t) < 0.4 && wordOf(s, c)) off(c);
    for (const c of C.filter((x) => auto(s, x) && x.id !== `${s.id}_c0` && hard(x) && !drop.has(x)).sort((x, y) => (y.vol ?? 1) - (x.vol ?? 1))) if (room-- <= 0) off(c); return r;
  });
  return { ...p, scenes, audio: { ...p.audio, sfx: sfx.filter((c) => !drop.has(c)) } };
}
/** 次の動画の before に書く、この動画で使った内蔵の音 */
export const usedSounds = (p: Project): string[] => [...new Set(p.audio.sfx.map((c) => c.sound))].filter((s) => sfxInfo(s));

/** 打つ音・刻む音は、続いて鳴るのが自然 */
const KEYS = new Set(["type_key", "tick", "click"]);
export const soundName = (id: string): string => sfxInfo(id)?.label ?? id;
const SAY: Partial<Record<string, string>> = { elec: "［電子音］", code: "［コードで作った物の音］", inst: "［コードで作った楽器の音］" };
const name = soundName, about = (id: string): string => { const r = realOf(id); return name(id) + (SAY[kindOf(id) ?? ""] ?? "") + (r ? `［本当は${r}］` : ""); }, cut = (s: string): string => { const x = s.replace(/\s+/g, ""); return [...x].length > 14 ? [...x].slice(0, 13).join("") + "…" : x; };
/** その音が、画面の何の音か */
export function whatOf(s: Scene, c: SfxCue): string {
  if (c.id === `${s.id}_c0`) return "場面の切り替え"; const l = s.layers.find((x) => x.id === c.of), T = l?.type === "text" ? l : undefined; if (T) return `言葉「${cut(plain(T))}」`; if (l) return l.tag && !/^item\d/.test(l.tag) ? `絵「${l.tag}」` : "型の絵";
  if (c.of && CALL[c.of]) return `絵「${CALL[c.of]}」`; if (c.of) return s.layers.some((x) => x.tag === c.of && x.type !== "text") ? `絵「${c.of}」` : `言葉「${cut(c.of)}」`; return s.recipe && auto(s, c) ? "型の動き" : "手で置いた音";
}
/** 名指しに使う、型の物の呼び名 */
const CALL: Record<string, string> = { image: "写真", solid: "立体", hero: "飾りの絵", number: "数字", title: "題" }, called = (of: string): string => CALL[of] ?? cut(of);
/** 場面ごとの、音と画面の対応 */
export function soundSheet(p: Project): string[] {
  const eye = (s: Scene, c: SfxCue): string => { const r = c.real ? readReal(c.real).real : undefined; if (!r) return ""; const w = clash(r, c.sound, trueTo(p, s)); return `〔${r.thing}・${r.act}→${w ? `✗${w}` : "○"}〕`; };
  const label = (id: string): string => { const a = p.assets.find((x) => x.id === id); return a ? `この動画の音「${a.name}」` : about(id); };
  let t0 = 0; return p.scenes.map((s, i) => {
    const C = [...p.audio.sfx.filter((c) => c.sc === s.id).map((c) => ({ t: c.t, x: `${label(c.sound)}${eye(s, c)}${(s.need ?? []).some((n) => !n.made && n.of === c.of) ? "（仮の音）" : ""}←${whatOf(s, c)}` })), ...(s.accent ? [{ t: s.accent.t ?? 0, x: `${accentCues(s).map((c) => about(c.sound)).join("＋")}←見せ場で自動` }] : []), ...(s.need ?? []).filter((n) => !n.made && !p.audio.sfx.some((c) => c.sc === s.id && c.of === n.of)).map((n) => ({ t: n.t, x: `（まだ無音）←「${called(n.of)}」` }))].sort((a, b) => a.t - b.t), r = `${i + 1}番目　${C.length ? C.map((c) => `${(t0 + c.t).toFixed(1)}秒 ${c.x}`).join("／") : "音なし"}`; t0 += s.dur; return r;
  });
}
/** その場面の、いちばん大きい言葉 */
const mainWord = (s: Scene): TextLayer | undefined => s.layers.filter((l): l is TextLayer => l.type === "text" && !l.hidden && !!plain(l).trim()).sort((a, b) => size(b) - size(a))[0];
/** 言葉の音をどう決めたか。own＝その言葉に音がある、with＝同じ時の物の音が兼ねる、mute＝理由があって外した、near＝決めていないが同じ時に何か鳴る、open＝決めていない */
export interface WordSound { i: number; at: number; text: string; state: "own" | "with" | "mute" | "near" | "open"; /** 鳴る音 */ sound?: string; /** 音の候補 */ hint: string; /** 決め方の直す所 */ faults: string[] }
/** 場面ごとに、大事な言葉の音をどう決めたかを見る。操作画面の型は、画面の音が主役なので見ない */
export function wordSounds(p: Project): WordSound[] {
  let t0 = 0; return p.scenes.flatMap((s, i): WordSound[] => {
    const at0 = t0; t0 += s.dur; const l = mainWord(s); if (!l || SCREEN.has(s.recipe?.id)) return []; const text = plain(l).trim(), t = onset(l) ?? 0, me = (of?: string): boolean => !!of && (of === l.id || (!s.layers.some((x) => x.tag === of && x.type !== "text") && !!norm(of) && norm(text).includes(norm(of))));
    const C = [...p.audio.sfx.filter((c) => c.sc === s.id), ...accentCues(s)].filter((c) => (c.vol ?? 1) > 0.02), long = (id: string): number => sfxInfo(id)?.dur ?? p.assets.find((a) => a.id === id)?.dur ?? 0.5;
    const ring = [...C.map((c) => ({ of: c.of, id: c.id, t: c.t, z: c.t + long(c.sound), x: name(c.sound) })), ...(s.need ?? []).filter((q) => !q.made).map((q) => ({ of: q.of as string | undefined, id: "", t: q.t, z: q.t + (q.dur ?? 0.6), x: q.what }))];
    const own = C.find((c) => me(c.of)), ask = (s.need ?? []).find((q) => me(q.of)), M = (s.mute ?? []).filter((q) => find(s, q.of).some((x) => x.type === "text")), mine = M.filter((q) => me(q.of)), faults: string[] = [], m = meaning(text), way = wayOf(l.tin?.type);
    const hint = `候補：${[...(m && (kindOf(m) === "rec" || !trueTo(p, s)) ? [`意味の音 ${m}（${name(m)}）`] : []), ...(ring.length ? [`同じ時の物の音が意味も表すなら with`] : []), `字が「${way.say}」動きの音 ${way.list.slice(0, 3).join("・")}`].join("／")}`;
    for (const q of M) {
      const T = `${i + 1}番目　言葉「${cut(q.of)}」`, w = spotAt(s, q.of) ?? 0, why = reasonOf(q.why);
      if (q.with) { const ids = new Set(find(s, q.with).map((x) => x.id)), R = ring.filter((r) => r.of !== undefined && !me(r.of) && (r.of === q.with || ids.has(r.of))); if (!R.length) faults.push(`${T}の with に書いた「${cut(q.with)}」には、音がありません。音のある物の名前を書くか、この言葉に音を付ける`); else if (!R.some((r) => r.t <= w + 0.35 && r.z >= w - 0.1)) faults.push(`${T}が出る${(at0 + w).toFixed(1)}秒には、「${cut(q.with)}」の音は鳴っていません（${(at0 + R[0]!.t).toFixed(1)}秒から）。兼ねていないので、この言葉に音を付けるか、時刻を合わせる`); else if (!why || VAGUE.test(why)) faults.push(`${T}を「${cut(q.with)}」の音が兼ねる理由が書いてありません。言葉の意味と、その音のつながりを why に書く`); continue; }
      if (!why || VAGUE.test(why)) faults.push(`${T}を鳴らさない理由が、${q.why ? `「${cut(q.why)}」だけです。どの言葉にも当てはまるので、外す理由になりません` : "書いてありません"}。言葉は鳴らすのが出発点。この場面だけの理由（見せ場の音とぶつかる、など）を書けなければ、音を付ける（${hint}）`);
      else if (CLASHES.test(why) && !ring.some((r) => !me(r.of) && r.t <= w + 0.6 && r.z >= w - 0.6)) faults.push(`${T}を鳴らさない理由は「${cut(why)}」ですが、その前後に鳴る音がありません。音を付ける（${hint}）`);
    }
    const state = own || ask ? "own" : mine.some((q) => q.with) ? "with" : mine.length ? "mute" : ring.some((r) => r.t > t - 0.2 && r.t < t + 0.6 && r.id !== `${s.id}_c0`) ? "near" : "open";
    return [{ i, at: at0 + t, text, state, hint, faults, ...(own ? { sound: own.sound } : {}) }];
  });
}
const wordLine = (W: WordSound[]): string => { const n = (k: WordSound["state"][]): number => W.filter((w) => k.includes(w.state)).length; return `大事な言葉　${W.length}つ：鳴らす${n(["own"])}・ほかの音が兼ねる${n(["with"])}・理由があって外す${n(["mute"])}${n(["near", "open"]) ? `・未決定${n(["near", "open"])}` : ""}`; };
/** 言葉の音の決め方で、直す所 */
function wordNotes(p: Project): { must: string[]; may: string[] } {
  const W = wordSounds(p), must = W.flatMap((w) => w.faults), may: string[] = [], T = (w: WordSound): string => `${w.i + 1}番目　${w.at.toFixed(1)}秒　言葉「${cut(w.text)}」`, off = W.filter((w) => w.state === "mute" || w.state === "open");
  const R = W.filter((w) => trueTo(p, p.scenes[w.i]!)), each = (L: WordSound[], one: (w: WordSound) => string, all: string): string[] => (L.length > 2 ? [`${L.length}つの言葉（${L.map((w) => `${w.at.toFixed(1)}秒「${cut(w.text)}」`).join("")}）${all}`] : L.map(one));
  must.push(...each(R.filter((w) => w.state === "open"), (w) => `${T(w)}の音が決まっていません。鳴らす・同じ時の物の音が兼ねる（with）・この場面の理由を書いて外す、のどれかに決める（${w.hint}）`, "の音が決まっていません。1つずつ、鳴らす・同じ時の物の音が兼ねる（with）・この場面の理由を書いて外す、のどれかに決める"));
  may.push(...each(R.filter((w) => w.state === "near"), (w) => `${T(w)}の時に、ほかの音が鳴ります。その音が言葉の意味も表すなら with と why を書く。ちがうなら、言葉の音を付ける（${w.hint}）`, "の時に、ほかの音が鳴ります。その音が言葉の意味も表すなら with と why を書く。ちがうなら、言葉の音を付ける"));
  for (const w of R) if (w.state === "mute" && (p.scenes[w.i]!.mute ?? []).some((q) => q.why === LEFT)) may.push(`${T(w)}の音は、見せ場の主役の音と重なるので、道具が外しました。主役の音が言葉の意味も表すなら with と why を書く。ちがうなら、少し後の言葉に音を付けるか、理由を書いて残す`);
  if (W.length >= 3 && off.length * 2 > W.length) must.push(`大事な言葉${W.length}つのうち、${off.length}つが無音です（${off.map((w) => `「${cut(w.text)}」`).join("")}）。言葉の所も鳴らすのが本人の希望なので、外す理由の弱い所から音を付ける。「ほかの音と重なる」で外した所は、その音が言葉の意味も表すなら with で兼ねる`);
  // 言葉の音が、毎回同じにならないように
  const way = (w: WordSound): boolean => WAY[mainWord(p.scenes[w.i]!)?.tin?.type ?? ""] === w.sound, N = W.filter((w) => w.sound && sfxInfo(w.sound) && !KEYS.has(w.sound) && meaning(w.text) !== w.sound && !way(w)); let twice = 0;
  for (let j = 1; j < N.length; j++) if (twin(N[j]!.sound!) === twin(N[j - 1]!.sound!) && N[j]!.i === N[j - 1]!.i + 1 && trueTo(p, p.scenes[N[j]!.i]!)) { twice++; may.push(`言葉「${cut(N[j - 1]!.text)}」と「${cut(N[j]!.text)}」に、続けて同じ「${name(N[j]!.sound!)}」が鳴ります。片方を、意味か動きに合う別の音にする`); }
  const by = new Map<string, number>(); for (const w of N) by.set(w.sound!, (by.get(w.sound!) ?? 0) + 1); if (!twice) for (const [k, v] of by) if (v >= 3 && v * 2 > W.length) may.push(`大事な言葉${W.length}つのうち${v}つが、同じ「${name(k)}」です。言葉ごとに、意味と動きから選び直す`);
  return { must, may };
}
const SORT: Record<string, string> = { rec: "録音", air: "コード（動き・衝撃）", inst: "コード（楽器）", code: "コード（物の音）", elec: "コード（電子音）" };
/** 書き出す前に見る、音の設計。場面ごとに、鳴らす音・種類・理由と、鳴らさない所・理由 */
export function soundPlan(p: Project): string {
  let t0 = 0, n = { rec: 0, code: 0, ask: 0, mute: 0, with: 0 }; const o: string[] = [], W = wordSounds(p);
  p.scenes.forEach((s, i) => {
    const eye = (r?: string): string => { const R = r ? readReal(r).real : undefined; return R && R.act !== "合図" ? `${R.thing}の、${R.act}音（${R.mats.join("と")}）` : ""; }, seen = mainWord(s), R: { t: number; x: string }[] = [], ask = new Set((s.need ?? []).filter((q) => !q.made).map((q) => q.of));
    for (const c of [...p.audio.sfx.filter((q) => q.sc === s.id), ...accentCues(s)]) { const a = p.assets.find((q) => q.id === c.sound), k = kindOf(c.sound), w = (s.need ?? []).find((q) => q.made === c.sound); if (!a && !k) continue; if (a) n.ask++; else if (k === "rec") n.rec++; else n.code++;
      const why = c.why ?? (eye(c.real ?? w?.real) || (c.id === `${s.id}_c0` ? "場面が切り替わる" : /_a[lh]$/.test(c.id) ? "見せ場の当たり（自動）" : auto(s, c) ? `${whatOf(s, c)}が動く（自動）` : c.real ? readReal(c.real).real?.thing ?? "" : "")); R.push({ t: c.t, x: `鳴らす　${a ? `この動画の音「${a.name}」（作ってもらった物）` : `${name(c.sound)}（${SORT[k!]}）`}${ask.has(c.of ?? "") ? "＝届くまでの仮" : ""}←${why || "理由なし"}` }); }
    for (const q of s.need ?? []) if (!q.made) { n.ask++; R.push({ t: q.t, x: `頼む　　${q.what}←${eye(q.real) || `「${called(q.of)}」`}` }); }
    for (const q of s.mute ?? []) { if (q.with) n.with++; else n.mute++; R.push({ t: spotAt(s, q.of) ?? 0, x: q.with ? `兼ねる　「${called(q.of)}」は「${called(q.with)}」の音が兼ねる←${q.why ?? "理由なし"}` : `鳴らさない　「${called(q.of)}」←${q.why ?? "理由なし"}` }); }
    for (const w of W) if (w.i === i && (w.state === "open" || w.state === "near")) R.push({ t: w.at - t0, x: `未決定　「${cut(w.text)}」の音←${w.hint}` });
    o.push(`${i + 1}番目　${t0.toFixed(1)}〜${(t0 + s.dur).toFixed(1)}秒　${s.note ?? s.name ?? ""}${seen ? `　「${cut(plain(seen))}」` : ""}`, ...(R.length ? R.sort((a, b) => a.t - b.t).map((r) => `  ${(t0 + r.t).toFixed(1)}秒　${r.x}`) : ["  音なし（曲だけ）"])); t0 += s.dur;
  });
  return [...o, `合計　録音${n.rec}・頼む音${n.ask}・コードの音${n.code}・鳴らさないと決めた所${n.mute}`, ...(W.length ? [wordLine(W)] : [])].join("\n");
}
/** 画面の物と、音の素性の食い違い。見せ場で自動で重なる音も調べる */
function misfits(p: Project, s: Scene, i: number, at: number, hit: Set<string>): string[] {
  const words = onScreen(p, s), real = trueTo(p, s), soft = SOFTLY.exec(words)?.[0], X = accentCues(s).filter((c) => (c.vol ?? 1) > 0.02), acc = new Set(X.map((c) => c.id));
  const seen = new Set<string>(), look = (c: SfxCue): string[] => {
    const k = kindOf(c.sound), mine = acc.has(c.id), T = `${i + 1}番目　${(at + c.t).toFixed(1)}秒「${name(c.sound)}」${mine ? "（見せ場で自動で重なる音）" : ""}`, r = c.real ? readReal(c.real).real : undefined, off = mine && c.id.endsWith("_ah") ? 'accent に "high":"" と書いて外す' : "外すか、need で頼む"; if (!k) return [];
    if (r) { const w = clash(r, c.sound, real); if (!w) return []; const f = fit(r, real, RETIRED), light = r.act === "合図" || r.mat === "光"; return [`${T}は「${r.thing}」に合いません：${w}。${f.ok.length ? `合うのは ${f.ok.slice(0, 3).map((x) => `${x}（${name(x)}）`).join("・")}` : light ? "外すか、動きと衝撃の音をごく控えめに使う" : "合う手持ちの音は無いので、外す。主役の音なら need で頼む"}`]; }
    if (real && k === "elec") return [`${T}は電子音です。本物らしい絵の横では浮きます。外すか、同じ物の録音に替える（大事な所で、合う録音が無ければ need で頼む）`];
    if (real && k === "code") return [`${T}は、コードで作った物の音です。本物らしい絵の横では機械の音に聞こえます。外して、大事な所なら need で頼む`];
    if (real && k === "inst" && !auto(s, c)) return [`${T}は、コードで作った楽器の音です（${realOf(c.sound) ?? name(c.sound)}）。曲とは別の楽器が鳴ったように聞こえます。外して、曲と、画面の物の音にまかせる`];
    if ((real || mine) && soft && METAL.has(c.sound)) return [`${T}は金属の音です（${realOf(c.sound) ?? name(c.sound)}）。画面の「${soft}」の音ではありません。${off}`];
    if (real && mine && METAL.has(c.sound)) return [`${T}は金属の音です（${realOf(c.sound) ?? name(c.sound)}）。主役が金属でなければ、別の物の音に聞こえます。${off}`];
    const g = SURE.find(([r]) => r.test(c.sound)); if (g && !g[1].test(words) && (real || !auto(s, c))) return [`${T}は、本当は「${realOf(c.sound) ?? name(c.sound)}」の音です。画面にその物が無ければ、別の物の音に聞こえます。${off}`];
    return real && k === "rec" && bound(s.id, c) && !LETTERS.has(c.sound) && find(s, c.of!).some((l) => l.type === "text" && meaning(plain(l)) !== c.sound) ? [`${T}は、何の音かが分かる録音（${realOf(c.sound) ?? name(c.sound)}）です。言葉の意味がその物なら、real にその物を書く。ちがうなら、字の動きに合う小さな録音に替える`] : [];
  };
  return [...p.audio.sfx.filter((c) => c.sc === s.id && c.id !== `${s.id}_c0`), ...X].flatMap((c) => { const N = look(c); if (N.length) hit.add(c.id); if (seen.has(c.sound)) return []; seen.add(c.sound); return N; });
}
/** 手で置いた、物の音か電子音 */
const placed = (s: Scene, c: SfxCue): boolean => c.sc === s.id && c.id !== `${s.id}_c0` && !auto(s, c) && !!kindOf(c.sound) && (!["air", "inst"].includes(kindOf(c.sound)!) || METAL.has(c.sound));
/** 何の勢いかを言っていない理由 */
const VAGUE = /^.{0,4}$|^(もっと|少し)?(迫力|勢い|雰囲気|盛り上|かっこ|格好|印象|強調|演出|アクセント|インパクト|効果音)(を|が|の|感|げ|よ|い|に|ため|付け|出|と).{0,8}$/;
const list = (L: string[], n = 14): string => L.slice(0, n).join("・") + (L.length > n ? `・ほか${L.length - n}個` : "");
/** 動画全体のそろい。先に must（必ず直す）、次に may（気になる） */
function whole(p: Project, hit: ReadonlySet<string>): { must: string[]; may: string[] } {
  let t0 = 0; const must: string[] = [], may: string[] = [], all: { at: number; c: SfxCue; s: Scene }[] = [], none: { x: string; m: boolean }[] = [], bare: string[] = []; p.scenes.forEach((s, i) => {
    const C = [...p.audio.sfx.filter((c) => c.sc === s.id), ...accentCues(s)].filter((c) => (c.vol ?? 1) > 0.02), told = new Set(C.filter((c) => { const r = c.real ? readReal(c.real).real : undefined; return !!c.real && !(r && isSign(r) && byCode(c.sound)); }).map((c) => c.of ?? c.id)), real = trueTo(p, s); for (const c of C) {
      all.push({ at: t0 + c.t, c, s }); if (!real || hit.has(c.id) || told.has(c.of ?? c.id) || (c.why && !VAGUE.test(c.why))) continue; const x = `${(t0 + c.t).toFixed(1)}秒「${name(c.sound)}」`; if (placed(s, c)) none.push({ x, m: METAL.has(c.sound) }); else if (byCode(c.sound) && c.id !== `${s.id}_c0` && !auto(s, c)) bare.push(x);
    }
    // 見せ場の主役は、音も最初に決める。決めないと、勢いだけの音で埋めてしまう
    if (real && (s.star || s.accent) && !(s.need ?? []).length && !(s.mute ?? []).some((q) => !q.with && !find(s, q.of).some((l) => l.type === "text")) && !C.some((c) => p.assets.some((a) => a.id === c.sound) || (c.real && readReal(c.real).real?.act !== "合図"))) must.push(`${i + 1}番目：見せ場${s.star?.what ? `の主役「${s.star.what}」` : `（${(t0 + (s.accent?.t ?? 0)).toFixed(1)}秒）の主役`}が、本物なら何の音を出すかが決まっていません。real に書いて、合う音・need で頼む・鳴らさない（sound:null と why）のどれかに決める。勢いの音だけで埋めない`);
    t0 += s.dur;
  });
  if (none.length) must.push(`見立て（real）の無い、物の音が${none.length}個あります：${list([...none.filter((q) => q.m), ...none.filter((q) => !q.m)].map((q) => q.x))}。先に「物／材質／動き／大きさ／近さ／秒」を書く。書けない音は外す`);
  if (bare.length) must.push(`理由の無い、コードで作った音が${bare.length}個あります：${list(bare)}。画面の何の勢いか（例：器が画面いっぱいに迫る）を why に書く。「迫力を出す」は理由にならない。書けない音は外す`);
  // 本物らしい絵の動画は、物の音が主役。コードの音は支え
  const V = all.filter((x) => trueTo(p, x.s) && x.c.id !== `${x.s.id}_c0`), code = V.filter((x) => byCode(x.c.sound)).length, thing = V.length - code + p.scenes.reduce((a, s) => a + (s.need ?? []).filter((q) => !q.made).length, 0); if (code >= 6 && code > thing * 2) may.push(`コードで作った音が${code}個で、物の音${thing}個の2倍より多くあります。本物らしい絵の動画では、物の音を主役にして、コードの音は大きく動く所だけに減らす`);
  // 耳での大きさ。物の音どうしで、1つだけ飛び出していないか
  for (const { at, c, s } of all) if (placed(s, c)) { const e = (sfxInfo(c.sound)?.ear ?? 0) + 20 * Math.log10(Math.max(c.vol ?? 1, 0.01)); if (e > 5) may.push(`${at.toFixed(1)}秒「${name(c.sound)}」が、ほかの物の音より大きく飛び出します（vol を ${(((c.vol ?? 1) * 10 ** ((2 - e) / 20))).toFixed(2)} くらいに）`); }
  // 同じ瞬間に当たる音。主役1つと支え1つまで
  const H = all.filter((x) => hard(x.c)).sort((a, b) => a.at - b.at), own = (c: SfxCue): number => (p.assets.some((a) => a.id === c.sound) ? 0 : c.real ? 1 : kindOf(c.sound) === "rec" && !METAL.has(c.sound) ? 2 : /^(impact|boom|hit|thump|kick)_/.test(c.sound) ? 3 : 4), say1 = (c: SfxCue): string => { const a = p.assets.find((q) => q.id === c.sound); return a ? "この動画の音" : name(c.sound); };
  for (let i = 0; i < H.length; i++) { const G = H.filter((x) => x.at >= H[i]!.at - 1e-6 && x.at < H[i]!.at + NEAR); if (new Set(G.map((x) => x.c.sound)).size >= 3 && (G.length >= 4 || G.some((x) => !auto(x.s, x.c)))) { const K = [...G].sort((a, b) => own(a.c) - own(b.c)); must.push(`${H[i]!.at.toFixed(1)}秒に、${G.length}つの音が重なります（${G.map((x) => say1(x.c)).join("・")}）。主役1つと、支える1つまでに減らす。残すなら「${say1(K[0]!.c)}」から`); i += G.length - 1; } }
  // 外しすぎて、寂しくなっていないか。頼んでいる音は、届く物として数える
  let h0 = 0; const ahead = p.scenes.flatMap((s) => { const at = h0; h0 += s.dur; return (s.need ?? []).filter((q) => !q.made).map((q) => ({ a: at + q.t, z: at + q.t + Math.min(1.5, q.dur ?? 0.6) })); });
  const L = all.map((x) => ({ a: x.at, z: x.at + Math.min(1.5, (sfxInfo(x.c.sound)?.dur ?? p.assets.find((q) => q.id === x.c.sound)?.dur ?? 0.5)) })), spoken = p.audio.voice.length > 0 || p.scenes.some((s) => s.say); let z = 0; if (!spoken && t0 >= 6) for (const q of [...L, ...ahead, { a: t0 - 1, z: t0 }].sort((x, y) => x.a - y.a)) { if (q.a - z > 5) may.push(`${z.toFixed(1)}〜${q.a.toFixed(1)}秒は、効果音が1つもありません。寂しく聞こえるおそれがあるので、画面で動く物の音か、切り替えの音を1つ置く。わざと静かにするなら、そのままでよい`); z = Math.max(z, q.z); }
  return { must, may };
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
export interface SoundNote { must: boolean; text: string }
export function soundCheck(p: Project): SoundNote[] {
  const o: string[] = [], M: string[] = [], hit = new Set<string>(), n = new Map<string, number>(); let last = "", run = 0, at = 0;
  p.scenes.forEach((s, i) => {
    const C = p.audio.sfx.filter((c) => c.sc === s.id).sort((a, b) => a.t - b.t), has = new Set([...C.map((c) => c.of), ...(s.need ?? []).map((x) => x.of), ...(s.mute ?? []).map((x) => x.of)]), tags = new Map<string, Layer[]>();
    for (const l of s.layers) if (l.tag && l.type !== "text" && drawn(l) && !new RegExp(`^${s.id}_\\d+$`).test(l.id)) tags.set(l.tag, [...(tags.get(l.tag) ?? []), l]);
    const mute = [...tags].filter(([k, L]) => !has.has(k) && !L.some((l) => has.has(l.id)) && L.some((l) => onset(l) !== undefined)).map(([k]) => `「${k}」`); if (mute.length) o.push(`${i + 1}番目：描いた絵${mute.join("")}が動く時の音がありません（音のする物なら sounds に書く。音のしない物なら、そのままでよい）`);
    for (const c of C) { if (c.id !== `${s.id}_c0`) n.set(c.sound, (n.get(c.sound) ?? 0) + 1); run = c.sound === last ? run + 1 : 1; last = c.sound; if (run === 5 && !KEYS.has(c.sound)) o.push(`${i + 1}番目：「${name(c.sound)}」が5回続きます（途中を sound:null で休ませるか、別の音にする）`); if (RETIRED.has(c.sound)) o.push(`${i + 1}番目：「${name(c.sound)}」は、使わないと決めた音です`); }
  });
  p.scenes.forEach((s, i) => { M.push(...misfits(p, s, i, at, hit)); at += s.dur; }); const w = whole(p, hit), d = wordNotes(p); M.push(...w.must, ...d.must); o.push(...hush(p), ...w.may, ...d.may);
  for (const [k, v] of n) if (v >= 8 && !KEYS.has(k)) o.push(`「${name(k)}」が全部で${v}回鳴ります（耳につくので、半分を別の音にするか休ませる）`); return [...[...new Set(M)].map((text) => ({ must: true, text })), ...[...new Set(o)].map((text) => ({ must: false, text }))];
}
export const soundNotes = (p: Project): string[] => soundCheck(p).map((q) => q.text);
