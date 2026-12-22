import { useSyncExternalStore } from "react";
import { AIVIS_URL, AivisError, byName, speak, speakers, type Speaker, type Why } from "../audio/aivis";
import type { AssetMeta, Cast, Narr, Project } from "../engine/types";
import { allLines, fileKey, keyOf, linesOf, match, narrOf, placeTakes, reuse, spoken, spokenSpan, TELLER, type Take } from "../kit/narrate";
import { hosted } from "./host";
import { importAsset } from "./persist";
import { media, player } from "./player";
import { edit, P, toast, ui } from "./store";

/** 吹き込みの操作。AivisSpeech とのやり取りと、できた声を作品に入れる所 */
interface State { conn: "wait" | "try" | "on" | "hosted" | Why; list: Speaker[]; msg: string; run: { i: number; n: number; text: string } | null }
let S: State = { conn: "wait", list: [], msg: "", run: null }; const subs = new Set<() => void>(), set = (o: Partial<State>) => { S = { ...S, ...o }; for (const f of [...subs]) f(); };
export const useNarr = (): State => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => S);
let ab: AbortController | null = null;
export const stopRun = (): void => ab?.abort();

export async function connect(): Promise<boolean> {
  if (hosted()) { set({ conn: "hosted", msg: "" }); return false; }
  set({ conn: "try", msg: "" });
  try { const list = await speakers(AIVIS_URL); if (!list.length) throw new AivisError("bad", "AivisSpeech に声が入っていません。AivisSpeech の「音声合成モデルの管理」から声を足してください"); set({ conn: "on", list }); return true; }
  catch (e) { const x = e as AivisError; set({ conn: x.why ?? "bad", msg: x.why ? x.message : "AivisSpeech から返事がありません。もう一度押してください", list: [] }); return false; }
}

/* ---------- 声の割り当て ---------- */
const KEY = "hakudo.voice";
const last = (): Cast | null => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? "null") as Cast | null; return x && typeof x.id === "number" ? { ...TELLER, ...x, name: TELLER.name } : null; } catch { return null; } };
/** いま使う声。まだ選んでいなければ、前に使った声か、一覧の先頭 */
export function castOf(p: Project, list = S.list): Cast[] {
  const c = narrOf(p).cast; if (c.length) return c; const l = last(), hit = l && list.find((x) => x.id === l.id); if (l && (hit || !list.length)) return [l]; return list[0] ? [{ ...TELLER, id: list[0].id, label: list[0].label }] : [];
}
const withNarr = (p: Project, o: Partial<Narr>): Project => ({ ...p, audio: { ...p.audio, narr: { ...narrOf(p), cast: castOf(p), ...o } } });
export function setNarr(o: Partial<Narr>, tag?: string): void { edit("吹き込みの設定", withNarr(P(), o), tag); if (o.cast?.[0]) { try { localStorage.setItem(KEY, JSON.stringify(o.cast[0])); } catch { /* 覚えられない所ではその場限り */ } } }
export const setSay = (id: string, v: string): void => edit("読み上げる文", (p) => { const s = p.scenes.find((x) => x.id === id); if (!s) return; if (v) s.say = v; else delete s.say; }, "say" + id);

