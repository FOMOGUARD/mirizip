# 미리쏙 가구·소품 모델 만들기 (Blender 5, 배경 실행)
#   python -I kit.py <만들 폴더> [모델 이름 ...]
# 모양은 모두 여기 있는 코드로 직접 만들어요(외부 모델 없음). 이불은 천 시뮬레이션으로 주름을 만들어요.
# 좌표: 바닥 가운데가 원점, 앞면은 -y (화면에서는 +z). 단위 m. 결과는 pack.py가 kit.bin 하나로 묶어요.
import bpy, bmesh, sys, math, random, os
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
    o = newobj(vs, fs, role, col)   # 면 방향은 모서리를 나누기 전에 맞춰요: 나눈 뒤에 맞추면 조각마다 안팎이 뒤집힐 수 있어요
    act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = math.radians(50); apply(o); return o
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
# ---------- 천: 바람을 넣는 시뮬레이션으로 주름을 만들어요 ----------
def sim(o, frames, stiff=(.12, 18, 8), mass=.25, press=None, grow=0, grav=1, pin=None, cols=(), thick=.006, fric=12):
    """천 계산을 돌려 모양을 굳혀요. stiff = (굽힘, 당김, 비틀림), grow = 천을 얼마나 넉넉하게 할지(잔주름)"""
    sc = bpy.context.scene
    for c in cols:
        if 'col' not in c.modifiers: c.modifiers.new('col', 'COLLISION'); c.collision.thickness_outer = thick; c.collision.cloth_friction = fric
    m = o.modifiers.new('cl', 'CLOTH'); q = m.settings; q.quality = 6; q.mass = mass; q.bending_stiffness = stiff[0]; q.tension_stiffness = q.compression_stiffness = stiff[1]; q.shear_stiffness = stiff[2]; q.air_damping = 3
    if press: q.use_pressure = True; q.uniform_pressure_force = press
    q.shrink_min = -grow; q.effector_weights.gravity = grav; m.point_cache.frame_end = frames; m.collision_settings.distance_min = thick
    if pin: q.vertex_group_mass = pin; q.pin_stiffness = 6
    for f in range(1, frames + 1): sc.frame_set(f)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; sc.frame_set(1); me.shade_smooth()
    for c in cols:
        if 'col' in c.modifiers: c.modifiers.remove(c.modifiers['col'])
    return o
def plump(w, d, h, M, role='Tfab', col=0xffffff, press=2.3, grow=.055, n=(18, 18, 5), r=.04, seed=0, pipe=True, keep=.62):
    """속이 찬 쿠션: 위아래 박음질 선을 잡아 두고 부풀려서 잔주름이 지고, 박음질 선에는 도톰한 줄(파이핑)이 둘러져요"""
    o = puff(w, d, h, 0, 0, -h / 2, role, col, crown=.004, r=r, n=n, wr=.003, seed=seed); PARTS.pop(); me = o.data; vg = o.vertex_groups.new(name='p'); zt = h / 2 - r * .3
    for v in me.vertices:
        c = v.co
        if abs(abs(c.z) - zt) < h * .16 and min(w / 2 - abs(c.x), d / 2 - abs(c.y)) < r * .8: vg.add([v.index], .75, 'REPLACE')
    sim(o, 24, press=press, grow=grow, grav=.12, pin='p'); q = o.data
    for v in q.vertices: v.co.x = math.copysign(min(abs(v.co.x), w / 2 + .012), v.co.x); v.co.y = math.copysign(min(abs(v.co.y), d / 2 + .014), v.co.y)
    if keep < 1: dec(o, keep)
    o.data.transform(M); reg(o, role, col)
    if pipe:
        cr = r * 1.05
        for s in (1, -1) if pipe == 2 else (1,):
            P = [M @ Vector((cx + (cr + .004) * math.cos(t), cy + (cr + .004) * math.sin(t), s * zt)) for cx, cy, a0 in ((w / 2 - cr, d / 2 - cr, 0), (-w / 2 + cr, d / 2 - cr, 90), (-w / 2 + cr, -d / 2 + cr, 180), (w / 2 - cr, -d / 2 + cr, 270)) for t in [math.radians(a0 + 22.5 * k) for k in range(5)]]
            tube(P + [P[0]], .005, role, col, 5, None, 1)
    return o
def cushion(w, d, x, y, z, role, col, rx=0, rz=0, fat=1, N=18, keep=.6, stripe=None, seed=0):
    """등에 기대는 쿠션·베개: 네 귀가 뾰족하고 솔기에서 가운데로 주름이 모여요. stripe = 가로줄 색"""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X'); vs, fs, ids = [], [], {}
    def V(i, j, s):
        k = (i, j, 0 if i in (0, N) or j in (0, N) else s)
        if k not in ids: ids[k] = len(vs); a, b = 2 * i / N - 1, 2 * j / N - 1; vs.append((a * w * .53, b * d * .53, k[2] * (.012 + .03 * (1 - a * a) * (1 - b * b)) + .004 * noise.noise(Vector((i * .7 + seed * 9 + x * 9, j * .7, k[2] * 3)))))
        return ids[k]
    for i in range(N):
        for j in range(N): fs += [(V(i, j, 1), V(i + 1, j, 1), V(i + 1, j + 1, 1), V(i, j + 1, 1)), (V(i, j, -1), V(i, j + 1, -1), V(i + 1, j + 1, -1), V(i + 1, j, -1))]
    o = newobj(vs, fs, role, col); PARTS.pop(); sim(o, 30, (.05, 14, 5), .2, 4.2 * fat, .02, 0); q = o.data; P = np.array([v.co[:] for v in q.vertices]); c = (P.max(0) + P.min(0)) / 2; k = (w / np.ptp(P[:, 0]), d / np.ptp(P[:, 1])); kz = min(1, .19 * fat * (min(w, d) / .44) / max(1e-3, np.ptp(P[:, 2])))
    ring_ = [ids[(i, 0, 0)] for i in range(N)] + [ids[(N, j, 0)] for j in range(N)] + [ids[(i, N, 0)] for i in range(N, 0, -1)] + [ids[(0, j, 0)] for j in range(N, 0, -1)]; C = [0, N, 2 * N, 3 * N]
    for _ in range(6): A = P[ring_]; B = (np.roll(A, 1, 0) + np.roll(A, -1, 0)) / 2; B[C] = A[C]; P[ring_] = A * .4 + B * .6   # 솔기가 톱니처럼 울지 않게
    for v in q.vertices: p = (P[v.index] - c) * (k[0], k[1], kz); v.co = p
    edge = [M @ q.vertices[i].co for i in ring_]; S = []
    if stripe is not None:
        for t, hw in ((-.28, .006), (.28, .006)): S.append(layer(o, lambda f, t=t, hw=hw: abs(f.y / d - t) < max(hw, .5 / N) and f.z > 0, .004, role, stripe, .002))
    if keep < 1: dec(o, keep)
    for a in [o] + S: a.data.transform(M)
    reg(o, role, col); tube(edge[::2] + [edge[0]], .0035, role, col, 4, None, 1); return o
def drape(w, d, nx, ny, x, y, z, role, col, cols, frames=45, grow=.03, th=.012, bend=.6, keep=1, fringe=0):
    """떨어뜨려 걸친 담요: 천의 씨실·날실 방향을 질감 좌표로 기억해요"""
    o = grid(w, d, nx, ny, x, y, z, role, col); PARTS.pop(); uv = o.data.uv_layers.new(name='uv')
    for l in o.data.loops: v = o.data.vertices[l.vertex_index].co; uv.data[l.index].uv = (v.x - x, v.y - y)
    fl = box(6, 6, .02, 0, 0, -.02, 'x'); PARTS.pop(); sim(o, frames, (bend, 14, 5), .4, None, grow, 1, None, list(cols) + [fl], .008); bpy.data.objects.remove(fl)
    if fringe:   # 끝단의 술
        V = o.data.vertices; n = nx + 1
        for row, nxt in ((0, 1), (ny, ny - 1)):
            for i in range(0, n): a = V[row * n + i].co; b = V[nxt * n + i].co; t = (a - b).normalized() * fringe; e = a + t; e.z = max(.012, e.z - .012); tube([tuple(a), tuple(e)], .0042, role, col, 4, .002)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = th; s.offset = 1; apply(o); o.data.shade_smooth()
    if keep < 1: dec(o, keep)
    return reg(o, role, col)
# ---------- 침대 ----------
def bed(w, d, h, single=False, duv=0xf7f2e9, thr=0xd8c7ab, cush=0x98996f):
    y1 = d / 2; fw = w - .05   # 이불이 침대 틀 옆으로 살짝 내려와요
    box(w, .06, h - .06, 0, y1 - .03, .06, 'Twood', r=.024, seg=3); box(w - .08, .012, h - .5, 0, y1 - .064, .42, 'Twood', r=.005)
    for a in (-1, 1): box(.035, d - .06, .17, a * (fw / 2 - .0175), -.02, .12, 'Twood', r=.008); [box(.05, .05, .12, a * (fw / 2 - .06), b * (d / 2 - .09), 0, 'Twood', r=.008) for b in (-1, 1)]
    box(fw, .035, .2, 0, -d / 2 + .0175, .12, 'Twood', r=.014, seg=3)
    mw, md = fw - .085, d - .12; mt = box(mw, md, .25, 0, -.005, .2, 'fab', 0xfbf8f1, r=.06, seg=4)
    side = box(fw, d - .01, .28, 0, 0, 0, 'x', r=.01); PARTS.pop()
    def X(o):   # 틀 밖으로 나간 천은 틀에 붙이고, 아래로 접혀 납작해진 조각은 지워요 (뒤집힌 면이 검게 보여요)
        for v in o.data.vertices: v.co = Vector((max(-w / 2 - .004, min(w / 2 + .004, v.co.x)), max(-d / 2 - .01, v.co.y), max(.114, v.co.z)))
        b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if max(v.co.z for v in f.verts) < .1145 or f.calc_area() < 1e-8], context='FACES'); b.to_mesh(o.data); b.free()
    # 이불 → 접어 넘긴 윗단 → 발치의 짜임 담요를 차례로 떨어뜨려 걸쳐요
    L = md * .74; g = drape(w + .42, L, 46 if not single else 32, 40, 0, -md / 2 + L / 2 - .07, .5, 'fab', duv, [mt, side], 50, .035, .03, .9, .55)
    for v in g.data.vertices: q = v.co; k = max(0, min(1, (q.z - .42) / .05)); e = noise.noise(Vector((q.x * 2.2 + q.y * 1.1, q.y * 2.4, 3))); q.z += k * (.03 * (1 - abs(noise.noise(Vector((q.x * 2.1 + e * .9, q.y * 3.1 + e, 5)))) * 2.2) + .014 * (1 - abs(noise.noise(Vector((q.x * 5.3 + e, q.y * 4.1 - q.x * 2, 9)))) * 2)); q.x += (1 - k) * math.copysign(.014, q.x) * math.sin(q.y * 21 + 2 * e)
    X(g); top = -md / 2 + L - .07
    f = drape(w + .36, .34, 40 if not single else 28, 9, 0, top - .17, .56, 'fab', 0xfffdf8, [g, side], 40, .03, .034, .9); X(f)
    t = drape(w + .40, md * (.3 if not single else .32), 44 if not single else 30, 16, 0, -md / 2 + .2 + md * .15, .57, 'knit', thr, [g, side], 40, .012, .014, .8); X(t); bpy.data.objects.remove(side)
    z = .45; py = d / 2 - .06
    if not single:
        for a in (-1, 1): cushion(w * .44, .47, a * w * .235, py - .12, z + .2, 'fab', 0xfffdf8, rx=1.08, rz=a * .03, fat=1.05, seed=a); cushion(w * .41, .43, a * w * .225 + .01, py - .3, z + .165, 'fab', 0xe9dfce, rx=.86, rz=-a * .06, seed=a + 3)
        cushion(.42, .40, .05, py - .47, z + .17, 'fab', cush, rx=.8, rz=.14, seed=6)
    else: cushion(w * .7, .46, 0, py - .12, z + .2, 'fab', cush, rx=1.02, fat=1.05); cushion(w * .62, .42, .02, py - .3, z + .165, 'fab', 0xfffdf8, rx=.82, rz=.06, seed=2)
# ---------- 소파 ----------
def sofaback(c, h, x, d, k, T=Matrix.Translation): plump(c - .012, h - .37, .21, T((x, d / 2 - .225, .395 + (h - .39) / 2)) @ Matrix.Rotation(math.pi / 2 + .15, 4, 'X'), press=2.2, grow=.018, r=.085, seed=k + 9, n=(18, 16, 7))
def sofaarm(aw, d, x, y, k): plump(aw, d, .46, Matrix.Translation((x, y, .325)), press=.9, grow=.008, r=.06, seed=k, n=(6, 18, 9), pipe=False)
def sofa(w, d, h, n, pil=True, ends=(1, 1)):
    aw = .17; T = Matrix.Translation; leg4(w - .06, d - .06, .1, .07, .02, .014, 'Dwood', 0xa98660, .0)
    box(w - .03, d - .05, .17, 0, .01, .085, 'Tfab', r=.035, seg=3)
    for k, a in enumerate((-1, 1)): sofaarm(aw, d, a * (w / 2 - aw / 2), 0, k)
    box(w - aw * 2 + .02, .15, h - .2, 0, d / 2 - .078, .1, 'Tfab', r=.06, seg=4); iw = w - aw * 2; c = iw / n
    for k in range(n): x = -iw / 2 + c * (k + .5); plump(c - .008, d - .19, .2, T((x, -.09, .345)), press=1.5, grow=.014, seed=k + 3); sofaback(c, h, x, d, k)
    if pil:
        cushion(.47, .46, -iw / 2 + .24, d / 2 - .44, .635, 'fab', 0xf6efe2, rx=1.1, rz=-.22, stripe=0xe9dcc4, seed=1); cushion(.42, .4, -iw / 2 + .5, d / 2 - .52, .6, 'fab', 0xe3d4ba, rx=1.0, rz=.14, seed=2)
        if n > 2: cushion(.46, .44, iw / 2 - .24, d / 2 - .44, .625, 'fab', 0xf6efe2, rx=1.1, rz=.2, stripe=0xe9dcc4, seed=3)
def lsofa(w, d, h):
    sd, cw, aw = .95, .95, .17; y0 = d / 2 - sd / 2; T = Matrix.Translation
    for x, y in ((-w / 2 + .09, d / 2 - .09), (w / 2 - .09, d / 2 - .09), (-w / 2 + .09, d / 2 - sd + .09), (w / 2 - .09, -d / 2 + .09), (w / 2 - cw + .09, -d / 2 + .09)): tube([(x, y, 0), (x, y, .1)], .014, 'Dwood', 0xa98660, 8, .02)
    box(w - .03, sd - .05, .17, 0, y0 + .01, .085, 'Tfab', r=.035, seg=3); box(cw - .03, d - sd + .1, .17, w / 2 - cw / 2, -d / 2 + (d - sd) / 2 + .05, .085, 'Tfab', r=.035, seg=3)
    sofaarm(aw, sd, -w / 2 + aw / 2, y0, 0); sofaarm(aw, d, w / 2 - aw / 2, 0, 2); box(w - aw * 2 + .02, .15, h - .2, 0, d / 2 - .078, .1, 'Tfab', r=.06, seg=4)
    iw = w - aw * 2; c1 = cw - aw; c = (iw - c1) / 2
    for k in range(3):
        cc = c if k < 2 else c1; x = -iw / 2 + c * (k + .5) if k < 2 else iw / 2 - c1 / 2
        if k < 2: plump(c - .008, sd - .19, .2, T((x, y0 - .09, .345)), press=1.5, grow=.014, seed=k)
        else: plump(c1 - .008, d - .19, .2, T((x, -.09, .345)), press=1.5, grow=.014, seed=5, n=(18, 32, 5))
        sofaback(cc, h, x, d, k)
    cushion(.47, .46, -iw / 2 + .24, d / 2 - .44, .635, 'fab', 0xf6efe2, rx=1.1, rz=-.22, stripe=0xe9dcc4, seed=1); cushion(.42, .4, -iw / 2 + .5, d / 2 - .52, .6, 'fab', 0xe3d4ba, rx=1.0, rz=.14, seed=2); cushion(.45, .43, iw / 2 - .25, d / 2 - .44, .625, 'fab', 0xf6efe2, rx=1.1, rz=.2, stripe=0xe9dcc4, seed=3)
# ---------- 탁자·의자 ----------
def table(w, d, h):
    slab(w, d, .032, 0, 0, h - .032, 'Twood', cr=.09, r=.012, cseg=6, rseg=3); leg4(w, d, h - .03, .1, .027, .016, splay=.03, seg=10)
    for b in (-1, 1): box(w - .24, .02, .06, 0, b * (d / 2 - .1), h - .092, 'Twood', r=.004)
    for a in (-1, 1): box(.02, d - .24, .06, a * (w / 2 - .1), 0, h - .092, 'Twood', r=.004)
def rtable(w, d, h):
    r = w / 2; lathe([(r - .03, 0), (r - .004, .012), (r, .02), (r - .004, .03), (r - .02, .034)], 0, 0, h - .034, 'Twood', seg=40)
    lathe([(.19, 0), (.2, .008), (.19, .022), (.09, .04), (.05, .12), (.042, h * .5), (.06, h - .1), (.13, h - .034)], 0, 0, 0, 'Twood', seg=28)
def drum(r, h, top, n, k=1, fd=.011, inset=.018):   # 둥근 통: 도톰한 상판 + 반원 홈이 촘촘한 옆면
    lathe([(r - .012, 0), (r - .003, .004), (r, .012), (r, top - .012), (r - .004, top - .003), (r - .014, top)], 0, 0, h - top, 'Twood', seg=64, sy=k); N = n * 6; R = r - inset; vs = []
    for z in (.0, h - top + .002):
        for i in range(N): a = 2 * math.pi * i / N; q = R - fd * (1 - abs(math.sin(math.pi * (i % 6) / 6)) ** .6); vs.append((q * math.cos(a), q * math.sin(a) * k, z))
    o = newobj(vs, [(i, (i + 1) % N, N + (i + 1) % N, N + i) for i in range(N)], 'Twood'); o.data['vg'] = 1; q = o.data.attributes.new('k', 'FLOAT', 'POINT'); q.data.foreach_set('value', [(.62, .9, 1, 1.04, 1, .9)[i % 6] for _ in (0, 1) for i in range(N)])
def coffee(w, d, h): drum(w / 2, h, .045, max(30, round(w * 46)), d / w)
def chair(w, d, h):   # 둥글게 감싸는 나무 등받이 + 도톰한 방석
    sh = .43; fx, bx = w / 2 - .03, w / 2 - .035
    for a in (-1, 1):
        tube([(a * (fx + .005), -d / 2 + .03, 0), (a * fx, -d / 2 + .045, sh)], .015, 'Twood', r2=.0195, seg=10)
        tube([(a * (bx + .005), d / 2 - .025, 0), (a * bx, d / 2 - .07, sh), (a * (bx - .005), d / 2 - .066, h - .12), (a * (bx - .008), d / 2 - .068, h - .035)], .015, 'Twood', r2=.0175, seg=10, smooth=5)
        box(.018, d - .12, .045, a * (fx - .005), -.005, sh - .055, 'Twood', r=.004)
    box(w - .08, .018, .045, 0, -d / 2 + .047, sh - .055, 'Twood', r=.004); box(w - .08, .018, .045, 0, d / 2 - .07, sh - .055, 'Twood', r=.004)
    slab(w - .03, d - .07, .02, 0, -.005, sh - .012, 'Twood', cr=.05, r=.006, cseg=4); plump(w - .045, d - .09, .062, Matrix.Translation((0, -.012, sh + .036)), 'fab', 0xc9b8a2, press=1.2, grow=.02, n=(13, 13, 3), r=.026, pipe=False, keep=.7)
    # 휘어진 등받이 판
    N = 16; vs = []; fs = []; hh = .13
    for i in range(N + 1):
        t = i / N * 2 - 1; x = t * (w / 2 - .012); y = d / 2 - .012 - .06 * (t * t) + 0; top = h - .012 * t * t
        for dz, dy in ((-hh, -.010), (-hh + .009, -.018), (-.010, -.018), (0, -.009), (0, .002), (-.010, .010), (-hh + .009, .010), (-hh, .002)): vs.append((x, y + dy - .004, top + dz))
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
    s = h / .42; lathe([(.07 * s, 0), (.078 * s, .004 * s), (.078 * s, .012 * s), (.07 * s, .02 * s), (.03 * s, .028 * s), (.024 * s, .05 * s), (.03 * s, .09 * s), (.03 * s, .17 * s), (.02 * s, .2 * s), (.02 * s, .25 * s)], x, y, z, 'metal', 0xcfa45a, 28)
    o = lathe([(.02 * s, .212 * s), (.118 * s, .214 * s), (.13 * s, .222 * s), (.134 * s, .25 * s), (.13 * s, .3 * s), (.113 * s, .35 * s), (.083 * s, .39 * s), (.045 * s, .413 * s), (.004, .42 * s)], x, y, z, 'glow', 0xfff0d8, 36)
    q = o.data.attributes.new('k', 'FLOAT', 'POINT'); q.data.foreach_set('value', [.62 + .38 * min(1, max(0, 1 - abs((v.co.z - z) / s - .315) / .11)) for v in o.data.vertices])
def arclamp(w, d, h):
    lathe([(.14, 0), (.145, .008), (.14, .022), (.02, .03), (.012, .05)], -.02, 0, 0, 'metal', 0xc9a25c, 28)
    tube([(-.02, 0, .03), (-.02, 0, h * .55), (-.015, 0, h * .82), (.03, 0, h * .95), (.1, 0, h - .012), (.15, 0, h - .06), (.155, 0, h - .1)], .009, 'metal', 0xc9a25c, 8, smooth=6)
    X = .06; lathe([(.105, 0), (.112, .002), (.105, .05), (.08, .09), (.04, .115), (.012, .125)], .06 + .0, 0, h - .22, 'metal', 0xc9a25c, 24); ball(.045, .06, 0, h - .2, 'glow', 0xffe9c4, 2)
# ---------- 식물 ----------
def leaf(M, L, W, droop, col, seg=5):   # 가운데 잎맥이 밝고 가장자리가 살짝 말린 잎
    vs, fs, kk = [], [], []
    for i in range(seg + 1):
        t = i / seg; ww = W * math.sin(math.pi * min(1, t * .9 + .1)) ** .75 * (1 - t * .22); z = -droop * t * t * L; y = t * L
        vs += [M @ Vector((-ww, y, z + ww * .16)), M @ Vector((-ww * .5, y, z + ww * .24)), M @ Vector((0, y, z)), M @ Vector((ww * .5, y, z + ww * .24)), M @ Vector((ww, y, z + ww * .16))]; e = .72 + .34 * t; kk += [e * .95, e * 1.08, e * 1.5, e * 1.0, e * .82]
    for i in range(seg):
        for k in range(4): fs.append((i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5))
    return vs, fs, kk
def leaves(spots, L, W, cols, rnd, seg=4):
    for n0, col in enumerate(cols):
        V, F, K = [], [], []
        for (p, az, el) in spots[n0::len(cols)]:
            M = Matrix.Translation(p) @ Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(el, 4, 'X') @ Matrix.Rotation(rnd.uniform(-.4, .4), 4, 'Y'); s = rnd.uniform(.75, 1.15); v, f, k = leaf(M, L * s, W * s, rnd.uniform(.2, .6), col, seg); n = len(V); V += v; F += [tuple(i + n for i in q) for q in f]; K += k
        if V: newobj(V, F, 'leaf', col).data.attributes.new('k', 'FLOAT', 'POINT').data.foreach_set('value', K)
GREEN = [0x55743a, 0x718c48, 0x435f31, 0x829b55]
def pot(x, y, z, r, h, col):   # 둥글게 부푼 도자기 화분과 흙
    lathe([(r * .62, 0), (r * .72, .005), (r * .9, h * .25), (r, h * .6), (r * .97, h * .9), (r * .93, h), (r * .86, h), (r * .85, h * .9)], x, y, z, 'matte', col, 32); o = lathe([(r * .86, 0), (r * .5, h * .03), (.004, h * .04)], x, y, z + h * .88, 'matte', 0x8a725a, 20)
def leafplant(x, y, z, h, n, L, W, pc, seed):
    rnd = random.Random(seed); ph = h * .42; pot(x, y, z, ph * .55, ph, pc); leaves([(Vector((x + rnd.uniform(-.2, .2) * ph, y + rnd.uniform(-.2, .2) * ph, z + ph * .9 + rnd.random() * (h - ph) * .4)), rnd.random() * 6.28, rnd.uniform(.2, 1.2)) for _ in range(n)], L, W, GREEN[:2], rnd, 3)
def ficus(w, d, h, seed=1):   # 잎이 큰 관엽수: 곧게 벌어진 줄기 여러 대, 줄기 위쪽에만 둥근 잎이 좌우로 번갈아 달려 사이가 비쳐 보여요
    rnd = random.Random(seed); ph = h * .29; R = min(w, d); r = R * .39; pot(0, 0, 0, r, ph, 0xe9dfd0); spots = []
    for s, (a, lean, top) in enumerate(((.5, .30, .97), (1.9, .40, .80), (3.1, .34, .90), (4.3, .42, .72), (5.5, .36, .84), (2.5, .10, .78))):
        u = Vector((math.cos(a), math.sin(a), 0)); P = [u * .03 + Vector((0, 0, ph * .88)), u * lean * R * .5 + Vector((0, 0, ph + (h * top - ph) * .5)), u * lean * R + Vector((0, 0, h * top - .05))]
        tube(P, .0085, 'matte', 0x7d7a4c, 6, .004, 4)
        for k in range(7): t = .4 + .6 * k / 6; p = P[0].lerp(P[1], t * 2) if t < .5 else P[1].lerp(P[2], t * 2 - 1); spots.append((p, a - 1.57 + (1 if k % 2 else -1) * (1.25 - .55 * t) + rnd.uniform(-.2, .2), .25 + .35 * t + rnd.uniform(-.15, .15)))
        spots.append((P[2], a - 1.57, .75))
    rnd.shuffle(spots); leaves(spots, R * .36, R * .125, (0x687f40, 0x7f944c, 0x536a36, 0x93a25a), rnd, 6)
def florets(c, r, col, rnd, out, n=46, sq=.85):   # 수국 한 송이: 네 잎짜리 작은 꽃이 공처럼 모여요
    V, F, K = out.setdefault(col, ([], [], [])); off = rnd.random() * 6.28; m = len(V); N0, N1 = 10, 5
    for i in range(N1 + 1):   # 안쪽을 채우는 어두운 속
        a = math.pi * i / N1
        for j in range(N0): b = 2 * math.pi * j / N0; V.append(c + Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a) * sq)) * r * .86); K.append(.66)
    F += [(m + i * N0 + j, m + (i + 1) * N0 + j, m + (i + 1) * N0 + (j + 1) % N0, m + i * N0 + (j + 1) % N0) for i in range(N1) for j in range(N0)]
    for i in range(n):
        z = 1 - 1.75 * (i + .5) / n; a = i * 2.39996 + off; q = math.sqrt(max(0, 1 - z * z)); d = Vector((q * math.cos(a), q * math.sin(a), z)); t = d.orthogonal().normalized(); t = Matrix.Rotation(rnd.random() * 1.57, 4, d) @ t; u = d.cross(t); p = c + Vector((d.x, d.y, d.z * sq)) * r * rnd.uniform(.9, 1.03); s = r * .27; sh = rnd.uniform(.9, 1.06) * (.84 + .16 * max(0, z))
        for e, g in ((t, u), (u, -t), (-t, -u), (-u, t)): m = len(V); V += [p, p + (e * .8 + g * .55) * s + d * s * .22, p + e * s * 1.25 + d * s * .1, p + (e * .8 - g * .55) * s + d * s * .22]; F.append((m, m + 3, m + 2, m + 1)); K += [.74 * sh, sh, sh, sh]
def bloomout(out):
    for col, (V, F, K) in out.items(): newobj(V, F, 'leaf', col).data.attributes.new('k', 'FLOAT', 'POINT').data.foreach_set('value', K)
WHITES = (0xfdf9ea, 0xf3f0d6, 0xe4e9bf)
def glassvase(x, y, z, r, h, stems, rnd):   # 맑은 유리 꽃병: 물과 줄기가 비쳐요
    lathe([(r * .7, 0), (r * .9, .006), (r, h * .3), (r * .98, h * .62), (r * .74, h * .9), (r * .8, h)], x, y, z, 'glass', 0xffffff, 28); lathe([(r * .8, 0), (r * .92, h * .28), (r * .9, h * .5), (.003, h * .5)], x, y, z + .008, 'glass', 0xdfeee4, 24); lathe([(r * .79, 0), (r * .83, .003), (r * .79, .006)], x, y, z + h - .003, 'gloss', 0xf4f8f6, 28)
    for p in stems: a = math.atan2(p.y - y, p.x - x) + math.pi; tube([(x + math.cos(a) * r * .5, y + math.sin(a) * r * .5, z + .014), (x - math.cos(a) * r * .25, y - math.sin(a) * r * .25, z + h * .92), tuple(p)], .0028, 'leaf', 0x7fa05a, 5, smooth=3)
def hydrangea(x, y, z, h, vr, vh, n, spread, br, seed, cols=WHITES, glass=True, vc=0xf6f1e8):   # 수국 꽃다발
    rnd = random.Random(seed); P = []; fl = {}; sp = []
    for k in range(n): a = k * 2.4 + seed; q = math.sqrt((k + .25) / n); R = spread * q; P.append(Vector((x + math.cos(a) * R, y + math.sin(a) * R, z + h - br - R * R / spread * .55 + rnd.uniform(-.012, .012))))
    if glass: glassvase(x, y, z, vr, vh, P, rnd)
    else: lathe([(vr * .62, 0), (vr * .8, .006), (vr, vh * .36), (vr * .84, vh * .7), (vr * .42, vh * .9), (vr * .46, vh), (vr * .36, vh * .97)], x, y, z, 'gloss', vc, 28); [tube([(x, y, z + vh * .9), tuple(p)], .0026, 'leaf', 0x7fa05a, 4) for p in P]
    for k, p in enumerate(P): florets(p, br * rnd.uniform(.85, 1.12), cols[k % len(cols)], rnd, fl)
    for k in range(int(n * 2.6)): a = k * 2.4 + 1; R = spread * rnd.uniform(.35, .85); sp.append((Vector((x + math.cos(a) * R * .55, y + math.sin(a) * R * .55, z + vh + (h - vh) * rnd.uniform(.05, .62))), a - 1.57, rnd.uniform(.1, .9)))
    leaves(sp, spread * .8, spread * .24, GREEN[:3], rnd, 4); bloomout(fl)
