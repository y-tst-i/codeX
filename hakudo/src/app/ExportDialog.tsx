import { useEffect, useMemo, useRef, useState } from "react";
import { bitrateOf, encoders, exportProject, FORMATS, sizeOf, still, type ExportResult, type Format } from "../export/export";
import { resizeProject } from "../kit/edit";
import type { Project } from "../engine/types";
import { curScene } from "./commands";
import { canPick, hosted, pickSink, safeName, save, saveErr } from "./host";
import { mmss, SIZES, sizeLabel } from "./labels";
import { media, mixer, player } from "./player";
import { duration, P, sceneStarts, time, toast, ui, useP, useUI } from "./store";
import { Btn, Dialog, Pick, Row, Seg, Tog } from "./ui";

interface Done extends ExportResult { name: string; url?: string; label: string; sec: number }
const MIME: Record<Format, [string, string]> = { mp4: ["video/mp4", "mp4"], webm: ["video/webm", "webm"], alpha: ["video/webm", "webm"], png: ["application/zip", "zip"], gif: ["image/gif", "gif"], wav: ["audio/wav", "wav"] };
const bytes = (n: number): string => (n > 1e9 ? (n / 1e9).toFixed(2) + " GB" : n > 1e6 ? (n / 1e6).toFixed(n > 1e7 ? 0 : 1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
const wait = (s: number): string => (s < 60 ? `${Math.max(1, Math.round(s))}秒` : `${Math.floor(s / 60)}分${Math.round((s % 60) / 5) * 5}秒`);
/** 絵を描いている部品の名前。遅い時に、画面の部品が使われているかを見分けるため */
const gpuName = (): string => { const g = player.R?.g.gl, e = g?.getExtension("WEBGL_debug_renderer_info"), n = g && e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ""; return /swiftshader|software|basic render/i.test(n) ? "計算だけで描画" : (/ANGLE \([^,]+, ([^,(]+)/.exec(n)?.[1] ?? n).trim().slice(0, 48) || "不明"; };
const RES: [number, string][] = [[720, "720p（軽い）"], [1080, "1080p（標準）"], [1440, "1440p"], [2160, "4K"]];
export async function saveStill(): Promise<void> { ui({ busy: "静止画を作っています" }); try { const p = P(); await save(await still(p, media, time(), 1, "image/png"), `${safeName(p.name)}_${time().toFixed(2)}.png`); } catch (e) { const m = saveErr(e); if (m) toast(m, "bad"); } finally { ui({ busy: null }); } }

export default function ExportDialog() {
  const p = useP(), loop = useUI("loop"), [f, setF] = useState<Format>("mp4"), short = Math.min(p.w, p.h), [res, setRes] = useState(RES.some(([r]) => r === short) ? short : 1080), [fps, setFps] = useState(p.fps), [blur, setBlur] = useState(1), [q, setQ] = useState(2), [rg, setRg] = useState<"all" | "loop" | "scene">("all"), [tp, setTp] = useState(true), [more, setMore] = useState<number[]>([]), [run, setRun] = useState<{ r: number; note: string; i: number; n: number; t0: number } | null>(null), [done, setDone] = useState<Done[]>([]), [err, setErr] = useState(""), [av, setAv] = useState<{ avc: boolean } | null>(null), ab = useRef<AbortController | null>(null);
  const D = duration(p), si = curScene(), st = sceneStarts(p)[si] ?? 0, range: [number, number] | undefined = rg === "loop" && loop ? loop : rg === "scene" ? [st, st + p.scenes[si]!.dur] : undefined, len = range ? range[1] - range[0] : D, scale = f === "gif" ? Math.min(1, 480 / short) * (res >= 1080 ? 1.5 : 1) : res / short, [w, h] = sizeOf(p, scale), vid = f !== "wav";
  useEffect(() => { player.pause(); void encoders(1920, 1080).then((v) => setAv({ avc: v.avc > 0 })); }, []);
  useEffect(() => { if (f === "gif" && fps > 25) setFps(20); if (f !== "gif" && fps === 20) setFps(p.fps); }, [f]); // eslint-disable-line
  useEffect(() => () => done.forEach((d) => d.url && URL.revokeObjectURL(d.url)), [done]);
  useEffect(() => { if (!run) return; const g = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", g); return () => removeEventListener("beforeunload", g); }, [!run]); // eslint-disable-line
  const est = useMemo(() => (f === "wav" ? len * 48000 * 4 : f === "png" ? len * fps * w * h * 0.9 : f === "gif" ? len * fps * w * h * 0.35 : (len * (bitrateOf(w, h, fps, q) * 1.06 + 192e3)) / 8), [f, len, fps, w, h, q]);
  const go = async () => {
    setErr(""); setDone([]); const c = new AbortController(); ab.current = c; const jobs: [Project, string][] = [[p, sizeLabel(p.w, p.h)], ...(vid ? more : []).map((k): [Project, string] => [resizeProject(p, SIZES[k]!.w, SIZES[k]!.h), SIZES[k]!.label])], out: Done[] = [], [mime, ext] = MIME[f]; let sink: FileSystemWritableFileStream | null = null;
    try {
      if (jobs.length === 1 && canPick() && (f === "mp4" || f === "webm") && est > 4e8) { try { sink = await pickSink(`${safeName(p.name)}.${ext}`, mime, ext); } catch { return; } }
      for (let i = 0; i < jobs.length; i++) {
        const [pr, label] = jobs[i]!, t0 = Date.now(); setRun({ r: 0, note: "準備しています", i, n: jobs.length, t0 });
        const w0 = performance.now(), r = await exportProject({ project: pr, media, format: f, scale: f === "gif" ? scale : res / Math.min(pr.w, pr.h), fps, blur, shutter: 180, quality: q, range, transparent: f === "alpha" || (f === "png" && tp), mix: () => mixer.mix(pr), signal: c.signal, ...(sink ? { sink } : {}), onProgress: (x, note) => setRun((o) => (o ? { ...o, r: x, note: note ?? o.note } : o)) });
        const name = `${safeName(p.name)}${jobs.length > 1 ? "_" + label.replace(/[^\d:x×]/g, "").replace(":", "x") : ""}.${r.ext}`; out.push({ ...r, name, label, sec: (performance.now() - w0) / 1000, ...(r.blob ? { url: URL.createObjectURL(r.blob) } : {}) }); setDone([...out]);
        if (r.blob && !hosted()) await save(r.blob, name);
      }
    } catch (e) { if ((e as Error).name !== "AbortError") { console.error(e); setErr(`書き出せませんでした：${(e as Error).message}`); } try { await sink?.abort(); } catch { /* 済み */ } } finally { setRun(null); ab.current = null; }
  };
  const close = () => { if (run) return; ui({ dialog: null }); }, total = run ? (run.i + run.r) / run.n : 0, left = run && run.r > 0.03 ? ((Date.now() - run.t0) / run.r) * (1 - run.r) / 1000 : 0;
  return <Dialog title="書き出し" close={close} w={760} foot={run ? <><div className="prog" role="progressbar" aria-valuenow={Math.round(total * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="書き出しの進み具合"><i style={{ width: `${total * 100}%` }} /></div><span className="pn">{run.n > 1 && `${run.i + 1}/${run.n}本目・`}{Math.round(total * 100)}%{left > 2 && `・あと約${wait(left)}`}<small>{run.note}</small></span><Btn onClick={() => ab.current?.abort()}>中止</Btn></> : <><span className="pn">{vid ? `${w}×${h}・${fps}コマ・${mmss(len)}` : mmss(len)}<small>目安 {bytes(est)}</small></span><Btn kind="pri big" i="export" onClick={() => void go()}>{done.length ? "もう一度書き出す" : "書き出す"}</Btn></>}>
    <fieldset className="exp" disabled={!!run}><div className="fm" role="radiogroup" aria-label="形式">{FORMATS.map((x) => <button type="button" role="radio" aria-checked={f === x.id} key={x.id} className={f === x.id ? "on" : ""} onClick={() => setF(x.id)}><b>{x.label}</b><small>{x.note}</small></button>)}</div>
      <div className="fs">{vid && <>
        <Row label="大きさ"><Pick v={res} o={[...RES, ...(RES.some(([r]) => r === short) ? [] : [[short, `そのまま（${short}）`] as [number, string]])]} on={setRes} /></Row>
        <Row label="なめらかさ"><Pick v={fps} o={(f === "gif" ? [10, 15, 20, 25] : [24, 25, 30, 50, 60]).map((n) => [n, `1秒 ${n}コマ`] as [number, string])} on={setFps} /></Row>
        {f !== "gif" && <Row label="動きのブレ" hint="速く動く物を、カメラで撮ったようにぶれさせます"><Pick v={blur} o={[[1, "なし（速い）"], [6, "あり"], [12, "こまかく（時間がかかる）"]]} on={setBlur} /></Row>}
        {(f === "mp4" || f === "webm" || f === "alpha") && <Row label="画質"><Pick v={q} o={[[0, "軽さを優先"], [1, "標準"], [2, "高い（おすすめ）"], [3, "最高（納品用）"]]} on={setQ} /></Row>}
        {f === "png" && <Row label="背景"><Tog v={tp} on={setTp}>透明にする</Tog></Row>}</>}
        <Row label="範囲"><Seg v={rg} label="範囲" o={[["all", "全部"], ["scene", "いまの場面"], ...(loop ? [["loop", "くり返し範囲"] as ["loop", string]] : [])]} on={setRg} /></Row>
        {vid && f !== "gif" && <Row label="ほかの形も一緒に" wide hint="同じ動画を、別の画面の形に組み直して書き出します"><div className="chips">{SIZES.map((s, k) => (s.w === p.w && s.h === p.h ? null : <button type="button" key={k} aria-pressed={more.includes(k)} className={more.includes(k) ? "on" : ""} onClick={() => setMore(more.includes(k) ? more.filter((x) => x !== k) : [...more, k])}>{s.label}</button>))}</div></Row>}
        {f === "mp4" && av && !av.avc && <p className="hint warn">このブラウザは MP4 を作れないため、WebM で書き出します。MP4 が必要な時は Chrome・Edge・Safari で開いてください。</p>}
        {vid && f !== "gif" && res > 1080 && <p className="hint">4K は1080pの約4倍の時間がかかります。</p>}</div></fieldset>
    {err && <p className="err" role="alert">{err}</p>}
    {done.length > 0 && <div className="done">{done.map((d) => <div key={d.name}>{d.url && (d.ext === "mp4" || d.ext === "webm") ? <video src={d.url} controls playsInline style={{ aspectRatio: `${d.w}/${d.h}` }} /> : d.url && d.ext === "gif" ? <img src={d.url} alt="できた GIF" /> : null}<p><b>{d.name}</b><small>{d.w ? `${d.w}×${d.h}・` : ""}{d.codec}{d.blob ? `・${bytes(d.blob.size)}` : "・選んだ場所に保存しました"}</small>{d.w > 0 && <small>書き出しにかかった時間：{wait(d.sec)}（1秒に{(Math.max(1, d.dur * d.fps) / Math.max(0.1, d.sec)).toFixed(1)}コマ・{gpuName()}）</small>}{d.note && <small>{d.note}</small>}</p>{d.blob && <Btn i="export" onClick={() => save(d.blob!, d.name).catch((e) => { const m = saveErr(e); if (m) toast(m, "bad"); })}>保存する</Btn>}</div>)}</div>}
  </Dialog>;
}
