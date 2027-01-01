// 미리쏙 '!' 확인할 곳: 평면도를 올리면 확인 단계 없이 3D부터 보여주고,
// 읽기가 확실하지 않은 방에만 '!'를 띄워 그 자리에서 이름·치수·벽을 고쳐요.
// 표시할 곳은 만들 때(js/confirm-core.js checks) 집 데이터의 rooms[].check, house.check에 적어 둬요.
(function (root) {
  const NAMES = ['거실', '주방/식당', '침실1', '침실2', '침실3', '욕실1', '욕실2', '현관', '드레스룸', '다용도실', '발코니', '실외기실', '알파룸', '창고', '팬트리'];
  const mm = v => Math.round(v).toLocaleString('ko-KR');

  // ---------- 집 데이터 고치기 (화면 없이 쓰는 계산, tools/test-check.js) ----------
  // 집 전체를 k배로. 가구 크기는 실제 크기라 그대로 두고, 놓인 자리만 뷰어가 함께 옮겨요
  function scaleHouse(h, k) {
    const R = q => { if (q) for (let i = 0; i < q.length; i++) q[i] = Math.round(q[i] * k); };
    (h.walls || []).forEach(R); (h.splits || []).forEach(R);
    ['windows', 'doors', 'entryDoors'].forEach(n => (h[n] || []).forEach(o => R(o.rectMm)));
    (h.fixtures || []).forEach(f => { R(f.rectMm); (f.parts || []).forEach(R); });
    (h.extZones || []).forEach(z => { R(z.rectMm); (z.lines || []).forEach(R); });
    (h.rooms || []).forEach(r => { R(r.posMm); R(r.rectMm); if (r.widthMm) r.widthMm = Math.round(r.widthMm * k); if (r.src !== 'pdf') { if (r.areaM2) r.areaM2 = Math.round(r.areaM2 * k * k * 100) / 100; if (r.extM2) r.extM2 = Math.round(r.extM2 * k * k * 100) / 100; } });
    if (h.start) { R(h.start.posMm); R(h.start.lookAtMm); }
    R(h.floor.rectMm); return h;
  }
  // 사각형 q에서 c를 뺀 나머지 조각들
  function cut(q, c) {
    if (c[0] >= q[2] || c[2] <= q[0] || c[1] >= q[3] || c[3] <= q[1]) return [q];
    const x0 = Math.max(q[0], c[0]), y0 = Math.max(q[1], c[1]), x1 = Math.min(q[2], c[2]), y1 = Math.min(q[3], c[3]);
    return [[q[0], q[1], x0, q[3]], [x1, q[1], q[2], q[3]], [x0, q[1], x1, y0], [x0, y1, x1, q[3]]].filter(r => r[2] - r[0] >= 20 && r[3] - r[1] >= 20);
  }
  const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  // 손으로 그은 선(a→b, mm)을 가로·세로로 반듯하게 펴서 집에 반영해요. tool: wall 벽, door 문, window 창문, erase 지우기
  // 돌려주는 값: 못 그었으면 이유(문장), 됐으면 빈 글자
  function stroke(h, tool, a, b) {
    const hz = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]), i = hz ? 0 : 1, j = 1 - i, len = Math.abs(b[i] - a[i]);
    const opens = ['windows', 'doors', 'entryDoors'], TH = 220;
    if (len < 150) {   // 콕 누르기: 지우개로 문·창문을 누르면 없애요(벽으로 메우지 않고 트인 곳이 돼요)
      if (tool !== 'erase') return '벽을 따라 길게 그어 주세요.';
      const box = [a[0] - 120, a[1] - 120, a[0] + 120, a[1] + 120];
      for (const n of opens) { const k = (h[n] || []).findIndex(o => hits(o.rectMm, box)); if (k >= 0) { h[n].splice(k, 1); return ''; } }
      return '벽은 지울 만큼 벽을 따라 그어 주세요. 문·창문은 콕 누르면 지워져요.';
    }
    let lo = Math.min(a[i], b[i]), hi = Math.max(a[i], b[i]), c = (a[j] + b[j]) / 2;
    const mk = (l, t0, u, t1) => hz ? [l, t0, u, t1] : [t0, l, t1, u], solid = h.walls.concat(...opens.map(n => (h[n] || []).map(o => o.rectMm)));
    // 그은 선이 지나는 벽(두께 방향으로 22cm 안)의 두께에 맞춰요
    const on = solid.filter(q => hits(q, mk(lo, c - TH, hi, c + TH)) && q[j + 2] - q[j] < 600 && q[i + 2] - q[i] > (q[j + 2] - q[j]) * .8).sort((p, q) => Math.abs((p[j] + p[j + 2]) / 2 - c) - Math.abs((q[j] + q[j + 2]) / 2 - c))[0];
    if (tool === 'wall') {
      let t0 = c - 60, t1 = c + 60; if (on) { t0 = on[j]; t1 = on[j + 2]; }
      // 끝이 다른 벽 가까이(30cm)면 붙여요: 틈이 남으면 방이 안 닫혀요
      const mid = (t0 + t1) / 2, near = (v, d) => { let best = v, bd = 300; solid.forEach(q => { if (mid < q[j] - 60 || mid > q[j + 2] + 60) return; const e = d < 0 ? q[i + 2] : q[i], g = Math.abs(e - v); if (g < bd) { bd = g; best = e; } }); return best; };
      lo = near(lo, -1); hi = near(hi, 1); if (hi - lo < 100) return '조금 더 길게 그어 주세요.';
      const r = mk(lo, t0, hi, t1).map(Math.round);
      opens.forEach(n => { h[n] = (h[n] || []).flatMap(o => hits(o.rectMm, r) ? cut(o.rectMm, r).filter(q => Math.max(q[2] - q[0], q[3] - q[1]) > 300).map(rectMm => ({ ...o, rectMm })) : [o]); });
      h.walls.push(r); return '';
    }
    if (tool === 'erase') {
      const t0 = on ? on[j] - 5 : c - 100, t1 = on ? on[j + 2] + 5 : c + 100, r = mk(lo, t0, hi, t1), n0 = JSON.stringify([h.walls, h.windows, h.doors, h.entryDoors]);
      h.walls = h.walls.flatMap(q => cut(q, r)); opens.forEach(n => { h[n] = (h[n] || []).filter(o => !hits(o.rectMm, r)); });
      return n0 === JSON.stringify([h.walls, h.windows, h.doors, h.entryDoors]) ? '그 자리에는 지울 벽이 없어요.' : '';
    }
    if (!on && tool !== 'wall') return '벽 위를 따라 그어 주세요. 벽이 없으면 벽을 먼저 그려 주세요.';
    if (len < 400) return '문·창문은 40cm보다 길게 그어 주세요.';
    const r = mk(lo, on[j], hi, on[j + 2]).map(Math.round);
    h.walls = h.walls.flatMap(q => cut(q, r)); opens.forEach(n => { h[n] = (h[n] || []).filter(o => !hits(o.rectMm, r)); });
    if (tool === 'door') { h.doors = h.doors || []; h.doors.push({ rectMm: r }); } else { h.windows = h.windows || []; h.windows.push({ rectMm: r, sillM: len > 1500 ? .3 : .9 }); }
    return '';
  }

  // ---------- 화면 ----------
  function start(C) {
    const $ = id => document.getElementById(id), pins = $('chkPins'), bar = $('chkBar'), card = $('chkCard'), H = C.house;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', on); return b; };
    // 벽을 고친 뒤 넓이가 재졌으면 '벽이 덜 막혔어요'는 저절로 풀려요
    function tidy() {
    H.rooms.forEach((r, i) => { const F = C.FACTS.rooms[i]; if (r.check) { r.check = r.check.filter(c => !(c.k === 'open' && F && (F.areaM2 != null || F.group != null))); if (!r.check.length) delete r.check; } });
    if (H.check && C.FACTS.rooms.filter(f => f.areaM2 == null && f.group == null && f.inside == null && !/실외기|발코니|복도/.test(f.name)).length < 3) { H.check = H.check.filter(c => c.k !== 'walls'); if (!H.check.length) delete H.check; }
    }
    tidy();
    let list = [], cur = null, pinEls = [], first = C.fresh, timer = 0;
    const T = new THREE.Vector3();
    function build() {
      list = []; const by = {}; (H.check || []).forEach(c => (by[c.k] = by[c.k] || []).push(c)); Object.values(by).forEach(c => list.push({ i: null, c }));
      H.rooms.forEach((r, i) => { if (r.check && r.check.length && r.posMm) list.push({ i, c: r.check }); });
      pins.textContent = ''; pinEls = list.filter(o => o.i != null).map(o => { const b = button('chkpin', '!', () => open(o, true)); b.setAttribute('aria-label', H.rooms[o.i].name + ' 확인하기'); pins.appendChild(b); return { o, b }; });
      drawBar();
    }
    function drawBar() {
      bar.textContent = ''; const n = list.length;
      bar.hidden = !(n || first) || !!cur; $('view').classList.toggle('haschk', !bar.hidden);
      if (n) {
        const t = el('span', '', first ? '3D 도면을 만들었어요. ' : ''); t.append(el('b', '', `확인할 곳 ${n}`)); bar.append(el('i', 'chkdot', '!'), t, button('', '확인하기', () => open(list[0])));
      } else if (first) { bar.append(el('span', '', '✓ 3D 도면을 만들었어요. 가구를 놓아 보세요.')); clearTimeout(timer); timer = setTimeout(() => { first = false; drawBar(); }, 6000); }
    }
    function close() { cur = null; card.hidden = true; card.textContent = ''; C.cover(0, false); build(); }
    const covered = () => { if (!card.hidden) C.cover(card.offsetHeight, !!cur && cur.i != null); };
    new ResizeObserver(covered).observe(card);
    // 이 확인을 끝내고(집 데이터에서 표시를 지우고) 다음 곳으로
    const clear = (h, o) => { if (o.i != null) return delete h.rooms[o.i].check; h.check = (h.check || []).filter(c => c.k !== o.c[0].k); if (!h.check.length) delete h.check; };
    const FXN = { fxbasin: '세면대', fxtoilet: '변기', fxcounter: '싱크대' };
    async function okay(o) {
      const k = list.indexOf(o); clear(H, o);
      try { await C.save(); } catch (e) { console.warn(e); }
      build(); const nx = list[Math.min(k, list.length - 1)]; if (nx) open(nx); else { first = false; close(); toast('✓ 확인을 모두 끝냈어요'); }
    }
    function toast(t) { bar.textContent = ''; bar.append(el('span', '', t)); bar.hidden = false; clearTimeout(timer); timer = setTimeout(drawBar, 3500); }

    // 원본 평면도 그림(그 방 둘레만)과 지금 읽은 벽을 겹쳐 그려요. edit이면 손가락으로 벽·문을 그릴 수 있어요
    function planView(box, state) {
      const cv = el('canvas', 'chkplan'), fr = C.fr, img = C.img; let s = 1, line = null;
      const px = (x, y) => [(x - box[0]) * s, (y - box[1]) * s];
      function draw() {
        const w = cv.clientWidth || 300, dpr = Math.min(3, devicePixelRatio || 1), hgt = w * (box[3] - box[1]) / (box[2] - box[0]);
        cv.style.height = Math.round(hgt) + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); s = cv.width / (box[2] - box[0]);
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        if (img.naturalWidth) { const a = px(fr[0], fr[1]), b = px(fr[2], fr[3]); g.drawImage(img, a[0], a[1], b[0] - a[0], b[1] - a[1]); }
        if (state.edit) {
          const h = state.h, R = (q, c) => { const a = px(q[0], q[1]), b = px(q[2], q[3]); g.fillStyle = c; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); };
          g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, cv.width, cv.height);
          h.walls.forEach(q => R(q, 'rgba(210,40,40,.72)')); (h.windows || []).forEach(o => R(o.rectMm, 'rgba(30,120,240,.8)')); (h.doors || []).concat(h.entryDoors || []).forEach(o => R(o.rectMm, 'rgba(245,140,0,.85)'));
          if (line) { const a = px(...line[0]), b = px(...line[1]), hz = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]); g.strokeStyle = '#2346c8'; g.lineWidth = 5 * dpr; g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(hz ? b[0] : a[0], hz ? a[1] : b[1]); g.stroke(); }
        }
        const tag = (x, y, t, on) => { const [a, b] = px(x, y); g.font = `800 ${12 * dpr}px "Noto Sans KR",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4 * dpr; g.strokeStyle = '#fff'; g.strokeText(t, a, b); g.fillStyle = on ? '#d9480f' : '#2346c8'; g.fillText(t, a, b); };
        if (state.edit) (state.h.rooms || []).forEach((r, i) => r.posMm && tag(r.posMm[0], r.posMm[1], r.name, i === state.i));
        if (state.pin) { const [a, b] = px(...state.pin); g.beginPath(); g.arc(a, b, 8 * dpr, 0, 7); g.fillStyle = '#d9480f'; g.fill(); }
      }
      const at = e => { const r = cv.getBoundingClientRect(), k = (box[2] - box[0]) / r.width; return [box[0] + (e.clientX - r.left) * k, box[1] + (e.clientY - r.top) * k]; };
      cv.addEventListener('pointerdown', e => { if (!state.edit) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); line = [at(e), at(e)]; });
      cv.addEventListener('pointermove', e => { if (line) { line[1] = at(e); draw(); } });
      cv.addEventListener('pointerup', e => { if (!line) return; const l = [line[0], at(e)]; line = null; state.draw(l); draw(); });
      cv.addEventListener('pointercancel', () => { line = null; draw(); });
      const stop = e => { if (state.edit && e.cancelable) e.preventDefault(); };   // 그리는 동안 카드가 같이 밀리지 않게
      cv.addEventListener('touchstart', stop, { passive: false }); cv.addEventListener('touchmove', stop, { passive: false });
      new ResizeObserver(draw).observe(cv); if (!img.complete) img.addEventListener('load', draw, { once: true });
      cv.redraw = draw; cv.setBox = b => { box = b; draw(); }; return cv;
    }
    const whole = () => { const q = C.fr; return q.slice(); };
    // 방 둘레 1m까지, 가로세로 비율은 카드에 맞게(너무 길쭉하지 않게)
    function around(i, pad) {
      const F = C.FACTS.rooms[i], p = H.rooms[i].posMm; if (!p) return whole();
      const x = F && F.x, y = F && F.y; let b = [x ? x.from : p[0] - 1500, y ? y.from : p[1] - 1500, x ? x.to : p[0] + 1500, y ? y.to : p[1] + 1500];
      b = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; const w = b[2] - b[0], h = Math.max(b[3] - b[1], w * .5), W = Math.max(w, h * 1.5), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      return [cx - W / 2, cy - h / 2, cx + W / 2, cy + h / 2];
    }

    function open(o, stay) {   // stay: 1·3인칭에서 그 방 '!'를 눌렀으면 보던 자리 그대로
      cur = o; first = false; clearTimeout(timer); C.quiet(); if (stay && C.mode() !== 'ov') { } else if (C.overview(), o.i != null) C.go(o.i); else C.fit(); drawBar();
      const r = o.i != null ? H.rooms[o.i] : null, F = o.i != null ? C.FACTS.rooms[o.i] : null, k = list.indexOf(o), scale = o.c.find(c => c.k === 'scale'), miss = o.c.some(c => c.k === 'miss'), walls = o.free || o.c.some(c => c.k === 'walls');
      card.textContent = ''; card.hidden = false; card.scrollTop = 0;
      const head = el('div', 'chkhead'); head.append(el('i', 'chkdot', '!'), el('b', '', r ? r.name : scale ? '집 크기' : o.free ? '평면도 고치기' : walls ? '빠진 벽' : '빠진 방'));
      if (k >= 0 && list.length > 1) { const nav = el('span', 'chknav'); nav.append(button('', '‹', () => open(list[(k + list.length - 1) % list.length])), el('em', '', `${k + 1}/${list.length}`), button('', '›', () => open(list[(k + 1) % list.length]))); nav.firstChild.setAttribute('aria-label', '이전 확인할 곳'); nav.lastChild.setAttribute('aria-label', '다음 확인할 곳'); head.append(nav); }
      const x = button('chkx', '✕', close); x.setAttribute('aria-label', '닫기'); head.append(x); card.append(head);
      o.c.forEach(c => card.append(el('p', 'chkwhy', c.t)));
      const st = { edit: false, h: JSON.parse(JSON.stringify(H)), i: o.i, n: 0, tool: 'wall', pin: null, hist: [], draw: null };
      const plan = planView(r ? around(o.i, 700) : whole(), st);
      card.append(plan, el('p', 'chkcap', '올린 평면도에서 이 자리예요'));
      const cap = card.lastChild, body = el('div', 'chkbody'), msg = el('p', 'chkmsg'); card.append(body, msg);
      const say = t => { msg.textContent = t || ''; };
      let nameIn = null, dims = [], sel = null, val = null;
      const field = (label, input, unit) => { const l = el('label', 'chkf'); l.append(el('span', '', label)); const w = el('span', 'chkin'); w.append(input); if (unit) w.append(el('small', '', unit)); l.append(w); return l; };
      const num = v => { const i = el('input'); i.type = 'number'; i.inputMode = 'numeric'; i.min = 300; i.step = 1; if (v != null) i.value = v; return i; };
      const nameBox = (value) => {
        nameIn = el('input'); nameIn.maxLength = 20; nameIn.value = value; nameIn.placeholder = '예: 침실3';
        const chips = el('div', 'chkchips'); NAMES.forEach(n => chips.append(button('', n, () => { nameIn.value = n; say(''); })));
        body.append(field('방 이름', nameIn), chips);
      };
      if (r) {
        nameBox(/^방\s*\d*$/.test(r.name) ? '' : r.name);
        const row = el('div', 'chkrow');
        [['x', '가로'], ['y', '세로']].forEach(([ax, t]) => { const sp = F && F[ax]; if (!sp) return; const i = num(sp.len); dims.push({ ax, sp, inp: i }); row.append(field(t, i, 'mm')); });
        if (dims.length) body.append(row);
      } else if (scale) {
        sel = el('select'); const add = (v, t) => { const op = el('option', '', t); op.value = v; sel.append(op); };
        const ws = H.walls, W = Math.max(...ws.map(w => w[2])) - Math.min(...ws.map(w => w[0])), D = Math.max(...ws.map(w => w[3])) - Math.min(...ws.map(w => w[1]));
        if (scale.how === 'rooms') add('area', '주거전용 면적');
        const opts = [W, D]; add(0, '집 전체 가로'); add(1, '집 전체 세로');
        C.FACTS.rooms.forEach(f => [['x', '가로'], ['y', '세로']].forEach(([ax, t]) => { if (f[ax] && f.group == null && /침실|거실|안방/.test(f.name)) { add(opts.length, `${f.name} ${t}`); opts.push(f[ax].len); } }));
        val = num(); const unit = el('small', '', 'mm'), now = el('p', 'chkcap'), l = el('label', 'chkf'), w = el('span', 'chkin'); w.append(val, unit); l.append(sel, w);
        const upd = () => { const a = sel.value === 'area'; unit.textContent = a ? '㎡' : 'mm'; val.step = a ? '.01' : 1; val.min = a ? 10 : 300; now.textContent = a ? '분양 안내의 주거전용 면적을 넣어 주세요.' : `지금은 ${mm(opts[+sel.value])}mm로 만들었어요.`; };
        sel.onchange = upd; upd(); body.append(l, now); sel.opts = opts;
      }
      // 벽·문 그리기 도구
      const tools = el('div', 'chktools'); tools.hidden = true;
      const TL = [['wall', '벽'], ['door', '문'], ['window', '창문'], ['erase', '지우기']]; if (!r) TL.push(['room', '이름표']);
      const TIP = { wall: '벽이 있어야 할 자리를 따라 그어 주세요.', door: '벽 위에서 문이 있는 만큼 그어 주세요.', window: '벽 위에서 창문이 있는 만큼 그어 주세요.', erase: '지울 벽을 따라 긋거나, 문·창문을 콕 눌러 주세요.', room: '방 한가운데를 누르고 이름을 골라 주세요.' };
      const pick = t => { st.tool = t; [...tools.querySelectorAll('[data-t]')].forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); cap.textContent = TIP[t]; };
      TL.forEach(([t, n]) => { const b = button('', n, () => pick(t)); b.dataset.t = t; tools.append(b); });
      const undo = button('', '되돌리기', () => { const p = st.hist.pop(); if (p) { st.h = p; st.n--; plan.redraw(); undo.disabled = !st.hist.length; } }); undo.disabled = true; tools.append(undo);
      cap.after(tools);
      st.draw = ([a, b]) => {
        say(''); if (st.tool === 'room') { st.pin = a; return; }
        const was = JSON.parse(JSON.stringify(st.h)), why = stroke(st.h, st.tool, a, b); if (why) return say(why);
        st.hist.push(was); st.n++; undo.disabled = false;
      };
      const edit = on => { st.edit = on; tools.hidden = !on; if (on) { pick(miss && !r && !walls ? 'room' : 'wall'); plan.setBox(r ? around(o.i, 1300) : whole()); if ((miss || walls) && !r && !nameIn) nameBox(''); wallB.hidden = true; } plan.redraw(); covered(); if (on && plan.offsetTop > 120) card.scrollTop = plan.offsetTop - 12; };
      const wallB = button('chklink', '✏️ 벽·문·창문 고치기', () => edit(true)); body.append(wallB);
      if (r) body.append(button('chklink', '이 이름표 지우기', async () => { try { busy(true); await C.commit({ mut: h => { h.rooms.splice(o.i, 1); }, note: [`${r.name} 이름표 지움`], q: nextQ(o) }); } catch (e) { fail(e); } }));
      // 도면에서 못 찾은 설비: 누르면 그 방 벽 쪽에 놓여요. 자리와 방향은 3D에서 끌어서 맞춰요
      const fx = o.c.find(c => c.k === 'fx'); if (fx && C.putFx) {
        const row = el('div', 'chkchips'), left = new Set(fx.need); fx.need.forEach(t => { const b = button('', FXN[t] + ' 놓기', () => { C.putFx(t, o.i); b.disabled = true; b.textContent = '✓ ' + FXN[t]; left.delete(t); say(left.size ? '' : '놓았어요. 3D에서 끌어서 자리를 맞춰 주세요.'); }); row.append(b); }); body.prepend(row);
      }
      const foot = el('div', 'chkfoot'), ok = button('', r ? '맞아요' : '이대로 둘게요', () => okay(o)), go = button('go', '고치기', apply); foot.append(ok, go); card.append(foot);
      const busy = b => { ok.disabled = go.disabled = b; if (b) say('바꾸는 중이에요…'); }, fail = e => { console.error(e); busy(false); say('바꾸지 못했어요. 새로고침 후 다시 해 주세요.'); };
      if (miss || walls) edit(true); else if (o.c.some(c => c.k === 'open' || c.k === 'merge')) edit(true);
      else plan.before(body);   // 이름·길이만 보면 되는 곳은 입력칸을 그림보다 위에
      async function apply() {
        const note = [], ch = dims.map(d => ({ ax: d.ax, line: d.sp.line, len: d.sp.len, v: Math.round(+d.inp.value), name: r.name })).filter(d => d.v !== d.len);
        if (ch.length) { const bad = C.badDims(ch); if (bad) return say(bad); }
        const nm = nameIn ? nameIn.value.trim() : '', renamed = r && nm && nm !== r.name; let k = 0;
        if (st.pin && !nm) return say('놓을 이름표의 이름을 골라 주세요.');
        if (st.pin) note.push(`${nm} 이름표 놓음`);
        if (renamed) note.push(`${r.name}→${nm}`);
        if (st.n) note.push('벽·문 고침');
        if (sel && val.value) {
          const v = +val.value, area = sel.value === 'area', was = area ? null : sel.opts[+sel.value];
          // 면적으로 맞출 때: 벽 바깥까지 잰 넓이 ÷ 전용 비율이 같다고 보고, 짐작에 쓴 전용면적과 견줘요
          k = area ? Math.sqrt(v / (H.guessArea || 59.9)) : v / was;
          if (!(k > .5 && k < 2)) return say(area ? '면적을 다시 확인해 주세요(예: 55.84).' : `지금 크기(${mm(was)}mm)와 두 배 넘게 달라요. 단위가 mm인지 확인해 주세요.`);
          note.push(area ? `전용 ${v}㎡에 맞춤` : `${sel.selectedOptions[0].textContent} ${mm(was)}→${mm(v)}mm로 전체 크기 맞춤`);
          if (area) st.area = v;
        }
        if (!note.length && !ch.length) return say(r ? '바꾼 것이 없어요. 그대로 맞으면 맞아요를 눌러 주세요.' : scale ? '아는 길이를 넣어 주세요.' : '바꾼 것이 없어요.');
        busy(true);
        try {
          await C.commit({ dims: ch, scale: k && Math.abs(k - 1) > .0005 ? k : 0, note, q: nextQ(o), mut: h => {
            if (st.n) ['walls', 'windows', 'doors', 'entryDoors'].forEach(n => { h[n] = st.h[n]; });
            if (renamed) { h.rooms[o.i].name = nm; delete h.rooms[o.i].areaName; delete h.rooms[o.i].guessed; }
            if (st.pin) h.rooms.push({ name: nm, areaM2: null, extM2: null, src: 'geo', widthMm: null, posMm: st.pin.map(Math.round), rectMm: null, shared: false });
            if (st.area) h.exclusiveAreaM2 = st.area;
            clear(h, o);
          } });
        } catch (e) { fail(e); }
      }
      covered();
    }
    const nextQ = o => { const k = list.indexOf(o); return list.length > 1 && k >= 0 ? { next: k } : {}; };

    // ---------- 면적·치수 탭: 집 정보 고치기 (만들 때 묻지 않은 것) ----------
    { const box = $('mineBox'); if (box) {
      box.hidden = false; const d = el('details', 'fold'), f = el('form'), mk = (t, v, a) => { const l = el('label', 'chkf'), i = el('input'); Object.assign(i, a); if (v != null) i.value = v; l.append(el('span', '', t), i); f.append(l); return i; };
      d.append(el('summary', '', '집 이름·천장 높이·전용면적 고치기'), f);
      const n = mk('집 이름', H.name, { maxLength: 40, required: true }), cx = mk('단지 이름', H.complex, { maxLength: 40, placeholder: '예: ○○지구 A-1BL' }), ce = mk('천장 높이 (m)', H.ceilingM, { type: 'number', step: .05, min: 2, max: 3.5, required: true, inputMode: 'decimal' }), ar = mk('주거전용 면적 (㎡)', H.exclusiveAreaM2, { type: 'number', step: .01, min: 10, max: 300, inputMode: 'decimal' });
      const b = el('button', 'go', '저장'); b.type = 'submit'; f.append(b);
      f.onsubmit = async e => { e.preventDefault(); b.disabled = true; try { await C.commit({ note: ['집 정보 고침'], mut: h => { h.name = n.value.trim() || h.name; h.complex = cx.value.trim(); h.ceilingM = +ce.value || h.ceilingM; h.exclusiveAreaM2 = +ar.value || null; } }); } catch (err) { console.error(err); b.disabled = false; } };
      const p = el('p', 'ftip', '집 모양이 많이 다르면 '), a = el('a', '', '평면도 부분을 직접 골라 다시 만들기'); a.href = 'create.html?pick=1'; p.append(a); box.append(d, p);
      const all = button('dimbtn', '✏️ 평면도에 그려서 고치기', () => { const m = matchMedia('(max-width:760px),(max-height:500px)').matches; if (m && $('sheet').classList.contains('open')) $('grip').click(); open({ i: null, c: [{ k: 'miss', t: '평면도와 다른 곳을 그려서 고쳐 주세요.' }], free: true }); });
      box.prepend(all);
    } }
    build();
    if (C.next != null && list.length) setTimeout(() => open(list[Math.min(+C.next || 0, list.length - 1)]), 700);
    else if (C.next != null) toast('✓ 확인을 모두 끝냈어요');
    return {
      // 매 프레임: '!'를 방 이름표 위에 맞춰요. 1·3인칭에서는 지금 있는 방 것만 보여요
      place() {
        if (pins.hidden) pins.hidden = false;
        const w = pins.clientWidth, h = pins.clientHeight;
        pinEls.forEach(({ o, b }) => { const p = H.rooms[o.i].posMm; T.set(C.wx(p[0]), 1.5, C.wz(p[1])).project(C.camera); const vis = T.z < 1 && Math.abs(T.x) < 1 && Math.abs(T.y) < 1 && (1 - T.y) / 2 * h > 118 && C.see(p); b.hidden = !vis; b.classList.toggle('on', !!cur && cur.i === o.i); if (vis) b.style.transform = `translate(${((T.x + 1) / 2 * w).toFixed(1)}px,${((1 - T.y) / 2 * h).toFixed(1)}px)`; });
      },
      close: () => { if (!card.hidden) close(); },
      // 벽·이름표를 그 자리에서 고친 뒤: 남은 곳만 다시 보여주고, 고르던 중이면 다음 곳으로
      refresh: next => { const was = !card.hidden; tidy(); first = false; if (was) close(); else build(); if (!was || next == null) return; if (list.length) open(list[Math.min(+next || 0, list.length - 1)]); else toast('✓ 확인을 모두 끝냈어요'); },
      open: i => { const o = list.find(q => q.i === i); if (o) open(o); }, count: () => list.length
    };
  }
  const api = { start, scaleHouse, stroke, cut };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MirijipCheck = api;
})(typeof self !== 'undefined' ? self : this);
