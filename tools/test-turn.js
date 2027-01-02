// 3인칭·1인칭에서 두 손가락으로 돌리기, 걸으면서 돌리기 시험 (전체 보기와 같은 만큼 도는지)
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-turn.js      VIEWER=<다른 viewer.js>면 그 코드로 재요
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), T3 = process.env.THREE_DIR;
const type = f => /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : /json$/.test(f) ? 'application/json' : 'application/octet-stream';
const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': type(f) }); s.end(e ? '' : d); }); });
let bad = 0; const ok = (n, c, m = '') => { if (!c) bad++; console.log((c ? 'OK   ' : 'FAIL ') + n, m); };
const HOOK = `window.__t = { ready: () => dollReady && !kitWait && stageReady, set: m => { setMode(m); hidePops(); }, quick: () => { renderer.render = () => { }; },
  get: () => { const o = camera.position.clone().sub(orbit.target); return { yaw: P.yaw, elev: P.elev, pitch: P.pitch, zoom: P.zoom, x: P.x, z: P.z, az: Math.atan2(o.x, o.z), nF: furn.length, j: Math.hypot(jx, jy) }; },
  joy: () => { const r = joy.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; },
  cost: n => { const t = performance.now(); for (let i = 0; i < n; i++) step(0); return (performance.now() - t) / n; } };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(60000);
  await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return r.fulfill(m ? { path: path.join(T3, m[1]), contentType: 'text/javascript' } : { status: 200, contentType: 'text/javascript', body: '' }); });
  await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.VIEWER || path.join(ROOT, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {') }));
  await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/goyang-55a`); await p.waitForFunction(() => window.__t && __t.ready()); await p.evaluate(() => __t.quick());   // 조작만 재니 그리기는 건너뛰어요
  const cdp = await ctx.newCDPSession(p), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const get = () => p.evaluate(() => __t.get()), wait = t => p.waitForTimeout(t), D = 180 / Math.PI, turn = v => Math.atan2(Math.sin(v), Math.cos(v)) * D;
  const C = [195, 300], at = (deg, r, dx = 0, dy = 0) => [0, 180].map((o, i) => [C[0] + dx + r * Math.cos((deg + o) / D), C[1] + dy + r * Math.sin((deg + o) / D), i]);
  // 두 손가락을 from에서 to까지 움직여요: [각도, 반지름, 가로, 세로]
  const two = async (from, to, n = 12) => { const a = at(...from); await send('touchStart', [a[0]]); await send('touchStart', a); for (let k = 1; k <= n; k++) await send('touchMove', at(...from.map((v, i) => v + (to[i] - v) * k / n))); await send('touchEnd', []); await wait(80); };
  const diff = async f => { const a = await get(); await f(); const c = await get(); return { yaw: turn(c.yaw - a.yaw), az: turn(c.az - a.az), elev: c.elev - a.elev, pitch: c.pitch - a.pitch, zoom: c.zoom / a.zoom, walk: Math.hypot(c.x - a.x, c.z - a.z), nF: c.nF - a.nF }; }, S = o => JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
  await p.evaluate(() => __t.set('ov')); await wait(300);
  const ov = await diff(() => two([20, 90, 0, 0], [80, 90, 0, 0])); ok('전체 보기 60도 비틀기', Math.abs(ov.az - 60) < 3, S(ov));
  for (const m of ['tp', 'fp']) {
    const T = m === 'tp' ? '3인칭 ' : '1인칭 '; await p.evaluate(m => __t.set(m), m); await wait(300);
    for (const a of [60, -60]) { const r = await diff(() => two([20, 90, 0, 0], [20 + a, 90, 0, 0])); ok(`${T}${a}도 비틀기가 전체 보기만큼`, Math.abs(r.yaw - a) < 3 && Math.abs(r.zoom - 1) < .03 && !r.nF, S(r)); }
    let r = await diff(() => two([0, 90, 0, 0], [0, 90, 80, 0])); ok(T + '함께 옆으로 밀기', Math.abs(r.yaw + 80 * .005 * D) < 3, S(r));
    r = await diff(() => two([0, 90, 0, 0], [0, 90, 0, 60])); ok(T + '함께 아래로 밀면 높이만', Math.abs(r.yaw) < 1 && Math.abs(m === 'tp' ? r.elev : r.pitch) > .15, S(r)); await two([0, 90, 0, 0], [0, 90, 0, -60]);
    if (m === 'tp') { r = await diff(() => two([0, 60, 0, 0], [0, 90, 0, 0])); ok(T + '벌리면 가까이', Math.abs(r.zoom - 2 / 3) < .05 && Math.abs(r.yaw) < 1, S(r)); await two([0, 90, 0, 0], [0, 60, 0, 0]); }
    // 조이스틱을 잡은 채 다른 손으로 화면 돌리기
    const j = await p.evaluate(() => __t.joy()); for (const first of ['조이스틱', '화면']) {
      r = await diff(async () => { const J = [j[0], j[1], 0], V = k => [150 + k * 10, 250, 1]; if (first === '화면') await send('touchStart', [V(0)]); else await send('touchStart', [J]); await send('touchStart', [J, V(0)]); await send('touchMove', [[j[0], j[1] - 30, 0], V(0)]); for (let k = 1; k <= 10; k++) await send('touchMove', [[j[0], j[1] - 30, 0], V(k)]); const q = await get(); ok(`${T}${first} 먼저: 걷는 중`, q.j > .3, q.j.toFixed(2)); await send('touchEnd', []); await wait(80); });
      ok(`${T}${first} 먼저 잡고 걸으며 화면 100px 밀기`, Math.abs(r.yaw + 100 * .005 * D) < 3 && Math.abs(r.zoom - 1) < .01, S(r)); }
    // 걷다가 두 손가락 비틀기(조이스틱까지 세 손가락)
    r = await diff(async () => { const J = [j[0], j[1], 5]; await send('touchStart', [J]); await send('touchStart', [J, ...at(0, 80)]); for (let k = 1; k <= 10; k++) await send('touchMove', [J, ...at(k * 4, 80)]); await send('touchEnd', []); await wait(80); }); ok(T + '조이스틱 잡고 두 손가락 비틀기', Math.abs(r.yaw - 40) < 3, S(r));
    // 한 손가락을 떼도 남은 손가락으로 이어서
    for (const keep of [0, 1]) { r = await diff(async () => { const a = at(0, 80); await send('touchStart', [a[0]]); await send('touchStart', a); for (let k = 1; k <= 5; k++) await send('touchMove', at(k * 4, 80)); const q = at(20, 80)[keep]; await send('touchEnd', [at(20, 80)[1 - keep]]);   // 적어 준 손가락만 떼요
        for (let k = 1; k <= 10; k++) await send('touchMove', [[q[0] + k * 6, q[1], q[2]]]); await send('touchEnd', []); await wait(80); });
      const w = 20 - 60 * .005 * D; ok(`${T}${keep ? '첫' : '둘째'} 손가락을 떼도 이어서 돌아감`, Math.abs(r.yaw - w) < 4, S(r) + ' 기대 ' + w.toFixed(1)); }
    console.log('     한 장면 계산', (await p.evaluate(() => __t.cost(60))).toFixed(1) + 'ms');
  }
  ok('오류 없음', !errs.length, errs.join()); await b.close(); srv.close(); console.log(bad ? bad + '개 실패' : '\n모두 통과'); process.exit(bad ? 1 : 0);
})();
