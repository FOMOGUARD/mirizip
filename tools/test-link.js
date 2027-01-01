// 공유 링크(#s=) 시험: 그대로 되살아나는지, 짧은지, 잘린 링크를 알아채는지, 이미 보낸 링크가 계속 열리는지 봐요.
// 화면까지 보려면: THREE_DIR=<npm three@0.147.0 폴더> node tools/test-link.js
const fs = require('fs'), path = require('path'), zlib = require('zlib'), http = require('http'), root = path.join(__dirname, '..');
const L = require('../js/link.js'), J = JSON.stringify;
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
const oldLink = o => zlib.deflateRawSync(J(o)).toString('base64url');   // 12/30 전에 보내던 #d= 링크
const f = [['sofa', '3인 소파', 210, 92, 85], ['tv', 'TV장', 180, 40, 45], ['bed', '우리 아이 침대😀', 163, 210, 90], ['desk', '책상', 120, 60, 73], ['fridge', '양문형 냉장고', 91, 93, 180], ['table', '식탁', 140, 80, 73], ['chair', '식탁 의자', 45, 50, 85], ['chair', '식탁 의자', 45, 50, 85]]
  .map(([type, name, w, d, h], i) => ({ type, name, w, d, h, x: 2000 + i * 1113 % 8000, y: 2000 + i * 777 % 5000, ang: i === 3 ? 37.5 : i % 4 * 90, color: i === 2 ? '#a1b2c3' : null, ...(i === 5 ? { lock: true, key: 'k1' } : {}), ...(i === 6 ? { lift: .45, on: 'k1' } : {}) }));
