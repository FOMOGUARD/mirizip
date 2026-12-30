# '화보처럼 찍기'에서만 쓰는 정밀 모델 만들기 (Blender 5, 배경 실행)
#   python -I photo.py <만들 폴더> <kit.py 경로> <화분 잎 glb(없으면 -)> [모델 이름 ...]
# kit.py의 모양·치수를 그대로 쓰되, 쿠션은 천에 바람을 넣는 시뮬레이션으로 주름을 만들고 둥근 모서리를 더 촘촘하게 해요.
# 크기가 kit.py와 같아서 화면에 놓인 가구 자리에 그대로 바꿔 끼울 수 있어요. 결과는 pack.py가 photo.bin으로 묶어요.
import sys
_out, _kit, _leaf, _only = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
sys.argv = [sys.argv[0], _out] + _only
_src = open(_kit).read(); _head, _run = _src.split("os.makedirs(OUT, exist_ok=True)\n")
_head = _head.replace("for i in range(len(p)):", "ao[:] = 1\n        for i in ():")   # 사진에서는 빛을 직접 계산하니 구석 그늘을 색에 굽지 않아요
_head = _head.replace("rec.append((co[vi], nr[lt], role, col))", "rec.append((co[vi], nr[lt], role, col)); _uv(me, lt, role)").replace("np.zeros(2); UV += off", "np.zeros(2); UV += off; UV = LUV.pop(0) if role == 'phleaf' else _round(P, UV) if 'wood' in role else UV")   # 잎은 원래 질감 좌표를 써요
LUV = []
def _round(P, UV):   # 둥근 기둥은 나뭇결이 위아래로 이어지게 둘러 붙여요
    c = (P.max(0) + P.min(0)) / 2; e = (P.max(0) - P.min(0)) / 2 + 1e-9; q = (P - c) / e; rr = np.hypot(q[:, 0], q[:, 1])
    if rr.min() < .72 or e[2] < .05: return UV
    a = np.arctan2(q[:, 1], q[:, 0]).reshape(-1, 3); a = np.where(a - a[:, :1] > np.pi, a - 2 * np.pi, a); a = np.where(a - a[:, :1] < -np.pi, a + 2 * np.pi, a)
    return np.stack([P[:, 2], a.ravel() * (e[0] + e[1]) / 2], 1)
def _uv(me, lt, role):
    if role == 'phleaf': a = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', a); LUV.append(a.reshape(-1, 2)[lt])
