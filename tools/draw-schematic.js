// 시험용 도면 그리기: 네이버부동산식 규칙(가는 벽 줄, 하얀 칸 문·창, 바닥색, 기호)을 흉내 내어 우리가 직접 그린 가상의 집이에요.
// 브라우저 안에서 drawSchematic(plan, 배율)을 부르면 캔버스를 돌려줘요. 길이는 mm예요.
function drawSchematic(plan, k = .062, opt = {}) {
  const M = opt.margin == null ? 60 : opt.margin, W = plan.w * k + M * 2, H = plan.h * k + M * 2 + 30, c = document.createElement('canvas'), T = 6; c.width = Math.round(W); c.height = Math.round(H);
  const g = c.getContext('2d'), X = v => M + v * k, Y = v => M + v * k, line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.lineWidth = 1; g.strokeStyle = '#333';
  const COL = { bed: '#e9dfb8', wood: '#d9a55c', tile: '#fbf3e6', bath: '#e6f0f7', store: '#e3e3e3', white: '#fff' };
  for (const r of plan.rooms) { const [x0, y0, x1, y1] = r.box; g.fillStyle = COL[r.floor]; g.fillRect(X(x0), Y(y0), (x1 - x0) * k, (y1 - y0) * k);
    if (r.floor === 'bed') { const q = g.createRadialGradient(X((x0 + x1) / 2), Y((y0 + y1) / 2), 10, X((x0 + x1) / 2), Y((y0 + y1) / 2), (x1 - x0) * k * .7); q.addColorStop(0, 'rgba(255,248,215,.7)'); q.addColorStop(1, 'rgba(190,170,110,.45)'); g.fillStyle = q; g.fillRect(X(x0), Y(y0), (x1 - x0) * k, (y1 - y0) * k); }
    if (r.floor === 'wood') for (let y = Y(y0); y < Y(y1); y += 4) { g.fillStyle = `rgba(120,70,10,${.05 + .06 * Math.abs(Math.sin(y * 7.3))})`; g.fillRect(X(x0), y, (x1 - x0) * k, 2); }
    if (r.floor === 'tile') { g.strokeStyle = '#ddd2c4'; for (let x = x0 + 300; x < x1; x += 300) line([X(x), Y(y0)], [X(x), Y(y1)]); for (let y = y0 + 300; y < y1; y += 300) line([X(x0), Y(y)], [X(x1), Y(y)]); g.strokeStyle = '#333'; } }
  for (const q of plan.items || []) { const [x0, y0, x1, y1] = q.box, a = X(x0), b = Y(y0), w = (x1 - x0) * k, h = (y1 - y0) * k;
    if (q.kind === 'hall') { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = (x + y) / 8 % 2 ? '#fff' : '#e4e4e4'; g.fillRect(a + x, b + y, Math.min(8, w - x), Math.min(8, h - y)); } g.strokeRect(a, b, w, h); continue; }
    g.fillStyle = '#fff'; g.fillRect(a, b, w, h); g.strokeRect(a, b, w, h);
    if (q.kind === 'closet') line([a, b + h], [a + w, b]); if (q.kind === 'shaft') { line([a, b + h], [a + w, b]); line([a, b], [a + w, b + h]); }
    if (q.kind === 'tub') { g.beginPath(); g.roundRect(a + 7, b + 6, w - 14, h - 12, w > h ? [2, 14, 14, 2] : [2, 2, 14, 14]); g.stroke(); }
    const dot = (x, y) => { g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); };
    if (q.sink) { const [x, y] = [X(q.sink[0]), Y(q.sink[1])]; g.beginPath(); g.roundRect(x - 16, y - 12, 32, 24, 7); g.stroke(); dot(x, y + 7); }
    if (q.hob) { const [x, y] = [X(q.hob[0]), Y(q.hob[1])], v = h > w; g.beginPath(); g.roundRect(x - (v ? 13 : 20), y - (v ? 20 : 13), v ? 26 : 40, v ? 40 : 26, 8); g.stroke(); for (const d of [-9, 9]) { g.beginPath(); g.arc(x + (v ? 0 : d), y + (v ? d : 0), 6, 0, 7); g.stroke(); } } }
  // 선반 띠와 거기서 튀어나온 변기·세면대. back: 등을 댄 벽
  for (const b of plan.bowls || []) { const v = { l: [1, 0], r: [-1, 0], t: [0, 1], b: [0, -1] }[b.back], [x, y] = [X(b.at[0]), Y(b.at[1])], s = 14, len = b.kind === 'toilet' ? 34 : 33, r = b.kind === 'toilet' ? 9 : 15; g.fillStyle = '#fff';
    g.beginPath(); const cx = x + v[0] * (len - (b.kind === 'toilet' ? 14 : r)), cy = y + v[1] * (len - (b.kind === 'toilet' ? 14 : r)); g.ellipse(cx, cy, v[0] ? (b.kind === 'toilet' ? 14 : r) : r, v[0] ? r : (b.kind === 'toilet' ? 14 : r), 0, 0, 7); g.fill(); g.stroke();
    const [z0, z1] = b.strip; if (v[0]) { g.fillRect(v[0] > 0 ? x : x - s, Y(z0), s, (z1 - z0) * k); line([x + v[0] * s, Y(z0)], [x + v[0] * s, Y(z1)]); } else { g.fillRect(X(z0), v[1] > 0 ? y : y - s, (z1 - z0) * k, s); line([X(z0), y + v[1] * s], [X(z1), y + v[1] * s]); }
    if (b.kind === 'toilet') g.strokeRect(x + v[0] * 8 - (v[0] ? 3 : 6), y + v[1] * 8 - (v[0] ? 6 : 3), v[0] ? 6 : 12, v[0] ? 12 : 6); else { g.fillStyle = '#000'; g.beginPath(); g.arc(x + v[0] * 10, y + v[1] * 10, 3, 0, 7); g.fill(); } }
  // 벽 줄
  g.fillStyle = '#000'; for (const [x0, y0, x1, y1] of plan.walls) g.fillRect(X(Math.min(x0, x1)) - T / 2, Y(Math.min(y0, y1)) - T / 2, Math.abs(x1 - x0) * k + T, Math.abs(y1 - y0) * k + T);
  // 문·창: 벽 줄 안의 하얀 칸. leaf: 부채꼴이 열리는 쪽
  for (const o of plan.opens) { const [x, y] = o.at, hz = o.dir === 'h', L = o.len * k, a = X(x), b = Y(y), t = T + 2; g.fillStyle = '#fff'; const R = hz ? [a, b - t / 2, L, t] : [a - t / 2, b, t, L]; g.fillRect(...R); g.strokeRect(...R);
    if (!o.leaf) { if (hz) line([a + L / 2, b - t / 2], [a + L / 2, b + t / 2]); else line([a - t / 2, b + L / 2], [a + t / 2, b + L / 2]); continue; }
    const s = o.leaf, r = L - 6; if (hz) { line([a + 3, b - t / 2], [a + 3, b + t / 2]); line([a + L - 3, b - t / 2], [a + L - 3, b + t / 2]); } else { line([a - t / 2, b + 3], [a + t / 2, b + 3]); line([a - t / 2, b + L - 3], [a + t / 2, b + L - 3]); }
    g.beginPath(); if (hz) { const px = a + 3, py = b + s * t / 2; g.moveTo(px, py); g.arc(px, py, r, 0, s * Math.PI / 2, s < 0); } else { const px = a + s * t / 2, py = b + 3; g.moveTo(px, py); g.arc(px, py, r, Math.PI / 2, s > 0 ? 0 : Math.PI, s > 0); } g.closePath(); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
  // 글자와 치수선
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; const txt = (s, x, y, f = 14) => { g.font = `bold ${f}px "Noto Sans CJK KR","WenQuanYi Zen Hei",sans-serif`; g.fillText(s, x, y); };
  if (!opt.noText) for (const l of plan.labels) { txt(l.t, X(l.at[0]), Y(l.at[1])); if (l.a) txt(l.a, X(l.at[0]), Y(l.at[1]) + 18, 13); }
  if (!opt.noDims) { const row = (vals, y, up) => { let x = 0; g.strokeStyle = '#888'; line([X(0), y], [X(vals.reduce((a, b) => a + b, 0)), y]); g.fillStyle = '#000'; for (const v of [0, ...vals]) { x += v; g.fillRect(X(x) - 1, up ? y : y - 6, 3, 6); } x = 0; g.fillStyle = '#111'; for (const v of vals) { txt(String(v), X(x + v / 2), y + (up ? -8 : 9), 11); x += v; } };
    row(plan.dimTop, M - 20, true); row([plan.w], M - 40, true); row(plan.dimBottom, Y(plan.h) + 22, false); }
  if (plan.foot && !opt.noText) txt(plan.foot, W / 2, H - 12, 12);
  return c;
}
if (typeof module !== 'undefined') module.exports = drawSchematic;
