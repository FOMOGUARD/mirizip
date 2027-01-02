# 꽃다발 손질: 송이 둘레에 따로 떠 있던 꽃잎을 송이에 붙이고, 작은 꽃을 키워 송이를 촘촘히 덮어요.
# Blender로 다시 만들지 않고 묶음 파일(kit*.bin) 안의 꼭짓점만 옮겨요. 점과 면의 수는 그대로예요.
#   python fix_flowers.py <사이트의 models 폴더>      (한 번만. 다시 돌리면 이미 손질한 묶음은 건너뛰어요)
import sys, json, gzip, numpy as np
GROW = 1.75
def parts_of(F, n):
    p = np.arange(n)
    def root(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    for a, b, c in F:
        for y in (b, c): p[root(a)] = root(y)
    return np.array([root(i) for i in range(n)])
for file, names in (('kit', ['dVase']), ('kit2', ['dWild']), ('kit3', ['kGreens'])):
    path = f'{sys.argv[1]}/{file}.bin'; b = bytearray(gzip.decompress(open(path, 'rb').read())); n = int(np.frombuffer(b[4:8], '<u4')[0]); head = json.loads(bytes(b[8:8 + n])); o = 8 + n; done = 0
    for name in names:
        for part in head[name]['p']:
            role, nv, ni, s, oP, oN = part[:6]
            if role != 'leaf': continue
            P = np.frombuffer(bytes(b[o + oP:o + oP + nv * 6]), '<i2').reshape(-1, 3) * s / 32767; N = np.frombuffer(bytes(b[o + oN:o + oN + nv * 3]), 'i1').reshape(-1, 3) / 127.; I = np.frombuffer(bytes(b[o + part[8]:o + part[8] + ni * 2]), '<u2').reshape(-1, 3)
            W = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel(); c = parts_of(W[I], W.max() + 1)[W]; ids, cnt = np.unique(c, return_counts=True); size = dict(zip(ids, cnt))
            heads = [P[c == k] for k in ids if size[k] == 60]; B = np.array([h.mean(0) for h in heads]); R = np.array([np.linalg.norm(h - h.mean(0), axis=1).max() for h in heads]); Q, M = P.copy(), N.copy(); rnd = np.random.default_rng(3)
            loose = [k for k in ids if size[k] == 4]
            if max(np.ptp(P[c == k], 0).max() for k in loose) > .0145: continue
            for k in ids:
                if size[k] not in (4, 16): continue
                i = c == k; m = P[i].mean(0); d = np.linalg.norm(B - m, axis=1) / R; j = int(d.argmin())
                if size[k] == 4: j = len(loose) and int(loose.index(k) % len(B)); u = rnd.normal(size=3); u[1] = abs(u[1]) * .8 - .1   # 떠 있던 꽃잎은 송이마다 고르게 나눠 붙여요
                else: u = m - B[j]
                u /= max(np.linalg.norm(u), 1e-6)
                if size[k] == 16: q = (P[i] - m) * GROW; top = (q @ u).max(); Q[i] = B[j] + u * (R[j] * 1.04 - top * .25) + q
                else:   # 납작한 꽃잎을 송이 겉면에 살짝 들리게 눕혀요
                    q = P[i] - m; _, _, v = np.linalg.svd(q); a = np.cross(u, v[0]); a /= max(np.linalg.norm(a), 1e-6); e = np.cross(u, a); Q[i] = B[j] + u * R[j] * 1.05 + (np.outer(q @ v[0], e) + np.outer(q @ v[1], a)) * GROW + np.outer(q @ v[0], u) * .5; M[i] = u
            s2 = float(np.abs(Q).max()); part[3] = round(s2, 6); b[o + oP:o + oP + nv * 6] = np.round(Q / part[3] * 32767).clip(-32767, 32767).astype('<i2').tobytes(); b[o + oN:o + oN + nv * 3] = np.round(M * 127).astype('i1').tobytes(); done += 1
    if not done: print(file, '이미 손질함'); continue
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); z = gzip.compress(b'MSK1' + np.uint32(len(h)).tobytes() + h + bytes(b[o:]), 9, mtime=0); open(path, 'wb').write(z); print(file, names, len(z) // 1024, 'KB')