exec(_head)
_seg = lambda n: max(n, int(n * 2.2))
_lathe, _tube, _slab, _box, _puff = lathe, tube, slab, box, puff
def lathe(prof, x, y, z, role, col=0xffffff, seg=24, flute=0, fd=.0, sx=1, sy=1): return _lathe(prof, x, y, z, role, col, _seg(seg), flute, fd, sx, sy)
def tube(pts, r, role, col=0xffffff, seg=8, r2=None, smooth=6, flat=1): return _tube(pts, r, role, col, max(12, seg) if r > .004 else seg, r2, smooth * 2 if len(pts) > 2 else smooth, flat)
def slab(w, d, h, x, y, z, role, col=0xffffff, cr=.06, r=.008, cseg=5, rseg=2): return _slab(w, d, h, x, y, z, role, col, cr, r, cseg * 3, rseg + 2)
def box(w, d, h, x, y, z, role, col=0xffffff, r=.008, seg=2, rot=None): return _box(w, d, h, x, y, z, role, col, r, seg + 1 if r else seg, rot)
def soft(w, d, h, M, role, col, press=2.2, grow=.05, n=(26, 24, 7), r=.035, seam=True, seed=0, frames=26, pipe=True):
    """바람을 넣어 부풀린 쿠션: 위아래 박음질 선은 고정하고 나머지 천이 부풀며 잔주름이 져요"""
    o = _puff(w, d, h, 0, 0, -h / 2, role, col, crown=.004, r=r, n=n, wr=.0025, seed=seed); PARTS.pop(); me = o.data; nx, ny, nz = n
    vg = o.vertex_groups.new(name='p'); zt = h / 2 - r * .3; loops = {1: [], -1: []}
    for v in me.vertices:
        c = v.co; edge = min(w / 2 - abs(c.x), d / 2 - abs(c.y)); s = 1 if c.z > 0 else -1
        if abs(abs(c.z) - zt) < h * .16 and edge < r * .8: vg.add([v.index], .75, 'REPLACE'); loops[s].append(c.copy())
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = 5; s.mass = .25; s.bending_stiffness = .12; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 8; s.air_damping = 4
    s.use_pressure = True; s.uniform_pressure_force = press; s.shrink_min = -grow; s.vertex_group_mass = 'p' if seam else ''; s.pin_stiffness = 6; s.effector_weights.gravity = .12; m.point_cache.frame_end = frames
    sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); q = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = q; sc.frame_set(1); q.shade_smooth()
    # 너무 부풀면 옆 쿠션을 뚫으니 살짝 눌러요
    for v in q.vertices: v.co.x = math.copysign(min(abs(v.co.x), w / 2 + .012), v.co.x); v.co.y = math.copysign(min(abs(v.co.y), d / 2 + .016), v.co.y); v.co.z += .0015 * noise.noise(v.co * 24 + Vector((seed, 0, 0)))
    q.transform(M); reg(o, role, col)
    if pipe:
        for s in (1, -1):
            a = [(math.atan2(c.y / d, c.x / w), c) for c in loops[s]]
            if len(a) < 12: continue
            pts = []; cr = r * 1.1
            for cx, cy, a0 in ((w / 2 - cr, d / 2 - cr, 0), (-w / 2 + cr, d / 2 - cr, 90), (-w / 2 + cr, -d / 2 + cr, 180), (w / 2 - cr, -d / 2 + cr, 270)):
                for k in range(4): t = math.radians(a0 + 30 * k); pts.append(M @ Vector((cx + (cr + .004) * math.cos(t), cy + (cr + .004) * math.sin(t), s * zt)))
            pts.append(pts[0]); _tube(pts, .0042, role, col, 6, None, 3)
    return o
def pillow(w, d, x, y, z, role, col, rx=0, rz=0, fat=1, n=12):
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X'); N = 28; vs, fs, ids = [], [], {}
    def V(i, j, s):
        key = (i, j, 0 if i in (0, N) or j in (0, N) else s)
        if key not in ids: ids[key] = len(vs); a, b = 2 * i / N - 1, 2 * j / N - 1; vs.append((a * w * .53, b * d * .53, key[2] * (.012 + .03 * (1 - a * a) * (1 - b * b)) + .002 * noise.noise(Vector((i * .6 + x * 9, j * .6, key[2] * 3)))))
        return ids[key]
    for i in range(N):
        for j in range(N): fs.append((V(i, j, 1), V(i + 1, j, 1), V(i + 1, j + 1, 1), V(i, j + 1, 1))); fs.append((V(i, j, -1), V(i, j + 1, -1), V(i + 1, j + 1, -1), V(i + 1, j, -1)))
    o = newobj(vs, fs, role, col); PARTS.pop(); m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = 6; s.mass = .2; s.bending_stiffness = .05; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 5; s.air_damping = 3
    s.use_pressure = True; s.uniform_pressure_force = 4.2 * fat; s.effector_weights.gravity = 0; m.point_cache.frame_end = 34; sc = bpy.context.scene
    for f in range(1, 35): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); q = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = q; sc.frame_set(1); q.shade_smooth()
    P = np.array([v.co[:] for v in q.vertices]); c = P.mean(0); k = min(w / np.ptp(P[:, 0]), d / np.ptp(P[:, 1]))
    # 솔기가 톱니처럼 울지 않게 가장자리를 고르게 펴요
    ring = [ids[(i, 0, 0)] for i in range(N)] + [ids[(N, j, 0)] for j in range(N)] + [ids[(i, N, 0)] for i in range(N, 0, -1)] + [ids[(0, j, 0)] for j in range(N, 0, -1)]
    for _ in range(10): A = P[ring]; B = (np.roll(A, 1, 0) + np.roll(A, -1, 0)) / 2; B[[0, N, 2 * N, 3 * N]] = A[[0, N, 2 * N, 3 * N]]; P[ring] = A * .4 + B * .6
    E = np.array([e.vertices[:] for e in q.edges]); rs = set(ring); inn = np.array([i not in rs for i in range(len(P))])
    for _ in range(2): S = np.zeros_like(P); n_ = np.zeros(len(P)); np.add.at(S, E[:, 0], P[E[:, 1]]); np.add.at(S, E[:, 1], P[E[:, 0]]); np.add.at(n_, E.ravel(), 1); S /= n_[:, None]; P[inn] = P[inn] * .5 + S[inn] * .5
    for v in q.vertices: v.co = P[v.index]
    for v in q.vertices: v.co = (v.co - Vector(c)) * k; v.co.z *= min(1, .2 * fat / max(1e-3, np.ptp(P[:, 2]) * k))
    q.transform(M); return reg(o, role, col)
