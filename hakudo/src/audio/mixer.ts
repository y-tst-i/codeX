import type { Media } from "../engine/media";
import { cueTimes, dipTimes, duration } from "../engine/render";
import type { Project } from "../engine/types";
import { ensureAudio } from "./library";
import { mixdown, type Mixed, type Pcm } from "./mix";
import type { MixJob } from "./mixer.worker";
import MixerWorker from "./mixer.worker?worker&inline";

/** 音の作り方が同じかどうかの目印 */
export const mixKey = (p: Project): string => JSON.stringify([dipTimes(p), p.audio.bgm, p.audio.voice, p.audio.sfxVol, p.audio.voiceVol, p.audio.duck, p.audio.lufs, cueTimes(p).map((c) => [+c.at.toFixed(4), c.sound, c.vol, c.pan, c.rate]), +duration(p).toFixed(4)]);

/** 画面を止めないよう別の処理でミックスする。使えない環境では同じ計算をその場でする */
export class Mixer {
  private w: Worker | null | undefined;
  private sent = new Map<string, unknown>();
  private n = 0; private wait = new Map<number, (m: Mixed) => void>();
  constructor(private media: Media) {}
  private async worker(): Promise<Worker | null> {
    if (this.w !== undefined) return this.w;
    try {
      const w = new MixerWorker();
      const ok = await new Promise<boolean>((r) => { w.onmessage = () => r(true); w.onerror = () => r(false); setTimeout(() => r(false), 3000); w.postMessage("ping"); });
      if (!ok) { w.terminate(); return (this.w = null); }
      w.onmessage = (e: MessageEvent<Mixed & { id: number }>) => { this.wait.get(e.data.id)?.(e.data); this.wait.delete(e.data.id); };
      return (this.w = w);
    } catch { return (this.w = null); }
  }
  async mix(p: Project): Promise<Mixed> {
    const src = await ensureAudio(p, this.media), cues = cueTimes(p).map((c) => ({ t: c.at, sound: c.sound, vol: c.vol, pan: c.pan, rate: c.rate })), dur = duration(p), w = await this.worker();
    if (!w) return mixdown({ ...p.audio, dips: dipTimes(p) }, dur, src, 0, cues);
    const add: [string, Pcm][] = [], put = (k: string, v: Pcm | undefined) => { if (v && this.sent.get(k) !== v.ch[0]) { this.sent.set(k, v.ch[0]); add.push([k, v]); } };
    if (p.audio.bgm) put("p:" + p.audio.bgm.src, src.pcm(p.audio.bgm.src));
    for (const v of p.audio.voice) put("p:" + v.src, src.pcm(v.src));
    for (const c of cues) put("s:" + c.sound, src.sfx(c.sound));
    const id = ++this.n, job: MixJob = { id, audio: { ...p.audio, dips: dipTimes(p) }, dur, cues, add };
    return new Promise((r) => { this.wait.set(id, r); w.postMessage(job); });
  }
}
