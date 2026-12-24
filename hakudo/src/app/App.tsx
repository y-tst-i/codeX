import { useEffect, useRef, useState } from "react";
import Stage from "./Stage";
import Timeline from "./Timeline";
import Inspector from "./Inspector";
import Library, { Rail } from "./Library";
import Home, { Logo } from "./Home";
import { BrandDialog } from "./BrandPanel";
import { AceDialog, CaptionsDialog, EaseDialog, HelpDialog } from "./Dialogs";
import ExportDialog, { saveStill } from "./ExportDialog";
import { copySel, curScene, duplicateScene, duplicateSel, eachSel, nudgeOrder, paste, removeSel, rides, selectAll, setSize, splitScene, writeNum } from "./commands";
import { copy, safeName, save } from "./host";
import { SIZES, sizeLabel, tc } from "./labels";
import { packFile, saveNow } from "./persist";
import { player } from "./player";
import { canRedo, canUndo, duration, edit, findLayer, P, redo, sceneStarts, seal, time, toast, U, ui, undo, useP, useTime, useUI } from "./store";
import { val } from "../engine/ease";
import { Btn, Icon, Menu, Pick, Text } from "./ui";

export const useMq = (q: string): boolean => { const [m, set] = useState(() => matchMedia(q).matches); useEffect(() => { const x = matchMedia(q), f = () => set(x.matches); f(); x.addEventListener("change", f); return () => x.removeEventListener("change", f); }, [q]); return m; };
export async function saveFile(): Promise<void> { const p = P(); try { await save(await packFile(p), safeName(p.name) + ".hakudo"); toast("ファイルに保存しました"); } catch (e) { if ((e as Error).name !== "AbortError") toast((e as Error).message || "保存をやめました", "bad"); } }
const goHome = async () => { player.pause(); await saveNow(); ui({ view: "home", sel: null, dialog: null }); };

