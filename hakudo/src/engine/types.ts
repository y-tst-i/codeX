/**
 * HAKUDO のプロジェクト形式。
 * すべて JSON で表せる値だけを使い、時刻 t の純関数として描けるようにしてある。
 * 位置・大きさは画面のピクセル（左上が原点）、時間は秒。
 */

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
  | "flipX" | "flipY" | "wipeL" | "wipeR" | "wipeU" | "wipeD" | "iris" | "draw" | "stamp" | "swing" | "stretch";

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
export interface Loop { type: "none" | "float" | "sway" | "spin" | "pulse" | "beat" | "beatShake" | "beatFlash" | "wiggle"; amt?: number; speed?: number; phase?: number }

export interface Fx { type: FxType; on?: boolean; [param: string]: Num | string | boolean | undefined }
export type FxType =
  | "blur" | "dirBlur" | "zoomBlur" | "glow" | "shadow" | "rgbShift" | "glitch" | "grain" | "halftone" | "riso"
  | "roughen" | "displace" | "wave" | "pixelate" | "adjust" | "duotone" | "tint" | "vignette" | "scanlines"
  | "posterize" | "lens" | "sweep" | "paper" | "outline" | "mirror" | "echo";

export interface Clip { type: "rect" | "ellipse"; x: Num; y: Num; w: Num; h: Num; r?: Num; invert?: boolean }

export interface LayerBase {
  id: string;
  name?: string;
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
  blend?: Blend;
  in?: Move; out?: Move; loop?: Loop;
  fx?: Fx[];
  clip?: Clip;
  /** この id のレイヤーの形で抜く */
  matte?: string; matteInvert?: boolean;
  parent?: string;
}

export interface TextLayer extends LayerBase {
  type: "text";
  text: string;
  /** "$head" "$body" "$num" か書体名 */
  font?: string;
  weight?: number;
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
  from?: number; speed?: number; loopVideo?: boolean;
}

export type GenKind =
  | "linear" | "radial" | "mesh" | "silk" | "rays" | "stripes" | "dots" | "grid" | "floor" | "waves" | "topo" | "metaball"
  | "caustic" | "bokeh" | "rings" | "checker" | "paper" | "leak" | "smoke" | "speed" | "scales" | "terrazzo" | "sky" | "print" | "tunnel" | "ribbons";
export interface GenLayer extends LayerBase {
  type: "gen";
  gen: GenKind;
  w?: Num; h?: Num; r?: Num;
  colors?: Color[];
  speed?: number; scale0?: number; p1?: Num; p2?: Num; p3?: Num; seed?: number; angle?: Num;
}

export interface ParticleLayer extends LayerBase {
  type: "particles";
  kind: "confetti" | "dust" | "snow" | "sparks" | "burst" | "petals" | "bubbles" | "stars" | "shards" | "rain";
  colors?: Color[]; n?: number; size?: number; speed?: number; w?: number; h?: number; seed?: number;
}

export interface ChartLayer extends LayerBase {
  type: "chart";
  kind: "bar" | "hbar" | "line" | "area" | "ring" | "progress" | "dots";
  data: { label: string; value: number; hi?: boolean }[];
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
  | TextLayer | ShapeLayer | ImageLayer | GenLayer | ParticleLayer | ChartLayer | VizLayer | SolidLayer | AdjustLayer;
export type LayerType = Layer["type"];

export type TransType =
  | "cut" | "fade" | "dip" | "push" | "slide" | "wipe" | "softWipe" | "iris" | "zoom" | "whip" | "glitch" | "noise" | "blinds"
  | "bands" | "flash" | "leak" | "spin" | "mosaic" | "warp" | "clock" | "diagonal" | "tiles" | "ink" | "print" | "stretch";
export interface Transition {
  type: TransType;
  dur?: number;
  dir?: "l" | "r" | "u" | "d";
  ease?: Ease;
  color?: Color;
  colors?: Color[];
  /** 切れ目の前にどれだけ食い込むか 0〜1（0=切れ目から始まる、1=切れ目で終わる） */
  lead?: number;
}

export interface Camera {
  x?: Num; y?: Num; zoom?: Num; rot?: Num;
  /** 手持ちの揺れ */
  hand?: number;
  /** 拍で寄る強さ */
  beat?: number;
  shake?: { at: number; amt: number; dur?: number }[];
}

/** 型を組んだ時の条件。あとで組み直す時、手で直した所だけを見分けて残すために使う */
export interface BuiltAt { w: number; h: number; dur: number; bpm: number; style: string; i: number }

export interface Scene {
  id: string;
  name?: string;
  dur: number;
  bg?: Fill;
  layers: Layer[];
  trans?: Transition;
  cam?: Camera;
  fx?: Fx[];
  note?: string;
  /** 作った型（差し替えに使う） */
  recipe?: { id: string; slots: Record<string, unknown>; at?: BuiltAt };
}

export interface Palette { bg: string; fg: string; a: string; b: string; c: string; d: string }
export interface FontSet { head: string; body: string; num: string; headWeight?: number; bodyWeight?: number }

/** sc（シーンの id）があれば t はそのシーンの頭からの秒。無ければ動画の頭からの秒。音の「合わせどころ」が t に来る */
export interface SfxCue { id: string; t: number; sc?: string; sound: string; vol?: number; pan?: number; rate?: number }
export interface Voice { id: string; src: string; t: number; vol?: number; from?: number; dur?: number; text?: string }
export interface Caption { id: string; t: number; end: number; text: string }

export interface AudioSpec {
  bgm?: { src: string; name?: string; vol?: number; offset?: number; fadeIn?: number; fadeOut?: number;
    /** 動画の長さに合わせて、似た小節をつないで伸ばす・縮める */
    fit?: boolean };
  bpm: number;
  /** 最初の拍の時刻（動画の時間） */
  beat0?: number;
  /** 曲から検出した拍（曲の時間） */
  beats?: number[];
  sfx: SfxCue[];
  voice: Voice[];
  sfxVol?: number; voiceVol?: number; duck?: number; lufs?: number;
}

export interface CaptionStyle { on?: boolean; preset?: string; size?: number; y?: number; font?: string; color?: Color; em?: Color; box?: Color; stroke?: Color }

export interface AssetMeta { id: string; name: string; kind: "image" | "video" | "audio" | "font" | "svg"; mime: string; w?: number; h?: number; dur?: number; family?: string }

export interface Project {
  hakudo: 1;
  id: string;
  name: string;
  w: number; h: number; fps: number;
  seed: number;
  style?: string;
  palette: Palette;
  fonts: FontSet;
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
