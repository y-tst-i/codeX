import { duration, sceneStarts } from "../engine/render";
import type { Music, Project } from "../engine/types";

/**
 * ACE-Step 1.5 XL に渡す指示を作る。
 * 曲調の欄（caption）には「作風・感情・楽器・音色・仕上げ・流れ」を英語で書き、
 * テンポ・キー・長さは専用の欄に分けて書く（caption に混ぜると効きが悪くなる）。
 */
export interface AceMood { id: string; label: string; bpm: [number, number]; key: string; caption: string; lead: string }
export const ACE_MOODS: AceMood[] = [
  { id: "launch", label: "新製品の発表", bpm: [116, 126], key: "E minor", lead: "synth lead", caption: "Modern cinematic electronic, confident and forward-moving, tight punchy kick, deep clean sub bass, plucked analog synth ostinato, wide pads, crisp claps, short risers, polished mix with strong low end, starts sparse, builds in layers and opens into a big release, clean ending hit" },
  { id: "clean", label: "すっきり・企業", bpm: [100, 116], key: "C major", lead: "piano", caption: "Bright minimal corporate electronica, optimistic and clear, muted piano chords, soft plucks, light four-on-the-floor kick, finger snaps, warm bass, airy pads, spacious clean mix, gentle build with a warm uplifting second half, soft final chord" },
  { id: "pop", label: "ポップ・楽しい", bpm: [110, 128], key: "G major", lead: "whistle and bells", caption: "Playful upbeat indie pop instrumental, cheerful and bouncy, hand claps, ukulele and bright bells, funky bass, snappy drums, whistle hook, dry punchy mix, catchy from the first bar, short stop before the last chorus, fun button ending" },
  { id: "sale", label: "セール・勢い", bpm: [140, 156], key: "A minor", lead: "brass stabs", caption: "High-energy festive electro pop, excited and urgent, driving kick, brass stabs, taiko accents, bright synth hook, rapid hi-hats, crowd-like claps, loud glossy mix, relentless energy with quick breaks, ends on a sharp hit" },
  { id: "elegant", label: "上質・和", bpm: [72, 88], key: "D minor", lead: "koto and shakuhachi", caption: "Elegant modern Japanese ambient, calm and dignified, solo koto phrases, soft shakuhachi, felt piano, low taiko pulses, warm strings, large quiet space, intimate high-fidelity recording, slow swell towards the end, long natural decay" },
  { id: "cinema", label: "映画の予告", bpm: [84, 98], key: "C minor", lead: "low strings", caption: "Dramatic cinematic trailer score, tense and epic, low string ostinato, deep braams, large drums, rising textures, solo cello, wide orchestral mix with modern sound design, slow tense build, big climax, sudden silence and final hit" },
  { id: "tech", label: "技術・データ", bpm: [122, 132], key: "F# minor", lead: "modular sequence", caption: "Precise minimal techno, focused and sleek, modular synth sequence, granular clicks, tight kick, rolling sub bass, metallic percussion, dark spacious mix, evolves by adding one layer at a time, clean stop" },
  { id: "warm", label: "あたたかい・物語", bpm: [76, 96], key: "F major", lead: "acoustic guitar", caption: "Warm acoustic folk instrumental, sincere and hopeful, fingerpicked acoustic guitar, felt piano, soft brushed drums, upright bass, light strings, intimate natural room sound, grows gently and settles back, tender ending" },
  { id: "groove", label: "都会・夜", bpm: [96, 112], key: "Bb minor", lead: "electric piano", caption: "Smooth city funk instrumental, stylish and relaxed, electric piano chords, slap bass, clean funk guitar, tight drums, warm analog synth, glossy late-night mix, steady groove with a bright lift in the second half, short tail" },
  { id: "breaks", label: "速い・音楽映像", bpm: [136, 172], key: "G minor", lead: "synth stabs", caption: "Energetic breakbeat electronic, bold and kinetic, chopped breaks, distorted bass, synth stabs, vocal-like chops, sharp fills, aggressive punchy mix, constant variation with drops every eight bars, abrupt ending" }
];

