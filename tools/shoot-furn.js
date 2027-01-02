// 휴대폰 '가구 놓기' 그림 줄에 쓰는 가구 그림(images/furn/<종류>.webp)을 실제 3D 모델로 다시 찍어요.
// 가구를 새로 넣거나 모양을 바꾸면 한 번 돌려 주세요. 종류 이름을 적으면 그것만 찍어요.
//   THREE_DIR=<three@0.147.0 폴더> node tools/shoot-furn.js [종류 ...]
const fs = require('fs'), path = require('path'), http = require('http'), ROOT = path.join(__dirname, '..'), T3 = process.env.THREE_DIR, OUT = ROOT + '/images/furn', W = 224, H = 168;
(async () => {
  if (!T3) throw Error('THREE_DIR이 필요해요');
  const { chromium } = require('playwright'), srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html; charset=utf-8' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 400, height: 300 } }); p.on('pageerror', e => { console.log(e.message); process.exitCode = 1; });
  await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
  // 등갓은 아늑한 집의 노란 보정에 맞춰 푸른 기를 넣어 둔 색이라, 보정이 없는 이 그림에서는 크림색으로 찍어요
  await p.route(/js\/lamps\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/lamps.js', 'utf8').replace('0xaea2ae, 0xf6d8e0', '0xc8b9a4, 0xffe2b8').replace('0xb4a8b0, 0xf6d6d6', '0xc8b9a4, 0xffdfb4').replace('0xb0a4a8, 0xf8d4cc', '0xcdbfae, 0xffdcb4') }));
  await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/viewer.js', 'utf8').replace("house.mood || 'cozy'", "'plain'").replace('(function tick() {', () => 'window.__s = { ready: () => !kitWait && !!KIT && kit2On, FTYPES, buildFurn, renderer };\nreturn;\n(function tick() {') }));
  await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/goyang-55a`); await p.waitForFunction(() => window.__s && __s.ready(), null, { timeout: 120000 }); await p.evaluate(() => Promise.all(['linen', 'loop', 'knit', 'linen-n', 'loop-n', 'knit-n'].map(n => fetch('models/' + n + '.webp?v=2').then(r => r.blob())))); await p.waitForTimeout(3000);   // 천 질감까지 받은 뒤에
  const only = process.argv.slice(2), got = await p.evaluate(async ([only, W, H]) => {
    const { FTYPES, buildFurn, renderer } = __s, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), out = {}; r.setSize(W, H); r.outputEncoding = renderer.outputEncoding; r.toneMapping = renderer.toneMapping; r.toneMappingExposure = 1.05;
    for (const k in FTYPES) { if (only.length && !only.includes(k)) continue;
      const t = FTYPES[k], s = new THREE.Scene(), l = new THREE.DirectionalLight(0xfff1de, 1.1); s.add(new THREE.HemisphereLight(0xfffaf2, 0xd2c1ab, .82), l); l.position.set(2, 4, 3);
      const g = buildFurn({ type: k, w: t.w, d: t.d, h: t.h, ang: 0, x: 0, y: 0 }); s.add(g); s.updateMatrixWorld(true);
      const bb = new THREE.Box3(new THREE.Vector3(-t.w / 200, 0, -t.d / 200), new THREE.Vector3(t.w / 200, t.h / 100, t.d / 200));
      // 벽에 거는 액자는 바닥 그림자를 빼고, 걸린 높이 그대로 가운데에 맞춰요
      if (/^art/.test(k)) { bb.makeEmpty(); g.traverse(m => { if (!m.isMesh) return; const q = new THREE.Box3().setFromObject(m); if (q.max.y < .1) m.visible = false; else bb.union(q); }); }
      const c = bb.getCenter(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(22, W / H, .05, 80), dir = new THREE.Vector3(.75, t.h < 8 ? 1.1 : .62, 1).normalize();
      // 여덟 귀퉁이가 그림 안에 꽉 차는 거리
      let d = 1; for (let i = 0; i < 60; i++) { cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); let m = 0; for (let q = 0; q < 8; q++) { const v = new THREE.Vector3(q & 1 ? bb.max.x : bb.min.x, q & 2 ? bb.max.y : bb.min.y, q & 4 ? bb.max.z : bb.min.z).project(cam); m = Math.max(m, v.z > 1 || v.z < -1 ? 9 : Math.max(Math.abs(v.x), Math.abs(v.y))); } if (m < .93) break; d *= 1.06; }
      r.render(s, cam); out[k] = r.domElement.toDataURL('image/webp', .86);
    } return out;
  }, [only, W, H]);
  fs.mkdirSync(OUT, { recursive: true }); let n = 0; for (const k in got) { const d = Buffer.from(got[k].split(',')[1], 'base64'); n += d.length; fs.writeFileSync(`${OUT}/${k}.webp`, d); }
  console.log(Object.keys(got).length + '개', Math.round(n / 1024) + 'KB'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
