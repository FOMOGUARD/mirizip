# 3인칭 캐릭터(키 161cm 한국인 성인 여성) 모델 만들기 → models/person.bin
#   npm pack ara3d-data@1.4.0 && tar xzf ara3d-data-1.4.0.tgz      # MakeHuman 인체·머리·청바지 자료, CC0 1.0 (package/assets/LICENSE.txt)
#   pip install bpy pillow numpy scipy
#   python3 tools/models/person.py <package/assets 폴더> models/person.bin      # 약 1분 (니트 주름을 옷감 시뮬레이션으로 만들어요)
# 얼굴형·눈매·체형은 여기 숫자로 정한 우리만의 조합이고, 실제 인물이나 게임 캐릭터를 본뜨지 않았어요. 눈썹·입술·홍채·니트·양말은 직접 그렸어요.
import sys, io, os, json, gzip, struct, numpy as np
from PIL import Image, ImageDraw, ImageFilter
import scipy.sparse as sp, scipy.sparse.csgraph as cg
ROOT, OUT = sys.argv[1], sys.argv[2]; TEX = ROOT + '/textures/'

# ───────── 1. 인체 자료 읽기, 체형·얼굴 섞기
def pack(f):
    b = gzip.decompress(open(ROOT + '/' + f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = 8 + n
    return h['meta'], {x['name']: np.frombuffer(b, np.dtype(x['type'].replace('Array', '').lower()), x['length'], o + x['offset']) for x in h['arrays']}
META, BASE = pack('base.pack'); TM, TT = pack('targets.pack')
def delta(name):
    o, n, k = TM['targets'][name]; d = np.zeros((META['vertexCount'], 3))
    q = [np.cumsum(TT[c + 'lo'][o:o + n].astype(np.uint16) | (TT[c + 'hi'][o:o + n].astype(np.uint16) << 8), dtype=np.uint16).astype(np.int16) * k for c in 'xyz']
    d[np.cumsum(TT['idx'][o:o + n].astype(np.int64)) & 65535] = np.stack(q, 1); return d
LR = lambda n, w: [(n.replace('*', c), w) for c in 'lr']
X = 'expression/units/asian/'; M = 'macrodetails/'; YA = 'female-young-averagemuscle-'
LID = .10   # 살짝 내려온 편안한 눈꺼풀
SHAPE = [(M + 'asian-female-young', 1), (M + 'universal-' + YA + 'averageweight', .45), (M + 'universal-' + YA + 'minweight', .55), (M + 'proportions/' + YA + 'averageweight-idealproportions', .45), (M + 'proportions/' + YA + 'minweight-idealproportions', .4),
  ('breast/' + YA + 'averageweight-mincup-averagefirmness', .9), ('torso/torso-scale-horiz-decr', .7),
  ('head/head-oval', .4), ('head/head-invertedtriangular', .2), ('head/head-fat-decr', .4), ('head/head-scale-horiz-decr', 1.0), ('head/head-scale-vert-decr', .25), ('chin/chin-width-decr', .7), ('chin/chin-cleft-decr', .6), ('chin/chin-bones-decr', .5), ('chin/chin-height-decr', .45), ('chin/chin-prominent-incr', .1), ('chin/chin-jaw-drop-decr', .3),
  *LR('cheek/*-cheek-bones-decr', .3), *LR('cheek/*-cheek-volume-incr', .2), *LR('eyes/*-eye-scale-incr', 1.2), *LR('eyes/*-eye-height2-incr', .05), *LR('eyes/*-eye-corner2-up', .25), (X + 'eye-left-closure', LID), (X + 'eye-right-closure', LID), *LR('eyes/*-eye-epicanthus-in', .4), *LR('eyes/*-eye-bag-decr', .5),
  ('eyebrows/eyebrows-angle-up', .25), ('nose/nose-scale-horiz-decr', .4), ('nose/nose-scale-vert-decr', .35), ('nose/nose-scale-depth-decr', .25), ('nose/nose-point-width-decr', .45), ('nose/nose-flaring-decr', .4), ('nose/nose-volume-decr', .2), ('nose/nose-hump-decr', .4),
  ('mouth/mouth-upperlip-volume-incr', .2), ('mouth/mouth-scale-horiz-incr', .3), ('mouth/mouth-scale-vert-decr', .3), ('mouth/mouth-angles-up', .3), ('mouth/mouth-trans-up', .2), (X + 'mouth-corner-puller', .0),
  ('neck/neck-scale-horiz-decr', .9), ('neck/neck-scale-depth-decr', .4), ('neck/neck-scale-vert-incr', .15), ('forehead/forehead-scale-vert-decr', .7)]
v0 = BASE['positions'].reshape(-1, 3).astype(float) + sum(delta(n) * w for n, w in SHAPE); NB = 13380   # 0~13379가 몸, 뒤는 옷·관절 도우미
shut = (delta(X + 'eye-left-closure') + delta(X + 'eye-right-closure')) * (1 - LID)   # 눈 깜빡임
def proxy(f, v):   # 몸 꼭짓점에 매달린 눈·속눈썹·머리·옷
    m, a = pack(f); r = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); k = np.array([abs(v[i][c] - v[j][c]) / d for c, (i, j, d) in enumerate(m['scale'])])
    return a, (v[r] * w[..., None]).sum(1) + a['offsets'].reshape(-1, 3) * k
quads = lambda a: (a['faceVerts'].reshape(-1, 4), a['faceUVs'].reshape(-1, 4), a['uvs'].reshape(-1, 2).astype(float))
q2t = lambda Q: np.stack([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]], 1).reshape(-1, 3)

# ───────── 2. 자세: 팔은 자연스럽게 내리고 다리는 곧게
B = META['bones']; IX = {b['name']: i for i, b in enumerate(B)}; PAR = {b['name']: b.get('parent') for b in B}
W = np.zeros((len(v0), len(B))); np.add.at(W, (np.repeat(np.arange(len(v0)), np.diff(BASE['wOff'])), BASE['wBone']), BASE['wVal']); W /= np.where(W.sum(1) > 0, W.sum(1), 1)[:, None]
Hd = {b['name']: v0[META['joints'][b['head']]].mean(0) for b in B}; Tl = {b['name']: v0[META['joints'][b['tail']]].mean(0) for b in B}
K = lambda v: np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
def rot(a, b): a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); k = K(np.cross(a, b)); return np.eye(3) + k + k @ k / (1 + a @ b)
def ax(u, t): k = K(u / np.linalg.norm(u)); return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k
def bend(n, G):
    d = lambda a, b: G @ (Hd[b] - Hd[a])
    for S, k in (('.L', 1), ('.R', -1)):
        if n == 'clavicle' + S: return ax(np.array([0, 0, 1.]), -k * np.radians(7))
        if n == 'upperarm01' + S: return rot(d(n, 'lowerarm01' + S), np.array([k * .34, -1, -.02]))
        if n == 'lowerarm01' + S: return rot(d(n, 'wrist' + S), np.array([k * .12, -1, .10]))
        if n == 'wrist' + S: return rot(d(n, 'finger3-1' + S), np.array([-k * .02, -1, .16]))
        if n == 'upperleg01' + S: return rot(d(n, 'lowerleg01' + S), np.array([(k * .82 - Hd[n][0]) / np.linalg.norm(Hd['lowerleg01' + S] - Hd[n]), -1, 0]))
        if n == 'lowerleg01' + S: return rot(d(n, 'foot' + S), np.array([-k * .02, -1, 0]))
        if n == 'foot' + S: f = Tl['toe2-3' + S] - Hd[n]; return ax(np.array([0, 1., 0]), -np.arctan2(f[0], f[2]) + k * np.radians(6)) @ G.T   # 발바닥은 바닥에 평평하게
        if n.startswith('finger') and n.endswith(S):   # 힘을 뺀 손가락
            q, j = int(n[6]), int(n[8]); a = Hd['finger2-1' + S] - Hd['finger5-1' + S]; f = Tl['finger3-3' + S] - Hd['finger3-1' + S]; s = 1 if (ax(a, .3) @ f - f)[1] < 0 else -1
            r = ax(G @ a, s * ([.12, .22, .2][j - 1] if q == 1 else [.22 + .05 * q, .42, .26][j - 1]))
            if j == 1: g = d('wrist' + S, 'finger3-1' + S); e = G @ (Tl[n] - Hd[n]); m = G @ np.cross(a, f); m /= np.linalg.norm(m); e = e - m * (e @ m); g = g - m * (g @ m); r = r @ ax(np.cross(e, g), np.arccos(np.clip(e @ g / np.linalg.norm(e) / np.linalg.norm(g), -1, 1)) * (.45 if q == 1 else .6))   # 벌어진 손가락 모으기
            return r
    return np.eye(3)
