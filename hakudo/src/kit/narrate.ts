import { duration, sceneStarts } from "../engine/render";
import { uid } from "../engine/rng";
import type { Caption, Cast, Narr, Project, Scene, Voice } from "../engine/types";
import { retimeScene } from "./edit";
import { recipeOf } from "./recipes";

/** 声の台本（場面の say）を、声の部品に分け、できた音を場面に並べる。画面にも通信にも触らない計算だけの所 */
export const TELLER: Cast = { name: "語り", id: 0, label: "", speed: 1.05, inton: 1, tempo: 1, pitch: 0 };
export const NARR: Narr = { cast: [], fit: "grow", cap: false };
export const narrOf = (p: Project): Narr => p.audio.narr ?? NARR;
/** 場面の頭から話し始めるまで・声と声の間・話し終わってから場面が変わるまで（秒） */
const LEAD = 0.35, GAP = 0.18, TAIL = 0.5;

/** 読ませる時の文。「1,000円」を「いち、ぜろ…」と読まないように、数の区切りを外す */
export const spoken = (t: string): string => t.replace(/(\d)[,，](?=\d{3}(?!\d))/g, "$1");
export interface Line { who: number; text: string }
const WHO = /^([^\s：:「」『』。、]{1,12})[：:]\s*(.+)$/;
/** 読み上げる文を1行ずつの声に分ける。「名前：」は、その名前の声がある時だけ声の指定として読む */
export function linesOf(say: string | undefined, cast: Cast[]): Line[] {
  return (say ?? "").split("\n").map((l) => l.replace(/\*/g, "").replace(/\u3000/g, " ").trim()).filter((l) => /[^\s。、！？!?…ー・「」]/.test(l)).map((l) => { const m = WHO.exec(l), i = m ? cast.findIndex((c) => c.name === m[1]) : -1; return i >= 0 ? { who: i, text: m![2]! } : { who: 0, text: l }; });
}
/** 「日時：」のように、人の名前ではない見出しによく使う言葉 */
const HEAD = /^(日時|日付|場所|会場|住所|時間|営業時間|定休日|期間|期限|対象|定員|料金|価格|値段|費用|特典|内容|概要|目的|結論|理由|原因|結果|方法|手順|条件|注意|注意点|補足|備考|参考|例|たとえば|問題|質問|答え|回答|問い合わせ|電話|メール|リンク|公式|ポイント|まとめ|その[0-9０-９一二三四五]|[0-9０-９]+.{0,2}|[A-Za-z]|第.+)$/;
/** 台本に出てくるのに、まだ声が決まっていない名前 */
export function newNames(p: Project): string[] {
  const c = narrOf(p).cast, n = new Set<string>();
  for (const s of p.scenes) for (const l of (s.say ?? "").split("\n")) { const m = WHO.exec(l.trim()); if (m && !HEAD.test(m[1]!) && !c.some((x) => x.name === m[1])) n.add(m[1]!); }
  return [...n];
}
/** 声と文が前と同じかを見分けるしるし */
export const keyOf = (l: Line, cast: Cast[]): string => { const c = cast[l.who] ?? cast[0] ?? TELLER; return [c.id, c.speed, c.inton, c.tempo, c.pitch, l.text].join("|"); };
const FILE = "file|";
export const fileKey = (text: string): string => FILE + text;
const same = (v: Voice, l: Line, cast: Cast[]): boolean => v.key === keyOf(l, cast) || v.key === fileKey(l.text);
/** 場面の吹き込みの様子。none 文が無い／todo まだ／old 文か声が変わった／ok できている */
export function stateOf(p: Project, s: Scene): "none" | "todo" | "old" | "ok" {
  const { cast } = narrOf(p), L = linesOf(s.say, cast), V = p.audio.voice.filter((v) => v.sc === s.id && v.key); if (!L.length) return V.length ? "old" : "none"; if (!V.length) return "todo";
  return V.every((v) => L.some((l) => same(v, l, cast)) || v.key === fileKey(L.map((l) => l.text).join(""))) && (L.every((l) => V.some((v) => same(v, l, cast))) || V.some((v) => v.key === fileKey(L.map((l) => l.text).join("")))) ? "ok" : "old";
}
/** もう吹き込んである同じ声（同じ文・同じ設定）を探す。並べ直すだけなら作り直さない */
export const reuse = (p: Project, l: Line): Voice | undefined => p.audio.voice.find((v) => v.key && same(v, l, narrOf(p).cast));

