// 연말 시즌 장식·크리스마스 트리 시험 (node tools/test-season.js)
const fs = require('fs'), path = require('path');
const S = require('../js/season.js'); let bad = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name, JSON.stringify(got), ok ? '' : '기대 ' + JSON.stringify(want)); };
const D = (m, d) => new Date(2026, m - 1, d);
// 시즌 기간 경계
eq('11/24 아직 아님', S.isSeason(D(11, 24)), false);
eq('11/25부터 시즌', S.isSeason(D(11, 25)), true);
eq('12/17 시즌', S.isSeason(D(12, 17)), true);
eq('12/31 시즌', S.isSeason(D(12, 31)), true);
eq('1/1 시즌 마지막 날', S.isSeason(new Date(2027, 0, 1)), true);
eq('1/2 시즌 끝', S.isSeason(new Date(2027, 0, 2)), false);
eq('6/15 시즌 아님', S.isSeason(D(6, 15)), false);
// 켜짐 판단: 저장 선택이 자동을 이기고, 주소 미리보기가 저장 선택을 이겨요
eq('시즌+저장 없음=자동 켜짐', S.resolve({ date: D(12, 17) }), true);
eq('시즌+끄기로 저장=꺼짐', S.resolve({ date: D(12, 17), pref: 'off' }), false);
eq('비시즌+켜기로 저장=켜짐', S.resolve({ date: D(6, 15), pref: 'on' }), true);
eq('비시즌+저장 없음=꺼짐', S.resolve({ date: D(6, 15) }), false);
eq('?season=on 미리보기', S.resolve({ date: D(6, 15), pref: 'off', query: 'on' }), true);
eq('?season=off 미리보기', S.resolve({ date: D(12, 17), pref: 'on', query: 'off' }), false);
// 트리 가구 카탈로그·3D 모양
const viewer = fs.readFileSync(path.join(__dirname, '../js/viewer.js'), 'utf8');
const cat = /xtree: \{ cat: (\d+), n: '([^']+)', m: '([^']+)', w: (\d+), d: (\d+), h: (\d+), c: (0x[0-9a-f]+) \}/.exec(viewer);
eq('카탈로그에 크리스마스 트리(거실·90×90×180)', cat && [cat[1], cat[2], cat[3], cat[4], cat[5], cat[6]], ['1', '크리스마스 트리', 'xtree', '90', '90', '180']);
// 기본색이 분류색(갈색)으로 바뀌지 않게 어두운 초록인지: defCol 규칙(lum<.3이면 원래 색) 그대로 계산
const cnum = parseInt(cat[7]), lum = .299 * (cnum >> 16 & 255) / 255 + .587 * (cnum >> 8 & 255) / 255 + .114 * (cnum & 255) / 255;
eq('트리 기본색은 초록 그대로(lum<.3)', lum < .3, true);
eq('원뿔 층층 모양 있음', /case 'xtree'[\s\S]*?ConeGeometry/.test(viewer), true);
eq('꼭대기 별 있음', /case 'xtree'[\s\S]*?ExtrudeGeometry/.test(viewer), true);
eq('장식 구슬·조명 점 있음', /case 'xtree'[\s\S]*?ballM[\s\S]*?bulbM/.test(viewer), true);
// 메인 화면 연결
const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../css/site.css'), 'utf8');
const season = fs.readFileSync(path.join(__dirname, '../js/season.js'), 'utf8');
eq('메인이 season.js를 불러요', index.includes('<script src="js/season.js"></script>'), true);
eq('토글 선택을 localStorage에 저장', season.includes("localStorage.setItem(KEY"), true);
eq('움직임 줄이기 존중(JS+CSS)', season.includes('prefers-reduced-motion') && css.includes('@media(prefers-reduced-motion:reduce)'), true);
eq('눈·가랜드·배너 트리·토글 스타일', ['.season-snow', '.season-garland', '.season-tree', '.season-toggle'].every(k => css.includes(k)), true);
eq('장식이 클릭을 가리지 않음', (css.match(/pointer-events:none/g) || []).length >= 3, true);
eq('메인 그림 위에는 트리·가랜드를 얹지 않음(눈만)', !season.includes("querySelector('.hero-pic')") && css.includes('.season-garland,.season-tree{display:none!important}'), true);
eq('눈은 글자·그림 뒤에서 내림', /\.season-snow\{z-index:0\}/.test(css), true);
console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
