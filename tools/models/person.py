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
LID = .17   # 살짝 내려온 편안한 눈꺼풀
SHAPE = [(M + 'asian-female-young', 1), (M + 'universal-' + YA + 'averageweight', .45), (M + 'universal-' + YA + 'minweight', .55), (M + 'proportions/' + YA + 'averageweight-idealproportions', .45), (M + 'proportions/' + YA + 'minweight-idealproportions', .4),
  ('breast/' + YA + 'averageweight-mincup-averagefirmness', .9), ('torso/torso-scale-horiz-decr', .7),
  ('head/head-oval', .5), ('head/head-scale-horiz-decr', .75), ('head/head-scale-vert-decr', .25), ('chin/chin-width-decr', 1), ('chin/chin-bones-decr', .5), ('chin/chin-height-decr', .45), ('chin/chin-prominent-incr', .1), ('chin/chin-jaw-drop-decr', .3),
  *LR('cheek/*-cheek-bones-decr', .3), *LR('cheek/*-cheek-volume-incr', .1), *LR('eyes/*-eye-scale-incr', .5), (X + 'eye-left-closure', LID), (X + 'eye-right-closure', LID), *LR('eyes/*-eye-epicanthus-in', .4), *LR('eyes/*-eye-bag-decr', .5),
  ('eyebrows/eyebrows-angle-up', .25), ('nose/nose-scale-horiz-decr', .4), ('nose/nose-scale-vert-decr', .35), ('nose/nose-scale-depth-decr', .25), ('nose/nose-point-width-decr', .45), ('nose/nose-flaring-decr', .4), ('nose/nose-volume-decr', .2), ('nose/nose-hump-decr', .4),
  ('mouth/mouth-upperlip-volume-incr', .2), ('mouth/mouth-scale-horiz-decr', .4), ('mouth/mouth-angles-up', .25), ('mouth/mouth-trans-up', .2), (X + 'mouth-corner-puller', .32),
  ('neck/neck-scale-horiz-decr', .5), ('neck/neck-scale-depth-decr', .4), ('neck/neck-scale-vert-incr', .15), ('forehead/forehead-scale-vert-decr', .7)]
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
V = lbs(v0, W); SC = 1.606 / np.ptp(V[:NB, 1]); Y0 = V[:NB, 1].min() * SC - .004; put = lambda p: p * SC - [0, Y0, 0]
V = put(V); Vs = put(lbs(v0 + shut, W)); J = {n: put((G[n] @ Hd[n] + O[n])[None])[0] for n in G}
def worn(f, v=v0):
    a, p = proxy(f, v); r = a['refs'].reshape(-1, 3); w = np.abs(a['weights'].reshape(-1, 3)); w = (W[r] * w[..., None]).sum(1); w /= np.maximum(1e-9, w.sum(1))[:, None]; return a, put(lbs(p, w)), w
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
def skin():
    a = np.asarray(Image.open(TEX + 'skin_young_asian_female_bare.jpg').convert('RGB')).astype(float); im0 = a; Yy, Xx = np.mgrid[:2048, :2048].astype(float); C = 1061; bx = 1680   # 얼굴은 옆으로 누워 있어요 (이마가 왼쪽, C가 얼굴 가운데)
    g = lambda cx, cy, sx, sy: np.exp(-((Xx - cx) / sx) ** 2 - ((Yy - cy) / sy) ** 2)
    bl = soften(a, 22)
    for s in (-1, 1):
        k = (np.clip(g(bx, C + s * 66, 20, 60) * 1.5, 0, 1) * .75)[..., None]; a = a * (1 - k) + bl * k
        k = (g(1765, C + s * 108, 44, 44) * .45)[..., None]; a = a * (1 - k) + a * [1, .80, .79] * k      # 볼 홍조
        k = (g(1700, C + s * 76, 16, 46) * .28)[..., None]; a = a * (1 - k) + a * [.93, .80, .76] * k      # 눈두덩 음영
    r = np.clip((a[..., 0] - a[..., 1] - 58) / 34, 0, 1) * (g(1862, C, 46, 62) > .25); r = soften(r * 255, 2) / 255; lum = (a @ [.3, .59, .11])[..., None] / 150; k = (r * .62)[..., None]; a = a * (1 - k) + np.array([206, 104, 100.]) * lum ** .8 * k   # 입술
    a = a * [1.0, .975, .945]; im = Image.fromarray(a.clip(0, 255).astype('u1')); n = 4; x0, y0, w, h = 1600, 900, 160, 330; lay = Image.new('L', (w * n, h * n)); d = ImageDraw.Draw(lay); R = np.random.RandomState(7)
    for s in (-1, 1):   # 완만한 일자 눈썹을 한 올씩
        for _ in range(900):
            t = R.rand() ** .9; hf = 10.5 * (.42 + .58 * min(1, t / .22)) * (1 if t < .55 else 1 - (t - .55) / .45 * .8) / 2; e = R.uniform(-1, 1); yy = C + s * (27 + t * 82); xx = bx + 4 - 3 * np.sin(min(1, t / .6) * np.pi / 2) + (max(0, t - .62) / .38) ** 1.5 * 4 + e * hf
            l = R.uniform(7, 12); dy = s * l * (.45 + .55 * t); dx = -l * .75 * (1 - t) ** 1.2 + (.35 * l * t if t > .7 else 0) - e * 2; f = lambda px, py: ((px - x0) * n, (py - y0) * n)
            d.line([f(xx, yy), f(xx + dx * .55, yy + dy * .55), f(xx + dx, yy + dy)], fill=int(R.uniform(150, 245) * (.62 if t < .12 else 1)), width=int(R.choice([3, 4, 5])))
    lay = lay.filter(ImageFilter.GaussianBlur(3)).resize((w, h), Image.LANCZOS); im.paste(Image.new('RGB', (w, h), (40, 27, 23)), (x0, y0), lay.point(lambda v: int(v * .97)))
    return im