def throw(arm_x, w, d, zt, col):
    """소파 팔걸이에 걸친 담요: 천을 떨어뜨려 걸쳐요"""
    sc = bpy.context.scene; cols = []
    g = grid(1.25, .46, 104, 38, arm_x - .12, -d * .16, zt + .05, 'knit', col); PARTS.pop()
    for o in list(sc.collection.objects):
        if o is not g and o.type == 'MESH': cols.append(o)
    fl = _box(4, 4, .02, 0, 0, -.02, 'x'); PARTS.pop(); cols.append(fl)
    cloth_run(g, 70, cols, q=7, bend=.35, thick=.008, mass=.35); bpy.data.objects.remove(fl)
    s = g.modifiers.new('s', 'SOLIDIFY'); s.thickness = .007; s.offset = 1; apply(g); g.data.shade_smooth(); reg(g, 'knit', col)
def arm(aw, d, x, y, k): _puff(aw, d, .47, x, y, .095, 'Tfab', 0xffffff, crown=.012, r=.05, n=(10, 26, 16), wr=.0022, seed=k)
def sofa(w, d, h, n, pil=True, ends=(1, 1)):
    aw = .17; leg4(w - .06, d - .06, .1, .07, .02, .014, 'Dwood', 0xa98660, .0)
    _box(w - .03, d - .05, .17, 0, .01, .085, 'Tfab', r=.04, seg=6); T = Matrix.Translation
    for k, a in enumerate((-1, 1)): arm(aw, d, a * (w / 2 - aw / 2), 0, k)
    _box(w - aw * 2 + .02, .16, h - .22, 0, d / 2 - .09, .1, 'Tfab', r=.06, seg=6); iw = w - aw * 2; c = iw / n
    for k in range(n):
        x = -iw / 2 + c * (k + .5); soft(c - .01, d - .2, .19, T((x, -.085, .34)), 'Tfab', 0xffffff, press=2.4, grow=.045, seed=k + 3, n=(24, 24, 6))
        soft(c - .014, h - .39, .2, T((x, d / 2 - .235, .405 + (h - .4) / 2)) @ Matrix.Rotation(math.pi / 2 + .16, 4, 'X'), 'Tfab', 0xffffff, press=3.0, grow=.07, r=.085, pipe=False, seed=k + 9, n=(24, 20, 7))
    if pil:
        pillow(.48, .46, -iw / 2 + .24, d / 2 - .45, .635, 'fab', 0xf3ebdc, rx=1.1, rz=-.22); pillow(.42, .4, -iw / 2 + .5, d / 2 - .52, .605, 'fab', 0xd0b48c, rx=1.0, rz=.12)
        if n > 2: pillow(.46, .44, iw / 2 - .25, d / 2 - .45, .625, 'fab', 0xf3ebdc, rx=1.1, rz=.2)
        throw(w / 2 - aw / 2, w, d, .6, 0xe9dcc6)
