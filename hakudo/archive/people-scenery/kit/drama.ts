import { ACTS, FEELS, LOOKS, PROPS, WHO } from "../engine/cast-list";
import { TONES } from "../engine/art";
import type { ActorLayer, CastFx, Color, Fx, Key, Layer, Num, Scene } from "../engine/types";
import { head, keys, str, T_UP, type C, type Recipe, type Slot } from "./core";
import { MOVE_LIST, PLACES, PLACE_LIST, SHOTS, SHOT_LIST, shoot, stageOf, TIME_LIST, type Shot } from "./stage";

/** 出る人の1人分。x・z は立つ場所（m。x は右が正、z は奥が正） */
export interface Role { who?: string; act?: string; acts?: { t: number; act: string }[]; x?: number; z?: number; face?: number; prop?: string; feel?: string; look?: string; go?: number; crowd?: ActorLayer["crowd"]; colors?: ActorLayer["colors"]; headY?: Num; headX?: Num; color?: Color; size?: number }
const TALL: Record<string, number> = { man: 1.72, woman: 1.58, suit: 1.76, office: 1.62, girl: 1.48, boy: 1.5, worker: 1.72, elder: 1.62 };
const FACE: Record<string, number> = { front: 14, right: 78, left: -78, away: 180, right34: 42, left34: -42 };
const SIT = new Set(["sit", "sittalk", "sitphone", "sitdown", "sitsleep", "sitwindow", "type", "drive", "sitget"]), GO: Record<string, number> = { walk: 1.3, stroll: 1.1, jog: 2.7, run: 4.6, carry: 1.1 };
const opt = (o: Record<string, string>): [string, string][] => Object.entries(o);
const ch = (k: string, label: string, def: string, options: [string, string][], hint?: string): Slot => ({ k, label, kind: "choice", def, options, ...(hint ? { hint } : {}) });
const WHO_L: Record<string, string> = { none: "だれも出さない", man: "青年", woman: "女性", suit: "会社員（男）", office: "会社員（女）", girl: "少女", boy: "少年", worker: "作業着の人", elder: "年配の男性" };

/** "suit walk x2 z1 face-90 phone" のような1行でも、部品の形でも受け取る */
export function roles(x: unknown): Role[] {
  const l = Array.isArray(x) ? x : typeof x === "string" ? x.split("\n") : []; return l.map((q): Role | null => {
    if (q && typeof q === "object") return q as Role; const w = String(q).trim().split(/\s+/).filter(Boolean); if (!w.length) return null; const r: Role = {};
    for (const t of w) { const m = /^(x|z|face|go|size)(-?[\d.]+)$/.exec(t); if (m) (r as Record<string, unknown>)[m[1]!] = Number(m[2]); else if ((WHO as readonly string[]).includes(t)) r.who = t; else if (t in ACTS) r.act = t; else if ((PROPS as readonly string[]).includes(t)) r.prop = t; else if ((FEELS as readonly string[]).includes(t)) r.feel = t; else if (/^crowd\d+$/.test(t)) r.crowd = { n: Number(t.slice(5)), w: 5, d: 2.4 }; } return r;
  }).filter((r): r is Role => !!r).slice(0, 8);
}

