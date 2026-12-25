/**
 * HAKUDO のプロジェクト形式。
 * すべて JSON で表せる値だけを使い、時刻 t の純関数として描けるようにしてある。
 * 位置・大きさは画面のピクセル（左上が原点）、時間は秒。
 */

import type { MorphTo } from "./path";

export type EaseName =
  | "linear" | "hold"
  | "in" | "out" | "inOut"
  | "inCubic" | "outCubic" | "inOutCubic"
  | "inQuint" | "outQuint" | "inOutQuint"
  | "inExpo" | "outExpo" | "inOutExpo"
  | "inBack" | "outBack" | "inOutBack"
  | "outElastic" | "outBounce" | "spring" | "springSoft" | "springHard"
  | "snap";
/** 名前、または 3次ベジェの制御点 [x1,y1,x2,y2] */
export type Ease = EaseName | [number, number, number, number];

/** キーフレーム。t はレイヤーの開始からの秒。e は「このキーから次のキーまで」の動き方 */
export interface Key<T = number> { t: number; v: T; e?: Ease }
export type Num = number | Key[];

export interface GradientFill { type: "linear" | "radial"; angle?: number; stops: [number, string][] }
/** 色。"#rrggbb" か "$bg" "$fg" "$a" "$b" "$c" "$d"（配色の差し替え用の名前。"$a/0.5" で不透明度つき） */
export type Color = string;
export type Fill = Color | GradientFill;

export type Blend =
  | "normal" | "multiply" | "screen" | "overlay" | "add" | "softLight" | "hardLight"
  | "difference" | "darken" | "lighten" | "colorDodge";

/** レイヤー全体の登場・退場 */
export interface Move {
  type: MoveType;
  dur?: number;
  delay?: number;
  ease?: Ease;
  /** 強さ（1 が標準） */
  amt?: number;
}
export type MoveType =
  | "none" | "fade" | "rise" | "drop" | "left" | "right" | "pop" | "scale" | "zoom" | "blur" | "spin"
  | "flipX" | "flipY" | "wipeL" | "wipeR" | "wipeU" | "wipeD" | "iris" | "draw" | "stamp" | "swing" | "stretch"
  | "bounce" | "leap" | "jelly";

export type TextAnimType =
  | "none" | "fade" | "rise" | "drop" | "maskUp" | "maskDown" | "maskSide" | "blur" | "pop" | "type" | "scramble"
  | "tracking" | "flip" | "rotate" | "stamp" | "wave" | "stretch" | "slide" | "split" | "random" | "outline" | "elastic";
export interface TextAnim {
  type: TextAnimType;
  by?: "char" | "word" | "line" | "all";
  /** 1つの単位が動く長さ */
  dur?: number;
  /** 単位ごとのずれ */
  gap?: number;
  order?: "fwd" | "rev" | "center" | "edge" | "random";
  ease?: Ease;
  amt?: number;
  delay?: number;
}

/** 表示中ずっと続く動き */
export interface Loop { type: "none" | "float" | "sway" | "spin" | "pulse" | "beat" | "beatShake" | "beatFlash" | "wiggle" | "hop" | "heart"; amt?: number; speed?: number; phase?: number }

export interface Fx { type: FxType; on?: boolean; [param: string]: Num | string | boolean | undefined }
export type FxType =
  | "blur" | "dirBlur" | "zoomBlur" | "glow" | "shadow" | "rgbShift" | "glitch" | "grain" | "halftone" | "riso"
  | "roughen" | "displace" | "wave" | "pixelate" | "adjust" | "duotone" | "tint" | "vignette" | "scanlines"
  | "posterize" | "lens" | "sweep" | "paper" | "outline" | "mirror" | "echo" | "goo";

export interface Clip { type: "rect" | "ellipse"; x: Num; y: Num; w: Num; h: Num; r?: Num; invert?: boolean }