/** 音の前後の無音を外した区間（秒） */
export function spokenSpan(ch: Float32Array[], sr: number): { from: number; dur: number } {
  const n = ch[0]?.length ?? 0, w = Math.max(1, Math.round(sr * 0.01)), loud: boolean[] = [];
  for (let i = 0; i < n; i += w) { let e = 0, c = 0; for (const d of ch) for (let j = i; j < Math.min(n, i + w); j++) { e += d[j]! * d[j]!; c++; } loud.push(Math.sqrt(e / Math.max(1, c)) > 0.006); }
  const a = loud.indexOf(true), z = loud.lastIndexOf(true); if (a < 0) return { from: 0, dur: n / sr };
  const from = Math.max(0, a * 0.01 - 0.04), to = Math.min(n / sr, (z + 1) * 0.01 + 0.12); return { from: +from.toFixed(3), dur: +(to - from).toFixed(3) };
}

/** 場面が動いた分だけ、その場面の声と字幕を動かす。声を動かした時は、その声の字幕も動かす。元が無くなった物は外す */
export function follow(was: Project, now: Project): Project {
  if (was.scenes === now.scenes && was.audio.voice === now.audio.voice) return now;
  if (!now.audio.voice.some((v) => v.sc) && !now.captions.some((c) => c.sc || c.vo)) return now;
  const S = (p: Project) => { const st = sceneStarts(p); return new Map(p.scenes.map((s, i) => [s.id, st[i]!])); }, A = S(was), B = S(now), ov = new Map(was.audio.voice.map((v) => [v.id, v.t])), oc = new Map(was.captions.map((c) => [c.id, c.t]));
  const move = (sc: string | undefined): number => { const a = sc ? A.get(sc) : undefined, b = sc ? B.get(sc) : undefined; return a === undefined || b === undefined ? 0 : b - a; }, at = (t: number) => +Math.max(0, t).toFixed(3); let hit = false;
  const voice = now.audio.voice.flatMap((v) => { if (v.sc && !B.has(v.sc)) { hit = true; return []; } const k = ov.get(v.id) === v.t ? move(v.sc) : 0; if (Math.abs(k) < 1e-6) return [v]; hit = true; return [{ ...v, t: at(v.t + k) }]; }), nv = new Map(voice.map((v) => [v.id, v.t]));
  const captions = now.captions.flatMap((c) => { if ((c.sc && !B.has(c.sc)) || (c.vo && !nv.has(c.vo))) { hit = true; return []; } if (oc.get(c.id) !== c.t) return [c]; const o = c.vo ? ov.get(c.vo) : undefined, k = o !== undefined ? nv.get(c.vo!)! - o : move(c.sc); if (Math.abs(k) < 1e-6) return [c]; hit = true; return [{ ...c, t: at(c.t + k), end: at(c.end + k) }]; });
  return hit ? { ...now, audio: { ...now.audio, voice }, captions: captions.sort((x, y) => x.t - y.t) } : now;
}

