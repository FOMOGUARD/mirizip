// 미리집 방 실측: 3D를 만든 벽 데이터(house.json, mm)로 방마다 바닥을 직접 재요.
// - inner: 가구를 놓을 수 있는 벽 안쪽 바닥 넓이(㎡)와 안쪽 가로×세로(mm)
// - legal: 공고 면적과 같은 규칙(바깥벽은 안쪽 면, 방 사이 벽은 벽 가운데까지)으로 잰 넓이(㎡)
// 문틈(벽에 난 짧은 구멍)은 자동으로 막아서 방끼리 섞이지 않게 해요.
const MirijipMeasure = (() => {
  const C = 10; // 칸 크기(mm)
  function measure(house) {
    const fr = house.floor.rectMm, X0 = fr[0] - 200, Y0 = fr[1] - 200;
    const W = Math.ceil((fr[2] - fr[0] + 400) / C), H = Math.ceil((fr[3] - fr[1] + 400) / C);
    const bar = new Uint8Array(W * H);
    const put = r => {
      const x0 = Math.max(0, Math.round((r[0] - X0) / C)), x1 = Math.min(W, Math.round((r[2] - X0) / C));
      const y0 = Math.max(0, Math.round((r[1] - Y0) / C)), y1 = Math.min(H, Math.round((r[3] - Y0) / C));
      for (let y = y0; y < y1; y++) bar.fill(1, y * W + x0, y * W + x1);
    };
    (house.walls || []).forEach(put);
    (house.windows || []).forEach(w => put(w.rectMm));
    (house.doors || []).forEach(d => put(d.rectMm));
    (house.entryDoors || []).forEach(d => put(d.rectMm));
    (house.fixtures || []).filter(f => f.kind === 'shaft').forEach(f => put(f.rectMm));
    // 3D에는 없지만 면적을 나눠 재는 경계선(트인 드레스룸·현관처럼 벽 없이 구분된 곳)이에요
    (house.splits || []).forEach(put);
    // 벽 사이 12cm 이하의 실금 같은 틈은 메워요 (그림에서 벽 조각이 살짝 떨어진 곳)
    const G = 12, src = bar.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (src[i]) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        let a = 0, b = 0;
        for (let k = 1; k <= G && !a; k++) { const xx = x - dx * k, yy = y - dy * k; if (xx < 0 || yy < 0) break; if (src[yy * W + xx]) a = k; }
        for (let k = 1; k <= G && !b; k++) { const xx = x + dx * k, yy = y + dy * k; if (xx >= W || yy >= H) break; if (src[yy * W + xx]) b = k; }
        if (a && b && a + b - 1 <= G) { bar[i] = 2; break; }
      }
    }
    const isBar = i => bar[i] > 0;
    // 집 바깥
    const out = new Uint8Array(W * H), st = new Int32Array(W * H); let sp = 0;
    const seed = i => { if (!isBar(i) && !out[i]) { out[i] = 1; st[sp++] = i; } };
    for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
    while (sp) { const p = st[--sp], x = p % W; if (x > 0) seed(p - 1); if (x < W - 1) seed(p + 1); if (p >= W) seed(p - W); if (p < W * (H - 1)) seed(p + W); }
    // 문틈 막기: 벽 두 끝 사이가 1.1m 이하이고, 그 틈의 두께가 벽 두께(0.4m 이하)인 곳
    const cut = new Uint8Array(W * H), maxGap = 1100 / C, maxT = 400 / C;
    for (const horiz of [true, false]) {
      const g = new Uint8Array(W * H), L = horiz ? H : W, M = horiz ? W : H, id = (a, b) => horiz ? a * W + b : b * W + a;
      for (let a = 0; a < L; a++) for (let b = 0; b < M;) {
        if (isBar(id(a, b)) || out[id(a, b)]) { b++; continue; }
        const s = b; while (b < M && !isBar(id(a, b)) && !out[id(a, b)]) b++;
        if (s > 0 && b < M && b - s <= maxGap) for (let k = s; k < b; k++) g[id(a, k)] = 1;
      }
      // 틈 줄이 이어진 두께가 벽 두께 정도일 때만 문틈이에요 (좁고 긴 창고 같은 방은 그대로 둬요)
      for (let b = 0; b < M; b++) for (let a = 0; a < L;) {
        if (!g[id(a, b)]) { a++; continue; }
        const s = a; while (a < L && g[id(a, b)]) a++;
        if (a - s <= maxT) for (let k = s; k < a; k++) cut[id(k, b)] = 1;
      }
    }
    const lab = new Int32Array(W * H), res = [];
    const free = i => !isBar(i) && !cut[i] && !out[i];
    (house.rooms || []).forEach((r, ri) => {
      res[ri] = null;
      let sx = Math.round((r.posMm[0] - X0) / C), sy = Math.round((r.posMm[1] - Y0) / C), s0 = -1;
      for (let d = 0; d < 80 && s0 < 0; d++) for (let dy = -d; dy <= d && s0 < 0; dy++) for (let dx = -d; dx <= d; dx++) {
        const x = sx + dx, y = sy + dy, i = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && free(i)) { s0 = i; break; }
      }
      if (s0 < 0) return;
      if (lab[s0]) { res[ri] = { sharedWith: lab[s0] - 1 }; return; }
      let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, half = 0; sp = 0; lab[s0] = ri + 1; st[sp++] = s0;
      const cells = [];
      while (sp) {
        const p = st[--sp], x = p % W, y = (p - x) / W; n++; cells.push(p);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const [q, ok] of [[p - 1, x > 0], [p + 1, x < W - 1], [p - W, y > 0], [p + W, y < H - 1]]) if (ok && free(q) && !lab[q]) { lab[q] = ri + 1; st[sp++] = q; }
      }
      // 공고 규칙: 둘레에서 방 사이 벽(건너편이 집 안)은 벽 두께 절반만큼 넓이에 더해요
      for (const p of cells) {
        const x = p % W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let q = p + dx + dy * W; if (!isBar(q) && !cut[q]) continue;
          let k = 0, xx = x + dx;
          while (k < 60 && q >= 0 && q < W * H && xx >= 0 && xx < W && (isBar(q) || cut[q])) { q += dx + dy * W; xx += dx; k++; }
          if (k < 60 && q >= 0 && q < W * H && !out[q]) half += k / 2;
        }
      }
      const A = C * C / 1e6, bw = (x1 - x0 + 1) * C, bh = (y1 - y0 + 1) * C;
      res[ri] = { innerM2: n * A, legalM2: (n + half) * A, wMm: bw, dMm: bh, rect: n / ((x1 - x0 + 1) * (y1 - y0 + 1)) > .93, bbox: [X0 + x0 * C, Y0 + y0 * C, X0 + (x1 + 1) * C, Y0 + (y1 + 1) * C] };
    });
    // 여러 이름이 한 바닥을 같이 쓰면(거실+주방처럼 트인 공간) 대조하지 않아요
    res.forEach((m, i) => { if (m && m.sharedWith != null && res[m.sharedWith]) res[m.sharedWith].shared = true; });
    if (typeof window !== 'undefined' && window.MIRIJIP_DEBUG || typeof process !== 'undefined' && process.env.MDBG) measure.dbg = { W, H, bar, cut, out, lab };
    return res;
  }
  // ---------- 방 안쪽 가로·세로 (3D '전체 치수' 숫자) ----------
  // 만들기 화면 요약과 3D 치수 숫자가 서로 다르지 않게, 둘 다 이 계산을 써요.
  // 방 이름 자리에서 가로(x)·세로(y)로 가다가 벽·창·문에 닿는 곳까지의 길이(mm)예요.
  // 3D에 그리는 벽: 아주 얇은 조각(그림 테두리 찌꺼기)은 빼고, 벽 조각 사이 1~6.5cm 틈(그림을 사각형으로 나누다 생긴 것)은 메워요.
  // 3D 뷰어도 이 벽을 그대로 그리고 재니, 만들기 요약·3D 표·3D 치수가 같은 벽으로 재요.
  function cleanWalls(house) {
    const walls = (house.walls || []).filter(r => Math.min(r[2] - r[0], r[3] - r[1]) >= 20).map(r => r.slice());
    const solid = walls.concat((house.windows || []).map(w => w.rectMm), (house.doors || []).map(d => d.rectMm), (house.entryDoors || []).map(d => d.rectMm));
    const span = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    for (let pass = 0; pass < 2; pass++) for (const a of walls) for (const b of solid) {
      if (a === b) continue;
      const oy = span(a[1], a[3], b[1], b[3]), ox = span(a[0], a[2], b[0], b[2]);
      const minY = Math.min(a[3] - a[1], b[3] - b[1]) * .5, minX = Math.min(a[2] - a[0], b[2] - b[0]) * .5;
      if (oy > minY) { const g1 = b[0] - a[2], g2 = a[0] - b[2]; if (g1 > 0 && g1 <= 65) a[2] = b[0]; if (g2 > 0 && g2 <= 65) a[0] = b[2]; }
      if (ox > minX) { const g1 = b[1] - a[3], g2 = a[1] - b[3]; if (g1 > 0 && g1 <= 65) a[3] = b[1]; if (g2 > 0 && g2 <= 65) a[1] = b[3]; }
    }
    return walls;
  }
  function solids(house, walls) {
    return (walls || cleanWalls(house))
      .concat((house.windows || []).map(w => w.rectMm), (house.doors || []).map(d => d.rectMm), (house.entryDoors || []).map(d => d.rectMm));
  }
  function spanAt(sol, fr, ax, x, y) {
    const at = ax === 'x' ? y : x, v0 = ax === 'x' ? x : y;
    const solidAt = v => sol.some(q => ax === 'x' ? (v > q[0] && v < q[2] && at >= q[1] && at <= q[3]) : (v > q[1] && v < q[3] && at >= q[0] && at <= q[2]));
    if (solidAt(v0)) return null;
    const lo = ax === 'x' ? fr[0] : fr[1], hi = ax === 'x' ? fr[2] : fr[3];
    const edge = (u, dir) => { const qs = sol.filter(q => ax === 'x' ? (u > q[0] && u < q[2] && at >= q[1] && at <= q[3]) : (u > q[1] && u < q[3] && at >= q[0] && at <= q[2])); if (!qs.length) return u; const i = ax === 'x' ? 0 : 1; return dir > 0 ? Math.min(...qs.map(q => q[i])) : Math.max(...qs.map(q => q[i + 2])); };
    const m = dir => { for (let v = v0; v > lo && v < hi; v += dir * 5) if (solidAt(v)) { let u = v; while (solidAt(u - dir)) u -= dir; return edge(u, dir); } return null; };
    const a = m(-1), b = m(1);
    return a != null && b != null && b - a > 400 ? { from: a, to: b, len: Math.round(b - a), line: b, at } : null;
  }
  // 방 하나의 한 방향 치수: 이름 글자와 겹치지 않게 조금 비켜서 재되, 같은 길이를 재는 자리로만 비켜요
  function roomSpan(sol, fr, pos, ax) {
    const sp0 = spanAt(sol, fr, ax, pos[0], pos[1]); if (!sp0 || sp0.len > 15000) return null;
    for (const off of [650, -650, 450, -450]) {
      const q = ax === 'x' ? spanAt(sol, fr, 'x', pos[0], pos[1] + off) : spanAt(sol, fr, 'y', pos[0] - off, pos[1]);
      if (q && Math.abs(q.from - sp0.from) < 25 && Math.abs(q.to - sp0.to) < 25) return { ...q, sp0 };
    }
    return { ...sp0, sp0 };
  }
  // ---------- 방 숫자 한 곳에서 계산 ----------
  // 만들기 요약, 3D 표, 3D 이름표, 3D 전체 치수가 모두 이 결과를 써요 (같은 방이 화면마다 다른 숫자로 나오지 않게).
  // - 넓이: PDF 표 값(공고 면적)이 있으면 그 값, 없으면 3D 벽 안쪽 바닥을 직접 잰 값
  // - 가로×세로: 방 이름 자리에서 벽 안쪽 면부터 맞은편 벽 안쪽 면까지 (3D 치수 화살표와 같은 선)
  // - 벽 없이 이어진 방들(현관·주방·거실 등)은 '이어진 공간' 하나로 묶어요. 넓이를 나눌 벽이 없어서 방마다 따로 잴 수 없어요.
  function facts(house, ms) {
    ms = ms || measure(house);
    // 벽 없는 방 경계(house.splits: 트인 드레스룸·현관 등)도 치수의 끝으로 봐요. 넓이를 나눈 경계와 같은 곳에서 재요
    const rooms = house.rooms || [], fr = house.floor.rectMm, sol = solids(house).concat(house.splits || []);
    const lead = rooms.map((r, i) => ms[i] && ms[i].sharedWith != null ? ms[i].sharedWith : i);
    const span = (r, ax) => r.posMm ? roomSpan(sol, fr, r.posMm, ax) : null;
    const out = rooms.map((r, i) => {
      const m = ms[i], x = span(r, 'x'), y = span(r, 'y');
      // PDF 면적 표에서 온 값만 '표 값'이에요 (그림에서 짐작한 넓이는 쓰지 않고 3D 벽으로 잰 값을 써요)
      const table = r.areaM2 && r.src === 'pdf' ? Math.round((r.areaM2 + (r.extM2 || 0)) * 100) / 100 : null;
      return { i, name: r.areaName || r.name, x, y, table, measured: m && m.innerM2 != null ? Math.round(m.innerM2 * 100) / 100 : null, lead: lead[i], group: null };
    });
    // 묶음: 같은 바닥을 쓰는 방들이 모두 PDF 표 넓이가 없으면 한 공간으로 묶어요.
    // 표 넓이가 있는 방이 섞여 있으면(예: 표의 '거실·주방·식당·복도') 표 없는 방은 그 방에 '포함'으로 보여줘요
    const groups = [];
    const byLead = {}; out.forEach(f => { (byLead[f.lead] = byLead[f.lead] || []).push(f); });
    Object.values(byLead).forEach(mem => {
      if (mem.length < 2) return;
      mem.forEach(f => { f.open = true; });   // 벽 없이 이어진 곳까지 잰 치수예요
      const tb = mem.filter(f => f.table != null);
      if (tb.length) {
        // 표의 이름에 이 방 이름이 들어 있을 때만 '포함'이라고 해요 (예: 표 '거실·주방·식당·복도' ⊃ 주방/식당)
        mem.forEach(f => { if (f.table != null) return; const tok = n => n.split(/[\/·,\s]+/).filter(Boolean), ws = tok(f.name), t = tb.find(t => tok(t.name).some(w => ws.includes(w))); if (t) f.inside = t.i; else f.apart = true; });
        return;
      }
      const L = ms[mem[0].lead], g = { id: groups.length, members: mem.map(f => f.i), names: mem.map(f => f.name), areaM2: L && L.innerM2 != null ? Math.round(L.innerM2 * 100) / 100 : null };
      const best = ax => mem.map(f => f[ax]).filter(Boolean).sort((a, b) => b.len - a.len)[0] || null;
      g.x = best('x'); g.y = best('y');
      // 3D 이름표에 묶음 넓이를 붙일 방: 거실이 있으면 거실, 없으면 첫 방
      g.tagOn = (mem.find(f => /거실/.test(f.name)) || mem[0]).i;
      mem.forEach(f => { f.group = g.id; }); groups.push(g);
    });
    out.forEach(f => {
      f.areaM2 = f.table != null ? f.table : f.group == null ? f.measured : null;
      f.areaSrc = f.table != null ? 'table' : f.areaM2 != null ? 'measured' : null;
      // 넓이를 못 냈을 때 이유 (쉬운 말)
      f.why = f.areaM2 != null || f.group != null || f.inside != null ? null
        : !rooms[f.i].posMm ? '방 위치를 몰라서 잴 수 없어요.'
        : f.apart ? '옆 공간과 벽 없이 이어져 있어 따로 잴 수 없고, PDF 면적 표에도 없어요.'
        : !ms[f.i] ? '벽으로 둘러싸인 바닥을 찾지 못했어요. 벽이나 문을 놓쳤을 수 있어요.'
        : '잴 수 없었어요.';
      f.dimWhy = f.x && f.y ? null : '방 이름 자리에서 벽까지 닿지 않아 가로·세로를 잴 수 없어요.';
    });
    // 3D 전체 치수에 그릴 선: 같은 바닥(벽 없이 이어진 곳)에서 같은 구간(시작·끝이 같은 선)은 한 번만
    const lines = [], seen = new Set();
    out.forEach(f => ['x', 'y'].forEach(ax => {
      const sp = f[ax]; if (!sp) return;
      const k = ax + ':' + f.lead + ':' + Math.round(sp.from / 50) + ':' + Math.round(sp.to / 50);
      if (seen.has(k)) return; seen.add(k); lines.push({ ax, sp, room: f.i });
    }));
    return { rooms: out, groups, lines };
  }
  return { measure, cleanWalls, solids, spanAt, roomSpan, facts };
})();
if (typeof module !== 'undefined') module.exports = MirijipMeasure;
