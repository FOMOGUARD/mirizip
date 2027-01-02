// 미니어처 전용 벽 겉면: 벽 조각들을 하나로 합쳐서 이음매 없이 그려요 (보기용. 누르기·치수·걷기는 원래 벽 조각을 그대로 써요)
//   MJShell.build([{ r: [x0, y0, x1, y1] (mm), y0, y1 (m) }], { H, wx, wz, bevel }) → { side, top } (THREE.BufferGeometry)
// 맨 위 모서리는 살짝 깎아서(bevel) 빛이 걸리는 얇은 선이 생겨요.
const MJShell = (() => {
  // 3cm 안쪽으로 어긋난 면은 한 줄로 맞춰요. 한 벽의 양쪽 면끼리는 절대 합치지 않아요
  function snap(vals, pairs, tol = 30) {
    const u = [...new Set(vals)].sort((a, b) => a - b), to = new Map(); let g = [];
    const split = v => pairs.some(([a, b]) => b === v && g.includes(a)), end = () => { if (!g.length) return; const cnt = g.map(v => vals.filter(q => q === v).length), k = cnt.indexOf(Math.max(...cnt)); g.forEach(v => to.set(v, g[k])); g = []; };
    u.forEach(v => { if (g.length && (v - g[0] > tol || split(v))) end(); g.push(v); }); end(); return v => to.get(v);
  }
  function build(boxes, { H, wx, wz, bevel = .012 }) {
    boxes = boxes.filter(b => b.r[2] - b.r[0] > 1 && b.r[3] - b.r[1] > 1 && b.y1 > b.y0);
    const sx = snap(boxes.flatMap(b => [b.r[0], b.r[2]]), boxes.map(b => [b.r[0], b.r[2]])), sy = snap(boxes.flatMap(b => [b.r[1], b.r[3]]), boxes.map(b => [b.r[1], b.r[3]]));
    const B = boxes.map(b => ({ r: [sx(b.r[0]), sy(b.r[1]), sx(b.r[2]), sy(b.r[3])], y0: b.y0, y1: b.y1 }));
    const uq = a => [...new Set(a)].sort((p, q) => p - q), X = uq(B.flatMap(b => [b.r[0], b.r[2]])), Y = uq(B.flatMap(b => [b.r[1], b.r[3]])), Z = uq(B.flatMap(b => [b.y0, b.y1])), nx = X.length - 1, ny = Y.length - 1, ix = new Map(X.map((v, i) => [v, i])), iy = new Map(Y.map((v, i) => [v, i]));
    const L = Z.slice(1).map((z1, k) => { const o = new Uint8Array(nx * ny); B.forEach(b => { if (b.y0 > Z[k] + 1e-6 || b.y1 < z1 - 1e-6) return; for (let j = iy.get(b.r[1]); j < iy.get(b.r[3]); j++) for (let i = ix.get(b.r[0]); i < ix.get(b.r[2]); i++) o[j * nx + i] = 1; });
      // 벽 사이에 낀 좁은 틈(7cm 아래)은 메워요
      for (let j = 0; j < ny; j++) for (let i = 1; i < nx - 1; i++) if (!o[j * nx + i] && X[i + 1] - X[i] < 70 && o[j * nx + i - 1] && o[j * nx + i + 1]) o[j * nx + i] = 1;
      for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx; i++) if (!o[j * nx + i] && Y[j + 1] - Y[j] < 70 && o[(j - 1) * nx + i] && o[(j + 1) * nx + i]) o[j * nx + i] = 1; return o; });
    const S = { p: [], n: [], u: [], i: [] }, T = { p: [], n: [], u: [], i: [] };
    const quad = (G, a, b, c, d, n, uv) => { const k = G.p.length / 3; G.p.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) G.n.push(...n); G.u.push(...uv); G.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const at = (o, i, j) => i >= 0 && j >= 0 && i < nx && j < ny ? o[j * nx + i] : 0;
    L.forEach((o, k) => {
      const last = Math.abs(Z[k + 1] - H) < 1e-6, y0 = Z[k], y1 = last ? H - bevel : Z[k + 1], up = L[k + 1], dn = L[k - 1];
      const face = (hz, p, a, b, sg) => { const q = (t, y) => hz ? [wx(t), y, wz(p)] : [wx(p), y, wz(t)], n = hz ? [0, 0, sg] : [sg, 0, 0], flip = hz ? sg > 0 : sg < 0, [s, e] = flip ? [a, b] : [b, a]; quad(S, q(s, y0), q(e, y0), q(e, y1), q(s, y1), n, [s / 3000, y0 / 2.4, e / 3000, y0 / 2.4, e / 3000, y1 / 2.4, s / 3000, y1 / 2.4]); };
      for (let j = 0; j <= ny; j++) for (const sg of [1, -1]) { let st = -1; for (let i = 0; i <= nx; i++) { const on = i < nx && (sg > 0 ? at(o, i, j - 1) && !at(o, i, j) : at(o, i, j) && !at(o, i, j - 1)); if (on && st < 0) st = i; if (!on && st >= 0) { face(true, Y[j], X[st], X[i], sg); st = -1; } } }
      for (let i = 0; i <= nx; i++) for (const sg of [1, -1]) { let st = -1; for (let j = 0; j <= ny; j++) { const on = j < ny && (sg > 0 ? at(o, i - 1, j) && !at(o, i, j) : at(o, i, j) && !at(o, i - 1, j)); if (on && st < 0) st = j; if (!on && st >= 0) { face(false, X[i], Y[st], Y[j], sg); st = -1; } } }
      const flat = (y, on, sg, G) => { for (let j = 0; j < ny; j++) { let st = -1; for (let i = 0; i <= nx; i++) { const v = i < nx && on(i, j); if (v && st < 0) st = i; if (!v && st >= 0) { const a = [wx(X[st]), y, wz(Y[j])], b = [wx(X[i]), y, wz(Y[j])], c = [wx(X[i]), y, wz(Y[j + 1])], d = [wx(X[st]), y, wz(Y[j + 1])], uv = [0, 0, 1, 0, 1, 1, 0, 1]; sg > 0 ? quad(G, a, d, c, b, [0, 1, 0], uv) : quad(G, a, b, c, d, [0, -1, 0], uv); st = -1; } } } };
      if (!last) flat(Z[k + 1], (i, j) => at(o, i, j) && !(up && at(up, i, j)), 1, T);
      if (k && dn) flat(Z[k], (i, j) => at(o, i, j) && !at(dn, i, j), -1, S);
      if (last) cap(o);
    });
    // 맨 윗면: 둘레를 한 바퀴 이어 안쪽으로 bevel만큼 들인 면과, 그 둘레의 비스듬한 띠
    function cap(o) {
      const next = new Map(), key = (i, j) => j * (nx + 1) + i, put = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!o[j * nx + i]) continue; if (!at(o, i, j - 1)) put(key(i, j), key(i + 1, j)); if (!at(o, i + 1, j)) put(key(i + 1, j), key(i + 1, j + 1)); if (!at(o, i, j + 1)) put(key(i + 1, j + 1), key(i, j + 1)); if (!at(o, i - 1, j)) put(key(i, j + 1), key(i, j)); }   // 벽이 늘 진행 방향의 오른쪽(위에서 볼 때)에 있어요
      const P = k => [X[k % (nx + 1)], Y[(k / (nx + 1)) | 0]], loops = [];
      while (next.size) { const s = next.keys().next().value; let c = s, d = null; const lp = []; do { const o2 = next.get(c); let pick = 0; if (o2.length > 1 && d) { const a = P(c); pick = o2.findIndex(t => { const b = P(t); return d[0] * (b[1] - a[1]) - d[1] * (b[0] - a[0]) > 0; }); if (pick < 0) pick = 0; } const t = o2.splice(pick, 1)[0]; if (!o2.length) next.delete(c); const a = P(c), b = P(t); d = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]; lp.push([a, d]); c = t; } while (c !== s && next.has(c)); loops.push(lp); }
      const shapes = [], holes = [], e = bevel * 1000;
      loops.forEach(lp => { const c = lp.filter((q, i) => { const p = lp[(i + lp.length - 1) % lp.length]; return p[1][0] !== q[1][0] || p[1][1] !== q[1][1]; }), n = c.length; if (n < 4) return;
        const inn = d => [-d[1], d[0]], ins = c.map((q, i) => { const a = inn(c[(i + n - 1) % n][1]), b = inn(q[1]); return [q[0][0] + (a[0] + b[0]) * e, q[0][1] + (a[1] + b[1]) * e]; });
        c.forEach((q, i) => { const m = (i + 1) % n, a = q[0], b = c[m][0], k = inn(q[1]), s = Math.SQRT1_2; quad(T, [wx(a[0]), H - bevel, wz(a[1])], [wx(ins[i][0]), H, wz(ins[i][1])], [wx(ins[m][0]), H, wz(ins[m][1])], [wx(b[0]), H - bevel, wz(b[1])], [-k[0] * s, s, -k[1] * s], [0, 0, 1, 0, 1, 1, 0, 1]); });
        let ar = 0; ins.forEach((p, i) => { const q = ins[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; }); (ar > 0 ? shapes : holes).push({ ins, ar: Math.abs(ar) }); });
      const inside = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
      shapes.forEach(s => { s.h = []; }); holes.forEach(h => { const s = shapes.filter(s => inside([h.ins[0][0] + .01, h.ins[0][1] + .01], s.ins)).sort((a, b) => a.ar - b.ar)[0]; if (s) s.h.push(h); });
      shapes.forEach(s => { const v = l => l.map(p => new THREE.Vector2(p[0], p[1])), c = v(s.ins), hs = s.h.map(h => v(h.ins)), f = THREE.ShapeUtils.triangulateShape(c, hs), all = c.concat(...hs), k = T.p.length / 3; all.forEach(p => { T.p.push(wx(p.x), H, wz(p.y)); T.n.push(0, 1, 0); T.u.push(0, 0); });
        f.forEach(([a, b, d]) => { const A = all[a], C = all[b], D = all[d], cr = (C.x - A.x) * (D.y - A.y) - (C.y - A.y) * (D.x - A.x); cr > 0 ? T.i.push(k + a, k + d, k + b) : T.i.push(k + a, k + b, k + d); }); });
    }
    const geo = G => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); g.setIndex(G.i); return g; };
    return { side: geo(S), top: geo(T) };
  }
  return { build };
})();
if (typeof module !== 'undefined') module.exports = MJShell;
