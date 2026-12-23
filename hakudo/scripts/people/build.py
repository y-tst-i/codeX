"""人物データ public/people.bin を作る。使い方: python build.py 素材のフォルダ 出力
中身: "HKPP" + 見出しJSONの長さ(u32) + 見出しJSON + 本体。全体を deflate で縮める（呼び出し側で展開）"""
import json, struct, sys, zlib
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from body import *
from motion import *
from acts import OWN, LIB, EASY, SEATED

# 色分けの番号
SKIN, HAIR, TOP, BOTTOM, SHOES, INNER, ACC = range(7)
YOUNG = {"young": 1.0}
CAST = {
    "man": dict(name="青年（ジャケット）", sex="male", ages=YOUNG, h=0.0, wear=[("male_casualsuit05", [TOP, BOTTOM, INNER, TOP]), ("shoes06", [SHOES] * 4)], hair="short02"),
    "woman": dict(name="女性（Tシャツとジーンズ）", sex="female", ages=YOUNG, h=0.0, wear=[("female_casualsuit01", [TOP, BOTTOM]), ("shoes05", [SHOES] * 4)], hair="bob02"),
    "suit": dict(name="スーツの男性", sex="male", ages={"young": 0.7, "old": 0.3}, h=0.1, wear=[("male_elegantsuit01", "suit"), ("shoes03", [SHOES] * 12)], hair="short04"),
    "office": dict(name="スカートの女性", sex="female", ages=YOUNG, h=0.1, wear=[("female_elegantsuit01", [TOP, BOTTOM]), ("shoes03", [SHOES] * 12)], hair="ponytail01"),
    "girl": dict(name="少女（長い髪）", sex="female", ages={"young": 0.62, "child": 0.38}, h=0.0, wear=[("female_casualsuit01", [TOP, BOTTOM]), ("shoes06", [SHOES] * 4)], hair="long01"),
    "boy": dict(name="少年", sex="male", ages={"young": 0.3, "child": 0.7}, h=0.0, wear=[("male_casualsuit04", [BOTTOM, TOP]), ("shoes06", [SHOES] * 4)], hair="short03"),
    "worker": dict(name="作業着の人", sex="male", ages=YOUNG, h=0.0, wear=[("male_worksuit01", [BOTTOM, TOP, ACC, ACC, ACC, ACC]), ("shoes01", [SHOES] * 4)], hair="short01"),
    "elder": dict(name="年配の男性（帽子）", sex="male", ages={"old": 1.0}, h=-0.2, wear=[("male_casualsuit03", [TOP, BOTTOM]), ("shoes04", [SHOES] * 4), ("fedora01", [ACC])], hair="short04"),
}

def weights(S, n):
    idx = {b: i for i, b in enumerate(BONES)}; W = np.zeros((n, len(BONES)))
    for b, l in S.wt.items():
        t = b
        if b == "Root" or b.startswith("Root"): t = "pelvis"
        if t not in idx: t = t.replace("_03_", "_02_")
        if t not in idx: continue
        for v, w in l: W[v, idx[t]] += w
    return W

