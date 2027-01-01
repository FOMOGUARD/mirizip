# 반려동물(고등어 고양이·토이푸들) 모델 만들기 → models/cat.bin, models/dog.bin
#   pip install bpy scikit-image && python pet.py cat ../../models/cat.bin && python pet.py dog ../../models/dog.bin
# 모양은 모두 여기 있는 수식(거리 함수)으로 직접 만들어요. 외부 모델은 쓰지 않아요. 털 가닥은 화면(js/pets.js)에서 입혀요.
# 좌표: 위 = +y, 앞 = -z, 단위 m. 등 높이 고양이 약 25cm, 토이푸들 약 26cm.
# 파일: 'MSP1' + 머리글 길이(4) + 머리글 JSON(뼈대·부품) + 위치 i16, 법선 i8, 색 u8, 뼈 번호 u8x4, 뼈 무게 u8x4, 면 u16, 털 길이 u8(0.1mm)
import sys, json, math, numpy as np, bpy
from skimage.measure import marching_cubes
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
KIND, OUT = sys.argv[1], sys.argv[2]; CAT = KIND == 'cat'
A = np.array; V = lambda *a: A(a, float); m1 = V(-1, 1, 1)
def lin(c): r = A([(c >> 16 & 255), (c >> 8 & 255), (c & 255)]) / 255; return np.where(r <= .04045, r / 12.92, ((r + .055) / 1.055) ** 2.4)
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a * (1 - t[:, None]) + b * t[:, None]
def cap(p, a, b, ra, rb=None):
    a, b = A(a, float), A(b, float); rb = ra if rb is None else rb; d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def chain(p, pts, rs, k=.012):
    d = cap(p, pts[0], pts[1], rs[0], rs[1])
    for i in range(1, len(pts) - 1): d = smin(d, cap(p, pts[i], pts[i + 1], rs[i], rs[i + 1]), k)
    return d
def ell(p, c, r): q = p - A(c); r = A(r); k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / r ** 2, axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
mir = lambda p: np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
def trunk(p, tab):   # 앞뒤 자리마다 (반너비, 반높이, 가운데 높이)를 정한 몸통
    t = A(tab); z = np.clip(p[:, 2], t[0, 0], t[-1, 0]); hw, hh, cy = [PchipInterpolator(t[:, 0], t[:, k])(z) for k in (1, 2, 3)]
    q = np.sqrt((p[:, 0] / hw) ** 2 + ((p[:, 1] - cy) / hh) ** 2); d = (q - 1) * np.minimum(hw, hh) * .95; e = np.maximum(t[0, 0] - p[:, 2], p[:, 2] - t[-1, 0])
    return np.where(e > 0, np.hypot(np.maximum(d, 0), e), d)
# ---- 몸 치수 ----
if CAT:
    H = V(0, .287, -.180); SC, SHO, EL, WR, FB = V(.018, .236, -.088), V(.030, .184, -.116), V(.033, .126, -.076), V(.032, .040, -.090), V(.031, .013, -.101)
    HIP, KN, HK, HB = V(.030, .196, .116), V(.037, .128, .084), V(.032, .066, .152), V(.032, .013, .138); EYE, ER = V(.0188, .0040, -.0270), .0112; EAR = V(.026, .030, .003)
    T0, TL, NT = V(0, .226, .158), .265, 6; NK = V(0, .215, -.110)
    TR = [(-.138, .026, .034, .202), (-.118, .041, .052, .199), (-.07, .049, .062, .193), (-.01, .051, .059, .193), (.05, .049, .053, .197), (.10, .045, .050, .201), (.135, .037, .042, .206), (.158, .022, .024, .214)]
else:
    H = V(0, .312, -.146); SC, SHO, EL, WR, FB = V(.022, .236, -.066), V(.036, .184, -.094), V(.039, .130, -.056), V(.039, .042, -.064), V(.039, .014, -.076)
    HIP, KN, HK, HB = V(.034, .200, .094), V(.042, .134, .066), V(.038, .070, .124), V(.038, .014, .110); EYE, ER = V(.0205, .0035, -.0415), .0095; EAR = V(.043, .018, .004)
    T0, TL, NT = V(0, .238, .112), .115, 3; NK = V(0, .218, -.088)
    TR = [(-.120, .030, .036, .206), (-.10, .048, .056, .202), (-.05, .057, .063, .199), (.01, .055, .055, .203), (.06, .051, .050, .206), (.10, .046, .046, .208), (.122, .030, .032, .210)]
