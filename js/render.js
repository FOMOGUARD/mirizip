// 미리집 실사 렌더 분리 모듈 (render.html 전용)
// - 본체 viewer(three r147 전역 스크립트)와 버전이 달라 같은 페이지에서 three 0.163 모듈로 따로 돈다.
// - viewer가 메모리로 직접 넘긴 장면 JSON(scene.toJSON) + 카메라를 받아, 가구 크기·배치 그대로
//   패스 트레이싱으로 빛만 다시 계산한다. AI 보정 없음.
// - 실패/미지원/시간 초과면 부모에게 알려 기존 "사진처럼 저장"(고해상도 캡처)으로 폴백한다.
// - 부모 없이 직접 열면 데모 장면으로 동작한다(실기기 속도 측정용).
import * as THREE from 'three';
import { WebGLPathTracer, GradientEquirectTexture } from 'three-gpu-pathtracer';
import {
  progressPercent, etaFromRate, formatEta,
  validatePayload, materialPlan, materialTune, nodeExcluded, createRenderState, createRunGate, statusDue, watchdog, safeFileName, choosePhotoCamera,
  LIGHTING, RENDER_RETRY_PLAN, renderPlan, adaptiveTarget, rateWindowReady, shouldFinishRender, shouldAbortRender, shouldRetryEarly, MAX_RENDER_MS, isBlankImage, denoisePlan, denoisePixels, noiseSigma,
} from './render-core.js?v=20261218-render11';

const $ = (id) => document.getElementById(id);
const statusEl = $('status'), barEl = $('bar'), barFill = $('barFill');
const startBtn = $('startBtn'), saveBtn = $('saveBtn'), cancelBtn = $('cancelBtn');
const fastBtn = $('fastBtn'), closeBtn = $('closeBtn');
const inline = window.__mirijipInlineRender || null;
const inParent = !!inline || window.parent !== window;
const jobToken = new URLSearchParams(location.search).get('job') || '';
const mailbox = window.MirijipRenderMailbox || null;
window.__renderBooted = true;
window.__renderBootedRun = inline ? inline.run : 0;

let planOverrides = {}; // QA 주소 파라미터 전용(일반 화면엔 종류 선택이 없어요)

let payload = null;       // 부모가 준 장면
let demo = false;
let state = createRenderState();
const runGate = createRunGate(); // 취소 뒤 늦게 깨어난 이전 실행이 새 실행을 건드리지 않게
let activeRunId = 0; // 컨텍스트 손실 리스너는 한 번만 붙으므로 현재 실행 번호를 따로 들고 있는다
let renderer = null, pathTracer = null, rafId = 0, startedAt = 0, targetSamples = 0;
let currentScene = null; // 다시 만들 때마다 이전 장면의 GPU 메모리를 돌려주기 위해 들고 있어요
let outW = 0, outH = 0, lastSamples = 0, plan = null, rateMark = null, adapted = false, lastSyncSample = 0;
let finishedCanvas = null; // 디노이즈까지 끝난 저장용 캔버스(화면에도 이걸 보여줘요)
let renderAttempt = 0, retryArmed = false, sessionStartedAt = 0, retryBudgetMs = 0, contextLost = false, pendingRetry = false, retryTimer = 0, maxPct = 0;

let lastStatusAt = null;
function setStatus(msg, isErr = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle('err', isErr);
  lastStatusAt = null; // 다음 진행 문구는 바로 알릴 수 있게
}
// 진행 중 문구는 1초 간격으로만 바꿔 스크린리더가 매 프레임 읽지 않게 한다(막대는 매 프레임 움직임).
function setProgressStatus(msg) {
  const now = performance.now();
  if (!statusDue(lastStatusAt, now)) return;
  lastStatusAt = now;
  statusEl.textContent = msg;
  statusEl.classList.remove('err');
}
function setProgress(pct) {
  barFill.style.width = pct + '%';
  barEl.setAttribute('aria-valuenow', String(pct));
}
function focusBtn(btn) {
  if (btn && !btn.hidden && !btn.disabled) btn.focus({ preventScroll: true });
}
function post(msg) {
  if (inline && inline.onAction) { inline.onAction(msg); return; }
  // render.html 단독/옛 iframe 경로에서만 전달함에 남겨요.
  if (inParent && jobToken && mailbox) mailbox.putAction(jobToken, msg.type, msg);
}
function diag(err) {
  const d = $('diag');
  if (d && err) d.textContent = '오류 정보: ' + (err.name || 'Error') + ' - ' + (err.message || String(err));
}
function showIdle(msg, startLabel) {
  barEl.hidden = true;
  startBtn.hidden = false;
  startBtn.textContent = startLabel || '사진 만들기';
  startBtn.disabled = !payload && !demo;
  saveBtn.hidden = true;
  saveBtn.disabled = true; // 실패·대기 상태에서는 흰/미완성 사진을 저장할 수 없어요
  cancelBtn.hidden = true;
  if (msg) setStatus(msg);
}

// ---------- 부모와 통신 (IndexedDB 전달함) ----------
function acceptPayload(d) {
  const v = validatePayload(d);
  if (!v.ok) {
    showIdle('장면을 불러오지 못했어요. 빠른 사진으로 저장하거나 닫아 주세요.'); diag(new Error(v.reason || '장면 검증 실패'));
    statusEl.classList.add('err');
    focusBtn(fastBtn);
    post({ type: 'mirijip-render-ready' });
    return;
  }
  payload = d;
  post({ type: 'mirijip-render-ready' });
  demo = false;
  if (new URLSearchParams(location.search).has('preview')) {
    showIdle('미리보기예요. (실사 렌더 아님)');
    rasterPreview().catch((e) => setStatus('미리보기 실패: ' + (e && e.message), true));
    return;
  }
  // 뷰어에서 "실사 사진으로 저장하기"를 누른 순간이 시작 신호예요. 여기서 또 누르게 하지 않고 바로 렌더를 시작해요.
  showIdle(d.meta && d.meta.autoPhoto
    ? '실사 사진을 바로 만들기 시작해요. 전체보기에서 눌렀어도 가구 중심 방 안 눈높이 구도로 바꿔 찍어요.'
    : '실사 사진을 바로 만들기 시작해요. 화면 캡처가 아니라 빛 반사까지 계산하는 중이에요.');
  setTimeout(() => { if (!startBtn.disabled && !startBtn.hidden) startBtn.click(); }, 60);
}
async function loadPayloadFromMailbox() {
  if (inline && inline.payload) { acceptPayload(inline.payload); return; }
  if (!jobToken) return;
  // 부모가 저장을 마친 뒤 iframe을 열지만, iOS에서 저장 반영이 늦을 수 있어 잠깐 다시 읽어요.
  for (let i = 0; i < 40 && !payload; i++) {
    try {
      const d = mailbox ? await mailbox.getPayload(jobToken) : null;
      if (d) { acceptPayload(d); return; }
    } catch (e) { console.warn('render mailbox read fail', e); diag(e); }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!payload) {
    showIdle('집 장면을 불러오지 못했어요. 빠른 캡처 사진으로 저장하거나 닫아 주세요.');
    statusEl.classList.add('err');
    focusBtn(fastBtn);
  }
}
loadPayloadFromMailbox();

// 부모 없이 직접 열었거나 1.2초 안에 장면이 안 오면 데모 장면(속도 측정용)으로 연다.
setTimeout(() => {
  if (!payload && !inline && !inParent && !jobToken) {
    demo = true;
    showIdle('데모 장면이에요. 실기기에서 속도를 재 보세요. (미리집 화면에서 열면 지금 집이 나와요)');
    focusBtn(startBtn);
    // QA용: render.html?auto=1&w=640&q=fast 로 열면 데모 렌더를 바로 시작해요.
    const qp = new URLSearchParams(location.search);
    if (qp.has('auto')) {
      if (qp.get('samples')) planOverrides.samples = Math.max(1, parseInt(qp.get('samples'), 10) || 8);
      if (qp.get('w')) planOverrides.width = Math.max(320, parseInt(qp.get('w'), 10) || 640);
      if (qp.has('preview')) rasterPreview();
      else startBtn.click();
    }
  } else if (!payload) {
    setStatus('집 장면을 기다리는 중이에요…');
  }
}, 1200);

