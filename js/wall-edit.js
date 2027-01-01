// 미리쏙 벽·창문 바로 고치기: 3D에서 벽이나 창문, 문을 꾹 누르면
// 그 자리를 트거나(허물기), 통창·창문·문으로 바꾸거나, 다시 벽으로 막아요. '!'가 없는 곳도 언제든 고칠 수 있어요.
// 도면이 벽처럼 그려 놓았거나 아예 구분하지 않은 곳(발코니 외벽의 통창 등)은 집을 아는 이용자가 직접 맞춰야 해요.
(function (root) {
  const OPENS = ['windows', 'doors', 'entryDoors'], MAX_T = 450, JOIN = 65;
  const merge = (list, gap) => { const s = list.filter(q => q[1] > q[0]).sort((a, b) => a[0] - b[0]), o = []; s.forEach(q => { const p = o[o.length - 1]; if (p && q[0] - p[1] <= gap) p[1] = Math.max(p[1], q[1]); else o.push(q.slice()); }); return o; };
  const items = h => (h.walls || []).filter(r => Math.min(r[2] - r[0], r[3] - r[1]) >= 20).map(r => ({ k: 'wall', r })).concat(...OPENS.map(k => (h[k] || []).map(o => ({ k, r: o.rectMm, o }))));
  // 가로줄(hz)이면 i는 x, j는 y
  const across = (S, hz, a, c, gap = 3) => { const i = hz ? 0 : 1, j = 1 - i; return merge(S.filter(q => q.r[i] <= a && q.r[i + 2] >= a).map(q => [q.r[j], q.r[j + 2]]), gap).find(q => q[0] <= c && q[1] >= c) || null; };
  const along = (S, hz, c, gap) => { const i = hz ? 0 : 1, j = 1 - i; return merge(S.filter(q => q.r[j] <= c && q.r[j + 2] >= c).map(q => [q.r[i], q.r[i + 2]]), gap); };

  // 누른 자리(mm)의 벽 줄을 읽어요: 방향, 두께, 만나는 벽 사이의 한 칸, 그 칸의 창문·문, 처음 고를 범위
  function lineAt(h, X, Y, hint) {
    const S = items(h); let best = null, bd = 160;
    S.forEach(q => { const d = Math.hypot(Math.max(q.r[0] - X, X - q.r[2], 0), Math.max(q.r[1] - Y, Y - q.r[3], 0)); if (d < bd) { bd = d; best = q; } });
    if (!best) return null;
    X = Math.min(best.r[2] - 1, Math.max(best.r[0] + 1, X)); Y = Math.min(best.r[3] - 1, Math.max(best.r[1] + 1, Y));
    // 도면을 읽을 때 벽보다 두껍게 잡힌 창문·문과 두꺼운 외벽도 고칠 수 있게, 누른 것의 두께까지는 한 줄로 봐요
    const bw = best.r[2] - best.r[0], bd2 = best.r[3] - best.r[1], thin = Math.min(bw, bd2), M = thin > MAX_T && thin <= 900 && (best.k !== 'wall' ? Math.max(bw, bd2) > thin * 1.2 : thin <= 600 && Math.max(bw, bd2) >= thin * 2) ? thin + 1 : MAX_T;
    const wide = along(S, true, Y, JOIN).find(q => q[0] <= X && q[1] >= X), tall = along(S, false, X, JOIN).find(q => q[0] <= Y && q[1] >= Y);
    const W = wide ? wide[1] - wide[0] : 0, D = tall ? tall[1] - tall[0] : 0;
    let hz = hint == null ? W >= D : hint; if (hint != null && (hz ? D : W) > M && (hz ? W : D) <= M) hz = !hz;   // 벽 끝 단면을 눌렀으면 긴 쪽이 벽 방향이에요
    const pos = hz ? X : Y, c0 = hz ? Y : X;
    let t = null; for (const d of [0, 60, -60, 150, -150, 260, -260, 400, -400]) { const q = across(S, hz, pos + d, c0); if (q && q[1] - q[0] <= M && (!t || q[1] - q[0] < t[1] - t[0] - 5)) t = q; if (t && !d) break; }
    if (!t) return null;
    // 벽 줄의 가운데: 한쪽에 짧은 돌기가 붙은 벽은 돌기를 피해 가장 길게 이어지는 줄을 써요
    const runAt = v => along(S, hz, v, JOIN).find(q => q[0] <= pos + 1 && q[1] >= pos - 1), size = q => q ? q[1] - q[0] : 0;
    let c = (t[0] + t[1]) / 2, run = runAt(c); [.25, .75, .1, .9].forEach(k => { const v = t[0] + (t[1] - t[0]) * k, r = runAt(v); if (size(r) > size(run) * 1.25) { run = r; c = v; } }); if (!run) return null;
    // 다른 벽이 와서 만나는 자리(그 줄에서 벽이 두께 방향으로 길게 이어지는 곳): 그 사이가 한 칸이에요
    const i = hz ? 0 : 1, j = 1 - i, cuts = [...new Set([].concat(...S.map(q => [q.r[i], q.r[i + 2]])).filter(v => v > run[0] && v < run[1]).concat(run))].sort((p, q) => p - q), meet = [];
    for (let k = 0; k + 1 < cuts.length; k++) { const q = across(S, hz, (cuts[k] + cuts[k + 1]) / 2, c, JOIN); if (q && q[1] - q[0] > M) { const p = meet[meet.length - 1]; if (p && cuts[k] - p[1] < 5) p[1] = cuts[k + 1]; else meet.push([cuts[k], cuts[k + 1]]); } }
    const cells = []; let at = run[0]; meet.concat([[run[1], run[1]]]).forEach(q => { if (q[0] - at >= 200) cells.push([at, q[0]]); at = Math.max(at, q[1]); });
    if (!cells.length) return null;
    const dist = q => Math.max(q[0] - pos, pos - q[1], 0), cell = cells.slice().sort((a, b) => dist(a) - dist(b))[0];
    if (dist(cell) > MAX_T) return null;
    const L = { hz, max: M, t0: Math.round(t[0]), t1: Math.round(t[1]), c, cell: cell.map(Math.round), pos: Math.min(cell[1], Math.max(cell[0], pos)) };
    L.opens = S.filter(q => q.k !== 'wall' && q.r[j] <= c && q.r[j + 2] >= c && q.r[i] < cell[1] - 1 && q.r[i + 2] > cell[0] + 1).map(q => ({ k: q.k, o: q.o, from: Math.max(L.cell[0], q.r[i]), to: Math.min(L.cell[1], q.r[i + 2]) })).sort((a, b) => a.from - b.from);
    const hit = L.opens.find(q => L.pos >= q.from && L.pos <= q.to); L.on = hit ? hit.k : 'wall'; L.hit = hit || null;
    if (hit) L.sel = [hit.from, hit.to];
    else L.sel = [Math.max(L.cell[0], ...L.opens.filter(q => q.to <= L.pos).map(q => q.to)), Math.min(L.cell[1], ...L.opens.filter(q => q.from >= L.pos).map(q => q.from))];
    return L;
  }

  // 종류마다 처음에 고를 만한 범위: 문은 90cm, 창문은 1.8m까지, 트기와 통창은 고른 칸 전체
  const MIN = { open: 200, big: 600, window: 400, door: 600, slide: 700, wall: 50 };
  function suggest(L, kind) {
    const [a, b] = L.sel, len = b - a, want = kind === 'door' ? 900 : kind === 'window' && !L.hit ? 1800 : len; if (len <= want) return [a, b];
    const m = kind === 'door' ? L.pos : (a + b) / 2, s = Math.round(Math.min(b - want, Math.max(a, m - want / 2))); return [s, s + want];
  }

  // 집 데이터를 고쳐요. kind: open 트기, big 통창, window 창문, door 문, wall 벽으로 막기. 못 하면 이유(문장), 됐으면 빈 글자
  function put(h, L, from, to, kind, opt = {}) {
    from = Math.max(L.cell[0], Math.round(from)); to = Math.min(L.cell[1], Math.round(to));
    if (from - L.cell[0] < 60) from = L.cell[0]; if (L.cell[1] - to < 60) to = L.cell[1];   // 벽 끝에 손가락만 한 자투리가 남지 않게
    if (to - from < MIN[kind]) return `조금 더 넓게 골라 주세요(${MIN[kind] / 10}cm 이상).`;
    const { hz, c } = L, i = hz ? 0 : 1, j = 1 - i, S = items(h), mk = (a, b, u = L.t0, v = L.t1) => (hz ? [a, u, b, v] : [u, a, v, b]).map(Math.round);
    // 고른 범위 안에서 벽 두께가 조금 달라지는 곳까지 함께 지워요
    let t0 = L.t0, t1 = L.t1; for (let a = from + 20; a < to; a += 60) { const q = across(S, hz, a, c); if (q && q[1] - q[0] <= (L.max || MAX_T)) { t0 = Math.min(t0, q[0]); t1 = Math.max(t1, q[1]); } }
    const band = mk(from, to, t0, t1), hits = r => r[0] < band[2] && r[2] > band[0] && r[1] < band[3] && r[3] > band[1];
    const cut = r => hits(r) ? [[r[0], r[1], Math.max(r[0], band[0]), r[3]], [Math.min(r[2], band[2]), r[1], r[2], r[3]], [Math.max(r[0], band[0]), r[1], Math.min(r[2], band[2]), band[1]], [Math.max(r[0], band[0]), band[3], Math.min(r[2], band[2]), r[3]]].filter(q => q[2] - q[0] >= 20 && q[3] - q[1] >= 20) : [r];
    h.walls = [].concat(...(h.walls || []).map(cut));
    OPENS.forEach(k => {
      h[k] = [].concat(...(h[k] || []).map(o => {
        const r = o.rectMm; if (!hits(r) || r[j] > c || r[j + 2] < c) return [o];
        // 일부만 바꾸면: 남은 창은 그대로 창으로, 너무 좁은 자투리와 문은 벽으로
        return [[r[i], from], [to, r[i + 2]]].filter(q => q[1] - q[0] >= 20).map(q => { const e = r.slice(); e[i] = q[0]; e[i + 2] = q[1]; if (k === 'windows' && q[1] - q[0] >= 300) return { ...o, rectMm: e }; h.walls.push(e); return null; }).filter(Boolean);
      }));
    });
    const r = mk(from, to);
    if (kind === 'wall') h.walls.push(r);
    else if (kind === 'door') h.doors.push({ rectMm: r, leaf: true });
    else if (kind === 'slide') h.doors.push({ rectMm: slim(r, hz, c), slide: 1 });
    else if (kind !== 'open') h.windows.push({ rectMm: r, sillM: kind === 'big' ? 0 : opt.sillM == null ? .9 : opt.sillM, ...(opt.bare ? { bare: true } : {}) });
    return '';
  }
  // 중문은 벽이 두꺼워도 문틀 두께(최대 20cm)로만 서요
  const slim = (r, hz, c) => { const j = hz ? 1 : 0, o = r.slice(); if (o[j + 2] - o[j] > 200) { const m = Math.min(r[j + 2] - 60, Math.max(r[j] + 60, c)); o[j] = Math.round(m - 60); o[j + 2] = Math.round(m + 60); } return o; };
  // 현관과 집 안 사이의 벽을 텄을 때: 타일과 마루가 섞이지 않게 바닥 경계만 남겨요
  function border(h, L, from, to) { const c = Math.round(L.c); (h.splits = h.splits || []).push(L.hz ? [Math.round(from), c - 24, Math.round(to), c + 24] : [c - 24, Math.round(from), c + 24, Math.round(to)]); }
  // 벽을 튼 두 곳을 한 방으로: 남길 방에 합치고 다른 이름표는 빼요. 넓이는 3D에서 다시 재요
  function join(h, keep, drop) {
    const a = h.rooms[keep], b = h.rooms[drop]; if (!a || !b || a === b) return;
    if (a.rectMm && b.rectMm) a.rectMm = [Math.min(a.rectMm[0], b.rectMm[0]), Math.min(a.rectMm[1], b.rectMm[1]), Math.max(a.rectMm[2], b.rectMm[2]), Math.max(a.rectMm[3], b.rectMm[3])];
    a.areaM2 = null; a.extM2 = null; a.src = 'geo'; delete a.check; h.rooms.splice(drop, 1);
  }

  // ---------- 허물기: 누른 자리의 벽 한 칸(60cm쯤)만 골라내요 ----------
  // 네모들이 덮는 곳을 집에서 지워요. 창문·문은 가운데가 덮이면 통째로 빠져요
  function carve(h, rects) {
    const over = (r, b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1], cut = (r, b) => over(r, b) ? [[r[0], r[1], Math.max(r[0], b[0]), r[3]], [Math.min(r[2], b[2]), r[1], r[2], r[3]], [Math.max(r[0], b[0]), r[1], Math.min(r[2], b[2]), b[1]], [Math.max(r[0], b[0]), b[3], Math.min(r[2], b[2]), r[3]]].filter(q => q[2] - q[0] >= 20 && q[3] - q[1] >= 20) : [r];
    rects.forEach(b => { h.walls = [].concat(...(h.walls || []).map(r => cut(r, b))); OPENS.forEach(k => { h[k] = (h[k] || []).filter(o => { const r = o.rectMm, x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2; return !(x > b[0] && x < b[2] && y > b[1] && y < b[3]); }); }); });
    return h;
  }
  // whole: 만나는 벽 사이를 한 번에. 벽 줄로 읽히지 않는 덩어리·기둥·모서리는 누른 자리 둘레만 잘라요
  function piece(h, X, Y, hint, whole) {
    const q = piece0(h, X, Y, hint, whole), thin = (h.walls || []).filter(r => Math.min(r[2] - r[0], r[3] - r[1]) < 20);
    if (q) thin.forEach(t => { const r = q.r, hz = t[2] - t[0] > t[3] - t[1], i = hz ? 0 : 1, j = 1 - i; if (t[i] < r[i + 2] && t[i + 2] > r[i] && t[j] <= r[j + 2] + 5 && t[j + 2] >= r[j] - 5) { r[j] = Math.min(r[j], t[j]); r[j + 2] = Math.max(r[j + 2], t[j + 2]); } });   // 벽에 붙은 종이처럼 얇은 조각도 함께
    if (q) return q; const t = thin.find(r => X >= r[0] - 100 && X <= r[2] + 100 && Y >= r[1] - 100 && Y <= r[3] + 100); return t ? { r: t.slice(), on: 'wall', L: null } : null;
  }
  function piece0(h, X, Y, hint, whole) {
    const S = items(h), near = S.map(q => ({ q, d: Math.hypot(Math.max(q.r[0] - X, X - q.r[2], 0), Math.max(q.r[1] - Y, Y - q.r[3], 0)) })).sort((a, b) => a.d - b.d)[0]; if (!near || near.d > 160) return null;
    const n = near.q.r; X = Math.min(n[2] - 1, Math.max(n[0] + 1, X)); Y = Math.min(n[3] - 1, Math.max(n[1] + 1, Y));
    const L = lineAt(h, X, Y, hint), pos = L && (L.hz ? X : Y), mk = (hz, a, b, u, v) => (hz ? [a, u, b, v] : [u, a, v, b]).map(Math.round);
    const thick = (hz, a, b, c, t) => { const o = t.slice(); for (let v = a + 10; v < b; v += 40) { const q = across(S, hz, v, c); if (q && q[1] - q[0] <= (L.max || MAX_T)) { o[0] = Math.min(o[0], q[0]); o[1] = Math.max(o[1], q[1]); } } return o; };
    if (L && pos >= L.cell[0] - 1 && pos <= L.cell[1] + 1) {
      let [a, b] = L.sel; if (L.on === 'wall' && !whole) { const len = b - a, k = Math.max(1, Math.round(len / 600)), w = len / k, i = Math.min(k - 1, Math.max(0, Math.floor((L.pos - a) / w))); [a, b] = [a + i * w, a + (i + 1) * w]; }
      return { r: mk(L.hz, a, b, ...thick(L.hz, a, b, L.c, [L.t0, L.t1])), on: L.on, L };
    }
    // 모서리·기둥·덩어리: 누른 자리에서 가로세로 60cm까지만, 손가락만 한 자투리는 함께
    const wall = S.filter(q => q.k === 'wall'), span = (q, v) => { let [a, b] = q; if (b - a > 700) { const lo = a, hi = b; a = Math.max(lo, v - 300); b = Math.min(hi, a + 600); a = Math.max(lo, b - 600); if (a - lo < 150) a = lo; if (hi - b < 150) b = hi; } return [a, b]; };
    let ex = along(wall, true, Y, 3).find(q => q[0] <= X && q[1] >= X), ey = along(wall, false, X, 3).find(q => q[0] <= Y && q[1] >= Y); if (!ex || !ey) return null;
    if (L) { const t = [L.t0, L.t1], e = pos < L.cell[0] ? [Math.max(L.cell[0] - 450, (L.hz ? ex : ey)[0]), L.cell[0]] : [L.cell[1], Math.min(L.cell[1] + 450, (L.hz ? ex : ey)[1])]; if (e[1] - e[0] >= 20) return { r: mk(L.hz, e[0], e[1], t[0], t[1]), on: 'wall', L: null }; }
    ex = span(ex, X); ey = span(ey, Y); return { r: [ex[0], ey[0], ex[1], ey[1]].map(Math.round), on: 'wall', L: null };
  }

  // ---------- 벽 세우기: 벽이 없는 자리에 이 집과 같은 벽을 놓아요 ----------
  const mid = q => (q[0] + q[1]) / 2;
  // 이 집에서 가장 많이 쓰인 안쪽 벽 두께(mm). 긴 벽일수록 많이 쳐요
  function usual(h) {
    const by = {}; (h.walls || []).forEach(r => { const w = r[2] - r[0], d = r[3] - r[1], t = Math.min(w, d), l = Math.max(w, d); if (t >= 60 && t <= 260 && l >= t * 2) { const k = Math.round(t / 10) * 10; by[k] = (by[k] || 0) + l; } });
    const k = Object.keys(by).map(Number).sort((a, b) => (by[b] + (by[b - 10] || 0) + (by[b + 10] || 0)) - (by[a] + (by[a - 10] || 0) + (by[a + 10] || 0)))[0]; return k || 120;
  }
  const box4 = B => (B.hz ? [B.from, B.c - B.t / 2, B.to, B.c + B.t / 2] : [B.c - B.t / 2, B.from, B.c + B.t / 2, B.to]).map(Math.round);
  // 벽 양 끝에서 다음 벽 면까지의 자리: [앞쪽 벽 면, 뒤쪽 벽 면] (못 찾으면 null)
  function ends(h, B) {
    const S = items(h).filter(q => { const j = B.hz ? 1 : 0; return q.r[j] < B.c + B.t * .3 && q.r[j + 2] > B.c - B.t * .3; }), i = B.hz ? 0 : 1, m = mid([B.from, B.to]);
    const lo = S.filter(q => q.r[i + 2] <= m).map(q => q.r[i + 2]), hi = S.filter(q => q.r[i] >= m).map(q => q.r[i]); return [lo.length ? Math.max(...lo) : null, hi.length ? Math.min(...hi) : null];
  }
  // 옮기는 벽을 가까운 벽 줄에 맞추고, 끝이 벽 가까이(near) 가면 딱 붙여요. 같은 줄이면 그 벽의 두께를 따라가요
  function settle(h, B, near = 180, free = false) {
    const o = { ...B, t: B.t0 || B.t }, i = B.hz ? 0 : 1, j = 1 - i; let bd = 130, hit = null;
    items(h).forEach(q => { const r = q.r, along = r[i + 2] - r[i], th = r[j + 2] - r[j]; if (q.k !== 'wall' || th > MAX_T || along < th * 1.2) return; const gap = Math.max(r[i] - B.to, B.from - r[i + 2], 0), d = Math.abs((r[j] + r[j + 2]) / 2 - B.c), on = Math.min(r[i + 2], B.to) - Math.max(r[i], B.from); if (on < (B.to - B.from) * .6 && gap < 2500 && d < bd) { bd = d; hit = r; } });
    if (hit) { o.c = (hit[j] + hit[j + 2]) / 2; const th = hit[j + 2] - hit[j]; if (th >= 60 && th <= 320) o.t = th; }
    if (free) return o; const len = o.to - o.from, [a, b] = ends(h, o), da = a == null ? 1e9 : Math.abs(o.from - a), db = b == null ? 1e9 : Math.abs(b - o.to);
    if (Math.min(da, db) < near) { if (da <= db) { o.from = a; o.to = b != null && Math.abs(b - a - len) < near ? b : a + len; } else { o.to = b; o.from = a != null && Math.abs(b - a - len) < near ? a : b - len; } }
    return o;
  }
  const minus = (r, b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1] ? [[r[0], r[1], Math.max(r[0], b[0]), r[3]], [Math.min(r[2], b[2]), r[1], r[2], r[3]], [Math.max(r[0], b[0]), r[1], Math.min(r[2], b[2]), b[1]], [Math.max(r[0], b[0]), b[3], Math.min(r[2], b[2]), r[3]]].filter(q => q[2] - q[0] >= 20 && q[3] - q[1] >= 20) : [r];
  // 집에 벽을 더해요. 이미 벽·창문·문이 있는 곳은 비켜서, 겹친 벽이 깜빡이거나 문을 막지 않아요. 넣은 조각들을 돌려줘요
  function raise(h, r) { let out = [r.map(Math.round)]; items(h).forEach(q => { out = [].concat(...out.map(p => minus(p, q.r))); }); out = out.filter(q => Math.max(q[2] - q[0], q[3] - q[1]) >= 50); h.walls = (h.walls || []).concat(out); return out; }

  // 벽 사이 트인 곳에 중문을 달아요. 벽·창문·문과 겹친 곳은 빼고 가장 넓은 한 짝만
  function addSlide(h, r, gap) { if (gap) h.doors = h.doors.filter(o => o.rectMm.join() !== gap.join()); const g = { walls: (h.walls || []).slice(), windows: h.windows, doors: h.doors, entryDoors: h.entryDoors }, got = raise(g, r).sort((a, b) => Math.max(b[2] - b[0], b[3] - b[1]) - Math.max(a[2] - a[0], a[3] - a[1]))[0]; if (!got || Math.max(got[2] - got[0], got[3] - got[1]) < MIN.slide) return null; (h.doors = h.doors || []).push({ rectMm: got, slide: 1 }); return got; }

  // 현관과 집 안을 가르는 바닥 경계의 자리. 없으면 현관 이름에서 가장 가까운, 벽 사이가 0.7~3m로 트인 줄
  function gateOf(h, rooms) {
    const r = rooms.find(q => /^현관$/.test(q.name) && q.posMm); if (!r) return null; const P = r.posMm, mk = (hz, c, a, b) => ({ hz, c, from: a, to: b, t: 120, t0: 120 });
    const sp = (h.splits || []).map(q => { const hz = q[2] - q[0] > q[3] - q[1]; return { hz, q, d: Math.hypot((q[0] + q[2]) / 2 - P[0], (q[1] + q[3]) / 2 - P[1]) }; }).filter(o => o.d < 3000).sort((a, b) => a.d - b.d)[0];
    const put = (hz, c, m) => { const o = mk(hz, c, m - 100, m + 100), [a, b] = ends(h, o); return a != null && b != null && b - a >= 700 && b - a <= 3000 ? mk(hz, c, a, b) : null; };
    if (sp) {
      const q = sp.q, c = sp.hz ? (q[1] + q[3]) / 2 : (q[0] + q[2]) / 2, m = sp.hz ? (q[0] + q[2]) / 2 : (q[1] + q[3]) / 2, s = c > (sp.hz ? P[1] : P[0]) ? 1 : -1, L = [];
      // 바닥 경계에서 집 안쪽으로 60cm까지 보고, 양쪽 벽 사이가 가장 좁은 줄(벽 두께 한가운데)에 달아요
      for (let k = -40; k <= 600; k += 20) { const o = put(sp.hz, c + s * k, m); if (o) L.push(o); else if (k > 0) break; } if (!L.length) return null;
      const w = o => o.to - o.from, min = Math.min(...L.map(w)), i = L.findIndex(o => w(o) < min + 40); let j = i; while (j + 1 < L.length && w(L[j + 1]) < min + 40) j++; return min < w(L[0]) - 40 ? L[(i + j) >> 1] : put(sp.hz, c, m) || L[0];
    }
    const far = q => Math.hypot(mid([q[0], q[2]]) - P[0], mid([q[1], q[3]]) - P[1]), E = (h.entryDoors || []).map(o => o.rectMm).sort((a, b) => far(a) - far(b))[0]; if (!E || far(E) > 2200) return null;
    const hz = E[2] - E[0] > E[3] - E[1], m = hz ? mid([E[0], E[2]]) : mid([E[1], E[3]]), e = hz ? mid([E[1], E[3]]) : mid([E[0], E[2]]), s = (hz ? P[1] : P[0]) > e ? 1 : -1, L = [];
    // 도면을 읽을 때 문 없는 통로로 잡힌 넓은 틈이 있으면 그 자리
    const gap = (h.doors || []).find(o => { const q = o.rectMm, z = q[2] - q[0] > q[3] - q[1], l = z ? q[2] - q[0] : q[3] - q[1], c = z ? mid([q[1], q[3]]) : mid([q[0], q[2]]); return !o.slide && z === hz && l >= 1000 && l <= 3000 && far(q) < 2300 && (c - e) * s > 700; });
    if (gap) { const q = gap.rectMm; return { ...mk(hz, hz ? mid([q[1], q[3]]) : mid([q[0], q[2]]), hz ? q[0] : q[1], hz ? q[2] : q[3]), gap: q.slice() }; }
    // 현관문에서 집 안으로 들어가며, 현관 이름을 지나 양쪽 벽 사이가 가장 좁은 줄
    for (let k = 700; k <= 3000; k += 20) { const o = put(hz, e + s * k, m); if (o && (o.c - (hz ? P[1] : P[0])) * s > 300) L.push(o); }
    if (!L.length) return null; const w = o => o.to - o.from, min = Math.min(...L.map(w)), i = L.findIndex(o => w(o) < min + 40); let j = i; while (j + 1 < L.length && w(L[j + 1]) < min + 40 && Math.abs(L[j + 1].c - L[j].c) < 30) j++; return L[(i + j) >> 1];
  }

  // ---------- 화면 ----------
  const KINDS = [['open', '벽 트기', '허물기'], ['big', '통창', '바닥까지'], ['window', '창문', '허리 높이'], ['door', '문', '여닫이'], ['slide', '중문', '유리문'], ['wall', '벽', '막기']];
  const COLOR = { '': 0x2346c8, open: 0xd6336c, big: 0x1c7ed6, window: 0x1c7ed6, door: 0xe8590c, slide: 0x0c8599, wall: 0x7a5c3a };
  const m2 = v => (v / 1000).toFixed(2).replace(/0$/, '') + 'm';
  function start(C) {
    const $ = id => document.getElementById(id), card = $('wallCard'), pop = $('wallTap'), G = new THREE.Group(); C.scene.add(G);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', on); return b; };
    const NAME = { wall: '벽', windows: '창문', doors: '문', entryDoors: '현관문' };
    let L = null, sel = [0, 0], kind = '', marks = null, whole = false;
    const sideAt = (side) => { const m = (L.sel[0] + L.sel[1]) / 2, v = side < 0 ? L.t0 - 150 : L.t1 + 150; return C.roomAt(...(L.hz ? [m, v] : [v, m])); };
    // 고른 범위를 3D에 색으로 보여줘요
    function paint() {
      G.clear(); if (!L) return; const h = C.height(), add = (a, b, pad, op) => { const len = (b - a) / 1000, t = (L.t1 - L.t0) / 1000 + pad, g = new THREE.Mesh(new THREE.BoxGeometry(L.hz ? len : t, h + .03, L.hz ? t : len), new THREE.MeshBasicMaterial({ color: COLOR[kind], transparent: true, opacity: op, depthTest: false, depthWrite: false })); g.renderOrder = 20; const m = (a + b) / 2; g.position.set(L.hz ? C.wx(m) : C.wx(L.c), h / 2, L.hz ? C.wz(L.c) : C.wz(m)); G.add(g); };
      add(sel[0], sel[1], .03, .42); add(sel[0], sel[0] + 60, .09, .95); add(sel[1] - 60, sel[1], .09, .95);
    }
    // ---------- 허물기: 벽을 칸칸이, 붙박이와 창문도 톡톡 눌러 표시했다가 한 번에 지워요 ----------
    const bar = el('div', 'digbar'), txt = el('span', 'digtxt'), warn = el('small', 'digwarn'), D = new THREE.Group(); bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '벽 허물기'); C.scene.add(D);
    const size = button('', '', () => { whole = !whole; digSync(); }), undo = button('', '하나 빼기', () => { marks.pop(); digSync(); }), quit = button('', '그만두기', digEnd), run = button('go', '허물기', digRun);
    const top = el('div', 'digtop'), acts = el('div', 'digacts'), say = el('div'); say.append(txt, warn); top.append(say, size); acts.append(quit, undo, run); bar.append(top, acts); C.view.append(bar);
    function dig(first) { hidePop(); close(); C.quiet(); marks = []; whole = false; C.view.classList.add('digging'); bar.hidden = false; if (first) digWall(...first); digSync(); if (typeof mjT === 'function') mjT('wall_dig_open'); }
    function digEnd() { if (!marks) return; marks = null; D.clear(); bar.hidden = true; C.view.classList.remove('digging'); C.cover(0, false); }
    function digSync() {
      D.clear(); const fx = marks.filter(m => m.fx != null).length, wl = marks.length - fx;
      marks.forEach(m => m.rs.forEach(r => { const g = new THREE.Mesh(new THREE.BoxGeometry((r[2] - r[0]) / 1000 + .03, m.h + .03, (r[3] - r[1]) / 1000 + .03), new THREE.MeshBasicMaterial({ color: 0xe03131, transparent: true, opacity: .5, depthTest: false, depthWrite: false })); g.renderOrder = 20; g.position.set(C.wx((r[0] + r[2]) / 2), m.h / 2, C.wz((r[1] + r[3]) / 2)); D.add(g); }));
      txt.textContent = marks.length ? `${[wl && `벽·창 ${wl}칸`, fx && `붙박이 ${fx}개`].filter(Boolean).join(', ')} 골랐어요` : '지울 벽이나 붙박이를 톡톡 누르세요';
      warn.textContent = marks.some(m => m.out) ? '바깥벽을 허물면 그 방 넓이를 잴 수 없어요' : marks.length ? '다시 누르면 빠져요' : ''; size.textContent = whole ? '벽 한 줄씩' : '한 칸씩'; size.setAttribute('aria-pressed', whole); size.setAttribute('aria-label', `고르는 크기: ${size.textContent}. 누르면 바뀌어요`);
      undo.disabled = run.disabled = !marks.length; C.cover(bar.offsetHeight, false);
    }
    const inR = (r, x, y, p = 25) => x >= r[0] - p && x <= r[2] + p && y >= r[1] - p && y <= r[3] + p;
    function digWall(X, Y, hint) {
      const old = marks.findIndex(m => m.fx == null && inR(m.rs[0], X, Y)); if (old >= 0) { marks.splice(old, 1); return true; }
      const h = carve(JSON.parse(JSON.stringify(C.house)), marks.filter(m => m.fx == null).map(m => m.rs[0])), q = piece(h, X, Y, hint, whole); if (!q) return false;
      const m = q.r[0] + q.r[2], n = q.r[1] + q.r[3], side = s => q.L.hz ? C.roomAt(m / 2, s < 0 ? q.r[1] - 150 : q.r[3] + 150) : C.roomAt(s < 0 ? q.r[0] - 150 : q.r[2] + 150, n / 2);
      marks.push({ rs: [q.r], h: C.height(), out: !!q.L && (!side(-1) || !side(1)) }); return true;
    }
    // 누른 것: { x, y, hz } 벽, 또는 { fx, rs, h } 붙박이
    function digTap(o) {
      if (o.fx != null) { const i = marks.findIndex(m => m.fx === o.fx); if (i >= 0) marks.splice(i, 1); else marks.push({ fx: o.fx, rs: o.rs, h: o.h }); } else digWall(o.x, o.y, o.hz);
      digSync();
    }
    async function digRun() {
      const fx = marks.filter(m => m.fx != null).map(m => m.fx), rs = marks.filter(m => m.fx == null).map(m => m.rs[0]), note = marks.length + '곳을 허물었어요';
      if (!rs.length) { digEnd(); C.dropFx(fx, note); return; }   // 붙박이만이면 다시 열지 않아도 돼요
      [size, undo, quit, run].forEach(b => { b.disabled = true; }); txt.textContent = '허무는 중이에요…'; warn.textContent = '';
      try { await C.commit({ note: [note], cutFx: fx, mut: h => { carve(h, rs); } }); [size, quit].forEach(b => { b.disabled = false; }); digEnd(); }
      catch (e) { console.error(e); size.disabled = quit.disabled = false; digSync(); warn.textContent = '허물지 못했어요. 새로고침 후 다시 해 주세요.'; }
    }
    addEventListener('keydown', e => { if (e.key === 'Escape') { if (marks) digEnd(); if (B) buildEnd(); } });
    // ---------- 벽 세우기: 이 집과 똑같은 벽이 떠 있고, 끌어서 옮기고 양 끝 손잡이로 늘려서 세워요 ----------
    let B = null, glass = false, hold = null, made = 0, gh = null, line = null; const BG = new THREE.Group(), V = new THREE.Vector3(); C.scene.add(BG);
    const bb = el('div', 'digbar build'), bt = el('span', 'digtxt'), bw = el('small', 'digwarn'), turn = button('', '↻ 돌리기', () => { B = { ...B, hz: !B.hz, c: mid([B.from, B.to]), from: B.c - (B.to - B.from) / 2, to: B.c + (B.to - B.from) / 2 }; fitIn(settle(C.house, B)); }), full = button('', '벽까지', () => { const [a, b] = ends(C.house, B); if (a == null || b == null || b - a > 9000) { bw.textContent = '맞은편 벽을 못 찾았어요. 끝을 끌어 맞춰 주세요'; return; } B = { ...B, from: a, to: b }; bsync(); }), bq = button('', '그만두기', buildEnd), bg = button('go', '세우기', buildRun);
    { const t = el('div', 'digtop'), a = el('div', 'digacts two'), s = el('div'), m = el('div', 'digmini'); s.append(bt, bw); m.append(turn, full); t.append(s, m); a.append(bq, bg); bb.append(t, a); bb.hidden = true; bb.setAttribute('role', 'group'); bb.setAttribute('aria-label', '벽 세우기'); C.view.append(bb); }
    const knobs = [0, 1].map(k => { const g = el('button', 'grip3 wk'); g.type = 'button'; g.hidden = true; g.setAttribute('aria-label', `벽 ${k ? '뒤' : '앞'}쪽 끝. 끌거나 화살표 키로 길이를 바꿔요`); g.innerHTML = '<i></i>'; C.view.append(g);
      g.addEventListener('pointerdown', e => { if (!B || !e.isPrimary) return; e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId); const p = C.ray(e, C.height() / 2); if (!p) return; hold = { id: e.pointerId, k, off: (k ? B.to : B.from) - p[B.hz ? 0 : 1] }; });
      g.addEventListener('pointermove', e => { if (hold && hold.k === k) moving(e); }); ['pointerup', 'pointercancel'].forEach(t => g.addEventListener(t, () => { if (hold && hold.k === k) { hold = null; bsync(); } }));
      g.addEventListener('keydown', e => { const n = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!n || !B) return; e.preventDefault(); e.stopPropagation(); stretch(k, (k ? B.to : B.from) + n * (e.shiftKey ? 100 : 10), 0); }); return g; });
    function fitIn(q) { const i = q.hz ? 0 : 1, lo = C.fr[i], hi = C.fr[i + 2], len = Math.min(hi - lo, q.to - q.from); let a = Math.min(hi - len, Math.max(lo, q.from)); B = { ...q, from: a, to: a + len, c: Math.min(C.fr[3 - i], Math.max(C.fr[1 - i], q.c)) }; bsync(); }
    function stretch(k, v, near = 120) { const [a, b] = ends(C.house, B), w = k ? b : a, i = B.hz ? 0 : 1; v = Math.min(C.fr[i + 2], Math.max(C.fr[i], v)); if (w != null && (Math.abs(v - w) < near || (k ? v > w : v < w))) v = w; else v = Math.round(v / 10) * 10; B = k ? { ...B, to: Math.max(B.from + 100, v) } : { ...B, from: Math.min(B.to - 100, v) }; bsync(); }
    // slide가 참이면 벽 대신 중문을 세워요. 현관 바닥 경계가 있으면 그 자리에, 벽에서 벽까지 맞춰서 떠요
    function build(at, slide) {
      hidePop(); close(); C.quiet(); glass = !!slide; bb.setAttribute('aria-label', glass ? '중문 놓기' : '벽 세우기'); bg.textContent = glass ? '여기에 달기' : '세우기'; const t = glass ? 120 : usual(C.house), p = at || C.front(), d = C.camera.getWorldDirection(V), hz = Math.abs(d.z) >= Math.abs(d.x); made = 0;
      B = { hz, c: hz ? p[1] : p[0], from: (hz ? p[0] : p[1]) - 600, to: (hz ? p[0] : p[1]) + 600, t, t0: t }; C.view.classList.add('digging'); bb.hidden = false; if (glass && !at) B = gateLine() || B; const raw = B; if (glass) { const [a, b] = ends(C.house, B); if (a != null && b != null && b - a >= 700 && b - a <= 3000) Object.assign(B, { from: a, to: b }); } fitIn(settle(C.house, raw)); if (glass) C.focus(...(B.hz ? [mid([B.from, B.to]), B.c] : [B.c, mid([B.from, B.to])]), bb.offsetHeight); if (bg.disabled) fitIn(raw); if (bg.disabled) turn.click();   // 처음 뜨는 자리가 이미 벽이면, 벽에 맞추지 않은 그 자리나 돌린 모양으로 띄워요
      if (typeof mjT === 'function') mjT(glass ? 'slide_open' : 'wall_build_open');
    }
    const gateLine = () => gateOf(C.house, C.rooms);
    // ---------- 현관 입구의 '중문 달기': 벽을 세우지 않아도 한 번 눌러 바로 달아요 ----------
    // 내가 만든 집에서 현관과 집 안이 트여 있을 때만, 그 자리에 단추를 띄워요. ✕를 누르면 그 집에서는 다시 안 떠요
    const chip = el('div', 'gatechip'), GK = () => 'mirijip-nogate:' + C.id(); chip.hidden = true; let gate = null, gkey = '', goff = false;
    chip.append(button('', '🚪 중문 달기', () => slideNow()), button('x', '✕', () => { try { localStorage.setItem(GK(), '1'); } catch (e) { } gkey = ''; C.toast("중문은 '가구 놓기'에서도 달 수 있어요"); })); chip.lastChild.setAttribute('aria-label', '중문 달기 안내 닫기'); C.view.append(chip);
    const gateFree = () => (C.house.doors || []).some(d => d.slide) ? null : gateLine();
    async function slideNow() {
      const g = gateFree(); if (!g || !addSlide(cp0(C.house), box4(g), g.gap)) return build(null, true);
      try { await C.commit({ note: ['중문을 달았어요. 꾹 누르면 닫거나 바꿀 수 있어요'], mut: h => { addSlide(h, box4(g), g.gap); } }); C.showDoors(); if (typeof mjT === 'function') mjT('slide_now'); } catch (e) { console.error(e); C.toast('중문을 달지 못했어요. 새로고침 후 다시 해 주세요'); }
    }
    const cp0 = h => ({ walls: (h.walls || []).slice(), windows: h.windows, doors: (h.doors || []).slice(), entryDoors: h.entryDoors });
    function placeChip() {
      const h = C.house, k = [C.id(), h.walls.length, h.windows.length, (h.doors || []).map(d => d.slide ? 1 : 0).join(''), (h.splits || []).length].join(); if (k !== gkey) { gkey = k; goff = !C.id(); try { goff = goff || !!localStorage.getItem(GK()); } catch (e) { } gate = goff ? null : gateFree(); }
      let show = !!gate && C.calm() && card.hidden && pop.hidden && !B && !marks; if (show) { const m = mid([gate.from, gate.to]); V.set(gate.hz ? C.wx(m) : C.wx(gate.c), .5, gate.hz ? C.wz(gate.c) : C.wz(m)).project(C.camera); const x = (V.x + 1) / 2 * C.view.clientWidth, y = (1 - V.y) / 2 * C.view.clientHeight; show = V.z < 1 && x > 70 + (C.view.safeL || 0) && x < C.view.clientWidth - 70 && y > 130 && y < C.view.clientHeight - C.low() - 30; if (show) chip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`; }
      if (chip.hidden === show) chip.hidden = !show;
    }
    function buildEnd() { if (!B) return; B = hold = null; ghost(); bb.hidden = true; knobs.forEach(g => { g.hidden = true; }); C.view.classList.remove('digging'); C.cover(0, false); }
    function ghost() {
      BG.children.forEach(o => { if (o.geometry) o.geometry.dispose(); }); BG.clear(); gh = null; if (!B) return; const r = box4(B), h = C.height(), g = new THREE.BoxGeometry((r[2] - r[0]) / 1000 + .004, h + .004, (r[3] - r[1]) / 1000 + .004);
      gh = new THREE.Mesh(g, glass ? new THREE.MeshBasicMaterial({ color: 0xbfe6ee, transparent: true, opacity: .35, depthWrite: false }) : C.mats); gh.castShadow = !glass; line = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x2346c8, depthTest: false, transparent: true, opacity: .9 })); line.renderOrder = 21;
      const tint = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x2f6bff, transparent: true, opacity: .3, depthTest: false, depthWrite: false })); tint.renderOrder = 20; BG.add(gh, tint, line); BG.position.set(C.wx((r[0] + r[2]) / 2), h / 2, C.wz((r[1] + r[3]) / 2)); BG.updateMatrixWorld(true);
    }
    function bsync() {
      ghost(); if (!B) return; const h = { walls: C.house.walls.slice(), windows: C.house.windows, doors: C.house.doors, entryDoors: C.house.entryDoors }, r = box4(B), got = raise(h, r), area = q => (q[2] - q[0]) * (q[3] - q[1]), left = got.reduce((a, q) => a + area(q), 0) / area(r);
      bt.textContent = `길이 ${m2(B.to - B.from)} · 두께 ${Math.round(B.t / 10)}cm`; const short = glass && Math.max(0, ...got.map(q => B.hz ? q[2] - q[0] : q[3] - q[1])) < 700;
      if (glass) { bt.textContent = `중문 폭 ${m2(B.to - B.from)}`; bw.textContent = left < .02 ? '이미 벽·창문·문이 있는 자리예요. 트인 곳으로 옮겨 주세요' : short ? '중문은 70cm보다 넓어야 해요' : '끌어서 옮기고, 양 끝을 끌어 폭을 맞추세요'; bg.disabled = left < .02 || short; C.cover(bb.offsetHeight, false); return; }
      bw.textContent = left < .02 ? '이미 벽이 있는 자리예요. 다른 곳으로 옮겨 주세요' : left < .97 ? '벽·창문·문이 있는 곳은 빼고 세워요' : made ? `${made}개 세웠어요. 이어서 세울 수 있어요` : '벽을 끌어 옮기고, 양 끝을 끌어 늘리세요'; bg.disabled = left < .02; C.cover(bb.offsetHeight, false);
    }
    function grab(e) { if (!B || !gh) return false; const q = C.hits(e, [gh]); if (!q) return false; const y = q.point.y, p = C.ray(e, y); if (!p) return false; hold = { id: e.pointerId, k: 2, y, off: [mid([B.from, B.to]) - p[B.hz ? 0 : 1], B.c - p[B.hz ? 1 : 0]] }; return true; }
    function moving(e) {
      if (!hold || !B || e.pointerId !== hold.id) return false; const i = B.hz ? 0 : 1; if (hold.k < 2) { const p = C.ray(e, C.height() / 2); if (p) stretch(hold.k, p[i] + hold.off); return true; }
      const p = C.ray(e, hold.y); if (!p) return true; const len = B.to - B.from, m = p[i] + hold.off[0]; fitIn(settle(C.house, { ...B, from: m - len / 2, to: m + len / 2, c: p[1 - i] + hold.off[1] })); return true;
    }
    function release() { if (!hold || hold.k < 2) return false; hold = null; return true; }
    // 빈 바닥을 톡 누르면 벽이 그리로 와요 (세우기 전이라 집은 그대로예요)
    function goto(e) { const p = B && C.ray(e, 0); if (!p) return; const f = C.fr; if (p[0] < f[0] || p[0] > f[2] || p[1] < f[1] || p[1] > f[3]) return; const len = B.to - B.from, i = B.hz ? 0 : 1; fitIn(settle(C.house, { ...B, from: p[i] - len / 2, to: p[i] + len / 2, c: p[1 - i] })); }
    async function buildRun() {
      const r = box4(B), len = m2(B.to - B.from), i = B.hz ? 0 : 1;
      if (glass) {
        try { await C.commit({ note: [`중문 ${len} 달았어요. 꾹 누르면 닫거나 바꿀 수 있어요`], mut: h => { addSlide(h, r); } }); buildEnd(); C.showDoors(); if (typeof mjT === 'function') mjT('slide_add'); }
        catch (e) { console.error(e); bw.textContent = '달지 못했어요. 새로고침 후 다시 해 주세요.'; } return;
      }
      try { await C.commit({ note: [`벽 ${len} 세웠어요`], mut: h => { raise(h, r); } }); } catch (e) { console.error(e); bw.textContent = '세우지 못했어요. 새로고침 후 다시 해 주세요.'; return; }
      // 다음 벽은 옆으로 한 걸음 비켜서 떠요 (사람이 보고 있는 쪽으로)
      made++; const d = C.camera.position, near = B.hz ? d.z - C.wz(B.c) : d.x - C.wx(B.c), c = B.c + (near >= 0 ? 700 : -700), lim = [C.fr[1 - i], C.fr[3 - i]]; fitIn({ ...B, t: B.t0, c: c < lim[0] || c > lim[1] ? B.c - (near >= 0 ? 700 : -700) : c }); if (typeof mjT === 'function') mjT('wall_build');
    }
    // 매 장면: 양 끝 손잡이를 벽 끝에 맞춰요
    function place() {
      placeChip(); if (!B) return; const W = C.view.clientWidth, H = C.view.clientHeight, at = v => { V.set(B.hz ? C.wx(v) : C.wx(B.c), C.height() / 2, B.hz ? C.wz(B.c) : C.wz(v)).project(C.camera); return V.z < 1 ? [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H] : null; }, a = at(B.from), b = at(B.to);
      knobs.forEach((g, k) => { const p = k ? b : a, o = k ? a : b; g.hidden = !p || !o; if (g.hidden) return; let dx = p[0] - o[0], dy = p[1] - o[1], n = Math.hypot(dx, dy) || 1; const t = n < 64 ? (64 - n) / 2 + 12 : 12, x = p[0] + dx / n * t, y = p[1] + dy / n * t; const s = `translate(${Math.round(x)}px,${Math.round(y)}px) rotate(${Math.round(Math.atan2(dy, dx) * 180 / Math.PI)}deg)`; if (g._t !== s) { g._t = s; g.style.transform = s; } });
    }
    function close() { digEnd(); buildEnd(); C.view.classList.remove('wallon'); hidePop(); if (!L && card.hidden) return; L = null; G.clear(); card.hidden = true; card.textContent = ''; C.cover(0, false); }
    function hidePop() { pop.hidden = true; if (card.hidden) { L = null; G.clear(); } }
    // 벽을 꾹 누르면 작은 단추 먼저: 실수로 눌러도 화면이 가려지지 않게요
    // other: 벽 뒤에 가려진 붙박이({ name, go }). 그쪽을 고르려던 것일 수 있어 단추를 함께 보여줘요
    function tap(X, Y, hint, e, other) {
      const q = lineAt(C.house, X, Y, hint); if (!q) { hidePop(); if (other || !card.hidden || !piece(C.house, X, Y, hint, false)) return false; showPop('벽', [button('dig', '허물기', () => dig([X, Y, hint]))], e); return true; }
      const wasOpen = !card.hidden; L = q; sel = q.sel.slice(); kind = ''; paint();
      if (wasOpen) { open(); return true; }   // 창이 떠 있을 때 다른 벽을 누르면 바로 그 벽으로 옮겨요
      if (q.on === 'doors' && doorPop(q, e, other)) return true;
      showPop(NAME[q.on], [button('', '고치기', () => open()), other ? button('', other.name, () => { hidePop(); other.go(); }) : button('', '방 치수', () => { hidePop(); if (!C.dims(e)) C.toast('여기서는 방 치수를 잴 수 없어요. 옆 벽을 눌러 주세요'); }), button('dig', '허물기', () => dig([X, Y, hint]))], e);
      return true;
    }
    // 문: 경첩 쪽(좌우)과 여는 쪽(안팎)을 바꾸거나, 문짝만 없애거나 다시 달아요. 단추는 떠 있어서 마음에 들 때까지 이어서 누를 수 있어요
    function doorPop(q, e, other) {
      const r = q.hit.o.rectMm.slice(), len = Math.max(r[2] - r[0], r[3] - r[1]), sl = q.hit.o.slide, s = !sl && C.swing(r); if (!sl && !s && (len < 550 || len > 1150)) return false;
      const set = (note, fn) => async () => {
        try { await C.commit({ note: [note], mut: h => { const d = (h.doors || []).find(o => o.rectMm.join() === r.join()); if (d) fn(d); } }); if (typeof mjT === 'function') mjT('door_edit'); C.showDoors(); if (!pop.hidden) { L = lineAt(C.house, ...(q.hz ? [q.pos, q.c] : [q.c, q.pos]), q.hz) || L; doorPop(L.on === 'doors' ? L : q, e, other); } }
        catch (er) { console.error(er); C.toast('문을 바꾸지 못했어요. 새로고침 후 다시 해 주세요'); }
      }, swing = v => d => { d.swing = v; d.leaf = true; };
      const line = [q.hz ? r[0] : r[1], q.hz ? r[2] : r[3]], gone = h => { h.doors = h.doors.filter(o => o.rectMm.join() !== r.join()); border(h, q, line[0], line[1]); };
      if (sl) {
        const off = async () => { hidePop(); try { await C.commit({ note: ['중문을 없앴어요'], mut: gone }); if (typeof mjT === 'function') mjT('slide_off'); } catch (er) { console.error(er); C.toast('중문을 없애지 못했어요. 새로고침 후 다시 해 주세요'); } };
        showPop('중문', [q.hit.o.shut ? button('', '열기', set('중문을 열었어요', d => { delete d.shut; })) : button('', '닫기', set('중문을 닫았어요', d => { d.shut = true; })), button('', '좌우 바꾸기', set('중문이 반대쪽으로 열려요', d => { d.slide = -d.slide; delete d.shut; })), button('dig', '중문 없애기', off), other ? button('', other.name, () => { hidePop(); other.go(); }) : button('', '더 고치기', () => open())], e); return true;
      }
      const btns = s ? [button('', '좌우 바꾸기', set('문 여는 방향을 좌우로 바꿨어요', swing([s[0] ? 0 : 1, s[1]]))), button('', '안팎 바꾸기', set('문이 반대쪽으로 열려요', swing([s[0], -s[1]]))), button('dig', '문 없애기', set('문을 없앴어요', d => { d.leaf = false; }))] : [button('', '문 달기', set('문을 달았어요', d => { d.leaf = true; }))];
      showPop(s ? s.guess ? '문 (방향은 짐작이에요)' : '문' : '문 없는 통로', [...btns, other ? button('', other.name, () => { hidePop(); other.go(); }) : button('', '더 고치기', () => open())], e); return true;
    }
    function showPop(name, btns, e) {
      const r = C.view.getBoundingClientRect(), x = button('x', '✕', hidePop); x.setAttribute('aria-label', '닫기'); pop.textContent = ''; pop.append(el('span', '', name), ...btns, x);
      pop.hidden = false; const w = pop.offsetWidth / 2 + 8; pop.style.left = Math.round(Math.min(r.width - w, Math.max(w + (C.view.safeL || 0), e.clientX - r.left))) + 'px'; const y = e.clientY - r.top, low = y < 190; pop.style.top = Math.round(low ? Math.max(66, y + 26) : y) + 'px'; pop.style.transform = low ? 'translate(-50%,0)' : '';
    }
    function open() {
      const q = L; pop.hidden = true; C.quiet(); L = q; if (typeof mjT === 'function') mjT('wall_edit_open', { on: q.on });
      const a = sideAt(-1), b = sideAt(1), out = !a || !b, names = [a, b].map(r => r ? r.name : '바깥'), same = a && a === b;
      const bare = out && [a, b].some(r => r && /발코니|실외기|다용도|세탁/.test(r.name));
      card.textContent = ''; card.hidden = false; card.scrollTop = 0; C.view.classList.add('wallon');
      const wa = w => w + (/[가-힣]$/.test(w) ? (w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? '과' : '와' : /[013678]$/.test(w) ? '과' : '와'), title = same ? `${names[0]} 안 ${NAME[q.on]}` : out ? `${names.find(n => n !== '바깥') || '집'} 바깥쪽 ${NAME[q.on]}` : `${wa(names[0])} ${names[1]} 사이 ${NAME[q.on]}`;
      const head = el('div', 'chkhead'); head.append(el('b', '', title)); const x = button('chkx', '✕', close); x.setAttribute('aria-label', '닫기'); head.append(x); card.append(head);
      const row = el('div', 'wekinds'); KINDS.forEach(([k, t, s]) => { const b2 = button('', '', () => pick(k)); b2.dataset.k = k; b2.append(el('b', '', t), el('small', '', s)); if (k === 'wall' && q.on === 'wall') b2.hidden = true; row.append(b2); }); card.append(row);
      const strip = el('canvas', 'westrip'); strip.setAttribute('aria-label', '고칠 범위. 양쪽 손잡이를 끌어 넓이를 맞춰요'); const cap = el('p', 'chkcap');
      const width = el('input'); Object.assign(width, { type: 'number', inputMode: 'numeric', min: 50, step: 10 }); const sill = el('input'); Object.assign(sill, { type: 'number', inputMode: 'numeric', min: 5, max: 180, step: 5, value: Math.round((q.hit && q.hit.o.sillM || .9) * 100) });
      const f = (t, i, u) => { const l = el('label', 'chkf'), w = el('span', 'chkin'); w.append(i, el('small', '', u)); l.append(el('span', '', t), w); return l; };
      const fields = el('div', 'chkrow'), sillF = f('창 아래 벽', sill, 'cm'); fields.append(f('폭', width, 'mm'), sillF); card.append(strip, cap, fields);
      // 튼 두 곳이 사실은 한 공간이면(발코니 안 창고 등) 이름표도 하나로
      let jn = null, keep = a, drop = b; if (a && b && !same) { const small = r => /창고|팬트리|실외기|수납/.test(r.name) ? 2 : /거실/.test(r.name) ? 0 : 1; if (small(a) > small(b)) [keep, drop] = [b, a]; jn = el('label', 'wejoin'); const c = el('input'); c.type = 'checkbox'; c.checked = small(drop) === 2 && small(keep) < 2; jn.append(c, el('span', '', `'${drop.name}' 이름표를 빼고 '${keep.name}' 하나로 합치기`)); jn.box = c; card.append(jn); }
      const msg = el('p', 'chkmsg'), note = el('p', 'chkcap'); card.append(note, msg);
      const foot = el('div', 'chkfoot'), no = button('', '취소', close), go = button('go', '이대로 바꾸기', apply); foot.append(no, go); card.append(foot);
      const say = t => { msg.textContent = t || ''; }, flip = C.flip(L.hz);   // 화면에서 보이는 왼쪽·오른쪽과 줄 그림의 방향을 맞춰요
      function pick(k) { kind = k; sel = suggest(q, k); sync(); }
      function sync() {
        [...row.children].forEach(b2 => b2.setAttribute('aria-pressed', b2.dataset.k === kind)); sillF.hidden = kind !== 'window'; if (jn) jn.hidden = kind !== 'open';
        if (document.activeElement !== width) width.value = Math.round(sel[1] - sel[0]); go.disabled = !kind;
        cap.textContent = kind ? '손잡이나 가운데를 끌어 자리를 맞추세요.' : '무엇으로 바꿀지 골라 주세요.';
        note.textContent = kind === 'slide' ? '유리 미닫이문이에요. 단 뒤에 꾹 누르면 닫거나 열고, 여는 쪽을 바꿀 수 있어요.' : kind === 'open' && out && !same ? '바깥쪽 벽이라, 트면 이 방의 넓이를 잴 수 없게 돼요. 밖이 보이는 큰 창이면 통창을 골라 주세요.' : kind === 'wall' ? '고른 범위를 벽으로 막아요.' : ''; say(''); paint(); draw(); C.cover(Math.max(1, card.offsetHeight - 56), false);   // 위쪽 단추 줄 아래, 카드 위의 가운데에
      }
      // 벽 한 칸을 옆에서 본 줄 그림
      const [c0, c1] = L.cell, u = v => (flip ? c1 - v : v - c0) / (c1 - c0), PAD = 16;
      function draw() {
        const w = strip.clientWidth || 300, hh = 58, d = Math.min(3, devicePixelRatio || 1); strip.width = w * d; strip.height = hh * d; const g = strip.getContext('2d'); g.scale(d, d); const X = v => PAD + u(v) * (w - PAD * 2), R = (a, b, c, y = 14, h = 36) => { g.fillStyle = c; const p = Math.min(X(a), X(b)); g.fillRect(p, y, Math.abs(X(b) - X(a)), h); };
        R(c0, c1, '#d9cdbb'); L.opens.forEach(o => R(o.from, o.to, o.k === 'windows' ? '#9cc7ee' : o.o && o.o.slide ? '#8fd0d8' : '#f2c08d'));
        const col = '#' + COLOR[kind].toString(16).padStart(6, '0'); g.globalAlpha = .4; R(sel[0], sel[1], col); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 2; const p = Math.min(X(sel[0]), X(sel[1])), wd = Math.abs(X(sel[1]) - X(sel[0])); g.strokeRect(p, 14, wd, 36);
        [p, p + wd].forEach(v => { g.fillStyle = col; g.beginPath(); g.roundRect(v - 7, 9, 14, 46, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(v - 1, 24, 2, 16); });
        if (wd > 70) { g.font = '700 14px "Noto Sans KR",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.strokeText(m2(sel[1] - sel[0]), p + wd / 2, 33); g.fillStyle = '#222'; g.fillText(m2(sel[1] - sel[0]), p + wd / 2, 33); }
      }
      let drag = null; const at = e => { const r = strip.getBoundingClientRect(), t = (e.clientX - r.left - PAD) / (r.width - PAD * 2); return flip ? c1 - t * (c1 - c0) : c0 + t * (c1 - c0); }, px = () => (c1 - c0) / Math.max(1, strip.clientWidth - PAD * 2);
      const snaps = [c0, c1].concat(...L.opens.map(o => [o.from, o.to])), snap = v => { const s = snaps.slice().sort((p, r) => Math.abs(p - v) - Math.abs(r - v))[0]; return Math.abs(s - v) < px() * 7 ? s : Math.round(v / 10) * 10; };
      strip.addEventListener('pointerdown', e => { e.preventDefault(); strip.setPointerCapture(e.pointerId); const v = at(e), d0 = Math.abs(v - sel[0]), d1 = Math.abs(v - sel[1]), near = 26 * px(), inside = v > sel[0] && v < sel[1]; drag = Math.min(d0, d1) < (inside ? Math.min(near, (sel[1] - sel[0]) / 3) : Infinity) ? { m: d0 < d1 ? 0 : 1 } : { m: 2, v, s: sel.slice() }; });
      strip.addEventListener('pointermove', e => {
        if (!drag) return; const v = at(e), min = MIN[kind || 'open'];
        if (drag.m === 2) { const len = drag.s[1] - drag.s[0]; let a = snap(drag.s[0] + v - drag.v); a = Math.min(c1 - len, Math.max(c0, a)); sel = [a, a + len]; }
        else if (drag.m === 0) sel = [Math.max(c0, Math.min(sel[1] - min, snap(v))), sel[1]]; else sel = [sel[0], Math.min(c1, Math.max(sel[0] + min, snap(v)))];
        width.value = Math.round(sel[1] - sel[0]); paint(); draw();
      });
      ['pointerup', 'pointercancel'].forEach(t => strip.addEventListener(t, () => { drag = null; })); const stop = e => { if (e.cancelable) e.preventDefault(); }; strip.addEventListener('touchstart', stop, { passive: false }); strip.addEventListener('touchmove', stop, { passive: false });
      width.addEventListener('input', () => { const w = +width.value; if (!(w >= 50)) return; const len = Math.min(c1 - c0, w), m = (sel[0] + sel[1]) / 2, s = Math.min(c1 - len, Math.max(c0, m - len / 2)); sel = [s, s + len].map(Math.round); paint(); draw(); });
      async function apply() {
        const s = Math.max(.05, Math.min(1.8, (+sill.value || 90) / 100)), opt = { sillM: s, bare }, test = JSON.parse(JSON.stringify(C.house)), why = put(test, L, sel[0], sel[1], kind, opt); if (why) return say(why);
        const both = kind === 'open' && jn && jn.box.checked, ki = both ? C.rooms.indexOf(keep) : -1, di = both ? C.rooms.indexOf(drop) : -1, line = L, where = same ? names[0] : out ? names.find(n => n !== '바깥') || '바깥벽' : names.join('·'), len = m2(sel[1] - sel[0]);
        no.disabled = go.disabled = true; go.textContent = '바꾸는 중이에요…';
        const txt = { open: `${where} 벽 ${len} 텄어요`, big: `${where} 통창 ${len} 넣었어요`, window: `${where} 창문 ${len} 넣었어요`, door: `${where} 문 ${len} 넣었어요`, slide: `${where} 중문 ${len} 달았어요`, wall: `${where} ${len} 벽으로 막았어요` }[kind];
        try { await C.commit({ note: [txt], mut: h => { put(h, line, sel[0], sel[1], kind, opt); if (both) join(h, ki, di); else if (kind === 'open' && a && b && !same && [a, b].some(r => r.name === '현관')) border(h, line, sel[0], sel[1]); } }); close(); }
        catch (e) { console.error(e); no.disabled = go.disabled = false; go.textContent = '이대로 바꾸기'; say('바꾸지 못했어요. 새로고침 후 다시 해 주세요.'); }
      }
      sync(); C.focus(...(L.hz ? [(L.sel[0] + L.sel[1]) / 2, L.c] : [L.c, (L.sel[0] + L.sel[1]) / 2]), card.offsetHeight); requestAnimationFrame(draw);
    }
    return { build, gate: p => { const g = gateFree(), r = g && C.roomAt(p[0], p[1]); return g && (r && r.name === '현관' && Math.hypot(p[0] - r.posMm[0], p[1] - r.posMm[1]) < 2500 || Math.hypot(...(g.hz ? [p[0] - mid([g.from, g.to]), p[1] - g.c] : [p[0] - g.c, p[1] - mid([g.from, g.to])])) < 1200) ? slideNow : null; }, building: () => !!B, grab, moving, release, goto, place, tap, close, hidePop, dig, digTap, digEnd, digging: () => !!marks, busy: () => !card.hidden };
  }
  const api = { start, lineAt, suggest, put, addSlide, gateOf, box4, border, join, piece, carve, usual, ends, settle, raise };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MirijipWalls = api;
})(typeof self !== 'undefined' ? self : this);
