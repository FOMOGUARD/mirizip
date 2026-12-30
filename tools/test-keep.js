// 내 집 파일로 보관·다시 열기, 막힌 공유, 예시 가구 같이 두기 시험
// 실행: THREE_DIR=<npm three@0.147.0 폴더> node tools/test-keep.js
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), root = path.join(__dirname, '..'), T3 = process.env.THREE_DIR;
if (!T3) { console.log('THREE_DIR이 있어야 해요'); process.exit(1); }
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
(async () => {
  const srv = http.createServer((q, res) => { const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(p).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const o = `http://localhost:${srv.address().port}`, b = await require('playwright').chromium.launch(), errs = [];
  const device = async () => {   // 새 기기처럼 저장된 것이 하나도 없는 창
    const c = await b.newContext({ acceptDownloads: true }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
    await p.route(u => !u.href.startsWith(o) && !/^(blob|data):/.test(u.href), r => { const u = r.request().url(); return /three\.min\.js/.test(u) ? r.fulfill({ path: T3 + '/build/three.min.js' }) : /OrbitControls/.test(u) ? r.fulfill({ path: T3 + '/examples/js/controls/OrbitControls.js' }) : r.fulfill({ status: 200, contentType: 'text/css', body: '' }); });
    await p.addInitScript(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('막힘')); document.execCommand = () => false; });
    return p;
  };
  const ready = async p => { await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 }); await p.waitForTimeout(2500); };
  const click = (p, id) => p.evaluate(i => document.getElementById(i).click(), id), furn = (p, k) => p.evaluate(k => localStorage.getItem('mirijip-furn:' + k), k);
  const keep = async p => { const [d] = await Promise.all([p.waitForEvent('download'), click(p, 'keepBtn')]), f = path.join(os.tmpdir(), 'mj-' + process.pid + '-' + d.suggestedFilename()); await d.saveAs(f); return f; };
  const K = 'samples/seongnam-55a';
  let p = await device(); await p.goto(o + '/viewer.html?house=' + K); await ready(p);
  await p.evaluate(() => document.getElementById('fForm').requestSubmit()); await p.waitForSelector('#vToast button'); await p.evaluate(() => document.querySelector('#vToast button').click()); await p.waitForTimeout(500);
  const items = await furn(p, K), arr = JSON.parse(items); ok('첫 가구를 놓고 예시 가구도 같이 둠', arr.length > 15 && !arr[0].ex && arr.some(f => f.ex), arr.length + '개');
  await p.evaluate(() => { document.getElementById('lName').value = '거실 배치'; document.getElementById('lForm').requestSubmit(); });
  await click(p, 'sendBtn'); await p.waitForTimeout(800); const link = await p.evaluate(() => [document.getElementById('linkOut').hidden, document.getElementById('linkOut').value, document.getElementById('lMsg').textContent]);
  ok('복사가 막혀도 링크를 보여주고 직접 복사하게 안내', !link[0] && /#s=seongnam-55a\./.test(link[1]) && /막혀/.test(link[2]) && !/못했어요/.test(link[2]));
  const f1 = await keep(p); await p.context().close();
  p = await device(); await p.goto(o + '/index.html'); await p.setInputFiles('#recv', f1); await p.waitForURL(/local=/); await ready(p);
  const id = new URL(p.url()).searchParams.get('local'), same = async () => JSON.stringify(JSON.parse(await furn(p, id))) === items;
  ok('새 기기에서 열기: 지금 배치·저장한 배치 그대로', await same() && (await p.evaluate(id => JSON.parse(localStorage.getItem('mirijip-layouts:' + id)).map(l => l.name).join(), id)) === '거실 배치');
  await p.reload(); await ready(p); ok('새로고침해도 그대로', await same());
  const f2 = await keep(p), A = JSON.parse(fs.readFileSync(f1)), B = JSON.parse(fs.readFileSync(f2)); ok('다시 보관해도 같은 집·배치', JSON.stringify(A.house.walls) === JSON.stringify(B.house.walls) && A.current === B.current && A.image.length > 1000);
  // 3D 화면에서도 열기: 다른 집을 보다가 열어도 보던 집은 그대로
  const Q = 'samples/goyang-55a'; await p.goto(o + '/viewer.html?house=' + Q); await ready(p); await p.evaluate(() => document.getElementById('fForm').requestSubmit()); await p.waitForTimeout(400); const mine = await furn(p, Q);
  const junk = path.join(os.tmpdir(), 'mj-junk.json'); fs.writeFileSync(junk, '{"a":1}'); await p.setInputFiles('#openFile', junk); await p.waitForFunction(() => /아니거나/.test(document.getElementById('keepMsg').textContent)); fs.unlinkSync(junk);
  ok('3D 화면: 다른 파일이면 그 자리에서 알려주고 집은 그대로', p.url().includes(Q));
  await p.setInputFiles('#openFile', f1); await p.waitForURL(/local=/); await ready(p); const id3 = new URL(p.url()).searchParams.get('local');
  ok('3D 화면에서도 보관한 파일 열기', id3 !== id && JSON.stringify(JSON.parse(await furn(p, id3))) === items && await furn(p, Q) === mine);
  await p.evaluate(i => MirijipFile.forget(i), id3);
  await p.goto(o + '/index.html'); await p.waitForSelector('.mybtns button'); const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.querySelector('.mybtns button').click())]); ok('첫 화면 목록에서도 보관', /\.mirijip\.json$/.test(d.suggestedFilename()));
  const bad = path.join(os.tmpdir(), 'mj-bad.json'); fs.writeFileSync(bad, '{"a":1}'); await p.setInputFiles('#recv', bad); await p.waitForFunction(() => /아니거나/.test(document.getElementById('recvMsg').textContent)); ok('다른 파일은 쉬운 말로 알려줌', true);
  await p.evaluate(() => { const b = document.querySelectorAll('.mybtns button')[1]; b.click(); b.click(); }); await p.waitForTimeout(500);
  ok('마지막 집을 지워도 파일 열기가 남고, 그 집 배치도 지워짐', await p.evaluate(id => !document.getElementById('mine').hidden && !Object.keys(localStorage).some(k => k.includes(id)), id));
  ok('화면 오류 없음', !errs.length, errs[0] || ''); new Set([f1, f2, bad]).forEach(f => fs.unlinkSync(f));
  await b.close(); srv.close(); console.log(fail ? `실패 ${fail}개` : '모두 통과'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
