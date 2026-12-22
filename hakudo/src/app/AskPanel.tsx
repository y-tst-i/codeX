import { useEffect, useRef, useState } from "react";
import { editAll, editAsk, editScene, getKey, makeNew, newAsk, readEdit, readNew, sceneAsk, sceneGuide, setKey, storyGuide, way, type Brief, type Way } from "../ai/ask";
import { applyPatch, pickJson } from "../ai/story";
import type { Project } from "../engine/types";
import { curScene } from "./commands";
import { copy } from "./host";
import { edit, P, selLayers, toast, ui, useScene, useUI } from "./store";
import { Btn, Seg, Text, Tog } from "./ui";

export const useWay = (): [Way | null, () => void] => { const [w, set] = useState<Way | null>(null), f = () => void way().then(set); useEffect(f, []); return [w, f]; };
/** 頼み方の切り替え。手元で開いている時だけ、API キーか貼り付けを選べる */
export function WayPick({ w, reload }: { w: Way; reload: () => void }) {
  const [k, setK] = useState(getKey()), [keep, setKeep] = useState(true), [o, open] = useState(false);
  if (w === "claude") return <p className="hint">あなたの Claude の利用枠を使って作ります。</p>;
  return <div className="way"><p className="hint">{w === "key" ? "登録した API キーで Claude に直接頼みます（料金はキーの持ち主に請求されます）。" : "依頼文をコピーして Claude のチャットに貼り、返ってきた文をここに貼ると作れます。"} <button type="button" className="lnk" onClick={() => open(!o)}>{w === "key" ? "キーを変える" : "API キーで直接頼む"}</button></p>
    {o && <div className="keyb"><input className="txt" type="password" autoComplete="off" placeholder="sk-ant-…" aria-label="Claude の API キー" value={k} onChange={(e) => setK(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /><Tog v={keep} on={setKeep}>このブラウザに覚えさせる</Tog><Btn kind="wide" onClick={() => { setKey(k, keep); open(false); reload(); }}>{k ? "使う" : "消す"}</Btn><p className="hint">キーは Anthropic にだけ送られます。共用のパソコンでは覚えさせないでください。</p></div>}</div>;
}
/** 依頼 → 待つ → 結果。貼り付けの時は、コピーと貼り戻しの2手になる */
export function AskBox({ ph, go, prompt, read, label, rows = 5, value, setValue, disabled }: { ph: string; go: (t: string, on: (n: number) => void, s: AbortSignal) => Promise<void>; prompt: (t: string) => string; read: (a: string) => Promise<void> | void; label: string; rows?: number; value: string; setValue: (v: string) => void; disabled?: boolean }) {
  const [w, reload] = useWay(), [n, setN] = useState<number | null>(null), [err, setErr] = useState(""), [ans, setAns] = useState(""), [step, setStep] = useState(0), ab = useRef<AbortController | null>(null), t0 = useRef(0), [sec, setSec] = useState(0);
  useEffect(() => { if (n === null) return; const i = setInterval(() => setSec(Math.round((Date.now() - t0.current) / 1000)), 500); return () => clearInterval(i); }, [n === null]); // eslint-disable-line
  useEffect(() => () => ab.current?.abort(), []);
  const start = async () => {
    if (!value.trim()) { setErr("作りたい内容を書いてください"); return; } setErr("");
    if (w === "paste") { if (await copy(prompt(value))) { setStep(1); toast("依頼文をコピーしました。Claude のチャットに貼ってください"); } else setErr("コピーできませんでした。ブラウザの設定でクリップボードを許可してください"); return; }
    ab.current = new AbortController(); t0.current = Date.now(); setSec(0); setN(0);
    try { await go(value, setN, ab.current.signal); } catch (e) { if ((e as Error).name !== "AbortError") setErr((e as Error).message); } finally { setN(null); }
  };
  if (!w) return <p className="hint">準備しています…</p>;
  return <div className="ask"><Text rows={rows} v={value} ph={ph} label="頼みたいこと" on={(v) => setValue(v)} />
    {n !== null ? <div className="wait" role="status"><span className="spin" /><span>{n ? `書いています（${n.toLocaleString()}文字）` : "考えています"}・{sec}秒</span><Btn onClick={() => ab.current?.abort()}>やめる</Btn></div> : <Btn kind="wide pri" i={w === "paste" ? "copy" : "ai"} disabled={disabled} onClick={() => void start()}>{w === "paste" ? "依頼文をコピー" : label}</Btn>}
    {w === "paste" && step > 0 && <div className="back"><Text rows={4} v={ans} ph="Claude の返事をここに貼る" label="Claude の返事" on={(v) => setAns(v)} /><Btn kind="wide pri" disabled={!ans.trim()} onClick={() => { setErr(""); Promise.resolve().then(() => read(ans)).then(() => { setAns(""); setStep(0); }).catch((e) => setErr((e as Error).message)); }}>この返事で{label}</Btn></div>}
    {err && <p className="err" role="alert">{err}</p>}<WayPick w={w} reload={reload} /></div>;
}
const EX = { all: ["全体を20秒に縮めて", "全部の場面に、読み上げる文を付けて", "もっと明るい配色と元気な曲に", "最後に問い合わせ先の場面を足して", "文章をもっと短く、言い切る形に"], scene: ["文字をもっと大胆に大きく", "背景をゆっくり動くぼかしに", "数字のまわりに輪を回して", "選んだ物を拍に合わせて跳ねさせて"] };
const NEW: [string, string][] = [["開店の告知", "駅前の小さなパン屋の開店告知。4月12日オープン、朝7時から。看板商品は塩バターパン。あたたかく、少し懐かしい感じで。"], ["アプリの紹介", "家計簿アプリの紹介。レシートを撮るだけで記録できる、家族で共有できる、月末に自動でまとめが届く、の3つを見せたい。すっきり信頼できる感じで。"], ["社員の募集", "町工場の採用動画。従業員23人、創業1974年、金属加工。若い人に、手で作る仕事の面白さを伝えたい。力強く。"], ["歌詞の動画", "自作の曲のサビの歌詞動画。「夜が明けるまで／走っていこう／まだ誰も知らない／朝の色」。青くて疾走感のある感じで。"], ["数字の報告", "今年の活動報告。参加者は412人で前年の1.6倍、開催は年24回、満足度は94%。来年は3都市に広げる。落ち着いた感じで。"]];
let seed = "";
/** 頼む文を入れた状態で「Claude に頼む」を開く（作品全体への頼みごと） */
export function askFor(t: string): void { seed = t; ui({ panel: "ai" }); }
/** 編集画面の「Claude に頼む」 */
export function AskPanel() {
  const si = useScene(), sel = useUI("sel"), [m, setM] = useState<"scene" | "all">(seed ? "all" : "scene"), [t, setT] = useState(() => { const x = seed; seed = ""; return x; }), all = m === "all", put = (q: Project, was: Project, label: string) => { if (P() !== was) { edit(label + "（作業中の変更は上書きされました）", q); } else edit(label, q); toast(`「${t.slice(0, 18)}${t.length > 18 ? "…" : ""}」を反映しました`, "ok", true); setT(""); };
  return <div className="pb"><Seg v={m} label="直す範囲" o={[["scene", `場面 ${si + 1}`], ["all", "作品全体"]]} on={setM} />
    <AskBox key={m} value={t} setValue={setT} label="直してもらう" ph={all ? "例：全体を30秒に縮めて、最後に電話番号の場面を足して" : "例：見出しを画面いっぱいにして、後ろで金の輪をゆっくり回して"}
      prompt={(x) => (all ? `${storyGuide()}\n\n---\n\n${editAsk(P(), x)}` : `${sceneGuide()}\n\n---\n\n${sceneAsk(P(), curScene(), x, selLayers())}`)}
      go={async (x, on, s) => { const was = P(), i = curScene(); put(all ? await editAll(was, x, on, s) : await editScene(was, i, x, selLayers(), on, s), was, "Claude の手直し"); }}
      read={(a) => { const was = P(); put(all ? readEdit(was, a) : applyPatch(was, curScene(), pickJson(a)).project, was, "Claude の手直し"); }} />
    <div className="chips ex">{EX[m].map((x) => <button type="button" key={x} onClick={() => setT(x)}>{x}</button>)}</div>
    <p className="hint">{all ? "同じ場面は、手で直した所を残したまま書き換えます。" : sel?.kind === "layer" ? "選んでいる物を中心に直します。" : "いま見えている場面だけを直します。"}気に入らなければ「元に戻す」で戻せます。</p></div>;
}
/** 新しい動画の依頼 */
export function NewAsk({ done, start = "" }: { done: (p: Project, notes: string[]) => Promise<void>; start?: string }) {
  const [t, setT] = useState(start), [s, setS] = useState<"w" | "t" | "q">("w"), [sec, setSec] = useState<"15" | "30" | "60">("15"), b = (x: string): Brief => ({ text: x, seconds: Number(sec), w: s === "w" ? 1920 : 1080, h: s === "w" ? 1080 : s === "t" ? 1920 : 1080 });
  return <div className="newask"><AskBox rows={4} value={t} setValue={setT} label="動画を作る" ph="例：駅前の小さなパン屋の開店告知。4月12日オープン、朝7時から。看板商品は塩バターパン。あたたかく、少し懐かしい感じで。" prompt={(x) => `${storyGuide()}\n\n---\n\n${newAsk(b(x))}`} go={async (x, on, sig) => { const r = await makeNew(b(x), on, sig); await done(r.project, r.notes); }} read={async (a) => { const r = readNew(a, b(t)); await done(r.project, r.notes); }} />
    <div className="opt"><Seg v={s} label="画面の形" o={[["w", "横長"], ["t", "縦長"], ["q", "正方形"]]} on={setS} /><Seg v={sec} label="長さ" o={[["15", "15秒"], ["30", "30秒"], ["60", "60秒"]]} on={setSec} /></div><div className="chips ex" aria-label="依頼の例"><span>例</span>{NEW.map(([n, x]) => <button type="button" key={n} onClick={() => setT(x)}>{n}</button>)}</div></div>;
}
