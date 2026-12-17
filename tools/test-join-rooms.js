// 자동 회귀 시험: 같은 이름의 방을 합치는 규칙(autoplan joinSame)
// 실행: node tools/test-join-rooms.js   (브라우저·설치 없이 돌아요. 실패하면 종료 코드 1)
//
// 2026-12-15 버그: 장항 44A 발코니가 가운데 벽 토막 아래 틈을 '문'으로 찾아 두 덩어리로 나뉘고,
// 이름표 위치에 따라 발코니가 2곳(방 10곳 + 같은 이름 경고)이 되거나 한쪽이 빠졌어요(넓이 절반).
// 합치는 기준: 이름이 같고, 두 덩어리 사이 열린 곳 하나가 맞닿는 단면 전체(80% 이상)를 가로지를 때(= 사이에 벽 없음).
const fs = require('fs'), path = require('path');
const A = new Function(fs.readFileSync(path.join(__dirname, '..', 'js', 'autoplan.js'), 'utf8') + ';return MirijipAuto;')();

// W×H 바닥 덩어리 그림: ids = [[x0,x1,id], ...] (세로 전체), 틈은 0(벽 또는 열린 곳 자리)
function grid(W, H, cols, wallRows = []) {
  const lab = new Int32Array(W * H);
  for (const [x0, x1, id] of cols) for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) lab[y * W + x] = id;
  return lab;
}
const room = (name, cid, x0, x1, H, guessed = false) => ({ name, cid, x: (x0 + x1) / 2, y: H / 2, area: (x1 - x0) * H / 1000, box: [x0, 0, x1, H], guessed, ext: 0, zones: [] });
let fail = 0;
function check(name, res, opens, lab, W, H, wantN, wantJoin) {
  A.joinSame(res, opens, lab, W, H, 1);
  const joined = opens.some(o => o.joins), ok = res.length === wantN && joined === wantJoin;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} → 방 ${res.length}곳 (${res.map(r => r.name + ' ' + r.area.toFixed(2)).join(', ')}), 틈을 문에서 뺌: ${joined}`);
}
const W = 100, H = 40;
// 1) 실제 버그 모양: 발코니가 가로지르는 '문' 하나로 둘로 나뉨(읽은 이름 + 짐작한 이름) → 하나로
{
  const lab = grid(W, H, [[0, 45, 1], [55, 100, 2]]);
  check('발코니가 단면 전체를 가로지르는 틈으로 나뉨', [room('발코니', 1, 0, 45, H, true), room('발코니', 2, 55, 100, H)], [{ kind: 'door', rect: [45, 0, 55, 40] }], lab, W, H, 1, true);
}
// 2) 벽으로 나뉜 발코니 두 곳(사이에 열린 곳 없음) → 그대로 2곳 (같은 이름 경고는 create.js가 띄움)
{
  const lab = grid(W, H, [[0, 45, 1], [55, 100, 2]]);
  check('벽으로 나뉜 발코니 두 곳', [room('발코니', 1, 0, 45, H), room('발코니', 2, 55, 100, H, true)], [], lab, W, H, 2, false);
}
// 3) 벽에 난 좁은 문으로 이어진 같은 이름 두 곳(문 폭 10 < 단면 40의 80%) → 그대로
{
  const lab = grid(W, H, [[0, 45, 1], [55, 100, 2]]);
  for (let y = 0; y < H; y++) for (let x = 45; x < 55; x++) lab[y * W + x] = 0;
  check('벽에 난 좁은 문으로 이어진 발코니 두 곳', [room('발코니', 1, 0, 45, H), room('발코니', 2, 55, 100, H)], [{ kind: 'door', rect: [45, 15, 55, 25] }], lab, W, H, 2, false);
}
// 4) 이름이 다르면(발코니 | 실외기실) 단면 전체가 트여도 합치지 않아요
{
  const lab = grid(W, H, [[0, 45, 1], [55, 100, 2]]);
  check('이름이 다른 두 곳(발코니·실외기실)', [room('발코니', 1, 0, 45, H), room('실외기실', 2, 55, 100, H)], [{ kind: 'door', rect: [45, 0, 55, 40] }], lab, W, H, 2, false);
}
// 5) 현관문은 열린 곳으로 보지 않아요
{
  const lab = grid(W, H, [[0, 45, 1], [55, 100, 2]]);
  check('현관문으로 맞닿은 같은 이름', [room('현관', 1, 0, 45, H), room('현관', 2, 55, 100, H)], [{ kind: 'entry', rect: [45, 0, 55, 40] }], lab, W, H, 2, false);
}
// 6) 세 조각(틈 두 개)도 한 곳으로
{
  const lab = grid(150, H, [[0, 45, 1], [55, 95, 2], [105, 150, 3]]);
  check('틈 두 개로 세 조각', [room('발코니', 1, 0, 45, H, true), room('발코니', 2, 55, 95, H), room('발코니 2', 3, 105, 150, H, true)], [{ kind: 'door', rect: [45, 0, 55, 40] }, { kind: 'window', rect: [95, 0, 105, 40] }], lab, 150, H, 1, true);
}

// 7) 조각 덩어리: 큰 발코니 옆 작은 짐작 발코니·이름 읽은 방 옆 작은 짐작 방은 빼고, 홀로 떨어진 작은 발코니는 둬요
{
  const res=[{name:'발코니1',area:4,box:[0,0,100,40]},{name:'발코니',area:1.2,guessed:true,box:[105,0,130,40]},{name:'침실1',area:10,box:[0,50,100,90]},{name:'방',area:1.5,guessed:true,box:[105,50,130,90]},{name:'발코니',area:1.2,guessed:true,box:[500,500,530,540]}];
  A.dropFragments(res,10);
  const ok=res.length===3; if(!ok)fail++;
  console.log(`${ok?'OK  ':'FAIL'} 조각 덩어리 정리 → 방 ${res.length}곳 (${res.map(r=>r.name).join(', ')})`);
}
// 8) 작은 짐작 욕실 조각: 큰 방 옆 1.6㎡ 미만 짐작 욕실은 빼고, 홀로 떨어진 작은 욕실·읽은 욕실은 둬요
//    (2026-12-17 민락: 욕실이 설비 선으로 갈라진 조각과 발코니 안 조각이 욕실 4·5로 나왔어요)
{
  const res=[{name:'욕실',area:2.1,guessed:true,box:[0,0,60,80]},{name:'욕실',area:1.2,guessed:true,box:[65,0,110,40]},{name:'발코니1',area:4,box:[0,100,120,140]},{name:'욕실',area:1.2,guessed:true,box:[10,105,50,135]},{name:'욕실',area:1.2,guessed:true,box:[500,500,540,540]},{name:'욕실',area:1.2,box:[130,0,170,40]}];
  A.dropFragments(res,10);
  const ok=res.length===4; if(!ok)fail++;
  console.log(`${ok?'OK  ':'FAIL'} 작은 짐작 욕실 조각 정리 → 방 ${res.length}곳 (${res.map(r=>r.name+' '+r.area).join(', ')})`);
}
// 9) 함께 쓰는 덩어리(거실·주방, area 비어 있음) 옆 작은 짐작 욕실 조각도 빼요 (2026-12-17 민락: 거실 이름을 찾자
//    공유 덩어리 area가 null이 돼 조각 정리가 멈추고 0.93㎡ 욕실 조각이 방으로 남았어요)
{
  const res=[{name:'주방/식당',area:null,shared:true,box:[0,0,200,200]},{name:'거실',area:null,shared:true,box:[0,0,200,200]},{name:'욕실',area:0.93,guessed:true,box:[205,0,230,80]},{name:'욕실',area:3.5,box:[0,300,60,380]}];
  A.dropFragments(res,10);
  const ok=res.length===3 && !res.some(r=>r.area===0.93); if(!ok)fail++;
  console.log(`${ok?'OK  ':'FAIL'} 공유 덩어리 옆 욕실 조각 정리 → 방 ${res.length}곳 (${res.map(r=>r.name).join(', ')})`);
}
console.log(fail ? `\n실패 ${fail}개` : '\n모두 통과');
process.exit(fail ? 1 : 0);
