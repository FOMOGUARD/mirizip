// 기본 전체보기 미니어처 스타일 정적 검사
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'viewer.html'), 'utf8');
let fail = 0;
const ok = (name, cond) => { console.log((cond ? 'OK  ' : 'FAIL') + ' ' + name); if (!cond) fail++; };
ok('기본값 미니어처 켜짐(?doll=0만 끔)', js.includes("doll = params.get('doll') !== '0'") && html.includes('id="t-doll" aria-pressed="true"'));
ok('벽·창·문을 같은 비율(0.88)로, 넓은 창 위 벽은 숨김', js.includes('const MINI_H = .88') && js.includes('wallG.scale.y = tallG.scale.y = MINI_H; miniHeight(true)') && js.includes('hd.userData.winHead = true'));
ok('앞쪽 위에서 보는 구도, 집 네 귀퉁이가 다 들어오게', js.includes('camera.fov = 36') && js.includes('function fitMiniature()') && js.includes('box8.forEach'));
ok('따뜻한 햇빛/밝은 배경/소프트 섀도', js.includes('sun.color.set(0xffd2a0)') && js.includes('0xfbf8f3') && js.includes('sun.shadow.mapSize.set(2048, 2048)'));
ok('재질 색을 화면 색 그대로(선형 변환)', js.includes('function matLook(on)') && js.includes('matLook(true);'));
ok('빈 집 자동 예시 배치(소파/식탁/침대/트리/유모차)', ["onWall('sofa'", "dollPlace('table'", "['bed', {", "onWall('xtree'", "near('stroller'"].every(t => js.includes(t)));
ok('예시 배치는 문 자리를 안 뒤에, 걸림 검사를 거쳐서', js.includes('if (!stageReady || kitWait) return;') && js.includes('if (blocked(f)) return false;'));
ok('바닥판이 주석에 먹히지 않음', /^ground\.receiveShadow = true; scene\.add\(ground\);/m.test(js));
ok('사진 찍는 동안 예전 색으로', (js.match(/photoLook\(true\);/g) || []).length === 2 && (js.match(/photoLook\(false\);/g) || []).length === 2);
ok('가구 추가 시 예시 배치 자동 교체', js.includes('dollStageBuilt !== stageKey()'));
ok('소품(책/꽃병/과일/전기포트/머그)', ["'books'", "'dVase'", "'dApples'", "'kKettle'", "'kMugs'"].every(t => js.includes(t)));
ok('주방 싱크/인덕션 디테일', js.includes("'kSink'") && js.includes("'kHob'"));   // 실제로 놓이는지는 test-props.js가 봐요
ok('실제 가구 저장과 분리(dollG)', js.includes('const dollG = new THREE.Group()') && !js.includes('furn.push(f); dollG'));
ok('1·3인칭은 실제 높이 복원', js.includes('const on = doll && mode === \'ov\'') && js.includes('wallG.scale.y = tallG.scale.y = low ? .42 : 1'));
ok('방 이름표 유지(배치 usability)', !js.includes('labels.visible = false;\n    camera.fov = 36'));
ok('실사 사진에서 예시 소품 숨김', (js.match(/hide\(dollG\)/g) || []).length >= 1);
if (fail) process.exit(1);
console.log('dollhouse tests passed');
