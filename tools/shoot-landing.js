// 첫 화면 그림 찍기: 실제 3D 화면(viewer)을 그대로 열어 샘플 집 미니어처를 투명 배경으로 저장해요. 그림을 따로 그리지 않아요.
// 준비: 저장소 폴더에서 python3 -m http.server 8123, three@0.147.0을 받아 둔 폴더(THREE_DIR)
// 실행: THREE_DIR=/tmp/w/npm/package node tools/shoot-landing.js 저장할폴더 '[{"out":"hero","house":"goyang-55a","w":1400,"h":900}]'
//   장면 값: cam=[카메라 x,y,z, 보는 곳 x,y,z] fov=화각 mode=fp(1인칭) pos=[x,z,yaw,pitch] bg=배경색(없으면 투명) js=찍기 전에 실행할 코드
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [, , outDir, list] = process.argv, THREE_DIR = process.env.THREE_DIR, BASE = process.env.BASE || 'http://localhost:8123';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const s of JSON.parse(list)) {
    const c = await b.newContext({ viewport: { width: s.w || 1400, height: s.h || 900 }, deviceScaleFactor: s.dpr || 1 }), p = await c.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/(.*)$/); return m ? r.fulfill({ path: path.join(THREE_DIR, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, async r => {
      let t = await (await r.fetch()).text();
      t = t.replace('{ canvas: cv, antialias: true }', '{ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }')
        .replace('dollReady = true;\n', `dollReady = true; window.__v = { scene, camera, orbit, renderer, P, dollG, rooms, wx, wz, labels, THREE,
          shot(s) { if (s.fov) camera.fov = s.fov; if (s.cam) { camera.position.set(...s.cam.slice(0, 3)); orbit.target.set(...s.cam.slice(3)); camera.clearViewOffset(); camera.lookAt(orbit.target); } camera.updateProjectionMatrix();
            if (!s.mode) { scene.background = s.bg ? new THREE.Color(s.bg) : null; renderer.setClearColor(0, 0); }
            if (s.mode) renderer.render(scene, camera); else still.force(s.n || 48); return cv.toDataURL('image/png'); } };\n`);
      r.fulfill({ contentType: 'text/javascript', body: t });
    });
    await p.goto(`${BASE}/viewer.html?house=samples/${s.house}`); await p.waitForFunction(() => window.__v, null, { timeout: 60000 }); await p.waitForTimeout(3500);
    // 화면 버튼·방 이름은 빼고 3D 그림만
    await p.addStyleTag({ content: '.app>*:not(.view),.view>*:not(canvas){visibility:hidden!important}.app{display:block!important}.view{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
    await p.evaluate(() => document.getElementById('t-lbl').click());
    if (s.mode) await p.evaluate(m => document.getElementById('m-' + m).click(), s.mode);
    if (s.pos) await p.evaluate(a => { const P = __v.P; [P.x, P.z, P.yaw, P.pitch] = a; }, s.pos);
    if (s.js) console.log(JSON.stringify(await p.evaluate(s.js)));
    await p.waitForFunction(() => ['linen', 'loop', 'knit', 'loop-n', 'oak'].every(n => performance.getEntriesByType('resource').some(e => e.name.includes('models/' + n + '.') && e.responseEnd)), null, { timeout: 20000 }).catch(() => console.log('질감이 늦어요'));
    await p.evaluate(() => __v.scene.traverse(o => { if (o.userData.swing) o.visible = false; }));   // 문 열림 표시는 그림에서 빼요
    await p.waitForTimeout(2500);
    const u = await p.evaluate(s => __v.shot(s), s);
    fs.writeFileSync(path.join(outDir, s.out + '.png'), Buffer.from(u.split(',')[1], 'base64'));
    console.log(s.out, errs.join('|') || '오류 없음'); await c.close();
  }
  await b.close();
})();
