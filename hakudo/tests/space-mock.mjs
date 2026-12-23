// ACE-Step の公式デモの代わりをする小さなサーバー。欄の一覧は本物から写し、返事の形も本物と同じにする
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const FORM = JSON.parse(readFileSync(new URL("./unit/space-form.json", import.meta.url), "utf8"));
/** mode: ok（2曲返す）/ quota（無料枠切れ）/ old（XL が選べない） */
export async function space(songs, mode = "ok") {
  const got = [], s = createServer((q, r) => {
    const c = []; q.on("data", (x) => c.push(x)); q.on("end", () => {
      const u = q.url, json = (x) => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(x)); };
      if (u === "/gradio_api/info") json({ named_endpoints: { "/generation_wrapper": { parameters: mode === "old" ? FORM.map((p, i) => (i ? p : { ...p, type: { enum: ["acestep-v15-turbo"] } })) : FORM } } });
      else if (u === "/gradio_api/call/generation_wrapper") { got.push({ data: JSON.parse(Buffer.concat(c).toString()).data, auth: q.headers.authorization }); json({ event_id: "e1" }); }
      else if (u === "/gradio_api/call/generation_wrapper/e1") {
        r.writeHead(200, { "content-type": "text/event-stream" }); if (mode === "quota") { r.end("event: error\ndata: null\n\n"); return; }
        const F = songs.map((_x, i) => ({ path: `/tmp/gradio/h${i}/s${i}.mp3`, url: `http://127.0.0.1:${s.address().port}/gradio_api/file=/tmp/gradio/h${i}/s${i}.mp3`, meta: { _type: "gradio.FileData" } })), all = F.map((f) => ({ ...f, path: f.path.replace("/h", "/z") }));
        r.write("event: heartbeat\ndata: null\n\nevent: generating\ndata: [null, null, \"作成中\"]\n\n"); const m = `event: complete\ndata: ${JSON.stringify([{ __type__: "update", visible: true, value: F[0] }, F[1] ?? null, null, all, "できました"])}\n\n`; r.write(m.slice(0, 40)); setTimeout(() => r.end(m.slice(40)), 20);
      } else { const m = /s(\d)\.mp3$/.exec(u); if (!m) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": "audio/mpeg" }); r.end(songs[+m[1]]); }
    });
  }); await new Promise((a) => s.listen(0, "127.0.0.1", a)); return { url: `http://127.0.0.1:${s.address().port}`, got, close: () => new Promise((a) => { s.closeAllConnections?.(); s.close(a); }) };
}
