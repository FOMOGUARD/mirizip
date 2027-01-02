// 화면 크기별 배치 시험: 아이폰·안드로이드 세로와 가로, 태블릿, PC에서 단추가 화면 밖으로 나가거나 서로 겹치지 않는지 봐요.
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-screens.js [화면 이름 ...]      (SHOT=폴더 면 그림도 남겨요)
// 아이폰 가로는 카메라 자리(노치)와 홈 막대까지 흉내 내요. 실제 사파리·삼성 인터넷을 대신하지는 못해요.
const fs = require('fs'), path = require('path'), http = require('http'), ROOT = path.join(__dirname, '..'), T3 = process.env.THREE_DIR; let n = 0, bad = 0;
const ok = (t, c, m = '') => { n++; if (!c) { bad++; console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t); };
const css = fs.readdirSync(ROOT + '/css').map(f => fs.readFileSync(`${ROOT}/css/${f}`, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
ok('light-dark()를 쓰지 않음 (아이폰 17.4 이하·예전 삼성 인터넷에서 배경이 투명해져요)', !/light-dark\(/.test(css));
if (!T3) { console.log('THREE_DIR이 없어서 화면 시험은 건너뛰어요'); process.exit(bad ? 1 : 0); }
const SC = { iphone: [390, 664], iphoneMax: [440, 760], galaxy: [360, 640], iphoneL: [852, 340, 59], iphoneSEL: [667, 331], galaxyL: [740, 290], tablet: [820, 1106], pc: [1366, 650] };
(async () => {
  const { chromium } = require('playwright'), srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html; charset=utf-8' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : /svg$/.test(f) ? 'image/svg+xml' : 'application/octet-stream' }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), U = `http://localhost:${srv.address().port}/`;
  for (const k of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SC)) {
    const [width, height, notch = 0] = SC[k], phone = k !== 'pc', land = height <= 500, mob = land || width <= 760, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(60000);
    if (notch) await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { left: notch, right: notch, bottom: 21 } });
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: /css/.test(r.request().url()) ? 'text/css' : 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/viewer.js', 'utf8').replace('(function tick() {', () => 'window.__g = { ready: () => dollReady && !kitWait && stageReady && !!KIT, fov: () => { const v = camera.view; return v && v.enabled ? [v.offsetX, v.offsetY] : [0, 0]; }, cam: () => camera.position.toArray(), n: () => furn.length, wall: () => { for (let y = 90; y < innerHeight; y += 9) for (let x = 60; x < innerWidth; x += 9) { if (document.elementFromPoint(x, y) !== cv) continue; const q = editAt({ clientX: x, clientY: y }); if (q && q.wh) return [x, y]; } } };\n(function tick() {') }));
    const E = (f, a) => p.evaluate(f, a), wait = t => p.waitForTimeout(t), shot = async t => { if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `${k}-${t}.png`) }); }, tap = s => phone ? p.locator(s).first().tap() : p.locator(s).first().click();
    // 눈에 보이는 상자들이 화면(노치 빼고) 안에 있고 서로 안 겹치는지
    const boxes = async (t, sels) => { const r = await E(([sels, notch]) => { const L = sels.map(s => [s, document.querySelector(s)]).filter(([, e]) => e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden').map(([s, e]) => { const q = e.getBoundingClientRect(); return [s, Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; }), out = L.filter(q => q[1] < notch || q[3] > innerWidth - notch || q[2] < 0 || q[4] > innerHeight).map(q => q.join()), hit = []; L.forEach((a, i) => L.slice(i + 1).forEach(c => { if (a[1] < c[3] - 1 && c[1] < a[3] - 1 && a[2] < c[4] - 1 && c[2] < a[4] - 1) hit.push(a.join() + ' / ' + c.join()); })); return { out, hit }; }, [sels, notch]); ok(`${k} ${t} 화면 안`, !r.out.length, r.out.join(' | ')); ok(`${k} ${t} 안 겹침`, !r.hit.length, r.hit.join(' | ')); await shot(t.replace(/\s/g, '')); };
    await p.goto(U + 'index.html'); await wait(500); ok(`${k} 첫 화면 가로 밀림 없음`, await E(() => document.documentElement.scrollWidth <= innerWidth)); await boxes('첫 화면 올리기 단추', ['#ctaUpload']);
    await p.goto(U + 'create.html'); await wait(300); ok(`${k} 올리기 화면 가로 밀림 없음`, await E(() => document.documentElement.scrollWidth <= innerWidth)); await boxes('파일 단추', ['#drop', '#drop2']);
    await p.goto(U + 'viewer.html?house=samples/goyang-55a'); await p.waitForFunction(() => window.__g && __g.ready(), null, { timeout: 120000 }); await wait(1600);
    const BAR = ['.home', '#m-ov', '#m-fp', '#m-tp', '#t-meas', '#t-menu', '#vHist']; await boxes('3D 첫 모습', [...BAR, '.mhint', '#furnBar', '#hint', ...(mob ? ['#sTabs [data-t=furn]', '#sTabs [data-t=save]'] : [])]);
    ok(`${k} 위쪽 단추가 한 줄`, await E(() => Math.abs(document.querySelector('.home').getBoundingClientRect().top - document.getElementById('t-menu').getBoundingClientRect().top) < 8));
    await tap('#t-menu'); await wait(200); await boxes('보기 설정', ['#vMenu']); await tap('#t-menu'); await tap('#fbKeep'); await wait(200);
    for (const t of ['furn', 'decor', 'info', 'save']) { await tap(`#sTabs [data-t=${t}]`); await wait(420); ok(`${k} ${t} 탭이 보임`, await E(t => { const e = document.querySelector(t === 'furn' && document.querySelector('.sheet.traying') ? '.tray' : `#sBody>[data-tab=${t}]:not([hidden])`); return !!e && e.offsetParent !== null && e.getBoundingClientRect().top < innerHeight; }, t)); }
    if (mob) { const o = await E(() => __g.fov()); ok(`${k} 열린 메뉴가 덮는 만큼 집을 옮겨 그림`, land ? o[0] > 60 : o[1] > 30, o.join()); }
    await tap('#sTabs [data-t=furn]'); await wait(420); await boxes('가구 놓기', [mob ? '.tchiprow' : '#fSubmit', ...(land ? ['.bar .seg'] : [])]);
    await tap(mob ? '.tcard' : '#fSubmit'); await wait(700); ok(`${k} 가구가 놓임`, await E(() => __g.n()) === 1); await boxes('가구 고른 뒤', ['.bar .seg', '#vHist', '.fbar', '#vToast', ...(land ? ['#sTabs [data-t=furn]', '#sTabs [data-t=save]'] : [])]);
    // 벽을 꾹 눌러 고치기 카드를 열었다가 닫으면 보던 자리로 돌아와요
    await wait(9200); const c0 = await E(() => __g.cam()), w = await E(() => __g.wall());
    if (w) { const q = await ctx.newCDPSession(p); if (phone) { await q.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: w[0], y: w[1] }] }); await wait(750); await q.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.mouse.move(...w); await p.mouse.down(); await wait(750); await p.mouse.up(); }
      await wait(200); const go = p.locator('#wallTap button').filter({ hasText: '고치기', visible: true }); ok(`${k} 벽을 꾹 누르면 단추가 뜸`, await go.count() > 0); if (await go.count()) { await boxes('벽 단추', ['#wallTap']); await (phone ? go.first().tap() : go.first().click()); await wait(500); await boxes('벽 카드', ['#wallCard', ...(land ? ['.bar .seg', '#vHist'] : [])]); await tap('#wallCard .chkx'); await wait(500); const c1 = await E(() => __g.cam()); ok(`${k} 카드를 닫으면 보던 자리로`, c0.every((v, i) => Math.abs(v - c1[i]) < .05), c0 + ' → ' + c1); } }
    if (phone) { await tap('#m-fp'); await wait(300); await tap('#t-meas'); await wait(300); await boxes('걸으며 재기', ['#joy', '#measBox', '.bar .seg']); }
    ok(`${k} 오류 없음`, !errs.length, errs.join()); await ctx.close();
  }
  await b.close(); srv.close(); console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0);
})();
