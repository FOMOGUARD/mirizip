# 천 질감 만들기: 리넨 짜임(linen), 고리 털 러그(loop), 굵은 뜨개(knit). 모두 수식으로 직접 만들어서 외부 그림이 없어요.
#   python tex.py <사이트의 models 폴더>
# <이름>.webp = 밝기(고랑은 어둡게), <이름>-n.webp = 요철 방향. 사방으로 이어 붙일 수 있어요.
import sys, numpy as np
from PIL import Image
out = sys.argv[1]; N = 512; rs = np.random.default_rng(7); y, x = np.mgrid[0:N, 0:N] / N
def smooth(sx, sy=None, seed=0):   # 이어지는 부드러운 잡음 (평균 0, 표준편차 1). sx, sy = 번지는 정도(그림 폭 대비)
    sy = sy or sx; f = np.fft.fftfreq(N); g = np.exp(-2 * np.pi ** 2 * ((f[None] * sx * N) ** 2 + (f[:, None] * sy * N) ** 2)); a = np.fft.ifft2(np.fft.fft2(np.random.default_rng(seed).normal(size=(N, N))) * g).real; return (a - a.mean()) / a.std()
def save(n, h, depth, lo, mott=0, rep_m=1, seed=3):   # h: 0~1 높이, depth: 실제 높이(m), rep_m: 그림 한 장의 폭(m)
    k = depth / (rep_m / N); gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * k; nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); im = np.stack([-gx * nz, gy * nz, nz], 2)
    Image.fromarray(((im * .5 + .5) * 255).round().astype('u1')).save(f'{out}/{n}-n.webp', quality=82, method=6)
    a = lo + (1 - lo) * np.clip(h, 0, 1) ** .8 + mott * smooth(.06, seed=seed) + mott * .6 * smooth(.02, seed=seed + 1); a = np.clip(a / a.mean() * .93, 0, 1); Image.fromarray((a * 255).astype('u1')).convert('RGB').save(f'{out}/{n}.webp', quality=78, method=6)
# 리넨: 굵기가 들쭉날쭉한 실을 한 올씩 엇갈려 짠 천
c = 44; u, v = x * c + .10 * smooth(.004, .05, 1), y * c + .10 * smooth(.05, .004, 2); i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j; odd = (i + j) % 2
warp = np.sin(np.pi * fu) ** .7 * (.62 + .38 * np.where(odd == 0, np.sin(np.pi * fv), -np.sin(np.pi * fv) * .8)); weft = np.sin(np.pi * fv) ** .7 * (.62 + .38 * np.where(odd == 1, np.sin(np.pi * fu), -np.sin(np.pi * fu) * .8))
h = np.maximum(warp, weft); slub = .10 * smooth(.0035, .09, 5) + .10 * smooth(.09, .0035, 6); h = np.clip(h * .9 + slub, 0, 1.15) / 1.15; save('linen', h, .0016, .84, .006, .2)
# 고리 털 러그: 손으로 박은 듯 방향과 크기가 제각각인 통통한 고리. 구멍 난 자리가 되풀이되어 보이지 않게 바닥 높이를 받쳐요
h = np.zeros((N, N)); nx, ny = 27, 33
for r in range(ny):
    for q in range(nx):
        cx = (q + .5 * (r % 2) + rs.normal(0, .16)) / nx; cy = (r + .5 + rs.normal(0, .14)) / ny; a = rs.normal(0, .8); sx, sy = .84 / nx * rs.uniform(.9, 1.2), .60 / ny * rs.uniform(.9, 1.15); dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5; p, s = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a); d = (p / sx) ** 2 + (s / sy) ** 2
        h = np.maximum(h, np.sqrt(np.clip(1 - d, 0, 1)) * rs.uniform(.66, 1))
h = np.maximum(h, .36); save('loop', h, .010, .64, .004, .5)
# 굵은 뜨개: V자로 이어지는 코
cx, cy = 12, 16; u = x * cx; i = np.floor(u); f = u - i; side = np.where(f < .5, -1, 1); g = np.abs(f - .5) * 2; v = y * cy + g * .62; fv = v - np.floor(v)
h = np.sqrt(np.clip(1 - ((g - .5) / .52) ** 2, 0, 1)) * np.sqrt(np.clip(1 - ((fv - .5) / .56) ** 2, 0, 1)); h = np.clip(h + .05 * smooth(.004, seed=9), 0, 1); save('knit', h, .008, .66, .008, .3)
