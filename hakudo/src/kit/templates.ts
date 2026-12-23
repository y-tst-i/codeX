import type { Project } from "../engine/types";
import { songInfo } from "../audio/library-index";
import { buildProject, type ProjectSpec, type SceneSpec } from "./build";
import { styleOf } from "./styles";

export interface Template { id: string; name: string; use: string; style: string; w: number; h: number; song: string; alt?: number; scenes: SceneSpec[]; /** 一覧で見せる時刻（場面の番号） */ cover?: number }
const W: [number, number] = [1920, 1080], T: [number, number] = [1080, 1920], Q: [number, number] = [1080, 1080];
const t = (id: string, name: string, use: string, style: string, [w, h]: [number, number], song: string, scenes: SceneSpec[], o: Partial<Template> = {}): Template => ({ id, name, use, style, w, h, song, scenes, ...o });
const s = (recipe: string, beats: number, ground: number, slots: Record<string, unknown> = {}, o: Partial<SceneSpec> = {}): SceneSpec => ({ recipe, beats, ground, slots, ...o });

/** 完成した見本。文字を差し替えればそのまま使える。文中の数字や名前はすべて架空 */
export const TEMPLATES: Template[] = [
  t("launch", "新製品の発表", "新商品・ガジェット・ブランド", "studio", W, "launch", [
    s("statement", 8, 0, { kicker: "朝の新しい道具", text: "朝を、\n*光*で起こす。", hero: "1", v: "1" }),
    s("words", 4, 0, { items: ["暗い朝も", "雨の朝も", "冬の朝も", "大丈夫"] }, { trans: "cut" }),
    s("product", 8, 2, { name: "HIKARI 01", kind: "sphere", mat: "gloss", title: "光で起こす、\n目覚まし時計。", specs: ["30分かけて明るく", "音は10種類", "コードなしで7日"] }, { trans: { type: "flash", dur: 0.5, lead: 0.2 } }),
    s("number", 8, 0, { label: "明るくなるまで", value: 30, unit: "分", note: "日の出と同じ速さで" }, { trans: { type: "zoom", dur: 0.7, ease: "inOut", lead: 0.5 } }),
    s("device", 8, 1, { frame: "tablet", kicker: "眠りの記録", title: "昨日の眠りが、\nひと目でわかる。", notes: ["先週より早起き", "明るさは自動で調整"] }),
    s("title3d", 8, 3, { kicker: "2026年 春 発売", title: "HIKARI", mat: "gloss", sub: "19,800円から" }),
    s("logo", 4.4, 2, { name: "HIKARI", tag: "朝を、光で起こす。", hero: "none" }, { trans: "cut" })
  ], { cover: 2 }),
  t("reel", "作品集・会社紹介", "デザイン事務所・個人の作品集", "swiss", W, "swiss", [
    s("title", 8, 0, { kicker: "作品集 2026", title: "かたちで、\n話す。", sub: "ロゴ、冊子、看板、映像。", hero: "0", v: "0" }),
    s("marquee", 4, 1, { roll: "BRAND  TYPE  MOTION  SPACE", text: "なんでも、図にする。" }),
    s("words", 4, 0, { items: ["ロゴ", "冊子", "看板", "映像"] }, { trans: "cut" }),
    s("cards", 10, 3, { title: "3つの仕事", items: ["しるす：名前とロゴをつくる", "くむ：冊子とサイトを組む", "うごかす：映像と展示をつくる"] }),
    s("stats", 8, 2, { title: "10年のしるし", items: ["140 件：手がけた仕事", "12 か国：届けた先", "9 人：つくる人"] }),
    s("quote", 6, 0, { text: "余白まで、\n考えてくれる。", name: "これまでのお客さま" }),
    s("statement", 4, 1, { text: "まず、\n話しましょう。", hero: "none", v: "0" }, { trans: "cut" }),
    s("logo", 4.6, 0, { name: "余白製作所", tag: "東京・京都", hero: "2" })
  ]),
  t("yado", "宿・和の案内", "宿・和菓子・工芸・式典", "mincho", T, "mincho", [
    s("title", 7, 0, { kicker: "信州", title: "湯けむりの宿", sub: "山あいの、\n小さな十室。", hero: "0" }),
    s("statement", 6, 1, { text: "朝は、\n*川の音*で\n目がさめる。", hero: "1" }),
    s("list", 8, 0, { title: "三つの湯", items: ["檜の内湯", "川辺の露天風呂", "貸切の石風呂"] }),
    s("mood", 4, 0, { text: "なにも、しない。" }),
    s("number", 5, 2, { label: "一泊二食つき", value: 18000, unit: "円", note: "からご用意しています" }),
    s("logo", 3.4, 0, { name: "山ノ端", tag: "ご予約は一年前から", hero: "2" })
  ]),
  t("ichi", "催しの告知", "市・展示・ワークショップ・店", "riso", Q, "riso", [
    s("title", 6, 0, { kicker: "駅前広場", title: "秋の朝市", sub: "焼きたてと、とれたてと。", hero: "1", v: "1" }),
    s("words", 4, 0, { items: ["パン", "野菜", "花", "珈琲"] }, { trans: "cut" }),
    s("cards", 9, 1, { title: "今年の目玉", items: ["焼きたて：7つの店が並びます", "とれたて：朝5時の畑から", "手づくり：器とかごの市"] }),
    s("statement", 5, 2, { text: "*歩いて*、\n選んで、\nその場で食べる。", hero: "2", v: "1" }),
    s("info", 9, 3, { title: "秋の朝市", items: ["日時：10月12日（日）7:00〜11:00", "場所：駅前広場", "入場：無料"], hero: "none" }),
    s("logo", 4.6, 0, { name: "秋の朝市", tag: "雨の日は、屋根の下で。", hero: "2" }, { trans: "cut" })
  ]),
  t("sale", "セール・特売", "店・通販・キャンペーン", "pop", T, "sale", [
    s("countdown", 4, 0, { from: 3, end: "開店" }),
    s("title", 5, 0, { kicker: "3日間だけ", title: "冬の\n大感謝祭", sub: "ぜんぶ、この冬いちばんの値段。", hero: "0", v: "0" }, { trans: "cut" }),
    s("price", 8, 3, { name: "あったか毛布", old: 5980, now: 2980, unit: "円", badge: "半額" }),
    s("price", 6, 2, { name: "湯たんぽ", old: 2480, now: 1240, unit: "円", badge: "今だけ" }, { trans: "cut" }),
    s("ranking", 8, 0, { title: "売れてます", items: ["あったか毛布", "もこもこ靴下", "湯たんぽ"] }),
    s("cta", 7.8, 1, { title: "今すぐ、\nお店へ！", button: "12/26 – 12/28", url: "朝10時 開店", note: "数に限りがあります" })
  ], { cover: 2 }),
  t("trailer", "映画風の予告", "映像作品・式の冒頭・企画の予告", "cinema", W, "cinema", [
    s("mood", 6, 0, { text: "その日、昼が消えた。" }),
    s("statement", 6, 0, { text: "残ったのは、*七人*と、\nひとつの灯り。", hero: "0", v: "0" }),
    s("words", 3, 0, { items: ["走れ", "隠せ", "見るな"] }, { trans: "cut" }),
    s("statement", 6, 1, { text: "光は、\n*嘘*をつかない。", hero: "1", v: "1" }),
    s("quote", 6, 2, { text: "夜が明けたら、\n全部話す。", name: "灯台守" }),
    s("title", 4.2, 0, { kicker: "この冬", title: "七日間の、\n長い夜。", sub: "", hero: "0", v: "0" }, { trans: "cut" }),
    s("title3d", 6, 2, { kicker: "この冬 公開", title: "日食の街", mat: "gold", sub: "THE ECLIPSE TOWN" }, { trans: { type: "dip", dur: 0.5, color: "#000000", lead: 0.9 } })
  ], { cover: 1 }),
  t("saas", "サービス紹介", "アプリ・業務ツール・BtoB", "tech", W, "tech", [
    s("words", 4, 0, { items: ["集計", "転記", "確認", "また集計"] }),
    s("title", 6, 1, { kicker: "業務の自動化", title: "くり返しを、\n*ゼロ*に。", sub: "決まった仕事は、\n機械にまかせる。", hero: "0", v: "0" }, { trans: "cut" }),
    s("steps", 7, 0, { title: "つなぐだけで動く", items: ["つなぐ", "決める", "まかせる"] }),
    s("device", 8, 2, { frame: "browser", kicker: "ひとつの画面で", title: "今日の数字が、\nここに集まる。", notes: ["売上をその場で確認", "新規の伸びも一目で"] }),
    s("chart", 7, 1, { title: "かかる時間は、4分の1に", kind: "bar", unit: "時間", data: [{ label: "1月", value: 120 }, { label: "2月", value: 84 }, { label: "3月", value: 52 }, { label: "4月", value: 30, hi: true }], note: "数字は見本です" }),
    s("cta", 9.6, 0, { title: "今日から、\nまかせよう。", button: "14日間 無料で試す", url: "example.com" })
  ], { cover: 1 }),
  t("howto", "やさしい解説", "解説・教育・暮らしの知恵", "kami", T, "explain", [
    s("question", 6, 1, { kicker: "はじめての植物", text: "葉っぱが、\n*しおれる*のは\nなぜ？" }),
    s("compare", 6, 0, { la: "よくある失敗", a: "毎日、\nすこしずつ", lb: "うまくいく人", b: "乾いたら、\n*たっぷり*" }),
    s("steps", 8, 2, { title: "見るのは、3か所", items: ["土の色", "鉢の重さ", "葉の元気"] }),
    s("cards", 11, 1, { title: "季節で変える", items: ["春と秋：土の表面が乾いたら", "夏：朝のすずしいうちに", "冬：回数を減らして控えめに"] }),
    s("statement", 5, 0, { text: "さわって、\n*乾いていたら*\n水をやる。", hero: "0", v: "1" }),
    s("cta", 9, 2, { title: "今日、\n土をさわって\nみよう。", button: "保存して見返す", url: "" })
  ]),
  t("single", "曲の紹介", "新曲・ライブ・配信番組", "onban", Q, "music", [
    s("viz", 12, 1, { title: "回転数", artist: "HAKUDO", kind: "bars" }),
    s("words", 4, 0, { items: ["まわる", "まわる", "ひびく", "朝まで"] }, { trans: "cut" }),
    s("lyric", 16, 4, { items: ["針を落とす", "*音*が立つ", "夜の角を曲がる", "まだ終わらない"], hero: "2" }, { trans: "cut" }),
    s("marquee", 4, 0, { roll: "NEW SINGLE", text: "回転数" }, { trans: "cut" }),
    s("title", 8, 2, { kicker: "新しい曲", title: "踊れる、\n夜ふかし。", sub: "2分58秒", hero: "0", v: "0" }),
    s("logo", 8.8, 0, { name: "HAKUDO", tag: "金曜日、配信開始", hero: "0" }, { trans: "cut" })
  ]),
  t("history", "会社の歩み", "周年・採用・会社説明", "rosen", W, "swiss", [
    s("title", 8, 0, { kicker: "会社の歩み", title: "10年、\n走ってきた。", sub: "小さな作業場から、\n全国へ。", hero: "0", v: "0" }),
    s("timeline", 12, 1, { title: "これまでの駅", items: ["2016：3人で創業", "2019：直営店を開く", "2022：全国へお届け", "2026：海外へ"] }),
    s("chart", 10, 2, { title: "仲間は、20倍に", kind: "area", unit: "人", data: [{ label: "2016", value: 3 }, { label: "2018", value: 9 }, { label: "2020", value: 18 }, { label: "2022", value: 34 }, { label: "2024", value: 47 }, { label: "2026", value: 60, hi: true }], note: "数字は見本です" }),
    s("stats", 8, 3, { title: "いまの私たち", items: ["60 人：はたらく人", "8 店：直営の店", "47 都道府県：お届け先"] }),
    s("statement", 5, 0, { text: "次の駅へ、\n*行こう*。", hero: "1", v: "1" }),
    s("logo", 5.5, 1, { name: "あおば製作所", tag: "創業10周年", hero: "1" })
  ]),
  t("report", "数字の報告", "月報・成果報告・調査結果", "swiss", W, "launch", [
    s("title", 8, 2, { kicker: "社内向け", title: "上半期の\nまとめ", sub: "4月から9月まで", hero: "1", v: "0" }),
    s("number", 4, 1, { label: "売上は、目標の", value: 118, unit: "％", note: "に届きました" }, { trans: "cut" }),
    s("chart", 8, 0, { title: "7月から、伸びが変わった", kind: "line", unit: "百万", data: [{ label: "4月", value: 32 }, { label: "5月", value: 35 }, { label: "6月", value: 34 }, { label: "7月", value: 48 }, { label: "8月", value: 61 }, { label: "9月", value: 74, hi: true }], note: "数字は見本です" }),
    s("chart", 8, 3, { title: "どこから\n来たか", kind: "ring", unit: "%", data: [{ label: "紹介", value: 46, hi: true }, { label: "検索", value: 28 }, { label: "広告", value: 17 }, { label: "その他", value: 9 }] }),
    s("ranking", 8, 0, { title: "よく売れた3つ", items: ["定期便", "単品セット", "贈りもの"] }),
    s("list", 8, 2, { title: "下半期にやること", items: ["紹介のしくみを広げる", "返品を半分に減らす", "新しい棚を3つ開く"] }),
    s("logo", 4.4, 1, { name: "ありがとうございました", tag: "質問は、この後の時間に。", hero: "none" }, { trans: "cut" })
  ], { alt: 0, cover: 2 }),
  t("recruit", "人を募集する", "求人・仲間あつめ・参加の呼びかけ", "riso", T, "riso", [
    s("statement", 6, 3, { kicker: "募集中", text: "いっしょに\n*つくる人*、\nいませんか。", hero: "none", v: "0" }),
    s("words", 4, 0, { items: ["木を", "けずる", "組む", "仕上げる"] }, { trans: "cut" }),
    s("list", 9, 0, { title: "こんな人に", items: ["手を動かすのが好き", "はじめてでも大丈夫", "週3日から働ける"] }),
    s("number", 6, 1, { label: "いま、いる人は", value: 14, unit: "人", note: "平均34歳の小さな工房です" }),
    s("info", 8, 2, { title: "見学会", items: ["日時：毎週土曜 10:00から", "場所：工房の2階", "持ち物：なし"], hero: "none" }),
    s("logo", 4.6, 3, { name: "木組み工房", tag: "まずは、見に来てください。", hero: "none" })
  ], { alt: 0 }),
  t("lyrics", "歌詞・詩の動画", "歌詞動画・詩・ことば", "onban", W, "music", [
    s("title", 8, 0, { kicker: "歌詞動画", title: "夜の角", sub: "", hero: "2", v: "0" }),
    s("lyric", 16, 4, { items: ["夜の角を曲がると", "まだ*灯り*がある", "だれかの笑う声", "ここまで届く"], hero: "none" }, { trans: "cut" }),
    s("mood", 4, 0, { text: "" }, { trans: "cut" }),
    s("lyric", 16, 1, { items: ["急がなくていい", "靴ひもを*結び*直して", "もう一度", "歩きだす"], hero: "none" }, { trans: "cut" }),
    s("logo", 8.8, 2, { name: "夜の角", tag: "作詞・作曲　HAKUDO", hero: "2" }, { trans: "cut" })
  ], { alt: 0, cover: 1 }),
  t("stage", "発表会の映像", "基調講演・サービス開始・会社の節目", "keynote", W, "tech", [
    s("statement", 6, 0, { kicker: "", text: "音は、\n*まだ*うるさい。", hero: "none", v: "0" }),
    s("explode", 8, 1, { title: "4つの層で、\n静けさをつくる", items: ["布：息が抜ける", "綿：低い音を吸う", "空気の層：響きを止める", "木の板：全体を支える"] }, { trans: { type: "zoom", dur: 0.7, ease: "inOut", lead: 0.5 } }),
    s("number", 6, 0, { label: "まわりの音を", value: 38, unit: "dB", note: "下げます" }, { trans: "cut" }),
    s("radar", 7, 2, { title: "静かなのに、\n*軽い*。", items: ["静けさ, 92, 48", "軽さ, 80, 52", "薄さ, 72, 60", "丈夫さ, 78, 70", "直しやすさ, 86, 40"], la: "新しい型", lb: "前の型" }),
    s("title3d", 7, 3, { kicker: "2026年 秋", title: "SHIZUKA", mat: "gloss", sub: "置くだけの、静けさ。" }, { trans: { type: "flash", dur: 0.5, lead: 0.2 } }),
    s("logo", 7.6, 0, { name: "SHIZUKA", tag: "きょう、受付開始", hero: "0" })
  ], { cover: 1 }),
  t("kosaku", "こどもの催し", "工作教室・園や学校の行事・絵本", "crayon", T, "riso", [
    s("wavy", 6, 1, { kicker: "なつやすみ", title: "ぺたぺた\n工作教室", sub: "8月3日・4日　図書館の2階", type: "hop" }),
    s("cards", 9, 0, { title: "なにを作る？", items: ["おひさま時計：紙皿でつくる", "ダンボールの家：ペンでもようを描く", "にじの旗：布と糸をつかう"] }),
    s("steps", 7, 2, { title: "あそびかた", items: ["えらぶ", "切る", "はる"] }),
    s("people", 6, 1, { value: 8, all: 10, title: "10人に*8人*が、\nまた来てくれました" }),
    s("info", 6, 2, { title: "あつまれ！", items: ["日時：8月3日・4日 10:00から", "場所：図書館の2階", "持ち物：はさみ"], hero: "0" }),
    s("logo", 4, 1, { name: "ぺたぺた工作教室", tag: "またね！", hero: "1" }, { trans: "cut" })
  ]),
  t("award", "式典・表彰", "表彰式・周年の会・招待状", "deco", W, "cinema", [
    s("title", 7, 0, { kicker: "2026年 年間表彰", title: "一年の、\n*いちばん*。", sub: "300の仕事から、\n3つを選びました。", hero: "0", v: "0" }),
    s("number", 5, 2, { label: "集まった仕事は", value: 312, unit: "件", note: "過去でいちばん多い年でした" }),
    s("ranking", 10, 0, { title: "本年の受賞", items: ["海辺の図書館", "町の灯り計画", "百年の椅子"] }, { trans: { type: "dip", dur: 0.6, color: "#000000", lead: 0.6 } }),
    s("quote", 7, 1, { text: "だれも見ない所を、\nいちばん丁寧に。", name: "大賞　設計担当" }),
    s("logo", 8.2, 0, { name: "年間表彰式", tag: "12月20日　大広間にて", hero: "0" })
  ]),
  t("game", "ゲームの紹介", "ゲーム・アプリ・配信の告知", "pixel", W, "music", [
    s("countdown", 4, 0, { from: 3, end: "START" }),
    s("title", 9, 0, { kicker: "インディーゲーム", title: "ネコと\n星あつめ", sub: "夜の町で、\n落ちた星をひろう。", hero: "0", v: "0" }, { trans: "cut" }),
    s("cards", 10, 1, { title: "できること", items: ["あつめる：星は全部で240こ", "とばす：ロケットで次の町へ", "なかよし：動物が12ひき"] }),
    s("stats", 8, 0, { title: "はじめの1か月", items: ["240 こ：かくれた星", "12 ひき：出会える動物", "6 つ：めぐる町"] }),
    s("chat", 10, 1, { title: "", items: ["星、いくつ見つけた？", "> まだ18こ", "屋根の上、見た？", "> *え、のぼれるの*"] }),
    s("cta", 11.8, 0, { title: "きょうから、\nあそべます。", button: "ためしに遊ぶ", url: "", note: "はじめの町は無料" })
  ], { cover: 1 }),
  t("night", "夜の催し・ライブ", "ライブ・夜の店・配信番組", "neon", T, "music", [
    s("title", 9, 0, { kicker: "今週の金曜", title: "*真夜中*の\n音楽会", sub: "23時から、朝の始発まで。", hero: "0", v: "0" }),
    s("words", 4, 2, { items: ["鳴らす", "踊る", "食べる", "歌う"] }, { trans: "cut" }),
    s("ring", 8, 1, { round: "MIDNIGHT・FRIDAY・", title: "音は、\nとまらない", hero: "0" }),
    s("schedule", 12, 0, { title: "当日の流れ", cols: ["23時", "0時", "1時", "2時", "3時", "4時"], items: ["開場, 0, 1", "一組目, 1, 2.2", "二組目, 2.4, 3.6", "軽食, 1, 5", "最後の曲, 4.4, 6, *"] }),
    s("price", 8, 2, { name: "前売りの1枚", old: 4500, now: 3200, unit: "円", badge: "前売り" }, { trans: "cut" }),
    s("info", 11.8, 0, { title: "真夜中の音楽会", items: ["日時：金曜 23:00から", "場所：高架下の倉庫", "年齢：20歳から"], hero: "0" })
  ]),
  t("tabi", "旅・祭りの案内", "観光・祭り・日本の品", "ukiyo", W, "mincho", [
    s("title", 7, 0, { kicker: "海の道をゆく", title: "一泊二日、\n*港町*の旅", sub: "朝の市から、\n夕日の浜まで。", hero: "0", v: "0" }),
    s("route", 10, 1, { title: "めぐる順番", items: ["朝市：とれたての朝ごはん", "灯台：海を見おろす", "古い町：昼は小さな食堂で", "夕日の浜：旅の終わり"] }),
    s("wavy", 5, 2, { kicker: "夏の終わりに", title: "大漁まつり", sub: "8月30日　港の広場", type: "wave" }),
    s("list", 6, 0, { title: "おみやげ三つ", items: ["干物の詰め合わせ", "藍染めの手ぬぐい", "塩のせんべい"] }),
    s("logo", 5, 1, { name: "港町の旅", tag: "潮のにおいがする方へ。", hero: "0" })
  ]),
  t("comic", "漫画風の告知", "告知・応募・勢いのある宣伝", "manga", T, "sale", [
    s("question", 6, 1, { kicker: "そこのあなた！", text: "その企画、\n*まだ机の中*？" }),
    s("words", 4, 2, { items: ["出せ！", "見せろ！", "決めろ！", "今だ！"] }, { trans: "cut" }),
    s("title", 6, 0, { kicker: "短編まんが大募集", title: "8ページで、\n*勝負*。", sub: "経験も年齢も問いません。", hero: "0", v: "0" }, { trans: "cut" }),
    s("qa", 8, 1, { q: "絵が下手でも\nいいですか？", a: "*話*で選びます。\n線は荒くて大丈夫。" }),
    s("price", 6, 3, { name: "大賞の賞金", old: 100000, now: 300000, unit: "円", badge: "3倍" }, { trans: "cut" }),
    s("cta", 9, 3, { title: "しめきりは、\n月末だ！", button: "応募する", url: "example.com" })
  ], { cover: 2 }),
  t("shikumi", "しくみの解説", "技術・工事・製品の中身", "blueprint", W, "explain", [
    s("title", 7, 0, { kicker: "家のしくみ", title: "冬の朝が、\n*寒くない*家。", sub: "ひみつは、壁の中にあります。", hero: "0", v: "0" }),
    s("explode", 9, 1, { title: "壁の中は、\n4つの層", items: ["外の板：雨をはじく", "空気の道：湿気を逃がす", "断熱材：熱を通さない", "内の板：部屋を包む"] }),
    s("flow", 9, 2, { title: "あたたかさの通り道", items: ["集める：昼の日ざし", "ためる：床の下の石", "めぐらせる：ゆっくり部屋へ", "守る：壁が逃がさない"], hi: "last" }),
    s("gauge", 7, 0, { title: "暖房の電気は、\n*4割*だけ", value: 40, unit: "%", label: "ふつうの家を100として" }),
    s("cta", 13.2, 1, { title: "見に来ませんか。\n冬の朝に。", button: "見学の予約", url: "example.com", note: "数字は見本です" })
  ], { cover: 1 })
];
export function templateSpec(x: Template): ProjectSpec {
  const song = songInfo("song:" + x.song), st = styleOf(x.style);
  return { name: x.name, style: x.style, w: x.w, h: x.h, bpm: song?.bpm ?? st.bpm, scenes: x.scenes, song: song ? "song:" + song.id : undefined, ...(x.alt !== undefined ? { palette: st.alts[x.alt]?.palette } : {}) };
}
export const makeTemplate = (id: string): Project => buildProject(templateSpec(TEMPLATES.find((q) => q.id === id) ?? TEMPLATES[0]!));
