// node tools/test-render-core.mjs
import assert from 'node:assert';
import {
  outputSize, progressPercent, etaSeconds, validatePayload, dedupeSceneImages,
  materialPlan, nodeExcluded, createRenderState, createRunGate, statusDue, watchdog, safeFileName,
  FIRST_SAMPLE_TIMEOUT_MS, choosePhotoCamera, LIGHTING, RENDER_PLAN, renderPlan, adaptiveTarget,
  rateWindowReady, shouldFinishRender, shouldAbortRender, shouldRetryEarly, MAX_RENDER_MS, isBlankImage, denoisePlan, denoisePixels, noiseSigma, etaFromRate, materialTune, RENDER_RETRY_PLAN,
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
  assert.equal(watchdog({ samples: 10, startedAt: 0, now: 181_000 }), 'total-timeout'); assert.equal(MAX_RENDER_MS, 180_000);
});

t('safeFileName: 영문·숫자 파일명', () => {
  const name = safeFileName('55A형 우리집', new Date(2026, 11, 17, 15, 30));
  assert.equal(name, 'mirijip-55A-1217-1530.png');
  assert.equal(safeFileName('', new Date(2026, 0, 2, 3, 4)), 'mirijip-house-0102-0304.png');
});

t('choosePhotoCamera: 전체보기에서도 가구 중심 방 안 눈높이 구도', () => {
  // 첨부 사례와 같은 거실: 서쪽 소파, 가운데 러그, 동쪽 TV, 남쪽 큰 창
  const geo = {
    bounds: [-258, -13, 12622, 8289],
    rooms: [
      { name: '거실', pos: [5820, 6482], rect: null },
      { name: '주방/식당', pos: [5858, 3028], rect: null },
      { name: '침실1', pos: [1967, 6482], rect: null },
      { name: '욕실2', pos: [2803, 3414], rect: null },
    ],
    furniture: [
      { type: 'sofa', x: 4400, y: 6500, w: 210, d: 92, h: 85, ang: 90 },
      { type: 'rug', x: 5700, y: 6500, w: 200, d: 140, h: 1, ang: 90 },
      { type: 'tvset', x: 7050, y: 6500, w: 145, d: 30, h: 95, ang: 90 },
      { type: 'wardrobe', x: 7600, y: 5000, w: 120, d: 60, h: 200, ang: 0 },
    ],
    walls: [[3800, 4300, 3950, 8289], [7600, 4300, 7750, 8289], [0, 7955, 4344, 8302], [7039, 7955, 12622, 8302]],
    windows: [{ rect: [4344, 7955, 7039, 8302], sill: 0.3 }],
  };
  const cam = choosePhotoCamera(geo);
  assert.ok(cam, '카메라를 골라야 해요');
  assert.equal(cam.position[1], 1.45);            // 눈높이
  assert.ok(cam.target[1] < 1.1);                // 살짝 아래를 봐 바닥·가구가 들어와요
  assert.equal(cam.room, '거실');
  assert.equal(cam.aspect, 4 / 3);
  // 카메라는 창 반대쪽(북쪽, 월드 z가 작음)에서 창·가구를 향해요: 도면처럼 위에서 찍지 않아요
  assert.ok(cam.position[2] < cam.target[2] - 1.5, `카메라 z=${cam.position[2]} 목표 z=${cam.target[2]}`);
  const dist = Math.hypot(cam.position[0] - cam.target[0], cam.position[2] - cam.target[2]);
  assert.ok(dist > 2 && dist < 5.6, `거리 ${dist}m`);
  assert.equal(choosePhotoCamera(null), null);
  assert.equal(choosePhotoCamera({ bounds: [0, 0, 100, 100] }), null);
});


t('renderPlan: 종류 없이 하나로, 샘플·내부 해상도를 올려 알갱이를 줄인다', () => {
  const plan = renderPlan(4 / 3);
  assert.equal(plan.width, 1440); assert.equal(plan.height, 1080);
  assert.equal(plan.internalWidth, 1440); // 원본 해상도로 계산해 업스케일 흐림 방지
  assert.equal(plan.samples, 384);
  assert.equal(plan.budgetMs, 170_000); assert.ok(plan.budgetMs + plan.finishReserveMs <= MAX_RENDER_MS);
  assert.equal(plan.minSamples, 128);
  assert.equal(plan.tiles, 6); // 잘게 나눠 컨텍스트 손실 방지
  const retry = renderPlan(4 / 3, RENDER_RETRY_PLAN);
  assert.ok(retry.internalWidth < plan.internalWidth && retry.tiles > plan.tiles && retry.bounces < plan.bounces);
});

