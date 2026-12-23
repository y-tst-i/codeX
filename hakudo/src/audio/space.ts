/** ACE-Step の公式デモ（Hugging Face）に、画面を開かずに曲を頼む。モデルは v1.5 XL。送るのは曲の指示だけ */
export const SPACE = "https://ace-music-ace-step-v1-5.hf.space";
export const XL = "acestep-v15-xl-turbo";
export type Fail = "busy" | "off" | "changed" | "bad";
export class SpaceError extends Error { constructor(readonly why: Fail, m: string) { super(m); this.name = "SpaceError"; } }
export interface Order { caption: string; lyrics: string; bpm: number; key: string; duration: number; n?: number; seed?: number }
interface Param { label: string; parameter_name?: string; parameter_default?: unknown; type: { enum?: unknown[] } }
/** デモの欄の並びは変わることがあるので、番号ではなく名前で当てはめる。XL が選べなくなっていたら、別のモデルでは作らない */
export function fillForm(ps: Param[], o: Order): unknown[] {
  const want: [RegExp, unknown, boolean][] = [[/^selected_model$/, XL, true], [/^generation_mode$/, "custom", true], [/^prompt$/i, o.caption, true], [/^lyrics$/i, o.lyrics, true], [/^bpm/i, o.bpm, true], [/^key signature/i, o.key, true], [/^time signature/i, "4", false], [/^audio duration/i, o.duration, true], [/^batch size$/i, o.n ?? 2, false], [/^random seed$/i, o.seed === undefined, false], [/^seed$/i, String(o.seed ?? -1), false], [/^audio format$/i, "mp3", false]];
  const v: unknown[] = ps.map((p) => p.parameter_default ?? null);
  for (const [re, x, must] of want) {
    const i = ps.findIndex((p) => re.test(p.parameter_name ?? "") || re.test(p.label)), ok = i >= 0 && (!ps[i]!.type.enum || ps[i]!.type.enum!.includes(x));
    if (ok) v[i] = x; else if (must) throw new SpaceError("changed", x === XL ? "公式デモで v1.5 XL が選べなくなっています" : "公式デモの作りが変わっていて、曲を頼めませんでした");
  }
  return v;
}
interface FileRef { url?: string; path?: string }
const files = (x: unknown): FileRef[] => (Array.isArray(x) ? x.flatMap(files) : x && typeof x === "object" ? (typeof (x as FileRef).path === "string" && /\.(mp3|flac|wav)$/i.test((x as FileRef).path!) ? [x as FileRef] : Object.values(x).flatMap(files)) : []);
/** 少しずつ届く返事（SSE）を、終わりまで読む */
async function* events(r: Response): AsyncGenerator<{ event: string; data: string }> {
  let b = ""; const d = new TextDecoder(); for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) { b += d.decode(c, { stream: true }); for (let i = b.indexOf("\n\n"); i >= 0; i = b.indexOf("\n\n")) { const m = b.slice(0, i); b = b.slice(i + 2); yield { event: /^event: (.*)$/m.exec(m)?.[1] ?? "", data: [...m.matchAll(/^data: ?(.*)$/gm)].map((x) => x[1]).join("\n") }; } }
}
export async function compose(o: Order, opt: { token?: string; base?: string; on?: (s: string) => void; ms?: number } = {}): Promise<Uint8Array[]> {
  const B = opt.base ?? SPACE, H: Record<string, string> = opt.token ? { authorization: `Bearer ${opt.token}` } : {}, sig = AbortSignal.timeout(opt.ms ?? 540000);
  const go = async (u: string, i: RequestInit = {}): Promise<Response> => { let r: Response; try { r = await fetch(u, { ...i, headers: { ...H, ...(i.headers as Record<string, string>) }, signal: sig }); } catch (e) { throw new SpaceError("off", (e as Error).name === "TimeoutError" ? "公式デモの返事が遅すぎたので止めました" : "公式デモにつながりませんでした"); } if (!r.ok) throw new SpaceError(r.status === 429 ? "busy" : "off", `公式デモが応じませんでした（${r.status}）`); return r; };
  const info = (await (await go(`${B}/gradio_api/info`)).json()) as { named_endpoints?: Record<string, { parameters: Param[] }> }, ep = info.named_endpoints?.["/generation_wrapper"]; if (!ep) throw new SpaceError("changed", "公式デモの作りが変わっていて、曲を頼めませんでした");
  const { event_id } = (await (await go(`${B}/gradio_api/call/generation_wrapper`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: fillForm(ep.parameters, o) }) })).json()) as { event_id: string };
  opt.on?.("曲を作っています（1〜3分）"); let got = new Map<string, FileRef>();
  try {
    for await (const e of events(await go(`${B}/gradio_api/call/generation_wrapper/${event_id}`))) {
      if (e.event === "error") throw new SpaceError(/quota|limit|GPU/i.test(e.data) ? "busy" : "bad", /quota|limit/i.test(e.data) ? "公式デモの無料枠を使い切っています" : `公式デモで曲を作れませんでした${e.data && e.data !== "null" ? `：${e.data.slice(0, 200)}` : "（混んでいるか、無料枠が切れている時に起きます）"}`);
      if (e.event === "generating" || e.event === "complete") { let x: unknown; try { x = JSON.parse(e.data); } catch { continue; } const f = files(x); if (f.length) got = new Map(f.map((y) => [y.path!.split("/").pop()!, y])); if (e.event === "complete") break; }
    }
  } catch (e) { if (e instanceof SpaceError) throw e; throw new SpaceError("off", "公式デモとの通信が途中で切れました"); }
  if (!got.size) throw new SpaceError("bad", "公式デモから曲が返ってきませんでした");
  return Promise.all([...got.values()].map(async (f) => new Uint8Array(await (await go(f.url?.startsWith(B) ? f.url : `${B}/gradio_api/file=${f.path}`)).arrayBuffer())));
}