G, O = {}, {}
def solve(n):
    if n in G: return
    if PAR[n]: solve(PAR[n]); Gp, Op = G[PAR[n]], O[PAR[n]]
    else: Gp, Op = np.eye(3), np.zeros(3)
    G[n] = bend(n, Gp) @ Gp; O[n] = Gp @ Hd[n] + Op - G[n] @ Hd[n]
for b in B: solve(b['name'])
GA, OA = np.array([G[b['name']] for b in B]), np.array([O[b['name']] for b in B])
lbs = lambda p, w: np.einsum('ni,nij->nj', w, np.einsum('bjk,nk->nbj', GA, p) + OA[None])
V = lbs(v0, W); SC = .107160   # 키 161cm가 되는 배율 (얼굴만 고칠 때 몸·니트가 달라지지 않게 고정)
Y0 = V[:NB, 1].min() * SC - .004; put = lambda p: p * SC - [0, Y0, 0]
V = put(V); Vs = put(lbs(v0 + shut, W)); J = {n: put((G[n] @ Hd[n] + O[n])[None])[0] for n in G}
def midface(p):   # 눈과 입 사이를 짧게: 입보다 위를 조금 내려요
    t = np.clip((p[:, 1] - 1.462) / .054, 0, 1); p = p.copy(); p[:, 1] -= .0115 * t * t * (3 - 2 * t); return p
V, Vs = midface(V), midface(Vs); J = {n: midface(c[None])[0] for n, c in J.items()}
def worn(f, v=v0):
    a, p = proxy(f, v); r = a['refs'].reshape(-1, 3); w = np.abs(a['weights'].reshape(-1, 3)); w = (W[r] * w[..., None]).sum(1); w /= np.maximum(1e-9, w.sum(1))[:, None]; return a, midface(put(lbs(p, w))), w
def grp(*n): return W[:, [i for i, b in enumerate(B) if b['name'].startswith(n)]].sum(1)

# ───────── 3. 뼈대를 걷기용 14개로 줄이기
BN = ['hips', 'chest', 'head', 'pony', 'armR', 'foreR', 'armL', 'foreL', 'legR', 'calfR', 'footR', 'legL', 'calfL', 'footL']; BI = {n: i for i, n in enumerate(BN)}
MAP = np.zeros((len(B), 14))
for b in B:
    n = b['name']; s = 'L' if n.endswith('.L') else 'R'; f = lambda *p: n.startswith(p)
    m = {'root': {'hips': 1}, 'spine05': {'hips': 1}, 'spine04': {'hips': .55, 'chest': .45}, 'spine03': {'hips': .2, 'chest': .8}, 'neck01': {'chest': .72, 'head': .28}, 'neck02': {'chest': .4, 'head': .6}, 'neck03': {'chest': .12, 'head': .88}}.get(n) or \
        ({'hips': 1} if f('pelvis') else {'chest': 1} if f('spine', 'clavicle', 'breast') else {'chest': .45, 'arm' + s: .55} if f('shoulder01') else {'arm' + s: 1} if f('upperarm') else {'fore' + s: 1} if f('lowerarm', 'wrist', 'metacarpal', 'finger') else {'leg' + s: 1} if f('upperleg') else {'calf' + s: 1} if f('lowerleg') else {'foot' + s: 1} if f('foot', 'toe') else {'head': 1})
    for k, x in m.items(): MAP[IX[n], BI[k]] = x
jt = lambda n: J[n]; mid = lambda n: (J[n + '.L'] + J[n + '.R']) / 2
hipY = jt('upperleg01.L')[1]; BONES = [['hips', -1, [0, hipY, mid('upperleg01')[2]]], ['chest', 0, [0, *jt('spine03')[1:]]], ['head', 1, [0, *jt('neck03')[1:]]], ['pony', 2, [0, jt('head')[1] + .11, jt('head')[2] - .02]]]
for s in 'RL': BONES += [['arm' + s, 1, jt('upperarm01.' + s)], ['fore' + s, 4 if s == 'R' else 6, jt('lowerarm01.' + s)]]
for s in 'RL': BONES += [['leg' + s, 0, jt('upperleg01.' + s)], ['calf' + s, 8 if s == 'R' else 11, jt('lowerleg01.' + s)], ['foot' + s, 9 if s == 'R' else 12, jt('foot.' + s)]]
DIM = {'l1': hipY - jt('lowerleg01.L')[1], 'l2': jt('lowerleg01.L')[1] - jt('foot.L')[1], 'hip': hipY, 'ank': jt('foot.L')[1]}; print({k: round(float(v), 4) for k, v in DIM.items()})

# ───────── 4. 그물 도구
def weld(P, T): return np.unique(np.round(P, 6), axis=0, return_inverse=True)[1].reshape(-1)
def normals(P, T):
    g = weld(P, T); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); n = np.zeros((g.max() + 1, 3))
    for c in range(3): np.add.at(n, g[T[:, c]], f)
    n = n[g]; return n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
def edges(Q): return np.unique(np.sort(np.concatenate([Q[:, [i, (i + 1) % Q.shape[1]]] for i in range(Q.shape[1])]), 1), axis=0)
def smooth(P, Q, n, lam=.5, hold=None):
    E = edges(Q); d = np.bincount(E.ravel(), minlength=len(P)).clip(1)[:, None]
    for _ in range(n):
        q = np.zeros_like(P); np.add.at(q, E[:, 0], P[E[:, 1]]); np.add.at(q, E[:, 1], P[E[:, 0]]); s = lam * (q / d - P); P = P + (s if hold is None else s * (1 - hold)[:, None])
    return P
def subdiv(P, Q, A):
    e, Xp, Z, R = {}, [*P], [*A], []
    def md(a, b):
        k = (min(a, b), max(a, b))
        if k not in e: e[k] = len(Xp); Xp.append((P[a] + P[b]) / 2); Z.append((A[a] + A[b]) / 2)
        return e[k]
    for a, b, c, d in Q: ab, bc, cd, da = md(a, b), md(b, c), md(c, d), md(d, a); m = len(Xp); Xp.append((P[a] + P[b] + P[c] + P[d]) / 4); Z.append((A[a] + A[b] + A[c] + A[d]) / 4); R += [(a, ab, m, da), (ab, b, bc, m), (m, bc, c, cd), (da, m, cd, d)]
    return np.array(Xp), np.array(R), np.array(Z)
def biggest(Q, n):
    E = edges(Q); l = cg.connected_components(sp.coo_matrix((np.ones(len(E)), E.T), (n, n)))[1]; z = np.bincount(l[np.unique(Q)]); return l == z.argmax(), l
def loops(Q):   # 옷 가장자리를 고리로 이어요
    e = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]); s = {tuple(x) for x in e.tolist()}; nx = {a: b for a, b in s if (b, a) not in s}; out = []
    while nx:
        a = next(iter(nx)); L = [a]; b = nx.pop(a)
        while b in nx and b != a: L.append(b); b = nx.pop(b)
        out.append(np.array(L))
    return out