/** 長い文を、字幕1枚ずつに分ける */
export function capLines(text: string, max: number): string[] {
  return text.split(/\n+/).flatMap((l) => l.match(/[^。！？!?]+[。！？!?」』]*/g) ?? []).map((s) => s.trim()).filter(Boolean).flatMap((s) => { if (s.length <= max * 1.3) return [s]; const o: string[] = []; let b = ""; for (const w of s.split(/(?<=[、，,])/)) { if ((b + w).length > max && b) { o.push(b); b = w; } else b += w; } if (b) o.push(b); return o; });
}
/** 文を、文字数に比例した長さで区間に並べる */
export function spread(text: string, from: number, to: number, max: number): { t: number; end: number; text: string }[] {
  const S = capLines(text, max), w = S.map((s) => s.length + 2), sum = w.reduce((a, b) => a + b, 0) || 1; let t = from;
  return S.map((s, i) => { const d = ((to - from) * w[i]!) / sum, r = { t: +t.toFixed(2), end: +(t + d - 0.05).toFixed(2), text: s.replace(/[。、]$/, "") }; t += d; return r; });
}
export const capMax = (p: Project): number => (p.h > p.w ? 16 : 26);

/** できた声1つぶん。src は素材の id */
export interface Take { src: string; from: number; dur: number; text: string; key: string }
/** 声を場面に並べる。場面の長さを声に合わせ、必要なら字幕も付ける。渡した場面の前の吹き込みは置き換える */
export function placeTakes(p0: Project, takes: Map<string, Take[]>, o: Pick<Narr, "fit" | "cap"> = narrOf(p0)): Project {
  const b = 60 / p0.audio.bpm; let p = p0;
  p0.scenes.forEach((s, i) => {
    const T = takes.get(s.id); if (!T?.length || o.fit === "keep") return;
    const need = LEAD + T.reduce((a, x) => a + x.dur, 0) + GAP * (T.length - 1) + TAIL, beats = Math.ceil(need / b - 0.05), low = Math.ceil(((s.recipe && recipeOf(s.recipe.id)?.beats) || 6) * 0.5);
    const d = o.fit === "fit" ? Math.max(beats, low) * b : Math.max(s.dur, beats * b); if (Math.abs(d - s.dur) < 0.02) return;
    const r = retimeScene(p, i, d); p = { ...p, scenes: p.scenes.map((x, j) => (j === i ? r.scene : x)), ...(r.sfx ? { audio: { ...p.audio, sfx: [...p.audio.sfx.filter((c) => c.sc !== s.id), ...r.sfx] } } : {}) };
  });
  p = follow(p0, p);
  const gone = new Set(p.audio.voice.filter((v) => v.key && v.sc && takes.has(v.sc)).map((v) => v.id)), st = sceneStarts(p), voice: Voice[] = [], caps: Caption[] = [];
  p.scenes.forEach((s, i) => { let t = st[i]! + LEAD; for (const x of takes.get(s.id) ?? []) { const v: Voice = { id: uid("v"), src: x.src, t: +t.toFixed(3), from: x.from, dur: x.dur, text: x.text, sc: s.id, key: x.key }; voice.push(v); if (o.cap) caps.push(...spread(x.text, t, t + x.dur, capMax(p)).map((c) => ({ ...c, id: uid("t"), sc: s.id, vo: v.id }))); t += x.dur + GAP; } });
  const D = duration(p);
  return { ...p, audio: { ...p.audio, voice: [...p.audio.voice.filter((v) => !gone.has(v.id)), ...voice].sort((a, z) => a.t - z.t) }, captions: [...p.captions.filter((c) => !c.vo || !gone.has(c.vo)), ...caps].filter((c) => c.t < D).sort((a, z) => a.t - z.t) };
}

