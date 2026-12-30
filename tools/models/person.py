# 3인칭 캐릭터(성인 여성) 모델 만들기 → models/person.bin
#   pip install bpy scikit-image && python person.py ../../models/person.bin
# 모양은 모두 여기 있는 수식(거리 함수)으로 직접 만들어요. 외부 모델·상용 게임 자료는 쓰지 않아요.
# 키 161cm·어깨너비(몸 바깥) 약 40cm·엉덩이 너비 약 33cm: 한국 성인 여성 평균 체격(약 55kg)을 기준으로 했어요.
# 좌표: 위 = +y, 앞 = -z, 단위 m. 팔은 25도 벌린 자세로 만들고, 화면(viewer.js)에서 뼈대를 움직여요.
# person.bin: 'MSP1' + 머리글 길이(4) + 머리글 JSON(뼈대·부품) + 위치 i16, 법선 i8, 색 u8, 뼈 번호 u8x4, 뼈 무게 u8x4, 면 u16
import sys, json, math, numpy as np, bpy
from skimage.measure import marching_cubes
from scipy.interpolate import PchipInterpolator
A = np.array; V = lambda *a: A(a, float)
def lin(c): r = A([(c >> 16 & 255), (c >> 8 & 255), (c & 255)]) / 255; return np.where(r <= .04045, r / 12.92, ((r + .055) / 1.055) ** 2.4)
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def cap(p, a, b, ra, rb=None):
    a, b = A(a, float), A(b, float); rb = ra if rb is None else rb; d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
def chain(p, pts, rs, k=.012):
    d = cap(p, pts[0], pts[1], rs[0], rs[1])
    for i in range(1, len(pts) - 1): d = smin(d, cap(p, pts[i], pts[i + 1], rs[i], rs[i + 1]), k)
    return d
def spl(pts, rs, n=16):
    t = np.arange(len(pts)); u = np.linspace(0, len(pts) - 1, n); return PchipInterpolator(t, A(pts, float))(u), PchipInterpolator(t, A(rs, float))(u)
def strand(p, pts, rs, n=16): P, r = spl(pts, rs, n); return np.minimum.reduce([cap(p, P[i], P[i + 1], r[i], r[i + 1]) for i in range(n - 1)])   # 매끈하게 휘는 머리 가닥
def limb(p, a, b, prof, e0=None):   # a→b 곧은 팔다리. prof: (0~1 자리, 반지름)
    a, b = A(a, float), A(b, float); d = b - a; L = np.linalg.norm(d); d = d / L; t = A(prof); u = (p - a) @ d; c = np.clip(u / L, 0, 1); r = PchipInterpolator(t[:, 0], t[:, 1])(c); return np.linalg.norm(p - a - (c * L)[:, None] * d, axis=1) - r
def ell(p, c, r): q = p - A(c); r = A(r); k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / r ** 2, axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def rbox(p, c, h, r): q = np.abs(p - A(c)) - A(h) + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def body(p, tab, e=2.3):   # 높이마다 (반너비, 반깊이, 앞뒤 자리)를 정한 몸통
    t = A(tab); y = np.clip(p[:, 1], t[0, 0], t[-1, 0]); hw, hd, z0 = [PchipInterpolator(t[:, 0], t[:, k])(y) for k in (1, 2, 3)]
    q = (np.abs(p[:, 0] / hw) ** e + np.abs((p[:, 2] - z0) / hd) ** e) ** (1 / e); d = (q - 1) * np.minimum(hw, hd) * .95
    return np.maximum(d, np.maximum(t[0, 0] - p[:, 1], p[:, 1] - t[-1, 0]))
mir = lambda p: np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
# ---- 뼈대 ----
ang = math.radians(25); AD = V(math.sin(ang), -math.cos(ang), 0); SH = V(.139, 1.288, .012); EL = SH + AD * .262; WR = EL + AD * .228
HIP = V(.086, .845, .004); KN = V(.082, .455, -.002); AN = V(.080, .078, .012); m1 = V(-1, 1, 1)
BONES = [['hips', -1, V(0, .93, 0)], ['chest', 0, V(0, 1.06, .01)], ['head', 1, V(0, 1.375, .015)], ['pony', 2, V(0, 1.552, .098)],
  ['armR', 1, SH], ['foreR', 4, EL], ['armL', 1, SH * m1], ['foreL', 6, EL * m1], ['legR', 0, HIP], ['calfR', 8, KN], ['footR', 9, AN], ['legL', 0, HIP * m1], ['calfL', 11, KN * m1], ['footL', 12, AN * m1]]
