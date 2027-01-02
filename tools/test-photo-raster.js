// node tools/test-photo-raster.js
// 기본 실사 사진은 패스 트레이싱이 아니라 고품질 래스터여야 한다.
const assert = require('node:assert');
const fs = require('node:fs');
const viewer = fs.readFileSync(new URL('../js/viewer.js', 'file://' + __filename), 'utf8');
const html = fs.readFileSync(new URL('../viewer.html', 'file://' + __filename), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('사진 버튼 기본값은 래스터 openPhoto다', () => {
  assert.match(viewer, /\$\('shotBtn'\)\.onclick = openPhoto;/);
  assert.doesNotMatch(viewer, /\$\('shotBtn'\)\.onclick = openPathtrace;/);
});
t('슈퍼샘플링 고해상도 후 다운스케일한다', () => {
  assert.match(viewer, /renderW: 2560, renderH: 1920, outW: 1920, outH: 1440/);
  assert.match(viewer, /imageSmoothingQuality = 'high'/);
});
t('소프트 섀도·환경 반사·ACES 톤매핑을 적용한다', () => {
  assert.match(viewer, /PCFSoftShadowMap/);
  assert.match(viewer, /shadow: 4096/);
  assert.match(viewer, /PMREMGenerator/);
  assert.match(viewer, /scene\.environment = photoEnvRT\.texture/);
  assert.match(viewer, /ACESFilmicToneMapping/);
  assert.match(viewer, /outputEncoding = THREE\.sRGBEncoding/);
});
t('같은 장면 재질을 써서 색 변환 없이 찍고 윤곽선은 숨긴다', () => {
  assert.match(viewer, /o\.isLine \|\| o\.isLineSegments/);
  assert.doesNotMatch(viewer.slice(viewer.indexOf('async function makeRasterPhoto'), viewer.indexOf('async function saveRasterPhoto')), /toJSON|ObjectLoader|convertLinearToSRGB/);
});
t('오래 걸리는 사진: 알기 쉬운 이름, 진행률, 그만두기, 실패해도 먼저 찍은 사진은 남는다', () => {
  assert.match(viewer, />고화질 변환<\/button>/);
  assert.doesNotMatch(viewer, /빛 반사 렌더로 다시/);
  assert.match(viewer, /async function photonLights/);
  assert.match(viewer, /more\.textContent = '그만두기'/);
  assert.match(viewer, /maxMs: 200000/);
  assert.match(html, /보고 있는 화면 그대로 사진으로/);
});
t('촬영 후 카메라·조명·크기를 복원한다', () => {
  assert.match(viewer, /camera\.position\.copy\(prev\.camPos\)/);
  assert.match(viewer, /renderer\.setSize\(prev\.w, prev\.h, false\)/);
  assert.match(viewer, /scene\.environment = prev\.environment/);
});
t('여러 장 합치기: 빛마다 그림자, 색 보존 톤매핑, 자동 밝기, 실패하면 한 장 사진', () => {
  assert.match(viewer, /async function photoPasses/);
  assert.match(viewer, /l\.castShadow = true/);
  assert.match(viewer, /Khronos PBR Neutral/);
  assert.match(viewer, /P\.key \/ mid/);
  assert.match(viewer, /if \(!many\) \{\s*renderer\.setSize\(\.\.\.photoFrame\(PHOTO_PLAN\.renderW/);
  assert.doesNotMatch(viewer.slice(viewer.indexOf('async function photoPasses'), viewer.indexOf('async function makeRasterPhoto')), /fetch\(|XMLHttpRequest|sendBeacon/);
});
t('찍는 동안 시점을 멈추고, 닫으면 그만둔다', () => {
  assert.match(viewer, /if \(photoBusy\) \{ clock\.getDelta/);
  assert.match(viewer, /function closePhoto\(\) \{\s*photoStop = true/);
});
t('가구 걸림 빨간 표시가 사진 색을 틀지 않는다', () => {
  assert.match(viewer, /0xd92d20 \|\| m\.emissive\.getHex\(\) === 0x3b82f6/);
  assert.match(viewer, /baseEmissive/);
});
t('화면 그대로 찍기: 자동 구도 없음, 띠 없이 가운데 워터마크, 정밀 모델은 찍고 나서 원래대로, 고장 나면 다음엔 작게', () => {
  const pr = fs.readFileSync(new URL('../js/photo-real.js', 'file://' + __filename), 'utf8');
const shoot = viewer.slice(viewer.indexOf('async function photoSheet'), viewer.indexOf('async function saveRasterPhoto'));
  assert.doesNotMatch(viewer, /choosePhotoCamera|photoCamera/);
  assert.doesNotMatch(shoot, /camera\.fov = 5|예시 가구'/);
  assert.match(shoot, /camera\.aspect = prev\.w \/ prev\.h/);
  assert.match(shoot, /MJLogo\(g, OW \/ 2, OH \/ 2,/);
  assert.match(viewer, /photoPose = \{ pos: camera\.position\.clone\(\)/);
  assert.match(viewer, /if \(swap\) swap\.restore\(\)/);
  assert.match(viewer, /PHOTO_SIZES = \[\[3072, 2048\]/);
  for (const m of fs.readdirSync(new URL('../models/photo', 'file://' + __filename))) assert.match(m, /\.(bin|webp)$/);
  assert.doesNotMatch(pr, /https?:|XMLHttpRequest|sendBeacon/);
});
t('고화질 변환: 빛 길을 계산하는 엔진이 먼저, 안 되면 예전 방식, 전부 기기 안에서', () => {
  const tr = fs.readFileSync(new URL('../js/photo-trace.js', 'file://' + __filename), 'utf8');
  assert.match(viewer, /r = await tracePhoto\(onStep, onTile\)/); assert.match(viewer, /PHOTO_TRACE = \{ sizes: \[\[3072, 2048\].*maxMs: 100000/);
  assert.doesNotMatch(tr, /https?:|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.match(tr, /finally \{\s*if \(undress\) undress\(\)/);
});
t('사진 인화 안내: 멘트와 실제로 올라가는 %, 뒤로 가지 않아요', () => {
  assert.match(viewer, /사진을 인화중입니다/); assert.match(viewer, /pct = Math\.max\(pct, Math\.min\(\.99, k\)\)/); assert.match(viewer, /role="progressbar" aria-label="사진 인화"/);
});
// 상자 나무: 아무 삼각형이나 빠지지 않고, 잎 상자가 그 안의 삼각형을 모두 감싸야 해요
t('빛 길 계산용 상자 나무가 삼각형을 빠뜨리지 않는다', () => {
  const win = {}; new Function('window', 'document', 'performance', fs.readFileSync(new URL('../js/photo-trace.js', 'file://' + __filename), 'utf8'))(win, {}, { now: () => 0 });
  const N = 3000, tri = new Float32Array(N * 9); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const c = i % 10 ? [r() * 10, r() * 3, r() * 8] : [5, 1, 4]; for (let j = 0; j < 9; j++) tri[i * 9 + j] = c[j % 3] + (i % 10 ? r() * .2 : 0); }   // 열에 하나는 똑같은 자리에 겹쳐서
  const b = win.MJTrace.build(tri, N), seen = new Set(), st = [0]; assert.equal(new Set(b.idx).size, N); assert.ok(b.deep <= 31, '깊이 ' + b.deep);
  while (st.length) { const o = st.pop() * 8, q = b.nodes; if (q[o + 7] > 0) for (let i = q[o + 3]; i < q[o + 3] + q[o + 7]; i++) { const t3 = b.idx[i]; assert.ok(!seen.has(t3)); seen.add(t3); for (let j = 0; j < 9; j++) assert.ok(tri[t3 * 9 + j] >= q[o + j % 3] - 1e-6 && tri[t3 * 9 + j] <= q[o + 4 + j % 3] + 1e-6); } else st.push(q[o + 3], q[o + 3] + 1); }
  assert.equal(seen.size, N);
});
// 줄을 나눠 계산할 때 그림 밖으로 나가는 줄이 있으면 앞 줄이 한 번 더 더해져 밝은 띠가 생겨요
t('나눠 계산하는 줄이 그림을 빈틈도 겹침도 없이 덮는다', () => {
  const src = fs.readFileSync(new URL('../js/photo-trace.js', 'file://' + __filename), 'utf8'), m = src.match(/for \((let y0 = 0; y0 < s\.h; y0 \+= hh)\) \{ pass\(mt, s\.one, \[0, y0, s\.w, (Math\.min\(hh, s\.h - y0\))\]\)/); assert.ok(m);
  const rows = new Function('s', 'hh', `const o = []; for (${m[1]}) o.push([y0, ${m[2]}]); return o;`);
  for (const h of [13, 386, 818, 840, 1096]) for (let k = 1; k <= 24; k++) { let at = 0; for (const [y, z] of rows({ h }, Math.ceil(h / k))) { assert.equal(y, at); assert.ok(z > 0); at += z; } assert.equal(at, h); }
});
// 시간 한도에는 모델을 받고 준비하는 시간까지 들어가야 휴대폰에서 2분 안쪽에 끝나요
t('고화질 변환의 시간 한도는 누른 때부터 세고 2분을 넘지 않는다', () => {
  const ms = +viewer.match(/PHOTO_TRACE = \{[^\n]*?maxMs: (\d+)/)[1]; assert.ok(ms <= 120000, ms); assert.match(viewer, /PHOTO_TRACE\.maxMs - \(performance\.now\(\) - t0\)/);
});
// 꽃잎이 송이에서 떨어져 떠 있지 않아야 해요 (묶음을 다시 만든 뒤 fix_flowers.py를 빠뜨리면 여기서 걸려요)
t('꽃다발의 작은 꽃잎이 모두 송이에 붙어 있다', () => {
  for (const [file, name] of [['kit', 'dVase'], ['kit2', 'dWild'], ['kit3', 'kGreens']]) {
    const b = require('zlib').gunzipSync(fs.readFileSync(new URL(`../models/${file}.bin`, 'file://' + __filename))), h = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + h)), [, nv, ni, s, oP, , , , oI] = head[name].p.find(q => q[0] === 'leaf'), o = 8 + h;
    const P = Array.from({ length: nv }, (_, i) => [0, 1, 2].map(k => b.readInt16LE(o + oP + i * 6 + k * 2) * s / 32767)), ids = new Map(), W = P.map(q => { const k = q.map(v => v.toFixed(5)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }), up = [...ids.values()], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < ni; i += 3) { const t3 = [0, 1, 2].map(k => W[b.readUInt16LE(o + oI + (i + k) * 2)]); up[root(t3[1])] = root(t3[0]); up[root(t3[2])] = root(t3[0]); }
    const g = new Map(); P.forEach((q, i) => { const r = root(W[i]); if (!g.has(r)) g.set(r, []); g.get(r).push(q); });
    const mid = a => [0, 1, 2].map(k => a.reduce((x, q) => x + q[k], 0) / a.length), far = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), all = [...g.values()], heads = all.filter(a => a.length === 60).map(a => { const c = mid(a); return [c, Math.max(...a.map(q => far(q, c)))]; }), petals = all.filter(a => a.length === 4);
    assert.ok(heads.length > 10 && petals.length > 100, name); petals.forEach(a => { const c = mid(a); assert.ok(Math.min(...heads.map(([m, r]) => far(c, m) / r)) < 1.3, name + ' 떠 있는 꽃잎'); });
  }
});
console.log(`\n${n} tests passed`);
