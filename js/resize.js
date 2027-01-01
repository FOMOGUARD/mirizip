// 미리쏙 끌어서 늘리기: 놓은 가구나 욕조·세면대·붙박이장 같은 붙박이를 고르면 네 변(과 윗면)에 손잡이가 떠요.
// 끌면 그 변만 움직이고 맞은편은 그대로 있어요. 벽을 넘지 않고, 벽 가까이 가면 딱 붙어요. 숫자를 넣지 않아도 돼요.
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

  // C: view, camera, sel() 고른 것, can(f), tall(f) 높이도 바꿀 수 있는지, toPlan, world(x,y,z), ray(e, 높이) → [mm, mm], solid(x,y), other(f) → 다른 붙박이까지 넣은 solid, live(f), done(f), tip(f, 글)
  function start(C) {
    const box = document.createElement('div'); box.className = 'grips'; box.hidden = true; C.view.appendChild(box);
    const NAME = { r: '오른쪽', l: '왼쪽', b: '앞쪽', t: '뒤쪽', h: '높이' }, G = {}, V = new THREE.Vector3(); let drag = null, raf = 0, VW = 0, VH = 0;
    const put = (g, t) => { const m = t.match(/-?\d+/g); g._p = [+m[0], +m[1]]; if (g._t !== t) { g._t = t; g.style.transform = t; } };   // 매 장면마다 불려서, 바뀐 것만 고쳐요
    const base = f => f.lift || 0, lift = f => base(f) + Math.min(f.h / 100, .9), pt = (f, a, b, z) => { const [x, y] = C.toPlan(f, a, b); C.world(V, x, y, z).project(C.camera); return V.z < 1 ? [(V.x + 1) / 2 * VW, (1 - V.y) / 2 * VH] : null; };
    const edge = (f, k) => { const [, a, b] = SIDES.find(s => s[0] === k); return [a * f.w * 5, b * f.d * 5]; };
    const size = f => `가로 ${f.w} · 깊이 ${f.d}${C.tall(f) ? ` · 높이 ${f.h}` : ''}cm`;
    function apply(f, o) { Object.assign(f, o); f.x = Math.round(f.x); f.y = Math.round(f.y); if (!raf) raf = requestAnimationFrame(() => { raf = 0; C.live(f); C.tip(f, size(f)); }); }
    function flush(f) { if (raf) { cancelAnimationFrame(raf); raf = 0; } C.live(f); }
    function end(e, undo) {
      if (!drag || (e && e.pointerId !== drag.id)) return; const q = drag; drag = null; box.classList.remove('on'); C.tip(null);
      if (undo) { Object.assign(q.f, q.from); flush(q.f); } else if (q.moved) { flush(q.f); C.done(q.f); }
    }
    ['r', 'l', 'b', 't', 'h'].forEach(k => {
      const g = G[k] = document.createElement('button'); g.type = 'button'; g.className = 'grip3' + (k === 'h' ? ' up' : ''); g.dataset.k = k; g.setAttribute('aria-label', NAME[k] + ' 크기 조절. 끌거나 화살표 키를 누르세요'); g.innerHTML = '<i></i>'; box.appendChild(g);
      g.addEventListener('pointerdown', e => {
        const f = C.sel(); if (!f || drag || !e.isPrimary) return; e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId);
        const from = { w: f.w, d: f.d, h: f.h, x: f.x, y: f.y }; drag = { id: e.pointerId, f, k, from, y0: e.clientY, moved: false };
        if (k === 'h') { const p = pt(f, 0, 0, 0), q = pt(f, 0, 0, 1); drag.px = p && q ? Math.max(12, Math.hypot(p[0] - q[0], p[1] - q[1])) : 60; }
        else { const p = C.ray(e, lift(f)), [a, b] = edge(f, k), [x, y] = C.toPlan(f, a, b); drag.z = lift(f); drag.off = p ? [x - p[0], y - p[1]] : [0, 0]; drag.wall = room(f, k, C.solid); drag.near = room(f, k, C.other(f)); }
        box.classList.add('on'); C.tip(f, size(f));
      });
      g.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return; const { f, from } = drag;
        if (k === 'h') { drag.moved = true; return apply(f, { h: Math.round(Math.min(Math.max(from.h, C.maxH() - base(f) * 100), Math.max(least(from.h), from.h + (drag.y0 - e.clientY) / drag.px * 100))) }); }
        const p = C.ray(e, drag.z); if (!p) return; const [, a, b] = SIDES.find(s => s[0] === k), t = f.ang * Math.PI / 180, dx = p[0] + drag.off[0] - from.x, dy = p[1] + drag.off[1] - from.y;
        let d = (dx * Math.cos(t) + dy * Math.sin(t)) * a + (-dx * Math.sin(t) + dy * Math.cos(t)) * b; const half = (a ? from.w : from.d) * 5;
        // 벽은 넘지 않아요. 벽이나 옆 붙박이 가까이(8cm)에서는 딱 붙어요
        if (drag.wall > 50) d = Math.min(d, Math.max(drag.wall, half)); for (const q of [drag.near, drag.wall]) if (q > 50 && Math.abs(d - q) < SNAP) { d = q; break; }
        drag.moved = true; apply(f, moved({ ...f, ...from }, k, Math.max(d, least(a ? from.w : from.d) * 10 - half)));
      });
      g.addEventListener('pointerup', e => end(e)); g.addEventListener('pointercancel', e => end(e, true));
      g.addEventListener('keydown', e => {
        const f = C.sel(), n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!f || !n) return; e.preventDefault(); e.stopPropagation(); const s = n * (e.shiftKey ? 10 : 1);
        if (k === 'h') f.h = Math.min(Math.max(f.h, C.maxH() - base(f) * 100), Math.max(least(f.h), f.h + s)); else Object.assign(f, moved(f, k, (k === 'r' || k === 'l' ? f.w : f.d) * 5 + s * 10)); C.live(f); C.done(f);
      });
    });
    addEventListener('keydown', e => { if (e.key === 'Escape' && drag) end(null, true); });
    function place() {
      const f = C.sel(); if (!f || !C.can(f)) { if (drag) end(null, true); if (!box.hidden) box.hidden = true; return; } VW = C.view.clientWidth; VH = C.view.clientHeight;
      const z = lift(f), c = pt(f, 0, 0, z); if (!c) { box.hidden = true; return; } box.hidden = false;
      SIDES.forEach(([k]) => {
        const p = pt(f, ...edge(f, k), z), g = G[k]; g.hidden = !p || (drag && drag.k !== k); if (g.hidden) return;
        // 작은 가구는 손잡이를 바깥으로 밀어서, 가운데를 눌러 옮길 자리를 남겨요
        let dx = p[0] - c[0], dy = p[1] - c[1], n = Math.hypot(dx, dy) || 1; const m = Math.max(n + 9, 46); dx *= m / n; dy *= m / n;
        put(g, `translate(${Math.round(c[0] + dx)}px,${Math.round(c[1] + dy)}px) rotate(${Math.round(Math.atan2(dy, dx) * 180 / Math.PI)}deg)`);
      });
      // 높이 손잡이는 화면에서 가장 위쪽·오른쪽에 보이는 윗면 모서리에 둬요 (가운데에 두면 옮기려다 높이가 바뀌어요)
      // 네 변의 손잡이와 겹치지 않는 모서리를 고르고, 다 가까우면 바깥으로 더 밀어요
      const near = SIDES.map(([k]) => G[k]).filter(g => !g.hidden).map(g => g._p); let q = null;
      if (C.tall(f)) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const p = pt(f, a * f.w * 5, b * f.d * 5, base(f) + f.h / 100); if (!p) continue; let dx = p[0] - c[0], dy = p[1] - c[1]; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
        let m = Math.max(n + 12, 68), x, y, k = 0; do { x = c[0] + dx * m; y = c[1] + dy * m; m += 10; } while (k++ < 12 && near.some(o => Math.hypot(o[0] - x, o[1] - y) < 42));
        const cost = m - Math.max(n + 12, 68) + (y - c[1]) * .7 - (x - c[0]) * .3 + (G.h._k === a + ',' + b ? -14 : 0) + (x < 22 || y < 70 || x > VW - 22 || y > VH - 22 ? 200 : 0); if (!q || cost < q.cost) q = { x, y, cost, k: a + ',' + b };
      }
      G.h.hidden = !q || (drag && drag.k !== 'h'); if (q) { G.h._k = q.k; put(G.h, `translate(${Math.round(q.x)}px,${Math.round(q.y)}px) rotate(-90deg)`); }
    }
    function fit(f) { const o = fill(f, C.other(f)); if (o.w === f.w && o.d === f.d) return false; Object.assign(f, { w: o.w, d: o.d, x: Math.round(o.x), y: Math.round(o.y) }); C.live(f); C.done(f); return true; }
    // 손잡이들이 차지하는 네모(px): 도구 상자가 가리지 않게
    const bounds = () => { const P = box.hidden ? [] : Object.values(G).filter(g => !g.hidden && g._p).map(g => g._p); return P.length ? [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))] : null; };
    return { place, bounds, fit, cancel: () => end(null, true), busy: () => !!drag };
  }
  root.MirissokResize = { moved, room, fill, start };
  if (typeof module !== 'undefined') module.exports = root.MirissokResize;
})(typeof window !== 'undefined' ? window : globalThis);
