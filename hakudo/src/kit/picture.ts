import { val } from "../engine/ease";
import { layerSpan, sceneStarts } from "../engine/render";
import type { AssetMeta, ImageLayer, Layer, Project, Scene, TextLayer } from "../engine/types";
import { guess, ornament, plain } from "./inspect";
import { recipeOf } from "./recipes";
import { wordAt } from "./sound";
import { keepNumbers } from "./wish";

/* 足りない画像を台本から見つけて、その動画だけの画像を頼む文にする。音（kit/wish.ts）と同じ形。
   見落としやすいのは2つ：言葉では変わったのに絵が変わらない所（前と後の姿）と、寄った時に画面より小さくなる背景 */

/** 1回に頼む数。多いと、見た目がそろわない。残りは、この回の分が届いてから次の回で頼む */
export const PICS = 8;
/** 外の画像生成から、1枚で届く長い辺の目安（2048 を頼んでも、ここまでのことが多い） */
export const REACH = 1700;
export type PicKind = "thing" | "back" | "photo";
export interface PicSpec { need?: string; /** 置く所。型の欄の名前、絵の tag、替える素材の id */ to?: string; /** この言葉の所で、前の姿から入れ替わる */ after?: string; at?: number; as?: PicKind; /** 同じ物が写る絵に、同じ名前を付ける */ thing?: string; /** 見る角度と、物の形 */ view?: string; /** ガラスや水のように透けてよい */ clear?: boolean; /** 届くまで出しておく、描いた絵の tag。届いたら消える */ temp?: string; hard?: boolean; pass?: string; made?: string; fault?: string }
export type Pic = NonNullable<Scene["pics"]>[number];
export interface PicWish {
  n: number; what: string; as: PicKind; /** 台本に書かれていたか、どう見つけたか */ found: false | "state" | "size" | "empty"; places: { i: number; t: number; at: number; of: string }[]; to?: string; swap: boolean; thing?: string; view?: string; clear: boolean;
  /** 画面で映る、いちばん大きい横と縦（px） */ w: number; h: number; /** 今の絵の、足りない倍率 */ over?: number; /** 見本に添える素材の id */ ref?: string; /** これから作る「前の姿」の番号 */ from?: number; temp?: string; made?: string; fault?: string; hard: boolean; pass?: string; score: number;
}

