"""曲の WAV を、頭が小節の頭になるように切って MP3 にまとめる。
使い方: python scripts/songs/build.py <WAV のフォルダ>
出力: public/songs.bin と src/audio/songs.json"""
import json, subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np
root = Path(__file__).resolve().parents[2]
# id: (曲名, 曲調, 頭を切る秒, テンポ, キー)
SONGS = {
    "launch": ("朝焼けの発表会", "launch", 0.0, 120.04, "E minor"),
    "swiss": ("格子の上で", "clean", 0.0, 124.04, "A minor"),
    "riso": ("二色刷り", "pop", 0.0, 100.2, "F major"),
    "mincho": ("藍と余白", "elegant", 0.373, 80.0, "D minor"),
    "sale": ("本日限り", "sale", 0.3, 149.94, "C major"),
    "cinema": ("日食", "cinema", 0.492, 90.4, "C minor"),
    "explain": ("道案内", "warm", 0.02, 107.2, "G major"),
    "music": ("回転数", "breaks", 0.0, 140.05, "F# minor"),
    "tech": ("計測中", "tech", 0.01, 128.05, "D minor"),
}
src = Path(sys.argv[1]); out = bytearray(); idx = []
for sid, (name, mood, cut, bpm, key) in SONGS.items():
    w = wave.open(str(src / f"{sid}.wav")); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2).astype(np.float64)
    a = a[int(cut * 48000):]
    env = np.sqrt(np.convolve((a ** 2).mean(1), np.ones(4800) / 4800, "same")) / 32768
    last = np.nonzero(env > 10 ** (-52 / 20))[0][-1]; a = a[: min(len(a), last + 9600)]
    f = np.ones(len(a)); f[-9600:] = np.linspace(1, 0, 9600) ** 2; a *= f[:, None]
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "a.wav"; q = wave.open(str(p), "wb"); q.setnchannels(2); q.setsampwidth(2); q.setframerate(48000); q.writeframes(a.round().clip(-32768, 32767).astype(np.int16).tobytes()); q.close()
        m = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-c:a", "libmp3lame", "-b:a", "160k", "-map_metadata", "-1", "-f", "mp3", "-"], capture_output=True, check=True).stdout
    idx.append(dict(id=sid, name=name, mood=mood, bpm=bpm, key=key, dur=round(len(a) / 48000, 3), at=len(out), len=len(m))); out += m
(root / "public" / "songs.bin").write_bytes(out)
(root / "src" / "audio" / "songs.json").write_text(json.dumps(idx, ensure_ascii=False, indent=1) + "\n")
print(len(out) // 1024, "KB", [(i["id"], i["dur"]) for i in idx])
