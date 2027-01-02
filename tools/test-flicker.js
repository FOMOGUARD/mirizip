// 창 아래에 두 면이 똑같은 자리에 겹쳐 깜박이지 않는지 (미니어처 전체 보기, 위를 보는 면)
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-flicker.js [집 주소 ...]
const fs = require('fs'), path = require('path'), http = require('http'), ROOT = path.join(__dirname, '..'), T3 = process.env.THREE_DIR;
if (!T3) { console.log('THREE_DIR이 없어서 건너뛰어요'); process.exit(0); }
const houses = process.argv.slice(2).length ? process.argv.slice(2) : ['samples/sample-84a', 'samples/goyang-55a'], TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
// 창 둘레의 낮은 면 가운데, 재질이 다른데 높이 차이가 0.5mm도 안 되게 겹친 곳을 찾아요 (투명한 그림자끼리는 괜찮아요)
const find = `(() => { scene.updateMatrixWorld(true); const F = [], v = [0, 1, 2].map(() => new THREE.Vector3()), W = windows.map(w => { const r = w.rectMm; return [wx(r[0]), wz(r[1]), wx(r[2]), wz(r[3])]; });
  [wallG, tallG, upper, hung, doorG, shellG, frameG, deckG, railG].forEach(g => g.traverseVisible(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count, ms = [].concat(o.material), gs = ms.length > 1 ? o.geometry.groups : [{ start: 0, count: N, materialIndex: 0 }];
    gs.forEach(q => { const m = ms[q.materialIndex]; if (!m || !m.visible || m.transparent) return; for (let i = q.start; i < Math.min(N, q.start + q.count); i += 3) { v.forEach((p, k) => p.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      const ys = v.map(p => p.y), y = Math.min(...ys); if (Math.max(...ys) - y > 1e-4 || y < .005 || (v[1].z - v[0].z) * (v[2].x - v[0].x) - (v[1].x - v[0].x) * (v[2].z - v[0].z) <= 0) continue;
      const b = [Math.min(...v.map(p => p.x)), Math.min(...v.map(p => p.z)), Math.max(...v.map(p => p.x)), Math.max(...v.map(p => p.z))]; if (W.some(w => b[0] < w[2] && b[2] > w[0] && b[1] < w[3] && b[3] > w[1])) F.push({ y, b, m }); } }); }));
  F.sort((a, b) => a.y - b.y); let n = 0, at = ''; for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length && F[j].y - F[i].y < 5e-4; j++) { const a = F[i], c = F[j]; if (a.m === c.m) continue; const d = Math.min(a.b[2], c.b[2]) - Math.max(a.b[0], c.b[0]), e = Math.min(a.b[3], c.b[3]) - Math.max(a.b[1], c.b[1]); if (d > .01 && e > .01) { n++; at = at || '높이 ' + a.y.toFixed(3); } }
  return { n, at, all: F.length, mini: doll && mode === 'ov' }; })()`;
(async () => {
  const { chromium } = require('playwright'), s = http.createServer((q, r) => fs.readFile(path.join(ROOT, decodeURIComponent(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TY[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); })).listen(0);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }); let bad = 0;
  await c.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
  await c.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/viewer.js', 'utf8').replace('(function tick() {', () => 'window.__g = { ready: () => dollReady && !kitWait && stageReady && !!KIT, ev: s => eval(s) };\n(function tick() {') }));
  await Promise.all(houses.map(async h => { const p = await c.newPage(); await p.goto(`http://localhost:${s.address().port}/viewer.html?still=0&house=${h}`); await p.waitForFunction(() => window.__g && __g.ready(), null, { timeout: 90000 }); const ev = x => p.evaluate(x => __g.ev(x), x);
    const q = await ev(find), ok = q.mini && q.all > 20 && !q.n; if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', h, '창 아래 겹친 면', q.n, q.at, `(본 면 ${q.all})`);
    const back = await ev('(photoLook(true), [M.sill.visible, (photoLook(false), M.sill.visible)])'); if (!back[0] || back[1]) bad++; console.log(back[0] && !back[1] ? 'OK  ' : 'FAIL', h, '사진에는 창대가 나오고 미니어처에서는 숨김'); }));
  await b.close(); s.close(); process.exit(bad ? 1 : 0);
})();