export interface CastFx { type: "shadow" | "reflect" | "contact"; /** 伸びる長さ（元の高さの倍率）。負で奥へ */ len?: number; /** 横への流れ */ skew?: number; alpha?: number; blur?: number; color?: Color; /** 基準の高さのずれ（px） */ y?: number }
export interface LayerBase {
  id: string;
  name?: string;
  /** 何の絵か（pan・tokei など）。同じ名前の物は、場面のつなぎでひとまとめに扱う */
  tag?: string;
  /** シーンの頭からの秒。end を省くとシーンの終わりまで */
  start?: number;
  end?: number | null;
  hidden?: boolean;
  locked?: boolean;
  x?: Num; y?: Num;
  /** 基準点。0〜1（0.5 が中央） */
  ax?: number; ay?: number;
  scale?: Num; sx?: Num; sy?: Num;
  rot?: Num;
  /** 奥行きのある傾き（度） */
  rx?: Num; ry?: Num;
  skew?: Num;
  opacity?: Num;
  /** カメラへの効き方。0=固定（字幕など） 0.12=遠景 0.35=中景 1=標準 1.6=前景 */
  depth?: number;
  /**
   * 舞台の奥行き（px）。0=ピントの面、正=奥、負=手前。どれか1つでも書くと、その場面は本物の遠近で描かれ、
   * 奥の物から順に重なる。書いていない物は depth から奥行きを決める（depth 0 は画面に貼り付いたまま）
   */
  z?: Num;
  /** 板の置き方。floor=床に寝かせる（下の辺が手前） ceil=天井 left・right=左右の壁 */
  lie?: "floor" | "ceil" | "left" | "right";
  /** true なら x・y・大きさをピント面での実寸とみなす。z で奥へ置くほど、自然に小さく・水平線の近くに見える（床に立つ物向き） */
  world?: boolean;
  /** 影・映り込み。shadow=床に伸びる影 reflect=床に映る contact=足もとの丸い影 */
  cast?: CastFx | CastFx[];
  /** 場面の霞の受けやすさ（1 が標準、0 で受けない） */
  haze?: number;
  /** 奥行きのぼけの受けやすさ（1 が標準、0 ならいつもはっきり） */
  dof?: number;
  blend?: Blend;
  /** 全体の仕上げ（紙・粒・版ずれなど）をかけず、いちばん上に、色も形もそのまま描く。会社のロゴに使う */
  clean?: boolean;
  in?: Move; out?: Move; loop?: Loop;
  fx?: Fx[];
  clip?: Clip;
  /** この id のレイヤーの形で抜く */
  matte?: string; matteInvert?: boolean;
  parent?: string;
  /** 親の動きに何秒遅れてついていくか */
  lag?: number;
  /** 道に沿って動く。d は x,y を原点にした SVG のパス（px）。p は道のり 0〜1。turn は進む向きに回すか（既定は回す） */
  along?: { d: string; p?: Num; turn?: boolean };
  /** コマ打ち。1秒に fps コマだけ絵を変える。jit は1コマごとの置きずれの強さ */
  stop?: { fps: number; jit?: number };
  /** 慣性。横に動いて止まると、基準点を軸に遅れて揺れる */
  drag?: { amt?: number; hz?: number };
  /** キーで付けた動きを、dur 秒ごとにくり返す・往復する */
  cycle?: { type: "loop" | "pingpong"; dur: number };
}

/** 出たあともずっと続く、文字ごとの動き */
export interface TextLoop { type: "wave" | "boil" | "hop"; amt?: number; speed?: number; gap?: number }
/** 文字を線に沿わせる。arc の amt は曲げの強さ（-1〜1）、wave は高さ、off は道のりのずれ（1で1周）、speed は流れる速さ、fill は道いっぱいにくり返す */
export interface TextCurve { type: "arc" | "circle" | "wave" | "path"; amt?: Num; r?: number; n?: number; d?: string; off?: Num; speed?: number; fill?: boolean }