# ───────── 5. 니트: 몸에서 본을 뜨고, 옷감 시뮬레이션으로 늘어뜨려 주름을 만들기
Fq = BASE['faceVerts'].reshape(-1, 4); Fu = BASE['faceUVs'].reshape(-1, 4); UV = BASE['uvs'].reshape(-1, 2).astype(float); body = (Fq < NB).all(1)
hand, neck = grp('wrist', 'metacarpal', 'finger'), grp('neck', 'head', 'jaw', 'special', 'oris', 'tongue', 'levator', 'risorius', 'temporalis', 'oculi', 'orbic')
HEM, nk = .872, J['neck01']; armW = grp('upperarm', 'lowerarm', 'wrist')
cuff = np.zeros(len(V), bool)
for s in ('.L', '.R'): cuff |= ((V - J['wrist' + s])[:, 1] < .035) & (np.sign(V[:, 0]) == np.sign(J['wrist' + s][0])) & (armW + hand > .5)
collar = (V[:, 1] - nk[1] + (V[:, 2] - nk[2]) * .30 > .012) & (np.abs(V[:, 0]) < .085)
inn = (V[:, 1] > HEM) & ~cuff & ~collar & (hand < .5) & (neck < .9); q = Fq[body]; q = q[inn[q].all(1)]; ok, _ = biggest(q, len(V)); q = q[ok[q].all(1)]
u, iv = np.unique(q, return_inverse=True); q = iv.reshape(-1, 4); P = V[u]; A = np.concatenate([W[u] @ MAP, armW[u, None]], 1)
for L in loops(q):   # 들쭉날쭉한 가장자리를 매끈하게
    for _ in range(30): P[L] = P[L] * .4 + (P[np.roll(L, 1)] + P[np.roll(L, -1)]) * .3
    if P[L, 1].mean() < 1 and np.ptp(P[L, 0]) > .15: P[L, 1] = HEM - .004
fr = np.clip((P[:, 1] - .895) / .06, 0, 1) * np.clip((1.36 - P[:, 1]) / .10, 0, 1) * (P[:, 2] > .02) * (A[:, 14] < .2); P = smooth(P, q, 130, .5, 1 - fr); P, q, A = subdiv(P, q, A); LP = loops(q); print('가장자리', [(len(L), P[L].mean(0).round(2).tolist()) for L in LP]); assert len(LP) == 4
a, pj, wj = worn('proxies/outfit_female_casualsuit01.pack'); jq, ju, juv = quads(a); _, lab = biggest(jq, len(pj)); low = min(set(lab), key=lambda i: pj[lab == i][:, 1].mean()); jk = (lab == low)[jq].all(1); jq, ju = jq[jk], ju[jk]   # 청바지만
# 부딪힐 몸: 가슴 굴곡을 누그러뜨린 속옷 입은 몸
bq = Fq[body & (V[Fq][:, :, 1] > .7).all(1) & (hand[Fq] < .9).all(1)]; bu, bv = np.unique(bq, return_inverse=True); bq = bv.reshape(-1, 4); Bp = V[bu]
soft = np.clip((Bp[:, 1] - .80) / .06, 0, 1) * np.clip((1.36 - Bp[:, 1]) / .10, 0, 1) * (Bp[:, 2] > .02) * (armW[bu] < .2); Bs = smooth(Bp, bq, 170, .5, 1 - soft); Bp = Bs + normals(Bs, q2t(bq)) * (.010 * soft)[:, None]
def drape(P, Q, pin, frames=42):
    cache = os.environ.get('KNIT_CACHE')   # 얼굴·색만 고칠 때 다시 계산하지 않게
    if cache and os.path.exists(cache): return np.load(cache)
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; Z = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
    def mk(n, p, f): me = bpy.data.meshes.new(n); me.from_pydata(Z(p).tolist(), [], f.tolist()); o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); return o
    ju_, jv_ = np.unique(jq, return_inverse=True)
    for n, p, f in (('body', Bp, q2t(bq)), ('jeans', pj[ju_], q2t(jv_.reshape(-1, 4)))): b = mk(n, p, f); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .004; b.collision.thickness_inner = .02; b.collision.cloth_friction = 6
    o = mk('knit', P, Q); g = o.vertex_groups.new(name='pin'); [g.add([i], float(w), 'REPLACE') for i, w in enumerate(pin) if w > 0]
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = .3; s.tension_stiffness = s.compression_stiffness = 22; s.shear_stiffness = 7; s.bending_stiffness = 1.2; s.air_damping = 2; s.vertex_group_mass = 'pin'; s.shrink_min = -.03; s.pin_stiffness = 1
    c = m.collision_settings; c.use_collision = True; c.distance_min = .005; c.collision_quality = 4; c.use_self_collision = False; m.point_cache.frame_end = sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); r = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', r); r = r.reshape(-1, 3); r = np.stack([r[:, 0], r[:, 2], -r[:, 1]], 1)
    if cache: np.save(cache, r)
    return r
aw = A[:, 14]; loose = .008 + .012 * np.clip((1.22 - P[:, 1]) / .3, 0, 1) * (1 - aw) - .001 * aw; Pi = smooth(P + normals(P, q2t(q)) * loose[:, None], q, 14); pin = np.zeros(len(P))
for L in LP:
    top = P[L, 1].mean() > 1.2; slv = aw[L].mean() > .5
    if top: Pi[L] = P[L] + normals(P, q2t(q))[L] * .006; pin[L] = 1
    elif slv: pin[L] = .75
    else: pin[L] = .25
S = drape(Pi, q, pin); S = smooth(S, q, 2, .4)
for L in LP:   # 밑단은 물결치지 않게 고르고, 바로 위도 함께 풀어요
    if P[L, 1].mean() < 1 and aw[L].mean() < .5:
        t = S[L].copy()
        for _ in range(8): t = t * .4 + (np.roll(t, 1, 0) + np.roll(t, -1, 0)) * .3
        t[:, 1] = t[:, 1].mean(); S[L] = t; h = np.ones(len(S)); near = (S[:, 1] < t[:, 1].mean() + .05) & (aw < .5); h[near] = np.clip((S[near, 1] - t[:, 1].mean()) / .05, 0, 1); h[L] = 1; S[near, 1] = np.maximum(S[near, 1], t[:, 1].mean() + .001); S[L] = t; S = smooth(S, q, 12, .5, h)
def outside(P3, gap):   # 청바지보다 늘 바깥에 있게 밀어내요
    c = np.array([0, HIPZ]); j = pj[np.unique(jq)]; j = j[(j[:, 1] > HEM - .06) & (j[:, 1] < .95)][:, [0, 2]] - c; ja, jr = np.arctan2(j[:, 0], j[:, 1]), np.hypot(*j.T); g = np.linspace(-np.pi, np.pi, 73); rad = np.array([max([0, *jr[np.abs((ja - x + np.pi) % (2 * np.pi) - np.pi) < .12]]) for x in g]); rad = np.convolve(np.r_[rad[-9:-1], rad, rad[1:9]], np.hanning(9) / np.hanning(9).sum(), 'same')[8:-8]
    o = P3[:, [0, 2]] - c; k = np.maximum(1, (np.interp(np.arctan2(o[:, 0], o[:, 1]), g, rad) + gap) / np.maximum(1e-6, np.hypot(*o.T))); w = np.clip((.98 - P3[:, 1]) / .09, 0, 1); P3 = P3.copy(); P3[:, [0, 2]] = c + o * (1 + (k - 1) * w)[:, None]; return P3
HIPZ = J['spine05'][2]; m_ = aw < .5; S[m_] = outside(S[m_], .009)
def hang(P3):   # 가슴에서 밑단까지 몸에 붙지 않고 넉넉하게 떨어지게
    c = np.array([0, HIPZ]); o = P3[:, [0, 2]] - c; t, r_, y = np.arctan2(o[:, 0], o[:, 1]), np.hypot(*o.T), P3[:, 1]; g = np.linspace(-np.pi, np.pi, 73); y1, y0 = 1.165, min(S[L, 1].mean() for L in LP if aw[L].mean() < .5)
    def ring(lo, hi, f): b = (y > lo) & (y < hi); v = np.array([f(r_[b][np.abs((t[b] - x + np.pi) % (2 * np.pi) - np.pi) < .16]) for x in g]); return np.convolve(np.r_[v[-9:-1], v, v[1:9]], np.hanning(9) / np.hanning(9).sum(), 'same')[8:-8]
    a_, b_ = np.interp(t, g, ring(1.14, 1.19, lambda v: v.max() if len(v) else 0)), np.interp(t, g, ring(y0 - .01, y0 + .015, lambda v: v.mean() if len(v) else .17)); u_ = np.clip((y1 - y) / (y1 - y0), 0, 1); env = (a_ * (1 - u_) + b_ * u_) * (1 - .11 * np.sin(np.pi * u_ ** .8)); k = np.where((y < y1) & (r_ < env), .8 * np.clip((y1 - y) / .03, 0, 1), 0); P3 = P3.copy(); P3[:, [0, 2]] = c + o * (1 + k * (env / np.maximum(r_, 1e-6) - 1))[:, None]; return P3