closeBtn.onclick = () => {
  retryArmed = false; pendingRetry = false; clearTimeout(retryTimer);
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  post({ type: 'mirijip-render-closed' });
  if (!inParent) showIdle('닫을 창이 없어요. 탭을 닫아 주세요.');
};
fastBtn.onclick = () => {
  retryArmed = false; pendingRetry = false; clearTimeout(retryTimer);
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  if (inParent) post({ type: 'mirijip-render-fallback', reason: 'user-chose-fast' });
  else showIdle('데모에서는 빠른 사진 저장이 없어요. 미리집 화면에서 열어 주세요.');
};
cancelBtn.onclick = () => {
  retryArmed = false; pendingRetry = false; clearTimeout(retryTimer);
  if (state.to('cancelled')) {
    runGate.invalidate();
    activeRunId = 0;
    stopRender();
    state = createRenderState();
    showIdle('그만뒀어요. 다시 만들거나, 빠른 사진으로 저장할 수 있어요.');
    focusBtn(startBtn);
    post({ type: 'mirijip-render-cancelled' });
  }
};

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeBtn.click();
});

// ---------- 장면 준비 ----------
function sanitize(scene) {
  // 색 이중 변환 복원: 본체(r147)는 색 값을 그대로 선형으로 쓰고 화면에서 sRGB로
  // 인코딩해 보여줘요. toJSON의 hex를 r163 ObjectLoader가 sRGB로 보고 또 디코딩하면
  // 모든 색이 한 번 더 어두워져 회색·베이지로 빠져요(트리 초록이 회색이 된 원인).
  // 파싱된 색을 다시 인코딩해 본체와 같은 선형 값으로 되돌려요. 데모 장면은
  // sanitize를 거치지 않아 영향이 없어요.
  const seenMat = new Set();
  scene.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (!m || seenMat.has(m)) continue; seenMat.add(m);
      if (m.color && m.color.convertLinearToSRGB) m.color.convertLinearToSRGB();
      if (m.emissive && m.emissive.convertLinearToSRGB) m.emissive.convertLinearToSRGB();
    }
  });
  const remove = [];
  scene.traverse((o) => {
    if (o !== scene && (nodeExcluded(o) || o.isLight || o.isCamera)) remove.push(o);
  });
  // 부모가 먼저 지워지면 자식 remove가 꼬이므로 깊은 것부터 지운다.
  remove.sort((a, b) => depth(b) - depth(a)).forEach((o) => o.parent && o.parent.remove(o));
  const dropGround = [];
  scene.traverse((o) => {
    // 집 바깥 큰 땅(80m 평면)은 실내 사진에서 창밖을 베이지로 막아요. 하늘 배경이 보이게 빼요.
    if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters &&
        o.geometry.parameters.width > 30) dropGround.push(o);
  });
  dropGround.forEach((o) => o.parent && o.parent.remove(o));
  // 접지 그림자 평면(래스터용 가짜 AO)은 실사에서는 빼요. 패스 트레이싱이 실제
  // 그림자·차폐를 계산하는데, 반투명 검은 평면이 남아 있으면 바닥에 회색 얼룩으로 보여요.
  const dropContact = [];
  scene.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.transparent &&
        o.geometry && o.geometry.type === 'PlaneGeometry') dropContact.push(o);
  });
  dropContact.forEach((o) => o.parent && o.parent.remove(o));
  scene.traverse((o) => {
    if (!o.isMesh) return;
    // 집 바닥(큰 평면)은 거칠기를 낮춰 창빛이 은은히 비치게 해요 (오늘의집 렌더의 마루 반사)
    if (o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters &&
        o.geometry.parameters.width > 2 && o.geometry.parameters.width < 30 && o.material && o.material.isMeshStandardMaterial) {
      o.material = o.material.clone();
      o.material.roughness = 0.5; // 마루 반사로 창빛이 비치고 벽과 구분돼요
      // 바닥 텍스처 색을 그대로 써요. 따뜻한 색을 곱하면 베이지로 뭉개져요.
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map(convertMaterial);
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  return scene;
}
function depth(o) {
  let d = 0;
  while (o.parent) { d++; o = o.parent; }
  return d;
}
function normalizeTexture(t) {
  if (!t) return;
  // 큰 텍스처는 그래픽 메모리를 크게 먹어 컨텍스트 손실의 원인이 돼요. 1024px로 줄여요.
  const img = t.image;
  if (img && img.width > 1024 && img.height > 0 && typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = Math.max(1, Math.round(img.height * 1024 / img.width));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      t.image = c;
    } catch (e) { /* 줄이기 실패해도 원본으로 진행해요 */ }
  }
  t.colorSpace = THREE.SRGBColorSpace;
  // 패스 트레이서는 모든 텍스처의 wrap/보간이 같아야 한다(라이브러리 제약).
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
}
let wallpaperTex = null;
function convertMaterial(m) {
  if (!m) return new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9 });
  // 전체보기에서 벽 단면을 보이던 어두운 윗면(0x2b2d31)은 실내 사진에선 천장과의 경계선처럼 보여요.
  // 벽·천장과 같은 크림색으로 바꿔요.
  if (m.isMeshBasicMaterial && m.color && m.color.getHex() === 0x2b2d31) {
    return new THREE.MeshStandardMaterial({ color: 0xf7efe3, roughness: 0.96, side: m.side });
  }
  const plan = materialPlan(m);
  if (plan.action === 'glass') {
    // 그려 넣은 반사 줄 텍스처 대신 실제 유리: 빛이 통과하고 반사만 은은하게.
    return new THREE.MeshPhysicalMaterial({
      color: 0xeaf2f5, transparent: true, opacity: 0.08, roughness: 0.05,
      metalness: 0, side: m.side, depthWrite: false,
    });
  }
  if (plan.action === 'keep') {
    // 벽(크림색 단색)은 옅은 벽지 결을 입혀요. 단색 벽은 빛을 받아 회색으로 뭉개져
    // 가구와 구분이 안 돼요. 결이 있으면 오늘의집 렌더처럼 벽면이 살아나요.
    if (!m.map && m.color && m.color.getHex() === 0xf7efe3 && typeof document !== 'undefined') {
      if (!wallpaperTex) {
        wallpaperTex = demoTex(256, 256, (x, w, h) => {
          x.fillStyle = '#f8f1e6'; x.fillRect(0, 0, w, h);
          // 점 텍스처는 렌더 노이즈와 겹쳐 점박이로 보여요. 아주 옅은 세로결만 남겨요.
          for (let i = 0; i < w; i += 6) { x.fillStyle = 'rgba(160,140,115,.028)'; x.fillRect(i, 0, 1, h); }
        });
        wallpaperTex.repeat.set(2, 1);
      }
      m = m.clone(); m.map = wallpaperTex; m.roughness = 0.94;
    }
    normalizeTexture(m.map);
    normalizeTexture(m.emissiveMap);
    Object.assign(m, materialTune(m)); // 천 거칠기·반짝임 노이즈·발광 상한 (render-core에서 판단)
    return m;
  }
  const std = new THREE.MeshStandardMaterial({
    color: m.color ? m.color.clone() : new THREE.Color(0xcccccc),
    map: m.map || null,
    transparent: !!m.transparent,
    opacity: m.opacity != null ? m.opacity : 1,
    alphaTest: m.alphaTest || 0,
    side: m.side,
    roughness: 0.9,
    metalness: 0,
  });
  normalizeTexture(std.map);
  return std;
}

