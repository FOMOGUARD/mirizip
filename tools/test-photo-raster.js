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
t('패스 트레이싱은 보조 버튼으로만 남는다', () => {
  assert.match(viewer, /빛 반사 렌더로 다시 만들기 \(느림\)/);
  assert.match(viewer, /photoPath.*openPathtrace/);
  assert.match(html, /고해상도·소프트 섀도·환경광으로 다시 그려 몇 초 안에/);
});
t('촬영 후 카메라·조명·크기를 복원한다', () => {
  assert.match(viewer, /camera\.position\.copy\(prev\.camPos\)/);
  assert.match(viewer, /renderer\.setSize\(prev\.w, prev\.h, false\)/);
  assert.match(viewer, /scene\.environment = prev\.environment/);
});
t('가구 걸림 빨간 표시가 사진 색을 틀지 않는다', () => {
  assert.match(viewer, /0xd92d20 \|\| m\.emissive\.getHex\(\) === 0x3b82f6/);
  assert.match(viewer, /baseEmissive/);
});
console.log(`\n${n} tests passed`);
