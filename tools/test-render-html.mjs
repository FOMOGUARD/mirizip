// node tools/test-render-html.mjs
// render.html 인라인 스크립트(모듈 로딩 전 버튼)를 가짜 DOM으로 실행해 검증한다.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../render.html', import.meta.url), 'utf8');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

function bootInline({ inParent }) {
  const posted = [];
  const els = {};
  for (const id of ['status', 'diag', 'closeBtn', 'fastBtn']) {
    els[id] = { id, textContent: '', onclick: null, classList: { add() {} } };
  }
  const parent = { postMessage() { throw new Error('iOS postMessage 실패 재현'); } };
  const window = { parent: inParent ? parent : null, addEventListener() {},
    MirijipRenderMailbox: { putAction: (job, type, extra) => { posted.push({ job, type, extra }); return true; } } };
  if (!inParent) window.parent = window;
  const sandbox = {
    window,
    document: { getElementById: (id) => els[id] },
    location: { origin: 'https://example.test', search: inParent ? '?job=test-job' : '' },
    URLSearchParams,
    setTimeout: () => 0, // 12초 워치독은 실행하지 않는다
  };
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1, '인라인 스크립트는 1개여야 해요');
  vm.runInNewContext(scripts[0], sandbox);
  return { els, posted };
}

t('모듈 로딩 전에도 닫기·빠른 사진 버튼이 전달함으로 부모에 알린다', () => {
  const { els, posted } = bootInline({ inParent: true });
  assert.equal(typeof els.closeBtn.onclick, 'function');
  assert.equal(typeof els.fastBtn.onclick, 'function');
  els.fastBtn.onclick();
  els.closeBtn.onclick();
  assert.deepEqual(posted, [
    { job: 'test-job', type: 'mirijip-render-fallback', extra: { reason: 'user-chose-fast' } },
    { job: 'test-job', type: 'mirijip-render-closed', extra: undefined },
  ]);
});

t('부모 없이 열면 버튼이 안내 문구를 보여준다(갇히지 않음)', () => {
  const { els, posted } = bootInline({ inParent: false });
  els.closeBtn.onclick();
  assert.match(els.status.textContent, /탭을 닫아/);
  els.fastBtn.onclick();
  assert.match(els.status.textContent, /빠른 사진 저장이 없어요/);
  assert.equal(posted.length, 0);
});

t('인라인 연결이 모듈 스크립트보다 먼저 온다', () => {
  assert.ok(html.indexOf("getElementById('closeBtn')") < html.indexOf('src="js/render.js'));
});

t('진행바·상태 문구에 스크린리더용 속성이 있다', () => {
  assert.match(html, /id="bar"[^>]*role="progressbar"/);
  assert.match(html, /id="bar"[^>]*aria-valuemin="0"[^>]*aria-valuemax="100"[^>]*aria-valuenow="0"/);
  assert.match(html, /id="status"[^>]*role="status"[^>]*aria-live="polite"/);
});

t('실패 시 즉시 폴백하지 않고 다시 시도 화면을 유지한다', () => {
  const js = readFileSync(new URL('../js/render.js', import.meta.url), 'utf8');
  assert.match(js, /'다시 시도'/);
  assert.doesNotMatch(js, /mirijip-render-failed/);
  assert.doesNotMatch(html, /mirijip-render-failed/);
});

console.log(`\n${n} tests passed`);

t('컨텍스트 손실 복구·재시도·흰 사진 저장 비활성', () => {
  const js = readFileSync(new URL('../js/render.js', import.meta.url), 'utf8');
  assert.match(js, /webglcontextrestored/);
  assert.match(js, /scheduleRetry/);
  assert.match(js, /RENDER_RETRY_PLAN/);
  assert.match(js, /saveBtn\.disabled = true/);
  assert.match(js, /canvasIsBlank\(\)/);
  assert.match(js, /target: plan\.samples/); // 적응형 목표 재상승
});
