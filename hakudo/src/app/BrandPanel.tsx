import { useEffect, useMemo, useState } from "react";
import { CORNERS, SHOWS } from "../engine/brand";
import { contrast, parseColor } from "../engine/color";
import { uid } from "../engine/rng";
import type { Brand, BrandLogo, Project } from "../engine/types";
import { brandStyle, logoMarks } from "../kit/brand";
import { buildProject } from "../kit/build";
import { STYLES, styleOf } from "../kit/styles";
import { current, deleteCompany, dressUp, listCompanies, pack, parse, readLogo, saveCompany, setCurrent, type Company } from "./brands";
import { safeName, save, saveErr } from "./host";
import { FontPick } from "./Inspector";
import { FileBtn, preview, Shot } from "./Library";
import { edit, P, toast, ui, useP, useUI } from "./store";
import { Btn, ColorBtn, Dialog, Icon, Pick, Row, Seg, Text, Tog } from "./ui";

/* 会社の色・書体・ロゴ。一度決めたら、次の動画からは選ぶだけで全部の場面に効く */
let list: Company[] = []; const subs = new Set<() => void>();
export async function reload(): Promise<Company[]> { list = await listCompanies().catch(() => []); for (const f of subs) f(); return list; }
function useCompanies(): Company[] { const [, tick] = useState(0); useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); void reload(); return () => { subs.delete(f); }; }, []); return list; }
export const companyNow = async (): Promise<Company | null> => { const id = current(); return id ? (await reload()).find((c) => c.brand.id === id) ?? null : null; };
const dots = (b: Brand): string[] => [b.colors.main, b.colors.sub, b.colors.accent].filter((q): q is string => !!q);

/** 会社を選ぶ欄。開いている作品があれば着せ替え、次に作る動画にも効かせる */
export function BrandPick({ doc }: { doc: boolean }) {
  const all = useCompanies(), p = useP(), [now, setNow] = useState(current), on = doc ? p.brand?.id ?? "" : all.some((c) => c.brand.id === now) ? now : "", lost = doc && p.brand && !all.some((c) => c.brand.id === p.brand!.id) ? p.brand : null;
  const pick = async (c: Company | null) => { setCurrent(c?.brand.id ?? ""); setNow(c?.brand.id ?? ""); if (!doc) return; try { const q = await dressUp(P(), c); edit("会社の設定", q); const n = c ? logoMarks(P()).notes : []; toast(c ? `「${c.brand.name}」の色・書体・ロゴにしました${n.length ? `。${n[0]!.replace(/（出すなら.*$/, "")}${n.length > 1 ? `（ほか${n.length - 1}場面）` : ""}。右の「場面」の「会社のロゴ」で「出す」にもできます` : ""}` : "会社の設定を外して、元の見た目に戻しました", "ok", true); } catch (e) { toast((e as Error).message, "bad"); } };
  const load = async (f: File) => { try { const c = await parse(JSON.parse(await f.text())); await saveCompany(c); await reload(); await pick(c); if (c.notes.length) toast(c.notes[0]!); } catch (e) { toast(e instanceof SyntaxError ? "会社の設定のファイルではないようです" : (e as Error).message, "bad"); } };
  return <div className="brp"><div className="brs" role="group" aria-label="会社の設定">
    <button type="button" className={on ? "" : "on"} aria-pressed={!on} onClick={() => void pick(null)}><i className="no" /><span>使わない</span></button>
    {lost && <button type="button" className="on" aria-pressed onClick={() => undefined}><i>{dots(lost).map((c) => <b key={c} style={{ background: c }} />)}</i><span>{lost.name}（この作品だけ）</span></button>}
    {all.map((c) => <span key={c.brand.id} className="brc"><button type="button" className={on === c.brand.id ? "on" : ""} aria-pressed={on === c.brand.id} onClick={() => void pick(c)}><i>{dots(c.brand).map((x) => <b key={x} style={{ background: x }} />)}</i><span>{c.brand.name}</span></button><Btn kind="xs" i="tune" title={`「${c.brand.name}」の設定を直す`} onClick={() => ui({ dialog: "brand", brand: c.brand.id })} /></span>)}
    <button type="button" className="add" onClick={() => ui({ dialog: "brand", brand: "" })}><Icon n="plus" s={15} /><span>会社の設定を作る</span></button></div>
    <FileBtn kind="xs" i="folder" label="設定のファイルを読み込む" accept=".json,application/json" multiple={false} on={(f) => void load(f[0]!)} />
    <p className="hint">{doc ? "選ぶと、この動画の全部の場面の色・書体・ロゴが変わります。手で直した所は残ります。" : "選んでおくと、ここから作る動画の全部の場面に、会社の色・書体・ロゴが入ります。"}</p></div>;
}

