// 미리쏙 실사 렌더(패스 트레이싱) 분리 모듈의 순수 로직.
// three/DOM에 의존하지 않아 node로 바로 테스트할 수 있다. (tools/test-render-core.mjs)
// 원칙: 가구 크기·배치는 건드리지 않는다. img2img/컨트롤넷 등 2차 이미지 생성은 치수·배치를
// 왜곡할 수 있어 제외한다. 같은 장면을 더 정확히 빛 계산하고 픽셀 노이즈·색만 다듬는다.

// 종류를 고르게 하지 않고 하나로 제대로: 저장 1280px, 내부 계산 0.5배(640×480),
// 샘플 최대 128개 + 자체 마무리 노이즈 제거(denoisePixels).
// 실기기 사진(2026-12-18) 노이즈 지표 σ≈18로 알갱이가 심했어요. 라이브러리
// DenoiseMaterial 패스는 결과에 사실상 반영되지 않아(threshold를 크게 올려도 동일)
// 직접 검증 가능한 자체 필터로 바꿨어요. 내부 해상도를 낮추면 같은 시간에 샘플을
// 약 2배 쌓을 수 있고(노이즈는 샘플 수의 제곱근에 반비례), 마무리 필터도 내부
// 해상도에서 돌린 뒤 키워 저장해 반점이 훨씬 덜해요. 최대 3분 예산, 품질 하한 미달이면
// 거친 사진을 성공으로 저장하지 않고 가벼운 설정으로 재시도해요.
export const RENDER_PLAN = {
  // 오늘의집 렌더처럼 가구 경계·재질이 구분되려면 내부 해상도를 절반으로 줄여
  // 2배 확대하는 방식으로는 부족해요(뭉개짐). 1440 저장·내부 0.625배(900×675)로
  // 확대 배율을 1.6배로 낮추고, 샘플 512개까지 쌓아요. 최대 3분(마무리 포함).
  width: 1440, samples: 384, renderScale: 1, bounces: 4,
  denoise: 11, budgetMs: 170_000, minSamples: 128,
  // 타일을 잘게 나눠 한 번의 GPU 작업이 길어지지 않게 해요(PC에서 긴 셰이더가
  // 그래픽 드라이버 시간 초과로 컨텍스트를 잃는 일을 줄여요).
  tiles: 6,
  // 예산에는 마지막 노이즈 제거·저장 준비 시간까지 포함해요.
  finishReserveMs: 10_000,
};

// 컨텍스트 손실·너무 느림으로 재시도할 때의 가벼운 단일 설정(사용자가 고르는 종류가 아님).
export const RENDER_RETRY_PLAN = {
  width: 1280, samples: 256, renderScale: 0.75, bounces: 3,
  denoise: 14, budgetMs: 150_000, minSamples: 96, tiles: 8, finishReserveMs: 10_000,
};

// 조명·노출 상수. 예전엔 햇빛 3.4 + 천장등 16 + 카메라등 13 + 창 패널 발광 1.75 + 노출 1.18이
// 겹쳐 벽·가구가 하얗게 날아갔어요(실기기 첨부, 흰 픽셀 45%). 합쳐서 약 절반으로 낮춰 색이 남게 해요.
export const LIGHTING = {
  exposure: 1.02,        // ACES 톤매핑 노출 (예전 1.18)
  sun: 2.2,             // 창 자연광 (예전 3.4)
  fill: 0.28,            // 반대쪽 하늘빛 채움 (예전 0.55)
  envPhoto: 0.55,         // 실내 환경광 (예전 0.38)
  envOverview: 0.5,      // 전체보기 환경광 (예전 0.7)
  background: 0.65,      // 창밖 배경 밝기
  ceilingLamp: 1.4,    // 천장등 (예전 16, 거리 제곱 감쇠라 가까우면 과했어요)
  cameraLamp: 0.8,       // 카메라 앞 조명 (예전 13). 세면 플래시처럼 평평해져서 줄였어요
  bounceLamp: 1.6,     // 뒤쪽 반사광 (예전 6). 카메라등에서 옮겨와 벽 반사 느낌을 살려요
  windowSky: 0.75,       // 창밖 하늘 패널 발광 (예전 1.75)
  emissiveCap: 0.35,     // 가구 발광 재질 상한 (예전 0.5)
};