/** 特大の文字の後ろ姿。真ん中の字が人物で隠れきらないよう、字と字の間に立たせる */
const behindX = (s: string): number => { const n = Math.max(...s.split("\n").map((q) => [...q.replace(/\*/g, "")].length)); return n < 2 ? 0.7 : n % 2 ? 0.5 + 0.46 / n : 0.5; };
function drama(c: C, s: Record<string, unknown>): { layers: Layer[]; scene: Partial<Scene> } {
  const time = str(s.time) || "dusk", id = str(s.place) in PLACES ? str(s.place) : "street", weather = str(s.weather) || "none", shot0 = SHOTS[str(s.shot)] ?? SHOTS.wide!, act = str(s.act) || "stand", sit = SIT.has(act), look = (LOOKS as readonly string[]).includes(str(s.look)) ? str(s.look) : "grain", text = str(s.text), mode = text ? str(s.style) || "side" : "none";
  // 縦長の画面では、人物を中央に寄せて文字を上下に置く
  const side = str(s.side) || "auto", shot: Shot = { ...shot0 }, fx = c.P ? 0.5 + (shot0.fx - 0.5) * 0.35 : side === "center" ? 0.5 : side === "left" ? Math.min(0.5, shot0.fx) : side === "right" ? 1 - Math.min(0.5, shot0.fx) : mode === "side" ? 1 - shot0.fx : mode === "title" ? 0.5 : mode === "behind" ? behindX(text) : shot0.fx;
  const st = stageOf(c, time, shot.lens, Number(s.seed) || c.seed), out = PLACES[id]!.build(st, { train: str(s.train), text: str(s.sign) || undefined }), m = st.m, night = TONES[time]?.dark ?? false;
  const none = str(s.who) === "none", main: Role = { who: none ? undefined : str(s.who) || "woman", act, prop: str(s.prop) || "none", feel: str(s.feel) || undefined, face: FACE[str(s.dir)] ?? (shot.face !== undefined ? shot.face : undefined), ...(s.acts ? { acts: s.acts as Role["acts"] } : {}), ...(typeof s.x === "number" ? { x: s.x } : {}), ...(typeof s.z === "number" ? { z: s.z } : {}), ...(s.colors ? { colors: s.colors as ActorLayer["colors"] } : {}) };
  const seat = sit ? out.seat ?? [0, 0, 0] : null; main.x ??= seat ? seat[0] : 0; main.z ??= seat ? seat[1] : id === "hall" ? 1.2 : 0; if (main.face === undefined) main.face = GO[act] ? undefined : sit ? 6 : fx > 0.5 ? -24 : 24;
  const tall = (r: Role) => TALL[r.who ?? "woman"] ?? 1.6, cast: Role[] = [...(none ? [] : [main]), ...roles(s.cast)], h0 = none ? 1.6 : tall(main);
  // 座っている時は、狙う高さを座高に合わせる
  if (sit) { const drop = 0.27; shot.at = Math.max(0.08, shot.at - drop * (shot.at > 0.3 ? 1 : 0)); shot.eye = Math.max(0.2, shot.eye - 0.4 * (shot.eye > 0.6 ? 1 : 0)); shot.k *= shot.k > 0.9 ? 1.02 : 1.12; }
  // 歩く・走る。横へ行く時はカメラが追い、奥や手前へ行く時は大きさが変わる
  const lane = (r: Role): { x: Num; z: Num; go: number; dx: number } => { const v = r.go ?? GO[r.act ?? ""] ?? 0, f = ((r.face ?? 78) * Math.PI) / 180, x0 = c.w / 2 + m(r.x ?? 0), z0 = m(r.z ?? 0); if (!v) return { x: x0, z: z0, go: 0, dx: 0 }; const D = v * c.dur, sx = Math.sin(f), cz = -Math.cos(f), across = Math.abs(sx) > 0.6; const dx = across ? Math.sign(sx) * D : sx * D, dz = across ? 0 : cz * D; return { x: [{ t: 0, v: x0 - m(dx) / 2, e: "linear" }, { t: c.dur, v: x0 + m(dx) / 2 }], z: Math.abs(dz) > 0.1 ? [{ t: 0, v: z0 - m(dz) / 2, e: "linear" }, { t: c.dur, v: z0 + m(dz) / 2 }] : z0, go: v, dx }; };
  const cam1 = none ? null : lane(main), track = cam1 && Math.abs(cam1.dx) > 0.2 && str(s.follow) !== "no" ? (t: number) => cam1.dx * (t / c.dur - 0.5) * 0.86 : undefined;
  const cam = shoot(st, shot, str(s.move) || "push", { x: main.x + (track ? track(0) * 1 : 0), z: main.z, h: h0 }, fx, track), low = out.high < 22, dark = night && id !== "train" && id !== "office";
  const shade: CastFx[] = [{ type: "contact", alpha: dark ? 0.5 : 0.4 }, ...(weather === "rain" || id === "hall" ? [{ type: "reflect", len: 0.9, alpha: 0.24, blur: 5 } as CastFx] : low && time !== "night" && time !== "midnight" && !sit ? [{ type: "shadow", len: 0.75, skew: 0.7, alpha: 0.34, blur: 7 } as CastFx] : [])];
  const people = cast.map((r, i): Layer => { const L = lane(r), n = r.crowd; return c.L("actor", { who: r.who ?? (n ? undefined : ["suit", "office", "man", "girl"][i % 4]), act: r.act ?? "stand", ...(r.acts ? { acts: r.acts } : {}), world: true, x: L.x, y: st.gy, z: L.z, size: Math.round(m(tall(r)) * (r.size ?? 1)), ...(r.face !== undefined ? { face: r.face } : L.go ? {} : { face: i % 2 ? -30 : 26 }), look: (r.look ?? look) as ActorLayer["look"], ...(look === "shade" ? { color: r.color ?? (dark ? "#0d1024" : "#2a1f33") } : {}), light: out.angle, lightZ: out.high, lit: out.lit, dark: out.dark, rim: look === "shade" ? 0.9 : out.rim, ...(r.prop && r.prop !== "none" ? { prop: r.prop as ActorLayer["prop"] } : weather === "rain" && !sit && !n && id !== "platform" && id !== "train" ? { prop: "umbrella" as const, act: r.act === "stand" ? "umbrella" : r.act ?? "umbrella" } : {}), ...(r.feel && r.feel !== "auto" ? { feel: r.feel as ActorLayer["feel"] } : {}), ...(r.colors ? { colors: r.colors } : {}), ...(r.headY !== undefined ? { headY: r.headY } : {}), ...(r.headX !== undefined ? { headX: r.headX } : {}), ...(n ? { crowd: n } : { cast: shade }), phase: i * 0.37, haze: 0.8 } as never); });
  // 天気
  const wx: Layer[] = [], P = (o: object) => c.L("particles", { depth: 0, x: c.w / 2, y: c.h / 2, w: c.w * 1.1, h: c.h * 1.1, ...o } as never);
  if (weather === "rain") wx.push(c.L("art", { kind: "rain", time, depth: 0, x: c.w / 2, y: c.h / 2, n: 210, haze: 0 })); if (weather === "snow") wx.push(P({ kind: "snow", n: 130, colors: ["#ffffff"], opacity: 0.9 })); if (weather === "petals") wx.push(P({ kind: "petals", n: 46, colors: ["#f8c3d3", "#fbe0e8"] })); if (weather === "dust") wx.push(P({ kind: "dust", n: 60, colors: [night ? "#ffe2b0" : "#ffffff"], opacity: 0.7 }));
  // 言葉
  const k = { bg: "", layers: [], fg: night || id === "hall" ? "#ffffff" : "#1b2430", ac: "$a", sub: "" } as never, wh = night || id === "hall", sh = wh ? { shadow: { color: "#05060f/0.55", blur: 26 } } : { shadow: { color: "#ffffff/0.55", blur: 30 } }, tx: Layer[] = [], T0 = Math.min(0.9, c.b), M = c.M, plain = { stroke: undefined, extrude: undefined, box: undefined } as object;
  const put = (o: object): object => ({ depth: 0, haze: 0, color: wh ? "#ffffff" : "#18202b", em: { color: "$c" }, tin: { ...T_UP, delay: T0 }, tout: { type: "fade", by: "all", dur: 0.35 }, ...sh, ...plain, ...o });
  if (mode === "side") { const W = c.P ? c.w - M * 2 : c.w * 0.44, X = c.P ? M : fx > 0.5 ? M * 1.15 : c.w - M * 1.15 - W; tx.push(head(c, k, text, c.P ? [X, c.h * 0.1, W, c.h * 0.22] : [X, c.h * 0.17, W, c.h * 0.5], c.U * (c.P ? 0.098 : 0.112), put({ v: c.P ? "top" : "mid", align: "left", lh: 1.28 }) as never)); }
  else if (mode === "sub") tx.push(head(c, k, text, [M, c.h * (c.P ? 0.72 : 0.79), c.w - M * 2, c.h * 0.13], c.U * (c.P ? 0.06 : 0.056), put({ v: "bot", align: "center", lh: 1.4, font: "$body", weight: 700, color: "#ffffff", shadow: { color: "#05060f/0.85", blur: 16 }, tin: { type: "fade", by: "all", dur: 0.4, delay: Math.min(0.35, T0) } }) as never));
  else if (mode === "title") tx.push(head(c, k, text, [M, c.h * 0.1, c.w - M * 2, c.h * (c.P ? 0.3 : 0.4)], c.U * (c.P ? 0.17 : 0.24), put({ v: "mid", align: "center", lh: 1.1 }) as never));
  else if (mode === "tate") tx.push(head(c, k, text, [fx > 0.5 ? M * 1.4 : c.w - M * 1.4 - c.w * 0.3, c.h * 0.11, c.w * 0.3, c.h * 0.74], c.U * 0.088, put({ v: "top", align: "left", vertical: true, lh: 1.5, font: "Shippori Mincho", weight: 700, tin: { type: "blur", by: "char", dur: 0.7, gap: 0.07, delay: T0 } }) as never));
  else if (mode === "behind" || mode === "sky") {
    // 人物の後ろ（sky は街並みの後ろ）に大きな文字を立てる。人や建物が文字の前に重なり、奥行きが出る
    const zt = mode === "sky" ? 330 : Math.min(out.back - 0.5, 2.2) + main.z, F = (shot.lens / 36) * Math.max(c.w, c.h), q = cam.w + (m(zt) - m(main.z)) / F, ls = text.split("\n"), W = c.w * 0.92 * q, hb = c.h * (c.P ? 0.36 : 0.52) * q, ty = st.gy + (typeof cam.cam.y === "number" ? 0 : 0), hz = c.h * (cam.cam.horizon as number), eye = m(shot.pitch ? h0 * shot.at : shot.eye), Y = st.gy - eye + (c.h * (mode === "sky" ? 0.3 : shot.k > 1.2 ? 0.36 : 0.36) - hz) * q; void ty; void ls;
    const cx = c.w / 2 + (none ? 0 : m(main.x)) - (fx - 0.5) * c.w * cam.w; tx.push(head(c, k, text, [cx - W / 2, Y - hb / 2, W, hb], c.U * 0.42 * q, { ...put({ v: "mid", align: "center", lh: 1.02, weight: 900, world: true, z: m(zt), haze: mode === "sky" ? 0.5 : 0, color: s.color ? str(s.color) : mode === "sky" ? "#ffffff/0.92" : wh ? "#ffffff" : "$a", shadow: undefined }), depth: undefined } as never));
  } else if (mode === "floor") { const W = c.w * 0.86 * cam.w; tx.push(head(c, k, text, [c.w / 2 + m(main.x) - W / 2, st.gy - m(1.5), W, m(2.1)], c.U * 0.3, { ...put({ v: "bot", align: "center", lh: 1, weight: 900, world: true, lie: "floor", z: m(main.z - 1.9), haze: 0, color: s.color ? str(s.color) : wh ? "#ffffff/0.9" : "$a", shadow: undefined }), depth: undefined } as never)); }
  const inkC = TONES[time]?.ink ?? "$bg"; if (tx.length && (mode === "side" || mode === "tate") && wh) { const left = c.P ? false : fx > 0.5; tx.unshift(c.L("shape", { shape: "rect", depth: 0, haze: 0, x: c.w / 2, y: c.h / 2, w: c.w * 1.02, h: c.h * 1.02, fill: { type: "linear", angle: c.P ? 90 : left ? 0 : 180, stops: [[0, inkC + "/0.62"], [0.34, inkC + "/0.4"], [0.62, inkC + "/0"], [1, inkC + "/0"]] }, in: { type: "fade", dur: 0.6 } } as never)); }
  if (tx.length && mode === "sub") tx.unshift(c.L("shape", { shape: "rect", depth: 0, haze: 0, x: c.w / 2, y: c.h * 0.86, w: c.w * 1.02, h: c.h * 0.3, fill: { type: "linear", angle: 90, stops: [[0, "#05060f/0"], [1, "#05060f/0.62"]] } } as never));
  if (text && mode !== "sub") c.sfx(T0, c.S.s.pop, 0.5);
  const fxs: Fx[] = [...(weather === "rain" && !["room", "train", "office", "cafe", "classroom"].includes(id) && !shot.pitch ? [{ type: "reflect", y: 0.5, amt: 0 } as Fx].slice(1) : []), ...(id === "hall" || time === "dawn" || time === "dusk" ? [{ type: "film", hal: 0.6, tone: 0.5, ct: 0.18 } as Fx] : [{ type: "film", hal: night ? 0.75 : 0.25, tone: 0.35, ct: 0.14 } as Fx])];
  const air = { ...out.air, from: (out.air.from ?? 1) * cam.far, to: (out.air.to ?? 20) * cam.far };
  return { layers: [...out.layers, ...people, ...tx.filter((l) => l.depth === undefined), ...wx, ...tx.filter((l) => l.depth === 0)], scene: { cam: cam.cam, air, bg: out.bg, ...(out.lamps && look !== "shade" ? { lamps: out.lamps } : {}), fx: fxs } };
}
void ({} as Key); void keys;

