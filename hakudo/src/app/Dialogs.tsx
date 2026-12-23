import { useMemo, useState } from "react";
import { ACE_LINKS, ACE_MOODS, aceSheet } from "../audio/ace";
import { songInfo } from "../audio/library";
import { duration } from "../engine/render";
import { styleOf } from "../kit/styles";
import { parseSrt, scriptToCaptions, setCaptions, toSrt } from "./commands";
import { copy, safeName, save, saveErr } from "./host";
import { KeyEase } from "./EaseEditor";
import { AUD, FileBtn, importSong } from "./Library";
import { CREDITS } from "./credits";
import { media } from "./player";
import { toast, ui, useP } from "./store";
import { Btn, Dialog, Pick, Row, Seg, Text } from "./ui";

const close = () => ui({ dialog: null });
function Copyable({ label, v, rows, note }: { label: string; v: string; rows?: number; note?: string }) { const [ok, set] = useState(false); return <div className="cpy"><div><b>{label}</b>{note && <small>{note}</small>}<Btn kind="xs" i={ok ? "check" : "copy"} onClick={async () => { if (await copy(v)) { set(true); setTimeout(() => set(false), 1600); } else toast("コピーできませんでした。文字を選んでコピーしてください", "bad"); }}>{ok ? "コピーしました" : "コピー"}</Btn></div>{rows ? <textarea readOnly rows={rows} className="txt" value={v} aria-label={label} onFocus={(e) => e.target.select()} onKeyDown={(e) => e.stopPropagation()} /> : <output>{v}</output>}</div>; }
export function AceDialog() {
  const p = useP(), [m, setM] = useState(() => { const w = songInfo(p.audio.bgm?.src)?.mood ?? styleOf(p.style).ace; const u = p.audio.music; return u?.caption ? "own" : ACE_MOODS.some((x) => x.id === (u?.mood ?? w)) ? (u?.mood ?? w) : "clean"; }), [ex, setEx] = useState(""), s = useMemo(() => { const u = m === "own" ? p.audio.music ?? {} : {}, b = aceSheet(p, ACE_MOODS.find((x) => x.id === (m === "own" ? u.mood ?? styleOf(p.style).ace : m)) ?? ACE_MOODS[1]!, ex); return { ...b, ...(u.caption ? { caption: u.caption + (ex.trim() ? ", " + ex.trim() : "") } : {}), ...(u.lyrics ? { lyrics: u.lyrics } : {}), ...(u.key ? { key: u.key } : {}), ...(u.bpm ? { bpm: u.bpm } : {}) }; }, [p, m, ex]);
  return <Dialog title="ACE-Step でこの動画の曲を作る" close={close} w={820} foot={<><span className="pn">できた曲（MP3・WAV）を選ぶと、拍を調べて場面の切れ目を合わせます</span><FileBtn kind="pri big" label="できた曲を読み込む" accept={AUD} multiple={false} on={(f) => void importSong(f[0]!)} /></>}>
    <div className="ace"><div className="acl"><p>動画は{Math.round(duration(p))}秒・{p.scenes.length}場面です。この長さとテンポに合わせた指示を、下の欄に用意しました。</p>
      <Row label="曲の感じ"><Pick v={m} o={[...(p.audio.music?.caption ? [["own", "この動画のために Claude が書いた指示"] as [string, string]] : []), ...ACE_MOODS.map((x) => [x.id, x.label] as [string, string])]} on={setM} /></Row><Row label="足したいこと" wide><Text v={ex} on={(v) => setEx(v)} ph="例：female humming, bright piano（英語が効きやすい）" label="足したいこと" /></Row>
      <div className="lnks"><b>1. ACE-Step を開く</b>{Object.values(ACE_LINKS).map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>)}<p className="hint">モデルは <b>ACE-Step v1.5 XL</b> を選びます。公式サイトでは、v1.5 系の曲は無料プランでも商用利用でき、クレジット表記もいりません（2026年12月に確認。使う前に<a href="https://acemusic.ai/terms" target="_blank" rel="noopener noreferrer">規約</a>を確かめてください）。</p></div></div>
      <div className="acr"><b>2. この欄をそれぞれ貼る</b><Copyable label="曲調（Caption / Style）" v={s.caption} rows={5} /><Copyable label="歌詞（Lyrics）" note="歌なし・流れの指定" v={s.lyrics} rows={5} /><div className="cp3"><Copyable label="テンポ BPM" v={String(s.bpm)} /><Copyable label="キー Key" v={s.key} /><Copyable label="長さ 秒" v={String(s.duration)} /></div><p className="hint">2〜4曲作って、いちばん合う物を選ぶのがおすすめです。テンポが多少ずれても、読み込む時に動画の側を合わせます。</p></div></div></Dialog>;
}
export function CaptionsDialog() {
  const p = useP(), v = p.audio.voice.find((x) => x.text) ?? p.audio.voice[0], [k, setK] = useState<"s" | "f">("s"), [t, setT] = useState(v?.text ?? ""), [r, setR] = useState<"all" | "voice">(v ? "voice" : "all"), vd = v ? v.dur ?? (media.assets.get(v.src)?.meta.dur ?? duration(p)) - (v.from ?? 0) : 0;
  const list = useMemo(() => { try { return k === "f" ? parseSrt(t) : r === "voice" && v ? scriptToCaptions(t, v.t, Math.min(duration(p), v.t + vd)) : scriptToCaptions(t); } catch { return []; } }, [t, k, r, v, vd, p]);
  return <Dialog title="字幕をまとめて作る" close={close} w={720} foot={<><span className="pn">{list.length ? `${list.length}枚の字幕になります` : "文を入れてください"}{p.captions.length > 0 && <small>いまの字幕{p.captions.length}枚は置き換わります</small>}</span>{p.captions.length > 0 && <Btn onClick={() => save(new Blob([toSrt(p)], { type: "text/plain" }), safeName(p.name) + ".srt").catch((e) => { const m = saveErr(e); if (m) toast(m, "bad"); })}>いまの字幕を SRT で保存</Btn>}<Btn kind="pri big" disabled={!list.length} onClick={() => { setCaptions(list); close(); }}>字幕にする</Btn></>}>
    <Seg v={k} label="作り方" o={[["s", "台本から"], ["f", "SRT・VTT を貼る"]]} on={setK} /><Text rows={8} v={t} on={(x) => { setT(x); if (/\d:\d\d[.,]\d{3}\s*-->/.test(x)) setK("f"); }} ph={k === "s" ? "話す内容をそのまま貼ってください。文ごとに分けて、長さに合わせて並べます。" : "1\n00:00:01,000 --> 00:00:03,200\nこんにちは"} label="字幕のもと" />
    {k === "s" && v && <Row label="合わせる所"><Seg v={r} o={[["voice", "声の長さに"], ["all", "動画全体に"]]} on={setR} /></Row>}
    {list.length > 0 && <ol className="caps">{list.slice(0, 40).map((c, i) => <li key={i}><small>{c.t.toFixed(1)}〜{c.end.toFixed(1)}秒</small>{c.text}</li>)}</ol>}</Dialog>;
}
export function EaseDialog() { return <Dialog title="動き方" close={close} w={340}><KeyEase /></Dialog>; }
const KEYS: [string, [string, string][]][] = [
  ["再生", [["スペース", "再生・停止"], ["， ．", "1コマ戻る・進む（Shift で10コマ）"], ["Home End", "頭・終わりへ"], ["↑ ↓", "前・次の場面へ（何も選んでいない時）"], ["I O", "くり返す範囲の始まり・終わり"], ["P", "画面だけにして見る"]]],
  ["編集", [["Ctrl/⌘ Z", "元に戻す（Shift でやり直す）"], ["Ctrl/⌘ C X V D", "コピー・切り取り・貼り付け・複製"], ["矢印", "選んだ物を1px動かす（Shift で10px）"], ["［ ］", "奥へ・手前へ（Shift で端まで）"], ["Delete", "消す"], ["Ctrl/⌘ A", "場面の中を全部選ぶ"], ["S", "場面を再生位置で分ける"]]],
  ["画面の上で", [["ドラッグ", "動かす（中央や端に吸い付く。Alt で切る）"], ["角・辺", "大きさ（Alt で中心から）"], ["丸い取っ手", "回す（Shift で15度ずつ）"], ["ダブルクリック", "文字をその場で直す"], ["Alt＋クリック", "重なりの下にある物を選ぶ"], ["Ctrl/⌘＋ホイール", "拡大・縮小"]]],
  ["数の欄", [["左右に引く", "値を変える（Shift で速く、Alt で細かく）"], ["式を打つ", "1080/2+40 のように計算できる"]]],
  ["ファイル", [["Ctrl/⌘ S", "ファイルに保存"], ["Ctrl/⌘ E", "書き出し"]]]
];
function Full() { const t = document.getElementById("hk-licenses")?.textContent?.trim(); return t ? <details className="full"><summary>プログラムのライセンス全文を見る</summary><pre>{t}</pre></details> : null; }
export function HelpDialog() { const [k, set] = useState<"k" | "a">("k"); return <Dialog title="使い方" close={close} w={820}><Seg v={k} o={[["k", "操作とショートカット"], ["a", "素材とライセンス"]]} on={set} />{k === "k" ? <div className="keys">{KEYS.map(([t, l]) => <section key={t}><h3>{t}</h3><dl>{l.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section>)}</div> : <div className="cred"><p>HAKUDO で作った動画は、仕事にも自由に使えます。内蔵の素材はすべて、商用利用でき、動画にクレジットを入れなくてよい物だけを選んでいます。</p><dl>{CREDITS.map((c) => <div key={c.name}><dt>{c.name}</dt><dd>{c.what}<small>{c.license}</small></dd></div>)}</dl><p className="hint">自分で読み込んだ写真・曲・書体は、それぞれの利用条件を確かめてください。</p><Full /></div>}</Dialog>; }
