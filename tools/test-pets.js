// 댕댕이·고앵이 시험: 식탁·책상·의자 밑은 지나가고, 다리와 속이 찬 가구는 못 뚫는지 실제 화면 코드로 확인해요.
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-pets.js [샘플 이름 ...]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), T3 = process.env.THREE_DIR;
const list = process.argv.length > 2 ? process.argv.slice(2) : ['goyang-55a', 'goyang-55b', 'goyang-55c', 'seongnam-55a', 'seongnam-55b', 'seongnam-55c', 'seongnam-55d', 'seongnam-55e', 'seongnam-55f'];
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
const HOOK = `window.__p = { ready: () => dollReady && !kitWait && stageReady && !!KIT, go: k => { setMode('tp'); setWho(k); },
  // 충돌 지도와 따로 재는 검사: 키 높이 아래에 있는 가구 꼭짓점이 몸 반너비의 절반 안에 들어오면 뚫은 것
  pts: () => { const v = new THREE.Vector3(); return petFurn().map(f => { const o = [], g = f.g || stageG.get(f); g.updateMatrixWorld(true); g.traverse(m => { if (!m.isMesh || m.userData.deco || m.material.isMeshBasicMaterial) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y > .025 && v.y < who.top) o.push(v.x, v.z); } }); return [f, o]; }); },
  touch: () => { const R = (who.fr / 2000) ** 2, out = []; for (const [f, o] of __p.V) { if (Math.hypot(wx(f.x) - P.x, wz(f.y) - P.z) > Math.hypot(f.w, f.d) / 200 + .2) continue; for (let i = 0; i < o.length; i += 2) if ((o[i] - P.x) ** 2 + (o[i + 1] - P.z) ** 2 < R) { out.push(f.type + [f.x | 0, f.y | 0, f.ang] + ':' + [P.x * 1000 + CX | 0, P.z * 1000 + CY | 0, free(P.x, P.z)]); break; } } return out; },
  run: () => { __p.V = __p.pts(); const bad = [], under = {}, solidIn = {}; let n = 0;
    for (const f of petFurn()) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + .2, R = Math.hypot(f.w, f.d) * 5 + 200, x = wx(f.x + Math.cos(a) * R), z = wz(f.y + Math.sin(a) * R); if (!free(x, z)) continue; n++;
      P.x = x; P.z = z; P.vx = P.vz = 0; P.yaw = Math.atan2(Math.cos(a), Math.sin(a)); keys.KeyW = true; let was = false;
      for (let i = 0; i < 60; i++) { step(.04); const X = P.x * 1000 + CX, Y = P.z * 1000 + CY; if (insideF(f, X, Y)) { was = true; } if (i % 4 === 0 || was && i % 2) { const t = __p.touch(); if (t.length) { bad.push(t + '@' + f.type); break; } } if (isWall(X, Y)) { bad.push('wall'); break; } } keys.KeyW = false; if (was) under[f.type] = 1; }
    return { n, bad: [...new Set(bad)], under: Object.keys(under) }; },
  person: () => { const t = petFurn().find(f => f.type === 'table'); P.x = wx(t.x); P.z = wz(t.y); const u = free(P.x, P.z); setWho('person'); const o = [u, solidFurn().some(f => insideF(f, P.x * 1000 + CX, P.z * 1000 + CY)), ghosts.size]; return o; },
  own: () => { const r = rooms.find(q => /거실/.test(q.name)).posMm; const T = (type, w, d, h, ang) => { furn.forEach(f => furnG.remove(f.g)); furn = []; addF({ type, name: 't', w, d, h, x: r[0], y: r[1], ang }); return free(wx(r[0]), wz(r[1])); };
    const o = {}; o.table = T('table', 140, 80, 73, 30); o.low = T('ctable', 120, 60, 35, 0); o.ctable = T('ctable', 100, 60, 45, 0); o.box = T('box', 100, 100, 60, 0); o.wardrobe = T('wardrobe', 120, 60, 200, 0); o.sofa = T('sofa', 210, 92, 85, 0); o.bed = T('bed', 160, 210, 90, 0); o.drawer = T('drawer', 120, 60, 80, 0); return o; } };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const one = async h => { const p = await b.newPage({ viewport: { width: 500, height: 400 } }), errs = []; p.setDefaultTimeout(40000); p.on('pageerror', e => { errs.push(e.message); console.log(h, e.message); });
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {').replace('declutterDims(); renderer.render(scene, camera);', 'declutterDims();') }));
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${h}`); await p.waitForFunction(() => window.__p && __p.ready());
    for (const k of ['dog', 'cat']) { await p.evaluate(k => __p.go(k), k); const r = await p.evaluate(() => __p.run()); ok(`${h} ${k} 다리·속이 찬 가구는 못 뚫음`, r.n > 20 && !r.bad.length, `${r.n}번 ${r.bad.slice(0, 3)}`); ok(`${h} ${k} 식탁 밑으로 지나감`, r.under.includes('table'), r.under.join(',')); ok(`${h} ${k} 소파·침대·수납장 밑은 안 됨`, !r.under.some(t => /^(sofa|bed|tv|drawer|night|shelf)/.test(t))); }
    const q = await p.evaluate(() => __p.person()); ok(h + ' 식탁 밑에서 사람으로 바꾸면 옆으로 비켜섬', q[0] && !q[1] && !q[2], q + '');
    if (h === list[0]) for (const k of ['dog', 'cat']) { await p.evaluate(k => __p.go(k), k); const o = await p.evaluate(() => __p.own()); ok(k + ' 직접 놓은 가구: 높은 식탁만 통과', o.table && !o.low && !o.box && !o.wardrobe && !o.sofa && !o.bed && !o.drawer, JSON.stringify(o)); }
    ok(h + ' 오류 없음', !errs.length); await p.close(); };
  const q = list.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) { const h = q.shift(); await one(h).catch(e => ok(h, false, e.message.slice(0, 200))); } }));
  await b.close(); srv.close(); if (fail) process.exit(1); console.log('\n모두 통과');
})();
