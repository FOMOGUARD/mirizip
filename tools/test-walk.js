// 걷기 시험: 샘플집마다 벽·가구(예시 가구 포함)를 뚫지 않는지, 방마다(발코니·실외기실·창고 빼고) 걸어갈 수 있는지 실제 화면 코드로 확인해요.
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-walk.js [샘플 이름 ...]   (QUICK=1이면 방마다 걸어갈 수 있는지만 빨리 봐요)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const all = ['goyang-55a', 'goyang-55b', 'goyang-55c', 'seongnam-55a', 'seongnam-55b', 'seongnam-55c', 'seongnam-55d', 'seongnam-55e', 'seongnam-55f', 'sample-84a'], list = process.argv.length > 2 ? process.argv.slice(2) : all, T3 = process.env.THREE_DIR;
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
const HOOK = `window.dollVisible = () => dollG.visible; window.rooms = rooms; window.__w = {
  ready: () => dollReady && !kitWait && stageReady && !!person, tp: () => setMode('tp'), solids: () => petFurn().length,
  // 걷기 계산과 따로 재는 검사: 바닥~1.5m의 가구 꼭짓점이 몸통(반지름 12cm) 안에 들어오거나 벽 안이면 뚫은 것
  load: () => { const v = new THREE.Vector3(); __w.V = petFurn().map(f => { const o = [], g = f.g || stageG.get(f); g.updateMatrixWorld(true); g.traverse(m => { if (!m.isMesh || m.userData.deco || m.material.isMeshBasicMaterial) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y > .03 && v.y < 1.49) o.push(v.x, v.z); } }); return [f, o]; }); },
  inside: () => { const X = P.x * 1000 + CX, Y = P.z * 1000 + CY, out = isWall(X, Y) ? ['wall'] : []; for (const [f, o] of __w.V) { if (Math.hypot(wx(f.x) - P.x, wz(f.y) - P.z) > Math.hypot(f.w, f.d) / 200 + .2) continue; for (let i = 0; i < o.length; i += 2) if ((o[i] - P.x) ** 2 + (o[i + 1] - P.z) ** 2 < .0144) { out.push(f.type); break; } } return out; },
  // 거실에 서랍장 둘을 마주 놓아 만든 틈: 38cm는 옆으로 돌아 지나가고, 29cm는 못 지나가요
  pass: () => { const go = (x, y, yaw) => { P.x = wx(x); P.z = wz(y); P.yaw = yaw; P.vx = P.vz = 0; for (const k in walkS) delete walkS[k]; const seen = new Set(), bad = []; let turn = 0; keys.KeyW = true; for (let i = 0; i < 120; i++) { step(1 / 30); if (walkS.show) seen.add(walkS.show.lv); turn = Math.max(turn, walkS.turn); if (i % 3 === 0) bad.push(...__w.inside()); } keys.KeyW = false; return { x: P.x * 1000 + CX | 0, y: P.z * 1000 + CY | 0, seen: [...seen], turn, bad, tip: (document.getElementById('passTip') || {}).textContent }; }; return [380, 290].map(gap => { furn.forEach(o => furnG.remove(o.g)); furn = []; for (const k of [-1, 1]) addF({ type: 'drawer', name: 't', w: 60, d: 60, h: 80, x: 9800, y: 10400 + k * (gap / 2 + 300), ang: 0 }); refreshF(); __w.load(); return go(11000, 10400, Math.PI / 2); }); },
  walkAt: () => { __w.load(); const bad = [], n = petFurn().length; let tries = 0;   // 가구마다 8방향에서 똑바로 걸어 들어가 봐요
    for (const f of petFurn()) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, R = Math.hypot(f.w, f.d) * 5 + 260, x = wx(f.x + Math.cos(a) * R), z = wz(f.y + Math.sin(a) * R); if (!free(x, z)) continue; tries++;
      P.x = x; P.z = z; P.vx = P.vz = 0; P.yaw = Math.atan2(Math.cos(a), Math.sin(a)); keys.KeyW = true; keys.ShiftLeft = k % 2 === 1; for (let i = 0; i < 70; i++) { step(.05); const h = __w.inside(); if (h.length) { bad.push(f.type + '>' + h); break; } } keys.KeyW = keys.ShiftLeft = false; }
    return { bad, tries, n }; },
  reach: () => { const S = .06, key = (i, j) => i + ',' + j; placeNear(wx(st.posMm[0]), wz(st.posMm[1])); const x0 = P.x, z0 = P.z, seen = new Set([key(0, 0)]), q = [[0, 0]];
    while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (seen.has(k)) continue; const x = x0 + (i + a) * S, z = z0 + (j + b) * S; if (Math.abs(x) > FW || Math.abs(z) > FD || !free(x, z)) continue; seen.add(k); q.push([i + a, j + b]); } }
    const near = (r, wf) => { const X = wx(r.posMm[0]), Z = wz(r.posMm[1]); for (const k of seen) { const [i, j] = k.split(',').map(Number); if (Math.hypot(x0 + i * S - X, z0 + j * S - Z) < 1.5 && roomAt((x0 + i * S) * 1000 + CX, (z0 + j * S) * 1000 + CY) === r) return true; } return false; };
    return rooms.filter(r => !/발코니|실외기|창고/.test(r.name) && !near(r)).map(r => r.name); },
  stuck: () => { __w.load(); const f = petFurn()[0]; P.x = wx(f.x); P.z = wz(f.y); step(.016); return __w.inside(); },
  size: () => { const b = new THREE.Box3(); const v = new THREE.Vector3(); person.group.updateMatrixWorld(true); person.group.traverse(m => { if (!m.isSkinnedMesh) return; m.skeleton.update(); const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); m.boneTransform(i, v); b.expandByPoint(v); } }); return b.max.y - b.min.y; },
  put: (type, x, y, ang) => { addF({ type, name: 't', w: 180, d: 90, h: 80, x, y, ang }); }, P, rooms };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const one = async h => {
    const p = await b.newPage({ viewport: { width: 500, height: 400 } }), errs = []; p.setDefaultTimeout(15000); p.on('pageerror', e => { errs.push(e.message); console.log(h, e.message); });
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, async r => { let s = fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8'); s = s.replace('(function tick() {', HOOK + '\n(function tick() {'); if (!s.includes('declutterDims(); if (!still.frame()) renderer.render(scene, camera);')) throw new Error('그리기 줄이 바뀌었어요'); s = s.replace('declutterDims(); if (!still.frame()) renderer.render(scene, camera);', 'declutterDims();');   // 그림은 안 그려요(시험을 빠르게)
      r.fulfill({ contentType: 'text/javascript', body: s }); });
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${h}`); await p.waitForFunction(() => window.__w); await p.evaluate(() => __w.tp()); await p.waitForFunction(() => __w.ready(), null, { timeout: 40000 }); await p.waitForTimeout(300);
    if (process.env.QUICK) { const r = await p.evaluate(() => __w.reach()); ok(h + ' 방마다 걸어갈 수 있음', !r.length, r.join(', ')); ok(h + ' 오류 없음', !errs.length, errs.join('|')); return p.close(); }
    const w = await p.evaluate(() => __w.walkAt()); ok(h + ' 가구를 뚫지 않음', w.n > 5 && w.tries > 5 && !w.bad.length, `가구 ${w.n}개, ${w.tries}번 돌진 ${w.bad.slice(0, 4)}`);
    const r = await p.evaluate(() => __w.reach()); ok(h + ' 방마다 걸어갈 수 있음', !r.length, r.join(', '));
    ok(h + ' 가구 속이면 비켜섬', !(await p.evaluate(() => __w.stuck())).length);
    if (h === list[0]) { const s = await p.evaluate(() => __w.size()); ok('키 약 161cm', Math.abs(s - 1.61) < .03, s.toFixed(3)); }
    const u = await p.evaluate(() => { const [x, y] = rooms.find(r => /거실/.test(r.name)).posMm; __w.put('desk', x, y, 30); return { doll: dollVisible(), ...__w.walkAt() }; }); ok(h + ' 직접 놓은(돌린) 가구도 뚫지 않고 예시 가구는 사라짐', !u.doll && u.n === 1 && u.tries > 2 && !u.bad.length, JSON.stringify(u));
    if (h === 'sample-84a') { const [a, b] = await p.evaluate(() => __w.pass()); ok('좁은 통로(38cm)는 몸을 돌려 지나감', a.x < 8300 && a.turn > .9 && a.seen.includes('side') && !a.seen.includes('no') && !a.bad.length, JSON.stringify(a)); ok('너무 좁은 틈(29cm)은 막히고 알려 줌', b.x > 9800 && b.seen.includes('no') && !b.bad.length, JSON.stringify(b)); }
    ok(h + ' 오류 없음', !errs.length, errs.join('|')); await p.close();
  };
  const q = list.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) { const h = q.shift(); await one(h).catch(e => ok(h, false, e.message.slice(0, 200))); } }));
  await b.close(); srv.close(); if (fail) process.exit(1); console.log('\n모두 통과');
})();