# ---- 얼굴·손 ----
EYE = V(.0300, 1.4895, -.0655); ER = .0172
def head0(p):
    q = mir(p); d = smin(ell(p, (0, 1.512, .010), (.0745, .086, .093)), ell(p, (0, 1.462, -.020), (.0535, .064, .064)), .035)
    d = smin(d, ell(p, (0, 1.4095, -.058), (.017, .014, .016)), .034); d = smin(d, ell(q, (.031, 1.459, -.053), (.022, .019, .021)), .025)
    d = smax(d, -ell(q, (.031, 1.4925, -.101), (.023, .013, .0145)), .018)
    d = smin(d, chain(p, [(0, 1.492, -.0845), (0, 1.472, -.0935), (0, 1.4635, -.0985)], [.0045, .0056, .0070], .008), .012); d = smin(d, ell(q, (.0075, 1.4620, -.0890), (.0054, .0048, .0070)), .006)
    d = smin(d, ell(p, (0, 1.4300, -.0770), (.021, .012, .0110)), .018)
    return d
def head(p):
    q = mir(p); d = head0(p); d = smin(d, ell(q, EYE, (ER + .0022,) * 3), .006)
    lid = np.sqrt(((q[:, 0] - .0300) / .0158) ** 2 + ((q[:, 1] - 1.4885 - (q[:, 0] - .0300) * .10) / np.where(q[:, 1] > 1.4885, .0088, .0070)) ** 2) - 1   # 살짝 올라간 눈꼬리
    d = smax(d, -np.maximum(lid * .0085, p[:, 2] + .062), .002)
    e = smax(ell(q, (.0745, 1.480, .012), (.0085, .027, .0165)), -ell(q, (.0850, 1.483, .006), (.0050, .015, .008)), .004); d = smin(d, e, .006)
    neck = smin(cap(p, (0, 1.27, .022), (0, 1.43, .014), .0445, .0405), ell(p, (0, 1.295, .015), (.10, .035, .055)), .04); return smin(d, neck, .022)
FD = AD; FS = V(0, 0, 1)   # 손가락 방향, 손등 너비 방향(앞뒤)
def hand(p):
    q = mir(p) - WR; n = np.cross(AD, V(0, 0, 1)); u = np.stack([q @ AD, q[:, 2], q @ n], 1)   # u: 길이, 앞뒤(-앞), 두께(+바깥쪽이 -)
    d = ell(u, (.045, 0, 0), (.049, .036, .0145)); d = smin(d, cap(u, (-.03, 0, 0), (.02, 0, 0), .022, .024), .02)
    for z, L, r in ((-.0255, .066, .0076), (-.0085, .073, .008), (.0085, .068, .0077), (.0245, .054, .0068)):
        a, b, c = V(.075, z * .95, 0), V(.075 + L * .5, z * 1.05, .003), V(.075 + L * .95, z * 1.05, .013); d = smin(d, chain(u, [a, b, c], [r * 1.12, r, r * .8], .004), .005)
    return smin(d, chain(u, [(.018, -.024, .004), (.050, -.046, .010), (.082, -.052, .014)], [.0125, .0095, .0075], .006), .014)
# ---- 옷 ----
def torso(p):
    d = body(p, [(.812, .172, .126, .012), (.83, .176, .130, .012), (.88, .172, .128, .012), (.95, .152, .112, .006), (1.03, .133, .097, .002), (1.12, .138, .100, .004), (1.20, .145, .101, .008), (1.26, .137, .092, .013), (1.305, .112, .078, .016), (1.335, .074, .064, .018), (1.350, .062, .060, .018)], 2.2)
    d = smin(d, ell(mir(p), (.063, 1.180, -.060), (.055, .055, .050)), .05); q = mir(p); d = smin(d, cap(q, (.05, 1.312, .014), SH, .045, .046), .035); return d