export interface TextLayer extends LayerBase {
  type: "text";
  text: string;
  /** "$head" "$body" "$num" か書体名 */
  font?: string;
  /** 太さ。キーを打つと、太さが連続で変わる書体（内蔵書体・Noto・Inter など）では滑らかに変わる */
  weight?: Num;
  size?: Num;
  color?: Fill;
  align?: "left" | "center" | "right";
  /** 折り返し幅（px）。0 で折り返さない */
  width?: number;
  /** 収める高さ（px）。fit と一緒に使う */
  height?: number;
  /** 幅・高さに入るまで文字を小さくする */
  fit?: boolean;
  lh?: number;
  /** 字間（em） */
  ls?: Num;
  /** 文字の空きを詰める強さ 0〜1（和文のツメ組み） */
  tsume?: number;
  vertical?: boolean;
  italic?: number;
  stroke?: { color: Color; w: Num; only?: boolean };
  shadow?: { color: Color; blur?: number; x?: number; y?: number };
  /** 立体の側面のように色を重ねる */
  extrude?: { color: Color; depth: Num; angle?: number };
  /** 文字の後ろに敷く帯 */
  box?: { color: Color; px?: number; py?: number; r?: number; line?: boolean; grow?: boolean };
  /** *強調* で囲んだ所の見た目 */
  em?: { color?: Color; scale?: number; weight?: number; marker?: Color; font?: string };
  /** 数字が増えていく表示。text の中の {n} に入る */
  count?: { from: number; to: number; dur?: number; delay?: number; dec?: number; sep?: boolean; ease?: Ease };
  tin?: TextAnim; tout?: TextAnim;
  tloop?: TextLoop; curve?: TextCurve;
}

export type ShapeKind =
  | "rect" | "ellipse" | "polygon" | "star" | "burst" | "line" | "arrow" | "ring" | "arc" | "path" | "check" | "cross"
  | "heart" | "bubble" | "blob" | "wave" | "triangle" | "plus" | "pin" | "bolt" | "cloud" | "scribble" | "underline" | "circleMark" | "leaf" | "drop" | "moon" | "hill" | "quarter";
export interface ShapeLayer extends LayerBase {
  type: "shape";
  shape: ShapeKind;
  w?: Num; h?: Num;
  r?: Num;
  n?: number;
  inner?: number;
  /** SVG のパス。vb は viewBox の [幅,高さ] */
  d?: string; vb?: [number, number];
  fill?: Fill | null;
  stroke?: { color: Fill; w: Num; cap?: "round" | "butt" | "square"; dash?: number[]; dashSpeed?: number } | null;
  /** 線を描く範囲 0〜1 */
  trim?: { from?: Num; to?: Num; off?: Num };
  arc?: { from: Num; to: Num };
  repeat?: { n: number; dx?: Num; dy?: Num; rot?: Num; scale?: Num; fade?: Num; gap?: number; cols?: number; radial?: number };
  seed?: number;
  wobble?: number;
  /** 形を次々に変える。p を書くと、キーで進み具合（0,1,2…）を決められる */
  morph?: { to: MorphTo[]; at?: number; hold?: number; dur?: number; ease?: Ease; loop?: boolean; colors?: Color[]; p?: Num };
  shadow?: { color: Color; blur?: number; x?: number; y?: number };
}

export interface ImageLayer extends LayerBase {
  type: "image";
  /** 素材の id。無い時は見本の絵を描く */
  src?: string;
  w?: Num; h?: Num;
  r?: number;
  fit?: "cover" | "contain";
  /** 切り抜きの中心 0〜1 */
  fx0?: number; fy0?: number;
  /** ゆっくり寄る・引く。[始め倍率, 終わり倍率] */
  kb?: [number, number]; kbx?: [number, number]; kby?: [number, number];
  frame?: "none" | "browser" | "phone" | "tablet" | "polaroid" | "card" | "film";
  frameColor?: Color;
  /** 見本の絵の種類 */
  sample?: "photo" | "dash" | "chat" | "shop" | "map" | "feed" | "site";
  shadow?: { color: Color; blur?: number; x?: number; y?: number };
  /** 動画素材の始点・速さ・繰り返し */
  from?: number; speed?: Num; loopVideo?: boolean;
  relief?: Relief;
}
/** 写真1枚を、奥行きの絵（map）を使って生きて見せる */
export interface Relief {
  /** 奥行きの絵の素材 id。赤＝手前ほど白い、緑＝動く所、青＝つや */
  map: string;
  /** 視点の動き（px）。d0 の奥行きは動かず、手前と奥が逆へずれる */
  x?: Num; y?: Num; d0?: Num;
  /** 写真そのままの明るさ（1）。下げると、lights の当たる所だけが見える */
  amb?: Num;
  /** 灯り。x,y は絵の左上を0・右下を1とした位置（外も可）、z は手前への高さ（絵の幅を1）、size は届く広さ */
  lights?: { x: Num; y: Num; z?: Num; amt: Num; color?: Color; gloss?: Num; size?: Num }[];
  /** 表面の細かいでこぼこ */
  bump?: number;
  /** 緑の所だけを動かす。flow＝流れる（湯・黄身）、sway＝ゆれる（麺・布）、ripple＝ゆらめく（汁の面） */
  stir?: { type: "flow" | "sway" | "ripple"; amt: Num; speed?: number; angle?: Num; size?: number };
  /** ピント。blur はぼけの強さ（px）、focus は合わせる奥行き 0〜1 */
  blur?: Num; focus?: Num;
}

