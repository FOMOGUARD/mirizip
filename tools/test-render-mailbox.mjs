// node tools/test-render-mailbox.mjs
// iOS Safari 조건 재현 + 뷰어 실사 렌더는 같은 페이지 메모리 전달이어야 한다.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../js/render-mailbox.js', import.meta.url), 'utf8');
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

function fakeLocalStorage(limit = Infinity) {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      const text = String(v);
      if (text.length > limit) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      map.set(k, text);
    },
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}
function fakeIndexedDB() {
  const records = new Map();
  let upgraded = false;
  return {
    open() {
      const req = {};
      const db = {
        objectStoreNames: { contains: () => upgraded },
        createObjectStore: () => { upgraded = true; },
        close() {},
        transaction() {
          const tx = {};
          const store = {
            put(rec) { records.set(rec.id, rec); return { result: rec.id }; },
            get(id) { return { result: records.get(id) }; },
            delete(id) { records.delete(id); return { result: undefined }; },
            getAll() { return { result: [...records.values()] }; },
            getAllKeys() { return { result: [...records.keys()] }; },
          };
          tx.objectStore = () => store;
          queueMicrotask(() => tx.oncomplete && tx.oncomplete());
          return tx;
        },
      };
      req.result = db;
      queueMicrotask(() => {
        if (!upgraded && req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    },
    _records: records,
  };
}
function loadMailbox(env) {
  const sandbox = { console, setTimeout, clearTimeout, Promise, Date, Math, JSON, Object, Error };
  sandbox.globalThis = sandbox;
  Object.assign(sandbox, env);
  vm.runInNewContext(code, sandbox);
  return sandbox.MirijipRenderMailbox;
}

await t('postMessage가 던지는 iOS 조건에서도 IndexedDB로 큰 장면이 넘어간다', async () => {
  const localStorage = fakeLocalStorage(1024); // localStorage에는 못 들어가는 크기
  const indexedDB = fakeIndexedDB();
  const parent = { postMessage() { throw new Error('DataCloneError'); } };
  const mailbox = loadMailbox({ localStorage, indexedDB, parent });
  const payload = { type: 'mirijip-render', v: 1, scene: { object: {}, blob: 'x'.repeat(200_000) },
    camera: { position: [1, 1.5, 2], quaternion: [0, 0, 0, 1], fov: 60 } };
  const saved = await mailbox.putPayload('job-ios', payload);
  assert.equal(saved.via, 'indexedDB');
  assert.ok(saved.bytes > 200_000);
  const got = await mailbox.getPayload('job-ios');
  assert.equal(got.scene.blob.length, 200_000);
  assert.equal(got.camera.fov, 60);
});

await t('IndexedDB가 없으면 localStorage로 물러서고, 신호도 남긴다', async () => {
  const localStorage = fakeLocalStorage();
  const mailbox = loadMailbox({ localStorage }); // indexedDB 없음, postMessage 없음
  const saved = await mailbox.putPayload('job-ls', { type: 'mirijip-render', v: 1, scene: { object: {} } });
  assert.equal(saved.via, 'localStorage');
  assert.equal((await mailbox.getPayload('job-ls')).v, 1);
  assert.equal(mailbox.putAction('job-ls', 'mirijip-render-closed'), true);
  assert.equal(mailbox.getAction('job-ls').type, 'mirijip-render-closed');
  await mailbox.clear('job-ls');
  assert.equal(await mailbox.getPayload('job-ls'), null);
  assert.equal(mailbox.getAction('job-ls'), null);
});

await t('오래된 전달 기록은 정리되고 새 기록은 남는다', async () => {
  const localStorage = fakeLocalStorage();
  const indexedDB = fakeIndexedDB();
  const mailbox = loadMailbox({ localStorage, indexedDB });
  const oldToken = (Date.now() - 2 * 60 * 60 * 1000).toString(36) + '-old';
  const freshToken = mailbox.makeToken();
  await mailbox.putPayload(oldToken, { v: 1 });
  await mailbox.putPayload(freshToken, { v: 1 });
  await mailbox.cleanupOld();
  assert.equal(await mailbox.getPayload(oldToken), null);
  assert.equal((await mailbox.getPayload(freshToken)).v, 1);
});

await t('뷰어는 iframe·전달함 없이 같은 페이지에서 장면을 메모리로 넘긴다', async () => {
  for (const f of ['../js/viewer.js', '../js/render.js', '../render.html']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.postMessage\s*\(/, f);
  }
  const viewer = readFileSync(new URL('../js/viewer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(viewer, /createElement\('iframe'\)|MirijipRenderMailbox|putPayload/);
  assert.match(viewer, /__mirijipInlineRender = \{/);
  assert.match(viewer, /payload = renderPayload\(\)/);
  assert.match(viewer, /import\(new URL\('js\/render\.js\?v=20261218-render12&run='/);
  assert.match(viewer, /오류 정보:/); // 실패 원문을 화면에 보여준다
  const render = readFileSync(new URL('../js/render.js', import.meta.url), 'utf8');
  assert.match(render, /acceptPayload\(inline\.payload\)/);
  assert.match(render, /function diag\(err\)/);
  const viewerHtml = readFileSync(new URL('../viewer.html', import.meta.url), 'utf8');
  assert.match(viewerHtml, /type="importmap"/);
  assert.match(viewerHtml, /three-gpu-pathtracer@0\.0\.23/);
  assert.doesNotMatch(viewerHtml, /render-mailbox/);
});

console.log(`\n${n} tests passed`);
