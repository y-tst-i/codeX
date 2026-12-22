import { Renderer, duration, sceneStarts } from "../src/engine/render";
import { Media } from "../src/engine/media";
import { ensureFonts, fontState } from "../src/engine/fonts";
import { fontNeeds } from "../src/engine/needs";
import { sanitize } from "../src/engine/sanitize";
import { FX, GEN, TR } from "../src/engine/glsl";
import * as galleries from "./galleries";

const canvas = document.createElement("canvas");
const R = new Renderer(canvas), media = new Media();
type Cell = { p: unknown; t: number; label?: string };
/** 絵を並べた一覧を JPEG で返す */
async function sheet(cells: Cell[], cols: number, cellW: number): Promise<{ url: string; notes: string[]; ms: number }> {
  const notes: string[] = [], ps = cells.map((c) => { const r = sanitize(c.p); r.notes.forEach((n) => notes.includes(n) || notes.push(n)); return r.project; });
  await ensureFonts(ps.flatMap(fontNeeds));
  if (fontState.failed.size) notes.push("書体の失敗: " + [...fontState.failed].join());
  const ratio = Math.max(...ps.map((p) => p.h / p.w)), cellH = Math.round(cellW * ratio), rows = Math.ceil(cells.length / cols), c = document.createElement("canvas"), pad = 6, lab = cells.some((x) => x.label) ? 18 : 0;
  c.width = cols * (cellW + pad) + pad; c.height = rows * (cellH + pad + lab) + pad;
  const x = c.getContext("2d")!; x.fillStyle = "#3a3a3a"; x.fillRect(0, 0, c.width, c.height); x.font = "13px sans-serif"; x.textBaseline = "top";
  const t0 = performance.now();
  for (let i = 0; i < cells.length; i++) {
    const p = ps[i]!, X = pad + (i % cols) * (cellW + pad), Y = pad + Math.floor(i / cols) * (cellH + pad + lab);
    media.setAudio(p.audio, duration(p)); await media.prepare(p, cells[i]!.t);
    R.render(p, cells[i]!.t, media.env, { scale: Math.min(1, (cellW * 1.25) / p.w) });
    const w = Math.min(cellW, (cellH * p.w) / p.h), h = (w * p.h) / p.w; x.imageSmoothingQuality = "high"; x.drawImage(canvas, X + (cellW - w) / 2, Y, w, h);
    if (lab) { x.fillStyle = "#fff"; x.fillText(cells[i]!.label ?? "", X + 2, Y + cellH + 3); }
  }
  return { url: c.toDataURL("image/jpeg", 0.9), notes, ms: Math.round((performance.now() - t0) / cells.length) };
}
(window as never as Record<string, unknown>).LAB = {
  sheet, galleries, sanitize, duration, sceneStarts, R, media,
  gallery: (name: string, ...a: unknown[]) => (galleries as never as Record<string, (...a: unknown[]) => { cells: Cell[]; cols: number; w: number }>)[name]!(...a),
  compile: () => { const k = [...Object.keys(GEN).map((x) => "gen:" + x), ...Object.keys(TR).map((x) => "tr:" + x), ...Object.keys(FX).map((x) => "fx:" + x), "quad:copy"], bad: string[] = []; for (const q of k) try { R.g.compileAll([q]); } catch (e) { bad.push(String(e).slice(0, 400)); } return { n: k.length, bad }; }
};
document.title = "ready";