/** 言葉で変わる物。[言葉の頭, 変わった後の姿, 言葉が短くて別の意味になる時に、前に来てはいけない字]。{x} は、その前に書いてある物 */
const CHANGE: [string, string, string?][] = [
  ["注(?=[がいぐご])", "{x}が入って、中身がひたった後の姿", "力を|愛情を|情熱を|目を|心を"], ["淹れ|満たさ|満ち", "{x}が入った後の姿"], ["開(?=[いけかく])|解(?=[いかけ])|破(?=[らりれっ])|ほどけ|めくれ|めくっ", "開いた後の姿。中が見える", "店を|道を|理|誤|を理"], ["閉(?=[じまめ])", "閉じた後の姿", "店を"],
  ["切(?=[っらりるれ])", "切った後の姿。切り口が見える", "裏|思い|締め|締|売り|乗り|踏み|区|言い|張り|割り|使い|途|仕"], ["割(?=[っらりるれ])", "割れた後の姿。中が見える", "役|時間を|時間|人数を"], ["焼(?=[いかきけ])|焦げ", "焼けた後の姿。焼き色が付いている"], ["揚が|揚げ(?=[るたらて])", "揚がった後の姿。衣がきつね色"], ["溶け|とろけ|とけ(?=[るたて])", "溶けた後の姿", "打ち|雪"], ["混ざ|混ぜ", "混ざった後の姿", "人"], ["のせ(?=[るたて])|載せ(?=[るたて])|盛(?=[っらりるれ])", "{x}がのった後の姿", "口車に|電車に|人を"],
  ["(?:ソース|たれ|タレ|蜜|はちみつ|チーズ|だし|シロップ|衣)を?、?か(?:け|か)", "それがかかった後の姿"], ["咲(?=[いかきくけ])", "咲いた後の姿"], ["点(?=[いけっ])|灯(?=[っりるさ])", "明かりがついた後の姿", "合|得|満"], ["壊(?=[れしさ])|砕(?=[けい])|崩(?=[れし])", "壊れた後の姿"], ["折(?=[っらりるれ])", "折れた後の姿", "時"], ["包(?=[まみむんめ])", "包まれた後の姿"], ["塗(?=[っらりるれ])", "{x}が塗られた後の姿"], ["食べ(?=[たら終])|飲み干|完食", "食べ終えた後の姿"], ["洗(?=[いっわう])|磨(?=[いかき])", "きれいになった後の姿"], ["でき(?=あが|上が)|出来上が|完成(?=[しだ。！])|仕上が", "でき上がった姿"]
];
const RE = CHANGE.map(([a, b, no]): [RegExp, string] => [new RegExp(`${no ? `(?<!${no})` : ""}(?:${a})[ぁ-ん]{0,6}(?=$|[。、！!？?…])`), b]), NOT = /な$|ない$|ぬ$|ず$|ません$|まえ$|ながら$|たい$|たて$|たら$|ば$|ても$|とき$|から$|まで$/;
const norm = (s: string): string => s.normalize("NFKC").replace(/[\s*、。，．「」"]/g, ""), base = (s: string): string => s.replace(/\.\w{2,5}$/, "");
/** その言葉が「変わった」ことを言っているか。打ち消しと「するな」は、変わっていない */
export function change(text: string): { word: string; after: string } | null {
  const s = text.replace(/\s+/g, ""); for (const [re, after] of RE) { const m = re.exec(s); if (!m || NOT.test(m[0]) || (/な/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 2)) && /^な/.test(s.slice(m.index + m[0].length)))) continue; const x = /([一-龠ァ-ヶーぁ-ん]{1,8}?)[はをがも]、?$/.exec(s.slice(0, m.index).split(/[。！？!?]/).pop() ?? "")?.[1]; return { word: m[0], after: after.replace("{x}が", x ? `${x}が` : after.startsWith("{x}がの") ? "物が" : "中身が") }; } return null;
}
const isImg = (l: Layer): l is ImageLayer => l.type === "image" && !l.hidden, asset = (p: Project, id: string | undefined): AssetMeta | undefined => p.assets.find((a) => a.id === id);
/** 画面で映る、いちばん大きい横と縦。カメラの寄りも入れる。full は、画面の端から端まで広がっている */
export function reach(p: Project, i: number, l: ImageLayer): { w: number; h: number; full: boolean } {
  const s = p.scenes[i]!, at = sceneStarts(p)[i]!, [a, b] = layerSpan(l, s.dur), N = Math.min(80, Math.max(2, Math.ceil((b - a) / 0.1))); let w = 0, h = 0, wide = 0, n = 0;
  for (let k = 0; k <= N; k++) { const t = a + ((b - a) * k) / N; if (val(l.opacity, t - a, 1) < 0.03) continue; const q = guess(p, s, l, t, at + t), z = val(l.scale, t - a, 1), W = q ? Math.hypot(q[1]![0] - q[0]![0], q[1]![1] - q[0]![1]) : val(l.w, t - a, 800) * z, H = q ? Math.hypot(q[3]![0] - q[0]![0], q[3]![1] - q[0]![1]) : val(l.h, t - a, 500) * z; w = Math.max(w, W); h = Math.max(h, H); n++; if (W >= p.w * 0.97 && H >= p.h * 0.97) wide++; }
  return { w: Math.round(w), h: Math.round(h), full: n > 0 && wide >= n * 0.5 };
}
/** 絵が、元の画素の何倍に広げて映るか */
const spread = (l: ImageLayer, a: AssetMeta, z: { w: number; h: number }): number => (a.w && a.h ? (l.fit === "contain" ? Math.min(z.w / a.w, z.h / a.h) : Math.max(z.w / a.w, z.h / a.h)) * (a.real ? a.w / a.real : 1) : 0);
/** 置く所の絵。tag・id・「_3」・今入っている素材の id のどれで書いてもよい */
const targets = (s: { id?: string; layers: Layer[] }, to: string | undefined): ImageLayer[] => (to ? s.layers.filter((l): l is ImageLayer => l.type === "image" && (l.tag === to || l.id === to || l.id === `${s.id}${to}` || l.src === to)) : []);
const slotOf = (s: Scene, to: string | undefined): boolean => !!to && !!s.recipe && !!recipeOf(s.recipe.id)?.slots.some((q) => q.k === to && (q.kind === "image" || q.kind === "images"));
const empties = (s: Scene): ImageLayer[] => s.layers.filter((l): l is ImageLayer => isImg(l) && !l.src && (l.sample ?? "photo") === "photo" && val(l.opacity, 1, 1) > 0.3);
const says = (s: Scene): string => { const L = s.layers.filter((l): l is TextLayer => l.type === "text" && !l.hidden && !ornament(s, l) && !!plain(l).trim()).sort((a, b) => val(b.size, 9, 0) - val(a.size, 9, 0)); return L.slice(0, 2).sort((a, b) => (a.start ?? 0) + (a.tin?.delay ?? 0) - (b.start ?? 0) - (b.tin?.delay ?? 0) || s.layers.indexOf(a) - s.layers.indexOf(b)).map((l) => plain(l).replace(/\s+/g, "")).join(" ").replace(/([、。！？]) /g, "$1").trim().slice(0, 40); };
/** 絵の呼び名。説明（what）があれば、それを使う */
const called = (a: AssetMeta | undefined): string => a?.what ?? base(a?.name ?? "絵");
const HARD = /水|湯|汁|液|氷|煙|湯気|炎|火|透明|ガラス|しずく|滴|人|手|指|顔|犬|猫|動物|持ち上げ|重なっ|からま|いくつも|たくさん/;
/** 外側の形まで変わる変わり方か。切る・咲く・ふくらむ物は、前の姿と重ならなくてよい */
export const reshapes = (w: { what: string; places: { of: string }[] }): boolean => /開|閉|切|割|咲|壊|砕|崩|折|破|溶|とけ|とろけ|巻き|ふくら|ふっくら|揚が|盛|のせ|のっ|載|食べ|包|解/.test([w.what.replace(/「[^」]*」/g, ""), ...w.places.map((q) => q.of)].join());
const hardOf = (q: { what: string; as: PicKind; swap: boolean; w: number; hard?: boolean; fault?: string }): boolean => !!q.fault || (q.hard ?? (q.swap || HARD.test(q.what) || (q.as === "back" && q.w > REACH)));