export type GenKind =
  | "linear" | "radial" | "mesh" | "silk" | "rays" | "stripes" | "dots" | "grid" | "floor" | "waves" | "topo" | "metaball"
  | "caustic" | "bokeh" | "rings" | "checker" | "paper" | "leak" | "smoke" | "speed" | "scales" | "terrazzo" | "sky" | "print" | "tunnel" | "ribbons" | "steam";
export interface GenLayer extends LayerBase {
  type: "gen";
  gen: GenKind;
  w?: Num; h?: Num; r?: Num;
  colors?: Color[];
  speed?: number; scale0?: number; p1?: Num; p2?: Num; p3?: Num; seed?: number; angle?: Num;
}

export interface ParticleLayer extends LayerBase {
  type: "particles";
  kind: "confetti" | "dust" | "snow" | "sparks" | "burst" | "petals" | "bubbles" | "stars" | "shards" | "rain" | "embers";
  colors?: Color[]; n?: number; size?: number; speed?: number; w?: number; h?: number; seed?: number;
}

/** 粒の行き先。文字・形・写真（src）のどれか。ink=true の写真は、明るさを粒の大きさで表す */
export interface SwarmTo { text?: string; font?: string; weight?: number; shape?: ShapeKind; n?: number; inner?: number; src?: string; ink?: boolean; color?: Color }
/** 粒の群れ。散らばった粒が集まって形になり、順に組み替わる */
export interface SwarmLayer extends LayerBase {
  type: "swarm"; to: SwarmTo[];
  w?: number; h?: number; n?: number; colors?: Color[]; seed?: number;
  /** 集まり始める時刻・集まるまでの長さ・形を保つ長さ（秒） */
  at?: number; dur?: number; hold?: number;
  dot?: "round" | "square" | "line";
  /** 終わりに散る */ scatter?: boolean; /** 拍でふくらむ強さ */ beat?: number; /** 形になった後に光がひとなでする（既定はする） */ sweep?: boolean;
}

export interface ChartRow { label: string; value: number; hi?: boolean; v2?: number; parts?: number[]; x?: number; y?: number; from?: number; to?: number }
export interface ChartLayer extends LayerBase {
  type: "chart";
  kind: "bar" | "hbar" | "line" | "area" | "ring" | "progress" | "dots" | "radar" | "gauge" | "stack" | "picto" | "scatter" | "bubble" | "combo" | "heat" | "funnel" | "gantt" | "treemap";
  /** v2 は比べる値（レーダー・複合）、parts は内訳（帯・ヒートマップ）、x,y は位置（散布・バブル）、from,to は期間（ガント） */
  data: ChartRow[];
  /** 内訳や比べる値の名前 */
  series?: string[];
  w?: number; h?: number;
  color?: Color; hi?: Color; ink?: Color; font?: string; fsize?: number;
  unit?: string; max?: number; dec?: number; dur?: number; gap?: number; r?: number; labels?: boolean; values?: boolean; ease?: Ease; thick?: number;
}

export interface VizLayer extends LayerBase {
  type: "viz";
  kind: "bars" | "mirror" | "wave" | "circle" | "dots" | "blocks";
  w?: number; h?: number; n?: number; color?: Fill; thick?: number; r?: number; gain?: number;
}

export interface SolidLayer extends LayerBase {
  type: "solid";
  kind: "text" | "sphere" | "torus" | "box" | "knot" | "coin" | "blob" | "ribbon" | "gem" | "cylinder" | "cone" | "capsule" | "stack" | "svg" | "spring" | "grid" | "pill" | "cluster";
  text?: string; font?: string; weight?: number; d?: string; vb?: [number, number];
  mat?: "matte" | "gloss" | "chrome" | "gold" | "glass" | "satin" | "toon" | "clay" | "holo";
  colors?: Color[];
  w?: number; h?: number; size?: Num; thick?: number; bevel?: number; n?: number; seed?: number;
  tx?: Num; ty?: Num; tz?: Num;
  turn?: { x?: number; y?: number; z?: number };
  light?: "studio" | "soft" | "rim" | "top" | "sunset"; shadow3?: boolean; fov?: number;
}