/* ---------- 書き出した音声を文に当てる ---------- */
export const allLines = (p: Project): { s: Scene; l: Line }[] => { const { cast } = narrOf(p); return p.scenes.flatMap((s) => linesOf(s.say, cast).map((l) => ({ s, l }))); };
/** AivisSpeech の「テキスト読み込み」に渡す文。1行が1つの音声になる（読点の「,」は区切りと取られるので全角にする） */
export const sheet = (p: Project): string => { const { cast } = narrOf(p); return allLines(p).map(({ l }) => { const t = spoken(l.text).replace(/,/g, "、"), c = cast[l.who]; return cast.length > 1 && c?.label ? `${c.label},${t}` : t; }).join("\r\n"); };
const plain = (t: string) => t.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
/** ファイルを文に当てる。数が同じなら順番どおり、違う時はファイル名に入っている文の頭で探す */
export function match(names: string[], L: { s: Scene; l: Line }[]): { s: Scene; text: string; line: string }[] | null {
  if (names.length === L.length) return L.map(({ s, l }) => ({ s, text: l.text, line: l.text }));
  const out: { s: Scene; text: string; line: string }[] = [], cut: { j: number; at: number }[] = []; let j = 0, at = 0;
  for (const n of names) { const k = plain(n.replace(/\.\w+$/, "").split("_").pop()!.replace(/…$/, "")).slice(0, 10); if (!k) return null; let ok = false; for (let q = j; q < L.length; q++) { const f = plain(L[q]!.l.text).indexOf(k, q === j ? at : 0); if (f >= 0) { cut.push({ j: q, at: f }); j = q; at = f + k.length; ok = true; break; } } if (!ok) return perScene(names, L); }
  cut.forEach((c, i) => { const { s, l } = L[c.j]!, nx = cut[i + 1], T = plain(l.text), a = pos(l.text, c.at), z = nx && nx.j === c.j ? pos(l.text, nx.at) : l.text.length; if (T) out.push({ s, text: l.text.slice(a, z), line: l.text }); });
  return new Set(cut.map((c) => c.j)).size === L.length ? out : null;
}
/** 記号を抜いた文の n 文字目が、元の文の何文字目か */
const pos = (t: string, n: number): number => { let k = 0; for (let i = 0; i < t.length; i++) { if (k >= n && plain(t[i]!)) return i; k += plain(t[i]!).length; } return t.length; };
const perScene = (names: string[], L: { s: Scene; l: Line }[]): { s: Scene; text: string; line: string }[] | null => { const S1 = [...new Set(L.map((x) => x.s))]; return names.length === S1.length ? S1.map((s) => { const t = L.filter((x) => x.s === s).map((x) => x.l.text).join(""); return { s, text: t, line: t }; }) : null; };

/** 場面の文字から、読み上げる文の下書きを作る。数の並びや宛先は読まない */
export function draftSay(s: Scene): string {
  const r = s.recipe && recipeOf(s.recipe.id); if (!r) return ""; const v = s.recipe!.slots, S = (k: string) => String(v[k] ?? "").replace(/\*/g, "").replace(/\n/g, "").trim(), fin = (t: string) => (t && !/[。！？!?…、]$/.test(t) ? t + "。" : t);
  if (r.id === "number") return fin(`${S("label")}、${Number(v.value)}${S("unit")}${S("note") ? (/^[がをにでと、]/.test(S("note")) ? "" : "、") + S("note") : ""}`.replace(/^、/, "")); if (r.id === "price") return fin(`${S("name")}が、${S("now")}${S("unit")}`);
  const out: string[] = [];
  for (const k of r.slots) {
    if (["url", "round", "roll", "kicker", "badge", "la", "lb", "xl", "xr", "yt", "yb", "up", "down", "center", "root", "result"].includes(k.k)) continue;
    if (k.kind === "text" || k.kind === "long") { const t = S(k.k); if (t) out.push(fin(t)); }
    else if (k.kind === "items" && Array.isArray(v[k.k])) { const L = (v[k.k] as unknown[]).map((x) => String(x).replace(/[*]/g, "").replace(/^[>$#\s]+/, "").replace(/[：:]/, "、").trim()).filter((x) => x && !/,\s*-?\d/.test(x)); if (L.length) out.push(fin(L.join("、"))); }
  }
  return out.join("\n").slice(0, 400);
}