// 첫 샘플이 이 시간 안에 안 나오면 기기가 버티지 못하는 것으로 보고 폴백한다.
export const FIRST_SAMPLE_TIMEOUT_MS = 45_000;
export const TOTAL_TIMEOUT_MS = 180_000; // 사용자 허용 최대 3분(재시도·마무리 포함)
export const MAX_RENDER_MS = TOTAL_TIMEOUT_MS;

// 단일 렌더 계획: 화면 비율만 받아 저장 크기·내부 계산 크기를 정해요.
export function renderPlan(aspect, overrides = {}) {
  const q = { ...RENDER_PLAN, ...overrides };
  const out = outputSize(q.width, aspect);
  return {
    width: out.width, height: out.height,
    internalWidth: Math.max(160, Math.round(out.width * q.renderScale)),
    internalHeight: Math.max(120, Math.round(out.height * q.renderScale)),
    renderScale: q.renderScale, samples: q.samples, bounces: q.bounces,
    denoise: q.denoise, budgetMs: q.budgetMs, minSamples: q.minSamples, tiles: q.tiles || 4,
    finishReserveMs: q.finishReserveMs || 0,
    work: Math.round(out.width * q.renderScale) * Math.round(out.height * q.renderScale) * q.samples * q.bounces,
  };
}

// 기기 속도에 맞춘 적응형 샘플: 초반 샘플 속도를 재서 예산(budgetMs) 안에 끝날 만큼만
// 목표를 줄여요. 첫 샘플은 셰이더 컴파일이 섞여 느리므로, 속도 측정은 rateStart 이후 구간만 써요.
// 반환값이 기존 target보다 작으면 그만큼만 렌더하고 노이즈 제거로 마무리해요.
export function adaptiveTarget({ samples, rateStartSamples = 0, rateElapsedMs, elapsedMs, target, budgetMs, minSamples, reserveMs = 0 }) {
  const done = Math.max(0, samples - rateStartSamples);
  if (done < 2 || rateElapsedMs <= 0 || !budgetMs) return target;
  const perSample = rateElapsedMs / done;
  const remainingMs = budgetMs - reserveMs - elapsedMs;
  if (remainingMs <= 0) return Math.max(minSamples || 8, Math.ceil(samples));
  const fit = Math.ceil(samples) + Math.floor(remainingMs / perSample);
  return Math.max(minSamples || 8, Math.min(target, fit));
}

// 속도 측정 구간이 판단할 만큼 쌓였는지. 예전엔 0.5샘플 구간만 보고 목표를 줄였는데,
// 그 짧은 구간의 우연한 지연(타일 경계·기기 발열 등)으로 목표가 최소치까지 떨어지면
// 다시 올릴 수 없어 빠른 기기에서도 사진이 거칠어졌어요. 충분히 재고 한 번에 줄여요.
// 단, 아주 느린 기기는 예산 절반이 지나도록 1샘플 구간밖에 못 재므로 그때는 바로 줄여요.
export function rateWindowReady({ windowSamples, windowMs, elapsedMs, budgetMs }) {
  if (windowSamples >= 2 && windowMs >= 600) return true;
  if (windowSamples >= 1 && windowMs >= 4_000) return true;
  if (windowSamples >= 1 && budgetMs && elapsedMs > budgetMs * 0.45) return true;
  return false;
}

// 예산을 넘겼을 때 지금 결과로 마무리할지. 품질 하한(minSamples)을 채웠을 때만
// 성공으로 마무리해요. 예전엔 1샘플·79초 흰 화면도 성공으로 저장됐어요(PC 실측).
export function shouldFinishRender({ elapsedMs, samples, budgetMs, minSamples }) {
  if (!budgetMs || samples < 1) return false;
  return elapsedMs > budgetMs && samples >= (minSamples || 24);
}

// 너무 느려 품질 하한을 현실적인 시간 안에 못 채울 때: 성공 마무리가 아니라
// 가벼운 설정 재시도(또는 실패)로 돌려요. 첫 샘플 컴파일 시간을 감안해
// 25초까지는 기다리고, 그때도 2샘플 미만이면 샘플당 12초 이상이라 중단해요.
export function shouldAbortRender({ elapsedMs, samples, budgetMs, minSamples }) {
  if (elapsedMs > 25_000 && samples < 2) return true;
  if (budgetMs && elapsedMs > budgetMs * 1.05 && samples < (minSamples || 24)) return true;
  return false;
}