TD = V(0, -.05, 1); TD /= np.linalg.norm(TD); tail = [T0 + TD * TL * i / NT for i in range(NT + 1)]
# ---- 뼈대 ----
BONES, B = [], {}
def bone(n, parent, at): B[n] = len(BONES); BONES.append([n, -1 if parent is None else B[parent], A(at, float)])
bone('hips', None, (0, HIP[1] + .012, HIP[2] - .03)); bone('spine', 'hips', (0, .212, .045)); bone('chest', 'spine', (0, .214, -.035)); bone('neck', 'chest', NK); bone('head', 'neck', H + V(0, -.008, .022))
for s, k in (('R', 1), ('L', -1)):
    k = V(k, 1, 1); bone('ear' + s, 'head', H + EAR * k); bone('lid' + s, 'head', H + EYE * k)
    bone('scap' + s, 'chest', SC * k); bone('fup' + s, 'scap' + s, SHO * k); bone('flo' + s, 'fup' + s, EL * k); bone('fme' + s, 'flo' + s, WR * k); bone('fpa' + s, 'fme' + s, FB * k)
    bone('hup' + s, 'hips', HIP * k); bone('hlo' + s, 'hup' + s, KN * k); bone('hme' + s, 'hlo' + s, HK * k); bone('hpa' + s, 'hme' + s, HB * k)
for i in range(NT): bone('tail%d' % i, 'hips' if not i else 'tail%d' % (i - 1), tail[i])
# ---- 모양 ----
def ear0(p, grow=0, back=0):   # 고양이 귀: 둥근 세모꼴에 앞이 오목해요
    q = mir(p) - H - EAR; ax = V(.17, 1, -.02); ax /= np.linalg.norm(ax); f = V(.42, .05, -1); f -= ax * (f @ ax); f /= np.linalg.norm(f); w = np.cross(ax, f)
    h, t, s = q @ ax, q @ f, q @ w; L = .0450 + grow; u = np.clip(h / L, -.4, 1); hw = (.0205 + grow * .7) * np.clip(1 - np.maximum(u, 0) ** 1.35, 0, 1) + .0012; td = .0095 * np.clip(1 - np.maximum(u, 0) ** 1.2, 0, 1) + .0014 + grow * .3
    d = (np.sqrt((s / hw) ** 2 + ((t + back) / td) ** 2) - 1) * np.minimum(hw, td); return np.maximum(smax(d, h - L, .004), -h - .014), h / L, s / hw, t
def headf(p):
    q = mir(p) - H; u = p - H
    if CAT:
        d = ell(u, (0, .004, .006), (.0415, .0365, .0430)); d = smin(d, ell(q, (.0225, -.0105, -.010), (.0235, .0200, .0240)), .018)
        d = smin(d, cap(u, (0, .014, -.030), (0, -.003, -.0440), .0120, .0072), .014)
        d = smin(d, ell(q, (.0078, -.0125, -.0385), (.0110, .0090, .0110)), .008); d = smin(d, ell(u, (0, -.0225, -.0330), (.0100, .0070, .0095)), .008)
        d = smax(d, -cap(u, (0, -.010, -.054), (0, -.017, -.0520), .0010), .002)
        d = smin(d, ell(q, EYE + V(0, 0, .0006), (ER + .0016,) * 3), .006); e = q - EYE; lid = np.sqrt((e[:, 0] / .0101) ** 2 + ((e[:, 1] - .0002 - e[:, 0] * .30) / np.where(e[:, 1] > e[:, 0] * .30, .0080, .0070)) ** 2) - 1; d = smax(d, -np.maximum(lid * .008, u[:, 2] + .020), .0016)
        o, h, s, t = ear0(p); i, *_ = ear0(p, -.0022, -.0062); d = smin(d, smax(o, -np.maximum(i, .004 - h * .045), .0015), .009)
    else:
        d = ell(u, (0, .010, .002), (.0530, .0480, .0500)); d = smin(d, ell(q, (.026, -.010, -.010), (.026, .026, .032)), .02)
        d = smin(d, ell(u, (0, -.0155, -.0490), (.0255, .0175, .0300)), .012); d = smin(d, ell(u, (0, -.030, -.040), (.0170, .0110, .0200)), .008)
        e = q - EYE; lid = np.linalg.norm(e[:, :2] / V(.0104, .0100), axis=1) - 1; d = smax(d, -np.maximum(lid * .008, u[:, 2] + .025), .003)
    return d