export interface AceSheet { caption: string; lyrics: string; bpm: number; key: string; duration: number; time: string; bars: number }
/** 場面の長さがちょうど小節になるテンポを、曲調の範囲の中から選ぶ */
export interface AceOrder { caption: string; lyrics: string; bpm: number; key: string; duration: number }
/** この動画の曲の注文。Claude が書いた所（u）を優先し、無い所は曲の感じから決める */
export function aceOrder(p: Project, u: Music, mood: AceMood): AceOrder { const s = aceSheet(p, mood); return { caption: u.caption ?? s.caption, lyrics: u.lyrics ?? s.lyrics, bpm: Math.round(u.bpm ?? s.bpm), key: u.key ?? s.key, duration: s.duration }; }
/** ACE-Step の画面に貼る順に並べた、曲の指示書 */
export function aceBrief(p: Project, u: Music, mood: AceMood): string {
  const o = aceOrder(p, u, mood), st = sceneStarts(p), box = (h: string, v: string) => `■ ${h}\n${v}\n`;
  return [`「${p.name}」の曲の指示書（動画 ${duration(p).toFixed(1)}秒）`, "", `1. ${ACE_LINKS.music.url} を開き、モデルは ACE-Step v1.5 XL を選ぶ`, "2. 下の欄を、同じ名前の欄にそれぞれ貼る", "3. 2〜4曲作って、いちばん合う曲を保存する", "", box("曲調（Caption / Style）", o.caption), box("歌詞（Lyrics）", o.lyrics), box("テンポ BPM", String(o.bpm)), box("キー Key", o.key), box("長さ 秒", String(o.duration)), "■ 動画の流れ（曲を選ぶ時の目安。貼らない）", ...p.scenes.map((x, i) => `${st[i]!.toFixed(1).padStart(5)}秒  ${x.note ?? x.name ?? "場面"}`), "", "テンポや長さが少しずれても大丈夫です。曲を入れる時に、動画のほうを合わせます。"].join("\n");
}
export function fitBpm(p: Project, m: AceMood): number {
  const cuts = sceneStarts(p).slice(1).concat(duration(p));
  let best = Math.round((m.bpm[0] + m.bpm[1]) / 2), bs = Infinity;
  for (let b = m.bpm[0]; b <= m.bpm[1]; b++) {
    const beat = 60 / b, e = cuts.reduce((s, c) => { const q = c / beat; return s + Math.abs(q - Math.round(q)) * beat; }, 0) / cuts.length + Math.abs(duration(p) / (beat * 4) - Math.round(duration(p) / (beat * 4))) * 0.05;
    if (e < bs - 1e-4) { bs = e; best = b; }
  }
  return best;
}
export function aceSheet(p: Project, m: AceMood, extra = ""): AceSheet {
  const bpm = p.audio.bpm >= m.bpm[0] - 12 && p.audio.bpm <= m.bpm[1] + 12 ? Math.round(p.audio.bpm) : fitBpm(p, m);
  const D = duration(p), bars = Math.ceil(D / (240 / bpm)), n = p.scenes.length, tags: string[] = [];
  const st = sceneStarts(p);
  for (let i = 0; i < n; i++) {
    const u = (st[i]! + p.scenes[i]!.dur / 2) / D, tag = i === 0 ? "[Intro]" : i === n - 1 && n > 2 ? "[Outro]" : u < 0.34 ? "[Build]" : u < 0.8 ? `[Main Theme - ${m.lead}]` : "[Climax]";
    if (tags[tags.length - 1] !== tag) tags.push(tag);
  }
  if (tags.length < 3) { tags.length = 0; tags.push("[Intro]", `[Main Theme - ${m.lead}]`, "[Outro]"); }
  return { caption: m.caption + (extra.trim() ? ", " + extra.trim() : ""), lyrics: ["[Instrumental]", ...tags].join("\n"), bpm, key: m.key, duration: Math.max(10, Math.round(D + 2)), time: "4", bars };
}
export const ACE_LINKS = {
  music: { url: "https://acemusic.ai", label: "ACE Music（公式）" },
  space: { url: "https://huggingface.co/spaces/ACE-Music/Ace-Step-v1.5", label: "Hugging Face の公式デモ" },
  repo: { url: "https://github.com/ace-step/ACE-Step-1.5", label: "自分のPCで動かす" }
};

/** 曲の拍に合わせて、場面の切れ目を一番近い拍（できれば小節の頭）へ動かす */
export function snapScenes(p: Project, beats: number[], bar: number, prefer: "beat" | "bar" = "beat"): number[] {
  const st = sceneStarts(p), D = duration(p), step = beats.length > 1 ? beats[1]! - beats[0]! : 0.5, grid = prefer === "bar" ? beats.filter((_, i) => i % 4 === bar) : beats;
  const cuts = [0]; let prev = 0;
  for (let i = 1; i <= p.scenes.length; i++) {
    const want = i < st.length ? st[i]! : D, min = prev + step * 0.95;
    const c = grid.filter((b) => b >= min).reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), Infinity);
    prev = Number.isFinite(c) && Math.abs(c - want) < (prefer === "bar" ? step * 4 : step * 1.5) ? c : Math.max(want, min); cuts.push(prev);
  }
  return p.scenes.map((_, i) => cuts[i + 1]! - cuts[i]!);
}