def lsofa(w, d, h):
    sd, cw, aw = .95, .95, .17; y0 = d / 2 - sd / 2; T = Matrix.Translation
    for x, y in ((-w / 2 + .09, d / 2 - .09), (w / 2 - .09, d / 2 - .09), (-w / 2 + .09, d / 2 - sd + .09), (w / 2 - .09, -d / 2 + .09), (w / 2 - cw + .09, -d / 2 + .09)): tube([(x, y, 0), (x, y, .1)], .014, 'Dwood', 0xa98660, 8, .02)
    _box(w - .03, sd - .05, .17, 0, y0 + .01, .085, 'Tfab', r=.04, seg=6); _box(cw - .03, d - sd + .1, .17, w / 2 - cw / 2, -d / 2 + (d - sd) / 2 + .05, .085, 'Tfab', r=.04, seg=6)
    arm(aw, sd, -w / 2 + aw / 2, y0, 0); arm(aw, d, w / 2 - aw / 2, 0, 2)
    _box(w - aw * 2 + .02, .16, h - .22, 0, d / 2 - .09, .1, 'Tfab', r=.06, seg=6); iw = w - aw * 2; c1 = cw - aw; c = (iw - c1) / 2
    for k in range(3):
        cc = c if k < 2 else c1; x = -iw / 2 + c * (k + .5) if k < 2 else iw / 2 - c1 / 2
        if k < 2: soft(c - .01, sd - .2, .19, T((x, y0 - .085, .34)), 'Tfab', 0xffffff, press=2.4, grow=.045, seed=k, n=(24, 24, 6))
        else: soft(c1 - .01, d - .2, .19, T((x, -.085, .34)), 'Tfab', 0xffffff, press=2.4, grow=.045, seed=5, n=(24, 38, 6))
        soft(cc - .014, h - .39, .2, T((x, d / 2 - .235, .405 + (h - .4) / 2)) @ Matrix.Rotation(math.pi / 2 + .16, 4, 'X'), 'Tfab', 0xffffff, press=3.0, grow=.07, r=.085, pipe=False, seed=k + 9, n=(24, 20, 7))
    pillow(.48, .46, -iw / 2 + .24, d / 2 - .45, .635, 'fab', 0xf3ebdc, rx=1.1, rz=-.22); pillow(.42, .4, -iw / 2 + .5, d / 2 - .52, .605, 'fab', 0xd0b48c, rx=1.0, rz=.12)
def coffee(w, d, h, _c=coffee):
    global lathe; keep = lathe
    lathe = lambda prof, *a, **k: keep([(p[0], .001 if p[1] == .02 and k.get('flute') else p[1]) for p in prof], *a, **k)   # 홈 판을 바닥까지 내려 떠 보이지 않게
    try: _c(w, d, h)
    finally: lathe = keep
def chair(w, d, h, _c=chair):
    global puff
    puff = lambda W, D, H_, x, y, z, role, col=0xffffff, **k: soft(W, D, H_, Matrix.Translation((x, y, z + H_ / 2)), role, col, press=1.0, grow=.012, r=.024, n=(24, 24, 5), frames=20, pipe=False)
    _c(w, d, h); puff = _puff
# ---------- 화분·꽃병: 실제 잎을 찍어 만든 CC0 모델(Poly Haven potted_plant_01)의 잎만 써요 ----------
def foliage(M, role='phleaf', part=None):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=_leaf); new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'MESH' and o.name.split('.')[0].endswith(('leaves', 'stem')):
            o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.parent = None; o.data.transform(M); r = role if 'leaves' in o.name else 'leaf'; reg(o, r, 0xffffff if r == role else 0x6d7f45)
        else: bpy.data.objects.remove(o)