def dogear(p):
    q = mir(p) - H; return smin(ell(q, (.0570, -.020, .006), (.0155, .0380, .0250)), ell(q, (.0550, -.042, .004), (.0170, .0240, .0270)), .012)
def legs(p):
    q = mir(p)
    if CAT:
        f = chain(q, [SC + V(.008, -.02, .0), SHO, EL], [.026, .0250, .0185], .02); f = smin(f, chain(q, [EL, EL + (WR - EL) * .35, WR, FB], [.0170, .0150, .0108, .0108], .008), .012)
        h = smin(ell(q, (.0300, .170, .112), (.0200, .0490, .0400)), chain(q, [HIP, KN, KN + (HK - KN) * .5, HK], [.030, .0225, .0150, .0098], .02), .02); h = smin(h, chain(q, [HK, HB], [.0098, .0108], .01), .008)
        for c, l in ((FB, .0185), (HB, .0205)):
            d = ell(q, c + V(0, .0015, -.0045), (.0130, .0125, l))
            for i in (-1.5, -.5, .5, 1.5): d = smin(d, ell(q, c + V(i * .0060, -.0030, -.0160 + abs(i) * .0030), (.0042, .0078, .0082)), .0025)
            if c is FB: f = smin(f, d, .008)
            else: h = smin(h, d, .008)
        g = np.minimum(f, h)
    else:
        f = chain(q, [SC + V(.008, -.02, 0), SHO, EL], [.026, .0290, .0250], .02); f = smin(f, chain(q, [EL, WR, FB + V(0, .012, .003)], [.0235, .0225, .0240], .01), .02)
        h = smin(ell(q, (.034, .176, .088), (.0230, .0480, .0420)), chain(q, [HIP, KN, HK, HB + V(0, .012, .002)], [.032, .0270, .0215, .0240], .02), .02); g = np.minimum(f, h)
        for c in (FB, HB): g = smin(g, ell(q, c + V(0, .001, -.006), (.0200, .0140, .0240)), .008)
    return g
def tailf(p):
    if CAT: return chain(p, tail, [.0150, .0135, .0128, .0125, .0122, .0115, .0070], .006)
    return smin(chain(p, tail[:3], [.0125, .0105, .0110], .006), ell(p, tail[3] - TD * .018, (.0250, .0250, .0270)), .010)
def neckf(p):
    if CAT: return chain(p, [(0, .200, -.096), (0, .236, -.132), H + V(0, -.006, .012)], [.047, .039, .032], .02)
    return chain(p, [(0, .206, -.080), (0, .250, -.112), H + V(0, -.006, .006)], [.050, .042, .036], .02)
def earness(p): g = dogear(p); return sst(.004, -.004, g - headf(p)) * (g < .008)
rng = np.random.default_rng(5)
def curls(sp): g = np.stack(np.meshgrid(*[np.arange(a, b, sp) for a, b in ((-.1, .1), (0, .4), (-.26, .27))], indexing='ij'), -1).reshape(-1, 3); return cKDTree(g + rng.uniform(-.38, .38, g.shape) * sp), sp
C1, C2 = curls(.0155), curls(.0085)
def bump(p):   # 푸들의 몽글몽글한 곱슬 덩어리
    o = np.zeros(len(p))
    for (t, sp), a in ((C1, .0044), (C2, .0016)): d = t.query(p, distance_upper_bound=sp * 1.2)[0]; o += a * (1 - np.minimum(d / sp, 1) ** 2 * 1.5)
    return o
def calm(p): q = mir(p) - H; return 1 - .8 * np.exp(-((np.linalg.norm(q - EYE, axis=1) / .017) ** 2)) - .55 * np.exp(-(((q - V(0, -.012, -.066)) / V(.022, .016, .020)) ** 2).sum(1))
def body0(p):
    q = mir(p); d = trunk(p, TR); d = smin(d, legs(p), .018); d = smin(d, neckf(p), .035); d = smin(d, headf(p), .014 if CAT else .012)
    d = smin(d, tailf(p), .016); return d if CAT else smin(d, dogear(p), .003)
