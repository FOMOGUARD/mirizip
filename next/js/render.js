// 미리집 실사 렌더 분리 모듈 (render.html 전용)
// - 본체 viewer(three r147 전역 스크립트)와 버전이 달라 iframe 안에서 three 0.163 모듈로 따로 돈다.
// - 부모(viewer)가 postMessage로 장면 JSON(scene.toJSON) + 카메라를 넘기면, 가구 크기·배치 그대로
//   패스 트레이싱으로 빛만 다시 계산한다. AI 보정 없음.
// - 실패/미지원/시간 초과면 부모에게 알려 기존 "사진처럼 저장"(고해상도 캡처)으로 폴백한다.
// - 부모 없이 직접 열면 데모 장면으로 동작한다(실기기 속도 측정용).
import * as THREE from 'three';
import { WebGLPathTracer, GradientEquirectTexture } from 'three-gpu-pathtracer';
import {
  RESOLUTIONS, QUALITIES, preset, outputSize, progressPercent, etaSeconds, formatEta,
  validatePayload, materialPlan, nodeExcluded, createRenderState, createRunGate, statusDue, watchdog, safeFileName,
} from './render-core.js';

const $ = (id) => document.getElementById(id);
const statusEl = $('status'), barEl = $('bar'), barFill = $('barFill');
const startBtn = $('startBtn'), saveBtn = $('saveBtn'), cancelBtn = $('cancelBtn');
const fastBtn = $('fastBtn'), closeBtn = $('closeBtn'), resSel = $('resSel'), qSel = $('qSel');
const inParent = window.parent !== window;
window.__renderBooted = true;

for (const r of RESOLUTIONS) resSel.add(new Option(r.label, r.id));
for (const q of QUALITIES) qSel.add(new Option(q.label, q.id));
resSel.value = 'w1280';
qSel.value = 'normal';
if (matchMedia('(pointer: coarse)').matches) resSel.value = 'w960'; // 모바일 기본은 가볍게

let payload = null;       // 부모가 준 장면
let demo = false;
let state = createRenderState();
const runGate = createRunGate(); // 취소 뒤 늦게 깨어난 이전 실행이 새 실행을 건드리지 않게
let activeRunId = 0; // 컨텍스트 손실 리스너는 한 번만 붙으므로 현재 실행 번호를 따로 들고 있는다
let renderer = null, pathTracer = null, rafId = 0, startedAt = 0, targetSamples = 0;
let outW = 0, outH = 0, lastSamples = 0;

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
  if (inParent) window.parent.postMessage(msg, location.origin);
}
function showIdle(msg, startLabel) {
  barEl.hidden = true;
  startBtn.hidden = false;
  startBtn.textContent = startLabel || '사진 만들기';
  startBtn.disabled = !payload && !demo;
  saveBtn.hidden = true;
  cancelBtn.hidden = true;
  resSel.disabled = qSel.disabled = false;
  if (msg) setStatus(msg);
}

// ---------- 부모와 통신 ----------
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== window.parent) return;
  const d = e.data || {};
  if (d.type !== 'mirijip-render') return;
  const v = validatePayload(d);
  if (!v.ok) {
    showIdle('장면을 불러오지 못했어요. 빠른 사진으로 저장하거나 닫아 주세요.');
    statusEl.classList.add('err');
    focusBtn(fastBtn);
    return;
  }
  payload = d;
  demo = false;
  showIdle('준비됐어요. 크기와 깨끗함을 고르고 "사진 만들기"를 눌러 주세요.');
  focusBtn(startBtn);
});
post({ type: 'mirijip-render-ready' });

// 부모 없이 직접 열었거나 1.2초 안에 장면이 안 오면 데모 장면(속도 측정용)으로 연다.
setTimeout(() => {
  if (!payload && !inParent) {
    demo = true;
    showIdle('데모 장면이에요. 실기기에서 속도를 재 보세요. (미리집 화면에서 열면 지금 집이 나와요)');
    focusBtn(startBtn);
  } else if (!payload) {
    setStatus('집 장면을 기다리는 중이에요…');
  }
}, 1200);