/* ---------- 吹き込む ---------- */
const short = (t: string): string => t.replace(/[\\/:*?"<>|\s]/g, "").slice(0, 14);
/** できた声を作品に入れる。使わなくなった前の声は、素材からも外す */
function put(takes: Map<string, Take[]>, made: AssetMeta[], p = P()): void {
  const ok = new Map([...takes].filter(([id, t]) => t.length && p.scenes.some((s) => s.id === id))); if (!ok.size) return;
  const q = placeTakes(p, ok), used = new Set([...q.audio.voice.map((v) => v.src), ...(q.audio.bgm ? [q.audio.bgm.src] : [])]), was = new Set(p.audio.voice.filter((v) => v.key).map((v) => v.src));
  edit("声を吹き込む", { ...q, assets: [...q.assets, ...made].filter((a, i, l) => !(was.has(a.id) && !used.has(a.id)) && l.findIndex((x) => x.id === a.id) === i && !(made.includes(a) && !used.has(a.id))) });
}
/** AivisSpeech に読ませて、場面に並べる。ids を省くと全部。変わっていない声は作り直さない */
export async function record(ids?: string[]): Promise<void> {
  if (S.run) return; if (S.conn !== "on" && !(await connect())) { ui({ panel: "sound", stab: "narr" }); return; }
  const p = withNarr(P(), {}), { cast } = narrOf(p), jobs = p.scenes.filter((s) => (!ids || ids.includes(s.id)) && linesOf(s.say, cast).length), n = jobs.reduce((a, s) => a + linesOf(s.say, cast).length, 0);
  if (!n) { toast("先に、読み上げる文を入れてください", "bad"); return; }
  ab = new AbortController(); const sig = ab.signal, takes = new Map<string, Take[]>(), done = new Map<string, Take>(), made: AssetMeta[] = []; let i = 0, fresh = 0, err: Error | null = null; set({ run: { i, n, text: "" } });
  try {
    for (const s of jobs) {
      const L: Take[] = [], no = p.scenes.indexOf(s) + 1;
      for (const l of linesOf(s.say, cast)) {
        set({ run: { i, n, text: l.text } }); const old = reuse(p, l), key = keyOf(l, cast), twin = done.get(key);
        if (twin) L.push(twin); else if (old && media.assets.has(old.src)) L.push({ src: old.src, from: old.from ?? 0, dur: old.dur ?? media.assets.get(old.src)?.meta.dur ?? 1, text: l.text, key: old.key! });
        else { const b = await speak(spoken(l.text), cast[l.who]!, AIVIS_URL, sig), m = await importAsset(new File([b], `声${no}-${L.length + 1} ${short(l.text)}.wav`, { type: "audio/wav" })), a = media.assets.get(m.id)!.pcm!; made.push(m); fresh++; const x = { src: m.id, ...spokenSpan(a.ch, a.sr), text: l.text, key }; done.set(key, x); L.push(x); }
        i++; if (sig.aborted) throw new DOMException("", "AbortError");
      }
      takes.set(s.id, L);
    }
  } catch (e) { err = e as Error; }
  set({ run: null }); ab = null; put(takes, made, withNarr(P(), { cast }));
  if (err && err.name !== "AbortError") { toast(err.message, "bad"); if (err instanceof AivisError && err.why !== "bad") set({ conn: err.why, msg: err.message }); }
  else if (takes.size) toast(err ? `途中でやめました。${takes.size}場面ぶんは入れてあります` : fresh ? `${takes.size}場面に声を入れました` : "声はもう最新です", "ok", !err && fresh > 0);
}
/** 声を試しに聞く */
export async function tryVoice(c: Cast, text = "こんにちは。この声で読み上げます。"): Promise<void> { try { const b = await speak(text, c), m = await new AudioContext().decodeAudioData(await b.arrayBuffer()); player.pause(); await player.audition({ ch: Array.from({ length: m.numberOfChannels }, (_, i) => m.getChannelData(i)), sr: m.sampleRate }); } catch (e) { toast((e as Error).message, "bad"); if (e instanceof AivisError && e.why !== "bad") set({ conn: e.why, msg: e.message }); } }
/** 場面の吹き込みを外す（文は残る） */
export const dropTakes = (id: string): void => edit("吹き込みを外す", (p) => { const g = new Set(p.audio.voice.filter((v) => v.sc === id && v.key).map((v) => v.id)); p.audio.voice = p.audio.voice.filter((v) => !g.has(v.id)); p.captions = p.captions.filter((c) => !c.vo || !g.has(c.vo)); });

/* ---------- 書き出した音声から入れる ---------- */
export async function fromFiles(fs: File[]): Promise<void> {
  const p = P(), L = allLines(p), F = byName(fs); if (!L.length) { toast("先に、読み上げる文を入れてください", "bad"); return; }
  const m = match(F.map((f) => f.name), L); if (!m) { toast(`文は${L.length}行ありますが、選んだ音声は${F.length}個で、どれがどの文か決められませんでした。1行ごとに1つの音声にして、全部まとめて選んでください`, "bad"); return; }
  ui({ busy: "音声を読み込んでいます" }); const takes = new Map<string, Take[]>(), made: AssetMeta[] = [];
  try { for (const [i, f] of F.entries()) { const a = await importAsset(f), q = media.assets.get(a.id)?.pcm; if (a.kind !== "audio" || !q) throw new Error(`「${f.name}」は音声ではないようです`); made.push(a); const x = m[i]!, T = takes.get(x.s.id) ?? []; T.push({ src: a.id, ...spokenSpan(q.ch, q.sr), text: x.text, key: fileKey(x.line) }); takes.set(x.s.id, T); } put(takes, made); toast(`${F.length}個の声を、${takes.size}場面に入れました`, "ok", true); }
  catch (e) { toast((e as Error).message, "bad"); } finally { ui({ busy: null }); }
}