def sprays(x, y, z, h, vr, vh, n, seed, glass=True, vc=0xf6f1e8, fc=(0xfffdf4, 0xf3f2dc), spread=.5):   # 잔꽃과 잎이 달린 가지를 풍성하게 꽂은 꽃병
    rnd = random.Random(seed); T = []; sp = []; fl = {}
    for k in range(n): a = k * 2.4; R = h * spread * .6 * math.sqrt((k + .3) / n) * rnd.uniform(.9, 1.06); T.append(Vector((x + math.cos(a) * R, y + math.sin(a) * R, z + h * rnd.uniform(.9, 1) - R * R / h * 1.3)))
    if glass: glassvase(x, y, z, vr, vh, T, rnd)
    else: lathe([(vr * .62, 0), (vr * .8, .006), (vr, vh * .36), (vr * .84, vh * .7), (vr * .42, vh * .9), (vr * .46, vh), (vr * .36, vh * .97)], x, y, z, 'gloss', vc, 28); [tube([(x, y, z + vh * .9), tuple(p)], .0024, 'leaf', 0x7f8f55, 4) for p in T]
    O = Vector((x, y, z + vh * .92))
    for k, p in enumerate(T):
        a = math.atan2(p.y - y, p.x - x)
        for j in range(4): t = .22 + .58 * j / 3; q = O.lerp(p, t) + Vector((rnd.uniform(-.012, .012), rnd.uniform(-.012, .012), 0)); sp.append((q, a - 1.57 + (1.1 if j % 2 else -1.1) + rnd.uniform(-.3, .3), rnd.uniform(.1, .9)))
        for j in range(2): florets(p + Vector((rnd.uniform(-.026, .026), rnd.uniform(-.026, .026), rnd.uniform(-.03, .01))), h * rnd.uniform(.046, .07), fc[(k + j) % len(fc)], rnd, fl, 11)
        V, F, K = fl.setdefault(fc[0], ([], [], []))   # 사이사이 흩날리는 잔꽃
        for j in range(9):
            d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.2, 1))).normalized(); c = p + d * h * rnd.uniform(.07, .13); u = d.orthogonal().normalized() * h * .0125; v = d.cross(u); m = len(V); V += [c + u, c + v, c - u, c - v]; F.append((m, m + 1, m + 2, m + 3)); K += [1, .92, 1, .95]
    leaves(sp, h * .16, h * .042, GREEN, rnd, 3); bloomout(fl)
def flowers(x, y, z, s=1, **k): hydrangea(x, y, z, .41 * s, .07 * s, .19 * s, 11, .165 * s, .072 * s, 2)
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
    for c in range(3): newobj(V[c], F[c], 'leafm', (0x4a6340, 0x587148, 0x335a38)[c], smooth=False)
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
def fridge(w, d, h, kind):   # 매끈한 문 + 가는 은색 테 + 손을 넣는 어두운 홈. 옆판과 문 사이에는 얇은 틈이 보여요
    BD = .062; y0 = -d / 2; DK = 0x26282b; g = .0026; box(w, d - BD - .01, h - .034, 0, (BD + .01) / 2, .03, 'gloss', 0xd3d2ce, r=.006); bx(w - .01, .012, h - .05, 0, y0 + BD + .004, .036, 'matte', DK); bx(w - .06, d - .14, .03, 0, .02, .008, 'matte', DK); box(w - .012, d - BD - .03, .006, 0, (BD + .012) / 2, h - .006, 'gloss', 0xdfdedb, r=.002, seg=1)
    [cyl(.02, .014, a * (w / 2 - .07), y0 + .05, .007, col=DK, seg=14) for a in (-1, 1)]; bx(w - .05, .016, .034, 0, y0 + .034, .004, 'matte', DK)   # 문 밑을 막는 어두운 걸레받이
    def door(x0, x1, z0, z1):   # 문: 은색 몸통 위에 색 입힌 앞판
        ww, hh = x1 - x0 - 2 * g, z1 - z0 - 2 * g; x = (x0 + x1) / 2; box(ww, BD - .006, hh, x, y0 + BD / 2 + .003, z0 + g, 'metal', 0x9a9692, r=.004, seg=2); box(ww - .004, .012, hh - .004, x, y0 + .006, z0 + g + .002, 'Tgloss', r=.0045, seg=3)
    def groove(x, z0, z1, up=True): box(.02, .02, z1 - z0, x, y0 + .0085, z0, 'matte', DK, r=.006, seg=2); box(.005, .008, z1 - z0 - .01, x + (.0085 if x > 0 else -.0085), y0 + .003, z0 + .005, 'metal', 0xdadad8, r=.002, seg=1)
    def pocket(z, a=0, ww=None): bx((ww or w) - .012, .012, .022, a, y0 + .03, z, 'matte', DK); box((ww or w) - .012, .006, .004, a, y0 + .012, z + .019, 'metal', 0xdadad8, r=.0015, seg=1)
    if kind == 2:
        door(-w / 2, 0, .04, h); door(0, w / 2, .04, h); [groove(a * .032, h * .34, h * .8) for a in (-1, 1)]; box(.16, .004, .26, -w * .27, y0 - .0005, h * .56, 'gloss', 0x1d1f22, r=.002, seg=1); box(.11, .003, .1, -w * .27, y0 - .0025, h * .575, 'gloss', 0x3a3d42, r=.001, seg=1); bx(.05, .001, .008, -w * .27, y0 - .0035, h * .675, 'glow', 0xcfe3f0)
    elif kind == 1: s_ = h * .36; door(-w / 2, w / 2, .04, s_); pocket(s_ + .001); door(-w / 2, w / 2, s_ + .022, h); groove(-w / 2 + .04, h * .5, h * .78); bx(.07, .001, .009, w * .25, y0 - .0006, h * .9, 'glow', 0xcfe3f0)
    else:
        s_ = h * .44
        for a in (-1, 1): x0, x1 = sorted((0, a * w / 2)); door(x0, x1, .04, s_); door(x0, x1, s_ + .022, h)
        pocket(s_ + .001); [groove(a * .03, h * .5, h * .74) for a in (-1, 1)]; bx(.06, .001, .009, -w * .25, y0 - .0006, h * .93, 'glow', 0xcfe3f0)