closeBtn.onclick = () => {
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  post({ type: 'mirijip-render-closed' });
  if (!inParent) showIdle('닫을 창이 없어요. 탭을 닫아 주세요.');
};
fastBtn.onclick = () => {
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  if (inParent) post({ type: 'mirijip-render-fallback', reason: 'user-chose-fast' });
  else showIdle('데모에서는 빠른 사진 저장이 없어요. 미리집 화면에서 열어 주세요.');
};
cancelBtn.onclick = () => {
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
  const remove = [];
  scene.traverse((o) => {
    if (o !== scene && (nodeExcluded(o) || o.isLight || o.isCamera)) remove.push(o);
  });
  // 부모가 먼저 지워지면 자식 remove가 꼬이므로 깊은 것부터 지운다.
  remove.sort((a, b) => depth(b) - depth(a)).forEach((o) => o.parent && o.parent.remove(o));
  scene.traverse((o) => {
    if (!o.isMesh) return;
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
  t.colorSpace = THREE.SRGBColorSpace;
  // 패스 트레이서는 모든 텍스처의 wrap/보간이 같아야 한다(라이브러리 제약).
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
}
function convertMaterial(m) {
  if (!m) return new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9 });
  const plan = materialPlan(m);
  if (plan.action === 'glass') {
    // 그려 넣은 반사 줄 텍스처 대신 실제 유리: 빛이 통과하고 반사만 은은하게.
    return new THREE.MeshPhysicalMaterial({
      color: 0xeaf2f5, transparent: true, opacity: 0.12, roughness: 0.05,
      metalness: 0, side: m.side, depthWrite: false,
    });
  }
  if (plan.action === 'keep') {
    normalizeTexture(m.map);
    // 거울 등 발광으로 밝게 보이던 재질은 패스 트레이싱에서 과하게 빛나지 않게 줄인다.
    if (m.emissiveIntensity > 0.5) m.emissiveIntensity = 0.5;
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

function addLighting(scene, mode, camera) {
  const env = new GradientEquirectTexture();
  env.topColor.set(0xcfe2f0);
  env.bottomColor.set(0x8a7a66);
  env.update();
  scene.environment = env;
  scene.background = env;
  if ('environmentIntensity' in scene) scene.environmentIntensity = mode === 'ov' ? 0.55 : 0.35;
  const sun = new THREE.DirectionalLight(0xffe3b8, 2.6);
  sun.position.set(-5, 8, 6); // 본체 viewer의 햇빛 방향과 같게
  scene.add(sun);
  if (mode !== 'ov') {
    // 1·3인칭은 천장이 있어 환경광이 막힌다. 천장등처럼 은은한 점광원을 카메라 앞쪽 위에 둔다.
    // (가구·벽 형상은 바꾸지 않는 보이지 않는 빛이다. 밝기는 실기기 확인 후 조정 필요)
    const p = camera.position.clone();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const lamp = new THREE.PointLight(0xfff1dd, 14, 0, 2);
    lamp.position.set(p.x + fwd.x * 1.6, Math.min(2.15, p.y + 0.55), p.z + fwd.z * 1.6);
    scene.add(lamp);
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

async function buildScene() {
  if (demo) return demoScene();
  const loader = new THREE.ObjectLoader();
  const scene = loader.parse(payload.scene);
  sanitize(scene);
  await waitTextures(scene);
  const cam = payload.camera;
  const camera = new THREE.PerspectiveCamera(cam.fov, 1, 0.03, 120);
  camera.position.fromArray(cam.position);
  camera.quaternion.fromArray(cam.quaternion);
  camera.updateMatrixWorld();
  addLighting(scene, (payload.meta && payload.meta.mode) || 'ov', camera);
  return { scene, camera, aspect: cam.aspect || 4 / 3 };
}

// 데모 장면: 부모 없이 열었을 때 속도 측정용 작은 거실. (본체 데이터와 무관)
function demoScene() {
  const scene = new THREE.Scene();
  const M = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  box(6, 0.05, 5, 0, -0.025, 0, M(0xc9a06b, 0.55));
  box(6, 2.7, 0.1, 0, 1.35, -2.5, M(0xf3ead9, 0.95));
  box(0.1, 2.7, 5, -3, 1.35, 0, M(0xf3ead9, 0.95));
  const win = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 5, roughness: 1 });
  box(0.05, 1.6, 2.2, -2.93, 1.55, -0.7, win);
  const sofa = M(0xe8e0d2, 0.95);
  box(2.2, 0.35, 0.95, -0.4, 0.32, -1.75, sofa);
  box(2.2, 0.55, 0.22, -0.4, 0.72, -2.12, sofa);
  box(0.24, 0.55, 0.95, -1.55, 0.55, -1.75, sofa);
  box(0.24, 0.55, 0.95, 0.75, 0.55, -1.75, sofa);
  box(1.1, 0.05, 0.6, -0.4, 0.42, -0.55, M(0x9a6b42, 0.5));
  box(1.8, 0.4, 0.42, 1.9, 0.2, -2.2, M(0xd9c8ad, 0.6));
  box(1.5, 0.85, 0.05, 1.9, 1.05, -2.32, M(0x14161a, 0.1));
  const camera = new THREE.PerspectiveCamera(50, 4 / 3, 0.1, 100);
  camera.position.set(3.4, 2.6, 4.6);
  camera.lookAt(-0.3, 0.7, -0.6);
  addLighting(scene, 'ov', camera);
  return { scene, camera, aspect: 4 / 3 };
}

// ---------- 렌더 ----------
function stopRender() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  if (pathTracer) { try { pathTracer.dispose(); } catch (e) { /* 무시 */ } pathTracer = null; }
}
function fail(reason, msg, runId) {
  if (runId != null && !runGate.isCurrent(runId)) return; // 취소된 이전 실행의 늦은 실패 무시
  if (!state.to('failed')) return;
  runGate.invalidate();
  activeRunId = 0;
  stopRender();
  state = createRenderState();
  // 즉시 폴백하면 재시도 화면이 사라진다. 사용자가 다시 시도/빠른 사진/닫기를 고르게 둔다.
  showIdle(msg || '실사 사진을 만들지 못했어요. 다시 시도하거나 빠른 사진으로 저장해 주세요.', '다시 시도');
  statusEl.classList.add('err');
  focusBtn(startBtn.disabled ? fastBtn : startBtn);
}

startBtn.onclick = () => {
  if (!payload && !demo) return;
  const runId = runGate.begin();
  activeRunId = runId;
  state = createRenderState();
  if (!state.to('preparing')) return;
  startBtn.hidden = true;
  saveBtn.hidden = true;
  cancelBtn.hidden = false;
  resSel.disabled = qSel.disabled = true;
  barEl.hidden = false;
  setProgress(0);
  setStatus('장면을 준비하고 있어요… (처음엔 조금 걸려요)');

  // UI가 먼저 그려진 뒤 무거운 준비를 시작한다.
  requestAnimationFrame(() => setTimeout(() => startRender(runId), 30));
};

async function startRender(runId) {
  if (!runGate.isCurrent(runId) || state.state !== 'preparing') return; // 예약 뒤 취소한 경우
  try {
    const cv = $('cv');
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      cv.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        fail('context-lost', '기기 그래픽 메모리가 부족해요. 빠른 사진으로 저장할 수 있어요.', activeRunId);
      });
    }
    if (!renderer.capabilities.isWebGL2) {
      fail('no-webgl2', '이 기기에서는 실사 렌더를 쓸 수 없어요. 빠른 사진으로 저장할 수 있어요.', runId);
      return;
    }
    const { scene, camera, aspect } = await buildScene();
    if (!runGate.isCurrent(runId) || state.state !== 'preparing') return; // 준비 중에 취소/재시작한 경우
    const size = outputSize(preset(RESOLUTIONS, resSel.value).width, aspect);
    outW = size.width;
    outH = size.height;
    camera.aspect = outW / outH;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(1);
    renderer.setSize(outW, outH, false);

    stopRender();
    pathTracer = new WebGLPathTracer(renderer);
    pathTracer.bounces = 6;
    pathTracer.renderScale = 1;
    pathTracer.tiles.set(2, 2); // 타일로 나눠 화면이 멈춘 것처럼 보이지 않게
    pathTracer.minSamples = 1;
    pathTracer.setScene(scene, camera);

    targetSamples = preset(QUALITIES, qSel.value).samples;
    startedAt = performance.now();
    lastSamples = 0;
    if (!runGate.isCurrent(runId) || !state.to('rendering')) return;
    setStatus(`사진 만드는 중… 0% (${outW}×${outH})`);
    loop(runId);
  } catch (err) {
    console.warn(err);
    fail('exception', '실사 사진을 만들지 못했어요. 빠른 사진으로 저장할 수 있어요.', runId);
  }
}

