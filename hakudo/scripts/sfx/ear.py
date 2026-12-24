# 効果音の目録に、耳での聞こえやすさ ear（dB。全体の真ん中が 0）を書き足す。同じ大きさに揃えた音でも、低い音は小さく聞こえ、スマホの小さなスピーカーではさらに聞こえないため
# 使い方: python3 scripts/sfx/ear.py（build.py の最後にも動く）
import json, os, subprocess
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."); IDX = os.path.join(ROOT, "src", "audio", "sfx-index.json")
A = lambda f: 1.2589 * (12194**2 * f**4) / ((f**2 + 20.6**2) * np.sqrt((f**2 + 107.7**2) * (f**2 + 737.9**2)) * (f**2 + 12194**2))
def main():
    L = json.load(open(IDX, encoding="utf-8")); b = open(os.path.join(ROOT, "public", "sfx.bin"), "rb").read()
    def loud(s):
        x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-f", "mp3", "-i", "-", "-f", "f32le", "-ac", "1", "-ar", "48000", "-"], input=b[s["at"]: s["at"] + s["len"]], capture_output=True, check=True).stdout, np.float32)
        F = np.fft.rfft(x); f = np.maximum(np.fft.rfftfreq(len(x), 1 / 48000), 1)
        def lev(H): y = np.fft.irfft(F * H, len(x)); return 10 * np.log10(np.convolve(y * y, np.ones(2400) / 2400, "same").max() + 1e-12)
        return (lev(A(f)) + lev(A(f) / np.sqrt(1 + (400 / f) ** 6))) / 2  # 大きいスピーカーと、400Hz より下が弱いスマホの、真ん中
    V = [loud(s) for s in L]; m = float(np.median(V)); print(f"真ん中 {m:.2f} dB（src/audio/made.ts の EAR0 と同じ値にする）")
    for s, v in zip(L, V): s["ear"] = round(v - m)
    json.dump(L, open(IDX, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
if __name__ == "__main__": main()
