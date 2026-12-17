// 미리집 실사 렌더(패스 트레이싱) 분리 모듈의 순수 로직.
// three/DOM에 의존하지 않아 node로 바로 테스트할 수 있다. (tools/test-render-core.mjs)
// 원칙: 가구 크기·배치는 건드리지 않는다. AI 보정 없음. 같은 장면을 더 정확히 빛 계산할 뿐이다.

export const RESOLUTIONS = [
  { id: 'w960', label: '빠르게 · 가로 960px', width: 960 },
  { id: 'w1280', label: '보통 · 가로 1280px', width: 1280 },
  { id: 'w1920', label: '크게 · 가로 1920px (느려요)', width: 1920 },
];

export const QUALITIES = [
  { id: 'fast', label: '빠르게 (노이즈 조금 남아요)', samples: 64 },
  { id: 'normal', label: '보통 (추천)', samples: 128 },
  { id: 'high', label: '깨끗하게 (오래 걸려요)', samples: 256 },
];

// 첫 샘플이 이 시간 안에 안 나오면 기기가 버티지 못하는 것으로 보고 폴백한다.
export const FIRST_SAMPLE_TIMEOUT_MS = 90_000;
export const TOTAL_TIMEOUT_MS = 15 * 60_000;

export function preset(list, id) {
  return list.find((p) => p.id === id) || list[1] || list[0];
}

// 화면 비율(aspect=가로/세로)을 유지하며 목표 가로폭으로 크기를 정한다.
// 세로 화면에서 높이가 과하게 커지지 않도록 높이 상한을 둔다.
export function outputSize(width, aspect, maxHeight = 1920) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3;
  let w = Math.max(320, Math.round(width));
  let h = Math.round(w / a);
  if (h > maxHeight) {
    h = maxHeight;
    w = Math.round(h * a);
  }
  // 패스 트레이서 타일/텍스처 정렬을 위해 짝수로 맞춘다.
  return { width: w - (w % 2), height: h - (h % 2) };
}

export function progressPercent(samples, targetSamples) {
  if (!targetSamples || targetSamples <= 0) return 0;
  const p = Math.floor((Math.max(0, samples) / targetSamples) * 100);
  return Math.min(100, p);
}

// 남은 시간 어림: 지금까지 샘플 속도로 계산. 표본이 적으면 null(표시 안 함).
export function etaSeconds(samples, targetSamples, elapsedMs) {
  if (samples < 4 || elapsedMs <= 0 || samples >= targetSamples) return null;
  const perSample = elapsedMs / samples;
  return Math.ceil(((targetSamples - samples) * perSample) / 1000);
}

export function formatEta(sec) {
  if (sec == null) return '';
  if (sec < 60) return `약 ${sec}초 남음`;
  return `약 ${Math.floor(sec / 60)}분 ${sec % 60}초 남음`;
}

// viewer(부모)가 보낸 페이로드 검증. 잘못 오면 렌더를 시작하지 않고 폴백으로 돌린다.
export function validatePayload(p) {
  const fail = (reason) => ({ ok: false, reason });
  if (!p || typeof p !== 'object') return fail('페이로드가 없어요');
  if (p.type !== 'mirijip-render') return fail('종류가 달라요');
  if (p.v !== 1) return fail('버전이 달라요');
  if (!p.scene || typeof p.scene !== 'object' || !p.scene.object) return fail('장면 데이터가 없어요');
  const cam = p.camera || {};
  const vec = (v) => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every(Number.isFinite);
  if (!vec(cam.position)) return fail('카메라 위치가 없어요');
  if (!Array.isArray(cam.quaternion) || cam.quaternion.length !== 4 || !cam.quaternion.every(Number.isFinite)) {
    return fail('카메라 방향이 없어요');
  }
  if (!Number.isFinite(cam.fov) || cam.fov < 10 || cam.fov > 120) return fail('카메라 화각이 이상해요');
  return { ok: true };
}

