import { nearWeight, family, type FontNeed } from "./fonts";
import { textOf } from "./text";
import type { Layer, Project } from "./types";

/** 使っている書体・太さ・文字を集める（描く前に読み込んでおくため） */
export function fontNeeds(p: Project): FontNeed[] {
  const m = new Map<string, Set<string>>();
  const add = (f: string, w: number, t: string) => { const k = f + "|" + nearWeight(f, w); let s = m.get(k); if (!s) m.set(k, (s = new Set())); for (const c of t) s.add(c); };
  const B = p.fonts.bodyWeight ?? 500, H = p.fonts.headWeight ?? 900;
  const visit = (ls: Layer[]) => {
    for (const l of ls) {
      if (l.type === "text") {
        const f = family(l.font, p.fonts), t = l.text + textOf(l, 0) + (l.count ? "0123456789,.-+" : "") + (l.tin?.type === "scramble" ? "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ#%&*+=/<>アイウエオカキクケコ" : "");
        add(f, Array.isArray(l.weight) ? 700 : l.weight ?? (l.font === "$head" || l.font === "$num" ? H : B), t);
        if (l.em) add(family(l.em.font ?? l.font, p.fonts), l.em.weight ?? (Array.isArray(l.weight) ? 700 : l.weight ?? 700), l.text);
      } else if (l.type === "swarm") { for (const q of l.to) if (q.text) add(family(q.font ?? "$head", p.fonts), q.weight ?? 900, q.text); }
      else if (l.type === "chart") { const f = family(l.font ?? "$body", p.fonts), t = l.data.map((d) => d.label).join("") + (l.series ?? []).join("") + "人中月週日"  + "0123456789,.-+%" + (l.unit ?? ""); for (const w of [500, 600, 700, 800]) add(f, w, t); }
      else if (l.type === "solid" && l.kind === "text") add(family(l.font ?? "$head", p.fonts), l.weight ?? 900, l.text ?? "動");
      else if (l.type === "image" && !l.src) for (const w of [500, 700]) add(p.fonts.body, w, "売上新規継続率0123456789,.¥M%");
    }
  };
  for (const s of p.scenes) visit(s.layers);
  visit(p.overlays);
  if (p.captions.length) for (const w of [600, 700, 800, 900]) add(p.capStyle.font ?? (p.capStyle.preset === "quiet" ? "Shippori Mincho B1" : p.fonts.body), w, p.captions.map((c) => c.text).join(""));
  return [...m].map(([k, s]) => { const [f, w] = k.split("|"); return { family: f!, weight: Number(w), text: [...s].join("") }; });
}