function loop(runId) {
  if (!runGate.isCurrent(runId) || state.state !== 'rendering' || !pathTracer) return;
  try {
    pathTracer.renderSample();
  } catch (err) {
    console.warn(err);
    fail('render-exception', undefined, runId);
    return;
  }
  const samples = Math.floor(pathTracer.samples);
  lastSamples = samples;
  const now = performance.now();
  const wd = watchdog({ samples, startedAt, now });
  if (wd) {
    fail(wd, '너무 오래 걸려요. 빠른 사진으로 저장할 수 있어요. (크기를 줄이면 될 수도 있어요)', runId);
    return;
  }
  const pct = progressPercent(samples, targetSamples);
  setProgress(pct);
  const eta = formatEta(etaSeconds(samples, targetSamples, now - startedAt));
  setProgressStatus(`사진 만드는 중… ${pct}% (${samples}/${targetSamples})${eta ? ' · ' + eta : ''}`);
  if (samples >= targetSamples) {
    finish(runId);
    return;
  }
  rafId = requestAnimationFrame(() => loop(runId));
}

function finish(runId) {
  if (!runGate.isCurrent(runId) || !state.to('done')) return;
  activeRunId = 0;
  stopRender();
  setProgress(100);
  cancelBtn.hidden = true;
  saveBtn.hidden = false;
  startBtn.hidden = false;
  startBtn.disabled = false;
  startBtn.textContent = '다시 만들기';
  resSel.disabled = qSel.disabled = false;
  setStatus('다 됐어요. "이 사진 저장하기"를 눌러 주세요.');
  focusBtn(saveBtn);
  post({ type: 'mirijip-render-done', width: outW, height: outH, samples: lastSamples });
}

// ---------- 저장 (기존 사진 저장과 같은 캡션 바) ----------
saveBtn.onclick = async () => {
  try {
    const cv = $('cv');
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