function addLighting(scene, mode, camera, focus, ceilingM, geo) {
  const env = new GradientEquirectTexture();
  env.topColor.set(0xe8eef2);
  env.bottomColor.set(0xb08d64); // 따뜻한 바닥 반사로 회색으로 빠지지 않게
  env.update();
  scene.environment = env;
  scene.background = env;
  if ('environmentIntensity' in scene) scene.environmentIntensity = mode === 'ov' ? LIGHTING.envOverview : LIGHTING.envPhoto; // 천장이 있어 환경광은 약하게
  if ('backgroundIntensity' in scene) scene.backgroundIntensity = LIGHTING.background;
  // 창에서 들어오는 자연광: 따뜻하고 강하게, 방향은 본체 viewer 햇빛과 같게
  const sun = new THREE.DirectionalLight(0xffe9c9, LIGHTING.sun);
  // 햇빛은 가장 큰 창 바깥에서 가구 중심을 향해 들어오게 해요. 고정 방향이면
  // 창과 무관하게 빛이 들어와 그림자가 어색하고 평평해 보여요.
  let sunPlaced = false;
  if (geo && Array.isArray(geo.windows) && geo.windows.length && Array.isArray(geo.bounds) && focus) {
    const [bx0, by0, bx1, by1] = geo.bounds, ccx = (bx0 + bx1) / 2, ccy = (by0 + by1) / 2;
    let best = null, bestLen = 0;
    for (const w of geo.windows) { const len = Math.max(w.rect[2] - w.rect[0], w.rect[3] - w.rect[1]);
      if (len > bestLen) { bestLen = len; best = w; } }
    if (best) {
      const wxm = ((best.rect[0] + best.rect[2]) / 2 - ccx) / 1000;
      const wzm = ((best.rect[1] + best.rect[3]) / 2 - ccy) / 1000;
      const dx = wxm - focus[0], dz = wzm - focus[2], d = Math.hypot(dx, dz) || 1;
      sun.position.set(wxm + (dx / d) * 4.5, 4.2, wzm + (dz / d) * 4.5);
      sun.target.position.set(focus[0], 0.6, focus[2]);
      scene.add(sun.target);
      sunPlaced = true;
    }
  }
  if (!sunPlaced) sun.position.set(-5, 8, 6);
  scene.add(sun);
  // 반대쪽 차가운 하늘빛 채움: 그림자가 새까맣게 죽지 않게
  const fill = new THREE.DirectionalLight(0xdceaf4, LIGHTING.fill);
  fill.position.set(6, 5, -4);
  scene.add(fill);
  if (mode !== 'ov') {
    // 실내(천장 있음)는 환경광이 막힌다. 가구 중심 위 천장등 + 카메라 앞쪽 조명으로 밝혀요.
    const p = camera.position.clone();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const ceilY = Math.max(1.9, (ceilingM || 2.3) - 0.22);
    if (focus) {
      const ceilLamp = new THREE.PointLight(0xfff1dd, LIGHTING.ceilingLamp, 0, 2);
      ceilLamp.position.set(focus[0], Math.max(1.55, ceilY - 0.5), focus[2]); // 천장에 붙이면 거리감쇠로 천장만 하얗게 날아가요
      scene.add(ceilLamp);
    }
    const lamp = new THREE.PointLight(0xfff1dd, LIGHTING.cameraLamp, 0, 2);
    lamp.position.set(p.x + fwd.x * 1.6, Math.min(ceilY - 0.35, p.y + 0.35), p.z + fwd.z * 1.6);
    scene.add(lamp);
    // 뒤쪽 따뜻한 반사광(벽에 튕긴 빛 느낌)
    const bounce = new THREE.PointLight(0xffe4c0, LIGHTING.bounceLamp, 0, 2);
    bounce.position.set(p.x - fwd.x * 1.2, Math.min(2.0, p.y + 0.3), p.z - fwd.z * 1.2);
    scene.add(bounce);
  }
}

// dataURL 텍스처(바닥 그림 등)는 비동기로 읽힌다. 다 읽히기 전에 렌더하면 바닥이 비어 보인다.
function waitTextures(scene) {
  const texs = new Set();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m && m.map) texs.add(m.map); });
  });
  const waits = [...texs].map((t) => new Promise((resolve) => {
    const img = t.image;
    if (!img || (img.complete && img.naturalWidth > 0)) { t.needsUpdate = true; resolve(); return; }
    const done = () => { t.needsUpdate = true; resolve(); };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
    setTimeout(done, 10000);
  }));
  return Promise.all(waits);
}

// 창 바로 밖에 밝은 하늘 패널을 둬요. 창이 검게 죽지 않고 오늘의집 렌더처럼 자연광이 들어와 보여요.
function addWindowSky(scene, geo, ceilingM) {
  if (!geo || !Array.isArray(geo.windows) || !Array.isArray(geo.bounds)) return;
  const [bx0, by0, bx1, by1] = geo.bounds;
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
  const tex = demoTex(256, 192, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fb8dd'); g.addColorStop(.5, '#e6f0f7'); g.addColorStop(.74, '#d8dee2'); g.addColorStop(1, '#a7b0b4');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(125,140,152,${.2 + Math.random() * .3})`;
      const bw = 10 + Math.random() * 30, bh = 8 + Math.random() * 34; x.fillRect(Math.random() * w, h * .74 - bh, bw, bh); }
    x.fillStyle = 'rgba(255,244,214,.5)'; x.beginPath(); x.arc(w * .78, h * .2, 26, 0, 7); x.fill();
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: LIGHTING.windowSky, roughness: 1 });
  const head = Math.min(2.1, (ceilingM || 2.3) - 0.15);
  for (const win of geo.windows) {
    const r = win.rect, sill = win.sill || 0;
    const horiz = (r[2] - r[0]) >= (r[3] - r[1]);
    const len = Math.max(r[2] - r[0], r[3] - r[1]) / 1000 + 0.7;
    const hgt = Math.max(0.5, head - sill + 0.35);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, hgt), mat);
    const mx = ((r[0] + r[2]) / 2 - cx) / 1000, mz = ((r[1] + r[3]) / 2 - cy) / 1000;
    const thick = (horiz ? r[3] - r[1] : r[2] - r[0]) / 2000 + 0.38;
    if (horiz) {
      const sign = (r[1] + r[3]) / 2 >= cy ? 1 : -1;
      panel.position.set(mx, sill + hgt / 2 - 0.12, mz + sign * thick);
      panel.rotation.y = sign > 0 ? Math.PI : 0;
    } else {
      const sign = (r[0] + r[2]) / 2 >= cx ? 1 : -1;
      panel.position.set(mx + sign * thick, sill + hgt / 2 - 0.12, mz);
      panel.rotation.y = -sign * Math.PI / 2;
    }
    scene.add(panel);
  }
}
// 천장이 없는 장면(옛 페이로드)이어도 실내 사진이 되게 천장을 보강해요.
function addCeiling(scene, geo, ceilingM) {
  if (!geo || !Array.isArray(geo.bounds)) return;
  const [bx0, by0, bx1, by1] = geo.bounds;
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry((bx1 - bx0) / 1000, (by1 - by0) / 1000),
    new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.97 }));
  ceil.rotation.x = Math.PI / 2; // 아랫면이 보이게
  ceil.position.y = (ceilingM || 2.3) + 0.012;
  scene.add(ceil);
}

