// 기다리는 화면(js/wait.js) 시험: 게이지가 뒤로 안 가는지, 끝나면 3D로 이어지는지, 그만두거나 못 찾으면 화면이 걷히는지.
// NODE_PATH=$(npm root -g) NM_DIR=<node_modules> node tools/test-wait.js [평면도 파일] [여러 집이 있는 파일] [그림 저장 폴더]
//   파일을 안 주면 눈금 계산만 봐요. NM_DIR: pdfjs-dist@3.11.174, tesseract.js@5.1.1, @tesseract.js-data/{eng,kor}, three@0.147.0
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), W = require('../js/wait.js');
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? 'OK   ' : 'FAIL ') + t); };
{ let prev = -1, good = true; W.STEPS.forEach(([a, b], i) => { for (let w = 0; w <= 40; w += .5) { const p = W.percent(i, w, w * 2); if (p < prev || p > b) good = false; prev = p; } prev = b; });
  ok(good, '게이지는 뒤로 안 가고 단계 끝을 넘지 않아요'); ok(W.STEPS.every((s, i) => !i || s[0] === W.STEPS[i - 1][1]), '단계 사이가 이어져요'); }
const [file, many, out] = process.argv.slice(2);
if (!file) { process.exit(bad ? 1 : 0); }
const { chromium } = require('playwright'), NM = process.env.NM_DIR;
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (o = {}) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...o })).newPage(); p.hold = new Promise(r => { p.go = r; });
    p.on('pageerror', e => ok(false, '오류: ' + e.message));
    await p.route('**/*', async r => {
      const u = new URL(r.request().url()); let f = null, m;
      if (/^(blob|data):/.test(u.protocol)) return r.continue();
      if (u.host === 'mj.test') f = path.join(ROOT, decodeURIComponent(u.pathname));
      else if (u.host === 'cdn.jsdelivr.net' && (m = u.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)(?:@[^/]+)?\/(.*)$/))) f = path.join(NM, m[1], m[2]);
      else if (u.host === 'cdnjs.cloudflare.com') f = path.join(NM, 'pdfjs-dist', u.pathname.replace(/^.*3\.11\.174\//, '').replace(/^(pdf[^/]*\.js)$/, 'build/$1'));
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      if (f.endsWith('js/viewer.js')) await p.hold;   // 3D를 여는 중인 화면을 볼 수 있게 붙잡아 둬요
      r.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } }).catch(() => { });
    });
    return p;
  };
  const shot = (p, n) => out ? p.screenshot({ path: path.join(out, n + '.png') }) : 0, up = p => p.evaluate(() => { const w = document.getElementById('wait'); return !!w && !w.hidden && w.getBoundingClientRect().width > 300; });
  const all = [
    async () => {   // 끝까지
      const p = await open(); const pct = []; await p.exposeFunction('PCT', v => pct.push(v)); await p.goto('http://mj.test/create.html');
      await p.evaluate(() => { let l; setInterval(() => { const e = document.querySelector('.lwpct'); if (e && e.textContent !== l) PCT(parseInt(l = e.textContent, 10)); }, 100); });
      await p.setInputFiles('#file', file); await p.waitForFunction(() => parseInt((document.querySelector('.lwpct') || {}).textContent, 10) >= 40, null, { timeout: 60000 });
      ok(await up(p), '휴대폰에서 화면을 덮어요'); ok(/^\d+% 만드는 중/.test(await p.title()), '탭 제목에도 %가 보여요'); await shot(p, 'phone-making');
      await p.waitForURL(/viewer/, { timeout: 60000, waitUntil: 'commit' }); ok(pct.length > 8 && pct.every((v, i) => !i || v >= pct[i - 1]) && pct[pct.length - 1] === 100, '게이지: ' + pct.join(' '));
      await p.waitForSelector('#loading.from90'); await shot(p, 'phone-opening'); p.go();
      await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 }); ok(await p.evaluate(() => !!document.querySelector('#title').textContent), '3D가 그려지면 걷혀요'); await p.context().close();
    },
    async () => {   // 기다리다 '직접 고르기' (어두운 화면)
      const p = await open({ colorScheme: 'dark' }); await p.goto('http://mj.test/create.html'); await p.setInputFiles('#file', file);
      await p.waitForFunction(() => parseInt((document.querySelector('.lwpct') || {}).textContent, 10) >= 60, null, { timeout: 60000 });
      await p.evaluate(() => { document.getElementById('slowNote').hidden = false; }); await shot(p, 'phone-slow-dark'); await p.click('#slowCrop');
      ok(!await up(p) && await p.isVisible('#s2'), '직접 고르기를 누르면 걷히고 고르는 화면이 나와요'); await p.waitForTimeout(12000); ok(/create/.test(p.url()) && await p.isVisible('#s2'), '그만둔 일이 나중에 3D로 데려가지 않아요'); await p.context().close();
    },
    async () => {   // 샘플 집 열기, 잘못된 링크
      const p = await open({ viewport: { width: 1200, height: 800 } }); await p.goto('http://mj.test/viewer.html?house=samples/goyang-55a', { waitUntil: 'commit' }); await p.waitForSelector('#loading.lw'); await p.waitForTimeout(1500); await shot(p, 'pc-sample'); p.go();
      await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 }); ok(true, '샘플 집도 열려요');
      await p.goto('http://mj.test/viewer.html'); ok(/링크에 집 정보가 없어요/.test(await p.textContent('#loading')) && await p.isVisible('#loading button'), '집이 없으면 안내와 버튼'); await shot(p, 'pc-fail'); await p.context().close();
    },
    async () => { if (!many) return;   // 평면도가 여러 개: 물어봐요
      const p = await open(); await p.goto('http://mj.test/create.html'); await p.setInputFiles('#file', many); await p.waitForSelector('#s2:not([hidden])', { timeout: 60000 }); ok(!await up(p), '여러 집이 있으면 걷히고 물어봐요'); await p.context().close(); }
  ];
  const r = await Promise.allSettled(all.map(f => f())); r.forEach(x => x.status === 'rejected' && ok(false, x.reason.message));
  await b.close(); console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
})();
