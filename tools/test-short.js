// 짧은 링크(…/v#열글자) 시험: 짧은지, 같은 집이 열리는지, 잠겨 저장되는지, 서버가 멈추거나 도메인이 바뀌어도 괜찮은지 봐요.
// THREE_DIR=<npm three@0.147.0 폴더> node tools/test-short.js   (SHARE=http://localhost:8799 를 주면 server/를 wrangler dev로 띄운 진짜 저장소로 시험)
const fs = require('fs'), path = require('path'), http = require('http'), root = path.join(__dirname, '..'), T3 = process.env.THREE_DIR, L = require('../js/link.js'), J = JSON.stringify;
if (!T3) { console.log('THREE_DIR이 있을 때만 해요'); process.exit(0); }
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
const f = [['sofa', '3인 소파', 210, 92, 85], ['bed', '우리 아이 침대', 163, 210, 90], ['table', '식탁', 140, 80, 73]].map(([type, name, w, d, h], i) => ({ type, name, w, d, h, x: 3000 + i * 2113, y: 3000 + i * 1777, ang: i * 90, color: null }));
const house = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/jh44a-crop150-house.json'))); house.name = '고양장항 44A';
const kept = new Map(); let down = false, puts = 0;
const store = http.createServer(async (q, r) => { const h = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT' }, id = q.url.slice(3); if (down) return q.socket.destroy(); if (q.method === 'OPTIONS') { r.writeHead(204, h); return r.end(); }
  if (q.method === 'PUT') { const b = []; for await (const c of q) b.push(c); puts++; if (!kept.has(id)) kept.set(id, Buffer.concat(b)); r.writeHead(204, h); return r.end(); } r.writeHead(kept.has(id) ? 200 : 404, h); r.end(kept.get(id)); });
const site = () => http.createServer((q, res) => { let n = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (n === '/v') n = '/v.html'; const p = path.join(root, n); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[path.extname(p)] || 'application/octet-stream'); res.end(fs.readFileSync(p)); });
const up = s => new Promise(r => s.listen(0, () => r('http://localhost:' + s.address().port)));
(async () => {
  const S = await up(store), A = await up(site()), B = await up(site()), share = process.env.SHARE || S, b = await require('playwright').chromium.launch();
  const page = async (perm = ['clipboard-read', 'clipboard-write']) => { const c = await b.newContext({ permissions: perm }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e)));
    await c.addInitScript(s => { window.MIRIJIP_CONFIG = { shareServer: s }; }, share);
    await p.route(u => ![A, B, share].some(o => u.href.startsWith(o)), r => { const u = r.request().url(); return /three\.min\.js/.test(u) ? r.fulfill({ path: T3 + '/build/three.min.js' }) : /OrbitControls/.test(u) ? r.fulfill({ path: T3 + '/examples/js/controls/OrbitControls.js' }) : r.abort(); }); return p; };
  const see = async (p, url) => { await p.goto(url).catch(() => { }); await p.waitForURL(/viewer\.html/, { timeout: 5000 }).catch(() => { }); await p.waitForFunction(() => document.querySelector('#loading button') || (document.getElementById('sendBtn') && !document.getElementById('loading') && document.getElementById('sendBtn').onclick), null, { timeout: 60000 }); return p.title(); };
  const furnOf = p => p.evaluate(() => localStorage.getItem(Object.keys(localStorage).filter(k => k.startsWith('mirijip-furn:link:')).pop()));
  const send = async p => { await p.evaluate(() => { document.getElementById('linkOut').value = ''; document.getElementById('sendBtn').click(); }); await p.waitForFunction(() => document.getElementById('linkOut').value && !document.getElementById('sendBtn').disabled, null, { timeout: 20000 }); return p.inputValue('#linkOut'); };
  let p = await page(); await see(p, A + '/viewer.html#s=' + L.pack({ f, h: house })); const mine = await send(p), again = await send(p);
  ok('내 집: 열 글자 링크', /\/v#[0-9A-Za-z]{10}$/.test(mine) && (await p.evaluate(() => navigator.clipboard.readText())) === mine, mine); ok('두 번 눌러도 같은 링크, 저장은 한 번', again === mine && (process.env.SHARE || puts === 1)); await p.context().close();
  p = await page(); await see(p, A + '/viewer.html#s=seongnam-55b.' + L.pack({ f })); const title = await p.title(), reg = await send(p); ok('샘플 집도 열 글자 링크', /\/v#\w{10}$/.test(reg) && reg !== mine); await p.context().close();
  if (!process.env.SHARE) ok('저장소에는 잠긴 글자만 있음', kept.size === 2 && ![...kept].some(([id, d]) => d.toString('latin1').includes('seongnam') || mine.endsWith(id) || id.includes(mine.slice(-10))));
  p = await page(); ok('받은 사람: 내 집과 가구가 그대로', (await see(p, mine)).includes('고양장항') && J(JSON.parse(await furnOf(p))) === J(f) && !p.errs.length, p.errs.join());
  ok('보던 탭에서 다른 짧은 링크를 열면 그 집으로', (await see(p, reg)) === title, await p.title()); await p.goBack().catch(() => { }); await p.waitForFunction(() => document.title.includes('고양장항'), null, { timeout: 20000 }).catch(() => { }); ok('뒤로 가면 앞의 집', (await p.title()).includes('고양장항'));
  await p.reload(); await p.waitForFunction(() => document.title.includes('고양장항'), null, { timeout: 20000 }).catch(() => { }); ok('새로 고쳐도 같은 집', (await p.title()).includes('고양장항')); await p.context().close();
  p = await page(); ok('도메인이 바뀐 뒤에도 같은 링크가 열림', (await see(p, mine.replace(A, B))).includes('고양장항')); await p.context().close();
  p = await page(); await see(p, A + '/viewer.html#k=ZZZZZZZZZZ'); ok('없는 링크는 안내', (await p.textContent('#loading')).includes('찾지 못했어요'));
  await p.goto('about:blank'); await p.goto(mine.slice(0, -3)); ok('잘린 링크는 안내', (await p.textContent('body')).includes('잘렸을 수')); await p.context().close();
  p = await page([]); await see(p, A + '/viewer.html#s=seongnam-55b.' + L.pack({ f: f.slice(1) })); await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('x')); document.execCommand = () => false; }); await send(p); ok('복사가 막히면 한 번 더 누르라고 안내', (await p.textContent('body')).includes('한 번 더 누르면')); await p.context().close();
  if (!process.env.SHARE) { down = true;
    p = await page(); await see(p, A + '/viewer.html#s=' + L.pack({ f, h: house })); const long = await send(p); ok('서버가 멈추면 긴 링크로 보냄', /#s=/.test(long) && long.length > 300, long.length + '자');
    await p.goto('about:blank'); await see(p, mine); ok('서버가 멈추면 짧은 링크는 다시 시도 안내', (await p.textContent('#loading')).includes('인터넷 연결')); await p.context().close(); }
  await b.close(); process.exit(fail ? 1 : 0);
})();