t('adaptiveTarget: 느린 기기면 예산 안에 끝날 만큼 샘플을 줄인다', () => {
  // 2샘플 이후 4샘플에 8초(샘플당 2초), 이미 10초 지남, 예산 28초 -> 9샘플 더 = 총 15
  assert.equal(adaptiveTarget({ samples: 6, rateStartSamples: 2, rateElapsedMs: 8000, elapsedMs: 10000, target: 48, budgetMs: 28000, minSamples: 14 }), 15);
  // 빠른 기기면 목표 유지
  assert.equal(adaptiveTarget({ samples: 6, rateStartSamples: 2, rateElapsedMs: 400, elapsedMs: 1000, target: 48, budgetMs: 28000, minSamples: 14 }), 48);
  // 표본 부족하면 판단 안 함
  assert.equal(adaptiveTarget({ samples: 3, rateStartSamples: 2, rateElapsedMs: 9000, elapsedMs: 10000, target: 48, budgetMs: 28000, minSamples: 14 }), 48);
  // 예산을 이미 넘겼으면 최소 샘플까지만
  assert.equal(adaptiveTarget({ samples: 20, rateStartSamples: 2, rateElapsedMs: 30000, elapsedMs: 32000, target: 48, budgetMs: 28000, minSamples: 14 }), 20);
});

t('LIGHTING: 과노출이던 조명 합이 대폭 낮아졌다', () => {
  assert.ok(LIGHTING.exposure <= 1.15);
  assert.ok(LIGHTING.sun < 2.5 && LIGHTING.envPhoto > 0.45 && LIGHTING.bounceLamp > LIGHTING.cameraLamp); // 직접광↓ 간접광↑ 클리핑·회색 방지
  assert.ok(LIGHTING.ceilingLamp + LIGHTING.cameraLamp + LIGHTING.bounceLamp < 10); // 예전 35, 플래시처럼 평평해지지 않게
  assert.ok(LIGHTING.windowSky < 1.2); // 예전 1.75
  assert.equal(RENDER_PLAN.samples, 384); assert.ok(RENDER_PLAN.renderScale >= 1 && RENDER_PLAN.minSamples >= 128);
  assert.ok(LIGHTING.ceilingLamp <= 1.5, '천장등이 세면 천장만 하얗게 날아가요');
});

t('rateWindowReady: 짧은 구간의 우연한 지연으로 목표를 줄이지 않는다', () => {
  // 0.5샘플·200ms 구간은 판단 보류 (예전 방식이면 여기서 바로 줄였어요)
  assert.equal(rateWindowReady({ windowSamples: 0.5, windowMs: 200, elapsedMs: 1000, budgetMs: 20000 }), false);
  assert.equal(rateWindowReady({ windowSamples: 2, windowMs: 500, elapsedMs: 1500, budgetMs: 20000 }), false);
  assert.equal(rateWindowReady({ windowSamples: 2, windowMs: 900, elapsedMs: 2000, budgetMs: 20000 }), true);
  // 아주 느린 기기: 예산 절반이 지나면 1샘플 구간으로도 줄인다
  assert.equal(rateWindowReady({ windowSamples: 1, windowMs: 9000, elapsedMs: 11000, budgetMs: 20000 }), true);
  assert.equal(rateWindowReady({ windowSamples: 1, windowMs: 4500, elapsedMs: 6000, budgetMs: 20000 }), true);
});

t('adaptiveTarget: 마무리 시간(reserve)까지 예산에 포함한다', () => {
  const base = { samples: 6, rateStartSamples: 2, rateElapsedMs: 4000, elapsedMs: 6000, target: 40, budgetMs: 20000, minSamples: 14 };
  assert.equal(adaptiveTarget(base), 20); // 남은 14초 / 샘플당 1초
  assert.equal(adaptiveTarget({ ...base, reserveMs: 2000 }), 18);
  assert.ok(RENDER_PLAN.finishReserveMs > 0 && RENDER_PLAN.finishReserveMs <= 10000);
});

t('shouldFinishRender: 품질 하한을 채웠을 때만 성공 마무리(흰 화면 저장 방지)', () => {
  const o = { budgetMs: 35000, minSamples: 24 };
  assert.equal(shouldFinishRender({ ...o, elapsedMs: 36000, samples: 24 }), true);
  assert.equal(shouldFinishRender({ ...o, elapsedMs: 36000, samples: 18 }), false);
  assert.equal(shouldFinishRender({ ...o, elapsedMs: 79000, samples: 1 }), false); // PC 실측 흰 화면
  assert.equal(shouldFinishRender({ ...o, elapsedMs: 5000, samples: 64 }), false);
});

