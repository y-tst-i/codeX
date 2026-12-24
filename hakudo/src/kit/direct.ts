import type { Project, Scene } from "../engine/types";
import { linkKind, members } from "../engine/link";
import { heroName } from "./parts";
import { recipeOf } from "./recipes";
import { styleOf } from "./styles";

/** 監督の目で見て気になる所を、数えられる範囲で挙げる。絵の良し悪しは、並べて見て決める */
const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? strings([(v as { label?: unknown }).label, (v as { note?: unknown }).note]) : []);
/** 場面で見る人に読ませる文字の数（型の欄から。作風が付ける飾りの文字は数えない） */
export function readChars(s: Scene): number {
  const r = s.recipe && recipeOf(s.recipe.id); if (!r) return s.layers.reduce((n, l) => n + (l.type === "text" ? [...l.text.replace(/[\s*]/g, "")].length : 0), 0);
  return r.slots.filter((k) => ["text", "long", "items", "pairs"].includes(k.kind)).flatMap((k) => strings(s.recipe!.slots[k.k])).reduce((n, t) => n + [...t.replace(/[\s*、。・：:「」]/g, "")].length, 0);
}
/** 場面ごとに使っている飾りの絵。題材とつながっているかは、名前を読んで決める */
export const heroes = (p: Project): { i: number; name: string }[] => p.scenes.flatMap((s, i) => { const q = s.recipe?.slots, hid = !q || (s.recipe!.id === "statement" && !Number(q.v) && p.style !== "mincho") || (s.recipe!.id === "logo" && !!q.src); /* この並べ方では、飾りを描かない */ const h = !hid && recipeOf(s.recipe!.id)?.slots.some((k) => k.k === "hero") ? heroName(styleOf(p.style), q!.hero ?? "0") : ""; return h ? [{ i, name: h }] : []; });
/** 1秒に読める文字の数の目安。これを超えると、読み終わる前に場面が変わる */
export const READ = 13;
/** 同じ文字をくり返して流す型は、全部を読ませる物ではない */
const FLOOD = new Set(["marquee", "credits", "ring", "kaleido"]);
/** 自分で描いた絵（図形3つ以上）や、前の場面から残した絵のある場面か。型の飾りは数えない */
const drawn = (s: Scene): boolean => s.layers.filter((l) => l.type !== "text" && !new RegExp(`^${s.id}_\\d+$`).test(l.id) && (l.type === "shape" || l.type === "image" || l.type === "solid")).length >= 3;
export function review(p: Project): string[] {
  const o: string[] = [], S = p.scenes, id = (s: Scene | undefined) => s?.recipe?.id, at = (i: number) => `${i + 1}番目（${S[i]!.name ?? "場面"}）`;
  S.forEach((s, i) => {
    const n = readChars(s), v = n / Math.max(0.5, s.dur - 0.5);
    if (!FLOOD.has(id(s) ?? "") && n > 12 && v > READ) o.push(`${at(i)}は文字が多めです（${n}字を${s.dur.toFixed(1)}秒）。${(Math.ceil((n / READ + 0.5) * 2) / 2).toFixed(1)}秒より長く延ばすか、文を削ってください`);
    if (s.dur > 12) o.push(`${at(i)}は${s.dur.toFixed(1)}秒あります。途中で絵が変わらないなら、2つに分けてください`);
    if (i && id(s) && id(s) === id(S[i - 1]) && !(drawn(s) && drawn(S[i - 1]!))) o.push(`${i}番目と${i + 1}番目で、同じ型（${id(s)}）が続いています`);
  });
  const word = S.map((s) => (id(s) && !drawn(s) ? recipeOf(id(s)!)?.group === "言葉" : false)), run = word.findIndex((_, i) => i + 2 < word.length && word[i] && word[i + 1] && word[i + 2]);
  if (run >= 0) o.push(`${run + 1}〜${run + 3}番目は、文字だけの場面が続きます。図・写真・立体・数字のどれかを挟んでください`);
  if (S.length > 2 && ["logo", "credits", "cta"].includes(id(S[0]) ?? "")) o.push("最初の場面が名前やお願いで始まっています。見る人に関係のあることから始めてください");
  const end = S[S.length - 1]; if (S.length > 2 && end?.recipe && !/^(lyric|viz|title|title3d)$/.test(end.recipe.id) && !S.some((s) => /^(lyric|viz)$/.test(id(s) ?? "")) && recipeOf(end.recipe.id)?.group !== "おわり") o.push("最後の場面に、名前も、見た人にしてほしいこと（申込先・行き先）もありません。info・cta・logo のどれかで終わると伝わります");
  if (S.length > 4 && S.slice(1).filter((s) => s.trans && ["zoom", "flash", "whip", "glitch", "shatter", "cube", "spin", "hole"].includes(s.trans.type)).length > S.length / 2) o.push("強い切り替えが半分を超えています。見せ場だけに絞ると、そこが効きます");
  S.forEach((s, i) => { for (const n of s.link ?? []) { const a = i > 0 && members(S[i - 1], n.from).length > 0, b = linkKind(n) === "fill" || members(s, n.to).length > 0; if (!a || !b) o.push(`${at(i)}のつなぎの相手「${a ? n.to : n.from}」が、${a ? "この場面" : "前の場面"}に見つかりません。つなぎは働きません`); } });
  // 形の組み合わせそのものが売りの作風（国際様式）では、模様でよい
  if (!styleOf(p.style).heroes.every((h) => h.endsWith("（模様）"))) for (const h of heroes(p)) if (h.name.endsWith("（模様）")) o.push(`${at(h.i)}の飾り「${h.name.replace("（模様）", "")}」は、題材を表さない模様です。題材とつながる絵に替えるか、hero を "none" にして題材の絵を描いてください`);
  const g = S.map((s) => (s.recipe ? Number(s.recipe.slots._ground) : NaN)), flat = g.findIndex((x, i) => i + 3 < g.length && Number.isFinite(x) && g.slice(i, i + 4).every((y) => y === x));
  if (flat >= 0) o.push(`${flat + 1}〜${flat + 4}番目は地の色が同じままです。ground を変えると画面に変化が出ます`);
  return o;
}
/** 後で差し替えてもらう所（○○ や ○月○日 と書いた文） */
export const blanks = (p: Project): string[] => p.scenes.flatMap((s, i) => [...new Set([...strings(Object.entries(s.recipe?.slots ?? {}).filter(([k]) => !k.startsWith("_")).map(([, v]) => v)), ...(s.say ?? "").split("\n")])].filter((t) => /[○〇◯]{2}|[○〇◯](?=[年月日時分円人名枚個階]|丁目|番地|号)/.test(t)).map((t) => `${i + 1}番目：${t.replace(/\n/g, " ")}`));