// 느린 기기 조기 판정: 지금 속도로 품질 하한까지 예산 안에 못 가면, 3분을 다 쓰고
// 실패하지 말고 일찍 가벼운 설정으로 바꿔 전체 3분 안에 끝낼 시간을 남겨요.
export function shouldRetryEarly({ samples, rateStartSamples = 0, rateElapsedMs, elapsedMs, budgetMs, minSamples, reserveMs = 0 }) {
  const done = samples - rateStartSamples;
  if (done < 2 || rateElapsedMs < 4_000 || elapsedMs < 15_000 || !budgetMs || !minSamples) return false;
  if (samples >= minSamples) return false;
  const perSample = rateElapsedMs / done;
  return elapsedMs + (minSamples - samples) * perSample > budgetMs - reserveMs;
}

// 완성 그림이 사실상 빈 화면인지(컨텍스트 손실 뒤 흰 캔버스 등). 흰 벽 사진과
// 헷갈리지 않게, 거의 전부 흰색이면서 명암 변화까지 없을 때만 빈 화면으로 봐요.
export function isBlankImage({ whiteRatio, stddev }) {
  return whiteRatio > 0.92 && stddev < 6;
}

// 마무리 노이즈 제거 세기: 샘플이 적을수록 색 차이 허용(rangeSigma)을 넓혀 세게 다듬어요.
export function denoisePlan(samples, baseRange = RENDER_PLAN.denoise) {
  const s = Number.isFinite(samples) ? samples : RENDER_PLAN.samples;
  if (s <= 128) return { rangeSigma: baseRange + 7, median: true };
  if (s <= 256) return { rangeSigma: baseRange + 4, median: true };
  if (s <= 384) return { rangeSigma: baseRange + 2, median: false };
  return { rangeSigma: baseRange, median: false };
}

// 노이즈 지표: 라플라시안 중앙값 기반 σ 추정(Immerkaer). 평평한 벽에서 알갱이 크기를
// 숫자로 비교해요. 실기기 원본 σ≈18, 목표는 한 자릿수 초반이에요.
export function noiseSigma(data, width, height) {
  if (!data || width < 3 || height < 3) return 0;
  const lap = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      const g = (j) => (data[j] + data[j + 1] + data[j + 2]) / 3;
      lap.push(Math.abs(-4 * g(i) + g(i - width * 4) + g(i + width * 4) + g(i - 4) + g(i + 4)));
    }
  }
  lap.sort((a, b) => a - b);
  return lap[Math.floor(lap.length / 2)] / 0.6745 / Math.sqrt(20);
}

