import { SFX, sfxInfo } from "./library-index";

/* 効果音の素性。名前だけで選ぶと、カップのふたに扉のきしみ、箸に金属、明かりに電子音が付く。選ぶ時と検査の両方で見せる */

export type Kind = "rec" | "code" | "elec" | "air" | "inst";
/** 混じり気のない高さでできた音。アプリや機械の画面でだけ、本当の音に聞こえる（素材集の画面操作用の音と、コードで作った合図・きらめき・乱れ） */
const ELEC = new Set("click tick tick_glass tap_tone toggle switch select open close confirm confirm2 notify success error send receive question scroll pop_soft pop_bubble pop_pluck drop pluck bong sparkle magic twinkle like glass_ring purchase glitch_short glitch_stutter glitch_burst glitch_data glitch_dropout".split(" "));
/** コードで作った、物の音。本物の絵の横で鳴らすと、作り物に聞こえる */
const CODE = new Set("tick_wood clap_hands stamp_press type_run type_key pop_cork snap bell_desk bell_shop camera clapper tear crumple scissors pen tape zipper knock".split(" "));
/** コードで作った、楽器の音と、短い曲のような決めの音。曲の上で鳴ると、別の楽器が割りこんだように聞こえる */
const INST = new Set("crash_bright cymbal_reverse sting_soft sting_reveal logo_bloom logo_duo logo_motif logo_door".split(" "));
/** elec＝電子音、code＝コードで作った物の音、rec＝物を鳴らした録音、air＝動き・衝撃・ため・締めの、空気や低い音、inst＝楽器と決めの音。rec のほかは、全部コードで作った音 */
export const kindOf = (id: string): Kind | undefined => { const s = sfxInfo(id); return !s ? undefined : ELEC.has(id) ? "elec" : CODE.has(id) ? "code" : INST.has(id) ? "inst" : s.src.startsWith("k:") ? "rec" : "air"; };
/** 名前だけでは分からない、本当の音の出どころ */
const REAL: Record<string, string> = {
  creak: "木の扉のきしみ", door_open: "木の扉", door_slam: "木の扉", latch: "金属の留め金", k_tin: "金属の缶", k_metal: "金属の板。キーンと響く", k_wood: "太い木片。低くコン", k_plank: "厚い木の板", k_plate: "重い板。低い", k_soft: "鈍い当たり。何の物かは分からない",
  impact_metal: "金属の低い響き", swish_zing: "刃物のような風切り", card: "本を台に置く", tape: "粘着テープ", pot: "金属の鍋", crash_bright: "楽器のシンバル", cymbal_reverse: "楽器のシンバルの逆回し", sting_soft: "ピアノの和音", sting_reveal: "勢いをつけて出る、決めの音", logo_bloom: "楽器の和音", logo_duo: "楽器の音", logo_motif: "楽器の音", logo_door: "決めの低い音"
};
/** コードで作った音か */
export const byCode = (id: string): boolean => { const k = kindOf(id); return !!k && k !== "rec"; };
export const realOf = (id: string): string | undefined => REAL[id];
/** 金属の響きがある音。木・紙・布・食べ物の絵には合わない */
export const METAL = new Set(["k_metal", "k_tin", "k_bell", "hit_metal", "impact_metal", "latch", "pot", "coin", "coins"]);
const HEAD: [Kind, string][] = [["rec", "物を鳴らした録音。物が動く・当たる・置かれる所は、まずここから、同じ材質の物を選ぶ"], ["air", "コードで作った、動き・衝撃・ための音。場面の切り替えと、字や光の勢いに使う。物そのものの音の代わりにはしない。写真や本物らしい絵の動画で使う時は、画面の何の勢いかを why に書く"], ["inst", "コードで作った、楽器の音と決めの音。曲とは別の楽器が鳴ったように聞こえる。写真や本物らしい絵では使わない。描いた絵や文字の動画で、最後の名前を出す所に1回まで"], ["elec", "電子音。アプリ・機械・ゲームの画面の時だけ。明かり・食べ物・しずく・手で触る物には使わない"], ["code", "コードで作った、物の音。写真や本物らしい絵には使わない（要る時は need で作ってもらう）。描いた絵の軽い合図には使える"]];
/** 台本を書く時に見る一覧 */
export const sfxDoc = (skip: ReadonlySet<string>): string => HEAD.map(([k, h]) => `■ ${h}\n${SFX.filter((s) => !skip.has(s.id) && kindOf(s.id) === k).map((s) => `${s.id}｜${s.label}${REAL[s.id] ? `（${REAL[s.id]}）` : ""}`).join("\n")}`).join("\n\n");
