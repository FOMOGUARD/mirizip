// node tools/test-render-core.mjs
import assert from 'node:assert';
import {
  outputSize, progressPercent, etaSeconds, validatePayload, dedupeSceneImages,
  materialPlan, nodeExcluded, createRenderState, createRunGate, statusDue, watchdog, safeFileName,
  FIRST_SAMPLE_TIMEOUT_MS,
} from '../js/render-core.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('outputSize: 비율 유지 + 짝수 + 높이 상한', () => {
  assert.deepEqual(outputSize(1280, 16 / 9), { width: 1280, height: 720 });
  const tall = outputSize(1920, 0.5); // 세로 화면: 높이 1920 상한
  assert.equal(tall.height, 1920);
  assert.equal(tall.width, 960);
  assert.equal(outputSize(961, 1).width % 2, 0);
  assert.deepEqual(outputSize(960, NaN), { width: 960, height: 720 }); // 비율 이상하면 4:3
});

t('progressPercent/etaSeconds: 진행률과 남은 시간', () => {
  assert.equal(progressPercent(0, 128), 0);
  assert.equal(progressPercent(64, 128), 50);
  assert.equal(progressPercent(999, 128), 100);
  assert.equal(progressPercent(10, 0), 0);
  assert.equal(etaSeconds(2, 128, 1000), null); // 표본 적으면 표시 안 함
  assert.equal(etaSeconds(64, 128, 64000), 64);
  assert.equal(etaSeconds(128, 128, 64000), null);
});

t('validatePayload: 정상/불량 페이로드 구분', () => {
  const good = {
    type: 'mirijip-render', v: 1, scene: { object: {} },
    camera: { position: [1, 2, 3], quaternion: [0, 0, 0, 1], fov: 60 },
  };
  assert.equal(validatePayload(good).ok, true);
  assert.equal(validatePayload(null).ok, false);
  assert.equal(validatePayload({ ...good, v: 2 }).ok, false);
  assert.equal(validatePayload({ ...good, scene: {} }).ok, false);
  assert.equal(validatePayload({ ...good, camera: { ...good.camera, position: [1, NaN, 3] } }).ok, false);
  assert.equal(validatePayload({ ...good, camera: { ...good.camera, fov: 300 } }).ok, false);
});

t('dedupeSceneImages: 같은 그림 텍스처 중복 제거', () => {
  const json = {
    images: [
      { uuid: 'a', url: 'data:image/png;base64,AAA' },
      { uuid: 'b', url: 'data:image/png;base64,AAA' },
      { uuid: 'c', url: 'data:image/png;base64,BBB' },
    ],
    textures: [{ uuid: 't1', image: 'a' }, { uuid: 't2', image: 'b' }, { uuid: 't3', image: 'c' }],
  };
  dedupeSceneImages(json);
  assert.equal(json.images.length, 2);
  assert.equal(json.textures[1].image, 'a'); // b -> a로 재매핑
  assert.equal(json.textures[2].image, 'c');
  assert.equal(dedupeSceneImages(null), null);
});

t('materialPlan: 유리/유지/변환 판단', () => {
  assert.equal(materialPlan({ type: 'MeshPhysicalMaterial', transparent: true, opacity: 0.3, roughness: 0.03 }).action, 'glass');
  assert.equal(materialPlan({ type: 'MeshStandardMaterial', transparent: true, opacity: 0.75, roughness: 0.05 }).action, 'keep'); // 물
  assert.equal(materialPlan({ type: 'MeshStandardMaterial', roughness: 0.9 }).action, 'keep');
  assert.equal(materialPlan({ type: 'MeshBasicMaterial' }).action, 'convert'); // 벽 윗면 등
  assert.equal(materialPlan({ type: 'MeshLambertMaterial' }).action, 'convert'); // 바깥 땅
  assert.equal(materialPlan(null).action, 'convert');
});

t('nodeExcluded: 이름표·선·테두리·숨김 제외', () => {
  assert.equal(nodeExcluded({ visible: true, isMesh: true }), false);
  assert.equal(nodeExcluded({ visible: false, isMesh: true }), true);
  assert.equal(nodeExcluded({ visible: true, isSprite: true }), true);
  assert.equal(nodeExcluded({ visible: true, isLine: true }), true);
  assert.equal(nodeExcluded({ visible: true, userData: { swing: true } }), true);
  assert.equal(nodeExcluded({ visible: true, userData: { ring: true } }), true);
});

t('createRenderState: 취소 후 전이 차단', () => {
  const s = createRenderState();
  assert.equal(s.to('rendering'), false); // preparing 건너뛰기 불가
  assert.equal(s.to('preparing'), true);
  assert.equal(s.to('rendering'), true);
  assert.equal(s.to('cancelled'), true);
  assert.equal(s.terminal, true);
  assert.equal(s.to('done'), false); // 늦은 완료 콜백 무시
  const s2 = createRenderState();
  s2.to('preparing'); s2.to('rendering');
  assert.equal(s2.to('done'), true);
});

t('createRunGate: 취소·재시작 뒤 이전 실행 무효화', () => {
  const gate = createRunGate();
  const first = gate.begin();
  assert.equal(gate.isCurrent(first), true);
  gate.invalidate(); // 취소/닫기
  assert.equal(gate.isCurrent(first), false); // 늦게 깨어난 이전 실행은 진행 불가
  const second = gate.begin(); // 곧바로 재시작해도 이전 실행은 여전히 무효
  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);
  assert.equal(gate.isCurrent(0), false);
});

t('statusDue: 진행 문구는 1초 간격으로만 알린다', () => {
  assert.equal(statusDue(null, 0), true);
  assert.equal(statusDue(1000, 1500), false);
  assert.equal(statusDue(1000, 2000), true);
  assert.equal(statusDue(1000, 2500, 2000), false);
});

t('watchdog: 첫 샘플 지연/전체 초과', () => {
  assert.equal(watchdog({ samples: 0, startedAt: 0, now: 1000 }), null);
  assert.equal(watchdog({ samples: 0, startedAt: 0, now: FIRST_SAMPLE_TIMEOUT_MS + 1 }), 'first-sample-timeout');
  assert.equal(watchdog({ samples: 10, startedAt: 0, now: 16 * 60_000 }), 'total-timeout');
});

t('safeFileName: 영문·숫자 파일명', () => {
  const name = safeFileName('55A형 우리집', new Date(2026, 11, 17, 15, 30));
  assert.equal(name, 'mirijip-55A-1217-1530.png');
  assert.equal(safeFileName('', new Date(2026, 0, 2, 3, 4)), 'mirijip-house-0102-0304.png');
});

console.log(`\n${n} tests passed`);