def sleeve(p):
    q = mir(p); d = limb(q, SH, WR - AD * .012, [(0, .0485), (.25, .0470), (.53, .0425), (.75, .0405), (.92, .0385), (1, .034)]); t = (q - EL) @ AD
    d = d - .0014 * np.sin(t * 120 + q[:, 2] * 40) * np.exp(-(t / .06) ** 2); c = (q - WR) @ AD; return np.maximum(d, c - .004)
def sweater(p):
    d = smin(torso(p), sleeve(p), .03); y = p[:, 1]; mid = np.linalg.norm(mir(p) - WR, axis=1) > .12
    d = d + .005 * sst(.838, .828, y) * mid + .0014 * np.sin(y * 95 + p[:, 0] * 22) * np.exp(-((y - .98) / .05) ** 2) * (np.abs(p[:, 0]) < .2)   # 밑단이 살짝 조여요
    ring = np.hypot(np.hypot(p[:, 0], p[:, 2] - .016) - .0605, (y - 1.341 - .22 * (p[:, 2] - .016)) / 1.4) - .0085; d = smin(d, ring, .008)
    hole = np.maximum(np.hypot(p[:, 0], p[:, 2] - .016) - .0545, 1.30 - y); return np.maximum(d, -hole)
def jeans(p):
    q = mir(p); y = p[:, 1]; d = body(p, [(.765, .060, .070, .006), (.785, .115, .092, .007), (.82, .148, .108, .010), (.88, .156, .112, .008), (.96, .142, .098, .004)], 2.2); d = smin(d, ell(q, (.066, .835, .050), (.078, .078, .066)), .04)
    c = V(.080, .10, .012); leg = limb(q, HIP + V(.002, -.02, .004), c, [(0, .083), (.12, .0815), (.30, .0705), (.50, .0570), (.66, .0540), (.85, .0480), (1, .0475)]); d = smin(d, leg, .03)
    d = d + .0011 * np.sin(y * 170 + q[:, 2] * 60) * (np.exp(-((y - .455) / .035) ** 2) + np.exp(-((y - .16) / .03) ** 2)) - .003 * np.exp(-((y - .118) / .016) ** 4)
    d = np.where(y > .80, np.maximum(d, (torso(p) + .007) * sst(.80, .826, y) + d * (1 - sst(.80, .826, y))), d); return np.maximum(d, .102 - y)
def sock(p): q = mir(p); return smin(cap(q, (.080, .14, .013), (.080, .055, .016), .036, .034), chain(q, [(.080, .044, .036), (.081, .046, -.05), (.083, .034, -.115)], [.034, .034, .026], .03), .03)
def slip(p):
    q = mir(p); w = .040 + .006 * sst(.06, -.09, q[:, 2]); u = np.stack([(q[:, 0] - .081) / w * .04, q[:, 1], q[:, 2]], 1); foot = lambda r: np.hypot(np.maximum(np.abs(u[:, 2] + .0375) - .083, 0), u[:, 0]) - .04 - r
    sole = smax(foot(.003), np.abs(q[:, 1] - .0125) - .0125, .006); up = np.maximum(smax(ell(q, (.082, .022, -.075), (.0475, .056, .090)), foot(.004), .008), np.maximum(.012 - q[:, 1], q[:, 2] + .035)); return smin(sole, up, .006)
