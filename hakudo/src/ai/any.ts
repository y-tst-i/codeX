import { pickJson, readStory, storyProject } from "./story";
/** 台本（recipe の並び）でも、作品そのものでも受け取り、作品にして返す */
export function readAny(text: string): unknown {
  const x = pickJson(text) as { hakudo?: number; scenes?: { layers?: unknown; dur?: unknown; recipe?: unknown }[] };
  if (x?.hakudo === 1 && Array.isArray(x.scenes) && x.scenes.every((s) => Array.isArray(s.layers))) return x;
  const as = (x as { assets?: unknown }).assets; return storyProject(readStory(x).story, Array.isArray(as) ? as as never : []).project;
}