t('shouldAbortRender/isBlankImage: 너무 느리면 재시도·실패로, 빈 화면은 저장 금지', () => {
  const o = { budgetMs: 35000, minSamples: 24 };
  assert.equal(shouldAbortRender({ ...o, elapsedMs: 26000, samples: 1 }), true);
  assert.equal(shouldAbortRender({ ...o, elapsedMs: 26000, samples: 10 }), false);
  assert.equal(shouldAbortRender({ ...o, elapsedMs: 90000, samples: 18 }), true);
  assert.equal(shouldRetryEarly({ samples: 10, rateStartSamples: 2, rateElapsedMs: 16000, elapsedMs: 20000, budgetMs: 170000, minSamples: 160, reserveMs: 10000 }), true);
  assert.equal(shouldRetryEarly({ samples: 80, rateStartSamples: 2, rateElapsedMs: 16000, elapsedMs: 20000, budgetMs: 170000, minSamples: 160, reserveMs: 10000 }), false);
  assert.equal(shouldAbortRender({ ...o, elapsedMs: 90000, samples: 30 }), false);
  assert.equal(isBlankImage({ whiteRatio: 0.99, stddev: 1 }), true);
  assert.equal(isBlankImage({ whiteRatio: 0.95, stddev: 20 }), false); // 흰 벽 방
  assert.equal(isBlankImage({ whiteRatio: 0.4, stddev: 2 }), false);
});

t('denoisePlan: 샘플이 적을수록 세게 다듬는다', () => {
  assert.ok(denoisePlan(40).rangeSigma > denoisePlan(256).rangeSigma);
  assert.ok(denoisePlan(256).rangeSigma > RENDER_PLAN.denoise);
  assert.ok(RENDER_PLAN.denoise <= 26, '색 허용폭이 넓으면 가구 경계가 섞여요');
  assert.equal(denoisePlan(999).rangeSigma, RENDER_PLAN.denoise);
});

t('denoisePixels: 반점 노이즈 σ가 크게 줄고 경계는 남는다', () => {
  // 왼쪽 밝은 벽 / 오른쪽 어두운 가구 경계 + 강한 반점 노이즈 합성
  const W = 96, H = 64, src = new Uint8ClampedArray(W * H * 4);
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const base = x < W / 2 ? 205 : 95, i = (y * W + x) * 4;
    const n = (rnd() - 0.5) * 110;
    src[i] = base + n; src[i + 1] = base - 6 + n; src[i + 2] = base - 14 + n; src[i + 3] = 255;
  }
  const before = noiseSigma(src, W, H);
  const out = denoisePixels(src, W, H, denoisePlan(48));
  const after = noiseSigma(out, W, H);
  assert.ok(before > 8, `원본 σ=${before.toFixed(1)}`);
  assert.ok(after < before * 0.35, `디노이즈 σ ${before.toFixed(1)} -> ${after.toFixed(1)}`);
  const px = (x, y) => out[(y * W + x) * 4];
  assert.ok(px(12, 32) - px(W - 12, 32) > 80, '벽/가구 경계 대비가 남아요');
  // 비슷한 톤 경계(아이보리 소파 190 vs 크림 벽 215)도 섞이지 않아야 해요
  const src2 = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const base = x < W / 2 ? 215 : 188, i = (y * W + x) * 4, n = (rnd() - 0.5) * 70;
    src2[i] = base + n; src2[i + 1] = base - 8 + n; src2[i + 2] = base - 20 + n; src2[i + 3] = 255;
  }
  const out2 = denoisePixels(src2, W, H, denoisePlan(96));
  const px2 = (x, y) => out2[(y * W + x) * 4];
  assert.ok(px2(10, 32) - px2(W - 10, 32) > 16, `비슷한 톤 경계 유지 (${px2(10,32)} vs ${px2(W-10,32)})`);
  assert.ok(noiseSigma(out2, W, H) < noiseSigma(src2, W, H) * 0.4, '비슷한 톤에서도 노이즈 감소');
});

t('etaFromRate: 컴파일 시간을 빼고 일찍 보여준다', () => {
  assert.equal(etaFromRate({ samples: 1, targetSamples: 40, rateStartSamples: 0.5, rateElapsedMs: 500 }), 39);
  assert.equal(etaFromRate({ samples: 0.75, targetSamples: 40, rateStartSamples: 0.5, rateElapsedMs: 500 }), null);
  assert.equal(etaFromRate({ samples: 40, targetSamples: 40, rateStartSamples: 0.5, rateElapsedMs: 5000 }), null);
});

t('materialTune: 천은 거칠게, 반짝임은 눌러, 발광은 상한', () => {
  assert.equal(materialTune({ map: {}, roughness: 0.72 }).roughness, 0.94);      // 소파 천
  assert.equal(materialTune({ map: {}, roughness: 0.55 }).roughness, 0.38); // 나무결 은은한 반사
  assert.equal(materialTune({ roughness: 0.05, metalness: 0 }).roughness, 0.22); // 파이어플라이 방지
  assert.equal(materialTune({ roughness: 0.05, metalness: 0.9 }).roughness, undefined); // 금속은 그대로
  assert.equal(materialTune({ roughness: 0.05, transparent: true }).roughness, undefined); // 유리는 그대로
  assert.equal(materialTune({ roughness: 0.9, emissiveIntensity: 2 }).emissiveIntensity, LIGHTING.emissiveCap);
  assert.equal(materialTune({ roughness: 0.92 }).roughness, 0.96); // 매트 벽
  assert.deepEqual(materialTune(null), {});
});

console.log(`\n${n} tests passed`);