def washer(w, d, h):   # 드럼 세탁기: 큰 검은 유리문과 은색 테, 통 안쪽, 위쪽 조작부와 세제 서랍
    DK = 0x26282b; F = .045; y0 = -d / 2 + .028; bx(w - .07, d - .12, .03, 0, .02, 0, 'matte', DK); box(w - .006, d - F - .03, h - .03, 0, y0 + F + (d - F - .03) / 2, .022, 'gloss', 0xf1f0ed, r=.008); box(w, F, h - .17, 0, y0 + F / 2, .022, 'Tgloss', r=.008, seg=3); box(w, F, .122, 0, y0 + F / 2, h - .145, 'Tgloss', r=.008, seg=3); box(w, d - .03, .018, 0, .014, h - .018, 'Tgloss', r=.006); zc = .022 + (h - .17) * .53; R = min(w * .4, (h - .2) * .42)
    def L(prof, role, col, seg=64): o = lathe(prof, 0, 0, 0, role, col, seg); o.data.transform(Matrix.Translation((0, y0, zc)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); return o
    L([(R, -.001), (R, .012), (R - .006, .02), (R - .022, .023), (R - .028, .018)], 'metal', 0xdcdcda); L([(R - .026, .014), (R - .034, .026), (R * .78, .031)], 'gloss', 0x141518); Q = R * .78
    L([(Q, .0312), (Q - .008, .0316)], 'gloss', 0x3b4046); L([(Q - .008, .0316), (Q * .78, .0322)], 'gloss', 0x262b30); L([(Q * .78, .0325), (Q * .42, .033)], 'gloss', 0x353b41); L([(Q * .42, .0333), (.003, .034)], 'gloss', 0x262b30)
    newobj([Vector((math.cos(t) * Q * r_, y0 - .0352, zc + math.sin(t) * Q * r_)) for r_, ts in ((.92, range(10, 21)), (.74, range(20, 9, -1))) for t in [math.pi * i / 24 + .5 for i in ts]], [tuple(range(22))], 'gloss', 0x5b646c)
    box(.012, .016, .1, R - .018, y0 - .026, zc - .05, 'metal', 0xe6e6e4, r=.005, seg=2); zp = h - .088; bx(w * .29, .002, .074, -w * .31, y0 - .0006, zp - .037, 'matte', 0xc9c8c4); box(w * .285, .006, .07, -w * .31, y0 - .0008, zp - .035, 'Tgloss', r=.002, seg=2); bx(w * .2, .002, .008, -w * .31, y0 - .004, zp + .018, 'matte', 0xb4b3af)
    o = lathe([(.036, 0), (.036, .004), (.03, .006), (.029, .022), (.025, .025), (.003, .0255)], 0, 0, 0, 'metal', 0xe2e2e0, 40); o.data.transform(Matrix.Translation((0, y0, zp)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); bx(.002, .002, .012, 0, y0 - .0262, zp + .01, 'matte', DK)
    box(w * .3, .005, .05, w * .29, y0 - .0005, zp - .025, 'gloss', 0x15171a, r=.002, seg=1); [bx(.02, .001, .004, w * .2 + .03 * k, y0 - .0034, zp + .006, 'glow', 0xcfe3f0) for k in range(3)]; [cyl(.0032, .001, w * .18 + .022 * k, y0 - .0036, zp - .01, 'y', 'glow', 0xcfe3f0, 8, .0002) for k in range(6)]
# ---------- 러그·액자·소품 ----------
def rug(w, d, h): slab(w, d, .018, 0, 0, 0, 'Trug', cr=.025, r=.009, cseg=3, rseg=3)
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
def apple(x, y, z, r=.036, c=0xa4bd55): ball(r, x, y, z + r * .9, 'gloss', c, 3, (1, 1, .9)); tube([(x, y, z + r * 1.65), (x + .004, y, z + r * 2.05)], .002, 'matte', 0x6b5138, 4)
def bouquet(x, y, z, h, vr, vh, n, vc, fc, seed, br=.04, spread=.15, green=True): hydrangea(x, y, z, h, vr, vh, max(6, n * 2 // 3), spread, br * 1.45, seed, fc, False, vc)
def twigs(x, y, z, h, vr, vh, n, vc, lc, seed, L=.045, W=.013):   # 유칼립투스 가지
    rnd = random.Random(seed); lathe([(vr * .7, 0), (vr * .9, .008), (vr, vh * .4), (vr * .7, vh * .82), (vr * .34, vh * .95), (vr * .4, vh), (vr * .28, vh * .97)], x, y, z, 'matte', vc, 20); sp = []
    for k in range(n):
        a = k * 6.283 / n + rnd.uniform(-.3, .3); r = h * .3 * rnd.uniform(.5, 1.1); t = [Vector((x, y, z + vh * .9)), Vector((x + math.cos(a) * r * .4, y + math.sin(a) * r * .4, z + vh + (h - vh) * .55)), Vector((x + math.cos(a) * r, y + math.sin(a) * r, z + h * rnd.uniform(.85, 1)))]; tube(t, .002, 'leaf', 0x8a7a55, 4, smooth=2)
        for j in range(8): q = .25 + .75 * j / 7; p = t[0].lerp(t[1], q * 2) if q < .5 else t[1].lerp(t[2], q * 2 - 1); sp.append((p, a - 1.57 + (1.2 if j % 2 else -1.2), rnd.uniform(.2, .8)))
    leaves(sp, L, W, lc, rnd, 3)
# 주방
def k_sink():   # 속이 움푹한 사각 싱크볼: bowl은 상판 아래로 파인 속, hole은 그 자리를 지키는 뚜껑(화면에는 안 보여요)
    w, d, t = .7, .42, .022; R = lambda w, d, r, n=6: [(cx * (w / 2 - r) + r * math.cos(math.radians(a0 + 90 * k / n)), cy * (d / 2 - r) + r * math.sin(math.radians(a0 + 90 * k / n))) for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for k in range(n + 1)]
    O, A = R(w, d, .035), R(w - 2 * t, d - 2 * t, .03); n = len(O); newobj([(*p, .0005) for p in O] + [(*p, .005) for p in R(w - .006, d - .006, .034)] + [(*p, .005) for p in A] + [(*p, .001) for p in A], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], 'metal', 0xd9dad8)
    L = [(0, 0, .003), (.004, .004, -.02), (.008, .03, -.15), (.03, .05, -.178), (.07, .07, -.185)]; vs = []
    for ins, rr, z in L: vs += [(*p, z) for p in R(w - 2 * t - 2 * ins, d - 2 * t - 2 * ins, max(.012, .03 + rr * .3))]
    o = newobj(vs, [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(L) - 1) for i in range(n)] + [tuple((len(L) - 1) * n + i for i in range(n))], 'bowl', 0xb9bbba); o.data.attributes.new('k', 'FLOAT', 'POINT').data.foreach_set('value', [(.95, .8, .5, .6, .74)[j] for j in range(len(L)) for _ in range(n)])
    o = newobj([(*p, .0062) for p in A], [tuple(range(n))], 'hole'); lathe([(.045, 0), (.044, .004), (.03, .002), (.004, .003)], 0, .07, -.184, 'bowl', 0xe4e4e2, 24)
    y = d / 2 + .032; lathe([(.027, 0), (.027, .008), (.018, .013), (.0165, .05)], 0, y, 0, 'metal', 0xcfd0ce, 20)
    tube([(0, y, .04), (0, y, .22), (0, y - .025, .295), (0, y - .09, .33), (0, y - .155, .3), (0, y - .172, .235)], .0115, 'metal', 0xcfd0ce, 12, smooth=6); cyl(.0145, .04, 0, y - .174, .225, role='metal', col=0xb9bab8, seg=14); tube([(.014, y, .06), (.07, y - .005, .1)], .0065, 'metal', 0xcfd0ce, 8)
    pump(.3, y + .005, 0, .029, .12, 0x8a5a34); pump(.225, y + .01, 0, .026, .1, WHT, 0xc9d1bf); box(.085, .055, .03, -.27, y - .005, 0, 'matte', 0xd9c06a, r=.01, seg=2)
def k_oven():   # 인덕션 아래 빌트인 오븐: 원점은 바닥, 앞면이 -y로 살짝 나와요
    z0, H_, W = .23, .595, .596; box(W, .02, H_, 0, 0, z0, 'gloss', 0x1d1e21, r=.004, seg=2); box(W, .004, .105, 0, -.0115, z0 + H_ - .107, 'metal', 0xc2c0bb, r=.0015, seg=1); box(W, .004, .028, 0, -.0115, z0 + .002, 'metal', 0xc2c0bb, r=.0015, seg=1)
    box(W - .13, .001, H_ - .24, 0, -.0105, z0 + .07, 'gloss', 0x34302b, r=0); [bx(W - .16, .0006, .003, 0, -.0112, z, 'matte', 0x6d665c) for z in (z0 + .18, z0 + .29)]; box(.13, .002, .04, 0, -.0142, z0 + H_ - .075, 'gloss', 0x17181a, r=.001, seg=1); bx(.05, .0006, .012, 0, -.0154, z0 + H_ - .061, 'glow', 0xffe9c8)
    for a in (-1, 1): cyl(.019, .02, a * .2, -.022, z0 + H_ - .055, 'y', 'metal', 0xdcdbd7, 24, .003); bar((a * .23, -.012, z0 + H_ - .15), (a * .23, -.045, z0 + H_ - .15), .006, 'metal', 0xd4d3cf)
    bar((-.255, -.046, z0 + H_ - .15), (.255, -.046, z0 + H_ - .15), .0085, 'metal', 0xdcdbd7, 12)
def k_hob():
    slab(.58, .5, .008, 0, 0, 0, 'gloss', 0x1f2023, cr=.015, r=.002, cseg=2, rseg=1)
    for x, y, r in ((-.145, .105, .085), (.145, .105, .1), (-.145, -.1, .1), (.145, -.1, .075)):
        for q in (1, .55): n = 28; a = [2 * math.pi * k / n for k in range(n)]; newobj([(x + math.cos(t) * r * q, y + math.sin(t) * r * q, .0092) for t in a] + [(x + math.cos(t) * (r * q - .0035), y + math.sin(t) * (r * q - .0035), .0092) for t in a], [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], 'matte', 0x9a9b9f, smooth=False)
    for k in range(5): lathe([(.006, 0), (.002, .0004)], -.08 + .04 * k, -.225, .008, 'matte', 0xb9babd, 8)
def k_pot(c=WHT):
    r, h = .105, .105; lathe([(r * .88, 0), (r * .97, .008), (r, .03), (r, h), (r + .004, h + .003)], 0, 0, 0, 'gloss', c, 30); lathe([(r + .005, 0), (r + .004, .006), (r * .8, .024), (r * .3, .036), (.012, .038)], 0, 0, h + .002, 'gloss', c, 30); lathe([(.008, 0), (.008, .01), (.019, .014), (.02, .024), (.01, .03)], 0, 0, h + .038, 'metal', BRASS, 14)
    for a in (-1, 1): tube([(a * (r - .004), -.036, h - .02), (a * (r + .032), -.026, h - .016), (a * (r + .032), .026, h - .016), (a * (r - .004), .036, h - .02)], .0085, 'gloss', c, 8, smooth=4)
def k_pan():
    r = .088; lathe([(r * .82, 0), (r * .92, .005), (r, .05), (r * .96, .05), (r * .86, .01), (.004, .009)], 0, 0, 0, 'gloss', 0xc7a98c, 26); tube([(-r * .7, -r * .7, .042), (-r * 1.1, -r * 1.1, .058), (-r * 2.05, -r * 2.05, .066)], .0095, 'matte', WOOD2, 8, smooth=3); lathe([(r * .86, 0), (.004, .001)], 0, 0, .026, 'gloss', 0xbf8a66, 20)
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
def d_vase(): sprays(0, 0, 0, .52, .068, .2, 18, 7, spread=.9)
def d_candle():
    for x, y, h in ((-.04, 0, .16), (.045, .02, .11)): lathe([(.034, 0), (.034, .005), (.008, .012), (.007, h * .8), (.017, h * .88), (.017, h)], x, y, 0, 'metal', BRASS, 16); lathe([(.0095, 0), (.009, .11), (.003, .113)], x, y, h - .008, 'matte', 0xf7efe0, 10); ball(.007, x, y, h + .114, 'glow', 0xffd9a0, 1, (.8, .8, 1.7))
def d_tea():
    slab(.34, .22, .014, 0, 0, 0, 'Dwood', 0xb98a5a, cr=.05, r=.005, cseg=5, rseg=1); lathe([(.045, 0), (.052, .006), (.07, .045), (.058, .085), (.03, .098), (.012, .104)], -.07, .01, .014, 'gloss', SAGE, 24); ball(.011, -.07, .01, .126, 'gloss', SAGE, 1); tube([(-.01, .01, .05), (.02, .01, .075), (.03, .01, .1)], .012, 'gloss', SAGE, 8, .007, 3); tube([(-.13, .01, .095), (-.17, .01, .085), (-.165, .01, .05), (-.135, .01, .04)], .006, 'gloss', SAGE, 6, smooth=3); [cupp(x, y, .014, WHT, .029, .045, 0, 0, 0xc99a52) for x, y in ((.085, .05), (.105, -.045))]
# 거실·서랍장
def l_tray():
    lathe([(.13, 0), (.14, .004), (.142, .018), (.136, .018), (.13, .008), (.004, .007)], 0, 0, 0, 'matte', SAGE, 36); cupp(-.045, .03, .008, WHT, a=2.2, tea=0x7a4a2a); lathe([(.034, 0), (.036, .004), (.036, .06), (.031, .06), (.031, .046), (.004, .046)], .055, .035, .008, 'gloss', CRM, 18); ball(.007, .055, .035, .064, 'glow', 0xffd9a0, 1, (.8, .8, 1.7)); [ball(.017, .02 + .032 * k, -.06 + .006 * (k % 2), .022, 'matte', (0xc9a070, 0xe0c49a, 0xb98a5a)[k], 1, (1, 1, .55)) for k in range(3)]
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
PROPS = dict(kSink=k_sink, kOven=k_oven, kHob=k_hob, kPot=k_pot, kPan=k_pan, kBoard=k_board, kOils=k_oils, kKettle=k_kettle, kMugs=k_mugs, kJars=k_jars, kTools=k_tools, kCoffee=k_coffee, kRice=k_rice, kRack=k_rack,
 dPlace=d_place, dApples=d_apples, dVase=d_vase, dCandle=d_candle, dTea=d_tea, lTray=l_tray, lVase=l_vase, lDry=l_dry, lFrame=l_frame, lClock=l_clock, lPlant=l_plant, lTrail=l_trail, lDiff=l_diff, lArch=l_arch, lLamp=l_lamp, lRow=l_row,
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
 'rug': (2.0, 1.4, .018, rug), 'artL': (.9, .04, .6, lambda w, d, h: art(w, d, h, 0)), 'artP': (.5, .04, .7, lambda w, d, h: art(w, d, h, 1)),
 'flowers': (0, 0, 0, lambda *a: flowers(0, 0, 0)), 'books': (0, 0, 0, lambda *a: bookstack()) }
KIT.update({n: (0, 0, 0, (lambda f: lambda *a: f())(f)) for n, f in PROPS.items()})
# ---------- 더 많은 가구·가전·아기용품 (models/kit2.bin) ----------
# T로 시작하는 부품은 이용자가 고른 색이 입혀지고, 나머지는 여기 적은 색 그대로예요
OAK, WAL, INK, GRY, SKY, PINK, YEL, MINT = 0xc79a68, 0x8a6242, 0x2f3135, 0xb9bcc0, 0xa9bfd0, 0xe3b7a8, 0xe5c06a, 0xa9c4ae
def rotm(axis): return {'z': Matrix.Identity(4), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
def cyl(r, h, x, y, z, axis='z', role='matte', col=0xffffff, seg=16, e=.004, r2=None):   # 가운데가 (x, y, z)인 둥근 기둥
    R = r if r2 is None else r2; o = lathe([(max(r - e, .001), 0), (r, e), (R, h - e), (max(R - e, .001), h)], 0, 0, -h / 2, role, col, seg); o.data.transform(Matrix.Translation((x, y, z)) @ rotm(axis)); return o
def ring(R, r, x, y, z, axis='z', role='matte', col=0xffffff, n=24, seg=6, a0=0, a1=2 * math.pi):
    M = Matrix.Translation((x, y, z)) @ rotm(axis); return tube([M @ Vector((math.cos(a0 + (a1 - a0) * k / n) * R, math.sin(a0 + (a1 - a0) * k / n) * R, 0)) for k in range(n + 1)], r, role, col, seg, smooth=1)
def bar(p, q, r=.012, role='metal', col=0xc4c6c6, seg=8, r2=None): return tube([p, q], r, role, col, seg, r2)
def bx(w, d, h, x, y, z, role, col=0xffffff): o = box(w, d, h, x, y, z, role, col, r=0); o.data.shade_flat(); return o
def soft(w, d, h, x, y, z, role, col=0xffffff, c=.015, r=.04, n=(7, 7, 3), rot=None, seed=0): return puff(w, d, h, x, y, z, role, col, crown=c, r=r, n=n, wr=.003, seed=seed, rot=rot)
def bear(x, y, z, s, c=0xc9a27a):
    ball(.09 * s, x, y, z + .085 * s, 'fab', c, 2, (1, .85, 1)); ball(.068 * s, x, y - .01 * s, z + .215 * s, 'fab', c, 2); ball(.03 * s, x, y - .068 * s, z + .2 * s, 'fab', 0xf0e4d2, 1, (1, .7, .8)); ball(.01 * s, x, y - .09 * s, z + .208 * s, 'matte', INK, 1)
    for a in (-1, 1): ball(.027 * s, x + a * .05 * s, y, z + .275 * s, 'fab', c, 1, (1, .6, 1)); ball(.035 * s, x + a * .062 * s, y - .075 * s, z + .035 * s, 'fab', c, 1, (.9, 1.5, .9)); ball(.028 * s, x + a * .088 * s, y - .03 * s, z + .125 * s, 'fab', c, 1, (.8, 1, 1.7)); ball(.008 * s, x + a * .026 * s, y - .07 * s, z + .232 * s, 'gloss', INK, 1)
# 침실
def m_lowbed(w, d, h):
    slab(w, d, .12, 0, 0, 0, 'Twood', cr=.05, r=.012, cseg=3); soft(w - .06, d - .06, h - .16, 0, 0, .1, 'fab', 0xf7f3ea, .01, .05, (5, 6, 3)); soft(w - .02, d * .66, .07, 0, -d * .155, h - .1, 'fab', 0xe9ddc9, .02, .03, (9, 10, 2)); soft(w - .015, d * .2, .03, 0, -d * .34, h - .045, 'fab', SAGE, .006, .012, (8, 5, 2))
    for a in (-1, 1): pillow(w * .42, .42, a * w * .235, d / 2 - .27, h - .01, 'fab', 0xfffdf8, rx=.16, fat=.8)
def m_bunk(w, d, h):
    p = .055; y0, y1 = -d / 2 + p / 2, d / 2 - p / 2; x1 = w / 2 - p / 2
    for a in (-1, 1): [box(p, p, h, a * x1, y, 0, 'Twood', r=.01, seg=1) for y in (y0, y1)]
    for z, k in ((.2, 0), (h * .58, 1)):
        for a in (-1, 1): bx(.028, d - .08, .13, a * x1, 0, z, 'Twood')
        for y in (y0, y1): bx(w - .08, .028, .13, 0, y, z, 'Twood')
        soft(w - .08, d - .1, .15, 0, 0, z + .08, 'fab', 0xf7f3ea, .008, .04, (4, 5, 2)); soft(w - .07, d * .6, .06, 0, -d * .16, z + .2, 'fab', (0xd7deca, 0xe8d3c0)[k], .015, .025, (8, 10, 2), seed=k); pillow(w * .62, .36, 0, d / 2 - .28, z + .28, 'fab', 0xfffdf8, rx=.2, fat=.8)
    for a in (-1, 1): [bx(.024, d - .08, .05, a * x1, 0, z, 'Twood') for z in ((h - .07, h * .84) if a > 0 else (h - .07,))]
    for y in (y0, y1): [bx(w - .08, .024, .05, 0, y, z, 'Twood') for z in (h - .07, .46)]
    for k in range(5): bx(.34, .03, .03, -w / 2 + .24, y0 - .005, .3 + k * h * .115, 'Dwood', OAK)
    bx(.03, .035, h * .84, -w / 2 + .42, y0, .0, 'Twood'); bear(w * .28, .3, h * .58 + .23, .7)
def m_crib(w, d, h):
    p = .045; x1, y1 = w / 2 - p / 2, d / 2 - p / 2; [box(p, p, h, a * x1, b * y1, 0, 'Twood', r=.012, seg=1) for a in (-1, 1) for b in (-1, 1)]
    for z in (h - .09, .28):
        for a in (-1, 1): bx(.026, d - .06, .045, a * x1, 0, z, 'Twood'); bx(w - .06, .026, .045, 0, a * y1, z, 'Twood')
    n = 13
    for a in (-1, 1): [bx(.014, .018, h - .37, a * x1, -d / 2 + .1 + (d - .2) * k / (n - 1), .3, 'Twood') for k in range(n)]; [bx(.018, .014, h - .37, -w / 2 + .1 + (w - .2) * k / 6, a * y1, .3, 'Twood') for k in range(7)]
    soft(w - .08, d - .08, .11, 0, 0, .31, 'fab', 0xfbf8f1, .006, .03, (6, 8, 3)); soft(w - .12, d * .42, .04, 0, -d * .2, .41, 'fab', 0xd7deca, .012, .018, (7, 7, 2)); pillow(.32, .22, 0, d / 2 - .22, .46, 'fab', 0xfffdf8, rx=.15, fat=.7); bear(.14, .06, .42, .75)
def m_vanity(w, d, h):
    t = min(.75, h * .54); slab(w, d, .028, 0, 0, t - .028, 'Twood', cr=.03, r=.008, cseg=3); leg4(w, d, t - .02, .05, .02, .013, splay=.012); box(w - .1, d - .05, .11, 0, .01, t - .138, 'Twood', r=.005, seg=1)
    for a in (-1, 1): bx(w / 2 - .07, .014, .09, a * (w / 4 - .025), -d / 2 + .027, t - .128, 'Tfront'); knob(a * (w / 4 - .025), -d / 2 + .02, t - .085)
    r = min(w * .34, (h - t) / 2 - .02); zc = h - r; y = d / 2 - .035; cyl(r, .022, 0, y, zc, 'y', 'metal', BRASS, 36); cyl(r - .012, .004, 0, y - .012, zc, 'y', 'gloss', 0xdfe9ec, 36, .001); [bar((a * .06, y, t), (a * .06, y, zc - r + .03), .008, col=BRASS) for a in (-1, 1)]
def m_mirror(w, d, h):   # 전신거울
    R = Matrix.Translation((0, d * .1, 0)) @ Matrix.Rotation(-math.atan2(d * .62, h), 4, 'X'); H = h / math.cos(math.atan2(d * .62, h)) - .01
    a = slab(w, H, .025, 0, 0, 0, 'Twood', cr=w * .48, r=.006, cseg=8, rseg=1); b = slab(w - .04, H - .04, .004, 0, 0, .024, 'gloss', 0xdfe9ec, cr=w * .45, r=.001, cseg=8, rseg=1)
    for o in (a, b): o.data.transform(R @ Matrix.Translation((0, -d * .3, H / 2)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    [bar((s * w * .3, d * .3, h * .7), (s * w * .4, d / 2 - .012, .012), .011, 'Dwood', WAL) for s in (-1, 1)]; bar((-w * .36, d * .33, h * .3), (w * .36, d * .33, h * .3), .008, 'Dwood', WAL)
# 거실
def m_lounge(w, d, h):   # 라운지 의자: 나무 틀 + 도톰한 방석
    for a in (-1, 1):
        x = a * (w / 2 - .025); tube([(x, -d / 2 + .05, 0), (x, -d / 2 + .035, .3), (x, -d / 2 + .05, .56)], .017, 'Dwood', OAK, 8, smooth=4); tube([(x, d / 2 - .03, 0), (x, d / 2 - .12, .34), (x, d / 2 - .1, .58)], .017, 'Dwood', OAK, 8, smooth=4)
        tube([(x, -d / 2 + .01, .575), (x, -.05, .585), (x, d / 2 - .06, .57)], .023, 'Dwood', OAK, 8, smooth=4, flat=.6); bar((x, -d / 2 + .05, .28), (x, d / 2 - .12, .24), .014, 'Dwood', OAK)
    for y, z in ((-d / 2 + .06, .28), (d / 2 - .14, .24)): bar((-w / 2 + .03, y, z), (w / 2 - .03, y, z), .014, 'Dwood', OAK)
    [bar((x, d / 2 - .17, .26), (x, d / 2 - .02, h - .05), .011, 'Dwood', OAK) for x in (-w * .26, 0, w * .26)]; bar((-w * .36, d / 2 - .02, h - .06), (w * .36, d / 2 - .02, h - .06), .016, 'Dwood', OAK)
    T = Matrix.Translation; plump(w - .09, d - .15, .14, T((0, -.05, .352)), press=1.9, grow=.035, n=(15, 15, 4), r=.045, seed=2); plump(w - .1, h - .38, .15, T((0, d / 2 - .165, .37 + (h - .38) / 2)) @ Matrix.Rotation(math.pi / 2 + .24, 4, 'X'), press=2.4, grow=.05, n=(15, 13, 4), r=.055, seed=4); cushion(.38, .34, .04, .05, .565, 'fab', SAGE, rx=1.15, rz=.1)
def m_rattan(w, d, h):   # 둥근 팔걸이 의자: 휜 나무 테가 등과 팔을 감싸고, 등에는 가는 살, 도톰한 방석과 쿠션
    c = 0xab8560; rx, ry = w / 2 - .018, d / 2 - .03; sh = .31; N = 22; top, low = [], []
    for k in range(N + 1):
        a = -.62 + (math.pi + 1.24) * k / N; s = max(0, math.sin(a)); e = abs(2 * k / N - 1) ** 6
        top.append((math.cos(a) * rx * (1 - .05 * e), math.sin(a) * ry + .01, .53 + (h - .55) * s ** 1.5 - .03 * e)); low.append((math.cos(a) * rx * .86, math.sin(a) * ry * .86, sh))
    for a in (-1, 1): f = top[0 if a > 0 else -1]; tube([(a * (rx * .86), -ry * .8, 0), (a * rx * .84, -ry * .68, sh), (f[0], f[1], f[2])], .0145, 'Dwood', c, 9, .0165, 4); tube([(a * rx * .66, ry * .98, 0), (a * rx * .6, ry * .72, sh), (a * rx * .62, ry * .8, .5)], .0165, 'Dwood', c, 9, .013, 4)
    tube(top, .0185, 'Dwood', c, 10, smooth=1); tube(low + [low[0]], .0125, 'Dwood', c, 8, smooth=1)
    for k in range(3, N - 2): bar(low[k], [top[k][0] * .995, top[k][1] * .995, top[k][2]], .0062, 'Dwood', 0xc99a66, 6)
    plump(w - .17, d - .16, .11, Matrix.Translation((0, -.02, sh + .06)), 'Tfab', press=1.5, grow=.014, n=(15, 15, 4), r=.045, seed=3); cushion(.43, .41, 0, .1, .58, 'fab', 0xe6d6bf, rx=1.16, stripe=0xcdb798, seed=5)
def m_ottoman(w, d, h): leg4(w, d, .12, .08, .017, .012, 'Dwood', OAK, .01); soft(w, d, h - .1, 0, 0, .1, 'Tfab', c=.02, r=.07, n=(10, 10, 6)); ring(min(w, d) * .43, .006, 0, 0, h * .56, role='Tfab', n=28) if abs(w - d) < .02 else None
def m_beanbag(w, d, h):
    N, M2 = 20, 12; vs, fs = [], []
    for j in range(M2 + 1):
        t = j / M2; ph = math.pi * t
        for i in range(N): a = 2 * math.pi * i / N; r = math.sin(ph) ** .7 * (1 - .42 * (1 - t) ** 1.2); z = (1 + math.cos(ph)) / 2; b = max(0, math.sin(a)); zz = z * h * (.62 + .38 * b ** .8); wr = 1 + .035 * math.sin(a * 7 + z * 3) * math.sin(ph) + .03 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, z * 3))); vs.append((math.cos(a) * r * w / 2 * wr, math.sin(a) * r * d / 2 * wr + b * .02, zz))
    for j in range(M2):
        for i in range(N): k = (i + 1) % N; fs.append((j * N + i, (j + 1) * N + i, (j + 1) * N + k, j * N + k))
    newobj(vs, fs, 'Tfab')
def m_side(w, d, h): drum(w / 2, h, .034, 30, d / w, .009, .014)
def m_console(w, d, h):
    slab(w, d, .025, 0, 0, h - .025, 'Twood', cr=min(.12, d * .4), r=.007, cseg=5); slab(w - .1, d - .06, .02, 0, 0, .16, 'Twood', cr=.08, r=.005, cseg=4, rseg=1); leg4(w, d, h - .02, .06, .016, .012, splay=.004)
    box(w * .5, d - .07, .1, 0, 0, h - .125, 'Twood', r=.004, seg=1); knob(0, -d / 2 + .04, h - .075); [box(.24, .19, .16, x, 0, .18, 'fab', c, r=.02, seg=1) for x, c in ((-w * .22, 0xd9c7a8), (w * .2, 0xe6dccb))]
def m_bench(w, d, h): slab(w, d, .035, 0, 0, h - .06, 'Twood', cr=.04, r=.008, cseg=3); leg4(w, d, h - .05, .08, .022, .015, splay=.03); soft(w - .04, d - .04, .05, 0, 0, h - .035, 'fab', 0xe6dccb, .006, .02, (9, 5, 2))
def m_movetv(w, d, h):   # 바퀴 달린 이동식 TV
    cyl(w * .3, .03, 0, 0, .045, col=0xeeece6, role='Tgloss', seg=30); [cyl(.02, .02, math.cos(a) * w * .22, math.sin(a) * w * .2, .02, 'x', col=INK, seg=10) for a in (.7, 2.4, 3.9, 5.5)]; bar((0, .03, .05), (0, .03, h - .3), .018, 'Tgloss', 0xffffff, 12); bar((0, .03, h - .3), (0, -.04, h - .24), .02, 'Tgloss', 0xffffff, 10)
    W, H = w, min(.36, h * .3); slab(W, .03, H, 0, -d * .18, h - H, 'Tgloss', cr=.01, r=.004, cseg=2, rseg=1); bx(W - .03, .002, H - .03, 0, -d * .18 - .0165, h - H + .015, 'screen')
def m_aircon(w, d, h):
    slab(w, d, h - .02, 0, 0, .0, 'Tgloss', cr=min(w, d) * .3, r=.012, cseg=5, rseg=2); lathe([(w * .36, 0), (w * .38, .01), (w * .36, .02)], 0, 0, h - .02, 'gloss', 0xe2dccf, 24, sy=d / w)
    for z in (h * .86, h * .72): cyl(w * .3, .012, 0, -d / 2 + .004, z, 'y', 'gloss', 0xdcd7cc, 28); ring(w * .3, .006, 0, -d / 2 - .001, z, 'y', 'metal', 0xd2cfc6, 28); cyl(w * .1, .016, 0, -d / 2 + .001, z, 'y', 'gloss', 0xf4f1ea, 16)
    [bx(w * .56, .002, .004, 0, -d / 2 - .0005, .2 + k * .03, 'matte', 0xb5b0a4) for k in range(12)]; bx(.05, .002, .012, 0, -d / 2 - .0005, h * .6, 'glow', 0xcfe3f0)
def m_purifier(w, d, h):
    slab(w, d, h - .05, 0, 0, .015, 'Tgloss', cr=min(w, d) * .3, r=.014, cseg=5); slab(w * .92, d * .92, .03, 0, 0, h - .04, 'gloss', 0xe9e4da, cr=min(w, d) * .28, r=.008, cseg=5); cyl(w * .3, .004, 0, 0, h - .008, col=0x3a3c40, role='gloss', seg=26); ring(w * .31, .004, 0, 0, h - .008, role='metal', n=26); cyl(w * .4, .015, 0, 0, .008, col=INK, seg=20)
    [bx(.009, .002, .009, -w * .24 + w * .48 * i / 7, -d / 2 - .0005, .12 + .045 * j, 'matte', 0x8f8b82) for i in range(8) for j in range(8)]; bx(.05, .002, .008, 0, -d / 2 - .001, h * .82, 'glow', 0xbfe0d0)
def m_fan(w, d, h):
    cyl(w * .4, .025, 0, 0, .0125, role='Tgloss', seg=30, e=.008); bar((0, 0, .02), (0, .01, h - w * .5), .014, 'Tgloss', 0xffffff, 12); r = w / 2 - .01; z = h - r - .008; cyl(.05, .12, 0, .07, z, 'y', 'Tgloss', seg=18, e=.015)
    for y in (-.05, .03): ring(r, .006, 0, y, z, 'y', 'metal', 0xd8d5ce, 32); [bar((math.cos(a) * .04, y - (.02 if y < 0 else -.02), z + math.sin(a) * .04), (math.cos(a) * r, y, z + math.sin(a) * r), .0018, 'metal', 0xd8d5ce, 4) for a in [k * math.pi / 10 for k in range(20)]]
    cyl(.045, .02, 0, -.07, z, 'y', 'gloss', 0xe9e4da, 18)
    for k in range(5): a = k * 1.2566; c, s = math.cos(a), math.sin(a); t = Vector((-s, 0, c)); u = Vector((c, 0, s)); P = [u * .03 + t * -.02, u * (r * .85) + t * -.05, u * (r * .9) + t * .06, u * .04 + t * .03]; newobj([(p.x, -.01 + (.02 if i in (2, 3) else -.01), z + p.z) for i, p in enumerate(P)], [(0, 1, 2, 3)], 'leaf', 0xe3e6e6)
def m_robovac(w, d, h):
    slab(w, d * .5, h, 0, d * .25, 0, 'Tgloss', cr=.05, r=.012, cseg=4); bx(w * .7, .004, .1, 0, -.001, .03, 'matte', INK); slab(w * .9, d * .5, .012, 0, -d * .22, 0, 'gloss', 0xdad6cd, cr=.06, r=.004, cseg=3, rseg=1); r = min(w * .42, d * .26); cyl(r, .085, 0, -d / 2 + r + .01, .058, role='gloss', col=0xf4f2ec, seg=36, e=.012); cyl(r * .22, .02, 0, -d / 2 + r + .04, .108, role='gloss', col=INK, seg=20); ring(r * .8, .002, 0, -d / 2 + r + .01, .101, col=0xc9c5bb, n=28); bx(.04, .002, .01, 0, -.003, h * .75, 'glow', 0xcfe3f0)
def m_vacuum(w, d, h):
    slab(w, d, .025, 0, 0, 0, 'gloss', 0xe6e2d9, cr=.05, r=.006, cseg=3, rseg=1); bar((0, d * .3, .02), (0, d * .3, h * .72), .018, 'gloss', 0xe6e2d9, 10); box(.24, .1, .05, 0, -d * .16, .025, 'gloss', 0x55585d, r=.015, seg=2); bar((0, -d * .1, .06), (0, .02, h - .3), .016, 'metal', 0xb9bcc0, 12); cyl(.055, .22, 0, .01, h - .22, role='Tgloss', seg=20, e=.012); cyl(.06, .08, 0, .01, h - .37, role='gloss', col=0xcfd9dc, seg=20); tube([(0, .03, h - .13), (0, .1, h - .05), (0, .13, h - .16), (0, .08, h - .26)], .016, 'gloss', 0x55585d, 8, smooth=4)
def m_piano(w, d, h):
    box(w, d * .5, h, 0, d * .25, 0, 'Tgloss', r=.012); box(w, d * .5 + .02, .13, 0, -d * .24, .6, 'Tgloss', r=.01); [box(.07, d * .44, .62, a * (w / 2 - .035), -d * .26, 0, 'Tgloss', r=.008, seg=1) for a in (-1, 1)]; bx(w - .16, .15, .012, 0, -d / 2 + .085, .73, 'gloss', 0xfbf9f3); n = 52; k0 = (w - .16) / n
    [bx(.0022, .15, .0126, -w / 2 + .08 + k0 * i, -d / 2 + .085, .73, 'matte', 0x9a958b) for i in range(2, n, 2)]; [bx(k0 * .55, .09, .012, -w / 2 + .08 + k0 * i, -d / 2 + .115, .742, 'gloss', 0x1b1b1d) for i in range(1, n) if i % 7 not in (2, 6)]
    box(w * .5, .02, .22, 0, -.035, .84, 'Tgloss', r=.004, seg=1, rot=('X', -.2)); [bx(.15, .002, .19, x, -.052, .86, 'paper', 0xfbf8f0) for x in (-.08, .08)]; [bar((x, -.03, .05), (x, -.12, .03), .01, col=BRASS) for x in (-.07, 0, .07)]; bx(w * .8, .004, h * .28, 0, -.001, .12, 'Tgloss')
def m_recliner(w, d, h):
    slab(w * .8, d * .6, .1, 0, d * .06, 0, 'gloss', INK, cr=.1, r=.02)
    for a in (-1, 1): soft(.18, d * .56, .5, a * (w / 2 - .09), .02, .08, 'Tfab', c=.02, r=.07, n=(4, 9, 6)); soft(.12, d * .34, .05, a * (w / 2 - .09), -.03, .56, 'fab', 0x7a5f48, .006, .02, (4, 6, 2))
    soft(w - .34, d * .42, .2, 0, -.02, .24, 'Tfab', c=.02, r=.06, n=(7, 7, 4)); soft(w - .3, .24, h - .42, 0, d * .28, .36, 'Tfab', c=.03, r=.09, n=(8, 5, 9), rot=('X', -.38)); pillow(.38, .24, 0, d * .3, h - .16, 'fab', 0x7a5f48, rx=1.2)
    soft(w - .32, d * .32, .32, 0, -d / 2 + d * .17, .1, 'Tfab', c=.02, r=.08, n=(7, 6, 5), rot=('X', .25)); [box(.05, d * .3, .02, a * w * .11, -d / 2 + d * .17, .4, 'matte', INK, r=.008, seg=1, rot=('X', .25)) for a in (-1, 1)]
# 주방·가전
def m_chest(w, d, h):
    bx(w - .06, d - .08, .03, 0, 0, 0, 'matte', INK); box(w, d - .02, h - .03, 0, .01, .02, 'Tgloss', r=.012); [box(w / 2 - .012, d - .02, .045, a * w / 4, 0, h - .045, 'Tgloss', r=.012, seg=2) for a in (-1, 1)]; [bx(w / 2 - .02, .008, .22, a * w / 4, -d / 2 + .004, .06, 'Tgloss') for a in (-1, 1)]; [box(w * .3, .014, .016, a * w / 4, -d / 2 + .004, h - .1, 'metal', 0xd4d4d2, r=.004, seg=1) for a in (-1, 1)]; bx(.12, .003, .03, 0, -d / 2 - .0005, h - .17, 'gloss', INK)
def m_topload(w, d, h):
    bx(w - .06, d - .08, .03, 0, 0, 0, 'matte', INK); box(w, d, h - .09, 0, 0, .02, 'Tgloss', r=.02); box(w, .13, .1, 0, d / 2 - .065, h - .1, 'Tgloss', r=.015); slab(w - .08, d - .22, .02, 0, -.06, h - .075, 'gloss', 0x4a5258, cr=.05, r=.006, cseg=4, rseg=1); box(w - .06, d - .18, .012, 0, -.06, h - .078, 'gloss', 0xdedbd4, r=.004, seg=1); bx(w * .7, .004, .05, 0, d / 2 - .131, h - .075, 'gloss', INK); cyl(.02, .012, w * .28, d / 2 - .134, h - .05, 'y', 'metal', 0xe0e0de, 14)
def m_styler(w, d, h): box(w, d - .025, h, 0, .0125, 0, 'gloss', 0x4a4d52, r=.008); box(w - .006, .025, h - .03, 0, -d / 2 + .0125, .025, 'Tgloss', r=.006); bx(.012, .004, h * .5, w / 2 - .03, -d / 2 - .001, h * .3, 'metal', 0xcfd0cf); bx(.09, .002, .02, 0, -d / 2 - .0005, h * .7, 'glow', 0xcfe3f0); bx(w - .05, .003, .003, 0, -d / 2 - .0005, .2, 'matte', 0x7d8084)
def m_dish(w, d, h): bx(w - .06, d - .08, .03, 0, 0, 0, 'matte', INK); box(w, d - .02, h - .02, 0, .01, .02, 'gloss', 0xe6e2d9, r=.006, seg=1); box(w - .006, .024, h - .16, 0, -d / 2 + .012, .1, 'Tgloss', r=.006); box(w - .006, .024, .05, 0, -d / 2 + .012, h - .055, 'gloss', INK, r=.004, seg=1); box(w * .7, .016, .016, 0, -d / 2 - .006, h - .12, 'metal', 0xd4d4d2, r=.005, seg=1); bx(.06, .002, .012, w * .2, -d / 2 - .001, h - .035, 'glow', 0xcfe3f0); slab(w, d, .018, 0, 0, h - .018, 'gloss', 0xf4f1ea, cr=.01, r=.004, cseg=2, rseg=1)
def m_range(w, d, h):   # 렌지대: 전자레인지·밥솥·홈바
    t = .02; z1, z2 = h * .36, h * .68; [box(t, d, h, a * (w / 2 - t / 2), 0, 0, 'Twood', r=.004, seg=1) for a in (-1, 1)]; [box(w - .02, d, t, 0, 0, z, 'Twood', r=.004, seg=1) for z in (.05, z1, z2, h - t)]; bx(w - .03, .012, h - .06, 0, d / 2 - .01, .05, 'Twood')
    for a in (-1, 1): box(w / 2 - .025, .016, z1 - .08, a * (w / 4 - .008), -d / 2 + .01, .072, 'Tfront', r=.004, seg=1); bar((a * .03, -d / 2 - .008, z1 - .16), (a * .03, -d / 2 - .008, z1 - .06), .005, col=BRASS)
    box(.46, d * .78, .26, -w / 2 + .27, 0, z1 + t, 'gloss', 0xf2eee6, r=.012, seg=2); bx(.31, .003, .19, -w / 2 + .22, -d * .39 - .001, z1 + t + .035, 'gloss', INK); bx(.06, .003, .19, -w / 2 + .44, -d * .39 - .001, z1 + t + .035, 'gloss', 0xd9d4c9); bx(.045, .002, .016, -w / 2 + .44, -d * .39 - .003, z1 + t + .19, 'glow', 0xcfe3f0)
    x = w / 2 - .15; slab(.22, .25, .2, x, -.01, z2 + t, 'gloss', 0xe9e2d6, cr=.08, r=.03, cseg=5); bx(.09, .004, .05, x, -.137, z2 + t + .06, 'gloss', INK); [cupp(-w / 2 + .1 + .1 * k, -.04, z2 + t, c, a=-.9) for k, c in enumerate((WHT, SAGE, TERRA))]
def m_water(w, d, h): slab(w, d, h, 0, 0, 0, 'Tgloss', cr=.05, r=.012, cseg=4); bx(w * .72, .06, .26, 0, -d / 2 + .028, h * .62, 'gloss', 0x3a3c40); box(.04, .05, .03, 0, -d / 2 + .02, h * .62 + .22, 'metal', 0xd4d4d2, r=.006, seg=1); bx(w * .7, .02, .012, 0, -d / 2 + .004, h * .62 - .012, 'metal', 0xc8c8c4); bx(w * .6, .003, .05, 0, -d / 2 - .0005, h * .9, 'gloss', INK); [cyl(.007, .003, -.045 + .03 * k, -d / 2 - .002, h * .925, 'y', 'glow', 0xcfe3f0, 8, .001) for k in range(4)]; lathe([(.03, 0), (.034, .09), (.03, .09), (.028, .01)], 0, -d / 2 + .02, h * .62, 'gloss', 0xe6ecec, 14)
def m_barstool(w, d, h):
    s = min(.68, h * .72); [bar((a * (w / 2 - .02), b * (d / 2 - .02), 0), (a * w * .3, b * d * .3, s), .014, 'Dwood', OAK) for a in (-1, 1) for b in (-1, 1)]; ring(w * .4, .008, 0, 0, s * .36, role='metal', col=BRASS, n=24); lathe([(w * .36, 0), (w * .42, .015), (w * .42, .05), (w * .3, .07), (.01, .072)], 0, 0, s - .02, 'Tfab', seg=26, sy=d / w)
    N = 14; P = [(math.sin(t) * w * .42, math.cos(t) * d * .4, h - .05) for t in [-1.3 + 2.6 * k / N for k in range(N + 1)]]; tube(P, .034, 'Tfab', 0xffffff, 8, smooth=1, flat=.55); [bar((math.sin(t) * w * .36, math.cos(t) * d * .34, s), (math.sin(t) * w * .42, math.cos(t) * d * .4, h - .06), .008, col=BRASS) for t in (-.9, 0, .9)]
def m_trash(w, d, h): slab(w, d, h - .06, 0, 0, .01, 'Tgloss', cr=min(w, d) * .3, r=.012, cseg=5); slab(w - .004, d - .004, .05, 0, 0, h - .05, 'gloss', 0xdedad0, cr=min(w, d) * .3, r=.016, cseg=5); box(w * .3, .05, .015, 0, -d / 2 - .012, .015, 'metal', 0xc8c8c4, r=.005, seg=1)
# 수납
def m_hanger(w, d, h):
    for a in (-1, 1): bar((a * (w / 2 - .02), 0, .015), (a * (w / 2 - .02), 0, h - .01), .014, 'Dwood', OAK); bar((a * (w / 2 - .02), -d / 2 + .015, .015), (a * (w / 2 - .02), d / 2 - .015, .015), .015, 'Dwood', OAK)
    bar((-w / 2, 0, h - .03), (w / 2, 0, h - .03), .014, 'metal', 0x9a9da1, 10); slab(w - .04, d * .7, .018, 0, 0, .16, 'Dwood', OAK, cr=.02, r=.004, cseg=2, rseg=1); rnd = random.Random(3); n = max(6, int(w / .1)); C = (0xf3ebdc, 0x9aa585, 0xd3c0a4, 0xaaa193, 0xe6dccb, 0xc7a98a, 0xc4bcae, 0xf6f2ea)
    for k in range(n):
        x = -w / 2 + .1 + (w - .2) * k / (n - 1); L = rnd.uniform(.6, .8) if k % 3 else rnd.uniform(.95, 1.12); L = min(L, h - .42); z = h - .085; c = C[k % 8]; ring(.016, .002, x, 0, h - .03, 'x', 'metal', 0x9a9da1, 10, 4); bar((x, 0, h - .05), (x, 0, h - .075), .002, 'metal', 0x9a9da1, 5); [bar((x, 0, h - .075), (x, a * .17, h - .125), .006, 'Dwood', OAK, 6) for a in (-1, 1)]
        N, M2 = 28, 11; V, F, K = [], [], []; ph = rnd.random() * 6.28
        for j in range(M2 + 1):
            t = j / M2; hw = .035 + .155 * min(1, t / .1) ** .55 if t < .1 else .19 - .014 * math.sin((t - .1) * 3.4) + .02 * t * t; th = .012 + .019 * min(1, t / .16) + .006 * t
            for i in range(N):
                a = 2 * math.pi * i / N; u = math.cos(a); v = math.sin(a); f = math.sin(u * 15 + ph + t * 1.2) * .0075 * min(1, t * 1.9) + math.sin(u * 7 + ph * 2) * .004 * t; drop = abs(u) ** 1.6 * .045 * (1 - min(1, t / .25)); V.append(Vector((x + (abs(v) ** .6 * (1 if v > 0 else -1)) * th + f, u * hw, z - L * t - drop - .006 * math.sin(u * 6 + ph) * t))); K.append(1.02 + f * 22 * (1 if v > 0 else -1))
        for j in range(M2): F += [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for i in range(N)]
        o = newobj(V, F + [tuple(range(M2 * N, M2 * N + N)), tuple(range(N - 1, -1, -1))], 'fab', c); o.data.attributes.new('k', 'FLOAT', 'POINT').data.foreach_set('value', K); [o.data.polygons[-q].__setattr__('use_smooth', False) for q in (1, 2)]
    [box(.28, .24, .13, x, 0, .178, 'fab', c, r=.02, seg=1) for x, c in ((-w * .28, 0xd9c7a8), (w * .02, 0xe6dccb))]; [box(.09, .25, .08, w * .28 + a * .055, 0, .178, 'matte', 0xf3efe6, r=.03, seg=2) for a in (-1, 1)]
def m_cart(w, d, h):
    [bar((a * (w / 2 - .012), b * (d / 2 - .012), .05), (a * (w / 2 - .012), b * (d / 2 - .012), h - .01), .009, 'Tgloss') for a in (-1, 1) for b in (-1, 1)]; [cyl(.024, .018, a * (w / 2 - .03), b * (d / 2 - .03), .024, 'x', col=INK, seg=10) for a in (-1, 1) for b in (-1, 1)]
    for z in (.07, h * .45, h - .12):
        bx(w - .02, d - .02, .008, 0, 0, z, 'Tgloss'); [bx(w - .02, .006, .08, 0, b * (d / 2 - .012), z, 'Tgloss') for b in (-1, 1)]; [bx(.006, d - .02, .08, a * (w / 2 - .012), 0, z, 'Tgloss') for a in (-1, 1)]
    [cyl(.035, .12, x, y, h * .45 + .07, role='gloss', col=c, seg=14) for x, y, c in ((-.12, .04, 0xe8d3a8), (-.03, -.03, 0xc98a6b), (.06, .05, SAGE))]; box(.16, .2, .1, .08, 0, .08, 'fab', 0xd9c7a8, r=.02, seg=1); leafplant(-.08, 0, h - .11, .2, 10, .08, .03, 0xf3ead9, 3)
def m_laundry(w, d, h): lathe([(w * .4, 0), (w * .42, .01), (w * .48, h * .8), (w * .5, h * .82), (w * .5, h * .86), (w * .45, h * .85), (w * .4, h * .6)], 0, 0, 0, 'Tfab', seg=26, sy=d / w); soft(w * .8, d * .8, .16, 0, 0, h - .18, 'fab', 0xf6f2ea, .03, .06, (7, 7, 3)); soft(w * .5, d * .5, .08, .04, -.03, h - .08, 'fab', SKY, .02, .03, (6, 6, 2)); [ring(.05, .008, a * w * .49, 0, h * .7, 'x', 'matte', 0xa8794c, 12) for a in (-1, 1)]
# 서재·운동
def m_ldesk(w, d, h):
    sd, sw = min(.7, d * .45), min(.7, w * .45); t = .028; slab(w, sd, t, 0, d / 2 - sd / 2, h - t, 'Twood', cr=.02, r=.006, cseg=2, rseg=1); slab(sw, d - sd, t, w / 2 - sw / 2, -d / 2 + (d - sd) / 2, h - t, 'Twood', cr=.02, r=.006, cseg=2, rseg=1)
    for x, y in ((-w / 2 + .04, d / 2 - .04), (-w / 2 + .04, d / 2 - sd + .04), (w / 2 - .04, d / 2 - .04), (w / 2 - .04, -d / 2 + .04), (w / 2 - sw + .04, -d / 2 + .04)): box(.04, .04, h - t, x, y, 0, 'Dwood', 0xa98660, r=.006, seg=1)
    box(.4, sw - .1, h - .12, w / 2 - sw / 2, -d / 2 + .28, .06, 'Twood', r=.005, seg=1) if d - sd > .55 else None; [knob(w / 2 - sw / 2, -d / 2 + .28 - (sw - .1) / 2, .2 + .17 * k) for k in range(3)] if d - sd > .55 else None
def m_tread(w, d, h):
    [box(.07, .1, .05, a * w * .32, b * d * .42, 0, 'matte', INK, r=.01, seg=1) for a in (-1, 1) for b in (-1, 1)]; slab(w * .8, d, .1, 0, 0, .04, 'gloss', 0x4a4d52, cr=.05, r=.02, cseg=3); slab(w * .56, d - .14, .012, 0, -.03, .135, 'matte', 0x26272a, cr=.02, r=.003, cseg=2, rseg=1); [box(.1, d - .1, .02, a * w * .34, 0, .135, 'Tgloss', r=.006, seg=1) for a in (-1, 1)]; box(w * .76, .3, .1, 0, d / 2 - .18, .1, 'Tgloss', r=.03, seg=2)
    for a in (-1, 1): bar((a * (w / 2 - .05), d / 2 - .2, .08), (a * (w / 2 - .05), d / 2 - .1, h - .14), .026, 'gloss', 0x4a4d52, 10); tube([(a * (w / 2 - .05), d / 2 - .1, h - .18), (a * (w / 2 - .05), d / 2 - .3, h - .3), (a * (w / 2 - .05), d / 2 - .62, h - .34)], .021, 'matte', 0x33353a, 8, smooth=3)
    box(w - .06, .06, .26, 0, d / 2 - .1, h - .28, 'gloss', 0x33353a, r=.02, seg=2, rot=('X', -.3)); bx(w * .5, .002, .15, 0, d / 2 - .128, h - .22, 'screen')
def m_bike(w, d, h):
    [box(w, .07, .05, 0, y, 0, 'gloss', 0x4a4d52, r=.02, seg=1) for y in (-d / 2 + .04, d / 2 - .04)]; bar((0, -d / 2 + .04, .05), (0, d / 2 - .04, .05), .03, 'Tgloss', 0xffffff, 10); cyl(.23, .05, 0, d * .22, .32, 'x', 'Tgloss', seg=32, e=.012); cyl(.13, .056, 0, d * .22, .32, 'x', 'gloss', 0x4a4d52, 24); tube([(0, -d * .2, .06), (0, -d * .12, .34), (0, -d * .16, h * .62)], .03, 'Tgloss', 0xffffff, 10, smooth=4); bar((0, -d * .12, .3), (0, d * .2, .34), .03, 'Tgloss', 0xffffff, 10); tube([(0, d * .18, .4), (0, d * .24, h * .6), (0, d * .16, h - .1)], .026, 'Tgloss', 0xffffff, 10, smooth=4)
    soft(.24, .27, .08, 0, -d * .17, h * .62, 'matte', INK, .01, .03, (6, 6, 3)); tube([(-w * .36, d * .02, h - .1), (-w * .36, d * .15, h - .06), (0, d * .18, h - .12), (w * .36, d * .15, h - .06), (w * .36, d * .02, h - .1)], .015, 'matte', INK, 8, smooth=4); box(.2, .03, .14, 0, d * .18, h - .14, 'gloss', INK, r=.01, seg=1); [box(.09, .1, .02, a * .12, -.02 + a * .1, .28 + a * .1, 'matte', INK, r=.006, seg=1) for a in (-1, 1)]; cyl(.07, .05, 0, -.02, .3, 'x', 'gloss', 0x4a4d52, 18)
# 반려동물·생활
def m_cattower(w, d, h):
    c = 0xc9ad84; slab(w, d, .05, 0, 0, 0, 'Tfab', cr=.05, r=.015, cseg=3); P = ((-w * .28, d * .12, .05, h * .62), (w * .26, -d * .1, .05, h * .4), (w * .2, d * .2, h * .4, h - .12)); [cyl(.045, z1 - z0, x, y, (z0 + z1) / 2, role='matte', col=c, seg=14, e=.002) for x, y, z0, z1 in P]
    for x, y, z0, z1 in P: [ring(.046, .003, x, y, z0 + .03 + k * .09, col=0xb3966c, n=10, seg=3) for k in range(int((z1 - z0) / .11))]
    slab(w * .55, d * .75, .035, w * .2, 0, h * .4, 'Tfab', cr=.08, r=.012, cseg=4, rseg=1); slab(w * .55, d * .7, .035, -w * .2, .02, h * .62, 'Tfab', cr=.08, r=.012, cseg=4, rseg=1); box(w * .42, d * .62, .24, w * .22, .02, .05, 'Tfab', r=.03, seg=2); cyl(.075, .01, w * .22, -d * .29 + .018, .17, 'y', 'matte', 0x4a3f34, 22)
    lathe([(.1, 0), (.16, .02), (.18, .08), (.165, .085), (.14, .04), (.004, .03)], w * .2, d * .14, h - .13, 'Tfab', seg=26); bar((-w * .3, -d * .3, h * .62), (-w * .3, -d * .3, h * .5), .0015, 'matte', c, 4); ball(.025, -w * .3, -d * .3, h * .5 - .02, 'fab', TERRA, 1)
def m_wheel(w, d, h):
    r = min(w, h) / 2 - .02; z = h - r - .02; W = d * .7
    N = 44; Q = [(r, -W / 2), (r, W / 2), (r * .955, W / 2), (r * .955, -W / 2)]
    for a, b, role, c in ((0, 1, 'Twood', 0xffffff), (1, 2, 'Twood', 0xffffff), (2, 3, 'fab', 0xd9c7a8), (3, 0, 'Twood', 0xffffff)):   # 속이 뚫린 바퀴
        vs = [(math.cos(2 * math.pi * i / N) * q[0], q[1], z + math.sin(2 * math.pi * i / N) * q[0]) for q in (Q[a], Q[b]) for i in range(N)]; newobj(vs, [(i, N + i, N + (i + 1) % N, (i + 1) % N) for i in range(N)], role, c)
    [ring(r * .98, .018, 0, y, z, 'y', 'Dwood', OAK, 40, 6) for y in (-W / 2, W / 2)]; [box(w * .8, .05, .06, 0, a * (d / 2 - .03), 0, 'Dwood', OAK, r=.01, seg=1) for a in (-1, 1)]; [bar((s * w * .32, a * (d / 2 - .03), .05), (s * r * .5, a * (d / 2 - .03), z - r * .8), .016, 'Dwood', OAK) for a in (-1, 1) for s in (-1, 1)]; [cyl(.03, d - .05, s * r * .42, 0, z - r * 1.0 + .06, 'y', 'matte', INK, 12) for s in (-1, 1)]
def m_petbed(w, d, h):
    k = d / w; N = 28; R = w / 2 - .075; tube([(math.cos(a) * R, math.sin(a) * R * k * 1.0, h * .5 + (.02 if math.sin(a) > -.4 else -.05)) for a in [2 * math.pi * i / N for i in range(N + 1)]], h * .42, 'Tfab', 0xffffff, 10, smooth=1); lathe([(R, 0), (R + .02, .03), (R * .9, .08), (.01, .1)], 0, 0, 0, 'fab', 0xf3ebdc, 28, sy=k); ball(.03, w * .12, -.05, .12, 'matte', TERRA, 2); [ball(.016, -w * .1 + x, y, .115, 'matte', 0xf6f2ea, 1) for x, y in ((0, 0), (0, .022), (.075, 0), (.075, .022))]; bar((-w * .1, .011, .115), (-w * .1 + .075, .011, .115), .009, 'matte', 0xf6f2ea, 6)
def m_fence(w, d, h):
    x1, y1 = w / 2 - .015, d / 2 - .015; [box(.03, .03, h, a * x1, b * y1, 0, 'Twood', r=.008, seg=1) for a in (-1, 1) for b in (-1, 1)]
    for z in (.05, h - .06):
        for a in (-1, 1): bx(.02, d - .05, .03, a * x1, 0, z, 'Twood'); bx(w - .05, .02, .03, 0, a * y1, z, 'Twood')
    nx, ny = round(w / .08), round(d / .08)
    for a in (-1, 1): [bx(.012, .012, h - .12, a * x1, -d / 2 + .03 + (d - .06) * k / ny, .07, 'Twood') for k in range(1, ny)]; [bx(.012, .012, h - .12, -w / 2 + .03 + (w - .06) * k / nx, a * y1, .07, 'Twood') for k in range(1, nx)]
    box(.05, .035, .06, .2, -y1 - .002, h - .1, 'gloss', 0x8fa07a, r=.01, seg=1)
def m_litter(w, d, h):
    slab(w, d, h * .55, 0, 0, 0, 'Tgloss', cr=.1, r=.02, cseg=4)
    slab(w * .97, d * .97, h * .47, 0, 0, h * .53, 'gloss', 0xf3efe6, cr=.12, r=.08, cseg=5, rseg=4); cyl(h * .3, .012, 0, -d / 2 + .012, h * .56, 'y', 'matte', 0x3a3632, 28); ring(h * .31, .012, 0, -d / 2 + .004, h * .56, 'y', 'gloss', 0xe2dccf, 28); box(.14, .03, .02, 0, 0, h - .018, 'gloss', 0xc9c3b6, r=.008, seg=1)
def m_bowls(w, d, h): slab(w, d, .02, 0, 0, h - .05, 'Twood', cr=.05, r=.006, cseg=4, rseg=1); [box(.03, d - .08, h - .04, a * (w / 2 - .07), 0, 0, 'Twood', r=.006, seg=1) for a in (-1, 1)]; [lathe([(.05, 0), (.075, .045), (.08, .05), (.068, .05), (.045, .012), (.003, .01)], a * w * .23, 0, h - .05, 'gloss', 0xf6f2ea, 26) for a in (-1, 1)]; lathe([(.06, 0), (.002, .012)], -w * .23, 0, h - .024, 'matte', 0x9a6b42, 18); lathe([(.062, 0), (.002, .001)], w * .23, 0, h - .018, 'gloss', 0xbfd6de, 18)
def m_bicycle(w, d, h):
    r = min(.33, h * .34); yb, yf = -d / 2 + r + .01, d / 2 - r - .01
    for y in (yb, yf): ring(r - .012, .014, 0, y, r, 'x', 'matte', 0x33353a, 32, 6); ring(r - .032, .006, 0, y, r, 'x', 'metal', 0xc4c6c6, 32, 4); [bar((0, y, r), (0, y + math.cos(a) * (r - .03), r + math.sin(a) * (r - .03)), .0016, col=0xc4c6c6, seg=3) for a in [k * math.pi / 8 for k in range(16)]]; cyl(.025, .07, 0, y, r, 'x', 'metal', 0xb0b3b5, 10)
    B, S, H1 = (0, 0 - .02, r * .85), (0, .18, h * .74), (0, yb + .17, h * .78); F = lambda a, b, q=.015: bar(a, b, q, 'Tgloss', 0xffffff, 8)
    F(B, S); F(S, H1); F(B, H1, .018); F(B, (0, yf, r), .01); F((0, .17, h * .68), (0, yf, r), .009); tube([H1, (0, yb + .1, r + .25), (0, yb, r)], .013, 'Tgloss', 0xffffff, 8, smooth=3); bar(S, (0, .21, h * .86), .012); soft(.15, .26, .06, 0, .2, h * .86, 'matte', 0x8a6242, .008, .025, (5, 6, 3)); bar(H1, (0, yb + .22, h - .04), .013); tube([(-w / 2 + .01, yb + .3, h - .06), (-w * .3, yb + .2, h - .02), (0, yb + .2, h - .03), (w * .3, yb + .2, h - .02), (w / 2 - .01, yb + .3, h - .06)], .012, 'metal', 0xc4c6c6, 8, smooth=3); cyl(.09, .012, .04, B[1], B[2], 'x', 'metal', 0xb0b3b5, 22); [box(.09, .06, .018, a * .1, B[1] + a * .1, B[2] - a * .1, 'matte', INK, r=.004, seg=1) for a in (-1, 1)]
    box(.3, .22, .18, 0, yb + .02, h * .66, 'matte', 0xb98a5a, r=.02, seg=1)
def m_rack(w, d, h):
    [bar((a * (w / 2 - .01), -b * (d / 2 - .015), .01), (a * (w / 2 - .01), b * d * .22, h - .02), .009, 'Tgloss') for a in (-1, 1) for b in (-1, 1)]; [bar((-w / 2 + .01, y, h - .02), (w / 2 - .01, y, h - .02), .004, 'metal', 0xc9ccce, 6) for y in [-d * .42 + d * .84 * k / 7 for k in range(8)]]; [bar((a * (w / 2 - .01), -d / 2 + .01, h - .02), (a * (w / 2 - .01), d / 2 - .01, h - .02), .008, 'Tgloss') for a in (-1, 1)]
    for x, y, L, W, c in ((-w * .3, -d * .3, .5, .4, 0xf6f2ea), (w * .05, -d * .3, .42, .3, SKY), (w * .32, -d * .3, .36, .26, 0xe8d3c0), (-w * .1, d * .18, .55, .5, 0xd7deca), (w * .28, d * .18, .4, .28, 0xf6f2ea)):
        n = 8; vs = []
        for j, (yy, zz) in enumerate(((y - .012, h - .02 - L), (y - .014, h - .02 - L * .5), (y - .012, h - .025), (y, h - .008), (y + .012, h - .025), (y + .014, h - .02 - L * .35), (y + .012, h - .02 - L * .7))): vs += [(x - W / 2 + W * i / n, yy + .008 * math.sin(i * 1.7 + j), zz) for i in range(n + 1)]
        o = newobj(vs, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(6) for i in range(n)], 'fab', c); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .004; apply(o); o.data.shade_smooth()
def m_planter(w, d, h):   # 발코니 화단: 잎 위로 수국이 소복하게
    ph = h * .48; box(w - .02, d - .02, ph, 0, 0, 0, 'matte', 0xe9e2d6, r=.012, seg=2); bx(w - .05, d - .05, .004, 0, 0, ph, 'matte', 0x77654c); rnd = random.Random(6); sp = []; fl = {}
    for k in range(int(w / .0095)): x = (rnd.random() - .5) * (w - .06); y = rnd.uniform(-.44, .44) * d; sp.append((Vector((x, y, ph + rnd.random() * h * .22)), rnd.random() * 6.28, rnd.uniform(.1, 1.1)))
    leaves(sp, h * .25, h * .08, GREEN, rnd, 4); n = int(w / .085)
    for k in range(n): florets(Vector((-w / 2 + .07 + (w - .14) * k / (n - 1), (.2 if k % 2 else -.2) * d + rnd.uniform(-.02, .02), h - .055 - rnd.random() * h * .13)), h * rnd.uniform(.095, .12), (0xfffdf4, 0xf4f3da, 0xe6ecc0)[k % 3], rnd, fl, 30)
    bloomout(fl)
# 아기·아이
def pad(w, d, h, x, y, z, c, r=.02): return box(w, d, h, x, y, z, 'fab', c, r=r, seg=1)
def m_babyroom(w, d, h):   # 베이비룸: 안전 울타리 + 매트 + 장난감
    n = lambda L: max(2, round(L / .4)); slab(w - .04, d - .04, .03, 0, 0, 0, 'fab', 0xf3ebdc, cr=.03, r=.008, cseg=2, rseg=1); [bx(w * .24, d * .2, .002, (i - 1) * w * .26, (j - 1.5) * d * .22, .03, 'fab', (0xd7deca, 0xf0d9cb, 0xe6dccb)[(i + j) % 3]) for i in range(3) for j in range(4) if (i + j) % 2 == 0]
    def panel(L, M, gate=False):
        a = [box(L - .012, .035, .07, 0, 0, 0, 'Tgloss', r=.012, seg=1), box(L - .012, .035, .06, 0, 0, h - .06, 'Tgloss', r=.015, seg=1)] + [box(.035, .03, h - .1, s * (L / 2 - .024), 0, .05, 'Tgloss', r=.01, seg=1) for s in (-1, 1)] + [bx(.018, .016, h - .12, -L / 2 + .024 + (L - .048) * k / 5, 0, .06, 'Tgloss') for k in range(1, 5)]
        if gate: a.append(box(.07, .05, .05, L / 2 - .05, -.01, h - .07, 'gloss', SAGE, r=.012, seg=1))
        [o.data.transform(M) for o in a]
    for s in (-1, 1):
        k = n(w); [panel(w / k, Matrix.Translation((-w / 2 + w / k * (i + .5), s * (d / 2 - .02), 0)), s < 0 and i == k // 2) for i in range(k)]; k = n(d); [panel((d - .06) / k, Matrix.Translation((s * (w / 2 - .02), -d / 2 + .03 + (d - .06) / k * (i + .5), 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')) for i in range(k)]
    bear(-w * .28, d * .3, .03, 1.25); m_stack(w * .22, d * .1, .03); [ball(.055, x, y, .085, 'gloss', c, 2) for x, y, c in ((w * .1, -d * .2, 0xe5c06a), (-w * .12, -d * .3, 0xa9bfd0), (w * .28, -d * .3, 0xe3b7a8))]; blocks(-w * .1, d * .08, .03)
def m_stack(x, y, z): [ring(.06 - .01 * k, .017, x, y, z + .02 + .03 * k, role='gloss', col=(0xc98a6b, 0xe5c06a, 0x8fa07a, 0xa9bfd0)[k], n=16, seg=7) for k in range(4)]; ball(.022, x, y, z + .145, 'gloss', 0xe3b7a8, 1)
def blocks(x, y, z): [box(.055, .055, .055, x + a, y + b, z + c, 'matte', col, r=.006, seg=1, rot=('Z', t)) for a, b, c, col, t in ((0, 0, 0, 0xe5c06a, .2), (.07, .01, 0, 0xa9bfd0, -.3), (.03, 0, .056, 0xc98a6b, .5), (-.06, -.06, 0, 0x8fa07a, .8))]
def m_playmat(w, d, h):   # 조각 놀이매트
    C = (None, 0xd7deca, 0xf0d9cb, None, 0xe6dccb, 0xcfdbe0); nx, ny = 5, 4; a, b = w / nx, d / ny
    for i in range(nx):
        for j in range(ny): c = C[(i * 2 + j * 3) % 6]; slab(a - .004, b - .004, h, (i - nx / 2 + .5) * a, (j - ny / 2 + .5) * b, 0, 'Tfab' if c is None else 'fab', c or 0xffffff, cr=.012, r=.008, cseg=2, rseg=1)
def m_change(w, d, h):   # 기저귀 갈이대
    z = h - .12; leg4(w, d, z, .035, .018, .018, 'Twood', splay=0); [slab(w - .02, d - .02, .018, 0, 0, q, 'Twood', cr=.02, r=.004, cseg=2, rseg=1) for q in (.14, z * .55, z)]; [box(.018, d, .11, a * (w / 2 - .009), 0, z, 'Twood', r=.005, seg=1) for a in (-1, 1)]; box(w, .018, .12, 0, d / 2 - .009, z, 'Twood', r=.005, seg=1)
    soft(w - .06, d - .06, .06, 0, -.01, z + .015, 'fab', 0xf6f2ea, -.01, .025, (8, 6, 3)); [box(w * .28, d * .6, .16, x, 0, .158, 'fab', c, r=.02, seg=1) for x, c in ((-w * .3, 0xd9c7a8), (0, 0xe6dccb), (w * .3, 0xd7deca))]; [soft(.2, .3, .05, -w * .25, 0, z * .55 + .018 + .05 * k, 'fab', c, .006, .02, (5, 5, 2)) for k, c in enumerate((WHT, SKY, PINK))]; pump(w * .1, 0, z * .55 + .018, .03, .13, WHT, 0xa9c4ae); box(.18, .1, .07, w * .28, 0, z * .55 + .018, 'matte', 0xdfe8ea, r=.012, seg=1)
def m_highchair(w, d, h):
    s = h * .56; [bar((a * (w / 2 - .02), -d / 2 + .02, 0), (a * w * .3, -.05, s), .015, 'Dwood', OAK) for a in (-1, 1)]; [bar((a * (w / 2 - .02), d / 2 - .02, 0), (a * w * .3, .1, s), .015, 'Dwood', OAK) for a in (-1, 1)]; bar((-w * .38, -d * .33, h * .24), (w * .38, -d * .33, h * .24), .013, 'Dwood', OAK)
    slab(w * .74, d * .52, .05, 0, .04, s, 'Tgloss', cr=.08, r=.018, cseg=4); N = 12; P = [(math.sin(t) * w * .35, .06 + math.cos(t) * d * .27) for t in [-1.9 + 3.8 * k / N for k in range(N + 1)]]; vs = [(x, y, z) for z, o in ((s + .02, 0), (0, 0)) for x, y in P]; hh = [h - .02 - (.17 * min(1, abs(-1.9 + 3.8 * k / N) / 1.5) ** 2) for k in range(N + 1)]; vs = [(x, y, s + .02) for x, y in P] + [(x * 1.05, y * 1.05 + .02, hh[i]) for i, (x, y) in enumerate(P)]; o = newobj(vs, [(i, i + 1, N + 2 + i, N + 1 + i) for i in range(N)], 'Tgloss'); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .02; m.offset = 0; apply(o); o.data.shade_smooth()
    soft(w * .56, d * .36, .04, 0, .06, s + .045, 'fab', 0xf3ebdc, .006, .015, (6, 6, 2)); soft(w * .5, .05, h - s - .14, 0, d * .25, s + .07, 'fab', 0xf3ebdc, .008, .02, (6, 3, 5), rot=('X', -.08)); slab(w * .92, d * .34, .025, 0, -d * .2, s + .19, 'gloss', 0xf6f2ea, cr=.09, r=.01, cseg=5); lathe([(.03, 0), (.045, .025), (.05, .03), (.042, .03), (.026, .006)], -.06, -d * .21, s + .215, 'gloss', SAGE, 18); cupp(.09, -d * .2, s + .215, PINK, .025, .05, 0)
def m_bouncer(w, d, h):
    [tube([(a * (w / 2 - .02), -d / 2 + .02, .02), (a * (w / 2 - .02), 0, .012), (a * (w / 2 - .02), d / 2 - .06, .02), (a * w * .36, d * .3, h * .5), (a * w * .33, d / 2 - .03, h - .02)], .011, 'metal', 0xc9ccce, 8, smooth=5) for a in (-1, 1)]; bar((-w / 2 + .02, -d / 2 + .02, .02), (w / 2 - .02, -d / 2 + .02, .02), .011); bar((-w * .33, d / 2 - .03, h - .02), (w * .33, d / 2 - .03, h - .02), .011)
    N, M2 = 8, 12; pts = [(-d / 2 + .06, h * .34), (-d * .28, h * .26), (-d * .08, h * .3), (d * .1, h * .46), (d * .28, h * .74), (d / 2 - .04, h - .02)]; vs = []
    for j in range(M2 + 1): t = j / M2 * 4.999; i = int(t); f = t - i; y = pts[i][0] * (1 - f) + pts[i + 1][0] * f; z = pts[i][1] * (1 - f) + pts[i + 1][1] * f; vs += [((k / N * 2 - 1) * w * (.3 + .06 * math.sin(j / M2 * math.pi)), y, z + .07 * abs(k / N * 2 - 1) ** 2.4) for k in range(N + 1)]
    o = newobj(vs, [(j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i) for j in range(M2) for i in range(N)], 'Tfab'); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .025; m.offset = 0; apply(o); o.data.shade_smooth(); pillow(w * .42, .2, 0, d * .3, h * .82, 'fab', 0xf6f2ea, rx=.95, fat=.8); tube([(-w * .3, 0, h * .42), (-w * .22, -.02, h * .78), (0, -.03, h * .86), (w * .22, -.02, h * .78), (w * .3, 0, h * .42)], .008, 'Dwood', OAK, 8, smooth=5); [ball(.024, x, -.03, h * .76 - (.02 if x else 0), 'fab', c, 1) for x, c in ((-.08, 0xe5c06a), (0, 0xc98a6b), (.08, 0xa9bfd0))]
def m_kidshelf(w, d, h):   # 표지가 보이는 아이 책장
    t = .018; n = max(2, round(h / .28)); C = (0xecd9a8, 0xc3d0d4, 0xe0bfa6, 0xb3bf9e, 0xeed2c6, 0xf6f1e7, 0xd9c7ab); [box(t, d, h, a * (w / 2 - t / 2), 0, 0, 'Twood', r=.008, seg=1) for a in (-1, 1)]; q = 0
    for k in range(n):
        z = .04 + (h - .06) * k / n; y = -d / 2 + .06 + (d - .12) * k / max(1, n - 1); bx(w - 2 * t, .09, .014, 0, y, z, 'Twood'); bx(w - 2 * t, .012, .06, 0, y - .042, z, 'Twood'); box(w - 2 * t, .012, (h - .06) / n, 0, y + .045, z, 'Twood', r=.002, seg=1, rot=('X', -.1)); m = max(2, int((w - .06) / .2))
        for i in range(m): bw = (w - .08) / m - .02; hh = min(.23, (h - .06) / n - .03) * (1 if (i + k) % 2 else .88); x = -w / 2 + .05 + bw / 2 + i * ((w - .08) / m); box(bw, .012, hh, x, y + .005, z + .016, 'matte', C[q % 7], r=.002, seg=1, rot=('X', -.13)); bx(bw * .6, .002, hh * .16, x, y - .007 , z + .02 + hh * .68, 'paper', 0xfaf6ee); ball(bw * .17, x, y - .012, z + .05 + hh * .3, 'paper', C[(q + 3) % 7], 1, (1, .06, 1)); q += 1
def m_toybox(w, d, h):   # 장난감 정리함: 나무 틀 + 색색 바구니
    t = .018; cols, rows = max(2, round(w / .3)), max(2, round((h - .1) / .24)); [box(t, d, h - .08, a * (w / 2 - t / 2), 0, 0, 'Twood', r=.005, seg=1) for a in (-1, 1)]; box(w, d, t, 0, 0, h - .08 - t, 'Twood', r=.005, seg=1); bx(w - .02, .01, h - .1, 0, d / 2 - .008, .01, 'Twood'); cw = (w - 2 * t) / cols; rh = (h - .1 - t) / rows; C = (0xf3efe6, 0xb9c8ae, 0xecd9a8, 0xeccfc3, 0xc3d0d4)
    for r in range(rows): bx(w - .03, d - .01, .012, 0, 0, .01 + rh * r, 'Twood'); [box(cw - .025, d - .04, rh * .68, -w / 2 + t + cw * (c + .5), -.005, .024 + rh * r, 'gloss', C[(r * 2 + c) % 5], r=.012, seg=1) for c in range(cols)]
    for r in range(rows): [ball(.04, -w / 2 + t + cw * (c + .5) + .05 * s, -.04, .03 + rh * (r + .72), 'matte', C[(c + r + s + 3) % 5], 1) for c in range(cols) for s in (-1, 1)]
    bear(-w * .3, .02, h - .08, .27); m_train(w * .16, -.02, h - .08, .45) 
def m_train(x, y, z, s):
    for k, c in enumerate((0xc98a6b, 0xe5c06a, 0x8fa07a)):
        X = x + (k - 1) * .2 * s; box(.16 * s, .1 * s, .07 * s, X, y, z + .03 * s, 'matte', c, r=.008 * s, seg=1); [cyl(.03 * s, .015 * s, X + a * .05 * s, y + b * .052 * s, z + .03 * s, 'y', 'matte', 0xf3efe6, 10, .002) for a in (-1, 1) for b in (-1, 1)]
    cyl(.018 * s, .06 * s, x - .24 * s, y, z + .125 * s, col=0x5f748c, seg=10, e=.002); box(.07 * s, .09 * s, .07 * s, x - .17 * s, y, z + .1 * s, 'matte', 0xa9bfd0, r=.006 * s, seg=1)
def m_kidtable(w, d, h):   # 아이 책상·의자
    td = d * .55; slab(w, td, .024, 0, d / 2 - td / 2, h - .024, 'Twood', cr=.06, r=.008, cseg=4); [bar((a * (w / 2 - .05), y, 0), (a * (w / 2 - .07), y, h - .02), .017, 'Dwood', OAK) for a in (-1, 1) for y in (d / 2 - .05, d / 2 - td + .05)]
    s = h * .52; y = -d / 2 + .17
    for x, c in ((-w * .22, 0xa9c4ae), (w * .22, 0xe3b7a8)): slab(.27, .27, .022, x, y, s, 'matte', c, cr=.06, r=.008, cseg=4); [bar((x + a * .1, y + b * .1, 0), (x + a * .09, y + b * .09, s), .012, 'Dwood', OAK) for a in (-1, 1) for b in (-1, 1)]; o = slab(.26, .17, .018, 0, 0, 0, 'matte', c, cr=.06, r=.006, cseg=4); o.data.transform(Matrix.Translation((x, y - .13, s + .17)) @ Matrix.Rotation(math.pi / 2 + .1, 4, 'X')); [bar((x + a * .08, y - .11, s), (x + a * .08, y - .13, s + .16), .009, 'Dwood', OAK) for a in (-1, 1)]
    bx(.24, .17, .002, -w * .12, d / 2 - td / 2, h, 'paper', 0xfbf8f0); [bar((-w * .12 + .15 + .02 * k, d / 2 - td / 2 - .05, h + .006), (-w * .12 + .16 + .02 * k, d / 2 - td / 2 + .04, h + .006), .005, 'matte', c, 5) for k, c in enumerate((0xc98a6b, 0x5f748c, 0xe5c06a))]; blocks(w * .3, d / 2 - td / 2 + .04, h)
def m_slide(w, d, h):   # 실내 미끄럼틀 (앞으로 내려와요)
    y0 = d / 2 - .36; N, M2 = 12, 6; vs = []; W = w - .12
    for j in range(N + 1): t = j / N; y = y0 + .02 - t * (d / 2 + y0 - .01); z = (h - .26) * (1 - t) ** 1.25 + .035; vs += [((k / M2 * 2 - 1) * W / 2, y, z + (.09 if k in (0, M2) else .012 if k in (1, M2 - 1) else 0)) for k in range(M2 + 1)]
    o = newobj(vs, [(j * (M2 + 1) + i, j * (M2 + 1) + i + 1, (j + 1) * (M2 + 1) + i + 1, (j + 1) * (M2 + 1) + i) for j in range(N) for i in range(M2)], 'gloss', 0xf6f2ea); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .02; m.offset = -1; apply(o); o.data.shade_smooth()
    for a in (-1, 1): slab(.05, .34, h - .02, a * (w / 2 - .025), y0 + .19, 0, 'Tgloss', cr=.02, r=.015, cseg=2); cyl(.07, .054, a * (w / 2 - .026), y0 + .19, h - .13, 'x', 'gloss', 0xe5c06a, 20)
    [slab(w - .08, .13, .03, 0, y0 + .3 - .07 * k, .13 + (h - .4) * k / 3, 'gloss', (0xa9c4ae, 0xe3b7a8, 0xa9bfd0, 0xe5c06a)[k], cr=.03, r=.01, cseg=3, rseg=1) for k in range(4)]
def cut(pts, t, x, role, col, r=.006):   # 옆모습(y, z)대로 오려 낸 두께 t의 나무판. x = 가운데
    o = prism([(p[0], p[1]) for p in pts], t, 0, 0, 0, role, col, r, 2); o.data.transform(Matrix(((0, 0, 1, x - t / 2), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))); return o
def curve(P, n=6):   # 점들을 지나는 닫힌 곡선
    V2 = [Vector((a, b, 0)) for a, b in P]; m = len(V2); Q = []
    for i in range(m):
        p0, p1, p2, p3 = V2[i - 1], V2[i], V2[(i + 1) % m], V2[(i + 2) % m]; Q += [(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))[:2] for t in [k / n for k in range(n)]]
    return Q
def m_rocker(w, d, h):   # 흔들목마: 판을 오려 만든 원목 목마
    c, c2 = 0xa3856a, 0x8f7158; Y, Z = d / .7, h / .64
    for a in (-1, 1):
        x = a * (w / 2 - .03); N = 18; arc = lambda r0: [(-.33 * Y + .66 * Y * k / N, r0 + .085 * Z * (2 * k / N - 1) ** 2) for k in range(N + 1)]
        cut(arc(.0) + [(b, z) for b, z in reversed(arc(.042 * Z))], .026, x, 'Dwood', c2)
        for y0, y1 in ((-.19, -.12), (.17, .11)): bar((a * (w / 2 - .034), y0 * Y, .045 * Z), (a * .055, y1 * Y, .32 * Z), .017, 'Dwood', c, 10, .021)
    for y in (-.2, .2): box(w - .05, .034, .018, 0, y * Y, .055 * Z, 'Dwood', c2, r=.005)
    B = curve([(-.15, .285), (.0, .262), (.15, .285), (.205, .34), (.19, .395), (.1, .385), (.0, .365), (-.09, .385), (-.14, .46), (-.165, .55), (-.19, .6), (-.225, .585), (-.262, .54), (-.315, .505), (-.325, .468), (-.295, .452), (-.24, .47), (-.225, .43), (-.215, .34)], 5)
    cut([(y * Y, z * Z) for y, z in B], .06, 0, 'Dwood', c, .014)
    for a in (-1, 1): cut([(y * Y, z * Z) for y, z in curve([(-.185, .585), (-.2, .63), (-.178, .64), (-.165, .595)], 4)], .014, a * .018, 'Dwood', c2, .004); ball(.0085, a * .0305, -.245 * Y, .535 * Z, 'gloss', 0x2f2a26, 1, (.6, 1, 1))
    for k in range(6): ball(.026, 0, (-.15 + .008 * k) * Y, (.585 - .032 * k) * Z, 'fab', 0xe9dcc2, 2, (.95, .9, 1.1), .25, k)
    for k in range(3): tube([(.008 * (k - 1), .2 * Y, .385 * Z), (.016 * (k - 1), .255 * Y, .37 * Z), (.022 * (k - 1), .275 * Y, .27 * Z)], .012, 'fab', 0xe9dcc2, 6, .006, 4)
    slab(.12, .17 * Y, .03, 0, .03 * Y, .378 * Z, 'fab', SAGE, cr=.05, r=.013, cseg=5); bar((-w * .3, -.15 * Y, .47 * Z), (w * .3, -.15 * Y, .47 * Z), .011, 'Dwood', c2)
def m_tent(w, d, h):   # 인디언 텐트
    b = [(-w / 2 + .03, -d / 2 + .03), (w / 2 - .03, -d / 2 + .03), (w / 2 - .03, d / 2 - .03), (-w / 2 + .03, d / 2 - .03)]; t = h * .86; k = .05; T = [(x * k, y * k) for x, y in b]; [bar((x, y, 0), (-x * .12, -y * .12, h), .014, 'Dwood', OAK) for x, y in b]
    def side(p, q, tp, tq, c='Tfab', col=0xffffff, n=6):
        vs = []
        for j in range(n + 1):
            s = j / n
            for i in range(n + 1): u = i / n; A = Vector((*p, 0)).lerp(Vector((*tp, t)), s); B = Vector((*q, 0)).lerp(Vector((*tq, t)), s); v = A.lerp(B, u); m = Vector((v.x, v.y, 0)) * (-.05 * math.sin(math.pi * u) * math.sin(math.pi * s) + .012 * math.sin(u * 15) * (1 - s)); vs.append(v + m)
        return newobj(vs, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], 'leaf' if c is None else c, col)
    P = []
    for i in (1, 2, 3): P.append(side(b[i], b[(i + 1) % 4], T[i], T[(i + 1) % 4]))
    m0 = (b[0][0] * .55, b[0][1]); m1 = (b[1][0] * .55, b[1][1]); P.append(side(b[0], m0, T[0], (0, T[0][1]))); P.append(side(m1, b[1], (0, T[1][1]), T[1]))
    for o in P: s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .008; s.offset = 0; apply(o); o.data.shade_smooth()
    soft(w - .12, d - .12, .05, 0, 0, .0, 'fab', 0xf3ebdc, .01, .02, (8, 8, 2)); pillow(.34, .32, -w * .16, d * .16, .2, 'fab', SAGE, rx=.8, rz=.3); pillow(.32, .3, w * .16, d * .18, .18, 'fab', PINK, rx=.7, rz=-.3); [ball(.02, math.cos(a) * w * .16, -d * .3 + abs(math.cos(a)) * -.03, t * .52 - .02 * math.sin(k * 1.0), 'glow', 0xffdf9a, 1) for k, a in enumerate([0, .6, 1.2, 1.9, 2.5, 3.14])]
def m_playkit(w, d, h):   # 주방놀이
    z = h * .52; box(w, d, z, 0, 0, 0, 'Twood', r=.008, seg=1); slab(w + .001, d + .001, .018, 0, 0, z, 'matte', 0xf6f2ea, cr=.01, r=.004, cseg=2, rseg=1); bx(w, .018, h - z, 0, d / 2 - .009, z, 'Twood'); [box(w / 2 - .03, .012, z - .06, a * w / 4, -d / 2 - .003, .03, 'matte', c, r=.006, seg=1) for a, c in ((-1, 0xa9c4ae), (1, 0xf3efe6))]; bx(w * .32, .003, z * .4, w / 4, -d / 2 - .01, z * .32, 'gloss', 0x4a4d52); [bar((a * w / 4 - .06, -d / 2 - .02, z - .07), (a * w / 4 + .06, -d / 2 - .02, z - .07), .006, 'Dwood', OAK) for a in (-1, 1)]
    [ring(.045, .004, w * .28 + a * .065, -.01, z + .021, col=0x55585d, n=18, seg=4) for a in (-1, 1)]; lathe([(.07, 0), (.08, .012), (.07, .012), (.055, .003), (.002, .002)], -w * .22, -.01, z + .016, 'metal', 0xc8c8c4, 22); tube([(-w * .22, .08, z + .02), (-w * .22, .08, z + .11), (-w * .22, .02, z + .11)], .008, 'metal', 0xc8c8c4, 6, smooth=3); bx(w - .02, .1, .014, 0, d / 2 - .06, h - .16, 'Twood'); [cyl(.028, .07, -w * .3 + .09 * k, d / 2 - .06, h - .11, col=c, seg=12) for k, c in enumerate((0xc98a6b, 0xe5c06a, 0xa9bfd0, 0xe3b7a8))]; [cyl(.016, .014, x, d / 2 - .022, z + .1, 'y', 'matte', c, 12) for x, c in ((w * .14, 0xc98a6b), (w * .24, 0xe5c06a), (w * .34, 0x8fa07a))]; lathe([(.035, 0), (.04, .005), (.04, .045), (.034, .045)], w * .28 - .065, -.01, z + .024, 'gloss', 0xc98a6b, 18)
def m_jumper(w, d, h):   # 점퍼루
    r = min(w, d) / 2 - .02; [tube([(math.cos(a) * r, math.sin(a) * r, .02), (math.cos(a) * r * .97, math.sin(a) * r * .97, h * .5), (math.cos(a) * r * .8, math.sin(a) * r * .8, h - .03)], .022, 'gloss', 0xf6f2ea, 8, smooth=4) for a in (1.57, 3.665, 5.76)]; ring(r, .02, 0, 0, .022, role='gloss', col=0xf6f2ea, n=36); ring(r * .62, .035, 0, 0, h * .52, role='Tgloss', n=32, seg=8); lathe([(r * .62, 0), (r * .66, .012), (r * .5, .02), (r * .36, .012), (r * .34, 0)], 0, 0, h * .53, 'Tgloss', seg=32); lathe([(r * .35, h * .53), (r * .33, h * .4), (r * .2, h * .3), (.02, h * .28)][::-1], 0, 0, 0, 'fab', 0xe6dccb, 22)
    [bar((math.cos(a) * r * .8, math.sin(a) * r * .8, h - .04), (math.cos(a) * r * .5, math.sin(a) * r * .5, h * .55), .009, 'fab', 0xa9bfd0, 6) for a in (1.57, 3.665, 5.76)]; [ball(.034, math.cos(a) * r * .55, math.sin(a) * r * .55, h * .6, 'gloss', c, 2) for a, c in ((-1.57, 0xe5c06a), (-.6, 0xc98a6b), (.5, 0x8fa07a), (2.6, 0xa9bfd0), (3.9, 0xe3b7a8))]; tube([(math.cos(a) * r * .5, math.sin(a) * r * .5, h * .56 + .12 * math.sin((a + 2.4) * 1.9)) for a in [-2.4 + .1 * k for k in range(17)]], .008, 'gloss', 0xc98a6b, 6, smooth=1)
def m_babybath(w, d, h):
    N, M2 = 26, 7; prof = [(.62, 0), (.7, .02), (.86, .45), (.96, .92), (1, 1), (.93, .97), (.8, .5), (.62, .13), (.02, .1)]; vs = []
    for r, z in prof: vs += [(math.copysign(abs(math.cos(a)) ** .75, math.cos(a)) * r * w / 2, math.copysign(abs(math.sin(a)) ** .75, math.sin(a)) * r * d / 2, z * h + (.12 * h * max(0, math.sin(a)) ** 2 if .9 < z else 0)) for a in [2 * math.pi * i / N for i in range(N)]]
    newobj(vs, [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(len(prof) - 1) for i in range(N)], 'Tgloss'); lathe([(w * .36, 0), (.01, .001)], 0, 0, h * .4, 'gloss', 0xcfe3ea, 24, sy=d / w); [ball(.035, .03, -d * .1, h * .4 + .02, 'gloss', 0xe5c06a, 2, (1, 1.2, .8)), ball(.022, .03, -d * .1 - .025, h * .4 + .06, 'gloss', 0xe5c06a, 1), ball(.009, .03, -d * .1 - .048, h * .4 + .057, 'matte', 0xc98a6b, 1)]
def m_potty(w, d, h): lathe([(.13, 0), (.14, .02), (.12, h * .45), (.15, h * .58), (.145, h * .62), (.1, h * .58), (.09, h * .3), (.003, h * .28)], 0, -.02, 0, 'Tgloss', seg=26, sy=1.15); slab(w * .9, .07, h * .95, 0, d / 2 - .035, 0, 'Tgloss', cr=.03, r=.02, cseg=3); [ball(.03, a * w * .28, d / 2 - .035, h - .03, 'gloss', 0xe5c06a, 1) for a in (-1, 1)]; [ball(.01, a * .04, d / 2 - .072, h * .84, 'matte', INK, 1) for a in (-1, 1)]
# 소품 더하기
def p_throw():   # 소파 팔걸이에 걸친 뜨개 담요: 원점은 팔걸이 윗면 가운데, 폭은 y, 바깥쪽이 -x
    A = box(.17, 1.2, .5, 0, 0, -.5, 'x', r=.05, seg=4); PARTS.pop(); B = box(1.2, 1.2, .3, .68, 0, -.385, 'x', r=.03); PARTS.pop(); z0 = .6
    for o in (A, B): o.data.transform(Matrix.Translation((0, 0, z0)))
    o = drape(1.3, .6, 54, 24, .26, 0, z0 + .03, 'knit', 0xf3ead8, [A, B], 60, .05, .012, .35, .8, .05); bpy.data.objects.remove(A); bpy.data.objects.remove(B)
    for q, *_ in PARTS:
        if q.data.users < 2 and not q.data.get('dn'): q.data.transform(Matrix.Translation((0, 0, -z0))); q.data['dn'] = 1
def p_radio(): slab(.22, .1, .13, 0, 0, 0, 'Dwood', 0xb98a5a, cr=.02, r=.01, cseg=3); bx(.2, .002, .11, 0, -.0505, .01, 'matte', 0xefe6d6); [bx(.11, .001, .004, -.035, -.052, .025 + .014 * k, 'matte', 0x9a8f7c) for k in range(6)]; cyl(.022, .014, .062, -.055, .075, 'y', 'metal', BRASS, 18); cyl(.011, .012, .062, -.055, .032, 'y', 'metal', BRASS, 12)
def p_globe(): lathe([(.055, 0), (.058, .008), (.012, .02), (.01, .05)], 0, 0, 0, 'Dwood', 0x9a6b42, 20); ball(.075, 0, 0, .135, 'gloss', 0x9fbccb, 3); ring(.085, .004, 0, 0, .135, 'y', 'metal', BRASS, 26); [ball(.034, math.cos(a) * .052, math.sin(a) * .052, .135 + z, 'matte', 0xb7bf8a, 2, (1, 1, 1.25)) for a, z in ((-1.5, .01), (-.2, .02), (1.2, -.01), (2.6, .015), (-2.4, -.025))]
def p_wed():   # 둘이 찍은 사진 액자
    R = Matrix.Translation((0, .02, 0)) @ Matrix.Rotation(-.14, 4, 'X'); o = [box(.2, .015, .25, 0, 0, 0, 'metal', BRASS, r=.004, seg=1), bx(.18, .002, .23, 0, -.008, .01, 'paper', 0xf3ead8), bx(.18, .002, .07, 0, -.0085, .01, 'paper', 0xb9c4a5)]
    for x, c, hc, hr in ((-.03, 0x4b4f58, 0x3a302a, .019), (.032, 0xfffdf8, 0x4a3a2e, .021)): o += [newobj([(x + math.cos(t) * .03 * (1 if c == 0x4b4f58 else 1.25) * (1 if math.sin(t) < 0 else .55), -.0098, .085 + math.sin(t) * .06) for t in [k * math.pi / 9 for k in range(18)]], [tuple(range(18))], 'paper', c, smooth=False), cyl(hr, .001, x, -.0100, .167, 'y', 'paper', hc, 16, .0002), cyl(hr * .8, .001, x, -.0108, .162, 'y', 'paper', 0xf0cfb6, 16, .0002)]
    [q.data.transform(R) for q in o]
def p_toaster(): slab(.28, .16, .17, 0, 0, .008, 'gloss', 0xa9c4ae, cr=.05, r=.03, cseg=4); [bx(.2, .025, .003, 0, y, .177, 'matte', INK) for y in (-.03, .03)]; box(.19, .016, .05, 0, -.03, .155, 'matte', 0xc9975a, r=.006, seg=1); cyl(.012, .012, .1, -.084, .06, 'y', 'metal', 0xd4d4d2, 12); box(.03, .02, .012, .145, 0, .11, 'metal', 0xd4d4d2, r=.003, seg=1)
def p_wine(): slab(.24, .14, .012, 0, 0, 0, 'Dwood', 0x9a6b42, cr=.04, r=.004, cseg=4, rseg=1); bottle(-.06, .01, .012, .036, .29, 0x3f2a2c, 0x7d2f34, 0xf0e6cf, .4); [lathe([(.03, 0), (.03, .003), (.004, .006), (.004, .07), (.02, .085), (.034, .12), (.03, .165), (.028, .165), (.031, .12), (.003, .083)], x, y, .012, 'gloss', 0xdfe8ea, 18) for x, y in ((.03, .015), (.085, -.02))]
def p_fruit(): lathe([(.08, 0), (.11, .02), (.135, .07), (.13, .07), (.1, .025), (.004, .015)], 0, 0, 0, 'matte', 0xc9a26c, 26); [ball(.038, math.cos(a) * .065, math.sin(a) * .065, z, 'gloss', c, 2) for a, z, c in ((0, .065, 0xe59a45), (1.5, .065, 0xe59a45), (2.9, .066, 0xd9604a), (4.4, .064, 0xe59a45))]; [tube([(-.09 + .02 * k, -.07 + .012 * k, .1), (-.01 + .02 * k, -.02 + .012 * k, .135), (.09, .05, .1)], .017, 'matte', 0xecc84f, 7, .012, 5) for k in range(3)]
def p_bread(): slab(.32, .18, .014, 0, 0, 0, 'Dwood', 0xc79a68, cr=.04, r=.004, cseg=4, rseg=1); o = ball(.06, -.03, 0, .05, 'matte', 0xc98d4e, 3, (1.7, .95, .75), rough=.08); [box(.012, .09, .065, .085 + .016 * k, 0, .014, 'matte', (0xc98d4e, 0xf0dcb4)[k % 2], r=.005, seg=1) for k in range(3)]
def p_steril():   # 젖병 소독기
    slab(.28, .27, .3, 0, 0, 0, 'gloss', 0xf6f2ea, cr=.05, r=.02, cseg=4); bx(.21, .003, .19, 0, -.136, .075, 'gloss', 0xc3ccd2); bx(.1, .003, .016, 0, -.1365, .035, 'glow', 0xcfe3f0); box(.012, .014, .12, .115, -.14, .11, 'metal', 0xd4d4d2, r=.004, seg=1)
def milk(x, y, z, s=1, c=0xa9c4ae): lathe([(.026 * s, 0), (.029 * s, .006 * s), (.029 * s, .1 * s), (.025 * s, .112 * s)], x, y, z, 'gloss', 0xf3f0e6, 16); lathe([(.031 * s, 0), (.031 * s, .022 * s), (.022 * s, .026 * s)], x, y, z + .108 * s, 'matte', c, 16); lathe([(.018 * s, 0), (.013 * s, .012 * s), (.007 * s, .022 * s), (.007 * s, .032 * s), (.002, .035 * s)], x, y, z + .134 * s, 'gloss', 0xe3b98a, 12)
def p_bottles(): slab(.24, .12, .014, 0, 0, 0, 'gloss', 0xf3efe6, cr=.04, r=.004, cseg=4, rseg=1); [milk(x, y, .014, 1, c) for x, y, c in ((-.07, .01, 0xa9c4ae), (0, -.01, 0xe3b7a8), (.07, .01, 0xe5c06a))]
def p_tablet(): o = [slab(.25, .18, .008, 0, 0, 0, 'gloss', 0x4a4d52, cr=.012, r=.003, cseg=2, rseg=1), bx(.232, .162, .001, 0, 0, .008, 'gloss', 0xcfdde4)]; [q.data.transform(Matrix.Translation((0, .02, .1)) @ Matrix.Rotation(math.pi / 2 - .3, 4, 'X')) for q in o]; box(.12, .09, .012, 0, .03, 0, 'gloss', 0xd4d4d2, r=.004, seg=1); bar((0, .06, .01), (0, .04, .09), .008)
def p_cactus():
    for x, y, r, h, c in ((-.06, 0, .032, .1, 0x6f8f5e), (.03, .02, .04, .06, 0x86a06c), (.09, -.02, .026, .075, 0x7a9a72)): pot(x, y, 0, r * 1.25, .06, (0xc98a6b, 0xf3ead9, 0x8fa07a)[int(abs(x) * 100) % 3]); ball(r * .9, x, y, .055 + h / 2, 'matte', c, 2, (1, 1, h / r / 1.6)); ball(.008, x, y - .004, .06 + h, 'matte', 0xe3b7a8, 1)
def p_candles(): lathe([(.1, 0), (.105, .004), (.105, .01), (.09, .01), (.003, .006)], 0, 0, 0, 'metal', BRASS, 28); [(cyl(r, h, x, y, .008 + h / 2, col=c, seg=18), ball(.006, x, y, .016 + h, 'glow', 0xffd9a0, 1, (.8, .8, 1.7))) for x, y, r, h, c in ((-.03, .02, .03, .12, 0xf6efe0), (.045, .012, .026, .085, 0xe6d3b8), (.0, -.05, .023, .055, 0xf6efe0))]
def p_rabbit():   # 토끼 무드등
    ball(.06, 0, 0, .055, 'glow', 0xffe9c8, 2, (1, .9, .95)); ball(.047, 0, -.005, .135, 'glow', 0xffe9c8, 2); [ball(.016, a * .02, 0, .205, 'glow', 0xffe9c8, 2, (.85, .6, 2.5)) for a in (-1, 1)]; [ball(.005, a * .017, -.047, .143, 'matte', INK, 1) for a in (-1, 1)]
def p_shoes(): [slab(.085, .24, .05, x, y, 0, 'matte', c, cr=.04, r=.02, cseg=4) for x, y, c in ((-.15, 0, 0xf3efe6), (-.05, 0, 0xf3efe6), (.07, 0, 0x8a6242), (.17, 0, 0x8a6242))]; [slab(.055, .1, .04, x, .05, .045, 'fab', c, cr=.025, r=.012, cseg=3, rseg=1) for x, c in ((-.15, 0xd9d3c6), (-.05, 0xd9d3c6), (.07, 0x6b4a30), (.17, 0x6b4a30))]

# ---------- 화분과 꽃: 방과 자리에 맞게 골라 놓아요 ----------
def merged(parts, role='leaf'):   # {색: [(꼭짓점, 면, 밝기)]}를 색마다 한 덩어리로 묶어요
    for col, L in parts.items():
        V, F, K = [], [], []
        for v, f, k in L: n = len(V); V += v; F += [tuple(i + n for i in q) for q in f]; K += k
        newobj(V, F, role, col).data.attributes.new('k', 'FLOAT', 'POINT').data.foreach_set('value', K)
def strip(P, side, W, k0=.7, k1=1.05, fold=.18):   # 길쭉한 잎: 점을 따라가며 가운데가 살짝 접혀요
    V, F, K = [], [], []; n = len(P) - 1; up = None
    for i, p in enumerate(P):
        t = (P[min(n, i + 1)] - P[max(0, i - 1)]).normalized(); u = side.cross(t).normalized(); q = W(i / n); k = k0 + (k1 - k0) * i / n; V += [p - side * q, p - u * q * fold, p + side * q]; K += [k, k * 1.18, k * .93]
    for i in range(n):
        for j in (0, 1): F.append((i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3))
    return V, F, K
def roundpot(r, h, col, z=0, soil=True):   # 아래가 좁은 원통 화분: 얇은 입술과 안쪽 그늘
    lathe([(r * .7, 0), (r * .76, .004), (r * .96, h * .5), (r, h - .006), (r * .985, h), (r * .9, h), (r * .89, h * .9)], 0, 0, z, 'matte', col, 36)
    if soil: lathe([(r * .9, 0), (r * .5, h * .025), (.004, h * .03)], 0, 0, z + h * .9, 'matte', 0x54412f, 20)
def m_olive(w, d, h):   # 올리브나무: 가는 줄기 위로 은빛 잎이 둥글게 퍼져요
    rnd = random.Random(21); R = min(w, d) / 2; ph = h * .25; roundpot(R * .62, ph, 0xe9e2d6); top = h * .5
    T = [Vector((0, 0, ph * .9)), Vector((.018, .01, h * .36)), Vector((-.01, 0, top))]; tube(T, .013, 'matte', 0x8c7a62, 8, .009, 4); tube([Vector((.02, 0, ph * .9)), Vector((-.016, .012, h * .36)), Vector((.015, .01, top))], .009, 'matte', 0x9a886f, 7, .006, 4); out = {}
    for s in range(22):
        a = s * 2.4; e = .1 + 1.35 * ((s * 7 % 22) / 22); L = R * 1.0 * rnd.uniform(.8, 1.05); c = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) * 1.28)); o = Vector((0, 0, top - rnd.random() * h * .1)); q = o + c * L * .55 + Vector((0, 0, .03)); tip = o + c * L + Vector((0, 0, -.015 * (1 - e))); tube([o, q, tip], .004, 'matte', 0x8c7a62, 5, .0014, 3)
        for k in range(13):
            t = .22 + .78 * k / 12; p = o.lerp(q, t * 2) if t < .5 else q.lerp(tip, t * 2 - 1); dr = (c + Vector((rnd.uniform(-.9, .9), rnd.uniform(-.9, .9), rnd.uniform(-.3, .7)))).normalized(); l = R * rnd.uniform(.2, .29); sd = dr.cross(Vector((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 1))).normalized()
            out.setdefault((0x7d8f6a, 0x95a47f, 0x69805a, 0xa9b493)[(k + s) % 4], []).append(strip([p, p + dr * l * .5, p + dr * l - Vector((0, 0, l * .12))], sd, lambda u: (l * .028, l * .13, l * .012)[round(u * 2)], .7, 1.1))
    merged(out)
