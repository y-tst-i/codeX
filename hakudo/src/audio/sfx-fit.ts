import { SFX, sfxInfo } from "./library-index";
import { kindOf, realOf } from "./sfx-about";
import { lettersFor } from "./word-fit";

/* 音の見立て。「画面のこの物が、この動きをしたら、実際にどんな音がするか」を先に言葉で書き、材質・動き・大きさ・長さが合う音だけを選ぶ。
   書き方は「物／材質／動き／大きさ／近さ／秒」。例：紙のふた／紙／はがす／小／近い／1.2秒 */

/** 材質と動きの呼び方。先に出てきた物を、その物の材質とみなす */
const MAT: [string, RegExp][] = [["字", /字|言葉|題名|名前/], ["光", /光|明かり|時間|気持ち|なし/], ["電子", /電子|画面|アプリ|機械|デジタル/], ["湯気", /湯気|蒸気|煙|霧/], ["食べ物", /食べ物|食材|パン|肉|麺|野菜|果物|菓子|卵|ごはん/], ["紙", /紙|段ボール|本/], ["布", /布|綿|毛|服|革紐/], ["革", /革/], ["木", /木|竹/], ["ガラス", /ガラス/], ["陶器", /陶|磁器|焼き物/], ["樹脂", /樹脂|プラ|ビニール|ゴム/], ["金属", /金属|鉄|鋼|アルミ|銅|ブリキ|ステンレス|銀/], ["石", /石|岩|コンクリ|アスファルト/], ["草", /草|葉|芝/], ["雪", /雪|氷/], ["土", /土|砂/], ["水", /水|湯(?!気)|汁|油|酒|液|茶/], ["体", /体|手|指|足|肌|人/], ["空気", /空気|風/]];
const ACT: [string, RegExp][] = [["合図", /合図|知らせ|印象|強調|勢い|現れ|見えてくる/], ["きしむ", /きし/], ["ふるえる", /ふるえ|震え|ゆれ|揺れ|かたかた|カタカタ|鳴り合/], ["もれる", /もれ|漏れ|噴|しゅう|立ちのぼ|立ち上|広が|ふくら/], ["はがす", /はが|剥/], ["破る", /破|裂/], ["丸める", /丸め|くしゃ|包/], ["めくる", /めく/], ["閉まる", /閉/], ["開く", /開/], ["切る", /切|刻|けず|削/], ["割る", /割|砕|折|かじ|噛/], ["注ぐ", /注|流|こぼ|滴|しずく/], ["煮える", /煮|沸|焼|揚|とけ|溶/], ["こする", /こす|すべ|滑|ずれ|なで|触/], ["歩く", /歩|走|踏/], ["押す", /押|打鍵/], ["置く", /置|のせ|載|落|倒|転/], ["当たる", /当た|ぶつ|打|たた|叩|そろ|揃|合わせ|交わ|鳴/], ["通る", /通|飛|動|振|来|去|回|上が|下が|寄|吹/]];
/** 続く間ずっと鳴る動き */
const LASTING = new Set(["ふるえる", "もれる", "はがす", "破る", "丸める", "注ぐ", "煮える", "こする"]), SIZE = ["小", "中", "大"];
export interface Real { thing: string; /** 音の主になる材質 */ mat: string; /** 「金属と木」のように、当たり合う物の材質も入れた全部 */ mats: string[]; act: string; size: number; near: string; sec?: number }
/** 見立ての文を読む。材質か動きが読み取れなければ、その名前を bad に入れる */
export function readReal(s: string): { real?: Real; bad: string[] } {
  const O = s.split(/[/／|｜]/).map((x) => x.trim()), P = O.map((x) => x.normalize("NFKC")), first = (L: [string, RegExp][], x: string): string | undefined => L.map(([k, r]) => ({ k, i: x.search(r) })).filter((q) => q.i >= 0).sort((a, b) => a.i - b.i)[0]?.k, mat = first(MAT, P[1] ?? ""), act = first(ACT, P[2] ?? ""), rest = P.slice(3), n = rest.map((x) => /([\d.]+)\s*秒?$/.exec(x)?.[1]).find(Boolean);
  if (!P[0] || !mat || !act) return { bad: [...(P[0] ? [] : ["物"]), ...(mat ? [] : ["材質"]), ...(act ? [] : ["動き"])] };
  return { bad: [], real: { thing: O[0]!, mat, mats: MAT.filter(([, r]) => r.test(P[1]!)).map(([k]) => k), act, size: Math.max(0, SIZE.indexOf(rest.find((x) => SIZE.includes(x)) ?? "中")), near: rest.find((x) => /近|遠/.test(x)) ?? "近い", ...(n ? { sec: Number(n) } : {}) } };
}

