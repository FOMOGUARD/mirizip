// 주소 이사 시험: 예전 주소(/mirizip/)와 새 주소를 서로 다른 출처로 띄워, 저장된 집·배치가 옮겨지고 링크가 이어지는지 봐요
// 실행: THREE_DIR=<npm three@0.147.0 폴더> node tools/test-move.js
const fs = require('fs'), path = require('path'), http = require('http'), root = path.join(__dirname, '..'), T3 = process.env.THREE_DIR;
if (!T3) { console.log('THREE_DIR이 있어야 해요'); process.exit(1); }
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + (c ? '' : m)); if (!c) fail++; };
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const serve = (base, clean) => new Promise(r => { const s = http.createServer((q, res) => {
  const u = new URL(q.url, 'http://x'); let p = decodeURIComponent(u.pathname); if (!p.startsWith(base + '/')) { res.statusCode = 404; return res.end(); } p = p.slice(base.length);
  if (clean && /\.html$/.test(p)) { res.writeHead(307, { location: p.slice(0, -5) + u.search }); return res.end(); }   // Cloudflare는 .html을 떼고 다시 보내요
  let f = path.join(root, p.endsWith('/') ? p + 'index.html' : p); if (clean && !path.extname(f)) f += '.html';
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', TY[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res);
}); s.listen(0, () => r(s)); });
(async () => {
  const so = await serve('/mirizip', false), sn = await serve('', true), from = 'http://localhost:' + so.address().port, to = 'http://127.0.0.1:' + sn.address().port, O = from + '/mirizip';
  const b = await require('playwright').chromium.launch(), errs = [];
  const device = async (popup = true) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    await c.addInitScript(([m, popup]) => { window.MIRISSOK_MOVE = m; if (!popup) window.open = () => null; }, [{ from, base: '/mirizip', to }, popup]);
    await c.route(u => ![from, to].includes(u.origin) && !/^(blob|data):/.test(u.href), r => { const u = r.request().url(); return /three\.min\.js/.test(u) ? r.fulfill({ path: T3 + '/build/three.min.js' }) : /OrbitControls/.test(u) ? r.fulfill({ path: T3 + '/examples/js/controls/OrbitControls.js' }) : r.fulfill({ status: 200, contentType: 'text/css', body: '' }); });
    c.on('page', p => p.on('pageerror', e => errs.push(p.url() + ' ' + e))); return c; };
  const S = 'samples/goyang-55a', F = JSON.stringify([{ type: 'sofa', x: 1, z: 1, w: 2, d: .9, h: .8, r: 0 }]), F2 = JSON.stringify([{ type: 'bed', x: 2, z: 2, w: 1.5, d: 2, h: .5, r: 0 }]);
  const seed = async (c) => { const p = await c.newPage(); await p.goto(O + '/move.html'); await p.evaluate(async ([S, F]) => {
    const house = await (await fetch(S + '/house.json')).json(), cv = document.createElement('canvas'); cv.width = cv.height = 900; cv.getContext('2d').fillRect(0, 0, 400, 400); const image = await new Promise(r => cv.toBlob(r, 'image/jpeg')); house.name = '우리집';
    await MirijipStore.save({ id: 'hOLD1', created: 1, house, image, prev: { house, image, note: '전', prev: null } });
    localStorage.setItem('mirijip-furn:hOLD1', F); localStorage.setItem('mirijip-layouts:hOLD1', JSON.stringify([{ id: 'a', name: '거실', at: 1, items: F }])); localStorage.setItem('mirijip-furn:' + S, F); localStorage.setItem('mirissok-tour', '1'); }, [S, F]); return p; };
  const state = p => p.evaluate(async S => { const r = await MirijipStore.get('hOLD1'); return { n: (await MirijipStore.list()).length, img: r && (await createImageBitmap(r.image)).width, prev: r && r.prev && (await createImageBitmap(r.prev.image)).width, f: localStorage.getItem('mirijip-furn:hOLD1'), l: localStorage.getItem('mirijip-layouts:hOLD1'), s: localStorage.getItem('mirijip-furn:' + S), sl: localStorage.getItem('mirijip-layouts:' + S), tour: localStorage.getItem('mirissok-tour') }; }, S);

  // 1. 처음 온 사람·링크로 온 사람은 바로 새 주소로
  let c = await device(), p = await c.newPage();
  await p.goto(O + '/?when=2027'); await p.waitForURL(to + '/?when=2027'); ok('처음 온 사람은 첫 화면으로 바로', true);
  ok('새 주소 첫 화면에 옮겨 오기 안내', await p.isVisible('#oldAddr'));
  const code = JSON.parse(fs.readFileSync(path.join(root, 'tools/fixtures/sent-links.json')))[0][0];
  const hs = ['#s=seongnam-55a.' + code];
  for (const t of hs) { const q = '/viewer.html?s=ab12'; await p.goto('about:blank'); await p.goto(O + q + t); await p.waitForURL(u => u.origin === to); await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 }); ok('이미 보낸 링크 ' + t.slice(0, 14) + '… 새 주소에서 열림', p.url() === to + '/viewer?s=ab12' + t, p.url().slice(0, 90)); }
  await c.close();

  // 2. 저장된 집이 있으면 옮기고 보던 화면으로
  c = await device(); await (await seed(c)).close(); p = await c.newPage(); await p.goto(O + '/viewer.html?local=hOLD1'); await p.waitForSelector('#go:not([hidden])');
  ok('예전 집이 있으면 옮기기 화면', /만든 집 1개, 꾸며 둔 샘플 집 1개/.test(await p.textContent('#p')), await p.textContent('#p'));
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  let [w] = await Promise.all([c.waitForEvent('page'), p.click('#go')]); await w.waitForURL(to + '/viewer?local=hOLD1'); await w.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  ok('예전 창은 다 옮겼다고 알려줌', /다 옮겼어요/.test(await p.textContent('#h')) && !await p.isVisible('#go'));
  await w.goto(to + '/move'); let s = await state(w); ok('집·그림·되돌리기 기록', s.n === 1 && s.img === 900 && s.prev === 900, JSON.stringify(s)); ok('가구·저장한 배치·샘플 집 배치·사용법 본 표시', JSON.parse(s.f).some(x => x.type === 'sofa') && /거실/.test(s.l) && s.s && s.tour === '1', JSON.stringify(s));
  await p.goto(O + '/'); await p.waitForURL(to + '/'); ok('옮긴 뒤에는 예전 주소가 바로 새 주소로', true);
  await p.waitForSelector('#mylist li'); ok('새 주소 첫 화면 목록에 집이 보임', /우리집/.test(await p.textContent('#mylist')));
  // 3. 다시 옮겨도 새 주소에서 고친 것은 그대로, 다른 배치는 따로 보관
  await w.evaluate(([S, F2]) => localStorage.setItem('mirijip-furn:' + S, F2), [S, F2]); await p.goto(O + '/move.html'); await p.waitForSelector('#go:not([hidden])'); [w] = await Promise.all([c.waitForEvent('page'), p.click('#go')]); await w.waitForURL(to + '/'); await w.goto(to + '/move'); s = await state(w);
  ok('새 주소의 가구는 덮어쓰지 않고 예전 것은 저장한 배치로', s.s === F2 && /예전 주소 배치/.test(s.sl) && s.n === 1, JSON.stringify(s)); await c.close();

  // 4. 새 창이 막히면 파일로, 집이 없으면 그냥 통과, 시험판은 그대로
  c = await device(false); p = await seed(c); await p.goto(O + '/'); await p.click('#go'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#files button')]); ok('새 창이 막히면 파일로 보관', /\.mirijip\.json$/.test(d.suggestedFilename())); await c.close();
  c = await device(); p = await c.newPage(); await p.goto(O + '/move.html'); ok('집이 없는데 직접 열면 안내', await p.waitForFunction(() => /옮길 집이 없어요/.test(document.getElementById('h').textContent)));
  await p.evaluate(() => localStorage.setItem('mirijip-season', 'off')); await p.goto(O + '/create.html?pick=1'); await p.waitForURL(to + '/create?pick=1'); ok('집이 없으면 묻지 않고 새 주소로', true);
  await p.goto(O + '/move.html?to=//evil.com/x'); await p.waitForURL(to + '/'); ok('다른 사이트로는 보내지 않음', true);
  await p.goto(to + '/move'); ok('새 주소에서 옮기기 화면만 열면 안내', /받지 못했어요/.test(await p.textContent('#h'))); await c.close();
  ok('화면 오류 없음', !errs.length, errs[0]); await b.close(); so.close(); sn.close(); console.log(fail ? `실패 ${fail}개` : '모두 통과'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
