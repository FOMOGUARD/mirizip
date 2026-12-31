// 전체 보기 터치 조작 시험 (node tools/test-touch-pan.js)
// 한 손가락 밀기=시점 이동, 두 손가락 비틀기=회전 유지
// 가구 위 터치: 빠른 스와이프=시점 이동, 탭=고르기, 천천히 끌기·길게 누르기=가구 옮기기
const fs = require('fs'), path = require('path');
const v = fs.readFileSync(path.join(__dirname, '../js/viewer.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../css/viewer.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../viewer.html'), 'utf8');
let bad = 0;
const eq = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name); };
eq('한 손가락은 회전이 아니라 이동(PAN)', v.includes('orbit.touches.ONE = THREE.TOUCH.PAN;'), true);
eq('이동은 바닥면을 따라감(위아래로 안 뜸)', v.includes('orbit.screenSpacePanning = false;'), true);
eq('PC 왼쪽 드래그는 회전, 오른쪽 드래그는 이동', v.includes('LEFT: THREE.MOUSE.ROTATE') && v.includes('RIGHT: THREE.MOUSE.PAN'), true);
eq('고정·예시 가구는 꾹 눌러야 잡힘', v.includes('held ? F_GESTURE.lockHoldMs : F_GESTURE.holdMs') && v.includes('if (q.held) { if (dist > F_GESTURE.lockSlopPx) clearFPend(); return; }'), true);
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
eq('길게 누르면 가구 잡기 타이머', v.includes('F_GESTURE.lockHoldMs : F_GESTURE.holdMs') && v.includes('return pickupFPend(e)'), true);
eq('스와이프로는 가구 선택이 안 바뀜(판단 전 selectF 없음)', /q = fPend = \{/.test(v) && v.includes("if (intent === 'pan') clearFPend();"), true);
eq('톡 누르면 아무것도 안 고름', v.includes('톡 누르기는 아무것도 고치지 않아요') && !/dblTap/.test(v), true);
eq('마우스도 휴대폰과 같은 규칙으로 가구 잡기', v.includes("if (!held && e.pointerType === 'mouse')"), false);
eq('휴대폰 가구 바는 낮은 가로 한 줄(세로 카드 아님)', css.includes('.ftool{flex-direction:row;flex-wrap:nowrap;gap:0;max-width:min(94vw,336px);padding:1px 2px}') && !css.includes('width:72px'), true);
eq('이름 말줄임 + 잘 들어가요 문구 전체 표시(짤림 없음)', css.includes('.ftool .finfo{max-width:132px;') && css.includes('.ftool .finfo .st{margin-left:0;padding-left:0;max-width:none;overflow:visible;'), true);
eq('모바일은 아이콘 버튼만(라벨 숨김) 40px·높이 44px', css.includes('.ftool .flab{display:none}') && css.includes('.ftool button{flex:none;width:40px;min-height:44px;'), true);
eq('익숙한 선 아이콘(SVG) 사용, 이모지 아님', (html.match(/<span class="fic" aria-hidden="true"><svg/g) || []).length === 5 && !html.includes('📌</span>'), true);
eq('아이콘 버튼에 aria-label', html.includes('id="fCopy" title="복사" aria-label="복사"') && html.includes('id="fTrash" title="지우기" aria-label="지우기"'), true);
eq('길게 누르기 선택·콜아웃 차단(CSS)', css.includes('-webkit-touch-callout:none') && css.includes('-webkit-user-select:none;user-select:none'), true);
eq('입력칸은 선택 예외', css.includes('input,textarea,select,[contenteditable]{-webkit-user-select:text'), true);
eq('contextmenu·selectstart 차단(JS)', v.includes("document.addEventListener('contextmenu', noSelect);") && v.includes("document.addEventListener('selectstart', noSelect);"), true);
eq('세게 밀어도 집을 잃지 않게 중심 범위 제한', v.includes('function clampOverviewTarget()') && v.includes('orbit.update(); clampOverviewTarget();'), true);
eq('안내 문구가 꾹 누르기를 알려줌', v.includes('가구·벽·바닥은 꾹 누르면 고칠 수 있어요') && v.includes('mirijip-mhint5'), true);
eq('조이스틱·3D·손잡이 터치가 앱 화면을 끌어내리지 않게 막음(passive 아님)', v.includes('for (const el of [joy, cv, grip])') && v.includes('el.addEventListener(t, holdTouch, { passive: false })'), true);
console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
