import type { Blend, EaseName, GenKind, Layer, LayerType, MoveType, ShapeKind, SolidLayer, TextAnimType, TransType } from "../engine/types";
import { SONGS } from "../audio/library";
import { ART } from "../engine/art";
import { ACTS } from "../engine/cast-list";

export const L_TYPE: Record<LayerType, string> = { text: "文字", shape: "図形", image: "写真・動画", gen: "背景", particles: "粒", swarm: "粒の群れ", chart: "グラフ", viz: "音の波形", solid: "立体", actor: "人物", art: "景色", adjust: "調整" };
export const L_SHAPE: Record<ShapeKind, string> = { rect: "四角", ellipse: "円", polygon: "多角形", star: "星", burst: "ギザギザ", line: "線", arrow: "矢印", ring: "輪", arc: "弧", path: "パス", check: "チェック", cross: "バツ", heart: "ハート", bubble: "吹き出し", blob: "ゆらぐ形", wave: "波線", triangle: "三角", plus: "プラス", pin: "地図のピン", bolt: "いなずま", cloud: "雲", scribble: "なぐり書き", underline: "手書きの下線", circleMark: "手書きの丸", leaf: "葉", drop: "しずく", moon: "月", hill: "丘", quarter: "四分円" };
export const L_GEN: Record<GenKind, string> = { linear: "直線のぼかし", radial: "丸いぼかし", mesh: "混ざり合う色", silk: "絹", rays: "放射", stripes: "しま", dots: "水玉", grid: "方眼", floor: "奥行きの床", waves: "波の重なり", topo: "等高線", metaball: "くっつく玉", caustic: "水面の光", bokeh: "光の玉ぼけ", rings: "輪の広がり", checker: "市松", paper: "紙", leak: "光漏れ", smoke: "煙", speed: "集中線", scales: "青海波", terrazzo: "石のかけら", sky: "空", print: "印刷の網", tunnel: "トンネル", ribbons: "帯" };
export const L_ANIM: Record<TextAnimType, string> = { none: "なし", fade: "ふわっと", rise: "下から", drop: "上から", maskUp: "せり上がる", maskDown: "降りてくる", maskSide: "横から出る", blur: "ぼけから", pop: "はずむ", type: "タイプ", scramble: "文字化けから", tracking: "字間が縮む", flip: "めくれる", rotate: "回って", stamp: "判を押す", wave: "波うつ", stretch: "のびる", slide: "すべり込む", split: "割れて出る", random: "ばらばらに", outline: "線から塗り", elastic: "ゴムのように" };
export const L_MOVE: Record<MoveType, string> = { none: "なし", fade: "ふわっと", rise: "下から", drop: "上から", left: "左から", right: "右から", pop: "はずむ", scale: "大きくなる", zoom: "寄ってくる", blur: "ぼけから", spin: "回って", flipX: "縦にめくる", flipY: "横にめくる", wipeL: "左からぬぐう", wipeR: "右からぬぐう", wipeU: "上へぬぐう", wipeD: "下へぬぐう", iris: "丸く開く", draw: "線を描く", stamp: "判を押す", swing: "揺れて止まる", stretch: "のびる", bounce: "落ちて弾む", leap: "溜めて飛び込む", jelly: "ぷるんと出る" };
export const L_TLOOP = { wave: "波うつ", boil: "手描きのゆれ", hop: "順に跳ねる" } as const;
export const L_CURVE = { arc: "弓なり", circle: "円に沿う", wave: "波に沿う", path: "道に沿う" } as const;
export const L_OPEN = { circle: "丸", star: "星", heart: "ハート", diamond: "ひし形", hex: "六角" } as const;
export const L_LOOP = { none: "なし", float: "ただよう", sway: "ゆれる", spin: "回り続ける", pulse: "ふくらむ", beat: "拍ではずむ", beatShake: "拍でふるえる", beatFlash: "拍で光る", wiggle: "小刻み", hop: "弾み続ける", heart: "鼓動" } as const;
export const L_TRANS: Record<TransType, string> = { cut: "切り替え", fade: "重ねる", dip: "色をはさむ", push: "押し出す", slide: "めくる", wipe: "ぬぐう", softWipe: "にじんでぬぐう", iris: "丸く開く", zoom: "寄って次へ", whip: "振り抜く", glitch: "乱れる", noise: "溶ける", blinds: "ブラインド", bands: "色の帯", flash: "光る", leak: "光漏れ", spin: "回る", mosaic: "モザイク", warp: "ゆがむ", clock: "時計回り", diagonal: "ななめ", tiles: "タイル", ink: "インク", print: "網点", stretch: "のびる", cube: "立方体", flip: "札を裏返す", page: "紙をめくる", shatter: "ガラスが割れる", liquid: "液体が流れ込む", hole: "穴を抜ける", split: "扉が開く" };
export const L_BLEND: Record<Blend, string> = { normal: "通常", multiply: "乗算（暗く重なる）", screen: "スクリーン（明るく重なる）", overlay: "オーバーレイ", add: "加算（光）", softLight: "ソフトライト", hardLight: "ハードライト", difference: "差（反転）", darken: "暗い方", lighten: "明るい方", colorDodge: "覆い焼き" };
export const L_SOLID: Record<SolidLayer["kind"], string> = { text: "文字", sphere: "球", torus: "輪", box: "箱", knot: "結び目", coin: "コイン", blob: "ゆらぐ玉", ribbon: "リボン", gem: "宝石", cylinder: "円柱", cone: "円すい", capsule: "カプセル", stack: "重ね板", svg: "図形を立体に", spring: "ばね", grid: "玉の並び", pill: "角丸の板", cluster: "集まり" };
export const L_WHO = { man: "男性", woman: "女性", suit: "会社員（男）", office: "会社員（女）", girl: "女の子", boy: "男の子", worker: "作業着の人", elder: "お年寄り" } as const;
export const L_PROP = { none: "なし", phone: "スマホ", umbrella: "傘", bag: "かばん", mic: "マイク", cup: "カップ", lantern: "灯り", book: "本", flower: "花", sign: "札" } as const;
export const L_LOOK = { flat: "色分け", shade: "影絵（逆光）", line: "線画", clay: "粘土" } as const;
export const L_MAT = { satin: "つや消し", matte: "マット", clay: "粘土", gloss: "つやつや", chrome: "鏡の金属", gold: "金", glass: "ガラス", holo: "虹色", toon: "まんが塗り" } as const;
export const L_LIGHT = { studio: "スタジオ", soft: "やわらかい", rim: "ふちの光", top: "真上", sunset: "夕日" } as const;
export const L_FRAME = { none: "なし", browser: "ブラウザ", phone: "スマホ", tablet: "タブレット", polaroid: "写真の紙", card: "カード", film: "フィルム" } as const;
export const L_SAMPLE = { photo: "写真", dash: "管理画面", chat: "会話", shop: "お店", map: "地図", feed: "投稿", site: "サイト" } as const;
export const L_PART = { confetti: "紙吹雪", dust: "ほこり", snow: "雪", sparks: "火花", burst: "はじける", petals: "花びら", bubbles: "あわ", stars: "星", shards: "かけら", rain: "雨" } as const;
export const L_CHART = { bar: "棒", hbar: "横棒", line: "折れ線", area: "面", ring: "輪", progress: "達成バー", dots: "100個の点", radar: "レーダー", gauge: "メーター", stack: "帯（内訳）", picto: "人の数", scatter: "散布図", bubble: "バブル", combo: "棒と折れ線", heat: "ヒートマップ", funnel: "ファネル", gantt: "予定表", treemap: "面積の図" } as const;
export const L_VIZ = { bars: "棒", mirror: "上下の棒", wave: "波線", circle: "円", dots: "点", blocks: "ブロック" } as const;
export const L_EASE: Record<EaseName, string> = { linear: "一定", hold: "止めて切り替え", in: "ゆっくり始まる", out: "ゆっくり止まる", inOut: "両端ゆっくり", inCubic: "始まり強め", outCubic: "止まり強め", inOutCubic: "両端強め", inQuint: "始まり より強く", outQuint: "止まり より強く", inOutQuint: "両端 より強く", inExpo: "急に加速", outExpo: "急に止まる", inOutExpo: "一気に", inBack: "引いてから", outBack: "行きすぎて戻る", inOutBack: "引いて行きすぎる", outElastic: "ゴム", outBounce: "弾む", spring: "ばね", springSoft: "やわらかいばね", springHard: "かたいばね", snap: "カチッと" };

