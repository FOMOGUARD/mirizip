// PDF 쪽 고르기: 글자층에서 주택형 읽기·평면도 쪽 판단 시험 (node tools/test-page-types.js)
const P = require('../js/pages.js'); let bad = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log((ok ? 'OK ' : 'XX ') + name, JSON.stringify(got), ok ? '' : '기대 ' + JSON.stringify(want)); };
eq('55A/55AS는 하나', P.typesFrom('주택면적 구분 55A/55AS 55AH 14G'), ['55A']);
eq('띄어 쓴 55 A', P.typesFrom('A-4블록 신혼희망타운 55 A 주택면적'), ['55A']);
eq('A-4BL은 아님', P.typesFrom('고양창릉 A-4BL 단지'), []);
eq('층 표시는 뺌', P.typesFrom('20F 19F 18F 55A 55B'), ['55A', '55B']);
eq('55F 하나는 주택형', P.typesFrom('55 F 19세대'), ['55F']);
eq('큰 숫자(513A) 뺌', P.typesFrom('513A 612A 46A'), ['46A']);
eq('3개 이상이면 표시 안 함', P.label(['46A', '46B', '55A']), '');
eq('2개까지 표시', P.label(['21A', '26A']), '21A·26A');
eq('평면도 쪽(㎡ 표)', P.planLike('침실1 거실 욕실 발코니 46.98㎡ 19.91㎡ 7.37㎡', ['46A']), true);
eq('마감재 표는 아님', P.planLike('현관 거실 욕실 침실 주방 발코니', ['55A']), false);
eq('주택형 없으면 아님', P.planLike('침실1 거실 욕실 46.98㎡ 19.91㎡ 7.37㎡', []), false);
console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
