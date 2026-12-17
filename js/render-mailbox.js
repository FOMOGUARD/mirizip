// 미리집 실사 렌더 장면 전달함
// iOS Safari에서 큰 장면을 iframe postMessage로 넘기면 구조화 복제/메모리 문제로 실패할 수 있어요.
// 그래서 장면은 같은 출처 IndexedDB에 JSON 문자열로 먼저 저장하고, render.html이 작업 번호로 직접 읽어요.
// 닫기·빠른 캡처 같은 작은 신호도 localStorage에 남겨 부모가 확인해요(postMessage에 의존하지 않음).
(function (root, factory) {
  const api = factory(root);
  root.MirijipRenderMailbox = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const DB = 'mirijip-render', STORE = 'mailbox', VERSION = 1;
  const PAYLOAD_PREFIX = 'mirijip-render-payload:';
  const ACTION_PREFIX = 'mirijip-render-action:';
  const MAX_AGE_MS = 60 * 60 * 1000;

  function makeToken() {
    const rand = Math.random().toString(36).slice(2, 10);
    return Date.now().toString(36) + '-' + rand;
  }
  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) { reject(new Error('indexedDB unavailable')); return; }
      let req;
      try { req = root.indexedDB.open(DB, VERSION); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
      req.onblocked = () => reject(new Error('indexedDB blocked'));
    });
  }
  async function idb(mode, run) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        let req;
        const tx = db.transaction(STORE, mode);
        tx.oncomplete = () => resolve(req && req.result);
        tx.onerror = () => reject(tx.error || new Error('indexedDB transaction failed'));
        tx.onabort = () => reject(tx.error || new Error('indexedDB transaction aborted'));
        try { req = run(tx.objectStore(STORE)); }
        catch (e) { reject(e); }
      });
    } finally {
      if (db.close) db.close();
    }
  }

  async function cleanupOld(now) {
    const cutoff = (now || Date.now()) - MAX_AGE_MS;
    const ls = storage();
    if (ls) {
      const drop = [];
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        if (!key || (key.indexOf(PAYLOAD_PREFIX) !== 0 && key.indexOf(ACTION_PREFIX) !== 0)) continue;
        try {
          const rec = JSON.parse(ls.getItem(key) || 'null');
          if (!rec || !rec.createdAt || rec.createdAt < cutoff) drop.push(key);
        } catch (e) { drop.push(key); }
      }
      drop.forEach((key) => { try { ls.removeItem(key); } catch (e) {} });
    }
    try {
      // 큰 장면 본문을 다 읽지 않게 키만 보고, 작업 번호 앞부분의 시각으로 오래된 것만 지워요.
      const keys = await idb('readonly', (s) => s.getAllKeys());
      const old = (keys || []).filter((key) => {
        if (typeof key !== 'string' || key.indexOf(PAYLOAD_PREFIX) !== 0) return false;
        const stamp = parseInt(key.slice(PAYLOAD_PREFIX.length).split('-')[0], 36);
        return !Number.isFinite(stamp) || stamp < cutoff;
      });
      if (old.length) await idb('readwrite', (s) => { old.forEach((key) => s.delete(key)); });
    } catch (e) { /* 오래된 기록 정리는 실패해도 렌더를 막지 않아요 */ }
  }

  // payload는 객체 또는 JSON 문자열. IndexedDB에는 문자열로 넣어 구조화 복제를 피한다.
  async function putPayload(token, payload) {
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const rec = { id: PAYLOAD_PREFIX + token, text, createdAt: Date.now() };
    try {
      await idb('readwrite', (s) => s.put(rec));
      return { ok: true, via: 'indexedDB', bytes: text.length };
    } catch (idbError) {
      const ls = storage();
      if (!ls) throw idbError;
      // IndexedDB를 못 쓰는 환경에서는 localStorage로 물러선다. 큰 장면은 용량 초과로 실패할 수 있어
      // 호출 쪽이 텍스처를 뺀 가벼운 장면으로 다시 시도한다.
      ls.setItem(rec.id, JSON.stringify(rec));
      return { ok: true, via: 'localStorage', bytes: text.length };
    }
  }

  async function getPayload(token) {
    if (!token) return null;
    const id = PAYLOAD_PREFIX + token;
    try {
      const rec = await idb('readonly', (s) => s.get(id));
      if (rec && typeof rec.text === 'string') return JSON.parse(rec.text);
    } catch (e) { /* localStorage 기록을 이어서 확인 */ }
    const ls = storage();
    if (!ls) return null;
    const raw = ls.getItem(id);
    if (!raw) return null;
    const rec = JSON.parse(raw);
    return rec && typeof rec.text === 'string' ? JSON.parse(rec.text) : null;
  }

  // iframe이 부모에게 남기는 작은 신호. 부모는 storage 이벤트와 짧은 폴링으로 함께 확인한다.
  function putAction(token, type, extra) {
    if (!token || !type) return false;
    const ls = storage();
    if (!ls) return false;
    try {
      ls.setItem(ACTION_PREFIX + token, JSON.stringify(Object.assign(
        { type, createdAt: Date.now(), seq: Math.random().toString(36).slice(2) }, extra || {})));
      return true;
    } catch (e) { return false; }
  }
  function getAction(token) {
    const ls = storage();
    if (!ls || !token) return null;
    try { return JSON.parse(ls.getItem(ACTION_PREFIX + token) || 'null'); }
    catch (e) { return null; }
  }
  async function clear(token) {
    if (!token) return;
    const ls = storage();
    if (ls) {
      try { ls.removeItem(PAYLOAD_PREFIX + token); } catch (e) {}
      try { ls.removeItem(ACTION_PREFIX + token); } catch (e) {}
    }
    try { await idb('readwrite', (s) => s.delete(PAYLOAD_PREFIX + token)); } catch (e) {}
  }

  return { makeToken, putPayload, getPayload, putAction, getAction, clear, cleanupOld,
    PAYLOAD_PREFIX, ACTION_PREFIX };
});