// scene.toJSON()은 같은 그림(캔버스 텍스처)을 텍스처마다 dataURL로 중복해 넣을 수 있다.
// 설비 윗면 텍스처가 수십 개면 페이로드가 수십 MB가 되므로, 같은 url의 이미지는 하나로 합친다.
export function dedupeSceneImages(json) {
  if (!json || !Array.isArray(json.images) || !Array.isArray(json.textures)) return json;
  const byUrl = new Map();
  const remap = new Map();
  const images = [];
  for (const img of json.images) {
    const key = img && img.url;
    if (key && byUrl.has(key)) {
      remap.set(img.uuid, byUrl.get(key));
    } else {
      if (key) byUrl.set(key, img.uuid);
      images.push(img);
    }
  }
  if (!remap.size) return json;
  for (const tex of json.textures) {
    if (tex && remap.has(tex.image)) tex.image = remap.get(tex.image);
  }
  json.images = images;
  return json;
}

// 재질 변환 판단(순수 함수로 분리해 테스트).
// 패스 트레이서는 MeshStandardMaterial/MeshPhysicalMaterial만 지원한다.
// - basic/lambert/phong 등: standard로 변환 (색·텍스처 유지)
// - 창유리(투명+낮은 불투명도+매끈함): 그려 넣은 반사 줄 텍스처를 빼고 실제 유리처럼
// - 그 외 standard/physical: 그대로 (가구 색·크기 유지)
export function materialPlan(m) {
  if (!m) return { action: 'convert' };
  const type = m.type || '';
  const isGlass =
    m.transparent === true &&
    Number.isFinite(m.opacity) &&
    m.opacity <= 0.35 &&
    Number.isFinite(m.roughness) &&
    m.roughness <= 0.1;
  if (isGlass) return { action: 'glass' };
  if (type === 'MeshStandardMaterial' || type === 'MeshPhysicalMaterial') return { action: 'keep' };
  return { action: 'convert' };
}

// 렌더에서 빼야 하는 노드 판단. 이름표·측정선·선택 테두리·문 열림 표시·아바타는 사진에 나오면 안 된다.
export function nodeExcluded(n) {
  if (!n) return true;
  if (n.visible === false) return true;
  if (n.isSprite || n.isLine || n.isLineSegments || n.isPoints) return true;
  const u = n.userData || {};
  if (u.swing || u.ring || u.renderExclude) return true;
  return false;
}

// 렌더 상태 기계: idle -> preparing -> rendering -> done | cancelled | failed
// 취소/실패 뒤에는 어떤 전이도 받지 않는다(늦게 도착한 샘플 콜백이 화면을 되살리지 않게).
export function createRenderState() {
  let state = 'idle';
  const terminal = new Set(['done', 'cancelled', 'failed']);
  return {
    get state() {
      return state;
    },
    get terminal() {
      return terminal.has(state);
    },
    to(next) {
      if (terminal.has(state)) return false;
      const allowed = {
        idle: ['preparing', 'cancelled', 'failed'],
        preparing: ['rendering', 'cancelled', 'failed'],
        rendering: ['done', 'cancelled', 'failed'],
      };
      if (!(allowed[state] || []).includes(next)) return false;
      state = next;
      return true;
    },
  };
}

// 실행 세대 토큰: 취소·닫기 뒤 늦게 깨어난 이전 실행이 새 실행을 건드리지 못하게 막는다.
// begin()으로 받은 번호가 현재 세대일 때만 그 실행의 비동기 콜백을 진행시킨다.
export function createRunGate() {
  let current = 0;
  return {
    begin() {
      current += 1;
      return current;
    },
    invalidate() {
      current += 1;
      return current;
    },
    isCurrent(id) {
      return id !== 0 && id === current;
    },
  };
}

// 진행 상태 문구는 매 프레임 바뀌면 스크린리더가 시끄럽다. 1초 간격으로만 알린다.
export function statusDue(lastAt, now, intervalMs = 1000) {
  return lastAt == null || now - lastAt >= intervalMs;
}

// 워치독 판단: 첫 샘플 지연/전체 시간 초과면 실패로 보고 기존 사진 저장으로 폴백한다.
export function watchdog({ samples, startedAt, now }) {
  if (samples <= 0 && now - startedAt > FIRST_SAMPLE_TIMEOUT_MS) return 'first-sample-timeout';
  if (now - startedAt > TOTAL_TIMEOUT_MS) return 'total-timeout';
  return null;
}

export function safeFileName(title, date = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  const base = String(title || '').replace(/[^A-Za-z0-9]+/g, '').slice(0, 20) || 'house';
  return `mirijip-${base}-${z(date.getMonth() + 1)}${z(date.getDate())}-${z(date.getHours())}${z(date.getMinutes())}.png`;
}
