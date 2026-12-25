import { sceneStarts } from "../engine/render";
import type { Project, Scene, TextLayer } from "../engine/types";
import { plain } from "./inspect";
import { lure, portrait, readReal, type Real } from "../audio/sfx-fit";
import { meaning, soundName, wordAt } from "./sound";

/* 手持ちに合う音が無い所を見つけて、その動画だけの音を頼む文にする。1本につき、主役の音を 2〜4個だけ */

export const MOST = 4;
/** 画面の言葉から思い浮かぶのに、内蔵の音に無い物。[言葉, 頼む音, 秒] */
const WANT: [RegExp, string, number][] = [
  [/かりっと?|カリッと?|カリカリ|ぱりっと?|パリッと?|パリパリ|さくっと?|サクッと?|さくさく|サクサク/, "焼きたての薄い皮を、手でゆっくり割る音。最初に「ぱりっ」と強く鳴り、続けて「ぱりぱりっ」と細かく割れる音が、はっきり続く", 0.6],
  [/じゅわっと?|ジュワッと?|じゅわじゅわ|じゅーっ|ジューッ|じゅうじゅう|ジュージュー|鉄板焼/, "熱い鉄板の上で、油がじゅわっとはじける音。やわらかく温かい音が、だんだん小さくなって消える", 1],
  [/揚げたて|からっと|カラッと|揚げ物|からあげ|唐揚げ|天ぷら/, "熱い油に衣の付いた物を入れて、細かい泡がはじける音", 1], [/焼きたて|焼き上がり|オーブン|窯/, "オーブンから出した鉄の天板を、木の台にどんと置く音。短い木の響きに、鉄の板が軽く鳴る音が少しだけ重なる", 0.7],
  [/炊きたて|炊き上が/, "土鍋のふたを開けて、湯気がふわっと上がる音", 1], [/ぐつぐつ|グツグツ|ことこと|コトコト|煮込/, "鍋の中で、とろみのある汁がゆっくり煮える音", 1.2], [/しゃきしゃき|シャキシャキ|しゃきっと?|シャキッと?/, "冷えた葉の野菜を、手でしゃきっと折る音", 0.5],
  [/しゅわ|シュワ|炭酸|サイダー|ソーダ/, "冷えた炭酸の飲み物をグラスに注いだ時の、細かい泡の音", 1], [/ごくごく|ゴクゴク|ごくっと?|のどごし/, "冷たい飲み物を、ごくっと1回飲む音", 0.6], [/(?<!力を|愛情を|情熱を)注[ぐい]|淹れ|いれたて|ドリップ|一杯のコーヒー/, "熱いコーヒーを、厚いカップに注ぐ音", 1.2],
  [/乾杯|かんぱい/, "2つの厚いグラスを、軽く1回合わせる音。高く響かせず、やわらかく終わる", 0.6], [/氷|ひんやり|キンキン/, "グラスの中で、氷がからんと1回動く音", 0.6], [/とろーり|とろり|とろける|はちみつ/, "とろみのある蜜が、ゆっくり落ちて重なる音", 1],
  [/雨|傘/, "傘に雨つぶが当たる音", 1.2], [/(?<!北)海(?![外老苔運産])|波打ち|さざ波|潮騒|潮風/, "砂浜に、小さな波が1回寄せて引く音", 1.8], [/川辺|川沿い|川遊び|せせらぎ|清流/, "浅い川の水が、石の間を流れる音", 1.5], [/滝の|滝つぼ|噴水/, "近くで水が落ちて、しぶきが上がる音", 1.2], [/風鈴/, "ガラスの風鈴が、風で1回鳴る音", 1.2], [/花火/, "遠くで花火が1つ開く音", 1.5], [/たき火|焚き火|暖炉|キャンプ/, "たき火の薪が、ぱちっと1回はぜる音", 0.7], [/小鳥|さえずり/, "朝の庭で、小鳥が1回さえずる音", 1],
  [/犬|わんこ|ワンちゃん/, "小さな犬が、うれしそうに1回ほえる声", 0.5], [/猫|ねこ|ニャ/, "猫が、短く1回鳴く声", 0.7], [/電車|始発|踏切|駅のホーム/, "電車が、線路の継ぎ目を2回越える音", 1.2], [/自転車|サイクリング/, "自転車のベルを、親指で1回鳴らす音", 0.7], [/ドライブ|愛車|(?<!検索)エンジン/, "車のドアを、しっかり閉める音", 0.6],
  [/ドライヤー/, "ドライヤーのスイッチを入れて、風が出る音", 1], [/洗濯|洗いたて/, "洗いたての大きな布を、ぱんっと1回はたいて広げる音", 0.6], [/シャワー|入浴|お風呂|温泉/, "湯船に、手おけで湯を1回注ぐ音", 1.2], [/歯みがき|歯磨き/, "歯ブラシで、2回みがく音", 0.7],
  [/大工|木工|かんな|のこぎり/, "木の板を、かんなで1回けずる音", 0.8], [/ミシン|縫う|縫製/, "ミシンが、布を短く縫う音", 0.9], [/陶芸|ろくろ|陶器/, "素焼きの器を、木の台に置く音", 0.5], [/野球|ホームラン/, "木のバットに、ボールが当たる音", 0.4], [/サッカー|シュート/, "サッカーボールを、強く1回ける音", 0.4], [/バスケ|ドリブル/, "体育館の床で、ボールが1回はずむ音", 0.5], [/トレーニング|筋トレ|ジム/, "重いバーベルを、床にどんと置く音", 0.7]
];
export interface Wish { /** 頼む番号。ファイル名の番号と同じ */ n: number; what: string; dur: number; /** 台本に need が無く、画面の言葉から見つけた物 */ found: boolean; places: { i: number; /** 場面の頭から */ t: number; /** 動画の頭から */ at: number; of: string }[]; /** 届くまでの仮の音。無ければ無音 */ temp: string[]; /** もう届いて入っている音の id */ made?: string; /** 作り方を考え直してもらう音 */ hard: boolean; /** はっきり鳴り続けてほしい秒数 */ hold: number; /** 聞いて決める、合格の条件 */ pass: string; /** 入っている音の、だめな点。頼み直す */ fault?: string; /** 音の見立て */ real?: Real; /** 本人が聞いて、よいと決めた */ heard?: boolean; score: number }
const full = (s: string): string => (/[。！]$/.test(s) ? s : s + "。");
/** 移り変わる音・細かい音が続く音・生き物の声は、物を1回鳴らすだけの音より難しい */
const HARD = /続|だんだん|ゆっくり|とけ|溶|しみこ|泡|はじける|煮|流れ|寄せ|せせらぎ|注ぐ|湯気|声|さえずる|ほえる/, tenth = (x: number): number => Math.round(x * 20) / 20;
const marks = (what: string, dur: number, q: { hard?: boolean; hold?: number; pass?: string; fault?: string; real?: string; heard?: boolean } = {}): Pick<Wish, "hard" | "hold" | "pass" | "fault" | "real" | "heard"> => { const real = q.real ? readReal(q.real).real : undefined, p0 = full(q.pass ?? (real ? `画面を見なくても、${real.thing}の音だと分かる` : "画面を見なくても、何の音か分かる")), h = q.hard ?? (HARD.test(what) || dur > 1.2); return { hard: h || !!q.fault, hold: q.hold ?? Math.max(0.05, tenth(dur * (h ? 0.35 : 0.15))), pass: real && !/聞こえない|ではなく|聞こえては/.test(p0) ? `${p0}${lure(real)}に聞こえない。` : p0.replace(/。$/, ""), ...(real ? { real } : {}), ...(q.heard ? { heard: true } : {}), ...(q.fault ? { fault: q.fault } : {}) }; };
const norm = (s: string): string => s.normalize("NFKC").replace(/[\s*、。，．]/g, ""), meet = (a: string, b: string): boolean => { const x = norm(a), y = norm(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
const size = (l: TextLayer, p: Project): number => (typeof l.size === "number" ? l.size : 60) / Math.min(p.w, p.h);

/** 番号を付ける。もう入っている物は、その番号のまま残し、後から頼み足す物には空いている番号を付ける（同じ番号にすると、入っている物が消える） */
export function keepNumbers(L: { n: number; made?: string }[], id: RegExp): void {
  const taken = new Set<number>(); for (const w of L) { const k = Number(id.exec(w.made ?? "")?.[1]); w.n = 0; if (k && !taken.has(k)) taken.add((w.n = k)); }
  let k = 1; for (const w of L) if (!w.n) { while (taken.has(k)) k++; taken.add((w.n = k)); }
}
/** 新しく作る音。台本の need を先に、足りなければ画面の言葉から見つけた所を足し、大事な順に 4個までにして、出てくる順に番号を付ける */
export function wishes(p: Project): { pick: Wish[]; rest: Wish[] } {
  const st = sceneStarts(p), W = new Map<string, Wish>(), put = (key: string, i: number, t: number, of: string, w: Omit<Wish, "n" | "places">): void => { const o = W.get(key), at = { i, t, at: st[i]! + t, of }; if (o) { o.places.push(at); o.score = Math.max(o.score, w.score); if (w.made) o.made = w.made; if (w.fault) { o.fault = w.fault; o.hard = true; } } else W.set(key, { ...w, n: 0, places: [at] }); };
  const cues = (s: Scene, of: string): string[] => p.audio.sfx.filter((c) => c.sc === s.id && c.of === of && !p.assets.some((a) => a.id === c.sound)).map((c) => soundName(c.sound)), star = (s: Scene): number => (s.star || s.accent ? 12 : 0);
  p.scenes.forEach((s, i) => (s.need ?? []).forEach((q) => put(norm(q.what), i, q.t, q.of, { what: q.what, dur: q.dur ?? 0.8, found: false, ...marks(q.what, q.dur ?? 0.8, q), temp: cues(s, q.of), ...(q.made ? { made: q.made } : {}), score: 100 + star(s) })));
  // 同じ種類の音を台本がもう頼んでいる物と、言葉の意味に合う音が手持ちにある所は、足さない
  const asked = p.scenes.flatMap((s) => (s.need ?? []).map((q) => q.of + q.what)), open = WANT.filter(([re]) => !asked.some((x) => re.test(x)));
  p.scenes.forEach((s, i) => {
    const mine = [...p.audio.sfx.filter((c) => c.sc === s.id && new RegExp(`^${s.id}_s\\d+$`).test(c.id)).map((c) => c.of ?? ""), ...(s.mute ?? []).map((q) => q.of)];
    for (const l of s.layers) {
      if (l.type !== "text" || l.hidden || size(l, p) < 0.028) continue; const text = plain(l).replace(/\s+/g, ""); if (meaning(text)) continue;
      for (const [re, what, dur] of open) {
        const m = re.exec(text); if (!m || (s.need ?? []).some((q) => meet(q.of, m[0])) || mine.some((o) => meet(o, m[0]))) continue; const key = norm(what), old = W.get(key), score = star(s) + size(l, p) * 60; if (old && (!old.found || old.score >= score)) continue; W.delete(key);
        put(key, i, Math.max(0, wordAt(l, m[0])), m[0], { what, dur, found: true, ...marks(what, dur), temp: cues(s, l.id), score });
      }
    }
  });
  const all = [...W.values()].sort((a, b) => b.score - a.score || a.places[0]!.at - b.places[0]!.at), had = all.filter((w) => w.made), fresh = all.filter((w) => !w.made), room = Math.max(MOST - had.length, Math.min(MOST, fresh.filter((w) => !w.found).length)), pick = [...had, ...fresh.slice(0, room)].sort((a, b) => a.places[0]!.at - b.places[0]!.at);
  keepNumbers(pick, /^oto_(\d+)$/); return { pick, rest: fresh.slice(room) };
}
/** 1回だけ鳴らす音か、しばらく続く音か */
const once = (w: Wish): boolean => w.hold < 0.2;
/** 短く頼むと、はっきり鳴る所が0.1秒しか無い音になりやすい。長めに作ってもらい、いい所はこちらで切り出す */
const RULE = (many: boolean, soft: boolean): string => [`${many ? "どの音も、" : ""}次を全部満たしたら合格。`, "・長さは2〜3秒ぶん。短く切らずに渡す。使う所は、こちらで切り出す", "・いちばん大きい所は、-6〜-3dBFS。鳴っている間の平均は、-30dBFSより上", `・${many ? "1つのファイルに、" : ""}1種類の音だけ`, ...(soft ? [] : ["・本物の物を鳴らして、近くで録音したような音。電子音にしない"]), "・音が割れていない。後ろで雑音や別の音が鳴っていない", "・曲、声、部屋の響き、背景の音は入れない", "・48kHzのWAVで、保存できる音のファイルとして渡せる"].join("\n");
const soft = (w: Wish): boolean => /電子|アプリ|画面を|デジタル|機械の音|鳴く声|ほえる声/.test(w.what), file = (w: Wish): string => `oto_${w.n}.wav`, about = (w: Wish): string => `約${w.dur}秒`, mark = (w: Wish): string => (w.hard ? "難しい" : "簡単");
const said = (p: Project, w: Wish): string => { const q = w.places[0]!, l = p.scenes[q.i]!.layers.find((x) => x.type === "text" && norm(plain(x)).includes(norm(q.of))); return l?.type === "text" && norm(plain(l)) !== norm(q.of) ? `画面には「${plain(l).replace(/\s+/g, "").slice(0, 40)}」と出ている。` : ""; };
/** 頼む相手（窓口）への、回し方。簡単な物に手間をかけず、だめな物だけ作り直してもらう */
const ROUTE = (L: Wish[]): string => [L.every((w) => w.hard) ? "印は「難しい」。先に Astra Ultra で、作り方と仕上がりを考え直してから、生成担当へ回して。" : L.some((w) => w.hard) ? "印が「簡単」の音は、そのまま生成担当へ回して。「難しい」の音だけ、先に Astra Ultra で、作り方と仕上がりを考え直して。" : "印は「簡単」。そのまま生成担当へ回して。", "渡す前に、合格の条件を確かめて。だめな音があれば、その音だけを1回作り直して。それでもだめなら、だめな点を書いて、そのまま渡して。"].join("\n");
/** 1つ分の、頼む音と合格の条件 */
const body = (p: Project, w: Wish): string => [full(w.what), ...(w.real ? [portrait(w.real, w.what)] : []), ...(w.found || w.hard ? [said(p, w)] : []), ...(w.fault ? [`前に作った音のだめな点：${full(w.fault)}ここを直す。`] : []), `合格の条件：${once(w) ? "1回だけ鳴らして、響きが消えるまで切らない。" : `2〜3秒のあいだ続けて鳴らす。はっきり鳴る所（いちばん大きい所から20dB以内）が、${w.hold}秒以上続く。`}${full(w.pass)}動画で使うのは、そのうちの${about(w)}。`].filter(Boolean).join("\n");
/** 1つだけを頼む文。だめだった音なら、頼み直す文になる */
export const askOne = (p: Project, w: Wish): string => `${w.fault ? `動画に使う効果音 ${file(w)} を、1つだけ作り直して。ほかの音は、そのままでいい。2〜3秒ぶん、切らずに渡して。` : "動画に使う効果音を1つ作って。2〜3秒ぶん、切らずに渡して。"}\n${ROUTE([w])}\n\n${file(w)}（印：${mark(w)}）\n${body(p, w)}\n\n${RULE(false, soft(w))}`;
/** まとめて頼む文 */
export const askAll = (p: Project, L: Wish[]): string => (L.length === 1 ? askOne(p, L[0]!) : `動画に使う効果音を${L.length}つ作って。1つずつ別々のファイルにして、${L.length}つとも渡して。どれも2〜3秒ぶん、切らずに渡して。\n${ROUTE(L)}\n\n${L.map((w) => `${w.n}. ${file(w)}（印：${mark(w)}${w.fault ? "・作り直し" : ""}）\n${body(p, w)}`).join("\n\n")}\n\n${RULE(true, L.some(soft))}`);
const sec = (w: Wish): string => w.places.map((q) => `${q.at.toFixed(1)}秒「${q.of}」`).join("・"), now = (w: Wish): string => (w.temp.length ? `仮の音（${w.temp.join("＋")}）` : "無音"), BAR = "――――――――――";
/** まだ頼む物。届いていない音と、だめだった音 */
export const open = (p: Project): Wish[] => wishes(p).pick.filter((w) => !w.made || w.fault);
/** 本人に渡す、頼み文のファイル。only を書くと、その番号だけ */
export function askSheet(p: Project, only?: number): string | null {
  const L = open(p).filter((w) => only === undefined || w.n === only); if (!L.length) return null;
  return [`「${p.name}」の、主役の音の${L.every((w) => w.fault) ? "頼み直し文" : "頼み文"}`, "", "1. パソコンの ChatGPT で、ドッツに貼って送る（下の線の間を、そのまま）。ドッツが使えない時は「Work」を選んで、考える深さを高くする（「Instant」では作れません）。", "2. できた音のファイルを保存して、動画を頼んだ Claude のチャットに入れる。切ったり、名前を直したりしなくて大丈夫です。", "", ...L.map((w) => `・${file(w)}：${sec(w)}　${mark(w)}　${w.fault ? "作り直し。届くまでは今の音のまま" : `届くまでは${now(w)}`}`), "", BAR, askAll(p, L), BAR, ...(L.length > 1 ? ["", "", "まとめて作れなかった時は、1つずつ頼む", ...L.flatMap((w) => ["", BAR, askOne(p, w), BAR])] : [])].join("\n");
}
/** 検査や書き出しの後に出す、まだ頼む音の一覧 */
export function wishNotes(p: Project): string[] { return open(p).map((w) => (w.fault ? `${w.n}　${sec(w)}：今の音は不合格（${w.fault}）。作り直しを頼む。本人が今の音でよいと言ったら、fault を消す` : `${w.n}　${sec(w)}：今は${now(w)}　${w.what}（${about(w)}・${mark(w)}）${w.found ? "　※自動で見つけた所。この動画に合わせて need に書き直す" : ""}`)); }
/** 届いて入っているが、本人がまだ「よい」と言っていない音。数字だけでは合格にしない */
export const unheard = (p: Project): string[] => wishes(p).pick.filter((w) => w.made && !w.fault && !w.heard).map((w) => `${w.n}　${sec(w)}：${w.pass}`);
