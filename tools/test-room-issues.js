// 자동 회귀 시험: 방 단위 이상치 검사(js/measure.js roomIssues)
// 실행: node tools/test-room-issues.js   (설치 없이 돌아요. 실패하면 종료 코드 1)
// 1) 정상 샘플(저장소의 단지 집 전부)에서는 경고가 하나도 없어야 해요.
// 2) 일부러 망가뜨린 집에서는 그 방 이름이 들어간 경고가 떠야 해요.
const fs = require('fs'), path = require('path');
const M = require(path.join(__dirname, '..', 'js', 'measure.js'));
const SAMPLES = path.join(__dirname, '..', 'samples');
const load = n => JSON.parse(fs.readFileSync(path.join(SAMPLES, n, 'house.json'), 'utf8'));
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) fail++; };

// 1) 정상 샘플
for (const n of fs.readdirSync(SAMPLES).filter(n => fs.existsSync(path.join(SAMPLES, n, 'house.json')))) {
  const is = M.roomIssues(load(n));
  ok(is.length === 0, `정상 ${n}: 경고 ${is.length}개${is.length ? ' → ' + is.join(' | ') : ''}`);
}

// 2) 일부러 틀린 결과
const base = 'goyang-55a';
const find = (h, re) => h.rooms.find(r => re.test(r.name));
const cases = [
  {
    name: '현관이 거실 자리에 잡힘(현관이 거실만큼 큼)', want: /현관/,
    make: h => { const lv = find(h, /거실/), en = find(h, /^현관$/); h.rooms = h.rooms.filter(r => r !== en); lv.name = '현관'; return h; },
  },
  {
    name: '욕실 이름이 침실 안에 잡힘(같은 영역이 두 방에 중복)', want: /욕실1|침실1/,
    make: h => { find(h, /욕실1/).posMm = find(h, /침실1/).posMm.map(v => v + 300); return h; },
  },
  {
    name: '침실과 거실 사이 벽을 놓침', want: /침실/,
    make: h => {
      // 침실1 이름 자리와 거실 이름 자리 사이의 벽 가운데를 2m 넘게 뚫어요 (두 방 사이 벽을 놓친 결과. 벽 끝은 남겨 집 밖과는 안 통해요)
      const a = find(h, /침실1/).posMm, b = find(h, /거실/).posMm;
      const cross = r => { for (let k = 0; k <= 200; k++) { const x = a[0] + (b[0] - a[0]) * k / 200, y = a[1] + (b[1] - a[1]) * k / 200; if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return true; } return false; };
      h.walls = [].concat(...h.walls.map(w => {
        if (!cross(w)) return [w];
        const vert = w[3] - w[1] > w[2] - w[0], k = 400;
        return vert ? [[w[0], w[1], w[2], w[1] + k], [w[0], w[3] - k, w[2], w[3]]] : [[w[0], w[1], w[0] + k, w[3]], [w[2] - k, w[1], w[2], w[3]]];
      }));
      h.doors = (h.doors || []).filter(d => !cross(d.rectMm));
      return h;
    },
  },
  {
    name: '거실·주방 이름을 못 읽어 현관 혼자 트인 공간을 차지(QA 18㎡ 현관과 같은 모양)', want: /현관/,
    make: h => { h.rooms = h.rooms.filter(r => !/거실|주방|현관창고/.test(r.name)); const en = find(h, /^현관$/); en.src = 'geo'; en.areaM2 = null; h.splits = []; return h; }   /* 이름을 못 읽은 집은 바닥 경계도 없어요 */,
  },
  {
    name: '현관창고가 거실 넓이로 잡힘', want: /현관창고/,
    make: h => { find(h, /현관창고/).areaM2 = 16; return h; },
  },
  {
    name: '거실·침실이 주방/식당 하나로 섞임(민락 38㎡ 주방/식당과 같은 모양)', want: /주방\/식당/,
    make: h => { h.rooms = h.rooms.filter(r => !/거실|^현관$|현관창고/.test(r.name)); const k = find(h, /주방/); k.src = 'geo'; k.areaM2 = null; return h; },
  },
];
for (const c of cases) {
  const h = c.make(load(base)), is = M.roomIssues(h);
  ok(is.some(t => c.want.test(t)), `틀린 결과 '${c.name}': ${is.length ? is.join(' | ') : '경고 없음'}`);
}
console.log(fail ? `\n실패 ${fail}개` : '\n모두 통과');
process.exit(fail ? 1 : 0);
