// 브라우저 시험: 이미지(JPG/PNG)를 올려 숫자 확인 화면까지 간 뒤, 치수 숫자를 한 번 눌러 숫자를 넣고 결과를 봐요.
// 2026-12-15 '페이지 전체 JPG 첫 클릭 구간' 고침을 확인할 때 썼어요. 네트워크 없이 돌도록 CDN 요청을 로컬 파일로 돌려요.
// 준비(한 번): mkdir -p /tmp/h && cd /tmp/h && npm init -y && npm i tesseract.js@5.1.1 tesseract.js-core@5.1.1 @tesseract.js-data/eng@1.0.0 @tesseract.js-data/kor@1.0.0 pdfjs-dist@3.11.174
// 실행: NM=/tmp/h/node_modules node tools/e2e-image-scale.js <그림> [원래 그림에서 누를 x,y] [숫자mm]
//   예: node tools/e2e-image-scale.js page72_1361x936.jpg 471,678 3720   → 집 약 6.9m × 9.4m
//       ... 471,678 372 → '구간을 잘못 골랐을 수 있어요'로 막혀야 해요(계속 만들기 꺼짐)
// 환경 변수: MOB=1(휴대폰 화면), FORCE=1(미리 막기를 건너뛰고 만들기 직전 막기를 시험), SHOT=이름(메시지 화면 캡처)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const REPO = process.env.REPO || require('path').join(__dirname, '..'), NM = process.env.NM || '/tmp/h/node_modules';
async function open (file, vp = { width: 1400, height: 900 }) {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: vp });
  pg.on('console', m => { if (process.env.LOG) console.log('[c]', m.text()); });
  pg.on('pageerror', e => console.log('[err]', e.message));
  await pg.route('**/*', async r => {
    const u = new URL(r.request().url());
    let f = null;
    if (u.host === 'mj.test') f = path.join(REPO, u.pathname);
    else if (u.host === 'cdn.jsdelivr.net') { const m = u.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.*)$/); if (m) f = path.join(NM, m[1], m[2]); }
    else if (u.host === 'cdnjs.cloudflare.com') f = path.join(NM, 'pdfjs-dist', u.pathname.replace(/^.*3\.11\.174\//, '').replace(/^(pdf[^/]*\.js)$/, 'build/$1'));
    if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
    let body = fs.readFileSync(f);
    if (f.endsWith('js/create.js')) body = Buffer.from(body.toString().replace(/\n\}\)\(\);\s*$/, '\nwindow.S=S;window.__show=show;\n})();\n'));
    const ct = f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.css') ? 'text/css' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
    r.fulfill({ body, contentType: ct, headers: { 'access-control-allow-origin': '*' } });
  });
  await pg.goto('http://mj.test/create.html');
  await pg.setInputFiles('#file', file);
  await pg.waitForFunction(() => !document.getElementById('s3').hidden || !document.getElementById('sum').hidden || !document.getElementById('s2').hidden, null, { timeout: 180000 });
  return { b, pg };
}
(async () => {
  const [file, click = '471,678', mm = '3720'] = process.argv.slice(2), sc = 1;
  const { b, pg } = await open(file, process.env.MOB ? { width: 390, height: 844 } : undefined);
  const vis = id => pg.$eval('#' + id, e => !e.hidden);
  if (process.env.WHOLE) {
    await pg.evaluate(() => __show(2)); await pg.click('#cropAll'); await pg.click('#s2next');
    await pg.waitForFunction(() => !S.busy && (!document.getElementById('s3').hidden || !document.getElementById('sum').hidden), null, { timeout: 240000 });
  }
  console.log('s3?', await vis('s3'), 'sum?', await vis('sum'), JSON.stringify(await pg.evaluate(() => ({ crop: S.crop, W: S.W, H: S.H, hi: S.hi.width }))));
  if (!(await vis('s3'))) { await b.close(); return; }
  await pg.$eval('#cv', e => e.scrollIntoView({ block: 'center' }));
  const [sx, sy] = click.split(',').map(v => v * sc);
  const pos = await pg.evaluate(([sx, sy]) => { const c = S.crop, img = S.plan, px = (sx - c.x) * S.W / c.w, py = (sy - c.y) * S.H / c.h, r = document.getElementById('cv').getBoundingClientRect(); return { x: r.left + px * r.width / S.W, y: r.top + py * r.height / S.H }; }, [sx, sy]);
  await pg.mouse.click(pos.x, pos.y);
  if (process.env.CLICK2) { const [x2,y2]=process.env.CLICK2.split(',').map(v=>v*sc); const p2 = await pg.evaluate(([sx, sy]) => { const c = S.crop, px = (sx - c.x) * S.W / c.w, py = (sy - c.y) * S.H / c.h, r = document.getElementById('cv').getBoundingClientRect(); return { x: r.left + px * r.width / S.W, y: r.top + py * r.height / S.H }; }, [x2, y2]); await pg.mouse.click(p2.x, p2.y); }
  const cal = await pg.evaluate(() => { const c = S.crop; return { cal: S.cal.map(q => [q[0] * c.w / S.W + c.x, q[1] * c.h / S.H + c.y].map(Math.round)), snapped: S.snapped, msg: document.getElementById('s3msg').textContent }; });
  console.log('cal(src px)', JSON.stringify(cal));
  console.log('pick btns:', await pg.$$eval('#s3pick button', bs => bs.map(b => b.textContent).join(' | ')), '| hb', JSON.stringify(await pg.evaluate(() => S.hb)));
  if (process.env.PICK) { await pg.click(`#s3pick button:nth-child(${process.env.PICK})`); console.log('after pick msg:', await pg.textContent('#s3msg')); }
  if (process.env.NOHB) await pg.evaluate(() => { S.hb = null; });
  await pg.screenshot({ path: '/tmp/h/e2e_s3.png' });
  if (process.env.STOP) { await b.close(); return; }
  await pg.fill('#calMm', mm);
  if (process.env.SHOT) { await pg.$eval('#s3msg', e => e.scrollIntoView({ block: 'center' })); await pg.screenshot({ path: '/tmp/h/' + process.env.SHOT + '.png' }); }
  console.log('msg:', await pg.textContent('#s3msg'), '| next disabled', await pg.$eval('#s3next', e => e.disabled));
  if (process.env.FORCE) await pg.evaluate((mm) => { const px = Math.hypot(S.cal[1][0] - S.cal[0][0], S.cal[1][1] - S.cal[0][1]); S.mmPerPx = +mm / px; document.getElementById('s3next').disabled = false; }, mm);
  if (!(await pg.$eval('#s3next', e => e.disabled))) {
    await pg.click('#s3next');
    await pg.waitForFunction(() => !S.busy, null, { timeout: 240000 }).catch(() => {});
    console.log('sum?', await vis('sum'), 's3?', await vis('s3'), '| s3msg:', await pg.textContent('#s3msg'));
    console.log('head:', await pg.textContent('#sumHead'));
    console.log('risk:', (await pg.textContent('#riskList')).slice(0, 400)); console.log('list:', (await pg.$$eval('#sumList li', ls => ls.map(l => l.textContent).join(' / '))).slice(0, 600));
    console.log('planPick', JSON.stringify(await pg.evaluate(() => { try { return [S.W, S.H]; } catch (e) { return null; } })));
  }
  await pg.screenshot({ path: '/tmp/h/e2e_end.png' });
  await b.close();
})();
