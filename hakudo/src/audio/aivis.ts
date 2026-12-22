import type { Cast } from "../engine/types";

/** 自分のパソコンで動いている AivisSpeech に、声を作ってもらう。声も文も外へは送られない */
export const AIVIS_URL = "http://127.0.0.1:10101";
export interface Speaker { id: number; name: string; style: string; label: string }
export type Why = "off" | "blocked" | "bad";
export class AivisError extends Error { constructor(readonly why: Why, m: string) { super(m); this.name = "AivisError"; } }
const OFF = "AivisSpeech につながりません。AivisSpeech のアプリを開いてから、もう一度押してください", BLOCKED = "AivisSpeech は動いていますが、この開き方のページからは使えません。「HAKUDO起動.bat」から開き直してください";

/** つながらない理由を見分ける。許しが無いページからでも、動いているかどうかだけは分かる */
async function why(base: string): Promise<AivisError> { try { await fetch(base + "/version", { mode: "no-cors", signal: AbortSignal.timeout(2500) }); return new AivisError("blocked", BLOCKED); } catch { return new AivisError("off", OFF); } }
async function call(base: string, path: string, init: RequestInit = {}): Promise<Response> {
  let r: Response; try { r = await fetch(base + path, init); } catch (e) { if ((e as Error)?.name === "AbortError") throw e; throw await why(base); }
  if (r.status === 403) throw new AivisError("blocked", BLOCKED);
  if (!r.ok) throw new AivisError("bad", `AivisSpeech が声を作れませんでした（${r.status}）${(await r.text().catch(() => "")).slice(0, 160)}`); return r;
}
/** 使える声の一覧（話し方ごと） */
export async function speakers(base = AIVIS_URL, signal: AbortSignal = AbortSignal.timeout(6000)): Promise<Speaker[]> {
  const d = (await (await call(base, "/speakers", { signal })).json()) as { name: string; styles: { name: string; id: number; type?: string }[] }[];
  return d.flatMap((s) => s.styles.filter((x) => !x.type || x.type === "talk").map((x) => ({ id: x.id, name: s.name, style: x.name, label: x.name && x.name !== "ノーマル" ? `${s.name}（${x.name}）` : s.name })));
}
/** 1文を読ませて、WAV を受け取る */
export async function speak(text: string, c: Cast, base = AIVIS_URL, signal?: AbortSignal): Promise<Blob> {
  const q = (await (await call(base, `/audio_query?text=${encodeURIComponent(text)}&speaker=${c.id}`, { method: "POST", signal })).json()) as Record<string, unknown>;
  Object.assign(q, { speedScale: c.speed, intonationScale: c.inton, tempoDynamicsScale: c.tempo, pitchScale: c.pitch, prePhonemeLength: 0.05, postPhonemeLength: 0.1 });
  const r = await call(base, `/synthesis?speaker=${c.id}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "audio/wav" }, body: JSON.stringify(q), signal }); return new Blob([await r.arrayBuffer()], { type: "audio/wav" });
}
/** WAV を波形に戻す（16・24・32bit と小数） */
export function wavPcm(b: ArrayBuffer): { ch: Float32Array[]; sr: number } {
  const v = new DataView(b), tag = (o: number) => String.fromCharCode(...new Uint8Array(b, o, 4)); if (b.byteLength < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("WAV として読めませんでした");
  let o = 12, n = 1, sr = 44100, bits = 16, float = false;
  while (o + 8 <= b.byteLength) {
    const id = tag(o), len = v.getUint32(o + 4, true), p = o + 8;
    if (id === "fmt ") { let f = v.getUint16(p, true); n = v.getUint16(p + 2, true); sr = v.getUint32(p + 4, true); bits = v.getUint16(p + 14, true); if (f === 0xfffe && len >= 26) f = v.getUint16(p + 24, true); float = f === 3; }
    else if (id === "data") {
      const w = bits / 8, k = Math.floor(Math.min(len, b.byteLength - p) / (w * n)), ch = Array.from({ length: n }, () => new Float32Array(k));
      for (let i = 0; i < k; i++) for (let c = 0; c < n; c++) { const q = p + (i * n + c) * w; ch[c]![i] = float ? v.getFloat32(q, true) : bits === 16 ? v.getInt16(q, true) / 32768 : bits === 24 ? ((v.getUint8(q) | (v.getUint8(q + 1) << 8) | (v.getInt8(q + 2) << 16)) / 8388608) : bits === 32 ? v.getInt32(q, true) / 2147483648 : 0; }
      return { ch, sr };
    }
    o = p + len + (len % 2);
  }
  throw new Error("WAV の中に音がありませんでした");
}
/** 書き出された順（ファイル名の番号）に並べる */
export const byName = <T extends { name: string }>(l: T[]): T[] => [...l].sort((a, b) => a.name.localeCompare(b.name, "ja", { numeric: true }));
/** 動画の説明欄に書く、声の表記 */
export const aivisCredit = (cast: Cast[]): string => { const n = [...new Set(cast.map((c) => c.label.replace(/（.*$/, "")).filter(Boolean))]; return n.length ? `音声：AivisSpeech（${n.join("、")}）` : ""; };