/** 足りない画像。台本の need を先に、次に、言葉から見つけた「後の姿」・小さい背景・空いた写真の枠 */
export function pictures(p: Project): { pick: PicWish[]; rest: PicWish[]; hints: string[] } {
  const st = sceneStarts(p), W = new Map<string, PicWish>(), hints: string[] = [], first = new Map<string, number>(), big = (a: { w: number; h: number }, b: { w: number; h: number }): { w: number; h: number } => ({ w: Math.max(a.w, b.w), h: Math.max(a.h, b.h) });
  const put = (key: string, w: Omit<PicWish, "n" | "hard"> & { hard?: boolean }): void => { const o = W.get(key), { hard, ...r } = w; if (!o) { W.set(key, { ...r, n: 0, hard: hardOf({ ...w, ...(hard === undefined ? {} : { hard }) }) }); return; } o.places.push(...w.places); Object.assign(o, big(o, w)); if (w.made) o.made = w.made; if (w.fault) { o.fault = w.fault; o.hard = true; } o.score = Math.max(o.score, w.score); };
  p.scenes.forEach((s, i) => (s.pics ?? []).forEach((q) => {
    const L = targets(s, q.to ?? q.made), M = L.length ? L : q.made ? targets(s, q.made) : [], k = q.as === "back" && q.was ? p.scenes.flatMap((x, j) => x.layers.flatMap((l) => (isImg(l) && l.src === (q.made ?? q.was) ? [reach(p, j, l)] : []))) : (M.length ? M : slotOf(s, q.to) ? empties(s).slice(0, 1) : []).map((l) => reach(p, i, { ...l, hidden: false })), z = k.reduce(big, { w: 0, h: 0 }), full = k.some((x) => x.full);
    put(norm(q.what), { what: q.what, as: q.as ?? (full ? "back" : slotOf(s, q.to) ? "photo" : "thing"), found: false, places: [{ i, t: q.t, at: st[i]! + q.t, of: q.of }], ...(q.to ? { to: q.to } : {}), swap: !!q.swap, ...(q.thing ? { thing: q.thing } : {}), ...(q.view ? { view: q.view } : {}), clear: !!q.clear, ...z, ...(q.ref ? { ref: q.ref } : {}), ...(q.temp ? { temp: q.temp } : {}), ...(q.made ? { made: q.made } : {}), ...(q.fault ? { fault: q.fault } : {}), ...(q.hard === undefined ? {} : { hard: q.hard }), ...(q.pass ? { pass: q.pass } : {}), score: 100 });
  }));
  const asked = (i: number, id: string): boolean => (p.scenes[i]!.pics ?? []).some((q) => q.swap && (q.ref === id || targets(p.scenes[i]!, q.to).some((l) => l.src === id)));
  let seen = false;
  // 前と後の姿：もう前の場面で見せた物が、「注がれた」「焼けた」と言った後も、同じ絵のまま映っている
  p.scenes.forEach((s, i) => {
    const off = !!s.pics && !s.pics.length, I = s.layers.filter(isImg).filter((l) => l.src && asset(p, l.src)?.kind === "image").map((l) => ({ l, z: reach(p, i, l), id: l.src! })).filter((x) => x.z.w > 0), main = I.filter((x) => !x.z.full && Math.max(x.z.w, x.z.h) > Math.min(p.w, p.h) * 0.25);
    if (!off) for (const l of s.layers) {
      if (l.type !== "text" || l.hidden || val(l.size, 9, 60) / Math.min(p.w, p.h) < 0.028) continue; const c = change(plain(l)); if (!c) continue; const t = Math.max(0, wordAt(l, c.word)) + 0.4, both = main.filter((x) => { const [a, b] = layerSpan(x.l, s.dur); return a < t - 0.2 && b > t + 0.5; }), old = both.filter((x) => (first.get(x.id) ?? i) < i).sort((a, b) => b.z.w * b.z.h - a.z.w * a.z.h)[0];
      if (old && !s.layers.some((x) => isImg(x) && x.src !== old.id && (x.start ?? 0) > 0.15 && Math.abs((x.start ?? 0) - t) < 2 && reach(p, i, x).w > old.z.w * 0.6)) { if (!asked(i, old.id)) { const a = asset(p, old.id)!; put(`${old.id}>${i}`, { what: `「${called(a)}」と同じ物の、${c.after}`, as: "thing", found: "state", places: [{ i, t: +t.toFixed(2), at: st[i]! + t, of: c.word }], to: old.id, swap: true, clear: false, w: old.z.w, h: old.z.h, ref: old.id, score: 60 + (s.star || s.accent ? 10 : 0) }); } }
      else if (both.length && !old && !seen && !(s.pics ?? []).some((q) => q.swap)) hints.push(`${i + 1}番目「${plain(l).replace(/\s+/g, "")}」：変わる前と後で、絵が1枚しか無い。後の絵（${c.after.replace(/。.*/, "")}）も見せるなら、pics に need と after を書く`);
    }
    for (const x of I) if (!first.has(x.id)) first.set(x.id, i); seen = main.length > 0;
  });
  // 背景：カメラが寄った時に、元の画素より大きく広げて映している
  const S = new Map<string, { m: number; z: { w: number; h: number }; places: PicWish["places"]; full: boolean }>(); p.scenes.forEach((s, i) => { if (s.pics && !s.pics.length) return; for (const l of s.layers) { const a = isImg(l) ? asset(p, l.src) : undefined; if (!a?.w || a.kind !== "image" || /svg/.test(a.mime) || !isImg(l)) continue; const z = reach(p, i, l), m = spread(l, a, z), o = S.get(a.id) ?? { m: 0, z: { w: 0, h: 0 }, places: [], full: false }; o.full ||= z.full; if (m > 1.05) o.places.push({ i, t: 0, at: st[i]!, of: says(s) || `${i + 1}番目` }); if (m > o.m) { const u = a.real ?? a.w; o.m = m; o.z = { w: Math.round(u * m), h: Math.round((u * a.h! * m) / a.w) }; } S.set(a.id, o); } });
  for (const [id, o] of S) { const a = asset(p, id)!, mine = [...W.values()].find((w) => w.made === id); if (o.m <= (o.full ? 1.05 : 1.3)) continue; if (mine) { mine.over = o.m; continue; } if (o.full) put(`${id}<`, { what: `「${called(a)}」と同じ場所・同じ構図・同じ光の背景を、もっと大きく、細かい所まで`, as: "back", found: "size", places: o.places, to: id, swap: false, clear: false, ...o.z, over: o.m, ref: id, score: 50 }); else hints.push(`${o.places.map((q) => `${q.i + 1}番目`).join("・")}の「${called(a)}」：元の${o.m.toFixed(1)}倍に広げて映している（元は横${a.real ?? a.w}px）。小さく置くか、大きく写した1枚を pics で頼む`); }
  // 空いたままの写真の枠
  p.scenes.forEach((s, i) => { if (s.pics) return; const E = empties(s); if (!E.length) return; const z = E.map((l) => reach(p, i, l)).reduce(big, { w: 0, h: 0 }); put(`${i}?`, { what: `「${says(s) || `${i + 1}番目の場面`}」に合う写真`, as: "photo", found: "empty", places: [{ i, t: 0, at: st[i]!, of: says(s) || "写真の枠" }], swap: false, clear: false, ...z, score: 30 }); });
  const all = [...W.values()].sort((a, b) => b.score - a.score || a.places[0]!.at - b.places[0]!.at), room = ((): number => { let k = PICS; while (k < all.length && all.slice(0, k).every((w) => w.made && !w.fault)) k += PICS; return k; })(), pick = all.slice(0, room).sort((a, b) => a.places[0]!.at - b.places[0]!.at || a.places[0]!.i - b.places[0]!.i); keepNumbers(pick, /^gazo_(\d+)$/);
  for (const w of pick) if (w.swap && !w.ref) { const m = pick.find((x) => x !== w && !x.swap && x.to === w.to && x.places.some((q) => w.places.some((z) => z.i === q.i))); if (m) w.from = m.n; }
  // 同じ物が写る絵は、角度を1つにそろえ、先にできている1枚を見本に付ける
  for (const w of pick) if (w.thing && (!w.view || /^.{0,6}同じ/.test(w.view))) { const m = pick.find((x) => x !== w && x.thing === w.thing && x.view && !/^.{0,6}同じ/.test(x.view)); if (m) w.view = m.view!; }
  for (const w of pick) if (!w.ref && w.thing) { const m = pick.find((x) => x !== w && x.thing === w.thing && x.made && !x.fault); if (m) w.ref = m.made!; } return { pick, rest: all.slice(room), hints };
}