def m_monstera(w, d, h):   # 몬스테라: 깊게 갈라진 큰 잎
    rnd = random.Random(5); R = min(w, d) / 2; ph = h * .3; roundpot(R * .52, ph, 0xd9cfbf); out = {}
    for s in range(13):
        a = s * 2.4 + .3; t = (s * 5 % 13) / 12; L = R * rnd.uniform(.62, .8); lean = R * (.2 + .45 * (1 - t)); top = ph + (h - ph) * (.28 + .62 * t); b = Vector((math.cos(a) * .03, math.sin(a) * .03, ph * .9)); e = Vector((math.cos(a) * lean, math.sin(a) * lean, top)); tube([b, b.lerp(e, .5) + Vector((-math.cos(a) * .02, -math.sin(a) * .02, .05)), e], .006, 'leaf', 0x6f8f4e, 6, .0036, 4)
        M = Matrix.Translation(e) @ Matrix.Rotation(a - math.pi / 2, 4, 'Z') @ Matrix.Rotation(rnd.uniform(-.55, -.2) + .5 * t, 4, 'X') @ Matrix.Rotation(rnd.uniform(-.3, .3), 4, 'Y'); V, F, K = [], [], []
        P = lambda x, y: M @ Vector((x * L, y * L, L * (-.42 * max(0, y) ** 2 - .3 * x * x + .1 * abs(x))))
        N = 6
        for sg in (-1, 1):
            for k in range(N):   # 갈래 하나: 가운데 잎맥에서 바깥으로 벌어졌다가 끝이 둥글게
                y0 = -.02 + .84 * k / N; y1 = y0 + .84 / N; an = (-.55, -.18, .12, .36, .6, .85)[k]; ln = (.44, .55, .56, .5, .4, .27)[k]; m = len(V); ca, sa = math.cos(an), math.sin(an)
                for u, q in ((0, 1), (.42, 1.02), (.75, .86), (1, .3)):
                    c = ((y0 + y1) / 2 + ln * u * sa); hw = (y1 - y0) / 2 * q * 1.0
                    for v in (-1, 0, 1): V.append(P(sg * (ln * u * ca - v * hw * sa), c + v * hw * ca)); K.append((.8 if v else 1.0) * (1.28 if u == 0 else .92 + .1 * u))
                for i in range(3):
                    for j in (0, 1): g = (m + i * 3 + j, m + i * 3 + j + 1, m + i * 3 + j + 4, m + i * 3 + j + 3); F.append(g if sg > 0 else g[::-1])
        m = len(V); V += [P(-.05, .78), P(0, 1.02), P(.05, .78), P(0, .7)]; K += [.9, .95, .9, 1.2]; F.append((m, m + 3, m + 2, m + 1)); out.setdefault((0x54703f, 0x648f4c, 0x465f36)[s % 3], []).append((V, F, K))
    merged(out)
