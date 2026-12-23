import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, StreamTarget, WebMOutputFormat, canEncodeAudio, canEncodeVideo, VideoSample, VideoSampleSource } from "mediabunny";
import { Zip, ZipPassThrough } from "fflate";
import { wavBlob, SR, type Mixed } from "../audio/mix";
import { ensureFonts } from "../engine/fonts";
import type { Media } from "../engine/media";
import { fontNeeds } from "../engine/needs";
import { duration, Renderer } from "../engine/render";
import type { Project } from "../engine/types";
import { encodeGif, GifWriter } from "./gif";
import { BT709, toI420 } from "./yuv";

export type Format = "mp4" | "webm" | "alpha" | "png" | "gif" | "wav";
export const FORMATS: { id: Format; label: string; note: string }[] = [
  { id: "mp4", label: "MP4", note: "どこでも使える標準の形式（H.264＋AAC）" },
  { id: "webm", label: "WebM", note: "軽くてきれい。ホームページ向き（VP9＋Opus）" },
  { id: "alpha", label: "透過 WebM", note: "背景を抜いて、ほかの動画編集ソフトに重ねる" },
  { id: "png", label: "PNG 連番", note: "劣化なし。After Effects などに渡す" },
  { id: "gif", label: "GIF", note: "短い動き向け。音は入らない" },
  { id: "wav", label: "音だけ（WAV）", note: "仕上げ済みの音を1本で" }
];
export interface ExportJob {
  project: Project; media: Media; format: Format;
  /** 1 = プロジェクトの大きさのまま。2 で 1080p が 4K になる */
  scale?: number; fps?: number;
  /** 1コマを何回に分けて描いて重ねるか（1でブレなし） */
  blur?: number; shutter?: number;
  /** 画質 0=軽い 1=標準 2=高い 3=最高 */
  quality?: number;
  /** 書き出す範囲（秒） */
  range?: [number, number];
  transparent?: boolean;
  mix?: () => Promise<Mixed>;
  onProgress?: (r: number, note?: string) => void; signal?: AbortSignal;
  /** 大きな動画を直接ファイルへ書く時の書き込み先 */
  sink?: FileSystemWritableFileStream;
}
export interface ExportResult { blob: Blob | null; ext: string; w: number; h: number; fps: number; dur: number; codec: string; note?: string }

export const sizeOf = (p: { w: number; h: number }, scale: number): [number, number] => [Math.max(2, Math.round((p.w * scale) / 2) * 2), Math.max(2, Math.round((p.h * scale) / 2) * 2)];
const BPP = [0.09, 0.17, 0.28, 0.5];
export const bitrateOf = (w: number, h: number, fps: number, q: number): number => Math.round(Math.max(1.2e6, Math.min(120e6, w * h * Math.pow(fps / 30, 0.7) * 30 * BPP[q]!)));

/** タブが裏に回っても遅くならないよう、タイマーではなく通信路を使って処理を譲る */
const ch = typeof MessageChannel !== "undefined" ? new MessageChannel() : null; const waits: (() => void)[] = [];
if (ch) ch.port1.onmessage = () => waits.shift()?.();
const breathe = (): Promise<void> => (ch ? new Promise((r) => { waits.push(r); ch.port2.postMessage(0); }) : new Promise((r) => setTimeout(r)));
const stop = (s?: AbortSignal): void => { if (s?.aborted) throw new DOMException("中止しました", "AbortError"); };

/** この環境で作れる種類と、受け付ける最大の細かさ（1秒のビット数。0 は作れない）。
 *  作れるかは実際に使う値で聞く。Windows の Chrome と Edge の AAC は 192kbps までで、既定の値で聞くと「作れる」と返る */
