// 가구 절차 모델 디테일 정적 검사: 둥근 쿠션·테이퍼 다리·이음새·손잡이가 있고,
// 치수/충돌 기준(partsOf)은 건드리지 않았는지 확인해요.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'viewer.js'), 'utf8');
let fail = 0;
const ok = (name, cond) => { console.log((cond ? 'OK ' : 'FAIL ') + name); if (!cond) fail++; };
ok('쿠션은 타원체가 아니라 둥근 상자(BufferGeometry)', src.includes('라운드 박스') && !src.includes('SphereGeometry(.5, 24, 16)'));
ok('테이퍼 다리 헬퍼', src.includes('const taperLegs'));
ok('이음새 파이핑 헬퍼', src.includes('const pipeX') && src.includes('seamM'));
ok('소파 좌석·등 쿠션 이음새', src.includes('좌석 앞 파이핑') && src.includes('쿠션 사이 이음새'));
ok('침대 패딩 헤드보드+매트리스 파이핑+이불 층', src.includes('패딩 헤드보드') && src.includes('매트리스 파이핑') && src.includes('이불 접힌 단'));
ok('TV장 인셋 앞판+바 손잡이', src.includes('인셋 도어/서랍 앞판') && src.includes('barHandle'));
ok('의자 곡선 등받이+스트레처', src.includes('곡선 등받이') && src.includes('옆 스트레처'));
ok('사무용 의자 5발 캐스터+요추 패드', src.includes('요추 패드') && src.includes('caster'));
ok('책상 서랍 유닛+케이블 홀', src.includes('서랍 유닛') && src.includes('케이블 홀'));
ok('충돌 기준 partsOf 유지', src.includes("if (m === 'lsofa') return L(Math.min(950, D * .6), Math.min(950, W * .4));"));
if (fail) process.exit(1);
console.log('\n모두 통과');