def m_areca(w, d, h):   # 아레카야자: 활처럼 휘는 긴 잎
    rnd = random.Random(8); R = min(w, d) / 2; ph = h * .25
    lathe([(R * .5, 0), (R * .56, .006), (R * .6, ph * .5), (R * .56, ph - .006), (R * .54, ph), (R * .49, ph), (R * .48, ph * .88)], 0, 0, 0, 'matte', 0xc8a878, 40); [ring(R * (.565 + .034 * math.sin(math.pi * (.08 + .84 * k / 9))), .0052, 0, 0, ph * (.06 + .88 * k / 9), col=(0xb8945f, 0xd6b987)[k % 2], n=28, seg=4) for k in range(10)]; lathe([(R * .49, 0), (.004, .01)], 0, 0, ph * .88, 'matte', 0x54412f, 18); out = {}
    for s in range(12):
        a = s * 2.4 + .2; t = (s * 5 % 12) / 11; u = Vector((math.cos(a), math.sin(a), 0)); sd = Vector((-u.y, u.x, 0)); H = h * (.62 + .36 * t); L = R * (1.05 - .45 * t); b = u * .025 + Vector((0, 0, ph * .9)); c = u * L * .22 + Vector((0, 0, ph + (H - ph) * .78)); e = u * L * .95 + Vector((0, 0, H * (.8 + .1 * t))); B = [b.lerp(c, q).lerp(c.lerp(e, q), q) for q in [i / 9 for i in range(10)]]; tube(B, .005, 'leaf', 0xa3ad5c, 4, .0016)
        for k in range(14):
            q = .34 + .64 * k / 13; i = min(8, int(q * 9)); p = B[i].lerp(B[i + 1], q * 9 - i); tg = (B[i + 1] - B[i]).normalized(); l = R * (.52 * math.sin(math.pi * (.22 + .7 * (q - .34) / .64)) + .08)
            for g in (-1, 1): dr = (sd * g * .8 + tg * .75 + Vector((0, 0, .16))).normalized(); out.setdefault((0x6f9a4a, 0x86ad58, 0x5c763e)[(k + s) % 3], []).append(strip([p, p + dr * l * .55 + Vector((0, 0, .004)), p + dr * l - Vector((0, 0, l * .3))], dr.cross(Vector((0, 0, 1))).normalized(), lambda v: (l * .035, l * .062, l * .008)[round(v * 2)], .72, 1.08))
    merged(out)
def m_sanse(w, d, h):   # 산세베리아: 칼처럼 곧은 잎에 노란 테. 나무 받침에 올린 도자기 화분
    rnd = random.Random(3); R = min(w, d) / 2; z = h * .13; ph = h * .28; r = R * .74
    for k in range(4): a = math.pi / 4 + k * math.pi / 2; bar((math.cos(a) * (r + .012), math.sin(a) * (r + .012), 0), (math.cos(a) * (r + .012), math.sin(a) * (r + .012), z + ph * .5), .011, 'Dwood', OAK, 10)
    [bar((math.cos(a) * r, math.sin(a) * r, z - .012), (-math.cos(a) * r, -math.sin(a) * r, z - .012), .009, 'Dwood', OAK) for a in (math.pi / 4, 3 * math.pi / 4)]; lathe([(r * .9, 0), (r * .98, .008), (r, ph * .5), (r, ph - .006), (r * .98, ph), (r * .9, ph), (r * .89, ph * .88)], 0, 0, z, 'matte', 0xf3eee4, 40); lathe([(r * .9, 0), (.004, .008)], 0, 0, z + ph * .88, 'matte', 0x54412f, 20); out = {}
    for s in range(15):
        a = s * 2.4; q = math.sqrt((s + .3) / 15) * r * .62; H = (h - z - ph) * (1 - .45 * (s / 15)) * rnd.uniform(.9, 1.0); b = Vector((math.cos(a) * q, math.sin(a) * q, z + ph * .86)); ln = Vector((math.cos(a), math.sin(a), 0)) * R * .36 * (s / 15) ** .5; az = a + rnd.uniform(-.7, .7); W = h * .034
        V, F, K = [], [], []; V2, F2, K2 = [], [], []; n = 9
        for i in range(n + 1):
            t = i / n; p = b + ln * t * t + Vector((0, 0, H * t)); e = Vector((math.cos(az + .9 * t), math.sin(az + .9 * t), 0)); f = Vector((-e.y, e.x, 0)); hw = W * min(1, .62 + t * .9) * (1 - max(0, t - .62) / .38) ** .7 + .0008; kb = (1.06 if i % 2 else .84); V += [p - e * hw * .8, p - f * hw * .35, p + e * hw * .8]; K += [kb, kb * .92, kb]; V2 += [p - e * hw, p - e * hw * .78, p + e * hw * .78, p + e * hw]; K2 += [1] * 4
        for i in range(n): F += [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for j in (0, 1)]; F2 += [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for j in (0, 2)]
        out.setdefault((0x55784f, 0x668a5c)[s % 2], []).append((V, F, K)); out.setdefault(0xd2cf84, []).append((V2, F2, K2))
    merged(out)
PINKS = (0xf6e3dc, 0xfffaf0, 0xeecfc6)
def d_wild(): sprays(0, 0, 0, .36, .058, .16, 16, 12, False, 0xf7f3eb, PINKS, .46)   # 흰 도자기 병에 들꽃 (거실장)
def d_rose(): hydrangea(0, 0, 0, .29, .038, .15, 9, .088, .042, 6, (0xfffaf0, 0xf9f2e2, 0xfdf6ee))   # 유리병에 흰 꽃 (욕실·현관)
def d_mini():   # 한두 송이만 꽂은 작은 병 (협탁·아이방)
    lathe([(.022, 0), (.032, .004), (.036, .03), (.022, .062), (.0095, .078), (.0105, .1), (.0075, .099)], 0, 0, 0, 'gloss', 0xdfe2d2, 28); rnd = random.Random(2); fl = {}; sp = []
    for x, y, z, r, c in ((.02, -.012, .21, .027, 0xfffaf0), (-.03, .01, .185, .022, 0xf3d9ce), (.004, .03, .235, .02, 0xfffaf0)): tube([(0, 0, .09), (x * .4, y * .4, .15), (x, y, z)], .0017, 'leaf', 0x7f9a5a, 5, smooth=3); florets(Vector((x, y, z)), r, c, rnd, fl, 26); sp += [(Vector((x * .5, y * .5, .15)), rnd.random() * 6.28, .5), (Vector((x * .7, y * .7, .17)), rnd.random() * 6.28, .3)]
    leaves(sp, .06, .014, GREEN[:2], rnd, 4); bloomout(fl)
def d_tulip():   # 유리병에 튤립 한 다발
    rnd = random.Random(9); T = [Vector((math.cos(k * 2.4) * .09 * math.sqrt((k + .3) / 9), math.sin(k * 2.4) * .09 * math.sqrt((k + .3) / 9), .33 - .05 * k / 9)) for k in range(9)]; glassvase(0, 0, 0, .045, .17, T, rnd); out = {}
    for k, p in enumerate(T):
        col = (0xf3c9b4, 0xfbeee0, 0xefb59d)[k % 3]; tl = Vector((p.x, p.y, 0)) * 1.6
        for j in range(6):
            a = j * math.pi / 3 + k; u = Vector((math.cos(a), math.sin(a), 0)); sd = Vector((-u.y, u.x, 0)); r = .021 if j % 2 else .018; C = [p + u * (r * q) + Vector((0, 0, zz)) + tl * zz for q, zz in ((.1, -.004), (.95, .012), (1.05, .03), (.55, .052))]; out.setdefault(col, []).append(strip(C, sd, lambda v: (.004, .015, .015, .003)[round(v * 3)], .78, 1.04, -.3))
    merged(out); out = {}
    for k in range(9): a = k * 2.4 + 1; u = Vector((math.cos(a), math.sin(a), 0)); l = rnd.uniform(.13, .19); b = u * .022 + Vector((0, 0, .15)); out.setdefault(GREEN[k % 2], []).append(strip([b, b + u * .03 + Vector((0, 0, l * .5)), b + u * .07 + Vector((0, 0, l * .85)), b + u * .12 + Vector((0, 0, l * .82))], Vector((-u.y, u.x, 0)), lambda v: (.008, .015, .012, .001)[round(v * 3)], .75, 1.08, .3))
    merged(out)
