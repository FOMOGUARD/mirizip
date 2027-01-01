# kit.py가 만든 모델들을 models/kit.bin 하나로 묶고, 질감 그림을 만들어요.
#   python pack.py <npz 폴더> <사이트의 models 폴더> [Poly Haven 질감 폴더(oak.png, carpet.png)]
# 파일은 gzip으로 압축돼 있어요(받는 양이 40%쯤 줄어요). 푼 내용: 'MSK1' + 머리글 길이(4바이트) + 머리글 JSON + 데이터. 위치 int16, 법선 int8, 질감 좌표 int16, 색 uint8, 면 uint16.
import sys, json, glob, os, gzip, numpy as np
src, out = sys.argv[1], sys.argv[2]; FILE = 'kit' + (src.rstrip('/')[-1] if src.rstrip('/')[-1] in '23' else '') + '.bin';   # <npz>2 폴더는 kit2.bin, <npz>3 폴더는 kit3.bin으로 os.makedirs(out, exist_ok=True)
buf, head = bytearray(), {}
def put(a):
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); return o
nt = 0
for f in sorted(glob.glob(src + '/*.npz')):
    z = np.load(f); name = os.path.basename(f)[:-4]; parts = []
    for r in [k[:-2] for k in z.files if k.endswith('.P')]:
        P, N, U, C, I = [z[r + '.' + k] for k in 'PNUCI']; P = P[:, [0, 2, 1]] * [1, 1, -1]; N = N[:, [0, 2, 1]] * [1, 1, -1]   # Blender(위=z) → 화면(위=y)
        flat = not ('wood' in r or 'fab' in r or r in ('knit', 'check', 'checkb', 'Trug', 'Tfront', 'screen'))   # 무늬 없는 재질은 질감 좌표를 빼고, 같은 점을 합쳐 크기를 줄여요
        if flat: k = np.round(np.concatenate([P * 2e4, N * 60, C * 128], 1)).astype('i8'); _, u, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); P, N, C, I = P[u], N[u], C[u], inv.ravel()[I]
        s = float(np.abs(P).max()) or 1; tri = I.reshape(-1, 3); a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]; tri = tri[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
        N = N / np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]; assert len(P) < 65536; nt += len(tri)
        parts.append([r, len(P), len(tri) * 3, round(s, 6), put(np.round(P / s * 32767).astype('<i2')), put(np.round(N * 127).astype('i1')), -1 if flat else put(np.round(np.clip(U, -8, 8) * 4095).astype('<i2')), put(np.round(np.clip(C, 0, 1) ** .5 * 255).astype('u1')), put(tri.astype('<u2'))])
    head[name] = {'d': [round(float(v), 4) for v in z['dims']], 'p': parts}
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(f'{out}/{FILE}', 'wb').write(gzip.compress(b'MSK1' + np.uint32(len(h)).tobytes() + h + bytes(buf), 9, mtime=0)); print(len(head), 'models', nt, 'tris', os.path.getsize(f'{out}/{FILE}') // 1024, 'KB')
if len(sys.argv) > 3:   # 색을 입힐 수 있게 밝은 회색조에 가까운 질감으로 바꿔요
    from PIL import Image
    for n, keep, con, size, q in (('oak', .5, 1.15, 512, 80), ('carpet', .1, 1.1, 512, 72)):
        im = Image.open(f'{sys.argv[3]}/{n}.png').convert('RGB'); im = im.rotate(90, expand=True) if n == 'oak' else im   # 나뭇결이 가로로
        a = np.asarray(im.resize((size, size), Image.LANCZOS), float) / 255; a = a / a.mean((0, 1)); g = a.mean(2, keepdims=True); a = 1 + (g - 1) * con + (a - g) * keep
        Image.fromarray((np.clip(a * .88, 0, 1) * 255).astype('u1')).save(f'{out}/{n}.jpg', quality=q); print(n, os.path.getsize(f'{out}/{n}.jpg') // 1024, 'KB')
