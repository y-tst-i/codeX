# 内蔵書体 public/font.bin を作る。元は @fontsource-variable/noto-sans-jp（Noto Sans JP・OFL 1.1）。
# pip install fonttools brotli が必要。
# 使い方: python3 scripts/font.py <展開した package フォルダ>
import io, json, re, struct, sys
from fontTools import subset
from fontTools.ttLib import TTFont
src = sys.argv[1]; css = open(src + "/wght.css").read(); out = []
def rng(s):
    r = []
    for x in s.split(","):
        a, _, b = x.strip()[2:].partition("-"); r.append([int(a, 16), int(b or a, 16)])
    return r
need = set()  # JIS 第1水準の漢字と、仮名・記号・全角
for hi in range(0x81, 0x99):
    for lo in range(0x40, 0xFD):
        try: need.add(ord(bytes([hi, lo]).decode("shift_jis")))
        except Exception: pass
for b in re.findall(r"@font-face\s*{(.*?)}", css, re.S):
    f = re.search(r"files/([\w.\-]+\.woff2)", b)[1]; r = rng(re.search(r"unicode-range:\s*([^;]+)", b)[1])
    if "vietnamese" in f or "cyrillic" in f: continue
    n = sum(1 for c in need if any(a <= c <= z for a, z in r))
    if not n and "latin" not in f: continue
    t = TTFont(f"{src}/files/{f}"); keep = set(t.getBestCmap()) if "latin" in f else set(t.getBestCmap()) & need
    if not keep: continue
    o = subset.Options(); o.flavor = "woff2"; o.layout_features = ["*"]; o.name_IDs = ["*"]; o.notdef_outline = True; s = subset.Subsetter(o); s.populate(unicodes=keep); s.subset(t); b2 = io.BytesIO(); t.flavor = "woff2"; t.save(b2)
    cs = sorted(keep); r2 = []
    for c in cs:
        if r2 and r2[-1][1] == c - 1: r2[-1][1] = c
        else: r2.append([c, c])
    out.append((n, f, r2, b2.getvalue()))
idx, blob = [], b""
for n, f, r, d in out: idx.append({"at": len(blob), "len": len(d), "r": r}); blob += d
h = json.dumps(idx, separators=(",", ":")).encode()
open("public/font.bin", "wb").write(struct.pack("<I", len(h)) + h + blob)
print(len(out), "片", len(h) + len(blob), "bytes")
print(sorted((n, len(d)) for n, f, r, d in out)[:20])