# ---- 머리카락: 가르마를 탄 앞머리 + 하나로 묶은 머리 ----
TIE = V(0, 1.552, .100)
def hair(p):
    q = mir(p); d = ell(p, (0, 1.518, .014), (.0855, .0945, .102)); a = np.arctan2(p[:, 0], p[:, 1] - 1.545); gr = (.0007 * np.sin(a * 31) + .0006 * np.sin(a * 13 + 1))  * sst(-.09, .0, p[:, 2]); d = d - gr
    face = ell(p, (0, 1.452, -.105), (.0715, .116, .090)); d = smax(d, -face, .010); d = smax(d, 1.452 - p[:, 1] + .30 * (p[:, 2] - .03) * (p[:, 2] < .03), .012)
    def lock(pts, rs, flat=1): return strand(p, pts, rs)
    P0 = V(.026, 1.594, -.050)
    for pts, rs in (([P0, (-.018, 1.578, -.084), (-.054, 1.544, -.080), (-.073, 1.505, -.054), (-.079, 1.470, -.028)], [.010, .0155, .0155, .012, .006]),
                    ([P0, (.004, 1.586, -.078), (-.030, 1.563, -.088), (-.060, 1.528, -.074), (-.077, 1.490, -.046)], [.009, .013, .013, .011, .006]),
                    ([P0, (.044, 1.576, -.072), (.064, 1.544, -.066), (.075, 1.508, -.046), (.079, 1.470, -.026)], [.010, .0145, .0135, .011, .006]),
                    ([(.074, 1.50, -.036), (.0795, 1.455, -.034), (.073, 1.405, -.036)], [.008, .0065, .0025]), ([(-.074, 1.50, -.038), (-.0795, 1.455, -.036), (-.073, 1.40, -.038)], [.008, .0068, .0025])): d = smin(d, lock(pts, rs) - .0008 * np.sin(p[:, 1] * 60 + p[:, 0] * 420), .006)
    return d
def pony(p):
    C = [TIE + V(0, .002, -.006), V(0, 1.556, .128), V(0, 1.515, .160), V(.003, 1.44, .166), V(.006, 1.36, .152), V(.004, 1.285, .150), V(-.002, 1.235, .162)]; R = [.014, .026, .034, .036, .031, .020, .004]
    d = strand(p, C, R, 26); a = np.arctan2(p[:, 0], p[:, 2] - .155); return d - .0022 * np.sin(a * 9 + p[:, 1] * 16) - .0008 * np.sin(a * 21 - p[:, 1] * 25)
def band(p): q = p - TIE - V(0, .0, .004); r = np.hypot(q[:, 0], q[:, 1]); return np.hypot(r - .015, q[:, 2]) - .0065
ALL = lambda p: np.minimum.reduce([head(p), hand(p), sweater(p), jeans(p), slip(p), hair(p), pony(p)])
# ---- 면 만들기 ----
def grad(f, p, e=6e-4):
    g = np.stack([f(p + A(d) * e) - f(p - A(d) * e) for d in np.eye(3)], 1); return g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]
def mesh(f, lo, hi, s, tris):
    ax = [np.arange(l, h + s, s) for l, h in zip(lo, hi)]; sh = [len(a) for a in ax]; val = np.concatenate([f(np.stack(np.meshgrid(x, ax[1], ax[2], indexing='ij'), -1).reshape(-1, 3)) for x in np.array_split(ax[0], max(1, sh[0] // 8))]).reshape(sh)
    v, t, _, _ = marching_cubes(val, 0, spacing=(s,) * 3); v = v + A(lo); m = bpy.data.meshes.new('m'); m.from_pydata(v.tolist(), [], t[:, ::-1].tolist()); m.update()
    o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(t)); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.calc_loop_triangles()
    P = A([w.co[:] for w in me.vertices]); T = A([x.vertices[:] for x in me.loop_triangles]); bpy.data.objects.remove(o); N = grad(f, P); P = P - N * np.clip(f(P), -.002, .002)[:, None]
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); flip = (n * N[T].mean(1)).sum(1) < 0; T[flip] = T[flip][:, ::-1]; return P, N, T
def tube(pts, rs, seg=6):
    P = [A(q, float) for q in pts]; v, t = [], []
    for i, q in enumerate(P):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); s = np.cross(d, V(0, 0, 1)); s /= np.linalg.norm(s); u = np.cross(s, d)
        for k in range(seg): a = 2 * math.pi * k / seg; v.append((q + (s * math.cos(a) + u * math.sin(a) * .5) * rs[i], s * math.cos(a) + u * math.sin(a)))
    for i in range(len(P) - 1):
        for k in range(seg): l = (k + 1) % seg; a, b, c, e = i * seg + k, i * seg + l, (i + 1) * seg + l, (i + 1) * seg + k; t += [(a, b, c), (a, c, e)]
    P, N, T = A([x[0] for x in v]), A([x[1] for x in v]), A(t); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fl = (n * N[T].mean(1)).sum(1) < 0; T[fl] = T[fl][:, ::-1]; return P, N, T
def front(x, y, f=head):   # 얼굴 앞에서 본 (x, y) 자리의 표면 깊이
    z = np.linspace(-.13, -.02, 900); d = f(np.stack([np.full(900, x), np.full(900, y), z], 1)); return z[np.argmax(d < 0)]
def dome(c, r, axis, rings, seg=20):   # 눈동자: 앞을 보는 반구를 각도별 색으로
    v, n, col, t = [], [], [], []; ax = A(axis, float); ax /= np.linalg.norm(ax); s = np.cross(ax, V(0, 1, 0)); s /= np.linalg.norm(s); u = np.cross(s, ax)
    for (a0, a1, c0, c1, k) in rings:
        for j in range(k):
            b = len(v)
            for a, w in ((a0 + (a1 - a0) * j / k, j / k), (a0 + (a1 - a0) * (j + 1) / k, (j + 1) / k)):
                for i in range(seg): h = 2 * math.pi * i / seg; d = ax * math.cos(a) + (s * math.cos(h) + u * math.sin(h)) * math.sin(a); v.append(A(c) + d * r); n.append(d); col.append(c0 * (1 - w) + c1 * w)
            for i in range(seg): l = (i + 1) % seg; t += [(b + i, b + seg + i, b + seg + l), (b + i, b + seg + l, b + l)]
    P, N, T = A(v), A(n), A(t); g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); ok = np.linalg.norm(g, axis=1) > 1e-12; T, g = T[ok], g[ok]; fl = (g * N[T].mean(1)).sum(1) < 0; T[fl] = T[fl][:, ::-1]; return P, N, T, A(col)