tor = aw < .25; fr = np.clip((1.35 - S[:, 1]) / .08, 0, 1) * np.clip((S[:, 1] - .90) / .05, 0, 1) * np.clip((S[:, 2] - .0) / .04, 0, 1) * np.clip((.3 - aw) / .25, 0, 1); S[tor] = hang(S[tor])
def even(P3, k, sig=.045):   # 앞판을 둥글게 펴기: 둘레·높이 좌표에서 반지름을 넓게 평균 (점이 몰린 곳에 치우치지 않게 넓이로 무게를 줌)
    c = np.array([0, HIPZ]); o = P3[:, [0, 2]] - c; r_, t = np.hypot(*o.T), np.arctan2(o[:, 0], o[:, 1]); T_ = q2t(q); ar = np.linalg.norm(np.cross(P3[T_[:, 1]] - P3[T_[:, 0]], P3[T_[:, 2]] - P3[T_[:, 0]]), axis=1); w = np.zeros(len(P3))
    for i in range(3): np.add.at(w, T_[:, i], ar)
    src = np.where(tor & (P3[:, 1] > .9))[0]; out = P3.copy()
    for i in np.where(k > 0)[0]: g = w[src] * np.exp(-(((t[src] - t[i]) * .13) ** 2 + (P3[src, 1] - P3[i, 1]) ** 2) / (2 * sig ** 2)); out[i, [0, 2]] = c + o[i] * (1 + k[i] * ((g @ r_[src]) / g.sum() * 1.02 / r_[i] - 1))
    return out
S = even(S, fr); S = smooth(S, q, 3, .4, np.where((aw > .02) & (aw < .7) | (S[:, 1] < HEM + .06) & (S[:, 1] > HEM + .004), 0, 1.))
def slim(P3, a_):   # 소매는 팔 축 쪽으로 좁혀 가늘게, 허리는 살짝 들어가게
    P3 = P3.copy()
    for s in ('.L', '.R'):
        c, e, w_ = J['upperarm01' + s], J['lowerarm01' + s], J['wrist' + s]; m = np.sign(P3[:, 0]) == np.sign(c[0]); X_ = P3[m]; up = X_[:, 1] > e[1]; t1 = np.clip((c[1] - X_[:, 1]) / (c[1] - e[1]), 0, 1)[:, None]; t2 = np.clip((e[1] - X_[:, 1]) / (e[1] - w_[1]), 0, 1.1)[:, None]
        axis = np.where(up[:, None], c + (e - c) * t1, e + (w_ - e) * t2); k = np.clip((a_[m] - .45) / .4, 0, 1)[:, None] * np.clip((c[1] + .02 - X_[:, 1]) / .10, 0, 1)[:, None] * np.where(up[:, None], .20, .20 - .10 * t2); d = (X_ - axis) * [1, 0, 1]; P3[m] = X_ - d * k
    y = P3[:, 1]; k = np.clip((.6 - a_) / .4, 0, 1) * np.clip((y - HEM) / .20, 0, 1) * np.clip((1.24 - y) / .12, 0, 1); P3[:, 0] *= 1 - .07 * k; return P3
lowarm = np.clip((aw - .6) / .3, 0, 1) * np.clip((J['lowerarm01.L'][1] - S[:, 1]) / .05, 0, 1); lowarm[np.concatenate(LP)] = 0; S = smooth(S, q, 14, .5, 1 - lowarm); S = slim(S, aw)
for L in LP:   # 밑단 시보리 바로 위가 푹 꺼지지 않게
    if P[L, 1].mean() < 1 and aw[L].mean() < .5:
        S[L] = outside(S[L], .010); c = np.array([0, HIPZ]); h = S[L][:, [0, 2]] - c; ha = np.arctan2(h[:, 0], h[:, 1]); o_ = np.argsort(ha); o = S[:, [0, 2]] - c; R_ = np.interp(np.arctan2(o[:, 0], o[:, 1]), ha[o_], np.hypot(*h.T)[o_], period=2 * np.pi); y = S[:, 1] - S[L, 1].mean(); need = R_ - .28 * np.clip(y, 0, 1) ** 1.0 - .8 * np.clip(y - .05, 0, 1); k = np.where((aw < .5) | (np.abs(S[:, 0]) < .19) & (y < .03), np.maximum(1, need / np.maximum(1e-6, np.hypot(*o.T))), 1); S[:, [0, 2]] = c + o * k[:, None]
Sn = normals(S, q2t(q)); wS = A[:, :14].copy(); RIB = []   # 목·소매·밑단 시보리
core = [BI[n] for n in ('hips', 'chest', 'legR', 'legL')]; cs = wS[:, core].sum(1); t = np.clip((S[:, 1] - .88) / .30, 0, 1); t = t * t * (3 - 2 * t); wS[:, core] = 0; wS[:, BI['hips']] = cs * (1 - t); wS[:, BI['chest']] = cs * t   # 걸을 때 허리가 넓게 나눠 비틀리게
for L in LP:
    top = P[L, 1].mean() > 1.2; slv = aw[L].mean() > .5
    if top:   # 목둘레의 계단을 고르게
        t = S[L].copy()
        for _ in range(50): t = t * .4 + (np.roll(t, 1, 0) + np.roll(t, -1, 0)) * .3
        S[L] = t; h = np.clip((np.abs(S[:, 1] - t[:, 1].mean()) - .03) / .02, 0, 1); h[aw > .2] = 1; h[L] = 1; S = smooth(S, q, 6, .5, h)
    c = S[L].mean(0); base = S[L]
    w = wS[L]; rows = []
    if top: d = np.array([0, .72, 0]) + (np.array([0, nk[1] + .06, nk[2] + .012]) - base) * [4.2, 0, 4.2]; H = .020
    elif slv: s = '.L' if c[0] > 0 else '.R'; d = np.repeat((J['wrist' + s] - J['lowerarm01' + s])[None], len(L), 0); H = .048
    else: d = np.repeat(np.array([[0, -1., 0]]), len(L), 0); H = .046
    d /= np.linalg.norm(d, axis=1)[:, None]; cen = (np.array([0, 0, nk[2] + .012]) if top else c)
    for t, off in ((0, -.002), (-.16, .0025), (.02, .0045), (.5, .0042), (.92, .0035), (1, 0), (.9, -.004), (.35, -.005)):
        r = base + d * H * t; o = r - cen; o = o - d * (o * d).sum(1)[:, None] if not top else np.stack([o[:, 0], o[:, 1] * 0, o[:, 2]], 1); o /= np.linalg.norm(o, axis=1)[:, None]
        sq = (.90 if slv else .985) if not top else 1; r = r + (cen - r) * (1 - sq) * t * ([1, 0, 1] if not slv else 1) + o * off; r = outside(r, .009 + off) if not top and not slv else r; rows.append((r, t * H))
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.roll(base, -1, 0) - base, axis=1))]; n = len(L); ring = np.r_[np.arange(n), 0]; tot = ln[-1]; rep = max(1, round(tot / .072)); m = n + 1
    Pp = np.concatenate([r[ring] for r, _ in rows]); Uu = np.concatenate([np.stack([ln / tot * rep, np.full(m, i / (len(rows) - 1))], 1) for i in range(len(rows))]); Ww = np.concatenate([w[ring]] * len(rows))
    i, j = np.meshgrid(np.arange(n), np.arange(len(rows) - 1)); a_ = (j * m + i).ravel(); Qq = np.stack([a_, a_ + 1, a_ + m + 1, a_ + m], 1); T = q2t(Qq); 
    if (normals(Pp, T)[m * 2 + 3] @ (Pp[m * 2 + 3] - cen)) < 0: T = T[:, ::-1]
    RIB.append((Pp, T, Uu, Ww))