/** タイムラインや一覧に出す名前 */
export function nameOf(l: Layer): string {
  if (l.name) return l.name;
  switch (l.type) {
    case "text": return l.text.replace(/\*/g, "").replace(/\s+/g, " ").slice(0, 24) || "（空の文字）";
    case "shape": return L_SHAPE[l.shape]; case "gen": return "背景・" + L_GEN[l.gen]; case "solid": return l.kind === "text" ? `立体「${(l.text ?? "").slice(0, 10)}」` : "立体・" + L_SOLID[l.kind];
    case "swarm": return "群れ・" + (l.to.map((q) => q.text?.replace(/\n/g, "") ?? (q.src ? "写真" : "形")).join("→") || "形"); case "particles": return L_PART[l.kind]; case "chart": return "グラフ・" + L_CHART[l.kind]; case "viz": return "波形・" + L_VIZ[l.kind];
    case "image": return l.src ? "素材" : "見本の絵"; case "adjust": return "調整"; case "art": return ART[l.kind]?.name ?? "景色";
    case "actor": return `${l.crowd ? "人だかり" : L_WHO[(l.who ?? "woman") as keyof typeof L_WHO] ?? "人物"}・${ACTS[l.act ?? "stand"] ?? ""}`;
  }
}
export const songName = (src: string | undefined, name?: string): string => name ?? SONGS.find((s) => "song:" + s.id === src)?.name ?? "曲";
/** 分:秒.コマ */
export function tc(t: number, fps: number): string { const f = Math.round(t * fps), s = Math.floor(f / fps), r = Math.round(f - s * fps); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${String(r).padStart(2, "0")}`; }
export const mmss = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export const SIZES: { label: string; w: number; h: number; use: string }[] = [
  { label: "横 16:9", w: 1920, h: 1080, use: "YouTube・プレゼン・テレビ" }, { label: "縦 9:16", w: 1080, h: 1920, use: "ショート動画・ストーリーズ" }, { label: "正方形 1:1", w: 1080, h: 1080, use: "投稿・広告" },
  { label: "縦長 4:5", w: 1080, h: 1350, use: "投稿の一覧で大きく見える" }, { label: "横長 21:9", w: 2520, h: 1080, use: "映画・大型の画面" }, { label: "4:3", w: 1440, h: 1080, use: "古いテレビ・投影" }
];
export const sizeLabel = (w: number, h: number): string => SIZES.find((s) => Math.abs(s.w / s.h - w / h) < 0.01)?.label ?? `${w}×${h}`;
