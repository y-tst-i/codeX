import { val } from "../engine/ease";
import type { DrawPlan, ImageLayer, Layer, Project } from "../engine/types";
import { openPics, reach } from "./picture";

/* 絵の作り方。台本を書く前に、画像を主役にする・コードで描く・混ぜる のどれかを、その動画に合わせて決め、理由を書いておく。
   見落としやすいのは2つ：画像が手元に無いからコードで描いてしまうことと、画像を置いただけで、止まったままにすること */

export const BY: Record<DrawPlan["by"], string> = { image: "画像を主役にする", code: "コードで描く", mix: "画像とコードを混ぜる" };

/** 作る側の都合。良くなる理由ではない */
const EXCUSE = /(?:画像|写真|素材|絵)(?:素材)?[がはもを]?(?:まだ|手元に|今は)?(?:(?:無|な)(?:い|く(?!ても))|用意でき|足りな|届いて(?:い)?な)|待た(?:ず|な)|時間(?:が|を)(?:かか|無|な|短)|手間|(?:早く|すぐに?|簡単に|楽に)(?:でき|作|描)/;
/** どの動画にも言える言葉。取った残りが短ければ、理由になっていない */
const VAGUE = /(?:とても|より|もっと)?(?:きれい|綺麗|美し|おしゃれ|かっこ(?:いい|よ)|見栄え|見た目|クオリティ|質|動画|画像|写真|コード|映像|印象|分かりやす|わかりやす|伝わりやす|目を引|良さそう|なんとなく|良く|よく)(?:い|く|さ|に|な|で|が|は|を|の|ため|から|なる|なり|する|した|見え|上が|高|る|そう|ので|ほう|方|です|。|、|・)*/g;
export const badWhy = (d: DrawPlan): string | null => (!d.why ? "理由（why）が書かれていない" : d.by === "code" && EXCUSE.test(d.why) ? "画像が無い・時間がかかるは、理由にならない。画像は、作る前に頼める。画像がある方が良くなるなら、画像か、混ぜるにする" : d.why.replace(VAGUE, "").length < 6 ? "どの動画にも言える理由になっている。この動画の主役が、そう作るとどう良くなるかを書く" : null);

