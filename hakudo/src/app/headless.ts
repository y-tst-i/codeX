import { mixdown, SR, wavBlob } from "../audio/mix";
import { ensureAudio, mixSource } from "../audio/library";
import { ensureFonts, fontState } from "../engine/fonts";
import { Media } from "../engine/media";
import { fontNeeds } from "../engine/needs";
import { layoutText } from "../engine/text";
import { linkSpan, linksOf, members } from "../engine/link";
import { cueTimes, dipTimes, duration, layerQuad, Renderer, sceneStarts } from "../engine/render";
import type { AssetMeta, Layer, Project } from "../engine/types";
import { resizeProject } from "../kit/edit";
import { sanitize } from "../engine/sanitize";
import { readAny } from "../ai/any";
import { faint, inspect, ornament, say, readBy, shown, tidy, type Find, type Geo } from "../kit/inspect";
import { dataBlob, measured } from "./measure";
import { logoMarks } from "../kit/brand";
import { brandProject } from "../kit/edit";
import { HOLLOW_FIX, starNote } from "../kit/watch";
import { wishNotes } from "../kit/wish";
import { waiting } from "../kit/way";

/** 画面なしで使う窓口。コマンドラインの書き出しや点検から呼ぶ */
export class Headless {
  media = new Media(); p: Project | null = null; private R: Renderer | null = null; private cv = document.createElement("canvas");
  /** 台本か作品の JSON と、素材（id → data URL か URL）を読み込む */
  async load(text: string, assets: Record<string, string> = {}, size?: [number, number]): Promise<{ name: string; w: number; h: number; fps: number; dur: number; scenes: { name: string; at: number; dur: number }[]; notes: string[]; fonts: string[] }> {
    const { project, notes } = sanitize(readAny(text)); let p = project; if (size && (size[0] !== p.w || size[1] !== p.h)) p = resizeProject(p, size[0], size[1]);
    for (const a of p.assets as AssetMeta[]) { const u = assets[a.id] ?? a.data; delete a.data; if (u) await this.media.add(a, u.startsWith("data:") ? dataBlob(u) : await (await fetch(u)).blob()); else notes.push(`素材「${a.name}」がありません`); }
    if (p.brand?.logo) { const b = measured(p.brand, this.media); if (b) p = brandProject(p, b); notes.push(...logoMarks(p).notes.filter((n) => !notes.includes(n))); }
    for (const n of wishNotes(p)) notes.push("この動画だけの音で、まだ頼む物 " + n); if (waiting(p)) notes.push(`まだ仕上げではない：頼んだ画像が、あと${waiting(p)}枚届いていない`);
    this.p = p; const miss = await this.fonts(); let t = 0; return { name: p.name, w: p.w, h: p.h, fps: p.fps, dur: duration(p), scenes: p.scenes.map((s) => { const r = { name: s.name ?? "", at: t, dur: s.dur }; t += s.dur; return r; }), notes, fonts: miss };
  }
  json(): string { return JSON.stringify(this.p); }
  private async fonts(): Promise<string[]> { const n = fontNeeds(this.p!); await ensureFonts(n); return [...new Set(n.map((x) => x.family))].filter((f) => fontState.failed.has(f)); }
  /** 仕上げ済みの音を WAV で返す */
  async wav(from = 0, to = duration(this.p!)): Promise<Blob> { const p = this.p!; await ensureAudio(p, this.media); const c = cueTimes(p).map((x) => ({ t: x.at, sound: x.sound, vol: x.vol, pan: x.pan, rate: x.rate })), S = await mixSource(c.map((x) => x.sound), this.media), m = mixdown({ ...p.audio, dips: dipTimes(p) }, duration(p), S, 0, c); return wavBlob(m.ch.map((x) => x.subarray(Math.round(from * SR), Math.round(to * SR)))); }
  /** 時刻 t の絵を描いてキャンバスを返す */
  async frame(t: number, o: { scale?: number; blur?: number; shutter?: number; transparent?: boolean } = {}): Promise<HTMLCanvasElement> { const p = this.p!; this.R ??= new Renderer(this.cv); this.media.setVideoMax(Math.max(p.w, p.h) * (o.scale ?? 1)); this.media.setAudio(p.audio, duration(p)); if (p.audio.bgm) await ensureAudio(p, this.media); await this.media.prepare(p, t); this.R.render(p, t, this.media.env, { scale: o.scale ?? 1, blur: o.blur, shutter: o.shutter ?? 180, transparent: o.transparent }); return this.cv; }
  /** 下の行から並んだ RGBA（受け取る側で上下を返す） */
  async rgba(t: number, o: Parameters<Headless["frame"]>[1] = {}): Promise<Uint8Array<ArrayBuffer>> { await this.frame(t, o); const g = this.R!.g.gl, w = this.cv.width, h = this.cv.height, b = new Uint8Array(w * h * 4); g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, b); return b; }
  /** 小さい白黒の画面にした時の明るさ（0〜255）。人が一覧やスマホで見る時の見え方に近い */
  private async gray(p: Project, t: number, w: number): Promise<{ g: Float32Array; w: number; h: number }> {
    this.R ??= new Renderer(this.cv); await this.media.prepare(p, t); this.R.render(p, t, this.media.env, { scale: w / p.w }); const h = Math.round((w * p.h) / p.w); this.sm.width = w; this.sm.height = h; const c = this.sm.getContext("2d", { willReadFrequently: true })!; c.drawImage(this.cv, 0, 0, w, h); const d = c.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4]! * 0.299 + d[i * 4 + 1]! * 0.587 + d[i * 4 + 2]! * 0.114; return { g, w, h };
  }
  private sm = document.createElement("canvas");
  say = say;
  /** 自動の見直し。置き場所の計算に、実際に描いた絵での見え方（色の沈み・切り替わりの空白）を足す */
  async inspect(o: { pixels?: boolean } = {}): Promise<Find[]> {
    const p = this.p!, st = sceneStarts(p), geo: Geo = (q, s, l, tl, tAbs) => {
      const Q = layerQuad(q, s.layers, s, l, tl, tAbs, this.media.env); if (l.type !== "text" || l.curve) return Q.pts; const L = layoutText(l, q.fonts, Math.max(0, tl - (l.start ?? 0))).lines.filter((r) => r.w > 0 && r.h > 0); if (!L.length) return null;
      const X = (v: number) => v / Math.max(1, Q.w), Y = (v: number) => v / Math.max(1, Q.h), a = X(Math.min(...L.map((r) => r.x))), b = Y(Math.min(...L.map((r) => r.y))), c = X(Math.max(...L.map((r) => r.x + r.w))), d = Y(Math.max(...L.map((r) => r.y + r.h))), [A, B, C, D] = Q.pts as [[number, number], [number, number], [number, number], [number, number]], at = (u: number, v: number): [number, number] => [0, 1].map((k) => (A[k]! * (1 - u) + B[k]! * u) * (1 - v) + (D[k]! * (1 - u) + C[k]! * u) * v) as [number, number]; return [at(a, b), at(c, b), at(c, d), at(a, d)];
    }, F = inspect(p, geo); if (o.pixels === false) return F;
    this.media.setAudio(p.audio, duration(p)); if (p.audio.bgm) await ensureAudio(p, this.media); const land = p.w > p.h * 1.05, W = land ? 480 : 270;
    // 1. 文字や主役を消した絵と比べて、差が小さければ、地の色に沈んでいる
    for (const [i, s] of p.scenes.entries()) {
      const T = s.layers.flatMap((l): { ids: Set<string>; l: Layer; t: number; hero: boolean }[] => { if (l.type !== "text" || !l.text.replace(/[\s*“”"？！?!]/g, "") || ornament(s, l) || faint(l) || l.tag === "wall") return []; const [a, b] = shown(p, i, l); return b - a > 0.1 ? [{ ids: new Set([l.id]), l, t: Math.min(a + (b - a) * 0.6, readBy(s, l, [a, b])), hero: false }] : []; }), H = s.layers.filter((l) => l.tag === "hero" && !l.parent); if (H.length) T.push({ ids: new Set(H.map((l) => l.id)), l: H[0]!, t: Math.min(s.dur - 0.1, Math.max(s.dur * 0.6, Math.min(...H.map((l) => l.start ?? 0)) + 0.6)) /* 後から出る主役は、出そろってから */, hero: true });
      const base = new Map<string, Awaited<ReturnType<Headless["gray"]>>>();
      for (const q of T) {
        const at = st[i]! + q.t, key = at.toFixed(2); if (!base.has(key)) base.set(key, await this.gray(p, at, W)); const A = base.get(key)!, B = await this.gray({ ...p, scenes: p.scenes.map((x, k) => (k === i ? { ...x, layers: x.layers.map((l) => (q.ids.has(l.id) ? { ...l, opacity: 0 } : l)) } : x)) }, at, W);
        const D: number[] = []; for (let k = 0; k < A.g.length; k++) { const d = Math.abs(A.g[k]! - B.g[k]!); if (d > 4) D.push(d); } D.sort((a, b) => b - a); const top = D.slice(0, Math.max(6, Math.floor(D.length * 0.35))), v = D.length < 6 ? 0 : top.reduce((a, b) => a + b, 0) / top.length, name = `${i + 1}番目（${s.name ?? "場面"}）`, text = q.l.type === "text" ? q.l.text.replace(/\*/g, "").replace(/\s+/g, " ").slice(0, 14) : "";
        this.seen.push([i, q.hero ? "主役の絵" : text, +v.toFixed(0)]);
        if (v < (q.hero ? 26 : 48)) F.push({ kind: "sink", sev: v < (q.hero ? 14 : 30) ? 3 : 2, t: +at.toFixed(2), i, id: q.l.id, ...(text ? { text } : {}), msg: `${name}の${q.hero ? "主役の絵" : `「${text}」`}が、小さい白黒の画面では地に沈んで見えません（明るさの差 ${v.toFixed(0)}）`, fix: q.hero ? "地と明るさの違う色にするか、ふちを付ける" : "文字の色か、地の色（ground）を替える" });
      }
    }
    // 1の2. 見せ場の主役を消した絵と比べて、光や別の物に隠れていないか
    for (const [i, s] of p.scenes.entries()) {
      const L = s.star ? members(s, s.star.of) : []; if (!L.length) continue; const ids = new Set(L.map((l) => l.id)), text = L.every((l) => l.type === "text"), need = text ? 0.01 : 0.045, early = s.recipe?.id === "spread" && s.star!.of === "hero", a = early ? s.dur * 0.1 /* 最初の1枚が主役なら、引く前から数える */ : Math.min(s.dur * 0.6, Math.max(s.dur * 0.3, (s.accent?.t ?? 0) + 0.4)), V: number[] = [];
      for (let k = 0; k < 5; k++) { const at = st[i]! + a + ((s.dur * 0.94 - a) * k) / 4, A = await this.gray(p, at, 240), B = await this.gray({ ...p, scenes: p.scenes.map((x, j) => (j === i ? { ...x, layers: x.layers.map((l) => (ids.has(l.id) ? { ...l, opacity: 0 } : l)) } : x)) }, at, 240); let n = 0; for (let j = 0; j < A.g.length; j++) if (Math.abs(A.g[j]! - B.g[j]!) > 10) n++; V.push(n / A.g.length); }
      const top = Math.max(...V); this.star = { i, share: +top.toFixed(3) }; if (V.filter((v) => v >= need).length < (early ? 2 : 3)) F.push({ kind: "star", sev: 3, t: +(st[i]! + a).toFixed(2), i, id: "seen", msg: `${i + 1}番目（${s.name ?? "場面"}）の見せ場で、主役「${s.star!.what ?? s.star!.of}」が、光や別の物に隠れてほとんど見えません（見えているのは画面の${(top * 100).toFixed(1)}%）`, fix: "主役を大きくし、上に重なる光・湯気・ふたを薄くするか、どける" });
    }
    // 2. 切り替わりの前後0.5秒で、絵がほとんど無くなる瞬間
    const edges = (q: { g: Float32Array; w: number; h: number }): number => { let n = 0; for (let y = 0; y < q.h - 1; y++) for (let x = 0; x < q.w - 1; x++) { const k = y * q.w + x; if (Math.abs(q.g[k]! - q.g[k + 1]!) + Math.abs(q.g[k]! - q.g[k + q.w]!) > 22) n++; } return n / (q.w * q.h); };
    for (let i = 1; i < p.scenes.length; i++) {
      const c = st[i]!, a = Math.max(0, c - 0.5), b = Math.min(duration(p) - 0.04, c + 0.7), E: [number, number][] = []; for (let t = a; t <= b; t += 1 / 15) E.push([t, edges(await this.gray(p, t, land ? 240 : 135))]);
      this.cuts.push([i, E.map(([, e]) => +(e * 100).toFixed(1))]); const low = E.filter(([, e]) => e < 0.01); if (low.length >= 6) F.push({ kind: "empty", sev: low.length >= 9 ? 3 : low.length >= 7 ? 2 : 1, t: +low[0]![0].toFixed(2), i, msg: `${i}番目から${i + 1}番目への切り替わりで、画面がほぼ空になります（約${(low.length / 15).toFixed(1)}秒）`, fix: "切り替わりを短くするか、link で前の物を残すか、次の場面の文字を早く出す" });
    }
    // 2の2. 切り替わった後、落ち着いた時に物がある真ん中が、まだ空いている時間
    const core = (q: { g: Float32Array; w: number; h: number }): number => { let n = 0, m = 0; for (let y = Math.floor(q.h * 0.3); y < q.h * 0.7; y++) for (let x = Math.floor(q.w * 0.18); x < q.w * 0.82; x++) { const k = y * q.w + x; m++; if (Math.abs(q.g[k]! - q.g[k + 1]!) + Math.abs(q.g[k]! - q.g[k + q.w]!) > 22) n++; } return n / m; };
    for (let i = 1; i < p.scenes.length; i++) {
      const s = p.scenes[i]!, c = st[i]!; if (s.dur < 1.6) continue; const w = land ? 240 : 135, late: number[] = []; for (const u of [0.45, 0.6, 0.75, 0.9]) late.push(core(await this.gray(p, c + s.dur * u, w))); late.sort((x, y) => x - y); const full = (late[1]! + late[2]!) / 2; if (full < 0.02) continue;
      let gap = 0; for (let t = 0.03; t < Math.min(1.5, s.dur * 0.45); t += 1 / 15) { if (core(await this.gray(p, c + t, w)) >= Math.min(0.02, full * 0.2)) break; gap = t; } this.gaps.push([i, +gap.toFixed(2)]);
      if (gap > 0.36) F.push({ kind: "hollow", sev: gap > 0.75 ? 3 : 2, t: +c.toFixed(2), i, msg: `${i + 1}番目（${s.name ?? "場面"}）に切り替わってから${gap.toFixed(1)}秒、画面の真ん中に見る物がありません`, fix: HOLLOW_FIX });
    }
    // 3. つなぎの途中で、残した物だけが何も無い地にぽつんと残る瞬間
    for (let i = 1; i < p.scenes.length; i++) {
      const K = linksOf(p, i).filter((q) => q.kind !== "fill"); if (!K.length) continue; const S = K.map((q) => linkSpan(q.n, p.scenes[i - 1]!.dur, p.scenes[i]!.dur)), a = st[i]! - Math.max(...S.map((q) => q[0])), b = Math.max(...S.map((q) => st[i]! - q[0] + q[1])), hide = new Set(K.flatMap((q) => [...q.from, ...q.to]).map((l) => l.id)), P = { ...p, scenes: p.scenes.map((x, k) => (k === i || k === i - 1 ? { ...x, layers: x.layers.map((l) => (hide.has(l.id) ? { ...l, opacity: 0 } : l)) } : x)) };
      const E: [number, number][] = []; for (let t = a; t <= b; t += 1 / 30) E.push([t, edges(await this.gray(P, t, land ? 240 : 135))]); this.cuts.push([-i, E.map(([, e]) => +(e * 100).toFixed(1))]);
      let run: number[] = [], worst: number[] = []; for (const [t, e] of E) { if (e < 0.004) run.push(t); else run = []; if (run.length > worst.length) worst = [...run]; } if (worst.length >= 2) F.push({ kind: "empty", sev: 3, t: +worst[0]!.toFixed(2), i, id: "link", msg: `${i}番目から${i + 1}番目へのつなぎで、残した物だけが何も無い地に残ります（約${(worst.length / 30).toFixed(2)}秒）`, fix: "前の場面の字や絵の out を遅らせるか、次の場面の字を早く出す" });
    }
    return tidy(F);
  }
  /** 書き出した動画と突き合わせるための小さい絵（96×54 の明るさ） */
  async thumb(t: number): Promise<number[]> { const p = this.p!; await this.gray(p, t, Math.min(480, p.w)); const c = document.createElement("canvas"); c.width = 96; c.height = 54; const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(this.cv, 0, 0, 96, 54); const d = x.getImageData(0, 0, 96, 54).data; return Array.from({ length: 96 * 54 }, (_, i) => Math.round(d[i * 4]! * 0.299 + d[i * 4 + 1]! * 0.587 + d[i * 4 + 2]! * 0.114)); }
  star: { i: number; share: number } | null = null; gaps: [number, number][] = [];
  note(): string { const q = starNote(this.p!); return q ? (q.ok ? "★ " : "✗ ") + q.text : ""; }
  seen: [number, string, number][] = []; cuts: [number, number[]][] = [];
}