def d_branch():   # 큰 도자기 병에 꽂은 나뭇가지 (콘솔·서랍장)
    lathe([(.05, 0), (.066, .006), (.085, .07), (.08, .13), (.045, .19), (.026, .215), (.03, .235), (.022, .233)], 0, 0, 0, 'matte', 0xe6dccb, 40); rnd = random.Random(14); sp = []
    for s in range(7):
        a = s * 2.4; L = rnd.uniform(.34, .5); R = L * rnd.uniform(.35, .62); u = Vector((math.cos(a), math.sin(a), 0)); P = [Vector((0, 0, .21)), u * R * .35 + Vector((0, 0, .21 + L * .55)), u * R + Vector((0, 0, .21 + L * (.95 - .2 * (s % 2))))]; tube(P, .0035, 'matte', 0x7d6a50, 5, .0013, 3)
        for j in range(12): t = .25 + .75 * j / 11; p = P[0].lerp(P[1], t * 2) if t < .5 else P[1].lerp(P[2], t * 2 - 1); sp.append((p, a - 1.57 + (1.1 if j % 2 else -1.1) + rnd.uniform(-.4, .4), rnd.uniform(.0, .8)))
    leaves(sp, .085, .021, (0x8b9d68, 0x77905a, 0xa4b07c), rnd, 4)
def l_fern():   # 초록 화분에 소복한 잎 (창가·책상)
    roundpot(.058, .085, 0x93a276); rnd = random.Random(17); out = {}
    for s in range(34):
        a = s * 2.4; t = s / 34; u = Vector((math.cos(a), math.sin(a), 0)); L = rnd.uniform(.11, .15); b = u * .02 + Vector((0, 0, .08)); H = L * (1 - .62 * t); R = L * (.3 + .75 * t); out.setdefault((GREEN[1], GREEN[3], GREEN[0])[s % 3], []).append(strip([b, b + u * R * .35 + Vector((0, 0, H * .75)), b + u * R * .75 + Vector((0, 0, H)), b + u * R * 1.1 + Vector((0, 0, H * .78))], Vector((-u.y, u.x, 0)), lambda v: (.004, .012, .012, .001)[round(v * 3)], .66, 1.12, .25))
    merged(out)
def k_herb():   # 주방 창가 허브 세 화분
    rnd = random.Random(23)
    for i, (x, c) in enumerate(((-.1, 0xf1ebe0), (0, 0xcf9a78), (.1, 0xf1ebe0))):
        n0 = len(PARTS); roundpot(.04, .068, c); leaves([(Vector((rnd.uniform(-.026, .026), rnd.uniform(-.026, .026), .066 + rnd.random() * (.05, .085, .06)[i])), rnd.random() * 6.28, rnd.uniform(.1, 1.1)) for _ in range(34)], (.036, .05, .028)[i], (.014, .007, .012)[i], GREEN[:2] if i != 1 else (0x8fa37f, 0xa6b594), rnd, 3)
        for o, *_ in PARTS[n0:]: o.data.transform(Matrix.Translation((x, 0, 0)))

KIT2 = {   # models/kit2.bin: 화면이 뜬 뒤에 따로 받아요
 'lowbed': (1.6, 2.05, .42, m_lowbed), 'bunk': (1.05, 2.1, 1.6, m_bunk), 'crib': (.7, 1.3, .9, m_crib), 'vanity': (.8, .4, 1.4, m_vanity), 'mirror': (.6, .4, 1.65, m_mirror),
 'lounge': (.72, .78, .82, m_lounge), 'rattan': (.66, .62, .8, m_rattan), 'ottoman': (.5, .5, .42, m_ottoman), 'beanbag': (.85, .95, .75, m_beanbag), 'side': (.45, .45, .5, m_side), 'console': (1.1, .35, .8, m_console), 'bench': (1.1, .38, .45, m_bench), 'movetv': (.72, .42, 1.25, m_movetv),
 'recliner': (.8, 1.4, 1.15, m_recliner), 'piano': (1.5, .6, 1.2, m_piano), 'aircon': (.4, .35, 1.8, m_aircon), 'purifier': (.38, .38, .75, m_purifier), 'fan': (.36, .36, .95, m_fan), 'robovac': (.42, .5, .5, m_robovac), 'vacuum': (.28, .28, 1.15, m_vacuum),
 'chest': (.95, .65, .85, m_chest), 'topload': (.65, .7, 1.05, m_topload), 'styler': (.45, .6, 1.85, m_styler), 'dish': (.6, .6, .85, m_dish), 'range': (.8, .45, 1.2, m_range), 'water': (.26, .4, .5, m_water), 'barstool': (.42, .42, .92, m_barstool), 'trash': (.3, .3, .55, m_trash),
 'hanger': (1.2, .5, 1.8, m_hanger), 'cart': (.45, .35, .8, m_cart), 'laundry': (.45, .38, .55, m_laundry), 'ldesk': (1.6, 1.4, .73, m_ldesk), 'treadmill': (.8, 1.8, 1.35, m_tread), 'bike': (.55, 1.1, 1.2, m_bike),
 'cattower': (.6, .5, 1.5, m_cattower), 'wheel': (1.1, .4, 1.2, m_wheel), 'petbed': (.7, .55, .25, m_petbed), 'fence': (1.2, 1.2, .7, m_fence), 'litter': (.55, .45, .4, m_litter), 'bowls': (.42, .22, .16, m_bowls), 'bicycle': (.6, 1.7, 1.0, m_bicycle), 'rack': (1.5, .6, 1.0, m_rack), 'planter': (.9, .28, .5, m_planter),
 'olive': (.6, .6, 1.4, m_olive), 'monstera': (.7, .7, .9, m_monstera), 'areca': (.8, .8, 1.5, m_areca), 'sanse': (.36, .36, .85, m_sanse),
 'babyroom': (2.0, 1.5, .62, m_babyroom), 'change': (.8, .55, .95, m_change), 'highchair': (.52, .56, .92, m_highchair), 'bouncer': (.48, .8, .58, m_bouncer), 'kidshelf': (.8, .35, .85, m_kidshelf), 'toybox': (.9, .35, .8, m_toybox), 'kidtable': (.8, .95, .48, m_kidtable), 'slide': (.6, 1.4, .85, m_slide), 'rocker': (.34, .75, .68, m_rocker),
 'tent': (1.2, 1.2, 1.55, m_tent), 'playkit': (.7, .32, .95, m_playkit), 'jumper': (.8, .8, .82, m_jumper), 'babybath': (.8, .46, .25, m_babybath), 'potty': (.32, .36, .3, m_potty), 'playmat': (2.0, 1.4, .04, m_playmat) }
KIT2.update({n: (0, 0, 0, (lambda f: lambda *a: f())(f)) for n, f in dict(dWild=d_wild, dRose=d_rose, dMini=d_mini, dTulip=d_tulip, dBranch=d_branch, lFern=l_fern, kHerb=k_herb, sThrow=p_throw, lRadio=p_radio, lGlobe=p_globe, lWed=p_wed, kToast=p_toaster, dWine=p_wine, dFruit=p_fruit, dBread=p_bread, kSteril=p_steril, kMilk=p_bottles, wTab=p_tablet, lCactus=p_cactus, lCandles=p_candles, bRabbit=p_rabbit, hShoes=p_shoes, bBear=lambda: bear(0, 0, 0, 1)).items()})
KIT.update(KIT2)
# ---------- 국민템 (models/kit3.bin) ----------
# 어느 집에나 있는 물건의 크기와 '종류의 특징'만 살려 직접 디자인했어요. 상표·로고·고유 무늬는 넣지 않아요
def m_panelfridge(w, d, h):   # 색 패널 4도어 냉장고: 흰 유리 위 문, 연분홍 아래 문, 가는 은색 테, 사이의 검은 손잡이 홈과 세로 틈
    BD = .06; y0 = -d / 2; ft = .03; z1, z2 = h * .442, h * .468; g = .0048; DK = 0x26282b
    box(w, d - BD - .012, h - .04, 0, (BD + .012) / 2, .035, 'gloss', 0xb9bab9, r=.004, seg=1); bx(w - .008, .014, h - ft - .008, 0, y0 + BD + .005, ft + .002, 'matte', DK); box(w - .004, d - BD - .016, .006, 0, (BD + .012) / 2, h - .007, 'gloss', 0xc6c7c5, r=.002, seg=1)
    bx(w - .05, d - .16, .03, 0, .02, .012, 'matte', DK); [(box(.12, .05, .022, a * (w / 2 - .075), y0 + .04, .008, 'matte', DK, r=.004, seg=1), cyl(.021, .014, a * (w / 2 - .065), y0 + .042, .007, col=INK, seg=16)) for a in (-1, 1)]; box(.085, .04, .02, 0, y0 + .04, .01, 'matte', DK, r=.003, seg=1); [cyl(.02, .02, a * (w / 2 - .07), d / 2 - .1, .01, col=INK, seg=12) for a in (-1, 1)]
    def door(a, z, hh, role, col, shine):   # 은색 테 안에 유리 패널이 끼워진 문. 유리에는 빗겨 든 빛 자국이 아주 옅게 보여요
        ww = w / 2 - g; x = a * (g + ww / 2); box(ww, BD - .006, hh, x, y0 + BD / 2 + .003, z, 'metal', 0xb9bab9, r=.003, seg=2); box(ww - .009, .008, hh - .009, x, y0 + .004, z + .0045, role, col, r=.0022, seg=2)
        L, R, B, T = x - ww / 2 + .008, x + ww / 2 - .008, z + .008, z + hh - .008; P = [(L, B + hh * .2), (L, B + hh * .28), (L + ww * .42, T), (L + ww * .5, T)] if a < 0 else [(L, B), (L, B + hh * .27), (L + ww * .64, T), (R, T), (R, B)]
        newobj([(u, y0 - .0004, v) for u, v in P], [tuple(range(len(P)))[::-1]], role, shine)
    for a in (-1, 1): door(a, z2, h - z2, 'gloss', 0xfaf9f6, 0xf0f0ed); door(a, ft, z1 - ft, 'Tgloss', 0xffffff, 0xf6f6f6)
    bx(w - .006, BD - .026, z2 - z1, 0, y0 + BD / 2 + .013, z1, 'matte', 0x2f3134); [box(.05, .02, z2 - z1 - .012, a * (w / 2 - .06), y0 + .024, z1 + .004, 'gloss', 0x5a5d61, r=.006, seg=2) for a in (-1, 1)]   # 손 넣는 홈과 양끝 경첩
def m_rolltv(w, d, h):   # 둥근 받침 이동식 TV: 받침 뒤쪽 가장자리에서 올라오는 굵은 기둥, 은색 팔, 크림색 테두리의 27형 화면
    r = min(w, d) / 2; y = r - .045; H = .361; zc = h - H / 2; yf = -.055; top = h - .03
    lathe([(r - .012, 0), (r - .003, .002), (r - .003, .011), (r - .006, .0125)], 0, 0, .004, 'matte', 0x9d9390, 72); lathe([(r - .003, 0), (r, .003), (r, .013), (r - .003, .0165), (r - .01, .0178), (.004, .019)], 0, 0, .0165, 'Tgloss', seg=72); lathe([(r - .03, 0), (r - .03, .005)], 0, 0, 0, 'matte', 0x3a3c40, 40)   # 아래쪽 회갈색 띠와 받침
    lathe([(.043, 0), (.036, .003), (.029, .01), (.024, .022), (.0212, .042), (.0205, .07), (.0205, top - .13), (.0205, top - .1 - .034), (.0195, top - .038 - .034), (.0165, top - .012 - .034), (.009, top - .002 - .034), (.001, top - .034)], 0, y, .034, 'Tgloss', seg=36)   # 받침에서 매끈하게 이어지는 기둥
    a = zc + .012; bx(.009, .004, .3, 0, y - .0195, a - .19, 'matte', 0x77726c)   # 높이를 바꾸는 홈
    bar((0, y - .026, a), (0, yf + .032, zc), .0125, 'metal', 0xc9c9c7, 24); [cyl(.0145, .026, 0, yy, z, 'x', 'metal', 0xb4b4b2, 24, .002) for yy, z in ((y - .028, a), (yf + .03, zc))]; [cyl(.006, .029, 0, yy, z, 'x', 'metal', 0x6d6e70, 14, .001) for yy, z in ((y - .028, a), (yf + .03, zc))]; cyl(.045, .008, 0, yf + .02, zc, 'y', 'Tgloss', seg=36, e=.003)
    def face(W, T, HH, yy, role, col, cr, rr=.003):   # 앞에서 볼 때 모서리가 둥근 판
        o = slab(W, HH, T, 0, 0, 0, role, col, cr=cr, r=rr, cseg=8, rseg=3); o.data.transform(Matrix.Translation((0, yy, h - H / 2)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); return o
    face(w, .026, H, yf + .012, 'Tgloss', 0xffffff, .015, .006); face(w - .03, .008, H - .03, yf + .0185, 'fab', 0xd8cfc3, .03, .006)   # 틀과 천으로 감싼 뒷면
    face(w - .021, .002, H - .021, yf - .0135, 'gloss', 0x141517, .006, .0008); bx(w - .031, .0012, H - .031, 0, yf - .016, h - H + .0155, 'screen')
def m_washtower(w, d, h):   # 세탁·건조 타워: 폭을 거의 채우는 둥근 검은 유리문 둘, 가운데 검은 조작 띠, 왼쪽 세제 서랍
    F = .05; y0 = -d / 2 + .034; yb = y0 + F; W2 = w - .012; zs = h * .5; bd = d - F - .034 - .05   # 뒤쪽 5cm는 배관 덮개
    for z0, hh in ((.03, zs - .031), (zs, h - zs)): box(W2, bd, hh, 0, yb + bd / 2, z0, 'gloss', 0xf1f1ef, r=.005, seg=2)
    box(w * .8, .05, h * .4, 0, d / 2 - .026, h * .54, 'matte', 0x8b8d90, r=.02, seg=2); box(w * .7, .04, h * .34, 0, d / 2 - .031, h * .08, 'matte', 0x9b9da0, r=.02, seg=2)
    for a in (-1, 1):
        for z0, hh in ((.13, zs - .24), (zs + .08, h - zs - .16)):   # 옆판에 눌러 만든 긴 고리 모양 줄 셋
            for k in range(3):
                yc = yb + bd * (.2 + .3 * k); q = .075; P = [(math.cos(t) * q, z0 + hh - q + math.sin(t) * q) for t in [math.pi * i / 10 for i in range(11)]] + [(math.cos(t) * q, z0 + q + math.sin(t) * q) for t in [math.pi + math.pi * i / 10 for i in range(11)]]; tube([(a * (W2 / 2 - .0002), yc + u, zz) for u, zz in P + P[:1]], .0028, 'gloss', 0xe2e2e0, 6, smooth=1)
        box(.004, .09, .03, a * (W2 / 2), yb + bd * .78, zs - .1, 'matte', 0xb9babb, r=.0015, seg=1)
    [(cyl(.02, .016, a * (w / 2 - .05), b, .008, col=INK, seg=14), cyl(.009, .03, a * (w / 2 - .05), b, .022, 'z', 'metal', 0x9b9da0, 12, .001)) for a in (-1, 1) for b in (y0 + .07, d / 2 - .13)]
    P0, P1 = h * .515, h * .57; yf = y0 + F / 2
    for z0, hh, z in ((.03, P0 - .032, h * .29), (P1 + .002, h - P1 - .002, h * .79)):
        box(w, F, hh, 0, yf, z0, 'Tgloss', r=.005, seg=3); R = min(w * .432, .303)
        def L(prof, role, col, seg=56): o = lathe(prof, 0, 0, 0, role, col, seg); o.data.transform(Matrix.Translation((0, y0, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); return o
        L([(R + .001, -.002), (R + .001, .018), (R - .002, .0215)], 'metal', 0xe3e3e1); L([(R - .001, .016), (R - .003, .024), (R - .012, .0285), (R * .82, .0315), (R * .70, .0325)], 'gloss', 0x0d0e10)   # 얇은 은색 테와 검은 유리
        Q = R * .70; L([(Q, .0326), (Q - .006, .0329)], 'gloss', 0x33373c); L([(Q - .006, .0329), (Q * .8, .0331)], 'gloss', 0x23272b); L([(Q * .8, .0334), (Q * .5, .0337)], 'gloss', 0x32383d); L([(Q * .5, .0341), (Q * .27, .0344)], 'gloss', 0x262b2f); L([(Q * .27, .0348), (Q * .23, .0354), (.004, .0356)], 'gloss', 0x4b5258)   # 유리 너머로 보이는 스테인리스 통
        [ball(.0034, math.cos(t) * Q * f, y0 - .0338, z + math.sin(t) * Q * f, 'gloss', 0x6b747b, 1, (1, .2, 1)) for f, n in ((.88, 26), (.7, 20)) for t in [2 * math.pi * i / n for i in range(n)]]
        for k in range(3):   # 통 안쪽 날개
            t = math.pi / 2 + k * 2 * math.pi / 3; e = Vector((math.cos(t), 0, math.sin(t))); n_ = Vector((-e.z, 0, e.x)); c0 = Vector((0, y0 - .0352, z)); f = .1 if z < h / 2 else .045
            newobj([c0 + e * Q * .28 - n_ * Q * f * .6, c0 + e * Q * .28 + n_ * Q * f * .6, c0 + e * Q * .8 + n_ * Q * f * 1.5, c0 + e * Q * .8 - n_ * Q * f * 1.5], [(0, 1, 2, 3)], 'gloss', 0x4f575e)
        newobj([Vector((math.cos(t) * Q * r_, y0 - .0362, z + math.sin(t) * Q * r_)) for r_, ts in ((.93, range(10, 21)), (.78, range(20, 9, -1))) for t in [math.pi * i / 24 + .5 for i in ts]], [tuple(range(22))], 'gloss', 0x59626a)   # 유리에 비친 빛
    box(w, F + .003, P1 - P0, 0, yf - .0015, P0, 'gloss', 0x0b0c0e, r=.003, seg=2); z = (P0 + P1) / 2; yp = y0 - .0034
    ring(.036, .0009, 0, yp, z, 'y', 'glow', 0x8f979e, 48, 5); [cyl(.0016, .0008, math.cos(t) * .023, yp, z + math.sin(t) * .023, 'y', 'glow', 0xc9d1d7, 8, .0002) for t in [i * math.pi / 4 for i in range(8)]]
    for a in (-1, 1): [bx(.013 if (k + j) % 3 else .02, .0008, .0032, a * (.075 + .036 * k), yp, z + (.017 if j else -.019), 'glow', 0x9aa2a9) for k in range(5) for j in (0, 1)]
    zd = P0 - .11; bx(.196, .002, .092, -w / 2 + .117, y0 + .0002, zd - .001, 'matte', 0xc3c3c0); box(.192, .006, .088, -w / 2 + .117, y0 - .0002, zd + .001, 'Tgloss', r=.002, seg=2); box(.15, .004, .032, -w / 2 + .117, y0 - .0022, zd + .026, 'gloss', 0xbfc1c2, r=.0015, seg=1); bx(.144, .002, .012, -w / 2 + .117, y0 - .0035, zd + .044, 'matte', 0x74777a)   # 세제 서랍
    bx(.166, .002, .112, -w / 2 + .147, y0 + .0002, .052, 'matte', 0xc3c3c0); box(.162, .005, .108, -w / 2 + .147, y0 - .0002, .054, 'Tgloss', r=.002, seg=2); bx(.026, .001, .005, -w / 2 + .147, y0 - .003, .15, 'matte', 0x8d8f91)   # 필터 덮개
def m_tallshelf(w, d, h):   # 높고 얕은 하얀 책장: 얇은 판, 양옆 선반 구멍, 아래 걸레받이, 가운데 고정 선반
    t = .018; rnd = random.Random(12); yb = d / 2 - .008; [box(t, d, h, a * (w / 2 - t / 2), 0, 0, 'Tgloss', r=.0012, seg=1) for a in (-1, 1)]; iw0 = w - 2 * t; box(iw0, d - .004, t, 0, 0, h - t, 'Tgloss', r=.0012, seg=1); bx(iw0, .016, .058, 0, -d / 2 + .02, 0, 'Tgloss'); bx(iw0, .004, h - .06, 0, yb, .05, 'Tgloss')
    bx(.002, .0015, h - .09, 0, yb - .0025, .07, 'matte', 0xd9d6cf)   # 뒤판 접힌 줄
    zs = [.058, .386, .716, 1.0, 1.32, 1.64]; zs = [z * h / 2.02 for z in zs] + [h - t]
    for a in (-1, 1): [bx(.0012, .005, .005, a * (w / 2 - t - .0004), y, .11 + .032 * k, 'matte', 0xb9b5ac) for y in (-d / 2 + .04, d / 2 - .05) for k in range(int((h - .2) / .032)) if k % 2 == 0]
    iw = iw0 / 2 - .004
    for k in range(6):
        z = zs[k]; box(iw0 - .002, d - .016, t, 0, .002, z, 'Tgloss', r=.0012, seg=1); z += t; mh = zs[k + 1] - z - .03
        if k == 0: [box(iw * .93, d - .05, mh * .88, a * iw / 2, -.008, z, 'fab', c, r=.014, seg=2) for a, c in ((-1, 0xd4c3a4), (1, 0xe4dac8))]; [box(.075, .004, .022, a * iw / 2, -d / 2 + .0155, z + mh * .62, 'Dwood', OAK, r=.002, seg=1) for a in (-1, 1)]
        elif k == 1: books(-iw, iw * .98, -.012, z, mh, rnd)
        elif k == 2: books(-iw, iw * .22, -.012, z, mh, rnd); lathe([(.034, 0), (.05, .02), (.062, .06), (.058, .1), (.034, .135), (.022, .155), (.021, .175), (.028, .185), (.024, .185), (.018, .17)], iw * .64, -.01, z, 'gloss', 0xf1e8d8, 28)
        elif k == 3: [box(.225 - .012 * q, .17 - .006 * q, .026, -iw * .6 + .004 * (q % 2), -.012, z + .027 * q, 'matte', BOOK[(q * 3 + 2) % 10], r=.002, seg=1) for q in range(4)]; books(-iw * .12, iw * .98, -.012, z, mh, rnd)
        elif k == 4: leafplant(-iw * .6, -.01, z, .17, 18, .055, .045, 0xf3ead9, 3); box(.17, .014, .22, iw * .08, .05, z, 'Dwood', OAK, r=.002, seg=1, rot=('X', -.06)); box(.14, .002, .19, iw * .08, .0385, z + .015, 'paper', 0xf6f0e3, r=0, rot=('X', -.06)); bear(iw * .7, -.02, z, .8)
        else: books(-iw * .3, iw * .98, -.012, z, mh * .95, rnd); lathe([(.045, 0), (.06, .012), (.064, .05), (.058, .1), (.05, .112), (.046, .112), (.052, .09)], -iw * .68, -.01, z, 'gloss', SAGE, 28)
def outward(o, ang):   # 면 방향을 바깥으로 맞추고 각진 모서리를 나눠요
    act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    if ang: m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = math.radians(ang); apply(o)
    return o
def rrect(W, D, i, cr, n):   # 모서리가 둥근 네모 한 바퀴
    a, b, c = W / 2 - i, D / 2 - i, max(.012, cr - i * .5)
    return [(sx * (a - c) + c * math.cos(t), sy * (b - c) + c * math.sin(t)) for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))) for t in [math.pi / 2 * (q + k / n) for k in range(n + 1)]]
def rtub(W, D, cr, prof, role, col, x=0, y=0, n=8):   # 벽이 있는 둥근 네모 바구니. prof = [(안으로 들어간 만큼, 높이)...]
    m = 4 * (n + 1); vs = [(x + u, y + v, z) for i, z in prof for u, v in rrect(W, D, i, cr, n)]; fs = [(j * m + k, j * m + (k + 1) % m, (j + 1) * m + (k + 1) % m, (j + 1) * m + k) for j in range(len(prof) - 1) for k in range(m)]
    return outward(newobj(vs, fs + [tuple(reversed(range(m))), tuple(range((len(prof) - 1) * m, len(prof) * m))], role, col), 60)
def cloth(pts, y, t, role, col):   # 앞에서 본 모양(x, z)대로 자른 천 한 장
    n = len(pts); return outward(newobj([(x, y - t / 2, z) for x, z in pts] + [(x, y + t / 2, z) for x, z in pts], [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], role, col), 40)
def m_foldchange(w, d, h):   # 접이식 기저귀 갈이대: X자 다리, 바깥으로 벌어진 천 침대, 앞에 거는 수납 주머니, 장난감이 달린 아치
    top = 1.0; zb = .835; FR, CR, SL, SEAM = 0xf5f1e8, 0xffffff, 0xd9c8ad, 0xd8c5a6; xe = w / 2 - .055; yl = d / 2 - .02
    zc = .012 + (zb - .012) * yl / (yl + .215)
    for a in (-1, 1):   # 양 끝의 X자 다리와 둥근 이음쇠
        for b, o in ((-1, -.011), (1, .011)):
            X = a * (xe + o); A, B = Vector((X, b * yl, .012)), Vector((X, -b * .215, zb)); u = B - A; bar(A + u * .1, B, .0115, 'gloss', FR, 16); bar(A, A + u * .19, .0165, 'gloss', SL, 18, .0185); bar(A + u * .19, A + u * .2, .0185, 'gloss', SL, 18, .0125); cyl(.0185, .012, A.x, A.y, .006, role='gloss', col=0xe9e2d5, seg=18, e=.003); bar(A + u * .42, A + u * .52, .0145, 'gloss', FR, 16)
        cyl(.043, .05, a * xe, 0, zc, 'x', 'gloss', FR, 32, .008); cyl(.027, .008, a * (xe + .0265), 0, zc, 'x', 'gloss', 0xe2c39c, 28, .003); bar((a * xe, -.222, zb), (a * xe, .222, zb), .0115, 'gloss', FR, 16)
    bar((-xe, 0, zc), (xe, 0, zc), .0095, 'gloss', FR, 14); [bar((-xe, b * .222, zb), (xe, b * .222, zb), .0115, 'gloss', FR, 16) for b in (-1, 1)]
    zs = .235; ys = .165; box(2 * xe - .03, 2 * ys, .007, 0, 0, zs, 'Tmatte', CR, r=.003, seg=1); [cyl(.0125, 2 * xe - .02, 0, b * ys, zs + .003, 'x', 'Tmatte', CR, 14, .003) for b in (-1, 1)]   # 아래 천 선반
    rtub(w, d, .1, [(.062, zb + .004), (.058, zb + .006), (.028, zb + .085), (.006, top - .022), (.0005, top - .01), (.003, top - .002), (.012, top), (.02, top - .006), (.026, top - .022), (.05, zb + .075), (.066, zb + .03)], 'Tmatte', CR)   # 네 면이 막힌 천 침대
    for i, z, r in ((.03, zb + .078, .0028), (.0605, zb + .006, .0035)): q = rrect(w, d, i, .1, 5); tube([(x, y, z) for x, y in q + q[:1]], r, 'matte', SEAM, 6, smooth=1)
    soft(w - .15, d - .15, .035, 0, 0, zb + .028, 'matte', 0xfcf8f0, .006, .016, (12, 10, 2)); box(.032, d - .2, .004, .02, 0, zb + .066, 'matte', SEAM, r=.0015, seg=1); box(.042, .05, .01, .02, 0, zb + .067, 'gloss', 0xf2ebdf, r=.004, seg=2)
    yb = -.235; x0, x1, zt, zl = -.31, .3, .815, .335; cloth([(x0, zl), (x1, zl), (x1, zt - .02), (x1 - .02, zt), (x0 + .02, zt), (x0, zt - .02)], yb, .005, 'Tmatte', CR); [box(.022, .014, .05, x, yb + .004, zt - .012, 'gloss', FR, r=.003, seg=1) for x in (-.19, .17)]   # 앞쪽 수납 주머니
    def pocket(xa, xb, za, zh, dep, scoop=0, inside=None):
        yf = yb - dep; n = 14; T = [(xa + (xb - xa) * k / n, zh - (scoop * math.sin(math.pi * k / n) ** .8 if 0 < k < n else 0)) for k in range(n + 1)]
        cloth([(xb, za), (xa, za)] + T, yf, .004, 'Tmatte', CR); box(xb - xa, dep, .004, (xa + xb) / 2, yb - dep / 2, za, 'Tmatte', CR, r=.001, seg=1); [box(.004, dep, zh - za, x, yb - dep / 2, za, 'Tmatte', CR, r=.001, seg=1) for x in (xa + .002, xb - .002)]
        tube([(x, yf - .001, z) for x, z in T], .0028, 'matte', SEAM, 6, smooth=1); [tube([(x, yf - .001, zh), (x, yf - .001, za), (x, yb, za)], .0024, 'matte', SEAM, 6, smooth=1) for x in (xa + .001, xb - .001)]; tube([(xa, yf - .001, za), (xb, yf - .001, za)], .0024, 'matte', SEAM, 6)
        if inside: soft(xb - xa - .02, dep - .02, inside[0], (xa + xb) / 2, yb - dep / 2, za + .006, 'fab', inside[1], .006, .014, (5, 4, 3))
    for k, q in enumerate(((.115, 0xfbf8f1), (.095, 0xdfe5d6), (.12, 0xf4e4d6))): pocket(-.31 + k * .203, -.11 + k * .203, .615, .745, .08, 0, q)
    pocket(-.305, -.1, .345, .6, .064, .085, (.12, 0xfbf8f1)); pocket(.075, .295, .338, .6, .072, .1, (.11, 0xe7dccb)); cloth([(-.098, .345), (.073, .34), (.073, .6), (-.098, .605)], yb - .045, .004, 'matte', 0xe9dfcf); [bx(.003, .001, .235, x, yb - .0478, .355, 'gloss', c) for x, c in ((-.018, 0xffffff), (-.012, 0xcdbb9e), (-.006, 0xffffff))]; box(.006, .004, .018, -.012, yb - .05, .555, 'gloss', 0xffffff, r=.001, seg=1)   # 가운데는 지퍼 달린 망
    [bar((x, yb, zl + .01), (x, -ys - .008, zs + .008), .006, 'Tmatte', CR, 8) for x in (-.12, .13)]
    rtub(.13, .27, .035, [(.016, .672), (.012, .674), (.002, .79), (0, .8), (.004, .802), (.007, .796), (.02, .684)], 'gloss', 0xfdfbf6, xe - .085, .085, 5); tube([(xe + .012, -.17, zb), (xe + .014, -.172, zb - .075), (xe + .014, -.162, zb - .09), (xe + .014, -.15, zb - .078)], .0035, 'gloss', FR, 8, smooth=4)   # 흰 바구니와 고리
    xa = -.09; Y = d / 2 - .012; A = [(xa, -Y * math.copysign(abs(math.cos(t)) ** .75, math.cos(t)), top - .03 + (h - .013 - top + .03) * math.sin(t)) for t in [math.pi * k / 24 for k in range(25)]]; tube(A, .0125, 'Tmatte', CR, 14, smooth=1); [box(.042, .024, .04, xa, b * Y, top - .03, 'Tmatte', CR, r=.008, seg=2) for b in (-1, 1)]
    WD = 0xcf9f6c
    for k, yy in enumerate((-.12, 0, .12)):   # 나무 장난감 셋: 꽃, 고리, 사람 모양
        _, y, zz = min(A, key=lambda q: abs(q[1] - yy)); box(.014, .003, .055, xa, y, zz - .062, 'fab', 0xf6efe2, r=.001, seg=1); z = zz - .085
        if k == 1: ring(.02, .0055, xa, y, z, 'x', 'Dwood', WD, 24, 8)
        elif k == 0: ring(.012, .0045, xa, y, z, 'x', 'Dwood', WD, 24, 8); [cyl(.0085, .009, xa, y + math.cos(q) * .02, z + math.sin(q) * .02, 'x', 'Dwood', WD, 14, .002) for q in [math.pi * j / 3 for j in range(6)]]
        else: [bar((xa, y, z + .014), (xa, y + b * .013, z - .016), .006, 'Dwood', WD, 10) for b in (-1, 1)]; ball(.0125, xa, y, z + .012, 'Dwood', WD, 2, (.6, 1, 1))