# ---- 뼈 무게 ----
B = {b[0]: i for i, b in enumerate(BONES)}
def W(n, **k):
    w = np.zeros((n, len(BONES)))
    for b, x in k.items(): w[:, B[b]] = x
    return w
def side(p, w):   # w(q) → 오른쪽 뼈 무게 사전. 왼쪽은 이름을 바꿔 써요
    q = mir(p); r = w(q); out = np.zeros((len(p), len(BONES))); R = p[:, 0] >= 0
    for b, x in r.items(): x = np.broadcast_to(x, len(p)); out[R, B[b]] += x[R]; out[~R, B[b[:-1] + 'L' if b[-1] == 'R' else b]] += x[~R]
    return out
def w_sweater(p):
    q = mir(p); arm = sst(-.028, .030, torso(p) - sleeve(p)) * sst(-.035, .045, (q - SH) @ AD); up = sst(.93, 1.10, p[:, 1])
    def f(q): fo = sst(-.045, .045, (q - EL) @ AD); return {'armR': arm * (1 - fo), 'foreR': arm * fo, 'chest': (1 - arm) * up, 'hips': (1 - arm) * (1 - up)}
    return side(p, f)
def w_leg(p):
    def f(q): t = sst(.90, .765, q[:, 1]) * (.5 + .5 * sst(0, .035, q[:, 0])); c = sst(.505, .405, q[:, 1]); return {'legR': t * (1 - c), 'calfR': t * c, 'hips': 1 - t}
    return side(p, f)
def w_foot(p): return side(p, lambda q: (lambda c: {'calfR': c, 'footR': 1 - c})(sst(.055, .105, q[:, 1])))
w_hand = lambda p: side(p, lambda q: {'foreR': 1.})
w_head = lambda p: (lambda h: W(len(p), head=h, chest=1 - h))(sst(1.33, 1.41, p[:, 1]))
w_h1 = lambda p: W(len(p), head=1.)
w_pony = lambda p: (lambda t: W(len(p), pony=t, head=1 - t))(sst(.108, .135, p[:, 2]))
# ---- 색 ----
SKIN, HAIR, KNIT, DENIM, SOCK, SLIP = map(lin, (0xefbd9c, 0x4b3022, 0xcf7f68, 0x4f719b, 0xf4efe6, 0xefe3d0))
def c_skin(p):
    c = np.tile(SKIN, (len(p), 1)); q = mir(p); b = np.exp(-(((q[:, 0] - .044) / .017) ** 2 + ((q[:, 1] - 1.459) / .013) ** 2)) * (p[:, 2] < -.02); c = c * (1 - .38 * b[:, None]) + lin(0xe58e80) * .38 * b[:, None]
    n = np.exp(-((p[:, 0] / .012) ** 2 + ((p[:, 1] - 1.462) / .01) ** 2)) * (p[:, 2] < -.085); return c * (1 - n[:, None] * V(.02, .10, .10))