const full = (s: string): string => (/[。！]$/.test(s) ? s : s + "。"), mark = (w: PicWish): string => (w.hard ? "難しい" : "簡単"), file = (w: PicWish): string => `gazo_${w.n}.png`, up = (x: number, k: number): number => Math.ceil(x / k) * k;
/** 頼む大きさ。物は長い辺、背景は横と縦 */
export const wanted = (p: Project, w: PicWish): { w: number; h: number; long: number } => { const k = w.as === "thing" ? 50 : 100, W = Math.max(w.as === "back" ? p.w * 1.1 : 0, w.w) || p.w * 0.6, H = Math.max(w.as === "back" ? p.h * 1.1 : 0, w.h) || p.h * 0.6, x = up(W, k); return { w: x, h: w.as === "thing" ? up(H, k) : up((x * H) / W, 10), long: up(w.w || w.h ? Math.max(W, H) : Math.min(p.w, p.h) * 0.7, k) }; };
const refName = (p: Project, w: PicWish): string | undefined => { const a = asset(p, w.ref); return a ? refFile(a) : undefined; };
/** 見本に添える時の、ファイルの名前 */
export const refFile = (a: AssetMeta): string => `${base(a.name || a.id).replace(/[\\/:*?"<>|\s]+/g, "_") || a.id}.${({ "image/jpeg": "jpg", "image/webp": "webp" } as Record<string, string>)[a.mime] ?? "png"}`;
/** 頼む相手（窓口）への、回し方 */
const ROUTE = (L: PicWish[]): string => [L.every((w) => w.hard) ? "印は「難しい」。先に Astra Ultra で、作り方と仕上がりを考え直してから、生成担当へ回して。" : L.some((w) => w.hard) ? "印が「簡単」の画像は、そのまま生成担当へ回して。「難しい」の画像だけ、先に Astra Ultra で、作り方と仕上がりを考え直して。" : "印は「簡単」。そのまま生成担当へ回して。", "渡す前に、合格の条件を確かめて。だめな画像があれば、その画像だけを1回作り直して。それでもだめなら、だめな点を書いて、そのまま渡して。"].join("\n");
const place = (p: Project, w: PicWish): string => { const n = refName(p, w), z = wanted(p, w); return w.as === "back" ? `横${z.w}px・縦${z.h}px以上。動画では、寄った時に横${w.w || p.w}pxまで広げて映す。${z.w > REACH ? "その大きさで出せない時は、引き伸ばさずに、作れるいちばん大きい大きさで渡して、何pxかを書く。" : ""}` : w.as === "photo" ? `横${z.w}px・縦${z.h}px以上。同じ縦横の割合で。` : `物の長い辺が、${Math.min(z.long, 1400)}px以上。${w.swap && (n || w.from) ? `${reshapes(w) ? "" : `${n ? `添えた ${n}` : `gazo_${w.from}.png`} と重ねた時に、外側の形がそろう。`}前の姿との違いが、ひと目で分かる。` : ""}`; };
const keepAs = (w: PicWish, n: string): string => (reshapes(w) ? `変わった所のほか、向き、カメラの角度、光、大きさは、${n} から変えない。` : `変えるのは中身の様子だけ。物の形、向き、カメラの角度、光、大きさは、${n} から変えない。`);
/** 1枚分の、頼む絵と合格の条件 */
function body(p: Project, w: PicWish, all: PicWish[]): string {
  const n = refName(p, w), b4 = w.from && all.some((x) => x.n === w.from) ? `gazo_${w.from}.png` : undefined, mates = w.thing ? all.filter((x) => x !== w && x.thing === w.thing) : [], q = w.places[0]!, t = says(p.scenes[q.i]!);
  return [full(w.what), w.swap && b4 && !n ? `${b4} が、変わる前の姿。${b4} を先に作り、それを添えて作る。${keepAs(w, b4)}` : "", w.swap && n ? `添えた ${n} が、変わる前の姿。${keepAs(w, n)}` : w.found === "size" && n ? `添えた ${n} が、今の小さい背景。` : w.as === "thing" ? full(`見る角度と形：${w.view ?? "正面より少し上から見下ろす。真横や真上にしない"}`) + (n ? `同じ物を写した ${n} を添える。形と角度をそろえる。` : b4 ? "" : mates.length ? `${mates.map((x) => file(x)).join("・")} と同じ物。形、角度、色、大きさをそろえる。` : "") : full(w.view ? `見る角度：${w.view}` : "") || "",
    w.as === "back" && w.found !== "size" ? "真ん中は、文字や物を重ねるので、目立つ物を置かずに空ける。" : "", t && !w.what.includes(t) && w.found !== "size" ? `画面には「${t}」と出ている。${w.swap ? "その言葉の後に、前の姿と入れ替わる。" : ""}` : "", w.fault ? `前に作った画像のだめな点：${full(w.fault)}ここを直す。` : "", `合格の条件：${place(p, w)}${full(w.pass ?? (w.as === "back" ? "細かい所がぼけていない" : "小さく縮めて見ても、何の絵か分かる"))}`].filter((x) => x && x !== "。").join("\n");
}
const LOOK = "本物の写真のような質感。光は左上から1つで、やわらかい";
const RULE = (p: Project, L: PicWish[]): string => { const many = L.length > 1, has = (k: PicKind): boolean => L.some((w) => w.as === k), only = L.every((w) => w.as === L[0]!.as), T = has("thing") ? [`・${only ? "" : "切り抜きの絵："}物を大きく写す。余白は、上下左右とも5%くらい。物を端で切らない`, `・${only ? "" : "切り抜きの絵："}背景は本当に透明なPNG。白い背景や、市松模様を描かない`, `・${only ? "" : "切り抜きの絵："}影、床、光のにじみ、湯気は描かない（動画の側で付ける）。${L.some((w) => w.clear) ? "ガラスや水のほかは、" : ""}物の中を透けさせない。縁に白い線を残さない`] : [], B = has("back") || has("photo") ? [`・${only ? "" : "背景と写真："}すみまで塗る。透明な所や、白い枠を残さない`] : []; return [`${many ? "どの画像も、" : ""}次を全部満たしたら合格。`, `・見た目：${full(p.look ?? (L.some((w) => refName(p, w)) ? "本物の写真のような質感。光の向きと色は、添えた画像に合わせる" : LOOK))}${many ? "全部の画像で、光の向きと色と質感をそろえる" : ""}`.replace(/。$/, ""), "・作れるいちばん大きい大きさ（2048px）で作る。小さい絵を引き伸ばさない", ...T, ...B, "・文字、ロゴ、透かし、実在の商品名や会社名を入れない", `・${many ? "1枚ずつ別々の" : ""}PNGの画像ファイルとして渡せる`].join("\n"); };
const lead = (p: Project, L: PicWish[]): string => { const refs = [...new Set(L.map((w) => refName(p, w)).filter(Boolean))]; if (refs.length) return `添える画像（${refs.join("、")}）と、同じ見た目でそろえて。`; if (L.length < 2) return ""; const f = L.find((w) => w.as === "thing") ?? L[0]!; return `最初に ${file(f)} だけを作って、見た目を決めて。残りは、その1枚を手本に添えて、同じ見た目でそろえて。`; };
/** 1枚だけを頼む文。だめだった画像なら、頼み直す文になる */
export const askPic = (p: Project, w: PicWish, all: PicWish[] = [w]): string => [w.fault ? `動画に使う画像 ${file(w)} を、1枚だけ作り直して。ほかの画像は、そのままでいい。` : "動画に使う画像を1枚作って。", lead(p, [w]), ROUTE([w]), "", `${file(w)}（印：${mark(w)}）`, body(p, w, all), "", RULE(p, [w])].filter((x, i) => x || i > 2).join("\n");
/** まとめて頼む文 */
export const askPics = (p: Project, L: PicWish[]): string => (L.length === 1 ? askPic(p, L[0]!) : [`動画に使う画像を${L.length}枚作って。1枚ずつ別々のファイルにして、${L.length}枚とも渡して。`, lead(p, L), ROUTE(L), "", L.map((w) => `${w.n}. ${file(w)}（印：${mark(w)}${w.fault ? "・作り直し" : ""}）\n${body(p, w, L)}`).join("\n\n"), "", RULE(p, L)].join("\n"));
const sec = (w: PicWish): string => { const P = w.places.length > 3 ? w.places.slice(0, 3) : w.places; return P.map((q) => `${q.at.toFixed(1)}秒「${q.of}」`).join("・") + (w.places.length > 3 ? ` ほか${w.places.length - 3}か所` : ""); }, BAR = "――――――――――";
/** 届くまで、画面に何が映っているか */
const now = (p: Project, w: PicWish): string => { const here = targets(p.scenes[w.places[0]!.i]!, w.to).find((l) => l.src && !l.hidden), a = asset(p, here?.src ?? w.to), keep = (t: string): string => `${t}${a ? `（${base(a.name)}）` : ""}のまま`; return w.swap ? keep("変わる前の絵") : w.temp ? "描いた仮の絵" : a ? keep("今の絵") : w.as === "photo" ? "見本の絵" : "絵なし"; };
export const openPics = (p: Project): PicWish[] => pictures(p).pick.filter((w) => !w.made || w.fault);
/** 頼み文に添える画像の、素材の id */
export const refsOf = (p: Project, L: PicWish[]): AssetMeta[] => [...new Set(L.map((w) => w.ref).filter((x): x is string => !!x))].flatMap((id) => { const a = asset(p, id); return a ? [a] : []; });
/** 本人に渡す、頼み文のファイル。only を書くと、その番号だけ */
export function picSheet(p: Project, only?: number, folder = "添える画像"): string | null {
  const all = openPics(p), L = all.filter((w) => only === undefined || w.n === only); if (!L.length) return null; const R = refsOf(p, L);
  return [`「${p.name}」の、画像の${L.every((w) => w.fault) ? "頼み直し文" : "頼み文"}`, "", `1. パソコンの ChatGPT で、ドッツに${R.length ? `、「${folder}」の画像（${R.map(refFile).join("、")}）を付けて、` : ""}貼って送る（下の線の間を、そのまま）。`, `2. できた画像を保存して、動画を頼んだ Claude のチャットに入れる。切り抜いたり、名前を直したりしなくて大丈夫です。${p.draw && p.draw.by !== "code" ? "画像がそろったら、動画を仕上げます。" : ""}`, "", ...L.map((w) => `・${file(w)}：${sec(w)}　${mark(w)}　${w.fault ? "作り直し。" : ""}届くまでは${w.fault && w.made ? "今の絵のまま" : now(p, w)}`), "", BAR, askPics(p, L), BAR, ...(L.length > 1 ? ["", "", "まとめて作れなかった時は、1枚ずつ頼む（最初にできた1枚を、次からの見本に付ける）", ...L.flatMap((w) => ["", BAR, askPic(p, w, L), BAR])] : [])].join("\n");
}
/** 検査や書き出しの後に出す、まだ頼む画像の一覧 */
export const picNotes = (p: Project): string[] => openPics(p).map((w) => (w.fault && !w.made ? `${w.n}　${sec(w)}：届いた画像は使えなかった（${w.fault}）。作り直しを頼む。今は${now(p, w)}` : w.fault ? `${w.n}　${sec(w)}：今の画像は不合格（${w.fault}）。作り直しを頼む。本人が今の画像でよいと言ったら、fault を消す` : `${w.n}　${sec(w)}：今は${now(p, w)}　${w.what}（${mark(w)}）${w.over ? `　寄った時に、元の${w.over.toFixed(2)}倍に広げている` : ""}${w.found === "empty" ? "　※本物の店・人・商品なら、作らずに本人の写真をもらう" : w.found ? `　※自動で見つけた所。${asset(p, w.ref)?.what ? "" : `「${called(asset(p, w.ref))}」が何の絵かを、assets の what に書いてから頼む。`}頼まないなら、その場面に "pics":[] と書く` : w.as === "thing" && !w.view && !w.ref ? "　※角度と形が決まっていない。view に書いてから頼む" : ""}`));