export const DRAMA: Recipe[] = [{
  id: "drama", label: "物語の一場面", group: "物語", desc: "場所・時間帯・人物・画角・カメラを選ぶだけで、奥行きのある絵の場面になる。人が出る話、PR、歌の映像に", beats: 8, bare: true,
  slots: [
    ch("place", "場所", "street", PLACE_LIST), ch("time", "時間帯", "dusk", TIME_LIST), ch("weather", "天気", "none", opt({ none: "なし", rain: "雨", snow: "雪", petals: "花びら", dust: "光の粒" })),
    ch("shot", "画角", "wide", SHOT_LIST), ch("move", "カメラ", "push", MOVE_LIST),
    ch("who", "人物", "woman", opt(WHO_L)), ch("act", "動き", "stand", Object.entries(ACTS)), ch("dir", "向き", "auto", opt({ auto: "おまかせ", front: "正面", right34: "ななめ右", left34: "ななめ左", right: "右を向く", left: "左を向く", away: "後ろ姿" })),
    ch("feel", "表情", "auto", opt({ auto: "動きに合わせる", calm: "ふつう", smile: "ほほえむ", joy: "笑う", sad: "かなしい", surprise: "おどろく", closed: "目を閉じる", talk: "話す" })), ch("prop", "持ち物", "none", opt({ none: "なし", phone: "スマホ", umbrella: "傘", bag: "かばん", mic: "マイク", cup: "カップ", lantern: "灯り", book: "本", flower: "花", sign: "札" })),
    { k: "text", label: "言葉", kind: "long", def: "始発まで、\nあと*すこし*。", hint: "空でもよい。*で囲むと色が付く" }, ch("style", "言葉の置き方", "side", opt({ side: "人物の反対側", sub: "下に字幕", title: "上に大きく", tate: "縦書き", behind: "人物の後ろに特大", sky: "空に特大", floor: "床に寝かせる" })),
    ch("side", "人物の位置", "auto", opt({ auto: "おまかせ", left: "左", center: "中央", right: "右" })), ch("look", "絵の質感", "grain", opt({ grain: "粒の陰（絵本風）", flat: "すっきり", shade: "影絵", clay: "粘土", line: "線画" })),
    { k: "cast", label: "ほかに出る人", kind: "items", def: [], hint: "例: suit walk x2 z3 face-90 phone（x=右へm z=奥へm）", max: 8 }, ch("train", "電車（駅のとき）", "none", opt({ none: "来ない", in: "入ってくる", stop: "止まっている", out: "出ていく", pass: "通り過ぎる" }))
  ],
  build: (c, _k, s) => drama(c, s as Record<string, unknown>)
}];