const houses = fs.readdirSync(path.join(root, 'samples')).map(n => path.join(root, 'samples', n, 'house.json')).filter(p => fs.existsSync(p)).map(p => JSON.parse(fs.readFileSync(p)));
houses.push(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/jh44a-crop150-house.json'))));
const same = o => J(L.unpack(L.pack(o))) === J(o);
ok('가구만: 그대로 되살아나고 짧음', same({ f }) && L.pack({ f }).length < 160, L.pack({ f }).length + '자, 예전 ' + oldLink({ f }).length + '자');
ok('빈 집·가구 전체 없앰·붙박이장 비움', same({ f: [] }) && same({ f: [{ bare: 1 }], fx: [2, 5] }) && same({ n: '거실 넓게 "2" <b>', f }));
ok(`집 ${houses.length}개: 숫자 하나까지 그대로`, houses.every(h => same({ f, h })));
const slim = h => { const { stage, lights, sty, ...q } = h; return q; };   // 예시 배치·조명은 빼고 집 구조만 재요. 등록된 집은 이름만 담고, 벽을 고친 샘플 집만 이것까지 담아요(그때는 절반을 조금 넘음)
const r = houses.map(slim).map(h => L.pack({ f, h }).length / oldLink({ f, h }).length); ok('집까지 담아도 예전의 절반 아래', Math.max(...r) < .5, '가장 큰 비율 ' + Math.max(...r).toFixed(2));
const odd = { f: [{ type: 'x', name: '', w: 1e6, d: -3, h: .1, x: -0.25, y: 123456.789, ang: 359.99, color: null, a: [[], {}, [null, true, 'ㄱ']] }] }; ok('드문 값도 그대로', same(odd));
const s = L.pack({ f, h: houses[0] }); let took = 0; for (let i = 0; i < s.length; i += 7) try { L.unpack(s.slice(0, i)); took++; } catch (e) { }
for (let i = 0; i < 200; i++) { const k = i * 5 % s.length; try { L.unpack(s.slice(0, k) + (s[k] === 'A' ? 'B' : 'A') + s.slice(k + 1)); took++; } catch (e) { } }
ok('잘리거나 글자가 바뀐 링크는 열지 않음', took === 0, took);
// 이미 내보낸 링크: 이 글자들은 고치지 마세요. 여기서 실패하면 이용자가 받은 링크가 안 열린다는 뜻이에요
const SENT = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/sent-links.json')));
ok(`이미 보낸 링크 ${SENT.length}개가 같은 내용으로 열림`, SENT.every(([code, o]) => J(L.unpack(code)) === J(o)));

(async () => {
  const T3 = process.env.THREE_DIR; if (!T3) { console.log('(화면 시험은 THREE_DIR이 있을 때만 해요)'); process.exit(fail ? 1 : 0); }
  const srv = http.createServer((q, res) => { const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' })[path.extname(p)] || 'application/octet-stream'); res.end(fs.readFileSync(p)); });
  await new Promise(r => srv.listen(0, r)); const o = `http://localhost:${srv.address().port}`, b = await require('playwright').chromium.launch();
  const open = async (url, seed) => {
    const c = await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e)));
    await p.route(u => !u.href.startsWith(o), r => { const u = r.request().url(); return /three\.min\.js/.test(u) ? r.fulfill({ path: T3 + '/build/three.min.js' }) : /OrbitControls/.test(u) ? r.fulfill({ path: T3 + '/examples/js/controls/OrbitControls.js' }) : r.abort(); });
    if (seed) { await p.goto(o + '/js/config.js'); await p.evaluate(seed.fn, seed.arg); }
    await p.goto(o + url); await p.waitForFunction(() => !document.getElementById('loading') || document.querySelector('#loading button'), null, { timeout: 90000 }); await p.waitForTimeout(1500); return p;
  };
  const furnOf = p => p.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('mirijip-furn:')); return k && localStorage.getItem(k); });
  const send = async p => { await p.evaluate(() => document.getElementById('sendBtn').click()); await p.waitForFunction(() => document.getElementById('linkOut').value, null, { timeout: 20000 }); return [await p.evaluate(() => document.getElementById('linkOut').value), await p.evaluate(() => navigator.clipboard.readText())]; };
  const put = { fn: ([k, v]) => localStorage.setItem(k, v), arg: ['mirijip-furn:samples/seongnam-55b', J(f)] };
  let p = await open('/viewer.html?house=samples/seongnam-55b', put); let [url, clip] = await send(p); const title = await p.title();
  ok('등록된 집: 짧은 링크를 만들고 복사함', url === clip && /viewer\.html\?s=\w+#s=seongnam-55b\./.test(url) && url.length < 230, url.length + '자 ' + url); await p.context().close();
  p = await open(url.slice(o.length)); ok('받은 사람: 같은 집·같은 가구 배치', (await p.title()) === title && !(await p.$('#sharedNote[hidden]')) && J(JSON.parse(await furnOf(p))) === J(f) && !p.errs.length, p.errs.join()); 
  const [again] = await send(p); ok('받은 링크를 다시 보내도 같은 링크', again === url); await p.context().close();
  p = await open('/viewer.html#d=' + oldLink({ v: 1, n: '', f, fx: [], h: houses.at(-1) })); ok('예전 긴 링크(내 집)도 열림', J(JSON.parse(await furnOf(p))) === J(f) && (await p.title()).startsWith(houses.at(-1).name) && !p.errs.length);
  [url] = await send(p); await p.context().close(); p = await open(url.slice(o.length)); ok('내 집: 새 링크로 다시 보내도 같은 집', J(JSON.parse(await furnOf(p))) === J(f) && (await p.title()).startsWith(houses.at(-1).name) && !p.errs.length, url.length + '자'); await p.context().close();
  p = await open('/viewer.html?house=samples/seongnam-55b#d=' + oldLink({ v: 1, n: '', f, fx: [] })); ok('예전 긴 링크(등록된 집)도 열림', J(JSON.parse(await furnOf(p))) === J(f) && (await p.title()) === title); await p.context().close();
  // 링크가 가리키는 집만 열려야 해요 (12/30: 아이폰에서 고양장항을 보던 탭에 성남금토 링크를 열었더니 고양장항이 그대로 보임)
  const mineOld = '/viewer.html#d=' + oldLink({ v: 1, n: '', f, fx: [], h: { ...houses.at(-1), name: '고양장항 44A' } }), sn = L.pack({ f: [] }), settle = () => p.waitForTimeout(4000);
  p = await open(mineOld); const t1 = await p.title(); await p.goto(o + '/viewer.html#s=seongnam-55b.' + sn).catch(() => { }); await settle();
  ok('다른 집을 보던 탭에서 링크를 열면 링크의 집으로 바뀜', t1.includes('고양장항') && (await p.title()) === title && (await p.textContent('#src')).includes('성남금토'), await p.title());
  await p.goBack().catch(() => { }); await p.waitForFunction(() => document.title.includes('고양장항'), null, { timeout: 30000 }).catch(() => { }); ok('뒤로 가면 다시 앞의 집', (await p.title()).includes('고양장항'));
  await p.evaluate(async () => { localStorage.setItem('mirijip-furn:samples/goyang-55a', '[{"type":"sofa","name":"내 소파","w":210,"d":92,"h":85,"x":3000,"y":6000,"ang":0,"color":null}]'); }); await p.goto(o + '/viewer.html?s=ab12#s=seongnam-55b.' + sn); await settle();
  ok('기기에 다른 집·가구가 저장돼 있어도 링크의 집', (await p.title()) === title && (await p.textContent('#src')).includes('성남금토')); await p.context().close();
  for (const u of ['/viewer.html', '/viewer.html?s=ab12', '/viewer.html#s=', '/viewer.html?house=samples/seongnam-55b#d=']) { p = await open(u); ok('집 정보가 없는 링크는 예시 집 대신 안내: ' + u, ((await p.textContent('#loading').catch(() => '')) || '').includes('집 정보가 없어요')); await p.context().close(); }
  p = await open(url.slice(o.length, -9)); ok('잘린 링크는 안내가 나옴', (await p.textContent('#loading')).includes('링크가 잘렸거나')); await p.context().close();
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
