// 자동 회귀 시험: 이미지에서 치수 숫자를 눌렀을 때 양 끝 눈금을 바르게 찾는지, 그래서 집 크기가 맞는지 확인해요.
// 실행: node tools/test-snap-scale.js   (브라우저·설치 없이 돌아요. 실패하면 종료 코드 1)
//
// 2026-12-15 버그: 페이지 전체 JPG(작은 그림)에서 3720을 누르면 오른쪽 눈금 대신 숫자 '0'의 세로 획을 눈금으로 잡아
// 구간이 절반이 되고, 집이 약 2배(13.0m)로 계산됐어요. 이 시험은 같은 모양의 합성 그림으로 그 계산을 확인해요.
// 장항 44A 아래 치수: 3020 + 3720 = 6740mm (눈금 3개, 치수선 없이 눈금 사이에 숫자만 있음).
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'autoplan.js'), 'utf8');
const A = new Function(src + ';return MirijipAuto;')();

// 숫자 모양(5×7 칸, 1 = 칠함)
const FONT = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
};
// pxPerMm: 그림 배율, tickH/digitH: 눈금·숫자 높이(px), ink: 숫자 진하기(흐린 JPG는 회색), line: 치수선을 그을지
function scene({ pxPerMm, tickH, digitH, ink, tickInk = 60, line = false }) {
  const marks = [0, 3020, 6740], x0 = 80, W = Math.round(x0 * 2 + 6740 * pxPerMm), H = Math.max(60, tickH * 4), cy = H >> 1;
  const gray = new Uint8Array(W * H).fill(250);
  const put = (x, y, v) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) gray[y * W + x] = Math.min(gray[y * W + x], v); };
  const tw = Math.max(1, Math.round(tickH / 10));
  const tx = marks.map(m => x0 + m * pxPerMm);
  tx.forEach(x => { for (let y = cy - tickH / 2; y < cy + tickH / 2; y++) for (let d = 0; d < tw; d++) put(x + d, y, tickInk); });
  if (line) for (let x = tx[0]; x <= tx[2]; x++) put(x, cy, tickInk);
  const nums = [];
  for (let i = 0; i < 2; i++) {
    const t = String(marks[i + 1] - marks[i]), cell = digitH / 7, w = cell * 6 * t.length, left = (tx[i] + tx[i + 1]) / 2 - w / 2;
    // 숫자는 눈금 가운데쯤, 치수선이 있으면 선 바로 위에 써요
    const top = line ? cy - digitH - cell : cy - digitH / 2;
    [...t].forEach((ch, k) => FONT[ch].forEach((row, ry) => [...row].forEach((b, rx) => {
      if (b === '1') for (let yy = 0; yy < cell; yy++) for (let xx = 0; xx < cell; xx++) put(left + (k * 6 + rx) * cell + xx, top + ry * cell + yy, ink);
    })));
    nums.push({ v: +t, x: left + w / 2, y: top + digitH / 2, w });
  }
  return { P: { W, H, gray }, tx, nums };
}

const IMG = { skipText: true, dark: 160 };   // create.js가 이미지일 때 넘기는 값과 같아요
const cases = [
  // 실제로 틀렸던 72dpi 페이지 JPG와 비슷한 크기(숫자 획이 눈금 높이의 절반쯤, 회색)
  // 실제로 틀렸던 72dpi 페이지 JPG(1361×936)를 3배로 늘린 그림과 같은 모양: 눈금이 회색으로 흐리고, 숫자 획이 눈금만큼 길어요
  { name: '페이지 JPG 72dpi', pxPerMm: 441 / 3720, tickH: 17, digitH: 15, ink: 105, tickInk: 140 },
  { name: '페이지 JPG 72dpi(숫자 더 진함)', pxPerMm: 441 / 3720, tickH: 18, digitH: 16, ink: 70, tickInk: 135 },
  { name: '작은 캡처', pxPerMm: 0.05, tickH: 10, digitH: 7, ink: 130 },
  { name: '보통 크기', pxPerMm: 0.12, tickH: 30, digitH: 16, ink: 90 },
  { name: '큰 그림', pxPerMm: 0.3, tickH: 60, digitH: 30, ink: 60 },
  { name: '치수선이 있는 그림', pxPerMm: 0.12, tickH: 30, digitH: 16, ink: 90, line: true },
];
let fail = 0;
for (const c of cases) {
  const { P, tx, nums } = scene(c);
  for (const n of nums) {
    // 숫자 가운데·왼쪽·오른쪽 끝을 눌러 봐요 (사람마다 누르는 곳이 달라요)
    for (const off of [0, -0.35, 0.35]) {
      const x = n.x + off * n.w, r = A.snapDim(P, x, n.y, IMG);
      const want = n.v * c.pxPerMm;
      const got = r ? Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]) : 0;
      // 이 구간으로 맞춘 축척으로 잰 집 전체 폭(6740mm)
      const houseM = got ? (tx[2] - tx[0]) * (n.v / got) / 1000 : 0;
      const ok = r && Math.abs(houseM / 6.74 - 1) <= 0.05;
      if (!ok) fail++;
      const old = A.snapDim(P, x, n.y), oldM = old ? ((tx[2] - tx[0]) * n.v / Math.hypot(old[1][0] - old[0][0], old[1][1] - old[0][1]) / 1000).toFixed(2) : '없음';
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.name} · ${n.v} · 누른 곳 ${off >= 0 ? '+' : ''}${off} → 구간 ${got.toFixed(1)}px(정답 ${want.toFixed(1)}) · 집 폭 ${houseM.toFixed(2)}m (기준 6.74m, 고치기 전 방식 ${oldM}m)`);
    }
  }
}
console.log(fail ? `\n실패 ${fail}개` : '\n모두 통과');
process.exit(fail ? 1 : 0);
