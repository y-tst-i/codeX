import type { Recipe, Slot } from "../kit/core";
import { styleOf } from "../kit/styles";
import { AssetPick } from "./Inspector";
import { useP } from "./store";
import { Btn, Num, Pick, Row, Text, Tog } from "./ui";

interface Pair { label: string; value: number; hi?: boolean; note?: string }
const toPairs = (v: unknown): Pair[] => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? { label: x, value: 0 } : { label: String((x as Pair).label ?? ""), value: Number((x as Pair).value) || 0, ...((x as Pair).hi ? { hi: true } : {}), ...((x as Pair).note ? { note: (x as Pair).note } : {}) })) : []);
/** 型の中身だけを書き換える、かんたんな欄 */
export function SlotForm({ r, v, on }: { r: Recipe; v: Record<string, unknown>; on: (k: string, v: unknown, tag?: string) => void }) { return <div className="slots">{r.slots.map((s) => <Field key={s.k} s={s} v={v[s.k] ?? s.def} on={(x, live) => on(s.k, x, live ? "slot-" + s.k : undefined)} />)}</div>; }
function Field({ s, v, on }: { s: Slot; v: unknown; on: (v: unknown, live?: boolean) => void }) {
  const S = styleOf(useP().style);
  switch (s.kind) {
    case "text": return <Row label={s.label} wide hint={s.hint}><Text v={String(v ?? "")} label={s.label} ph={s.hint} on={(x) => on(x, true)} /></Row>;
    case "long": return <Row label={s.label} wide hint={s.hint}><Text rows={2} v={String(v ?? "")} label={s.label} ph={s.hint} on={(x) => on(x, true)} /></Row>;
    case "num": return <Row label={s.label}><Num v={Number(v) || 0} step={Number.isInteger(Number(v)) ? 1 : 0.1} label={s.label} on={(x) => on(x, true)} /></Row>;
    case "bool": return <Row label={s.label}><Tog v={!!v} on={(x) => on(x)} /></Row>;
    case "choice": return <Row label={s.label}><Pick label={s.label} v={s.k === "hero" && v !== "none" ? String((Number(v) || 0) % S.heroes.length) : String(v ?? "")} o={s.k === "hero" ? [...S.heroes.map((h, i): [string, string] => [String(i), h.replace("（模様）", "")]), ["none", "なし"]] : s.options ?? []} on={(x) => on(x)} /></Row>;
    case "image": return <Row label={s.label}><AssetPick v={typeof v === "string" ? v : undefined} on={(x) => on(x ?? "")} /></Row>;
    case "images": { const a = (Array.isArray(v) ? v : []).map(String); return <Row label={s.label} wide><div className="items">{[...a, ...(a.length < (s.max ?? 9) ? [""] : [])].map((x, i) => <div key={i}><AssetPick v={x || undefined} none={i < a.length ? "外す" : "絵を足す"} on={(q) => on(q ? (i < a.length ? a.map((y, j) => (j === i ? q : y)) : [...a, q]) : a.filter((_, j) => j !== i))} /></div>)}</div></Row>; }
    case "items": { const a = (Array.isArray(v) ? v : String(v ?? "").split("\n")).map(String); return <Row label={s.label} wide hint={s.hint}><div className="items">{a.map((x, i) => <div key={i}><Text v={x} label={`${s.label} ${i + 1}`} on={(q) => on(a.map((y, j) => (j === i ? q : y)), true)} /><Btn kind="xs" i="up" title="上へ" disabled={!i} onClick={() => { const n = [...a]; [n[i - 1], n[i]] = [n[i]!, n[i - 1]!]; on(n); }} /><Btn kind="xs" i="x" title="消す" disabled={a.length < 2} onClick={() => on(a.filter((_, j) => j !== i))} /></div>)}{a.length < (s.max ?? 8) && <Btn kind="wide" i="plus" onClick={() => on([...a, "新しい項目"])}>足す</Btn>}</div></Row>; }
    case "pairs": { const a = toPairs(v); return <Row label={s.label} wide hint={s.hint}><div className="items">{a.map((x, i) => <div key={i}><Text v={x.label} label="名前" on={(q) => on(a.map((y, j) => (j === i ? { ...y, label: q } : y)), true)} /><Num v={x.value} step={0.1} w={70} label="値" on={(q) => on(a.map((y, j) => (j === i ? { ...y, value: q } : y)), true)} /><Btn kind="xs" i="x" title="消す" disabled={a.length < 2} onClick={() => on(a.filter((_, j) => j !== i))} /></div>)}{a.length < (s.max ?? 8) && <Btn kind="wide" i="plus" onClick={() => on([...a, { label: "項目", value: 50 }])}>足す</Btn>}</div></Row>; }
  }
}
