// 휴대폰 '가구 놓기': 아래 그림 줄에서 골라 집으로 끌어 놓고, 고른 가구는 아래 막대에서 돌리고 색·크기를 바꿔요.
// 세로 화면: 낮은 그림 줄 → 손잡이를 올리면 전체 목록. 가로 화면: 오른쪽 서랍에 목록. PC는 예전 그대로예요.
(function (root) {
  const REC = ['bed', 'sofa', 'table', 'wardrobe', 'desk', 'tv', 'tvset', 'fridge4', 'washer', 'rug', 'drawer', 'chair', 'coffee', 'bedSS', 'plant', 'shelf'];
  // 사람들이 다르게 부르는 이름 (찾는 말 → 목록에 있는 말)
  const ALIAS = { 쇼파: '소파', 티비: 'tv', 티브이: 'tv', 텔레비전: 'tv', 테레비: 'tv', 장롱: '옷장', 책꽂이: '책장', 쓰레기통: '휴지통', 옷걸이: '행거', 밥상: '식탁', 매트리스: '침대', 카페트: '카펫', 빨래대: '빨래건조대', 전자렌지: '전자레인지', 안락의자: '라운지', 세탁건조기: '세탁건조', 슬라이딩도어: '중문', 조명: '스탠드조명', 램프: '스탠드조명', 컴퓨터책상: '책상', 놀이방매트: '놀이매트', 요람: '아기침대' };
  const norm = s => s.toLowerCase().replace(/[\s·()\-/]/g, '');
  // 이름·분류로 찾기: 이름이 그 말로 시작하거나 끝나는 것(침대 → 퀸 침대)이 먼저, 분류로만 맞는 것은 맨 뒤
  function search(types, cats, q) {
    let k = norm(q); if (!k) return []; if (ALIAS[k]) k = norm(ALIAS[k]);
    const out = []; let i = 0;
    for (const t in types) { const n = norm(types[t].n), s = norm(types[t].n.replace(/\(.*\)/, '')); out.push([t, s === k ? 0 : s.startsWith(k) || s.endsWith(k) ? 1 : n.includes(k) ? 2 : norm(cats[types[t].cat]).includes(k) && k.length > 1 && types[t].cat !== 6 ? 3 : 9, i++]); }
    return out.filter(o => o[1] < 9).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(o => o[0]);
  }
  const el = (tag, cls, text, pre) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (pre) e.prepend(Object.assign(document.createElement('u'), { textContent: pre })); if (tag === 'button') e.type = 'button'; return e; };
  const ICON = { spin: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>', color: '<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2-.5-1.2.3-2.5 1.7-2.5H17a4 4 0 0 0 4-4C21 7 17 3 12 3z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.8h.01"/>', size: '<path d="M21 3L3 21M14 3h7v7M10 21H3v-7"/>', fit: '<path d="M3 4v16M21 4v16M7 12h10M9.5 9l-3 3 3 3M14.5 9l3 3-3 3"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', del: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', pin: '<path d="M12 17v5"/><path d="M9 3h6l1 7 3 3H5l3-3z"/>', back: '<path d="M15 5l-7 7 7 7"/>' };
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

  function start(C) {
    const { sheet, view, types, cats } = C, app = sheet.parentElement, mob = () => C.MOB.matches, land = () => C.LAND.matches;
    // ---------- 그림 줄과 전체 목록 ----------
    const tray = el('section', 'tray'); tray.setAttribute('aria-label', '놓을 가구 고르기');
    const find = el('div', 'tfind'), input = el('input'), fx = el('button', 'tfx', '✕'), chips = el('div', 'tchips'), row = el('div', 'tchiprow'), shut = el('button', 'tshut', '✕'), cards = el('div', 'tcards');
    input.type = 'search'; input.placeholder = '침대, 소파, 냉장고 찾기'; input.setAttribute('aria-label', '가구 이름으로 찾기'); input.enterKeyHint = 'search'; input.autocomplete = 'off';
    fx.setAttribute('aria-label', '찾기 닫기'); shut.setAttribute('aria-label', '가구 놓기 닫기');
    const lens = el('span', 'tlens', '🔍'); lens.setAttribute('aria-hidden', 'true'); find.append(lens, input, fx); row.append(chips, shut); tray.append(find, row, cards); sheet.insertBefore(tray, sheet.querySelector('.stabs'));
    const SHORT = { 2: '주방·가전', 6: '직접 만들기', 8: '욕실·붙박이' }, CH = [['find', '🔍 찾기'], ['rec', '⭐ 추천']];
    C.order.forEach((k, i) => { CH.push([k, SHORT[k] || cats[k]]); if (i === 2) CH.push(['list', '놓은 가구']); });
    let cat = 'rec', isFull = false, finding = false, wasOn = false, back = false, lowH = 0;
    const chipB = {}; CH.forEach(([k, n]) => { const b = el('button', '', n); b.onclick = () => pick(k); chipB[k] = b; chips.appendChild(b); });
    const on = () => mob() && sheet.classList.contains('open') && C.tab() === 'furn';

    const withSlide = Object.assign({ slide_: { n: '중문', cat: 8 } }, types);
    function card(k) {
      const t = withSlide[k], b = el('button', 'tcard'), par = (t.n.match(/\(([^)]*)\)/) || [])[1] || ''; b.dataset.k = k;
      if (k === 'slide_') { b.append(el('span', 'tpic', '🚪'), el('b', '', '중문'), el('i', '', '현관에 달기')); return b; }
      const im = el('img'); im.alt = ''; im.width = 112; im.height = 84; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false; im.onerror = () => { im.style.visibility = 'hidden'; }; im.src = `images/furn/${k}.webp`;
      b.append(im, el('b', '', C.shortName(t)), el('i', '', `${t.w}×${t.d}cm`, par && par.length < 5 ? par + ' ' : '')); b.setAttribute('aria-label', `${t.n}, 가로 ${t.w} 깊이 ${t.d} 센티미터, 집에 놓기`); return b;
    }
    function fill() {
      const q = input.value.trim(), hit = q ? search(withSlide, cats, q) : null, list = hit || (cat === 'rec' || cat === 'list' ? REC : (cat === 8 ? ['slide_'] : []).concat(Object.keys(types).filter(k => types[k].cat === cat)));
      cards.textContent = ''; cards.append(...list.map(card)); cards.scrollLeft = cards.scrollTop = 0;
      if (hit && !hit.length) { const n = el('div', 'tnone'), b = el('button', '', '직접 만들기'); n.append(el('span', '', `'${q}'은(는) 목록에 없어요. 비슷한 모양으로 만들 수 있어요.`), b); b.onclick = () => { input.value = ''; input.blur(); finding = false; pick(6); }; cards.append(n); }
      for (const k in chipB) chipB[k].setAttribute('aria-pressed', !q && String(cat) === k);
      chipB.list.textContent = '놓은 가구' + (C.count() ? ' ' + C.count() : '');
    }
    function pick(k) {
      if (k === 'find') { finding = true; paint(); input.focus(); return; }
      cat = k; input.value = ''; finding = false; if (k === 'list') isFull = false; fill(); paint();
      const b = chipB[k]; chips.scrollTo({ left: b.offsetLeft - chips.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
    }
    // 지금 상태를 화면에 입혀요. 집은 낮은 그림 줄에 맞춰 옮겨 그리고, 전체 목록을 펼친 동안은 그대로 둬요
    function paint() {
      const o = on(); sheet.classList.toggle('traying', o); sheet.classList.toggle('full', o && isFull && !land()); sheet.classList.toggle('finding', o && finding); sheet.classList.toggle('listing', o && cat === 'list' && !finding);
      const txt = document.getElementById('gripTxt'); if (o && txt) txt.textContent = cat === 'list' ? '▼ 내리면 닫혀요' : isFull ? '▼ 내리면 작게' : '▲ 올리면 전체 목록';
      if (o && !isFull) lowH = sheet.offsetHeight; C.shift();
    }
    function state() {   // 시트를 열고 닫거나 탭을 바꿀 때 불려요
      const o = on(); if (o && !wasOn) { if (cat === 'list') cat = 'rec'; fill(); } if (!o) { isFull = finding = false; if (input.value) input.value = ''; if (document.activeElement === input) input.blur(); } wasOn = o; paint();
    }
    input.addEventListener('input', () => { if (cat === 'list') cat = 'rec'; fill(); paint(); }); input.addEventListener('focus', () => { finding = true; paint(); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.blur(); } });
    fx.onclick = () => { input.value = ''; input.blur(); finding = false; fill(); paint(); }; shut.onclick = () => C.close();

    // 손잡이: 올리면 전체 목록, 내리면 한 단계씩 작게. true를 돌려주면 여기서 처리한 거예요
    let g = null;
    const gripStart = e => { if (!on() || land()) return false; g = { y: e.clientY, t: performance.now(), h: sheet.offsetHeight, moved: false }; sheet.classList.add('drag'); return true; };
    const gripMove = e => { if (!g) return false; const dy = e.clientY - g.y; if (Math.abs(dy) > 6) g.moved = true; if (!g.moved) return true; const max = app.clientHeight - 70, lo = Math.min(g.h, lowH || g.h), want = g.h - dy; sheet.style.height = Math.max(lo, Math.min(max, want)) + 'px'; sheet.style.transform = want < lo ? `translateY(${lo - want}px)` : ''; return true; };
    const gripEnd = e => {
      if (!g) return false; const d = g, dy = e.clientY - d.y, v = dy / Math.max(1, performance.now() - d.t); g = null; sheet.classList.remove('drag'); sheet.style.height = sheet.style.transform = '';
      const up = d.moved ? dy < -40 || v < -.3 : !isFull && cat !== 'list', down = d.moved ? dy > 40 || v > .3 : !up;
      if (up && cat !== 'list') { isFull = true; paint(); } else if (down) { if (isFull) { isFull = false; if (document.activeElement === input) input.blur(); finding = !!input.value; paint(); if (dy > d.h * .6) C.close(); } else C.close(); } return true;
    };

    // ---------- 그림을 집으로 끌어 놓기 ----------
    // 그림 줄은 옆으로 밀면 넘어가고 위로 밀면 집어 들어요. 가로 화면 서랍은 위아래로 넘기고 왼쪽으로 끌어요
    let p = null, noClick = 0;
    const LIFT = 56;   // 손가락에 가리지 않게 가구를 손가락보다 조금 위에 둬요
    const drop = () => { if (p && p.ghost) p.ghost.remove(); p = null; };
    cards.addEventListener('pointerdown', e => { const b = e.target.closest('.tcard'); if (!b || !e.isPrimary || e.button || b.dataset.k === 'slide_' || (isFull && !land())) return; p = { k: b.dataset.k, b, id: e.pointerId, x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', e => {
      if (!p || e.pointerId !== p.id) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (!p.ghost) {
        const out = land() ? -dx : -dy, off = Math.abs(land() ? dy : dx); if (off > 10 && off > out) return drop(); if (out < 10) return;
        if (document.activeElement === input) input.blur(); const im = p.b.querySelector('img'), G = p.ghost = el('div', 'tghost'); G.append(im.cloneNode()); app.appendChild(G); noClick = performance.now(); p.b.classList.add('up'); setTimeout(() => cards.querySelectorAll('.up').forEach(b => b.classList.remove('up')), 400);
      }
      p.ghost.style.transform = `translate(${e.clientX}px,${e.clientY - LIFT}px)`; noClick = performance.now();
      const r = sheet.getBoundingClientRect(); if (C.canDrag() && (land() ? e.clientX < r.left - 4 : e.clientY < r.top - 4)) { const k = p.k, lim = land() ? r.left : r.top; if (C.drag(k, e, LIFT, q => land() ? q.clientX > lim : q.clientY > lim)) { back = true; drop(); } }
    }, true);
    addEventListener('pointerup', e => {
      if (!p || e.pointerId !== p.id) return; const q = p, r = sheet.getBoundingClientRect(), far = q.ghost && (land() ? e.clientX < r.left : e.clientY < r.top); if (q.ghost) noClick = performance.now(); drop(); if (far) put(q.k);   // 걸어 다니는 중에는 끌어 놓으면 사람 앞에 놓아요
    }, true);
    addEventListener('pointercancel', e => { if (p && e.pointerId === p.id) drop(); }, true);
    cards.addEventListener('touchmove', e => { if (noClick && performance.now() - noClick < 600 && e.cancelable) e.preventDefault(); }, { passive: false });
    cards.addEventListener('contextmenu', e => e.preventDefault());
    cards.addEventListener('click', e => { const b = e.target.closest('.tcard'); if (!b || performance.now() - noClick < 350) return; if (b.dataset.k === 'slide_') { C.close(); return C.slide(); } put(b.dataset.k); });
    function put(k) { back = true; if (document.activeElement === input) input.blur(); C.put(k); if (types[k].cat === 6) open('size'); }

    // ---------- 고른 가구 막대 ----------
    const bar = el('section', 'fbar'); bar.hidden = true; bar.setAttribute('aria-label', '고른 가구 고치기');
    const head = el('div', 'fbhead'), bk = el('button', 'fbk'), nm = el('div', 'fbname'), nb = el('b'), ns = el('span'), pin = el('button', 'fbpin'), done = el('button', 'fbdone', '완료'), main = el('div', 'fbmain'), col = el('div', 'fbcol'), siz = el('div', 'fbsize'), warn = el('p', 'fwarn');
    bk.innerHTML = icon('back'); bk.setAttribute('aria-label', '뒤로'); nm.append(nb, ns); head.append(bk, nm, pin, done); bar.append(head, main, col, siz); app.appendChild(bar);
    const act = (k, n, go) => { const b = el('button', 'fb-' + k); b.innerHTML = icon(k) + `<span>${n}</span>`; b.onclick = go; main.appendChild(b); return b; };
    const sel = C.sel, spinB = act('spin', '돌리기', () => { if (spun) { spun = false; return; } if (sel()) { C.rot(sel()); if (!C.seen('spin')) C.toast('단추를 옆으로 밀면 조금씩 돌아가요'); } }), colB = act('color', '색', () => open('color')), sizB = act('size', '크기', () => open('size')), fitB = act('fit', '채우기', () => C.fit()); act('copy', '복사', () => sel() && C.copy(sel())); const delB = act('del', '지우기', () => { if (sel()) C.del(sel()); });
    pin.onclick = () => sel() && C.lock(sel()); bk.onclick = () => open(''); done.onclick = finish;
    let sub = '', shown = false, cur = null, spun = false, sp = null;
    function finish() { blur(); const r = back; back = false; open(''); C.pick(null); if (r && C.mode() === 'ov') C.open(); }
    const blur = () => { const a = document.activeElement; if (a && bar.contains(a)) a.blur(); };
    function open(s) { if (s !== sub) blur(); sub = s; sync(); }
    // 돌리기 단추를 옆으로 밀면 1도씩, 90도 가까이에서는 딱 맞춰요
    spinB.addEventListener('pointerdown', e => { spun = false; const f = sel(); if (!f || f.lock) return; sp = { id: e.pointerId, x: e.clientX, a: f.ang, f }; try { spinB.setPointerCapture(e.pointerId); } catch (err) { } });
    spinB.addEventListener('pointermove', e => { if (!sp || e.pointerId !== sp.id) return; const dx = e.clientX - sp.x; if (!spun && Math.abs(dx) < 8) return; spun = true; let a = ((sp.a + dx * .8) % 360 + 360) % 360; const q = Math.round(a / 90) * 90; if (Math.abs(a - q) < 5) a = q % 360; C.turn(sp.f, Math.round(a)); text(); });
    const spinEnd = e => { if (!sp || e.pointerId !== sp.id) return; const f = sp.f; sp = null; if (spun) { C.turned(f); setTimeout(() => { spun = false; }, 60); } };
    spinB.addEventListener('pointerup', spinEnd); spinB.addEventListener('pointercancel', spinEnd);
    // 색: 자주 쓰는 색 + 직접 고르기
    const sw = el('div', 'fbsw'), own = el('label', 'fbown', '🎨 다른 색 직접 고르기'), pickC = el('input'); pickC.type = 'color'; pickC.setAttribute('aria-label', '다른 색 직접 고르기'); own.appendChild(pickC); col.append(sw, own);
    const swB = [['기본색', '']].concat(C.colors).map(([n, c]) => { const b = el('button'), i = el('i'); b.append(i, el('span', '', n)); b.dataset.c = c; if (c) i.style.background = c; b.onclick = () => sel() && C.color(sel(), c || null, true); sw.appendChild(b); return b; });
    pickC.addEventListener('input', () => { const f = sel(); if (f) C.color(f, pickC.value, false); }); pickC.addEventListener('change', () => { const f = sel(); if (f) C.color(f, pickC.value, true); });
    // 크기: 숫자를 고치고 칸을 벗어나거나 확인을 누르면 바로 바뀌어요
    const fld = (n, k, lo, hi) => { const l = el('label', '', n), i = el('input'); if (k === 'name') { i.maxLength = 30; i.autocomplete = 'off'; } else { i.type = 'number'; i.inputMode = 'decimal'; i.step = .5; i.min = lo; i.max = hi; } i.enterKeyHint = 'done'; l.appendChild(i);
      i.addEventListener('change', () => { const f = sel(); if (!f) return; if (k === 'name') { f.name = i.value.trim() || f.name; C.resized(f, true); return; } const why = C.why(n.split(' ')[0], i.value.trim(), lo, hi); warn.textContent = why; warn.hidden = !why; if (why) { i.setAttribute('aria-invalid', 'true'); return; } i.removeAttribute('aria-invalid'); f[k] = +i.value; C.resized(f); });
      i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); i.blur(); } }); return l; };
    const nums = el('div', 'fbnum'), F = { w: fld('가로 cm', 'w', 10, 800), d: fld('깊이 cm', 'd', 10, 800), h: fld('높이 cm', 'h', 1, 300), name: fld('이름', 'name') }; nums.append(F.w, F.d, F.h); warn.hidden = true; siz.append(nums, warn, F.name);

    function text() {
      const f = sel(); if (!f) return; const bad = f.bad && f.bad.length, T = sub === 'color' ? f.name + ' 색' : sub === 'size' ? f.name + ' 크기' : f.name;
      const a = Math.round(f.ang), s = f.lock ? '📌 고정돼 있어요' : bad ? '⚠ ' + C.badText(f.bad) : sub === 'color' ? '누르면 바로 바뀌어요' : '✓ 잘 들어가요', z = sub ? '' : `${f.w}×${f.d}cm` + (a % 90 ? ` · ${a}°` : '') + ' · ';
      if (nb.textContent !== T) nb.textContent = T; if (ns.textContent !== z + s) ns.textContent = z + s; ns.className = f.lock ? '' : bad ? 'bad' : sub === 'color' ? '' : 'ok';
    }
    // 고른 가구가 바뀌거나 고쳐질 때마다 불려요
    function sync() {
      const f = sel(); if (f !== cur) { cur = f; if (!f) sub = ''; else if (sub) { blur(); sub = ''; } warn.hidden = true; }
      chipB.list.textContent = '놓은 가구' + (C.count() ? ' ' + C.count() : ''); if (!f) return;
      text(); if (f.lock && sub) sub = ''; bar.dataset.sub = sub; bk.hidden = !sub; pin.hidden = !!sub; pin.innerHTML = icon('pin'); pin.setAttribute('aria-pressed', !!f.lock); pin.setAttribute('aria-label', f.lock ? '고정 풀기' : '고정'); [spinB, colB, sizB, delB].forEach(b => { b.disabled = !!f.lock; }); fitB.hidden = !C.isFx(f) || !!f.lock; fitB.setAttribute('aria-label', '벽까지 채우기');
      if (sub === 'color') { const c = (f.color || '').toLowerCase(); swB.forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); swB[0].firstChild.style.background = C.baseColor(f); if (document.activeElement !== pickC) pickC.value = f.color || C.baseColor(f); }
      if (sub === 'size') { for (const k in F) { const i = F[k].lastChild; if (document.activeElement !== i && !i.hasAttribute('aria-invalid')) i.value = f[k]; } } else for (const k in F) F[k].lastChild.removeAttribute('aria-invalid');
      size();
    }
    let barH = 0; const size = () => { const h = bar.hidden ? 0 : bar.offsetHeight; if (h !== barH) { barH = h; app.style.setProperty('--fbar', h + 'px'); C.shift(); } };
    // 매 장면 불려요: 막대를 보일지 정해요 (끌어 놓는 중이거나 재는 중이면 감춰요)
    function tick(ok) { const v = mob() && !!sel() && ok; if (v === shown) { if (v && !C.still()) text(); return; } shown = v; bar.hidden = !v; app.classList.toggle('selon', v); if (!v && !sel()) back = back && on(); if (v) sync(); size(); }

    // 자판이 올라오면 그만큼 위로 올려요
    const vv = root.visualViewport; if (vv) { const kb = () => { const typing = /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || ''), h = typing && mob() ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0; app.style.setProperty('--kb', h + 'px'); app.classList.toggle('kbon', h > 80); if (on()) paint(); else size(); }; vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); addEventListener('focusout', () => setTimeout(kb, 60)); }
    C.MOB.addEventListener('change', state); C.LAND.addEventListener('change', () => { isFull = false; state(); });
    state();
    return { state, sync, tick, gripStart, gripMove, gripEnd, on, sub: () => sub, back: () => open(''), big: () => on() && (isFull || finding), small: () => { isFull = finding = false; input.value = ''; input.blur(); fill(); paint(); },
      // 아래를 덮는 높이 (전체 목록일 때도 낮은 그림 줄 기준)
      low: () => on() && !land() ? (isFull ? lowH : sheet.offsetHeight) + (parseInt(app.style.getPropertyValue('--kb')) || 0) : 0, panel: () => shown && sub ? barH + (parseInt(app.style.getPropertyValue('--kb')) || 0) : 0 };
  }
  const api = { start, search, REC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MirissokTray = api;
})(typeof window !== 'undefined' ? window : globalThis);
