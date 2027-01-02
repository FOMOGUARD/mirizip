// 좁은 통로 걷기: 실제 사람처럼 걸려도 옆으로 비켜 가고, 좁으면 몸을 옆으로 돌려 지나가요. 지나는 곳의 폭도 재요.
// 길이는 mm(평면도 좌표). dist(x, y)는 그 자리에서 가장 가까운 벽·가구까지의 거리예요(속이면 0).
// 폭 기준: 60cm 이상은 편하게, 46~60cm는 살짝 좁게, 30~46cm는 옆으로 돌아서, 30cm 미만은 못 지나가요 (키 161cm 캐릭터의 몸통 두께 약 26cm + 여유)
(function (root) {
  const FRONT = 230, SIDE = 150, EASY = 600, TURN = FRONT * 2, MIN = SIDE * 2;
  const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const level = w => w >= EASY ? 'ok' : w >= TURN ? 'snug' : w >= MIN ? 'side' : 'no';
  // 몸을 (dx, dy)만큼 옮기되 R보다 가까워지면 벽·가구를 따라 미끄러져요. 못 가면 제자리
  function slide(x, y, dx, dy, R, dist) {
    for (const k of [1, .5, .25]) {
      let a = x + dx * k, b = y + dy * k, d = dist(a, b);
      for (let i = 0; i < 5 && d < R - .5 && d > 0; i++) {
        const gx = dist(a + 8, b) - dist(a - 8, b), gy = dist(a, b + 8) - dist(a, b - 8), g = Math.hypot(gx, gy); if (g < .5) break;
        a += gx / g * (R - d + .2); b += gy / g * (R - d + .2); d = dist(a, b);
      }
      if (d >= R - .5 && Math.hypot(a - x, b - y) <= Math.hypot(dx, dy) * 1.25 + 1) return [a, b];
    }
    return [x, y];
  }
  // (x, y)에서 방향 u의 양옆 폭: 비스듬한 쪽도 재서 가장 짧은 것 { w, a, b }
  function gap(x, y, u, dist, max = 1000) {
    let best = null;
    for (const t of [0, -.17, .17, -.35, .35, -.52, .52]) {
      const v = rot([-u[1], u[0]], t), end = s => { let r = 0; for (let i = 0; i < 60 && r < max; i++) { const d = dist(x + v[0] * r * s, y + v[1] * r * s); if (d < 2) break; r += Math.max(d, 1.5); } return Math.min(r, max); };
      const p = end(1), q = end(-1); if (p < max && q < max && (!best || p + q < best.w - 2)) best = { w: p + q, a: [x + v[0] * p, y + v[1] * p], b: [x - v[0] * q, y - v[1] * q] };
    }
    // 비스듬히 어긋난 모서리 사이: 그 선 위에 몸이 들어갈 수 있는 가장 큰 원이 실제 폭이에요
    if (best && best.w < 900) { let m = 0, k = .5; const f = t => dist(best.a[0] + (best.b[0] - best.a[0]) * t, best.a[1] + (best.b[1] - best.a[1]) * t); for (let i = 1; i < 12; i++) { const v = f(i / 12); if (v > m) { m = v; k = i / 12; } } for (let h = 1 / 24; h > .003; h /= 2) for (const t of [k - h, k + h]) { const v = f(t); if (v > m) { m = v; k = t; } } best.w = Math.min(best.w, m * 2 + 1); }
    return best;
  }
  // 앞뒤가 모두 트인 '통로'인지 (방 모서리로 걸어 들어갈 때를 통로로 보지 않게)
  function through(x, y, u, dist) {
    return [1, -1].every(s => [0, .35, -.35, .7, -.7].some(t => { const v = rot(u, t); for (let r = 50; r <= 350; r += 50) if (dist(x + v[0] * r * s, y + v[1] * r * s) < SIDE - 12) return false; return true; }));
  }
  // 막혔을 때 둘레 1m 안에서 앞으로 빠져나갈 길을 찾아요. 넓은 길부터 보고 { path, w, a, b }를 돌려줘요. 틈이 없으면 null
  function find(x, y, u, dist) {
    const C = 50, N = 21, W = 2 * N + 1, D = new Float32Array(W * W).fill(-1), S = [-u[1], u[0]], at = (i, j) => [x + (u[0] * i + S[0] * j) * C, y + (u[1] * i + S[1] * j) * C];
    const d = (i, j) => { const k = (i + N) * W + j + N; if (D[k] < 0) D[k] = dist(...at(i, j)); return D[k]; };
    for (const T of [300, FRONT, 190, SIDE - 18, 100, 70, 40]) {
      const from = new Int32Array(W * W).fill(-1), q = [[0, 0]]; from[N * W + N] = -2; let hit = null;
      for (let h = 0; h < q.length && !hit; h++) { const [i, j] = q[h];
        for (const [a, b] of [[1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 0], [-1, 1], [-1, -1]]) { const m = i + a, n = j + b; if (m < -4 || m > N || Math.abs(n) > 12) continue;
          const k = (m + N) * W + n + N, near = Math.hypot(m, n) * C < 220; if (from[k] !== -1 || d(m, n) < (near ? Math.min(T, 120) : T)) continue;
          from[k] = (i + N) * W + j + N; q.push([m, n]);
          if (m * C >= 550 && Math.abs(n) * C <= 500 && (d(m, n) >= SIDE - 18 || m * C >= 850)) { hit = k; break; } } }
      if (hit == null) continue;
      const cells = []; for (let k = hit; k >= 0; k = from[k]) cells.unshift([Math.floor(k / W) - N, k % W - N]);
      const path = cells.map(c => at(...c)); let m = 0; cells.forEach((c, i) => { if (d(...c) < d(...cells[m])) m = i; });
      // 가장 좁은 곳 앞뒤에서 길 방향으로 실제 폭을 재요
      let best = null; for (let i = 0; i < path.length; i++) { if (Math.abs(i - m) > 2 && (i < 2 || d(...cells[i]) > d(...cells[m]) + 40)) continue; const p = path[Math.max(0, i - 2)], n = path[Math.min(path.length - 1, i + 2)], l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, g = gap(path[i][0], path[i][1], [(n[0] - p[0]) / l, (n[1] - p[1]) / l], dist); if (g && (!best || g.w < best.w)) best = g; }
      return { path, T, ...(best || { w: 2000 }) };
    }
    return null;
  }
  // 한 걸음. s: 이어지는 상태, (mx, my): 가고 싶은 만큼, now: 초. 돌려주는 값: { x, y }, s.show에 지금 알려 줄 통로
  function step(s, x, y, mx, my, dt, now, dist) {
    const L = Math.hypot(mx, my), x0 = x, y0 = y; s.block = false;
    if (L < .01) { s.path = null; s.stuck = 0; s.moving = false; return { x, y }; }
    const u = [mx / L, my / L], n = Math.max(1, Math.ceil(L / 50)); s.moving = true;
    if (s.path && s.u[0] * u[0] + s.u[1] * u[1] < .8) s.path = null;   // 다른 쪽으로 밀면 새로 봐요
    for (let i = 0; i < n; i++) {
      const d = dist(x, y), R = d >= FRONT - 1 && !s.path ? FRONT : Math.max(SIDE, Math.min(FRONT, s.path && s.path.w < TURN ? SIDE : d + L / n * .3));
      const go = (v, k = 1) => { let p = slide(x, y, v[0] * L / n * k, v[1] * L / n * k, R, dist); if (p[0] === x && p[1] === y && R > SIDE && d < FRONT - 1) p = slide(x, y, v[0] * L / n * k, v[1] * L / n * k, SIDE, dist); return p; };
      if (s.path) {   // 찾은 길을 따라가요
        const P = s.path.path; while (s.path.i < P.length - 1 && Math.hypot(P[s.path.i][0] - x, P[s.path.i][1] - y) < 110) s.path.i++;
        const q = P[s.path.i], r = Math.hypot(q[0] - x, q[1] - y); if (s.path.i >= P.length - 1 && r < 120) { s.path = null; continue; }
        const p = go([(q[0] - x) / r, (q[1] - y) / r]), m = Math.hypot(p[0] - x, p[1] - y); s.path.lag = m < L / n * .15 ? s.path.lag + dt / n : 0; [x, y] = p; if (s.path.lag > .25 || now - s.path.t > 4) s.path = null; continue;
      }
      const p = go(u), ahead = ((p[0] - x) * u[0] + (p[1] - y) * u[1]) / (L / n);
      if (ahead >= .35) { [x, y] = p; s.stuck = 0; continue; }
      s.stuck = (s.stuck || 0) + dt / n;
      if (s.look == null || now - s.look > .15 || now < s.look) { s.look = now; const f = s.stuck > .08 ? find(x, y, u, dist) : null; s.no = null;
        if (f && f.w >= MIN) { s.path = Object.assign(f, { i: 1, t: now, lag: 0 }); s.u = u; continue; }
        if (f) s.no = f; }
      if (s.no && s.stuck > .2) s.block = true; else [x, y] = p;
    }
    return { x, y };
  }
  // 걸은 뒤: 지금 지나는 통로를 재서 s.show = { w, a, b, lv }로 알려줘요. 지나온 통로는 가장 좁았던 곳을 잠깐 더 보여줘요
  function watch(s, x, y, x0, y0, now, dist, furn) {
    const L = Math.hypot(x - x0, y - y0), put = (g, hold) => { const lv = level(g.w); if (!s.show || lv === 'no' || s.show.lv === 'no' || now > s.end || g.w < s.show.w || Math.hypot(g.a[0] - s.show.a[0], g.a[1] - s.show.a[1]) > 900) s.show = { w: g.w, a: g.a, b: g.b, lv }; s.end = now + hold; };
    let here = null;
    if (L > .5) { const u = [(x - x0) / L, (y - y0) / L]; s.dir = s.dir ? [s.dir[0] + (u[0] - s.dir[0]) * .25, s.dir[1] + (u[1] - s.dir[1]) * .25] : u; }
    if (s.dir) { const l = Math.hypot(...s.dir) || 1, u = [s.dir[0] / l, s.dir[1] / l];
      for (const r of [0, 120]) { const X = x + u[0] * r, Y = y + u[1] * r; if (dist(X, Y) > 400) continue; const g = gap(X, Y, u, dist); if (g && g.w < 800 && g.w >= MIN - 6 && (!here || g.w < here.w) && through(X, Y, u, dist) && (g.w < EASY || furn(...g.a) || furn(...g.b))) here = g; } }
    if (here) here.w = Math.max(here.w, MIN);   // 실제로 지나가고 있으니 재는 오차로 '못 지나감'이 되지 않게
    s.here = here ? here.w : null;
    if (s.block && s.no && s.no.a) put(s.no, 1.6); else if (here && (L > .5 || s.show)) put(here, 1.4);
    if (s.show && now > s.end) s.show = null;
    return s.show;
  }
  root.MirissokWalk = { FRONT, SIDE, EASY, TURN, MIN, level, slide, gap, through, find, step, watch };
})(typeof window !== 'undefined' ? window : globalThis);
