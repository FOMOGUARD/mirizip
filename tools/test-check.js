// '!' 확인할 곳(js/check.js, js/confirm-core.js checks) 시험: node tools/test-check.js
const C = require('../js/check.js'), K = require('../js/confirm-core.js'), M = require('../js/measure.js'), assert = require('assert'), fs = require('fs'), path = require('path');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 6m × 4m 집, 가운데 벽(x 3000~3100)에 문
const mk = () => ({ walls: [[0, 0, 6200, 100], [0, 4100, 6200, 4200], [0, 0, 100, 4200], [6100, 0, 6200, 4200], [3050, 100, 3150, 1500], [3050, 2400, 3150, 4100]], windows: [], doors: [{ rectMm: [3050, 1500, 3150, 2400] }], entryDoors: [], fixtures: [], rooms: [{ name: '침실1', posMm: [1500, 2000], areaM2: 11, src: 'geo' }, { name: '거실', posMm: [4600, 2000], areaM2: 11, src: 'geo' }], floor: { rectMm: [-300, -300, 6500, 4500] } });
{ const h = C.scaleHouse(mk(), 1.1); ok(h.walls[0][2] === 6820 && h.rooms[0].posMm[0] === 1650 && Math.abs(h.rooms[0].areaM2 - 13.31) < .01 && h.floor.rectMm[2] === 7150, '전체 배율'); }
{ // 벽 지우기 → 두 방이 이어지고, 다시 그리면 나뉘어요
  const h = mk(); ok(C.stroke(h, 'erase', [3110, 2500], [3090, 4000]) === '', '벽 지우기'); ok(!h.walls.some(w => w[0] === 3050 && w[1] > 2300 && w[3] - w[1] > 600), '지워짐');
  ok(M.facts(h).rooms[0].group != null, '벽을 지우면 이어진 공간'); ok(C.stroke(h, 'wall', [3120, 2450], [3080, 4000]) === '', '벽 그리기'); ok(M.facts(h).rooms[0].group == null, '벽을 그리면 다시 나뉘어요'); }
{ const h = mk(); ok(C.stroke(h, 'window', [1000, 40], [2500, 80]) === '' && h.windows.length === 1, '창문'); ok(h.windows[0].rectMm[1] === 0 && h.windows[0].rectMm[3] === 100, '창문 두께는 벽에 맞춤'); ok(!h.walls.some(w => w[0] < 1500 && w[2] > 2000 && w[1] < 50 && w[3] < 200), '창 자리 벽은 비움');
  ok(C.stroke(h, 'door', [4000, 2000], [5000, 2000]) !== '', '벽 없는 곳의 문은 거절'); ok(C.stroke(h, 'erase', [3100, 2000], [3101, 2000]) === '' && !h.doors.length, '문 콕 지우기'); ok(C.stroke(h, 'wall', [10, 10], [20, 20]) !== '', '짧은 선 거절'); }
// 등록한 집(정답)에는 방 표시가 없어야 해요
for (const d of fs.readdirSync(path.join(__dirname, '../samples'))) { const f = path.join(__dirname, '../samples', d, 'house.json'); if (/^catalog/.test(d) || !fs.existsSync(f)) continue; const h = JSON.parse(fs.readFileSync(f)), F = M.facts(h), c = K.checks(h.rooms, F, M.roomIssues(h, F), '', h.fixtures); ok(c.rooms.every(x => !x.length) && !c.whole.length, d + ': ' + JSON.stringify(c)); }
{ const F = { rooms: [{ areaM2: 5 }, { areaM2: null, group: null }, { areaM2: 3 }, { areaM2: null, group: 0 }] }, c = K.checks([{ name: '방 1' }, { name: '현관' }, { name: '욕실', guessed: true }, { name: '거실' }], F, [], 'area');
  ok(c.rooms[0][0].k === 'name' && c.rooms[1][0].k === 'open' && c.rooms[2][0].k === 'name' && !c.rooms[3].length && c.whole[0].k === 'scale', '표시 종류'); }
{ const c = K.checks([{ name: '침실1' }, { name: '드레스룸' }, { name: '거실' }, { name: '욕실' }], null, ['침실1·드레스룸이 같은 바닥 하나로 잡혔어요. 침실1과 옆 공간 사이의 벽이나 문을 놓쳤을 수 있어요.'], ''); ok(c.rooms.every(x => !x.length), '드레스룸 딸린 침실은 정상'); }
{ // 못 찾은 설비와 이상한 집 크기
  const R = [{ name: '침실1', posMm: [0, 0] }, { name: '침실2', posMm: [0, 0] }, { name: '거실', posMm: [0, 0] }, { name: '주방', posMm: [9000, 0] }, { name: '욕실', posMm: [5000, 5000] }], F = a => ({ rooms: [a, a - 1, 20, 8, 4].map(v => ({ areaM2: v })) }), fx = (kind, x, y) => ({ kind, rectMm: [x, y, x + 500, y + 500] });
  let c = K.checks(R, F(12), [], '', [fx('basin', 5000, 5000), fx('counter', 9000, 1000)]); ok(c.rooms[4][0].k === 'fx' && c.rooms[4][0].need.join() === 'fxtoilet' && !c.rooms[3].length && !c.whole.length, '변기만 없음');
  c = K.checks(R, F(12), [], '', []); ok(c.rooms[4][0].need.length === 2 && c.rooms[3][0].need.join() === 'fxcounter', '설비가 하나도 없음');
  ok(K.checks(R, F(4), [], '', undefined).whole[0].k === 'scale' && K.checks(R, F(40), [], '').whole[0].k === 'scale' && !K.checks(R, F(4), [], 'area').whole.some(w => w.how === 'odd'), '집 크기가 이상함'); }
console.log('test-check: ' + n + '개 통과');
