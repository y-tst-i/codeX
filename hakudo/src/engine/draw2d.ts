import { clamp, ease, prog, val } from "./ease";
import { css, mix, paint, parseColor, resolve, lum } from "./color";
import { family, nearWeight, stack } from "./fonts";
import { hash, rng } from "./rng";
import { MORE_CHARTS, drawMore } from "./charts";
import { morphD } from "./path";
import { pathLength, rrect, shapeD, smooth } from "./shapes";
import type { ChartLayer, Env, FontSet, ImageLayer, Palette, ParticleLayer, ShapeLayer, VizLayer } from "./types";

export type Ctx = CanvasRenderingContext2D;

function withShadow(ctx: Ctx, sh: { color: string; blur?: number; x?: number; y?: number } | undefined, pal: Palette, f: () => void): void {
  if (!sh) return f();
  ctx.save();
  const m = ctx.getTransform(), k = Math.hypot(m.a, m.b);
  ctx.shadowColor = css(resolve(sh.color, pal)); ctx.shadowBlur = (sh.blur ?? 24) * k; ctx.shadowOffsetX = (sh.x ?? 0) * k; ctx.shadowOffsetY = (sh.y ?? 12) * k;
  f();
  ctx.restore();
}

/* ---------- 図形 ---------- */
export function drawShape(ctx: Ctx, l: ShapeLayer, pal: Palette, t: number): void {
  const w = val(l.w, t, 200), h = val(l.h, t, 200), r = val(l.r, t, 0);
  const R = l.repeat;
  const n = Math.max(1, Math.min(600, R?.n ?? 1));
  for (let i = 0; i < n; i++) {
    const lt = t - i * (R?.gap ?? 0);
    if (R?.gap && lt < 0) continue;
    ctx.save();
    if (R && n > 1) {
      const dx = val(R.dx, lt, 0), dy = val(R.dy, lt, 0), rot = (val(R.rot, lt, 0) * Math.PI) / 180, sc = val(R.scale, lt, 1), fade = val(R.fade, lt, 1);
      if (R.radial !== undefined) {
        ctx.translate(w / 2, h / 2); ctx.rotate((i / n) * Math.PI * 2 + rot); ctx.translate(0, -R.radial); ctx.translate(-w / 2, -h / 2);
      } else if (R.cols) ctx.translate((i % R.cols) * dx, Math.floor(i / R.cols) * dy);
      else ctx.translate(i * dx, i * dy);
      if (R.radial === undefined && rot) { ctx.translate(w / 2, h / 2); ctx.rotate(rot * i); ctx.translate(-w / 2, -h / 2); }
      if (sc !== 1) { const k = sc ** i; ctx.translate(w / 2, h / 2); ctx.scale(k, k); ctx.translate(-w / 2, -h / 2); }
      if (fade !== 1) ctx.globalAlpha *= fade ** i;
    }
    const from = val(l.arc?.from, lt, 0), to = val(l.arc?.to, lt, 270);
    const mo = l.morph?.to.length ? morphD(l, w, h, r, lt) : null, d = mo ? mo.d : shapeD(l, w, h, r, from, to, lt);
    if (mo && mo.k !== 1) { ctx.translate(w / 2, h / 2); ctx.scale(mo.k, mo.k); ctx.translate(-w / 2, -h / 2); }
    const box = { x: 0, y: 0, w, h };
    const p = new Path2D(d), mc = mo && l.morph!.colors?.length ? css(mix(resolve(l.morph!.colors[mo.i % l.morph!.colors.length]!, pal), resolve(l.morph!.colors[mo.j % l.morph!.colors.length]!, pal), clamp(mo.f))) : null;
    if (l.fill) withShadow(ctx, l.shadow, pal, () => { ctx.fillStyle = mc ?? paint(ctx, l.fill, pal, box); ctx.fill(p, "evenodd"); });
    if (l.stroke) {
      const sw = val(l.stroke.w, lt, 4);
      if (sw > 0) {
        ctx.strokeStyle = !l.fill && mc ? mc : paint(ctx, l.stroke.color, pal, box); ctx.lineWidth = sw; ctx.lineCap = l.stroke.cap ?? "round"; ctx.lineJoin = l.stroke.cap === "butt" ? "miter" : "round";
        const a = clamp(val(l.trim?.from, lt, 0)), b = clamp(val(l.trim?.to, lt, 1)), off = val(l.trim?.off, lt, 0);
        let show = true;
        if (l.trim && (a > 0 || b < 1 || off)) {
          const L = pathLength(d);
          show = b > a && L > 0;
          ctx.setLineDash([L * (b - a), L * (1 - (b - a)) + 0.01]); ctx.lineDashOffset = -L * (a + off);
        } else if (l.stroke.dash) { ctx.setLineDash(l.stroke.dash); ctx.lineDashOffset = -(l.stroke.dashSpeed ?? 0) * lt; }
        if (show) { if (l.fill) ctx.stroke(p); else withShadow(ctx, l.shadow, pal, () => ctx.stroke(p)); }
      }
    }
    ctx.restore();
  }
}

