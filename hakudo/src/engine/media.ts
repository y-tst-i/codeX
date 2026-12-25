import { arrange, songAt, type Part } from "../audio/arrange";
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { spectrumAt } from "../audio/analyze";
import { addCustomFont } from "./fonts";
import { isKeyed, val } from "./ease";
import { layerSpan, sceneStarts } from "./render";
import type { AssetMeta, AudioSpec, Env, ImageLayer, Layer, Num, Project, Scene } from "./types";

interface VideoState { sink: CanvasSink; it: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number }> | null; cur: { canvas: CanvasImageSource; t: number; d: number } | null; next: { canvas: CanvasImageSource; t: number; d: number } | null; done: boolean }
export interface Asset { meta: AssetMeta; blob: Blob; img?: CanvasImageSource; pcm?: { ch: Float32Array[]; sr: number }; input?: Input; url?: string }

const vidCanvas = (v: { canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number }) => ({ canvas: v.canvas as CanvasImageSource, t: v.timestamp, d: v.duration });

/** 速さがキーで変わる動画の、素材の中の時刻。速さ 0 で止め絵になる */
export function played(speed: Num | undefined, t: number): number {
  if (!isKeyed(speed)) return t * val(speed, 0, 1);
  const n = Math.max(1, Math.ceil(t * 60)), h = t / n; let s = 0; for (let i = 0; i < n; i++) s += Math.max(0, val(speed, (i + 0.5) * h, 1)) * h; return s;
}
/** 素材（画像・動画・音・書体）を読み込んで持っておく所。描画と書き出しの両方から使う */
export class Media {
  readonly assets = new Map<string, Asset>();
  private vids = new Map<string, VideoState>();
  private spec: AudioSpec | null = null;
  private song: { x: Float32Array; sr: number } | null = null;
  private songId = "";
  private AC: AudioContext | OfflineAudioContext | null = null;

