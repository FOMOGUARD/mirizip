// 치수선 없는 분양 팸플릿: 면적 표 축척 역산 시험 (node tools/test-area-scale.js)
const M = require('../js/measure.js'); let bad = 0;
const eq = (name, got, want) => { const ok = Math.abs(got - want) < 1e-9; if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name, got, ok ? '' : '기대 ' + want); };
const near = (name, got, want, tol) => { const ok = Math.abs(got - want) <= tol; if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name, got && +got.toFixed(2), ok ? '' : '기대 약 ' + want); };
// 인천가정2 실측(2026-12-17): 외곽 안쪽 픽셀·상자·표 값. 벽 두께 몫 1.19배(12/30, 치수를 아는 집 8곳)
near('74A mm/px', M.areaScaleMmPerPx(74.95, 35.71, 530137, 998, 607), 15.76, .05);
near('84A mm/px', M.areaScaleMmPerPx(84.53, 37.33, 558915, 969, 669), 16.11, .05);
near('84B mm/px', M.areaScaleMmPerPx(84.59, 31.18, 724461, 970, 922), 13.79, .05);
near('84C mm/px', M.areaScaleMmPerPx(84.98, 31.29, 556241, 985, 626), 15.77, .05);
eq('서비스 없으면 0', M.areaScaleMmPerPx(74.95, 0, 530137, 998, 607), 0);
eq('전용보다 큰 서비스는 0', M.areaScaleMmPerPx(74.95, 80, 530137, 998, 607), 0);
eq('외곽이 비면(fill 낮음) 0', M.areaScaleMmPerPx(74.95, 35.71, 100000, 998, 607), 0);
eq('집이 너무 크면 0', M.areaScaleMmPerPx(199, 100, 530137, 998, 607), 0);
near('합계에서 서비스 고르기 74A', M.serviceFromSums(74.95, [74.95, 35.71]), 35.71, 1e-9);
near('표 3개(84A/A1/A2) 첫 서비스', M.serviceFromSums(84.53, [84.53, 37.33, 84.99, 37.54]), 37.33, 1e-9);
eq('합계가 전용뿐이면 0', M.serviceFromSums(74.95, [74.95]), 0);
console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
