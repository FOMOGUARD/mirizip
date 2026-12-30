# photo.py가 만든 정밀 모델을 하나씩 압축해 models/photo/<이름>.bin으로 저장해요. 사진을 찍을 때 필요한 것만 받아요.
#   python pack_photo.py <npz 폴더> <사이트의 models 폴더>
# 형식은 kit.bin과 같고(MSK1), gzip으로 압축돼 있어요. 꼭짓점이 많은 부품은 65,535개보다 작게 나눠요.
import sys, json, glob, os, gzip, numpy as np
src, out = sys.argv[1], sys.argv[2] + '/photo'; os.makedirs(out, exist_ok=True); total = 0
for f in sorted(glob.glob(src + '/*.npz')):
    z = np.load(f); name = os.path.basename(f)[:-4]; buf = bytearray(); parts = []; nt = 0
    def put(a):
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(a.tobytes()); return o
    for r in [k[:-2] for k in z.files if k.endswith('.P')]:
        P, N, U, C, I = [z[r + '.' + k] for k in 'PNUCI']; P = P[:, [0, 2, 1]] * [1, 1, -1]; N = N[:, [0, 2, 1]] * [1, 1, -1]; tri = I.reshape(-1, 3); a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]; tri = tri[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-11]
        N = N / np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]
        for k in range(0, len(tri), 21000):
            u, inv = np.unique(tri[k:k + 21000], return_inverse=True); t = inv.reshape(-1, 3); p, n, uv, cc = P[u], N[u], U[u], C[u]; s = float(np.abs(p).max()) or 1; nt += len(t); lim = 8 if r != 'phleaf' else 8
            parts.append([r, len(p), len(t) * 3, round(s, 6), put(np.round(p / s * 32767).astype('<i2')), put(np.round(n * 127).astype('i1')), put(np.round(np.clip(uv, -lim, lim) * 4095).astype('<i2')), put(np.round(np.clip(cc, 0, 1) ** .5 * 255).astype('u1')), put(t.astype('<u2'))])
    h = json.dumps({name: {'d': [round(float(v), 4) for v in z['dims']], 'p': parts}}, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    g = gzip.compress(b'MSK1' + np.uint32(len(h)).tobytes() + h + bytes(buf), 9, mtime=0); open(f'{out}/{name}.bin', 'wb').write(g); total += len(g); print(name, nt, 'tris', len(g) // 1024, 'KB')
print('total', total // 1024, 'KB')
