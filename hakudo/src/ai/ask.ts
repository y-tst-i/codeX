import Anthropic from "@anthropic-ai/sdk";
import { hosted, sampler } from "../app/host";
import { LAYER_DOC, storyGuide } from "./catalog";
import { applyPatch, applyStory, pickJson, readStory, storyProject, toStory, type Story } from "./story";
import { sfxDoc } from "../audio/sfx-about";
import { RETIRED } from "../kit/sound";
import type { Project } from "../engine/types";

export type Way = "claude" | "key" | "paste";
const KEY = "hakudo.key"; let mem = "";
export const getKey = (): string => { if (mem) return mem; try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
export const setKey = (k: string, keep: boolean): void => { mem = k.trim(); try { if (keep && mem) localStorage.setItem(KEY, mem); else localStorage.removeItem(KEY); } catch { /* 保存できない所ではその場限り */ } };
/** いま使える頼み方。Claude の中で開いていればそのまま、手元なら API キーか貼り付け */
export async function way(): Promise<Way> { if (hosted()) return (await sampler()) ? "claude" : "paste"; return getKey() ? "key" : "paste"; }

const LONG = "返事が長くなりすぎて途中で切れました。秒数を短くするか、頼むことを分けてください";
const CODES: Record<string, string> = { refused: "この内容では作れないと返事がありました。言い方を変えてみてください", session_expired: "Claude のログインが切れています。ページを読み込み直してください", prompt_too_large: "作品が大きすぎて一度に渡せません。直す範囲を「場面」にして頼んでください", sampling_disabled: "このアカウントでは、画面の中から Claude に頼めません", upstream_error: "Claude との通信が途中で切れました。もう一度試してください", empty_completion: "返事が空でした。言い方を変えて、もう一度試してください" };
const friendly = (e: unknown): Error => {
  const c = (e as { code?: string })?.code, m = (e as Error)?.message ?? String(e);
  if ((e as Error)?.name === "AbortError" || c === "cancelled" || e instanceof Anthropic.APIUserAbortError) return new DOMException("中止しました", "AbortError");
  if (e instanceof Anthropic.AuthenticationError) return new Error("API キーが正しくないようです");
  if (e instanceof Anthropic.RateLimitError || c === "rate_limited") return new Error("いま混み合っているか、使える回数を超えました。少し待ってからもう一度試してください");
  if (e instanceof Anthropic.APIConnectionError) return new Error("Claude につながりませんでした。ネットの接続を確かめてください");
  if (c === "not_granted") return new Error("Claude を使う許可がもらえませんでした。もう一度押して「許可」を選んでください");
  return new Error((c && CODES[c]) || m);
};
async function run(guide: string, ask: string, onText: (n: number) => void, signal: AbortSignal): Promise<string> {
  try {
    const s = hosted() ? await sampler() : null;
    if (s) { const r = await s(`${guide}\n\n---\n\n${ask}`, { onText: (u) => onText(u.text.length), signal, modelTier: "complex", cache: false }); if (r.truncated) throw new Error(LONG); return r.text; }
    const client = new Anthropic({ apiKey: getKey(), dangerouslyAllowBrowser: true });
    const st = client.beta.messages.stream({ model: "claude-opus-5-6", max_tokens: 32000, output_config: { effort: "medium" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", system: [{ type: "text", text: guide, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: ask }] }, { signal });
    let n = 0; st.on("text", (t) => { n += t.length; onText(n); });
    const m = await st.finalMessage();
    if (m.stop_reason === "refusal") throw new Error("この内容では作れないと返事がありました。言い方を変えてみてください");
    if (m.stop_reason === "max_tokens") throw new Error(LONG);
    return m.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  } catch (e) { throw friendly(e); }
}

/* ---------- 頼みごとの文章 ---------- */
export interface Brief { text: string; w: number; h: number; seconds: number; style?: string }
const aspect = (w: number, h: number) => (w > h * 1.05 ? "横長" : h > w * 1.05 ? "縦長（スマホ全画面）" : "正方形");
export const newAsk = (b: Brief): string => `次の内容で、${aspect(b.w, b.h)}（w=${b.w}, h=${b.h}）・約${b.seconds}秒の映像の台本を作ってください。${b.style ? `作風は "${b.style}" を使ってください。` : "作風と配色は内容に合う物を選んでください。"}長さは、曲のテンポと beats から計算して合わせてください（1拍＝60÷テンポ 秒）。\n\n<依頼>\n${b.text.trim()}\n</依頼>`;
export const editAsk = (p: Project, t: string): string => `いまの台本を、頼みごとに合わせて直してください。変えない場面も含めて台本の全部を返してください。続けて使う場面は "id" をそのまま残してください（手で直した所を守るためです）。"layers":[] の場面は自由に作られた物なので、id だけ残して中身は触らないでください。\n\n<いまの台本>\n${JSON.stringify(toStory(p))}\n</いまの台本>\n\n<頼みごと>\n${t.trim()}\n</頼みごと>`;
export const sceneGuide = (): string => `あなたは腕のいいモーションデザイナーです。HAKUDO という道具の1場面を、頼みごとに合わせて直します。\n\n${LAYER_DOC}\n\n## 返す形（JSON だけ。説明や \`\`\` は付けない）\n変える所だけを書く。\n{"set":[{"id":"直すレイヤーのid", 変える欄だけ}],"add":[新しいレイヤー],"remove":["消すid"],"order":["奥から手前への全部のid（並べ替える時だけ）"],"scene":{"bg":…,"cam":{…},"fx":[…],"step":コマ打ち,"trans":{…},"say":"読み上げる文"},"slots":{型の中身を変える時だけ},"sfx":[{"t":秒,"sound":"効果音id"}]}\n- 欄を消したい時は null を書く。\n- 文字だけの変更は、型の中身（slots）にその文があれば slots で変える。\n- 効果音id（物の音は、同じ材質の録音から選ぶ。電子音は、アプリや機械の画面だけ）：\n${sfxDoc(RETIRED)}`;
export const sceneAsk = (p: Project, i: number, t: string, sel: string[]): string => { const s = p.scenes[i]!; return `画面 ${p.w}×${p.h}、1分に${p.audio.bpm}拍（1拍 ${(60 / p.audio.bpm).toFixed(3)}秒）、配色 ${JSON.stringify(p.palette)}。\n\n<いまの場面>\n${JSON.stringify({ id: s.id, dur: s.dur, bg: s.bg, cam: s.cam, fx: s.fx, slots: s.recipe?.slots, layers: s.layers }, (_k, v) => (typeof v === "number" ? +v.toFixed(3) : v))}\n</いまの場面>\n${sel.length ? `\nいま選んでいるレイヤー：${sel.join(", ")}\n` : ""}\n<頼みごと>\n${t.trim()}\n</頼みごと>`; };

/* ---------- 実行 ---------- */
export async function makeNew(b: Brief, on: (n: number) => void, sig: AbortSignal): Promise<{ project: Project; notes: string[] }> { return readNew(await run(storyGuide(), newAsk(b), on, sig), b); }
export function readNew(answer: string, b: Brief): { project: Project; notes: string[] } { const r = readStory(pickJson(answer), { w: b.w, h: b.h, ...(b.style ? { style: b.style } : {}) }), x = storyProject(r.story); return { project: x.project, notes: r.notes }; }
export async function editAll(p: Project, t: string, on: (n: number) => void, sig: AbortSignal): Promise<Project> { return readEdit(p, await run(storyGuide(), editAsk(p, t), on, sig)); }
/** 自由に作られた場面は台本に中身を書けないので、id で元の場面を引き当てる */
export function readEdit(p: Project, answer: string): Project {
  const x = pickJson(answer) as { scenes?: unknown[] }, base = toStory(p), free = new Map(p.scenes.filter((s) => !s.recipe).map((s) => [s.id, s]));
  if (x && Array.isArray(x.scenes)) x.scenes = x.scenes.map((s) => { const q = s as { id?: string; recipe?: string; layers?: unknown[] }; return q && !q.recipe && q.id && free.has(q.id) ? { ...q, layers: free.get(q.id)!.layers } : s; });
  const { story } = readStory(x, base as Partial<Story>); return applyStory(p, story);
}
export async function editScene(p: Project, i: number, t: string, sel: string[], on: (n: number) => void, sig: AbortSignal): Promise<Project> { return applyPatch(p, i, pickJson(await run(sceneGuide(), sceneAsk(p, i, t, sel), on, sig))).project; }
export { storyGuide };
