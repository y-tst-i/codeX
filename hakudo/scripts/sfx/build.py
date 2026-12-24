"""効果音をまとめた1ファイル（public/sfx.bin）と目次（src/audio/sfx-index.json）を作る。
  e: は earshot（MIT。書き出した音は自由に使える）で作る音、k: は Kenney（CC0）の録音。
  「a+b」は2つを重ねた音。いちばん強い所をそろえ、2つ目は少し小さくする（録音の手触りと、合成の厚みを合わせる）。
  使い方: python scripts/sfx/build.py <earshot のコマンド> <Kenney の OGG があるフォルダ> <作業フォルダ>"""
import json, os, re, struct, subprocess, sys, concurrent.futures as cf
import numpy as np, soundfile as sf

ES, KEN, TMP = sys.argv[1:4]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "..")
L = json.load(open(os.path.join(HERE, "list.json"), encoding="utf-8"))
os.makedirs(TMP, exist_ok=True)
ken = {os.path.splitext(f)[0]: os.path.join(d, f) for d, _, fs in os.walk(KEN) for f in fs if f.endswith(".ogg")}

def raw(src):
    """元の音を1つ用意する。同じ物は作り直さない"""
    wav = os.path.join(TMP, re.sub(r"[^A-Za-z0-9]+", "_", src) + ".src.wav")
    if not os.path.exists(wav):
        if src[0] == "e": subprocess.run([ES, "make", "--sound", src[2:], "--seed", "3", "-o", wav, "--no-loop", "--threads", "1"], check=True, capture_output=True)
        else: subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", ken[src[2:]], "-ar", "48000", wav], check=True)
    x, sr = sf.read(wav, always_2d=True); assert sr == 48000, (src, sr); return x

def make(row):
    cat, id_, label, src = row
    xs = [raw(p) for p in src.split("+")]
    if len(xs) == 1: x = xs[0]
    else:
        ks = [int(np.abs(y).max(1).argmax()) for y in xs]; K = max(ks); n = max(K - k + len(y) for k, y in zip(ks, xs)); x = np.zeros((n, 2))
        for i, (k, y) in enumerate(zip(ks, xs)): x[K - k: K - k + len(y)] += np.broadcast_to(y[:, :2], (len(y), 2)) / np.abs(y).max() * (1 if i == 0 else 0.6)
    a = np.abs(x).max(1); pk = a.max()
    on = np.nonzero(a > pk * 0.003)[0]
    s = max(0, on[0] - 96); e = min(len(x), on[-1] + 480)
    x = x[s:e][: 48000 * 5]
    n = min(len(x), 720); x[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
    x[: min(96, len(x))] *= np.linspace(0, 1, min(96, len(x)))[:, None]
    # 合わせどころ：小さな窓の音量が最大になる直前の立ち上がり
    m = x.mean(1); w = 240
    env = np.sqrt(np.convolve(m * m, np.ones(w) / w, "same"))
    k = int(env.argmax())
    if cat in ("動き",): sync = k
    elif cat == "ため": sync = k if not id_.startswith("fall") else 0
    else:
        back = env[max(0, k - 2400): k + 1]; th = env[k] * 0.35
        j = np.nonzero(back < th)[0]; sync = max(0, k - 2400) + (int(j[-1]) if len(j) else 0)
        # 吸い込みを含む音は、当たりの所に合わせる
    # 大きさを揃える（短時間の最大音量で合わせる）
    st = max(np.sqrt(np.convolve(m * m, np.ones(9600) / 9600, "same")).max(), 1e-6)
    g = 10 ** (-19 / 20) / st; g = min(g, 0.93 / np.abs(x).max())
    x = x * g
    mono = x.shape[1] == 1 or np.abs(x[:, 0] - x[:, -1]).max() < 0.004
    out = os.path.join(TMP, id_ + ".wav"); sf.write(out, x[:, 0] if mono else x[:, :2], 48000)
    mp3 = os.path.join(TMP, id_ + ".mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", out, "-c:a", "libmp3lame", "-b:a", "80k" if mono else "128k", "-map_metadata", "-1", mp3], check=True)
    pk8 = [round(float(v), 2) for v in [np.abs(m[int(i * len(m) / 24): max(1, int((i + 1) * len(m) / 24))]).max(initial=0) for i in range(24)]]
    mx = max(pk8) or 1
    return dict(id=id_, cat=cat, label=label, src=src, dur=round(len(x) / 48000, 3), sync=round(sync / 48000, 3), peaks=[round(v / mx, 2) for v in pk8], data=open(mp3, "rb").read())

with cf.ThreadPoolExecutor(4) as ex: R = list(ex.map(make, L))
blob, idx = b"", []
for r in R:
    d = r.pop("data"); r["at"] = len(blob); r["len"] = len(d); blob += d; idx.append(r)
open(os.path.join(ROOT, "public", "sfx.bin"), "wb").write(blob)
json.dump(idx, open(os.path.join(ROOT, "src", "audio", "sfx-index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(idx), "音", round(len(blob) / 1024), "KB")
subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "ear.py")], check=True)