def m_bumperbed(w, d, h):   # 범퍼침대: 도톰한 가드로 두른 낮은 침대. 앞쪽 가드 한 칸은 낮아요
    t = .1; c2 = 0xf6f1e6; soft(w - 2 * t + .02, d - 2 * t + .02, .1, 0, 0, 0, 'fab', c2, .002, .02, (6, 8, 2))
    def guard(L, x, y, hh, turn, role='Tfab', c=0xffffff): o = soft(L - .004, t, hh, 0, 0, 0, role, c, .002, .035, (max(4, int(L / .11)), 3, 5)); o.data.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z'))
    for a in (-1, 1):
        for k in range(2): guard(d / 2, a * (w / 2 - t / 2), (k - .5) * d / 2, h, math.pi / 2)
    guard(w - 2 * t, 0, d / 2 - t / 2, h, 0); guard((w - 2 * t) / 2, -(w - 2 * t) / 4, -d / 2 + t / 2, h, 0); guard((w - 2 * t) / 2, (w - 2 * t) / 4, -d / 2 + t / 2, h * .42, 0, 'fab', 0xe9ddc9)
    q = .102; soft(w - 2 * t - .04, d * .44, .035, 0, -d * .14, q, 'fab', 0xd7deca, .012, .016, (10, 9, 2)); pillow(.36, .24, -.16, d / 2 - .3, q + .05, 'fab', 0xfffdf8, rx=.12, fat=.7); pillow(.36, .24, .26, d / 2 - .3, q + .05, 'fab', 0xf0d9cb, rx=.12, fat=.7); bear(.42, .22, q, 1.1); [ball(.045, x, y, q + .075, 'gloss', c, 2) for x, y, c in ((-.34, -.62, YEL), (-.2, -.7, SKY))]
def m_edutable(w, d, h):   # 놀이 테이블: 건반·불빛 버튼·돌림판·구슬길이 있는 둥근 상판
    z = h - .11; C = (0xe9785a, 0xf0bf4c, 0x7fb277, 0x6d9fce); W = 0xfdfaf3
    for (a, b), c in zip(((-1, -1), (1, -1), (1, 1), (-1, 1)), C):   # 끼워 맞추는 다리: 목, 마디, 고무발
        p, q = Vector((a * (w / 2 - .03), b * (d / 2 - .03), .012)), Vector((a * (w / 2 - .075), b * (d / 2 - .07), z + .01)); bar(p, q, .0195, 'gloss', c, 22, .025); u = q - p; bar(p + u * .8, p + u * .97, .0285, 'gloss', W, 22, .031); bar(p + u * .775, p + u * .8, .0262, 'gloss', c, 22, .0275); lathe([(.023, 0), (.0275, .004), (.0265, .018), (.021, .027)], p.x, p.y, 0, 'matte', 0x72767b, 22)
    slab(w - .01, d - .01, .05, 0, 0, z, 'Tgloss', cr=.11, r=.021, cseg=12, rseg=5); slab(w - .052, d - .052, .007, 0, 0, z + .0475, 'gloss', W, cr=.092, r=.003, cseg=12, rseg=2); q = z + .054; kw = (w - .2) / 8; yk = -d / 2 + .092
    slab(w - .16, .108, .013, 0, yk, q, 'gloss', C[3], cr=.024, r=.004, cseg=6, rseg=2); [box(kw * .92, .072, .013, (k - 3.5) * kw, yk - .008, q + .011, 'gloss', 0xffffff, r=.0035, seg=3) for k in range(8)]; [box(kw * .46, .04, .0115, (k - 3) * kw, yk + .009, q + .0225, 'gloss', 0x35383d, r=.003, seg=2) for k in (0, 1, 3, 4, 5)]
    [cyl(.0042, .004, (k - 3.5) * kw, yk + .042, q + .0145, 'z', 'glow', (0xffb39c, 0xffe08a, 0xb9e0a8, 0xaad0f2)[k % 4], 12, .001) for k in range(8)]   # 건반 위 불빛
    x = -w * .27; y = .05; lathe([(.066, 0), (.066, .008), (.062, .012), (.05, .013)], x, y, q, 'gloss', C[1], 44); lathe([(.05, 0), (.05, .012), (.046, .017), (.004, .019)], x, y, q + .01, 'gloss', C[0], 40); lathe([(.015, 0), (.0175, .008), (.017, .018), (.011, .023), (.002, .024)], x, y, q + .027, 'gloss', W, 26)
    [ball(.0125, x + math.cos(a) * .035, y + math.sin(a) * .035, q + .028, 'gloss', C[2 + i % 2], 2) for i, a in enumerate([k * math.pi / 3 for k in range(6)])]
    for k in range(4):   # 테두리가 있는 큼직한 버튼 네 개
        bx_, by_ = w * .02 + (k % 2) * .07, .018 + (k // 2) * .07; lathe([(.031, 0), (.031, .004), (.028, .0065), (.026, .0065)], bx_, by_, q, 'gloss', 0xe8e1d2, 28); lathe([(.0255, 0), (.0255, .009), (.0225, .0145), (.012, .0175), (.001, .018)], bx_, by_, q + .002, 'gloss', C[(k * 3 + 1) % 4], 28); star = [(bx_ + math.cos(t) * (.0105 if j % 2 == 0 else .005), by_ + math.sin(t) * (.0105 if j % 2 == 0 else .005), q + .0205) for j, t in enumerate([math.pi / 2 + j * math.pi / 5 for j in range(10)])]; newobj(star, [tuple(range(10))], 'gloss', W)
    [cyl(.013, .008, w * u, v, q + .003, role='gloss', col=C[3], seg=20, e=.003) for u, v in ((.24, -.01), (.36, .1))]; tube([(w * .24, -.01, q), (w * .245, -.005, q + .04), (w * .3, .045, q + .055), (w * .355, .095, q + .04), (w * .36, .1, q)], .0055, 'gloss', W, 12, smooth=8); [ball(.017, w * u, v, q + zz, 'gloss', c, 3, (1, 1, .92)) for u, v, zz, c in ((.264, .012, .0495, C[0]), (.3, .045, .054, C[1]), (.336, .078, .0495, C[2]))]
def egg(prof, x, y, z, role, col, seg=30, sx=1, sy=1, lean=0):   # 아래에서 위로 이어지는 매끈한 몸: 점 사이를 곡선으로 잇고 위로 갈수록 앞(-y)으로 기울여요
    P = [Vector((r, q, 0)) for r, q in prof]; Q = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]; Q += [.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3) for t in (0, .25, .5, .75)]
    Q.append(P[-1]); o = lathe([(max(v.x, .0008), v.y) for v in Q], 0, 0, 0, role, col, seg, sx=sx, sy=sy); H = P[-1].y
    for v in o.data.vertices: t = max(0, v.co.z / H); v.co = Vector((v.co.x + x, v.co.y + y - lean * t * t, v.co.z + z))
    o.data.shade_smooth(); return o
def hen(x, y, z, s):   # 아장아장 걷는 어미 닭 장난감: 머리와 몸이 한 덩어리로 이어진 매끈한 플라스틱 몸
    c = 0xf4c93f
    def B(r, px, py, pz, role, col, sub=3, sc=(1, 1, 1)): return ball(r * s, x + px * s, y + py * s, z + pz * s, role, col, sub, sc)
    egg([(q * s, h * s) for q, h in ((.03, .018), (.066, .03), (.086, .062), (.088, .095), (.076, .13), (.061, .158), (.056, .182), (.048, .206), (.028, .224), (.002, .23))], x, y + .012 * s, z, 'gloss', c, 44, 1, 1.12, .042 * s)
    B(.06, 0, -.034, .078, 'gloss', 0xfdf4dc, 3, (1.05, 1.02, .82)); lathe([(.05 * s, 0), (.066 * s, .006 * s), (.066 * s, .016 * s), (.05 * s, .02 * s)], x, y + .008 * s, z + .012 * s, 'gloss', 0xe9a13b, 36, sy=1.1)
    [B(r, 0, py, pz, 'gloss', 0xdb4b3c, 3, (.5, 1, 1.12)) for r, py, pz in ((.0165, -.062, .226), (.021, -.04, .236), (.0165, -.016, .229))]; [B(.0105, a * .008, -.1, .143, 'gloss', 0xdb4b3c, 2, (.75, .6, 1.5)) for a in (-1, 1)]
    B(.0175, 0, -.1, .172, 'gloss', 0xee8b2f, 3, (1, 1.15, .5)); B(.0145, 0, -.095, .163, 'gloss', 0xd9742a, 3, (.9, 1, .45))
    for a in (-1, 1):
        B(.0135, a * .029, -.077, .19, 'gloss', 0xffffff, 3, (.85, .55, 1.1)); B(.0098, a * .0295, -.0815, .19, 'gloss', INK, 3, (.85, .55, 1.1)); B(.0032, a * .027, -.0865, .1945, 'gloss', 0xffffff, 1); B(.0125, a * .043, -.066, .165, 'gloss', 0xf2a08c, 2, (.6, .5, .6))
        B(.05, a * .083, .018, .102, 'gloss', 0xeeb02f, 3, (.26, 1.12, .78)); [B(.017, a * .09, .05 + .008 * k, .115 - .022 * k, 'gloss', 0xe2a024, 2, (.35, 1.3, .55)) for k in range(3)]
        B(.029, a * .04, -.04, .012, 'gloss', 0xee8b2f, 3, (.95, 1.4, .42)); [B(.0105, a * .04 + k * .015, -.079, .0095, 'gloss', 0xee8b2f, 2, (.8, 1.3, .8)) for k in (-1, 0, 1)]
    [B(.028, a * .015, .1, .135 + .014 * (1 - abs(a)), 'gloss', 0xeeb02f, 3, (.42, .9, 1.35)) for a in (-1, 0, 1)]
def m_hentoy(w, d, h):
    hen(-.03, .02, 0, .88)
    for x, y in ((.1, -.07), (.085, .045)):   # 뒤따르는 병아리 둘
        egg([(.012, .004), (.023, .01), (.027, .024), (.023, .04), (.0195, .054), (.0165, .067), (.008, .076), (.0006, .0775)], x, y, 0, 'gloss', 0xf9dc6e, 26, 1, 1.08, .008); ball(.0058, x, y - .0275, .056, 'gloss', 0xee8b2f, 2, (1, 1.1, .55))
        for a in (-1, 1): ball(.0036, x + a * .0095, y - .0235, .062, 'gloss', INK, 2); ball(.011, x + a * .0245, y + .004, .028, 'gloss', 0xf3c94e, 2, (.3, 1.1, .75)); ball(.0085, x + a * .011, y - .013, .0045, 'gloss', 0xee8b2f, 2, (.9, 1.3, .5))
def petal(X, Y, Z, a, L, W, up, col, droop=.02, n=8, m=4):   # 가운데가 도톰하게 휜 꽃잎 한 장
    vs, fs = [], []; e, f = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    for sgn in (1, -1):
        for i in range(n + 1):
            t = i / n; ww = W * max(.02, math.sin(math.pi * min(1, .12 + t * .88)) ** .7)
            for j in range(m + 1): q = 2 * j / m - 1; vs.append(Vector((X, Y, Z)) + e * (.012 + L * t) + f * ww * q / 2 + Vector((0, 0, up * math.sin(math.pi * t * .8) - droop * t * t - .01 * q * q + sgn * .0014)))
    K = (n + 1) * (m + 1)
    for i in range(n):
        for j in range(m): c = i * (m + 1) + j; fs += [(c, c + m + 1, c + m + 2, c + 1), (K + c, K + c + 1, K + c + m + 2, K + c + m + 1)]
    E = [i * (m + 1) for i in range(n + 1)] + [n * (m + 1) + j for j in range(1, m + 1)] + [i * (m + 1) + m for i in range(n - 1, -1, -1)] + list(range(m - 1, 0, -1)); fs += [(E[q], E[(q + 1) % len(E)], K + E[(q + 1) % len(E)], K + E[q]) for q in range(len(E))]
    return outward(newobj(vs, fs, 'fab', col), 0)
def plush(x, y, z, kind):   # 천 인형: 큰 머리와 작은 몸 (캐릭터가 아닌 우리 디자인)
    c, c2, cl = ((0xe98aa6, 0xfbe6ea, 0xe98aa6), (0xf0bd4b, 0xfbeecb, 0x4fae9f), (0x7d92a8, 0xeef1f3, 0xe79ab0))[kind]; F = lambda r, a, b, q, col, sc=(1, 1, 1), sub=2: ball(r, x + a, y + b, z + q, 'fab', col, sub, sc)
    F(.034, 0, 0, 0, c, (1.1, .82, .95), 3); F(.017, 0, -.021, -.009, c2, (1.15, .6, .8)); ball(.0042, x, y - .0315, z - .003, 'gloss', 0x4a3a38, 1, (1.3, .7, .9)); [ball(.0042, x + a * .015, y - .0272, z + .006, 'gloss', INK, 1) for a in (-1, 1)]; [F(.0055, a * .023, -.0215, -.007, 0xf2a39a, (1, .5, .7), 1) for a in (-1, 1)]
    F(.023, 0, 0, -.05, cl, (.95, .8, 1.15)); F(.0145, 0, -.0115, -.052, c2, (.9, .6, 1.2)); [F(.0095, a * .022, -.004, -.043, c, (.8, .8, 1.6)) for a in (-1, 1)]; [F(.0115, a * .0125, -.005, -.077, c, (.9, 1.1, 1.1)) for a in (-1, 1)]
    if kind == 0: [(F(.0115, a * .017, 0, .043, c, (.72, .5, 2)), F(.0075, a * .017, -.004, .043, c2, (.65, .4, 1.9), 1)) for a in (-1, 1)]   # 토끼
    elif kind == 1: [(F(.0125, a * .027, 0, .026, c, (1, .6, 1)), F(.0075, a * .027, -.005, .026, c2, (1, .5, 1), 1)) for a in (-1, 1)]   # 곰
    else: [F(.0115, a * .022, 0, .03, c, (.8, .5, 1.35)) for a in (-1, 1)]; tube([(x + .012, y + .016, z - .06), (x + .035, y + .02, z - .062), (x + .042, y + .02, z - .04)], .005, 'fab', c, 8, smooth=4)   # 고양이
def mobile_top(X, Y, Z, R=.17):   # 모빌 윗부분: 흰 돔, 분홍·민트 꽃잎, 팔 셋, 민트 우산마다 인형과 꽃봉오리
    lathe([(.03, -.012), (.047, .004), (.0585, .03), (.0605, .046), (.055, .058), (.038, .066), (.004, .068)], X, Y, Z, 'gloss', 0xfdfcf9, 40); PK, MT = 0xe8809c, 0x55b9a8
    for i in range(6): petal(X, Y, Z - .006 - .004 * (i % 2), -math.pi / 2 + i * math.pi / 3, .083, .07, .012, MT if i % 2 else PK, .034)
    egg([(.003, -.03), (.014, -.026), (.021, -.014), (.023, .0), (.02, .008)], X, Y, Z - .008, 'gloss', 0xf0b040, 26)
    for i in range(3):
        a = -math.pi / 2 + (i - 1) * 1.85; e = Vector((math.cos(a), math.sin(a), 0)); f = Vector((-e.y, e.x, 0)); C = Vector((X, Y, Z)) + e * R; zc = Z - .05
        tube([Vector((X, Y, Z - .008)) + e * .018, Vector((X, Y, Z + .004)) + e * R * .55, Vector((C.x, C.y, Z - .008)) - e * .012, Vector((C.x, C.y, zc + .008))], .0052, 'gloss', 0xfdfcf9, 10, smooth=6)
        egg([(.0665, 0), (.066, .0035), (.05, .0095), (.026, .0135), (.002, .0145)], C.x, C.y, zc - .006, 'gloss', 0xaee6d2, 26); ball(.0075, C.x, C.y, zc + .01, 'gloss', 0xb63a63, 2, (1, 1, .6))
        for sg, L in ((1, .07), (-1, .045)):   # 인형이 늘 앞쪽에 오게
            v = C + f * sg * (-.054 if i == 2 else .054); zt = zc - .002; ze = zt - L; bar((v.x, v.y, zt), (v.x, v.y, ze), .0012, 'fab', 0xe5dccb, 5)
            if sg > 0: plush(v.x, v.y, ze - .032, i)
            else: q = (PK, 0xb63a63, MT)[i]; [petal(v.x - math.cos(t) * .012, v.y - math.sin(t) * .012, ze, t, .03, .03, -.004, q if n % 2 else (MT if i < 2 else 0xf6f3ec), .075, 5, 2) for n, t in enumerate([2 * math.pi * n / 5 for n in range(5)])]; ball(.011, v.x, v.y, ze - .012, 'fab', q, 2, (1, 1, 1.5))