CROP = [((1300, 350, 2048, 1750), 1.), ((730, 1630, 1580, 2040), .55), ((380, 20, 1180, 480), .35)]   # 쓰는 곳만 모아요: 머리, 손, 목 아래
def atlas(im):
    w = 748; hs = [round((c[3] - c[1]) * s) for c, s in CROP]; out = Image.new('RGB', (w, sum(hs)), (214, 170, 140)); y = 0; tr = []
    for (c, s), h in zip(CROP, hs): out.paste(im.crop(c).resize((round((c[2] - c[0]) * s), h), Image.LANCZOS), (0, y)); tr.append((c, s, y)); y += h
    def uv(U, tri):   # 삼각형마다 어느 조각인지
        px = np.stack([U[:, 0] * 2048, (1 - U[:, 1]) * 2048], 1); r = np.full((*tri.shape, 2), np.nan)
        for c, s, y0 in tr: t = px[tri]; hit = ((t >= np.array(c[:2]) - 3) & (t <= np.array(c[2:]) + 3)).all((1, 2)) & np.isnan(r[:, 0, 0]); r[hit] = (t[hit] - c[:2]) * s + [0, y0]
        lost = np.isnan(r[:, 0, 0]); print('피부 그림에서 빠진 삼각형', lost.sum(), '/', len(tri)); r[lost] = [60, tr[2][2] + 80]; return np.stack([r[..., 0] / w, 1 - r[..., 1] / out.size[1]], -1)
    return out, uv
def eye():
    e = np.asarray(Image.open(TEX + 'eyes_blackbrown.png').convert('RGB')).astype(float).copy(); Yy, Xx = np.mgrid[:1024, :1024]; rn = np.random.RandomState(3).rand(400)
    for cx, cy in ((722, 316), (296, 741)):
        r = np.hypot(Xx - cx, Yy - cy) / 120; t = np.arctan2(Yy - cy, Xx - cx); st = np.interp((t + np.pi) / (2 * np.pi) * 399, np.arange(400), rn)
        c = np.stack([58 + 34 * st, 34 + 20 * st, 22 + 12 * st], -1) * (1.15 - .55 * np.clip((r - .55) / .45, 0, 1) ** 2)[..., None] * (1 + .45 * np.clip((Yy - cy) / 120, 0, 1))[..., None] * np.clip((r - .40) / .10, .04, 1)[..., None]; k = np.clip((1.02 - r) / .07, 0, 1)[..., None]; e = e * (1 - k) + c * k
    return Image.fromarray(e.clip(0, 255).astype('u1')).resize((512, 512), Image.LANCZOS)
def hair():
    im = Image.open(TEX + 'hair_toigo_curled_under_bob.png').convert('RGBA'); a = np.asarray(im).astype(float); L = a[..., :3] @ [.3, .59, .11]; m = a[..., 3] > 128; L = np.clip(L / np.percentile(L[m], 60), 0, 2.6) ** .95; o = a.copy(); o[..., :3] = (np.array([47, 34, 29.]) * L[..., None]).clip(0, 255)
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
ear = (np.abs(V[:, 0]) > .062) & (V[:, 1] > J['head'][1] - .08) & (V[:, 2] < J['head'][2] + .03)   # 머리카락 밖으로 귀가 삐져나오지 않게
for a_ in (V, Vs): a_[ear, 0] = np.sign(a_[ear, 0]) * (.062 + (np.abs(a_[ear, 0]) - .062) * .25)
T = q2t(Fq[see]); add('skin', V, T, None, W @ MAP, Vs, skuv(UV, q2t(Fu[see])), normals(V, q2t(Fq[body])))
for mat, f in (('eye', 'proxies/eyes_high-poly.pack'), ('lash', 'proxies/eyelashes_eyelashes02.pack'), ('hair', 'proxies/hair_toigo_curled_under_bob.pack')):
    b_, p, w = worn(f); w = w @ MAP; q_, u_, uv_ = quads(b_); T, U = q2t(q_), q2t(u_); p2 = worn(f, v0 + shut)[1] if mat == 'lash' else None
    if mat == 'eye': k = (uv_[U][:, :, 0] > .88).all(1) & (uv_[U][:, :, 1] < .14).all(1); T, U = T[~k], U[~k]   # 투명한 각막 껍질은 뺌
    if mat == 'hair':
        c = BONES[2][2][2]; fy = J['head'][1] + .055; an = .13 * np.clip((p[:, 2] - c - .01) / .06, 0, 1) * np.clip((p[:, 1] - fy) / .05, 0, 1); o_ = p[:, 1:] - [fy, c]; gr = 1 + .30 * an; p[:, 1], p[:, 2] = fy + (o_[:, 0] * np.cos(an) - o_[:, 1] * np.sin(an)) * gr, c + (o_[:, 0] * np.sin(an) + o_[:, 1] * np.cos(an)) * gr; p[:, 0] *= .985;   # 앞머리 선을 살짝 내려 이마를 좁게
        p[:, 2] = np.where(p[:, 2] < c, c + (p[:, 2] - c) * .94, p[:, 2]); h = np.clip((J['head'][1] + .05 - p[:, 1]) / .15, 0, 1) ** 1.3 * .75; w = np.zeros((len(p), 14)); w[:, 2] = 1 - h; w[:, 3] = h   # 끝으로 갈수록 찰랑이게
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