/** 内蔵の、物の音の素性。[材質, 動き, 大きさ] */
const OBJ: Record<string, [string, string, string]> = {
  hit_metal: ["金属", "当たる", "大"], hit_wood: ["木", "当たる 置く", "大"], impact_metal: ["金属", "当たる", "大"], door_slam: ["木", "閉まる", "大"], k_plate: ["金属", "当たる 置く", "大"], k_soft: ["布", "置く 当たる", "大"], k_glass: ["ガラス", "当たる 置く", "小"], k_bell: ["金属", "当たる", "大"], k_wood: ["木", "当たる 置く", "大"], k_metal: ["金属", "当たる", "小"],
  k_plank: ["木", "置く 当たる", "大"], k_tin: ["金属", "当たる ふるえる 置く", "中"], k_rock: ["石", "割る 置く 当たる", "大"], k_body: ["体", "当たる", "大"], page: ["紙", "めくる", "中"], card: ["紙", "置く", "中"], book: ["紙", "閉まる", "中"], book_open: ["紙", "開く", "中"], book_place: ["紙", "置く", "中"], coin: ["金属", "置く ふるえる", "小"], coins: ["金属", "置く ふるえる", "小"],
  cloth: ["布", "こする 通る", "中"], whoosh_cloth: ["布", "通る", "大"], leather: ["革", "置く 当たる", "中"], door_open: ["木", "開く", "大"], creak: ["木", "きしむ", "大"], latch: ["金属", "閉まる 開く", "小"], slice: ["金属", "切る", "中"], chop: ["食べ物", "切る", "中"], pot: ["金属", "当たる 置く", "中"], step_wood: ["木", "歩く", "中"], step_stone: ["石", "歩く", "中"], step_grass: ["草", "歩く", "中"], step_snow: ["雪", "歩く", "中"],
  stamp_press: ["木", "押す", "中"], clap_hands: ["体", "当たる", "中"], snap: ["体", "当たる", "小"], type_run: ["樹脂", "押す", "小"], type_key: ["樹脂", "押す", "小"], pen: ["樹脂", "押す", "小"], camera: ["樹脂", "押す", "小"], pop_cork: ["木", "開く", "小"], bell_desk: ["金属", "当たる", "小"], bell_shop: ["金属", "当たる ふるえる", "小"], clapper: ["木", "閉まる 当たる", "中"], tear: ["紙", "破る", "中"], crumple: ["紙", "丸める", "中"], scissors: ["金属", "切る", "小"], tape: ["樹脂", "はがす", "中"], zipper: ["金属", "開く 閉まる こする", "小"], knock: ["木", "当たる", "大"]
};
/** 何の音かが決まらない、小さな録音。光や言葉の「合図」に使える */
const NEUTRAL = new Set(["k_wood", "k_soft", "k_plank", "card", "book_place", "cloth", "leather", "k_bell"]);
/** 当たる・置くは、同じ仲間の動き */
const KIN = new Set(["当たる", "置く"]);
/** やわらかい物どうし。台に置く「とん」という音は、材質が違っても似る */
const SOFT = new Set(["食べ物", "革", "布", "体"]);
/** 主になる材質がこれなら、相手の材質だけが合う音では代わりにならない（窓に当たる雨粒に、ガラスのぶつかる音は使えない） */
const LEAD = new Set(["水", "湯気", "食べ物", "布", "紙", "草", "雪", "土"]);
/** 物の音ではなく、動きや字に付ける小さな印の音 */
export const isSign = (r: Real): boolean => r.act === "合図" || r.mat === "字";
/** 見立てに合わない理由。合っていれば空。real は写真や本物らしい絵か */
export function clash(r: Real, id: string, real: boolean): string {
  const k = kindOf(id), o = OBJ[id], sign = isSign(r); if (!k) return "";
  if (k === "elec") return r.mat === "電子" ? "" : sign ? (real ? "電子音なので、本物らしい絵の横では合図も浮く" : "") : `電子音。${r.thing}の音ではない`;
  if (k === "inst") return sign && !real ? "" : sign ? "楽器の音なので、曲とは別の楽器が鳴ったように聞こえる" : `楽器の音。${r.thing}の音ではない`;
  if (id === "swish_zing" && real && !r.mats.includes("金属")) return "刃物のような高い風切りなので、刃物が無い画面では浮く";
  if (sign) return k === "air" && id !== "impact_metal" ? "" : NEUTRAL.has(id) ? "" : `「${realOf(id) ?? sfxInfo(id)!.label}」と分かる音なので、${r.mat === "字" ? "字の動きに付けると別の物に聞こえる。言葉の意味がその物なら、見立てにその物を書く" : "合図にすると別の物に聞こえる"}`;
  if (r.mat === "光") return "光は、実際には音がしない。鳴らすなら動きの所を「合図」と書く"; if (k === "air" && !o) return r.act === "通る" || r.mat === "空気" ? "" : "動きや衝撃の音で、物そのものの音ではない";
  if (!o) return ""; if ((!r.mats.includes(o[0]) || (LEAD.has(r.mat) && o[0] !== r.mat)) && !(KIN.has(r.act) && SOFT.has(r.mat) && SOFT.has(o[0]) && o[1].includes("置く"))) return `材質が違う（${r.mat}ではなく、${o[0]}の音）`; const A = o[1].split(" "); if (!A.includes(r.act) && !(KIN.has(r.act) && A.some((a) => KIN.has(a)))) return `動きが違う（${r.act}ではなく、${A[0]}音）`;
  if (Math.abs(SIZE.indexOf(o[2]) - r.size) > 1) return `大きさが違う（${SIZE[r.size]}さい物に、${o[2]}きい物の音）`.replace("大さい", "大きい").replace("小きい", "小さい"); if (real && k === "code") return "コードで作った音なので、本物らしい絵の横では機械の音に聞こえる";
  const d = sfxInfo(id)!.dur; return r.sec && LASTING.has(r.act) && d < r.sec * 0.5 ? `短すぎる（${r.sec}秒続く動きに、${d.toFixed(1)}秒の音）` : "";
}
/** 見立てに合う手持ちの音。合う順。無ければ、惜しい音と、合わない理由 */
export function fit(r: Real, real: boolean, skip: ReadonlySet<string> = new Set()): { ok: string[]; near: { id: string; why: string }[] } {
  if (r.mat === "字") return { ok: lettersFor(r.act).filter((id) => !skip.has(id)), near: [] }; if (r.act === "合図" || r.mat === "光") return { ok: [], near: [] }; const L = SFX.filter((s) => !skip.has(s.id) && (OBJ[s.id] || (r.mat === "電子" && kindOf(s.id) === "elec") || (r.mat === "空気" && kindOf(s.id) === "air"))).map((s) => ({ id: s.id, why: clash(r, s.id, real), o: OBJ[s.id] })), rank = (q: { id: string; o?: [string, string, string] }): number => (q.o ? (q.o[0] === r.mat ? 0 : r.mats.includes(q.o[0]) ? 0.3 : 0.8) + (q.o[1].includes(r.act) ? 0 : 1) + Math.abs(SIZE.indexOf(q.o[2]) - r.size) * 0.6 : 0) + (kindOf(q.id) === "rec" ? 0 : 0.5);
  return { ok: L.filter((q) => !q.why).sort((a, b) => rank(a) - rank(b)).map((q) => q.id), near: L.filter((q) => q.why && q.o && (q.o[0] === r.mat || q.o[1].split(" ").includes(r.act))).sort((a, b) => rank(a) + (a.o![0] === r.mat ? 0 : 1) - rank(b) - (b.o![0] === r.mat ? 0 : 1)).slice(0, 3) };
}
/** 作ってもらう時に、まちがえやすい音。合格の条件に足す */
const LURE: Record<string, string> = { 木: "金属の「キーン」や、太い木材の「ゴン」", 紙: "布や粘着テープ、扉のきしみ", 布: "紙や風の「ザー」", 革: "太鼓や足音", 金属: "電子音の「ピン」", ガラス: "電子音の「ピン」や鈴", 陶器: "ガラスや金属", 樹脂: "金属や電子音", 石: "太鼓や爆発", 水: "電子音の泡や、雑音の「ザー」", 湯気: "機械の風や、人の息、雑音の「ザー」", 食べ物: "紙やビニール、電子音", 雪: "砂利や紙", 草: "紙や雑音の「ザー」", 土: "雑音の「ザー」", 体: "太鼓や電子音" };
export const lure = (r: Real): string => LURE[r.mat] ?? "電子音";
/** 頼み文に足す、音の姿。1文 */
export const portrait = (r: Real, what: string): string => `鳴る物：${r.thing}（${r.mats.join("と")}・${["小さい", "中くらい", "大きい"][r.size]}）。${/近く|離れ/.test(what) ? "" : `${/遠/.test(r.near) ? "少し離れた所" : "耳のすぐ近く"}で録ったように。`}`;