function Top({ slim }: { slim: boolean }) {
  const p = useP(), saved = useUI("saved"), [menu, setMenu] = useState(false), mb = useRef<HTMLButtonElement>(null), si = SIZES.findIndex((s) => s.w === p.w && s.h === p.h);
  return <header className="top"><button type="button" className="hm" title="ホームへ戻る" aria-label="ホームへ戻る" onClick={() => void goHome()}><Logo /></button>
    <div className="nm"><Text v={p.name} label="作品の名前" on={(v, live) => { if (live) edit("作品の名前", (d) => { d.name = v; }, "nm"); else seal(); }} />{!slim && <small className={saved}>{saved === "saved" ? "保存済み" : saved === "saving" ? "保存中…" : "自動保存できません"}</small>}</div>
    <div className="ud"><Btn i="undo" title="元に戻す（Ctrl+Z）" disabled={!canUndo()} onClick={undo} /><Btn i="redo" title="やり直す（Ctrl+Shift+Z）" disabled={!canRedo()} onClick={redo} /></div>
    {!slim && <Pick label="画面の形" v={si} o={[...SIZES.map((s, k) => [k, s.label] as [number, string]), ...(si < 0 ? [[-1, sizeLabel(p.w, p.h)] as [number, string]] : [])]} on={(k) => { const s = SIZES[k]; if (s) setSize(s.w, s.h); }} />}
    <span className="gap" /><button type="button" ref={mb} className="btn ic" title="メニュー" aria-label="メニュー" onClick={() => setMenu(!menu)}><Icon n="dots" /></button><Btn kind="pri" i="export" onClick={() => ui({ dialog: "export" })}>書き出し</Btn>
    {menu && <Menu at={mb} close={() => setMenu(false)} w={260} items={[{ label: "ファイルに保存（素材も入る）", key: "⌘S", i: "folder", on: () => void saveFile() }, { label: "いまの画面を画像で保存", i: "media", on: () => void saveStill() }, { label: "作品データをコピー", i: "copy", on: async () => { toast((await copy(JSON.stringify(P()))) ? "作品データ（JSON）をコピーしました" : "コピーできませんでした", "ok"); } }, "-", ...(slim ? SIZES.slice(0, 4).map((s) => ({ label: `画面を「${s.label}」に`, i: s.w === p.w && s.h === p.h ? "check" : undefined, on: () => setSize(s.w, s.h) })) : []), ...(slim ? ["-" as const] : []), { label: "使い方とショートカット", key: "?", i: "help", on: () => ui({ dialog: "help" }) }, { label: "ホームへ戻る", i: "home", on: () => void goHome() }]} />}</header>;
}
function Transport({ slim, solo, setSolo }: { slim: boolean; solo: boolean; setSolo: (v: boolean) => void }) {
  const p = useP(), playing = useUI("playing"), loop = useUI("loop"), quality = useUI("quality"), zoom = useUI("zoom"), snap = useUI("snap"), auto = useUI("autoKey"), safe = useUI("safe"), grid = useUI("grid"), t = useTime(24), D = duration(p), st = sceneStarts(p), [vol, setVol] = useState(player.volume), prev = () => { const i = curScene(); player.seek(t - st[i]! < 0.4 && i > 0 ? st[i - 1]! : st[i]!); }, next = () => { const i = curScene(); player.seek(st[i + 1] ?? D); };
  return <div className="tp" data-playing={playing || undefined}><div className="tl0"><Btn i="magnet" title="拍や端に吸い付ける" on={snap} onClick={() => ui({ snap: !snap })} />{!slim && <Btn kind="ak" i="key" title="自動キー：動かした時に、いまの時刻のキーとして残す" on={auto} onClick={() => ui({ autoKey: !auto })} />}{!slim && <><Btn i="safe" title="文字を置いてよい範囲" on={safe} onClick={() => ui({ safe: !safe })} /><Btn i="grid" title="3分割の線" on={grid} onClick={() => ui({ grid: !grid })} /></>}</div>
    <div className="pl"><Btn i="prev" title="前の場面へ" onClick={prev} /><button type="button" className="btn play" title={playing ? "止める（スペース）" : "再生（スペース）"} aria-label={playing ? "止める" : "再生"} onClick={() => player.toggle()}><Icon n={playing ? "pause" : "play"} s={22} /></button><Btn i="next" title="次の場面へ" onClick={next} /><span className="tc" aria-live="off"><b>{tc(t, p.fps)}</b><small>{tc(D, p.fps)}</small></span><Btn i="loop" title={loop ? "くり返しをやめる" : "いまの場面をくり返す"} on={!!loop} onClick={() => { if (loop) ui({ loop: null }); else { const i = curScene(); ui({ loop: [st[i]!, st[i]! + p.scenes[i]!.dur] }); } }} /></div>
    <div className="tr0">{!slim && <><span className="vol"><Icon n="vol" s={16} /><input type="range" className="rng" aria-label="聞く音量（書き出しには関係しません）" min={0} max={1} step={0.01} value={vol} style={{ "--p": `${vol * 100}%` } as React.CSSProperties} onChange={(e) => { const v = Number(e.target.value); setVol(v); player.setVolume(v); }} /></span><Pick label="見る時の細かさ" v={quality} o={[["auto", "画質 自動"], ["full", "画質 そのまま"], ["half", "画質 1/2"], ["third", "画質 1/3"]]} on={(v) => ui({ quality: v })} /><Pick label="拡大" v={zoom} o={[[0, "全体を表示"], [0.25, "25%"], [0.5, "50%"], [1, "100%"], [2, "200%"], ...([0, 0.25, 0.5, 1, 2].includes(zoom) ? [] : [[zoom, Math.round(zoom * 100) + "%"] as [number, string]])]} on={(v) => ui({ zoom: v })} /></>}<Btn i={solo ? "x" : "full"} title={solo ? "編集に戻る（P）" : "画面だけにして見る（P）"} on={solo} onClick={() => setSolo(!solo)} /></div></div>;
}
function Toast() { const t = useUI("toast"); return <div className="toasts" aria-live="polite">{t && <div key={t.id} className={"toast " + t.kind}><span>{t.text}</span>{t.undo && <Btn kind="xs" onClick={() => { undo(); }}>元に戻す</Btn>}<Btn kind="xs" i="x" title="閉じる" onClick={() => ui({ toast: null })} /></div>}</div>; }

