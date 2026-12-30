// 미리쏙: 네이버부동산식 도면 읽기.
// 이 양식은 분양 팸플릿과 그리는 규칙이 달라서 따로 읽어요(2026-12-30 로빈 캡처로 확인).
//  - 벽은 두께 표시가 아니라 가는 검은 선(집 길이의 0.7% 안팎)이에요. 팸플릿용 규칙(벽 10cm 이상)으로는 문과 창을 하나도 못 찾았어요
//  - 문과 창은 벽 줄 안의 하얀 칸이고, 문은 옆에 하얀 부채꼴이 붙어요
//  - 바닥색이 방 종류를 알려줘요: 하늘색 욕실, 회색 체크 현관, 베이지 침실, 마루 거실·주방, 회색 창고
//  - 사선 하나는 붙박이장·신발장, X는 설비 공간이에요
//  - 치수 숫자는 치수선 위나 아래에 적혀 있고, 치수선 끝에 굵은 눈금이 있어요
// 이 양식이 아니거나 확실히 읽지 못하면 null을 돌려주고, 그러면 예전 방법으로 읽어요.
const MirijipSchematic = (() => {
  const E = MirijipAuto, WALL_MM = 150;   // 벽 두께는 도면에 없는 값이라 보통 아파트 안쪽 벽 두께로 세워요
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const over = (a, b, g = 0) => a[0] < b[2] + g && a[2] > b[0] - g && a[1] < b[3] + g && a[3] > b[1] - g;

  // ---------- 벽 ----------
  // 가는 벽 줄을 찾아요. t: 벽 줄의 굵기(픽셀), L: 집의 긴 변(픽셀)
  function lines(P) {
    const { W, H, gray, sat } = P; let m = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) m[i] = gray[i] < 90 && sat[i] < 60 ? 1 : 0;
    m = E.open(m, W, H, 5);
    const w = [], rs = E.rects(m, W, H, 20); let all = 0;
    for (const r of rs) { const a = r[2] - r[0], b = r[3] - r[1], D = Math.min(a, b), L = Math.max(a, b); if (L > D * 4) { w.push([D, L]); all += L; } }
    w.sort((a, b) => a[0] - b[0]); let c = 0, t = 0; for (const [D, L] of w) { c += L; if (c >= all / 2) { t = D; break; } } if (!t) return null;
    // 벽 줄에 이어지지 않은 작은 점(수전 표시)과 떨어진 줄(복도 난간)은 집이 아니에요
    const { lab, comps } = E.components(m, W, H), size = q => Math.max(q.x1 - q.x0, q.y1 - q.y0), big = comps.reduce((a, b) => a && a.n >= b.n ? a : b, null); if (!big) return null;
    const box = [big.x0, big.y0, big.x1, big.y1], used = new Set([big.id]), gap = Math.max(W, H) * .2;
    const lined = (c, b) => { const ox = Math.min(c.x1, b[2]) - Math.max(c.x0, b[0]), oy = Math.min(c.y1, b[3]) - Math.max(c.y0, b[1]); return Math.max(ox, oy) > 0; };
    for (let grew = true; grew;) { grew = false; for (const c of comps) { if (used.has(c.id) || size(c) < t * 1.6 || !lined(c, box) || !over([c.x0, c.y0, c.x1, c.y1], box, gap)) continue; if (!joined(P, m, [c.x0, c.y0, c.x1, c.y1], box, t)) continue; used.add(c.id); grew = true; box[0] = Math.min(box[0], c.x0); box[1] = Math.min(box[1], c.y0); box[2] = Math.max(box[2], c.x1); box[3] = Math.max(box[3], c.y1); } }
    for (let i = 0; i < m.length; i++) if (m[i] && !used.has(lab[i])) m[i] = 0;
    return { m, t, bb: box, L: Math.max(box[2] - box[0], box[3] - box[1]) };
  }
  // 떨어진 벽 덩어리가 집 안에 있거나, 문·창의 하얀 칸으로 집 벽에 이어지는지 봐요 (복도 건너 난간 줄은 사이가 넓은 종이예요)
  function joined(P, m, c, box, t) {
    if (c[0] >= box[0] - t && c[2] <= box[2] + t && c[1] >= box[1] - t && c[3] <= box[3] + t) return true;
    const gx = Math.max(c[0] - box[2], box[0] - c[2], 0), gy = Math.max(c[1] - box[3], box[1] - c[3], 0);
    if (Math.max(gx, gy) < t * 2) return true;
    // 사이가 색칠한 바닥이면 같은 집이에요
    const x0 = Math.max(0, Math.min(c[2], box[2]) - (gx ? 0 : Math.min(c[2], box[2]) - Math.max(c[0], box[0]))), y0 = Math.max(0, Math.min(c[3], box[3]) - (gy ? 0 : Math.min(c[3], box[3]) - Math.max(c[1], box[1])));
    const x1 = gx ? x0 + gx : Math.min(c[2], box[2]), y1 = gy ? y0 + gy : Math.min(c[3], box[3]); let n = 0, q = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = y * P.W + x; n++; if (P.sat[i] > 14) q++; }
    return n > 0 && q > n * .5;
  }
  // 이 양식인지: 벽이 가는 줄이고, 집 안이 색칠한 바닥이고, 벽 줄 안에 하얀 칸(문·창)이 여러 개예요
  function detect(plan) {
    const P = E.pixels(plan), q = lines(P); if (!q) return null;
    const { bb, t, L } = q; if (t / L > .0135 || L < 250) return null;
    let n = 0, col = 0; for (let y = bb[1]; y < bb[3]; y += 3) for (let x = bb[0]; x < bb[2]; x += 3) { const i = y * P.W + x; n++; if (P.sat[i] > 14 && P.mn[i] > 60) col++; }
    // 분양 팸플릿은 두꺼운 벽을 까맣게 채워 그려요. 벽 줄 굵기의 두 배가 넘게 까만 곳이 많으면 이 양식이 아니에요
    let ink = 0, fat = 0; { const o = E.open(q.m, P.W, P.H, Math.round(t * 2.2) + 1); for (let i = 0; i < o.length; i++) { ink += q.m[i]; fat += o[i]; } }
    const ops = gaps(P, q); if (window.MIRIJIP_DEBUG) MIRIJIP_DEBUG.schDetect = { t, L, fat: +(fat / (ink || 1)).toFixed(2), r: +(t / L).toFixed(4), col: +(col / n).toFixed(2), ops: ops.length };
    return col > n * .3 && ops.length >= 4 && fat < ink * .35 ? { t, L, bb } : null;
  }

  // ---------- 문과 창: 벽 줄 안의 하얀 칸 ----------
  function gaps(P, q) {
    const { W, H, mn, sat } = P, { m, t, bb, L } = q, res = [], at = (hz, a, c) => hz ? c * W + a : a * W + c;
    const max = L * .5, lo = Math.max(2, t * .55), hi = t * 1.7;
    const tryLine = (hz, c0, c1, e, dir) => {
      const lim = hz ? W : H, i0 = c0 + 1, i1 = Math.max(i0 + 1, c1 - 1); let a = e + dir, n = 0, white = 0, bad = 0, floor = 0;
      for (; a >= 0 && a < lim && n < max; a += dir, n++) {
        let w = 0, k = 0, f = 0, pure = 0; for (let c = i0; c < i1; c++) { const i = at(hz, a, c); if (m[i]) w++; else if (mn[i] >= 210 && sat[i] <= 20) { k++; if (mn[i] >= 239 && sat[i] <= 9) pure++; } else if (sat[i] > 45) f++; }
        if (w >= (i1 - i0) * .6) break;
        if (pure) white++; if (k >= (i1 - i0) * .45) bad = 0; else if (++bad > t * 2.4) return; if (f >= (i1 - i0) * .5 && ++floor > 4) return;   // 바닥색이 이어지면 문이 아니라 트인 통로예요
      }
      if (a < 0 || a >= lim || n >= max || n < t * 3 || white < n * .5) return;
      const r = hz ? (dir > 0 ? [e + 1, c0, a, c1] : [a + 1, c0, e, c1]) : (dir > 0 ? [c0, e + 1, c1, a] : [c0, a + 1, c1, e]);
      if (r[0] < bb[0] - 2 || r[1] < bb[1] - 2 || r[2] > bb[2] + 2 || r[3] > bb[3] + 2) return;
      const f = res.findIndex(o => over(o, r)); if (f < 0) res.push(r);
    };
    // 벽 끝 단면마다 봐요: 벽 줄이 끝나는 자리에서 굵기를 재고, 그 줄을 따라 건너편 벽까지 하얀 칸이 이어지는지
    for (const hz of [true, false]) {
      const A = hz ? W : H, C = hz ? H : W;
      for (let a = 0; a < A; a++) for (const dir of [1, -1]) {
        const b = a + dir; if (b < 0 || b >= A) continue;
        for (let c = 0; c < C;) {
          if (!m[at(hz, a, c)] || m[at(hz, b, c)]) { c++; continue; }
          const s = c; while (c < C && m[at(hz, a, c)] && !m[at(hz, b, c)]) c++;
          if (c - s < lo || c - s > hi) continue;
          // 옆으로 지나가는 벽의 겉면에 선이 닿아 볼록해진 곳은 벽 끝이 아니에요: 벽 굵기만큼 뒤로 가도 좁아야 해요
          const k = a - dir * Math.round(t * .8); if (k < 0 || k >= A || [s - 2, c + 1].some(v => v >= 0 && v < C && (m[at(hz, a, v)] || m[at(hz, k, v)]))) continue;
          tryLine(hz, s, c, dir > 0 ? a : a, dir);
        }
      }
    }
    return res;
  }
  // 모서리에 바로 붙은 문·창(벽 끝이 없는 곳): 하얀 칸 자체를 찾아 양 끝이 벽에 닿으면 문·창이에요
  function bars(P, q, have) {
    const { W, H, mn, sat } = P, { m, t, L } = q, w = new Uint8Array(W * H); for (let i = 0; i < w.length; i++) w[i] = !m[i] && mn[i] >= 232 && sat[i] <= 12 ? 1 : 0;
    const thick = [t * .4, t * 1.7], cs = E.components(w, W, H).comps.map(c => ({ r: [c.x0, c.y0, c.x1, c.y1], f: c.n / ((c.x1 - c.x0) * (c.y1 - c.y0)), n: c.n })).filter(c => { const D = Math.min(c.r[2] - c.r[0], c.r[3] - c.r[1]), Q = Math.max(c.r[2] - c.r[0], c.r[3] - c.r[1]); return D >= thick[0] && D <= thick[1] && Q >= t * 2.5 && Q < L * .5 && c.f > .8; });
    const hit = (x0, y0, x1, y1) => { let n = 0, k = 0; for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { n++; k += m[y * W + x]; } return n && k > n * .3; }, out = [], g = Math.round(t * .9), used = new Set();
    for (const c of cs) {
      if (used.has(c)) continue; const hz = c.r[2] - c.r[0] > c.r[3] - c.r[1], r = c.r.slice(), a = hz ? 0 : 1, b = 1 - a;
      for (let grew = true; grew;) { grew = false; for (const d of cs) if (d !== c && !used.has(d) && Math.min(r[b + 2], d.r[b + 2]) - Math.max(r[b], d.r[b]) > (r[b + 2] - r[b]) * .6 && d.r[a] < r[a + 2] + g && d.r[a + 2] > r[a] - g) { used.add(d); grew = true; r[a] = Math.min(r[a], d.r[a]); r[a + 2] = Math.max(r[a + 2], d.r[a + 2]); } }
      const e0 = hz ? hit(r[0] - g * 2, r[1], r[0], r[3]) : hit(r[0], r[1] - g * 2, r[2], r[1]), e1 = hz ? hit(r[2], r[1], r[2] + g * 2, r[3]) : hit(r[0], r[3], r[2], r[3] + g * 2);
      // 문·창은 벽 줄 안에 있으니 적어도 한쪽은 같은 줄로 벽이 이어져야 해요 (현관 체크무늬 가장자리의 하얀 띠는 아니에요)
      const f0 = Math.round(t * 1.7), f1 = Math.round(t * 2.6), run = hz ? hit(r[0] - f1, r[1], r[0] - f0, r[3]) || hit(r[2] + f0, r[1], r[2] + f1, r[3]) : hit(r[0], r[1] - f1, r[2], r[1] - f0) || hit(r[0], r[3] + f0, r[2], r[3] + f1); if (!run) continue;
      // 벽 옆에 나란히 붙은 밝은 띠는 문·창이 아니에요
      const along = [-1, 1].some(d => { let n = 0, k = 0; for (let v = r[a]; v < r[a + 2]; v++) { n++; for (let z = 1; z <= 3; z++) { const o = d < 0 ? r[b] - z : r[b + 2] - 1 + z, x = hz ? v : o, y = hz ? o : v; if (x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]) { k++; break; } } } return k > n * .5; });
      if (!along && e0 && e1 && !have.concat(out).some(o => over(o, r, 2))) out.push(r);
    }
    return out;
  }

  // 집 바깥: 벽 상자 밖은 모두 바깥이고, 상자 안은 바깥에서 하얀 종이로 이어진 곳만 바깥이에요 (치수선이 종이를 칸칸이 막아도 괜찮게)
  function around(P, bar, bb) {
    const { W, H, mn, sat } = P, o = new Uint8Array(W * H), st = [], ok = i => !o[i] && !bar[i] && mn[i] >= 236 && sat[i] <= 10;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < bb[0] || x >= bb[2] || y < bb[1] || y >= bb[3]) o[y * W + x] = 1;
    const push = i => { if (ok(i)) { o[i] = 1; st.push(i); } };
    for (let x = bb[0]; x < bb[2]; x++) { push(bb[1] * W + x); push((bb[3] - 1) * W + x); } for (let y = bb[1]; y < bb[3]; y++) { push(y * W + bb[0]); push(y * W + bb[2] - 1); }
    while (st.length) { const p = st.pop(); push(p - 1); push(p + 1); push(p - W); push(p + W); }
    return o;
  }

  // ---------- 전체 읽기 ----------
  // mm: 1픽셀이 몇 mm인지. 돌려주는 모양은 MirijipAuto.analyze와 같고, sch에 이 양식에서만 아는 것을 담아요
  function analyze(plan, mm) {
    const P = E.pixels(plan), q = lines(P); if (!q) return null;
    const { W, H, mn, sat, gray, warm } = P, { m, t } = q, px = v => v / mm;
    const g0 = gaps(P, q), rects = g0.concat(bars(P, q, g0)).filter(r => { const l = Math.max(r[2] - r[0], r[3] - r[1]) * mm; return l >= 500 && l <= 5200; }); if (rects.length < 3) return null;
    // 굵은 방 이름 글자는 벽이 아니에요: 짧게 떨어진 덩어리는 문·창에 붙어 있을 때만 벽(기둥)으로 남겨요
    { const c = E.components(m, W, H), drop = new Set(c.comps.filter(k => Math.max(k.x1 - k.x0, k.y1 - k.y0) < t * 7 && !rects.some(r => over(r, [k.x0, k.y0, k.x1, k.y1], 3))).map(k => k.id)); if (drop.size) for (let i = 0; i < m.length; i++) if (drop.has(c.lab[i])) m[i] = 0; }
    const bar = m.slice(); for (const r of rects) for (let y = r[1]; y < r[3]; y++) bar.fill(1, y * W + r[0], y * W + r[2]);
    const out = around(P, bar, q.bb); E.reclaim(P, bar, out, mm); const isOut = (x, y) => x < 0 || y < 0 || x >= W || y >= H || !!out[(y | 0) * W + (x | 0)];
    // 하얀 칸 옆에 부채꼴(문짝)이 붙어 있으면 문, 없으면 창이에요
    const opens = [], leaf = new Uint8Array(W * H);
    const white = new Uint8Array(W * H); for (let i = 0; i < white.length; i++) white[i] = !bar[i] && mn[i] >= 236 && sat[i] <= 9 ? 1 : 0;
    const wc = E.components(white, W, H);
    for (const r of rects) {
      const hz = r[2] - r[0] > r[3] - r[1], len = hz ? r[2] - r[0] : r[3] - r[1], T = hz ? r[3] - r[1] : r[2] - r[0], side = [-1, 1].map(d => {
        const e = d < 0 ? (hz ? r[1] : r[0]) : (hz ? r[3] : r[2]) - 1, depth = Math.round(len * .55), a0 = hz ? r[0] : r[1]; let o = 0, n = 0, dk = 0; const ids = {};
        for (let k = 2; k < depth; k++) for (let a = a0; a < a0 + len; a++) { const x = hz ? a : e + d * k, y = hz ? e + d * k : a; if (x < 0 || y < 0 || x >= W || y >= H) { o++; n++; continue; } const i = y * W + x; n++; if (out[i]) o++; if (gray[i] < 170 && sat[i] < 40 && !m[i]) dk++; if (wc.lab[i]) ids[wc.lab[i]] = (ids[wc.lab[i]] || 0) + 1; }
        // 문짝: 문 폭 안팎 크기의 하얀 조각이 칸 바로 옆에 붙어 있어요
        const big = Object.entries(ids).map(([id, c]) => ({ c: wc.comps[id - 1], n: c })).filter(b => { const w = b.c.x1 - b.c.x0, h = b.c.y1 - b.c.y0; return w < len * 1.35 + T && h < len * 1.35 + T && b.n > len * depth * .035 && Math.min(w, h) > len * .12; });
        return { out: o > n * .5, leaf: big, dk: dk / n, d };
      });
      const ext = side.some(s => s.out), inn = side.filter(s => !s.out); let kind;
      if (ext) kind = len * mm >= 450 && len * mm <= 1450 && side.some(s => s.out && s.dk > .02) ? 'entry' : 'window';
      else kind = len * mm < 1700 && inn.some(s => s.leaf.length || s.dk > .06) ? 'door' : 'window';   // 발코니 타일 줄(.04 아래)은 문짝이 아니에요
      if (kind === 'door') for (const s of inn) for (const b of s.leaf) for (let y = b.c.y0; y < b.c.y1; y++) for (let x = b.c.x0; x < b.c.x1; x++) if (wc.lab[y * W + x] === b.c.id) leaf[y * W + x] = 1;
      opens.push({ rect: r, kind, lenMm: len * mm, side });
    }
    // ---------- 방 바닥색 ----------
    const free = new Uint8Array(W * H); for (let i = 0; i < free.length; i++) free[i] = !bar[i] && !out[i] ? 1 : 0;
    const { lab, comps } = E.components(free, W, H), regs = [], A2 = mm * mm / 1e6;
    for (const c of comps) {
      if (c.n * A2 < .08) continue;
      const col = { blue: 0, white: 0, gray: 0, wood: 0, cream: 0, beige: 0 }; let n = 0;
      for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) { const i = y * W + x; if (lab[i] !== c.id || leaf[i] || mn[i] < 70) continue; n++;
        if (sat[i] <= 7) { if (mn[i] >= 242) col.white++; else if (mn[i] >= 190) col.gray++; } else if (warm[i] <= -6 && mn[i] > 190) col.blue++; else if (warm[i] > 62) col.wood++; else if (mn[i] >= 212 && warm[i] > 6 && warm[i] < 34) col.cream++; else if (warm[i] > 20) col.beige++; }
      const f = Object.fromEntries(Object.entries(col).map(([k, v]) => [k, v / (n || 1)]));
      let kind = f.blue > .22 ? 'bath' : f.wood > .35 ? 'wood' : f.cream > .5 ? 'tile' : f.beige + f.cream + f.wood > .5 ? 'bed' : f.gray > .55 ? 'store' : f.white > .5 ? 'blank' : 'etc';
      regs.push({ id: c.id, box: [c.x0, c.y0, c.x1, c.y1], n: c.n, m2: c.n * A2, kind, f });
    }
    if (window.MIRIJIP_DEBUG) MIRIJIP_DEBUG.sch = { t, opens: opens.map(o => [o.kind, ...o.rect, Math.round(o.lenMm), o.side.map(s => [s.out, s.leaf.length, +s.dk.toFixed(3)])]), regs: regs.map(r => [r.kind, ...r.box, +r.m2.toFixed(2), JSON.stringify(Object.fromEntries(Object.entries(r.f).filter(([, v]) => v > .05).map(([k, v]) => [k, +v.toFixed(2)])))]) };
    const A = { P, wall: m, bb: q.bb, out, opens, fx: [], sch: { t, regs, lab, splits: [], hall: null } };
    things(A, bar, leaf, mm);
    widen(A, mm); thicken(A, mm);
    // 믿을 수 있는지: 색칠한 방이 대부분 벽으로 닫혀 있어야 해요
    if (regs.filter(r => r.m2 > 1.5 && r.kind !== 'blank').length < 3) return null;
    return A;
  }

  // ---------- 바닥이 아닌 그림: 조리대, 붙박이장, 신발장, 현관 바닥, 설비 공간, 욕실 설비 ----------
  function things(A, bar, leaf, mm) {
    const { P, wall, out, opens, sch } = A, { W, H, mn, sat, gray } = P, { lab, regs } = sch, px = v => v / mm, dbg = window.MIRIJIP_DEBUG ? (MIRIJIP_DEBUG.schFx = []) : null;
    // 문짝 그림은 둘레 선까지 넓혀서 빼요
    const lf = E.grow(leaf, W, H, 2), ink = i => gray[i] < 185 && sat[i] < 45;
    const touch = (r, d = px(130)) => { const s = {}, frac = (x0, y0, x1, y1, dx, dy) => { let n = 0, k = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { n++; for (let g = 0; g < d; g++) { const X = x + dx * g, Y = y + dy * g; if (X < 0 || Y < 0 || X >= W || Y >= H || bar[Y * W + X]) { k++; break; } } } return n ? k / n : 0; }; const [a, b, c, e] = r.map(Math.round); s.l = frac(a, b, a + 1, e, -1, 0); s.r = frac(c - 1, b, c, e, 1, 0); s.t = frac(a, b, c, b + 1, 0, -1); s.b = frac(a, e - 1, c, e, 0, 1); return s; };
    const mmOf = r => [(r[2] - r[0]) * mm, (r[3] - r[1]) * mm];
    // 그림 안의 까만 점(수전)
    const dots = []; { const d = new Uint8Array(W * H); for (let i = 0; i < d.length; i++) d[i] = gray[i] < 90 && !wall[i] && !out[i] ? 1 : 0; const o = E.open(d, W, H, 5); for (const c of E.components(o, W, H).comps) { const w = c.x1 - c.x0, h = c.y1 - c.y0; if (Math.max(w, h) * mm < 190 && Math.min(w, h) > Math.max(w, h) * .6) dots.push([(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2]); } }
    const dotIn = (r, g = 0) => dots.find(d => d[0] > r[0] - g && d[0] < r[2] + g && d[1] > r[1] - g && d[1] < r[3] + g);
    for (const R of regs) {
      const at = (x, y) => lab[y * W + x] === R.id;
      if (R.kind === 'blank' || (R.kind === 'etc' && R.m2 < 2)) { if (R.m2 < 3.5) { A.fx.push({ kind: 'shaft', rect: R.box.slice(), parts: [R.box.slice()], tone: 'light', sure: true }); R.shaft = true; } continue; }
      if (R.kind === 'store') continue;
      // 색기 없는 밝은 곳 = 바닥이 아닌 그림. 선으로 나뉜 칸마다 따로 봐요
      let m = new Uint8Array(W * H); for (let y = R.box[1]; y < R.box[3]; y++) for (let x = R.box[0]; x < R.box[2]; x++) { const i = y * W + x; if (at(x, y) && !lf[i] && mn[i] >= 196 && sat[i] <= 9) m[i] = 1; }
      // 바닥색이 살짝 비친 가는 틈은 잇고, 까만 선은 그대로 칸막이로 남겨요
      { const q = E.close(m, W, H, 5); for (let i = 0; i < m.length; i++) if (q[i] && !m[i] && mn[i] >= 205 && lab[i] === R.id) m[i] = 1; }
      const cs = E.components(m, W, H).comps.filter(c => c.n * mm * mm > 9000).map(c => ({ r: [c.x0, c.y0, c.x1, c.y1], n: c.n }));
      if (R.kind === 'bath') { bath(A, R, bar, lf, dots, mm, touch, cs); continue; }
      // 사선으로 나뉜 두 세모는 한 칸이에요: 상자가 많이 겹치면 합쳐요
      const box = []; for (const c of cs.sort((a, b) => b.n - a.n)) { const ar = r => (r[2] - r[0]) * (r[3] - r[1]), hit = box.find(b => { const x = Math.min(b.r[2], c.r[2]) - Math.max(b.r[0], c.r[0]), y = Math.min(b.r[3], c.r[3]) - Math.max(b.r[1], c.r[1]); return x > 0 && y > 0 && x * y > .5 * Math.min(ar(b.r), ar(c.r)); }); if (hit) { hit.in.push(c); hit.n += c.n; hit.r = [Math.min(hit.r[0], c.r[0]), Math.min(hit.r[1], c.r[1]), Math.max(hit.r[2], c.r[2]), Math.max(hit.r[3], c.r[3])]; } else box.push({ r: c.r.slice(), n: c.n, in: [] }); }
      for (const b of box) {
        const [w, h] = mmOf(b.r), L = Math.max(w, h), D = Math.min(w, h), fill = b.n * mm * mm / (w * h), s = touch(b.r); if (L < 450 || D < 180) continue;
        let g = 0, n = 0; for (let y = b.r[1]; y < b.r[3]; y++) for (let x = b.r[0]; x < b.r[2]; x++) { const i = y * W + x; if (!at(x, y)) continue; n++; if (sat[i] <= 7 && mn[i] >= 200 && mn[i] < 243) g++; }
        const near = Math.max(s.l, s.r, s.t, s.b), dg = diag(P, b.r, ink); if (dbg) dbg.push([R.kind, ...b.r, Math.round(w), Math.round(h), +fill.toFixed(2), 'g' + (g / n).toFixed(2), 'diag' + dg, 'near' + near.toFixed(2), b.in.length]);
        const gate = g > n * .2 && D > 650 && opens.find(o => o.side.some(s => s.out) && o.lenMm < 1450 && over(o.rect, b.r, px(500)));
        if (gate) { gate.kind = 'entry'; sch.hall = { rect: b.r, reg: R.id }; continue; }   // 회색 체크 = 현관 바닥
        if (dg === 2) { A.fx.push({ kind: 'shaft', rect: b.r, parts: [b.r], tone: 'light', sure: true }); continue; }
        if (dg === 1) { A.fx.push({ kind: 'cabinet', rect: b.r, parts: [b.r], tone: 'light', sure: true }); continue; }
        if (near < .5 || D > 1300 && fill < .5) continue;
        // 조리대: 마루방의 벽에 붙은 하얀 칸. ㄱ자면 네모 둘로 나눠요
        const icons = b.in.filter(c => Math.max(...mmOf(c.r)) > 90).length, by = A.fx.some(f => f.kind === 'counter' && over(f.rect, b.r, px(120)));
        if (R.kind === 'wood' && D >= 380 && (L >= 1100 || L >= 500 && (by || icons > 1))) {
          let parts = [b.r]; if (fill < .72 && D > 900) { const sub = new Uint8Array(W * H); for (let y = b.r[1]; y < b.r[3]; y++) for (let x = b.r[0]; x < b.r[2]; x++) { const i = y * W + x; if (at(x, y) && !lf[i] && (sat[i] <= 9 || ink(i))) sub[i] = 1; } parts = E.wallRects(E.open(E.close(sub, W, H, 7), W, H, Math.round(px(330)) | 1), W, H, Math.round(px(330))); if (!parts.length) parts = [b.r]; }
          const f = { kind: 'counter', rect: b.r, parts, tone: 'light', sure: true }, d = dotIn(b.r), ic = b.in.map(c => c.r).filter(r => Math.max(...mmOf(r)) > 250 && Math.max(...mmOf(r)) < 1000);
          const hz = b.r[2] - b.r[0] >= b.r[3] - b.r[1], mid = r => +(hz ? ((r[0] + r[2]) / 2 - b.r[0]) / (b.r[2] - b.r[0]) : ((r[1] + r[3]) / 2 - b.r[1]) / (b.r[3] - b.r[1])).toFixed(3), sk = d && (ic.find(r => d[0] > r[0] - 4 && d[0] < r[2] + 4 && d[1] > r[1] - 4 && d[1] < r[3] + 4)); f.sink = sk ? mid(sk) : d ? mid([d[0], d[1], d[0], d[1]]) : null;   // 긴 변을 따라 어디쯤인지(0~1)
          const hb = ic.filter(r => r !== sk && !(sk && over(r, sk))).sort((p, q) => (q[2] - q[0]) * (q[3] - q[1]) - (p[2] - p[0]) * (p[3] - p[1]))[0]; f.hob = hb ? mid(hb) : null;
          A.fx.push(f); continue;
        }
        if (L >= 700 && D >= 250 && D <= 900 && fill > .6) A.fx.push({ kind: 'cabinet', rect: b.r, parts: [b.r], tone: 'light', sure: true });
      }
    }
    // 조리대가 여럿이면 개수대가 그려진 것만 조리대이고 나머지는 장이에요
    const ct = A.fx.filter(f => f.kind === 'counter'); if (ct.some(f => f.sink != null)) ct.filter(f => f.sink == null && f.hob == null && !ct.some(q => q !== f && (q.sink != null || q.hob != null) && over(q.rect, f.rect, px(120)))).forEach(f => { f.kind = 'cabinet'; });
    // 현관 바닥과 마루의 경계: 벽 없이 나뉜 곳이라 넓이와 바닥 그림만 나눠요
    if (sch.hall) {
      const r = sch.hall.rect, fxs = A.fx.filter(f => f.kind === 'cabinet' && over(f.rect, r, px(80))), s = touch(r, px(60)), blocked = (k) => { const e = { l: [r[0] - px(100), r[1], r[0], r[3]], r: [r[2], r[1], r[2] + px(100), r[3]], t: [r[0], r[1] - px(100), r[2], r[1]], b: [r[0], r[3], r[2], r[3] + px(100)] }[k]; return s[k] > .5 || fxs.some(f => over(f.rect, e) && ((k === 'l' || k === 'r') ? Math.min(f.rect[3], r[3]) - Math.max(f.rect[1], r[1]) > (r[3] - r[1]) * .5 : Math.min(f.rect[2], r[2]) - Math.max(f.rect[0], r[0]) > (r[2] - r[0]) * .5)); };
      const T = Math.max(2, Math.round(px(30))), far = (x, y, dx, dy) => { let k = 0; while (k < px(1500) && x >= 0 && y >= 0 && x < W && y < H && !bar[Math.round(y) * W + Math.round(x)]) { x += dx; y += dy; k++; } return k < px(1500) ? k : 0; };
      for (const k of ['l', 'r', 't', 'b']) { if (blocked(k)) continue; const v = k === 'l' || k === 'r', e = { l: r[0], r: r[2], t: r[1], b: r[3] }[k], inn = k === 'l' || k === 't' ? e + 2 : e - 3;
        // 경계선은 신발장 옆까지 이어 벽에 닿게 해요
        const a = v ? r[1] - far(inn, r[1], 0, -1) : r[0] - far(r[0], inn, -1, 0), b = v ? r[3] + far(inn, r[3] - 1, 0, 1) : r[2] + far(r[2] - 1, inn, 1, 0); sch.splits.push(v ? [e - T, a, e + T, b] : [a, e - T, b, e + T]); }
    }
  }
  // 칸 안의 사선: 1 = 사선 하나(붙박이장·신발장), 2 = X(설비 공간), 0 = 없음
  function diag(P, r, ink) {
    const { W } = P, w = r[2] - r[0], h = r[3] - r[1], hz = w >= h, N = hz ? w : h, M = hz ? h : w, one = [], two = []; if (M < 8) return 0;
    for (let a = 3; a < N - 3; a++) {
      const runs = []; let s = -1; for (let b = 2; b <= M - 2; b++) { const i = b < M - 2 ? (hz ? (r[1] + b) * W + r[0] + a : (r[1] + a) * W + r[0] + b) : -1, k = i >= 0 && ink(i); if (k && s < 0) s = b; if (!k && s >= 0) { runs.push((s + b - 1) / 2); s = -1; } }
      if (runs.length === 1) one.push([a, runs[0]]); else if (runs.length === 2) two.push([a, runs[0] + runs[1]]);
    }
    const fit = q => { const n = q.length, mx = q.reduce((a, p) => a + p[0], 0) / n, my = q.reduce((a, p) => a + p[1], 0) / n; let xy = 0, xx = 0; for (const [x, y] of q) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; } const k = xy / (xx || 1), bad = q.filter(([x, y]) => Math.abs(my + k * (x - mx) - y) > Math.max(2.5, M * .08)).length; return { k: k * N / M, ok: bad < n * .12 }; };
    if (two.length > N * .45) { const f = fit(two); if (f.ok && Math.abs(f.k) < .3) return 2; }
    if (one.length > N * .55) { const f = fit(one); if (f.ok && Math.abs(f.k) > .6) return 1; }
    return 0;
  }
  // 욕실: 하늘색 바닥 위의 하얀 그림을 욕조, 선반(젠다이), 변기, 세면대로 나눠요
  function bath(A, R, bar, lf, dots, mm, touch, cs) {
    const { P, wall } = A, { W, H, sat, gray, warm, mn } = P, lab = A.sch.lab, px = v => v / mm, [X0, Y0, X1, Y1] = R.box, w = X1 - X0, h = Y1 - Y0, dbg = window.MIRIJIP_DEBUG && MIRIJIP_DEBUG.schFx, sz = r => [(r[2] - r[0]) * mm, (r[3] - r[1]) * mm];
    // 욕조: 끝이 둥근 긴 네모
    const tub = cs.map(c => ({ c, s: sz(c.r) })).filter(q => { const L = Math.max(...q.s), D = Math.min(...q.s); return L >= 850 && L <= 1800 && D >= 300 && D <= 850 && L / D > 1.6 && q.c.n > (q.c.r[2] - q.c.r[0]) * (q.c.r[3] - q.c.r[1]) * .8; }).sort((a, b) => b.c.n - a.c.n);
    let tb = null;
    if (tub.length) {   // 욕조를 둘러싼 턱까지 넓혀요: 하늘색 바닥이나 벽을 만날 때까지
      const r = tub[0].c.r.slice(), lim = Math.round(px(330)), ok = (x0, y0, x1, y1) => { let n = 0, k = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; n++; if (!bar[i] && warm[i] > -6 && !lf[i]) k++; } return n && k > n * .85; };
      for (const [i, d] of [[0, -1], [2, 1], [1, -1], [3, 1]]) for (let k = 0; k < lim; k++) { const q = r.slice(); q[i] += d; const s = i === 0 ? [q[0], r[1], r[0], r[3]] : i === 2 ? [r[2], r[1], q[2], r[3]] : i === 1 ? [r[0], q[1], r[2], r[1]] : [r[0], r[3], r[2], q[3]]; if (!ok(...s)) break; r[i] = q[i]; }
      tb = r; A.fx.push({ kind: 'tub', rect: r, parts: [r], tone: 'light', sure: true });
    }
    // 바닥이 아닌 곳에서 욕조와 문짝을 빼요
    let u = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x + X0, Y = y + Y0, i = Y * W + X; if (lab[i] !== R.id || lf[i] || (tb && X >= tb[0] - 2 && X < tb[2] + 2 && Y >= tb[1] - 2 && Y < tb[3] + 2)) continue; if (warm[i] > -5 || gray[i] < 150) u[y * w + x] = 1; }
    u = E.open(E.close(u, w, h, 5), w, h, Math.max(3, Math.round(px(90)) | 1));
    // 벽을 따라 낸 얕은 선반(깊이 38cm 아래)은 빼고, 거기서 튀어나온 것만 봐요
    const strips = E.wallRects(u, w, h, Math.round(px(110))).map(r => [r[0] + X0, r[1] + Y0, r[2] + X0, r[3] + Y0]).filter(r => { const [a, b] = sz(r), L = Math.max(a, b), D = Math.min(a, b); if (D > 380 || L < 800) return false; const s = touch(r); return a > b ? Math.max(s.t, s.b) > .6 : Math.max(s.l, s.r) > .6; });
    const v = u.slice(); for (const r of strips) for (let y = r[1]; y < r[3]; y++) v.fill(0, (y - Y0) * w + r[0] - X0, (y - Y0) * w + r[2] - X0);
    const got = [];
    for (const c of E.components(v, w, h).comps) {
      const r = [c.x0 + X0, c.y0 + Y0, c.x1 + X0, c.y1 + Y0], [a, b] = sz(r); if (Math.max(a, b) < 180 || Math.max(a, b) > 1000 || Math.min(a, b) < 120) continue;
      const st = strips.find(s => over(s, r, 2)); let back;
      if (st) { const hz = st[2] - st[0] > st[3] - st[1], s = touch(st); back = hz ? (s.t > s.b ? 't' : 'b') : (s.l > s.r ? 'l' : 'r'); }
      else { const s = touch(r, px(260)); back = Object.keys(s).reduce((p, q) => s[p] >= s[q] ? p : q); if (s[back] < .4) continue; }
      const hz = back === 'l' || back === 'r', edge = st ? { l: st[0], r: st[2], t: st[1], b: st[3] }[back] : null, q = r.slice();
      if (edge != null) q[{ l: 0, r: 2, t: 1, b: 3 }[back]] = edge;
      const along = hz ? b : a, deep = hz ? sz(q)[0] : sz(q)[1], g = px(60), dot = dots.some(d => d[0] > q[0] - g && d[0] < q[2] + g && d[1] > q[1] - g && d[1] < q[3] + g);
      got.push({ q, back, along, deep, dot, hz }); if (dbg) dbg.push(['bath', ...q.map(Math.round), back, Math.round(along), Math.round(deep), dot]);
    }
    // 까만 점(수전)이 있으면 세면대, 없고 길쭉하면 변기예요
    for (const g of got) g.kind = g.dot ? 'basin' : g.deep / g.along > 1.35 ? 'toilet' : 'basin';
    if (got.length > 1 && !got.some(g => g.kind === 'toilet')) got.filter(g => !g.dot).sort((a, b) => b.deep / b.along - a.deep / a.along).slice(0, 1).forEach(g => { g.kind = 'toilet'; });
    for (const g of got) {   // 기호는 실제보다 작게 그려져 있어요: 등을 댄 벽과 가운데 자리는 그대로 두고 실제 크기로 맞춰요
      const want = g.kind === 'toilet' ? [400, 680] : [Math.max(520, Math.min(700, g.along)), 480], q = g.q, c = g.hz ? (q[1] + q[3]) / 2 : (q[0] + q[2]) / 2, s = px(want[0]) / 2, d = px(want[1]);
      const r = g.back === 'l' ? [q[0], c - s, q[0] + d, c + s] : g.back === 'r' ? [q[2] - d, c - s, q[2], c + s] : g.back === 't' ? [c - s, q[1], c + s, q[1] + d] : [c - s, q[3] - d, c + s, q[3]];
      const f = { kind: g.kind, rect: r.map(Math.round), tone: 'light', back: g.back, sure: true }; f.parts = [f.rect]; A.fx.push(f);
    }
  }
  // 문 기호는 실제보다 좁게(약 55cm) 그려져 있어요. 옆 벽이 이어지는 만큼 실제 문 폭까지 양쪽으로 넓혀요
  function widen(A, mm) {
    const { P, wall, opens, sch } = A, { W, H } = P, t = sch.t, g = Math.round((WALL_MM / mm + 60 / mm) / 2 + 2);
    for (const o of opens) {
      if (o.kind === 'window') continue; const r = o.rect, hz = r[2] - r[0] > r[3] - r[1], a = hz ? 0 : 1, b = 1 - a, want = (o.kind === 'entry' ? 950 : 800) / mm + 2 * Math.max(0, (WALL_MM / mm - t) / 2); let need = want - (r[a + 2] - r[a]); if (need <= 0) continue;
      const at = (u, v) => { const x = hz ? u : v, y = hz ? v : u; return x >= 0 && y >= 0 && x < W && y < H && wall[y * W + x]; }, c = Math.round((r[b] + r[b + 2]) / 2);
      // 이 자리가 벽 줄이고, 조금 더 가도 벽이고, 옆으로 꺾이는 벽이 없을 때만
      const ok = (u, d) => at(u, c) && at(u + d * g, c) && !at(u + d * g, c - t * 2) && !at(u + d * g, c + t * 2);
      const room = d => { let n = 0; const e = d < 0 ? r[a] - 1 : r[a + 2]; while (n < need && ok(e + d * n, d)) n++; return n; }, L = room(-1), R = room(1);
      let l = Math.min(L, need / 2), q = Math.min(R, need - l); l = Math.min(L, need - q); r[a] = Math.round(r[a] - l); r[a + 2] = Math.round(r[a + 2] + q); o.lenMm = (r[a + 2] - r[a]) * mm;
      for (let y = r[1]; y < r[3]; y++) wall.fill(0, y * W + r[0], y * W + r[2]);
    }
  }
  // 벽 줄을 실제 벽 두께로 넓혀요. 문·창도 같은 두께로, 그만큼 벽에 닿은 설비는 조금 물러나게 해요
  function thicken(A, mm) {
    const { P, opens, bb } = A, { W, H } = P, r = Math.max(0, Math.round((WALL_MM / mm - A.sch.t) / 2)); A.sch.grow = r; if (!r) return;
    A.wall = E.grow(A.wall, W, H, r); A.bb = [Math.max(0, bb[0] - r), Math.max(0, bb[1] - r), Math.min(W, bb[2] + r), Math.min(H, bb[3] + r)];
    for (const o of opens) { const q = o.rect, hz = q[2] - q[0] > q[3] - q[1]; o.rect = hz ? [q[0] + r, q[1] - r, q[2] - r, q[3] + r] : [q[0] - r, q[1] + r, q[2] + r, q[3] - r]; for (let y = o.rect[1]; y < o.rect[3]; y++) A.wall.fill(0, y * W + o.rect[0], y * W + o.rect[2]); }
    for (let i = 0; i < A.out.length; i++) if (A.wall[i]) A.out[i] = 0;
    const solid = (x0, y0, x1, y1) => { let n = 0, k = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; n++; const i = y * W + x; k += A.wall[i] || opens.some(o => x >= o.rect[0] && x < o.rect[2] && y >= o.rect[1] && y < o.rect[3]) ? 1 : 0; } return n && k > n * .4; };
    // 벽 속으로 들어간 만큼 줄이고, 벽과 1~2픽셀 뜬 곳은 붙여요
    const trim = q => { const a = q.slice(); for (const [e, d] of [[0, 1], [1, 1], [2, -1], [3, -1]]) { const row = v => e === 0 ? [v, a[1], v + 1, a[3]] : e === 2 ? [v - 1, a[1], v, a[3]] : e === 1 ? [a[0], v, a[2], v + 1] : [a[0], v - 1, a[2], v]; let k = 0; while (k++ < r * 3 + 4 && solid(...row(a[e]))) a[e] += d; for (let g = 1; g <= 4; g++) if (solid(...row(a[e] - d * g))) { a[e] -= d * (g - 1); break; } } return a; };
    for (const f of A.fx) { if (f.kind === 'shaft') continue; f.rect = trim(f.rect); f.parts = f.parts.length === 1 ? [f.rect] : f.parts.map(trim); }
  }

  // ---------- 방 이름 ----------
  // ocr: 읽은 이름, words: 읽은 단어들(넓이 숫자를 찾아요). 이름이 없는 칸은 바닥색으로 정해요.
  // 돌려주는 이름은 MirijipAuto.rooms에 그대로 넣어요
  function names(A, ocr, mm) {
    const { regs, lab, hall } = A.sch, W = A.P.W, at = r => regs.find(q => q.id === lab[(r.y | 0) * W + (r.x | 0)]);
    let res = ocr.filter(r => { const q = at(r); if (!q || q.shaft) return false; if (r.raw && !E.exactRoom(r.raw) && r.conf < 60) return false;
      if (q.kind === 'bath') return /욕실|화장실|샤워|파우더/.test(r.name); if (q.kind === 'bed') return !/욕실|화장실|현관|발코니|^실\d?$/.test(r.name); return true; }).map(r => ({ ...r }));
    // '주방 및 식당'은 한 이름이에요: 나란히 따로 읽혔으면 합쳐요
    for (const a of res) for (const b of res) if (!b.gone && !a.gone && a.name === '주방' && b.name === '식당' && Math.abs(a.y - b.y) * mm < 350 && Math.abs(a.x - b.x) * mm < 1600) { a.name = '주방/식당'; a.raw = a.name; a.x = (a.x + b.x) / 2; b.gone = true; } res = res.filter(r => !r.gone);
    const has = q => res.some(r => at(r) === q), mid = q => { const p = spot(A, q); return { x: p[0], y: p[1] }; };
    for (const q of regs) {
      if (has(q) || q.shaft || q.m2 < .8) continue;
      const door = A.opens.filter(o => o.kind === 'door' && over(o.rect, q.box, 4)), toKit = A.fx.some(f => f.kind === 'counter' && over(f.rect, q.box, 900 / mm)), name = q.kind === 'bath' ? '욕실' : q.kind === 'bed' && q.m2 >= 4.5 ? '침실' : q.kind === 'tile' ? (toKit && q.m2 < 6 ? '다용도실' : '발코니') : q.kind === 'store' ? (door.length && q.m2 < 1.6 ? null : '창고') : null;
      if (name) res.push({ name, ...mid(q), conf: 99, pass: '바닥색', color: q.kind !== 'bath' });
    }
    // 마루방에서 주방만 읽었으면 나머지 넓은 쪽이 거실이에요
    for (const q of regs) { const mine = res.filter(r => at(r) === q); if (q.kind === 'wood' && q.m2 > 13 && mine.length && mine.every(r => /주방|식당/.test(r.name)) && !res.some(r => /거실/.test(r.name))) { const p = spot(A, q, mine.concat(hall && hall.reg === q.id ? [{ x: (hall.rect[0] + hall.rect[2]) / 2, y: (hall.rect[1] + hall.rect[3]) / 2 }] : []), 2300 / mm); if (p) res.push({ name: '거실', x: p[0], y: p[1], conf: 99, pass: '바닥색', color: true }); } }
    if (hall && !res.some(r => r.name === '현관')) { const r = hall.rect; res.push({ name: '현관', x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, conf: 99, pass: '바닥색' }); }
    return res;
  }
  // 칸에서 벽과 그림에서 가장 멀리 떨어진 자리
  function spot(A, q, avoid, far) {
    const { W } = A.P, lab = A.sch.lab, w = q.box[2] - q.box[0], h = q.box[3] - q.box[1], D = new Int32Array((w + 2) * (h + 2)), at = (x, y) => (y + 1) * (w + 2) + x + 1; let b = 0, p = avoid ? null : [(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2];
    const free = (x, y) => { const X = x + q.box[0], Y = y + q.box[1]; return lab[Y * W + X] === q.id && !A.wall[Y * W + X] && !A.fx.some(f => X >= f.rect[0] && X < f.rect[2] && Y >= f.rect[1] && Y < f.rect[3]); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) D[at(x, y)] = free(x, y) ? Math.min(D[at(x - 1, y)], D[at(x, y - 1)], D[at(x - 1, y - 1)]) + 1 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (D[at(x, y)] > b && !(avoid && avoid.some(o => Math.hypot(o.x - x - q.box[0] + D[at(x, y)] / 2, o.y - y - q.box[1] + D[at(x, y)] / 2) < far))) { b = D[at(x, y)]; p = [x + q.box[0] - b / 2, y + q.box[1] - b / 2]; }
    return p;
  }
  // 치수를 못 읽었거나 어긋날 때: 방에 적힌 넓이와 그려진 넓이(벽 가운데까지)를 견줘 크기를 바로잡아요.
  // 두 방 이상이 서로 맞을 때만 길이를 몇 배 해야 하는지 돌려주고, 아니면 0이에요
  function rescale(A, rooms, mm) {
    const { regs, lab, t } = A.sch, ks = []; for (const r of rooms) { if (!r.seen || r.shared || r.guessed) continue; const q = regs.find(g => g.id === lab[(r.y | 0) * A.P.W + (r.x | 0)]); if (!q || q.m2 < 2) continue; ks.push(Math.sqrt(r.seen / (q.m2 + (q.box[2] - q.box[0] + q.box[3] - q.box[1]) * t * mm * mm / 1e6))); }
    const c = med(ks), ok = ks.filter(k => Math.abs(k / c - 1) < .025); return ok.length >= 2 ? ok.reduce((a, b) => a + b, 0) / ok.length : 0;
  }
  // 방 이름 바로 아래에 적힌 넓이(㎡)를 방에 붙여요. 세로로 1.2m 안, 가로로 0.8m 안의 숫자만 봐요
  function areas(A, rooms, words, mm) {
    const num = []; for (const w of words || []) { const m = String(w.t).replace(/\s/g, '').match(/^(\d{1,2})[.,](\d{1,2})$/); if (m && w.c >= 50) { const v = +(m[1] + '.' + m[2]); if (v >= .5 && v < 70) num.push({ v, x: w.x, y: w.y }); } }
    for (const r of rooms) {
      if (r.guessed) continue; const c = {}; for (const n of num) { const dy = (n.y - r.y) * mm, dx = Math.abs(n.x - r.x) * mm; if (dy > 80 && dy < 900 && dx < 700) c[n.v] = (c[n.v] || 0) + 1; }
      // 앞자리가 떨어져 읽힌 숫자(12.13 → 2.13)는 온전한 쪽으로 모아요
      const ks = Object.keys(c); for (const k of ks) { const full = ks.find(q => q.length > k.length && q.endsWith(k)); if (full) { c[full] += c[k]; c[k] = 0; } }
      const b = ks.sort((x, y) => c[y] - c[x])[0]; r.printed = r.seen = b ? +b : 0;
    }
    // 벽으로 잰 넓이(벽 가운데까지)와 어긋나는 숫자는 잘못 읽은 것이라 쓰지 않아요. 벽 없이 이어진 방들은 더해서 견줘요
    const { regs } = A.sch, area = r => { const q = regs.find(g => g.id === A.sch.lab[(r.y | 0) * A.P.W + (r.x | 0)]); return q ? { q, m2: q.m2 + (q.box[2] - q.box[0] + q.box[3] - q.box[1]) * A.sch.t * mm * mm / 1e6 } : null; }, by = new Map();
    for (const r of rooms) { const a = r.printed && area(r); if (!a) { r.printed = 0; continue; } by.set(a.q, (by.get(a.q) || []).concat({ r, m2: a.m2 })); }
    for (const [q, g] of by) { const k = g.reduce((s, x) => s + x.r.printed, 0) / g[0].m2, all = rooms.every(r => r.printed || r.name === '현관' || r.guessed && r.name !== '거실' || (area(r) || {}).q !== q), ok = !all ? false : g.length > 1 ? k > .7 && k < 1.2 : g[0].r.shared ? k < 1.05 : Math.abs(k - 1) < .17;
      for (const { r } of g) if (ok) { r.area = r.printed; r.fromPdf = true; r.ext = 0; r.zones = []; } }
    return rooms;
  }
  // ---------- 크기: 치수선을 따라가 숫자와 맞춰요 ----------
  // cv: 원본에서 오려 온 그림, words: 숫자 단어 [{t, x0, y0, x1, y1}]
  function dims(cv, words) {
    const P = E.pixels(cv), { W, H, gray } = P, cand = [];
    words.forEach((w, id) => {
      const t = String(w.t).replace(/[,.\s]/g, ''); if (!/^\d{3,5}$/.test(t)) return; const v = +t; if (v < 600 || v > 25000 || v % 10) return;
      const th = w.y1 - w.y0, cx = Math.round((w.x0 + w.x1) / 2), tw = w.x1 - w.x0; if (tw < th) return;
      const dark = (x, y) => { let g = 255; for (let d = -1; d <= 1; d++) if (y + d >= 0 && y + d < H) g = Math.min(g, gray[(y + d) * W + x]); return g < 205; };
      const seen = [];
      for (const [y0, y1] of [[w.y1 + 1, w.y1 + th * 2.6], [w.y0 - th * 2.6, w.y0 - 1]]) for (let y = Math.max(1, Math.round(y0)); y < Math.min(H - 1, y1); y++) {
        if (gray[y * W + cx] >= 205 || seen.some(s => Math.abs(s - y) < 4)) continue;
        const go = d => { let x = cx, miss = 0; for (; x > 0 && x < W - 1; x += d) { if (!dark(x, y)) { if (++miss > 3) return null; continue; } miss = 0;
          // 눈금: 선보다 훨씬 굵고 세로로 선 까만 막대
          const run = X => { let a = y, b = y; if (gray[y * W + X] >= 120 && gray[(y - 1) * W + X] >= 120 && gray[(y + 1) * W + X] >= 120) return 0; const s = [y, y - 1, y + 1].find(q => gray[q * W + X] < 120); a = b = s; while (a > 0 && gray[(a - 1) * W + X] < 120 && b - a < th * 3) a--; while (b < H - 1 && gray[(b + 1) * W + X] < 120 && b - a < th * 3) b++; return b - a + 1; };
          if (run(x) >= Math.max(4, th * .4)) { let e = x; while (e + d > 0 && e + d < W && run(e + d) >= Math.max(4, th * .4)) e += d; return (x + e) / 2; } } return null; };
        const a = go(-1), b = go(1); if (a == null || b == null || b - a < tw * 1.1) continue; seen.push(y);
        if (Math.abs((a + b) / 2 - cx) > (b - a) * .2 + tw) continue; cand.push({ id, v, px: b - a, k: v / (b - a) });
      }
    });
    // 가장 많은 숫자가 뜻을 같이하는 크기를 골라요 (숫자 하나에 위아래 두 줄이 후보로 잡힐 수 있어요)
    let best = null; for (const c of cand) { const g = cand.filter(o => Math.abs(o.k / c.k - 1) < .015), ids = new Set(g.map(o => o.id)); if (!best || ids.size > best.n) best = { n: ids.size, g }; }
    if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.schDims = MIRIJIP_DEBUG.schDims || []).push(cand.map(c => [c.v, Math.round(c.px), +c.k.toFixed(2)]));
    if (!best || best.n < 2) return null;
    return { mmPerPx: best.g.reduce((s, c) => s + c.v, 0) / best.g.reduce((s, c) => s + c.px, 0), used: best.n };
  }
  // 그림 아래 한 줄: '전용:59.41, 공용:19.44, 분양:78.84, 서비스:9.12'
  function printedAreas(words) {
    const t = words.map(w => w.t).join(' ').replace(/\s+/g, ''), get = k => { const m = t.match(new RegExp(k + '[^0-9]{0,3}(\\d{1,3})[.,](\\d{1,2})')); return m ? +(m[1] + '.' + m[2]) : 0; };
    const ex = get('전용'), svc = get('서비스'); return { ex: ex >= 12 && ex <= 300 ? ex : 0, svc: svc > 0 && svc < ex ? svc : 0 };
  }
  return { detect, analyze, names, areas, rescale, dims, printedAreas };
})();
