import { sceneStarts } from "../engine/render";
import type { Project, Scene, TextLayer } from "../engine/types";
import { plain } from "./inspect";
import { meaning, soundName, wordAt } from "./sound";

/* 手持ちに合う音が無い所を見つけて、その動画だけの音を頼む文にする。1本につき、主役の音を 2〜4個だけ */

export const MOST = 4;
/** 画面の言葉から思い浮かぶのに、内蔵の音に無い物。[言葉, 頼む音, 秒] */
const WANT: [RegExp, string, number][] = [
  [/かりっと?|カリッと?|カリカリ|ぱりっと?|パリッと?|パリパリ|さくっと?|サクッと?|さくさく|サクサク/, "焼きたての薄い皮を、手でゆっくり割る音。最初に「ぱりっ」と強く鳴り、続けて「ぱりぱりっ」と細かく割れる音が、0.4秒ほどはっきり続く", 0.6],
  [/じゅわっと?|ジュワッと?|じゅわじゅわ|じゅーっ|ジューッ|じゅうじゅう|ジュージュー|鉄板焼/, "熱い鉄板の上で、油がじゅわっとはじける音。やわらかく温かい音が、だんだん小さくなって消える", 1],
  [/揚げたて|からっと|カラッと|揚げ物|からあげ|唐揚げ|天ぷら/, "熱い油に衣の付いた物を入れて、細かい泡がはじける音", 1], [/焼きたて|焼き上がり|オーブン|窯/, "オーブンから出した鉄の天板を、木の台にどんと置く音。短い木の響きに、鉄の板が軽く鳴る音が少しだけ重なる", 0.7],
  [/炊きたて|炊き上が/, "土鍋のふたを開けて、湯気がふわっと上がる音", 1], [/ぐつぐつ|グツグツ|ことこと|コトコト|煮込/, "鍋の中で、とろみのある汁がゆっくり煮える音", 1.2], [/しゃきしゃき|シャキシャキ|しゃきっと?|シャキッと?/, "冷えた葉の野菜を、手でしゃきっと折る音", 0.5],
  [/しゅわ|シュワ|炭酸|サイダー|ソーダ/, "冷えた炭酸の飲み物をグラスに注いだ時の、細かい泡の音", 1], [/ごくごく|ゴクゴク|ごくっと?|のどごし/, "冷たい飲み物を、ごくっと1回飲む音", 0.6], [/(?<!力を|愛情を|情熱を)注[ぐい]|淹れ|いれたて|ドリップ|一杯のコーヒー/, "熱いコーヒーを、厚いカップに注ぐ音", 1.2],
  [/乾杯|かんぱい/, "2つの厚いグラスを、軽く1回合わせる音。高く響かせず、短く終わる", 0.6], [/氷|ひんやり|キンキン/, "グラスの中で、氷がからんと1回動く音", 0.6], [/とろーり|とろり|とろける|はちみつ/, "とろみのある蜜が、ゆっくり落ちて重なる音", 1],
  [/雨|傘/, "傘に雨つぶが当たる音", 1.2], [/(?<!北)海(?![外老苔運産])|波打ち|さざ波|潮騒|潮風/, "砂浜に、小さな波が1回寄せて引く音", 1.8], [/川辺|川沿い|川遊び|せせらぎ|清流/, "浅い川の水が、石の間を流れる音", 1.5], [/滝の|滝つぼ|噴水/, "近くで水が落ちて、しぶきが上がる音", 1.2], [/風鈴/, "ガラスの風鈴が、風で1回鳴る音", 1.2], [/花火/, "遠くで花火が1つ開く音", 1.5], [/たき火|焚き火|暖炉|キャンプ/, "たき火の薪が、ぱちっと1回はぜる音", 0.7], [/小鳥|さえずり/, "朝の庭で、小鳥が1回さえずる音", 1],
  [/犬|わんこ|ワンちゃん/, "小さな犬が、うれしそうに1回ほえる声", 0.5], [/猫|ねこ|ニャ/, "猫が、短く1回鳴く声", 0.7], [/電車|始発|踏切|駅のホーム/, "電車が、線路の継ぎ目を2回越える音", 1.2], [/自転車|サイクリング/, "自転車のベルを、親指で1回鳴らす音", 0.7], [/ドライブ|愛車|(?<!検索)エンジン/, "車のドアを、しっかり閉める音", 0.6],
  [/ドライヤー/, "ドライヤーのスイッチを入れて、風が出る音", 1], [/洗濯|洗いたて/, "洗いたての大きな布を、ぱんっと1回はたいて広げる音", 0.6], [/シャワー|入浴|お風呂|温泉/, "湯船に、手おけで湯を1回注ぐ音", 1.2], [/歯みがき|歯磨き/, "歯ブラシで、2回みがく音", 0.7],
  [/大工|木工|かんな|のこぎり/, "木の板を、かんなで1回けずる音", 0.8], [/ミシン|縫う|縫製/, "ミシンが、布を短く縫う音", 0.9], [/陶芸|ろくろ|陶器/, "素焼きの器を、木の台に置く音", 0.5], [/野球|ホームラン/, "木のバットに、ボールが当たる音", 0.4], [/サッカー|シュート/, "サッカーボールを、強く1回ける音", 0.4], [/バスケ|ドリブル/, "体育館の床で、ボールが1回はずむ音", 0.5], [/トレーニング|筋トレ|ジム/, "重いバーベルを、床にどんと置く音", 0.7]
];
export interface Wish { /** 頼む番号。ファイル名の番号と同じ */ n: number; what: string; dur: number; /** 台本に need が無く、画面の言葉から見つけた物 */ found: boolean; places: { i: number; /** 場面の頭から */ t: number; /** 動画の頭から */ at: number; of: string }[]; /** 届くまでの仮の音。無ければ無音 */ temp: string[]; /** もう届いて入っている音の id */ made?: string; score: number }
const norm = (s: string): string => s.normalize("NFKC").replace(/[\s*、。，．]/g, ""), meet = (a: string, b: string): boolean => { const x = norm(a), y = norm(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
const size = (l: TextLayer, p: Project): number => (typeof l.size === "number" ? l.size : 60) / Math.min(p.w, p.h);

/** 新しく作る音。台本の need を先に、足りなければ画面の言葉から見つけた所を足し、大事な順に 4個までにして、出てくる順に番号を付ける */
export function wishes(p: Project): { pick: Wish[]; rest: Wish[] } {
  const st = sceneStarts(p), W = new Map<string, Wish>(), put = (key: string, i: number, t: number, of: string, w: Omit<Wish, "n" | "places">): void => { const o = W.get(key), at = { i, t, at: st[i]! + t, of }; if (o) { o.places.push(at); o.score = Math.max(o.score, w.score); if (w.made) o.made = w.made; } else W.set(key, { ...w, n: 0, places: [at] }); };
  const cues = (s: Scene, of: string): string[] => p.audio.sfx.filter((c) => c.sc === s.id && c.of === of && !p.assets.some((a) => a.id === c.sound)).map((c) => soundName(c.sound)), star = (s: Scene): number => (s.star || s.accent ? 12 : 0);
  p.scenes.forEach((s, i) => (s.need ?? []).forEach((q) => put(norm(q.what), i, q.t, q.of, { what: q.what, dur: q.dur ?? 0.8, found: false, temp: cues(s, q.of), ...(q.made ? { made: q.made } : {}), score: 100 + star(s) })));
  // 同じ種類の音を台本がもう頼んでいる物と、言葉の意味に合う音が手持ちにある所は、足さない
  const asked = p.scenes.flatMap((s) => (s.need ?? []).map((q) => q.of + q.what)), open = WANT.filter(([re]) => !asked.some((x) => re.test(x)));
  p.scenes.forEach((s, i) => {
    const mine = p.audio.sfx.filter((c) => c.sc === s.id && new RegExp(`^${s.id}_s\\d+$`).test(c.id)).map((c) => c.of ?? "");
    for (const l of s.layers) {
      if (l.type !== "text" || l.hidden || size(l, p) < 0.028) continue; const text = plain(l).replace(/\s+/g, ""); if (meaning(text)) continue;
      for (const [re, what, dur] of open) {
        const m = re.exec(text); if (!m || (s.need ?? []).some((q) => meet(q.of, m[0])) || mine.some((o) => meet(o, m[0]))) continue; const key = norm(what), old = W.get(key), score = star(s) + size(l, p) * 60; if (old && (!old.found || old.score >= score)) continue; W.delete(key);
        put(key, i, Math.max(0, wordAt(l, m[0])), m[0], { what, dur, found: true, temp: cues(s, l.id), score });
      }
    }
  });
  const all = [...W.values()].sort((a, b) => b.score - a.score || a.places[0]!.at - b.places[0]!.at), pick = all.slice(0, MOST).sort((a, b) => a.places[0]!.at - b.places[0]!.at); pick.forEach((w, k) => { w.n = k + 1; }); return { pick, rest: all.slice(MOST) };
}
const RULE = (many: boolean, soft: boolean): string => [`${many ? "どの音も、" : ""}次の決まりを守って。`, `・${many ? "1つのファイルに、" : ""}効果音は1つだけ。くり返さない`, ...(soft ? [] : ["・本物の物を鳴らして、近くで録音したような音。電子音にしない"]), "・最初の瞬間から音が始まる。前に無音を入れない", "・鳴り終わったら、すぐ終わる。後ろに無音や別の音を入れない", "・曲、声、部屋の響き、背景の音は入れない", "・48kHzのWAVで、保存できる音のファイルとして渡して"].join("\n");
const soft = (w: Wish): boolean => /電子|アプリ|画面を|デジタル|機械の音|鳴く声|ほえる声/.test(w.what), file = (w: Wish): string => `oto_${w.n}.wav`, about = (w: Wish): string => `約${w.dur}秒`, full = (s: string): string => (/[。！]$/.test(s) ? s : s + "。");
const said = (p: Project, w: Wish): string => { const q = w.places[0]!, l = p.scenes[q.i]!.layers.find((x) => x.type === "text" && norm(plain(x)).includes(norm(q.of))); return l?.type === "text" && norm(plain(l)) !== norm(q.of) ? `画面には「${plain(l).replace(/\s+/g, "").slice(0, 40)}」と出ている。` : ""; };
/** 1つだけを頼む文 */
export const askOne = (p: Project, w: Wish): string => `動画に使う、短い効果音を1つ作って。\n\n${full(w.what)}${w.found ? "\n" + said(p, w) : ""}\n\n長さは${about(w)}。ファイルの名前は ${file(w)}\n${RULE(false, soft(w))}`;
/** まとめて頼む文 */
export const askAll = (p: Project, L: Wish[]): string => (L.length === 1 ? askOne(p, L[0]!) : `動画に使う、短い効果音を${L.length}つ作って。1つずつ別々のファイルにして、${L.length}つとも渡して。\n\n${L.map((w) => `${w.n}. ${file(w)}（${about(w)}）\n${full(w.what)}${w.found ? said(p, w) : ""}`).join("\n\n")}\n\n${RULE(true, L.some(soft))}`);
const sec = (w: Wish): string => w.places.map((q) => `${q.at.toFixed(1)}秒「${q.of}」`).join("・");
/** 本人に渡す、頼み文のファイル */
export function askSheet(p: Project): string | null {
  const L = wishes(p).pick.filter((w) => !w.made); if (!L.length) return null; const bar = "――――――――――";
  return [`「${p.name}」の、主役の音の頼み文`, "", "1. パソコンで ChatGPT を開き、「Work」を選んで、考える深さを高くする（「Instant」では作れません）。", "2. 下の線の間を、そのまま貼って送る。", "3. できた音のファイルを保存して、動画を頼んだ Claude のチャットに入れる。切ったり、名前を直したりしなくて大丈夫です。", "", ...L.map((w) => `・${file(w)}：${sec(w)}　${w.temp.length ? `届くまでは仮の音（${w.temp.join("＋")}）` : "届くまでは無音"}`), "", bar, askAll(p, L), bar, ...(L.length > 1 ? ["", "", "まとめて作れなかった時は、1つずつ頼む", ...L.flatMap((w) => ["", bar, askOne(p, w), bar])] : [])].join("\n");
}
/** 検査や書き出しの後に出す、まだ届いていない音の一覧 */
export function wishNotes(p: Project): string[] { return wishes(p).pick.filter((w) => !w.made).map((w) => `${w.n}　${sec(w)}：${w.temp.length ? `今は仮の音（${w.temp.join("＋")}）` : "今は無音"}　${w.what}（${about(w)}）${w.found ? "　※自動で見つけた所。この動画に合わせて need に書き直す" : ""}`); }
