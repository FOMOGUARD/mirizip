// 붙박이를 끌어서 늘리기·벽까지 채우기 시험 (js/resize.js)
//   node tools/test-resize.js                         계산만
//   THREE_DIR=<three@0.147.0> ONLY=phone|pc node tools/test-resize.js [샘플 이름]     화면까지 (SHOT=폴더 면 그림도)
const R = require('../js/resize.js'), fs = require('fs'), path = require('path'), http = require('http'), root = path.join(__dirname, '..');
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + (c ? '' : ' ' + m)); if (!c) fail++; };
const corner = (f, a, b) => { const t = f.ang * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), u = a * f.w * 5, v = b * f.d * 5; return [f.x + u * c - v * s, f.y + u * s + v * c]; };
{
  const OP = { r: [-1, 0], l: [1, 0], b: [0, -1], t: [0, 1] };
  for (const ang of [0, 90, 180, 270, 30]) for (const side of ['r', 'l', 'b', 't']) { const f = { w: 150, d: 70, x: 1000, y: 2000, ang }, g = { ...f, ...R.moved(f, side, 1200) }, a = corner(f, ...OP[side]), b = corner(g, ...OP[side]); ok(`${ang}도 ${side} 맞은편 변은 그대로`, Math.hypot(a[0] - b[0], a[1] - b[1]) < .5 && (side === 'r' || side === 'l' ? g.w === 195 && g.d === 70 : g.d === 155 && g.w === 150), JSON.stringify(g)); }
  // 안쪽 1700×2300 욕실에 작게 읽힌 욕조: 양옆과 뒤가 벽까지 차고 앞은 그대로
  const solid = (x, y) => x <= 0 || y <= 0 || x >= 1700 || y >= 2300, f = { w: 138, d: 74, x: 850, y: 500, ang: 0 }, g = R.fill(f, solid);
  ok('벽까지 채우기', g.w === 170 && Math.abs(g.x - 850) < 6 && Math.abs(g.y - g.d * 5) < 6 && Math.abs(g.y + g.d * 5 - 870) < 6, JSON.stringify(g));
  const g2 = R.fill({ ...f, ang: 180, x: 850, y: 1800 }, solid); ok('돌린 욕조도 벽까지', g2.w === 170 && Math.abs(g2.y + g2.d * 5 - 2300) < 6, JSON.stringify(g2));
  ok('한 번 더 채워도 그대로', JSON.stringify(R.fill(g, solid)) === JSON.stringify(g));
  ok('벽이 멀면 그대로', R.fill({ w: 100, d: 50, x: 5000, y: 5000, ang: 0 }, (x, y) => x < 0 || y < 0 || x > 10000 || y > 10000).w === 100);
}
const T3 = process.env.THREE_DIR; if (!T3) { console.log(fail ? fail + '개 실패' : '모두 통과(계산만)'); process.exit(fail ? 1 : 0); }
const { chromium } = require('playwright');
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
const HOOK = `window.__r = { ready: () => dollReady && !kitWait && stageReady && !!KIT, kinds: () => allFx.map(f => fxKind(f)[0]), adopt: i => { const f = adoptFx(i); saveF(); goF(f); return 1; }, f: () => selF && { w: selF.w, d: selF.d, h: selF.h, x: selF.x, y: selF.y, ang: selF.ang, bad: selF.bad }, n: () => [furn.length, fxOff.length], undo: undoF,
  near: () => { const v = camera.position.clone().sub(orbit.target); camera.position.copy(orbit.target).add(v.setLength(6.5)); orbit.update(); }, busy: () => !!document.querySelector('.grips.on .gchip.on') };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), h = process.argv[2] || 'goyang-55a';
  for (const phone of [false, true]) {
    if (process.env.ONLY && (process.env.ONLY === 'phone') !== phone) continue;
    const tag = phone ? '휴대폰 ' : 'PC ', ctx = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(60000);
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {') }));
    const E = (f, a) => p.evaluate(f, a), wait = t => p.waitForTimeout(t), cdp = phone && await ctx.newCDPSession(p), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const down = (x, y) => phone ? T('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down()), move = (x, y) => phone ? T('touchMove', x, y) : p.mouse.move(x, y), up = () => phone ? T('touchEnd') : p.mouse.up();
    const shot = async n => { if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `${phone ? 'phone' : 'pc'}-${n}.png`) }); };
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?${/=/.test(h) ? h : 'house=samples/' + h}`); await p.waitForFunction(() => window.__r && __r.ready()); await wait(1000);
    const kinds = await E(() => __r.kinds()), grip = k => E(k => { const g = document.querySelector(`.grip3[data-k=${k}]`), r = g.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return g.hidden || g.parentNode.hidden || (document.elementFromPoint(x, y) || document.body).closest('.grip3') !== g ? null : [x, y]; }, k);
    for (const kd of ['fxtub', 'fxcab', 'fxbasin']) {
      const i = kinds.indexOf(kd); if (i < 0) continue; await E(i => { __r.adopt(i); __r.near(); }, i); await wait(900); const f0 = await E(() => __r.f()); await shot(kd + '-1'); let tried = 0;
      for (const k of ['r', 'l', 'b', 't']) {
        await E(k => { const c = document.querySelector(`.gchip[data-a=${k}]`); if (!c.hidden && !c.classList.contains('on')) c.click(); }, k === 'r' || k === 'l' ? 'w' : 'd'); await wait(400); let g = await grip(k); for (let q = 0; q < 20; q++) { await wait(150); const n = await grip(k); if (String(n) === String(g)) break; g = n; } const c = await E(() => { const q = [...document.querySelectorAll('.grip3')].filter(g => !g.hidden && g.dataset.k !== 'h').map(g => g.getBoundingClientRect()); return [q.reduce((a, r) => a + r.x + 22, 0) / q.length, q.reduce((a, r) => a + r.y + 22, 0) / q.length]; }); if (!g) continue; tried++;
        const a = await E(() => __r.f()), n = Math.hypot(g[0] - c[0], g[1] - c[1]) || 1, ux = (c[0] - g[0]) / n, uy = (c[1] - g[1]) / n; await down(...g); for (let q = 1; q <= 8; q++) { await move(g[0] + ux * q * 2.5, g[1] + uy * q * 2.5); await wait(16); } const tip = await E(() => __r.busy()); await shot(kd + '-2' + k); await up(); await wait(250);
        const z = await E(() => __r.f()), K = k === 'r' || k === 'l' ? 'w' : 'd', O = K === 'w' ? 'd' : 'w', q = { r: [-1, 0], l: [1, 0], b: [0, -1], t: [0, 1] }[k], p0 = corner(a, ...q), p1 = corner(z, ...q);
        ok(`${tag}${kd} ${k} 안으로 끌면 줄어듦`, z[K] < a[K] && z[O] === a[O], JSON.stringify([a, z])); ok(`${tag}${kd} ${k} 맞은편은 그대로`, Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) < 2); ok(`${tag}${kd} ${k} 끄는 동안 크기가 보임`, tip);
        await E(() => __r.undo()); await wait(200); await E(() => { }); const n1 = await E(() => __r.n()); ok(`${tag}${kd} ${k} 되돌리기 한 번`, n1[0] >= 1); await E(() => { __r.undo(); }); await E(i => { __r.adopt(i); __r.near(); }, i); await E(() => { }); await wait(500);
      }
      ok(tag + kd + ' 손잡이를 잡을 수 있음', tried >= 2, '' + tried);
      const a = await E(() => __r.f()), vis = await E(() => { const b = [...document.querySelectorAll('.fb-fit')].find(b => b.offsetParent) || {}; if (b.offsetParent) { b.click(); return true; } return false; }); await wait(300); const z = await E(() => __r.f()); ok(tag + kd + ' 벽까지 채우기: 벽에 걸리지 않음', vis && z.w * z.d >= a.w * a.d * .9 && !z.bad.some(t => /벽/.test(t)), JSON.stringify([vis, a, z])); await shot(kd + '-3');
      while ((await E(() => __r.n())).some(v => v)) await E(() => __r.undo());
    }
    ok(tag + '화면 오류 없음', !errs.length, errs.join(' / ')); await ctx.close();
  }
  await b.close(); srv.close(); console.log(fail ? fail + '개 실패' : '모두 통과'); process.exit(fail ? 1 : 0);
})();
