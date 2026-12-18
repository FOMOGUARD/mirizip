// 전체 보기 터치 조작 시험 (node tools/test-touch-pan.js)
// 한 손가락 밀기=시점 이동, 두 손가락 비틀기=회전 유지
// 가구 위 터치: 빠른 스와이프=시점 이동, 탭=고르기, 천천히 끌기·길게 누르기=가구 옮기기
const fs = require('fs'), path = require('path');
const v = fs.readFileSync(path.join(__dirname, '../js/viewer.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../css/viewer.css'), 'utf8');
let bad = 0;
const eq = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name); };
eq('한 손가락은 회전이 아니라 이동(PAN)', v.includes('orbit.touches.ONE = THREE.TOUCH.PAN;'), true);
eq('이동은 바닥면을 따라감(위아래로 안 뜸)', v.includes('orbit.screenSpacePanning = false;'), true);
eq('두 손가락은 전용 처리 유지(Orbit 기본 끔)', v.includes('orbit.touches.TWO = null;'), true);
eq('두 손가락 비틀기 회전 유지', /tang\(e\)[\s\S]*?applyAxisAngle\(new THREE\.Vector3\(0, 1, 0\), pan2\.acc\)/.test(v), true);
eq('두 손가락 함께 밀기 이동·벌리기 확대 유지', v.includes('orbit.target.add(move); camera.position.add(move);') && v.includes('off.length() * pan2.d / d'), true);
// 의도 판단 함수를 꺼내 직접 돌려봐요
const intentSrc = v.match(/const F_GESTURE = [\s\S]*?\n\}/)[0];
const intentFn = eval(intentSrc + '; furnGestureIntent');
eq('빠른 스와이프(14px/50ms)는 시점 이동', intentFn(20, 50, false), 'pan');
eq('천천히 끌기(14px/200ms)는 가구 옮기기', intentFn(20, 200, false), 'drag');
eq('고른 가구도 빠른 스와이프는 시점 이동', intentFn(20, 40, true), 'pan');
eq('고른 가구는 조금만 천천히 끌어도 옮기기', intentFn(20, 100, true), 'drag');
eq('아직 안 움직였으면 판단 보류(탭·길게 누르기 대기)', intentFn(5, 0, false), 'wait');
eq('길게 누르면 가구 잡기 타이머', v.includes('F_GESTURE.holdMs') && v.includes('pickupFPend({ clientX: q.lx'), true);
eq('스와이프로는 가구 선택이 안 바뀜(판단 전 selectF 없음)', /const q = fPend =/.test(v) && v.includes("if (intent === 'pan') clearFPend();"), true);
eq('탭하면 가구 고르기', v.includes('dist < 10 && performance.now() - q.t < 450'), true);
eq('마우스는 기존처럼 바로 가구 잡기', v.includes("e.pointerType === 'mouse' || mode !== 'ov'"), true);
eq('휴대폰 가구 카드는 세로형 72px', css.includes('.ftool{flex-direction:column;flex-wrap:nowrap;width:72px;max-width:72px;'), true);
eq('카드 버튼 44px 유지', css.includes('.ftool button{width:100%;padding:4px 2px;') && css.includes('.ftool button,.view .meas button'), true);
eq('길게 누르기 선택·콜아웃 차단(CSS)', css.includes('-webkit-touch-callout:none') && css.includes('-webkit-user-select:none;user-select:none'), true);
eq('입력칸은 선택 예외', css.includes('input,textarea,select,[contenteditable]{-webkit-user-select:text'), true);
eq('contextmenu·selectstart 차단(JS)', v.includes("document.addEventListener('contextmenu', noSelect);") && v.includes("document.addEventListener('selectstart', noSelect);"), true);
eq('세게 밀어도 집을 잃지 않게 중심 범위 제한', v.includes('function clampOverviewTarget()') && v.includes('orbit.update(); clampOverviewTarget();'), true);
eq('안내 문구가 탭·천천히 끌기·길게 누르기로 바뀜', v.includes('가구는 탭해 고르고 천천히 끌거나 길게 눌러 옮기기') && v.includes('mirijip-mhint4'), true);
console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
