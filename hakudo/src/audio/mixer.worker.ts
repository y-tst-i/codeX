import { mixdown, type MixSource, type Pcm } from "./mix";
import type { AudioSpec } from "../engine/types";

export interface MixJob { id: number; audio: AudioSpec; dur: number; cues: { t: number; sound: string; vol?: number; pan?: number; rate?: number }[]; add: [string, Pcm & { sync?: number }][] }
const mem = new Map<string, Pcm & { sync?: number }>();
const src: MixSource = { pcm: (id) => mem.get("p:" + id), sfx: (id) => mem.get("s:" + id) as (Pcm & { sync: number }) | undefined };
self.onmessage = (e: MessageEvent<MixJob | "ping">) => {
  if (e.data === "ping") { self.postMessage("pong"); return; }
  const j = e.data;
  for (const [k, v] of j.add) mem.set(k, v);
  const m = mixdown(j.audio, j.dur, src, 0, j.cues);
  (self as unknown as Worker).postMessage({ id: j.id, ...m }, [m.ch[0].buffer as ArrayBuffer, m.ch[1].buffer as ArrayBuffer]);
};