  static async probe(blob: Blob, name: string, id: string): Promise<AssetMeta> {
    const ext = name.toLowerCase().split(".").pop() ?? "", mime = blob.type || ({ ttf: "font/ttf", otf: "font/otf", woff2: "font/woff2", woff: "font/woff", svg: "image/svg+xml", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" } as Record<string, string>)[ext] || "";
    const kind = /^(ttf|otf|woff2?)$/.test(ext) || mime.startsWith("font") ? "font" : mime.startsWith("video") ? "video" : mime.startsWith("audio") ? "audio" : mime.startsWith("image") ? "image" : null;
    if (!kind) throw new Error(`「${name}」は使えない形式です（画像・動画・音声・フォントを選んでください）`);
    return { id, name, kind, mime };
  }
  /** 素材を足す。読めない物は理由つきで失敗する */
  async add(meta: AssetMeta, blob: Blob): Promise<AssetMeta> {
    const a: Asset = { meta: { ...meta }, blob };
    if (meta.kind === "image" || meta.kind === "svg") {
      const url = URL.createObjectURL(blob), im = new Image();
      im.src = url;
      try { await im.decode(); } catch { URL.revokeObjectURL(url); throw new Error(`画像「${meta.name}」を読めませんでした`); }
      let w = im.naturalWidth || 1000, h = im.naturalHeight || 1000;
      if (meta.mime.includes("svg")) { const k = Math.max(1, 2000 / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k); }
      const k = Math.min(1, 4096 / Math.max(w, h)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      a.img = c; a.meta.w = c.width; a.meta.h = c.height;
    } else if (meta.kind === "video") {
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
      const tr = await input.getPrimaryVideoTrack().catch(() => null);
      if (!tr) throw new Error(`動画「${meta.name}」を読めませんでした`);
      if (!(await tr.canDecode())) throw new Error(`動画「${meta.name}」の形式（${tr.codec ?? "不明"}）は、このブラウザでは再生できません。H.264 の MP4 に変換してください`);
      a.input = input; a.meta.w = tr.displayWidth; a.meta.h = tr.displayHeight; a.meta.dur = await tr.computeDuration();
    } else if (meta.kind === "audio") {
      a.pcm = await this.decode(blob, meta.name); a.meta.dur = a.pcm.ch[0]!.length / a.pcm.sr;
    } else {
      const fam = "Hk " + meta.id;
      const f = new FontFace(fam, await blob.arrayBuffer());
      try { await f.load(); } catch { throw new Error(`フォント「${meta.name}」を読めませんでした`); }
      document.fonts.add(f); addCustomFont(fam, meta.name.replace(/\.[^.]+$/, "")); a.meta.family = fam;
    }
    this.assets.set(meta.id, a);
    return a.meta;
  }
  async decode(blob: Blob, name = "音声"): Promise<{ ch: Float32Array[]; sr: number }> {
    this.AC ??= new OfflineAudioContext(2, 48000, 48000);
    let b: AudioBuffer;
    try { b = await this.AC.decodeAudioData(await blob.arrayBuffer()); } catch { throw new Error(`「${name}」の音を読めませんでした`); }
    return { ch: Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => new Float32Array(b.getChannelData(i))), sr: b.sampleRate };
  }
  remove(id: string): void { this.assets.delete(id); for (const k of [...this.vids.keys()]) if (k.startsWith(id + "|")) this.vids.delete(k); }
  clear(): void { this.assets.clear(); this.vids.clear(); this.song = null; this.songId = ""; }

  /** 音に反応する表示のために、いまの音の設定を渡しておく */
  setAudio(a: AudioSpec, dur: number): void {
    this.spec = a; this.dur = dur;
    const id = a.bgm?.src ?? "";
    if (id !== this.songId || (id && !this.song)) {
      this.songId = id; const pcm = this.assets.get(id)?.pcm; this.song = null;
      if (pcm) { const [l, r] = [pcm.ch[0]!, pcm.ch[1] ?? pcm.ch[0]!], x = new Float32Array(l.length); for (let i = 0; i < x.length; i++) x[i] = (l[i]! + r[i]!) / 2; this.song = { x, sr: pcm.sr }; }
    }
  }
  private dur = 0; private pl = { key: "", x: null as Float32Array | null, v: null as Part[] | null };
  /** 曲のどこを、動画のいつ鳴らすか */
  parts(): Part[] | null {
    const a = this.spec, s = this.song; if (!a?.bgm || !s) return null; const fin = Math.min(this.dur, a.bgm.end ?? this.dur);
    const key = [a.bpm, a.beat0, a.bgm.offset, a.bgm.fit, a.beats?.length, a.beats?.[0], fin].join(), pcm = this.assets.get(a.bgm.src)?.pcm; if (!pcm) return null;
    if (this.pl.key !== key || this.pl.x !== s.x) this.pl = { key, x: s.x, v: arrange(pcm, a, fin) };
    return this.pl.v;
  }
  private songT(t: number): number {
    const ps = this.parts(); return ps ? songAt(ps, t) : t + (this.spec?.bgm?.offset ?? 0);
  }
  private bt = { key: "", v: [] as number[] };
  /** 動画の時間での拍の並び */
  beats(until = 600): number[] {
    const a = this.spec;
    if (!a) return [];
    const ps = a.beats?.length ? this.parts() : null, key = [a.bpm, a.beat0, a.bgm?.offset, a.beats?.length, a.beats?.[0], until, ps?.map((x) => x.at + ":" + x.head)].join();
    if (key === this.bt.key) return this.bt.v;
    const out: number[] = [];
    if (a.beats?.length && ps && ps.length > 1) ps.forEach((x, i) => { const e = i < ps.length - 1 ? x.head + x.len - 0.03 : Infinity; for (const b of a.beats!) if (b >= x.head - 0.03 && b < e) out.push(Math.max(0, x.at + b - x.head)); });
    else if (a.beats?.length) for (const b of a.beats) { const t = b - (a.bgm?.offset ?? 0); if (t > -0.02) out.push(Math.max(0, t)); }
    else { const p = 60 / Math.max(20, a.bpm || 120); for (let t = a.beat0 ?? 0; t < until; t += p) if (t > -0.02) out.push(t); }
    this.bt = { key, v: out };
    return out;
  }

  env: Env = {
    image: (id, layer) => { const a = this.assets.get(id); return !a ? null : a.meta.kind === "video" ? this.vids.get(id + "|" + layer)?.cur?.canvas ?? null : a.img ?? null; },
    imageSize: (id) => { const m = this.assets.get(id)?.meta; return m?.w && m.h ? { w: m.w, h: m.h } : null; },
    beat: (t) => {
      const b = this.beats(); let lo = 0, hi = b.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (b[m]! <= t + 1e-6) lo = m + 1; else hi = m; }
      const len = 60 / (this.spec?.bpm || 120);
      return lo === 0 ? { since: 9, index: -1, len } : { since: t - b[lo - 1]!, index: lo - 1, len: b[lo] ? b[lo]! - b[lo - 1]! : len };
    },
    level: (t) => { const s = this.song; if (!s) return Math.exp(-this.env.beat(t).since * 5) * 0.7; const c = Math.round(this.songT(t) * s.sr); let e = 0; for (let i = -1024; i < 1024; i += 2) { const v = s.x[c + i] ?? 0; e += v * v; } return Math.min(1, Math.sqrt(e / 1024) * 3); },
    spectrum: (t, n) => {
      if (this.song) return spectrumAt(this.song.x, this.song.sr, this.songT(t), n);
      // 曲がまだ無い時は、拍に合わせた見本の動き
      const b = this.env.beat(t), k = Math.exp(-b.since * 6), o = new Float32Array(n);
      for (let i = 0; i < n; i++) { const u = i / n; o[i] = Math.max(0.04, (1 - u * 0.6) * (0.25 + 0.55 * k * (1 - u)) * (0.55 + 0.45 * Math.sin(i * 1.7 + t * 5 + Math.sin(i * 0.9) * 3)) + 0.12 * Math.abs(Math.sin(i * 2.3 + t * 9)) * (0.4 + u)); }
      return o;
    },
    wave: (t, n) => { const o = new Float32Array(n), s = this.song; if (s) { const c = this.songT(t) * s.sr; for (let i = 0; i < n; i++) o[i] = (s.x[Math.round(c + (i - n / 2) * 12)] ?? 0) * 1.6; } else { const k = 0.3 + 0.7 * Math.exp(-this.env.beat(t).since * 4); for (let i = 0; i < n; i++) o[i] = k * 0.6 * Math.sin(i * 0.55 + t * 12) * Math.sin(i * 0.13 + t * 3); } return o; }
  };

  private vmax = 1920;
  /** 動画素材を読む細かさ（長辺の画素）。編集中は 1920 まで、4K で書き出す時は元の細かさまで上げる */
  setVideoMax(n: number): void { const v = Math.max(1920, Math.round(n)); if (v === this.vmax) return; this.vmax = v; for (const x of this.vids.values()) void x.it?.return(undefined); this.vids.clear(); }
  /** 時刻 t を描くのに要る動画のコマを用意する（残像は t の前後も重ねるので、場面の境目では隣の場面の分も） */
  async prepare(p: Project, t: number): Promise<void> {
    const jobs: Promise<void>[] = [], st = sceneStarts(p), total = p.scenes.reduce((s, x) => s + x.dur, 0);
    const visit = (ls: Layer[], tl: number, dur: number) => {
      for (const l of ls) if (l.type === "image" && l.src && this.assets.get(l.src)?.meta.kind === "video") {
        const [a, b] = layerSpan(l, dur); if (tl >= a - 0.05 && (l.end == null || tl < b + 0.05)) jobs.push(this.frame(l, Math.max(0, tl - a)));
      }
    };
    p.scenes.forEach((s, i) => { const a = st[i]!, ln = (q?: Scene) => Math.max(0, ...(q?.link ?? []).map((n) => n.dur ?? 0.9)), lead = Math.max(ln(s), s.trans && s.trans.type !== "cut" ? s.trans.dur ?? 0.6 : 0), nx = p.scenes[i + 1]?.trans, tail = Math.max(ln(p.scenes[i + 1]), nx && nx.type !== "cut" ? nx.dur ?? 0.6 : 0); if (t >= a - lead - 0.05 && t < a + s.dur + tail + 0.05) visit(s.layers, Math.max(0, t - a), s.dur); });
    visit(p.overlays, t, total);
    if (jobs.length) await Promise.all(jobs);
  }
  private async frame(l: ImageLayer, tl: number): Promise<void> {
    const a = this.assets.get(l.src!); if (!a?.input) return;
    const key = l.src! + "|" + l.id; let v = this.vids.get(key);
    if (!v) { const tr = await a.input.getPrimaryVideoTrack(); if (!tr) return; const k = Math.min(1, this.vmax / Math.max(tr.displayWidth, tr.displayHeight)); v = { sink: new CanvasSink(tr, { width: Math.round(tr.displayWidth * k), height: Math.round(tr.displayHeight * k), fit: "fill", poolSize: 4 }), it: null, cur: null, next: null, done: false }; this.vids.set(key, v); }
    const D = a.meta.dur ?? 1; let T = (l.from ?? 0) + played(l.speed, tl); T = Math.min((l.loopVideo !== false ? T % D : T) + 0.002, D - 0.001); // WebM などはコマの時刻をミリ秒に丸めているので、その分だけ先を見る
    if (v.cur && T >= v.cur.t - 1e-4 && T < v.cur.t + v.cur.d + 1e-4) return;
    if (!v.it || !v.cur || T < v.cur.t || T > v.cur.t + 1.2) { await v.it?.return(undefined); v.it = v.sink.canvases(T) as VideoState["it"]; v.next = null; v.done = false; const f = await v.it!.next(); if (f.done || !f.value) { v.done = true; return; } v.cur = vidCanvas(f.value); }
    while (!v.done && T >= v.cur.t + v.cur.d - 1e-4) { const f = await v.it!.next(); if (f.done || !f.value) { v.done = true; v.it = null; break; } v.cur = vidCanvas(f.value); }
  }
}