def c_hair(p): a = np.arctan2(p[:, 0], p[:, 1] - 1.545); k = 1 + .22 * np.sin(a * 17) + .12 * np.sin(a * 34); return HAIR * k[:, None] * (1 + .5 * sst(1.45, 1.25, p[:, 1]))[:, None]
def c_denim(p): q = mir(p); k = 1 + .22 * np.exp(-((q[:, 1] - .62) / .13) ** 2 - ((q[:, 0] - .085) / .035) ** 2) * (p[:, 2] < 0); k = np.where(p[:, 1] < .128, 1.35, k); return DENIM * k[:, None]
def c_knit(p): c = np.tile(KNIT, (len(p), 1)); q = mir(p); rib = ((p[:, 1] < .836) & (np.linalg.norm(q - WR, axis=1) > .1)) | ((q - WR) @ AD > -.045); return c * np.where(rib, .9, 1.)[:, None]
flat = lambda c: (lambda p: np.tile(c, (len(p), 1)))
def ao(P, N):
    s = np.ones(len(P))
    for h, w in ((.012, .9), (.03, .9), (.06, .7), (.11, .5)): s -= w * .42 * np.clip(h - ALL(P + N * h), 0, h) / h
    return .35 + .65 * np.clip(s, 0, 1)
parts = {}
def add(mat, P, N, T, C, WT, shade=True):
    if shade: C = C * ao(P, N)[:, None]
    g = parts.setdefault(mat, [[], [], [], [], []]); b = sum(map(len, g[0])); [g[i].append(x) for i, x in enumerate((P, N, C, WT, T + b))]; print(mat, len(P), len(T), flush=True)
def sdf(mat, f, lo, hi, s, tris, col, w): P, N, T = mesh(f, lo, hi, s, tris); add(mat, P, N, T, col(P), w(P))
bpy.ops.wm.read_factory_settings(use_empty=True)
cut = lambda p: np.maximum(head(p), 1.305 - p[:, 1])
sdf('skin', cut, (-.095, 1.295, -.115), (.095, 1.61, .115), .0024, 7000, c_skin, w_head)
hx = WR + AD * .15
for s in (1, -1):
    lo, hi = (.32, .66, -.075), (.47, .885, .06); lo, hi = (lo, hi) if s > 0 else ((-hi[0], lo[1], lo[2]), (-lo[0], hi[1], hi[2])); sdf('skin', lambda p: np.maximum(hand(p), -((mir(p) - WR) @ AD) - .03), lo, hi, .0024, 1300, flat(SKIN), w_hand)
