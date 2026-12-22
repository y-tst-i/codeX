import type { CaptionStyle, Layer, Project, TextLayer } from "./types";

export const CAP_PRESETS: Record<string, { label: string; make: (s: CaptionStyle, p: Project) => Partial<TextLayer> }> = {
  plain: { label: "白文字＋細いふち", make: () => ({ color: "#ffffff", stroke: { color: "#000000/0.55", w: 3 }, shadow: { color: "#000000/0.5", blur: 14, y: 3 } }) },
  bold: { label: "太いふち（SNS向け）", make: (_, p) => ({ color: "#ffffff", weight: 900, stroke: { color: "#111111", w: Math.min(p.w, p.h) * 0.009 }, tin: { type: "pop", by: "line", dur: 0.25 } }) },
  box: { label: "帯つき", make: () => ({ color: "$bg", box: { color: "$fg", px: 0.45, py: 0.2, r: 0.12 } }) },
  accent: { label: "色の帯", make: () => ({ color: "#ffffff", weight: 800, box: { color: "$a", px: 0.45, py: 0.2, r: 0 }, tin: { type: "maskUp", by: "line", dur: 0.4 } }) },
  quiet: { label: "細い明朝", make: () => ({ font: "Shippori Mincho B1", weight: 600, color: "#ffffff", shadow: { color: "#000000/0.6", blur: 18, y: 0 }, tin: { type: "fade", by: "all", dur: 0.4 }, tout: { type: "fade", by: "all", dur: 0.3 }, ls: 0.06 }) }
};

export function captionLayer(p: Project, t: number): Layer[] | null {
  if (p.capStyle.on === false) return null;
  const c = p.captions.find((x) => t >= x.t && t < x.end);
  if (!c) return null;
  const s = p.capStyle, U = Math.min(p.w, p.h), pre = CAP_PRESETS[s.preset ?? "plain"] ?? CAP_PRESETS.plain!;
  const l: TextLayer = {
    id: "cap_" + c.id, type: "text", text: c.text, start: c.t, end: c.end, font: "$body", weight: 700, size: s.size ?? U * 0.052, align: "center",
    width: p.w * 0.86, x: p.w / 2, y: p.h * (s.y ?? (p.h > p.w ? 0.74 : 0.89)), ay: 0.5, depth: 0, lh: 1.4, tsume: 0.3,
    ...pre.make(s, p)
  };
  if (s.font) l.font = s.font;
  if (s.color) l.color = s.color;
  return [l];
}
