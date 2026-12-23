"""人物の体・服・髪を組み立てて、軽い1つの形にまとめる。
体と骨は MakeHuman / MPFB（CC0）、服・髪・靴は MakeHuman system assets（CC0）。"""
import gzip, json, os, glob
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import fast_simplification as fs

class Src:
    def __init__(s, root):
        s.root = root; s.d = root + "/anny/anny/data/mpfb2"; s.sys = root + "/sys"
        s.base = obj(s.d + "/3dobjs/base.obj")
        s.groups = json.load(open(s.d + "/mesh_metadata/basemesh_vertex_groups.json"))
        s.rig = json.load(open(s.d + "/rigs/standard/rig.game_engine.json"))
        s.rig = s.rig.get("bones", s.rig)
        s.wt = json.load(open(s.d + "/rigs/standard/weights.game_engine.json"))["weights"]

def obj(p):
    v, vt, f, ft = [], [], [], []
    for l in open(p, encoding="utf-8", errors="ignore"):
        s = l.split()
        if not s: continue
        if s[0] == "v": v.append([float(x) for x in s[1:4]])
        elif s[0] == "vt": vt.append([float(x) for x in s[1:3]])
        elif s[0] == "f":
            q = [x.split("/") for x in s[1:]]
            f.append([int(x[0]) - 1 for x in q]); ft.append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in q])
    return np.array(v), np.array(vt), f, ft

def tris(f): return np.array([[q[0], q[i], q[i + 1]] for q in f for i in range(1, len(q) - 1)], dtype=np.int64).reshape(-1, 3)

def target(S, name, w, V):
    p = f"{S.d}/targets/{name}.target.gz"
    if abs(w) < 1e-6: return
    if not os.path.exists(p): raise FileNotFoundError(p)
    for l in gzip.open(p, "rt", encoding="utf-8", errors="ignore"):
        if l.startswith("#") or not l.strip(): continue
        a = l.split(); V[int(a[0])] += w * np.array([float(x) for x in a[1:4]])

def shape(S, sex, ages, race="asian", muscle="averagemuscle", weight="averageweight", height=0.0, ideal=0.5, extra=()):
    """ages は {年代: 割合}。height は -1〜1"""
    V = S.base[0].copy()
    for a, w in ages.items():
        for r, rw in (race.items() if isinstance(race, dict) else [(race, 1)]): target(S, f"macrodetails/{r}-{sex}-{a}", w * rw, V)
        target(S, f"macrodetails/universal-{sex}-{a}-{muscle}-{weight}", w, V)
        if height: target(S, f"macrodetails/height/{sex}-{a}-{muscle}-{weight}-{'max' if height > 0 else 'min'}height", w * abs(height), V)
        if ideal and a not in ("baby", "child"): target(S, f"macrodetails/proportions/{sex}-{a}-{muscle}-{weight}-idealproportions", w * ideal, V)
    for n, w in extra: target(S, n, w, V)
    return V

def joints(S, V):
    grp = S.groups; out, tail = {}, {}
    def at(h):
        st = h.get("strategy")
        if st == "CUBE":
            r = grp[h["cube_name"]]; ids = np.concatenate([np.arange(a, b + 1) for a, b in r]); return V[ids].mean(0)
        if st == "VERTEX": return V[h["vertex_index"]]
        if st == "MEAN": return V[h["vertex_indices"]].mean(0)
        raise ValueError(st)
    for n, b in S.rig.items():
        out[n] = at(b["head"]); tail[n] = at(b["tail"])
    return out, tail, {n: b.get("parent") or None for n, b in S.rig.items()}

def mhclo(p):
    r = {"v": [], "del": set(), "obj": None}; mode = None
    for l in open(p, encoding="utf-8", errors="ignore"):
        s = l.split()
        if not s or s[0] == "#": continue
        if s[0] in ("x_scale", "y_scale", "z_scale"): r[s[0]] = (int(s[1]), int(s[2]), float(s[3]))
        elif s[0] == "obj_file": r["obj"] = s[1]
        elif s[0] == "verts": mode = "v"
        elif s[0] == "delete_verts": mode = "d"
        elif mode == "v" and (s[0].isdigit()):
            if len(s) >= 9: r["v"].append(([int(x) for x in s[:3]], [float(x) for x in s[3:6]], [float(x) for x in s[6:9]]))
            else: r["v"].append(([int(s[0])] * 3, [1, 0, 0], [0, 0, 0]))
        elif mode == "d":
            q = l.replace("-", " - ").split(); i = 0
            while i < len(q):
                if i + 2 < len(q) and q[i + 1] == "-": r["del"].update(range(int(q[i]), int(q[i + 2]) + 1)); i += 3
                else: r["del"].add(int(q[i])); i += 1
    return r

