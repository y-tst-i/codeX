import { mixKey, Mixer } from "../audio/mixer";
import type { Mixed } from "../audio/mix";
import { ensureFonts, fontState } from "../engine/fonts";
import { Media } from "../engine/media";
import { fontNeeds } from "../engine/needs";
import { duration, Renderer } from "../engine/render";
import type { Project } from "../engine/types";
import { get, onAny, onDoc, P, setTime, time, toast, U, ui } from "./store";

export const media = new Media();
export const mixer = new Mixer(media);

/** 画面に絵を出し、音を鳴らす役。時刻は音の時計に合わせる */
class Player {
  R: Renderer | null = null; canvas: HTMLCanvasElement | null = null;
  private ac: AudioContext | null = null; private node: AudioBufferSourceNode | null = null; private gain: GainNode | null = null;
  private mixed: { key: string; m: Mixed } | null = null; private job: { key: string; p: Promise<Mixed> } | null = null;
  private t0 = 0; private at0 = 0; private raf = 0; private dirty = true; private drawing = false; private lastFrame = -1; private fontKey = ""; private pre = 0;
  private box = 900; private cost = 16; auto = 1; volume = 1; lost = false;
  onDraw = new Set<() => void>();

  constructor() {
    onDoc((p) => { media.setAudio(p.audio, duration(p)); this.fonts(p); this.invalidate(); if (time() > duration(p)) this.seek(Math.max(0, duration(p) - 0.01)); clearTimeout(this.pre); this.pre = setTimeout(() => { if (U().view === "edit" && P().scenes.length) this.mix().catch(() => undefined); }, 700) as unknown as number; if (U().playing && this.mixed && this.mixed.key !== mixKey(p)) this.restartSoon(); });
    let q = U().quality, ed = U().editing; onAny(() => { const u = U(); if (u.quality !== q || u.editing !== ed) { q = u.quality; ed = u.editing; this.invalidate(); } });
  }
  attach(c: HTMLCanvasElement): void {
    this.canvas = c;
    try { this.R = new Renderer(c); } catch { ui({ busy: null }); toast("このブラウザでは絵を描けません（WebGL2 が必要です）。設定で「ハードウェア アクセラレーション」を入れてください", "bad"); return; }
    c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    c.addEventListener("webglcontextrestored", () => { this.lost = false; this.R = new Renderer(c); this.invalidate(); });
    this.fonts(P()); this.invalidate();
  }
  detach(): void { this.pause(); cancelAnimationFrame(this.raf); this.raf = 0; this.R?.g.gl.getExtension("WEBGL_lose_context")?.loseContext(); this.R = null; this.canvas = null; }
  setBox(px: number): void { if (Math.abs(px - this.box) > 4) { this.box = px; this.invalidate(); } }
  private fonts(p: Project): void {
    const n = fontNeeds(p), k = n.map((x) => x.family + x.weight + x.text.length).join();
    if (k === this.fontKey) return; this.fontKey = k;
    const e = fontState.epoch; ensureFonts(n).then(() => { if (fontState.epoch !== e) this.invalidate(); }).catch(() => undefined);
  }
  scale(): number { const p = P(), q = U().quality, fit = this.box / p.w; return q === "full" ? 1 : q === "half" ? 0.5 : q === "third" ? 1 / 3 : Math.max(0.16, Math.min(1, fit * (U().playing ? this.auto : 1))); }
  invalidate(): void { this.dirty = true; if (!this.raf) this.raf = requestAnimationFrame(this.tick); }
  private tick = (): void => {
    this.raf = 0; const p = P(), playing = U().playing; if (!this.R || !p.scenes.length) return;
    if (playing) {
      const D = duration(p), L = U().loop, end = L ? L[1] : D; let t = this.clock();
      if (t >= end - 1e-3) { if (L) { this.start(L[0]); t = L[0]; } else { this.pause(); this.seek(D - 1 / p.fps); return; } }
      setTime(t); const f = Math.floor(t * p.fps); if (f !== this.lastFrame || this.dirty) { this.lastFrame = f; void this.draw(f / p.fps); }
      this.raf = requestAnimationFrame(this.tick);
    } else if (this.dirty) void this.draw(time());
  };
  private async draw(t: number): Promise<void> {
    if (this.drawing) { if (!U().playing) this.invalidate(); return; }
    this.drawing = true; this.dirty = false;
    try {
      const p = P(); await media.prepare(p, t); if (!this.R || this.lost) return;
      const a = performance.now(); this.R.render(p, t, media.env, { scale: this.scale(), hide: U().editing ?? undefined });
      if (U().playing) { this.R.g.gl.flush(); this.cost = this.cost * 0.85 + (performance.now() - a) * 0.15; if (U().quality === "auto") { if (this.cost > 26 && this.auto > 0.4) { this.auto *= 0.85; this.cost = 18; } else if (this.cost < 9 && this.auto < 1) this.auto = Math.min(1, this.auto * 1.05); } }
      for (const f of this.onDraw) f();
    } catch (e) { console.error(e); } finally { this.drawing = false; if (this.dirty && !this.raf) this.raf = requestAnimationFrame(this.tick); }
  }
  /** 今の絵をすぐ描いて終わるまで待つ（切り抜き・点検用） */
  async now(): Promise<void> { while (this.drawing) await new Promise((r) => setTimeout(r, 4)); await this.draw(time()); }

