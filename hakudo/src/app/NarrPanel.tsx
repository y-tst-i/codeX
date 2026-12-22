import { useEffect } from "react";
import { aivisCredit } from "../audio/aivis";
import { duration, sceneStarts } from "../engine/render";
import type { Cast, Scene } from "../engine/types";
import { allLines, draftSay, narrOf, newNames, sheet, stateOf, TELLER } from "../kit/narrate";
import { askFor } from "./AskPanel";
import { copy, hosted, safeName, save, saveErr } from "./host";
import { castOf, connect, dropTakes, fromFiles, record, setNarr, setSay, stopRun, tryVoice, useNarr } from "./narration";
import { AUD, FileBtn } from "./Library";
import { player } from "./player";
import { edit, P, seal, toast, ui, useP, useScene } from "./store";
import { Btn, Pick, Row, Sec, Seg, Slider, Text, Tog } from "./ui";

const STATE = { none: ["", ""], todo: ["まだ", "todo"], old: ["文が変わった", "old"], ok: ["できた", "ok"] } as const;
/** 場面1つの、読み上げる文と吹き込みのボタン。場面の設定からも使う */
export function SayRow({ s, i, cur, title = true }: { s: Scene; i: number; cur?: boolean; title?: boolean }) {
  const p = useP(), n = useNarr(), st = stateOf(p, s), [lab, cls] = STATE[st], V = p.audio.voice.filter((v) => v.sc === s.id);
  return <div className={"say" + (cur ? " on" : "")}>{title && <button type="button" className="sn" onClick={() => { player.seek(sceneStarts(P())[i]! + 0.6); ui({ sel: { kind: "scene", id: s.id } }); }}><b>{i + 1}</b><span>{s.name ?? "場面"}</span></button>}
    <Text rows={2} v={s.say ?? ""} ph="読み上げる文（1行が1つの声）" label={`場面${i + 1}の読み上げる文`} on={(v) => setSay(s.id, v)} />
    <div className="sb">{lab && <i className={cls}>{lab}</i>}<span />{V.length > 0 && <><Btn kind="xs" i="play" title="この場面を再生" onClick={() => { player.pause(); player.seek(sceneStarts(P())[i]!); void player.play(); }} /><Btn kind="xs" i="x" title="声を外す（文は残ります）" onClick={() => dropTakes(s.id)} /></>}{!s.say && s.recipe && <Btn kind="xs" onClick={() => setSay(s.id, draftSay(s))}>画面の文字から</Btn>}{s.say && n.conn === "on" && st !== "ok" && <Btn kind="xs" i="mic" disabled={!!n.run} onClick={() => void record([s.id])}>吹き込む</Btn>}</div></div>;
}
function Voices() {
  const p = useP(), n = useNarr(), cast = castOf(p), on = n.conn === "on", put = (i: number, o: Partial<Cast>, tag?: string) => setNarr({ cast: cast.map((c, j) => (j === i ? { ...c, ...o } : c)) }, tag), add = (name: string) => setNarr({ cast: [...cast, { ...(cast[0] ?? TELLER), name, ...(n.list.length ? { id: n.list[cast.length % n.list.length]!.id, label: n.list[cast.length % n.list.length]!.label } : {}) }] }), ask = newNames(p);
  if (!cast.length) return null; const has = (c: Cast) => n.list.some((x) => x.id === c.id);
  return <Sec title="声" id="cast">{cast.map((c, i) => <div key={i} className="cast"><Row label={i ? <input className="txt nm" aria-label="台本で呼ぶ名前" value={c.name} onChange={(e) => put(i, { name: e.target.value.replace(/[\s：:]/g, "").slice(0, 12) }, "cn" + i)} onKeyDown={(e) => e.stopPropagation()} onBlur={seal} /> : "語り手"}>
      {on ? <Pick label={`${c.name}の声`} v={c.id} o={[...(has(c) ? [] : [[c.id, `${c.label || "前に選んだ声"}（見つかりません）`] as [number, string]]), ...n.list.map((x) => [x.id, x.label] as [number, string])]} on={(id) => put(i, { id, label: n.list.find((x) => x.id === id)?.label ?? "" })} /> : <span className="hint">{c.label || "つなぐと選べます"}</span>}<Btn kind="xs" i="play" title="この声を聞く" disabled={!on || !has(c)} onClick={() => void tryVoice(c)} />{i > 0 && <Btn kind="xs" i="x" title="この声を外す" onClick={() => setNarr({ cast: cast.filter((_, j) => j !== i) })} />}</Row>
      <details><summary>話し方</summary>{([["speed", "速さ", 0.5, 2], ["inton", "気持ちの強さ", 0, 2], ["tempo", "緩急", 0, 2], ["pitch", "高さ", -0.15, 0.15]] as const).map(([k, l, a, z]) => <Row key={k} label={l}><Slider label={l} v={c[k]} min={a} max={z} on={(v) => put(i, { [k]: v }, "cv" + i + k)} end={seal} /><small className="nv">{c[k].toFixed(2)}</small></Row>)}</details></div>)}
    <div className="chips">{ask.map((x) => <button type="button" key={x} onClick={() => add(x)}>「{x}」の声を決める</button>)}<button type="button" onClick={() => add(`人物${cast.length}`)}>＋ 人物を足す</button></div>
    {cast.length > 1 && <p className="hint">読み上げる文に「{cast[1]!.name}：こんにちは」と書くと、その行だけ{cast[1]!.name}の声になります。</p>}</Sec>;
}
export default function NarrPanel() {
  const p = useP(), n = useNarr(), si = useScene(), o = narrOf(p), L = allLines(p), who = newNames(p), st = p.scenes.map((s) => stateOf(p, s)), todo = st.filter((x) => x === "todo" || x === "old").length, empty = p.scenes.filter((s) => !s.say && s.recipe), cred = p.audio.voice.some((v) => v.key) ? aivisCredit(o.cast) : "", off = n.conn !== "on" && n.conn !== "try" && n.conn !== "wait";
  useEffect(() => { if (n.conn === "wait") void connect(); }, []); // eslint-disable-line
  return <>
    <div className={"conn " + n.conn} role="status">{n.conn === "on" ? <><i /><span>AivisSpeech につながっています（声{n.list.length}種類）</span></> : n.conn === "try" || n.conn === "wait" ? <><span className="spin" /><span>AivisSpeech を探しています</span></> : n.conn === "hosted" ? <span>Claude の中で開いている時は、パソコンの AivisSpeech に直接つなげません。下の「音声ファイルから入れる」を使うか、HAKUDO をパソコンに保存して開いてください。</span> : <><span>{n.msg}</span><Btn kind="xs" i="refresh" onClick={() => void connect()}>つなぐ</Btn></>}</div>
    <Voices />
    <Sec title="読み上げる文" id="says"><div className="chips">{empty.length > 0 && <button type="button" onClick={() => edit("読み上げる文の下書き", (d) => { for (const s of d.scenes) if (!s.say) { const t = draftSay(s); if (t) s.say = t; } })}>画面の文字から下書き</button>}<button type="button" onClick={() => askFor("すべての場面に、読み上げる文（say）を付けて。画面の文字をそのまま読まず、耳で聞いて分かる話し言葉で。場面の長さは変えないで")}>Claude に書いてもらう</button></div>
      {p.scenes.map((s, i) => <SayRow key={s.id} s={s} i={i} cur={i === si} />)}</Sec>
    <Sec title="合わせ方" id="nfit"><Row label="場面の長さ" wide><Seg v={o.fit} label="場面の長さ" o={[["grow", "延ばすだけ", "声が入りきらない場面だけ延ばす"], ["fit", "そろえる", "声が終わったら次の場面へ"], ["keep", "そのまま", "場面の長さは変えない"]]} on={(v) => setNarr({ fit: v })} /></Row><Row label="字幕も付ける"><Tog v={o.cap} on={(v) => setNarr({ cap: v })} /></Row></Sec>
    {who.length > 0 && <p className="hint warn">{who.map((x) => `「${x}」`).join("")}の声がまだ決まっていません。上の「声」で決めると、その声で読みます（いまは名前もそのまま読み上げます）。</p>}
    <div className="go">{n.run ? <div className="wait"><span className="spin" /><span>{n.run.i + 1}／{n.run.n}　{n.run.text.slice(0, 16)}</span><Btn onClick={stopRun}>やめる</Btn></div> : <Btn kind="wide pri" i="mic" disabled={n.conn !== "on" || !L.length} onClick={() => void record()}>{!L.length ? "文を入れると吹き込めます" : todo ? `まとめて吹き込む（${todo}場面）` : "並べ直す（声はできています）"}</Btn>}</div>
    <Sec title="音声ファイルから入れる" id="nfile" open={off}><ol className="how"><li>読み上げる文をファイルに保存する</li><li>AivisSpeech の「テキスト読み込み」で開き、「音声書き出し」で全部書き出す</li><li>できた音声を、全部まとめて選ぶ</li></ol>
      <div className="two"><Btn kind="wide" i="export" disabled={!L.length} onClick={() => void save(new Blob(["\ufeff" + sheet(P())], { type: "text/plain" }), `${safeName(p.name)}_読み上げ.txt`).catch((e) => { const m = saveErr(e); if (m) toast(m, "bad"); })}>文を保存（{L.length}行）</Btn><Btn kind="wide" i="copy" disabled={!L.length} onClick={async () => { if (await copy(sheet(P()))) toast("読み上げる文をコピーしました"); }}>文をコピー</Btn></div>
      <FileBtn label="できた音声をまとめて選ぶ" i="mic" accept={AUD} on={(f) => void fromFiles(f)} /></Sec>
    {cred && <div className="acebox"><b>動画の説明欄に書く文</b><p>{cred}</p><Btn kind="wide" i="copy" onClick={async () => { if (await copy(cred)) toast("コピーしました"); }}>コピー</Btn><p>使える範囲や表記の決まりは、声のモデルごとに違います。仕事で使う前に、AivisHub のそのモデルのページで確かめてください。</p></div>}
    <p className="hint">声も文も、このパソコンの中だけで作られます。{hosted() ? "" : "外へは送られません。"}動画は{Math.round(duration(p))}秒です。</p></>;
}