def ficus(w, d, h, seed=1):
    ph = h * .27; r = min(w, d) * .33
    lathe([(r * .7, 0), (r * .74, .004), (r * .93, ph * .5), (r, ph - .004), (r - .004, ph), (r - .012, ph - .003), (r - .016, ph * .9)], 0, 0, 0, 'matte', 0xeae5da, 40); lathe([(r * .97, 0), (r * .5, .008), (.002, .012)], 0, 0, ph * .86, 'matte', 0x4a3a2c, 30)
    k = (h - ph * .8) / .86; foliage(Matrix.Translation((0, 0, ph * .8)) @ Matrix.Diagonal((k * .95, k * .95, k, 1)) @ Matrix.Translation((0, 0, -.47)))
def flowers(x, y, z, s=1, vc=0xf6f1e8, **k):
    lathe([(.034, 0), (.05, .006), (.066, .04), (.068, .075), (.052, .115), (.027, .15), (.022, .17), (.026, .182), (.022, .181), (.018, .165)], x, y, z, 'gloss', 0xf1ece2, 40)
    for a, t, q in ((.3, .34, .36), (2.3, .5, .32), (4.4, .42, .38)): foliage(Matrix.Translation((x, y, z + .16)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(t, 4, 'X') @ Matrix.Diagonal((q, q, q * 1.05, 1)) @ Matrix.Translation((0, 0, -.62)))
# ---------- 크리스마스 트리: 바늘잎을 하나하나 심어요 ----------
def xtree(w, d, h):
    rnd = random.Random(11); R = w / 2; z0 = h * .11
    lathe([(.1, 0), (.12, .01), (.135, h * .1), (.125, h * .11), (.12, h * .1)], 0, 0, .01, 'matte', 0xd9c7a8, 32); lathe([(R * .62, 0), (R * .6, .008), (.1, .02)], 0, 0, 0, 'fab', 0xf3ebdc, 36); tube([(0, 0, .05), (0, 0, h * .93)], .016, 'matte', 0x5b4430, 8, .004)
    V, F = [[], [], []], [[], [], []]; TW, TF = [], []; tips = []
    def needles(a, b, dens, L0):
        n = max(3, int((b - a).length * dens)); ax = (b - a).normalized(); s = ax.orthogonal().normalized(); u = ax.cross(s)
        for i in range(n):
            t = (i + rnd.random()) / n; p = a.lerp(b, t); an = i * 2.4 + rnd.uniform(-.4, .4); out = s * math.cos(an) + u * math.sin(an); L = L0 * rnd.uniform(.75, 1.15) * (1 - .3 * t); q = p + (ax * .75 + out * .66 + Vector((0, 0, .08))) * L; sd = ax.cross(out).normalized() * .0019; c = rnd.randrange(3); m = len(V[c]); V[c] += [p - sd, p + sd, q]; F[c].append((m, m + 1, m + 2))
    lv = 27
    for i in range(lv):
        t = i / (lv - 1); z = z0 + (h * .93 - z0) * t; rr = (R - .012) * (1 - t) ** .9 + .03; n = max(6, int(10 * (1 - t) + 5))
        for k in range(n):
            a = 2 * math.pi * (k + (i % 2) * .5) / n + rnd.uniform(-.14, .14); L = rr * rnd.uniform(.88, 1); u = Vector((math.cos(a), math.sin(a), 0)); sd = Vector((-u.y, u.x, 0)); b = Vector((0, 0, z + .035)); pt = lambda s: b + u * L * s + Vector((0, 0, (.16 * s - .34 * s * s) * L + .012 * math.sin(k * 2.7 + i)))
            N = 5; P = [pt(j / N) for j in range(N + 1)]
            for j in range(N): needles(P[j], P[j + 1], 290, .034)
            m = len(TW); TW += [P[0] - sd * .003, P[0] + sd * .003, P[-1]]; TF.append((m, m + 1, m + 2))
            for j in range(1, N + 1):
                for sg in ((-1, 1) if t < .8 or j < 4 else ()):
                    LL = L * .34 * (1.15 - j / N * .7) + .015; q = P[j] + (u * .62 + sd * sg * .78).normalized() * LL - Vector((0, 0, .12 * LL)); needles(P[j], q, 270, .029)
            tips.append((P[-1], u, t, i, k))
    for c in range(3): newobj(V[c], F[c], 'needle', (0x35573a, 0x47704a, 0x2a4a31)[c], smooth=False)
    newobj(TW, TF, 'matte', 0x5b4430, smooth=False)
    for p, u, t, i, k in tips:
        if (i + k * 2) % 5 == 0 and t < .93: rb = .02 * (1 - t * .35); _lathe([(.0005, -rb)] + [(rb * math.cos(e), rb * math.sin(e)) for e in np.linspace(-1.4, 1.4, 11)] + [(.0005, rb)], p.x - u.x * .02, p.y - u.y * .02, p.z - .03, 'ornament', (0xb23a30, 0xd2a24a, 0xf0e6d6)[(k + i) % 3], 16)
        elif (i + k) % 2: ball(.0042, p.x, p.y, p.z + .004, 'glow', 0xffd890, 1)
    pts = []
    for k in range(10): a = math.pi / 2 + k * math.pi / 5; r = .05 if k % 2 == 0 else .021; pts.append((math.cos(a) * r, math.sin(a) * r))
    vs = [(p[0], 0, h - .05 + p[1]) for p in pts] + [(0, -.014, h - .05), (0, .014, h - .05)]; newobj(vs, [f for i in range(10) for f in ((i, (i + 1) % 10, 10), ((i + 1) % 10, i, 11))], 'metal', 0xe3b24a, smooth=False)
    for x, y, s, c, r in ((-R * .55, -R * .55, .13, 0xb9c3ab, 0xf3ead9), (-R * .16, -R * .78, .1, 0xe0c3ae, 0xa8382c)): box(s, s, s * .8, x, y, 0, 'matte', c, r=.003); box(s * 1.01, s * .14, s * .81, x, y, 0, 'fab', r, r=.002); box(s * .14, s * 1.01, s * .81, x, y, 0, 'fab', r, r=.002)
def tvset(w, d, h):   # 꺼진 화면: 방이 비치는 검은 유리
    ph = min(h - .06, w * .58); box(w, .02, ph, 0, 0, h - ph, 'gloss', 0x17181a, r=.004); box(w - .012, .002, ph - .014, 0, -.0112, h - ph + .007, 'black', 0x08090a, r=0); box(.05, .02, h - ph + .1, 0, .015, .01, 'gloss', 0x1c1d1f, r=.003); slab(w * .3, d, .008, 0, 0, 0, 'gloss', 0x1c1d1f, cr=.05, r=.003)
def rug(w, d, h): slab(w, d, .012, 0, 0, 0, 'Trug', cr=.02, r=.005, cseg=2, rseg=2)
_ball = ball
def ball(r, x, y, z, role, col=0xffffff, sub=2, sc=(1, 1, 1), rough=0, seed=0): return _ball(r, x, y, z, role, col, max(sub, 4) if r > .02 else sub, sc, rough, seed)
KIT.update({'lsofa': (2.5, 1.6, .85, lsofa), 'chair': (.45, .5, .8, chair), 'plant': (.55, .55, 1.15, ficus), 'xtree': (.75, .75, 1.4, xtree), 'tvset': (1.25, .24, .78, tvset), 'rug': (2.0, 1.4, .012, rug)})
for k in ('stroller', 'fridge1', 'fridge2', 'fridge4', 'washer', 'office'): KIT.pop(k, None)   # 거실 사진에 드물고 지금 모양으로 충분해요
exec("os.makedirs(OUT, exist_ok=True)\n" + _run)
