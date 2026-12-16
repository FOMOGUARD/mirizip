// 자동 회귀 시험: 방 숫자를 한 곳(measure.js facts)에서 계산하고, 넓이를 잴 수 없는 방은 '이유'를 갖는지
// 실행: node tools/test-room-facts.js   (실패하면 종료 코드 1)
//
// 2026-12-15 버그: 실외기실이 만들기 요약·3D 표에서는 '재지 못함'인데 3D 이름표에는 1.54㎡(그림에서 짐작한 넓이)가 나왔어요.
// 이제 이름표도 facts 값만 써요(js/viewer.js makeLabels). 이 시험은 facts가 모든 방에 '숫자·묶음·포함·이유' 중 딱 하나를 주는지,
// 바깥으로 트인 실외기실은 근처 방 바닥을 잡지 않고 '트여 있다'는 이유를 갖는지 봐요.
const fs = require('fs'), path = require('path');
const M = require(path.join(__dirname, '..', 'js', 'measure.js'));
let fail = 0;
const ok = (c, msg) => { if (!c) fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${msg}`); };
const houses = fs.readdirSync(path.join(__dirname, '..', 'samples')).filter(d => fs.existsSync(path.join(__dirname, '..', 'samples', d, 'house.json')))
  .map(d => [d, path.join(__dirname, '..', 'samples', d, 'house.json')]).concat([['장항 44A PNG 크롭(만든 집)', path.join(__dirname, 'fixtures', 'jh44a-crop150-house.json')]]);
for (const [name, f] of houses) {
  const h = JSON.parse(fs.readFileSync(f, 'utf8')), F = M.facts(h, M.measure(h));
  const bad = F.rooms.filter(r => [r.areaM2 != null, r.group != null, r.inside != null, !!r.why].filter(Boolean).length !== 1);
  ok(!bad.length, `${name}: 방 ${F.rooms.length}곳 모두 숫자·묶음·포함·이유 중 하나` + (bad.length ? ` (문제: ${bad.map(r => r.name).join(', ')})` : ''));
}
{
  const h = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'jh44a-crop150-house.json'), 'utf8')), F = M.facts(h, M.measure(h));
  const r = F.rooms.find(q => /실외기/.test(q.name));
  ok(r && r.areaM2 == null && r.group == null && /바깥으로 트여/.test(r.why || ''), `장항 44A 실외기실: 넓이 없음 + 이유 '${r && r.why}' (옆 방과 묶지 않음)`);
  const b = F.rooms.find(q => q.name === '발코니');
  ok(b && b.areaM2 > 5 && b.areaM2 < 6.2, `장항 44A 발코니 한 곳 ${b && b.areaM2}㎡`);
}
console.log(fail ? `\n실패 ${fail}개` : '\n모두 통과');
process.exit(fail ? 1 : 0);
