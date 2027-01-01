// 통로 시험(계산만): 통로 폭마다 지나가지는지·안내 단계가 맞는지, 비스듬히 밀어도 들어가는지, 뚫지 않는지 확인해요.
//   node tools/test-passage.js
require('../js/walk.js'); const M = globalThis.MirissokWalk; let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
const world = rs => (x, y) => Math.min(...rs.map(r => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3]))));
function walk(rs, x, y, deg, sec = 6) { const d = world(rs), s = {}, a = deg * Math.PI / 180; let low = 1e9, seen = {}, w = null; for (let t = 0; t < sec; t += 1 / 60) { const x0 = x, y0 = y, p = M.step(s, x, y, Math.cos(a) * 20, Math.sin(a) * 20, 1 / 60, t, d); x = p.x; y = p.y; const g = M.watch(s, x, y, x0, y0, t, d, () => true); if (g) { seen[g.lv] = 1; w = w == null ? g.w : Math.min(w, g.w); } low = Math.min(low, d(x, y)); } return { x, y, low, seen: Object.keys(seen).join(), w }; }
const two = w => [[0, -3000, 500, -w / 2], [0, w / 2, 500, 3000]];
for (const [w, go, lv] of [[700, 1, 'ok'], [520, 1, 'snug'], [420, 1, 'side'], [330, 1, 'side'], [305, 1, 'side'], [280, 0, 'no'], [200, 0, 'no']])
  for (const [y, deg] of [[0, 0], [180, 0], [-320, 0], [100, 12]]) { const r = walk(two(w), -1200, y, deg); ok(`폭 ${w / 10}cm, ${y}mm 어긋남 ${deg}도`, (r.x > 700) === !!go && r.low >= M.SIDE - 1 && r.seen.split(',').includes(lv) && (r.w == null || Math.abs(r.w - w) < 15), JSON.stringify(r)); }
{ const r = walk([[0, -3000, 200, 3000]], -900, 0, 20); ok('긴 벽에 비스듬히 밀면 따라 걷고 안내 없음', r.y > 500 && !r.seen && r.low > 228, JSON.stringify(r)); }
{ const r = walk([[0, -3000, 200, 3000]], -900, 0, 0); ok('벽에 똑바로 밀면 멈춤', Math.abs(r.y) < 5 && r.x < -228 && !r.seen, JSON.stringify(r)); }
{ const r = walk([[0, -3000, 200, 3000], [-3000, 0, 3000, 200]], -900, -900, 45); ok('방 모서리는 통로가 아님', !r.seen, JSON.stringify(r)); }
{ const r = walk([[0, -230, 450, 230]], -900, 30, 0); ok('의자 하나는 돌아서 지나감', r.x > 700 && !r.seen && r.low > 220, JSON.stringify(r)); }
{ const r = walk([[0, -180, 180, 180], [0, 570, 1500, 1500], [0, -1500, 1500, -700]], -900, 0, 0); ok('앞이 막히면 옆 틈으로', r.x > 500 && r.low >= 149, JSON.stringify(r)); }
if (fail) process.exit(1); console.log('\n모두 통과');
