// 예전 화면이 저장돼 있어도(10분 캐시) 새 버전으로 한 번만 바뀌는지 확인해요.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let ver = 'old-1', hits = 0, fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + m); if (!c) fail++; };
const html = () => fs.readFileSync(path.join(root, 'viewer.html'), 'utf8').replace(/viewer\.js\?v=[\w-]+/, 'viewer.js?v=' + ver).replace(/https:\/\/[^"']+/g, '/none').replace(process.env.NO_CHECK ? /fetch\(location[^)]*\)[^)]*\)/ : /$^/, 'Promise.reject()')   // 바깥 주소는 빼요. page.route를 쓰면 브라우저 저장 기능이 꺼져 시험이 안 돼요;
const srv = http.createServer((q, s) => { const u = new URL(q.url, 'http://x'); s.setHeader('cache-control', 'max-age=600'); if (u.pathname === '/viewer.html') { hits++; s.setHeader('content-type', 'text/html'); return s.end(html()); } if (u.pathname === '/js/viewer.js') { s.setHeader('content-type', 'text/javascript'); return s.end(`window.ran=${JSON.stringify(u.searchParams.get('v'))}`); } if (u.pathname === '/blank') { s.setHeader('content-type', 'text/html'); return s.end('<p>'); } s.end(''); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const o = `http://localhost:${srv.address().port}`, b = await chromium.launch(), c = await b.newContext(), errs = [], url = o + '/viewer.html?house=samples/goyang-55a';
  const open = async () => { const p = await c.newPage(); let loads = 0; p.on('load', () => loads++); await p.goto(o + '/blank'); loads = 0; await p.evaluate(u => { location.href = u; }, url); await p.waitForTimeout(1500); const v = await p.evaluate(() => window.ran); await p.close(); return [v, loads]; };
  let r = await open(); ok('처음엔 그대로 한 번만 열림', r[0] === 'old-1' && r[1] === 1, r); ver = 'new-2';
  r = await open(); ok('저장된 예전 화면이 새 버전으로 바뀜', r[0] === 'new-2' && r[1] <= 2, r); r = await open(); ok('그다음은 다시 열지 않음', r[0] === 'new-2' && r[1] === 1, r);
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