const SAMPLE = [{ recipe: "statement", slots: { kicker: "お知らせ", text: "新しい季節を、\n*はじめよう*。", note: "", hero: "none", v: "0" } }, { recipe: "number", slots: { label: "会員なら", value: 30, unit: "％引き", note: "アプリを見せるだけ", dec: 0 } }, { recipe: "cards", slots: { title: "できること", items: ["えらぶ：3つの中から", "ためす：その場ですぐ", "もらう：毎月とどく"] } }, { recipe: "logo", slots: { name: "", tag: "", url: "", hero: "none" } }];
const BLANK: Brand = { id: "", name: "", colors: { main: "#2f5fd0" }, fonts: {} };
export function BrandDialog() {
  const id = useUI("brand") ?? "", src = list.find((c) => c.brand.id === id), [b, setB] = useState<Brand>(() => src?.brand ?? { ...BLANK, id: uid("b") }), [files, setFiles] = useState<Company["files"]>(src?.files ?? {}), [st, setSt] = useState(() => (P().id !== "none" && P().style) || "studio"), [sure, setSure] = useState(false), [rev, setRev] = useState(0);
  const set = (f: (d: Brand) => void) => setB((o) => { const d = structuredClone(o); f(d); return d; }), L = b.logo, setL = (f: (l: BrandLogo) => void) => set((d) => { if (d.logo) f(d.logo); }), close = () => ui({ dialog: null });
  const S = styleOf(st), T = useMemo(() => brandStyle(S, b), [S, b]), k = useMemo(() => JSON.stringify([b.colors, b.fonts, b.logo, b.name, st, rev]), [b, st, rev]);
  useEffect(() => { void preview(Object.entries(files).map(([a, f]) => [a, f.blob, f.name])).then(() => setRev((n) => n + 1)); }, [files]);
  // 見本。最後の画面だけでなく、すみのロゴも見えるようにする
  const shot = (i: number): Project => { const s = SAMPLE[i]!, q = buildProject({ name: "", style: st, w: 1280, h: 720, brand: b, scenes: [{ ...s, ground: [0, 1, 0, 4][i], slots: { ...s.slots, ...(i === 3 ? { name: b.name || "会社名" } : {}) } }] }, "x"), art = [L, L?.light].flatMap((a) => (a ? [{ id: a.src, name: "ロゴ", kind: "image" as const, mime: "image/png", w: a.w, h: a.h }] : [])), show = i === 3 || L?.show === "all" || (L?.show === "ends" && i === 0); q.scenes[0]!.logo = show && L?.show !== "none"; return { ...q, assets: art, finish: [] }; };
  const logoFile = async (f: File, light: boolean) => { try { const r = await readLogo(f, light); setFiles((o) => ({ ...o, [r.art.src]: { blob: r.blob, name: r.name } })); set((d) => { if (light) { if (d.logo) d.logo.light = r.art; } else d.logo = { show: "end", at: "tr", size: 1, word: r.art.w / r.art.h > 2.2, ...(d.logo ? { show: d.logo.show, at: d.logo.at, size: d.logo.size, ...(d.logo.light ? { light: d.logo.light } : {}) } : {}), ...r.art }; }); } catch (e) { toast((e as Error).message, "bad"); } };
  const made = (): Company => ({ brand: { ...b, name: b.name.trim() || "会社" }, files: Object.fromEntries(Object.entries(files).filter(([a]) => a === L?.src || a === L?.light?.src)) });
  const done = async () => { const c = made(); try { await saveCompany(c); setCurrent(c.brand.id); await reload(); if (P().id !== "none" && document.querySelector(".ed")) { edit("会社の設定", await dressUp(P(), c)); } toast(`「${c.brand.name}」の設定を保存しました。次の動画からは、選ぶだけで使えます`); close(); } catch (e) { toast((e as Error).message || "保存できませんでした", "bad"); } };
  const file = async () => { const c = made(); try { await save(new Blob([JSON.stringify(await pack(c), null, 1)], { type: "application/json" }), safeName(c.brand.name) + ".hakudo-brand.json"); } catch (e) { const m = saveErr(e); if (m) toast(m, "bad"); } };
  const mainOn = contrast(parseColor(b.colors.main), parseColor("#ffffff")), COLS: [keyof Brand["colors"], string, string][] = [["main", "会社の色", "ロゴや看板に使っている色"], ["sub", "2つ目の色", "あれば"], ["accent", "目立たせる色", "あれば"], ["paper", "明るい地の色", "決まっていれば"], ["ink", "字の色", "決まっていれば"]];
  return <Dialog title={src ? `「${src.brand.name}」の設定` : "会社の設定を作る"} close={close} w={980} foot={<><span className="pn">{src && <Btn kind={sure ? "bad" : ""} i="trash" onClick={async () => { if (!sure) { setSure(true); return; } await deleteCompany(b.id); if (current() === b.id) setCurrent(""); await reload(); close(); toast("会社の設定を消しました。作った動画の見た目は変わりません"); }}>{sure ? "本当に消す" : "消す"}</Btn>}</span><Btn i="folder" onClick={() => void file()}>ファイルに保存（チャットで使う）</Btn><Btn kind="pri big" onClick={() => void done()}>保存して使う</Btn></>}>
    <div className="brd"><div className="brf">
      <Row label="会社の名前"><Text v={b.name} label="会社の名前" ph="例：ミツトビ" on={(v) => set((d) => { d.name = v; })} /></Row>
      <h3>色</h3>{COLS.map(([c, n, h]) => <Row key={c} label={n}><ColorBtn v={b.colors[c] ?? null} tokens={false} alpha={false} none={c !== "main"} label={n} on={(v) => set((d) => { if (v) d.colors[c] = v.slice(0, 7); else if (c !== "main") delete d.colors[c]; })} />{!b.colors[c] && <small>{h}</small>}</Row>)}
      <p className="hint">足りない色は、会社の色の濃淡で補います。{mainOn < 3 ? "この会社の色は、白い地に字を書くと読めない明るさです。字には濃い色を自動で使い、会社の色は地や形に使います。" : "字が読みにくくなる組み合わせは、自動で読める色に替えます。"}</p>
      <h3>書体</h3><Row label="見出し"><FontPick set={false} v={b.fonts.head ?? S.fonts.head} on={(f) => set((d) => { d.fonts.head = f; })} />{b.fonts.head ? <Btn i="x" kind="xs" title="作風の書体に戻す" onClick={() => set((d) => { delete d.fonts.head; })} /> : <small>作風のまま</small>}</Row><Row label="本文"><FontPick set={false} v={b.fonts.body ?? T.fonts.body} on={(f) => set((d) => { d.fonts.body = f; })} />{b.fonts.body ? <Btn i="x" kind="xs" title="おまかせに戻す" onClick={() => set((d) => { delete d.fonts.body; })} /> : <small>おまかせ</small>}</Row>
      <h3>ロゴ</h3><Row label="ロゴの絵" wide><FileBtn i="media" label={L ? files[L.src]?.name ?? "替える" : "ロゴを選ぶ（PNG・SVG）"} accept="image/*,.svg" multiple={false} on={(f) => void logoFile(f[0]!, false)} /></Row>
      {L && <>{L.back && <p className="hint">背景の付いたロゴです。同じ色（{L.back}）の札に乗せて出します。背景が透明な PNG か SVG だと、どの地にもなじみます。</p>}
        <Row label="暗い地用（あれば）" wide><FileBtn i="media" label={L.light ? files[L.light.src]?.name ?? "替える" : "白抜きなどの版を選ぶ"} accept="image/*,.svg" multiple={false} on={(f) => void logoFile(f[0]!, true)} />{L.light && <Btn i="x" kind="xs" title="暗い地用を外す" onClick={() => setL((l) => { delete l.light; })} />}</Row>
        <Row label="出す場面"><Pick v={L.show} o={SHOWS} label="ロゴを出す場面" on={(v) => setL((l) => { l.show = v; })} /></Row>
        {L.show !== "none" && <><Row label="すみの位置"><Seg v={L.at} label="ロゴの位置" o={CORNERS} on={(v) => setL((l) => { l.at = v; })} /></Row><Row label="すみの大きさ"><Seg v={L.size < 0.9 ? "s" : L.size > 1.15 ? "l" : "m"} label="ロゴの大きさ" o={[["s", "小"], ["m", "中"], ["l", "大"]]} on={(v) => setL((l) => { l.size = v === "s" ? 0.8 : v === "l" ? 1.3 : 1; })} /></Row></>}
        <Row label="社名" wide><Tog v={L.word} on={(v) => setL((l) => { l.word = v; })}>ロゴの中に社名が入っている（最後の画面で名前を重ねて書かない）</Tog></Row>
        <p className="hint">ロゴの形と色は変えません。まわりには必ず余白を取り、地の色に沈む時だけ、下に札を敷くか、暗い地用の版に替えます。字と重なる場面では出しません。</p></>}
    </div>
    <div className="brv"><Row label="見本の作風"><Pick v={st} o={STYLES.map((s) => [s.id, s.label] as [string, string])} label="見本の作風" on={setSt} /></Row>
      <div className="brg">{SAMPLE.map((_, i) => <Shot key={i} k={`br|${i}|${k}`} ratio={16 / 9} t={i === 3 ? 3 : 2.6} w={480} p={() => shot(i)} alt={["ひとこと", "数字", "札", "最後の画面"][i]} />)}</div>
      <div className="brw" aria-label="作風での色の当てはめ">{(["bg", "fg", "a", "b", "c", "d"] as const).map((c, i) => <span key={c}><i style={{ background: T.palette[c] }} />{["地", "字", "主役", "2色目", "3色目", "4色目"][i]}</span>)}</div></div></div></Dialog>;
}
