// AivisSpeech の代わりをする小さなサーバー。本物と同じ窓口と、同じ接続の許し方（localhost からだけ）をまねる
import { createServer } from "node:http";
const SR = 44100;
/** 文の長さに合わせた、声の代わりの音（前後に無音つき） */
export function fakeWav(text, speed = 1) {
  const n = Math.round(SR * (0.3 + (text.length * 0.14) / speed)), pad = Math.round(SR * 0.2), N = n + pad * 2, b = Buffer.alloc(44 + N * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + N * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * 0.03) * 9000 * (0.6 + 0.4 * Math.sin(i * 0.0009))), 44 + (pad + i) * 2); return b;
}
export async function aivis(port = 10101) {
  const log = [], s = createServer((q, r) => {
    const o = q.headers.origin, ok = !o || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o), u = new URL(q.url, "http://x"), H = ok && o ? { "access-control-allow-origin": o, "access-control-allow-headers": "content-type", "access-control-allow-methods": "*" } : {};
    if (!ok) { r.writeHead(403, { "content-type": "application/json" }); r.end('{"detail":"Origin not allowed"}'); return; }
    if (q.method === "OPTIONS") { r.writeHead(200, H); r.end(); return; }
    const c = []; q.on("data", (x) => c.push(x)); q.on("end", () => {
      const json = (x) => { r.writeHead(200, { ...H, "content-type": "application/json" }); r.end(JSON.stringify(x)); }, body = Buffer.concat(c).toString();
      if (u.pathname === "/docs") { r.writeHead(200, { "content-type": "text/html" }); r.end("<title>AivisSpeech Engine</title>"); } else if (u.pathname === "/version") json("1.2.0"); else if (u.pathname === "/speakers") json([{ name: "まお", speaker_uuid: "a", styles: [{ name: "ノーマル", id: 888753760, type: "talk" }, { name: "あまあま", id: 888753762, type: "talk" }] }, { name: "コハク", speaker_uuid: "b", styles: [{ name: "ノーマル", id: 1878365376, type: "talk" }] }]);
      else if (u.pathname === "/audio_query") json({ accent_phrases: [], speedScale: 1, intonationScale: 1, tempoDynamicsScale: 1, pitchScale: 0, volumeScale: 1, prePhonemeLength: 0.1, postPhonemeLength: 0.1, outputSamplingRate: 44100, outputStereo: false, kana: u.searchParams.get("text") });
      else if (u.pathname === "/synthesis") { const x = JSON.parse(body); log.push({ id: Number(u.searchParams.get("speaker")), text: x.kana, speed: x.speedScale }); r.writeHead(200, { ...H, "content-type": "audio/wav" }); r.end(fakeWav(x.kana, x.speedScale)); } else { r.writeHead(404, H); r.end(); }
    });
  }); await new Promise((a, b) => { s.once("error", b); s.listen(port, "127.0.0.1", a); }); return { log, close: () => new Promise((a) => { s.closeAllConnections?.(); s.close(a); }) };
}