def wear(S, V, W, kind, name):
    d = f"{S.sys}/{kind}/{name}"; c = mhclo(glob.glob(d + "/*.mhclo")[0])
    v0, vt, f, ft = obj(d + "/" + c["obj"])
    sc = np.array([abs(V[c[k][0]][i] - V[c[k][1]][i]) / c[k][2] for i, k in enumerate(("x_scale", "y_scale", "z_scale"))])
    ids = np.array([x[0] for x in c["v"]]); w = np.array([x[1] for x in c["v"]]); off = np.array([x[2] for x in c["v"]])
    P = (V[ids] * w[:, :, None]).sum(1) + off * sc
    ww = np.clip(w, 0, None); ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9)
    WW = (W[ids] * ww[:, :, None]).sum(1)
    return P, f, ft, vt, WW, c["del"], d

def tex_shade(d, vt, f, ft, n, use="ao"):
    fn = glob.glob(d + f"/*{use}*.png")
    if not fn: return np.ones(n)
    im = np.asarray(Image.open(fn[0]).convert("L").resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
    im = gaussian_filter(im, 2.5); s, c = np.zeros(n), np.zeros(n)
    for q, t in zip(f, ft):
        for i, j in zip(q, t): u = vt[j]; s[i] += im[int((1 - u[1] % 1) * 1023), int((u[0] % 1) * 1023)]; c[i] += 1
    return s / np.maximum(c, 1)

def comps(T, n):
    a = np.concatenate([T[:, 0], T[:, 0]]); b = np.concatenate([T[:, 1], T[:, 2]])
    k, lab = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)), directed=False)
    return [np.where(lab == i)[0] for i in np.argsort([-int((lab == i).sum()) for i in range(k)])]

def solid_hair(P, T, faces=900, res=0.055, puff=0.085, sig=1.25, face=None):
    """髪の束の板をまとめて、ひとかたまりの滑らかな形にする"""
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    rng = np.random.default_rng(3); n = np.maximum(1, (ar / (res * res) * 1.6)).astype(int); pts = []
    for i in range(len(T)):
        r = rng.random((n[i], 2)); s = np.sqrt(r[:, 0]); pts.append(a[i] * (1 - s)[:, None] + b[i] * (s * (1 - r[:, 1]))[:, None] + c[i] * (s * r[:, 1])[:, None])
    pts = np.concatenate(pts); lo = pts.min(0) - 0.5; dim = np.ceil((pts.max(0) + 0.5 - lo) / res).astype(int) + 1
    G = np.zeros(dim); g = ((pts - lo) / res).astype(int); G[g[:, 0], g[:, 1], g[:, 2]] = 1
    from scipy.ndimage import binary_closing, binary_dilation, distance_transform_edt
    B = binary_dilation(G > 0, iterations=max(1, int(round(puff / res)))); B = binary_closing(B, iterations=3)
    if face:  # 顔にかかる髪を、額の線から下だけ取り除く。bang は前髪の高さ（目の間隔が単位）
        e, ey, my, zf, bang = face; X, Y, Zz = [lo[i] + np.arange(dim[i]) * res for i in range(3)]; X, Y, Zz = np.meshgrid(X, Y, Zz, indexing="ij")
        top = ey + e * (bang + 0.12 * np.cos(X / e * 5.2) - 0.16 * (X / e) ** 2 * 0.5); cy = (top + my - e * 1.6) / 2; hy = np.maximum(0.1, (top - (my - e * 1.6)) / 2)
        B &= ~((Zz > zf - e * 2.1) & ((np.abs(X) / (e * 1.92)) ** 4 + (np.abs(Y - cy) / hy) ** 4 < 1))
    F = gaussian_filter(B.astype(float), sig); v, t, _, _ = marching_cubes(F, 0.5); v = v * res + lo; t = t[:, ::-1]
    v, t = simp(v, t, faces); return v, t

def simp(v, t, faces, border=False):
    if len(t) <= faces: return v, t
    a, b = fs.simplify(v.astype(np.float32), t.astype(np.int32), target_count=faces, agg=4, preserve_border=border); return a.astype(float), b.astype(np.int64)

def smooth(v, t, k=2, lam=0.5):
    n = len(v); a = np.concatenate([t[:, 0], t[:, 1], t[:, 2], t[:, 1], t[:, 2], t[:, 0]]); b = np.concatenate([t[:, 1], t[:, 2], t[:, 0], t[:, 0], t[:, 1], t[:, 2]])
    A = coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)).tocsr(); A.data[:] = 1; d = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    for _ in range(k): v = v + lam * ((A @ v) / d[:, None] - v)
    return v