export interface AdjustLayer extends LayerBase { type: "adjust" }

export type Layer =
  | TextLayer | ShapeLayer | ImageLayer | GenLayer | ParticleLayer | SwarmLayer | ChartLayer | VizLayer | SolidLayer | AdjustLayer;
export type LayerType = Layer["type"];

export type TransType =
  | "cut" | "fade" | "dip" | "push" | "slide" | "wipe" | "softWipe" | "iris" | "zoom" | "whip" | "glitch" | "noise" | "blinds"
  | "bands" | "flash" | "leak" | "spin" | "mosaic" | "warp" | "clock" | "diagonal" | "tiles" | "ink" | "print" | "stretch"
  | "cube" | "flip" | "page" | "shatter" | "liquid" | "hole" | "split";
export interface Transition {
  type: TransType;
  /** 丸く開く時の形 */
  shape?: "circle" | "star" | "heart" | "diamond" | "hex";
  dur?: number;
  dir?: "l" | "r" | "u" | "d";
  ease?: Ease;
  color?: Color;
  colors?: Color[];
  /** 切れ目の前にどれだけ食い込むか 0〜1（0=切れ目から始まる、1=切れ目で終わる） */
  lead?: number;
}

/** move=同じ物が残って動く morph=丸・線・図形が、別の形に変わる fill=物が画面いっぱいに広がり、次の場面の地になる */
export type LinkKind = "move" | "morph" | "fill";
/** 場面のつなぎ。前の場面の物（from）が消えずに残り、この場面の物（to）になる。名前の付け方は engine/link.ts の members */
export interface Link {
  from: string;
  /** この場面の物。"bg" は場面の地 */
  to: string;
  kind?: LinkKind;
  dur?: number;
  /** 切れ目の前にどれだけ食い込むか 0〜1 */
  lead?: number;
  ease?: Ease;
  /** 通り道のふくらみ（0 でまっすぐ） */
  arc?: number;
  /** 途中で回る回数 */
  spin?: number;
}

export interface Camera {
  x?: Num; y?: Num; zoom?: Num; rot?: Num;
  /** 手持ちの揺れ */
  hand?: number;
  /** 拍で寄る強さ */
  beat?: number;
  /** ピントを合わせる奥行き（depth の値）と、外れた物のぼけの強さ */
  focus?: Num; dof?: Num;
  /** 主役（depth 1）の大きさを変えずに、奥を大きく手前を小さくする */
  dolly?: Num;
  shake?: { at: number; amt: number; dur?: number }[];
  /** 舞台のカメラ。z=前へ進む距離（px）、yaw=右へ回り込む角度、pitch=上から見下ろす角度（負で見上げ）、lens=レンズ（mm。24 広角〜85 望遠、標準40） */
  z?: Num; yaw?: Num; pitch?: Num; lens?: Num;
  /** 水平線（目の高さ）の画面での位置 0〜1（標準 0.5）。小さいほど見下ろし、大きいほど見上げの構図。縦の線は傾かない */
  horizon?: Num;
}
/** 空気の霞。奥の物ほど color に近づく。from・to はピント面を1とした遠さ */
export interface Air { color?: Color; amt?: Num; from?: number; to?: number }

/** 型を組んだ時の条件。あとで組み直す時、手で直した所だけを見分けて残すために使う */
export interface BuiltAt { w: number; h: number; dur: number; bpm: number; style: string; i: number; /** 奥行きのカメラ付きで組んだか */ deep?: boolean }