// 자체 마무리 디노이즈: 중간값(반점 제거) -> 양방향 필터 2회(경계 유지) -> 색보정.
// 라이브러리 DenoiseMaterial이 실기기 결과에 반영되지 않아 직접 구현·검증해요.
// 입력은 내부 해상도(640×480) ImageData.data, 반환은 새 Uint8ClampedArray예요.
// 가구 크기·배치는 건드리지 않고 픽셀 알갱이와 색만 다듬어요.
export function denoisePixels(src, width, height, opts = {}) {
  // 경계 보존이 핵심이에요. 예전 양방향 필터는 색 허용폭(rangeSigma 38)이 너무 넓어
  // 비슷한 톤의 소파·벽·바닥이 서로 섞여 가구가 구분되지 않았어요.
  // 이제 밝기(Y)는 좁게, 색차(chroma)는 넓게 다듬어요: 색 반점은 지우고 가구 경계는 남겨요.
  const rangeSigma = opts.rangeSigma || RENDER_PLAN.denoise;
  let cur = Float32Array.from(src);
  const clampXY = (x, y) => [Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y))];
  // exp 조회표: 모바일에서 픽셀마다 exp를 부르면 마무리만 수 초 걸려요.
  const LUT_N = 1024, lut = new Float32Array(LUT_N + 1);
  for (let i = 0; i <= LUT_N; i++) lut[i] = Math.exp(-(i / LUT_N) * 9);
  const expLut = (x) => (x >= 9 ? 0 : lut[Math.floor(x / 9 * LUT_N)]);
  if (opts.median !== false) {
    // 벡터 중간값: 밝기 중앙인 픽셀의 색을 통째로 골라 반점만 지우고 경계·색은 안 섞어요.
    const out = new Float32Array(cur.length);
    const idx = new Int32Array(9), lum = new Float32Array(9);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [nx, ny] = clampXY(x + dx, y + dy);
        const j = (ny * width + nx) * 4;
        idx[k] = j; lum[k] = 0.2126 * cur[j] + 0.7152 * cur[j + 1] + 0.0722 * cur[j + 2]; k++;
      }
      // 9개 삽입 정렬(중앙값 위치만 필요)
      for (let a = 1; a < 9; a++) { const lv = lum[a], iv = idx[a]; let b = a - 1;
        while (b >= 0 && lum[b] > lv) { lum[b + 1] = lum[b]; idx[b + 1] = idx[b]; b--; }
        lum[b + 1] = lv; idx[b + 1] = iv; }
      const o = (y * width + x) * 4, j = idx[4];
      out[o] = cur[j]; out[o + 1] = cur[j + 1]; out[o + 2] = cur[j + 2]; out[o + 3] = 255;
    }
    cur = out;
  }
  // 가이드 기반 양방향 필터: 가중치를 노이즈 낀 원본이 아니라 흐릿한 가이드에서 재요.
  // 원본으로 재면 노이즈 큰 픽셀끼리 서로를 거부해 얼룩(블로치)이 남고,
  // 가이드는 평면에서 매끈해 평면은 완전히 펴지고 가구 경계에서만 멈춰요.
  const boxBlur = (input, R) => {
    const tmp = new Float32Array(input.length), out = new Float32Array(input.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) { let sum = 0;
        for (let dx = -R; dx <= R; dx++) sum += input[(y * width + Math.max(0, Math.min(width - 1, x + dx))) * 4 + c];
        tmp[o + c] = sum / (2 * R + 1); }
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) { let sum = 0;
        for (let dy = -R; dy <= R; dy++) sum += tmp[(Math.max(0, Math.min(height - 1, y + dy)) * width + x) * 4 + c];
        out[o + c] = sum / (2 * R + 1); }
      out[o + 3] = 255;
    }
    return out;
  };
  const bilateral = (radius, spatial, sigmaY, sigmaC) => {
    const guide = boxBlur(cur, 3);
    const out = new Float32Array(cur.length);
    const invY = 1 / (2 * sigmaY * sigmaY), invC = 1 / (2 * sigmaC * sigmaC);
    const sw = [];
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++)
      sw.push(Math.exp(-(dx * dx + dy * dy) / (2 * spatial * spatial)));
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const gr = guide[o], gg = guide[o + 1], gb = guide[o + 2];
      const gy = 0.2126 * gr + 0.7152 * gg + 0.0722 * gb;
      let sr = 0, sg = 0, sb = 0, tw = 0, k = 0;
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++, k++) {
        const [nx, ny] = clampXY(x + dx, y + dy);
        const j = (ny * width + nx) * 4;
        const dr = guide[j] - gr, dg = guide[j + 1] - gg, db = guide[j + 2] - gb;
        const dY = 0.2126 * dr + 0.7152 * dg + 0.0722 * db;
        const dC2 = Math.max(0, dr * dr + dg * dg + db * db - dY * dY);
        const w = sw[k] * expLut(dY * dY * invY + dC2 * invC);
        sr += cur[j] * w; sg += cur[j + 1] * w; sb += cur[j + 2] * w; tw += w;
      }
      out[o] = sr / tw; out[o + 1] = sg / tw; out[o + 2] = sb / tw; out[o + 3] = 255;
    }
    cur = out;
  };
  // 패스트레이싱 노이즈는 픽셀 반점이 아니라 뭉친 얼룩이라 큰 반경부터 펴야 해요.
  bilateral(3, 2.2, rangeSigma * 0.75, rangeSigma * 1.5);
  bilateral(2, 1.6, rangeSigma * 0.6, rangeSigma * 1.25);
  // 선명화 + 국소 대비(clarity): 경계만 되살리고, 노이즈 크기 이하의 잔결은 건드리지 않아요.
  {
    const base = cur, out = new Float32Array(cur.length);
    // 큰 반경 흐림(분리형 박스 블러)으로 국소 평균을 구해요.
    const R = 6, tmp = new Float32Array(cur.length), blur = new Float32Array(cur.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) { let sum = 0;
        for (let dx = -R; dx <= R; dx++) sum += base[(y * width + Math.max(0, Math.min(width - 1, x + dx))) * 4 + c];
        tmp[o + c] = sum / (2 * R + 1); }
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) { let sum = 0;
        for (let dy = -R; dy <= R; dy++) sum += tmp[(Math.max(0, Math.min(height - 1, y + dy)) * width + x) * 4 + c];
        blur[o + c] = sum / (2 * R + 1); }
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = clampXY(x + dx, y + dy);
          sum += base[(ny * width + nx) * 4 + c];
        }
        const detail = base[o + c] - sum / 9;
        const sharp = Math.abs(detail) > 4 ? detail * 0.6 : detail * 0.15;
        const clarity = (base[o + c] - blur[o + c]) * 0.12;
        out[o + c] = base[o + c] + sharp + clarity;
      }
      out[o + 3] = 255;
    }
    cur = out;
  }
  // 색보정: 밝고 깨끗한 오늘의집 톤. 중간톤을 살짝 들어 올리고(gamma), S커브로
  // 그림자·가구 경계 대비를 세우고, 채도가 낮은 색만 더 살리는 vibrance를 써요.
  const out = new Uint8ClampedArray(cur.length);
  for (let i = 0; i < cur.length; i += 4) {
    let r = cur[i], g = cur[i + 1], b = cur[i + 2];
    const gray = (r + g + b) / 3;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const vib = 1.42 - Math.min(0.26, sat / 360); // 무채색에 가까운 벽은 덜, 가구 색은 더
    r = gray + (r - gray) * vib; g = gray + (g - gray) * vib; b = gray + (b - gray) * vib;
    const grade = (v, warm) => {
      let t = Math.max(0, Math.min(255, v)) / 255;
      t = Math.pow(t, 0.94);                       // 중간톤 lift
      t += (1 - t) * t * 0.07;                     // 그림자 들어올리기(회색 벽 완화)
      if (t > 0.82) t = 0.82 + (t - 0.82) * 0.45;  // 하이라이트 롤오프(바닥·러그 클리핑 방지)
      t = t + (t - 0.5) * 0.14 * (1 - Math.abs(t - 0.5) * 1.4); // 약한 S커브
      return t * 255 + warm;
    };
    out[i] = grade(r, 2); out[i + 1] = grade(g, 0); out[i + 2] = grade(b, -2); // 따뜻한 화이트밸런스
    out[i + 3] = 255;
  }
  return out;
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

