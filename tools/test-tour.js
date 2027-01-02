// 사용법(튜토리얼) 시험: 저절로 묻는 때, 손짓대로 해 보면 넘어가는지, 건너뛰기·다시 보기, 카드가 누를 곳을 가리지 않는지
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-tour.js [phone small land pc]   (SHOT=폴더 FONT=한글글꼴폴더 면 그림도 남겨요)
const fs = require('fs'), path = require('path'), http = require('http'), ROOT = path.join(__dirname, '..'), T3 = process.env.THREE_DIR, F = process.env.FONT; let n = 0, bad = 0;
const ok = (t, c, m = '') => { n++; if (!c) { bad++; console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t); };
if (!T3) { console.log('THREE_DIR이 없어서 건너뛰어요'); process.exit(0); }
const SC = { phone: [390, 664], small: [360, 600], land: [740, 340], pc: [1280, 720] };
async function run(b, U, k) {
  const [width, height] = SC[k], touch = k !== 'pc', ctx = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: process.env.SHOT ? 2 : 1 }), errs = [], T = t => `${k} ${t}`;
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await ctx.route(/^https:/, r => { const u = r.request().url(), m = u.match(/three@0\.147\.0\/([^?]*)/), q = u.match(/font\.local\/(.*)/), H = { 'access-control-allow-origin': '*' }; if (m) return r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }); if (F && q) return r.fulfill({ path: path.join(F, q[1]), headers: H }); if (F && /fonts\.googleapis/.test(u)) return r.fulfill({ contentType: 'text/css', headers: H, body: fs.readFileSync(F + '/index.css', 'utf8').replace(/url\(\.\//g, 'url(https://font.local/') }); return r.fulfill({ status: 200, contentType: /css/.test(u) ? 'text/css' : 'text/javascript', body: '' }); });
  await ctx.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/viewer.js', 'utf8').replace('(function tick() {', () => 'window.__g = { ready: () => dollReady && !kitWait && stageReady && !!KIT, ev: s => eval(s) };\n(function tick() {') }));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(15000);
  const E = s => p.evaluate(s => __g.ev(s), s), wait = t => p.waitForTimeout(t), tap = s => touch ? p.locator(s).first().tap() : p.locator(s).first().click(), vis = s => p.locator(s).first().isVisible(), h2 = () => p.locator('.tour h2').innerText(), txt = () => p.locator('.tour p').innerText();
  const open = async q => { await p.goto(U + 'viewer.html?house=samples/goyang-55a&still=0' + q); await p.waitForFunction(() => window.__g && __g.ready(), null, { timeout: 90000 }); await E('(renderer.shadowMap.enabled = false, renderer.setPixelRatio(.1), 0)'); await wait(1800); };
  const shot = async t => { if (!process.env.SHOT) return; await E('(renderer.setPixelRatio(1.3), 0)'); await wait(250); await p.screenshot({ path: path.join(process.env.SHOT, `${k}-${t}.png`) }); await E('(renderer.setPixelRatio(.1), 0)'); await wait(120); };
  // 그림 그리는 장치가 없는 컴퓨터에서는 화면이 느려 밀기가 꾹 누르기로 읽혀요. 그래서 시험 중에는 3D를 거칠게 그려요
  // 카드가 화면 안에 있고, 누를 곳을 가리지 않는지
  const fit = async t => { const r = await p.evaluate(() => { const q = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, c = q(document.querySelector('.tour')), g = document.querySelector('.toring'), o = g.hidden ? null : q(g); return { c, o, out: c[0] < 0 || c[1] < 0 || c[2] > innerWidth || c[3] > innerHeight, hit: !!o && c[0] < o[2] - 6 && o[0] < c[2] - 6 && c[1] < o[3] - 6 && o[1] < c[3] - 6 }; }); ok(T(t + ' 카드가 화면 안'), !r.out, r.c.join()); ok(T(t + ' 누를 곳을 안 가림'), !r.hit, JSON.stringify(r)); await shot(t); };
  const step = async (t, re) => { await p.waitForFunction(re => { const c = document.querySelector('.tour'); return !c.hidden && new RegExp(re).test(c.querySelector('h2').textContent); }, re).catch(() => { }); ok(T(t), new RegExp(re).test(await h2()), await h2()); await wait(350); };
  const cdp = await ctx.newCDPSession(p), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const move = async (from, to, m = 12, keep = 0) => { await send('touchStart', from); for (let i = 1; i <= m; i++) { await wait(30); await send('touchMove', from.map((a, j) => [a[0] + (to[j][0] - a[0]) * i / m, a[1] + (to[j][1] - a[1]) * i / m])); } await wait(keep); await send('touchEnd', []); await wait(200); };
  const drag = async (a, c, button = 'left') => { await p.mouse.move(...a); await p.mouse.down({ button }); await p.mouse.move(...c, { steps: 12 }); await wait(100); await p.mouse.up({ button }); await wait(200); };
  await open(''); ok(T('처음이면 물어봄'), await vis('.tour') && /처음/.test(await h2())); ok(T('예시 가구 막대는 잠깐 숨김'), !(await vis('#furnBar'))); await fit('0-묻기');
  await tap('.tono'); await wait(200); ok(T('건너뛰면 바로 씀'), !(await vis('.tour')) && await vis('#furnBar') === !(await vis('#vToast'))); await open(''); ok(T('건너뛴 뒤에는 다시 안 물음'), !(await vis('.tour')));
  await tap('#t-menu'); await shot('메뉴'); await tap('#t-tour'); await step('메뉴에서 다시 보기', '돌려'); await fit('1-돌려보기');
  const cx = k === 'land' ? 430 : width * (touch ? .5 : .35), cy = k === 'land' ? 220 : height * .6;
  if (touch) { await move([[cx - 50, cy]], [[cx + 60, cy + 10]]); await wait(150); ok(T('이동 표시'), await p.locator('.tochips .on').count() === 1, await txt()); await shot('1b'); await move([[cx - 50, cy], [cx + 50, cy]], [[cx - 30, cy - 50], [cx + 30, cy + 50]]); if (/돌려/.test(await h2())) await move([[cx - 30, cy], [cx + 30, cy]], [[cx - 90, cy], [cx + 90, cy]]); }
  else { await drag([cx, cy], [cx + 140, cy]); ok(T('돌리기 표시'), await p.locator('.tochips .on').count() === 1, await txt()); await shot('1b'); for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -120); await wait(150); } await drag([cx, cy], [cx + 120, cy + 20], 'right'); }
  await step('해내면 칭찬', '잘했|걸어'); 
  await step('걷기로 넘어감', '걸어'); await fit('2-걷기'); await tap('#m-tp'); await wait(500); await fit('2b-걷기');
  if (touch) { const j = await p.locator('#joy').boundingBox(), a = [j.x + j.width / 2, j.y + j.height / 2]; await move([a], [[a[0], a[1] - 40]], 6, 2600); } else { await p.keyboard.down('w'); await wait(2600); await p.keyboard.up('w'); }
  await wait(150); ok(T('걷기 표시'), await p.locator('.tochips .on').count() >= 1, JSON.stringify(await E('[P.x,P.z]'))); await shot('2c');
  if (/걸어/.test(await h2())) touch ? await move([[cx, cy]], [[cx + 130, cy]]) : await drag([cx, cy], [cx + 160, cy]);
  await step('가구로 넘어감', '가구'); ok(T('전체 보기로 돌아옴'), await E('mode') === 'ov'); await fit('3-가구');
  if (touch) { await tap('.stabs [data-t=furn]'); await wait(600); await fit('3b-가구'); await tap('.tcard'); } else await tap('#fSubmit'); await wait(500); await shot('3c'); ok(T('예시 가구도 함께 남음'), await E('furn.length') > 5, await E('furn.length'));
  await step('꾹 누르기로 넘어감', '꾹'); await wait(700); await fit('4-꾹'); ok(T('누를 가구를 가리킴'), await vis('.tohand .d1')); const h = await p.locator('.tohand').evaluate(e => [parseFloat(e.style.left), parseFloat(e.style.top)]);
  if (touch) { await send('touchStart', [h]); await wait(900); await send('touchEnd', []); } else { await p.mouse.move(...h); await p.mouse.down(); await wait(900); await p.mouse.up(); } await wait(600); ok(T('꾹 누르면 설명이 나옴'), /끌면 옮겨지고/.test(await txt()), await txt()); ok(T('가구가 골라짐'), await E('!!selF')); await fit('4b-꾹');
  await tap('.tonext'); await step('방 크기로 넘어감', '크기'); ok(T('고른 것을 놓음'), !(await E('!!selF'))); await fit('5-크기'); await tap('.stabs [data-t=info]'); await wait(600); ok(T('면적 설명'), /넓이/.test(await txt())); ok(T('방 크기 표가 보임'), await p.evaluate(() => { const r = document.querySelector('#rooms tr').getBoundingClientRect(); return r.height > 0 && r.top > 0 && r.bottom < innerHeight; })); await fit('5b-크기');
  await tap('.tonext'); await step('마무리', '다 아'); await fit('6-끝'); await tap('.tonext'); await wait(300); ok(T('끝나면 사라짐'), !(await vis('.tour')) && !(await vis('.toring')) && !(await p.evaluate(() => !!document.querySelector('.touring')))); ok(T('기억함'), await p.evaluate(() => localStorage.getItem('mirissok-tour')) === 'done'); await shot('7');
  await tap('#t-menu'); await tap('#t-tour'); await wait(300); for (let i = 0; i < 6; i++) { await tap('.tonext'); await wait(250); } ok(T("'다음'만 눌러도 끝까지 감"), !(await vis('.tour')));
  await tap('#t-menu'); await tap('#t-tour'); await wait(300); await tap('.toskip'); await wait(200); ok(T('중간에 건너뛰기'), !(await vis('.tour')));
  ok(T('오류 없음'), !errs.length, errs.join(' | ')); await ctx.close();
}
(async () => {
  const { chromium } = require('playwright'), srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html; charset=utf-8' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : /svg$/.test(f) ? 'image/svg+xml' : 'application/octet-stream' }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const k of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SC)) await run(b, `http://localhost:${srv.address().port}/`, k).catch(e => ok(k + ' 끝까지 돌아감', false, e.message.split('\n')[0]));
  await b.close(); srv.close(); console.log(`사용법 시험 ${n}개 중 실패 ${bad}개`); process.exit(bad ? 1 : 0);
})();