/** 届いた音の、測れる姿。tone＝1つの高さに集まる割合、hz＝その高さ、mid＝明るさの真ん中、ring＝いちばん大きい所から20dB下がるまでの秒 */
export interface Voice { tone: number; hz: number; mid: number; ring: number }
const RING = new Set(["金属", "ガラス", "陶器", "電子"]);
/** 頼んだ物の音に聞こえないおそれがある所。数字で分かるのはここまでで、合っているかは耳で決める。目安は、本人が外した音（集まり0.49以上）より下。木を打つ音は本物でも集まるので（本人が選んだ箸の音は0.53）、だめと決めつけない */
export function doubts(v: Voice, r: Real | undefined, what: string): string[] {
  const o: string[] = [], hard = r ? r.mats.some((m) => RING.has(m)) : /金属|鉄|鐘|鈴|ベル|ガラス|グラス|電子|アプリ|皿|硬貨|声|鳴く|ほえる/.test(what);
  if (v.tone >= 0.35 && v.hz >= 500 && !hard) o.push(`音の${Math.round(v.tone * 100)}%が1つの高さ（約${Math.round(v.hz / 10) * 10}Hz）に集まっている。${r?.mats.includes("木") && v.hz < 1500 ? "本物の木でも起きるが、木魚や電子音に聞こえるおそれ" : "電子音か金属に聞こえるおそれ"}`);
  if (r && !LASTING.has(r.act) && !hard && (r.sec ?? 0.5) <= 0.8 && v.ring > 0.4) o.push(`響きが${v.ring.toFixed(1)}秒残る。乾いた「${r.mat}」の音に聞こえないおそれ`);
  if (r && r.size === 0 && ["木", "紙", "樹脂", "食べ物"].includes(r.mat) && v.mid < 450) o.push(`低くこもっている（明るさの真ん中 約${Math.round(v.mid / 10) * 10}Hz）。小さい${r.mat}ではなく、大きい物に聞こえるおそれ`);
  if (r?.mat === "湯気" && v.mid < 1500) o.push("空気のもれる高い成分が少ない。湯気に聞こえないおそれ"); return o;
}
