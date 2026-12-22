import { createRoot } from "react-dom/client";
import "./style.css";
import App from "./App";
import { Headless } from "./headless";
import { hosted } from "./host";
import { hot, listProjects, open, openSaved } from "./persist";
import { readAny } from "../ai/any";
import { sanitize } from "../engine/sanitize";
import { P, time, toast, U } from "./store";

declare global { interface Window { HAKUDO?: { headless: Headless; open(json: string): Promise<void>; project(): unknown; ui(): unknown; time(): number } } }
/** 前に開いて直した続きがあれば、そちらを優先する */
async function embeddedProject(text: string): Promise<void> {
  try {
    const p = sanitize(readAny(text)).project, had = (await listProjects().catch(() => [])).find((x) => x.id === p.id); if (had) { await openSaved(had.id); return; }
    const as = JSON.parse(document.getElementById("hk-assets")?.textContent || "{}") as Record<string, string>, blobs = new Map(Object.entries(as).map(([id, u]) => { const [h, d] = u.split(",") as [string, string], s = atob(d), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return [id, new Blob([b], { type: /data:([^;]+)/.exec(h)?.[1] ?? "" })] as const; }));
    await open(p, blobs);
  } catch (e) { console.error(e); toast((e as Error).message, "bad"); }
}
const q = new URLSearchParams(location.search + "&" + location.hash.slice(1));
window.HAKUDO = { headless: new Headless(), open: async (j) => { await open(sanitize(readAny(j)).project); }, project: () => JSON.parse(JSON.stringify(P())), ui: () => JSON.parse(JSON.stringify(U())), time };
if (!q.has("render")) {
  createRoot(document.getElementById("root")!).render(<App />);
  /** ページの中に作品が埋め込まれていれば、それを開く（Claude のチャットで作ったファイルなど） */
  const el = document.getElementById("hk-project");
  if (el?.textContent?.trim()) void embeddedProject(el.textContent);
  else if (hosted()) window.claude?.hot?.ready((d) => { const id = (d as { id?: string } | undefined)?.id; if (id) void listProjects().then((l) => { if (l.some((x) => x.id === id)) void openSaved(id); }); });
  hot();
} else document.documentElement.dataset.ready = "1";
