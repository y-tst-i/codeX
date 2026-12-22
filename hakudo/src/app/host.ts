/** 動いている場所（自分のブラウザ／Claude のアーティファクト）の違いを吸収する所 */
interface Sample { (input: string | { role: string; content: string }[] | Record<string, unknown>, o?: { onText?: (t: string) => void; signal?: AbortSignal; modelTier?: string }): Promise<{ text: string; truncated?: boolean }> }
interface ClaudeHost { use(name: string): Promise<unknown>; hot?: { snapshot(f: () => unknown): void; ready(f: (d: unknown) => void): void; data?: unknown } }
declare global { interface Window { claude?: ClaudeHost; showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<FileSystemWritableFileStream> }> } }

export const hosted = (): boolean => typeof window.claude?.use === "function";
const mem = new Map<string, Promise<unknown>>();
async function cap<T>(n: string): Promise<T | null> { if (!hosted()) return null; let p = mem.get(n); if (!p) { p = window.claude!.use(n); mem.set(n, p); p.catch(() => mem.delete(n)); } try { return (await p) as T; } catch { return null; } }

/** ファイルを保存する。失敗した時は理由を投げる */
export async function save(blob: Blob, filename: string): Promise<void> {
  const d = await cap<{ save(o: { filename: string; data: Blob }): Promise<unknown> }>("downloads");
  if (d) { await d.save({ filename, data: blob }); return; }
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
