"""動き。Quaternius の Universal Animation Library 1・2（CC0）を写し取り、足りないしぐさと踊りはここで作る。
どのコマも「骨ごとの、休めの姿からの回転（全体座標）」と腰の位置で持つ。体型が違っても同じ動きが使える。"""
import json, struct
import numpy as np

SIDE = ("l", "r")
BODY = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [f"{b}_{s}" for s in SIDE for b in ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball")]
FING = [f"{f}_{k}_{s}" for s in SIDE for f in ("thumb", "index", "middle", "ring", "pinky") for k in ("01", "02")]
BONES = BODY + FING
PARENT = {"pelvis": None, "spine_01": "pelvis", "spine_02": "spine_01", "spine_03": "spine_02", "neck_01": "spine_03", "head": "neck_01"}
for s in SIDE:
    PARENT.update({f"clavicle_{s}": "spine_03", f"upperarm_{s}": f"clavicle_{s}", f"lowerarm_{s}": f"upperarm_{s}", f"hand_{s}": f"lowerarm_{s}", f"thigh_{s}": "pelvis", f"calf_{s}": f"thigh_{s}", f"foot_{s}": f"calf_{s}", f"ball_{s}": f"foot_{s}"})
    for f in ("thumb", "index", "middle", "ring", "pinky"): PARENT[f"{f}_01_{s}"] = f"hand_{s}"; PARENT[f"{f}_02_{s}"] = f"{f}_01_{s}"

# ---------- 四元数と行列 ----------
def nrm(v): return np.asarray(v, float) / max(1e-9, np.linalg.norm(v))
def q2m(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def m2q(m):
    t = np.trace(m)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2; q = [0, 0, 0, 0]
        q[i] = s / 4; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    return nrm(q)
def axis(a, d):
    a = nrm(a); r = np.radians(d) / 2; return q2m([*(a * np.sin(r)), np.cos(r)])
def eul(yaw=0, pitch=0, roll=0):
    """yaw＝左を向く、pitch＝前へ倒す、roll＝左へ傾く（度）"""
    return axis([0, 1, 0], yaw) @ axis([1, 0, 0], pitch) @ axis([0, 0, 1], -roll)
def swing(a, b):
    a, b = nrm(a), nrm(b); c = np.dot(a, b); v = np.cross(a, b)
    if c < -0.9999: return axis(np.cross(a, [0.3, 1, 0.2]), 180)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def frame(d, p):
    d = nrm(d); p = nrm(np.asarray(p, float) - d * np.dot(p, d)); return np.stack([d, p, np.cross(d, p)], 1)

# ---------- 素材の動きを写す ----------
def glb(p):
    b = open(p, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; return json.loads(b[20:20 + n]), b[20 + n + 8:]
def acc(j, b, i):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0); n = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    t = {5126: "<f4", 5123: "<u2", 5121: "u1", 5122: "<i2", 5120: "i1"}[a["componentType"]]; x = np.frombuffer(b, t, a["count"] * n, o).astype(float)
    if a.get("normalized"): x = x / {"<u2": 65535, "u1": 255, "<i2": 32767, "i1": 127}[t]
    return x.reshape(-1, n) if n > 1 else x
def norm_name(n):
    if n.startswith("DEF-"):
        n = n[4:]; m = {"hips": "pelvis", "spine.001": "spine_01", "spine.002": "spine_02", "spine.003": "spine_03", "neck": "neck_01", "head": "head"}
        if n in m: return m[n]
        s = n[-1].lower(); c = n[:-2]; k = {"shoulder": "clavicle", "upper_arm": "upperarm", "forearm": "lowerarm", "hand": "hand", "thigh": "thigh", "shin": "calf", "foot": "foot", "toe": "ball"}
        if c in k: return f"{k[c]}_{s}"
        c = c.replace("f_", ""); f, i = c.split("."); return f"{f}_{i}_{s}"
    return "head" if n == "Head" else n
class Lib:
    def __init__(s, path):
        s.j, s.b = glb(path); j = s.j; sk = j["skins"][0]; s.nodes = j["nodes"]; s.par = {}
        for i, n in enumerate(s.nodes):
            for c in n.get("children", []): s.par[c] = i
        ibm = acc(j, s.b, sk["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1); s.bind = {n: np.linalg.inv(m) for n, m in zip(sk["joints"], ibm)}
        s.name = {norm_name(s.nodes[i]["name"]): i for i in sk["joints"]}; s.clips = {a["name"]: a for a in j["animations"]}
        s.rest = {k: s.bind[i][:3, 3] for k, i in s.name.items()}
        s.rot = {}
        for k, i in s.name.items(): m = s.bind[i][:3, :3]; s.rot[k] = m / np.linalg.norm(m, axis=0)
    def sample(s, clip, fps, t0=0, t1=None):
        a = s.clips[clip]; T = {}
        for c in a["channels"]:
            q = a["samplers"][c["sampler"]]; T[(c["target"]["node"], c["target"]["path"])] = (acc(s.j, s.b, q["input"]), acc(s.j, s.b, q["output"]))
        end = max(x[0][-1] for x in T.values()); t1 = end if t1 is None else min(t1, end); n = max(2, int(round((t1 - t0) * fps)) + 1); out = []
        for t in np.linspace(t0, t1, n):
            L = {}
            for i, nd in enumerate(s.nodes):
                tr = np.array(nd.get("translation", [0, 0, 0]), float); ro = np.array(nd.get("rotation", [0, 0, 0, 1]), float); sc = np.array(nd.get("scale", [1, 1, 1]), float)
                for path in ("translation", "rotation", "scale"):
                    if (i, path) in T:
                        x, y = T[(i, path)]; k = int(np.clip(np.searchsorted(x, t, "right") - 1, 0, len(x) - 1)); k2 = min(k + 1, len(x) - 1); u = 0 if k2 == k else float(np.clip((t - x[k]) / (x[k2] - x[k]), 0, 1)); A, B = y[k], y[k2]
                        if path == "rotation": B = B if np.dot(A, B) >= 0 else -B; ro = nrm(A + (B - A) * u)
                        elif path == "translation": tr = A + (B - A) * u
                        else: sc = A + (B - A) * u
                M = np.eye(4); M[:3, :3] = q2m(ro) * sc; M[:3, 3] = tr; L[i] = M
            G = {}
            def g(i):
                if i not in G: G[i] = (g(s.par[i]) @ L[i]) if i in s.par else L[i]
                return G[i]
            fr = {}
            for k, i in s.name.items():
                m = g(i); r = m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0); fr[k] = (r @ s.rot[k].T, m[:3, 3])
            out.append(fr)
        return out, (t1 - t0) / (n - 1)

class Rig:
    """写す先の体（関節の位置）"""
    def __init__(s, J, tail): s.J = J; s.tail = tail; s.leg = np.linalg.norm(J["thigh_l"] - J["calf_l"]) + np.linalg.norm(J["calf_l"] - J["foot_l"]); s.hip = J["pelvis"]
    def child(s, b):
        k = b.split("_")
        if b[:-2] in ("upperarm", "lowerarm", "thigh", "calf"): return {"upperarm": "lowerarm", "lowerarm": "hand", "thigh": "calf", "calf": "foot"}[k[0]] + b[-2:]
        if b.startswith("hand_"): return "middle_01" + b[-2:]
        if len(k) == 3 and k[1] in ("01", "02"): return f"{k[0]}_0{int(k[1]) + 1}_{k[2]}"
        return None
    def fk(s, R, hip):
        P = {"pelvis": np.asarray(hip, float)}
        for b in BONES[1:]: q = PARENT[b]; P[b] = P[q] + R[q] @ (s.J[b] - s.J[q])
        return P

def retarget(lib, rig, clip, fps=15, t0=0, t1=None, fix=None):
    fr, dt = lib.sample(clip, fps, t0, t1); Q = {}
    for b in BONES:
        c = rig.child(b)
        if c and c in lib.rest and b in lib.rest and (c in rig.J): Q[b] = swing(rig.J[c] - rig.J[b], lib.rest[c] - lib.rest[b])
        else: Q[b] = np.eye(3)
    sl = np.linalg.norm(lib.rest["thigh_l"] - lib.rest["calf_l"]) + np.linalg.norm(lib.rest["calf_l"] - lib.rest["foot_l"]); k = rig.leg / sl; out = []
    for f in fr:
        R = {b: (f[b][0] @ Q[b] if b in f else np.eye(3)) for b in BONES}; hip = rig.J["pelvis"] + (f["pelvis"][1] - lib.rest["pelvis"]) * k
        out.append((R, hip))
    return out, dt

# ---------- 自分で作る動き ----------
ARM0 = {"l": 1, "r": -1}
class Poser:
    """腰・背骨・頭は角度、手と足は行き先で決める。長さの単位は腕・脚の長さ"""
    def __init__(s, rig):
        s.g = rig; J = rig.J; s.arm = np.linalg.norm(J["lowerarm_l"] - J["upperarm_l"]) + np.linalg.norm(J["hand_l"] - J["lowerarm_l"]); s.leg = rig.leg
        s.floor = J["foot_l"][1]
    def ik(s, a, target, l1, l2, pole):
        d = target - a; L = np.linalg.norm(d); D = min(L, (l1 + l2) * 0.995); d = nrm(d); D = max(D, abs(l1 - l2) + 0.05); x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(0, l1 * l1 - x * x)); p = nrm(np.asarray(pole, float) - d * np.dot(pole, d))
        return a + d * x + p * h, a + d * D, p
    def solve(s, hips=(0, 0, 0), hrot=(0, 0, 0), spine=(0, 0, 0), head=(0, 0, 0), l=None, r=None, fl=None, fr=None, shrug=0, grip=0.25):
        """hips は脚の長さが単位。l,r＝手 {p:(外,上,前), e:肘の向き(外,上,前), w:手首(折る,回す), g:握り}。fl,fr＝足 {p:(外,上,前), yaw, pitch}"""
        J = s.g.J; R = {}; H = J["pelvis"] + np.array(hips) * s.leg; R["pelvis"] = eul(*hrot); sp = np.array(spine, float) / 3
        for b in ("spine_01", "spine_02", "spine_03"): R[b] = R[PARENT[b]] @ eul(*sp)
        hd = np.array(head, float) / 2; R["neck_01"] = R["spine_03"] @ eul(*hd); R["head"] = R["neck_01"] @ eul(*hd); chest = R["spine_03"]
        for sd in SIDE:
            m = ARM0[sd]; R[f"clavicle_{sd}"] = chest @ axis([0, 0, 1], m * (shrug if np.isscalar(shrug) else shrug[0 if sd == "l" else 1]))
        P = {"pelvis": H}
        for b in ("spine_01", "spine_02", "spine_03", "neck_01", "head", "clavicle_l", "clavicle_r", "upperarm_l", "upperarm_r", "thigh_l", "thigh_r"): q = PARENT[b]; P[b] = P[q] + R[q] @ (J[b] - J[q])
        for sd, a in (("l", l), ("r", r)):
            m = ARM0[sd]; a = {**{"p": (0.12, -0.93, 0.14), "e": (0.35, -0.1, -1), "w": (0, 0), "g": grip}, **(a or {})}; S = P[f"upperarm_{sd}"]; fx = np.array([m, 1, 1])
            hp = np.array(a["p"], float) * fx; w = a.get("world"); T = S + (hp if w else chest @ hp) * s.arm; pole = np.array(a["e"], float) * fx; pole = pole if w else chest @ pole
            l1 = np.linalg.norm(J[f"lowerarm_{sd}"] - J[f"upperarm_{sd}"]); l2 = np.linalg.norm(J[f"hand_{sd}"] - J[f"lowerarm_{sd}"]); E, W, pl = s.ik(S, T, l1, l2, pole)
            d1, d2 = J[f"lowerarm_{sd}"] - J[f"upperarm_{sd}"], J[f"hand_{sd}"] - J[f"lowerarm_{sd}"]; p0 = np.array([0.15 * m, -0.1, -1.0])
            R[f"upperarm_{sd}"] = frame(E - S, pl) @ frame(d1, p0).T; R[f"lowerarm_{sd}"] = frame(W - E, pl) @ frame(d2, p0).T
            fa = nrm(W - E); bend, tw = a["w"]; hinge = np.cross(fa, pl); R[f"hand_{sd}"] = axis(hinge, bend) @ axis(fa, tw * m) @ R[f"lowerarm_{sd}"]
            # 握り：指を手のひら側へ巻く
            hd_ = R[f"hand_{sd}"]; across = nrm(J[f"index_01_{sd}"] - J[f"pinky_01_{sd}"]); fd = nrm(J[f"middle_02_{sd}"] - J[f"middle_01_{sd}"]); palm = np.cross(fd, across) * m; ax = np.cross(fd, palm)
            for f in ("index", "middle", "ring", "pinky"):
                g = a["g"] if not isinstance(a["g"], dict) else a["g"].get(f, 0.2); R[f"{f}_01_{sd}"] = hd_ @ axis(ax, 78 * g); R[f"{f}_02_{sd}"] = hd_ @ axis(ax, 78 * g + 95 * g)
            g = a["g"] if not isinstance(a["g"], dict) else a["g"].get("thumb", 0.2); R[f"thumb_01_{sd}"] = hd_ @ axis(fd, -m * 26 * g) @ axis(ax, 14 * g); R[f"thumb_02_{sd}"] = R[f"thumb_01_{sd}"] @ axis(ax, 30 * g)
        for sd, a in (("l", fl), ("r", fr)):
            m = ARM0[sd]; a = {**{"p": (0.1, 0, 0), "yaw": 8, "pitch": 0, "knee": None}, **(a or {})}; T0 = P[f"thigh_{sd}"]; ft = np.array([a["p"][0] * m, 0, a["p"][2]]) * s.leg + np.array([0, s.floor + a["p"][1] * s.leg, J[f"foot_{sd}"][2]])
            F = eul(a["yaw"] * m, a["pitch"], 0); pole = F @ np.array([0.08 * m, 0, 1.0]) if a["knee"] is None else np.array(a["knee"], float) * np.array([m, 1, 1]) 
            if a["pitch"] > 0:  # つま先を軸に踵を上げる
                b0 = J[f"ball_{sd}"] - J[f"foot_{sd}"]; ft = ft + eul(a["yaw"] * m) @ b0 - F @ b0
            l1 = np.linalg.norm(J[f"calf_{sd}"] - J[f"thigh_{sd}"]); l2 = np.linalg.norm(J[f"foot_{sd}"] - J[f"calf_{sd}"]); K, A, pl = s.ik(T0, ft, l1, l2, pole); d1, d2 = J[f"calf_{sd}"] - J[f"thigh_{sd}"], J[f"foot_{sd}"] - J[f"calf_{sd}"]
            R[f"thigh_{sd}"] = frame(K - T0, pl) @ frame(d1, [0, 0, 1]).T; R[f"calf_{sd}"] = frame(A - K, pl) @ frame(d2, [0, 0, 1]).T; R[f"foot_{sd}"] = F; R[f"ball_{sd}"] = eul(a["yaw"] * m, min(0, a["pitch"]), 0)
        return R, H