/* ---------- 画像・動画 ---------- */
export function drawImageLayer(ctx: Ctx, l: ImageLayer, pal: Palette, set: FontSet, env: Env, t: number, life: number): void {
  const W = val(l.w, t, 800), H = val(l.h, t, 500);
  const frame = l.frame ?? "none";
  const fc = resolve(l.frameColor, pal, "#16181d");
  let x = 0, y = 0, w = W, h = H, r = l.r ?? 0;
  const u = Math.min(W, H) / 100;
  const base = (rad: number, col: string) => withShadow(ctx, l.shadow, pal, () => { ctx.fillStyle = col; ctx.fill(new Path2D(rrect(W, H, rad))); });
  if (frame === "browser") {
    const bar = Math.max(22, H * 0.062); r = l.r ?? bar * 0.4;
    base(r, l.frameColor ? css(fc) : "#f1f2f4");
    const ink = l.frameColor ? "rgba(255,255,255,.35)" : "rgba(20,24,32,.16)";
    ctx.fillStyle = ink;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(bar * (0.62 + i * 0.52), bar / 2, bar * 0.15, 0, 7); ctx.fill(); }
    ctx.save(); ctx.translate(W * 0.28, bar * 0.24); ctx.globalAlpha *= 0.6; ctx.fill(new Path2D(rrect(W * 0.44, bar * 0.52, bar))); ctx.restore();
    y = bar; h = H - bar;
  } else if (frame === "phone") {
    const b = W * 0.035; r = l.r ?? W * 0.14; base(r, css(fc));
    ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = Math.max(1, W * 0.005);
    ctx.save(); ctx.translate(W * 0.006, W * 0.006); ctx.stroke(new Path2D(rrect(W * 0.988, H - W * 0.012, r * 0.98))); ctx.restore();
    x = b; y = b; w = W - b * 2; h = H - b * 2; r -= b;
  } else if (frame === "tablet") { const b = Math.min(W, H) * 0.04; r = l.r ?? b * 1.6; base(r, css(fc)); x = b; y = b; w = W - 2 * b; h = H - 2 * b; r = b * 0.8; }
  else if (frame === "polaroid") { base(u * 0.6, l.frameColor ? css(fc) : "#fbfaf6"); x = W * 0.055; y = W * 0.055; w = W * 0.89; h = H - W * 0.24; r = 0; }
  else if (frame === "card") { r = l.r ?? u * 4; base(r, l.frameColor ? css(fc) : "#ffffff"); const b = u * 2.4; x = b; y = b; w = W - 2 * b; h = H - 2 * b; r = Math.max(0, r - b); }
  else if (frame === "film") { base(u, "#0d0d0d"); x = 0; y = H * 0.12; h = H * 0.76; r = 0; ctx.fillStyle = "#efeae0"; const n = Math.round(W / (H * 0.09)); for (let i = 0; i < n; i++) for (const yy of [H * 0.035, H * 0.915]) ctx.fillRect((i + 0.25) * (W / n), yy, (W / n) * 0.5, H * 0.05); }
  else if (l.shadow) base(r, "#888");

  ctx.save();
  ctx.translate(x, y);
  if (frame === "browser") { const p = new Path2D(`M0 0H${w}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}Z`); ctx.clip(p); }
  else ctx.clip(new Path2D(rrect(w, h, r)));
  const k = l.kb ? l.kb[0] + (l.kb[1] - l.kb[0]) * ease("linear", clamp(t / Math.max(0.01, life))) : 1;
  const q = clamp(t / Math.max(0.01, life));
  const kx = l.kbx ? l.kbx[0] + (l.kbx[1] - l.kbx[0]) * q : 0, ky = l.kby ? l.kby[0] + (l.kby[1] - l.kby[0]) * q : 0;
  if (k !== 1 || kx || ky) { ctx.translate(w / 2 + kx * w, h / 2 + ky * h); ctx.scale(k, k); ctx.translate(-w / 2, -h / 2); }
  const img = l.src ? env.image(l.src, l.id) : null, sz = l.src ? env.imageSize(l.src) : null;
  if (img && sz && sz.w > 0) {
    const s = l.fit === "contain" ? Math.min(w / sz.w, h / sz.h) : Math.max(w / sz.w, h / sz.h);
    const iw = sz.w * s, ih = sz.h * s;
    const fx = l.fit === "contain" ? 0.5 : l.fx0 ?? 0.5, fy = l.fit === "contain" ? 0.5 : l.fy0 ?? 0.5;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (w - iw) * fx, (h - ih) * fy, iw, ih);
  } else drawSample(ctx, l, pal, set, w, h, t);
  ctx.restore();
  if (frame === "phone") { ctx.fillStyle = "#07080a"; ctx.save(); ctx.translate(W * 0.36, W * 0.065); ctx.fill(new Path2D(rrect(W * 0.28, W * 0.075, W))); ctx.restore(); }
}

