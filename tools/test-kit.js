// 가구 모델 묶음(models/kit.bin, kit2.bin, kit3.bin) 검사: 파일이 깨지지 않았고, 치수가 약속과 같고, 못 받아도 예전 모양으로 그리는지 봐요.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK ' : 'FAIL ') + n + (c ? '' : ' ' + m)); if (!c) fail++; };
const all = [];
for (const file of ['kit.bin', 'kit2.bin', 'kit3.bin']) {
const b = fs.readFileSync(path.join(root, 'models/' + file)), n = b.readUInt32LE(4), head = JSON.parse(b.toString('utf8', 8, 8 + n)), base = 8 + n;
ok(file + ' 머리글', b.toString('latin1', 0, 4) === 'MSK1'); ok('휴대폰에서 받을 만한 크기(2MB 아래)', b.length < 2e6, b.length);
const bad = []; all.push(...Object.keys(head));
for (const k in head) { const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const [role, nv, ni, s, oP, oN, oU, oC, oI] of head[k].p) {
    if (base + oI + ni * 2 > b.length) bad.push(k + ':끝을 넘음');
    for (let i = 0; i < nv * 3; i++) { const v = b.readInt16LE(base + oP + i * 2) / 32767 * s; lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }
    for (let i = 0; i < ni; i++) if (b.readUInt16LE(base + oI + i * 2) >= nv) { bad.push(k + ':' + role + ' 면 번호'); break; } }
  const [w, d, h] = head[k].d; if (w && (Math.abs(hi[0] - lo[0] - w) > .005 || Math.abs(hi[2] - lo[2] - d) > .005 || (k !== 'desk' && Math.abs(hi[1] - h) > .005) || lo[1] < -.002)) bad.push(k + ':크기'); }
ok(`모델 ${Object.keys(head).length}개의 크기·면이 맞음`, !bad.length, bad.join(', '));
}
ok('세 묶음에 같은 이름이 없음', new Set(all).size === all.length);
const js = fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8');
ok('못 받으면 예전 모양으로', js.includes('if (!kitFurn(g, f, t, w, d, h, col)) switch (t.m)') && js.includes("clearTimeout(late); show();"));
ok('시험판에도 models 폴더를 올림', fs.readFileSync(path.join(root, 'tools/stage.sh'), 'utf8').includes(' models '));
{ const types = [...js.matchAll(/(\w+): \{ cat: \d, n: '[^']*', m: '(\w+)', w: \d+, d: \d+, h: \d+, c: 0x\w+, k: \d \}/g)], no = types.filter(([, k, m]) => !all.includes(k === 'playmat' ? 'playmat' : m)).map(q => q[1]);
  ok(`새 모델을 쓰는 가구 ${types.length}가지에 모두 모델이 있음`, types.length > 50 && !no.length, no.join(', ')); }
if (fail) process.exit(1); console.log('\n모두 통과');
