// 미리쏙 방 실측: 3D를 만든 벽 데이터(house.json, mm)로 방마다 바닥을 직접 재요.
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
    res.why = [];   // 못 잰 방의 까닭: 'out' = 방 이름 자리가 집 바깥과 이어져 있어요(환기 창살 쪽이 벽 없이 트인 실외기실 등)
    const free = i => !isBar(i) && !cut[i] && !out[i];
    (house.rooms || []).forEach((r, ri) => {
      res[ri] = null;
      let sx = Math.round((r.posMm[0] - X0) / C), sy = Math.round((r.posMm[1] - Y0) / C), s0 = -1;
      // 이름 자리가 집 바깥과 이어진 곳(벽 없이 트인 실외기실 등)이면 근처 다른 방 바닥을 대신 잡지 않아요.
      // (예전에는 0.8m 안의 빈 바닥을 찾다가 옆 거실을 잡아 '거실·실외기실 이어진 공간'으로 묶였어요)
      if (sx >= 0 && sy >= 0 && sx < W && sy < H && out[sy * W + sx]) { res.why[ri] = 'out'; return; }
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
      if (f.inside != null) f.measured = null;   // 표 한 줄에 '포함'된 방은 따로 잰 값이 없어요 (이어진 전체를 이 방 넓이로 보지 않게)
      f.areaM2 = f.table != null ? f.table : f.group == null ? f.measured : null;
      f.areaSrc = f.table != null ? 'table' : f.areaM2 != null ? 'measured' : null;
      // 넓이를 못 냈을 때 이유 (쉬운 말)
      f.why = f.areaM2 != null || f.group != null || f.inside != null ? null
        : !rooms[f.i].posMm ? '방 위치를 몰라서 잴 수 없어요.'
        : f.apart ? '옆 공간과 벽 없이 이어져 있어 따로 잴 수 없고, PDF 면적 표에도 없어요.'
        : !ms[f.i] && ms.why && ms.why[f.i] === 'out' ? '한쪽이 벽 없이 바깥으로 트여 있어서(환기 창살 등) 벽 안쪽 넓이를 잴 수 없어요.'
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
  // ---------- 방 하나가 틀어진 결과 찾기 (만들기 결과의 '불안한 부분' 목록) ----------
  // 집 전체 크기는 맞아도 방 하나만 크게 잘못 잡히는 경우(벽·문을 놓쳐 옆 공간이 섞이는 등)를 잡아요.
  // 기준값은 국내 아파트·LH 평면(전용 30~135㎡)에서 흔한 크기에 넉넉한 여유를 둔 값이에요.
  // 정상 샘플(창릉 55A·B·C, 성남금토 55A~F, 장항 44A PDF·이미지)에서는 하나도 걸리지 않는 것을 확인했어요.
  const ROOM_RULES = [
    // re: 방 이름, max: 방 하나로 이보다 크면 이상(㎡, 벽 안쪽), small: 거실보다 훨씬 작아야 하는 방
    { re: /현관창고|신발|팬트리|창고/, label: '창고', max: 4, min: .2, small: true },     // 보통 0.5~2.5㎡. 4㎡ 넘으면 옆 공간이 섞인 것
    { re: /현관/, label: '현관', max: 6, min: 1, small: true },                          // 보통 1.5~4㎡ (대형 평형도 5㎡ 안팎)
    { re: /욕실|화장실/, label: '욕실', max: 8, min: 1.2, small: true },                    // 보통 2~5㎡ (큰 안방 욕실도 6㎡ 안팎)
    { re: /실외기/, label: '실외기실', max: 4, min: .4, small: true },                    // 보통 1~2.5㎡
    { re: /다용도|세탁/, label: '다용도실', max: 8, min: 1, small: true },               // 보통 2~5㎡
    { re: /드레스|옷방/, label: '드레스룸', max: 12, min: .8 },                           // 보통 2~8㎡
    { re: /알파/, label: '알파룸', max: 15 },                                   // 보통 4~8㎡
    { re: /침실|안방|^방/, label: '침실', max: 40, min: 3.5, closed: true },             // 큰 안방도 25㎡ 안팎
    { re: /^주방(\/식당)?$/, label: '주방/식당', max: 25, noSide: true },                  // 보통 8~18㎡. 25㎡ 넘으면 거실·침실이 섞인 것(민락 38㎡ 실측, 경고 없이 지나갔어요)
    { re: /발코니/, label: '발코니', max: 30, min: .8 },
  ];
  const SMALL_VS_LIVING = .6;   // 작은 방(현관·욕실 등)이 거실의 60% 이상이면 이상 (정상 샘플은 25% 이하)
  const SMALL_SIDE = .5, SMALL_SIDE_MIN = 3000;   // 작은 방의 한 변이 집 전체 변의 절반 넘고 3m 넘으면 이상 (정상은 35% 이하)
  const ROOM_SIDE = .85;        // 다른 방(침실 등)의 한 변이 집 전체 변의 85% 넘으면 이상 (정상은 50% 이하, 거실·주방은 집을 가로지를 수 있어 제외)
  // 받침 있으면 a(이·은·과), 없으면 b(가·는·와). 숫자로 끝나면 읽는 소리로 (1 일, 2 이, …)
  const josa = (w, a, b) => {
    const ch = w[w.length - 1];
    if (/\d/.test(ch)) return w + ('013678'.includes(ch) ? a : b);
    const c = ch.charCodeAt(0); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b);
  };
  const NARROW = 6500;
  function roomIssues(house, F) {
    F = F || facts(house);
    const ws = house.walls || []; if (!ws.length) return [];
    const W = Math.max(...ws.map(w => w[2])) - Math.min(...ws.map(w => w[0])), H = Math.max(...ws.map(w => w[3])) - Math.min(...ws.map(w => w[1]));
    const rule = n => ROOM_RULES.find(r => r.re.test(n));
    const out = [];
    // 거실 넓이(거실이 묶음에 있으면 묶음 넓이)
    const lv = F.rooms.find(f => /거실/.test(f.name));
    const living = lv ? (lv.group != null ? F.groups[lv.group].areaM2 : lv.areaM2) : null;
    F.rooms.forEach(f => {
      const R = rule(f.name); if (!R || f.group != null) return;   // 묶인 방(넓이를 따로 못 잰 방)은 아래 묶음 검사로 봐요
      const a = f.areaM2;
      if (a != null && a > R.max) out.push(`${josa(f.name, '이', '가')} ${a.toFixed(1)}㎡로 너무 크게 잡혔어요(보통 ${josa(R.label, '은', '는')} ${R.max}㎡ 아래). 옆 공간이 섞였을 수 있어요. 원본과 겹쳐서 확인해 주세요.`);
      // 너무 작게 잡힌 경우도 마찬가지예요(청주모충 51타입 욕실이 2.2×1.6m인데 0.5㎡로 나와 경고 없이 지나갔어요:
      // 설비·벽 조각이 바닥을 갈라 이름 자리 쪽 조각만 잰 것으로 보여요)
      else if (a != null && R.min && a < R.min) out.push(`${josa(f.name, '이', '가')} ${a.toFixed(1)}㎡로 너무 작게 잡혔어요(보통 ${josa(R.label, '은', '는')} ${R.min}㎡ 위). 벽이나 설비를 잘못 읽었을 수 있어요. 원본과 겹쳐서 확인해 주세요.`);
      else if (R.small && a != null && living && a >= living * SMALL_VS_LIVING) out.push(`${josa(f.name, '이', '가')} 거실만큼 크게 잡혔어요(${a.toFixed(1)}㎡, 거실 ${living.toFixed(1)}㎡). 원본과 겹쳐서 확인해 주세요.`);
      // 벽 없이 이어진 방의 가로·세로는 옆 공간까지 잰 길이라 길 수 있어요: 한 변 검사는 벽으로 닫힌 방만 해요
      if (!f.open && !R.noSide) for (const [ax, full, word] of [['x', W, '가로'], ['y', H, '세로']]) {
        const sp = f[ax]; if (!sp) continue;
        if (full < NARROW && /거실|발코니/.test(f.name)) continue;   // 폭이 좁은 원룸·소형 평면은 거실과 발코니가 집 폭을 다 쓰는 게 정상이에요
        const lim = R.small ? Math.max(full * SMALL_SIDE, SMALL_SIDE_MIN) : full * ROOM_SIDE;
        if (sp.len > lim) { out.push(`${f.name}의 ${word}가 ${(sp.len / 1000).toFixed(2)}m로 집 전체 ${word}(${(full / 1000).toFixed(1)}m)의 대부분을 차지해요. 벽을 놓쳤을 수 있어요.`); break; }
      }
    });
    // 같은 바닥(같은 영역)을 여러 방이 나눠 가진 경우: 침실·욕실처럼 문으로 닫히는 방이 섞였거나, 같은 종류 방이 둘이면 이상
    const floors = {}; F.rooms.forEach(f => { (floors[f.lead] = floors[f.lead] || []).push(f); });
    Object.values(floors).forEach(mem => {
      if (mem.length < 2) return;
      const names = mem.map(f => f.name), closed = mem.filter(f => /침실|안방|^방|욕실|화장실/.test(f.name) && !/거실/.test(f.name));   // 거실/침실처럼 한 방에서 지내는 집은 주방과 트여 있는 게 정상이에요
      const kinds = mem.map(f => (rule(f.name) || { label: f.name }).label), dupKind = kinds.find((k, i) => kinds.indexOf(k) !== i && /침실|욕실/.test(k));
      // 침실에 벽 없이 딸린 드레스룸·파우더룸은 원래 트여 있는 곳이라 알리지 않아요
      if (closed.length === 1 && /침실|안방/.test(closed[0].name) && mem.every(f => f === closed[0] || /드레스|파우더/.test(f.name))) return;
      if (closed.length || dupKind) out.push(`${josa(names.join('·'), '이', '가')} 같은 바닥 하나로 잡혔어요. ${closed.length > 1 ? closed.map(f => f.name).join('·') + ' 사이의 벽이나 문을 놓쳤을 수 있어요.' : closed.length ? josa(closed[0].name, '과', '와') + ' 옆 공간 사이의 벽이나 문을 놓쳤을 수 있어요.' : '같은 영역이 두 방에 겹쳐 들어갔을 수 있어요.'} 원본과 겹쳐서 확인해 주세요.`);
      else if (!mem.some(f => /거실|주방|식당|복도/.test(f.name))) {
        // 거실·주방이 없는 묶음(예: 현관+현관창고)이 각 방 기준을 다 더한 것보다 크면 이상
        const g = mem[0].group != null ? F.groups[mem[0].group] : null, a = g ? g.areaM2 : null;
        const cap = mem.reduce((t, f) => t + ((rule(f.name) || { max: Infinity }).max), 0);
        if (a != null && a > cap) out.push(`${josa(names.join('·'), '이', '가')} 합쳐서 ${a.toFixed(1)}㎡로 너무 크게 잡혔어요. 옆 공간이 섞였을 수 있어요. 원본과 겹쳐서 확인해 주세요.`);
      }
    });
    return out;
  }
  // 치수선이 없는 분양 팸플릿(실별면적표만 있는 양식)용 축척 역산.
  // 그려진 평면 외곽 넓이 ≈ 주거전용 + 서비스면적(발코니·실외기실 등)이라 보고,
  // 외곽 안쪽 픽셀 수로 mm/px를 구해요. 값이 그럴듯할 때만 돌려줘요(아니면 0).
  const WALL_K = 1.19;
  function areaScaleMmPerPx(exclusiveM2, serviceM2, insidePx, bboxW, bboxH) {
    if (!(exclusiveM2 >= 15 && exclusiveM2 <= 200)) return 0;
    if (!(serviceM2 > 0 && serviceM2 < exclusiveM2)) return 0;
    if (!(insidePx > 0 && bboxW > 0 && bboxH > 0)) return 0;
    const fill = insidePx / (bboxW * bboxH);
    if (fill < .4 || fill > 1) return 0;
    // 전용·발코니 면적은 벽 안쪽으로 재고, 여기서 세는 픽셀은 바깥벽까지예요.
    // 치수로 크기를 아는 집 8곳(수원당수·부천대장·성남금토)에서 벽까지 넣은 넓이가 1.15~1.27배(평균 1.19)였어요
    const mm = Math.sqrt((exclusiveM2 + serviceM2) * WALL_K * 1e6 / insidePx);
    const wM = bboxW * mm / 1000, hM = bboxH * mm / 1000;
    if (wM < 3 || wM > 20 || hM < 3 || hM > 20) return 0;
    return mm;
  }
  // 면적 표의 '합계' 값들에서 서비스면적 합계를 골라요: 실별 합계는 주거전용과 같으니,
  // 전용과 다르고 전용보다 작은 첫 합계가 서비스면적이에요(표가 여러 개면 첫 표 기준).
  function serviceFromSums(exclusiveM2, sums) {
    if (!(exclusiveM2 > 0) || !Array.isArray(sums)) return 0;
    const v = sums.find(x => x > 0 && x < exclusiveM2 && Math.abs(x - exclusiveM2) > .1);
    return v || 0;
  }
  // 표 한 줄에 묶인 공간(예: '거실/주방/식당/복도 22.48')을 3D의 이어진 공간에 이어 붙여요.
  // 이어진 방 이름이 모두 그 줄에 들어 있을 때만 해요(현관·침실 등이 섞여 이어지면 넓이를 나눌 수 없으니 넓이는 건드리지 않고 점선 값만 써요).
  // 확장으로 늘어난 넓이 = 3D 벽으로 잰 넓이(공고 규칙) − 표의 확장 전 면적. 점선이 하나도 안 잡힌 집은 더하지 않아요.
  function joinTableRow(house, table, ms) {
    const rooms = house.rooms || [], tok = n => String(n).split(/[\/·,\s]+/).filter(Boolean);
    const lead = i => ms[i] && ms[i].sharedWith != null ? ms[i].sharedWith : i;
    for (const [k, v] of Object.entries(table || {})) {
      const T = tok(k); if (T.length < 2 || !T.includes('거실') || rooms.some(r => r.areaM2 === v && r.src === 'pdf')) continue;
      const mem = rooms.map((r, i) => i).filter(i => ms[i] && rooms[i].src !== 'pdf' && tok(rooms[i].name).every(w => T.includes(w)));
      const L = mem.find(i => tok(rooms[i].name).includes('거실')); if (L == null) continue;
      if (mem.some(i => lead(i) !== lead(L))) continue;   // 주방이 벽으로 나뉜 집은 한 줄로 합칠 수 없어요
      const drawn = mem.reduce((a, i) => a + (rooms[i].extM2 || 0), 0), pure = rooms.every((r, i) => !ms[i] || lead(i) !== lead(L) || mem.includes(i));
      const e = pure ? (ms[lead(L)].legalM2 || 0) - v : 0;
      if (pure && e < -v * .1) continue;   // 표보다 뚜렷이 작으면 다른 공간이에요
      const ext = !drawn ? 0 : e > .2 && e < v * .7 ? e : drawn, r = rooms[L];
      mem.forEach(i => { rooms[i].areaM2 = null; rooms[i].extM2 = null; });
      r.areaM2 = v; r.src = 'pdf'; r.areaName = T.join('·'); r.extM2 = ext > .3 ? Math.round(ext * 100) / 100 : null;
      return r;
    }
    return null;
  }
  return { measure, joinTableRow, cleanWalls, solids, spanAt, roomSpan, facts, roomIssues, ROOM_RULES, areaScaleMmPerPx, serviceFromSums };
})();
if (typeof module !== 'undefined') module.exports = MirijipMeasure;