// 남은 시간 어림(속도 측정 구간 기준): 첫 샘플의 셰이더 컴파일 시간을 빼고 재므로
// 처음부터 포함한 etaSeconds보다 일찍, 더 정확하게 보여줄 수 있어요.
export function etaFromRate({ samples, targetSamples, rateStartSamples = 0, rateElapsedMs }) {
  const done = samples - rateStartSamples;
  if (done < 0.5 || rateElapsedMs < 300 || samples >= targetSamples) return null;
  const perSample = rateElapsedMs / done;
  return Math.max(1, Math.ceil(((targetSamples - samples) * perSample) / 1000));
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

// 유지(keep) 재질의 미세조정 판단(순수 함수). 가구 색·크기는 건드리지 않고 거칠기·발광만 다듬어요.
// - 천 재질(지도+중간 거칠기)은 더 거칠게: 빛이 부드럽게 번져 실제 소파처럼 보여요. 나무결(.55)은 반사를 남겨요.
// - 거울처럼 매끈한 비금속(거칠기<0.12)은 반짝이는 점 노이즈(파이어플라이)를 만들어요. 살짝만 거칠게 해요.
// - 발광 재질은 패스 트레이싱에서 과하게 빛나지 않게 상한을 둬요.
export function materialTune(m) {
  const tune = {};
  if (!m) return tune;
  const r = m.roughness;
  if (Number.isFinite(r)) {
    if (m.map && !m.emissiveMap && r > 0.6 && r < 0.85) tune.roughness = 0.94; // 패브릭: 무광
    else if (m.map && !m.emissiveMap && r >= 0.45 && r <= 0.6) tune.roughness = 0.38; // 나무: 은은한 반사
    else if (!m.map && r >= 0.88 && !m.transparent) tune.roughness = 0.96; // 벽지·매트 페인트
    else if (r < 0.12 && (m.metalness || 0) < 0.5 && !m.transparent) tune.roughness = 0.22; // TV·유리성 표면 파이어플라이 억제
  }
  if (Number.isFinite(m.emissiveIntensity) && m.emissiveIntensity > LIGHTING.emissiveCap) {
    tune.emissiveIntensity = LIGHTING.emissiveCap;
  }
  return tune;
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

// ---------- 자동 실내 사진 구도 ----------
// 전체보기(위에서 본 도면)에서 실사 사진을 눌러도 도면처럼 나오지 않게, 가구 중심 방 안
// 눈높이 1.5m에서 창·가구가 함께 보이는 자리를 골라요. 좌표는 평면도 mm, 반환 카메라는
// 뷰어 월드 좌표(m, 집 중심이 원점)예요. 가구 크기·배치는 건드리지 않고 카메라만 바꿔요.
const ROOM_BONUS = [
  [/거실/, 3], [/주방|식당/, 1.2], [/침실|안방|알파|서재/, 0.4],
  [/욕실|화장실|현관|다용도|실외기|세탁|창고|드레스|발코니|팬트리/, -4],
];
const roomBonus = (name) => {
  for (const [re, v] of ROOM_BONUS) if (re.test(name || '')) return v;
  return 0;
};
const furnWeight = (f) => {
  let w = Math.min(2.2, Math.sqrt(Math.max(1, (f.w || 60) * (f.d || 60))) / 70);
  if (/rug|playmat/.test(f.type || '')) w *= 0.55;
  if (/art|lamp|plant|xtree/.test(f.type || '')) w *= 0.45;
  if (/wardrobe|hanger|shelf/.test(f.type || '')) w *= 0.6;
  return w;
};
function furnAabb(f) {
  const hw = (f.w || 60) * 5, hd = (f.d || 60) * 5; // cm -> mm 반쪽
  const t = ((f.ang || 0) * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
  const ex = hw * c + hd * s, ey = hw * s + hd * c;
  return [f.x - ex, f.y - ey, f.x + ex, f.y + ey];
}
const distToRect = (x, y, r) => {
  const dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]);
  return Math.hypot(dx, dy);
};
const inRect = (x, y, r, pad = 0) => x >= r[0] - pad && x <= r[2] + pad && y >= r[1] - pad && y <= r[3] + pad;

export function choosePhotoCamera(geo) {
  if (!geo || !Array.isArray(geo.bounds) || geo.bounds.length < 4) return null;
  const [bx0, by0, bx1, by1] = geo.bounds;
  if (![bx0, by0, bx1, by1].every(Number.isFinite) || bx1 - bx0 < 1500 || by1 - by0 < 1500) return null;
  const rooms = (geo.rooms || []).filter((r) => r && Array.isArray(r.pos));
  const furn = (geo.furniture || []).filter((f) => f && Number.isFinite(f.x) && Number.isFinite(f.y));
  const walls = (geo.walls || []).filter((r) => Array.isArray(r) && r.length >= 4);
  const windows = (geo.windows || []).filter((w) => w && Array.isArray(w.rect));
  // 화보 구도(photo): 소파 자리를 주인공으로, 식탁 위로 카메라를 띄워 앞을 비우고 3:2로 찍어요
  const ed = geo.style === 'photo', lounge = /^(sofa|lsofa|coffee|recliner|tvset|tv|bed)/;
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
  const toWorld = (x, y, h) => [(x - cx) / 1000, h, (y - cy) / 1000];

  // 1) 사진의 중심 방: 가구가 가장 많이 놓인 방 (거실 우대, 욕실·현관 등은 제외에 가깝게)
  const roomOf = (x, y) => {
    let best = null, bd = Infinity;
    for (const r of rooms) {
      if (r.rect && inRect(x, y, r.rect)) {
        const d = Math.hypot(x - r.pos[0], y - r.pos[1]);
        if (d < bd) { bd = d; best = r; }
      }
    }
    if (best) return best;
    for (const r of rooms) {
      const d = Math.hypot(x - r.pos[0], y - r.pos[1]);
      if (d < bd) { bd = d; best = r; }
    }
    return bd <= 3200 ? best : null;
  };
  const byRoom = new Map();
  for (const f of furn) {
    const r = roomOf(f.x, f.y);
    if (!r) continue;
    if (!byRoom.has(r)) byRoom.set(r, []);
    byRoom.get(r).push(f);
  }
  let focusRoom = null, focusFurn = [], bestRoomScore = -Infinity;
  for (const r of rooms) {
    const list = byRoom.get(r) || [];
    const score = list.reduce((s, f) => s + furnWeight(f), 0) + roomBonus(r.name) + (list.length ? 0 : -2);
    if (score > bestRoomScore) { bestRoomScore = score; focusRoom = r; focusFurn = list; }
  }
  let fx, fy;
  if (ed && focusFurn.some((f) => lounge.test(f.type || ''))) focusFurn = focusFurn.filter((f) => lounge.test(f.type || ''));
  if (focusFurn.length) {
    let sw = 0; fx = 0; fy = 0;
    for (const f of focusFurn) { const w = furnWeight(f); fx += f.x * w; fy += f.y * w; sw += w; }
    fx /= sw; fy /= sw;
  } else if (focusRoom) { [fx, fy] = focusRoom.pos; }
  else { fx = cx; fy = cy; }

  // 2) 바라볼 지점: 가구 중심에서 가까운 큰 창 쪽으로 살짝 옮겨 창이 화면 끝에 들어오게
  let tx = fx, ty = fy, winNear = null, winD = Infinity;
  for (const w of windows) {
    const wxm = (w.rect[0] + w.rect[2]) / 2, wym = (w.rect[1] + w.rect[3]) / 2;
    const len = Math.max(w.rect[2] - w.rect[0], w.rect[3] - w.rect[1]);
    const d = Math.hypot(wxm - fx, wym - fy) - len * 0.4;
    if (d < winD) { winD = d; winNear = { x: wxm, y: wym, len }; }
  }
  if (winNear && winD < 5200) {
    const dx = winNear.x - fx, dy = winNear.y - fy, d = Math.hypot(dx, dy) || 1;
    const shift = Math.min(850, d * 0.24);
    tx = fx + (dx / d) * shift; ty = fy + (dy / d) * shift;
  }

  // 3) 카메라 자리 후보를 격자로 훑어 점수가 가장 높은 곳을 골라요
  const blockers = [
    ...walls,
    ...windows.map((w) => w.rect),
    ...furn.filter((f) => (f.h == null || f.h >= (ed ? 95 : 25))).map(furnAabb),
  ];
  const crossesWall = (x0, y0, x1, y1) => {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(d / 110));
    const minX = Math.min(x0, x1) - 25, maxX = Math.max(x0, x1) + 25;
    const minY = Math.min(y0, y1) - 25, maxY = Math.max(y0, y1) + 25;
    const near = walls.filter((r) => r[2] >= minX && r[0] <= maxX && r[3] >= minY && r[1] <= maxY);
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      for (const r of near) if (inRect(x, y, r, 25)) return true;
    }
    return false;
  };
  const fov = ed ? 47 : 52, asp = ed ? 3 / 2 : 4 / 3, tanH = Math.tan((fov * Math.PI) / 360) * asp; // 세로 화각 52도(왜곡 적게), 4:3 가로 반각
  const inFrame = (px, py, camX, camY, fwdX, fwdY) => {
    const rx = px - camX, ry = py - camY;
    const depth = rx * fwdX + ry * fwdY;
    if (depth < 450) return 0;
    const side = Math.abs(rx * -fwdY + ry * fwdX);
    const limit = depth * tanH;
    if (side > limit * 1.08) return 0;
    return 1 - Math.min(1, side / limit) * 0.45; // 가운데에 가까울수록 높게
  };

  for (const pass of [{ clear: 210, dMin: ed ? 1900 : 2100, dMax: 5600 }, { clear: 90, dMin: 1500, dMax: 7000 }]) {
    let best = null;
    for (let x = bx0 + 320; x <= bx1 - 320; x += 250) {
      for (let y = by0 + 320; y <= by1 - 320; y += 250) {
        const dist = Math.hypot(tx - x, ty - y);
        if (dist < pass.dMin || dist > pass.dMax) continue;
        let clear = Infinity;
        for (const r of blockers) { const d = distToRect(x, y, r); if (d < clear) clear = d; if (clear < pass.clear) break; }
        if (clear < pass.clear) continue;
        if (crossesWall(x, y, tx, ty)) continue;
        const camRoom = roomOf(x, y);
        if (!camRoom && rooms.length) continue; // 집 밖·이름 없는 틈은 피해요
        const fwdX = (tx - x) / dist, fwdY = (ty - y) / dist;
        let score = 0;
        // 가구가 화면에 얼마나 들어오는지 (중심 방 가구 우대)
        let seen = 0, seenW = 0;
        for (const f of furn) {
          if (ed && /^tv/.test(f.type || '')) { const dx = f.x - x, dy = f.y - y, a = (f.ang || 0) * Math.PI / 180, off = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)); if (dx * fwdX + dy * fwdY > 0 && Math.hypot(dx, dy) < 3200 && off < 1300) score -= (1300 - off) / 320; } // TV 옆면만 보이는 자리는 피해요
          const v = inFrame(f.x, f.y, x, y, fwdX, fwdY);
          if (!v) continue;
          // 벽 뒤에 가려진 가구는 보이는 게 아니에요 (옆방에서 문틈으로 찍는 구도 방지)
          if (crossesWall(x, y, f.x, f.y)) { score -= furnWeight(f) * 1.7; continue; }
          const w = furnWeight(f) * (focusFurn.includes(f) ? 1.5 : 0.7);
          seen += v * w; seenW += w;
          const fd = Math.hypot(f.x - x, f.y - y);
          if (ed && !lounge.test(f.type || '') && f.h >= 40) score -= Math.min(4.6, 7600 / fd) * v * (f.h >= 100 ? .8 : f.w * f.d > 6000 ? 1 : .35); // 식탁·의자·트리가 앞을 가리지 않게
          else if (fd < (ed ? 1700 : 1150) && (f.h == null || f.h >= 60)) score -= 1.6; // 코앞 큰 가구가 화면을 막아요
          else if (fd < 2100 && f.h >= 110) score -= 2.4; // 트리·책장처럼 키 큰 것이 앞을 크게 가려요
        }
        score += seen * 1.35;
        if (focusFurn.length && seenW < 0.8) score -= 3;
        // 창이 보이면 오늘의집 사진처럼 밝고 깊이감이 생겨요
        for (const w of windows) {
          const wxm = (w.rect[0] + w.rect[2]) / 2, wym = (w.rect[1] + w.rect[3]) / 2;
          const len = Math.max(w.rect[2] - w.rect[0], w.rect[3] - w.rect[1]);
          const wv = inFrame(wxm, wym, x, y, fwdX, fwdY);
          if (wv && !crossesWall(x, y, wxm, wym)) score += wv * Math.min(2.4, len / 1100);
        }
        if (winNear) {
          const dot = ((x - fx) * (winNear.x - fx) + (y - fy) * (winNear.y - fy)) /
            ((Math.hypot(x - fx, y - fy) || 1) * (Math.hypot(winNear.x - fx, winNear.y - fy) || 1));
          score += -dot * 0.9; // 창 반대쪽에서 창을 향해 찍는 구도 우대
        }
        for (const sideSign of [-1, 1]) {
          const ex = tx + -fwdY * sideSign * 1700, ey = ty + fwdX * sideSign * 1700;
          if (crossesWall(x, y, ex, ey)) score -= 1.15; // 화면 한쪽이 벽으로 막히는 구도 방지
        }
        score -= Math.abs(dist - (ed ? 3200 : 3700)) / 1050;              // 너무 가깝지도 멀지도 않게
        score += Math.abs(Math.sin(2 * Math.atan2(fwdY, fwdX))) * 0.85; // 대각선 구도
        score += Math.min(clear, 850) / 850 * 0.65;          // 벽·가구에 끼지 않게
        if (camRoom) {
          score += roomBonus(camRoom.name) * 0.55;
          if (focusRoom && camRoom !== focusRoom && roomBonus(camRoom.name) < 0) score -= 2.2;
        }
        if (!best || score > best.score) best = { x, y, dist, score };
      }
    }
    if (best) {
      return {
        position: toWorld(best.x, best.y, ed ? 1.2 : 1.45),
        target: toWorld(tx, ty, ed ? 0.78 : 1.0),
        focus: toWorld(fx, fy, 0),
        fov,
        aspect: asp,
        room: focusRoom ? focusRoom.name : '',
        score: best.score,
      };
    }
  }
  return null;
}
