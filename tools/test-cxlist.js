// 단지 목록 시험: 입주 시기 묶음·줄 순서·검색, 목록 자료 형식. 실행: node tools/test-cxlist.js
const C = require('../js/cxlist.js'), cat = require('../samples/catalog.json').complexes, now = new Date(2027, 0, 2);
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'OK   ' : 'FAIL ') + n, c ? '' : x); };
const a = [{ name: '가', moveIn: '' }, { name: '나', moveIn: '2022-04', moved: true }, { name: '다', moveIn: '2027-11' }, { name: '라', moveIn: '2027-01' }, { name: '마', moveIn: '2025-07', moved: true }, { name: '바', moveIn: '2028-06' }];
ok('가까운 예정 → 최근 입주 → 미정', C.sort(a, now).map(c => c.name).join('') === '라다바마나가', C.sort(a, now).map(c => c.name).join(''));
ok('묶음과 개수', JSON.stringify(C.buckets(a, now).map(b => [b.label, b.n])) === JSON.stringify([['2027년 상반기', 1], ['2027년 하반기', 1], ['2028년 상반기', 1], ['입주한 단지', 2], ['미정', 1]]), JSON.stringify(C.buckets(a, now)));
ok('글', C.text(a[2]) === '2027년 11월 입주 예정' && C.text(a[1]) === '2022년 4월 입주' && C.text(a[0]) === '입주 시기 미정');
ok('지난 예정은 입주한 단지로', C.bucket(a[3], new Date(2027, 1, 1)).id === 'done' && C.bucket(a[3], new Date(2027, 0, 31)).id === '2027h1');
ok('목록 자료의 입주 시기 형식', cat.every(c => c.moveIn === '' || /^20\d\d-(0[1-9]|1[0-2])$/.test(c.moveIn)));
const f = q => cat.filter(c => C.match(c, q)).map(c => c.id).join();
ok('검색: 이름·지역·입주 시기·별칭', f('창릉') === 'goyang-a4' && f('수원') === 'suwon-a5' && f('2027년 11월') === 'seongnam-a4,bucheon-a5a6' && f('파라곤') === 'dongtan2-a58' && f('없는곳') === '', [f('창릉'), f('2027년 11월'), f('파라곤')].join(' / '));
console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