function keysOn(setSolo: (f: (v: boolean) => boolean) => void) {
  return (e: KeyboardEvent) => {
    if (U().view !== "edit" || U().dialog) return; const t = e.target as HTMLElement, typing = t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === "INPUT" && !["range", "checkbox"].includes((t as HTMLInputElement).type)); if (typing) return;
    const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), s = U().sel, go = (f: () => void) => { e.preventDefault(); f(); };
    if (m) { if (k === "z") return go(e.shiftKey ? redo : undo); if (k === "y") return go(redo); if (k === "c") { if (!getSelection()?.toString()) return go(() => copySel()); return; } if (k === "x") return go(() => copySel(true)); if (k === "v") return go(paste); if (k === "d") return go(() => { if (s?.kind === "scene") duplicateScene(P().scenes.findIndex((x) => x.id === s.id)); else duplicateSel(); }); if (k === "a") return go(selectAll); if (k === "s") return go(() => void saveFile()); if (k === "e") return go(() => ui({ dialog: "export" })); if (k === "0") return go(() => ui({ zoom: 0 })); return; }
    if (e.key === " " || e.code === "Space") { if (t.tagName === "BUTTON" && t.matches(":focus-visible")) return; return go(() => player.toggle()); }
    if (e.key.startsWith("Arrow")) {
      if (s?.kind === "layer" && s.ids.length) { const n = e.shiftKey ? 10 : 1, dx = k === "arrowleft" ? -n : k === "arrowright" ? n : 0, dy = k === "arrowup" ? -n : k === "arrowdown" ? n : 0; const free = new Set(s.ids.filter((id) => !findLayer(P(), id)?.l.locked)); return go(() => eachSel("少し動かす", (l, p) => { if (l.locked || rides(p, l, free)) return; const f = findLayer(p, l.id)!, q = time() - f.at - (l.start ?? 0); if (dx) writeNum(l, "x", val(l.x, q, p.w / 2) + dx, q); if (dy) writeNum(l, "y", val(l.y, q, p.h / 2) + dy, q); }, "nudge")); }
      if (k === "arrowleft" || k === "arrowright") return go(() => player.step((k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 10 : 1)));
      return go(() => { const st = sceneStarts(P()), i = Math.max(0, Math.min(st.length - 1, curScene() + (k === "arrowup" ? -1 : 1))); player.seek(st[i]!); });
    }
    switch (e.key) {
      case ",": case "，": case "<": return go(() => player.step(e.shiftKey ? -10 : -1)); case ".": case "．": case ">": return go(() => player.step(e.shiftKey ? 10 : 1));
      case "Home": return go(() => player.seek(0)); case "End": return go(() => player.seek(duration(P())));
      case "Delete": case "Backspace": return go(removeSel); case "Escape": return go(() => { ui({ sel: null, key: null }); setSolo(() => false); });
      case "[": return go(() => nudgeOrder(-1)); case "]": return go(() => nudgeOrder(1)); case "{": return go(() => nudgeOrder("bottom")); case "}": return go(() => nudgeOrder("top"));
      case "s": return go(splitScene); case "p": return go(() => setSolo((v) => !v)); case "?": return go(() => ui({ dialog: "help" }));
      case "i": return go(() => ui({ loop: [time(), Math.max(time() + 0.1, U().loop?.[1] ?? duration(P()))] })); case "o": return go(() => ui({ loop: [Math.min(U().loop?.[0] ?? 0, time() - 0.1 > 0 ? time() - 0.1 : 0), time()] }));
    }
  };
}
function Editor() {
  const wide = useMq("(min-width:1080px)"), slim = useMq("(max-width:719px)"), panel = useUI("panel"), insp = useUI("insp"), sel = useUI("sel"), tlH = useUI("tlH"), [solo, setSolo] = useState(false), [sheet, setSheet] = useState(false), drag = useRef<{ y: number; h: number } | null>(null);
  useEffect(() => { const f = keysOn(setSolo); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  useEffect(() => { if (!wide && !slim && sel && U().panel) ui({ panel: null }); }, [sel]); // eslint-disable-line
  useEffect(() => { if (slim && U().panel) ui({ panel: null }); }, [slim]);
  useEffect(() => { if (panel) setSheet(false); }, [panel]);
  const showInsp = !solo && (wide ? insp : slim ? sheet : !panel), showLib = !solo && !!panel, H = slim ? Math.min(tlH, 210) : tlH;
  return <div className={"ed" + (slim ? " slim" : wide ? " wide" : " mid") + (solo ? " solo" : "")}><Top slim={slim} />
    <div className="mainrow">{!solo && !slim && <Rail />}{showLib && <Library />}<div className="cen"><Stage /><Transport slim={slim} solo={solo} setSolo={setSolo} /></div>{showInsp && <aside className="ins" aria-label="設定">{slim && <Btn kind="shut" i="x" title="閉じる" onClick={() => setSheet(false)} />}<Inspector /></aside>}</div>
    {!solo && <><div className="split" role="separator" aria-orientation="horizontal" aria-label="タイムラインの高さ" tabIndex={0} onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); ui({ tlH: Math.max(150, Math.min(innerHeight * 0.65, U().tlH + (e.key === "ArrowUp" ? 16 : -16))) }); } }} onPointerDown={(e) => { drag.current = { y: e.clientY, h: H }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { const d = drag.current; if (d) ui({ tlH: Math.max(150, Math.min(innerHeight * 0.65, d.h + d.y - e.clientY)) }); }} onPointerUp={() => { drag.current = null; }} /><div className="tlw" style={{ height: H }}><Timeline /></div></>}
    {!solo && slim && <div className="bar0"><Rail /><button type="button" className={"setb" + (sheet ? " on" : "")} aria-pressed={sheet} onClick={() => { ui({ panel: null }); setSheet(!sheet); }}><Icon n="tune" s={21} /><span>設定</span></button></div>}</div>;
}
const Dialogs = () => { const d = useUI("dialog"); return d === "export" ? <ExportDialog /> : d === "help" ? <HelpDialog /> : d === "ace" ? <AceDialog /> : d === "captions" ? <CaptionsDialog /> : d === "ease" ? <EaseDialog /> : d === "brand" ? <BrandDialog /> : null; };
export default function App() { const v = useUI("view"), busy = useUI("busy"); return <>{v === "home" ? <Home /> : <Editor />}<Dialogs /><Toast />{busy && <div className="busy" role="status"><span className="spin" />{busy}</div>}</>; }
