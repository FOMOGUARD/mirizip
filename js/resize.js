// 미리쏙 크기 바꾸기: 놓은 가구나 욕조·세면대·붙박이장 같은 붙박이를 고르면 도면처럼 가로·깊이·높이 치수선이 붙어요.
// 치수를 누르면 양끝에 화살표가 떠요. 끌면 그 변만 움직이고 맞은편은 그대로 있어요. 벽을 넘지 않고, 벽 가까이 가면 딱 붙어요.
// 아래 줄자(js/furn-tray.js)를 밀 때는 벽에 붙은 쪽을 그대로 두고 늘고 줄어요.
(function (root) {
  const MIN = 20, MAX = 800, SNAP = 80, SIDES = [['r', 1, 0], ['l', -1, 0], ['b', 0, 1], ['t', 0, -1]];   // 가구 기준: r·l 가로, t 등진 쪽, b 앞
  const least = v => Math.min(MIN, v);   // 20cm보다 작은 소품은 지금 크기까지만 줄어요
  // 한 변을 가구 가운데에서 e(mm)만큼 떨어진 곳으로 옮긴 크기와 자리. 맞은편 변은 그대로예요
  function moved(f, side, e) {
    const [, a, b] = SIDES.find(s => s[0] === side), k = a ? 'w' : 'd', old = f[k] * 10, size = Math.min(MAX, Math.max(least(f[k]), Math.floor((e + old / 2) / 10 + 1e-6))), by = (size * 10 - old) / 2, t = f.ang * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), da = a * by, db = b * by;
    return { [k]: size, x: f.x + da * c - db * s, y: f.y + da * s + db * c };
  }
  // 가운데에서 그 변 쪽으로 막힌 곳(벽·창)까지의 거리. 변의 넓이를 따라 다섯 곳을 재서 가장 가까운 것을 써요
  function room(f, side, solid, far = 9000) {
    const [, a, b] = SIDES.find(s => s[0] === side), t = f.ang * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), half = (a ? f.d : f.w) * 5; let best = far;
    for (const q of [-.97, -.5, 0, .5, .97]) { const u = a ? 0 : q * half, v = a ? q * half : 0; for (let d = 0; d < best; d += 5) { const A = u + a * d, B = v + b * d; if (solid(f.x + A * c - B * s, f.y + A * s + B * c)) { best = d; break; } } }
    return best;
  }
  // 벽까지 채우기: 양옆과 뒤는 90cm 안에 벽이나 다른 붙박이가 있으면 거기까지, 앞은 살짝(15cm) 뜬 틈만 메워요
  function fill(f, solid) {
    const o = { w: f.w, d: f.d, x: f.x, y: f.y, ang: f.ang };
    for (const side of ['t', 'l', 'r', 'b']) { const half = (side === 'l' || side === 'r' ? o.w : o.d) * 5, d = room(o, side, solid), gap = d - half; if (d < 100 || gap === 0 || gap > (side === 'b' ? 150 : 900) || gap < -half * .8) continue; Object.assign(o, moved(o, side, d)); }
    return o;
  }

  // 줄자로 크기를 v(cm)로 바꿀 때의 자리. 벽에 붙은 쪽은 그대로 두고 반대쪽으로, 아니면 양쪽으로 똑같이 늘고 줄어요. gp·gm: 양쪽 벽까지 남은 틈(mm)
  function span(f, axis, v, gp, gm) {
    const add = (v - f[axis]) * 10, near = g => g < SNAP; let p = add / 2;
    if (near(gp) !== near(gm)) p = near(gp) ? 0 : add; if (add > 0 && gp + gm >= add) p = Math.max(add - gm, Math.min(gp, p));
    const by = (2 * p - add) / 2, t = f.ang * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return { [axis]: v, x: f.x + (axis === 'w' ? by * c : -by * s), y: f.y + (axis === 'w' ? by * s : by * c) };
  }

  // C: view, camera, sel() 고른 것, can(f), tall(f) 높이도 바꿀 수 있는지, toPlan, world(x,y,z), ray(e, 높이) → [mm, mm], solid(x,y), other(f) → 다른 붙박이까지 넣은 solid, live(f), done(f), low() 아래를 덮은 높이(px), pick(k) 치수를 누름
  function start(C) {
    const box = document.createElement('div'); box.className = 'grips'; box.hidden = true; C.view.appendChild(box);
    const NAME = { r: '오른쪽', l: '왼쪽', b: '앞쪽', t: '뒤쪽', h: '높이' }, DIM = { w: '가로', d: '깊이', h: '높이' }, KNOB = { w: ['l', 'r'], d: ['t', 'b'], h: ['', 'h'] }, G = {}, Q = {}, V = new THREE.Vector3(); let drag = null, raf = 0, VW = 0, VH = 0, act = '';
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), line = c => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); svg.appendChild(p); return p; }; svg.setAttribute('aria-hidden', 'true'); box.appendChild(svg);
    const P = { face: line('gface'), halo: line('ghalo'), thin: line('gthin'), edge: line('gedge'), help: line('ghelp'), rule: line('grule'), on: line('grule on') }, draw = (p, d) => { if (p._d !== d) { p._d = d; p.setAttribute('d', d); } };
    const put = (g, t) => { if (g._t !== t) { g._t = t; g.style.transform = t; } };   // 매 장면마다 불려서, 바뀐 것만 고쳐요
    const base = f => f.lift || 0, lift = f => base(f) + Math.min(f.h / 100, .9), pt = (f, a, b, z) => { const [x, y] = C.toPlan(f, a, b); C.world(V, x, y, z).project(C.camera); return V.z < 1 ? [(V.x + 1) / 2 * VW, (1 - V.y) / 2 * VH] : null; };
    const edge = (f, k) => { const [, a, b] = SIDES.find(s => s[0] === k); return [a * f.w * 5, b * f.d * 5]; };
    const topH = f => Math.max(f.h, C.maxH() - Math.round(base(f) * 100)), range = (f, k) => k === 'h' ? [1, topH(f)] : [Math.min(10, f[k]), MAX];
    function apply(f, o) { Object.assign(f, o); f.x = Math.round(f.x); f.y = Math.round(f.y); if (!raf) raf = requestAnimationFrame(() => { raf = 0; C.live(f); }); }
    function flush(f) { if (raf) { cancelAnimationFrame(raf); raf = 0; } C.live(f); }
    const keep = f => ({ w: f.w, d: f.d, h: f.h, x: f.x, y: f.y });
    function end(e, undo) {
      if (!drag || (e && e.pointerId !== drag.id)) return; const q = drag; drag = null; box.classList.remove('on');
      if (undo) { Object.assign(q.f, q.from); flush(q.f); } else if (q.moved) { flush(q.f); C.done(q.f); }
    }
    Object.keys(DIM).forEach(k => {
      const c = Q[k] = document.createElement('button'); c.type = 'button'; c.className = 'gchip'; c.dataset.a = k; const n = document.createElement('b'), v = document.createElement('span'); n.textContent = DIM[k]; c.append(n, v); c._v = v; c.onclick = () => C.pick(k); box.appendChild(c);
    });
    ['r', 'l', 'b', 't', 'h'].forEach(k => {
      const g = G[k] = document.createElement('button'); g.type = 'button'; g.className = 'grip3' + (k === 'h' ? ' up' : ''); g.dataset.k = k; g.hidden = true; g.setAttribute('aria-label', NAME[k] + ' 크기 조절. 끌거나 화살표 키를 누르세요'); g.innerHTML = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6l6 6-6 6"/></svg></i>'; box.appendChild(g);
      g.addEventListener('pointerdown', e => {
        const f = C.sel(); if (!f || drag || !e.isPrimary) return; e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId);
        drag = { id: e.pointerId, f, k, from: keep(f), y0: e.clientY, moved: false };
        if (k === 'h') { const p = pt(f, 0, 0, 0), q = pt(f, 0, 0, 1); drag.px = p && q ? Math.max(12, Math.hypot(p[0] - q[0], p[1] - q[1])) : 60; }
        else { const p = C.ray(e, lift(f)), [a, b] = edge(f, k), [x, y] = C.toPlan(f, a, b); drag.z = lift(f); drag.off = p ? [x - p[0], y - p[1]] : [0, 0]; drag.wall = room(f, k, C.solid); drag.near = room(f, k, C.other(f)); const q = pt(f, a, b, lift(f)), r = pt(f, a * 1.2, b * 1.2, lift(f)); drag.snap = q && r ? Math.min(SNAP, 14 * Math.hypot(a, b) * .2 / Math.max(1, Math.hypot(q[0] - r[0], q[1] - r[1]))) : SNAP; }   // 가까이 볼수록 벽에 덜 달라붙게 (화면에서 14px 안)
        box.classList.add('on');
      });
      g.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return; const { f, from } = drag;
        if (k === 'h') { drag.moved = true; const hi = topH(from); return apply(f, { h: Math.round(Math.min(hi, Math.max(least(from.h), from.h + (drag.y0 - e.clientY) / drag.px * 100))) }); }
        const p = C.ray(e, drag.z); if (!p) return; const [, a, b] = SIDES.find(s => s[0] === k), t = f.ang * Math.PI / 180, dx = p[0] + drag.off[0] - from.x, dy = p[1] + drag.off[1] - from.y;
        let d = (dx * Math.cos(t) + dy * Math.sin(t)) * a + (-dx * Math.sin(t) + dy * Math.cos(t)) * b; const half = (a ? from.w : from.d) * 5;
        // 벽은 넘지 않아요. 벽이나 옆 붙박이 가까이(8cm까지)에서는 딱 붙어요
        if (drag.wall > 50) d = Math.min(d, Math.max(drag.wall, half)); for (const q of [drag.near, drag.wall]) if (q > 50 && Math.abs(d - q) < drag.snap) { d = q; break; }
        drag.moved = true; apply(f, moved({ ...f, ...from }, k, Math.max(d, least(a ? from.w : from.d) * 10 - half)));
      });
      g.addEventListener('pointerup', e => end(e)); g.addEventListener('pointercancel', e => end(e, true));
      g.addEventListener('keydown', e => {
        const f = C.sel(), n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!f || !n) return; e.preventDefault(); e.stopPropagation(); const s = n * (e.shiftKey ? 10 : 1);
        if (k === 'h') { f.h = Math.min(topH(f), Math.max(least(f.h), f.h + s)); } else Object.assign(f, moved(f, k, (k === 'r' || k === 'l' ? f.w : f.d) * 5 + s * 10)); C.live(f); C.done(f);
      });
    });
    addEventListener('keydown', e => { if (e.key === 'Escape' && drag) { e.stopImmediatePropagation(); end(null, true); } });
    // 줄자: 누르는 동안의 시작 크기를 기억해 두고, 밀 때마다 그 크기에서 다시 계산해요
    const ruler = {
      range: k => range(C.sel(), k),
      start(k) { const f = C.sel(); if (!f || drag || !C.can(f)) return false; drag = { id: -1, f, k: '', axis: k, from: keep(f), moved: false }; if (k !== 'h') { const half = f[k] * 5, [p, m] = k === 'w' ? ['r', 'l'] : ['b', 't']; drag.gp = Math.max(0, room(f, p, C.solid) - half); drag.gm = Math.max(0, room(f, m, C.solid) - half); } return true; },
      set(v) { if (!drag || drag.id !== -1) return; const { f, from, axis } = drag, [lo, hi] = range(from, axis); v = Math.max(lo, Math.min(hi, v)); if (v === f[axis]) return; drag.moved = true; apply(f, axis === 'h' ? { h: v } : span({ ...f, ...from }, axis, v, drag.gp, drag.gm)); },
      end(undo) { if (drag && drag.id === -1) end(null, undo); }
    };
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], L = (...p) => 'M' + p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');
    function place() {
      const f = C.sel(); if (!f || !C.can(f)) { if (drag) end(null, true); if (!box.hidden) box.hidden = true; return; } VW = C.view.clientWidth; VH = C.view.clientHeight;
      const W = f.w * 5, D = f.d * 5, z0 = base(f), z1 = z0 + f.h / 100, c = pt(f, 0, 0, z0), R = [[-W, -D], [W, -D], [W, D], [-W, D]], B = R.map(q => pt(f, ...q, z0)), T = R.map(q => pt(f, ...q, z1));
      if (!c || B.concat(T).some(q => !q) || Math.min(...B.concat(T).map(q => q[0])) > VW || Math.max(...B.concat(T).map(q => q[0])) < 0) { box.hidden = true; return; } box.hidden = false; box.classList.toggle('bad', !!(f.bad && f.bad.length));
      // 가로·깊이는 화면에서 앞(아래)에 보이는 변, 높이는 깊이 반대쪽 모서리에 치수선을 그어요
      const side = (p, q, k) => { const dx = p[0] - q[0], dy = p[1] - q[1]; return Math.abs(dy) < .35 * Math.hypot(dx, dy) ? k(dx) : dy > 0 ? 1 : -1; }, s = side(mid(B[2], B[3]), mid(B[0], B[1]), () => 1), t = side(mid(B[1], B[2]), mid(B[0], B[3]), dx => dx > 0 ? 1 : -1), far = R.findIndex(q => q[0] === -t * W && q[1] === -s * D), D3 = {};
      const off = (a, b) => { const p = pt(f, a, b, z0), q = pt(f, a + Math.sign(a) * (a ? 100 : 0), b + Math.sign(b) * (b ? 100 : 0), z0); return q ? Math.min(600, 1600 / Math.max(4, Math.hypot(p[0] - q[0], p[1] - q[1]))) : 170; }, ow = off(0, s * D), od = off(t * W, 0);
      D3.w = [[-W, s * D, z0, -W, s * (D + ow), z0], [W, s * D, z0, W, s * (D + ow), z0]]; D3.d = [[t * W, -D, z0, t * (W + od), -D, z0], [t * W, D, z0, t * (W + od), D, z0]];
      const e = [-t * W, s * D], ex = e[0] + Math.sign(e[0]) * od; D3.h = C.tall(f) ? [[e[0], e[1], z0, ex, e[1], z0], [e[0], e[1], z1, ex, e[1], z1]] : null;
      const ok = i => i !== far, ring = a => a.map((q, i) => L(q, a[(i + 1) % 4])); let hal = '', edg = '', hlp = '', rul = '', on = '';
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (ok(i) && ok(j)) edg += L(B[i], B[j]); if (ok(i)) edg += L(B[i], T[i]); } hal = edg;
      const seen = [], cy = Math.max(120, VH - (C.low ? C.low() : 0));
      for (const k of [act, 'w', 'd', 'h'].filter((k, i, a) => k && a.indexOf(k) === i)) {
        const q = D3[k], chip = Q[k], [ka, kb] = KNOB[k].map(n => G[n]), E = q && q.map(r => [pt(f, r[0], r[1], r[2]), pt(f, r[3], r[4], r[5])]), hit = E && E.every(r => r[0] && r[1]), me = act === k; chip.hidden = !hit; if (ka) ka.hidden = !hit || !me; kb.hidden = !hit || !me; if (!hit) continue;
        const a = E[0][1], b = E[1][1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = len > 2 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : k === 'h' ? [0, -1] : [1, 0], m = mid(a, b), i = mid(E[0][0], E[1][0]); let o = [-u[1], u[0]]; if (k === 'h' ? o[0] * (m[0] - mid(B[0], B[2])[0]) < 0 : o[0] * (m[0] - i[0]) + o[1] * (m[1] - i[1]) < 0) o = [-o[0], -o[1]];
        const tk = 5, d = L(a, b) + [a, b].map(p => L([p[0] - o[0] * tk, p[1] - o[1] * tk], [p[0] + o[0] * tk, p[1] + o[1] * tk])).join(''); if (me) on = d; else rul += d; hal += L(a, b); hlp += L(...E[0]) + L(...E[1]);
        const txt = f[k] + (me ? 'cm' : ''); if (chip._n !== txt) { chip._n = txt; chip._v.textContent = txt; chip.setAttribute('aria-label', `${DIM[k]} ${f[k]}센티미터, 눌러서 바꾸기`); chip._s = 0; } if (chip._on !== me) { chip._on = me; chip.classList.toggle('on', me); chip._s = 0; } if (!chip._s) chip._s = [chip.offsetWidth / 2, chip.offsetHeight / 2];
        if (me) { const r = Math.max(len / 2, k === 'h' ? 0 : 26), ang = Math.round(Math.atan2(u[1], u[0]) * 180 / Math.PI), kn = (g, n) => { const x = Math.round(Math.max(22, Math.min(VW - 22, m[0] + u[0] * n))), y = Math.round(Math.max(40, Math.min(cy - 20, m[1] + u[1] * n))); put(g, `translate(${x}px,${y}px) rotate(${ang + (n < 0 ? 180 : 0)}deg)`); seen.push([x, y, 15, 15]); }; if (ka) kn(ka, -r); kn(kb, r + (k === 'h' ? 8 : 0)); }
        // 치수선이 짧으면 숫자를 선 바깥으로 밀어서, 가구와 화살표를 가리지 않게 해요
        const [hw, hh] = chip._s, need = 2 * (Math.abs(u[0]) * hw + Math.abs(u[1]) * hh) + (me ? 76 : 8), out = Math.max(0, Math.min(1, (need - len) / 24)) * (Math.abs(o[0]) * hw + Math.abs(o[1]) * hh + (me ? 22 : 6)), at = (a, b) => [Math.max(hw + 6, Math.min(VW - hw - 6, m[0] + o[0] * out + a)), Math.max(66 + hh, Math.min(cy - hh - 6, m[1] + o[1] * out + b))], free = p => !seen.some(r => Math.abs(p[0] - r[0]) < hw + r[2] + 4 && Math.abs(p[1] - r[1]) < hh + r[3] + 4);
        // 숫자끼리나 화살표와 겹치면 위·아래·옆으로 비켜요
        const mv = [[0, 0], [0, -22], [0, 22], [0, -40], [0, 40], [o[0] * 40, 0], [0, -62], [0, 62], [o[0] * 80, 0], [-96, 0], [96, 0], [-96, -40], [96, -40], [0, -96], [o[0] * -130, 0]], [x, y] = mv.map(r => at(...r)).find(free) || at(0, 0); seen.push([x, y, hw, hh]);
        put(chip, `translate(${Math.round(x - hw)}px,${Math.round(y - hh)}px)`);
      }
      draw(P.face, L(...B) + 'Z'); draw(P.halo, hal); draw(P.thin, ring(T).join('')); draw(P.edge, edg); draw(P.help, hlp); draw(P.rule, rul); draw(P.on, on);
    }
    function fit(f) { const o = fill(f, C.other(f)); if (o.w === f.w && o.d === f.d) return false; Object.assign(f, { w: o.w, d: o.d, x: Math.round(o.x), y: Math.round(o.y) }); C.live(f); C.done(f); return true; }
    return { place, fit, ruler, axis: k => { act = k || ''; }, cancel: () => end(null, true), busy: () => !!drag };
  }
  root.MirissokResize = { moved, span, room, fill, start };
  if (typeof module !== 'undefined') module.exports = root.MirissokResize;
})(typeof window !== 'undefined' ? window : globalThis);
