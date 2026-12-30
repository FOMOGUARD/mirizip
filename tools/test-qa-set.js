// 실제 자료 검증 세트: 평면도 파일을 넣어 3D까지 저절로 가는지, 집 크기(넓이 오차 10% 안쪽)·방 이름이 정답과 맞는지, PDF에서 평면도 쪽이 앞에 오는지 봐요.
// 실제 팸플릿·캡처는 공개 저장소에 넣지 않아요. 파일과 정답(expected.json)은 프로젝트 파일 mirijip-checks/qa-1230/에 있어요.
// NM_DIR=<node_modules> node tools/test-qa-set.js <폴더> [이름 일부 ...]   (JOBS=4, 기본은 한 번에 4개)
// expected.json: { "houses":[{file,size:[가로m,세로m],rooms:[...],pick?}], "pages":[{file,plan:[쪽...]}] }
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), NM = process.env.NM_DIR || path.join(ROOT, 'node_modules'), [dir, ...only] = process.argv.slice(2);
if (!dir) { console.log('검증 세트 폴더가 없어 건너뛰어요'); process.exit(0); }
const E = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8')), want = f => !only.length || only.some(o => f.includes(o));
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' };
let bad = 0, good = 0; const say = (ok, t) => { ok ? good++ : bad++; console.log((ok ? 'OK ' : 'XX ') + t); };
(async () => {
  const b = await chromium.launch();
  const open = async () => {
    const p = await (await b.newContext({ viewport: { width: 1200, height: 850 } })).newPage(); p.on('dialog', d => d.dismiss());
    await p.route('**/*', r => {
      const u = new URL(r.request().url()); let f = null, m;
      if (u.host === 'mj.test') f = path.join(ROOT, decodeURIComponent(u.pathname));
      else if (u.host === 'cdn.jsdelivr.net' && (m = u.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)(?:@[^/]+)?\/(.*)$/))) f = path.join(NM, m[1], m[2]);
      else if (u.host === 'cdnjs.cloudflare.com') f = path.join(NM, 'pdfjs-dist', u.pathname.replace(/^.*3\.11\.174\//, '').replace(/^(pdf[^/]*\.js)$/, 'build/$1'));
      if (u.protocol === 'blob:' || u.protocol === 'data:') return r.continue();
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      // 3D 화면은 그리지 않고(느려요) 저장된 집만 봐요
      if (f.endsWith('viewer.html')) return r.fulfill({ body: '<script src="js/store.js"></script>', contentType: 'text/html' });
      r.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
    });
    await p.goto('http://mj.test/create.html'); return p;
  };
  const jobs = [];
  for (const c of (E.houses || []).filter(c => want(c.file))) jobs.push(async () => {
    const p = await open();
    try {
      await p.setInputFiles('#file', path.join(dir, c.file));
      if (c.pick) {   // 한 쪽에 두 집이 있는 PDF: 물어보면 골라요
        await p.waitForFunction(() => !document.getElementById('s2').hidden, null, { timeout: 90000 }); await p.waitForTimeout(500);
        const at = await p.evaluate(x => { const cv = [...document.querySelectorAll('canvas')].find(c => c.offsetParent); cv.scrollIntoView({ block: 'center' }); const r = cv.getBoundingClientRect(); return [r.left + r.width * x[0], r.top + r.height * x[1]]; }, c.pick);
        await p.mouse.click(...at);
      }
      await p.waitForURL(/viewer/, { timeout: 110000 }); await p.waitForFunction(() => typeof MirijipStore !== 'undefined');
      const h = await p.evaluate(() => MirijipStore.get(new URL(location.href).searchParams.get('local')).then(x => x.house));
      const xs = h.walls.flatMap(w => [w[0] / 1000, w[2] / 1000]), zs = h.walls.flatMap(w => [w[1] / 1000, w[3] / 1000]), W = Math.max(...xs) - Math.min(...xs), D = Math.max(...zs) - Math.min(...zs);
      const off = W * D / (c.size[0] * c.size[1]) - 1, names = h.rooms.map(r => r.name), left = names.slice(), miss = c.rooms.filter(n => { const i = left.indexOf(n); if (i < 0) return true; left.splice(i, 1); return false; });
      say(Math.abs(off) <= .1 && !miss.length, `${c.file} ${W.toFixed(2)}×${D.toFixed(2)}m 넓이 차이 ${(off * 100).toFixed(1)}%, 방 ${names.length}개` + (miss.length ? ` 못 찾음: ${miss} (있는 이름: ${names})` : ''));
    } catch (e) { say(false, `${c.file} 3D까지 못 감: ${e.message.split('\n')[0]}`); }
    await p.context().close();
  });
  for (const c of (E.pages || []).filter(c => want(c.file))) jobs.push(async () => {
    const p = await open(), front = () => p.evaluate(() => { const o = []; let on = false; for (const e of document.getElementById('thumbs').children) { if (e.className === 'thead') on = /평면도/.test(e.textContent); else if (on) o.push(parseInt(e.querySelector('.cap').textContent, 10)); } return o; });
    try {
      await p.setInputFiles('#file', path.join(dir, c.file));
      const t = Date.now(); let got = []; while (Date.now() - t < 100000) { await p.waitForTimeout(500); got = await front(); if (got.length >= c.plan.length) break; }
      say(got.join() === c.plan.join(), `${c.file} 앞에 모은 쪽 ${got} (정답 ${c.plan}) ${((Date.now() - t) / 1000).toFixed(0)}초`);
    } catch (e) { say(false, `${c.file} ${e.message.split('\n')[0]}`); }
    await p.context().close();
  });
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close(); console.log(`${good}개 통과, ${bad}개 실패`); process.exit(bad ? 1 : 0);
})();
