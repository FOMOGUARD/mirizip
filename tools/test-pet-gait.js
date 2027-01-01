// 반려동물 걸음 시험: 디딘 발이 바닥에서 미끄러지거나 파묻히지 않는지, 네 발이 제 차례에 움직이는지 숫자로 확인해요. (모양은 그리지 않아요)
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-pet-gait.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'); global.THREE = require(path.join(process.env.THREE_DIR, 'build/three.cjs')); global.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
require(path.join(root, 'js/pets.js')); let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
for (const kind of ['cat', 'dog']) {
  const b = fs.readFileSync(path.join(root, `models/${kind}.bin`)), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); ok(kind + ' 파일 크기', b.length < 1.2e6, Math.round(b.length / 1024) + 'KB');
  for (const sp of [.4, .8, 1.2, 1.6, 3]) {
    const m = MirijipPets.parse(THREE, ab, kind), s = {}, feet = ['hpaR', 'fpaR', 'hpaL', 'fpaL'], v = new THREE.Vector3(), dt = 1 / 60, last = {}; let slip = 0, n = 0, low = 9, nan = false, air = 0, T = 0; const lift = feet.map(() => 0), down = {};
    for (let i = 0; i < 300; i++) { MirijipPets.animate(m, s, sp * dt, 0, dt, T += dt); m.group.position.z -= sp * dt; m.group.updateMatrixWorld(true); if (i < 90) continue; let on = 0;
      feet.forEach((k, j) => { m.by[k].getWorldPosition(v); if (!isFinite(v.x + v.y + v.z)) nan = true; const g = v.y < m.by[k].userData.at[1] + .0045; low = Math.min(low, v.y); if (g) { on++; if (last[k] && last[k].g) { slip += Math.abs(v.z - last[k].z) / (sp * dt); n++; } else if (last[k]) lift[j]++; } last[k] = { g, z: v.z }; }); if (!on) air++; }
    ok(`${kind} ${sp}m/s`, !nan && slip / n < .2 && low > .006 && lift.every(q => q >= 3), `디딘 발 미끄러짐 ${(slip / n * 100).toFixed(0)}%, 가장 낮은 발 ${(low * 1000).toFixed(1)}mm, 발마다 디딘 횟수 ${lift}, 네 발이 다 뜬 때 ${(air / 2.1).toFixed(0)}%`); }
}
if (fail) process.exit(1); console.log('\n모두 통과');