def body(p):
    d = body0(p)
    if not CAT: n = np.abs(d) < .012; d = d.copy(); d[n] -= bump(p[n]) * calm(p[n])
    return d
# ---- 면 만들기 ----
def grad(f, p, e=5e-4): g = np.stack([f(p + A(d) * e) - f(p - A(d) * e) for d in np.eye(3)], 1); return g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]
def grid(f, lo, hi, s):
    ax = [np.arange(l, h + s, s) for l, h in zip(lo, hi)]; sh = [len(a) for a in ax]; c = 4   # 먼저 성기게 재고 겉면 가까운 칸만 촘촘히 재요
    g = [a[::c] for a in ax]; G = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3); co = f(G).reshape([len(a) for a in g]); near = np.abs(co) < s * c * 2.6; val = np.repeat(np.repeat(np.repeat(co, c, 0), c, 1), c, 2)[:sh[0], :sh[1], :sh[2]].copy()
    m = np.repeat(np.repeat(np.repeat(near, c, 0), c, 1), c, 2)[:sh[0], :sh[1], :sh[2]]; i = np.nonzero(m); P = np.stack([ax[k][i[k]] for k in range(3)], 1); val[i] = np.concatenate([f(x) for x in np.array_split(P, max(1, len(P) // 200000))])
    v, t, _, _ = marching_cubes(val, 0, spacing=(s,) * 3); return v + A(lo), t[:, ::-1]
def thin(f, v, t, tris):
    u, t = np.unique(t, return_inverse=True); v = v[u]; t = t.reshape(-1, 3); m = bpy.data.meshes.new('m'); m.from_pydata(v.tolist(), [], t.tolist()); m.update(); o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(t)); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.calc_loop_triangles(); P = A([w.co[:] for w in me.vertices]); T = A([x.vertices[:] for x in me.loop_triangles]); bpy.data.objects.remove(o)
    N = grad(f, P); P = P - N * np.clip(f(P), -.0015, .0015)[:, None]; return orient(P, N, T)
def orient(P, N, T): n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); k = np.linalg.norm(n, axis=1) > 1e-13; T, n = T[k], n[k]; fl = (n * N[T].mean(1)).sum(1) < 0; T[fl] = T[fl][:, ::-1]; return P, N, T
def dome(c, r, axis, a1, rings, seg, col):
    ax = A(axis, float); ax /= np.linalg.norm(ax); s = np.cross(ax, V(0, 1, 0)); s /= np.linalg.norm(s); u = np.cross(s, ax); v, t = [], []
    for j in range(rings + 1):
        for i in range(seg): a, h = a1 * j / rings, 2 * math.pi * i / seg; v.append(ax * math.cos(a) + (s * math.cos(h) + u * math.sin(h)) * math.sin(a))
    for j in range(rings):
        for i in range(seg): l = (i + 1) % seg; a, b = j * seg, (j + 1) * seg; t += [(a + i, b + i, b + l), (a + i, b + l, a + l)]
    N = A(v); P, N, T = orient(A(c) + N * r, N, A(t)); return P, N, T, col(N @ s * 1., N @ u * 1.)
def tube(pts, rs, seg=5):
    P = [A(q, float) for q in pts]; v, t = [], []
    for i, q in enumerate(P):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); s = np.cross(d, V(.1, .3, 1)); s /= np.linalg.norm(s); u = np.cross(s, d)
        for k in range(seg): a = 2 * math.pi * k / seg; n = s * math.cos(a) + u * math.sin(a); v.append((q + n * rs[i], n))
    for i in range(len(P) - 1):
        for k in range(seg): l = (k + 1) % seg; a, b, c, e = i * seg + k, i * seg + l, (i + 1) * seg + l, (i + 1) * seg + k; t += [(a, b, c), (a, c, e)]
    return orient(A([x[0] for x in v]), A([x[1] for x in v]), A(t))
# ---- 뼈 무게: 뼈마다 살 두께를 정해 두고, 가까운 뼈일수록 크게 따라 움직여요 ----
def weights(p):
    n = len(p); D = np.full((n, len(BONES)), 9.); at = lambda b: BONES[B[b]][2]
    seg = lambda b, a, c, ra, rc=None: D.__setitem__((slice(None), B[b]), np.minimum(D[:, B[b]], cap(p, a, c, ra, rc)))
    w = .050 if CAT else .054
    seg('hips', (0, .205, .125), (0, .203, .070), w * .92, w); seg('spine', (0, .200, .045), (0, .198, .0), w); seg('chest', (0, .198, -.035), (0, .200, -.100), w * 1.06, w * .9)
    seg('neck', NK, H + V(0, -.025, .035), .040, .034); hd = headf(p) if CAT else np.minimum(headf(p), dogear(p)); D[:, B['head']] = hd + .002
    for s, k in (('R', 1), ('L', -1)):
        k = V(k, 1, 1); a = lambda q: q * k; r = 1 if CAT else 1.35
        seg('scap' + s, a(SC), a(SHO), .018, .022); seg('fup' + s, a(SHO), a(EL), .024, .018 * r); seg('flo' + s, a(EL), a(WR), .016 * r, .0108 * r ** 2); seg('fme' + s, a(WR), a(FB), .0108 * r ** 2, .011 * r); seg('fpa' + s, a(FB), a(FB + V(0, -.002, -.018)), .012 * r)
        seg('hup' + s, a(HIP + V(0, -.012, 0)), a(KN), .032, .022 * r); seg('hlo' + s, a(KN), a(HK), .020 * r, .010 * r ** 2); seg('hme' + s, a(HK), a(HB), .0105 * r ** 2, .011 * r); seg('hpa' + s, a(HB), a(HB + V(0, -.002, -.020)), .012 * r)
        for b in ('scap', 'fup', 'flo', 'fme', 'fpa', 'hup', 'hlo', 'hme', 'hpa'): D[p[:, 0] * k[0] < -.001, B[b + s]] += .02
    for i in range(NT): seg('tail%d' % i, tail[i], tail[i + 1], .013 if CAT else (.012 if i < 1 else .024))
    for i in range(NT): D[p[:, 2] < T0[2] - .002, B['tail%d' % i]] += .02
    k = .0055; w = np.exp(-(D - D.min(1, keepdims=True)) / k); w /= w.sum(1, keepdims=True)
    q = mir(p); R = p[:, 0] >= 0
    if CAT: o, h, s, t = ear0(p); e = sst(.12, .45, h) * (o < .004)
    else: e = earness(p) * sst(H[1] + .030, H[1] + .004, p[:, 1])
    for s, m in (('R', R), ('L', ~R)): w[m] *= (1 - e[m])[:, None]; w[m, B['ear' + s]] += e[m]
    return w
one = lambda b: (lambda p: np.eye(len(BONES))[np.full(len(p), B[b])])
# ---- 색 ----
for_noise = np.random.default_rng(3).normal(size=(9, 3)); for_phase = np.random.default_rng(4).uniform(0, 6.3, 9)
def noise(p, f): return np.sin(p @ for_noise.T * f + for_phase).mean(1) * 1.6
if CAT:
    GREY, DARK, WHITE, PINK, WARM = map(lin, (0xa89b8c, 0x4a4039, 0xf7f2ea, 0xe3a59c, 0xb59a7e))
    def color(p):
        u = p - H; q = mir(p); e = q - H; x, y, z = p.T; c = mix(np.tile(GREY, (len(p), 1)), WARM, np.clip(.35 + .5 * noise(p, 70), 0, 1)); hd = sst(.006, -.004, headf(p)) * (z < -.125)
        line = lambda v: sst(.30, .75, np.sin(v)) ; n = noise(p, 55)
        tr = (1 - hd) * (z < T0[2] + .004); st = line(z * 2 * math.pi / .029 + .8 * noise(p, 22) + .35 * n + (y - .2) * 14) * sst(.140, .172, y) * (.45 + .55 * sst(-.5, .1, noise(p, 48) + .5 * np.sin(y * 150 + z * 60))); st = np.maximum(st, sst(.010, .004, np.abs(x) + .002 * n) * (y > .22))   # 옆구리 세로 줄, 등줄기
        leg = line(y * 2 * math.pi / .024 + n) * sst(.172, .150, y) * (y > .05) * .85; lg = sst(.004, -.004, legs(p) - trunk(p, TR)) * sst(.016, .026, q[:, 0]); st = (st * (1 - lg) + leg * lg) * tr
        L = (p - T0) @ TD; tl = (z > T0[2] + .004); st = np.where(tl, np.maximum(line(L * 2 * math.pi / .040 + 1), sst(TL - .05, TL - .035, L)), st)
        fm = np.maximum.reduce([sst(.0026, .0012, np.abs(e[:, 0] - a - (u[:, 1] - .02) * b)) for a, b in ((.0035, .10), (.0115, .35))]) * sst(.010, .016, u[:, 1]) * sst(.012, -.002, u[:, 2])   # 이마 M자
        ck = np.maximum.reduce([sst(.0026, .0012, np.abs(e[:, 1] - a - (e[:, 0] - .032) * b)) for a, b in ((.002, .25), (-.011, -.05))]) * sst(.029, .033, e[:, 0]) * sst(-.040, -.030, u[:, 2]) * (u[:, 2] < .014)   # 볼 줄무늬
        bk = line(u[:, 2] * 2 * math.pi / .020 + n) * sst(.006, .018, u[:, 2]) * sst(-.005, .006, u[:, 1]) * .8; st = np.where(hd > .5, np.maximum.reduce([fm, ck, bk]), st); c = mix(c, DARK, np.clip(st, 0, 1) * .88)
        blaze = sst(.0035, .0005, np.abs(x) - .0015 - .55 * np.clip(-.003 - u[:, 1], 0, .02) - .10 * np.clip(.016 - u[:, 1], 0, .02)) * (u[:, 1] < .019); wf = np.maximum(blaze, sst(-.006, -.010, u[:, 1] + .30 * np.maximum(e[:, 0] - .018, 0))) * sst(-.012, -.020, u[:, 2]) * hd
        wb = sst(.158, .146, y + .004 * n) * (z > -.10) * sst(.030, .022, q[:, 0]) * tr; wc = sst(-.128, -.140, z + .35 * (q[:, 0] - .01) - .10 * (y - .22)) * (1 - hd) * (y < .27); sock = sst(.052, .046, y + .003 * n)
        c = mix(c, WHITE, np.clip(np.maximum.reduce([wf, wb, wc, sock * (1 - hd)]), 0, 1)); rim = sst(.0026, .0006, np.linalg.norm(e - EYE, axis=1) - ER - .0006); c = mix(c, WHITE * .9, sst(.0175, .0140, np.linalg.norm(e - EYE, axis=1)) * .30); c = mix(c, DARK * .35, rim)
        o, h, s, t = ear0(p); i, *_ = ear0(p, -.0022, -.0062); inn = sst(.0016, .0004, i) * (h > .1) * (h < .93) * (o < .002) * (t > -.006); c = mix(c, PINK, inn * .8); return mix(c, DARK, (o < .002) * sst(.82, .98, h) * .6)
    def fur(p):
        e = mir(p) - H; f = np.full(len(p), .0052); f += .0035 * sst(.018, .034, e[:, 0]) * sst(.008, -.012, e[:, 1]) * (np.abs(e[:, 2]) < .035); f += .003 * (p[:, 2] < -.10) * (p[:, 1] < .25) * (p[:, 1] > .15); f = np.where(p[:, 2] > T0[2], .0062, f)
        o, h, s, t = ear0(p); f = np.where((o < .003) & (h > .05), .0018, f); f *= 1 - .8 * np.exp(-(np.linalg.norm(e - V(0, -.008, -.050), axis=1) / .022) ** 2); f *= sst(.0125, .020, np.linalg.norm(e - EYE, axis=1)); return f * np.where(p[:, 1] < .05, .45, 1)
else:
    COAT, DEEP, TIP = map(lin, (0xc89a6c, 0xa37248, 0xe6c69e))
    def color(p):
        b = bump(p) / .0060; c = mix(np.tile(DEEP, (len(p), 1)), COAT, sst(-.55, .30, b)); c = mix(c, TIP, sst(.35, 1., b) * .55); e = mir(p) - H; c = mix(c, TIP, .5 * sst(.040, .024, np.linalg.norm(e - V(0, -.018, -.056), axis=1)))
        c = mix(c, DEEP * .85, .62 * earness(p)); return mix(c, lin(0x2a1a12), sst(.0135, .0100, np.linalg.norm(e - EYE, axis=1)) * .9)
    def fur(p): e = mir(p) - H; f = np.full(len(p), .0085); f *= 1 - .8 * np.exp(-(np.linalg.norm(e - V(0, -.014, -.072), axis=1) / .024) ** 2); f *= .1 + .9 * sst(.010, .024, np.linalg.norm(e - EYE, axis=1)); return f * np.where(p[:, 1] < .03, .4, 1)
def ao(P, N):
    s = np.ones(len(P))
    for h, w in ((.010, .8), (.025, .9), (.05, .7)): s -= w * .42 * np.clip(h - body0(P + N * h), 0, h) / h
    return .4 + .6 * np.clip(s, 0, 1)
parts = {}
def add(mat, P, N, T, C, WT, F=None):
    g = parts.setdefault(mat, [[] for _ in range(6)]); b = sum(map(len, g[0])); [g[i].append(x) for i, x in enumerate((P, N, C, WT, T + b, np.zeros(len(P)) if F is None else F))]; print(mat, len(P), len(T), flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bb = [(-.085, -.001, -.255), (.085, .385, .435 if CAT else .255)]
for face in (True, False):   # 얼굴은 더 촘촘하게. 고양이는 줄무늬가 번지지 않게 점을 고르게 두고, 푸들은 곱슬 덩어리에 점을 몰아 줘요
    step = (.0026 if face else .0043) if CAT else .0017; v, t = grid(body, *bb, step); w = (v[t].mean(1) - H) @ V(0, .55, -.83) + (.022 if CAT else .034); part = t[w > -.002] if face else t[w < .002]
    P, N, T = thin(body, v, part, len(part) if CAT else 13000 if face else 20000); add('fur', P, N, T, color(P) * ao(P, N)[:, None], weights(P), fur(P))
# ---- 눈·코·수염 ----
def iris(a, b):
    if CAT: r = np.hypot(a, b); c = mix(np.tile(lin(0xd9c65a), (len(a), 1)), lin(0x6f9a4a), sst(.25, .75, r)); c = mix(c, lin(0x2c2a18), sst(.76, .88, r)); return mix(c, lin(0x060505), sst(1.15, .88, np.sqrt((a / .30) ** 2 + (b / .62) ** 2)))
    r = np.hypot(a, b); return mix(mix(np.tile(lin(0x2c190f), (len(a), 1)), lin(0x0c0706), sst(.55, .8, r)), lin(0x050404), sst(.55, .42, r))
for s, n in ((1, 'R'), (-1, 'L')):
    e = EYE * V(s, 1, 1) + H; ax = V(s * (.20 if CAT else .30), .03, -1); add('eye', *(lambda P, N, T, C: (P, N, T, C, one('head')(P)))(*dome(e, ER, ax, 1.45, 16, 28, iris)))
    for o, r in (((-.30, .42, 1), .0021 if CAT else .0017), ((.34, -.36, 1), .0009)):   # 눈빛
        a = ax / np.linalg.norm(ax); d = a + V(o[0], o[1], 0) * .85; d /= np.linalg.norm(d); P, N, T, C = dome(e + d * (ER - r * .72), r, d, 1.5, 3, 10, lambda a, b: np.ones((len(a), 3))); add('glint', P, N, T, C, one('head')(P))
    P, N, T, C = dome(e, ER + .0011, V(s * .30, .98, .05), 1.50, 7, 20, lambda a, b: np.tile(GREY * .75 if CAT else DEEP * .8, (len(a), 1))); add('skin', P, N, T, C, one('lid' + n)(P))   # 눈꺼풀
def nose(p):
    u = p - H; q = mir(p) - H
    if CAT: d = smin(ell(q, (.0026, -.0042, -.0508), (.0036, .0026, .0034)), ell(u, (0, -.0066, -.0514), (.0024, .0026, .0028)), .003); return smax(d, -ell(q, (.0030, -.0052, -.0546), (.0010, .0008, .0016)), .0006)
    d = smin(ell(u, (0, -.0030, -.0740), (.0098, .0066, .0070)), ell(u, (0, -.0080, -.0745), (.0050, .0050, .0055)), .004); return smax(d, -ell(q, (.0044, -.0045, -.0812), (.0019, .0015, .0026)), .001)
lo, hi = (H + V(-.011, -.014, -.060), H + V(.011, .002, -.044)) if CAT else (H + V(-.014, -.018, -.085), H + V(.014, .007, -.062))
v, t = grid(nose, lo, hi, .0006); P, N, T = thin(nose, v, t, 900); add('nose', P, N, T, np.tile(lin(0xd98e86) if CAT else lin(0x1c1614), (len(P), 1)), one('head')(P))
def front(x, y, f=headf):
    z = np.linspace(-.10, .0, 1200); d = f(H + np.stack([np.full(1200, x), np.full(1200, y), z], 1)); return z[np.argmax(d < 0)]
for s in (1, -1):   # 입
    M = [(0, -.0092), (.0004, -.0120), (.0030, -.0158), (.0068, -.0170), (.0100, -.0155)] if CAT else [(0, -.0125), (.0005, -.0190), (.0040, -.0235), (.0095, -.0245), (.0150, -.0215)]
    P, N, T = tube([H + V(x * s, y, front(x, y, headf if CAT else body) - (.0004 if CAT else .0020)) for x, y in M], [.0006, .0007, .0008, .0007, .0003] if CAT else [.0011, .0013, .0014, .0012, .0005]); add('skin', P, N, T, np.tile(lin(0x6b4a44) if CAT else lin(0x2a1a14), (len(P), 1)), one('head')(P))
    if CAT:
        for y0, dy, L in ((-.0095, .010, .046), (-.0120, .001, .050), (-.0145, -.009, .046), (-.0108, .005, .038)):
            z0 = front(.0125, y0); a = H + V(.0125 * s, y0, z0 + .001); b = H + V((.0125 + L) * s, y0 + dy - .004, z0 + .016); m = (a + b) / 2 + V(0, .004, -.004); P, N, T = tube([a, (a + m) / 2 + V(0, .0012, -.0012), m, (m + b) / 2 + V(0, .0012, -.0012), b], [.00045, .00042, .00036, .00028, .0001], 4); add('skin', P, N, T, np.ones((len(P), 3)) * .92, one('head')(P))
if not CAT:   # 목줄과 방울
    a, n = V(0, .250, -.108), V(0, .78, -.62); n /= np.linalg.norm(n); s = V(1, 0, 0); u = np.cross(n, s)
    def ring(p): d = p - a; h = d @ n; r = np.hypot(d @ s, d @ u); return np.hypot(np.maximum(np.abs(r - .0500) - .0012, 0), np.maximum(np.abs(h) - .0042, 0)) - .0011
    v, t = grid(ring, a - .062, a + .062, .0012); P, N, T = thin(ring, v, t, 2200); add('skin', P, N, T, np.tile(lin(0x6f8a6a), (len(P), 1)), one('neck')(P))
# ---- 묶기 ----
buf, HD = bytearray(), {'bones': [[n, p, [round(float(x), 5) for x in v]] for n, p, v in BONES], 'parts': []}
def put(a):
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); return o
lo, hi = V(9, 9, 9), V(-9, -9, -9)
for mat, g in parts.items():
    P, N, C, WT, T, F = [np.concatenate(x) for x in g]; top = np.argsort(-WT, axis=1)[:, :4]; w = np.take_along_axis(WT, top, 1); w = w / w.sum(1, keepdims=True); wi = np.round(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1); s = float(np.abs(P).max()); assert len(P) < 65536
    lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0)); HD['parts'].append([mat, len(P), T.size, round(s, 6), put(np.round(P / s * 32767).astype('<i2')), put(np.round(N * 127).astype('i1')), put(np.round(np.clip(C, 0, 1) ** .5 * 255).astype('u1')), put(top.astype('u1')), put(wi.astype('u1')), put(T.astype('<u2')), put(np.round(F * 1e4).clip(0, 255).astype('u1'))])
h = json.dumps(HD, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(OUT, 'wb').write(b'MSP1' + np.uint32(len(h)).tobytes() + h + bytes(buf)); print('size', lo.round(3), hi.round(3), 'KB', (len(h) + len(buf)) // 1024)