/* ── 台本と作品に入れる ── */
export function readPics(v: unknown): PicSpec[] | null {
  if (v === undefined || v === null) return null; if (v === false) return []; const S = (x: unknown, n: number): string | undefined => (typeof x === "string" && x.trim() ? x.trim().slice(0, n) : undefined);
  return (Array.isArray(v) ? v : [v]).filter((q): q is Record<string, unknown> => !!q && typeof q === "object").slice(0, 12).flatMap((q) => { const o: PicSpec = {}; for (const [k, n] of [["need", 300], ["to", 60], ["after", 60], ["thing", 40], ["view", 200], ["pass", 200], ["temp", 40], ["made", 60], ["fault", 200]] as const) { const x = S(q[k], n); if (x) o[k] = x; } if (typeof q.at === "number") o.at = q.at; if (q.as === "back" || q.as === "photo" || q.as === "thing") o.as = q.as; if (q.clear === true) o.clear = true; if (typeof q.hard === "boolean") o.hard = q.hard; return o.need ? [o] : []; });
}
interface Raw { layers?: Layer[]; slots?: Record<string, unknown>; recipe?: string; pics?: PicSpec[]; tune?: Record<string, unknown> }
const swapId = (x: unknown, from: string, to: string): unknown => (x === from ? to : Array.isArray(x) ? x.map((y) => swapId(y, from, to)) : x);
/** 後の姿（after）だけを書いた場面の、前の姿。その絵がまだ空なら、前の場面で同じ所か同じ物（thing）に頼んだ絵を、そのまま使う */
export function carryPics<T extends Raw>(scenes: T[]): T[] {
  let last: PicSpec[] = []; return scenes.map((s) => {
    const Q = s.pics ?? [], more = Q.filter((q) => q.after && q.to && !Q.some((x) => !x.after && x.to === q.to) && (s.layers ?? []).some((l) => l.type === "image" && (l.tag === q.to || l.id === q.to) && !l.src)).flatMap((q) => { const b = [...last].reverse().find((x) => (q.thing && x.thing === q.thing) || x.to === q.to); return b ? [{ ...b, to: q.to! }] : []; });
    const r = more.length ? { ...s, pics: [...more, ...Q] } : s; last = [...last, ...(r.pics ?? []).filter((q) => !q.after || q.thing)]; return r;
  });
}
/** 組み立てる前に、届いた画像を欄と絵へ入れる。まだの所は、仮の絵のまま。仮も無い絵は、出さない */
export function fillPics<T extends Raw>(scenes: T[], assets: { id: string }[]): T[] {
  if (!scenes.some((s) => s.pics?.length)) return scenes; const has = (id?: string): id is string => !!id && assets.some((a) => a.id === id), O = scenes.map((s) => ({ ...s, ...(s.layers ? { layers: s.layers.map((l) => ({ ...l })) } : {}), ...(s.slots ? { slots: { ...s.slots } } : {}) })), IMG = (l: Layer, to: string): l is ImageLayer => l.type === "image" && (l.tag === to || l.id === to);
  O.forEach((s) => (s.pics ?? []).forEach((q) => {
    const made = has(q.made) ? q.made : undefined; if (q.temp && made) for (const l of s.layers ?? []) if (l.tag === q.temp) l.hidden = true; if (!q.to || q.after) return; const mine = [...(s.layers ?? []), ...(Array.isArray(s.tune?.add) ? (s.tune!.add as Layer[]) : [])].filter((l) => IMG(l, q.to!)) as ImageLayer[];
    if (mine.length) { for (const l of mine) if (made) { l.src = made; l.fit ??= q.as === "back" || q.as === "photo" ? "cover" : "contain"; } else if (!has(l.src)) l.hidden = true; return; }
    const slot = recipeOf(s.recipe ?? "")?.slots.find((x) => x.k === q.to); if (slot && (slot.kind === "image" || slot.kind === "images")) { if (!made) return; s.slots ??= {}; if (slot.kind === "image") s.slots[q.to] = made; else s.slots[q.to] = [...(Array.isArray(s.slots[q.to]) ? (s.slots[q.to] as string[]) : []).filter((x) => x !== made), made]; return; }
    if (made && has(q.to)) for (const z of O) { for (const l of z.layers ?? []) if (l.type === "image" && l.src === q.to) l.src = made; for (const k of Object.keys(z.slots ?? {})) z.slots![k] = swapId(z.slots![k], q.to, made); }
  })); return O;
}
/** 前の姿の絵に、後の姿の絵を重ねて出す。置き場所と動きは、前の姿と同じ。前の姿は、替わりきった所で消す（形が変わった時に、後ろからはみ出して見えないように） */
export function swapIn(s: Scene, q: Pic): Scene { const L = targets(s, q.to)[0], id = q.made!; if (!L || s.layers.some((l) => l.type === "image" && l.src === id)) return s; const { link: _l, ...r } = L as ImageLayer & Record<string, unknown>, { out: _o, ...old } = L as ImageLayer & Record<string, unknown>, k = s.layers.indexOf(L), gone = +(q.t + 0.8).toFixed(3), b4 = { ...old, end: Math.min(gone, L.end ?? Infinity) } as unknown as ImageLayer, n = { ...r, id: `${L.id}_ato`, src: id, in: { type: "fade", dur: 0.8, delay: Math.max(0, q.t - (L.start ?? 0)) } } as unknown as ImageLayer; return { ...s, layers: [...s.layers.slice(0, k), b4, n, ...s.layers.slice(k + 1)] }; }
/** 組み立てた作品に、頼みの控えを付ける。入れ替わる絵は、言葉の出る時刻に合わせる */
export function bindPics(p: Project, specs: { pics?: PicSpec[] }[]): { project: Project; notes: string[] } {
  const notes: string[] = []; const has = (id?: string): id is string => !!id && p.assets.some((a) => a.id === id && a.kind === "image");
  const scenes = p.scenes.map((s0, i) => {
    const Q = specs[i]?.pics; if (!Q) return s0; let s: Scene = { ...s0, pics: [] }; const no = (t: string): void => { notes.push(`${i + 1}番目の場面の pics：${t}`); };
    for (const q of Q) {
      const made = has(q.made) ? q.made : undefined, T = s.layers.filter((l): l is TextLayer => l.type === "text"), key = q.after, l = key ? T.find((x) => norm(plain(x)).includes(norm(key))) : undefined, L = targets(s, q.to), back = !L.length && !slotOf(s, q.to) && has(q.to); if (key && !l && q.at === undefined) { no(`「${key}」は画面の言葉に見つかりません。at に秒を書いてください`); }
      if (q.to && !q.after && !L.length && !slotOf(s, q.to) && !has(q.to) && !(made && s.layers.some((x) => x.type === "image" && x.src === made))) no(`置く所「${q.to}」が見つかりません（${((K) => (K.length ? `この型の写真の欄は ${K.map((x) => x.k).join("・")}` : "絵の tag か、替える素材の id"))(recipeOf(s.recipe?.id ?? "")?.slots.filter((x) => x.kind === "image" || x.kind === "images") ?? [])} で書いてください）`); if (q.after && L.length && !L[0]!.src && !L[0]!.hidden && !Q.some((x) => !x.after && x.to === q.to)) no(`「${q.after}」より前の姿の絵がありません。前の姿も pics に書いてください`); if (q.after && !L.length) no(`入れ替える絵「${q.to ?? ""}」が見つかりません（to に、前の姿の絵の tag か素材の id を書いてください）`); if (!q.to && !q.after) no("置く所（to）が書かれていません。届いても、画面には出ません");
      const ref = q.after ? (L[0]?.src && has(L[0].src) ? L[0].src : undefined) : back ? q.to : undefined, e: Pic = { t: +Math.max(0, q.at ?? (l && key ? wordAt(l, key) + 0.4 : 0)).toFixed(2), of: q.after ?? (says(s) || `${i + 1}番目の場面`), what: q.need!, ...(q.as ? { as: q.as } : back ? { as: "back" as const } : {}), ...(q.to ? { to: q.to } : {}), ...(q.after ? { swap: true } : {}), ...(ref ? { ref } : {}), ...(back ? { was: q.to } : {}), ...(q.thing ? { thing: q.thing } : {}), ...(q.view ? { view: q.view } : {}), ...(q.temp ? { temp: q.temp } : {}), ...(q.clear ? { clear: true } : {}), ...(q.hard !== undefined ? { hard: q.hard } : {}), ...(q.pass ? { pass: q.pass } : {}), ...(made ? { made } : {}), ...(q.fault && (made || !q.made) ? { fault: q.fault } : {}) };
      s = { ...s, pics: [...s.pics!, e] }; if (made && q.after) s = swapIn(s, e);
    } return s;
  }); return { project: { ...p, scenes }, notes };
}
/** 組み上がった作品に、届いた画像を直接入れる */
export function putPic(p0: Project, i: number, q: Pic): Project {
  const p = q.temp ? { ...p0, scenes: p0.scenes.map((s, j) => (j === i ? { ...s, layers: s.layers.map((l) => (l.tag === q.temp ? { ...l, hidden: true } : l)) } : s)) } : p0;
  const made = q.made!, S = p.scenes[i]!; if (q.swap) return { ...p, scenes: p.scenes.map((s, j) => (j === i ? swapIn(s, q) : s)) };
  if (q.was) { const a = asset(p, q.was), b = asset(p, made), same = !!a?.w && !!a.h && !!b?.w && !!b.h && Math.abs(a.w / a.h / (b.w / b.h) - 1) < 0.03; return { ...p, scenes: p.scenes.map((s) => ({ ...s, layers: s.layers.map((l) => { if (l.type !== "image" || l.src !== q.was) return l; const { relief, ...r } = l; return { ...r, src: made, ...(relief && same ? { relief } : {}) }; }) })) }; }
  const T = targets(S, q.to).filter((l) => !l.src || l.src !== made), L = T.length ? T : S.layers.some((l) => l.type === "image" && l.src === made) ? [] : empties(S).slice(0, 1); return { ...p, scenes: p.scenes.map((s, j) => (j !== i ? s : { ...s, layers: s.layers.map((l) => (L.includes(l as ImageLayer) ? ({ ...l, src: made, hidden: false, fit: (l as ImageLayer).fit ?? (q.as === "photo" || q.as === "back" ? "cover" : "contain") } as Layer) : l)), ...(s.recipe && slotOf(s, q.to) ? { recipe: { ...s.recipe, slots: { ...s.recipe.slots, [q.to!]: recipeOf(s.recipe.id)!.slots.find((x) => x.k === q.to)!.kind === "images" ? [...new Set([...((s.recipe.slots[q.to!] as string[] | undefined) ?? []), made])] : made } } } : {}) })) };
}
/** 大きい背景に替えた後の、もう使っていない元の絵 */
export function spare(p: Project): Set<string> { const O = new Set(p.scenes.flatMap((s) => (s.pics ?? []).flatMap((q) => (q.was && q.made ? [q.was] : [])))); if (!O.size) return O; const t = JSON.stringify([p.scenes.map(({ pics: _p, ...s }) => s), p.overlays, p.brand ?? null]); for (const id of O) if (new RegExp(`"${id.replace(/[^\w-]/g, "\\$&")}"(?!:)`).test(t)) O.delete(id); return O; }