def vnorm(P, T):
    n = np.zeros_like(P); c = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for i in range(3): np.add.at(n, T[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def tuck(P, cloth, near=0.32, gap=0.045):
    """服の外へはみ出した点を、服の内側へ少し押し込む"""
    C, N = cloth; d, k = cKDTree(C).query(P); s = ((P - C[k]) * N[k]).sum(1); m = (d < near) & (s > -gap); P = P.copy(); P[m] -= N[k[m]] * (s[m] + gap)[:, None]; return P

def regions(v, t, r, s, w, total):
    """色ごとに分けて軽くする。境目の点は動かさないので、すき間があかない"""
    tr = np.array([np.bincount(q, minlength=7).argmax() for q in r[t]]); out = []; tree = cKDTree(v)
    for g in np.unique(tr):
        tt = t[tr == g]; u = np.unique(tt); q = -np.ones(len(v), int); q[u] = np.arange(len(u)); v2, t2 = simp(v[u], q[tt], int(len(tt) * min(1, total / len(t))), True)
        k = tree.query(v2)[1]; out.append((v2, t2, np.full(len(v2), g), s[k], w[k]))
    return out

def suit(P, f, ft, vt, WW, folder):
    """絵の明るさの境目に沿って三角形を切り、シャツを別の色にする"""
    import glob; T, TU = tris(f), tris(ft); ao = tex_shade(folder, vt, f, ft, len(P)); cs = comps(T, len(P)); base = np.zeros(len(P), int); base[cs[0]] = TOP; base[cs[1]] = BOTTOM
    im = Image.open([q for q in glob.glob(folder + "/*diffuse*.png")][0]).convert("L"); im = gaussian_filter(np.asarray(im).astype(float) / 255, im.size[0] / 420)
    lum = lambda uv: im[np.clip(((1 - uv[:, 1] % 1) * (im.shape[0] - 1)).astype(int), 0, im.shape[0] - 1), np.clip(((uv[:, 0] % 1) * (im.shape[1] - 1)).astype(int), 0, im.shape[1] - 1)]
    ymin = P[cs[0]][:, 1].min(); c = P[T].mean(1); near = (base[T[:, 0]] == TOP) & (np.abs(c[:, 0]) < 1.1) & (c[:, 1] > ymin + 1.6); v = [P]; w = [WW]; r = [base]; a = [ao]; out = [T[~near]]; rg = [base[T[~near][:, 0]]]; o = len(P); N = 5
    for t, u in zip(T[near], TU[near]):
        I = {}; b = []
        for i in range(N + 1):
            for j in range(N + 1 - i): I[i, j] = len(b); b.append((1 - (i + j) / N, i / N, j / N))
        b = np.array(b); q = b @ P[t]; uv = b @ vt[u]; W = b @ WW[t]; A = b @ ao[t]; L = lum(uv) - 0.42; q, W, A, L = list(q), list(W), list(A), list(L); tt = []
        for i in range(N):
            for j in range(N - i):
                tt.append((I[i, j], I[i + 1, j], I[i, j + 1]))
                if j < N - i - 1: tt.append((I[i + 1, j], I[i + 1, j + 1], I[i, j + 1]))
        cut = {}; res = []
        def mid(x, y):
            k = (min(x, y), max(x, y))
            if k not in cut: z = L[x] / (L[x] - L[y]); q.append(q[x] + (q[y] - q[x]) * z); W.append(W[x] + (W[y] - W[x]) * z); A.append(A[x] + (A[y] - A[x]) * z); L.append(0.0); cut[k] = len(q) - 1
            return cut[k]
        for t3 in tt:
            g = [L[x] > 0 for x in t3]
            if all(g) or not any(g): res.append((t3, INNER if g[0] else TOP)); continue
            k = [i for i in range(3) if g.count(g[i]) == 1][0]; x, y, z = t3[k], t3[(k + 1) % 3], t3[(k + 2) % 3]; m, n = mid(x, y), mid(x, z); one, two = (INNER, TOP) if g[k] else (TOP, INNER); res += [((x, m, n), one), ((m, y, z), two), ((m, z, n), two)]
        v.append(np.array(q)); w.append(np.array(W)); a.append(np.array(A)); out.append(np.array([k for k, _ in res]) + o); rg.append(np.array([k for _, k in res])); o += len(q)
    v, w, a, t, g = np.concatenate(v), np.concatenate(w), np.concatenate(a), np.concatenate(out), np.concatenate(rg)
    # 同じ場所・同じ色の点をまとめる
    nv = np.full(len(v), -1); g3 = np.repeat(g, 3); idx = t.ravel(); key = np.concatenate([np.round(v[idx] * 4000), g3[:, None]], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); src = idx[first]; t = inv.reshape(-1, 3); ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    return v[src], t[ok], g3[first], a[src], w[src]

def face_map(S, V):
    """顔の前面の高さ。目や口を、顔の丸みに沿わせて貼るために使う"""
    g = S.groups; mid = lambda n: V[np.concatenate([np.arange(a, b + 1) for a, b in g[n]])].mean(0); eye = mid("joint-l-eye"); mouth = mid("joint-mouth"); e = abs(eye[0]); st = e / 9; nx = 41
    y0 = mouth[1] - e * 2.4; ny = int((eye[1] + e * 1.7 - y0) / st) + 1; B = V[:13380]; T = tris([q for q in S.base[2] if max(q) < 13380]); T = T[(B[T][:, :, 1].min(1) > y0 - 1) & (B[T][:, :, 2].max(1) > eye[2] - 0.9)]
    Z = np.full((ny, nx), -9.0); rng = np.random.default_rng(1)
    for _ in range(60):
        r = rng.random((len(T), 2)); q = np.sqrt(r[:, 0]); p = B[T[:, 0]] * (1 - q)[:, None] + B[T[:, 1]] * (q * (1 - r[:, 1]))[:, None] + B[T[:, 2]] * (q * r[:, 1])[:, None]
        i = np.round(p[:, 0] / st + nx // 2).astype(int); j = np.round((p[:, 1] - y0) / st).astype(int); m = (i >= 0) & (i < nx) & (j >= 0) & (j < ny); np.maximum.at(Z, (j[m], i[m]), p[m, 2])
    from scipy.ndimage import grey_closing
    lo = Z[Z > -8].min(); Z[Z < -8] = lo; Z0 = gaussian_filter(Z, 0.6); Z = gaussian_filter(grey_closing(Z, size=(9, 11)), 1.4)
    # 口の割れ目：鼻先より下で、中央の線がへこむ所
    c = Z0[:, nx // 2]; js = np.arange(ny); ys = y0 + js * st; m = (ys > mouth[1] - e * 1.6) & (ys < eye[1] - e * 0.9); tip = js[m][c[m].argmax()]; lo_ = [j for j in range(3, tip - 2) if c[j] <= c[j - 1] and c[j] <= c[j + 1] and c[j] < max(c[j + 1:tip][:6].max(), 0) - 0.01 and ys[j] > ys[tip] - e * 2.4]; my = ys[max(lo_, key=lambda j: -abs(ys[j] - (ys[tip] - e * 1.12)))] if lo_ else ys[tip] - e * 1.12
    return dict(e=e, st=st, nx=nx, ny=ny, y0=y0, ey=eye[1], my=my, tip=ys[tip], z=Z)

def person(S, W0, d):
    V = shape(S, d["sex"], d["ages"], height=d["h"], ideal=0.55); J, tail, _ = joints(S, V); F = face_map(S, V)
    hide = set(); parts = []; cloth = hat = None
    for name, regs in d["wear"]:
        P, f, ft, vt, WW, dl, folder = wear(S, V, W0, "clothes", name); hide |= dl
        if regs == "suit": P, T, reg, sh, WW = suit(P, f, ft, vt, WW, folder)  # 上着・ネクタイ・シャツが1枚につながっているので、色の境目で切る
        else:
            T = tris(f); sh = tex_shade(folder, vt, f, ft, len(P)); reg = np.zeros(len(P), int); cs = comps(T, len(P))
            for c, r in zip(cs, regs): reg[c] = r
        if name.startswith("shoes") and cloth is not None: P = tuck(P, cloth, 0.3, 0.05)
        if cloth is None: cloth = (P, vnorm(P, T))
        if name.startswith("fedora"): c0 = P.mean(0); P = c0 + (P - c0) * [1.07, 1.05, 1.07] + [0, 0.1, 0]; hat = (P, vnorm(P, T))
        parts += regions(P, T, reg, sh, WW, 4300 if name.startswith(("male", "female")) and regs != "suit" else 5200 if regs == "suit" else 1500)
    if d.get("hair"):
        P, f, ft, vt, WW, dl, folder = wear(S, V, W0, "hair", d["hair"]); hv, ht = solid_hair(P, tris(f), 1300, face=(F["e"], F["ey"], F["my"], float(F["z"].max()), d.get("bang", 0.95))); k = cKDTree(P).query(hv)[1]
        if hat is not None: hv = hv.copy(); top = hv[:, 1] > np.percentile(hat[0][:, 1], 30); c = hat[0].mean(0); hv[top] = c + (hv[top] - c) * [0.8, 0.55, 0.8]
        parts.append((hv, ht, np.full(len(hv), HAIR), np.ones(len(hv)), WW[k]))
    B = V[:13380]; T = tris([q for q in S.base[2] if max(q) < 13380]); keep = np.array([not all(int(v) in hide for v in t) for t in T]); T = T[keep]; B = tuck(B, cloth)
    # 目のくぼみと口の割れ目をならす（目や口は上から描くので、形の陰は要らない）
    e = F["e"]; q = lambda x, y, rx, ry: (((B[:, 0] - x) / rx) ** 2 + ((B[:, 1] - y) / ry) ** 2 < 1) & (B[:, 2] > F["z"].max() - e * 2.4); near = q(0, F["my"], e * 1.1, e * 0.5) | q(e, F["ey"], e * 0.75, e * 0.5) | q(-e, F["ey"], e * 0.75, e * 0.5)
    S2 = smooth(B, tris([f for f in S.base[2] if max(f) < 13380]), 14, 0.6); B = np.where(near[:, None], S2, B)
    used = np.unique(T); m = -np.ones(13380, int); m[used] = np.arange(len(used)); T = m[T]; P = B[used]; wb = W0[used]
    # 手と顔は細かいまま、体は軽くする
    g = lambda pre: wb[:, [i for i, b in enumerate(BONES) if b.startswith(pre)]].sum(1) > 0.5
    hand = g(("hand", "thumb", "index", "middle", "ring", "pinky"))[T].all(1); hd = g(("head",))[T].all(1) & ~hand; tree = cKDTree(P)
    for sel, tgt in ((hand, 1500), (hd, 1100), (~hand & ~hd, 1300)):
        t = T[sel]; u = np.unique(t); q = -np.ones(len(P), int); q[u] = np.arange(len(u)); v2, t2 = simp(P[u], q[t], min(tgt, int(sel.sum())), True); k = tree.query(v2)[1]; parts.append((v2, t2, np.full(len(v2), SKIN), np.ones(len(v2)), wb[k]))
    PP, TT, RR, SS, WW = [], [], [], [], []; o = 0
    for v, t, r, s, w in parts: PP.append(v); TT.append(t + o); RR.append(r); SS.append(s); WW.append(w); o += len(v)
    P, T, R, SH, W = np.concatenate(PP), np.concatenate(TT), np.concatenate(RR), np.concatenate(SS), np.concatenate(WW)
    ord4 = np.argsort(-W, axis=1)[:, :4]; w4 = np.take_along_axis(W, ord4, 1); w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)
    gy = P[:, 1].min(); P = P - [0, gy, 0]; J = {b: J[b] - [0, gy, 0] for b in J}; tail = {b: tail[b] - [0, gy, 0] for b in tail}
    for k in ("y0", "ey", "my"): F[k] -= gy
    return dict(P=P, T=T, R=R, SH=SH, I=ord4, W=w4, J=J, tail=tail, H=P[R != ACC][:, 1].max(), F=F)

def pack(root, out):
    S = Src(root); W0 = weights(S, len(S.base[0])); head = {"bones": BONES, "parent": [BONES.index(PARENT[b]) if PARENT[b] else -1 for b in BONES], "people": [], "acts": []}; blob = bytearray(); ppl = {}
    def put(a):
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.tobytes()); return o
    for k, d in CAST.items():
        p = person(S, W0, d); ppl[k] = p; lo, hi = p["P"].min(0), p["P"].max(0); q = np.round((p["P"] - lo) / (hi - lo) * 65535).astype("<u2"); w8 = np.round(p["W"] * 255).astype("u1")
        # 隣どうしの差が小さくなる並びにして縮みやすくする
        head["people"].append(dict(id=k, name=d["name"], h=round(float(p["H"]), 4), nv=len(q), nt=len(p["T"]), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], joints=[[round(float(x), 4) for x in p["J"][b]] for b in BONES],
            face={**{k: round(float(p["F"][k]), 4) for k in ("e", "st", "y0", "ey", "my")}, "nx": p["F"]["nx"], "ny": p["F"]["ny"], "z": put(np.round(p["F"]["z"] * 1000).astype("<i2"))}, pos=put(q.T.copy()), tri=put(p["T"].astype("<u2")), reg=put(p["R"].astype("u1")), sh=put(np.clip(p["SH"] * 255, 0, 255).astype("u1")), si=put(p["I"].astype("u1").T.copy()), sw=put(w8.T.copy())))
        print(k, len(q), "点", len(p["T"]), "面 身長", round(float(p["H"]), 2))
    rig = Rig(ppl["man"]["J"], ppl["man"]["tail"]); libs = {1: Lib(root + "/ual1/Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb"), 2: Lib(root + "/ual2/Universal Animation Library 2 [Standard]/Unreal-Godot/UAL2_Standard.glb")}; ps = Poser(rig)
    def foot_low(R, hip):
        P = rig.fk(R, hip); y = []
        for s in SIDE:
            f, b = P[f"foot_{s}"], P[f"ball_{s}"]; heel = f + R[f"foot_{s}"] @ np.array([0, -rig.J[f"foot_{s}"][1], -0.45]); toe = b + R[f"ball_{s}"] @ np.array([0, -rig.J[f"ball_{s}"][1], 0.55]); y.append((heel, toe))
        return y
    def add(k, name, frames, dt, loop, beats=0, go=False):
        feet = [foot_low(*f) for f in frames]; low = min(min(a[1], b[1]) for f in feet for a, b in f); stride = 0.0
        if k not in ("air", "leapup", "swim"): frames = [(R, h - [0, low, 0]) for R, h in frames]
        if go:  # 着いている足が後ろへ流れる速さ＝1周で進む道のり
            for i in range(len(frames) - 1):
                z = [(min(a[1], b[1]), a[2] + b[2], j) for j, (a, b) in enumerate(feet[i])]; j = min(z)[2]; stride += max(0, sum(feet[i][j][m][2] - feet[i + 1][j][m][2] for m in (0, 1)) / 2)
        Q = np.array([[m2q(R[b]) for b in BONES] for R, _ in frames])
        for i in range(1, len(Q)):
            s = (Q[i] * Q[i - 1]).sum(1) < 0; Q[i][s] *= -1
        hip = np.array([h for _, h in frames]) - rig.J["pelvis"]; hip[:, [0, 2]] -= 0 if not go else hip[:, [0, 2]].mean(0)
        q8 = np.round(Q * 32767).astype("<i2"); hh = np.round(hip / rig.leg * 8192).astype("<i2")
        dq = np.diff(q8.reshape(len(q8), -1), axis=0, prepend=np.zeros((1, q8.shape[1] * 4), "<i2")).astype("<i2"); dh = np.diff(hh, axis=0, prepend=np.zeros((1, 3), "<i2")).astype("<i2")
        head["acts"].append(dict(id=k, name=name, n=len(frames), dur=round(dt * (len(frames) - 1), 4), loop=int(loop), **({"beats": beats} if beats else {}), **({"stride": round(stride / rig.leg, 4)} if go else {}), q=put(dq.T.copy()), h=put(dh.T.copy())))
    for k, (name, li, clip, loop) in LIB.items():
        fr, dt = retarget(libs[li], rig, clip, fps=15)
        if k in EASY:
            R0, h0 = ps.solve(**OWN["stand"][1](0)); low = ("pelvis",) + tuple(f"{b}_{sd}" for b in ("thigh", "calf", "foot", "ball") for sd in SIDE); fr = [({**R, **{b: R0[b] for b in low}}, h0 + [0, 0.35 * (h[1] - fr[0][1][1]) * (k not in ("pick",)), 0]) for R, h in fr]
        if k in SEATED:
            R0, h0 = ps.solve(**OWN["sitwindow"][1](0)); low = tuple(f"{b}_{sd}" for b in ("thigh", "calf", "foot", "ball") for sd in SIDE); fr = [({**R, **{b: R0[b] for b in low}}, h0) for R, h in fr]
        add(k, name, fr, dt, loop, go=k in ("walk", "stroll", "jog", "run", "carry", "push"), beats=2 if k == "dance" else 0)
    for k, (name, fn, L, beat, rate) in OWN.items():
        n = int(L * rate); fr = [ps.solve(**fn(i / n * (1 if (not beat) or k == "sing" else L))) for i in range(n + 1)]; add(k, name, fr, 1 / rate, 1, beats=L if beat else 0)
    J = json.dumps(head, ensure_ascii=False, separators=(",", ":")).encode()
    while len(J) % 4: J += b" "
    raw = b"HKPP" + struct.pack("<I", len(J)) + J + bytes(blob); z = zlib.compressobj(9, zlib.DEFLATED, -15); c = z.compress(raw) + z.flush(); open(out, "wb").write(c)
    print("動き", len(head["acts"]), "生", len(raw), "縮めた後", len(c)); return head, ppl
if __name__ == "__main__": pack(sys.argv[1], sys.argv[2])