async function buildScene() {
  if (demo) return demoScene();
  // 본체(three r147)의 EdgesGeometry(가구 윤곽선)·ExtrudeGeometry(트리 별)는 r163 ObjectLoader가
  // 되읽지 못해요(fromJSON 없음). 정점 데이터는 그대로 두고 일반 BufferGeometry로 바꿔 읽어요.
  for (const g of payload.scene.geometries || []) {
    if (g.type === 'EdgesGeometry' && g.geometry) {
      const uuid = g.uuid; Object.assign(g, g.geometry); g.uuid = uuid; delete g.geometry; delete g.thresholdAngle;
    } else if (g.type === 'ExtrudeGeometry' && g.data && g.data.attributes) {
      g.type = 'BufferGeometry';
      delete g.parameters; delete g.shapes; delete g.options;
    }
  }
  const loader = new THREE.ObjectLoader();
  const scene = loader.parse(payload.scene);
  sanitize(scene);
  await waitTextures(scene);
  const cam = payload.camera;
  const meta = payload.meta || {};
  // 전체보기·3인칭에서 눌렀으면 위에서 본 카메라를 버리고 가구 중심 방 안 눈높이 구도로 바꿔요.
  const photo = meta.autoPhoto ? choosePhotoCamera(meta.geo) : null;
  const camera = new THREE.PerspectiveCamera(photo ? photo.fov : Math.min(cam.fov, 55), 1, 0.03, 120);
  if (photo) {
    camera.position.fromArray(photo.position);
    camera.lookAt(photo.target[0], photo.target[1], photo.target[2]);
  } else {
    camera.position.fromArray(cam.position);
    camera.quaternion.fromArray(cam.quaternion);
  }
  camera.updateMatrixWorld();
  if (photo || meta.autoPhoto) { addCeiling(scene, meta.geo, meta.ceilingM); addWindowSky(scene, meta.geo, meta.ceilingM); }
  addLighting(scene, photo ? 'photo' : (meta.mode || 'ov'), camera, photo && photo.focus, meta.ceilingM, meta.geo);
  return { scene, camera, aspect: Math.max(4 / 3, photo ? photo.aspect : (cam.aspect || 4 / 3)) }; // 세로 화면에서도 가로 사진 구도로(천장이 화면 절반을 차지하지 않게)
}

