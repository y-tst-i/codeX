import { zipSync } from "fflate";
/** 動いている場所（自分のブラウザ／Claude のアーティファクト）の違いを吸収する所 */
interface Sample { (input: string | { role: string; content: string }[] | Record<string, unknown>, o?: { onText?: (u: { text: string; delta: string }) => void; signal?: AbortSignal; modelTier?: string; cache?: boolean }): Promise<{ text: string; truncated?: boolean }> }
interface ClaudeHost { use(name: string): Promise<unknown>; hot?: { snapshot(f: () => unknown): void; ready(f: (d: unknown) => void): void; data?: unknown } }
declare global { interface Window { claude?: ClaudeHost; showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<FileSystemWritableFileStream> }> } }

export const hosted = (): boolean => typeof window.claude?.use === "function";
const mem = new Map<string, Promise<unknown>>();
async function cap<T>(n: string): Promise<T | null> { if (!hosted()) return null; let p = mem.get(n); if (!p) { p = window.claude!.use(n); mem.set(n, p); p.catch(() => mem.delete(n)); } try { return (await p) as T; } catch { return null; } }

const WHY: Record<string, string> = { declined: "保存をやめました", rate_limited: "保存の確認が続いています。少し待ってからもう一度押してください", too_large: "ファイルが大きすぎて、ここでは保存できません。大きさか画質を下げて書き出してください", host_unavailable: "このアプリでは保存できません。パソコンかブラウザで開いてください" };
/** Claude の中で保存できる種類（ほかは zip に入れて渡す） */
const OK = /\.(gif|png|jpe?g|webp|mp4|webm|txt|json|csv|html|svg|zip)$/i;
/** ファイルを保存する。失敗した時は理由を投げる */
export async function save(blob: Blob, filename: string): Promise<void> {
  const d = await cap<{ save(o: { filename: string; data: Blob }): Promise<unknown> }>("downloads");
  if (d) {
    let data = blob, name = filename;
    if (/\.hakudo$/i.test(name)) name = name.replace(/\.hakudo$/i, ".zip"); // 中身はもともと zip。そのまま開き直せる
    else if (!OK.test(name)) { data = new Blob([zipSync({ [name]: [new Uint8Array(await blob.arrayBuffer()), { level: 0 }] }) as BlobPart]); name = name.replace(/\.[^.]+$/, "") + ".zip"; }
    try { await d.save({ filename: name, data }); return; } catch (e) { const x = new Error(WHY[(e as { code?: string })?.code ?? ""] ?? "ここでは保存できませんでした。ページを読み込み直すか、ブラウザで開いてください"); if ((e as { code?: string })?.code === "declined") x.name = "AbortError"; throw x; }
  }
  if (hosted()) throw new Error("このページでは保存の許可がありません");
  const a = document.createElement("a"), u = URL.createObjectURL(blob);
  a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60_000);
}
/** 保存先を先に選んでもらい、直接書き込む（大きな動画用）。使えなければ null */
export async function pickSink(name: string, mime: string, ext: string): Promise<FileSystemWritableFileStream | null> {
  if (hosted() || !window.showSaveFilePicker || window.top !== window) return null;
  const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "動画", accept: { [mime]: ["." + ext] } }] });
  return h.createWritable();
}
export const canPick = (): boolean => !hosted() && !!window.showSaveFilePicker && window.top === window;
export const sampler = (): Promise<Sample | null> => cap<Sample>("sample");
export const safeName = (s: string): string => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 60) || "hakudo";
export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const a = document.createElement("textarea"); a.value = text; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand("copy"); } catch { ok = false; } a.remove(); return ok;
  }
}
/** 保存できなかった時に知らせる文。自分で断った時は知らせない */
export const saveErr = (e: unknown): string | null => ((e as Error)?.name === "AbortError" ? null : (e as Error)?.message || "保存できませんでした");
