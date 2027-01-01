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
  // 아이폰 사파리는 저장소에서 꺼낸 그림(Blob)을 그대로 다시 저장하면, 나중에 그 그림을 못 여는 일이 있어요.
  // 그래서 저장할 때마다 내용을 새로 읽어 새 그림으로 넣고, 지금 그림은 바이트(raw)도 함께 남겨 그림이 안 열리면 그것으로 되살려요.
  const okRaw = o => o.raw && o.raw.b && o.raw.b.byteLength && (!o.image || o.image.size === o.raw.b.byteLength);   // 크기가 다르면 예전 코드가 그림만 바꾼 것이라 안 써요
  const revive = o => okRaw(o) ? new Blob([o.raw.b], { type: o.raw.t }) : o.image;
  async function fresh(o, main = true) {
    if (!o) return o; const r = { ...o };
    if (o.image) {
      let b = null; try { b = await o.image.arrayBuffer(); } catch (e) { if (okRaw(o)) b = o.raw.b; }
      if (b) { if (main) r.raw = { t: o.image.type, b }; r.image = new Blob([b], { type: o.image.type }); }
    } else delete r.raw;
    for (const k of ['prev', 'next']) if (o[k]) r[k] = await fresh(o[k], false);
    return r;
  }
  const wake = rec => { if (rec && rec.image) rec.image = revive(rec); return rec; };
  return {
    // 자리가 모자랄 때 브라우저가 알아서 비우지 않게 부탁해요 (파이어폭스는 허락을 묻는 창이 떠서 빼요)
    save: rec => { try { if (navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist().catch(() => { }); } catch (e) { } return fresh(rec).then(r => tx('readwrite', s => { s.put(r); return r.id; })); },
    get: id => tx('readonly', s => s.get(id)).then(r => r instanceof IDBRequest ? undefined : wake(r)),
    list: () => tx('readonly', s => s.getAll()).then(a => a.map(wake)),
    remove: id => tx('readwrite', s => s.delete(id)),
    newId: () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  };
})();

// ---------- 내 집 파일 (.mirijip.json): 가입 없이 보관하고 다른 기기에서 이어서 꾸미기 ----------
// 집 구조, 바닥 그림, 지금 배치, 저장한 배치를 파일 하나에 담아요. 파일은 이용자 기기에만 만들어지고 서버로 보내지 않아요.
const MirijipFile = (() => {
  const KEYS = { furn: 'mirijip-furn:', layouts: 'mirijip-layouts:', fx: 'mirijip-fxoff:' };
  const read = (k, id) => { try { return localStorage.getItem(KEYS[k] + id); } catch (e) { return null; } };
  const list = t => { try { const a = JSON.parse(t || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const dataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  // key: 배치가 저장된 이름(집 번호나 예시 집 주소). current를 주면 저장된 값 대신 써요
  async function make({ house, image, key, current, fxOff }) {
    if (!/^image\//.test(image.type)) image = new Blob([image], { type: 'image/jpeg' });
    const p = { mirijip: 1, saved: Date.now(), house, image: await dataUrl(image), layouts: list(read('layouts', key)), fxOff: fxOff || list(read('fx', key)) };
    const cur = current != null ? current : read('furn', key); if (cur != null) p.current = cur;
    return new Blob([JSON.stringify(p)], { type: 'application/json' });
  }
  // 파일 이름: 어느 기기에서도 깨지지 않게 영문·숫자만 써요 (예: mirissok-55A-1230-1500.mirijip.json)
  function name(t) { const d = new Date(), z = n => String(n).padStart(2, '0'); return 'mirissok-' + (String(t || '').replace(/[^A-Za-z0-9]+/g, '').slice(0, 20) || 'house') + '-' + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.mirijip.json'; }
  // 휴대폰은 보내기 창(파일에 저장·카카오톡 등), 안 되면 내려받기. 취소하면 빈 글을 돌려줘요
  async function send(blob, fname) {
    const f = new File([blob], fname, { type: blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return '파일을 보냈어요.'; } catch (e) { if (e.name === 'AbortError') return ''; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000); return `'${fname}' 파일을 내려받았어요.`;
  }
  // 파일을 읽어 이 브라우저에 새 집으로 저장하고 집 번호를 돌려줘요 (이미 있는 집은 건드리지 않아요)
  async function open(file) {
    if (file.size > 60e6) throw new Error('bad');
    let p; try { p = JSON.parse(await file.text()); } catch (e) { throw new Error('bad'); }
    if (!p || p.mirijip !== 1 || !p.house || !Array.isArray(p.house.walls) || !p.house.floor || !/^data:image\//.test(p.image || '')) throw new Error('bad');
    const image = await (await fetch(p.image)).blob(), id = MirijipStore.newId(), house = p.house;
    house.name = String(house.name || '받은 집').slice(0, 60);
    const layouts = (Array.isArray(p.layouts) ? p.layouts : []).filter(L => L && typeof L.items === 'string').map((L, i) => ({ id: String(L.id || Date.now() + i), name: String(L.name || '배치').slice(0, 30), at: +L.at || Date.now(), items: L.items }));
    try {
      await MirijipStore.save({ id, created: Date.now(), house, image, received: true });
      localStorage.setItem(KEYS.layouts + id, JSON.stringify(layouts));
      if (typeof p.current === 'string') localStorage.setItem(KEYS.furn + id, p.current);
      if (Array.isArray(p.fxOff)) localStorage.setItem(KEYS.fx + id, JSON.stringify(p.fxOff.filter(n => Number.isInteger(n))));
    } catch (e) { await forget(id).catch(() => { }); throw new Error('full'); }
    return id;
  }
  // 열지 못했을 때 보여줄 말 (첫 화면과 3D 화면이 같이 써요)
  const why = e => e && e.message === 'full' ? '이 브라우저에 저장하지 못했어요. 저장 공간을 비우거나, 사생활 보호 모드라면 일반 창에서 다시 열어 주세요.' : '미리쏙에서 보관한 집 파일이 아니거나 망가진 파일이에요. 이름이 .mirijip.json으로 끝나는 파일을 골라 주세요.';
  // 집을 지울 때 그 집의 배치도 함께 지워요
  async function forget(id) { await MirijipStore.remove(id); [...Object.values(KEYS), 'mirijip-dimok:', 'mirijip-cleared:', 'mirijip-furnok:'].forEach(k => { try { localStorage.removeItem(k + id); } catch (e) { } }); }
  return { make, name, send, open, why, forget };
})();
