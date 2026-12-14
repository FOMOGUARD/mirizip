// 내가 만든 집을 이 브라우저에 저장해요 (IndexedDB). 서버로는 아무것도 보내지 않아요.
// 저장 형식 번호: 나중에 저장 방식을 바꿀 때(예: 로그인 저장) 이 번호를 보고 예전 데이터를 새 형식으로 옮겨요
try { if (!localStorage.getItem('mirijip-v')) localStorage.setItem('mirijip-v', '1'); } catch (e) { }
const MirijipStore = (() => {
  const DB = 'mirijip', ST = 'houses';
  function open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  }
  return {
    save: rec => tx('readwrite', s => { s.put(rec); return rec.id; }),
    get: id => tx('readonly', s => s.get(id)),
    list: () => tx('readonly', s => s.getAll()),
    remove: id => tx('readwrite', s => s.delete(id)),
    newId: () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  };
})();
