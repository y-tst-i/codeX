import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pickJson } from "../ai/story";

const inside = (h: string, id: string): string | undefined => { const k = `<script type="application/json" id="${id}">`, i = h.lastIndexOf(k); return i < 0 ? undefined : h.slice(i + k.length, h.indexOf("</script>", i)); };
/** 台本か作品の JSON を読む。前に渡した HTML なら、中に入れてある作品と素材を取り出す */
export function load(f: string): unknown {
  if (!existsSync(resolve(f))) throw new Error(`${f} がありません`);
  const t = readFileSync(resolve(f), "utf8"); if (!/^\s*<!doctype html/i.test(t.slice(0, 200))) return pickJson(t);
  const p = inside(t, "hk-project"); if (!p) throw new Error(`${f} に、作品のデータが入っていません`); const x = JSON.parse(p) as { assets?: { id: string }[] }, a = JSON.parse(inside(t, "hk-assets") ?? "{}") as Record<string, string>; x.assets = (x.assets ?? []).map(({ file: _f, ...q }: { id: string; file?: string }) => (a[q.id] ? { ...q, data: a[q.id] } : q)); return x;
}