  private clock(): number { return this.ac && this.node ? this.at0 + Math.max(0, this.ac.currentTime - this.t0 - Math.min(0.2, this.ac.outputLatency || 0)) : this.at0 + (performance.now() / 1000 - this.t0); }
  mix(): Promise<Mixed> {
    const p = P(), key = mixKey(p);
    if (this.mixed?.key === key) return Promise.resolve(this.mixed.m);
    if (this.job?.key === key) return this.job.p;
    const j = mixer.mix(p).then((m) => { this.mixed = { key, m }; if (this.job?.key === key) this.job = null; return m; });
    j.catch(() => { if (this.job?.key === key) this.job = null; }); this.job = { key, p: j }; return j;
  }
  async play(): Promise<void> {
    const p = P(); if (U().playing || !p.scenes.length) return;
    try { this.ac ??= new AudioContext({ sampleRate: 48000 }); if (!this.gain) { this.gain = this.ac.createGain(); this.gain.connect(this.ac.destination); } await this.ac.resume(); } catch { this.ac = null; }
    let t = time(); const L = U().loop, D = duration(p); if (L && (t < L[0] || t >= L[1] - 0.02)) t = L[0]; else if (t >= D - 0.06) t = 0;
    const need = this.mixed?.key !== mixKey(p); if (need) ui({ busy: "音を準備しています" });
    let ok = true; try { await this.mix(); } catch (e) { ok = false; toast(`音を用意できませんでした：${(e as Error).message}`, "bad"); } if (need) ui({ busy: null });
    if (P() !== p && get().ui.view !== "edit") return;
    ui({ playing: true, editing: null }); this.start(t, ok); this.invalidate();
  }
  private start(t: number, sound = true): void {
    this.stopNode(); this.at0 = t; this.lastFrame = -1; const m = this.mixed?.m;
    if (this.ac && sound && m) {
      const b = this.ac.createBuffer(2, m.ch[0].length, 48000); b.copyToChannel(m.ch[0] as Float32Array<ArrayBuffer>, 0); b.copyToChannel(m.ch[1] as Float32Array<ArrayBuffer>, 1);
      const n = this.ac.createBufferSource(); n.buffer = b; this.gain!.gain.value = this.volume; n.connect(this.gain!); const at = this.ac.currentTime + 0.03; n.start(at, Math.min(t, b.duration - 0.001)); this.node = n; this.t0 = at;
    } else this.t0 = performance.now() / 1000;
  }
  private rs = 0;
  private restartSoon(): void { clearTimeout(this.rs); this.rs = setTimeout(() => { void this.mix().then(() => { if (U().playing) this.start(this.clock()); }).catch(() => undefined); }, 350) as unknown as number; }
  private stopNode(): void { try { this.node?.stop(); } catch { /* まだ始まっていない */ } this.node?.disconnect(); this.node = null; }
  setVolume(v: number): void { this.volume = v; if (this.gain) this.gain.gain.value = v; }
  pause(): void { if (!U().playing) return; const t = Math.min(duration(P()), this.clock()); this.stopNode(); ui({ playing: false }); this.seek(t); }
  /** 開いた直後は、題字が出そろった所を見せておく。最初の再生は頭から始める */
  private fresh = -1;
  welcome(): void { const s = P().scenes[0]; if (!s) return; this.seek(Math.min(s.dur * 0.6, 2.4)); this.fresh = time(); }
  toggle(): void { if (U().playing) { this.pause(); return; } if (this.fresh >= 0 && Math.abs(time() - this.fresh) < 1e-6) this.seek(0); this.fresh = -1; void this.play(); }
  /** 時刻を移す。コマの境目に揃える */
  seek(t: number): void { const p = P(), D = duration(p), f = Math.max(0, Math.min(Math.max(0, Math.round(D * p.fps) - 1), Math.round(t * p.fps))) / p.fps; if (U().playing) this.start(f); setTime(f); this.invalidate(); }
  step(n: number): void { this.pause(); this.seek(time() + n / P().fps); }

  /** 音の試し聞き */
  private demo: AudioBufferSourceNode | null = null;
  async audition(pcm: { ch: Float32Array[]; sr: number }, max = 0, onEnd?: () => void): Promise<void> {
    this.ac ??= new AudioContext({ sampleRate: 48000 }); await this.ac.resume(); this.hush();
    const b = this.ac.createBuffer(pcm.ch.length, pcm.ch[0]!.length, pcm.sr); pcm.ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    const n = this.ac.createBufferSource(), g = this.ac.createGain(); g.gain.value = 0.75 * this.volume; n.buffer = b; n.connect(g).connect(this.ac.destination); n.start(0, 0, max || undefined); this.demo = n; n.onended = () => { if (this.demo === n) this.demo = null; onEnd?.(); };
  }
  hush(): void { const d = this.demo; this.demo = null; try { d?.stop(); } catch { /* 済み */ } }
}
export const player = new Player();