// 데모 장면: 부모 없이 열었을 때 속도 측정 + 실사 느낌 확인용 거실.
// 오늘의집 렌더 참고 구도: 왼쪽 소파·액자·조명, 가운데 러그·유리 테이블, 오른쪽 TV, 끝 창+속커튼.
function demoTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function demoScene() {
  const scene = new THREE.Scene();
  const M = (c, r = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
  const add = (geo, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  };
  const box = (w, h, d, x, y, z, mat, ry = 0) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry);
  const cush = (w, h, d, x, y, z, mat, ry = 0) => { const m = add(new THREE.SphereGeometry(0.5, 24, 16), mat, x, y, z, ry); m.scale.set(w, h, d); return m; };

  // 마루 바닥: 밝은 오크 판자 무늬 + 낮은 거칠기로 창빛 반사
  const floorTex = demoTex(512, 512, (x, w, h) => {
    x.fillStyle = '#d9bd97'; x.fillRect(0, 0, w, h);
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const y = r * h / rows;
      x.fillStyle = `rgba(${205 + Math.random() * 22},${178 + Math.random() * 18},${138 + Math.random() * 16},.5)`;
      x.fillRect(0, y, w, h / rows);
      for (let i = 0; i < 22; i++) { x.strokeStyle = `rgba(140,105,65,${0.1 + Math.random() * 0.18})`; x.lineWidth = 1;
        x.beginPath(); const gy = y + Math.random() * h / rows; x.moveTo(0, gy); x.bezierCurveTo(w * .3, gy + 3, w * .7, gy - 3, w, gy + 2); x.stroke(); }
      x.fillStyle = 'rgba(120,90,55,.5)'; x.fillRect(0, y, w, 2);
      x.fillRect(((r * 197) % w), y, 2, h / rows);
    }
  });
  floorTex.repeat.set(2, 2);
  const floor = add(new THREE.PlaneGeometry(7.4, 5.6), M(0xffffff, 0.42, { map: floorTex }), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;

  const wall = M(0xf5efe4, 0.96);
  // 창 벽(뒤): 창 구멍을 남기고 네 조각으로
  box(1.95, 2.6, 0.1, -2.72, 1.3, -2.85, wall); box(1.95, 2.6, 0.1, 2.72, 1.3, -2.85, wall);
  box(3.5, 0.25, 0.1, 0, 0.125, -2.85, wall); box(3.5, 0.2, 0.1, 0, 2.55, -2.85, wall);
  box(0.1, 2.6, 5.6, -3.7, 1.3, 0, wall);             // 왼쪽 벽
  box(0.1, 2.6, 5.6, 3.7, 1.3, 0, wall);              // 오른쪽 벽
  box(7.4, 0.1, 5.6, 0, 2.65, 0, M(0xfbf8f1, 0.97));  // 천장
  // 걸레받이
  box(7.4, 0.09, 0.03, 0, 0.045, -2.78, M(0xe8ddcb, 0.6));
  box(0.03, 0.09, 5.6, -3.63, 0.045, 0, M(0xe8ddcb, 0.6));
  box(0.03, 0.09, 5.6, 3.63, 0.045, 0, M(0xe8ddcb, 0.6));

  // 끝 창: 밝은 바깥 + 창틀 + 속커튼 양쪽
  const outsideTex = demoTex(256, 192, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#a8cbe8'); g.addColorStop(.55, '#e8f2f8'); g.addColorStop(.72, '#cfd8dc'); g.addColorStop(1, '#9aa5a8');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(130,145,155,${.25 + Math.random() * .3})`;
      const bw = 10 + Math.random() * 26, bh = 8 + Math.random() * 30; x.fillRect(Math.random() * w, h * .72 - bh, bw, bh); }
  });
  const outside = M(0xffffff, 1, { map: outsideTex, emissive: 0xffffff, emissiveMap: outsideTex, emissiveIntensity: 0.55 });
  box(3.4, 2.1, 0.05, 0, 1.35, -2.93, outside);
  const frame = M(0xf7f7f5, 0.4);
  box(3.5, 0.07, 0.09, 0, 2.43, -2.82, frame); box(3.5, 0.07, 0.09, 0, 0.28, -2.82, frame);
  [-1.72, -0.58, 0.58, 1.72].forEach(x => box(0.06, 2.2, 0.09, x, 1.35, -2.82, frame));
  const sheer = M(0xfdfaf2, 0.95, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  [-1, 1].forEach(sd => {
    const geo = new THREE.PlaneGeometry(0.95, 2.45, 36, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) / 0.95 * Math.PI * 10) * 0.055);
    geo.computeVertexNormals();
    add(geo, sheer, sd * 1.55, 1.28, -2.68);
  });
  const rod = add(new THREE.CylinderGeometry(0.014, 0.014, 4.1, 12), M(0x9da2a8, 0.35, { metalness: 0.7 }), 0, 2.52, -2.68);
  rod.rotation.z = Math.PI / 2;

  // 왼쪽 벽 액자 2개
  const artTex = demoTex(256, 320, (x, w, h) => { x.fillStyle = '#f4efe4'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#d9a13b'; x.beginPath(); x.arc(w * .62, h * .42, w * .26, Math.PI, 0); x.lineTo(w * .88, h * .78); x.lineTo(w * .36, h * .78); x.closePath(); x.fill();
    x.fillStyle = 'rgba(125,148,168,.75)'; x.beginPath(); x.ellipse(w * .36, h * .34, w * .24, h * .1, -.5, 0, 7); x.fill(); });
  [[-1.15, 0.95, 1.15], [-0.05, 0.62, 0.8]].forEach(([z, aw, ah]) => {
    box(0.04, ah, aw, -3.62, 1.62, z, M(0xb98f62, 0.55));
    box(0.015, ah - 0.08, aw - 0.08, -3.59, 1.62, z, M(0xffffff, 0.85, { map: artTex }));
  });

  // 소파(왼쪽 벽, 오른쪽을 봄): 아이보리 패브릭 + 쿠션
  const fabTex = demoTex(128, 128, (x, w, h) => { x.fillStyle = '#f4f1ec'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) { x.fillStyle = `rgba(110,95,80,${.08 + (i % 4) * .025})`; x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); } });
  fabTex.repeat.set(3, 3);
  const sofaM = M(0xe9dfca, 0.95, { map: fabTex });
  const sx = -2.95, sz = -0.35;
  box(0.95, 0.34, 2.5, sx, 0.3, sz, sofaM);
  box(0.24, 0.62, 2.5, sx - 0.36, 0.62, sz, sofaM);
  [-1, 1].forEach(k => box(0.95, 0.55, 0.24, sx, 0.55, sz + k * 1.13, sofaM));
  [-0.58, 0.58].forEach(dz => {
    cush(0.62, 0.2, 1.08, sx + 0.1, 0.52, sz + dz, sofaM);
    const bc = cush(0.17, 0.5, 1.08, sx - 0.22, 0.78, sz + dz, sofaM); bc.rotation.z = 0.1;
  });
  const p1 = cush(0.15, 0.42, 0.42, sx - 0.12, 0.72, sz - 0.82, M(0xe4d9c4, 0.95)); p1.rotation.set(0.1, 0.2, 0.15);
  const p2 = cush(0.15, 0.4, 0.4, sx - 0.12, 0.7, sz + 0.85, M(0xc47b58, 0.95)); p2.rotation.set(-0.08, -0.15, 0.12);
  [[-0.4, -1.15], [0.4, -1.15], [-0.4, 1.15], [0.4, 1.15]].forEach(([dx, dz]) =>
    add(new THREE.CylinderGeometry(0.025, 0.02, 0.14, 10), M(0x8a6a48, 0.6), sx + dx, 0.07, sz + dz));

  // 머스터드 암체어(창 앞)
  const chairM = M(0xd9a13b, 0.92), chx = -1.7, chz = -2.05;
  cush(0.72, 0.22, 0.68, chx, 0.42, chz, chairM, 0.5);
  const chBack = cush(0.64, 0.72, 0.16, chx - 0.18, 0.82, chz - 0.22, chairM, 0.5); chBack.rotation.x = -0.16;
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10), M(0x55504a, 0.5, { metalness: 0.6 }), chx, 0.18, chz);
  add(new THREE.CylinderGeometry(0.3, 0.33, 0.03, 24), M(0x55504a, 0.5, { metalness: 0.6 }), chx, 0.02, chz);

  // 러그: 기하학 패턴
  const rugTex = demoTex(512, 384, (x, w, h) => { x.fillStyle = '#e9e2d4'; x.fillRect(0, 0, w, h);
    const tri = (pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(px * w, py * h) : x.moveTo(px * w, py * h)); x.closePath(); x.fill(); };
    tri([[0,1],[.34,.28],[.52,1]], '#4a4d55'); tri([[.34,.28],[.58,.62],[.52,1]], '#d9a13b');
    tri([[.58,.62],[.86,.18],[1,.72],[.72,1],[.52,1]], '#8d929c'); tri([[.86,.18],[1,0],[1,.72]], '#e5ddcb');
    tri([[0,0],[.3,0],[.34,.28],[0,.62]], '#c9c2b2'); tri([[.3,0],[.62,0],[.58,.62],[.34,.28]], '#f0e9da');
    tri([[.62,0],[.86,.18],[.58,.62]], '#5d6068'); tri([[0,.62],[.34,.28],[0,1]], '#d9a13b');
    for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(90,75,55,${Math.random() * .1})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); } });
  rugTex.repeat.set(1.5, 1.5);
  box(2.5, 0.018, 3.3, -0.55, 0.009, -0.3, M(0xffffff, 1, { map: rugTex }));

  // 유리 타원 테이블 + 책·화병
  const glassTop = add(new THREE.CylinderGeometry(0.5, 0.5, 0.025, 44),
    new THREE.MeshPhysicalMaterial({ color: 0xdfe9e6, roughness: 0.08, transparent: true, opacity: 0.5 }), -0.7, 0.42, -0.35);
  glassTop.scale.set(0.72, 1, 1.25);
  [[-0.22, -0.42], [0.22, -0.42], [-0.22, 0.42], [0.22, 0.42]].forEach(([dx, dz]) =>
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.41, 10), M(0x8a6a48, 0.55), -0.7 + dx, 0.205, -0.35 + dz));
  box(0.24, 0.03, 0.32, -0.78, 0.45, -0.62, M(0xc47b58, 0.9), 0.25);
  add(new THREE.CylinderGeometry(0.045, 0.065, 0.17, 16), M(0x8a9a7b, 0.5), -0.58, 0.52, -0.05);

  // 오른쪽 TV장(딥블루) + 켜진 TV 화면
  box(0.42, 0.44, 2.3, 3.35, 0.3, -0.35, M(0x33506e, 0.55));
  [-0.58, 0, 0.58].forEach(dz => {
    box(0.02, 0.34, 0.52, 3.13, 0.3, -0.35 + dz, M(0x2b4560, 0.5));
    add(new THREE.SphereGeometry(0.016, 10, 8), M(0xd4a017, 0.3, { metalness: 0.7 }), 3.11, 0.3, -0.35 + dz);
  });
  [[-1.02], [1.02]].forEach(([dz]) => add(new THREE.CylinderGeometry(0.02, 0.015, 0.12, 8), M(0x6b5138, 0.6), 3.35, 0.06, -0.35 + dz));
  const tvTex = demoTex(512, 288, (x, w, h) => {
    const sky = x.createLinearGradient(0, 0, 0, h * .62); sky.addColorStop(0, '#7fb2dd'); sky.addColorStop(.7, '#d9e9f4'); sky.addColorStop(1, '#f4e8d2');
    x.fillStyle = sky; x.fillRect(0, 0, w, h);
    const mtn = (base, peak, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, base);
      [[.14,peak+.1],[.3,peak],[.45,peak+.16],[.62,peak+.02],[.78,peak+.14],[1,peak+.06]].forEach(([px,py]) => x.lineTo(px*w, py*h));
      x.lineTo(w, base); x.closePath(); x.fill(); };
    mtn(h*.66, h*.2, '#8d7d95'); mtn(h*.72, h*.34, '#6d6a7d');
    const field = x.createLinearGradient(0, h*.62, 0, h); field.addColorStop(0, '#c8a34e'); field.addColorStop(1, '#8f7a34');
    x.fillStyle = field; x.beginPath(); x.moveTo(0, h*.72); x.quadraticCurveTo(w*.5, h*.58, w, h*.7); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fill();
  });
  box(0.05, 1.02, 1.82, 3.42, 1.18, -0.35, M(0x14161a, 0.3));
  box(0.015, 0.96, 1.76, 3.39, 1.18, -0.35, M(0xffffff, 0.25, { map: tvTex, emissive: 0xffffff, emissiveMap: tvTex, emissiveIntensity: 0.45 }));

  // 스탠드 조명(왼쪽 앞, 삼각 다리 + 따뜻한 갓)
  const lx = -3.15, lz = 1.55;
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + .5;
    const leg = add(new THREE.CylinderGeometry(0.011, 0.011, 1.42, 10), M(0x9da2a8, 0.35, { metalness: 0.7 }), lx + Math.cos(a) * .16, 0.71, lz + Math.sin(a) * .16);
    leg.rotation.z = Math.cos(a) * .2; leg.rotation.x = -Math.sin(a) * .2; }
  add(new THREE.CylinderGeometry(0.21, 0.27, 0.4, 28, 1, true),
    M(0xfff3e0, 0.95, { emissive: 0xffc98a, emissiveIntensity: 0.35, side: THREE.DoubleSide }), lx, 1.52, lz);
  add(new THREE.SphereGeometry(0.05, 14, 10), M(0xfff6e0, 0.6, { emissive: 0xffd9a0, emissiveIntensity: 0.8 }), lx, 1.47, lz);
  const lampLight = new THREE.PointLight(0xffd9a8, 1.2, 0, 2);
  lampLight.position.set(lx, 1.47, lz); scene.add(lampLight);

  // 화분(창 옆)
  const px = 2.35, pz = -2.3;
  add(new THREE.CylinderGeometry(0.19, 0.15, 0.38, 20), M(0xe7e2da, 0.8), px, 0.19, pz);
  add(new THREE.CylinderGeometry(0.025, 0.035, 0.85, 10), M(0x6b5138, 0.9), px, 0.8, pz);
  const greens = [0x5f8a58, 0x6f9a63, 0x4e7a4c, 0x7fae72];
  for (let k = 0; k < 11; k++) { const a = k * 2.4, rr = (k % 3) * 0.14;
    const leaf = cush(0.44 + (k % 3) * 0.08, 0.17, 0.3, px + Math.cos(a) * rr, 1.05 + (k % 4) * 0.19, pz + Math.sin(a) * rr, M(greens[k % 4], 0.95));
    leaf.rotation.set(Math.sin(a) * .5, a, Math.cos(a) * .5); }

  const camera = new THREE.PerspectiveCamera(52, 4 / 3, 0.05, 100);
  camera.position.set(0.15, 1.45, 5.1);
  camera.lookAt(-0.2, 0.9, -1.6);
  addLighting(scene, 'fp', camera, [0, 0, -0.3], 2.6, { bounds: [-3700, -2800, 3700, 2800], windows: [{ rect: [-1750, -2900, 1750, -2800] }] });
  return { scene, camera, aspect: 4 / 3 };
}