export async function encoders(w: number, h: number, bitrate = 20e6): Promise<{ avc: number; vp9: number; aac: number; opus: number }> {
  if (typeof VideoEncoder === "undefined") return { avc: 0, vp9: 0, aac: 0, opus: 0 };
  const first = async (rates: number[], ok: (r: number) => Promise<boolean>): Promise<number> => { for (const r of rates) if (await ok(r).catch(() => false)) return r; return 0; };
  const vr = [bitrate, ...[40e6, 20e6, 10e6, 5e6].filter((x) => x < bitrate)], ar = [256e3, 192e3, 160e3, 128e3, 96e3];
  const video = (c: "avc" | "vp9") => first(vr, (r) => canEncodeVideo(c, { width: w, height: h, bitrate: r, latencyMode: "quality" })), audio = (c: "aac" | "opus") => first(ar, (r) => canEncodeAudio(c, { numberOfChannels: 2, sampleRate: SR, bitrate: r }));
  const [avc, vp9, aac, opus] = await Promise.all([video("avc"), video("vp9"), audio("aac"), audio("opus")]);
  return { avc, vp9, aac, opus };
}

export async function exportProject(j: ExportJob): Promise<ExportResult> {
  const p: Project = { ...j.project, fps: j.fps ?? j.project.fps }, fps = p.fps, D = duration(p), [a, b] = j.range ?? [0, D], dur = Math.max(1 / fps, Math.min(D, b) - a), scale = j.scale ?? 1, [W, H] = sizeOf(p, scale), N = Math.max(1, Math.round(dur * fps));
  const say = j.onProgress ?? (() => {}), silent = j.format === "png" || j.format === "gif";
  say(0, "音と文字を準備しています");
  const mixed = !silent && j.mix ? await j.mix() : null; stop(j.signal);
  const cut = (): [Float32Array, Float32Array] => { const s = Math.round(a * SR), n = Math.round(dur * SR); return [mixed!.ch[0].slice(s, s + n), mixed!.ch[1].slice(s, s + n)]; };
  const done = (blob: Blob | null, ext: string, codec: string, note?: string): ExportResult => { say(1); return { blob, ext, w: W, h: H, fps, dur, codec, ...(note ? { note } : {}) }; };
  if (j.format === "wav") { if (!mixed) throw new Error("音がありません"); return done(wavBlob(cut()), "wav", "PCM 16bit 48kHz"); }
  await ensureFonts(fontNeeds(p)); j.media.setAudio(p.audio, duration(p));

  j.media.setVideoMax(Math.max(p.w, p.h) * scale); const cv = document.createElement("canvas"), R = new Renderer(cv), alpha = j.transparent || j.format === "alpha";
  const draw = async (i: number): Promise<void> => { const t = a + i / fps; await j.media.prepare(p, t); R.render(p, t, j.media.env, { scale, blur: j.blur ?? 1, shutter: j.shutter ?? 180, transparent: alpha }); };
  const each = async (f: (i: number) => Promise<void>): Promise<void> => {
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      stop(j.signal); await draw(i); await f(i);
      if (i % 3 === 0 || i === N - 1) { const r = (i + 1) / N, left = ((performance.now() - t0) / (i + 1)) * (N - i - 1); say(r * 0.985, i > 8 ? `残り およそ ${left > 90000 ? Math.round(left / 60000) + "分" : Math.max(1, Math.round(left / 1000)) + "秒"}` : "描いています"); await breathe(); }
    }
  };
  try {
    if (j.format === "png") {
      const parts: BlobPart[] = [], z = new Zip((e, d) => { if (e) throw e; parts.push(d as BlobPart); });
      await each(async (i) => { const bl = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png")); if (!bl) throw new Error("画像を作れませんでした"); const f = new ZipPassThrough(`${String(i).padStart(5, "0")}.png`); z.add(f); f.push(new Uint8Array(await bl.arrayBuffer()), true); });
      z.end(); return done(new Blob(parts, { type: "application/zip" }), "zip", "PNG 連番");
    }
    if (j.format === "gif") {
      const g = new GifWriter(W, H, fps), c2 = document.createElement("canvas"); c2.width = W; c2.height = H; const x = c2.getContext("2d", { willReadFrequently: true })!;
      await each(async () => { x.drawImage(cv, 0, 0); encodeGif(g, x.getImageData(0, 0, W, H).data); });
      return done(g.blob(), "gif", "GIF 256色");
    }
    // 動画
    const can = await encoders(W, H, bitrateOf(W, H, fps, j.quality ?? 2)); let codec: "avc" | "vp9", mp4 = j.format === "mp4", note: string | undefined;
    if (mp4 && can.avc) codec = "avc"; else if (can.vp9) { codec = "vp9"; if (mp4) { mp4 = false; note = "このブラウザは MP4 を作れないため、WebM で書き出しました。Chrome か Edge を使うと MP4 にできます。"; } } else throw new Error("このブラウザでは動画を書き出せません。パソコンの Chrome か Edge の最新版を使ってください。");
    if (alpha && codec === "avc") { codec = "vp9"; mp4 = false; }
    if (mixed && !can.opus && !(mp4 && can.aac)) throw new Error("このブラウザでは音声を書き出せません。Chrome か Edge の最新版を使ってください。");
    if (mixed && mp4 && !can.aac) note = "このブラウザは AAC を作れないため、音は Opus で入れました。古い再生ソフトで音が出ない時は、Chrome・Edge・Safari で書き出してください。";
    const target = j.sink ? new StreamTarget(j.sink as never, { chunked: true }) : new BufferTarget();
    const out = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: j.sink ? false : "in-memory" }) : new WebMOutputFormat(), target });
    const enc = { codec, bitrate: can[codec], keyFrameInterval: 1, latencyMode: "quality" as const, ...(alpha ? { alpha: "keep" as const } : {}) }, vc = alpha ? new CanvasSource(cv, enc) : null, vr = alpha ? null : new VideoSampleSource(enc), vs = (vc ?? vr)!, px = alpha ? null : new Uint8Array(W * H * 4), gl = R.g.gl;
    out.addVideoTrack(vs, { frameRate: fps });
    let as: AudioBufferSource | null = null;
    if (mixed) { as = new AudioBufferSource(mp4 && can.aac ? { codec: "aac", bitrate: can.aac } : { codec: "opus", bitrate: can.opus }); out.addAudioTrack(as); }
    await out.start();
    try {
      if (as) { const c = cut(), ab = new AudioBuffer({ length: c[0].length, numberOfChannels: 2, sampleRate: SR }); ab.copyToChannel(c[0] as Float32Array<ArrayBuffer>, 0); ab.copyToChannel(c[1] as Float32Array<ArrayBuffer>, 1); await as.add(ab); as.close(); }
      await each(async (i) => {
        if (vc) { await vc.add(i / fps, 1 / fps); return; }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); const f = new VideoSample(toI420(px!, W, H), { format: "I420", codedWidth: W, codedHeight: H, timestamp: i / fps, duration: 1 / fps, colorSpace: BT709 }); try { await vr!.add(f); } finally { f.close(); }
      });
      vs.close(); say(0.99, "まとめています"); await out.finalize();
    } catch (e) { await out.cancel().catch(() => undefined); throw e; }
    const buf = target instanceof BufferTarget ? target.buffer : null;
    return done(buf ? new Blob([buf], { type: mp4 ? "video/mp4" : "video/webm" }) : null, mp4 ? "mp4" : "webm", `${codec === "avc" ? "H.264" : "VP9"}${mixed ? (mp4 && can.aac ? "＋AAC" : "＋Opus") : ""}`, note);
  } finally { j.media.setVideoMax(0); R.g.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}

/** 1枚の絵として書き出す */
export async function still(p: Project, media: Media, t: number, scale = 1, type = "image/png", transparent = false): Promise<Blob> {
  await ensureFonts(fontNeeds(p)); media.setAudio(p.audio, duration(p)); await media.prepare(p, t);
  const cv = document.createElement("canvas"), R = new Renderer(cv);
  try { R.render(p, t, media.env, { scale, transparent }); return await new Promise<Blob>((r, x) => cv.toBlob((b) => (b ? r(b) : x(new Error("画像を作れませんでした"))), type, 0.94)); }
  finally { R.g.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
