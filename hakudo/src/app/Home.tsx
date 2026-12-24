import { createElement, useEffect, useRef, useState } from "react";
import { ensureFonts } from "../engine/fonts";
import { fontNeeds } from "../engine/needs";
import { duration, sceneStarts } from "../engine/render";
import type { Project } from "../engine/types";
import { buildProject } from "../kit/build";
import { makeTemplate, TEMPLATES, type Template } from "../kit/templates";
import { NewAsk } from "./AskPanel";
import { companyNow, BrandPick } from "./BrandPanel";
import { dressUp } from "./brands";
import { mmss, SIZES, sizeLabel } from "./labels";
import { FileBtn, livePreview, Shot } from "./Library";
import { deleteProject, listProjects, open, openFile, openJson, openSaved, saveNow, type Saved } from "./persist";
import { loadProject, P, toast, ui } from "./store";
import { Btn } from "./ui";

const memo = new Map<string, Project>(), tpl = (id: string): Project => { let p = memo.get(id); if (!p) memo.set(id, (p = makeTemplate(id))); return p; };
const coverAt = (t: Template, p: Project): number => { const i = t.cover ?? 0; return (sceneStarts(p)[i] ?? 0) + (p.scenes[i]?.dur ?? 4) * 0.62; };
/** 作って開く。会社を選んであれば、その色・書体・ロゴで */
const start = async (p: Project) => { await open(p); const c = p.brand ? null : await companyNow(); if (c) try { loadProject(await dressUp(P(), c)); void ensureFonts(fontNeeds(P())); } catch (e) { toast((e as Error).message, "bad"); } void saveNow(); };
export const blank = (w: number, h: number): Project => { const p = buildProject({ name: "新しい動画", style: "swiss", w, h, bpm: 120, scenes: [{ layers: [], beats: 8, name: "場面 1", bg: "$bg" }] }); p.scenes[0]!.layers = []; return p; };

