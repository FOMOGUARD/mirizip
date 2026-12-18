// 전체 보기 터치 조작 시험 (node tools/test-touch-pan.js)
// 한 손가락 밀기=시점 이동, 두 손가락 비틀기=회전 유지, 가구 위 한 손가락=가구 옮기기 우선
const fs = require('fs'), path = require('path');
const v = fs.readFileSync(path.join(__dirname, '../js/viewer.js'), 'utf8');
let bad = 0;
const eq = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name); };
eq('한 손가락은 회전이 아니라 이동(PAN)', v.includes('orbit.touches.ONE = THREE.TOUCH.PAN;'), true);
eq('이동은 바닥면을 따라감(위아래로 안 뜸)', v.includes('orbit.screenSpacePanning = false;'), true);
eq('두 손가락은 전용 처리 유지(Orbit 기본 끔)', v.includes('orbit.touches.TWO = null;'), true);
eq('두 손가락 비틀기 회전 유지', /tang\(e\)[\s\S]*?applyAxisAngle\(new THREE\.Vector3\(0, 1, 0\), pan2\.acc\)/.test(v), true);
eq('두 손가락 함께 밀기 이동·벌리기 확대 유지', v.includes('orbit.target.add(move); camera.position.add(move);') && v.includes('off.length() * pan2.d / d'), true);
eq('가구 위 한 손가락은 가구 옮기기 우선(capture+전파 차단)', /addEventListener\('pointerdown', e => \{\n  if \(measuring\) return;[\s\S]*?orbit\.enabled = false; cv\.setPointerCapture\(e\.pointerId\); e\.stopImmediatePropagation\(\);/.test(v), true);
eq('세게 밀어도 집을 잃지 않게 중심 범위 제한', v.includes('function clampOverviewTarget()') && v.includes('orbit.update(); clampOverviewTarget();'), true);
eq('안내 문구가 한 손가락 이동·비틀기 회전으로 바뀜', v.includes('<b>한 손가락 밀기</b> 이동') && v.includes('한 손가락 밀어 이동 · 두 손가락 비틀어 돌리기'), true);
console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