sdf('cloth', sweater, (-.44, .79, -.16), (.44, 1.38, .16), .0055, 7000, c_knit, w_sweater)
sdf('cloth', jeans, (-.19, .09, -.13), (.19, 1.02, .15), .0055, 5000, c_denim, w_leg)
sdf('cloth', lambda p: np.maximum(sock(p), p[:, 1] - .135), (-.13, .0, -.155), (.13, .145, .08), .004, 900, flat(SOCK), w_foot)
sdf('cloth', slip, (-.14, -.01, -.18), (.14, .09, .10), .0035, 1700, flat(SLIP), w_foot)
sdf('hair', hair, (-.11, 1.38, -.125), (.11, 1.63, .13), .0027, 6500, c_hair, w_h1)
sdf('hair', pony, (-.06, 1.21, .07), (.06, 1.61, .22), .0032, 2200, c_hair, w_pony)
sdf('cloth', band, (-.03, 1.52, .085), (.03, 1.58, .12), .002, 300, flat(lin(0xf3e6d2)), w_h1)
WH, DK, I0, I1, LIP = V(.86, .85, .83), lin(0x17100d), lin(0x3b2015), lin(0x8a5a36), lin(0xc9695f)
for s in (1, -1):
    c = EYE * V(s, 1, 1); P, N, T, C = dome(c, ER, (-s * .02, -.02, -1), [(0, .20, DK, DK, 1), (.20, .235, DK, I1, 1), (.235, .48, I1, I0, 2), (.48, .52, I0 * .6, I0 * .6, 1), (.52, .57, I0 * .6, WH, 1), (.57, 1.35, WH, WH, 3)]); add('eye', P, N, T, C * np.clip(1 - .35 * sst(1.4910, 1.4985, P[:, 1]), 0, 1)[:, None], w_h1(P), False)
    P, N, T, C = dome(c + V(-.0036, .0052, -ER + .0013), .0022, (0, .1, -1), [(0, 1.4, V(1, 1, 1), V(1, 1, 1), 2)], 10); add('eye', P, N, T, C * 1., w_h1(P), False)
    L = []   # 속눈썹 선: 위쪽 눈꺼풀 가장자리를 따라가요
    for a in np.linspace(math.pi * .97, -.10, 13): x = .0300 + .0158 * math.cos(a); y = 1.4885 + (x - .0300) * .10 + .0088 * math.sin(a); r2 = (ER + .0024) ** 2 - (x - EYE[0]) ** 2 - (y - EYE[1]) ** 2; L.append((x * s, y, EYE[2] - math.sqrt(max(r2, 2e-5))))
    x, y, z = L[-1]; L.append((x + s * .0035, y + .0022, z + .003)); P, N, T = tube(L, [.0006, .001, .0013, .0015, .0016, .0017, .0018, .0019, .002, .002, .002, .0019, .0016, .0004]); add('hair', P, N, T, flat(DK)(P), w_h1(P), False)
    b = [(.0135, 1.5105), (.022, 1.5128), (.032, 1.5142), (.041, 1.5128), (.0485, 1.5085)]; P, N, T = tube([(x * s, y, front(x, y) - .0004) for x, y in b], [.0013, .0023, .0024, .0018, .0005]); add('hair', P, N, T, flat(HAIR * 1.25)(P), w_h1(P), False)
def lips(p):
    q = mir(p); z = lambda x, y: front(x, y, head0) - .0002
    up = strand(q, [(0, 1.4303, z(0, 1.4303)), (.006, 1.4312, z(.006, 1.4312)), (.014, 1.4308, z(.014, 1.4308)), (.0235, 1.4335, z(.0235, 1.4335) + .0008)], [.0021, .0023, .0018, .0006], 10); lo = strand(q, [(0, 1.4252, z(0, 1.4252)), (.009, 1.4262, z(.009, 1.4262)), (.0165, 1.4290, z(.0165, 1.4290)), (.0225, 1.4326, z(.0225, 1.4326) + .0008)], [.0033, .0030, .0018, .0006], 10)
    return np.minimum(up, lo)
sdf('skin', lips, (-.026, 1.412, -.105), (.026, 1.442, -.055), .0011, 700, flat(LIP), w_h1)
# ---- 묶기 ----
buf, H = bytearray(), {'bones': [[n, p, [round(float(x), 5) for x in v]] for n, p, v in BONES], 'parts': []}
def put(a):
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); return o
lo, hi = V(9, 9, 9), V(-9, -9, -9)
for mat, g in parts.items():
    P, N, C, WT, T = [np.concatenate(x) for x in g]; top = np.argsort(-WT, axis=1)[:, :4]; w = np.take_along_axis(WT, top, 1); w = w / w.sum(1, keepdims=True); wi = np.round(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1); s = float(np.abs(P).max()); assert len(P) < 65536
    lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0)); H['parts'].append([mat, len(P), T.size, round(s, 6), put(np.round(P / s * 32767).astype('<i2')), put(np.round(N * 127).astype('i1')), put(np.round(np.clip(C, 0, 1) ** .5 * 255).astype('u1')), put(top.astype('u1')), put(wi.astype('u1')), put(T.astype('<u2'))])
h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(sys.argv[1], 'wb').write(b'MSP1' + np.uint32(len(h)).tobytes() + h + bytes(buf)); print('size', lo.round(3), hi.round(3), 'KB', (len(h) + len(buf)) // 1024)