export interface Accent { t?: number; gap?: number; /** 無音の前に、音がだんだん消える秒数。絵が暗くなる長さに合わせる */ fade?: number; duck?: number; low?: string; /** 重ねる短い高い音。"" なら重ねない。省くと鉄片 */ high?: string; vol?: number; /** 低い音・高い音を重ねる理由 */ why?: string }
export interface Scene {
  /** 見せ場の音の重ね方。t 秒の所で、直前の gap 秒を静かにし、重い音に短い高い音を重ね、曲を一瞬下げる */
  accent?: Accent;
  id: string;
  name?: string;
  dur: number;
  /** 場面ぜんぶをコマ打ちにする（1秒のコマ数） */
  step?: number;
  bg?: Fill;
  layers: Layer[];
  trans?: Transition;
  /** 前の場面から残る物 */
  link?: Link[];
  cam?: Camera;
  air?: Air;
  fx?: Fx[];
  note?: string;
  /** 見せ場の主役。of=絵の名前（tag）、what=見る人が待っていた物を言葉で */
  star?: { of: string; what?: string };
  /** この動画のために作ってもらう音（t は場面の頭から）。made は、届いて入っている音の素材の id */
  need?: { t: number; of: string; what: string; dur?: number; made?: string; /** 作り方を考え直してもらう、難しい音 */ hard?: boolean; /** はっきり鳴り続けてほしい秒数 */ hold?: number; /** 聞いて決める、合格の条件 */ pass?: string; /** 入っている音の、だめな点。頼み直す */ fault?: string; /** 音の見立て */ real?: string; /** 本人が聞いて、よいと決めた */ heard?: boolean }[];
  /** 考えた上で、鳴らさないと決めた物。with は、同じ時に鳴る物の音が、その言葉の音を兼ねる時の、その物の名前 */ mute?: { of: string; why?: string; with?: string }[];
  /** この動画のために作ってもらう画像（kit/picture.ts）。空の並びは「この場面では頼まない」。to=置く所 swap=前の姿から入れ替わる ref=見本に添える素材 was=替えた元の素材 temp=届くまで出しておく絵の tag made=届いて入っている素材の id */
  pics?: { t: number; of: string; what: string; as?: "thing" | "back" | "photo"; to?: string; swap?: boolean; ref?: string; was?: string; thing?: string; view?: string; temp?: string; clear?: boolean; hard?: boolean; pass?: string; made?: string; fault?: string }[];
  /** わざと止めて見せる場面の、理由 */
  still?: string;
  /** 会社のロゴを、この場面のすみに出すか。書かなければ会社の設定どおり */
  logo?: boolean;
  /** 読み上げる文。1行が1つの声になる。「名前：セリフ」と書くと、その名前の声で読む */
  say?: string;
  /** 作った型（差し替えに使う） */
  recipe?: { id: string; slots: Record<string, unknown>; at?: BuiltAt };
}

export interface Palette { bg: string; fg: string; a: string; b: string; c: string; d: string }
export interface FontSet { head: string; body: string; num: string; headWeight?: number; bodyWeight?: number }
/** 会社のロゴ。inks は使われている色と割合（多い順）、back は背景が透けていない時のふちの色 */
export interface LogoArt { src: string; w: number; h: number; inks?: [string, number][]; back?: string }
export type LogoShow = "end" | "ends" | "all" | "none";
export type Corner = "tr" | "tl" | "br" | "bl";
export interface BrandLogo extends LogoArt { /** 暗い地で使う版 */ light?: LogoArt; /** end=最後の画面 ends=最初と最後 all=全部の場面のすみと最後 none=出さない */ show: LogoShow; at: Corner; /** すみのロゴの大きさ（1 が標準） */ size: number; /** ロゴの中に社名が入っている */ word: boolean }
/** 会社の設定。一度決めたら、どの作風・どの場面にも効く（kit/brand.ts） */
export interface Brand { id: string; name: string; colors: { /** 会社の色 */ main: string; sub?: string; accent?: string; /** 明るい地 */ paper?: string; /** 字と、暗い地 */ ink?: string }; fonts: { head?: string; body?: string; num?: string }; logo?: BrandLogo; /** 設定を外した時に戻す、もとの配色と書体 */ was?: { style?: string; palette: Palette; fonts: FontSet } }