const keyed = (v: unknown): boolean => Array.isArray(v) && v.length > 1 && v.every((k) => !!k && typeof k === "object" && "t" in k) && new Set(v.map((k) => JSON.stringify((k as { v: unknown }).v))).size > 1;
const inside = (v: unknown, n = 0): boolean => keyed(v) || (n < 4 && !!v && typeof v === "object" && Object.values(v).some((x) => inside(x, n + 1)));
const LIVE = new Set(["mesh", "silk", "rays", "floor", "waves", "metaball", "caustic", "bokeh", "leak", "smoke", "speed", "sky", "ribbons", "steam"]);
const isPic = (l: Layer): l is ImageLayer => l.type === "image" && !l.clean && (!!l.src || (l.sample ?? "photo") === "photo");
/** その場面に、画像（届くのを待っている物も）が大きく映るか。会社のロゴと小さい飾りは数えない */
export function pictured(p: Project, i: number): boolean {
  const s = p.scenes[i]!; if (s.pics?.length) return true;
  return s.layers.some((l) => { if (!isPic(l) || l.hidden) return false; const a = p.assets.find((x) => x.id === l.src); if (a && (/svg/.test(a.mime) || a.kind === "audio")) return false; const z = reach(p, i, l); return Math.max(z.w, z.h) > Math.min(p.w, p.h) * 0.25; });
}
/** 画像のまわりで、カメラのほかに、その場で動いている物があるか（湯気・粒・光・ゆれ・運ばれる物）。画面いっぱいの画像の後ろに隠れた物は、数えない */
export function alive(p: Project, i: number): boolean {
  const s = p.scenes[i]!, from = s.layers.reduce((a, l, k) => (l.type === "image" && !l.hidden && !l.clean && reach(p, i, l).full ? k : a), 0);
  return [...s.layers.slice(from), ...p.overlays].some((l) => {
    if ((l.hidden && !(s.pics ?? []).some((q) => !q.made && !!q.to && (q.to === l.tag || q.to === l.id))) || l.clean || l.type === "text") return false; if (l.type === "particles" || l.type === "swarm" || l.type === "solid") return true; if (l.type === "gen") return LIVE.has(l.gen) && val(l.speed, 1, 1) > 0; if (l.loop || l.along || l.cycle) return true;
    const q = l as Layer & Record<string, unknown>; if (l.type === "image") return ["x", "y", "rot", "sx", "sy", "opacity"].some((k) => keyed(q[k])) || inside(l.relief) || !!l.relief?.stir || (l.fx ?? []).some((f) => ["wave", "displace"].includes(f.type) || inside(f)) || p.assets.some((a) => a.id === l.src && a.kind === "video");
    return ["x", "y", "rot", "scale", "sx", "sy", "opacity", "w", "h"].some((k) => keyed(q[k])) || inside(l.type === "shape" ? [l.trim, l.fill, l.morph] : null);
  });
}
/** 絵の作り方と、直す所。story は、台本から読んだ時（決めていなければ、決めてもらう） */
export function drawNotes(p: Project, story = true): { line: string; ask?: string; must: string[]; soft: string[] } {
  const d = p.draw, must: string[] = [], soft: string[] = [];
  if (!d) return { line: "", must: story ? ['絵の作り方が決まっていない。台本のいちばん外に "draw":{"by":"image か code か mix","of":"目で見せたい主役","why":"そう作ると良くなる理由"} を書く（決め方は direction.md の「絵の作り方」。迷ったら画像を多く使う方）'] : [], soft };
  const line = `${BY[d.by]}　主役：${d.of ?? "（書かれていない）"}　理由：${d.why ?? "（書かれていない）"}`, bad = badWhy(d), total = p.scenes.reduce((a, s) => a + s.dur, 0), L = p.scenes.map((s, i) => ({ s, i })).filter(({ i }) => pictured(p, i)), sec = L.reduce((a, { s }) => a + s.dur, 0), at = (X: typeof L): string => X.map(({ s, i }) => `${i + 1}番目${s.name ? `（${s.name}）` : ""}`).join("・");
  if (!d.of) must.push("絵の作り方：目で見せたい主役（of）が書かれていない"); if (bad) must.push(`絵の作り方の理由：${bad}`);
  if (d.by !== "code" && !L.length) must.push(`「${BY[d.by]}」と決めたのに、画像が1枚も無い。場面の pics に、作ってもらう画像を書く（image.md の1）`);
  else if (d.by === "image" && sec < total * 0.6) soft.push(`「${BY.image}」と決めたのに、画像が映るのは ${total.toFixed(0)}秒のうち ${sec.toFixed(0)}秒だけ。画像の場面を増やすか、「混ぜる」に直す`);
  if (d.by === "code" && L.some(({ s }) => s.pics?.length)) soft.push(`「${BY.code}」と決めたのに、画像を頼んでいる（${at(L.filter(({ s }) => s.pics?.length))}）。「混ぜる」に直すか、頼みを外す`);
  if (d.by === "mix" && L.length === p.scenes.length && !p.scenes.some((s) => s.recipe && s.layers.some((l) => l.type === "chart"))) soft.push("「混ぜる」と決めたのに、全部の場面が画像になっている。仕組みや数字をコードで見せる場面が要らないなら、「画像を主役にする」に直す");
  if (d.by !== "code") { const still = L.filter(({ s, i }) => !s.still && !alive(p, i)); if (still.length) soft.push(`画像を置いただけで、カメラのほかは止まっている：${at(still)}。その絵で本当に起きる動き（湯気・明かり・しずく・粒・影・ゆれ）をコードで足す（image.md の「手本」）。わざと止めるなら、場面に "still":"理由"`); }
  return { line, ...(d.by === "code" ? { ask: "見せ場の主役は、見る人が目で見たい物（食べ物・製品・場所）ではないか。そうなら、画像か「混ぜる」の方が良くならないかを、もう一度考える（版画や切り紙のように、作風そのものを見せる動画は、このままでよい）" } : {}), must, soft };
}
/** 画像が要る動画で、まだ届いていない画像の枚数。届くまでは、仕上げではない */
export const waiting = (p: Project): number => (p.draw && p.draw.by !== "code" ? openPics(p).filter((w) => w.found === false && !w.made).length : 0);
