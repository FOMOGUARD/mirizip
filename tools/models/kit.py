# 미리쏙 가구·소품 모델 만들기 (Blender 5, 배경 실행)
#   python -I kit.py <만들 폴더> [모델 이름 ...]
# 모양은 모두 여기 있는 코드로 직접 만들어요(외부 모델 없음). 이불은 천 시뮬레이션으로 주름을 만들어요.
# 좌표: 바닥 가운데가 원점, 앞면은 -y (화면에서는 +z). 단위 m. 결과는 pack.py가 kit.bin 하나로 묶어요.
import bpy, sys, math, random, os
import numpy as np
from mathutils import Vector, Matrix, noise
OUT = sys.argv[1]; ONLY = sys.argv[2:]
PARTS = []          # 지금 만드는 모델의 부품 (object, role, color, uvscale)
def lin(c):
    r = [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in r]
def reg(o, role, col=0xffffff): PARTS.append((o, role, lin(col))); return o
def newobj(verts, faces, role, col=0xffffff, smooth=True):
    m = bpy.data.meshes.new('m'); m.from_pydata(verts, [], faces); m.update()
    o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o)
    if smooth: m.shade_smooth()
    return reg(o, role, col)
def act(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply(o):
    act(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def wn(o): m = o.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 80
def box(w, d, h, x, y, z, role, col=0xffffff, r=.008, seg=2, rot=None):
    """z = 아래면 높이"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); o = bpy.context.object
    o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if r: b = o.modifiers.new('b', 'BEVEL'); b.width = min(r, min(w, d, h) * .49); b.segments = seg; b.limit_method = 'NONE'
    o.data.shade_smooth(); wn(o); apply(o)
    if rot: o.data.transform(Matrix.Rotation(rot[1], 4, rot[0]))
    o.data.transform(Matrix.Translation((x, y, z + h / 2))); return reg(o, role, col)
def slab(w, d, h, x, y, z, role, col=0xffffff, cr=.06, r=.008, cseg=5, rseg=2):
    """모서리가 둥근 판: 위에서 본 모서리 반지름 cr"""
    pts = []; cr = min(cr, w / 2 - .001, d / 2 - .001)
    for cx, cy, a0 in ((w / 2 - cr, d / 2 - cr, 0), (-w / 2 + cr, d / 2 - cr, 90), (-w / 2 + cr, -d / 2 + cr, 180), (w / 2 - cr, -d / 2 + cr, 270)):
        for k in range(cseg + 1): a = math.radians(a0 + 90 * k / cseg); pts.append((cx + cr * math.cos(a), cy + cr * math.sin(a)))
    return prism(pts, h, x, y, z, role, col, r, rseg)
def prism(pts, h, x, y, z, role, col=0xffffff, r=.008, rseg=2):
    n = len(pts); prof = [(0, 0)]   # (안쪽으로 들어간 거리, 높이)
    if r:
        r = min(r, h / 2 - 1e-4); prof = [(r * (1 - math.sin(math.pi / 2 * k / rseg)), r * (1 - math.cos(math.pi / 2 * k / rseg))) for k in range(rseg + 1)]
    prof = prof + [(a, h - b) for a, b in reversed(prof)]
    P = np.array(pts); nx = np.roll(P, -1, 0) - np.roll(P, 1, 0); nx = np.stack([nx[:, 1], -nx[:, 0]], 1); nx /= np.linalg.norm(nx, axis=1)[:, None]
    vs, fs = [], []
    for a, b in prof: Q = P - nx * a; vs += [(x + p[0], y + p[1], z + b) for p in Q]
    for j in range(len(prof) - 1):
        for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    fs.append(tuple(reversed(range(n)))); fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n)))
    o = newobj(vs, fs, role, col); wn(o); apply(o); return o
def lathe(prof, x, y, z, role, col=0xffffff, seg=24, flute=0, fd=.0, sx=1, sy=1):
    """prof: [(반지름, 높이)...] 아래→위. flute = 세로 홈 개수"""
    vs, fs = [], []; n = seg if not flute else flute * 4
    for r, h in prof:
        for i in range(n):
            a = 2 * math.pi * i / n; rr = r - (fd * (0, .35, 1, .35)[i % 4] if flute else 0); vs.append((x + rr * math.cos(a) * sx, y + rr * math.sin(a) * sy, z + h))
    for j in range(len(prof) - 1):
        for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    if prof[0][0] > 1e-3: fs.append(tuple(reversed(range(n))))
    if prof[-1][0] > 1e-3: fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n)))
    o = newobj(vs, fs, role, col); m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = math.radians(38); apply(o); return o
def tube(pts, r, role, col=0xffffff, seg=8, r2=None, smooth=6, flat=1):
    """점들을 지나는 부드러운 막대. r→r2로 가늘어져요. flat<1이면 납작하게"""
    P = [Vector(p) for p in pts]; Q = []
    if len(P) > 2:
        for i in range(len(P) - 1):
            p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
            for k in range(smooth): t = k / smooth; Q.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        Q.append(P[-1])
    else: Q = P
    vs, fs = [], []; n = len(Q); s = None
    for i, q in enumerate(Q):
        t = (Q[min(i + 1, n - 1)] - Q[max(i - 1, 0)]).normalized()
        s = (t.orthogonal() if s is None else s - t * s.dot(t)).normalized(); u = s.cross(t); R = r + ((r2 if r2 is not None else r) - r) * i / (n - 1)
        for k in range(seg): a = 2 * math.pi * k / seg; vs.append(q + s * R * math.cos(a) * flat + u * R * math.sin(a))
    for i in range(n - 1):
        for k in range(seg): l = (k + 1) % seg; fs.append((i * seg + k, i * seg + l, (i + 1) * seg + l, (i + 1) * seg + k))
    fs.append(tuple(reversed(range(seg)))); fs.append(tuple(range((n - 1) * seg, n * seg)))
    o = newobj(vs, fs, role, col); m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = math.radians(50); apply(o)
    act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
def ball(r, x, y, z, role, col=0xffffff, sub=2, sc=(1, 1, 1), rough=0, seed=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.object
    for v in o.data.vertices:
        k = 1 + rough * noise.noise(v.co * 3.1 + Vector((seed, 0, 0))); v.co = Vector((v.co.x * r * sc[0] * k + x, v.co.y * r * sc[1] * k + y, v.co.z * r * sc[2] * k + z))
    o.data.shade_smooth(); return reg(o, role, col)
def puff(w, d, h, x, y, z, role, col=0xffffff, crown=.03, r=.05, n=(9, 9, 4), wr=.004, seed=0, rot=None):
    """폭신한 쿠션: 둥근 상자 + 가운데가 부푼 면 + 잔주름. 이음매 줄(파이핑) 자리는 살짝 들어가요"""
    vs, idx, fs = [], {}, []; nx, ny, nz = n; H = Vector((w / 2, d / 2, h / 2)); r = min(r, w / 2.02, d / 2.02, h / 2.02)
    def V(i, j, k):
        key = (i, j, k)
        if key in idx: return idx[key]
        s = Vector((math.sin(math.pi / 2 * (2 * i / nx - 1)) * .35 + (2 * i / nx - 1) * .65, math.sin(math.pi / 2 * (2 * j / ny - 1)) * .35 + (2 * j / ny - 1) * .65, 2 * k / nz - 1))
        p = Vector((s.x * H.x, s.y * H.y, s.z * H.z)); q = Vector([max(-(H[a] - r), min(H[a] - r, p[a])) for a in range(3)]); e = p - q
        if e.length > 1e-6: p = q + e.normalized() * r
        cx, cy, cz = (1 - s.x ** 2), (1 - s.y ** 2), (1 - s.z ** 2)
        p.z += (crown if s.z > 0 else -crown * .3) * abs(s.z) * (cx * cy) ** .6; p.y += math.copysign(crown * .6, s.y) * abs(s.y) ** 3 * (cx * cz) ** .6; p.x += math.copysign(crown * .5, s.x) * abs(s.x) ** 3 * (cy * cz) ** .6
        w1 = noise.noise(Vector((p.x * 7 + seed * 3.7, p.y * 7, p.z * 5))) + .5 * noise.noise(Vector((p.x * 17, p.y * 15 + seed, p.z * 11))); nrm = (p - q * .8).normalized(); p += nrm * w1 * wr
        idx[key] = len(vs); vs.append(p); return idx[key]
    for i in range(nx):
        for j in range(ny): fs.append((V(i, j, nz), V(i + 1, j, nz), V(i + 1, j + 1, nz), V(i, j + 1, nz))); fs.append((V(i, j, 0), V(i, j + 1, 0), V(i + 1, j + 1, 0), V(i + 1, j, 0)))
    for i in range(nx):
        for k in range(nz): fs.append((V(i, 0, k), V(i + 1, 0, k), V(i + 1, 0, k + 1), V(i, 0, k + 1))); fs.append((V(i, ny, k), V(i, ny, k + 1), V(i + 1, ny, k + 1), V(i + 1, ny, k)))
    for j in range(ny):
        for k in range(nz): fs.append((V(0, j, k), V(0, j, k + 1), V(0, j + 1, k + 1), V(0, j + 1, k))); fs.append((V(nx, j, k), V(nx, j + 1, k), V(nx, j + 1, k + 1), V(nx, j, k + 1)))
    M = Matrix.Translation((x, y, z + h / 2))
    if rot: M = M @ Matrix.Rotation(rot[1], 4, rot[0])
    return newobj([M @ v for v in vs], fs, role, col)
def cloth_run(o, frames, colliders, q=6, mass=.3, bend=.5, pressure=None, shrink=0, thick=.006, selfc=False):
    sc = bpy.context.scene
    for c in colliders:
        if 'col' not in c.modifiers: m = c.modifiers.new('col', 'COLLISION'); c.collision.thickness_outer = thick; c.collision.cloth_friction = 12
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = q; s.mass = mass; s.bending_stiffness = bend; s.tension_stiffness = s.compression_stiffness = 12; s.shear_stiffness = 6; s.air_damping = 2
    if pressure: s.use_pressure = True; s.uniform_pressure_force = pressure
    s.shrink_min = shrink; m.collision_settings.distance_min = thick; m.collision_settings.use_self_collision = selfc; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; sc.frame_set(1); me.shade_smooth()
    for c in colliders:
        if 'col' in c.modifiers: c.modifiers.remove(c.modifiers['col'])
    return o
def grid(w, d, nx, ny, x, y, z, role, col):
    vs = [(x + w * (i / nx - .5), y + d * (j / ny - .5), z + .002 * noise.noise(Vector((i * .7, j * .7, 1)))) for j in range(ny + 1) for i in range(nx + 1)]
    return newobj(vs, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], role, col)
def pillow(w, d, x, y, z, role, col, rx=0, rz=0, fat=1, n=12):
    """베개·쿠션: 가운데가 통통하고 옆선은 살짝 들어가며 모서리가 뾰족한 자루 모양 (rx: 기울기, rz: 돌림)"""
    vs, fs, ids = [], [], {}; h = min(w, d) * .36 * fat; M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X')
    def V(i, j, s):
        key = (i, j, 0 if i in (0, n) or j in (0, n) else s)
        if key not in ids:
            a, b = math.sin(math.pi / 2 * (2 * i / n - 1)), math.sin(math.pi / 2 * (2 * j / n - 1)); ca, cb = 1 - a * a, 1 - b * b
            t = (ca * cb) ** .42; ids[key] = len(vs); q = Vector((a * w / 2 * (1 - .07 * cb), b * d / 2 * (1 - .07 * ca), key[2] * h / 2 * t))
            q.z += .10 * h * t * noise.noise(Vector((q.x * 9 + x * 5, q.y * 9 + y, key[2] * 2))) ; vs.append(M @ q)
        return ids[key]
    for i in range(n):
        for j in range(n): fs.append((V(i, j, 1), V(i + 1, j, 1), V(i + 1, j + 1, 1), V(i, j + 1, 1))); fs.append((V(i, j, -1), V(i, j + 1, -1), V(i + 1, j + 1, -1), V(i + 1, j, -1)))
    return newobj(vs, fs, role, col)
def layer(src, keep, off, role, col, edge=.012):
    """이미 있는 천 위에 한 겹 더 얹어요 (스로우 담요): keep(면 가운데)인 면만 살짝 띄워 복사"""
    me = src.data; idm, vs, fs = {}, [], []
    for p in me.polygons:
        if not keep(p.center): continue
        f = []
        for v in p.vertices:
            if v not in idm: idm[v] = len(vs); vs.append(me.vertices[v].co + me.vertices[v].normal * off)
            f.append(idm[v])
        fs.append(f)
    o = newobj(vs, fs, role, col); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = edge; s.offset = -1; s.use_rim_only = True; apply(o); o.data.shade_smooth(); return o
def dec(o, ratio): m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; apply(o); o.data.shade_smooth(); return o
def mirrorx(f): f(-1); f(1)
def leg4(w, d, h, inset, r1=.02, r2=.012, role='Twood', col=0xffffff, splay=.03, seg=8):
    for a in (-1, 1):
        for b in (-1, 1): x, y = a * (w / 2 - inset), b * (d / 2 - inset); tube([(x + a * splay, y + b * splay, 0), (x, y, h)], r2, role, col, seg, r1)
# ---------- 침대 ----------
def bed(w, d, h, single=False, duv=0xf4efe6, thr=0xc9b393, cush=0x8b9a72):
    y1 = d / 2
    box(w, .05, h - .06, 0, y1 - .025, .06, 'Twood', r=.02, seg=3)                                   # 헤드보드
    for a in (-1, 1): box(.035, d - .06, .16, a * (w / 2 - .0175), -.02, .12, 'Twood', r=.008); [box(.05, .05, .12, a * (w / 2 - .06), b * (d / 2 - .09), 0, 'Twood', r=.008) for b in (-1, 1)]
    box(w, .035, .2, 0, -d / 2 + .0175, .12, 'Twood', r=.012)
    mw, md = w - .075, d - .11; mt = box(mw, md, .24, 0, -.005, .2, 'fab', 0xf7f3ea, r=.05, seg=3)    # 매트리스
    # 이불: 매트리스 위에 떨어뜨려 옆으로 늘어뜨려요
    L = md * .76; g = grid(w + .44, L, 38 if not single else 28, 34, 0, -md / 2 + L / 2 - .1, .49, 'fab', duv)
    fl = box(w + 1, d + 1, .02, 0, 0, -.02, 'x'); PARTS.pop()
    side = box(w, d, .27, 0, 0, 0, 'x', r=.01); PARTS.pop()
    cloth_run(g, 55, [mt, side, fl], bend=1.2, thick=.012, mass=.4); bpy.data.objects.remove(fl); bpy.data.objects.remove(side)
    for v in g.data.vertices: v.co.x = max(-w / 2 - .02, min(w / 2 + .02, v.co.x)); v.co.y = max(-d / 2 - .015, v.co.y); v.co.z = max(.16, v.co.z); v.co.z += .026 * max(0, noise.noise(Vector((v.co.x * 5, v.co.y * 4, 3)))) + .016 * noise.noise(Vector((v.co.x * 11 + 3, v.co.y * 3, 7)))
    g.data.update(); top = max(v.co.y for v in g.data.vertices)
    lay = layer(g, lambda c: -md / 2 + .12 < c.y < -md / 2 + .12 + md * (.26 if not single else .3), .03, 'fab', thr, .025)
    fold = layer(g, lambda c: c.y > top - .26, .03, 'fab', 0xfffdf8, .025)
    s = g.modifiers.new('s', 'SOLIDIFY'); s.thickness = .03; s.offset = 1; s.use_rim_only = True; apply(g); g.data.shade_smooth()
    z = .44; py = d / 2 - .05
    if not single:
        for a in (-1, 1): pillow(w * .43, .46, a * w * .235, py - .13, z + .21, 'fab', 0xfffdf8, rx=1.05, rz=a * .03, fat=1.1); pillow(w * .40, .42, a * w * .23, py - .31, z + .17, 'fab', 0xe6d9c4, rx=.85, rz=-a * .05)
        pillow(.42, .40, .04, py - .47, z + .17, 'fab', cush, rx=.8, rz=.12)
    else:
        pillow(w * .68, .46, 0, py - .13, z + .2, 'fab', cush, rx=1.0, fat=1.1); pillow(w * .6, .42, .02, py - .3, z + .16, 'fab', 0xfffdf8, rx=.8, rz=.06)
# ---------- 소파 ----------
def sofa(w, d, h, n, pil=True, ends=(1, 1)):
    aw = .17; leg4(w - .06, d - .06, .1, .07, .02, .014, 'Dwood', 0xa98660, .0)
    box(w - .03, d - .05, .17, 0, .01, .085, 'Tfab', r=.04, seg=3)
    for k, a in enumerate((-1, 1)): puff(aw, d, .46, a * (w / 2 - aw / 2), 0, .1, 'Tfab', crown=.018, r=.06, n=(4, 10, 5), seed=k)
    box(w - aw * 2 + .02, .16, h - .22, 0, d / 2 - .09, .1, 'Tfab', r=.06, seg=3)
    iw = w - aw * 2; c = iw / n
    for k in range(n):
        x = -iw / 2 + c * (k + .5); puff(c - .008, d - .2, .2, x, -.085, .24, 'Tfab', crown=.03, r=.05, n=(10, 10, 4), wr=.006, seed=k + 3)
        puff(c - .012, .21, h - .4, x, d / 2 - .235, .405, 'Tfab', crown=.05, r=.075, n=(10, 4, 8), wr=.009, seed=k + 9, rot=('X', .16))
    if pil:
        pillow(.46, .44, -iw / 2 + .24, d / 2 - .44, .625, 'fab', 0xf3ebdc, rx=1.1, rz=-.22); pillow(.42, .4, -iw / 2 + .47, d / 2 - .5, .6, 'fab', 0xd9c7a8, rx=1.0, rz=.12)
        if n > 2: pillow(.44, .42, iw / 2 - .23, d / 2 - .44, .615, 'fab', 0xf3ebdc, rx=1.1, rz=.2)
def lsofa(w, d, h):
    sd, cw, aw = .95, .95, .17; y0 = d / 2 - sd / 2
    for x, y in ((-w / 2 + .09, d / 2 - .09), (w / 2 - .09, d / 2 - .09), (-w / 2 + .09, d / 2 - sd + .09), (w / 2 - .09, -d / 2 + .09), (w / 2 - cw + .09, -d / 2 + .09)): tube([(x, y, 0), (x, y, .1)], .014, 'Dwood', 0xa98660, 8, .02)
    box(w - .03, sd - .05, .17, 0, y0 + .01, .085, 'Tfab', r=.04, seg=3); box(cw - .03, d - sd + .1, .17, w / 2 - cw / 2, -d / 2 + (d - sd) / 2 + .05, .085, 'Tfab', r=.04, seg=3)
    puff(aw, sd, .46, -w / 2 + aw / 2, y0, .1, 'Tfab', crown=.018, r=.06, n=(4, 10, 5)); puff(aw, d, .46, w / 2 - aw / 2, 0, .1, 'Tfab', crown=.018, r=.06, n=(4, 14, 5), seed=2)
    box(w - aw * 2 + .02, .16, h - .22, 0, d / 2 - .09, .1, 'Tfab', r=.06, seg=3)
    iw = w - aw * 2; c1 = cw - aw; c = (iw - c1) / 2
    for k in range(3):
        cc = c if k < 2 else c1; x = -iw / 2 + c * (k + .5) if k < 2 else iw / 2 - c1 / 2
        if k < 2: puff(c - .008, sd - .2, .2, x, y0 - .085, .24, 'Tfab', crown=.03, r=.05, n=(10, 10, 4), wr=.006, seed=k)
        else: puff(c1 - .008, d - .2, .2, x, -.085, .24, 'Tfab', crown=.03, r=.05, n=(10, 16, 4), wr=.006, seed=5)
        puff(cc - .012, .21, h - .4, x, d / 2 - .235, .405, 'Tfab', crown=.05, r=.075, n=(10, 4, 8), wr=.009, seed=k + 9, rot=('X', .16))
    pillow(.46, .44, -iw / 2 + .24, d / 2 - .44, .625, 'fab', 0xf3ebdc, rx=1.1, rz=-.22); pillow(.42, .4, -iw / 2 + .47, d / 2 - .5, .6, 'fab', 0xd9c7a8, rx=1.0, rz=.12)
# ---------- 탁자·의자 ----------
def table(w, d, h):
    slab(w, d, .032, 0, 0, h - .032, 'Twood', cr=.09, r=.012, cseg=6, rseg=3); leg4(w, d, h - .03, .1, .027, .016, splay=.03, seg=10)
    for b in (-1, 1): box(w - .24, .02, .06, 0, b * (d / 2 - .1), h - .092, 'Twood', r=.004)
    for a in (-1, 1): box(.02, d - .24, .06, a * (w / 2 - .1), 0, h - .092, 'Twood', r=.004)
def rtable(w, d, h):
    r = w / 2; lathe([(r - .03, 0), (r - .004, .012), (r, .02), (r - .004, .03), (r - .02, .034)], 0, 0, h - .034, 'Twood', seg=40)
    lathe([(.19, 0), (.2, .008), (.19, .022), (.09, .04), (.05, .12), (.042, h * .5), (.06, h - .1), (.13, h - .034)], 0, 0, 0, 'Twood', seg=28)
def coffee(w, d, h):   # 세로 홈이 파인 둥근 테이블 (타원으로 늘려도 자연스러워요)
    r = w / 2; k = d / w
    lathe([(r - .02, 0), (r - .003, .01), (r, .018), (r - .003, .028), (r - .016, .032)], 0, 0, h - .032, 'Twood', seg=48, sy=k)
    lathe([(r - .06, .02), (r - .06, h - .032)], 0, 0, 0, 'Twood', flute=34, fd=.012, sy=k); lathe([(r - .09, 0), (r - .09, .02)], 0, 0, 0, 'matte', 0x6b553f, seg=32, sy=k)
def chair(w, d, h):   # 둥글게 감싸는 나무 등받이 + 도톰한 방석
    sh = .43; fx, bx = w / 2 - .03, w / 2 - .035
    for a in (-1, 1):
        tube([(a * (fx + .005), -d / 2 + .03, 0), (a * fx, -d / 2 + .045, sh)], .012, 'Twood', r2=.017, seg=8)
        tube([(a * (bx + .005), d / 2 - .025, 0), (a * bx, d / 2 - .07, sh), (a * (bx - .005), d / 2 - .066, h - .12), (a * (bx - .008), d / 2 - .068, h - .035)], .012, 'Twood', r2=.014, seg=8, smooth=4)
        box(.018, d - .12, .045, a * (fx - .005), -.005, sh - .055, 'Twood', r=.004)
    box(w - .08, .018, .045, 0, -d / 2 + .047, sh - .055, 'Twood', r=.004); box(w - .08, .018, .045, 0, d / 2 - .07, sh - .055, 'Twood', r=.004)
    slab(w - .03, d - .07, .02, 0, -.005, sh - .012, 'Twood', cr=.05, r=.006, cseg=4); puff(w - .05, d - .1, .055, 0, -.01, sh + .005, 'fab', 0xf0e7d8, crown=.012, r=.026, n=(8, 8, 3), wr=.002)
    # 휘어진 등받이 판
    N = 10; vs = []; fs = []; hh = .13
    for i in range(N + 1):
        t = i / N * 2 - 1; x = t * (w / 2 - .012); y = d / 2 - .012 - .06 * (t * t) + 0; top = h - .012 * t * t
        for dz, dy in ((-hh, -.010), (-hh + .006, -.014), (-.006, -.014), (0, -.008), (0, .002), (-.006, .008), (-hh + .006, .008), (-hh, .002)): vs.append((x, y + dy - .004, top + dz))
    for i in range(N):
        for k in range(8): l = (k + 1) % 8; fs.append((i * 8 + k, i * 8 + l, (i + 1) * 8 + l, (i + 1) * 8 + k))
    fs += [tuple(reversed(range(8))), tuple(range(N * 8, N * 8 + 8))]; o = newobj(vs, fs, 'Twood'); act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); wn(o); apply(o)
def office(w, d, h):
    for k in range(5):
        a = k * 2 * math.pi / 5 + math.pi / 2; x, y = math.cos(a) * w * .43, math.sin(a) * w * .43; tube([(0, 0, .11), (x * .5, y * .5, .09), (x, y, .065)], .02, 'gloss', 0xd8d8d6, 8, .013, 3); ball(.03, x, y, .03, 'gloss', 0x4a4c50, 1)
    tube([(0, 0, .09), (0, 0, .4)], .026, 'metal', 0xc8c8c8, 12); box(.22, .22, .03, 0, 0, .39, 'gloss', 0x4a4c50, r=.01)
    puff(w - .09, d - .1, .085, 0, -.02, .415, 'Tfab', crown=.014, r=.04, n=(10, 10, 4), wr=.002); puff(w - .13, .07, h - .56, 0, d / 2 - .06, .55, 'Tfab', crown=.03, r=.034, n=(10, 4, 10), wr=.002, rot=('X', -.12))
    tube([(0, .1, .4), (0, d / 2 - .02, .42), (0, d / 2 - .015, .62)], .017, 'gloss', 0xd8d8d6, 8)
    for a in (-1, 1): tube([(a * .16, .03, .41), (a * (w / 2 - .03), .03, .43), (a * (w / 2 - .02), .03, .6)], .012, 'gloss', 0xd8d8d6, 8); box(.05, .24, .025, a * (w / 2 - .025), -.01, .6, 'gloss', 0x55585d, r=.012)
# ---------- 수납 ----------
def knob(x, y, z): lathe([(.006, 0), (.006, .012), (.012, .016), (.012, .024), (.008, .027)], 0, 0, 0, 'metal', 0xc9a86a, 12).data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
def cab(w, d, h, cols, rows, lh=.12, doors=False, slat=False, handle='knob'):
    """원목 상자 + 띄운 앞판"""
    if lh > .06: leg4(w, d, lh + .01, .07, .018, .012, splay=.012)
    else: box(w - .04, d - .04, lh, 0, .01, 0, 'matte', 0x7d6a55, r=0)
    t = .02; bh = h - lh; box(w, d - .004, t, 0, .002, h - t, 'Twood', r=.005); box(w, d - .02, t, 0, .01, lh, 'Twood', r=.004)
    for a in (-1, 1): box(t, d - .02, bh - t, a * (w / 2 - t / 2), .01, lh, 'Twood', r=.004)
    box(w - .02, d - .05, bh - .03, 0, .015, lh + .015, 'matte', 0x7a5f45, r=0)
    iw, ih = w - 2 * t, bh - 2 * t; cw, rh = iw / cols, ih / rows; g = .004
    for c in range(cols):
        for r in range(rows):
            x, z = -iw / 2 + cw * (c + .5), lh + t + rh * r
            if slat:
                n = max(4, round(cw / .028)); s = (cw - 2 * g) / n
                box(cw - 2 * g, .01, rh - 2 * g, x, -d / 2 + .018, z + g, 'Twood', r=0)
                for q in range(n): box(s * .62, .014, rh - 2 * g, x - cw / 2 + g + s * (q + .5), -d / 2 + .008, z + g, 'Twood', r=.004, seg=1)
            else: box(cw - 2 * g, .018, rh - 2 * g, x, -d / 2 + .012, z + g, 'Tfront', r=.004)
            if slat: continue
            if handle == 'bar': L = min(1.0, rh * .3); hx = x + (cw / 2 - .035) * (1 if c % 2 == 0 else -1); tube([(hx, -d / 2 - .012, z + rh * .5 - L / 2), (hx, -d / 2 - .012, z + rh * .5 + L / 2)], .006, 'metal', 0xc9a86a, 6)
            elif cw > .6: knob(x - cw * .25, -d / 2 + .003, z + rh * .5); knob(x + cw * .25, -d / 2 + .003, z + rh * .5)
            else: knob(x, -d / 2 + .003, z + rh * .5)
BOOK = [0xe9e0d0, 0xc9b8a0, 0x8b9a72, 0xc98a6b, 0x5f748c, 0xf4efe6, 0xa8b0a0, 0xd9c7a8, 0x7d6a5a, 0xe3c9b4]
def books(x0, x1, y, z, mh, rnd, dep=.17):
    x = x0
    while x < x1 - .02:
        t = rnd.uniform(.018, .042); h = min(mh, rnd.uniform(.17, .25))
        if x + t > x1: break
        box(t - .002, dep * rnd.uniform(.85, 1), h, x + t / 2, y, z, 'matte', rnd.choice(BOOK), r=.003, seg=1); x += t
def shelf(w, d, h):
    rnd = random.Random(4); t = .02; n = max(3, round(h / .34)); ph = (h - .06 - t) / n
    for a in (-1, 1): box(t, d, h, a * (w / 2 - t / 2), 0, 0, 'Twood', r=.004)
    box(w - .02, .012, h - .06, 0, d / 2 - .008, .05, 'Twood', r=0)
    for k in range(n + 1): box(w - 2 * t, d - .01, t, 0, .002, .06 + ph * k, 'Twood', r=.003)
    iw = w / 2 - t - .01
    for k in range(n):
        z = .06 + ph * k + t; mh = ph - t - .03; p = k % 4
        if p == 0: box(iw * .92, d - .06, mh * .8, -iw / 2, -.01, z, 'fab', 0xd9c7a8, r=.02); box(iw * .92, d - .06, mh * .8, iw / 2, -.01, z, 'fab', 0xe6dccb, r=.02)
        elif p == 1: books(-iw, iw * .35, -.01, z, mh, rnd); lathe([(.03, 0), (.05, .03), (.055, .07), (.03, .12), (.02, .14), (.026, .155)], iw * .68, -.02, z, 'gloss', 0xf3ead9, 16)
        elif p == 2:
            books(-iw * .1, iw, -.01, z, mh, rnd); [box(.2 - .015 * q, .15, .028, -iw * .55, -.01, z + .03 * q, 'matte', BOOK[(q * 3 + 1) % 10], r=.003, seg=1) for q in range(3)]
        else: books(-iw, -iw * .2, -.01, z, mh, rnd); leafplant(iw * .5, 0, z, .14, 14, .055, .045, 0xf3ead9, 3)
def desk(w, d, h, props=True):
    slab(w, d, .028, 0, 0, h - .028, 'Twood', cr=.03, r=.008, cseg=4); leg4(w, d, h - .02, .06, .022, .014, splay=.018)
    box(w - .16, d - .1, .09, 0, .01, h - .118, 'Twood', r=.005)
    for a in (-1, 1): box(w / 2 - .1, .016, .078, a * (w / 4 - .042), -d / 2 + .055, h - .112, 'Tfront', r=.004); knob(a * (w / 4 - .042), -d / 2 + .047, h - .073)
    if props:   # 노트북·머그·작은 스탠드
        x = -.05; box(.31, .215, .014, x, -.05, h, 'gloss', 0xc9ccd0, r=.006); box(.27, .10, .002, x, -.02, h + .0135, 'matte', 0x4a4c50, r=0); box(.31, .009, .205, x, .085, h + .012, 'gloss', 0xc9ccd0, r=.004, rot=('X', -.25)); box(.285, .003, .175, x, .0795, h + .028, 'screen', 0xffffff, r=0, rot=('X', -.25))
        lathe([(.028, 0), (.034, .01), (.036, .08), (.031, .08), (.028, .02)], w * .22, -.06, h, 'gloss', 0xf3ead9, 16); mushroom(w * .36, d * .2, h, .3)
# ---------- 조명 ----------
def mushroom(x, y, z, h):
    s = h / .42; lathe([(.07 * s, 0), (.075 * s, .008 * s), (.07 * s, .02 * s), (.02 * s, .035 * s), (.014 * s, .06 * s), (.014 * s, .26 * s)], x, y, z, 'metal', 0xd0a860, 20)
    lathe([(.02 * s, .235 * s), (.125 * s, .24 * s), (.13 * s, .26 * s), (.12 * s, .32 * s), (.09 * s, .38 * s), (.045 * s, .413 * s), (.004, .42 * s)], x, y, z, 'glow', 0xffe6bd, 24)
def arclamp(w, d, h):
    lathe([(.14, 0), (.145, .008), (.14, .022), (.02, .03), (.012, .05)], -.02, 0, 0, 'metal', 0xc9a25c, 28)
    tube([(-.02, 0, .03), (-.02, 0, h * .55), (-.015, 0, h * .82), (.03, 0, h * .95), (.1, 0, h - .012), (.15, 0, h - .06), (.155, 0, h - .1)], .009, 'metal', 0xc9a25c, 8, smooth=6)
    X = .06; lathe([(.105, 0), (.112, .002), (.105, .05), (.08, .09), (.04, .115), (.012, .125)], .06 + .0, 0, h - .22, 'metal', 0xc9a25c, 24); ball(.045, .06, 0, h - .2, 'glow', 0xffe9c4, 2)
# ---------- 식물 ----------
def leaf(M, L, W, droop, col, seg=4):
    vs, fs = [], []
    for i in range(seg + 1):
        t = i / seg; ww = W * math.sin(math.pi * min(1, t * .92 + .08)) ** .8 * (1 - t * .25); z = -droop * t * t * L; y = t * L
        vs += [M @ Vector((-ww, y, z + ww * .25)), M @ Vector((0, y, z)), M @ Vector((ww, y, z + ww * .25))]
    for i in range(seg):
        for k in range(2): fs.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    return vs, fs
def leaves(spots, L, W, cols, rnd, seg=4):
    for col in cols:
        V, F = [], []
        for (p, az, el) in spots[cols.index(col)::len(cols)]:
            M = Matrix.Translation(p) @ Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(el, 4, 'X') @ Matrix.Rotation(rnd.uniform(-.4, .4), 4, 'Y'); s = rnd.uniform(.75, 1.15); v, f = leaf(M, L * s, W * s, rnd.uniform(.2, .6), col, seg); n = len(V); V += v; F += [tuple(i + n for i in q) for q in f]
        if V: newobj(V, F, 'leaf', col)
GREEN = [0x5f8a4e, 0x74a05c, 0x4c7441]
def pot(x, y, z, r, h, col): lathe([(r * .68, 0), (r * .74, .006), (r * .98, h * .92), (r, h), (r * .9, h), (r * .87, h * .88)], x, y, z, 'matte', col, 24); lathe([(r * .87, 0), (r * .86, .002)], x, y, z + h * .88, 'matte', 0x5a4636, 16)
def leafplant(x, y, z, h, n, L, W, pc, seed):
    rnd = random.Random(seed); ph = h * .42; pot(x, y, z, ph * .55, ph, pc); leaves([(Vector((x + rnd.uniform(-.2, .2) * ph, y + rnd.uniform(-.2, .2) * ph, z + ph * .9 + rnd.random() * (h - ph) * .4)), rnd.random() * 6.28, rnd.uniform(.2, 1.2)) for _ in range(n)], L, W, GREEN[:2], rnd, 3)
def ficus(w, d, h, seed=1):   # 잎이 큰 고무나무
    rnd = random.Random(seed); ph = h * .27; r = min(w, d) * .36; pot(0, 0, 0, r, ph, 0xeee6da); spots = []
    for s in range(4):
        a = s * 1.7 + .4; lean = .16 * w * (1 + .5 * (s % 2)); top = h * (.95 - .1 * s); P = [Vector((math.cos(a) * .02, math.sin(a) * .02, ph * .85)), Vector((math.cos(a) * lean * .5, math.sin(a) * lean * .5, (ph + top) / 2)), Vector((math.cos(a) * lean * 1.2, math.sin(a) * lean * 1.2, top - .1))]
        tube(P, .011, 'matte', 0x7a5f45, 6, .005, 4); n = 13
        for k in range(n): t = .22 + .78 * k / (n - 1); p = P[0].lerp(P[1], t * 2) if t < .5 else P[1].lerp(P[2], t * 2 - 1); spots.append((p, k * 2.4 + s, .85 - .75 * (1 - t) + rnd.uniform(-.2, .2)))
    leaves(spots, min(w, d) * .43, min(w, d) * .125, GREEN, rnd)
def petal(M, L, W):   # 끝이 둥근 꽃잎
    vs, fs = [], []
    for t, q, z in ((0, .4, 0), (.4, .95, .03), (.78, .95, .14), (1, .45, .26)): vs += [M @ Vector((-W * q, t * L, (z + .12 * q) * L)), M @ Vector((0, t * L * 1.04, z * L)), M @ Vector((W * q, t * L, (z + .12 * q) * L))]
    for i in range(3):
        for k in range(2): fs.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    return vs, fs
def blossom(p, s, col, rnd, out):   # 꽃 한 송이: 겹쳐 핀 꽃잎 세 겹
    up = Vector((p[1].x, p[1].y, 0)); tilt = Matrix.Rotation(min(.7, up.length * 5), 4, Vector((-up.y, up.x, 0)).normalized()) if up.length > 1e-4 else Matrix.Identity(4)
    for n, el, L, W, r0, dz in ((6, .1, .86, .46, .1, 0), (5, .65, .76, .44, .06, .06), (4, 1.15, .6, .36, .03, .1)):
        for k in range(n):
            a = 6.283 * k / n + el * 3 + rnd.uniform(-.12, .12); M = Matrix.Translation(p[0]) @ tilt @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0, r0 * s, dz * s)) @ Matrix.Rotation(el + rnd.uniform(-.1, .1), 4, 'X'); v, f = petal(M, L * s, W * s); V, F = out.setdefault(col, ([], [])); m = len(V); V += v; F += [tuple(i + m for i in q) for q in f]
def blossoms(out): [newobj(V, F, 'leaf', c) for c, (V, F) in out.items()]
def flowers(x, y, z, s=1, vc=0xf6f1e8, fc=(0xfffdf6, 0xf3efe0, 0xf7ecd2), n=9, seed=2):
    rnd = random.Random(seed); fl = {}; lathe([(.035 * s, 0), (.055 * s, .02 * s), (.06 * s, .06 * s), (.045 * s, .11 * s), (.03 * s, .14 * s), (.036 * s, .155 * s), (.028 * s, .15 * s)], x, y, z, 'gloss', vc, 20); sp = []
    for k in range(n):
        a = k * 2.4; r = .02 + .085 * s * math.sqrt(k / n); p = Vector((x + math.cos(a) * r, y + math.sin(a) * r, z + .29 * s - r * .55 + rnd.uniform(-.01, .02))); tube([(x, y, z + .14 * s), tuple(p)], .0025, 'leaf', 0x6f9a5c, 4)
        blossom((p - Vector((0, 0, .012 * s)), p - Vector((x, y, 0))), .05 * s, fc[k % 3], rnd, fl); sp += [(Vector((x + math.cos(a + .5) * r * .5, y + math.sin(a + .5) * r * .5, z + .17 * s)), a + q * 1.1 - 1.57, rnd.uniform(.2, .8)) for q in (0, 1)]
    leaves(sp, .11 * s, .024 * s, GREEN[:2], rnd, 3); blossoms(fl)
# ---------- 크리스마스 트리 ----------
def xtree(w, d, h):
    rnd = random.Random(11); R = w / 2; z0 = h * .13
    lathe([(.1, 0), (.12, .01), (.135, h * .11), (.125, h * .12), (.12, h * .1)], 0, 0, .01, 'matte', 0xd9c7a8, 24, flute=0); lathe([(R * .62, 0), (R * .6, .008), (.1, .02)], 0, 0, 0, 'fab', 0xf3ebdc, 28); tube([(0, 0, .05), (0, 0, h * .9)], .022, 'matte', 0x6b4f38, 8, .006)
    V, F = [[], [], []], [[], [], []]
    lv = 15
    for i in range(lv):
        t = i / (lv - 1); z = z0 + .05 + (h * .93 - z0 - .05) * t; rr = (R - .02) * (1 - t) ** .85 + .025; n = max(5, int(22 * (1 - t) + 5))
        for k in range(n):
            a = 2 * math.pi * (k + (i % 2) * .5) / n + rnd.uniform(-.1, .1); L = rr * rnd.uniform(.86, 1.0); dr = L * .42 + .01; c = rnd.randrange(3); u = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-u.y, u.x, 0)); tip = Vector((0, 0, z)) + u * L - Vector((0, 0, dr)); b = Vector((0, 0, z + .03)); mid = b.lerp(tip, .55) + Vector((0, 0, .02)); W = L * .17 + .012; m = len(V[c])
            V[c] += [b, mid + s * W, mid - s * W, mid + Vector((0, 0, W * .8)), mid - Vector((0, 0, W * .6)), tip]; F[c] += [(m, m + 3, m + 1), (m, m + 2, m + 3), (m, m + 1, m + 4), (m, m + 4, m + 2), (m + 5, m + 1, m + 3), (m + 5, m + 3, m + 2), (m + 5, m + 4, m + 1), (m + 5, m + 2, m + 4)]
            if i % 2 == 0 and k % 3 == 0 and t < .93: q = tip + Vector((0, 0, -.012)) - u * .01; ball(.017 * (1 - t * .3), q.x, q.y, q.z, 'gloss', (0xc9493a, 0xd9ab4a, 0xf3ead9)[(k // 3 + i // 2) % 3], 1)
            elif k % 2 == 1: q = tip + u * .002; ball(.0075, q.x, q.y, q.z, 'glow', 0xffdf9a, 1)
    for c in range(3): newobj(V[c], F[c], 'leafm', (0x3f6b41, 0x4d7a4a, 0x335a38)[c], smooth=False)
    pts = []
    for k in range(10): a = math.pi / 2 + k * math.pi / 5; r = .05 if k % 2 == 0 else .021; pts.append((math.cos(a) * r, math.sin(a) * r))
    vs = [(p[0], 0, h - .05 + p[1]) for p in pts] + [(0, -.014, h - .05), (0, .014, h - .05)]; newobj(vs, [f for i in range(10) for f in ((i, (i + 1) % 10, 10), ((i + 1) % 10, i, 11))], 'metal', 0xe3b24a, smooth=False)
    for x, y, s, c, r in ((-R * .55, -R * .55, .13, 0xc9d1bf, 0xf3ead9), (-R * .16, -R * .78, .1, 0xe6c9b4, 0xc9493a)): box(s, s, s * .8, x, y, 0, 'matte', c, r=.004); box(s * 1.01, s * .18, s * .81, x, y, 0, 'matte', r, r=.003); box(s * .18, s * 1.01, s * .81, x, y, 0, 'matte', r, r=.003)
# ---------- 유모차 ----------
def stroller(w, d, h):
    g = 0x8f9298; hw = w / 2 - .035
    for a in (-1, 1):
        for y, r in ((d / 2 - .1, .1), (-d / 2 + .075, .075)):
            def wheel(x): o = lathe([(r * .55, 0), (r * .92, 0), (r, .008), (r, .024), (r * .92, .032), (r * .55, .032)], 0, 0, 0, 'matte', 0x3b3d42, 24); o.data.transform(Matrix.Translation((x - .016, y, r)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')); o = lathe([(r * .56, -.004), (r * .56, .036)], 0, 0, 0, 'gloss', 0xe9e6e0, 16); o.data.transform(Matrix.Translation((x - .016, y, r)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
            wheel(a * hw)
        x = a * (hw - .03); tube([(x, -d / 2 + .075, .09), (x, 0, .42), (x, d / 2 - .16, .78), (x, d / 2 - .03, h - .02)], .011, 'metal', g, 8, smooth=4); tube([(x, d / 2 - .1, .11), (x, .06, .36), (x, -.12, .5)], .010, 'metal', g, 8, smooth=4)
    x = hw - .03; tube([(-x, d / 2 - .03, h - .02), (0, d / 2 - .015, h - .012), (x, d / 2 - .03, h - .02)], .016, 'matte', 0x8a6a4c, 10); tube([(-hw, d / 2 - .1, .1), (hw, d / 2 - .1, .1)], .009, 'metal', g, 8)
    box(w - .16, .3, .1, 0, .04, .16, 'Tfab', r=.03, seg=3)                                             # 장바구니
    puff(w - .13, .36, .07, 0, -.06, .42, 'fab', 0xf3ead9, crown=.01, r=.03, n=(8, 8, 3)); puff(w - .13, .07, .46, 0, .15, .47, 'fab', 0xf3ead9, crown=.012, r=.03, n=(8, 3, 8), rot=('X', -.32))   # 시트
    for a in (-1, 1): box(.02, .38, .17, a * (w / 2 - .062), -.03, .43, 'Tfab', r=.009, rot=('X', -.1))
    box(w - .15, .1, .02, 0, -.3, .26, 'Tfab', r=.008); tube([(-x + .01, -.12, .6), (-x * .7, -.27, .62), (x * .7, -.27, .62), (x - .01, -.12, .6)], .013, 'matte', 0x8a6a4c, 8)
    N, M2 = 8, 10; vs, fs = [], []; r0 = .29   # 차양: 부챗살처럼 접히는 반원 지붕
    for i in range(N + 1):
        th = math.radians(8 + 98 * i / N); rr = r0 + (.010 if i % 2 else 0)
        for j in range(M2 + 1): t = j / M2 * 2 - 1; e = (1 - abs(t) ** 3.2) ** (1 / 3.2); q = .72 + .28 * e; vs.append((t * (w / 2 - .055), .13 - math.cos(th - .25) * rr * q + .0, .62 + math.sin(th - .25) * rr * q))
    for i in range(N):
        for j in range(M2): a = i * (M2 + 1) + j; fs.append((a, a + 1, a + M2 + 2, a + M2 + 1))
    o = newobj(vs, fs, 'Tfab'); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .012; apply(o); o.data.shade_smooth()
# ---------- TV·가전 ----------
def tvset(w, d, h):
    ph = min(h - .06, w * .58); box(w, .022, ph, 0, 0, h - ph, 'gloss', 0x1b1c1f, r=.006); box(w - .016, .002, ph - .018, 0, -.0118, h - ph + .009, 'screen', r=0); box(.06, .02, h - ph + .1, 0, .015, .01, 'gloss', 0x2a2b2e, r=.003); slab(w * .3, d, .012, 0, 0, 0, 'gloss', 0x2a2b2e, cr=.05, r=.004)
def fridge(w, d, h, kind):
    box(w, d - .04, h - .02, 0, .02, .02, 'Tgloss', 0xe4e2de, r=.008); g = .003; y = -d / 2 + .0225
    def door(x, z, ww, hh): box(ww - 2 * g, .045, hh - 2 * g, x, y, z + g, 'Tgloss', r=.007)
    if kind == 2: door(-w / 4, .04, w / 2, h - .04); door(w / 4, .04, w / 2, h - .04); [box(.012, .014, h * .4, a * .03, -d / 2 - .004, h * .38, 'metal', 0xd4d4d2, r=.005) for a in (-1, 1)]
    elif kind == 1: s = h * .66; door(0, .04, w, s - .04); door(0, s, w, h - s); box(w - .06, .012, .012, 0, -d / 2 - .002, s - .03, 'metal', 0xd4d4d2, r=.004)
    else:
        s = h * .43
        for a in (-1, 1): door(a * w / 4, .04, w / 2, s - .055); door(a * w / 4, s, w / 2, h - s)
        box(w - .01, .03, .013, 0, y, s - .014, 'matte', 0x45474a, r=0)
def washer(w, d, h):
    box(w, d - .02, h, 0, .01, 0, 'Tgloss', r=.012); o = lathe([(.2, 0), (.205, .012), (.19, .03), (.165, .034)], 0, 0, 0, 'metal', 0xd0d0ce, 32); T = Matrix.Translation((0, -d / 2 + .03, h * .46)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); o.data.transform(T); o = lathe([(.165, .03), (.12, .042), (.004, .05)], 0, 0, 0, 'gloss', 0x24272b, 32); o.data.transform(T)
    box(w - .04, .008, .09, 0, -d / 2 + .018, h - .115, 'gloss', 0x33363b, r=.003); o = lathe([(.03, 0), (.028, .016), (.01, .018)], 0, 0, 0, 'metal', 0xe0e0de, 20); o.data.transform(Matrix.Translation((w * .26, -d / 2 + .014, h - .07)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
# ---------- 러그·액자·소품 ----------
def rug(w, d, h):
    slab(w, d, .012, 0, 0, 0, 'Trug', cr=.02, r=.005, cseg=2, rseg=1)
def art(w, d, h, v):
    t = .022; box(w, d - .004, t, 0, 0, 0, 'Dwood', 0xc9a070, r=.004); box(w, d - .004, t, 0, 0, h - t, 'Dwood', 0xc9a070, r=.004)
    for a in (-1, 1): box(t, d - .004, h - 2 * t, a * (w / 2 - t / 2), 0, t, 'Dwood', 0xc9a070, r=.004)
    box(w - .03, .008, h - .03, 0, .004, .015, 'paper', 0xfaf6ee, r=0); iw, ih = w - .044, h - .044; y = -.002
    def blob(cx, cz, rx, rz, col, yy, n=28, wob=.12, sd=0): newobj([(cx * iw / 2 + math.cos(a) * rx * iw * (1 + wob * math.sin(3 * a + sd)), yy, h / 2 + cz * ih / 2 + math.sin(a) * rz * ih * (1 + wob * math.cos(2 * a + sd))) for a in [2 * math.pi * i / n for i in range(n)]], [tuple(range(n))], 'paper', col, smooth=False)
    if v == 0: blob(-.15, .1, .22, .3, 0xc9b393, y - .001, sd=1); blob(.3, -.2, .2, .22, 0x8b9a72, y - .002, sd=2); blob(.18, .42, .09, .1, 0xd99a72, y - .003, wob=0)
    else:
        tube([(-.02, y - .003, h * .2), (0, y - .003, h * .5), (.03, y - .003, h * .8)], .003, 'matte', 0x5c7a52, 4, .002)
        for k in range(8): s = 1 if k % 2 else -1; blob(s * .22 + .02 * k / 8, -.5 + k * .15, .13, .045, (0x7d9a6c, 0x9ab088)[k % 2], y - .001 - k * .0002, n=14, wob=.05)
def bookstack():
    for k, (a, w, c) in enumerate(((0, .24, 0xe9e0d0), (.12, .22, 0xc98a6b), (-.06, .19, 0x8b9a72))): box(w, w * .72, .024, 0, 0, .026 * k, 'matte', c, r=.004, rot=('Z', a))
    lathe([(.03, 0), (.032, .003), (.032, .05), (.026, .05), (.026, .042)], .02, 0, .078, 'gloss', 0xf3ead9, 16); lathe([(.026, 0), (.02, .001)], .02, 0, .12, 'glow', 0xffe6bd, 12)
def bowl():
    lathe([(.05, 0), (.055, .006), (.11, .035), (.15, .07), (.145, .072), (.1, .035), (.05, .015)], 0, 0, 0, 'gloss', 0xf3ead9, 28)
    for k, (x, y, z, c) in enumerate(((-.05, .02, .06, 0xa9bf5a), (.045, .04, .06, 0xbccb6a), (.01, -.055, .06, 0xe0a050), (.0, .015, .1, 0xa9bf5a))): ball(.037, x, y, z, 'gloss', c, 2, (1, 1, .92)); tube([(x, y, z + .03), (x + .004, y, z + .045)], .002, 'matte', 0x6b5138, 4)
# ---------- 작은 소품 (주방·식탁·거실·책상·침실·욕실) ----------
# 앞면은 -y, 벽은 +y 쪽. 여러 개가 한꺼번에 나오니 면 수를 아껴요
WHT, CRM, SAGE, TERRA, WOOD2, BRASS = 0xf6f2ea, 0xeadfcb, 0x8fa07a, 0xc98a6b, 0xb98a5a, 0xc9a25c
def sbox(w, d, h, x, y, z, role, col, r=.003, rot=None): return box(w, d, h, x, y, z, role, col, r=r, seg=1, rot=rot)
def cupp(x, y, z, col, r=.036, h=.078, ear=1, a=0, tea=None):
    lathe([(r * .72, 0), (r * .92, .008), (r, h * .5), (r, h), (r * .88, h), (r * .84, h * .8), (.004, h * .78)], x, y, z, 'gloss', col, 16)
    if tea: lathe([(r * .85, 0), (.003, .001)], x, y, z + h * .82, 'gloss', tea, 14)
    if ear: c, s = math.cos(a), math.sin(a); tube([(x + c * r * .9, y + s * r * .9, z + h * .8), (x + c * r * 1.65, y + s * r * 1.65, z + h * .7), (x + c * r * 1.6, y + s * r * 1.6, z + h * .35), (x + c * r * .9, y + s * r * .9, z + h * .2)], .005, 'gloss', col, 6, smooth=3)
def bottle(x, y, z, r, h, col, cap=0x2f2d2a, label=None, neck=.32, role='gloss'):
    b = h * (1 - neck); lathe([(r * .9, 0), (r, .006), (r, b * .86), (r * .86, b * .95), (r * .4, b + .012), (r * .34, h - .02), (r * .34, h - .016)], x, y, z, role, col, 14); lathe([(r * .42, 0), (r * .42, .022), (r * .3, .026)], x, y, z + h - .024, 'matte', cap, 10)
    if label: lathe([(r * 1.012, 0), (r * 1.012, b * .42)], x, y, z + b * .22, 'matte', label, 14)
def pump(x, y, z, r, h, col, label=0xf4ecdc, top=0x2f2d2a):
    lathe([(r * .92, 0), (r, .006), (r, h * .84), (r * .8, h * .94), (r * .42, h)], x, y, z, 'gloss', col, 16); lathe([(r * 1.012, 0), (r * 1.012, h * .4)], x, y, z + h * .22, 'matte', label, 16)
    lathe([(r * .46, 0), (r * .46, .016), (.005, .02), (.005, .045)], x, y, z + h, 'matte', top, 10); tube([(x, y + .008, z + h + .048), (x, y - .038, z + h + .046), (x, y - .043, z + h + .036)], .0055, 'matte', top, 6)
def dish(x, y, z, r, col, h=.016): lathe([(r * .6, 0), (r * .66, .003), (r * .95, h * .85), (r, h), (r * .94, h), (r * .62, .006), (.004, .005)], x, y, z, 'gloss', col, 28)
def stem(x, y, z, r, h, cr, col, role='gloss'): lathe([(r * .3, 0), (r * .32, .01), (r * .3, h), (r * .1, h + .01)], x, y, z, role, col, 10)
def apple(x, y, z, r=.036, c=0xa4bd55): ball(r, x, y, z + r * .9, 'gloss', c, 2, (1, 1, .9)); tube([(x, y, z + r * 1.65), (x + .004, y, z + r * 2.05)], .002, 'matte', 0x6b5138, 4)
def bouquet(x, y, z, h, vr, vh, n, vc, fc, seed, br=.04, spread=.15, green=True):   # 키 큰 꽃다발
    rnd = random.Random(seed); fl = {}; lathe([(vr * .8, 0), (vr * .86, .004), (vr * .78, vh * .5), (vr, vh), (vr * .92, vh), (vr * .72, vh * .5), (vr * .72, vh * .42), (.004, vh * .42)], x, y, z, 'gloss', vc, 20); sp = []
    for k in range(n):
        a = k * 2.4 + .3; q = math.sqrt((k + .4) / n); r = spread * q; p = Vector((x + math.cos(a) * r, y + math.sin(a) * r, z + h - r * r / spread * .75 + rnd.uniform(-.02, .012))); tube([(x + math.cos(a) * vr * .3, y + math.sin(a) * vr * .3, z + vh * .5), (x + math.cos(a) * r * .35, y + math.sin(a) * r * .35, z + vh * 1.15), tuple(p)], .0022, 'leaf', 0x6f9a5c, 4, smooth=2)
        s = br * rnd.uniform(.72, 1.12); blossom((p - Vector((0, 0, .015)), p - Vector((x, y, 0))), s * 1.4, fc[k % len(fc)], rnd, fl)
        sp += [(Vector((x + math.cos(a + .5 + j) * r * .5, y + math.sin(a + .5 + j) * r * .5, z + vh + (h - vh) * rnd.uniform(.1, .55))), a + j * 1.7 - 1.57, rnd.uniform(.25, .95)) for j in range(2)]
    blossoms(fl)
    if green: leaves(sp, h * .3, h * .062, GREEN[:2], rnd, 3)
def twigs(x, y, z, h, vr, vh, n, vc, lc, seed, L=.045, W=.013):   # 유칼립투스 가지
    rnd = random.Random(seed); lathe([(vr * .7, 0), (vr * .9, .008), (vr, vh * .4), (vr * .7, vh * .82), (vr * .34, vh * .95), (vr * .4, vh), (vr * .28, vh * .97)], x, y, z, 'matte', vc, 20); sp = []
    for k in range(n):
        a = k * 6.283 / n + rnd.uniform(-.3, .3); r = h * .3 * rnd.uniform(.5, 1.1); t = [Vector((x, y, z + vh * .9)), Vector((x + math.cos(a) * r * .4, y + math.sin(a) * r * .4, z + vh + (h - vh) * .55)), Vector((x + math.cos(a) * r, y + math.sin(a) * r, z + h * rnd.uniform(.85, 1)))]; tube(t, .002, 'leaf', 0x8a7a55, 4, smooth=2)
        for j in range(8): q = .25 + .75 * j / 7; p = t[0].lerp(t[1], q * 2) if q < .5 else t[1].lerp(t[2], q * 2 - 1); sp.append((p, a - 1.57 + (1.2 if j % 2 else -1.2), rnd.uniform(.2, .8)))
    leaves(sp, L, W, lc, rnd, 3)
# 주방
def k_sink():
    w, d, t = .72, .44, .03; [sbox(*q, 'metal', 0xd8d9d8, r=.004) for q in ((w, t, .01, 0, d / 2 - t / 2, 0), (w, t, .01, 0, -d / 2 + t / 2, 0), (t, d, .01, -w / 2 + t / 2, 0, 0), (t, d, .01, w / 2 - t / 2, 0, 0))]
    sbox(w - .04, d - .04, .003, 0, 0, 0, 'gloss', 0xc3c7c9, r=0); [sbox(*q, 'gloss', 0x9a9fa2, r=0) for q in ((w - .06, .012, .0036, 0, d / 2 - .036, 0), (.012, d - .06, .0036, -w / 2 + .036, 0, 0))]; lathe([(.036, 0), (.036, .003), (.02, .002)], 0, .02, .003, 'metal', 0xdcdcda, 18)
    lathe([(.026, 0), (.026, .01), (.016, .016), (.014, .05)], 0, d / 2 + .035, 0, 'metal', 0xc4c6c6, 14); y = d / 2 + .035
    tube([(0, y, .04), (0, y, .2), (0, y - .03, .285), (0, y - .1, .3), (0, y - .155, .26), (0, y - .16, .215)], .0115, 'metal', 0xc4c6c6, 10, smooth=4); tube([(.012, y, .06), (.06, y, .085)], .006, 'metal', 0xc4c6c6, 6)
    pump(.3, y + .005, 0, .029, .12, 0x8a5a34); pump(.225, y + .01, 0, .026, .1, WHT, 0xc9d1bf); sbox(.085, .055, .026, -.27, y - .01, 0, 'matte', 0xd9c06a, r=.006); sbox(.085, .055, .008, -.27, y - .01, .026, 'matte', 0x7d9a6c)
def k_hob():
    slab(.58, .5, .008, 0, 0, 0, 'gloss', 0x1f2023, cr=.015, r=.002, cseg=2, rseg=1)
    for x, y, r in ((-.145, .105, .085), (.145, .105, .1), (-.145, -.1, .1), (.145, -.1, .075)):
        for q in (1, .55): n = 28; a = [2 * math.pi * k / n for k in range(n)]; newobj([(x + math.cos(t) * r * q, y + math.sin(t) * r * q, .0092) for t in a] + [(x + math.cos(t) * (r * q - .0035), y + math.sin(t) * (r * q - .0035), .0092) for t in a], [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], 'matte', 0x9a9b9f, smooth=False)
    for k in range(5): lathe([(.006, 0), (.002, .0004)], -.08 + .04 * k, -.225, .008, 'matte', 0xb9babd, 8)
def k_pot(c=WHT):
    r, h = .105, .105; lathe([(r * .88, 0), (r * .97, .008), (r, .03), (r, h), (r + .004, h + .003)], 0, 0, 0, 'gloss', c, 30); lathe([(r + .005, 0), (r + .004, .006), (r * .8, .024), (r * .3, .036), (.012, .038)], 0, 0, h + .002, 'gloss', c, 30); lathe([(.008, 0), (.008, .01), (.019, .014), (.02, .024), (.01, .03)], 0, 0, h + .038, 'metal', BRASS, 14)
    for a in (-1, 1): tube([(a * (r - .004), -.036, h - .02), (a * (r + .032), -.026, h - .016), (a * (r + .032), .026, h - .016), (a * (r - .004), .036, h - .02)], .0085, 'gloss', c, 8, smooth=4)
def k_pan():
    r = .088; lathe([(r * .82, 0), (r * .92, .005), (r, .05), (r * .96, .05), (r * .86, .01), (.004, .009)], 0, 0, 0, 'gloss', 0xc7a98c, 26); tube([(-r * .7, -r * .7, .042), (-r * 1.1, -r * 1.1, .058), (-r * 2.05, -r * 2.05, .066)], .0095, 'matte', WOOD2, 8, smooth=3); lathe([(r * .86, 0), (.004, .001)], 0, 0, .026, 'gloss', 0xc96f42, 20)
    for k in range(5): ball(.012, math.cos(k * 1.9) * .05 * (.4 + k % 3 * .3), math.sin(k * 1.9) * .05, .027, 'gloss', (0xe8c86a, 0x7d9a6c, 0xf3e6d0)[k % 3], 1)
def k_board():
    o = slab(.24, .34, .018, 0, 0, 0, 'Dwood', 0xc79a68, cr=.04, r=.004, cseg=4, rseg=1); o.data.transform(Matrix.Translation((.05, .02, .165)) @ Matrix.Rotation(math.pi / 2 - .16, 4, 'X')); o = lathe([(.12, 0), (.124, .004), (.124, .012), (.12, .016)], 0, 0, 0, 'Dwood', 0x9a6b42, 32); T = Matrix.Translation((-.07, -.025, .12)) @ Matrix.Rotation(math.pi / 2 - .2, 4, 'X'); o.data.transform(T)
    o = tube([(0, .11, .008), (0, .2, .008)], .014, 'Dwood', 0x9a6b42, 8, .011); o.data.transform(T)
def k_oils():
    slab(.27, .11, .014, 0, 0, 0, 'Dwood', 0xb98a5a, cr=.03, r=.004, cseg=4, rseg=1); bottle(-.09, .005, .014, .029, .25, 0x5f6b34, WOOD2, 0xf0e6cf); bottle(-.02, -.005, .014, .026, .205, 0x6b3a20, BRASS, 0xe9d7b4); lathe([(.024, 0), (.025, .004), (.022, .06), (.024, .075)], .045, -.012, .014, 'gloss', 0xe9e4d8, 14); lathe([(.025, 0), (.025, .016), (.01, .022)], .045, -.012, .089, 'metal', 0xc8c8c4, 14); lathe([(.024, 0), (.025, .004), (.022, .06), (.024, .075)], .1, .006, .014, 'gloss', 0x5a4a3c, 14); lathe([(.025, 0), (.025, .016), (.01, .022)], .1, .006, .089, 'metal', 0xc8c8c4, 14)
def k_kettle():
    lathe([(.082, 0), (.084, .014), (.07, .02)], 0, 0, 0, 'gloss', 0x3a3b3e, 26); lathe([(.078, 0), (.081, .01), (.07, .1), (.055, .155), (.05, .165), (.02, .178), (.008, .18)], 0, 0, .02, 'gloss', CRM, 28); lathe([(.006, 0), (.012, .012), (.009, .02)], 0, 0, .198, 'matte', WOOD2, 12)
    tube([(.06, 0, .165), (.12, 0, .17), (.13, 0, .12), (.085, 0, .055)], .0105, 'matte', WOOD2, 8, smooth=4); tube([(-.06, 0, .11), (-.1, 0, .14), (-.115, 0, .185)], .013, 'gloss', CRM, 10, .008, 4)
def k_mugs():
    slab(.27, .17, .012, 0, 0, 0, 'Dwood', 0xc79a68, cr=.05, r=.004, cseg=5, rseg=1); cupp(-.07, .02, .012, WHT, a=2.6); cupp(.02, -.025, .012, TERRA, a=-.9); cupp(.085, .035, .012, SAGE, a=.5)
def k_jars():
    for x, r, h, c in ((-.105, .05, .17, 0xe8d3a8), (0, .046, .135, 0x8a5b3c), (.098, .043, .105, 0xf0e8d8)): lathe([(r * .94, 0), (r, .005), (r, h * .72), (r * .94, h * .74)], x, 0, 0, 'gloss', c, 20); lathe([(r * .98, 0), (r * .98, h * .2)], x, 0, h * .74, 'gloss', 0xe6eae6, 20); lathe([(r * 1.04, 0), (r * 1.05, .004), (r * 1.05, .018), (r, .022)], x, 0, h * .94, 'matte', WOOD2, 20)
def k_tools():
    lathe([(.048, 0), (.054, .006), (.056, .13), (.05, .13), (.048, .1), (.004, .1)], 0, 0, 0, 'matte', CRM, 22)
    for a, l, w, c, r in ((.4, .3, .024, WOOD2, 'matte'), (1.9, .28, .021, 0xa8794c, 'matte'), (3.3, .31, .026, 0x55575b, 'gloss'), (5, .27, .02, 0xc79a68, 'matte')):
        x, y = math.cos(a), math.sin(a) * .7; tube([(x * .01, y * .01, .06), (x * .055, y * .055, l - .05)], .005, r, c, 6); ball(w, x * .062, y * .062, l - .025, r, c, 1, (1, .35, 1.5))
def k_coffee():
    c = 0xf0ece4; sbox(.2, .27, .03, 0, 0, 0, 'gloss', c, r=.008); sbox(.2, .12, .27, 0, .075, .03, 'gloss', c, r=.01); sbox(.2, .25, .07, 0, .01, .25, 'gloss', c, r=.012); sbox(.17, .12, .006, 0, -.07, .03, 'metal', 0x8a8c8e); lathe([(.03, 0), (.03, .03), (.026, .034)], 0, -.065, .214, 'metal', 0xc8c8c4, 16); tube([(0, -.08, .225), (0, -.18, .22)], .011, 'matte', 0x6b4a30, 8); cupp(0, -.065, .036, WHT, .028, .05, 1, .2, 0x4a2e1c); sbox(.12, .004, .022, 0, -.116, .275, 'gloss', 0x2a2b2e, r=0); lathe([(.026, 0), (.028, .05), (.024, .052)], .05, .05, .32, 'gloss', WHT, 14); lathe([(.026, 0), (.028, .05), (.024, .052)], -.04, .05, .32, 'gloss', SAGE, 14)
def k_rice():
    slab(.26, .31, .16, 0, 0, 0, 'gloss', 0xf2eee6, cr=.09, r=.02, cseg=6, rseg=2); slab(.25, .3, .06, 0, 0, .158, 'gloss', 0xe2dbcf, cr=.09, r=.026, cseg=6, rseg=3); sbox(.12, .006, .07, 0, -.152, .055, 'gloss', 0x2c2d31); sbox(.06, .002, .025, 0, -.1562, .09, 'glow', 0xffe0b0, r=0); slab(.05, .035, .012, 0, -.09, .216, 'metal', 0xc8c8c4, cr=.01, r=.003, cseg=2, rseg=1)
def k_rack():
    c = 0xd2d2cf; w, d = .34, .25
    for z in (.02, .1): tube([(-w / 2, -d / 2, z), (w / 2, -d / 2, z), (w / 2, d / 2, z), (-w / 2, d / 2, z), (-w / 2, -d / 2, z)], .004, 'metal', c, 6, smooth=1)
    [tube([(a * w / 2, b * d / 2, 0), (a * w / 2, b * d / 2, .1)], .004, 'metal', c, 6) for a in (-1, 1) for b in (-1, 1)]; [tube([(-w / 2 + .03 + .04 * k, -d / 2, .02), (-w / 2 + .03 + .04 * k, d / 2, .02)], .0025, 'metal', c, 4) for k in range(8)]
    for k in range(4): o = lathe([(.06, 0), (.066, .002), (.1, .013), (.103, .015), (.062, .006), (.004, .005)], 0, 0, 0, 'gloss', (WHT, WHT, 0xdfe3d6, WHT)[k], 24); o.data.transform(Matrix.Translation((-.13 + .04 * k, .02, .126)) @ Matrix.Rotation(math.pi / 2 - .12, 4, 'Y'))
    for x, y, c2 in ((.07, .05, TERRA), (.125, -.045, WHT)): lathe([(.026, 0), (.034, .01), (.035, .075), (.024, .078)], x, y, .024, 'gloss', c2, 16)
# 식탁
def d_place():   # 한 사람 자리: 매트·접시·밥그릇·수저·컵
    slab(.42, .3, .004, 0, 0, 0, 'fab', 0xddd3bd, cr=.02, r=.001, cseg=2, rseg=1); dish(-.03, 0, .004, .115, WHT, .016); lathe([(.03, 0), (.034, .006), (.058, .04), (.062, .05), (.057, .05), (.03, .012), (.004, .01)], -.03, 0, .011, 'gloss', 0xdfe3d6, 22)
    [tube([(.125 + .013 * k, -.1, .008), (.122 + .011 * k, .1, .008)], .0028, 'metal', BRASS, 5, .002) for k in range(2)]; tube([(.165, -.1, .008), (.165, .06, .008)], .003, 'metal', BRASS, 5); ball(.018, .165, .08, .009, 'metal', BRASS, 1, (.75, 1.1, .2)); lathe([(.024, 0), (.029, .004), (.033, .08), (.029, .08), (.026, .02), (.004, .018)], .15, .165, 0, 'gloss', 0xe2e8e4, 16)
def d_apples():
    lathe([(.06, 0), (.062, .006), (.022, .016), (.018, .055), (.03, .066), (.13, .074), (.145, .094), (.138, .094), (.12, .08), (.004, .078)], 0, 0, 0, 'gloss', WHT, 32); [apple(math.cos(a) * r, math.sin(a) * r, z, .034, c) for a, r, z, c in ((0, .07, .078, 0xa4bd55), (1.26, .068, .078, 0xb3c765), (2.5, .07, .078, 0x9db64e), (3.77, .07, .078, 0xb3c765), (5.02, .069, .078, 0xc8593f), (.6, .022, .128, 0xa4bd55))]
def d_vase(): bouquet(0, 0, 0, .43, .062, .2, 13, 0xdfe9e6, (0xfffdf6, 0xf7f3e4, 0xe6ecc8), 7, .043, .16)
def d_candle():
    for x, y, h in ((-.04, 0, .16), (.045, .02, .11)): lathe([(.034, 0), (.034, .005), (.008, .012), (.007, h * .8), (.017, h * .88), (.017, h)], x, y, 0, 'metal', BRASS, 16); lathe([(.0095, 0), (.009, .11), (.003, .113)], x, y, h - .008, 'matte', 0xf7efe0, 10); ball(.007, x, y, h + .114, 'glow', 0xffd9a0, 1, (.8, .8, 1.7))
def d_tea():
    slab(.34, .22, .014, 0, 0, 0, 'Dwood', 0xb98a5a, cr=.05, r=.005, cseg=5, rseg=1); lathe([(.045, 0), (.052, .006), (.07, .045), (.058, .085), (.03, .098), (.012, .104)], -.07, .01, .014, 'gloss', SAGE, 24); ball(.011, -.07, .01, .126, 'gloss', SAGE, 1); tube([(-.01, .01, .05), (.02, .01, .075), (.03, .01, .1)], .012, 'gloss', SAGE, 8, .007, 3); tube([(-.13, .01, .095), (-.17, .01, .085), (-.165, .01, .05), (-.135, .01, .04)], .006, 'gloss', SAGE, 6, smooth=3); [cupp(x, y, .014, WHT, .029, .045, 0, 0, 0xc99a52) for x, y in ((.085, .05), (.105, -.045))]
# 거실·서랍장
def l_tray():
    lathe([(.13, 0), (.14, .004), (.142, .018), (.136, .018), (.13, .008), (.004, .007)], 0, 0, 0, 'matte', SAGE, 36); cupp(-.045, .03, .008, WHT, a=2.2, tea=0x7a4a2a); lathe([(.034, 0), (.036, .004), (.036, .06), (.031, .06), (.031, .046), (.004, .046)], .055, .035, .008, 'gloss', CRM, 18); ball(.007, .055, .035, .064, 'glow', 0xffd9a0, 1, (.8, .8, 1.7)); [ball(.017, .02 + .032 * k, -.06 + .006 * (k % 2), .022, 'matte', (0xc9a070, 0xe0c49a, 0xb98a5a)[k], 1, (1, 1, .55)) for k in range(3)]
def l_mag():   # 펼친 잡지 + 안경
    for a in (-1, 1): sbox(.155, .22, .006, a * .078, 0, 0, 'matte', 0xf7f3ea, r=.002, rot=None); sbox(.12, .085, .0006, a * .078, .045, .006, 'matte', (0x9aab82, 0xd3a486)[a > 0], r=0); [sbox(.12, .006, .0006, a * .078, -.025 - .018 * k, .006, 'matte', 0xb9b2a4, r=0) for k in range(4)]
def l_vase(): twigs(0, 0, 0, .34, .048, .15, 5, 0xf3ead9, (0x8fa58a, 0xa3b59a), 5)
def l_dry(): twigs(0, 0, 0, .3, .042, .13, 5, TERRA, (0xe3c9a0, 0xd2b184), 9, .05, .009)
def l_frame():
    for x, y, w, h, c, a, p in ((-.05, .015, .17, .22, 0xb98a5a, .16, 0x9aab82), (.075, -.03, .12, .15, 0xf6f2ea, -.2, 0xd3a486)):
        R = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-.14, 4, 'X'); os_ = [sbox(w, .014, h, 0, 0, 0, 'Dwood' if c == 0xb98a5a else 'matte', c, r=.004), sbox(w - .026, .002, h - .026, 0, -.0075, .013, 'paper', 0xfaf6ee, r=0), sbox(w - .07, .002, h - .08, 0, -.0085, .04, 'paper', p, r=0), sbox((w - .07) * .5, .002, (h - .08) * .45, -.008, -.0092, .042, 'paper', 0xf0dcc0, r=0)]; [o.data.transform(R) for o in os_]
def l_clock():
    o = lathe([(.05, 0), (.054, .004), (.054, .034), (.05, .038)], 0, 0, 0, 'matte', WOOD2, 30); T = Matrix.Translation((0, .019, .06)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); o.data.transform(T); o = lathe([(.046, .038), (.002, .0385)], 0, 0, 0, 'paper', 0xfbf8f0, 30); o.data.transform(T)
    sbox(.004, .002, .026, 0, -.0205, .06, 'matte', 0x3a3632, r=0); sbox(.022, .002, .004, .01, -.0205, .058, 'matte', 0x3a3632, r=0); [sbox(.014, .024, .012, a * .028, 0, 0, 'matte', WOOD2) for a in (-1, 1)]
def l_plant(): leafplant(0, 0, 0, .24, 16, .11, .032, 0xf3ead9, 8)
def l_trail():   # 늘어지는 덩굴 화분: 앞·옆으로 내려와요
    rnd = random.Random(4); pot(0, 0, 0, .062, .1, 0xeee6da); sp = [(Vector((rnd.uniform(-.04, .04), rnd.uniform(-.04, .04), .1)), rnd.random() * 6.28, rnd.uniform(.3, 1.1)) for _ in range(14)]
    for a, L in ((-1.9, .26), (-1.3, .34), (-2.6, .1), (-.5, .1)):
        c, s = math.cos(a), math.sin(a); P = [Vector((c * .04, s * .04, .1)), Vector((c * .08, s * .08, .12)), Vector((c * .125, s * .125, .06)), Vector((c * .135, s * .135, .1 - L))]; tube(P, .002, 'leaf', 0x6f9a5c, 4, smooth=2)
        for k in range(9): t = k / 8 * 2.999; i = int(t); sp.append((P[i].lerp(P[i + 1], t - i), a - 1.57 + (1 if k % 2 else -1) * .9, rnd.uniform(-.5, .3)))
    leaves(sp, .055, .022, GREEN[:2], rnd, 3)
def l_diff():
    lathe([(.032, 0), (.035, .005), (.034, .055), (.014, .068), (.014, .085), (.01, .085)], 0, 0, 0, 'gloss', 0xb98a4e, 18); lathe([(.0355, 0), (.0355, .028)], 0, 0, .014, 'matte', 0xf6f1e6, 18); [tube([(0, 0, .06), (math.cos(k * 1.3) * .045, math.sin(k * 1.3) * .045, .21 + .012 * (k % 3))], .0018, 'matte', 0xd9b98c, 4) for k in range(5)]
def l_arch():
    tube([(-.055, 0, 0), (-.055, 0, .07), (-.035, 0, .12), (0, 0, .137), (.035, 0, .12), (.055, 0, .07), (.055, 0, 0)], .02, 'matte', 0xefe6d6, 12, smooth=3); ball(.024, 0, 0, .024, 'matte', TERRA, 2)
def l_lamp(): mushroom(0, 0, 0, .27)
def l_row():   # 나란히 세운 책 + 눕힌 책
    rnd = random.Random(12); x = -.13
    for k in range(6): t = rnd.uniform(.02, .034); h = rnd.uniform(.17, .235); sbox(t - .002, .15, h, x + t / 2, 0, 0, 'matte', BOOK[(k * 3 + 2) % 10]); sbox(t * .6, .001, h * .25, x + t / 2, -.0755, h * .55, 'matte', 0xf4ecdc, r=0); x += t
    lathe([(.03, 0), (.036, .012), (.036, .055), (.028, .075), (.004, .078)], x + .045, 0, 0, 'matte', 0xf3ead9, 16)
# 책상
def w_pens():
    lathe([(.034, 0), (.037, .004), (.037, .092), (.032, .092), (.032, .03), (.004, .03)], 0, 0, 0, 'matte', SAGE, 18); [tube([(math.cos(a) * .008, math.sin(a) * .008, .034), (math.cos(a) * .03, math.sin(a) * .03, l)], .0036, 'matte', c, 6) for a, l, c in ((.4, .165, 0xd9ab4a), (1.7, .175, 0x33415c), (3, .16, 0xc98a6b), (4.4, .17, 0xf3ead9), (5.4, .155, 0x4b4b4f))]
def w_note(): sbox(.15, .21, .012, 0, 0, 0, 'matte', 0xc98a6b, rot=('Z', .12)); sbox(.142, .202, .003, .001, 0, .012, 'matte', 0xf7f3ea, r=0, rot=('Z', .12)); tube([(.02, -.08, .019), (.05, .06, .019)], .0042, 'matte', 0x33415c, 6)
def w_lap(): box(.31, .215, .014, 0, -.03, 0, 'gloss', 0xc9ccd0, r=.006, seg=1); box(.27, .10, .002, 0, 0, .0135, 'matte', 0x4a4c50, r=0); box(.31, .009, .205, 0, .105, .012, 'gloss', 0xc9ccd0, r=.004, seg=1, rot=('X', -.25)); box(.285, .003, .175, 0, .0995, .028, 'gloss', 0xdfe8ee, r=0, rot=('X', -.25))
# 침실·화장대
def b_book(): sbox(.13, .18, .022, 0, 0, 0, 'matte', 0x5f748c, rot=('Z', .15)); sbox(.12, .165, .016, .002, 0, .022, 'matte', 0xe9e0d0, rot=('Z', -.1))
def b_cup(): lathe([(.027, 0), (.031, .004), (.033, .085), (.029, .085), (.027, .06), (.004, .06)], 0, 0, 0, 'gloss', 0xdde7e6, 16); lathe([(.045, 0), (.045, .005)], 0, 0, -.0001, 'Dwood', 0xb98a5a, 20)
def b_jewel():
    slab(.26, .15, .008, 0, 0, 0, 'gloss', 0xf3ead9, cr=.06, r=.003, cseg=5, rseg=1); [tube([(math.cos(a) * .125, math.sin(a) * .07, .01) for a in [k * math.pi / 8 for k in range(17)]], .0035, 'metal', BRASS, 5, smooth=1)]
    sbox(.05, .028, .06, -.07, .02, .008, 'gloss', 0xe6c3a8, r=.006); lathe([(.009, 0), (.009, .022), (.006, .024)], -.07, .02, .068, 'metal', BRASS, 12); lathe([(.024, 0), (.026, .004), (.026, .05), (.012, .058)], 0, .028, .008, 'gloss', 0xcfd9cf, 16); lathe([(.011, 0), (.011, .024)], 0, .028, .066, 'matte', 0x2f2d2a, 12); lathe([(.026, 0), (.028, .003), (.028, .026), (.024, .03)], .068, .012, .008, 'gloss', WHT, 18); lathe([(.028, 0), (.028, .012), (.02, .015)], .068, .012, .037, 'metal', BRASS, 18); tube([(.012, -.045, .012), (.03, -.028, .012), (.05, -.045, .012), (.03, -.056, .012), (.013, -.046, .012)], .0025, 'metal', BRASS, 5, smooth=4)
def b_tissue(): sbox(.23, .12, .075, 0, 0, 0, 'fab', 0xd9c7a8, r=.008); o = ball(.034, 0, 0, .092, 'matte', 0xfdfbf6, 2, (1.3, .5, 1), rough=.6, seed=3)
def b_mirror():
    o = lathe([(.1, 0), (.106, .004), (.106, .012), (.1, .016)], 0, 0, 0, 'metal', BRASS, 36); T = Matrix.Translation((0, .012, .175)) @ Matrix.Rotation(math.pi / 2 - .12, 4, 'X'); o.data.transform(T); o = lathe([(.097, .0162), (.002, .0164)], 0, 0, 0, 'gloss', 0xdfe8ea, 36); o.data.transform(T); lathe([(.06, 0), (.06, .006), (.008, .012), (.006, .075)], 0, .012, 0, 'metal', BRASS, 20)
def b_bunny():   # 토끼 인형: 앉은 모습
    c = 0xf0e4d2; ball(.075, 0, 0, .07, 'fab', c, 2, (1, .85, 1)); ball(.055, 0, -.012, .175, 'fab', c, 2)
    for a in (-1, 1): ball(.02, a * .024, 0, .265, 'fab', c, 2, (.85, .5, 2.6)); ball(.012, a * .024, -.008, .265, 'matte', 0xe6b9a4, 1, (.8, .5, 3)); ball(.026, a * .05, -.066, .03, 'fab', c, 1, (.9, 1.5, .8)); ball(.021, a * .07, -.035, .1, 'fab', c, 1, (.8, 1.1, 1.6)); ball(.006, a * .02, -.062, .185, 'gloss', 0x33302c, 1)
    ball(.007, 0, -.066, .17, 'matte', 0xd99a86, 1); sbox(.05, .012, .02, 0, -.058, .122, 'fab', TERRA, r=.004)
# 욕실
def t_amber(): slab(.2, .09, .01, 0, 0, 0, 'Dwood', 0xb98a5a, cr=.03, r=.003, cseg=4, rseg=1); pump(-.05, 0, .01, .03, .13, 0x8a4f24); pump(.04, 0, .01, .03, .13, 0x8a4f24)
def t_cup(): lathe([(.03, 0), (.033, .004), (.034, .09), (.03, .09), (.028, .03), (.004, .03)], 0, 0, 0, 'gloss', WHT, 18); [(tube([(x * .3, 0, .034), (x, y, .165)], .0036, 'matte', c, 6), sbox(.01, .012, .026, x * 1.06, y - .006, .158, 'matte', 0xfbf8f2, r=.002)) for x, y, c in ((-.026, .008, 0x8fa07a), (.026, .012, 0xc98a6b))]
def t_towel(): [box(.24 - .008 * k, .17, .042, 0, 0, .043 * k, 'fab', c, r=.018, seg=2) for k, c in enumerate((0xf6f2ea, 0xc9d1bf, 0xf0e2cf))]
def t_bath(): pump(-.075, 0, 0, .03, .16, WHT, 0x9aab82); bottle(0, .004, 0, .029, .19, 0x8a4f24, 0x2f2d2a, 0xf4ecdc, .2); pump(.07, 0, 0, .027, .135, 0xd9c7a8)
def t_roll(): [(lathe([(.05, 0), (.054, .004), (.054, .096), (.05, .1)], x, 0, 0, 'matte', 0xfbf9f4, 22), lathe([(.02, 0), (.018, .0008)], x, 0, .1, 'matte', 0x9a7f5e, 14)) for x in (-.06, .06)]
PROPS = dict(kSink=k_sink, kHob=k_hob, kPot=k_pot, kPan=k_pan, kBoard=k_board, kOils=k_oils, kKettle=k_kettle, kMugs=k_mugs, kJars=k_jars, kTools=k_tools, kCoffee=k_coffee, kRice=k_rice, kRack=k_rack,
 dPlace=d_place, dApples=d_apples, dVase=d_vase, dCandle=d_candle, dTea=d_tea, lTray=l_tray, lMag=l_mag, lVase=l_vase, lDry=l_dry, lFrame=l_frame, lClock=l_clock, lPlant=l_plant, lTrail=l_trail, lDiff=l_diff, lArch=l_arch, lLamp=l_lamp, lRow=l_row,
 wPens=w_pens, wNote=w_note, wLap=w_lap, bBook=b_book, bCup=b_cup, bJewel=b_jewel, bTissue=b_tissue, bMirror=b_mirror, bBunny=b_bunny, tAmber=t_amber, tCup=t_cup, tTowel=t_towel, tBath=t_bath, tRoll=t_roll)
KIT = {   # 이름: (가로, 깊이, 높이 m, 만들기)
 'bed': (1.6, 2.1, .9, lambda w, d, h: bed(w, d, h)), 'bedS': (1.0, 2.05, .85, lambda w, d, h: bed(w, d, h, True, 0xf6f2ea, 0xb9c4a5, 0x9aab82)),
 'sofa1': (.9, .85, .85, lambda w, d, h: sofa(w, d, h, 1, False)), 'sofa2': (1.6, .88, .85, lambda w, d, h: sofa(w, d, h, 2)), 'sofa3': (2.1, .92, .85, lambda w, d, h: sofa(w, d, h, 3)), 'lsofa': (2.5, 1.6, .85, lsofa),
 'coffee': (1.0, .6, .38, coffee), 'table': (1.6, .8, .73, table), 'round': (1.0, 1.0, .73, rtable), 'chair': (.45, .5, .8, chair), 'office': (.62, .62, 1.0, office),
 'tv': (1.8, .4, .45, lambda w, d, h: cab(w, d, h, 3, 1, .1, slat=True)), 'night': (.45, .4, .5, lambda w, d, h: cab(w, d, h, 1, 2, .12)), 'drawer': (.85, .45, .8, lambda w, d, h: cab(w, d, h, 2, 3, .12)),
 'wardrobe': (1.2, .6, 2.0, lambda w, d, h: cab(w, d, h, 2, 1, .05, handle='bar')), 'cabinet': (.85, .38, .95, lambda w, d, h: cab(w, d, h, 2, 1, .1, handle='bar')),
 'shelf': (.8, .3, 1.6, shelf), 'desk': (1.2, .6, .73, desk), 'lampT': (.26, .26, .42, lambda w, d, h: mushroom(0, 0, 0, h)), 'lampF': (.36, .36, 1.55, arclamp),
 'plant': (.55, .55, 1.15, ficus), 'xtree': (.75, .75, 1.4, xtree), 'stroller': (.55, .85, 1.02, stroller), 'tvset': (1.25, .24, .78, tvset),
 'fridge1': (.7, .75, 1.8, lambda w, d, h: fridge(w, d, h, 1)), 'fridge2': (.91, .93, 1.8, lambda w, d, h: fridge(w, d, h, 2)), 'fridge4': (.91, .93, 1.85, lambda w, d, h: fridge(w, d, h, 4)), 'washer': (.7, .8, 1.0, washer),
 'rug': (2.0, 1.4, .012, rug), 'artL': (.9, .04, .6, lambda w, d, h: art(w, d, h, 0)), 'artP': (.5, .04, .7, lambda w, d, h: art(w, d, h, 1)),
 'flowers': (0, 0, 0, lambda *a: flowers(0, 0, 0)), 'books': (0, 0, 0, lambda *a: bookstack()), 'bowl': (0, 0, 0, lambda *a: bowl()) }
KIT.update({n: (0, 0, 0, (lambda f: lambda *a: f())(f)) for n, f in PROPS.items()})
# ---------- 구석 그늘(AO)을 꼭짓점 색에 구워 내보내기 ----------
def finish(name, w, d, h):
    dg = bpy.context.evaluated_depsgraph_get(); allv, allt, base, rec = [], [], 0, []
    for o, role, col in PARTS:
        me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); lt = np.empty(n * 3, 'i'); me.loop_triangles.foreach_get('loops', lt); vi = np.empty(n * 3, 'i'); me.loop_triangles.foreach_get('vertices', vi)
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        rec.append((co[vi], nr[lt], role, col)); allv.append(co); allt.append(vi.reshape(-1, 3) + base); base += len(co)
    V = np.concatenate(allv); T = np.concatenate(allt); 
    # 정해진 가로·깊이·높이에 딱 맞춰요(화면의 치수·충돌 판정과 같게). 책상은 위에 올린 소품을 뺀 상판 높이가 기준이에요
    if w: lo, hi = V.min(0), V.max(0); top = h if name == 'desk' else hi[2]; k = np.array([w / (hi[0] - lo[0]), d / (hi[1] - lo[1]), h / top]); mid = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0]); V = (V - mid) * k; V[:, 2] = np.maximum(V[:, 2], 0); rec = [((P - mid) * k, N, r, c) for P, N, r, c in rec]
    from mathutils.bvhtree import BVHTree
    lo, hi = V.min(0), V.max(0); f = np.array([[-9, -9, -.001], [9, -9, -.001], [9, 9, -.001], [-9, 9, -.001]]); T = np.concatenate([T, [[len(V), len(V) + 1, len(V) + 2], [len(V), len(V) + 2, len(V) + 3]]]); V2 = np.concatenate([V, f]); bvh = BVHTree.FromPolygons(V2.tolist(), T.tolist())
    size = max(hi - lo); D = min(.45, size * .6); rs = random.Random(5); dirs = []
    for i in range(28): z = (i + .5) / 28; a = i * 2.39996; r = math.sqrt(1 - z * z); dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    out = {}; cache = {}
    for P, N, role, col in rec:
        key = np.round(np.concatenate([P * 2e4, N * 60], 1)).astype('i8'); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p, n = P[first], N[first]; ao = np.empty(len(p))
        for i in range(len(p)):
            nn = Vector(n[i]); nn = nn.normalized() if nn.length > 1e-6 else Vector((0, 0, 1)); q = Vector(p[i]) + nn * .0035; t = nn.orthogonal().normalized(); b = nn.cross(t); s = 0; ws = 0
            for dr in dirs:
                v = t * dr.x + b * dr.y + nn * dr.z; hit = bvh.ray_cast(q, v, D); wt = dr.z + .25; ws += wt; s += wt * (1 if hit[0] is None else min(1, hit[3] / D) ** .7)
            ao[i] = s / ws
        a = .25 + .75 * np.clip(ao * 1.06, 0, 1); a = a if role not in ('glow', 'screen', 'paper') else np.ones(len(p)); a = .74 + .26 * a if role == 'leaf' and min(col) > .55 else a; C = np.outer(a, col)   # 꽃잎은 빛이 비쳐서 안쪽도 밝아요
        # 질감 좌표: 가장 넓게 향한 면으로 투영 (1 = 1m). 나뭇결은 긴 쪽을 따라가요
        ext = P.max(0) - P.min(0); UV = np.empty((len(P), 2)); fn = np.cross(P[1::3] - P[::3], P[2::3] - P[::3]); ax = np.repeat(np.abs(fn).argmax(1), 3)
        for k in range(3):
            e = [i for i in range(3) if i != k]; e = e if ext[e[0]] >= ext[e[1]] else e[::-1]; m = ax == k; UV[m, 0] = P[m][:, e[0]]; UV[m, 1] = P[m][:, e[1]]
        off = np.array([rs.random(), rs.random()]) if 'wood' in role or role == 'Tfront' else np.zeros(2); UV += off
        g = out.setdefault(role, [[], [], [], []]); g[0].append(P); g[1].append(N); g[2].append(UV); g[3].append(C[inv.ravel()])
    if 'screen' in out: P = np.concatenate(out['screen'][0]); k = P.min(0); e = P.max(0) - k; out['screen'][2] = [np.stack([(P[:, 0] - k[0]) / e[0], (P[:, 2] - k[2]) / e[2]], 1)]
    res = {'dims': np.array([w, d, h])}; tris = 0
    for role, g in out.items():
        P, N, U, C = [np.concatenate(x) for x in g]; k = np.round(np.concatenate([P * 2e4, N * 100, U * 2e3, C * 255], 1)).astype('i8'); u, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        for nme, arr in (('P', P), ('N', N), ('U', U), ('C', C)): res[role + '.' + nme] = arr[first].astype('f4')
        res[role + '.I'] = inv.ravel().astype('i4'); tris += len(inv) // 3
    np.savez_compressed(f'{OUT}/{name}.npz', **res); s = hi - lo
    print(f'KIT {name} tris={tris} size={np.round(s, 3)} lo={np.round(lo, 3)} hi={np.round(hi, 3)} want={(w, d, h)} roles={list(out)}', flush=True)
os.makedirs(OUT, exist_ok=True)
for name, (w, d, h, fn) in KIT.items():
    if ONLY and name not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); PARTS.clear(); random.seed(1); fn(w, d, h); finish(name, w, d, h)
