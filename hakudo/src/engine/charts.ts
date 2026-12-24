import { clamp, ease, prog } from "./ease";
import { css, lum, mix, resolve, type RGBA } from "./color";
import { family, nearWeight, stack } from "./fonts";
import { pathLength, smooth } from "./shapes";
import type { ChartLayer, FontSet, Palette } from "./types";

type Ctx = CanvasRenderingContext2D;
export const MORE_CHARTS = ["radar", "gauge", "stack", "picto", "scatter", "bubble", "combo", "heat", "funnel", "gantt", "treemap"] as const;

/** 棒・折れ線・輪のほかの図。どれも「主役は強調色、ほかは控えめな色」で描く */
export function drawMore(ctx: Ctx, l: ChartLayer, pal: Palette, set: FontSet, t: number): void {
  const W = l.w ?? 900, H = l.h ?? 500, D = l.data, n = D.length, inkC = resolve(l.ink ?? "$fg", pal), hiC = resolve(l.hi ?? "$a", pal);
  const al = (c: RGBA, a: number): string => css([c[0], c[1], c[2], c[3] * a]), hi = css(hiC), ink = css(inkC), fam = family(l.font ?? "$body", set);
  const fs = l.fsize ?? Math.max(18, Math.min(H * 0.06, W * 0.045)), base = l.color ? css(resolve(l.color, pal)) : al(inkC, 0.24);
  const font = (w: number, s: number) => { ctx.font = `${nearWeight(fam, w)} ${s}px ${stack(fam)}`; };
  const fmt = (v: number) => v.toFixed(l.dec ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (l.unit ?? "");
  const anyHi = D.some((d) => d.hi);
  const text = (s: string, x: number, y: number, z: number, w: number, a: CanvasTextAlign, col: string, op = 1, max?: number) => { if (op <= 0.01) return; ctx.save(); ctx.globalAlpha *= op; font(w, z); ctx.textAlign = a; ctx.textBaseline = "middle"; ctx.fillStyle = col; ctx.fillText(s, x, y, max); ctx.restore(); };
  /** 内訳の色。1つ目が主役 */
  const tone = (i: number, m: number): RGBA => { if (!i) return hiC; const c = mix(hiC, inkC, m > 1 ? Math.min(1, i / m + 0.25) : 1); return [c[0], c[1], c[2], [0.62, 0.38, 0.22, 0.14, 0.09][Math.min(4, i - 1)]!]; };
  const readable = (c: RGBA): string => (c[3] < 0.5 ? ink : lum(c) > 0.55 ? "#14161a" : "#ffffff");
  const legend = (names: string[], x: number, y: number) => { font(600, fs * 0.72); names.forEach((s, i) => { const q = clamp(prog(t, 0.2 + i * 0.08, 0.4)); ctx.save(); ctx.globalAlpha *= q; ctx.fillStyle = css(tone(i, names.length)); ctx.beginPath(); ctx.roundRect(x, y - fs * 0.3, fs * 0.6, fs * 0.6, fs * 0.14); ctx.fill(); ctx.restore(); text(s, x + fs * 0.85, y + fs * 0.03, fs * 0.72, 600, "left", ink, q * 0.85); font(600, fs * 0.72); x += ctx.measureText(s).width + fs * 1.7; }); };
  const axes = (x0: number, y0: number, w: number, h: number) => { const q = ease("outExpo", prog(t, 0, 0.7)); ctx.fillStyle = al(inkC, 0.12); for (let i = 1; i <= 4; i++) ctx.fillRect(x0, y0 + h - (h * i) / 4 - 1, w * q, 2); ctx.fillStyle = al(inkC, 0.55); ctx.fillRect(x0, y0 + h - 1.5, w * q, 3); ctx.fillRect(x0 - 1.5, y0 + h * (1 - q), 3, h * q); };

  switch (l.kind) {
    case "radar": {
      font(600, fs * 0.72); const lg = (l.series ?? []).reduce((a, s) => a + ctx.measureText(s).width + fs * 1.7, 0) > W / 2 - fs * 1.4 && (H - Math.min(W * 0.72, H - fs * 3)) / 2 < fs * 2.4 ? fs * 0.75 : 0, R = Math.min(W * 0.36, (H - fs * 3) / 2 - lg), cx = W / 2, cy = H / 2 + lg, m = Math.max(3, n), max = l.max ?? Math.max(...D.map((d) => Math.max(d.value, d.v2 ?? 0)), 1e-6), at = (i: number, r: number): [number, number] => { const a = (i / m) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
      const poly = (f: (i: number) => number) => { ctx.beginPath(); for (let i = 0; i < m; i++) { const [x, y] = at(i, f(i)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); };
      const g = ease("outCubic", prog(t, 0, 0.6)); ctx.lineJoin = "round"; ctx.lineWidth = 2;
      for (let k = 1; k <= 4; k++) { ctx.strokeStyle = al(inkC, k === 4 ? 0.4 : 0.15); poly(() => ((R * k) / 4) * g); ctx.stroke(); }
      ctx.strokeStyle = al(inkC, 0.15); for (let i = 0; i < m; i++) { const [x, y] = at(i, R * g); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); }
      if (D.some((d) => d.v2 !== undefined)) { const q = ease("outCubic", prog(t, 0.35, 0.7)); poly((i) => ((D[i]?.v2 ?? 0) / max) * R * q); ctx.fillStyle = al(inkC, 0.18); ctx.fill(); ctx.strokeStyle = al(inkC, 0.45); ctx.lineWidth = 3; ctx.stroke(); }
      const e = prog(t, 0.6, 0.95), q = 0.55 * ease("outCubic", e) + 0.45 * ease("outBack", e); if (e > 0) { poly((i) => ((D[i]?.value ?? 0) / max) * R * q); ctx.fillStyle = al(hiC, 0.3); ctx.fill(); ctx.strokeStyle = hi; ctx.lineWidth = Math.max(4, R * 0.022); ctx.stroke(); ctx.fillStyle = hi; for (let i = 0; i < m; i++) { const [x, y] = at(i, ((D[i]?.value ?? 0) / max) * R * q); ctx.beginPath(); ctx.arc(x, y, Math.max(5, R * 0.03), 0, 7); ctx.fill(); } }
      D.forEach((d, i) => { const [x, y] = at(i, R + fs * 0.9), c = Math.cos((i / m) * Math.PI * 2 - Math.PI / 2); text(d.label, x + c * fs * 0.3, y, fs * 0.9, d.hi ? 800 : 600, Math.abs(c) < 0.2 ? "center" : c > 0 ? "left" : "right", d.hi ? hi : ink, clamp(prog(t, 0.15 + i * 0.05, 0.4))); });
      if (l.series?.length) legend(l.series, 0, fs * 0.5); return;
    }
    case "gauge": {
      const d = D.find((q) => q.hi) ?? D[0]!, max = l.max ?? 100, R = Math.min(W / 2 - 4, (H - fs * 1.6) / 1.4), th = l.thick && l.thick > 1 ? l.thick : R * 0.24, cx = W / 2, cy = (H - R * 1.4 - fs * 1.6) / 2 + R, k = clamp(d.value / max), u = Math.max(0, t - 0.25), q = Math.max(0, 1 - Math.exp(-3.2 * u) * Math.cos(7.5 * u)) * (u > 0 ? 1 : 0), v = Math.min(1.02, k * q), A = (x: number) => Math.PI * (1 + x);
      ctx.lineCap = "butt"; ctx.lineWidth = th; ctx.strokeStyle = al(inkC, 0.14); ctx.beginPath(); ctx.arc(cx, cy, R - th / 2, Math.PI, Math.PI * 2); ctx.stroke(); if (v > 0) { ctx.strokeStyle = hi; ctx.beginPath(); ctx.arc(cx, cy, R - th / 2, Math.PI, A(Math.min(1, v))); ctx.stroke(); }
      ctx.strokeStyle = al(inkC, 0.4); ctx.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = A(i / 10), r1 = R - th - R * 0.03, r2 = r1 - R * (i % 5 ? 0.04 : 0.085); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke(); }
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(A(v)); ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(R * 0.9, 0); ctx.lineTo(0, R * 0.032); ctx.arc(0, 0, R * 0.06, Math.PI / 2, -Math.PI / 2); ctx.lineTo(R * 0.9, 0); ctx.fill(); ctx.restore();
      text(fmt(max * v), cx, cy + R * 0.25, R * 0.29, 800, "center", ink, clamp(u * 4)); text(d.label, cx, cy + R * 0.4 + fs * 0.7, fs, 600, "center", ink, 0.85 * clamp(u * 3)); return;
    }
    case "stack": {
      const top = l.series?.length ? fs * 1.7 : 0, slot = (H - top) / n, th = slot * 0.56, lw = l.labels === false ? 0 : Math.min(W * 0.26, Math.max(...D.map((d) => { font(600, fs); return ctx.measureText(d.label).width; })) + fs * 0.9), bw = W - lw; if (l.series?.length) legend(l.series, lw, fs * 0.5);
      let prev: number[] | null = null;
      D.forEach((d, i) => { const ps = d.parts?.length ? d.parts : [d.value, Math.max(0, (l.max ?? 100) - d.value)], sum = ps.reduce((a, b) => a + b, 0) || 1, y = top + i * slot + (slot - th) / 2, p = ease("inOutCubic", prog(t, i * 0.16, 0.7)); let a = 0; const cut: number[] = [];
        text(d.label, 0, y + th / 2, fs, d.hi ? 800 : 600, "left", d.hi ? hi : ink, clamp(p * 3), lw - fs * 0.4);
        ctx.save(); ctx.beginPath(); ctx.rect(lw, y, bw * p, th); ctx.clip(); ps.forEach((v, k) => { const w = (v / sum) * bw, c = tone(k, ps.length); ctx.fillStyle = css(c); ctx.fillRect(lw + a + (k ? 1.5 : 0), y, w - (k ? 1.5 : 0), th); if (w > fs * 1.9 && l.values !== false) text(`${Math.round((v / sum) * 100)}%`, lw + a + w / 2, y + th / 2 + 1, Math.min(fs, th * 0.5), 800, "center", readable(c), k ? 0.85 : 1); a += w; cut.push(a); }); ctx.restore();
        if (prev && prev.length === cut.length) { const q = clamp(prog(t, 0.7 + n * 0.16, 0.4)); ctx.save(); ctx.globalAlpha *= q; ctx.strokeStyle = al(inkC, 0.4); ctx.lineWidth = 2; ctx.setLineDash([5, 5]); for (let k = 0; k < cut.length - 1; k++) { ctx.beginPath(); ctx.moveTo(lw + prev[k]!, y - (slot - th)); ctx.lineTo(lw + cut[k]!, y); ctx.stroke(); } ctx.restore(); }
        prev = cut; });
      return;
    }
    case "picto": {
      const d = D.find((q) => q.hi) ?? D[0]!, all = Math.max(1, Math.min(100, Math.round(l.max ?? 10))), on = Math.round(d.value), cols = all <= 10 ? all : Math.ceil(all / Math.round(Math.sqrt((all * H) / W / 1.9)) || 10), rows = Math.ceil(all / cols), cw = W / cols, ch = H / rows, h = Math.min(ch * 0.9, cw * 2.05), w = h * 0.42;
      for (let i = 0; i < all; i++) { const q = ease("outBack", prog(t, Math.min(1.2, i * 0.06), 0.35)), c = clamp(prog(t, 0.9 + i * (all > 20 ? 0.03 : 0.16), 0.25)), x = (i % cols) * cw + cw / 2, y = Math.floor(i / cols) * ch + ch / 2 + h / 2; if (q <= 0) continue;
        ctx.save(); ctx.translate(x, y); ctx.scale(q, q); ctx.fillStyle = css(i < on ? mix([inkC[0], inkC[1], inkC[2], 0.26], hiC, c) : [inkC[0], inkC[1], inkC[2], 0.26]); const r = h * 0.115; ctx.beginPath(); ctx.arc(0, -h + r, r, 0, 7); ctx.closePath(); ctx.roundRect(-w / 2, -h + r * 2.35, w, h * 0.4, [w * 0.36, w * 0.36, w * 0.12, w * 0.12]); ctx.roundRect(-w * 0.3, -h * 0.52, w * 0.27, h * 0.52, w * 0.1); ctx.roundRect(w * 0.03, -h * 0.52, w * 0.27, h * 0.52, w * 0.1); ctx.fill(); ctx.restore(); }
      return;
    }
    case "scatter": case "bubble": {
      const B = l.kind === "bubble", x0 = fs * 1.4, y0 = fs * 0.4, w = W - x0 - fs * 0.4, h = H - y0 - fs * 1.7, xs = D.map((d, i) => d.x ?? i), ys = D.map((d) => d.y ?? d.value), pad = B ? 0.16 : 0.06, a0 = Math.min(...xs), a1 = Math.max(...xs), b0 = Math.min(...ys), b1 = Math.max(...ys), X = (v: number) => x0 + w * (pad + (1 - pad * 2) * ((v - a0) / (a1 - a0 || 1))), Y = (v: number) => y0 + h * (1 - pad - (1 - pad * 2) * ((v - b0) / (b1 - b0 || 1))), big = Math.max(...D.map((d) => d.value), 1e-6), top = D.findIndex((d) => d.hi) >= 0 ? D.findIndex((d) => d.hi) : B ? D.findIndex((d) => d.value === big) : -1;
      axes(x0, y0, w, h);
      D.map((_, i) => i).sort((i, j) => (B ? D[j]!.value - D[i]!.value : 0)).forEach((i, k) => { const u = (X(xs[i]!) - x0) / w, q = ease("outBack", prog(t, B ? 0.35 + k * 0.18 : 0.35 + u * 1.1, B ? 0.55 : 0.3)); if (q <= 0) return; const r = B ? Math.sqrt(D[i]!.value / big) * Math.min(w, h) * 0.2 : Math.max(5, Math.min(w, h) * 0.021), m = i === top; ctx.beginPath(); ctx.arc(X(xs[i]!), Y(ys[i]!), r * q, 0, 7); ctx.fillStyle = m ? al(hiC, B ? 0.85 : 1) : B ? al(inkC, 0.2) : al(hiC, anyHi ? 0.4 : 0.8); ctx.fill(); if (B) { ctx.lineWidth = 3; ctx.strokeStyle = m ? hi : al(inkC, 0.45); ctx.stroke(); } if ((B || m) && l.labels !== false) text(D[i]!.label, X(xs[i]!), Y(ys[i]!) + (B && r > fs * 1.1 ? 0 : -r - fs * 0.6), Math.min(fs * 0.9, B ? Math.max(fs * 0.6, r * 0.42) : fs), 700, "center", B && r > fs * 1.1 && m ? readable(hiC) : ink, clamp(q), B ? Math.max(r * 1.8, fs * 3) : undefined); });
      if (!B && n > 3) { const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n, s = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / (xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1), q = ease("inOutCubic", prog(t, 1.5, 0.7)); if (q > 0) { ctx.strokeStyle = al(inkC, 0.6); ctx.lineWidth = 4; ctx.setLineDash([10, 10]); ctx.beginPath(); ctx.moveTo(X(a0), Y(my + s * (a0 - mx))); ctx.lineTo(X(a0 + (a1 - a0) * q), Y(my + s * (a0 + (a1 - a0) * q - mx))); ctx.stroke(); ctx.setLineDash([]); } }
      const [sx, sy] = l.series ?? []; if (sx) text(sx, x0 + w / 2, H - fs * 0.5, fs * 0.8, 600, "center", ink, 0.8 * clamp(t * 2)); if (sy) { ctx.save(); ctx.translate(fs * 0.45, y0 + h / 2); ctx.rotate(-Math.PI / 2); text(sy, 0, 0, fs * 0.8, 600, "center", ink, 0.8 * clamp(t * 2)); ctx.restore(); } return;
    }
    case "combo": {
      const top = fs * (l.series?.length ? 2.4 : 1.4), h = H - top - fs * 1.7, slot = W / n, bw = slot * 0.5, mv = l.max ?? Math.max(...D.map((d) => d.value), 1e-6), m2 = Math.max(...D.map((d) => d.v2 ?? 0), 1e-6), pts = D.map((d, i): [number, number] => [i * slot + slot / 2, top + h - ((d.v2 ?? 0) / m2) * h * 0.92]);
      if (l.series?.length) { legend(l.series, 0, fs * 0.6); } axes(0, top, W, h);
      D.forEach((d, i) => { const p = ease("outCubic", prog(t, 0.25 + i * 0.12, 0.4)), hh = ((d.value / mv) * h * 0.78) * p; ctx.fillStyle = d.hi ? al(hiC, 0.55) : base; ctx.beginPath(); ctx.roundRect(i * slot + (slot - bw) / 2, top + h - hh, bw, hh, [Math.min(l.r ?? 6, hh), Math.min(l.r ?? 6, hh), 0, 0]); ctx.fill(); text(d.label, i * slot + slot / 2, H - fs * 0.6, fs * 0.82, 600, "center", ink, 0.8 * clamp(p * 2), slot * 0.95); if (l.values !== false && slot > fs * 2.4) text(fmt(d.value), i * slot + slot / 2, top + h - fs * 0.7, fs * 0.72, 700, "center", ink, 0.7 * clamp(p * 2 - 1)); });
      const s = smooth(pts, false, 0.55), L = pathLength(s), q = ease("linear", prog(t, 0.3 + n * 0.12, 0.9)); ctx.strokeStyle = hi; ctx.lineWidth = Math.max(5, H * 0.012); ctx.lineCap = "round"; ctx.lineJoin = "round"; if (q > 0) { ctx.setLineDash([L * q, L]); ctx.stroke(new Path2D(s)); ctx.setLineDash([]); } pts.forEach(([x, y], i) => { const e = ease("outBack", clamp((q - (n > 1 ? i / (n - 1) : 0) + 0.05) * 6)); if (e <= 0) return; ctx.fillStyle = hi; ctx.beginPath(); ctx.arc(x, y, H * 0.018 * e, 0, 7); ctx.fill(); }); return;
    }
    case "heat": {
      const cols = Math.max(1, ...D.map((d) => d.parts?.length ?? 1)), lw = Math.min(W * 0.2, Math.max(...D.map((d) => { font(600, fs * 0.85); return ctx.measureText(d.label).width; })) + fs * 0.8), top = l.series?.length ? fs * 1.5 : 0, cw = (W - lw) / cols, ch = (H - top) / n, g = Math.min(cw, ch) * 0.1, vs = D.flatMap((d) => d.parts ?? [d.value]), a = Math.min(...vs), b = l.max ?? Math.max(...vs);
      l.series?.slice(0, cols).forEach((s, i) => text(s, lw + i * cw + cw / 2, fs * 0.6, fs * 0.72, 600, "center", ink, 0.75 * clamp(t * 2 - i * 0.05), cw));
      D.forEach((d, r) => { text(d.label, 0, top + r * ch + ch / 2, fs * 0.85, 600, "left", ink, 0.85 * clamp(t * 2 - r * 0.08), lw - fs * 0.3); for (let c = 0; c < cols; c++) { const v = (d.parts ?? [d.value])[c] ?? a, k = Math.round(((v - a) / (b - a || 1)) * 4) / 4, q = ease("outCubic", prog(t, 0.3 + (c * 0.9) / cols + r * 0.06, 0.35)), z: RGBA = [inkC[0], inkC[1], inkC[2], 0.1], col = mix(z, [hiC[0], hiC[1], hiC[2], 0.14 + 0.86 * k], q); ctx.fillStyle = css(col); ctx.beginPath(); ctx.roundRect(lw + c * cw + g / 2, top + r * ch + g / 2, cw - g, ch - g, Math.min(cw, ch) * 0.12); ctx.fill(); if (l.values && cw > fs * 1.6) text(fmt(v), lw + c * cw + cw / 2, top + r * ch + ch / 2, fs * 0.72, 700, "center", k > 0.6 ? readable(hiC) : ink, q); } }); return;
    }
    case "funnel": {
      const max = l.max ?? Math.max(...D.map((d) => d.value), 1e-6), slot = H / n, bh = slot * 0.72, ww = (i: number) => Math.max(W * 0.21, (W * D[i]!.value) / max);
      D.forEach((d, i) => { const p = ease("outCubic", prog(t, i * 0.32, 0.45)), w = ww(i) * p, y = i * slot, last = anyHi ? d.hi : i === n - 1, c: RGBA = last ? hiC : [inkC[0], inkC[1], inkC[2], 0.14 + (0.2 * i) / n]; if (p <= 0) return;
        if (i < n - 1) { const q = ease("outCubic", prog(t, i * 0.32 + 0.26, 0.4)), z = ww(i + 1); ctx.fillStyle = al(inkC, 0.08); ctx.beginPath(); ctx.moveTo((W - w) / 2, y + bh); ctx.lineTo((W + w) / 2, y + bh); ctx.lineTo(W / 2 + (w / 2 + (z / 2 - w / 2) * q), y + bh + (slot - bh) * q); ctx.lineTo(W / 2 - (w / 2 + (z / 2 - w / 2) * q), y + bh + (slot - bh) * q); ctx.fill(); }
        ctx.fillStyle = css(c); ctx.beginPath(); ctx.roundRect((W - w) / 2, y, w, bh, Math.min(l.r ?? 10, bh / 2)); ctx.fill(); const o = clamp(prog(t, i * 0.32 + 0.22, 0.3)), rc = readable(c), z = Math.min(fs * 1.1, bh * 0.36); font(700, z); const lab = ctx.measureText(d.label).width; font(800, z * 1.15); const val = l.values === false ? "" : fmt(d.value), vw = val ? ctx.measureText(val).width + z * 0.6 : 0, tw = lab + vw;
        if (tw < ww(i) * 0.92) { text(d.label, W / 2 - tw / 2, y + bh / 2, z, 700, "left", rc, o); if (val) text(val, W / 2 + tw / 2, y + bh / 2, z * 1.15, 800, "right", rc, o); } else { text(d.label, W / 2, y + bh * 0.32, z * 0.8, 700, "center", rc, o, ww(i) * 0.94); if (val) text(val, W / 2, y + bh * 0.7, z * 0.95, 800, "center", rc, o, ww(i) * 0.94); } }); return;
    }
    case "gantt": {
      const lo = Math.min(...D.map((d) => d.from ?? 0)), hiX = l.max ?? Math.max(...D.map((d) => d.to ?? (d.from ?? 0) + d.value)), lw = Math.min(W * 0.28, Math.max(...D.map((d) => { font(600, fs); return ctx.measureText(d.label).width; })) + fs), top = fs * 1.6, slot = (H - top) / n, span = hiX - lo || 1, X = (v: number) => lw + ((v - lo) / span) * (W - lw), ticks = Math.min(12, Math.max(2, l.series?.length ?? Math.round(span)));
      for (let i = 0; i <= ticks; i++) { const x = lw + ((W - lw) * i) / ticks, q = clamp(prog(t, i * 0.04, 0.4)); ctx.fillStyle = al(inkC, 0.13 * q); ctx.fillRect(x - 1, top, 2, (H - top) * q); if (i < ticks) text(l.series?.[i] ?? String(lo + (span * i) / ticks), x + (W - lw) / ticks / 2, fs * 0.6, fs * 0.76, 600, "center", ink, q * 0.75, (W - lw) / ticks); }
      D.forEach((d, i) => { const a = X(d.from ?? 0), b = X(d.to ?? (d.from ?? 0) + d.value), p = ease("outCubic", prog(t, 0.35 + i * 0.16, 0.6)), th = slot * 0.52, y = top + i * slot + (slot - th) / 2; text(d.label, 0, y + th / 2, fs, d.hi ? 800 : 600, "left", d.hi ? hi : ink, clamp(prog(t, 0.2 + i * 0.14, 0.4)), lw - fs * 0.4); if (p <= 0) return; ctx.fillStyle = d.hi ? hi : al(inkC, 0.3); ctx.beginPath(); ctx.roundRect(a, y, Math.max(th * 0.2, (b - a) * p), th, Math.min(l.r ?? th / 2, th / 2)); ctx.fill(); }); return;
    }
    default: {
      // 面積の図。大きい順に、縦横の比が崩れないよう並べる
      const it = D.map((d, i) => ({ d, i, v: Math.max(1e-9, d.value) })).sort((a, b) => b.v - a.v), sum = it.reduce((s, q) => s + q.v, 0), k = (W * H) / sum; let x = 0, y = 0, w = W, h = H, a = 0; const G = Math.min(W, H) * 0.012;
      while (a < it.length) { const V = w >= h, side = V ? h : w; let row = [it[a]!], s = it[a]!.v * k, worst = (q: typeof row, S: number) => Math.max(...q.map((z) => { const r = S / side, e = (z.v * k) / r; return Math.max(r / e, e / r); })); while (a + row.length < it.length) { const nx = [...row, it[a + row.length]!], S = s + it[a + row.length]!.v * k; if (worst(nx, S) > worst(row, s)) break; row = nx; s = S; }
        const r = s / side; let o = 0; row.forEach((z, j) => { const e = (z.v * k) / r, bx = V ? x : x + o, by = V ? y + o : y, bw = V ? r : e, bh = V ? e : r, ord = a + j, q = ease("outBack", prog(t, ord * 0.11, 0.5)), c: RGBA = z.d.hi || (!anyHi && ord === 0) ? hiC : [inkC[0], inkC[1], inkC[2], Math.max(0.1, 0.34 - ord * 0.04)]; o += e; if (q <= 0) return; ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(Math.min(1.02, q), Math.min(1.02, q)); ctx.fillStyle = css(c); ctx.beginPath(); ctx.roundRect(-bw / 2 + G / 2, -bh / 2 + G / 2, Math.max(0, bw - G), Math.max(0, bh - G), Math.min(l.r ?? 10, bw / 4, bh / 4)); ctx.fill(); const f = Math.min(fs * 1.5, bw * 0.17, bh * 0.26); if (f > 11) { text(z.d.label, 0, l.values === false ? 0 : -f * 0.55, f, 700, "center", readable(c), clamp(q * 1.6 - 0.6), bw * 0.88); if (l.values !== false) text(fmt(z.d.value), 0, f * 0.72, f * 1.1, 800, "center", readable(c), clamp(q * 1.6 - 0.6), bw * 0.88); } ctx.restore(); });
        if (V) { x += r; w -= r; } else { y += r; h -= r; } a += row.length; }
    }
  }
}