// QA용 빠른 미리보기: 패스 트레이싱 없이 같은 장면을 한 번만 그려 구도·소품을 확인해요.
async function rasterPreview() {
  const { scene, camera, aspect } = await buildScene();
  disposeScene(currentScene);
  currentScene = scene;
  const cv = $('renderCv');
  ensureContextListeners(cv);
  if (!renderer) renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0; // 미리보기(래스터)는 직접광만이라 본 렌더보다 살짝 밝게
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    if (o.isDirectionalLight) { o.castShadow = true; o.shadow.mapSize.set(2048, 2048);
      Object.assign(o.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 }); o.shadow.bias = -0.0005; }
  });
  camera.aspect = aspect; camera.updateProjectionMatrix();
  renderer.setSize(960, Math.round(960 / aspect), false);
  renderer.render(scene, camera);
  setStatus('미리보기예요. (실사 렌더 아님)');
}

// 장면이 들고 있는 GPU 자원(도형·재질·텍스처)을 돌려줘요. 다시 만들기를 반복하면
// 예전엔 장면이 쌓여 모바일에서 그래픽 메모리가 부족해질 수 있었어요.
// 캔버스에 이미 그려진 그림은 그대로 남아 저장에는 영향이 없어요.
function disposeScene(scene) {
  if (!scene) return;
  const seen = new Set();
  const drop = (x) => { if (x && !seen.has(x)) { seen.add(x); try { x.dispose(); } catch (e) { /* 무시 */ } } };
  scene.traverse((o) => {
    drop(o.geometry);
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) { for (const k in m) { const v = m[k]; if (v && v.isTexture) drop(v); } drop(m); }
  });
  drop(scene.environment);
  if (scene.background && scene.background !== scene.environment) drop(scene.background);
  if (currentScene === scene) currentScene = null;
}

// ---------- 렌더 ----------
function stopRender() {
  if (rafId) cancelAnimationFrame(rafId);
  if (renderer && renderer.renderLists) { try { renderer.renderLists.dispose(); } catch (e) { /* 무시 */ } }
  rafId = 0;
  if (pathTracer) { try { pathTracer.dispose(); } catch (e) { /* 무시 */ } pathTracer = null; }
  disposeScene(currentScene);
}
function fail(reason, msg, runId, err) {
  if (runId != null && !runGate.isCurrent(runId)) return; // 취소된 이전 실행의 늦은 실패 무시
  if (!state.to('failed')) return;
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  // 즉시 폴백하면 재시도 화면이 사라진다. 사용자가 다시 시도/빠른 사진/닫기를 고르게 둔다.
  showIdle(msg || '실사 사진을 만들지 못했어요. 다시 시도하거나 빠른 사진으로 저장해 주세요.', '다시 시도'); diag(err || new Error(reason));
  saveBtn.hidden = true; saveBtn.disabled = true;
  statusEl.classList.add('err');
  focusBtn(startBtn.disabled ? fastBtn : startBtn);
}

// 컨텍스트 손실·너무 느림이면 가벼운 설정으로 한 번만 자동 재시도해요.
// 두 번째도 안 되면 실패로 안내하고 저장 버튼은 비활성으로 둬요(흰 사진 저장 방지).
function scheduleRetry(msg) {
  if (renderAttempt >= 1 || (!payload && !demo)) return false;
  // 재시도까지 합쳐 최대 3분: 남은 시간이 부족하면 또 시작하지 않고 실패로 안내해요.
  const elapsedSession = sessionStartedAt ? performance.now() - sessionStartedAt : 0;
  retryBudgetMs = Math.floor(MAX_RENDER_MS - elapsedSession - 10_000);
  if (retryBudgetMs < 45_000) return false;
  renderAttempt += 1;
  retryArmed = true;
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  showIdle(msg, '다시 시도');
  if (contextLost) {
    pendingRetry = true;
    setStatus(msg + ' 그래픽 복구를 기다리는 중이에요…');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if (!pendingRetry) return;
      pendingRetry = false;
      fail('context-lost', '그래픽이 복구되지 않았어요. 빠른 사진으로 저장하거나 다시 시도해 주세요.', null, new Error('WebGL context lost (not restored)'));
    }, 10_000);
  } else {
    setTimeout(() => { if (retryArmed) startBtn.click(); }, 350);
  }
  return true;
}

let contextListenersOn = false;
function ensureContextListeners(cv) {
  if (contextListenersOn || !cv) return;
  contextListenersOn = true;
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // 복구(restored)를 받을 수 있게 해요
    contextLost = true;
    saveBtn.hidden = true;
    saveBtn.disabled = true;
    if (activeRunId && (state.state === 'preparing' || state.state === 'rendering')) {
      if (!scheduleRetry('그래픽 메모리가 부족해 가벼운 설정으로 다시 만들어요.')) {
        fail('context-lost', '기기 그래픽 메모리가 부족해요. 빠른 사진으로 저장하거나 다시 시도해 주세요.', activeRunId, new Error('WebGL context lost'));
      }
    } else if (state.state === 'done') {
      setStatus('그래픽이 끊겨 사진이 사라졌어요. 다시 만들어 주세요.', true);
    }
  });
  cv.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    if (renderer && renderer.renderLists) { try { renderer.renderLists.dispose(); } catch (err) { /* 무시 */ } }
    if (pendingRetry) {
      pendingRetry = false;
      clearTimeout(retryTimer);
      setTimeout(() => { if (retryArmed) startBtn.click(); }, 100);
    }
  });
}

// 완성 캔버스가 사실상 빈 화면인지 작은 크기로 줄여 검사해요.
function canvasIsBlank() {
  try {
    const cv = $('renderCv');
    const c = document.createElement('canvas'); c.width = 64; c.height = 48;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(cv, 0, 0, 64, 48);
    const d = g.getImageData(0, 0, 64, 48).data;
    let white = 0, sum = 0, sq = 0; const n = 64 * 48;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      sum += lum; sq += lum * lum;
      if (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245) white++;
    }
    const mean = sum / n;
    return isBlankImage({ whiteRatio: white / n, stddev: Math.sqrt(Math.max(0, sq / n - mean * mean)) });
  } catch (e) { return false; }
}

startBtn.onclick = () => {
  if (!payload && !demo) return;
  if (!retryArmed) { renderAttempt = 0; sessionStartedAt = performance.now(); retryBudgetMs = 0; } // 사용자가 직접 다시 만들면 기본 설정부터
  retryArmed = false;
  pendingRetry = false;
  clearTimeout(retryTimer);
  saveBtn.hidden = true;
  saveBtn.disabled = true;
  if (finishedCanvas) { finishedCanvas.remove(); finishedCanvas = null; $('renderCv').hidden = false; }
  maxPct = 0;
  const runId = runGate.begin();
  activeRunId = runId;
  state = createRenderState();
  if (!state.to('preparing')) return;
  startBtn.hidden = true;
  saveBtn.hidden = true;
  cancelBtn.hidden = false;
  barEl.hidden = false;
  setProgress(0);
  setStatus('장면을 준비하고 있어요… (처음엔 조금 걸려요)');

  // UI가 먼저 그려진 뒤 무거운 준비를 시작한다.
  requestAnimationFrame(() => setTimeout(() => startRender(runId), 30));
};