/** sc（シーンの id）があれば t はそのシーンの頭からの秒。無ければ動画の頭からの秒。音の「合わせどころ」が t に来る */
export interface SfxCue { id: string; t: number; sc?: string; sound: string; vol?: number; pan?: number; rate?: number; /** 画面の何の音か。レイヤーの id・絵の tag・画面の言葉 */ of?: string; /** 音の見立て（audio/sfx-fit.ts）。「物／材質／動き／大きさ／近さ／秒」 */ real?: string; /** コードで作った音を使う理由。画面の何の勢いか */ why?: string }
/** sc は一緒に動く場面の id（t は動画の頭からの秒のまま）。key は吹き込んだ時の声と文。文が変わったかを調べるのに使う */
export interface Voice { id: string; src: string; t: number; vol?: number; from?: number; dur?: number; text?: string; sc?: string; key?: string }
/** vo は元になった声の id */
export interface Caption { id: string; t: number; end: number; text: string; sc?: string; vo?: string }
/** 吹き込みの声。id は AivisSpeech の声の番号、name は台本で呼ぶ名前（先頭は語り手） */
export interface Cast { name: string; id: number; label: string; speed: number; inton: number; tempo: number; pitch: number }
export interface Narr { cast: Cast[]; fit: "grow" | "fit" | "keep"; cap: boolean }

/** 監督が動画に合わせて書いた曲の指示。書いた所だけが、曲調の標準と入れ替わる */
export interface Music { mood?: string; caption?: string; lyrics?: string; key?: string; bpm?: number }
export interface AudioSpec {
  bgm?: { src: string; name?: string; vol?: number; offset?: number; fadeIn?: number; fadeOut?: number;
    /** 動画の長さに合わせて、似た小節をつないで伸ばす・縮める */
    fit?: boolean;
    /** 曲を終わらせる時刻（動画の時間）。おちの場面だけ音を消したい時など。無ければ動画の終わりまで */
    end?: number };
  bpm: number;
  /** 最初の拍の時刻（動画の時間） */
  beat0?: number;
  /** 曲から検出した拍（曲の時間） */
  beats?: number[];
  sfx: SfxCue[];
  voice: Voice[];
  sfxVol?: number; voiceVol?: number; duck?: number; lufs?: number;
  /** 曲を下げる所（動画の時間）。音を混ぜる時に、場面の accent から作る。gap=true は効果音の余韻も止める */
  dips?: { t: number; dur: number; to: number; gap?: boolean; /** 無音の前に消えていく秒数 */ fade?: number; /** ゆるく下げる */ soft?: boolean }[];
  /** 吹き込みの設定 */
  narr?: Narr;
  /** ACE-Step に渡す、この動画専用の曲の指示 */
  music?: Music;
}

export interface CaptionStyle { on?: boolean; preset?: string; size?: number; y?: number; font?: string; color?: Color; em?: Color; box?: Color; stroke?: Color }

export interface AssetMeta { id: string; name: string; kind: "image" | "video" | "audio" | "font" | "svg"; mime: string; w?: number; h?: number; dur?: number; family?: string; /** 効果音の、当たる瞬間（秒） */ sync?: number; /** 何の絵か（画像を頼む時の説明に使う） */ what?: string; /** 引き伸ばしてある絵の、元の細かさの横（px） */ real?: number; /** ファイルの中身（data: の文字）。開く時に取り出して外す */ data?: string }

/** 絵の作り方：image=画像を主役にする code=コードで描く mix=混ぜる。of=目で見せたい主役 why=そう作ると良くなる理由 */
export interface DrawPlan { by: "image" | "code" | "mix"; of?: string; why?: string }
export interface Project {
  hakudo: 1;
  id: string;
  name: string;
  w: number; h: number; fps: number;
  seed: number;
  style?: string;
  palette: Palette;
  fonts: FontSet;
  /** 作ってもらう画像の、そろえる見た目（光・色・質感） */
  look?: string;
  /** 絵の作り方（kit/way.ts） */
  draw?: DrawPlan;
  /** 会社の設定 */
  brand?: Brand;
  scenes: Scene[];
  overlays: Layer[];
  /** 全体の仕上げ */
  finish: Fx[];
  audio: AudioSpec;
  captions: Caption[];
  capStyle: CaptionStyle;
  assets: AssetMeta[];
}

/** 描く時に外から渡す物 */
export interface Env {
  image(id: string, layer?: string): CanvasImageSource | null;
  imageSize(id: string): { w: number; h: number } | null;
  /** 拍の情報（動画の時間） */
  beat(t: number): { since: number; index: number; len: number };
  level(t: number): number;
  spectrum(t: number, n: number): Float32Array;
  wave(t: number, n: number): Float32Array;
}
