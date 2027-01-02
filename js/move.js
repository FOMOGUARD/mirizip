// 주소 이사: 예전 주소(github.io)로 오면 새 주소(mirissok.com)로 보내요. 저장된 집은 브라우저가 주소마다 따로 보관해서, 예전에 쓴 흔적이 있으면 move.html에서 먼저 옮겨요.
// 링크로 받은 집(#s= #d= #v=)은 링크에 다 들어 있어서 바로 보내요. 시험판(next/)은 그대로 둬요.
(function (root) {
'use strict';
const M = root.MIRISSOK_MOVE = Object.assign({ from: 'https://fomoguard.github.io', base: '/mirizip', to: 'https://mirissok.com' }, root.MIRISSOK_MOVE);
const KEYS = /^(mirijip|mirissok|mj_)/, SKIP = /^(mirijip-v$|mirijip-render|mirissok-moved$)/, L = () => { try { return Object.keys(localStorage).filter(k => KEYS.test(k)); } catch (e) { return []; } };
M.old = location.origin === M.from && location.pathname.startsWith(M.base + '/') && !location.pathname.startsWith(M.base + '/next/');
M.fresh = location.origin === M.to;
M.safe = t => typeof t === 'string' && /^\/(?![\/\\])/.test(t) ? t : '/';   // 우리 사이트 안의 주소만
const here = () => location.pathname.slice(M.base.length) + location.search + location.hash;
if (location.hostname === 'www.' + new URL(M.to).hostname) location.replace(M.to + location.pathname + location.search + location.hash);
else if (M.old && !/\/move(\.html)?$/.test(location.pathname)) {
  const k = L(), go = /^#[sdv]=/.test(location.hash) || !k.length || k.includes('mirissok-moved');
  location.replace(go ? M.to + here() : M.base + '/move.html?to=' + encodeURIComponent(here()));
}

// ---------- 옮길 것 모으기·풀기 (move.html) ----------
// 그림은 아이폰에서 창 사이로 넘기다 깨질 수 있어서 내용(바이트)으로 바꿔 보내요
async function pack(o) {
  if (!o) return o; const r = { ...o }; delete r.raw;
  if (o.image) r.image = { t: o.image.type, b: await o.image.arrayBuffer() };
  for (const k of ['prev', 'next']) if (o[k]) r[k] = await pack(o[k]); return r;
}
function unpack(o) {
  if (!o) return o; const r = { ...o };
  if (o.image) r.image = new Blob([o.image.b], { type: o.image.t });
  for (const k of ['prev', 'next']) if (o[k]) r[k] = unpack(o[k]); return r;
}
M.collect = async () => {
  const houses = [], lost = [], ls = {};
  for (const h of await MirijipStore.list()) try { houses.push(await pack(h)); } catch (e) { lost.push(h.house && h.house.name || '이름 없는 집'); }
  L().filter(k => !SKIP.test(k)).forEach(k => { ls[k] = localStorage.getItem(k); });
  const made = Object.keys(ls).filter(k => /^mirijip-(furn|layouts):/.test(k) && !/^(\[\])?$/.test(ls[k] || '')).map(k => k.replace(/^mirijip-\w+:/, '')).filter(k => !houses.some(h => h.id === k));
  return { houses, lost, ls, rooms: new Set(made).size };   // rooms: 샘플 집에 꾸며 둔 배치
};
const arr = t => { try { const a = JSON.parse(t || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
// 새 주소에 이미 있는 것은 덮어쓰지 않아요. 같은 집의 가구가 서로 다르면 예전 것을 '저장한 배치'에 넣어요
M.put = async d => {
  let n = 0; const have = new Set((await MirijipStore.list()).map(h => h.id));
  for (const h of d.houses) if (h && typeof h.id === 'string' && h.house) { if (!have.has(h.id)) await MirijipStore.save(unpack(h)); n++; }
  const ent = Object.entries(d.ls).filter(([k, v]) => KEYS.test(k) && !SKIP.test(k) && typeof v === 'string');
  const clash = ent.filter(([k, v]) => k.startsWith('mirijip-furn:') && localStorage.getItem(k) != null && localStorage.getItem(k) !== v && arr(v).length);
  for (const [k, v] of ent) {
    if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
    else if (k.startsWith('mirijip-layouts:')) { const a = arr(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(a.concat(arr(v).filter(x => !a.some(y => y.id === x.id && y.items === x.items))))); }
  }
  clash.forEach(([k, v], i) => { const l = k.replace('furn', 'layouts'), a = arr(localStorage.getItem(l)); if (!a.some(x => x.items === v)) localStorage.setItem(l, JSON.stringify(a.concat({ id: 'mv' + Date.now().toString(36) + i, name: '예전 주소 배치', at: Date.now(), items: v }))); });
  return n;
};
})(window);