async function startRender(runId) {
  if (!runGate.isCurrent(runId) || state.state !== 'preparing') return; // 예약 뒤 취소한 경우
  try {
    const cv = $('renderCv');
    ensureContextListeners(cv);
    if (contextLost) {
      if (!scheduleRetry('그래픽 메모리가 부족해 가벼운 설정으로 다시 만들어요.')) {
        fail('context-lost', '기기 그래픽 메모리가 부족해요. 빠른 사진으로 저장하거나 다시 시도해 주세요.', runId, new Error('WebGL context lost'));
      }
      return;
    }
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = LIGHTING.exposure;
    }
    if (!renderer.capabilities.isWebGL2) {
      fail('no-webgl2', '이 기기에서는 실사 렌더를 쓸 수 없어요. 빠른 사진으로 저장할 수 있어요.', runId, new Error('WebGL2 unavailable'));
      return;
    }
    stopRender(); // 새 장면을 만들기 전에 이전 장면·트레이서 메모리를 먼저 돌려줘요(동시 보유 방지)
    const { scene, camera, aspect } = await buildScene();
    if (!runGate.isCurrent(runId) || state.state !== 'preparing') { disposeScene(scene); return; }
    plan = renderPlan(aspect, renderAttempt > 0 ? { ...RENDER_RETRY_PLAN, budgetMs: Math.min(RENDER_RETRY_PLAN.budgetMs, retryBudgetMs || RENDER_RETRY_PLAN.budgetMs), ...planOverrides } : planOverrides);
    outW = plan.width;
    outH = plan.height;
    camera.aspect = outW / outH;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(1);
    renderer.setSize(outW, outH, false);

    currentScene = scene;
    pathTracer = new WebGLPathTracer(renderer);
    pathTracer.bounces = plan.bounces;
    if ('transmissiveBounces' in pathTracer) pathTracer.transmissiveBounces = 2;
    // 내부 계산 해상도를 품질마다 달리해요. 빠르게는 절반 크기로 계산해 키우고,
    // 깨끗하게는 원본 크기로 계산해요. 저장 크기는 선택한 크기 그대로예요.
    pathTracer.renderScale = plan.renderScale;
    pathTracer.tiles.set(plan.tiles, plan.tiles); // 잘게 나눠 한 번의 GPU 작업이 길어지지 않게(컨텍스트 손실 방지)
    pathTracer.minSamples = 1;
    pathTracer.renderDelay = 0;
    pathTracer.fadeDuration = 0;
    pathTracer.rasterizeScene = false; // 패스 트레이싱과 겹쳐 일반 렌더까지 돌리지 않아요(속도)
    if ('multipleImportanceSampling' in pathTracer) pathTracer.multipleImportanceSampling = true;
    if ('filteredGlossyFactor' in pathTracer) pathTracer.filteredGlossyFactor = 0.65; // 반짝이는 노이즈 줄이기
    pathTracer.setScene(scene, camera);

    targetSamples = plan.samples;
    startedAt = performance.now();
    lastSamples = 0;
    lastSyncSample = 0;
    rateMark = null;
    adapted = false;
    if (!runGate.isCurrent(runId) || !state.to('rendering')) return;
    setStatus(`사진 만드는 중… 0% (${outW}×${outH} 저장 · 내부 ${plan.internalWidth}×${plan.internalHeight} 계산 · ${targetSamples}샘플)`);
    loop(runId);
  } catch (err) {
    console.warn('render exception', err);
    fail('exception', '실사 사진을 만들지 못했어요. 빠른 사진으로 저장할 수 있어요.', runId, err);
  }
}

function loop(runId) {
  if (!runGate.isCurrent(runId) || state.state !== 'rendering' || !pathTracer) return;
  try {
    pathTracer.renderSample();
  } catch (err) {
    console.warn('renderSample exception', err);
    fail('render-exception', undefined, runId, err);
    return;
  }
  const samplesF = pathTracer.samples; // 타일 단위라 소수점으로 늘어요. 속도 측정은 이 값으로 해요
  // GPU 작업은 큐에 쌓일 수 있어, 동기화 없이는 속도 측정·진행률이 실제 완료보다 앞서가요
  // (느린 기기에서 예산을 넘겨 큐에 쌓인 샘플까지 다 기다리는 일이 생겨요).
  // 2샘플마다 1픽셀만 읽어 실제 완료 시점을 확인해요. 빠른 기기에서는 비용이 거의 없어요.
  if (renderer && samplesF - lastSyncSample >= 2) {
    lastSyncSample = samplesF;
    try {
      const gl = renderer.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    } catch (e) { /* 동기화 실패해도 렌더는 계속해요 */ }
  }
  const samples = Math.floor(samplesF);
  lastSamples = samples;
  const now = performance.now();
  // 적응형 샘플: 첫 샘플(컴파일 포함)을 지나면 속도를 재서, 예산 안에 끝날 만큼만
  // 목표를 줄여요. 짧은 구간의 우연한 지연으로 목표가 과하게 떨어지지 않게
  // 측정 구간이 쌓인 뒤에만 판단해요(rateWindowReady).
  if (plan && samplesF >= 0.5 && !rateMark) rateMark = { samples: samplesF, at: now };
  if (plan && rateMark && rateWindowReady({
    windowSamples: samplesF - rateMark.samples, windowMs: now - rateMark.at,
    elapsedMs: now - startedAt, budgetMs: plan.budgetMs,
  })) {
    // 목표는 계획 상한(plan.samples) 기준으로 다시 계산해요. 초반 속도 측정(컴파일 포함)에
    // 한 번 줄었던 목표도 실제 속도가 빠르면 다시 올라가 샘플을 더 쌓아요.
    // (예전엔 줄인 목표가 고정돼 빠른 기기도 18샘플에서 끝났어요)
    const fit = adaptiveTarget({
      samples: samplesF, rateStartSamples: rateMark.samples, rateElapsedMs: now - rateMark.at,
      elapsedMs: now - startedAt, target: plan.samples,
      budgetMs: plan.budgetMs, minSamples: plan.minSamples, reserveMs: plan.finishReserveMs,
    });
    if (fit !== targetSamples) { targetSamples = fit; adapted = fit < plan.samples; }
  }
  if (plan && renderAttempt === 0 && rateMark && shouldRetryEarly({
    samples: samplesF, rateStartSamples: rateMark.samples, rateElapsedMs: now - rateMark.at,
    elapsedMs: now - startedAt, budgetMs: plan.budgetMs, minSamples: plan.minSamples, reserveMs: plan.finishReserveMs,
  })) {
    if (!scheduleRetry('기기 속도에 맞춰 가벼운 설정으로 바꿔 3분 안에 만들어요.')) {
      fail('too-slow', '이 기기에서는 실사 렌더가 너무 느려요. 빠른 사진으로 저장하거나 다시 시도해 주세요.', runId, new Error('render too slow early: ' + samples + ' samples'));
    }
    return;
  }
  if (plan && shouldAbortRender({
    elapsedMs: now - startedAt, samples: samplesF, budgetMs: plan.budgetMs, minSamples: plan.minSamples,
  })) {
    if (!scheduleRetry('기기 속도가 느려 가벼운 설정으로 다시 만들어요.')) {
      fail('too-slow', '이 기기에서는 실사 렌더가 너무 느려요. 빠른 사진으로 저장하거나 다시 시도해 주세요.', runId, new Error('render too slow: ' + samples + ' samples'));
    }
    return;
  }
  if (plan && shouldFinishRender({
    elapsedMs: now - startedAt, samples, budgetMs: plan.budgetMs, minSamples: plan.minSamples,
  })) {
    finish(runId); // 예산을 넘기면 더 기다리지 않고 지금 결과로 마무리해요(단계별 상한)
    return;
  }
  const wd = watchdog({ samples, startedAt, now });
  if (wd) {
    fail(wd, '너무 오래 걸려요. 빠른 사진으로 저장할 수 있어요. (크기를 줄이면 될 수도 있어요)', runId);
    return;
  }
  const pct = maxPct = Math.max(maxPct, progressPercent(samplesF, targetSamples)); // 목표가 다시 올라가도 막대는 뒤로 안 가요
  setProgress(pct);
  const eta = formatEta(rateMark ? etaFromRate({ samples: samplesF, targetSamples, rateStartSamples: rateMark.samples, rateElapsedMs: now - rateMark.at }) : null);
  setProgressStatus(`사진 만드는 중… ${pct}% (${samples}/${targetSamples}샘플 · ${Math.floor((now-startedAt)/1000)}초/최대 3분)${eta ? ' · ' + eta : ''}${adapted ? ' · 기기 속도에 맞춰 줄였어요' : ''}`);
  if (samples >= targetSamples) {
    finish(runId);
    return;
  }
  rafId = requestAnimationFrame(() => loop(runId));
}

