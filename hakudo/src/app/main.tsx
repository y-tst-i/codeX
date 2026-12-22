import { createRoot } from "react-dom/client";
import "./style.css";
import App from "./App";
import { Headless } from "./headless";
import { hosted } from "./host";
import { hot, listProjects, open, openSaved } from "./persist";
import { readAny } from "../ai/any";
import { sanitize } from "../engine/sanitize";
import { toast } from "./store";

declare global { interface Window { HAKUDO?: { headless: Headless; open(json: string): Promise<void> } } }
const q = new URLSearchParams(location.search + "&" + location.hash.slice(1));
window.HAKUDO = { headless: new Headless(), open: async (j) => { await open(sanitize(readAny(j)).project); } };
if (!q.has("render")) {
  createRoot(document.getElementById("root")!).render(<App />);
  /** ページの中に作品が埋め込まれていれば、それを開く（Claude のチャットで作ったファイルなど） */
  const el = document.getElementById("hk-project");
  if (el?.textContent?.trim()) void (async () => { try { await open(sanitize(readAny(el.textContent!)).project); } catch (e) { toast((e as Error).message, "bad"); } })();
  else if (hosted()) window.claude?.hot?.ready((d) => { const id = (d as { id?: string } | undefined)?.id; if (id) void listProjects().then((l) => { if (l.some((x) => x.id === id)) void openSaved(id); }); });
  hot();
} else document.documentElement.dataset.ready = "1";
