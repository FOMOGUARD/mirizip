// 자동 회귀 시험: 표 한 줄에 묶인 '거실/주방/식당/복도'를 이어진 공간에 이어 붙여 확장 후 면적을 제대로 더하는지
// 실행: node tools/test-table-row.js   (실패하면 종료 코드 1)
// 2026-12-30: 성남금토 팸플릿을 직접 올리면 이 줄이 빠져 '확장 후' 면적이 6~11㎡ 작게 나왔어요.
const fs = require('fs'), path = require('path'), M = require('../js/measure.js');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? 'OK   ' : 'FAIL ') + m); };
const sum = h => h.rooms.reduce((a, r) => a + (r.areaM2 && r.extM2 ? r.extM2 : 0), 0);
for (const t of 'abcdef') {
  const f = path.join(__dirname, '..', 'samples', 'seongnam-55' + t, 'house.json'); if (!fs.existsSync(f)) continue;
  for (const rev of [false, true]) {   // 방 순서가 달라도 같아야 해요
    const src = JSON.parse(fs.readFileSync(f)), want = sum(src), L = src.rooms.find(r => /거실·주방/.test(r.areaName || '')), h = JSON.parse(JSON.stringify(src)), v = L.areaM2;
    if (rev) h.rooms.reverse();
    const r = h.rooms.find(q => q.name === L.name); Object.assign(r, { areaM2: null, src: 'geo' }); delete r.areaName;   // 자동으로 읽은 직후의 모습
    M.joinTableRow(h, { '거실/주방/식당/복도': v }, M.measure(h));
    ok(Math.abs(sum(h) - want) < .6, `성남금토 55${t.toUpperCase()}${rev ? ' (방 순서 거꾸로)' : ''}: 늘어난 넓이 ${sum(h).toFixed(2)} (등록값 ${want.toFixed(2)})`);
    const F = M.facts(h, M.measure(h)), k = F.rooms.find(q => /^주방/.test(q.name));
    ok(k && k.inside != null && k.areaM2 == null && !M.roomIssues(h, F).some(i => /주방/.test(JSON.stringify(i)) && /크게/.test(JSON.stringify(i))), '  주방/식당은 그 줄에 포함, 너무 크다는 표시 없음');
  }
}
{ // 거실과 주방이 표에 따로 있거나, 묶인 줄이 없으면 아무것도 바꾸지 않아요
  const h = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'seongnam-55a', 'house.json'))), b = JSON.stringify(h);
  M.joinTableRow(h, { '거실': 12, '주방/식당': 9 }, M.measure(h)); ok(JSON.stringify(h) === b, '묶인 줄이 없으면 그대로');
}
console.log(fail ? `실패 ${fail}개` : '모두 통과'); process.exit(fail ? 1 : 0);
