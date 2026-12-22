import { mixdown, SR, wavBlob } from "../audio/mix";
import { ensureAudio, mixSource } from "../audio/library";
import { ensureFonts, fontState } from "../engine/fonts";
import { Media } from "../engine/media";
import { fontNeeds } from "../engine/needs";
import { cueTimes, duration, Renderer } from "../engine/render";
import type { AssetMeta, Project } from "../engine/types";
import { resizeProject } from "../kit/edit";
import { sanitize } from "../engine/sanitize";
import { readAny } from "../ai/any";

/** 画面なしで使う窓口。コマンドラインの書き出しや点検から呼ぶ */
export class Headless {
  media = new Media(); p: Project | null = null; private R: Renderer | null = null; private cv = document.createElement("canvas");
  /** 台本か作品の JSON と、素材（id → data URL か URL）を読み込む */
  async load(text: string, assets: Record<string, string> = {}, size?: [number, number]): Promise<{ name: string; w: number; h: number; fps: number; dur: number; scenes: { name: string; at: number; dur: number }[]; notes: string[]; fonts: string[] }> {
    const { project, notes } = sanitize(readAny(text)); let p = project; if (size && (size[0] !== p.w || size[1] !== p.h)) p = resizeProject(p, size[0], size[1]);
    for (const a of p.assets as AssetMeta[]) { const u = assets[a.id]; if (u) await this.media.add(a, await (await fetch(u)).blob()); else notes.push(`素材「${a.name}」がありません`); }
    this.p = p; const miss = await this.fonts(); let t = 0; return { name: p.name, w: p.w, h: p.h, fps: p.fps, dur: duration(p), scenes: p.scenes.map((s) => { const r = { name: s.name ?? "", at: t, dur: s.dur }; t += s.dur; return r; }), notes, fonts: miss };
  }
  json(): string { return JSON.stringify(this.p); }
  private async fonts(): Promise<string[]> { const n = fontNeeds(this.p!); await ensureFonts(n); return [...new Set(n.map((x) => x.family))].filter((f) => fontState.failed.has(f)); }
  /** 仕上げ済みの音を WAV で返す */
  async wav(from = 0, to = duration(this.p!)): Promise<Blob> { const p = this.p!; await ensureAudio(p, this.media); const c = cueTimes(p).map((x) => ({ t: x.at, sound: x.sound, vol: x.vol, pan: x.pan, rate: x.rate })), S = await mixSource(c.map((x) => x.sound), this.media), m = mixdown(p.audio, duration(p), S, 0, c); return wavBlob(m.ch.map((x) => x.subarray(Math.round(from * SR), Math.round(to * SR)))); }
  /** 時刻 t の絵を描いてキャンバスを返す */
  async frame(t: number, o: { scale?: number; blur?: number; shutter?: number; transparent?: boolean } = {}): Promise<HTMLCanvasElement> { const p = this.p!; this.R ??= new Renderer(this.cv); this.media.setAudio(p.audio); if (p.audio.bgm) await ensureAudio(p, this.media); await this.media.prepare(p, t); this.R.render(p, t, this.media.env, { scale: o.scale ?? 1, blur: o.blur, shutter: o.shutter ?? 180, transparent: o.transparent }); return this.cv; }
  /** 上から下へ並んだ RGBA */
  async rgba(t: number, o: Parameters<Headless["frame"]>[1] = {}): Promise<Uint8Array> { await this.frame(t, o); const g = this.R!.g.gl, w = this.cv.width, h = this.cv.height, b = new Uint8Array(w * h * 4), r = new Uint8Array(w * h * 4), q = w * 4; g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, b); for (let y = 0; y < h; y++) r.set(b.subarray(y * q, (y + 1) * q), (h - 1 - y) * q); return r; }
}
