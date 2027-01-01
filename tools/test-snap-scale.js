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

// ---------- 2. 숫자 방향에 맞는 구간 고르기 (snapPick, 이미지 숫자 확인 화면이 쓰는 것) ----------
// 2026-12-15 QA: 44A 페이지 전체 JPG에서 아래 치수 3720을 첫 번째로 누르면 가로 구간이 아니라 세로 구간이 잡혀
// 집이 엉뚱한 크기가 됐어요. snapDim은 누른 점 높이에서 가로 눈금을 못 찾으면 방향을 따지지 않고 세로를 썼어요.
// (숫자보다 조금 위, 벽과 숫자 사이를 누르면 '발코니 벽 아래 끝 ~ 숫자 윗부분'을 세로 구간으로 잡음)
// 이 시험은 실제 그림(장항 44A 72dpi 페이지 JPG를 만들기 화면이 늘린 1960×2205 그림의 아래쪽)을 써요.
const zlib = require('zlib');
function loadFixture(name, W, H) {
  const d = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', name)));
  let i = 0; const tok = [];
  while (tok.length < 4) { if (d[i] === 35) { while (d[i] !== 10) i++; i++; continue; } let t = ''; while (d[i] > 32) t += String.fromCharCode(d[i++]); i++; if (t) tok.push(t); }
  const w = +tok[1], h = +tok[2], gray = new Uint8Array(W * H).fill(250);
  gray.set(d.subarray(i, i + w * h), (H - h) * W);   // 위쪽(평면도 대부분)은 빼고 아래쪽만 담았어요
  return { W, H, gray };
}
{
  const P = loadFixture('jh44a-page72-bottom.pgm.gz', 1960, 2205);
  // 원래 JPG(1361×936) 좌표 → 늘린 그림 좌표 (만들기 화면이 고른 집 부분: x 81.66, y 61.245, 폭 653.28, 높이 734.94)
  const hi = (x, y) => [(x - 81.66) * 1960 / 653.28, (y - 61.245) * 2205 / 734.94];
  const houseHi = (548 - 279) * 1960 / 653.28;   // 집 전체 폭 6740mm(3020+3720)의 그림 길이
  const pickCases = [
    // [이름, 누른 곳(원래 JPG 좌표), 숫자(mm), 기대: 'h'|'v' 확정 또는 'none'(확정하지 않음)]
    ['아래 3720 가운데', 471, 678, 3720, 'h'],
    ['아래 3720 왼쪽 끝', 464, 678, 3720, 'h'],
    ['아래 3720 오른쪽 끝', 478, 678, 3720, 'h'],
    ['아래 3720 조금 위', 470, 660, 3720, 'h'],
    ['아래 3020 가운데', 341, 678, 3020, 'h'],
    ['3720 위 벽과 숫자 사이(예전엔 세로 140px → 집 20m)', 470, 652, 3720, 'none'],
    ['오른쪽 세로 1500', 590, 600, 1500, 'v'],
    ['왼쪽 세로 1500', 232, 600, 1500, 'v'],
    ['숫자 아닌 눈금', 399, 678, 0, 'none'],
  ];
  for (const [name, x, y, mm, want] of pickCases) {
    const [hx, hy] = hi(x, y), r = A.snapPick(P, hx, hy, IMG), c = r.sure ? r.cands[0] : null;
    let ok, note;
    if (want === 'none') { ok = !r.sure; note = r.sure ? `${c.dir} 구간을 확정해 버림` : `확정 안 함(후보 ${r.cands.length}개)`; }
    else {
      ok = !!c && c.dir === want;
      // 가로 치수면 그 구간으로 맞춘 축척으로 집 전체 폭(6740mm)을 재요. 완료 기준: 6.40~7.08m
      if (ok && want === 'h') { const m = houseHi * mm / c.len / 1000; ok = m >= 6.40 && m <= 7.08; note = `가로 ${c.len.toFixed(0)}px → 집 폭 ${m.toFixed(2)}m`; }
      else if (ok) { const m = c.len * 3720 / (147 * 1960 / 653.28) / 1000; ok = Math.abs(m - mm / 1000) < .15; note = `세로 ${c.len.toFixed(0)}px → ${m.toFixed(2)}m(도면 ${mm / 1000}m)`; }
      else note = c ? `${c.dir} 구간으로 잡음` : `확정 못 함(숫자 ${r.text ? '찾음' : '못 찾음'}, 후보 ${r.cands.length}개)`;
    }
    if (!ok) fail++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} 실제 그림 · ${name} → ${note}`);
  }
}
// 합성 그림: 옆에 세로로 적힌 숫자(그림을 돌린 것)는 세로 구간으로만 잡혀야 해요
for (const c of cases) {
  const { P, nums } = scene(c), T = new Uint8Array(P.W * P.H);
  for (let y = 0; y < P.H; y++) for (let x = 0; x < P.W; x++) T[x * P.H + y] = P.gray[y * P.W + x];
  const R = { W: P.H, H: P.W, gray: T };
  for (const n of nums) {
    const h = A.snapPick(P, n.x, n.y, IMG), v = A.snapPick(R, n.y, n.x, IMG), want = n.v * c.pxPerMm;
    const okH = h.sure && h.cands[0].dir === 'h' && Math.abs(h.cands[0].len / want - 1) < .05;
    const okV = v.sure && v.cands[0].dir === 'v' && Math.abs(v.cands[0].len / want - 1) < .05;
    if (!okH) fail++; if (!okV) fail++;
    console.log(`${okH ? 'OK  ' : 'FAIL'} 합성 ${c.name} · 가로 숫자 ${n.v} → ${h.sure ? h.cands[0].dir + ' ' + h.cands[0].len.toFixed(1) + 'px' : '확정 못 함'} (정답 가로 ${want.toFixed(1)}px)`);
    console.log(`${okV ? 'OK  ' : 'FAIL'} 합성 ${c.name} · 세로 숫자 ${n.v} → ${v.sure ? v.cands[0].dir + ' ' + v.cands[0].len.toFixed(1) + 'px' : '확정 못 함'} (정답 세로 ${want.toFixed(1)}px)`);
  }
}
console.log(fail ? `\n실패 ${fail}개` : '\n모두 통과');
process.exit(fail ? 1 : 0);
