"""自作のしぐさと踊り。u は拍（踊り）か 0〜1（しぐさ）。返すのは Poser.solve に渡す値"""
import numpy as np
S, C, PI = np.sin, np.cos, np.pi
def tri(x): return abs((x % 2) - 1)            # 0→1→0（2拍で1往復）
def sm(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def mix(a, b, k): return tuple(np.array(a, float) + (np.array(b, float) - np.array(a, float)) * k)
def bounce(u, d=0.05): return -d * (0.5 + 0.5 * C(u * 2 * PI))   # 拍の頭でいちばん低い
def side(u): return S((u + 0.5) * PI)          # 1拍ごとに左右
def hand(p, e=(0.4, -0.4, -1), w=(0, 0), g=0.3): return dict(p=p, e=e, w=w, g=g)
def key(u, ks):
    """[(時刻, 値)] を滑らかにつなぐ"""
    for i in range(len(ks) - 1):
        a, b = ks[i], ks[i + 1]
        if u <= b[0]: return tuple(np.array(a[1], float) + (np.array(b[1], float) - np.array(a[1], float)) * sm((u - a[0]) / max(1e-6, b[0] - a[0])))
    return tuple(ks[-1][1])

# ---------- 踊り（拍） ----------
def d_sway(u):
    k = side(u); y = bounce(u, 0.045); a = S(u * PI)
    return dict(hips=(0.075 * k, y - 0.03, 0), hrot=(8 * k, 4, -6 * k), spine=(-14 * k, 5, 13 * k), head=(6 * k, 6 * C(u * 2 * PI), -8 * k),
                l=hand((0.3, -0.42 + 0.06 * a, 0.42), (0.9, -0.7, -0.6), (10, 20), 0.55), r=hand((0.3, -0.42 - 0.06 * a, 0.42), (0.9, -0.7, -0.6), (10, 20), 0.55),
                fl=dict(p=(0.2, 0.0, 0), yaw=16, pitch=22 * max(0, -k)), fr=dict(p=(0.2, 0.0, 0), yaw=16, pitch=22 * max(0, k)))
def d_jump(u):
    h = max(0, S((u % 1) * PI)); c = 1 - h; k = side(u)
    return dict(hips=(0, 0.2 * h - 0.1 * c ** 3, 0), hrot=(0, 5 * c, 0), spine=(6 * k, 9 * c - 3, 4 * k), head=(0, -10 + 10 * c, 4 * k),
                l=hand((0.42 - 0.1 * h, 0.72 + 0.2 * h, 0.12), (1, 0.1, -0.3), (0, 0), 0.8), r=hand((0.42 - 0.1 * h, 0.72 + 0.2 * h, 0.12), (1, 0.1, -0.3), (0, 0), 0.8),
                fl=dict(p=(0.17, 0.17 * h, -0.05 * h), yaw=14, pitch=38 * h), fr=dict(p=(0.17, 0.17 * h, -0.08 * h), yaw=14, pitch=44 * h), shrug=10)
def d_disco(u):
    v = (u % 4) / 2; up = sm(min(1, (v % 1) * 4)) ; right = v < 1; k = up if right else 1 - up
    # 右手を斜め上へ、つぎに左の腰へ
    hi, lo = (0.62, 0.74, 0.18), (-0.42, -0.52, 0.34); p = mix(lo, hi, k); y = bounce(u, 0.05)
    return dict(hips=(0.09 * (1 - 2 * k), y - 0.05, 0), hrot=(-12 + 24 * (1 - k), 4, 8 * (2 * k - 1)), spine=(-10 + 26 * (1 - k), 2, -14 * k + 8), head=(-26 * k + 14, -16 * k + 8, 0),
                r=hand(p, (0.7, -0.5, -0.8), (0, 0), dict(index=0.0, middle=0.85, ring=0.9, pinky=0.9, thumb=0.6)), l=hand((0.24, -0.5, 0.0), (1, 0.1, -0.7), (30, 0), 0.6),
                fl=dict(p=(0.25, 0, 0.0), yaw=22, pitch=24 * k), fr=dict(p=(0.27, 0, 0.02), yaw=26, pitch=16 * (1 - k)))
def d_step(u):
    # 右へ2歩、左へ2歩。2拍目と4拍目で手を打つ
    v = u % 4; y = bounce(u, 0.04); x = [0, 0.2, 0.4, 0.2, 0][int(v)] + ([0.2, 0.2, -0.2, -0.2][int(v)]) * sm((v % 1) * 1.4); x -= 0.2
    f = v % 1; i = int(v); lift = 0.09 * S(min(1, f * 1.4) * PI)
    L = {0: (-0.1, 0.3), 1: (0.3, 0.3), 2: (0.3, -0.1), 3: (-0.1, -0.1)}; q = sm(f * 1.4)
    fr_x = [-0.3 + 0.4 * 0, 0.1][0]
    rx = {0: (0.1, -0.3), 1: (-0.3, -0.3 + 0.0), 2: (-0.3, -0.3), 3: (-0.3, 0.1)}
    # 足の行き先：0拍目 右足が外へ、1拍目 左足が寄る、2拍目 左足が外へ、3拍目 右足が寄る
    seq_r = [(-0.12, 0.28 * -1), (-0.28, -0.28), (-0.28, -0.28), (-0.28, -0.12)]; seq_l = [(0.12, 0.12), (0.12, -0.08), (-0.08, 0.12), (0.12, 0.12)]
    r = seq_r[i]; l = seq_l[i]; RX = r[0] + (r[1] - r[0]) * q; LX = l[0] + (l[1] - l[0]) * q; hx = (RX + LX) / 2; cl = S(min(1, abs(((u + 0) % 2) - 1) * 1.0) * PI / 2); near = 1 - sm(abs(((u % 2) - 1)) * 2.2)
    o = 0.3 * (1 - near) - 0.25 * near
    return dict(hips=(hx, y - 0.03, 0), hrot=(0, 4, 5 * S(u * PI)), spine=(8 * S(u * PI), 6, -6 * S(u * PI)), head=(0, 5, 6 * S(u * PI)),
                l=hand((o - 0.05, -0.2 + 0.1 * near, 0.6), (0.6, -1, -0.4), (0, -20 * near), 0.08), r=hand((o - 0.05, -0.2 + 0.1 * near, 0.6), (0.6, -1, -0.4), (0, -20 * near), 0.08),
                fl=dict(p=(LX, lift if i in (1, 2) else 0, 0), yaw=12, pitch=20 if i in (1, 2) and f < 0.6 else 0), fr=dict(p=(-RX, lift if i in (0, 3) else 0, 0), yaw=12, pitch=20 if i in (0, 3) and f < 0.6 else 0))
def d_wave(u):
    k = S(u * PI / 2 * 2 / 2); y = bounce(u, 0.03)
    return dict(hips=(0.05 * k, y - 0.01, 0), hrot=(0, 0, 3 * k), spine=(0, -4, 12 * k), head=(0, -12, 5 * k),
                l=hand((0.12 + 0.36 * k, 0.9 - 0.08 * abs(k), 0.06), (1, 0, -0.4), (0, 0), 0.1), r=hand((0.12 - 0.36 * k, 0.9 - 0.08 * abs(k), 0.06), (1, 0, -0.4), (0, 0), 0.1),
                fl=dict(p=(0.15, 0, 0), yaw=10, pitch=10 * max(0, -k)), fr=dict(p=(0.15, 0, 0), yaw=10, pitch=10 * max(0, k)), shrug=12)
def d_twist(u):
    k = S(u * PI); y = -0.09 + 0.02 * C(u * 2 * PI)
    return dict(hips=(0.03 * k, y, 0), hrot=(30 * k, 8, 0), spine=(-52 * k, 6, 5 * k), head=(22 * k, 0, -5 * k),
                l=hand((0.34, -0.3, 0.42 + 0.22 * k), (0.9, -0.5, -0.6), (0, 0), 0.8), r=hand((0.34, -0.3, 0.42 - 0.22 * k), (0.9, -0.5, -0.6), (0, 0), 0.8),
                fl=dict(p=(0.18, 0, 0.02), yaw=12 + 26 * k, pitch=14), fr=dict(p=(0.18, 0, -0.02), yaw=12 - 26 * k, pitch=14))
def d_pump(u):
    h = 0.5 + 0.5 * C(u * 2 * PI); y = bounce(u, 0.04); k = S(u * PI / 2)
    return dict(hips=(0.03 * k, y, 0), hrot=(10, 2, 0), spine=(6, -3 + 5 * (1 - h), -4 + 3 * k), head=(-4, -12 + 8 * (1 - h), 0),
                r=hand((0.12, 0.62 + 0.33 * h, 0.16), (1, -0.2, 0.1), (0, 0), 1.0), l=hand((0.24, -0.72, 0.24), (0.6, -0.3, -1), (0, 0), 0.6),
                fl=dict(p=(0.16, 0, 0.1), yaw=8, pitch=0), fr=dict(p=(0.16, 0, -0.1), yaw=18, pitch=14 * (1 - h)), shrug=(0, 14 * h))
def d_arms(u):
    # 1拍ずつ：開く→上→胸→前へ。止めを効かせる
    P = [(0.95, 0.06, 0.1), (0.3, 0.92, 0.05), (0.1, -0.14, 0.42), (0.2, 0.04, 0.95)]; E = [(0.2, -0.4, -1), (1, 0.1, -0.3), (1, -0.2, -0.2), (0.7, -0.6, -0.3)]
    i = int(u % 4); q = sm(((u % 1)) * 3.2); p = mix(P[i - 1], P[i], q); e = mix(E[i - 1], E[i], q); y = -0.05 - 0.05 * (1 - q); k = side(u)
    return dict(hips=(0.06 * k, y, 0), hrot=(8 * k, 3, 4 * k), spine=(-8 * k, 0, -5 * k), head=(5 * k, -4 if i == 1 else 2, 0), l=hand(p, e, (0, 0), 0.05 if i in (0, 3) else 0.9), r=hand(p, e, (0, 0), 0.05 if i in (0, 3) else 0.9),
                fl=dict(p=(0.24, 0, 0), yaw=16, pitch=16 * max(0, -k)), fr=dict(p=(0.24, 0, 0), yaw=16, pitch=16 * max(0, k)), shrug=10 if i == 1 else 0)

# ---------- しぐさ（u は 0〜1 で1周。くり返せるように端をそろえる） ----------
def br(u, n=1): return S(u * 2 * PI * n)
def g_stand(u):
    # 片足に体重をのせ、肩の力を抜く。呼吸と、ごく小さな重心の揺れ
    b = br(u, 2); w = br(u)
    return dict(hips=(0.035 + 0.006 * w, 0.004 * b - 0.004, 0), hrot=(4, 0, 4), spine=(-3, 1 + 1.2 * b, -6 - 0.6 * w), head=(-4 + 2 * w, 3 - 0.6 * b, 3), shrug=(-3 + 1.2 * b, -4 + 1.2 * b),
                l=hand((0.115, -0.955, 0.07 + 0.01 * w), (0.55, 0, -1), (6, 18), dict(index=0.16, middle=0.26, ring=0.32, pinky=0.36, thumb=0.2)), r=hand((0.13, -0.95, 0.11 - 0.01 * w), (0.6, 0, -1), (6, 18), dict(index=0.14, middle=0.24, ring=0.3, pinky=0.34, thumb=0.2)),
                fl=dict(p=(0.075, 0, -0.02), yaw=9), fr=dict(p=(0.135, 0, 0.1), yaw=22))
def g_text(u):
    b = br(u); t = 0.012 * S(u * 2 * PI * 9)
    return dict(hips=(0.03, 0.003 * b, 0), hrot=(4, 0, 2), spine=(-2, 10 + 1.2 * b, -4), head=(2, 34 + 1.5 * b, 0), r=hand((-0.23, -0.31 + 0.008 * b, 0.55), (0.9, -1, -0.2), (0, -60), dict(index=0.5, middle=0.6, ring=0.65, pinky=0.7, thumb=0.35)), l=hand((-0.2 + t, -0.33 + 0.008 * b, 0.55), (0.9, -1, -0.2), (0, -62), dict(index=0.5, middle=0.6, ring=0.65, pinky=0.7, thumb=0.4)),
                fl=dict(p=(0.12, 0, 0.03), yaw=14), fr=dict(p=(0.11, 0, -0.02), yaw=10))
def g_hail(u):
    w = S(u * 2 * PI * 3); b = br(u)
    return dict(hips=(0.02, 0.004 * b, 0), hrot=(0, 0, 3), spine=(4, -2, -5), head=(-3, -4, 5), r=hand((0.38 + 0.13 * w, 0.62, 0.22), (1, -0.6, -0.1), (0, 10), 0.03), l=hand((0.13, -0.93, 0.1)), fl=dict(p=(0.13, 0, 0), yaw=10), fr=dict(p=(0.11, 0, 0), yaw=10), shrug=(0, 8))
def g_cheer(u):
    h = max(0, S(((u * 3) % 1) * PI)); c = 1 - h
    return dict(hips=(0, 0.12 * h - 0.06 * c ** 3, 0), hrot=(0, 0, 0), spine=(0, -8 + 8 * c, 0), head=(0, -16 + 8 * c, 0), l=hand((0.36, 0.84 + 0.06 * h, 0.05), (1, 0, -0.4), (0, 0), 1), r=hand((0.36, 0.84 + 0.06 * h, 0.05), (1, 0, -0.4), (0, 0), 1), fl=dict(p=(0.16, 0.1 * h, 0), yaw=14, pitch=34 * h), fr=dict(p=(0.16, 0.1 * h, -0.03 * h), yaw=14, pitch=36 * h), shrug=12)
def g_clap(u):
    n = abs(S(u * PI * 4)) ; o = 0.02 + 0.2 * n
    return dict(hips=(0, 0.004 * br(u), 0), spine=(0, 4, 0), head=(0, 4 * br(u, 2), 0), l=hand((o - 0.31, -0.14, 0.62), (0.45, -1, -0.3), (0, -20), 0.04), r=hand((o - 0.31, -0.14, 0.62), (0.45, -1, -0.3), (0, -20), 0.04), fl=dict(p=(0.12, 0, 0), yaw=10), fr=dict(p=(0.12, 0, 0), yaw=10))
def g_present(u):
    b = br(u)
    return dict(hips=(0.03, 0.004 * b, 0), hrot=(6, 0, 2), spine=(10, -1, -3), head=(18, 2, 0), l=hand((0.72, -0.08 + 0.015 * b, 0.42), (0.3, -1, -0.5), (0, -95), 0.04), r=hand((0.05, -0.55, 0.42), (0.9, -0.5, -0.5), (0, 0), 0.3), fl=dict(p=(0.13, 0, 0.02), yaw=14), fr=dict(p=(0.11, 0, -0.02), yaw=8))
def g_bow(u):
    k = key(u, [(0, (0,)), (0.12, (0,)), (0.36, (1,)), (0.62, (1,)), (0.9, (0,)), (1, (0,))])[0]
    return dict(hips=(0, -0.01 * k, -0.12 * k), hrot=(0, 34 * k, 0), spine=(0, 14 * k, 0), head=(0, 10 * k, 0), l=hand((0.02 - 0.02 * k, -0.93, 0.12 + 0.08 * k), (0.4, 0, -1), (0, 0), 0.1), r=hand((0.02 - 0.02 * k, -0.93, 0.12 + 0.08 * k), (0.4, 0, -1), (0, 0), 0.1), fl=dict(p=(0.075, 0, 0), yaw=8), fr=dict(p=(0.075, 0, 0), yaw=8))
def g_lookup(u):
    b = br(u)
    return dict(hips=(0.02, 0.004 * b, 0), hrot=(0, -2, 1), spine=(0, -12 - b, -1), head=(4, -40 - 1.5 * b, 2), l=hand((0.14, -0.93, 0.02), g=0.25), r=hand((0.12, -0.93, 0.02), g=0.25), fl=dict(p=(0.12, 0, 0.02), yaw=12), fr=dict(p=(0.11, 0, -0.03), yaw=12))
def g_think(u):
    b = br(u)
    return dict(hips=(-0.04, 0.003 * b, 0), hrot=(-4, 0, -3), spine=(0, 5, 5), head=(6, 10 + 2 * b, -6), r=hand((-0.27, 0.0, 0.3), (0.5, -1, 0.1), (0, -30), dict(index=0.1, middle=0.8, ring=0.85, pinky=0.9, thumb=0.1)), l=hand((-0.12, -0.42, 0.34), (0.9, -0.5, -0.3), (0, 0), 0.5), fl=dict(p=(0.15, 0, 0.05), yaw=18), fr=dict(p=(0.1, 0, 0), yaw=6))
def g_sing(u):
    # 1拍を u=1/4 として4拍
    v = u * 4; k = S(v * PI / 2); y = bounce(v, 0.03)
    return dict(hips=(0.05 * k, y - 0.01, 0), hrot=(6 * k, 0, 3 * k), spine=(4, -5 + 3 * k, -6 * k), head=(-4, -14 + 6 * k, 6 * k), r=hand((-0.27, 0.03, 0.34), (1, -0.6, 0.1), (0, 0), 0.85), l=hand((0.55 + 0.1 * k, 0.05 + 0.22 * k, 0.45), (0.6, -1, -0.4), (0, -60), 0.1), fl=dict(p=(0.17, 0, 0.06), yaw=18, pitch=12 * max(0, -k)), fr=dict(p=(0.15, 0, -0.04), yaw=14, pitch=12 * max(0, k)))
def g_stretch(u):
    k = key(u, [(0, (0,)), (0.3, (1,)), (0.68, (1,)), (1, (0,))])[0]; p = mix((0.14, -0.92, 0.08), (0.08, 0.96, -0.06), k); e = mix((0.4, -0.2, -1), (1, 0.1, -0.3), k)
    # 体の横を通って上がる
    m = S(k * PI); p = (p[0] + 0.62 * m, p[1], p[2] + 0.1 * m)
    return dict(hips=(0, 0.02 * k, 0.02 * k), hrot=(0, -4 * k, 0), spine=(0, -16 * k, 4 * S(u * 2 * PI) * k), head=(0, -20 * k, 0), l=hand(p, e, (0, 0), 0.35 * k + 0.2), r=hand(p, e, (0, 0), 0.35 * k + 0.2), fl=dict(p=(0.13, 0, 0), yaw=10, pitch=16 * k), fr=dict(p=(0.13, 0, 0), yaw=10, pitch=16 * k), shrug=16 * k)
def g_umbrella(u):
    b = br(u)
    return dict(hips=(0.03, 0.003 * b, 0), hrot=(0, 0, 2), spine=(0, 1, -3), head=(8, 4 + b, 0), r=hand((0.02, -0.22 + 0.006 * b, 0.36), (0.6, -1, -0.4), (0, 0), 0.95), l=hand((0.1, -0.9, 0.16)), fl=dict(p=(0.12, 0, 0.02), yaw=12), fr=dict(p=(0.1, 0, -0.02), yaw=8))
SEAT = -0.47
def seat(**k): return {**dict(hips=(0, SEAT, 0), fl=dict(p=(0.085, 0, 0.47), yaw=2, knee=(-0.05, 0, 1)), fr=dict(p=(0.085, 0, 0.43), yaw=2, knee=(-0.05, 0, 1))), **k}
def g_sitphone(u):
    b = br(u); return seat(hrot=(0, 2, 0), spine=(0, 18 + b, 0), head=(0, 32 + b, 0), r=hand((-0.22, -0.42, 0.5), (0.8, -0.8, -0.3), (0, -60), dict(index=0.5, middle=0.6, ring=0.65, pinky=0.7, thumb=0.35)), l=hand((-0.2 + 0.01 * S(u * 2 * PI * 7), -0.44, 0.5), (0.8, -0.8, -0.3), (0, -60), dict(index=0.5, middle=0.6, ring=0.65, pinky=0.7, thumb=0.4)))
def g_sitdown(u):
    b = br(u); return seat(hrot=(0, 14, 0), spine=(0, 40 + 1.5 * b, 0), head=(0, 34, 0), l=hand((-0.26, -0.62, 0.5), (1, -0.4, -0.2), (0, 0), 0.55), r=hand((-0.26, -0.64, 0.52), (1, -0.4, -0.2), (0, 0), 0.4))
def g_sitsleep(u):
    b = br(u); return seat(hrot=(0, -6, 0), spine=(0, 4 + 2 * b, 8), head=(6, 30 + 3 * b, 26), l=hand((-0.1, -0.7, 0.36), (0.3, -1, -0.8), (0, 0), 0.35), r=hand((-0.1, -0.7, 0.36), (0.3, -1, -0.8), (0, 0), 0.35))
def g_sitwindow(u):
    b = br(u); return seat(hrot=(6, -4, 0), spine=(12, 3 + b, 3), head=(46, -2 + b, 4), l=hand((-0.1, -0.7, 0.4), (0.3, -1, -0.8), (0, 0), 0.35), r=hand((-0.12, -0.7, 0.4), (0.3, -1, -0.8), (0, 0), 0.35))
def g_type(u):
    a, c = S(u * 2 * PI * 5), S(u * 2 * PI * 7 + 1); b = br(u); return seat(hrot=(0, 4, 0), spine=(0, 10 + b, 0), head=(3 * br(u), 8, 0), l=hand((0.0, -0.45 + 0.015 * a, 0.6), (0.8, -0.8, -0.4), (0, 0), 0.32 + 0.08 * a), r=hand((0.0, -0.45 + 0.015 * c, 0.6), (0.8, -0.8, -0.4), (0, 0), 0.32 + 0.08 * c))

# id: (名前, 関数, 拍の長さ or 秒, 拍で動くか, 1拍/1秒のコマ数)
OWN = {
    "sway": ("ゆれて踊る", d_sway, 2, True, 8), "jumpdance": ("跳ねて踊る", d_jump, 2, True, 10), "disco": ("指さしダンス", d_disco, 4, True, 8), "stepclap": ("左右に踏んで手拍子", d_step, 4, True, 8),
    "wave": ("両手を左右に振る", d_wave, 4, True, 6), "twist": ("腰をひねる踊り", d_twist, 2, True, 8), "pump": ("こぶしを突き上げる", d_pump, 4, True, 8), "arms": ("腕を決める踊り", d_arms, 4, True, 10),
    "stand": ("立つ", g_stand, 6, False, 5), "text": ("スマホを見る", g_text, 4, False, 10), "hail": ("手を振る", g_hail, 2.4, False, 15), "cheer": ("ばんざいで喜ぶ", g_cheer, 1.8, False, 15), "clap": ("拍手", g_clap, 1.6, False, 20), "present": ("手で示す", g_present, 3, False, 8), "bow": ("おじぎ", g_bow, 2.6, False, 12), "lookup": ("見上げる", g_lookup, 4, False, 6), "think": ("考える", g_think, 4, False, 6),
    "sing": ("歌う（マイク）", g_sing, 4, True, 6), "stretch": ("伸びをする", g_stretch, 4, False, 10), "umbrella": ("傘をさして立つ", g_umbrella, 4, False, 6), "sitphone": ("座ってスマホ", g_sitphone, 4, False, 8), "sitdown": ("座ってうなだれる", g_sitdown, 4, False, 6), "sitsleep": ("座って眠る", g_sitsleep, 5, False, 5), "sitwindow": ("座って窓を見る", g_sitwindow, 5, False, 5), "type": ("座って打ち込む", g_type, 2, False, 20)
}
# 素材から写す動き。id: (名前, 1か2, 元の名前, くり返すか, 歩くか, 切り出し)
LIB = {
    "talk": ("立って話す", 1, "Idle_Talking_Loop", 1), "walk": ("歩く", 1, "Walk_Loop", 1), "stroll": ("ゆったり歩く", 1, "Walk_Formal_Loop", 1), "jog": ("小走り", 1, "Jog_Fwd_Loop", 1), "run": ("全力で走る", 1, "Sprint_Loop", 1), "dance": ("踊る", 1, "Dance_Loop", 1), "sit": ("座る", 1, "Sitting_Idle_Loop", 1), "sittalk": ("座って話す", 1, "Sitting_Talking_Loop", 1), "sitget": ("腰かける", 1, "Sitting_Enter", 0), "standup": ("立ち上がる", 1, "Sitting_Exit", 0), "drive": ("運転する", 1, "Driving_Loop", 1), "kneelfix": ("しゃがんで直す", 1, "Fixing_Kneeling", 1), "pick": ("机の物を取る", 1, "PickUp_Table", 0), "push": ("押す", 1, "Push_Loop", 1), "crouch": ("しゃがむ", 1, "Crouch_Idle_Loop", 1), "swim": ("泳ぐ", 1, "Swim_Fwd_Loop", 1), "leapup": ("跳び上がる", 1, "Jump_Start", 0), "air": ("宙にいる", 1, "Jump_Loop", 1), "land": ("着地する", 1, "Jump_Land", 0), "roll": ("前転", 1, "Roll", 0), "touch": ("手をのばして触る", 1, "Interact", 0), "punch": ("突く", 1, "Punch_Cross", 0),
    "arms": None, "folded": ("腕組み", 2, "Idle_FoldArms_Loop", 1), "rail": ("手すりにもたれる", 2, "Idle_Rail_Loop", 1), "phone": ("電話する", 2, "Idle_TalkingPhone_Loop", 1), "drink": ("飲む", 2, "Consume", 0), "carry": ("抱えて歩く", 2, "Walk_Carry_Loop", 1), "nod": ("うなずく", 2, "Yes", 0), "shake": ("首を振る", 2, "Idle_No_Loop", 1), "getup": ("寝た姿から起きる", 2, "LayToIdle", 0), "throw": ("投げる", 2, "OverhandThrow", 0), "lantern": ("灯りをかざす", 2, "Idle_Lantern_Loop", 1), "water": ("水やり", 2, "Farm_Watering", 1), "harvest": ("収穫する", 2, "Farm_Harvest", 1), "slide": ("滑り込む", 2, "Slide_Loop", 1)
}
LIB.pop("arms")
# 足を大きく開いた構えになっている動きは、腰から下を「立つ」に替える
# 座る動きの下半身も、ひざをそろえた座り方にする
SEATED = ("sit", "sittalk")
EASY = ("talk", "phone", "folded", "drink", "nod", "shake", "lantern", "pick", "touch", "water")
