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
  assert.match(viewer, /고화질로 다시 찍기 \(최대 4분\)/);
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
  assert.match(shoot, /fillText\('미리쏙', OW \/ 2, OH \/ 2\)/);
  assert.match(viewer, /photoPose = \{ pos: camera\.position\.clone\(\)/);
  assert.match(viewer, /if \(swap\) swap\.restore\(\)/);
  assert.match(viewer, /PHOTO_SIZES = \[\[3072, 2048\]/);
  for (const m of fs.readdirSync(new URL('../models/photo', 'file://' + __filename))) assert.match(m, /\.(bin|webp)$/);
  assert.doesNotMatch(pr, /https?:|XMLHttpRequest|sendBeacon/);
});
console.log(`\n${n} tests passed`);