def music_box(X, Y, Z):   # 둥근 뮤직박스: 민트 버튼판, 가운데 둥근 창, 양옆 스피커. 앞은 -y
    def L(prof, x, z, role, col, seg=30): o = lathe(prof, 0, 0, 0, role, col, seg); o.data.transform(Matrix.Translation((X + x, Y, Z + z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')); return o
    W = 0xfdfcf9; L([(.072, -.03), (.084, -.022), (.0875, -.004), (.084, .014), (.072, .025), (.05, .0295), (.004, .031)], 0, 0, 'gloss', W, 48); L([(.0635, .0255), (.0635, .0285), (.061, .0305), (.004, .032)], 0, -.004, 'gloss', 0x8edcc8, 44)
    L([(.0365, .031), (.0365, .0355), (.033, .0365), (.031, .0365)], 0, -.017, 'gloss', W, 36); L([(.031, .0368), (.004, .0374)], 0, -.017, 'glow', 0xe4f5ee, 32); [ball(r, X + a, Y - .0374, Z - .017 + b, 'glow', c, 2, (1, .12, 1)) for r, a, b, c in ((.012, 0, .001, 0xf5a9bb), (.008, -.013, -.012, 0x7fc4a4), (.008, .013, -.012, 0x7fc4a4), (.004, 0, .001, 0xf6d27a))]
    for t, c in zip((168, 141, 114, 90, 66, 39, 12), (0x2f9b8f, 0xf0b040, 0xb9bcc0, 0xf5a9bb, 0xe8809c, 0xb63a63, 0x55b9a8)): t = math.radians(t); L([(.0085, .029), (.0085, .0345), (.0065, .0365), (.001, .037)], math.cos(t) * .051, math.sin(t) * .048 - .006, 'gloss', c, 18)
    for a in (-1, 1):
        L([(.034, -.022), (.0415, -.014), (.043, .004), (.0385, .018), (.028, .022), (.004, .0225)], a * .086, -.045, 'gloss', W, 34); L([(.0275, .021), (.0275, .0242), (.0245, .0252), (.022, .0252)], a * .086, -.045, 'gloss', 0xd0547f, 30); L([(.0205, .0254), (.004, .0257)], a * .086, -.045, 'gloss', W, 28); [newobj([(X + a * .086 + math.cos(q) * r + math.cos(u) * .0018, Y - .026, Z - .045 + math.sin(q) * r + math.sin(u) * .0018) for u in [math.pi * k / 3 for k in range(6)]], [tuple(range(6))], 'matte', 0x55585c) for r, n in ((.001, 1), (.0085, 6), (.016, 11)) for q in [2 * math.pi * i / n for i in range(n)]]
def m_mobile(w, d, h):   # 둥근 받침의 스탠드에 끼운 모빌
    W = 0xffffff; yb = .035; lathe([(.128, 0), (.137, .003), (.14, .011), (.1385, .019), (.131, .024), (.004, .0255)], 0, yb, 0, 'Tgloss', W, 56)
    S = [Vector(q) for q in ((yb + .1, .02, .058), (yb + .099, .08, .055), (yb + .088, .15, .046), (yb + .062, .2, .036), (yb + .052, .25, .033), (yb + .052, .43, .033))]; Q = []; n = 20   # 옆에서 보면 S자로 휜 넓은 기둥: (y, z, 반폭)
    for i in range(len(S) - 1): p0, p1, p2, p3 = [S[max(0, min(len(S) - 1, i + q))] for q in (-1, 0, 1, 2)]; Q += [.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3) for t in (0, .25, .5, .75)]
    ys = S[-1].x; Q += [S[-1], Vector((ys, .447, .027)), Vector((ys, .456, .014))]; SG = lambda v: math.copysign(abs(v) ** .5, v)
    outward(newobj([(q.z * SG(math.cos(t)), q.x + .0125 * SG(math.sin(t)), q.y) for q in Q for t in [2 * math.pi * k / n for k in range(n)]], [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(Q) - 1) for k in range(n)] + [tuple(reversed(range(n))), tuple(range((len(Q) - 1) * n, len(Q) * n))], 'Tgloss', W), 50)
    for b in (-1, 1): slab(.044, .15, .0015, 0, 0, 0, 'gloss', 0x26282b, cr=.0215, r=.0005, cseg=8, rseg=1).data.transform(Matrix.Translation((0, ys + b * .0132, .35)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    [cyl(.0115, .031, 0, ys, .35 + q * .045, 'y', 'gloss', 0xfdfcf9, 24, .002) for q in (-1, 0, 1)]
    yc = ys - .034; music_box(0, yc - .03, .3); tube([(0, yc, .33), (0, yc, .5), (0, yc - .002, .68), (0, yc - .02, .765), (0, yc - .06, h - .04)], .0185, 'Tgloss', W, 16, smooth=8); mobile_top(0, yc - .062, h - .068)
def p_cribmobile():   # 아기 침대 난간에 끼운 모빌: 원점이 난간 윗면, 앞(-y)이 침대 안쪽
    box(.05, .06, .09, 0, 0, -.07, 'gloss', 0xfdfcf9, r=.012, seg=2); music_box(0, -.045, .045); tube([(0, -.01, .02), (0, -.01, .25), (0, -.03, .37), (0, -.1, .45), (0, -.2, .465)], .015, 'gloss', 0xfdfcf9, 14, smooth=7); mobile_top(0, -.21, .43, .13)
def p_tumbler():   # 손잡이와 빨대가 있는 큰 텀블러: 컵홀더에 들어가는 좁은 아래, 넓은 위, 이음매 없이 감아 붙인 손잡이
    c = 0xd79f90; S = 48; lathe([(.0335, 0), (.036, .0015), (.0368, .005), (.0372, .012), (.0392, .088), (.0402, .097), (.0425, .106), (.0462, .1145), (.0482, .122), (.0488, .13), (.0498, .222), (.0496, .2255), (.0485, .2275)], 0, 0, 0, 'matte', c, S); lathe([(.0325, 0), (.0335, .0008)], 0, 0, 0, 'metal', 0xb9bab9, 32)
    lathe([(.0484, 0), (.0489, .001), (.0489, .0045), (.0482, .0055)], 0, 0, .2272, 'metal', 0xd6d6d3, S)   # 스테인리스 테
    LID = 0xefddd5; lathe([(.0482, 0), (.0492, .001), (.0494, .0095), (.0482, .0125), (.0455, .0135), (.0445, .0122), (.004, .0122)], 0, 0, .2322, 'gloss', LID, S)   # 뚜껑
    o = slab(.052, .078, .0045, 0, 0, .2445, 'gloss', c, cr=.024, r=.0016, cseg=8, rseg=2); cyl(.0068, .007, 0, .0, .2505, role='gloss', col=LID, seg=24, e=.0018); box(.009, .02, .006, 0, .026, .2485, 'gloss', LID, r=.0025, seg=2)   # 돌리는 덮개
    lathe([(.0039, 0), (.0039, .062), (.0036, .0628), (.0029, .0628), (.0029, .05)], 0, 0, .2495, 'gloss', 0xf3efe8, 20)   # 빨대
    P = [(.047, .2155), (.066, .2175), (.082, .2155), (.0905, .207), (.0925, .193), (.0915, .165), (.0895, .146), (.084, .1355), (.072, .1315), (.0475, .1305)]; Q = []; V2 = [Vector((x, 0, z)) for x, z in P]
    for i in range(len(V2) - 1):
        p0, p1, p2, p3 = V2[max(i - 1, 0)], V2[i], V2[i + 1], V2[min(i + 2, len(V2) - 1)]; Q += [.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3) for t in (0, .25, .5, .75)]
    Q.append(V2[-1])
    def sweep(Q, hw, ht, role, col):   # 납작하고 모서리가 둥근 손잡이 단면
        n = 16; vs, fs = [], []
        for i, q in enumerate(Q):
            t = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized(); u = Vector((t.z, 0, -t.x))
            for k in range(n): a = 2 * math.pi * k / n; ca, sa = math.cos(a), math.sin(a); vs.append(q + Vector((0, 1, 0)) * hw * math.copysign(abs(ca) ** .55, ca) + u * ht * math.copysign(abs(sa) ** .55, sa))
        for i in range(len(Q) - 1): fs += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
        o = newobj(vs, fs + [tuple(reversed(range(n))), tuple(range((len(Q) - 1) * n, len(Q) * n))], role, col); act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
    sweep(Q, .0118, .0052, 'matte', c); sweep(Q[14:25], .0124, .0061, 'matte', 0xa9695b)   # 손잡이와 미끄럼 방지 덧댐
    for z in (.2085, .1235): lathe([(.0495, 0), (.0503, .001), (.0503, .013), (.0495, .014)], 0, 0, z, 'matte', c, S)   # 손잡이를 잡아 주는 띠
# ---------- 레퍼런스 집 (체크 이불 아이 침대·인형집·낮은 책장·원목 책장·둥근 러그·큰 담요) ----------
def bunny(x, y, z, s, lie=False):   # 팔다리가 길고 귀가 처진 천 토끼
    P0 = len(PARTS); c, c2 = 0xf1e6d6, 0xe7c3b4; F = lambda r, a, b, q, col=c, sc=(1, 1, 1), sub=3: ball(r, a, b, q, 'fab', col, sub, sc)
    F(.07, 0, 0, .1, c, (.95, .78, 1.2)); F(.062, 0, -.008, .225, c, (1.05, .95, .95)); F(.03, 0, -.052, .208, 0xfaf3e8, (1.15, .7, .8)); ball(.0075, 0, -.073, .216, 'matte', 0xc98c7a, 1, (1.3, .7, .8))
    for a in (-1, 1):
        tube([(a * .026, 0, .275), (a * .04, .004, .34), (a * .062, -.004, .375), (a * .078, -.012, .345)], .017, 'fab', c, 8, .02, 4, .6); ball(.0062, a * .025, -.06, .236, 'gloss', INK, 1); F(.012, a * .042, -.05, .212, c2, (1, .5, .7), 1)
        tube([(a * .045, -.01, .15), (a * .085, -.03, .11), (a * .1, -.05, .07)], .021, 'fab', c, 8, .024, 4); F(.025, a * .1, -.052, .066); tube([(a * .035, -.02, .045), (a * .055, -.09, .03), (a * .065, -.14, .034)], .027, 'fab', c, 8, .029, 4); F(.031, a * .066, -.15, .04, c, (1, .8, 1.15)); F(.014, a * .066, -.172, .042, c2, (1, .4, 1), 1)
    cloth_ = F(.066, 0, .0, .16, 0xb4c0a0, (1, .9, .26)); M = Matrix.Translation((x, y, z)) @ Matrix.Scale(s, 4)
    if lie: M = M @ Matrix.Translation((0, .0, .06)) @ Matrix.Rotation(-1.25, 4, 'X') @ Matrix.Translation((0, 0, -.1))
    for o, *_ in PARTS[P0:]: o.data.transform(M)
def flowerpillow(x, y, z, R, M, col=0xe6c9b2, mid=0xf7ead2):   # 꽃잎 다섯 장 쿠션
    P0 = len(PARTS)
    for k in range(6): a = 2 * math.pi * k / 6; ball(R * .42, math.cos(a) * R * .58, math.sin(a) * R * .58, 0, 'fab', col, 3, (1, 1, .5), .08, k)
    ball(R * .36, 0, 0, R * .1, 'fab', mid, 3, (1, 1, .62)); [o.data.transform(M) for o, *_ in PARTS[P0:]]
def m_kidbed(w, d, h):   # 아이 침대: 둥근 모서리 원목 틀, 초록 체크 이불, 베이지로 접은 윗단, 꽃 쿠션과 토끼 인형
    y1 = d / 2; T = Matrix.Translation; slab(w, .05, h - .02, 0, y1 - .025, .02, 'Twood', r=.014, cr=.02)
    o = prism(curve([(-w / 2, .1), (w / 2, .1), (w / 2, h - .1), (w / 2 - .06, h), (0, h + .0), (-w / 2 + .06, h), (-w / 2, h - .1)], 1), .012, 0, 0, 0, 'Twood'); PARTS.pop(); bpy.data.objects.remove(o)
    for X0 in (-1, 1): [box(.06, .04, .03, X0 * (w / 2 - .05), y, 0, 'Twood', r=.004) for y in (-d / 2 + .03, y1 - .03)]
    slab(w - .16, .03, h * .42, 0, y1 - .055, .36, 'fab', 0x9fae82, r=.012, cr=.03)   # 초록 천을 댄 머리판
    slab(w, .045, .34, 0, -d / 2 + .0225, .02, 'Twood', r=.014, cr=.02)
    for a in (-1, 1): box(.032, d - .08, .2, a * (w / 2 - .016), 0, .1, 'Twood', r=.01, seg=3)
    mw, md = w - .07, d - .1; mt = box(mw, md, .22, 0, 0, .17, 'fab', 0xfdfaf3, r=.05, seg=4); side = box(w - .005, d - .012, .29, 0, 0, 0, 'x', r=.01); PARTS.pop()
    X = lambda o: [setattr(v, 'co', Vector((max(-w / 2 - .012, min(w / 2 + .012, v.co.x)), max(-d / 2 + .05, v.co.y), max(.14, v.co.z)))) for v in o.data.vertices]
    L = md * .68; g = drape(w + .3, L, 34, 40, 0, -md / 2 + L / 2 + .0, .45, 'check', 0xffffff, [mt, side], 50, .03, .022, .9); X(g)
    for v in g.data.vertices: q = v.co; k = max(0, min(1, (q.z - .36) / .05)); e = noise.noise(Vector((q.x * 2.2, q.y * 2.4, 3))); q.z += k * (.016 * (1 - abs(noise.noise(Vector((q.x * 2.6 + e, q.y * 3.1 + e, 5)))) * 2.2))
    top = -md / 2 + L; f = drape(w + .26, .3, 32, 9, 0, top - .12, .52, 'checkb', 0xffffff, [g, side], 40, .02, .024, .9); X(f); f.data['dn2'] = 1; bpy.data.objects.remove(side)
    z = .39; py = y1 - .07
    cushion(w * .44, .42, -w * .22, py - .09, z + .19, 'fab', 0x9ba88a, rx=1.12, seed=1); cushion(w * .44, .42, w * .22, py - .1, z + .19, 'fab', 0xaeb99e, rx=1.1, seed=2); cushion(w * .5, .4, -w * .06, py - .24, z + .16, 'fab', 0xfbf3e4, rx=.9, rz=.08, stripe=0xefe3cd, seed=3)
    flowerpillow(0, 0, 0, .17, T((w * .24, py - .34, z + .14)) @ Matrix.Rotation(-.15, 4, 'Z') @ Matrix.Rotation(.85, 4, 'X')); bunny(.1, -d * .09, .435, 1.6, True)
def m_dollhouse(w, d, h):   # 인형집 수납: 흰 벽과 박공 지붕, 방 네 칸
    t = .016; e = h * .68; W2 = w / 2
    for a in (-1, 1): box(t, d, e, a * (W2 - t / 2), 0, 0, 'Tgloss', r=.003); L = math.hypot(W2 + .02, h - e); ang = math.atan2(h - e, W2 + .02); o = box(L, d + .03, .02, 0, 0, -.01, 'Dwood', 0xcfa476, r=.004); o.data.transform(Matrix.Translation((a * (W2 + .02) / 2, 0, e + (h - e) / 2)) @ Matrix.Rotation(a * ang, 4, 'Y'))
    for z in (0, e * .48, e - .016): box(w - 2 * t, d, t, 0, 0, z, 'Tgloss', r=.002)
    gx = prism([(-W2 + .01, e), (W2 - .01, e), (0, h - .02)], .01, 0, 0, 0, 'Tgloss', 0xffffff, .002); gx.data.transform(Matrix(((1, 0, 0, 0), (0, 0, 1, d / 2 - .02), (0, 1, 0, 0), (0, 0, 0, 1)))); bx(w - 2 * t, .008, e, 0, d / 2 - .01, 0, 'matte', 0xf0dccb); box(t, d - .02, e * .48, .0, 0, t, 'Tgloss', r=.002)
    wy = d / 2 - .016
    for x, z in ((-w * .24, e * .2), (w * .24, e * .2)): box(.06, .006, .08, x, wy, z, 'paper', 0xfdf6e8, r=.002); bx(.004, .008, .08, x, wy - .001, z, 'matte', 0xcfa476); bx(.06, .008, .004, x, wy - .001, z + .038, 'matte', 0xcfa476)
    ball(.045, 0, wy, e + (h - e) * .36, 'paper', 0xe3b7a8, 2, (1, .1, 1)); box(.12, .09, .05, -w * .25, 0, e * .48 + t, 'fab', 0xc8d2b4, r=.015); box(.1, .02, .1, -w * .25, .06, e * .48 + t, 'Dwood', 0xcfa476, r=.006); lathe([(.035, 0), (.035, .006), (.006, .01), (.006, .05), (.045, .055), (.045, .063)], w * .22, -.01, e * .48 + t, 'Dwood', 0xcfa476, 20); box(.1, .08, .06, w * .24, 0, t, 'fab', 0xe3b7a8, r=.018); bear(-w * .24, -.01, t, .5)
def m_lowshelf(w, d, h):   # 아이방 낮은 책장: 윗칸은 표지가 보이는 그림책, 아랫칸은 바구니
    t = .02; [box(t, d, h, a * (w / 2 - t / 2), 0, 0, 'Tgloss', r=.006) for a in (-1, 1)]; [box(w - 2 * t, d - .006, t, 0, 0, z, 'Tgloss', r=.003) for z in (.04, h * .5, h - t)]; box(t, d - .01, h - .06, 0, 0, .05, 'Tgloss', r=.003); bx(w - 2 * t, .006, h - .06, 0, d / 2 - .008, .05, 'matte', 0xf1e6d6)
    C = (0xe6c4a8, 0xbcc8a6, 0xecdcb2, 0xc3d0d4); iw = w / 2 - 1.5 * t
    for k, a in enumerate((-1, 1)):
        x = a * (w / 4 - t / 4); z = h * .5 + t
        for j in range(2): bw = iw * .44; X = x + (j - .5) * iw * .5; c = C[k * 2 + j]; bh = min(.2, h * .5 - .06); box(bw, .012, bh, X, -d * .12, z + .004, 'matte', c, r=.002, rot=('X', -.14)); bx(bw * .66, .002, bh * .16, X, -d * .12 - .019, z + bh * .72, 'paper', 0xfaf6ee); ball(bw * .24, X, -d * .12 - .008, z + bh * .36, 'paper', (0xfaf1de, 0xfaf1de, 0xc98a6b, 0xfaf1de)[k * 2 + j], 2, (1, .05, 1))
        rtub(iw * .86, d * .76, .03, [(-.012, 0), (-.004, .012), (0, h * .3), (.004, h * .3), (-.01, h * .3), (-.016, .02)], 'fab', (0xe3cfae, 0xd8d9c4)[k], x, -.01); [ball(.04, x + .045 * (q - 1), -.02 + .03 * (q % 2), .04 + h * .29, 'fab', (0xe3b7a8, 0xf1e6d6, 0xa9b88f)[q], 2) for q in range(3)]
def m_oakshelf(w, d, h, green=True):   # 원목 책장: 벽에 붙는 짙은 참나무 틀, 차분한 색 책과 화병, 늘어진 덩굴
    t = .025; rnd = random.Random(21); [box(t, d, h, a * (w / 2 - t / 2), 0, 0, 'Twood', r=.004) for a in (-1, 1)]; n = max(4, round(h / .36)); bx(w - .02, .01, h - .04, 0, d / 2 - .007, .03, 'Twood'); zs = [.07 + (h - .07 - t) * k / n for k in range(n + 1)]; box(w - 2 * t, .02, .07, 0, -d / 2 + .03, 0, 'Twood', r=.003)
    [box(w - 2 * t, d - .01, t, 0, .002, z, 'Twood', r=.004) for z in zs]; iw = w / 2 - t - .012; ph = zs[1] - zs[0] - t
    SOFT = (0xf3ede1, 0xe6dcc9, 0xd3c2a6, 0xf8f5ee, 0xb7a48a, 0x8c8577, 0x5c574f, 0xc9a98a, 0xa9ac96, 0xefe3cf); D = dict(globals())
    def row(x0, x1, z):
        x = x0
        while x < x1 - .02:
            b = rnd.uniform(.016, .036); hh = min(ph - .03, rnd.uniform(.2, .285)); dd = d * rnd.uniform(.62, .78)
            if x + b > x1: break
            box(b - .0015, dd, hh, x + b / 2, -d / 2 + .03 + dd / 2, z, 'matte', rnd.choice(SOFT), r=.002, seg=1); x += b
    def pile(x, z, m, W=.24): [box(W - .014 * q, d * .68, .028, x + .005 * (q % 2), -.01, z + .029 * q, 'matte', SOFT[(q * 3 + m) % 10], r=.002, seg=1) for q in range(m)]
    def vase(x, z, c, s=1): lathe([(.034 * s, 0), (.055 * s, .02 * s), (.066 * s, .065 * s), (.055 * s, .11 * s), (.028 * s, .14 * s), (.026 * s, .165 * s), (.034 * s, .178 * s), (.026 * s, .176 * s), (.022 * s, .15 * s)], x, -.01, z, 'gloss', c, 28)
    def trail(x, z, L, seed):
        r2 = random.Random(seed); pot(x, -d / 2 + .1, z, .065, .1, 0xf3ece0); sp = [(Vector((x + r2.uniform(-.06, .06), -d / 2 + .1 + r2.uniform(-.05, .05), z + .1 + r2.random() * .05)), r2.random() * 6.28, r2.uniform(.1, 1.1)) for _ in range(34)]
        for a, l in ((-1.57, L), (-1.2, L * .8), (-1.95, L * .7), (-.9, L * .45), (-2.3, L * .5)):
            X, Y = x + math.cos(a) * .1, -d / 2 - .025 + abs(a + 1.57) * .02; P = [Vector((x, -d / 2 + .08, z + .1)), Vector((X, Y + .03, z + .11)), Vector((X + .01, Y, z + .02)), Vector((X + .02 * math.cos(a * 3), Y, z + .1 - l))]; tube(P, .0022, 'leaf', 0x6f9a5c, 4, smooth=3); m = int(l / .022)
            for k in range(m): q = .9 + 2.09 * k / m; i = int(q); sp.append((P[i].lerp(P[i + 1], q - i), -1.57 - 1.57 + (1 if k % 2 else -1) * 1.0 + r2.uniform(-.3, .3), r2.uniform(-.6, .2)))
        leaves(sp, .062, .026, GREEN, r2, 3)
    for k in range(n):
        z = zs[k] + t; p = (n - 1 - k) % 5 if green else (3, 0, 2, 3, 0, 2)[k % 6]
        if k == 0: [rtub(iw * .92, d * .8, .03, [(-.01, 0), (-.002, .012), (0, ph * .72), (.005, ph * .72), (-.01, ph * .72), (-.016, .02)], 'fab', c, a * iw / 2, 0) or 0 for a, c in ((-1, 0xd8c3a0), (1, 0xe9dfcc))]; [o.data.transform(Matrix.Translation((0, 0, z))) for o, *_ in PARTS[-2:]]
        elif p == 0: row(-iw, iw * .1, z); pile(iw * .55, z, 3)
        elif p == 1: trail(-iw * .5, z + .0, .62, 3); row(iw * .1, iw, z)
        elif p == 2: row(-iw, -iw * .25, z) if False else None; vase(iw * .12, z, 0xf3ece0); row(iw * .4, iw, z)
        elif p == 3: row(-iw, iw * .3, z); pile(iw * .66, z, 2, .2); vase(iw * .66, z + .058, 0xcbb592, .62)
        else: pile(-iw * .58, z, 4); row(-iw * .1, iw * .62, z); leafplant(iw * .8, -.02, z, .17, 22, .055, .045, 0xf3ead9, 3)
    if green: trail(iw * .5, h, .5, 9)
    else: rtub(.36, d * .78, .05, [(-.012, 0), (-.002, .012), (0, .2), (.006, .2), (-.012, .2), (-.02, .03)], 'fab', 0xd8c3a0, -iw * .45, 0); [o.data.transform(Matrix.Translation((0, 0, h))) for o, *_ in PARTS[-1:]]; pile(iw * .45, h, 3, .26); vase(iw * .45, h + .087, 0xe9e0d0, .8)
def m_oakshelf2(w, d, h): m_oakshelf(w, d, h, False)
def m_roundrug(w, d, h):   # 물방울무늬 둥근 러그: 가장자리에 짧은 술
    sy = d / w; r = w / 2 - .02; lathe([(r, 0), (r + .004, .006), (r - .004, .016), (r * .5, .018), (.01, .018)], 0, 0, 0, 'Trug', 0xffffff, 72, sy=sy); rnd = random.Random(4); C = (0xdcae7c, 0xaebb8c, 0xe2b9a6, 0xe3c684)
    for k in range(90): a = 2 * math.pi * k / 90; tube([(math.cos(a) * r, math.sin(a) * r * sy, .009), (math.cos(a) * (r + .024), math.sin(a) * (r + .024) * sy, .005)], .006, 'fab', 0xf3e7d6, 5, .0045)
    q = 0
    for m, rr in ((1, 0), (6, .34), (11, .68)):
        for k in range(m): a = 2 * math.pi * k / m + rr * 2; lathe([(.058, 0), (.056, .0035), (.004, .0045)], math.cos(a) * rr * r, math.sin(a) * rr * r * sy, .0165, 'Dfab', C[q % 4], 20); q += 1
def m_juterug(w, d, h):   # 둥글게 엮은 황마 러그: 동심원으로 도톰한 줄
    r = w / 2 - .01; sy = d / w; P = [(r, 0), (r + .008, .006)]; n = 17
    for k in range(n): a, b = r * (1 - k / n), r * (1 - (k + 1) / n); P += [(a - .004, .012), ((a + b) / 2, .0175), (b + .004, .012)]
    lathe(P + [(.002, .013)], 0, 0, 0, 'Trug', 0xffffff, 52, sy=sy)
def p_bigthrow():   # 소파 앉는 자리에 비스듬히 걸쳐 바닥 쪽으로 흘러내리는 굵은 뜨개 담요. 원점은 앉는 면 높이의 앞 모서리, 앞이 -y
    A = box(2.2, 1.2, .5, 0, .6, -.5, 'x', r=.07, seg=5); PARTS.pop(); z0 = .6; A.data.transform(Matrix.Translation((0, 0, z0))); w, L, nx, ny = .74, 1.5, 30, 58
    o = grid(w, L, nx, ny, 0, 0, 0, 'knit', 0xe9dac3); PARTS.pop(); uv = o.data.uv_layers.new(name='uv')
    for l in o.data.loops: v = o.data.vertices[l.vertex_index].co; uv.data[l.index].uv = (v.x, v.y)
    for v in o.data.vertices: x, y = v.co.x, v.co.y; f = x / w; v.co = Vector((x * .58, y, .03 * math.sin(f * 21 + 1.3 * math.sin(y * 2.6)) + .012 * math.sin(f * 37 + y * 5)))   # 세로로 주름을 모아 둔 채 떨어뜨려요
    o.data.transform(Matrix.Translation((.05, .36, z0 + .06)) @ Matrix.Rotation(.42, 4, 'Z')); fl = box(6, 6, .02, 0, 0, -.02, 'x'); PARTS.pop(); vg = o.vertex_groups.new(name='p'); vg.add(list(range(ny * (nx + 1) - 5 * (nx + 1), (ny + 1) * (nx + 1))), 1, 'REPLACE'); sim(o, 60, (.5, 14, 5), .4, None, .0, 1, 'p', [A, fl], .01, 60); V = o.data.vertices; n = nx + 1
    for row, nxt in ((0, 1), (ny, ny - 1)):
        for i in range(0, n, 1): a = V[row * n + i].co; b = V[nxt * n + i].co; t = (a - b).normalized() * .07; e = a + t; e.z -= .012 if row == 0 else 0; e.z = max(.012, e.z); tube([tuple(a), tuple(e)], .0058, 'knit', 0xe9dac3, 5, .004)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .016; s.offset = 1; apply(o); o.data.shade_smooth(); reg(o, 'knit', 0xe9dac3); [bpy.data.objects.remove(q) for q in (A, fl)]; [q.data.transform(Matrix.Translation((0, 0, -z0))) for q, *_ in PARTS]
def p_stack():   # 흰 책 두 권과 작은 화분
    sbox(.25, .18, .028, 0, 0, 0, 'matte', 0xf4efe5, rot=('Z', .06)); sbox(.243, .172, .02, .004, -.003, .004, 'paper', 0xfaf7f0, rot=('Z', .06)); sbox(.225, .165, .026, .004, .002, .0285, 'matte', 0xe9dfce, rot=('Z', -.05)); lathe([(.03, 0), (.046, .012), (.052, .034), (.045, .056), (.034, .066), (.03, .062)], .01, .005, .055, 'gloss', 0xfaf6ee, 24); rnd = random.Random(2); leaves([(Vector((.01, .005, .112)), k * 2.4, rnd.uniform(.2, 1)) for k in range(9)], .042, .024, GREEN, rnd, 3)
def p_candletray():   # 짙은 올리브색 접시 위 흰 초
    lathe([(.075, 0), (.085, .004), (.092, .018), (.088, .018), (.078, .008), (.004, .007)], 0, 0, 0, 'gloss', 0x6e7050, 36); lathe([(.029, 0), (.03, .003), (.03, .066), (.026, .068), (.004, .062)], .008, .004, .008, 'matte', 0xfbf5e8, 24); ball(.0065, .008, .004, .083, 'glow', 0xffd9a0, 1, (.8, .8, 1.7))
def p_shower():   # 해바라기 샤워: 원점은 벽과 바닥이 만나는 곳, 벽은 +y
    M, c = 'metal', 0xdfe2e3; y = -.045; tube([(0, y, .95), (0, y, 2.08), (0, y - .03, 2.14), (0, y - .1, 2.16), (0, y - .36, 2.16)], .011, M, c, 12, smooth=5); lathe([(.125, 0), (.128, .003), (.125, .01), (.02, .016), (.016, .04)], 0, y - .36, 2.11, M, c, 40); lathe([(.118, 0), (.003, .0005)], 0, y - .36, 2.1085, 'matte', 0xbfc4c6, 32)
    box(.3, .05, .045, 0, y, .94, M, c, r=.014, seg=3); [cyl(.022, .035, a * .165, y, .9625, 'x', M, c, 20) for a in (-1, 1)]; [cyl(.03, .04, a * .075, -.02, .9625, 'y', M, c, 20) for a in (-1, 1)]; cyl(.016, .045, 0, -.022, 1.95, 'y', M, c, 16)
    tube([(.07, y - .05, 1.5), (.07, y - .03, 1.38), (.07, y - .02, 1.3)], .0125, M, c, 10, .01, 4); o = lathe([(.05, 0), (.053, .006), (.045, .018), (.012, .026)], 0, 0, 0, M, c, 28); o.data.transform(Matrix.Translation((.07, y - .085, 1.515)) @ Matrix.Rotation(1.15, 4, 'X')); tube([(.07, y - .02, 1.3), (.085, y - .03, .95), (.09, y - .04, .62), (.03, y - .03, .55), (.0, y - .01, .75), (0, y, .94)], .0065, M, 0xc9cdcf, 8, smooth=8); box(.03, .05, .03, .035, y - .005, 1.37, M, c, r=.008)
def p_bottles3(): [pump(x, 0, 0, .026, h, c) for x, h, c in ((-.075, .15, 0xf4f1ea), (0, .165, 0xe9dfcc), (.075, .15, 0xf4f1ea))]
def p_cutboard():   # 벽에 기대 세운 손잡이 도마
    sbox(.2, .016, .36, .1, -.006, 0, 'Dwood', 0xb89c7c, rot=('X', -.1))   # 뒤에 선 네모 도마
    o = prism(curve([(-.11, .0), (.11, .0), (.12, .03), (.12, .24), (.085, .3), (.035, .325), (.03, .4), (.0, .425), (-.03, .4), (-.035, .325), (-.085, .3), (-.12, .24), (-.12, .03)], 4), .02, 0, 0, 0, 'Dwood', 0x9a7858, .004); T = Matrix.Translation((0, -.02, .0)) @ Matrix.Rotation(math.pi / 2 - .14, 4, 'X'); o.data.transform(T); o = cyl(.011, .004, 0, .385, .0215, role='matte', col=0x4a3626, seg=14); o.data.transform(T)
def p_greens(): sprays(0, 0, 0, .5, .075, .2, 21, 5, True, 0xf7f3eb, (0xfffdf4, 0xf7f3dc, 0xe6e6b4), .8)   # 맑은 유리병에 꽂은 초록 가지와 잔꽃
def p_ambers(): bottle(-.055, .0, 0, .03, .165, 0x7d5a38, 0x2f2d2a, 0xefe2c8); bottle(.02, -.012, 0, .027, .2, 0xb09470, 0xd9b98a, 0xf3ead6); lathe([(.026, 0), (.027, .004), (.027, .06), (.024, .07)], .082, .005, 0, 'gloss', 0xb89a70, 18); cyl(.025, .018, .082, .005, .078, role='Dwood', col=0xb98a5a, seg=18)
def p_appledish(): slab(.3, .2, .018, 0, 0, 0, 'gloss', 0xf4eee2, cr=.03, r=.006, cseg=4, rseg=2); [apple(x * 1.08, y * 1.08, z, .043, c) for x, y, z, c in ((-.07, .035, .016, 0x94a83a), (.01, .045, .016, 0x879c33), (.08, .025, .016, 0xa2b446), (-.035, -.04, .016, 0x879c33), (.05, -.045, .016, 0x94a83a), (.005, .0, .08, 0xa2b446))]
def m_outdoor(w, d, h):   # 에어컨 실외기: 둥근 날개 망과 옆 바람 구멍
    c = 0xffffff; box(w, d, h - .05, 0, 0, .05, 'Tgloss', c, r=.014, seg=3); [box(.05, d * .9, .05, a * w * .36, 0, 0, 'matte', 0x55575a, r=.006) for a in (-1, 1)]; y = -d / 2 - .002; R = min(w, h) * .37; x0 = -w * .1; z0 = .05 + (h - .05) / 2
    cyl(R, .01, x0, y + .003, z0, 'y', 'matte', 0x3c3f42, 48); [ring(R * k / 6, .0032, x0, y - .008, z0, 'y', 'matte', 0xe4e1d8, 48, 4) for k in range(1, 7)]; [bar((x0, y - .008, z0), (x0 + math.cos(a) * R, y - .008, z0 + math.sin(a) * R), .003, 'matte', 0xe4e1d8, 4) for a in [math.pi * k / 6 for k in range(12)]]; cyl(R * .2, .012, x0, y - .01, z0, 'y', 'gloss', 0xdedbd2, 24)
    [bx(w * .15, .003, .006, w * .39, y, z0 - h * .3 + .028 * k, 'matte', 0x8a8c8c) for k in range(16)]; [bx(.003, d * .7, .006, a * (w / 2 + .0005), 0, z0 - h * .3 + .028 * k, 'matte', 0x9a9c9c) for k in range(16) for a in (-1,)]; tube([(w / 2, .05, .2), (w / 2 + .05, .05, .2), (w / 2 + .06, d / 2, .2)], .014, 'matte', 0xf0eee8, 8)
KIT3X = {'juterug': (1.5, 1.5, .018, m_juterug), 'outdoor': (.8, .34, .72, m_outdoor), 'kidbed': (1.0, 2.0, .78, m_kidbed), 'dollhouse': (.5, .3, .62, m_dollhouse), 'lowshelf': (.9, .32, .6, m_lowshelf), 'oakshelf': (.9, .3, 1.95, m_oakshelf), 'oakshelf2': (.9, .3, 1.95, m_oakshelf2), 'roundrug': (1.5, 1.5, .02, m_roundrug)}
KIT3 = {'panelfridge': (.91, .93, 1.85, m_panelfridge), 'rolltv': (.62, .4, 1.08, m_rolltv), 'washtower': (.7, .83, 1.89, m_washtower), 'tallshelf': (.8, .28, 2.02, m_tallshelf), 'foldchange': (.74, .65, 1.3, m_foldchange), 'bumperbed': (1.4, 1.96, .5, m_bumperbed), 'edutable': (.5, .42, .45, m_edutable), 'hentoy': (.26, .21, .22, m_hentoy), 'mobile': (.54, .46, .85, m_mobile)}
KIT3.update(KIT3X); KIT3.update({n: (0, 0, 0, (lambda f: lambda *a: f())(f)) for n, f in dict(sBig=p_bigthrow, bStack=p_stack, lCandle=p_candletray, tShower=p_shower, tSoap=p_bottles3, kCut=p_cutboard, kAmber=p_ambers, kGreens=p_greens, dGreen=p_appledish, bMobile=p_cribmobile, dTumbler=p_tumbler, bHen=lambda: hen(0, 0, 0, .9)).items()})
KIT.update(KIT3)
# ---------- 구석 그늘(AO)을 꼭짓점 색에 구워 내보내기 ----------
def finish(name, w, d, h):
    dg = bpy.context.evaluated_depsgraph_get(); allv, allt, base, rec = [], [], 0, []
    for o, role, col in PARTS:
        me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); lt = np.empty(n * 3, 'i'); me.loop_triangles.foreach_get('loops', lt); vi = np.empty(n * 3, 'i'); me.loop_triangles.foreach_get('vertices', vi)
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        uv = None
        if me.uv_layers.active and role in ('knit', 'check', 'checkb'): uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[lt]
        kk = np.empty(len(me.vertices)); me.attributes['k'].data.foreach_get('value', kk) if 'k' in me.attributes else kk.fill(1)
        rec.append((co[vi], nr[lt], role, col, 'vg' if me.get('vg') else uv, kk[vi])); allv.append(co); allt.append(vi.reshape(-1, 3) + base); base += len(co)
    V = np.concatenate(allv); T = np.concatenate(allt); 
    # 정해진 가로·깊이·높이에 딱 맞춰요(화면의 치수·충돌 판정과 같게). 책상은 위에 올린 소품을 뺀 상판 높이가 기준이에요
    if w: lo, hi = V.min(0), V.max(0); top = h if name == 'desk' else hi[2]; k = np.array([w / (hi[0] - lo[0]), d / (hi[1] - lo[1]), h / top]); mid = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0]); V = (V - mid) * k; V[:, 2] = np.maximum(V[:, 2], 0); rec = [((P - mid) * k, N, *q) for P, N, *q in rec]; [np.maximum(q[0][:, 2], 0, out=q[0][:, 2]) for q in rec]   # 바닥 밑으로 나온 부분은 바닥에 맞춰요
    from mathutils.bvhtree import BVHTree
    lo, hi = V.min(0), V.max(0); f = np.array([[-9, -9, -.001], [9, -9, -.001], [9, 9, -.001], [-9, 9, -.001]]); T = np.concatenate([T, [[len(V), len(V) + 1, len(V) + 2], [len(V), len(V) + 2, len(V) + 3]]]); V2 = np.concatenate([V, f]); bvh = BVHTree.FromPolygons(V2.tolist(), T.tolist())
    size = max(hi - lo); D = min(.45, size * .6); rs = random.Random(5); dirs = []
    for i in range(28): z = (i + .5) / 28; a = i * 2.39996; r = math.sqrt(1 - z * z); dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    out = {}; cache = {}
    for P, N, role, col, uv0, kv in rec:
        key = np.round(np.concatenate([P * 2e4, N * 60], 1)).astype('i8'); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p, n = P[first], N[first]; ao = np.empty(len(p))
        for i in range(len(p)):
            nn = Vector(n[i]); nn = nn.normalized() if nn.length > 1e-6 else Vector((0, 0, 1)); q = Vector(p[i]) + nn * .0035; t = nn.orthogonal().normalized(); b = nn.cross(t); s = 0; ws = 0
            for dr in dirs:
                v = t * dr.x + b * dr.y + nn * dr.z; hit = bvh.ray_cast(q, v, D); wt = dr.z + .25; ws += wt; s += wt * (1 if hit[0] is None else min(1, hit[3] / D) ** .7)
            ao[i] = s / ws
        a = np.clip(ao * 1.06, 0, 1); a = .58 + .42 * a if name in ('crib', 'table', 'round', 'coffee', 'side', 'cround') else .25 + .75 * a   # 가는 살이 촘촘한 침대는 그늘이 겹쳐 까맣게 돼서 옅게 해요
        a = a if role not in ('glow', 'screen', 'paper') else np.ones(len(p)); a = .5 + .5 * a if role == 'leaf' and min(col) > .5 else a; C = np.outer(a, col)   # 꽃잎은 빛이 비쳐서 안쪽도 밝아요
        # 질감 좌표: 가장 넓게 향한 면으로 투영 (1 = 1m). 나뭇결은 긴 쪽을 따라가요
        ext = P.max(0) - P.min(0); UV = np.empty((len(P), 2)); fn = np.cross(P[1::3] - P[::3], P[2::3] - P[::3]); ax = np.repeat(np.abs(fn).argmax(1), 3)
        for k in range(3):
            e = [i for i in range(3) if i != k]; e = e if ext[e[0]] >= ext[e[1]] else e[::-1]; m = ax == k; UV[m, 0] = P[m][:, e[0]]; UV[m, 1] = P[m][:, e[1]]
        off = np.array([rs.random(), rs.random()]) if 'wood' in role or role == 'Tfront' else np.zeros(2); UV += off; UV = UV if uv0 is None else UV[:, ::-1] if isinstance(uv0, str) else uv0   # vg: 나뭇결을 위아래로
        g = out.setdefault(role, [[], [], [], []]); g[0].append(P); g[1].append(N); g[2].append(UV); g[3].append(C[inv.ravel()] * kv[:, None])
    if 'screen' in out: P = np.concatenate(out['screen'][0]); k = P.min(0); e = P.max(0) - k; out['screen'][2] = [np.stack([(P[:, 0] - k[0]) / e[0], (P[:, 2] - k[2]) / e[2]], 1)]
    res = {'dims': np.array([w, d, h])}; tris = 0
    for role, g in out.items():
        P, N, U, C = [np.concatenate(x) for x in g]; k = np.round(np.concatenate([P * 2e4, N * 100, U * 2e3, C * 255], 1)).astype('i8'); u, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        for nme, arr in (('P', P), ('N', N), ('U', U), ('C', C)): res[role + '.' + nme] = arr[first].astype('f4')
        res[role + '.I'] = inv.ravel().astype('i4'); tris += len(inv) // 3
    np.savez_compressed(f'{OUT}/{name}.npz', **res); s = hi - lo
    print(f'KIT {name} tris={tris} size={np.round(s, 3)} lo={np.round(lo, 3)} hi={np.round(hi, 3)} want={(w, d, h)} roles={list(out)}', flush=True)
BASE_OUT = OUT   # KIT2·KIT3에 든 모델은 <npz 폴더>2, <npz 폴더>3 에 따로 저장해요
if ONLY == ['__list']: print('NAMES', *KIT)   # 모든 이름 보기 (나눠서 만들 때)
for name, (w, d, h, fn) in KIT.items():
    if ONLY and name not in ONLY: continue
    OUT = BASE_OUT + ('2' if name in KIT2 else '3' if name in KIT3 else ''); os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True); PARTS.clear(); random.seed(1); fn(w, d, h); finish(name, w, d, h)