/** 見本のカード。触れると、その場で動く */
function Card({ t }: { t: Template }) {
  const p = tpl(t.id), cv = useRef<HTMLCanvasElement>(null), stop = useRef<(() => void) | null>(null), [on, set] = useState(false), at = coverAt(t, p), end = () => { stop.current?.(); stop.current = null; set(false); };
  useEffect(() => end, []); // eslint-disable-line
  const go = () => { if (stop.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return; let dead = false; stop.current = () => { dead = true; }; void ensureFonts(fontNeeds(p)).then(() => { if (dead || !cv.current) return; set(true); stop.current = livePreview(p, cv.current); }); };
  return <button type="button" className="card" onPointerEnter={(e) => { if (e.pointerType === "mouse") go(); }} onPointerLeave={end} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) go(); }} onBlur={end} onClick={() => { end(); void start(makeTemplate(t.id)); }}>
    <span className="cv" style={{ aspectRatio: `${p.w}/${p.h}` }}><Shot k={"t|" + t.id} p={() => ({ ...p, finish: p.finish })} t={at} w={p.w > p.h ? 480 : 300} ratio={p.w / p.h} alt="" /><canvas ref={cv} className={on ? "on" : ""} /></span><b>{t.name}</b><small>{t.use}</small><small>{sizeLabel(p.w, p.h)}・{mmss(duration(p))}</small></button>;
}
const ago = (t: number): string => { const m = (Date.now() - t) / 60000; return m < 1 ? "たった今" : m < 60 ? `${Math.floor(m)}分前` : m < 1440 ? `${Math.floor(m / 60)}時間前` : m < 43200 ? `${Math.floor(m / 1440)}日前` : new Date(t).toLocaleDateString("ja-JP"); };
export default function Home() {
  const [mine, setMine] = useState<Saved[]>([]), [paste, setPaste] = useState(false), [js, setJs] = useState(""), [over, setOver] = useState(false), load = () => void listProjects().then(setMine).catch(() => undefined); useEffect(load, []);
  const file = async (f: Blob) => { ui({ busy: "開いています" }); try { const n = await openFile(f); if (n.length) toast(`開きました（読めない所を${n.length}か所直しました）`); } catch (e) { toast((e as Error).message, "bad"); } finally { ui({ busy: null }); } };
  const wide = TEMPLATES.filter((t) => t.w > t.h), rest = TEMPLATES.filter((t) => t.w <= t.h);
  return <main className={"home" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (e.target === e.currentTarget) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void file(f); }}>
    <header className="hh"><Logo /><span /><Btn i="help" onClick={() => ui({ dialog: "help" })}>使い方</Btn>{createElement("claude-share")}</header>
    <section className="new"><div className="big"><h1>どんな動画を作りますか</h1><NewAsk done={async (p, notes) => { await start(p); toast(notes.length ? `作りました。${notes[0]}` : "作りました。文字や画像は、押すとそのまま直せます"); }} /><h2>会社の色・書体・ロゴ</h2><BrandPick doc={false} /></div>
      <div className="side"><h2>空の画面から</h2><div className="szs">{SIZES.slice(0, 4).map((s) => <button type="button" key={s.label} onClick={() => void start(blank(s.w, s.h))}><i style={{ width: s.w >= s.h ? 40 : (40 * s.w) / s.h, height: s.w >= s.h ? (40 * s.h) / s.w : 40 }} /><b>{s.label}</b><small>{s.use}</small></button>)}</div>
        <h2>続きから</h2><FileBtn label="ファイルを開く（.hakudo・HTML・JSON）" i="folder" accept=".hakudo,.html,.json,.zip,application/json,text/html" multiple={false} on={(f) => void file(f[0]!)} /><Btn kind="wide" i="copy" onClick={() => setPaste(!paste)}>作品データを貼り付ける</Btn>
        {paste && <><textarea className="txt" rows={4} aria-label="作品データ" placeholder="Claude のチャットなどで作った JSON を貼る" value={js} onChange={(e) => setJs(e.target.value)} /><Btn kind="wide pri" disabled={!js.trim()} onClick={async () => { try { const { readAny } = await import("../ai/any"); await openJson(JSON.stringify(readAny(js))); } catch (e) { toast((e as Error).message, "bad"); } }}>開く</Btn></>}</div></section>
    {mine.length > 0 && <section><h2>最近の作品</h2><div className="recent">{mine.slice(0, 12).map((m) => <div key={m.id} className="rc"><button type="button" onClick={() => void openSaved(m.id).catch((e) => toast((e as Error).message, "bad"))}><span className="cv" style={{ aspectRatio: "16/10" }}>{m.thumb && <img src={m.thumb} alt="" />}</span><b>{m.name}</b><small>{ago(m.at)}・{mmss(m.dur)}</small></button><Del name={m.name} on={async () => { await deleteProject(m.id); load(); }} /></div>)}</div></section>}
    <section><h2>見本から始める</h2><p className="hint">触れると動きます。開いたら、右の欄で文字を差し替えるだけで完成します。</p><div className="cards">{wide.map((t) => <Card key={t.id} t={t} />)}</div><div className="cards tall">{rest.map((t) => <Card key={t.id} t={t} />)}</div></section>
  </main>;
}
/** 消す前に一度だけ確かめる */
function Del({ on, name }: { on: () => void; name: string }) { const [a, set] = useState(false); useEffect(() => { if (!a) return; const t = setTimeout(() => set(false), 3500); return () => clearTimeout(t); }, [a]); return <Btn kind={"xs del" + (a ? " bad" : "")} i={a ? undefined : "trash"} title={`「${name}」を消す`} onClick={() => (a ? on() : set(true))}>{a ? "本当に消す" : undefined}</Btn>; }
export function Logo() { return <span className="logo"><svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 1h18v10l-7.500 7V25h-3v-7L2 11z" fill="currentColor" /></svg><b>HAKUDO</b></span>; }
