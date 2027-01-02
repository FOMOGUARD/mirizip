// 방문 시험: 샘플집마다 문짝이 달렸는지, 열리는 방향·막힘 계산, 미니어처·3인칭에서 보이고 열리고 닫히는지 실제 화면 코드로 확인해요.
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-doors.js [샘플 이름 ...]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const all = ['sample-84a', 'goyang-55a', 'goyang-55b', 'goyang-55c', 'seongnam-55a', 'seongnam-55b', 'seongnam-55c', 'seongnam-55d', 'seongnam-55e', 'seongnam-55f'], list = process.argv.length > 2 ? process.argv.slice(2) : all, T3 = process.env.THREE_DIR;
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const one = async h => {
    const p = await b.newPage({ viewport: { width: 500, height: 400 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => { let s = fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8').replace('(function tick() {', 'window.X = s => eval(s);\n(function tick() {'); const d = 'declutterDims(); if (!still.frame()) renderer.render(scene, camera);'; if (!s.includes(d)) throw new Error('그리기 줄이 바뀌었어요'); r.fulfill({ contentType: 'text/javascript', body: s.replace(d, 'declutterDims();') }); });   // 그림은 안 그려요(빠르게)
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${h}`); const X = s => p.evaluate(s => window.X(s), s);
    await p.waitForFunction(() => { try { return window.X('dollReady && !kitWait && stageReady'); } catch (e) { return false; } }, null, { timeout: 40000 }); await p.waitForTimeout(300);
    const d = await X(`({ want: doors.filter(d => { const r = d.rectMm, L = Math.max(r[2] - r[0], r[3] - r[1]); return d.leaf !== false && !d.slide && L >= 550 && L <= 1150; }).length, got: swings.length, stuck: swings.filter(s => s.max < 85).map(s => s.by.type + ':' + s.max), leaf: swings.every(s => s.leaf.visible && s.fan.every(f => f.visible)), ang: swings.map(s => Math.round(s.at)) })`);
    ok(h + ' 문마다 문짝', d.want === d.got && d.got > 0, `${d.got}/${d.want}`); ok(h + ' 미니어처에서 문짝과 열리는 자리가 보임', d.leaf && d.ang.every(a => a >= 60), d.ang.join());
    ok(h + ' 예시 가구가 문을 막지 않음', !d.stuck.length, d.stuck.join(', '));
    // 문짝 끝이 여는 쪽 방 안에 있는지: 화면에 그려진 문짝 모양으로 확인
    const tip = await X(`swings.filter(s => { const v = new THREE.Vector3(s.R / 1000, 1, 0); s.leaf.updateMatrixWorld(true); v.applyMatrix4(s.leaf.matrixWorld); const x = v.x * 1000 + CX - s.hinge[0], y = v.z * 1000 + CY - s.hinge[1]; return x * s.nv[0] + y * s.nv[1] < s.R * .8 || x * s.u[0] + y * s.u[1] < 0; }).length`); ok(h + ' 문짝이 여는 쪽으로 열림', !tip);
    // 3인칭: 다가가면 열리고 멀어지면 닫힘
    const w = await X(`(() => { setMode('tp'); const s = swings[swings.length - 1], go = (k) => { P.x = wx((s.r[0] + s.r[2]) / 2 + s.nv[0] * k); P.z = wz((s.r[1] + s.r[3]) / 2 + s.nv[1] * k); for (let i = 0; i < 90; i++) doorPose(1 / 30); return Math.round(s.at); }; return [go(-4000), go(-700), go(-4000)]; })()`); ok(h + ' 다가가면 열리고 떠나면 닫힘', w.join() === '0,90,0', w.join());
    // 문 앞을 막으면: 덜 열리고, 알려 주고, 걸을 때도 좁아짐
    const k = await X(`(() => { setMode('ov'); const s = swings.find(s => s.R > 700) || swings.slice().sort((a, b) => b.R - a.R)[0], t = 45 * Math.PI / 180, q = .9 * s.R, x = s.hinge[0] + q * (Math.cos(t) * s.u[0] + Math.sin(t) * s.nv[0]), y = s.hinge[1] + q * (Math.cos(t) * s.u[1] + Math.sin(t) * s.nv[1]); const f = addF({ type: 'night', name: 't', w: 30, d: 30, h: 50, x, y, ang: 0 }) || furn[furn.length - 1]; f.x = x; f.y = y; placeF(f); refreshF(); const o = { max: s.max, bad: f.bad.join(), tell: doorTell(f), hot: s.fan[0].material === M.swingBad, rug: conflicts({ type: 'rug', w: 60, d: 60, h: 1, x, y, ang: 0 }).filter(t => /방문/.test(t)).length, gap: doorGap((s.r[0] + s.r[2]) / 2, (s.r[1] + s.r[3]) / 2) }; for (let i = 0; i < 90; i++) doorPose(1 / 30); o.at = s.at; return o; })()`);
    ok(h + ' 가구에 걸리면 거기까지만 열림', k.max > 5 && k.max < 45 && Math.abs(k.at - k.max) < 1 && k.hot && /방문/.test(k.bad) && /까지만 열려요/.test(k.tell) && k.gap && k.gap.w < 700, JSON.stringify(k)); ok(h + ' 러그는 문에 안 걸림', !k.rug);
    const o = await X(`(() => { const r = []; setDoors(false); r.push(doorG.visible); setDoors(true); setMode('tp'); setLow(true); r.push(swings.every(s => s.leaf.visible && s.leaf.scale.y < .5)); setLow(false); r.push(swings.every(s => s.leaf.scale.y === 1)); return r; })()`); ok(h + ' 방문 숨기기·벽 낮추기', o.join() === 'false,true,true', o.join());
    ok(h + ' 오류 없음', !errs.length, errs.join('|')); await p.close();
  };
  const q = list.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) { const h = q.shift(); await one(h).catch(e => ok(h, false, e.message.slice(0, 300))); } }));
  await b.close(); srv.close(); if (fail) process.exit(1); console.log('\n모두 통과');
})();