# ───────── 6. 그림 (피부·눈·머리·청바지·니트·양말)
def soften(a, r): return np.asarray(Image.fromarray(a.clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(float)
TONE = np.array([236, 188, 159.])
def posmap(x0, y0, w, h, n):   # 얼굴 그림의 점마다 실제 얼굴 위 위치(m)를 구해, 자로 잰 자리에 그려요
    M = np.full((h * n, w * n, 3), np.nan); T = q2t(Fq[body]); px = np.stack([UV[:, 0] * 2048 - x0, (1 - UV[:, 1]) * 2048 - y0], 1)[q2t(Fu[body])] * n; ok = (px.min(1) > -40).all(1) & (px.max(1) < [w * n + 40, h * n + 40]).all(1)
    for t, q3 in zip(T[ok], px[ok]):
        a_, b_ = np.floor(q3.min(0)).astype(int).clip(0), (np.ceil(q3.max(0)).astype(int) + 1).clip(None, [w * n, h * n])
        if (b_ <= a_).any(): continue
        gx, gy = np.meshgrid(np.arange(a_[0], b_[0]) + .5, np.arange(a_[1], b_[1]) + .5); e1, e2 = q3[1] - q3[0], q3[2] - q3[0]; D = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(D) < 1e-9: continue
        u = ((gx - q3[0, 0]) * e2[1] - (gy - q3[0, 1]) * e2[0]) / D; v = ((gy - q3[0, 1]) * e1[0] - (gx - q3[0, 0]) * e1[1]) / D; k = (u > -.02) & (v > -.02) & (u + v < 1.02)
        M[a_[1]:b_[1], a_[0]:b_[0]][k] = (V[t[0]] + u[..., None] * (V[t[1]] - V[t[0]]) + v[..., None] * (V[t[2]] - V[t[0]]))[k]
    return M
def smooth1(v):
    v = v.copy()
    for _ in range(6): v[1:-1] = v[1:-1] * .5 + (v[:-2] + v[2:]) * .25
    return v
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
LIDU = ([957, 966.4, 970.7, 974.3, 985, 992, 999, 1006.4], [1715.5, 1713.2, 1711.2, 1709.2, 1708.2, 1708.6, 1711.8, 1716.2])   # 위 눈꺼풀 가장자리가 그림판에서 지나는 자리
def rims():   # 위·아래 눈꺼풀 가장자리: 그림판 세로줄마다 눈구멍 쪽으로 가장 나온 점
    n = 4; M = posmap(1690, 955, 60, 60, n); vs = np.arange(964, 1005, 1.0); out = []
    for lo_ in (0, 1):
        us = []; r = (np.arange(1698, 1719, .25) if not lo_ else np.arange(1721, 1740, .25))
        for v in vs:
            y = M[int((v - 955) * n), ((r - 1690) * n).astype(int), 1]; y = np.where(np.isnan(y), 9 if not lo_ else -9, y); us.append(r[np.argmin(y) if not lo_ else np.argmax(y)])
        us = np.array(us, float) if lo_ else np.interp(vs, LIDU[0], LIDU[1]) - .4; us = np.array([np.median(us[max(0, k - 2):k + 3]) for k in range(len(us))]); us = smooth1(smooth1(us)); c = np.array([M[int((v - 955) * n), int((u - 1690) * n)] for u, v in zip(us, vs)]); k = ~np.isnan(c[:, 0]); c = c[k][::-1]; t = np.linspace(0, len(c) - 1, 160); out.append((vs, us, np.stack([np.interp(t, np.arange(len(c)), smooth1(c[:, q])) for q in range(3)], 1)))
    return out
def skin():
    im4 = Image.open(TEX + 'skin_young_asian_female_bare.jpg').convert('RGB'); a = np.asarray(im4).astype(float); o = a.copy()
    for c, f in ((CROP[0][0], .10), (CROP[1][0], .8), (CROP[2][0], .10)):   # 얼룩 없이 고른 피부
        x0, y0, x1, y1 = c; q3 = o[y0:y1, x0:x1]; m = np.median(q3.reshape(-1, 3), 0); a[y0:y1, x0:x1] = TONE * (1 + f * (q3 / m - 1).clip(-.6, .3))
    x0, y0, w, h, n = 1500, 790, 548, 540, N4; im4 = Image.fromarray(a.clip(0, 255).astype('u1')).resize((2048 * n, 2048 * n), Image.LANCZOS); F = np.tile(TONE, (h * n, w * n, 1)); M = posmap(x0, y0, w, h, n); miss = np.isnan(M[..., 0]); M[miss] = 9
    X, Y, Z = np.abs(M[..., 0]) * 1000, M[..., 1] * 1000, M[..., 2] * 1000; ey = J['eye.L'] * 1000; dy = Y - ey[1]; front = ss(ey[2] - 60, ey[2] - 25, Z)
    vy, ux = np.mgrid[:h * n, :w * n] / n; U_ = ux + x0; Vv = np.abs(vy + y0 - 1058)   # 그림판 좌표 (입술용)
    V0 = 1058 - Vv; ru, rl = [np.interp(V0, r[0], r[1]) for r in RIM]
    def mix(k, c, mul=False):
        nonlocal F
        k = np.clip(k, 0, 1)[..., None]; c = np.asarray(c, float); F = F * (1 - k) + (F * c if mul else c) * k
    G2 = lambda cx, cy, sx, sy: np.exp(-((X - cx) / sx) ** 2 - ((Y - cy) / sy) ** 2) * front
    LY = V[LIPM][1] * 1000   # 입술 사이 높이
    # 볼·코끝 혈색, 얼굴 윤곽 음영
    mix(G2(38, ey[1] - 23, 16, 11) * .5, [1, .76, .72], 1); mix(G2(0, ey[1] - 28, 9, 7) * .20, [1, .82, .78], 1); mix(G2(0, LY - 32, 14, 7) * .20, [1, .86, .82], 1)
    mix(G2(9.5, ey[1] - 6, 3.6, 17) * .45, [.86, .72, .66], 1); mix(G2(9.8, ey[1] - 28, 2.6, 5) * .42, [.84, .68, .62], 1); mix(G2(0, ey[1] - 14, 3.0, 20) * .30, [255, 232, 216]); mix(G2(0, LY - 15.5, 10, 3.2) * .26, [.84, .70, .64], 1)
    mix(ss(46, 64, X) * ss(10, -40, dy) * .16 * front, [.88, .74, .67], 1); mix(G2(3.4, LY + 11, 1.5, 6) * .22, [255, 226, 210]); mix(G2(0, LY + 11, 1.3, 6) * .16, [.88, .74, .7], 1)
    dark = np.asarray(Image.fromarray((np.clip(1 - o[y0:y0 + h, x0:x0 + w].mean(2) / soften(o[y0:y0 + h, x0:x0 + w], 9).mean(2), 0, 1) * 255).astype('u1')).resize((w * n, h * n), Image.BICUBIC)) / 255.; mix(dark * 3.2 * G2(6, ey[1] - 32, 6, 6), [104, 52, 42])   # 콧구멍
    # 눈매: 쌍꺼풀 음영 → 쌍꺼풀 선 → 아이라인 → 아래 눈꺼풀
    from scipy.spatial import cKDTree
    up, lo = RIM[0][2], RIM[1][2]; P3 = np.stack([X, Y, Z], -1) / 1000; near = (np.abs(X - ey[0]) < 30) & (np.abs(dy) < 24) & ~miss; L_ = {}
    for nm, c in (('u', up), ('l', lo)):
        d, i = cKDTree(c).query(P3[near]); D = np.full(X.shape, 99.); D[near] = d * 1000; S_ = np.zeros(X.shape); S_[near] = i / 159; ab = np.zeros(X.shape); ab[near] = (P3[near][:, 1] - c[i, 1]) * 1000; L_[nm] = D, S_, ab
    D, S_, ab = L_['u']; hi = ab > 0; crease = 2.4 + 1.3 * np.sin(np.pi * np.clip(S_, 0, 1))
    mix(hi * np.exp(-(D / 5.5) ** 2) * (.30 + .22 * S_), [.80, .62, .56], 1); mix(hi * np.exp(-((D - crease) / .42) ** 2) * ss(.02, .2, S_) * .62, [120, 74, 62]); mix(hi * np.exp(-((D - crease * .55) / 1.0) ** 2) * .12, [255, 226, 212])
    wd = .75 + 1.0 * ss(.2, .95, S_); lidin = ss(962, 968, V0) * ss(1008, 1005, V0) * ss(-1.3 - 1.5 * ss(985, 966, V0), -.5 - 1.3 * ss(985, 966, V0), U_ - ru) * ss(1.2, 0, U_ - 1719 + 3.5 * ss(976, 964, V0)); mix(lidin * .96, [30, 20, 19])
    Dl, Sl, al = L_['l']; mix((al < .4) * ss(964, 969, V0) * np.exp(-(Dl / .8) ** 2) * (.35 + .45 * Sl), [104, 60, 52]); mix((al < 0) * np.exp(-((Dl - 2.6) / 1.3) ** 2) * .25, [255, 226, 212]); mix((al < 0) * np.exp(-((Dl - 5.0) / 1.0) ** 2) * .20, [.84, .70, .65], 1)
    # 눈썹: 부드러운 일자 눈썹
    t = (X - BROW[0]) / (BROW[1] - BROW[0]); tc = np.clip(t, 0, 1); cy = ey[1] + BROW[2] + BROW[3] * np.sin(np.clip(tc / .68, 0, 1) * np.pi / 2) - BROW[4] * np.clip((tc - .68) / .32, 0, 1) ** 1.4; hw = 2.3 * (1 - .82 * np.clip((tc - .45) / .55, 0, 1) ** 1.3) * (.72 + .28 * ss(0, .25, tc))
    st = np.sin((X * 1.0 - (Y - cy) * (.55 + .5 * tc)) * 7.5 + 2 * np.sin(X * 2.3)) * .5 + .5
    mix(ss(hw + .55, hw - .75, np.abs(Y - cy)) * ss(-.05, .14, t) * ss(1.04, .93, t) * (.72 + .10 * st) * (.75 + .25 * ss(0, .4, tc)) * front, [56, 39, 34])
    # 입술
    ul = np.interp(Vv, [0, 4, 10, 20, 30, 40], [1839, 1838, 1838, 1844, 1852.5, 1860.5]); ll = np.interp(Vv, [0, 8, 17, 26, 34, 40], [1892.5, 1891.5, 1888, 1881, 1872, 1864]); mid = np.interp(Vv, [0, 33], [1862.5, 1862]); k = ss(-2.6, 3.0, U_ - ul) * ss(-2.8, 3.0, ll - U_) * ss(42, 37, Vv)
    dm = np.abs(U_ - mid); lip = np.array([200, 98, 90.]) * (1 - .34 * np.exp(-(dm / 5.5) ** 2))[..., None] * (1 + .10 * np.exp(-((U_ - 1880) / 5) ** 2 - (Vv / 14) ** 2))[..., None]; mix(k * .80, lip); mix(np.exp(-(dm / 1.5) ** 2) * ss(43, 36, Vv) * .8, [104, 38, 38])
    mix(np.exp(-(dm / 1.6) ** 2) * ss(46, 40, Vv) * ss(36, 40, Vv) * .5, [128, 62, 56]); F[miss] = TONE; F[miss & (Vv < 40) & (np.abs(U_ - 1862) < 12)] = [120, 50, 48]; F[miss & (V0 > 955) & (V0 < 1008) & (np.abs(U_ - 1716) < 10)] = [60, 36, 32]; im4.paste(Image.fromarray(F.clip(0, 255).astype('u1')), (x0 * n, y0 * n)); return im4
RIM = rims(); print('눈꺼풀', RIM[0][1].round(1).tolist()[::6], RIM[1][1].round(1).tolist()[::6]); N4 = 2; BROW = (12.5, 41.0, 15.0, 1.8, 2.6); CORN = posmap(1840, 1000, 40, 40, 2)[2 * 22, 2 * 25]; LIPM = int(np.argmin(np.abs(V[:NB, 0]) * 9 + np.abs(V[:NB, 1] - 1.4581) + np.abs(V[:NB, 2] - .140)))
CROP = [((1300, 350, 2048, 1750), 1.5), ((730, 1630, 1580, 2040), .55), ((380, 20, 1180, 480), .35)]   # 쓰는 곳만 모아요: 머리, 손, 목 아래
def atlas(im):
    w = 1122; hs = [round((c[3] - c[1]) * s) for c, s in CROP]; out = Image.new('RGB', (w, sum(hs)), (214, 170, 140)); y = 0; tr = []
    for (c, s), h in zip(CROP, hs): out.paste(im.crop([v * N4 for v in c]).resize((round((c[2] - c[0]) * s), h), Image.LANCZOS), (0, y)); tr.append((c, s, y)); y += h
    def uv(U, tri):   # 삼각형마다 어느 조각인지
        px = np.stack([U[:, 0] * 2048, (1 - U[:, 1]) * 2048], 1); r = np.full((*tri.shape, 2), np.nan)
        for c, s, y0 in tr: t = px[tri]; hit = ((t >= np.array(c[:2]) - 3) & (t <= np.array(c[2:]) + 3)).all((1, 2)) & np.isnan(r[:, 0, 0]); r[hit] = (t[hit] - c[:2]) * s + [0, y0]
        lost = np.isnan(r[:, 0, 0]); print('피부 그림에서 빠진 삼각형', lost.sum(), '/', len(tri)); r[lost] = [60, tr[2][2] + 80]; return np.stack([r[..., 0] / w, 1 - r[..., 1] / out.size[1]], -1)
    return out, uv
def eye():
    e = np.asarray(Image.open(TEX + 'eyes_blackbrown.png').convert('RGB')).astype(float).copy(); Yy, Xx = np.mgrid[:1024, :1024]; rn = np.random.RandomState(3).rand(400)
    for cx, cy in ((722, 316), (296, 741)):
        r = np.hypot(Xx - cx, Yy - cy) / 134; t = np.arctan2(Yy - cy, Xx - cx); st = np.interp((t + np.pi) / (2 * np.pi) * 399, np.arange(400), rn)
        c = np.stack([46 + 26 * st, 31 + 17 * st, 23 + 11 * st], -1) * (1.15 - .55 * np.clip((r - .55) / .45, 0, 1) ** 2)[..., None] * (1 + .45 * np.clip((Yy - cy) / 120, 0, 1))[..., None] * np.clip((r - .40) / .10, .04, 1)[..., None]; k = np.clip((1.02 - r) / .07, 0, 1)[..., None]; e = e * (1 - k) + c * k; e = e * (1 - (.34 * ss(-40, -130, Yy - cy) * (np.hypot(Xx - cx, Yy - cy) < 290))[..., None])
    return Image.fromarray(e.clip(0, 255).astype('u1')).resize((512, 512), Image.LANCZOS)
def hair():
    im = Image.open(TEX + 'hair_long01.png').convert('RGBA'); a = np.asarray(im).astype(float); L = a[..., :3] @ [.3, .59, .11]; m = a[..., 3] > 128; g = soften(np.where(m, L, L[m].mean()), 60); L = np.clip(L / g, .35, 2.2) * (g / g[m].mean()) ** .35; o = a.copy(); o[..., :3] = (np.array([40, 31, 28.]) * L[..., None]).clip(0, 255)
    o[~m, :3] = [36, 26, 22]; return Image.fromarray(o.astype('u1')).resize((1024, 1024), Image.LANCZOS)
def denim():
    a = np.asarray(Image.open(TEX + 'outfit_female_casualsuit01.jpg').convert('RGB')).astype(float)[900:2048, 0:1450]; from scipy.ndimage import distance_transform_edt, binary_erosion
    cloth = binary_erosion(a[..., 2] - a[..., 0] > 22, iterations=1) | binary_erosion(np.ptp(a, axis=2) > 14, iterations=2); from scipy.ndimage import binary_closing, binary_opening; cloth = binary_erosion(binary_opening(binary_closing(np.pad(cloth, 12), iterations=8), iterations=5)[12:-12, 12:-12], iterations=3); near = distance_transform_edt(~cloth, return_distances=False, return_indices=True); a = a[near[0], near[1]]   # 본 바깥 회색 여백을 옷감색으로
    g = soften(a, 40); a = a - g * .45 + g.reshape(-1, 3)[::7].mean(0) * .45   # 물 빠진 자국을 조금 눌러서 차분하게
    return Image.fromarray((a * [1.0, 1.0, 1.0] + [10, 10, 6]).clip(0, 255).astype('u1')).resize((1024, 811), Image.LANCZOS)
def knitmap(rib):   # 반복되는 뜨개 무늬: 색(얼룩·골 음영)과 요철
    n = 256; y, x = np.mgrid[:n, :n] / n; c = 12 if not rib else 9; r = 16 if not rib else 1
    u = x * c % 1; col = np.abs(np.sin(np.pi * u)) ** .7; st = np.abs(np.sin(np.pi * ((y * r * 2 + np.abs(u - .5) * .9) % 1))) ** .8; h = col * (.65 + .35 * st) if not rib else np.clip(np.abs(np.sin(np.pi * u)) * 1.25, 0, 1) ** .8 * (.92 + .08 * np.abs(np.sin(np.pi * y * 40)))
    return h
def nmap(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1)[..., None]; return Image.fromarray(((n * .5 + .5) * 255).astype('u1'))
def tint(h, c, lo): f = np.random.RandomState(1).normal(0, .018, h.shape); return Image.fromarray((np.array(c) * (lo + (1.06 - lo) * h + f)[..., None]).clip(0, 255).astype('u1'))
KNIT, SOCK = [218, 142, 118], [222, 214, 203]
SK, skuv = atlas(skin())
def jpg(im, q=86): b = io.BytesIO(); im.convert('RGB').save(b, 'JPEG', quality=q, optimize=True, subsampling=0 if q > 88 else 2); return 'image/jpeg', b.getvalue()
def png(im): b = io.BytesIO(); im.save(b, 'WEBP', quality=82, alpha_quality=90, method=6); return 'image/webp', b.getvalue()
def alpha(f, s): im = Image.open(TEX + f).convert('RGBA'); return im.resize((s, s), Image.LANCZOS)
hk, hr = knitmap(0), knitmap(1)
TEXS = {'skin': jpg(SK, 90), 'eye': jpg(eye()), 'hair': png(hair()), 'lash': png(alpha('eyelashes_eyelashes02.png', 512)), 'jeans': jpg(denim(), 84), 'knit': jpg(tint(hk, KNIT, .80), 80), 'knitN': jpg(nmap(hk, 1.0), 85), 'rib': jpg(tint(hr, KNIT, .62), 80), 'ribN': jpg(nmap(hr, 2.2), 85), 'sock': jpg(tint(hk, SOCK, .93).resize((128, 128)), 80)}

# ───────── 7. 부품 모으기 (여기까지는 +z가 앞, 저장할 때 -z가 앞이 되게 돌려요)
parts = {}
def add(mat, P, T, U, Wt, P2=None, triuv=None, N=None):   # triuv: 삼각형 꼭짓점마다의 UV
    N = normals(P, T) if N is None else N; k = np.concatenate([T.reshape(-1, 1), np.round(triuv.reshape(-1, 2) * 8192).astype(int)], 1); uq, inv = np.unique(k, axis=0, return_inverse=True); i = uq[:, 0]
    parts.setdefault(mat, []).append((P[i], N[i], uq[:, 1:] / 8192, Wt[i], inv.reshape(-1, 3), (P2 if P2 is not None else P)[i] - P[i]))
ft = V[:, 1] < .20; hidden = np.zeros(len(V), bool); hidden[a['deleteVerts']] = True
wrist_ = np.zeros(len(V), bool)
for s in ('.L', '.R'): wrist_ |= ((V - J['wrist' + s])[:, 1] < .06) & (np.sign(V[:, 0]) == np.sign(J['wrist' + s][0])) & (armW + hand > .5)
see = body & ~((V[Fq][:, :, 1] < 1.0) & (hand[Fq] < .3) & ~wrist_[Fq]).all(1) & ~(inn & ~wrist_)[Fq].all(1); inn2 = (V[:, 1] > .8) & (hand < .2) & ~wrist_ & ~collar & (neck < .5) & (V[:, 1] < nk[1] - .02); see &= ~inn2[Fq].all(1); see |= body & ((V[Fq][:, :, 1] > nk[1] - .055) & (np.hypot(V[Fq][:, :, 0], V[Fq][:, :, 2] - nk[2]) < .085)).all(1)   # 목둘레 안쪽
for a_ in (V, Vs):   # 입꼬리의 뾰족한 주름을 펴요
    k = np.clip(1.6 - np.linalg.norm(np.stack([np.abs(V[:NB, 0]) - CORN[0], V[:NB, 1] - CORN[1], V[:NB, 2] - CORN[2]], 1), axis=1) / .0055, 0, 1); a_[:NB] = smooth(a_[:NB], Fq[body], 2, .5, 1 - k)
ear = (np.abs(V[:, 0]) > .054) & (V[:, 1] > J['head'][1] - .08) & (V[:, 2] < J['head'][2] + .03)   # 머리카락 밖으로 귀가 삐져나오지 않게
for a_ in (V, Vs): a_[ear, 0] = np.sign(a_[ear, 0]) * (.054 + (np.abs(a_[ear, 0]) - .054) * .05)
for a_ in (V, Vs):   # 귀를 눌러 생긴 턱선의 각을 둥글게
    k = np.clip(1.6 - np.linalg.norm(V[:NB] - [0, 1.4275, .131], axis=1) / .013, 0, 1); a_[:NB] = smooth(a_[:NB], Fq[body], 5, .5, 1 - k)
    y = a_[:NB, 1]; a_[:NB, 0] *= 1 + .20 * np.exp(-((y - 1.452) / .017) ** 2) * ss(.024, .044, np.abs(a_[:NB, 0])) * ss(-.01, .02, a_[:NB, 2])   # 광대에서 턱까지 갸름한 달걀형
    k = np.clip(1.5 - np.linalg.norm((np.stack([np.abs(V[:NB, 0]), V[:NB, 1], V[:NB, 2]], 1) - [.054, 1.476, J['head'][2] + .01]) / [.02, .05, .045], axis=1), 0, 1); a_[:NB] = smooth(a_[:NB], Fq[body], 14, .5, 1 - k)
T = q2t(Fq[see]); add('skin', V, T, None, W @ MAP, Vs, skuv(UV, q2t(Fu[see])), normals(V, q2t(Fq[body])))
def hairshape(p):   # 정수리를 둥글게, 길이는 어깨 아래까지, 니트 밖으로
    from scipy.spatial import cKDTree
    p = p.copy(); y = p[:, 1]; p[:, 0] *= 1 + .16 * np.exp(-((y - 1.578) / .035) ** 2) + .22 * ss(1.575, 1.612, y) - .06 * ss(1.50, 1.40, y) - .17 * np.exp(-((y - 1.463) / .045) ** 2) * ss(-.01, .05, p[:, 2]); p[:, 1] = np.where(y < 1.34, 1.34 - (1.34 - y) * .52, y)
    d, i = cKDTree(S).query(p); o = ((p - S[i]) * Sn[i]).sum(1); k = (p[:, 1] < 1.42); push = np.clip(np.maximum(o, .009 + .35 * o) - o, 0, .05) * k * (d < .06); g = np.where((p[:, 2:] < .02), Sn[i] * .3 + [0, 0, -.7], Sn[i]); g /= np.linalg.norm(g, axis=1)[:, None]; return p + g * push[:, None]
for mat, f in (('eye', 'proxies/eyes_high-poly.pack'), ('lash', 'proxies/eyelashes_eyelashes02.pack'), ('hair', 'proxies/hair_long01.pack')):
    b_, p, w = worn(f); w = w @ MAP; q_, u_, uv_ = quads(b_); T, U = q2t(q_), q2t(u_); p2 = worn(f, v0 + shut)[1] if mat == 'lash' else None
    if mat == 'eye': k = (uv_[U][:, :, 0] > .88).all(1) & (uv_[U][:, :, 1] < .14).all(1); T, U = T[~k], U[~k]   # 투명한 각막 껍질은 뺌
    if mat == 'hair':
        p = hairshape(p); hc = J['head'] + [0, .075, .0]; N = p - np.where(p[:, 1:2] > hc[1], hc, np.stack([p[:, 0] * 0, p[:, 1] - .01, p[:, 0] * 0 + hc[2]], 1)); N /= np.linalg.norm(N, axis=1)[:, None]
        y = p[:, 1]; lo_ = ss(1.44, 1.30, y); h = ss(J['head'][1] + .04, J['head'][1] - .12, y) * .55; from scipy.spatial import cKDTree; w = np.zeros((len(p), 14)); lo_ = lo_ * .9; near = wS[cKDTree(S).query(p)[1]]; core = near[:, [BI['hips'], BI['chest']]]; core = np.where(core.sum(1, keepdims=True) > .05, core, [0, 1]); core /= core.sum(1, keepdims=True); w[:, BI['hips']] = lo_ * core[:, 0]; w[:, BI['chest']] = lo_ * core[:, 1]; w[:, BI['pony']] = (1 - lo_) * h; w[:, BI['head']] = 1 - w.sum(1)   # 끝은 등을 따라, 중간은 찰랑이게
        add(mat, p, T, None, w, p2, uv_[U], N); continue
    if mat == 'lash':   # 위 속눈썹만, 짧고 가지런하게
        k = p[T][:, :, 1].mean(1) > J['eye.L'][1] - .0005; T, U = T[k], U[k]
        from scipy.spatial import cKDTree
        c = RIM[0][2]; c = np.concatenate([c, c * [-1, 1, 1]]); i = cKDTree(c).query(p)[1]; dp = p2 - p; p = c[i] + (p - c[i]) * .62; p2 = p + dp
    add(mat, p, T, None, w, p2, uv_[U])
ut = juv[q2t(ju)]; ut = np.stack([ut[..., 0] * 2048 / 1450, 1 - ((1 - ut[..., 1]) * 2048 - 900) / 1148], -1); T = q2t(jq); keep = (pj[T][:, :, 1].min(1) < .93); jw = wj @ MAP; add('jeans', pj, T[keep], None, jw, None, ut[keep])
# 니트 UV: 몸통은 둘레와 높이, 소매는 팔 둘레와 길이 (1 = 12칸 무늬 한 장, 7.2cm)
T = q2t(q); fa = aw[T].mean(1); side = np.sign(S[T][:, :, 0].mean(1)); tu = np.zeros((len(T), 3, 2)); TILE = .072
def cyl(P3, c, d, r): z = np.array([0, 0, 1.]) - d * d[2]; z /= np.linalg.norm(z); x = np.cross(d, z); o = P3 - c; t = np.arctan2(o @ x, o @ z); t = np.where(t - t[:, :1] > np.pi, t - 2 * np.pi, np.where(t - t[:, :1] < -np.pi, t + 2 * np.pi, t)); return np.stack([t * round(2 * np.pi * r / TILE) / (2 * np.pi), (o @ d) / TILE], -1)
for sel, c, d, r in ((fa <= .5, np.array([0, 1., 0]), np.array([0, 1., 0]), .15), ((fa > .5) & (side > 0), J['upperarm01.L'], J['upperarm01.L'] - J['wrist.L'], .055), ((fa > .5) & (side < 0), J['upperarm01.R'], J['upperarm01.R'] - J['wrist.R'], .055)): tu[sel] = cyl(S[T[sel]], c, d / np.linalg.norm(d), r)
tu -= np.floor(tu.mean(1, keepdims=True).min(0)); add('knit', S, T, None, wS, None, tu, Sn)
for Pp, T, Uu, Ww in RIB: add('rib', Pp, T, None, Ww, None, Uu[T])
# 양말: 발가락을 둥글게 뭉갠 발
from scipy.spatial import ConvexHull
sq = Fq[body & (V[Fq][:, :, 1] < .19).all(1)]; TOE = J['toe2-1.L'][2]; sq = sq[~(V[sq][:, :, 2] > TOE - .004).all(1)]; su, sv = np.unique(sq, return_inverse=True); sq = sv.reshape(-1, 4); T = q2t(sq); Sp = smooth(V[su], sq, 6); Sn2 = normals(Sp, T); Sp = Sp + Sn2 * (.0035 - .0095 * np.clip((Sp[:, 1] - .065) / .035, 0, 1))[:, None]   # 바지 속으로 들어가는 목 부분은 얇게
suv = lambda P_: np.stack([P_[..., 0] / .05, (P_[..., 2] + P_[..., 1]) / .05], -1); add('sock', Sp, T, None, W[su] @ MAP, None, suv(Sp[T]), Sn2)
for s in ('.L', '.R'):
    f = V[:NB][(np.sign(V[:NB, 0]) == np.sign(J['foot' + s][0])) & (V[:NB, 2] > TOE - .045) & (V[:NB, 1] < .10)]; h = ConvexHull(f); c = f.mean(0); nu, nv = 28, 15; a1, a2 = np.meshgrid(np.arange(nu + 1) / nu * 2 * np.pi, np.linspace(0, np.pi, nv)); d = np.stack([np.sin(a2) * np.sin(a1), np.sin(a2) * np.cos(a1), np.cos(a2)], -1).reshape(-1, 3) * [1, .45, 1.1]; d /= np.linalg.norm(d, axis=1)[:, None]
    den = d @ h.equations[:, :3].T; dist = -(h.equations[:, :3] @ c + h.equations[:, 3]); P_ = c + d * np.where(den > 1e-6, dist / np.maximum(den, 1e-6), 9).min(1)[:, None]; i, j = np.meshgrid(np.arange(nu), np.arange(nv - 1)); a_ = (j * (nu + 1) + i).ravel(); T = q2t(np.stack([a_, a_ + nu + 1, a_ + nu + 2, a_ + 1], 1))
    g = weld(P_, T); Pw = np.zeros((g.max() + 1, 3)); Pw[g] = P_; Pw = smooth(Pw, g[T], 3, .4); P_ = Pw[g]; T = T[(g[T[:, 0]] != g[T[:, 1]]) & (g[T[:, 1]] != g[T[:, 2]]) & (g[T[:, 0]] != g[T[:, 2]])]; T = T if ((np.cross(P_[T[:, 1]] - P_[T[:, 0]], P_[T[:, 2]] - P_[T[:, 0]]) * (P_[T[:, 0]] - c)).sum() > 0) else T[:, ::-1]
    n = normals(P_, T); P_ = P_ + n * .0042; w = np.zeros((len(P_), 14)); w[:, BI['foot' + s[1]]] = 1; add('sock', P_, T, None, w, None, suv(P_[T]), n)

# ───────── 8. 저장 (MSP2: 자리 int16, 법선 int8, UV float32→int16 배율, 뼈 4개, 눈 깜빡임 차이, 그림 포함)
flip = np.array([-1, 1, -1.]); buf = bytearray()
def store(b):
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(b); return o
Hh = {'bones': [[n, p, [round(float(c), 5) for c in np.array(v) * flip]] for n, p, v in BONES], 'dim': {k: round(float(v), 5) for k, v in DIM.items()}, 'parts': [], 'tex': {}}; lo, hi, ntri = np.full(3, 9.), np.full(3, -9.), {}
for mat, gs in parts.items():
    off = np.cumsum([0] + [len(g[0]) for g in gs]); P, N, U, Wt, D = [np.concatenate([g[i] for g in gs]) for i in (0, 1, 2, 3, 5)]; T = np.concatenate([g[4] + o for g, o in zip(gs, off)]); P, N, D = P * flip, N * flip, D * flip; assert len(P) < 65536 and np.isfinite(P).all()
    top = np.argsort(-Wt, axis=1)[:, :4]; w = np.take_along_axis(Wt, top, 1); w = w / w.sum(1, keepdims=True); wi = np.round(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1); s = float(np.abs(P).max()); us = float(np.abs(U).max()); ds = float(np.abs(D).max()); ntri[mat] = len(T); lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0))
    p = {'m': mat, 'nv': len(P), 'ni': T.size, 's': s, 'us': us, 'P': store(np.round(P / s * 32767).astype('<i2').tobytes()), 'N': store(np.round(N * 127).astype('i1').tobytes()), 'U': store(np.round(U / us * 32767).astype('<i2').tobytes()), 'J': store(top.astype('u1').tobytes()), 'W': store(wi.astype('u1').tobytes()), 'I': store(T.astype('<u2').tobytes())}
    if ds > 1e-5: p['ds'] = ds; p['D'] = store(np.round(D / ds * 127).astype('i1').tobytes())
    Hh['parts'].append(p)
geo = len(buf)
for k, (mime, b) in TEXS.items(): Hh['tex'][k] = [mime, store(b), len(b)]
h = json.dumps(Hh, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(OUT, 'wb').write(b'MSP2' + np.uint32(len(h)).tobytes() + h + bytes(buf))
print('크기(m)', lo.round(3), hi.round(3), '삼각형', ntri, sum(ntri.values()), 'KB 모양', geo // 1024, '그림', {k: len(v[1]) // 1024 for k, v in TEXS.items()}, '전체', (len(h) + len(buf)) // 1024)