// 마무리 노이즈 제거: 라이브러리 DenoiseMaterial이 실기기 결과에 반영되지 않아
// (σ≈18 그대로) 자체 필터(denoisePixels)로 바꿨어요. 내부 해상도(절반 크기)로 줄여
// 중간값+양방향 필터를 돌리고 다시 키워요. 전후 노이즈 지표를 상태 문구에 남겨요.
async function denoiseCanvas() {
  if (!plan || !(plan.denoise > 0)) return false;
  const cv = $('renderCv');
  const hw = plan.internalWidth || Math.max(160, Math.round(outW / 2)), hh = plan.internalHeight || Math.max(120, Math.round(outH / 2));
  const half = document.createElement('canvas'); half.width = hw; half.height = hh;
  const hg = half.getContext('2d', { willReadFrequently: true });
  hg.imageSmoothingEnabled = true; hg.imageSmoothingQuality = 'high';
  hg.drawImage(cv, 0, 0, hw, hh);
  const img = hg.getImageData(0, 0, hw, hh);
  const before = noiseSigma(img.data, hw, hh);
  const dn = denoisePlan(lastSamples, plan.denoise);
  img.data.set(denoisePixels(img.data, hw, hh, dn));
  let after = noiseSigma(img.data, hw, hh);
  if (after > 4.5) { // 아직 점박이면 한 번 더. 너무 세게 하면 흐려져요
    img.data.set(denoisePixels(img.data, hw, hh, { rangeSigma: dn.rangeSigma + 6, median: true }));
    after = noiseSigma(img.data, hw, hh);
  }
  hg.putImageData(img, 0, 0);
  const full = document.createElement('canvas'); full.width = outW; full.height = outH;
  const fg = full.getContext('2d');
  fg.imageSmoothingEnabled = true; fg.imageSmoothingQuality = 'high';
  fg.drawImage(half, 0, 0, outW, outH);
  full.id = 'renderDoneCv';
  full.setAttribute('aria-label', '실사 렌더 완성 사진');
  full.style.cssText = cv.style.cssText;
  full.className = cv.className;
  cv.after(full);
  cv.hidden = true;
  finishedCanvas = full;
  finishedCanvas.dataset.noise = `${before.toFixed(1)}→${after.toFixed(1)}`;
  finishedCanvas.dataset.denoised = '1';
  return true;
}

async function finish(runId) {
  if (!runGate.isCurrent(runId)) return;
  // 품질 하한 미달·빈 화면·컨텍스트 손실이면 성공으로 저장하지 않아요.
  if (contextLost || (plan && lastSamples < plan.minSamples) || canvasIsBlank()) {
    if (!scheduleRetry('사진 품질이 부족해 가벼운 설정으로 다시 만들어요.')) {
      fail('low-quality', '사진을 제대로 만들지 못했어요. 빠른 사진으로 저장하거나 다시 시도해 주세요.', runId,
        new Error('low quality: ' + lastSamples + ' samples, contextLost=' + contextLost));
    }
    return;
  }
  if (!state.to('done')) return;
  activeRunId = 0;
  stopRender();
  setProgress(100);
  setStatus('노이즈를 다듬고 있어요…');
  let denoised = false;
  try { denoised = await denoiseCanvas(); } catch (e) { console.warn('denoise fail', e); }
  if (!denoised || !finishedCanvas || finishedCanvas.dataset.denoised !== '1') {
    // 디노이즈 안 된 원본(점박이)은 저장하게 두지 않아요.
    saveBtn.hidden = true; saveBtn.disabled = true;
    showIdle('노이즈 제거에 실패해 저장할 수 없어요. 다시 만들어 주세요.', '다시 만들기');
    statusEl.classList.add('err'); focusBtn(startBtn); return;
  }
  if (contextLost || canvasIsBlank()) { // 다듬는 중에 그래픽이 끊기면 흰 사진을 저장하게 두지 않아요
    saveBtn.hidden = true; saveBtn.disabled = true;
    showIdle('그래픽이 끊겨 사진이 사라졌어요. 다시 만들어 주세요.', '다시 만들기');
    statusEl.classList.add('err');
    focusBtn(startBtn);
    return;
  }
  const secs = Math.max(1, Math.round((performance.now() - startedAt) / 1000));
  cancelBtn.hidden = true;
  saveBtn.hidden = false;
  saveBtn.disabled = false;
  startBtn.hidden = false;
  startBtn.disabled = false;
  startBtn.textContent = '다시 만들기';
  setStatus(`다 됐어요. ${outW}×${outH} · ${lastSamples}샘플 · 약 ${secs}초${denoised ? ` · 노이즈 다듬음(σ ${finishedCanvas.dataset.noise})` : ''}. "이 사진 저장하기"를 눌러 주세요.`);
  focusBtn(saveBtn);
  post({ type: 'mirijip-render-done', width: outW, height: outH, samples: lastSamples });
}

// ---------- 저장 (기존 사진 저장과 같은 캡션 바) ----------
saveBtn.onclick = async () => {
  if (saveBtn.disabled || state.state !== 'done' || contextLost || !finishedCanvas || finishedCanvas.dataset.denoised !== '1' || (plan && lastSamples < plan.minSamples)) return;
  try {
    const cv = finishedCanvas; // 디노이즈된 캔버스만 저장(원본 폴백 금지)
    const bar = Math.round(Math.max(48, outH * 0.06));
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH + bar;
    const g = c.getContext('2d');
    g.fillStyle = '#fffaf1';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(cv, 0, 0, outW, outH);
    const meta = (payload && payload.meta) || {};
    const title = meta.title || '미리집';
    g.fillStyle = '#3a2f26';
    g.font = `600 ${Math.round(bar * 0.38)}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    g.fillText(title + (meta.furnitureCount != null ? ` · 가구 ${meta.furnitureCount}개` : ''), Math.round(bar * 0.35), outH + bar / 2);
    g.fillStyle = '#a08b74';
    g.textAlign = 'right';
    g.font = `${Math.round(bar * 0.3)}px system-ui, sans-serif`;
    g.fillText('미리집', outW - Math.round(bar * 0.35), outH + bar / 2);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (!blob) throw new Error('toBlob failed');
    const fname = safeFileName(title);
    const file = new File([blob], fname, { type: 'image/png' });
    if (navigator.canShare && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        setStatus('보내기 창을 열었어요.');
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setStatus(`'${fname}' 파일을 내려받았어요.`);
  } catch (err) {
    console.warn(err);
    setStatus('사진을 저장하지 못했어요. 다시 눌러 주세요.', true);
  }
};