/** 素材がまだ無い所に出す見本の絵（配色に合わせて描く） */
function drawSample(ctx: Ctx, l: ImageLayer, pal: Palette, set: FontSet, w: number, h: number, t: number): void {
  const c = (k: keyof Palette) => parseColor(pal[k]);
  const a = c("a"), b = c("b"), cc = c("c"), bg = c("bg"), fg = c("fg");
  const kind = l.sample ?? "photo";
  const rr = (x: number, y: number, ww: number, hh: number, r: number, col: string) => { ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.fill(new Path2D(rrect(Math.max(0, ww), Math.max(0, hh), r))); ctx.restore(); };
  const paper = "#fbfbfc", line = "rgba(18,22,30,.1)", ink = "rgba(18,22,30,.78)", soft = "rgba(18,22,30,.34)";
  const u = Math.min(w, h) / 100;
  if (kind === "photo") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, css(mix(b, bg, 0.25))); g.addColorStop(0.62, css(mix(a, bg, 0.35))); g.addColorStop(1, css(mix(a, fg, 0.35)));
    ctx.fillStyle = g; ctx.fillRect(-w, -h, w * 3, h * 3);
    const sx = w * 0.68, sy = h * 0.4, sr = Math.min(w, h) * 0.17;
    ctx.fillStyle = css(mix(cc, [255, 255, 255, 1], 0.35)); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const top = h * (0.5 + i * 0.12), pts: [number, number][] = Array.from({ length: 7 }, (_, j) => [(j / 6) * w * 1.1 - w * 0.05 + t * (1 + i) * 1.5, top + (hash(j, i + 4) - 0.5) * h * 0.2]);
      ctx.fillStyle = css(mix(mix(a, b, 0.5), fg, 0.12 + i * 0.22));
      ctx.fill(new Path2D(smooth(pts, false) + `L${w * 1.2} ${h * 1.2}L${-w * 0.2} ${h * 1.2}Z`));
    }
    return;
  }
  ctx.fillStyle = paper; ctx.fillRect(-w, -h, w * 3, h * 3);
  const txt = (s: string, x: number, y: number, z: number, col: string, wt = 600) => { ctx.fillStyle = col; ctx.font = `${nearWeight(set.body, wt)} ${z}px ${stack(set.body)}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
  const A = css(a), B = css(b), C = css(cc), tint = css(mix(a, [255, 255, 255, 1], 0.86));
  if (kind === "dash") {
    const sb = w * 0.17;
    rr(0, 0, sb, h, 0, css(mix(fg, [255, 255, 255, 1], lumi(fg) > 0.5 ? 0 : 0.03).map((v, i) => (i < 3 && lumi(fg) > 0.5 ? v * 0.14 : v)) as unknown as [number, number, number, number]));
    rr(sb * 0.16, h * 0.06, sb * 0.2, sb * 0.2, sb * 0.05, A);
    for (let i = 0; i < 6; i++) rr(sb * 0.16, h * (0.2 + i * 0.085), sb * (i === 1 ? 0.68 : 0.5), h * 0.026, h * 0.013, i === 1 ? A : "rgba(255,255,255,.22)");
    const x0 = sb + w * 0.035, ww = w - sb - w * 0.07;
    rr(x0, h * 0.065, ww * 0.26, h * 0.04, 4, ink); rr(x0 + ww * 0.84, h * 0.058, ww * 0.16, h * 0.055, h * 0.03, A);
    const cw = (ww - w * 0.036) / 3;
    [["売上", "¥4.82M", A], ["新規", "1,284", B], ["継続率", "96.4%", C]].forEach(([n, v, col], i) => {
      const x = x0 + i * (cw + w * 0.018), y = h * 0.16, p = ease("outBack", prog(t, 0.15 + i * 0.1, 0.5));
      ctx.save(); ctx.translate(x + cw / 2, y + h * 0.1); ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p); ctx.globalAlpha *= clamp(p); ctx.translate(-cw / 2, -h * 0.1);
      rr(0, 0, cw, h * 0.2, u * 2, "#fff"); ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.stroke(new Path2D(rrect(cw, h * 0.2, u * 2)));
      txt(n!, cw * 0.09, h * 0.06, h * 0.032, soft, 500); txt(v!, cw * 0.09, h * 0.135, h * 0.062, ink, 700); rr(cw * 0.09, h * 0.162, cw * 0.82 * clamp(p) * (0.5 + i * 0.18), h * 0.012, 9, col!); ctx.restore();
    });
    const gy = h * 0.42, gh = h * 0.5, gw = ww * 0.64;
    rr(x0, gy, gw, gh, u * 2, "#fff"); ctx.save(); ctx.translate(x0, gy); ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.stroke(new Path2D(rrect(gw, gh, u * 2)));
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(gw * 0.05, (gh * i) / 5.2); ctx.lineTo(gw * 0.95, (gh * i) / 5.2); ctx.stroke(); }
    const pts = [0.72, 0.62, 0.66, 0.5, 0.54, 0.36, 0.4, 0.2].map((v, i): [number, number] => [gw * (0.05 + (i / 7) * 0.9), gh * (v + 0.05)]);
    const p = ease("inOut", prog(t, 0.35, 1.3)); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, gw * (0.05 + 0.92 * p), gh); ctx.clip();
    const d = smooth(pts, false); ctx.fillStyle = tint; ctx.fill(new Path2D(d + `L${gw * 0.95} ${gh * 0.96}L${gw * 0.05} ${gh * 0.96}Z`)); ctx.strokeStyle = A; ctx.lineWidth = Math.max(3, u * 0.9); ctx.lineCap = "round"; ctx.stroke(new Path2D(d)); ctx.restore(); ctx.restore();
    const bx = x0 + gw + w * 0.018, bw = ww - gw - w * 0.018;
    rr(bx, gy, bw, gh, u * 2, "#fff"); ctx.save(); ctx.translate(bx, gy); ctx.stroke(new Path2D(rrect(bw, gh, u * 2))); ctx.restore();
    [0.5, 0.8, 0.62, 0.95, 0.7].forEach((v, i) => { const q = ease("outExpo", prog(t, 0.5 + i * 0.08, 0.7)), hh = gh * 0.74 * v * q; rr(bx + bw * (0.12 + i * 0.158), gy + gh * 0.9 - hh, bw * 0.1, hh, bw * 0.03, i === 3 ? A : css(mix(b, [255, 255, 255, 1], 0.45))); });
    return;
  }
  if (kind === "chat") {
    rr(0, 0, w, h * 0.12, 0, A); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(w * 0.13, h * 0.075, w * 0.05, 0, 7); ctx.fill(); rr(w * 0.22, h * 0.06, w * 0.34, h * 0.018, 9, "rgba(255,255,255,.9)"); rr(w * 0.22, h * 0.085, w * 0.2, h * 0.012, 9, "rgba(255,255,255,.55)");
    [[0, 0.62, 2], [1, 0.52, 1], [0, 0.7, 3], [1, 0.44, 1], [0, 0.56, 2]].reduce((y, [me, bw, ln], i) => {
      const hh = h * (0.035 + ln! * 0.027), p = ease("outBack", prog(t, 0.2 + i * 0.34, 0.45)), ww = w * bw!, x = me ? w * 0.94 - ww : w * 0.06;
      if (p > 0) { ctx.save(); ctx.translate(me ? x + ww : x, y + hh); ctx.scale(p, p); ctx.translate(me ? -ww : 0, -hh); rr(0, 0, ww, hh, w * 0.045, me ? A : "#eceef2"); for (let j = 0; j < ln!; j++) rr(ww * 0.09, h * (0.021 + j * 0.027), ww * (j === ln! - 1 && ln! > 1 ? 0.5 : 0.8), h * 0.012, 9, me ? "rgba(255,255,255,.85)" : "rgba(18,22,30,.45)"); ctx.restore(); }
      return y + hh + h * 0.022;
    }, h * 0.155);
    rr(w * 0.05, h * 0.92, w * 0.78, h * 0.05, h, "#eceef2"); ctx.fillStyle = A; ctx.beginPath(); ctx.arc(w * 0.905, h * 0.945, h * 0.026, 0, 7); ctx.fill();
    return;
  }
  if (kind === "shop" || kind === "feed") {
    rr(w * 0.06, h * 0.075, w * 0.42, h * 0.028, 9, ink); ctx.fillStyle = A; ctx.beginPath(); ctx.arc(w * 0.89, h * 0.088, w * 0.045, 0, 7); ctx.fill();
    const cols = w > h ? 4 : 2, gx = w * 0.035, cw = (w * 0.88 - gx * (cols - 1)) / cols, ch = cw * 1.28;
    const tints = [a, b, cc, mix(a, b, 0.5), mix(b, cc, 0.5), mix(a, cc, 0.5), a, b];
    for (let i = 0; i < 8; i++) {
      const x = w * 0.06 + (i % cols) * (cw + gx), y = h * 0.15 + Math.floor(i / cols) * (ch + h * 0.03), p = ease("outExpo", prog(t, 0.1 + i * 0.07, 0.7));
      ctx.save(); ctx.globalAlpha *= p; ctx.translate(0, (1 - p) * h * 0.05); rr(x, y, cw, ch * 0.76, cw * 0.07, css(mix(tints[i]!, [255, 255, 255, 1], 0.62))); ctx.fillStyle = css(tints[i]!); ctx.save(); ctx.translate(x + cw / 2, y + ch * 0.38);
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, cw * 0.24, 0, 7); ctx.fill(); } else if (i % 3 === 1) { ctx.translate(-cw * 0.2, -cw * 0.24); ctx.fill(new Path2D(rrect(cw * 0.4, cw * 0.48, cw * 0.09))); } else { ctx.beginPath(); ctx.moveTo(0, -cw * 0.26); ctx.lineTo(cw * 0.26, cw * 0.2); ctx.lineTo(-cw * 0.26, cw * 0.2); ctx.fill(); }
      ctx.restore(); rr(x, y + ch * 0.82, cw * 0.74, ch * 0.05, 9, soft); rr(x, y + ch * 0.91, cw * 0.4, ch * 0.06, 9, ink); ctx.restore();
    }
    return;
  }
  if (kind === "map") {
    ctx.fillStyle = css(mix(b, [255, 255, 255, 1], 0.8)); ctx.fillRect(-w, -h, w * 3, h * 3); ctx.strokeStyle = "#fff"; ctx.lineCap = "round";
    for (let i = 0; i < 9; i++) { ctx.lineWidth = u * (i % 3 ? 2.2 : 5); ctx.beginPath(); ctx.moveTo(-w * 0.1, h * (hash(i, 1) * 1.2 - 0.1)); ctx.lineTo(w * 1.1, h * (hash(i, 2) * 1.2 - 0.1)); ctx.stroke(); ctx.beginPath(); ctx.moveTo(w * hash(i, 3), -h * 0.1); ctx.lineTo(w * (hash(i, 3) + hash(i, 4) * 0.3), h * 1.1); ctx.stroke(); }
    const d = smooth([[w * 0.16, h * 0.8], [w * 0.3, h * 0.6], [w * 0.52, h * 0.64], [w * 0.6, h * 0.4], [w * 0.8, h * 0.26]], false), L = pathLength(d); ctx.strokeStyle = A; ctx.lineWidth = u * 3; ctx.setLineDash([L * ease("inOut", prog(t, 0.3, 1.6)), L]); ctx.stroke(new Path2D(d)); ctx.setLineDash([]);
    ctx.fillStyle = A; ctx.beginPath(); ctx.arc(w * 0.16, h * 0.8, u * 3.4, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(w * 0.16, h * 0.8, u * 1.5, 0, 7); ctx.fill();
    const p = ease("outBack", prog(t, 1.6, 0.5)); ctx.save(); ctx.translate(w * 0.8, h * 0.26); ctx.scale(p, p); ctx.fillStyle = css(fg); ctx.fill(new Path2D(`M0 0C0 0 ${u * 7} ${-u * 7} ${u * 7} ${-u * 12}A${u * 7} ${u * 7} 0 1 0 ${-u * 7} ${-u * 12}C${-u * 7} ${-u * 7} 0 0 0 0Z`)); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, -u * 12, u * 2.8, 0, 7); ctx.fill(); ctx.restore();
    return;
  }
  // site
  rr(w * 0.05, h * 0.05, w * 0.1, h * 0.032, 4, A); for (let i = 0; i < 4; i++) rr(w * (0.58 + i * 0.095), h * 0.056, w * 0.06, h * 0.018, 9, soft);
  rr(w * 0.05, h * 0.2, w * 0.42, h * 0.07, 6, ink); rr(w * 0.05, h * 0.295, w * 0.34, h * 0.07, 6, ink); for (let i = 0; i < 3; i++) rr(w * 0.05, h * (0.42 + i * 0.045), w * (0.38 - i * 0.05), h * 0.018, 9, soft); rr(w * 0.05, h * 0.59, w * 0.16, h * 0.075, h, A);
  rr(w * 0.55, h * 0.16, w * 0.4, h * 0.56, u * 3, css(mix(a, [255, 255, 255, 1], 0.72))); ctx.fillStyle = B; ctx.beginPath(); ctx.arc(w * 0.72, h * 0.42, h * 0.15, 0, 7); ctx.fill(); ctx.fillStyle = C; ctx.beginPath(); ctx.arc(w * 0.82, h * 0.52, h * 0.1, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) rr(w * (0.05 + i * 0.307), h * 0.8, w * 0.286, h * 0.3, u * 2, "#f0f1f4");
}
const lumi = (c: [number, number, number, number]) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;

/* ---------- グラフ ---------- */
export function drawChart(ctx: Ctx, l: ChartLayer, pal: Palette, set: FontSet, t: number): void {
  if (l.data.length && (MORE_CHARTS as readonly string[]).includes(l.kind)) return drawMore(ctx, l, pal, set, t);
  const W = l.w ?? 900, H = l.h ?? 500, D = l.data, n = D.length;
  if (!n) return;
  const max = l.max ?? Math.max(...D.map((d) => d.value), 0.0001);
  const col = css(resolve(l.color ?? "$fg/0.22", pal)), hi = css(resolve(l.hi ?? "$a", pal)), ink = css(resolve(l.ink ?? "$fg", pal)), faint = css(resolve(l.ink ?? "$fg", pal).map((v, i) => (i === 3 ? v * 0.16 : v)) as never);
  const fam = family(l.font ?? "$body", set), fs = l.fsize ?? Math.max(18, Math.min(H * 0.074, W * 0.05)), dur = l.dur ?? 0.9, gap = l.gap ?? 0.09;
  const font = (w: number, s: number) => { ctx.font = `${nearWeight(fam, w)} ${s}px ${stack(fam)}`; };
  const fmt = (v: number) => v.toFixed(l.dec ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (l.unit ?? "");
  const anyHi = D.some((d) => d.hi);
  // 棒は勢いで行き過ぎてもよいが、書く数字は本当の値を超えさせない（途中で止めると、間違った数字になる）
  const P = (i: number) => ease(l.ease ?? "outExpo", prog(t, i * gap, dur));
  ctx.textBaseline = "alphabetic";
  if (l.kind === "bar") {
    const lab = l.labels === false ? 0 : fs * 1.7, top = l.values === false ? 0 : fs * 1.6, bh = H - lab - top, slot = W / n, bw = slot * (l.thick ?? 0.62);
    D.forEach((d, i) => {
      const p = P(i), hh = (bh * d.value * p) / max, x = i * slot + (slot - bw) / 2, y = top + bh - hh;
      ctx.fillStyle = d.hi || !anyHi ? hi : col; const r = Math.min(l.r ?? 0, bw / 2, hh); ctx.beginPath(); ctx.roundRect(x, y, bw, Math.max(0, hh), [r, r, 0, 0]); ctx.fill();
      ctx.textAlign = "center"; ctx.fillStyle = ink;
      if (top && p > 0.02) { font(700, fs * (d.hi ? 1.25 : 1)); ctx.globalAlpha *= clamp(p * 1.6); ctx.fillText(fmt(d.value * Math.min(1, p)), x + bw / 2, y - fs * 0.45); ctx.globalAlpha /= clamp(p * 1.6) || 1; }
      if (lab) { font(500, fs * 0.86); ctx.save(); ctx.globalAlpha *= 0.8 * clamp(p * 2); ctx.fillText(d.label, x + bw / 2, H - fs * 0.15, slot * 0.98); ctx.restore(); }
    });
    ctx.fillStyle = ink; ctx.fillRect(0, top + bh, W * ease("outExpo", prog(t, 0, 0.6)), Math.max(2, H * 0.005));
  } else if (l.kind === "hbar" || l.kind === "progress") {
    const slot = H / n;
    D.forEach((d, i) => {
      const p = P(i), y = i * slot, th = slot * (l.thick ?? 0.32), by = y + slot * 0.52, ww = (W * d.value * p) / max, r = Math.min(l.r ?? 0, th / 2);
      ctx.fillStyle = faint; if (l.kind === "progress") { ctx.beginPath(); ctx.roundRect(0, by, W, th, r); ctx.fill(); }
      ctx.fillStyle = d.hi || !anyHi ? hi : col; ctx.beginPath(); ctx.roundRect(0, by, Math.max(0, ww), th, r); ctx.fill();
      ctx.save(); ctx.globalAlpha *= clamp(p * 2.4); ctx.fillStyle = ink; ctx.textAlign = "left"; font(600, fs); ctx.fillText(d.label, 0, by - fs * 0.42); ctx.textAlign = "right"; font(800, fs * 1.15); ctx.fillText(fmt(d.value * Math.min(1, p)), W, by - fs * 0.42); ctx.restore();
    });
  } else if (l.kind === "line" || l.kind === "area") {
    const lab = l.labels === false ? 0 : fs * 1.8, top = fs * 1.9, bh = H - lab - top, min = Math.min(0, ...D.map((d) => d.value)), th = l.thick ?? Math.max(4, H * 0.014);
    const pts = D.map((d, i): [number, number] => [(n === 1 ? 0.5 : i / (n - 1)) * W, top + bh - ((d.value - min) / (max - min || 1)) * bh]);
    ctx.fillStyle = faint; for (let i = 0; i <= 4; i++) ctx.fillRect(0, top + (bh * i) / 4 - 1, W, 2);
    const p = ease(l.ease ?? "inOut", prog(t, 0, Math.max(dur, gap * n + 0.6))), d = smooth(pts, false, 0.7);
    if (l.kind === "area") { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * p, H); ctx.clip(); const g = ctx.createLinearGradient(0, top, 0, top + bh); const c = resolve(l.hi ?? "$a", pal); g.addColorStop(0, css([c[0], c[1], c[2], 0.42])); g.addColorStop(1, css([c[0], c[1], c[2], 0])); ctx.fillStyle = g; ctx.fill(new Path2D(d + `L${W} ${top + bh}L0 ${top + bh}Z`)); ctx.restore(); }
    const L = pathLength(d); ctx.strokeStyle = hi; ctx.lineWidth = th; ctx.lineCap = "round"; ctx.lineJoin = "round"; if (p > 0) { ctx.setLineDash([L * p, L]); ctx.stroke(new Path2D(d)); ctx.setLineDash([]); }
    pts.forEach(([x, y], i) => { const q = ease("outBack", clamp((p - (n === 1 ? 0 : i / (n - 1)) + 0.04) * 6)); if (q <= 0) return; const big = D[i]!.hi || i === n - 1; ctx.fillStyle = hi; ctx.beginPath(); ctx.arc(x, y, Math.max(0, th * (big ? 1.7 : 1) * q), 0, 7); ctx.fill(); ctx.save(); ctx.globalAlpha *= clamp(q); ctx.fillStyle = ink; ctx.textAlign = i === 0 ? "left" : i === n - 1 ? "right" : "center"; if (l.values !== false && (big || !anyHi)) { font(800, fs * (big ? 1.25 : 0.9)); ctx.fillText(fmt(D[i]!.value), x, y - th * 2.2 - fs * 0.2); } if (lab) { font(500, fs * 0.86); ctx.globalAlpha *= 0.8; ctx.fillText(D[i]!.label, x, H - fs * 0.15); } ctx.restore(); });
  } else if (l.kind === "ring") {
    const R = Math.min(W, H) / 2, th = l.thick ?? R * 0.26, sum = l.max ?? D.reduce((s, d) => s + d.value, 0), cx = W / 2, cy = H / 2, p = ease(l.ease ?? "inOut", prog(t, 0, Math.max(dur, 1.2)));
    const main = Math.max(0, D.findIndex((d) => d.hi)), I = resolve(l.ink ?? "$fg", pal), shade = [0.86, 0.52, 0.3, 0.18, 0.1]; ctx.lineWidth = th; ctx.lineCap = "butt"; ctx.strokeStyle = faint; if (n === 1) { ctx.beginPath(); ctx.arc(cx, cy, R - th / 2, 0, 7); ctx.stroke(); }
    let a = 0, k = 0; D.forEach((d, i) => {
      const s = d.value / sum, e = Math.min(s, Math.max(0, p - a)), al = i === main ? 1 : shade[Math.min(4, k++)]!, g0 = n > 1 ? 0.012 : 0;
      if (e > 0) {
        ctx.strokeStyle = n === 1 || i === main ? hi : css([I[0], I[1], I[2], I[3] * al]); ctx.beginPath(); ctx.arc(cx, cy, R - th / 2, a * Math.PI * 2 - Math.PI / 2 + g0, Math.max(a * Math.PI * 2 - Math.PI / 2 + g0, (a + e) * Math.PI * 2 - Math.PI / 2)); ctx.stroke();
        // 帯の上に名前と値を書く（細い所は省く）
        if (n > 1 && l.labels !== false && i !== main && s > 0.07 && e >= s * 0.98) { const m = (a + s / 2) * Math.PI * 2 - Math.PI / 2, z = Math.min(th * 0.26, R * 0.085), q = clamp((p - a - s) * 8 + (p >= 0.999 ? 1 : 0)); ctx.save(); ctx.globalAlpha *= q; ctx.fillStyle = al > 0.4 ? (lum(I) > 0.4 ? "#101216" : "#ffffff") : ink; ctx.textAlign = "center"; font(700, z); const X = cx + Math.cos(m) * (R - th / 2), Y = cy + Math.sin(m) * (R - th / 2); ctx.fillText(d.label, X, Y - z * 0.12); ctx.fillText(fmt(d.value), X, Y + z * 0.98); ctx.restore(); }
      }
      a += s;
    });
    if (l.values !== false) { const m = D.find((d) => d.hi) ?? D[0]!; ctx.fillStyle = ink; ctx.textAlign = "center"; font(800, R * 0.46); ctx.fillText(fmt(m.value * Math.min(1, p)), cx, cy + R * 0.13); font(500, R * 0.14); ctx.globalAlpha *= 0.8; ctx.fillText(m.label, cx, cy + R * 0.36); }
  } else {
    // 100個の点で割合を見せる
    const cols = 10, s = Math.min(W, H) / 10, v = Math.round((D[0]!.value / (l.max ?? 100)) * 100);
    for (let i = 0; i < 100; i++) { const q = ease("outBack", prog(t, i * 0.008, 0.4)), on = i < v, x = (i % cols) * s + s / 2, y = Math.floor(i / cols) * s + s / 2; ctx.fillStyle = on ? hi : faint; ctx.beginPath(); ctx.arc(x, y, Math.max(0, s * 0.36 * q), 0, 7); ctx.fill(); }
  }
}

/* ---------- 音に反応する波形 ---------- */
export function drawViz(ctx: Ctx, l: VizLayer, pal: Palette, env: Env, tAbs: number): void {
  const W = l.w ?? 1200, H = l.h ?? 300, n = l.n ?? 48, g = l.gain ?? 1;
  ctx.fillStyle = ctx.strokeStyle = paint(ctx, l.color ?? "$a", pal, { x: 0, y: 0, w: W, h: H });
  if (l.kind === "wave") {
    const d = env.wave(tAbs, n * 2); ctx.lineWidth = l.thick ?? 6; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.stroke(new Path2D(smooth(Array.from(d, (v, i): [number, number] => [(i / (d.length - 1)) * W, H / 2 + v * g * H * 0.5 * Math.sin((i / (d.length - 1)) * Math.PI)]), false))); return;
  }
  const s = env.spectrum(tAbs, n);
  const slot = W / n, bw = slot * (l.thick ?? 0.6), r = l.r ?? bw / 2;
  for (let i = 0; i < n; i++) {
    const v = clamp(s[i]! * g, 0.02, 1), x = i * slot + (slot - bw) / 2;
    ctx.beginPath();
    if (l.kind === "bars") ctx.roundRect(x, H - v * H, bw, v * H, Math.min(r, (v * H) / 2));
    else if (l.kind === "mirror") ctx.roundRect(x, H / 2 - (v * H) / 2, bw, v * H, Math.min(r, (v * H) / 2));
    else if (l.kind === "circle") { const a = (i / n) * Math.PI * 2 - Math.PI / 2, R = Math.min(W, H) * 0.3; ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(a); const L = v * Math.min(W, H) * 0.2, b = ((R * 6.28) / n) * (l.thick ?? 0.6); ctx.roundRect(R, -b / 2, Math.max(b, L), b, b / 2); ctx.fill(); ctx.restore(); continue; }
    else if (l.kind === "blocks") { const c = 14, bh = H / c; for (let j = 0; j < Math.round(v * c); j++) ctx.rect(x, H - (j + 1) * bh, bw, bh * 0.72); }
    else {
      // 点の格子。光っていない点も薄く残す
      const c = Math.max(3, Math.round(H / slot) | 1), mid = (c - 1) / 2, on = v * mid + 0.4, a = ctx.globalAlpha;
      for (let j = 0; j < c; j++) { const k = clamp(on - Math.abs(j - mid) + 0.5); ctx.globalAlpha = a * (0.16 + 0.84 * k); ctx.beginPath(); ctx.arc(x + bw / 2, (j + 0.5) * (H / c), (bw / 2) * (0.55 + 0.45 * k), 0, 7); ctx.fill(); }
      ctx.globalAlpha = a; continue;
    }
    ctx.fill();
  }
}

/* ---------- 粒子（時刻から直接求めるので、どのコマから描いても同じ） ---------- */
export function drawParticles(ctx: Ctx, l: ParticleLayer, pal: Palette, t: number, cw: number, ch: number): void {
  const W = l.w ?? cw, H = l.h ?? ch, n = Math.min(900, l.n ?? 80), sp = l.speed ?? 1, z = l.size ?? Math.min(cw, ch) * 0.014, g = rng(l.seed ?? 7);
  const cols = (l.colors ?? ["$a", "$b", "$c"]).map((c) => css(resolve(c, pal)));
  const base = ctx.globalAlpha;
  for (let i = 0; i < n; i++) {
    const a = g(), b = g(), c = g(), d = g(), e = g(), col = cols[Math.floor(e * cols.length)]!;
    ctx.save(); ctx.fillStyle = ctx.strokeStyle = col;
    switch (l.kind) {
      case "confetti": {
        // 左右の下から打ち上げ、空気抵抗で止まってから、ひらひら落ちる
        const T = t * sp - c * 0.12, side = i % 2 ? 1 : -1, an = 0.55 + a * 0.75, v = Math.max(W, H) * (0.55 + b * 0.95), kd = 2.1, q = (1 - Math.exp(-Math.max(0, T) * kd)) / kd;
        const x = W / 2 + side * W * 0.52 - side * Math.cos(an) * v * q * 1.25 + Math.sin(T * (2 + d * 2) + c * 9) * z * 1.6 * Math.min(1, T), fall = H * (0.16 + d * 0.14), y = H * 1.02 - Math.sin(an) * v * q * (H > W ? 1.5 : 1.35) + fall * (T - q);
        if (y > H * 1.1 || T <= 0) break;
        ctx.translate(x, y); ctx.rotate(c * 6 + T * (d - 0.5) * 9); ctx.scale(1, Math.cos(T * (4 + d * 6) + c * 6)); const k = z * (0.7 + d); if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, k * 0.55, 0, 7); ctx.fill(); } else ctx.fillRect(-k * 0.5, -k * 0.85, k, k * 1.7); break;
      }
      case "petals": { const T = t * sp * (0.5 + b * 0.5), y = ((c + T * 0.13) % 1.2) * H * 1.1 - H * 0.12, x = ((a + T * 0.05 + Math.sin(T * 0.9 + d * 7) * 0.035) % 1.1) * W; ctx.translate(x, y); ctx.rotate(d * 6 + T * 1.2); ctx.scale(1, 0.45 + 0.5 * Math.sin(T * 1.7 + c * 8)); const k = z * (0.8 + b); ctx.beginPath(); ctx.moveTo(0, -k); ctx.bezierCurveTo(k * 0.9, -k * 0.5, k * 0.7, k * 0.7, 0, k); ctx.bezierCurveTo(-k * 0.7, k * 0.7, -k * 0.9, -k * 0.5, 0, -k); ctx.fill(); break; }
      case "snow": case "dust": { const q = l.kind === "snow" ? 0.12 : -0.018, T = t * sp * (0.4 + b), x = (((a + Math.sin(T * 0.6 + d * 9) * 0.02 + T * 0.012) % 1) + 1) % 1, y = (((c + T * q) % 1) + 1) % 1, k = z * (l.kind === "snow" ? 0.25 + b * 0.5 : 0.12 + b * b * 0.4); ctx.globalAlpha = base * (l.kind === "dust" ? 0.25 + 0.6 * Math.abs(Math.sin(T * 0.9 + d * 6)) : 0.55 + b * 0.45); ctx.beginPath(); ctx.arc(x * W, y * H, k, 0, 7); ctx.fill(); break; }
      case "stars": { const k = z * (0.12 + b * b * 0.5); ctx.globalAlpha = base * (0.3 + 0.7 * Math.abs(Math.sin(t * sp * (0.6 + c) + d * 6))); ctx.beginPath(); ctx.arc(a * W, c * H, k, 0, 7); ctx.fill(); break; }
      case "bubbles": { const T = t * sp * (0.35 + b * 0.6), y = 1.1 - ((c + T * 0.16) % 1.25), k = z * (0.5 + d * 1.8); ctx.globalAlpha = base * 0.75; ctx.lineWidth = Math.max(1.5, k * 0.12); ctx.beginPath(); ctx.arc((a + Math.sin(T * 2 + d * 6) * 0.012) * W, y * H, k, 0, 7); ctx.stroke(); break; }
      case "rain": { const T = t * sp * (1.2 + b * 0.6), y = ((c + T) % 1.2) - 0.1; ctx.globalAlpha = base * (0.25 + b * 0.5); ctx.lineWidth = Math.max(1, z * 0.12); ctx.beginPath(); ctx.moveTo(a * W, y * H); ctx.lineTo(a * W - H * 0.012, (y + 0.06 + b * 0.05) * H); ctx.stroke(); break; }
      case "sparks": { const life = 0.5 + b * 0.8, T = (t * sp + c * life) % life, p = T / life, an = a * 6.283, R = Math.min(W, H) * (0.1 + 0.42 * ease("outCubic", p)) * (0.6 + d * 0.7); ctx.globalAlpha = base * (1 - p); ctx.lineWidth = Math.max(1, z * 0.22 * (1 - p)); ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(an) * R, H / 2 + Math.sin(an) * R); ctx.lineTo(W / 2 + Math.cos(an) * R * (1 - 0.18 * (1 - p)), H / 2 + Math.sin(an) * R * (1 - 0.18 * (1 - p))); ctx.stroke(); break; }
      case "embers": {
        // 1回だけ飛び散る火の粉。空気で遅くなり、落ちながら消える。速いほど長い筋になる
        const T = t * sp - d * 0.05, life = 0.55 + b * 1.25; if (T <= 0 || T >= life) break; const p = T / life, kd = 3.4, an = a * 6.283, v = Math.min(W, H) * (0.35 + 2.3 * c * c), E = Math.exp(-T * kd), q = (1 - E) / kd, G = H * 0.55;
        const x = W / 2 + Math.cos(an) * v * q, y = H / 2 + Math.sin(an) * v * q * 0.9 - H * 0.05 * T + 0.5 * G * T * T, vx = Math.cos(an) * v * E, vy = Math.sin(an) * v * E * 0.9 - H * 0.05 + G * T, u = 0.014;
        ctx.globalAlpha = base * (1 - p) ** 0.8 * (0.62 + 0.38 * Math.sin(t * 31 + e * 40)); ctx.lineCap = "round"; ctx.lineWidth = Math.max(0.6, z * (0.2 + 0.5 * e) * (1 - p * 0.55)); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - vx * u, y - vy * u - 0.01); ctx.stroke(); break;
      }
      case "burst": { const p = prog(t * sp, d * 0.08, 0.7 + b * 0.4); if (p <= 0 || p >= 1) break; const an = (i / n) * 6.283 + (a - 0.5) * 0.12, q = ease("outExpo", p), R = Math.min(W, H) * 0.5 * (0.55 + b * 0.45), r1 = R * q, r0 = R * ease("inOutCubic", p); ctx.lineWidth = z * 0.5 * (1 - p * 0.6); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(an) * r0, H / 2 + Math.sin(an) * r0); ctx.lineTo(W / 2 + Math.cos(an) * r1, H / 2 + Math.sin(an) * r1); ctx.stroke(); break; }
      case "shards": { const p = prog(t * sp, 0, 1.6 + b), q = ease("outExpo", p), an = a * 6.283, R = Math.max(W, H) * 0.7 * q * (0.3 + b); ctx.globalAlpha = base * (1 - ease("in", p)); ctx.translate(W / 2 + Math.cos(an) * R, H / 2 + Math.sin(an) * R + p * p * H * 0.2); ctx.rotate(c * 6 + q * (d - 0.5) * 8); const k = z * (0.8 + d * 2.6); ctx.beginPath(); ctx.moveTo(0, -k); ctx.lineTo(k * 0.8, k * 0.5); ctx.lineTo(-k * 0.6, k * 0.7); ctx.fill(); break; }
    }
    ctx.restore();
  }
}
