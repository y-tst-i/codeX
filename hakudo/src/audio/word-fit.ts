import type { TextAnimType } from "../engine/types";

/* 言葉の音。字そのものは鳴らないが、大事な言葉は「鳴らす」を出発点に、場面ごとに決める（本人の希望「言葉の所も鳴らしたい」）。
   決め方は3つ。同じ時に鳴る物の音が兼ねる・言葉の意味の物の音・字の動きに合う小さな録音。外す時は、その場面の理由を書く */

/** 何の物の音かが決まらない、小さな録音。字の動きに合わせて使う */
const SOFT = ["cloth", "leather", "card", "book_place", "k_soft"], LAND = ["k_soft", "book_place", "card", "leather", "k_plank"], HIT = ["k_soft", "k_wood", "k_plank", "book_place"];
/** 元の録音がほとんど同じで、耳では同じに聞こえる物を、1つに数える */
export const twin = (id: string): string => (id === "card" ? "book_place" : id);
export const LETTERS: ReadonlySet<string> = new Set([...SOFT, ...LAND, ...HIT]);
const WAYS: Partial<Record<TextAnimType, [string, string[]]>> = {
  fade: ["ふわっと現れる", SOFT], blur: ["にじみから現れる", SOFT], rise: ["下から上がって現れる", SOFT], maskUp: ["下からすべり出る", SOFT], maskDown: ["上からすべり出る", SOFT], maskSide: ["横へ開いて出る", SOFT], tracking: ["字の間が広がる", SOFT], slide: ["横から来て止まる", SOFT], wave: ["波打って出る", SOFT], stretch: ["のびて出る", SOFT], split: ["割れて出る", SOFT], outline: ["輪郭から描かれる", SOFT], random: ["ばらばらに現れる", SOFT],
  drop: ["上から落ちて止まる", LAND], flip: ["めくれて出る", LAND], rotate: ["回って止まる", LAND], pop: ["ぽんと出て止まる", LAND], elastic: ["はずんで止まる", LAND], type: ["1字ずつ打たれる", LAND], scramble: ["字が入れ替わって決まる", LAND], stamp: ["押しつけられて止まる", HIT]
};
/** 字の出方の言い方と、それに合う小さな録音 */
export const wayOf = (type: TextAnimType | undefined): { say: string; list: string[] } => { const w = WAYS[type ?? "none"]; return w ? { say: w[0], list: w[1] } : { say: "置いてある", list: SOFT }; };
/** 見立ての動きの言葉から */
export const lettersFor = (act: string): string[] => (["置く", "当たる", "押す", "閉まる"].includes(act) ? LAND : SOFT);

/** 「字だから鳴らない」のように、どの言葉にも当てはまる言い訳。その場面の理由ではない */
const ALWAYS = [/音(が|は|も)?(し|出|鳴ら|無|な)(ない|い|らない)/, /(字|文字|言葉|名前|社名|店名|数字|題|題名|ロゴ|文)(に|は|から|には|だけ|自体)?.{0,6}(鳴ら(ない|さない|ず)|無音|音は?(いらない|不要|付けない|なし|無し))/, /^(実際|現実|本物)に?は.{0,8}(ない|無い)$/, /^(写真|本物らしい絵|実写)の?(動画|絵|場面|横)?(だ|な|で|に).{0,14}$/, /^(字|文字|言葉|名前|社名|店名|題|ロゴ)(だ|な|である)(から|ので|ため)$/, /^(特に)?(音(は|が|も)?)?(いらない|要らない|不要|必要(が)?ない|無くてもよい|なくてもよい|なくていい|うるさい|静か(に(する|したい|見せる)?)?|控えめに(する|したい)?|邪魔|好み|なんとなく)(から|ので|ため|と思う)?$/];
/** 理由の文から、言い訳を除いた残り。空なら、その場面の理由が書かれていない */
export const reasonOf = (why: string | undefined): string => (why ?? "").split(/[。．\n]/).flatMap((x) => { const y = x.trim(); if (!y) return []; if (!ALWAYS.some((r) => r.test(y))) return [y]; const z = y.split(/(?:ので|から|ため|し)?、/).map((q) => q.trim()).filter((q) => q && !ALWAYS.some((r) => r.test(q))); return z.length ? [z.join("、")] : []; }).filter((x) => [...x].length >= 5).join("。");
/** 「ほかの音と重なる」と言っている理由か。本当に鳴っているかを確かめるのに使う */
export const CLASHES = /重な|ぶつか|かぶ|かぶる|足り|主役|まかせ|任せ|埋も/;
