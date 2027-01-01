// 붙박이(세면대·변기·욕조·싱크대·붙박이장·설비 벽) 옮기기·돌리기·없애기·새로 놓기 시험
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-fixtures.js [샘플 이름 ...]      (SHOT=폴더 면 그림도 남겨요)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const list = process.argv.length > 2 ? process.argv.slice(2) : ['goyang-55a', 'seongnam-55b'], T3 = process.env.THREE_DIR, SHOT = process.env.SHOT;
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + (c ? '' : m)); if (!c) fail++; };
const HOOK = `window.__f = {
  ready: () => dollReady && !kitWait && stageReady && !!KIT, doll: v => setDoll(v), undo: undoF, redo: redoF, sel: i => selectF(i < 0 ? null : furn[i]), rot: () => rot90(selF), del: () => delF(selF),
  all: () => allFx.map(f => fxKind(f)[0]), off: () => fxOff.slice(), stage: () => dollG.visible && stageAll.items.length, saved: () => serF(), put: (i, off) => setFxOff(i, off), adopt: i => { const f = adoptFx(i); saveF(); return f && furn.indexOf(f); },
  furn: () => furn.map(f => ({ type: f.type, src: f.src, x: f.x, y: f.y, w: f.w, d: f.d, h: f.h, ang: f.ang, on: f.on, key: f.key, top: f.top, bad: f.bad, atWall: f.g.userData.atWall, r: rectOf(f) })), rect: i => allFx[i].rectMm, props: () => propG.children.reduce((n, g) => n + g.children.length, 0),
  // 집에 붙은 것과 옮길 수 있게 바꾼 것이 차지하는 3D 상자(m)
  box: (i, own) => { scene.updateMatrixWorld(true); const b = new THREE.Box3(), add = o => o.traverse(m => { if (m.isMesh && !m.userData.ring && m.geometry.type !== 'PlaneGeometry' && !m.userData.deco) b.expandByObject(m); }); if (own) furn.filter(f => f.src === i).forEach(f => f.g.children.forEach(add)); else fxMesh.get(allFx[i]).forEach(([, m]) => add(m)); return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]; },
  at: i => { camera.updateMatrixWorld(); scene.updateMatrixWorld(); const r = cv.getBoundingClientRect(), q = allFx[i].rectMm; for (const y of [.8, .5, .3, 1.2, 1.8]) for (const [a, b] of [[.5, .5], [.3, .5], [.7, .5], [.5, .3], [.5, .7], [.1, .5], [.9, .5], [.5, .1], [.5, .9], [.1, .1], [.9, .9], [.1, .9], [.9, .1]]) { const v = new THREE.Vector3(wx(q[0] + (q[2] - q[0]) * a), y, wz(q[1] + (q[3] - q[1]) * b)).project(camera), e = { clientX: r.left + (v.x + 1) / 2 * r.width, clientY: r.top + (1 - v.y) / 2 * r.height };
    if (document.elementFromPoint(e.clientX, e.clientY) !== cv) continue; const h = fxHit(e), x = exampleAt(e); if (h && h.i === i && !(x && exDist < h.d)) return [e.clientX, e.clientY]; } return null; },
  why: i => { const r = cv.getBoundingClientRect(), q = allFx[i].rectMm, v = new THREE.Vector3(wx((q[0] + q[2]) / 2), .5, wz((q[1] + q[3]) / 2)).project(camera), e = { clientX: r.left + (v.x + 1) / 2 * r.width, clientY: r.top + (1 - v.y) / 2 * r.height }, el = document.elementFromPoint(e.clientX, e.clientY); return [e, el && el.outerHTML.slice(0, 120), fxHit(e), exampleAt(e) && exDist]; },
  cam: () => [camera.position.x, camera.position.y, camera.position.z], share: () => { const c = JSON.parse(serF()).filter(o => !o.off); return MirissokLink.unpack ? MirissokLink.unpack(MirissokLink.pack({ f: c, fx: fxOff })) : null; } };`;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const one = async (h, phone) => {
    const tag = h + (phone ? ' 휴대폰 ' : ' PC '), ctx = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(60000);
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {').replace('declutterDims(); if (!still.frame()) renderer.render(scene, camera);', 'declutterDims(); if (window.__draw) renderer.render(scene, camera);') }));
    const E = (f, a) => p.evaluate(f, a), wait = t => p.waitForTimeout(t), cdp = phone && await ctx.newCDPSession(p), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const open = async () => { await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${h}`); await p.waitForFunction(() => window.__f && __f.ready()); await wait(1500); };
    const down = (x, y) => phone ? T('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down()), move = (x, y) => phone ? T('touchMove', x, y) : p.mouse.move(x, y), up = () => phone ? T('touchEnd') : p.mouse.up();
    const shot = async n => { if (!SHOT) return; await E(() => { window.__draw = 1; }); await wait(900); await p.screenshot({ path: path.join(SHOT, `${h}-${phone ? 'phone' : 'pc'}-${n}.png`) }); await E(() => { window.__draw = 0; }); };
    await open(); const kinds = await E(() => __f.all()), n = kinds.length, stage = await E(() => __f.stage());
    // 바꿔도 겉모습(자리·크기·방향)이 같아야 해요
    if (!phone) for (let i = 0; i < n; i++) {
      const a = await E(i => __f.box(i), i); await E(i => __f.adopt(i), i); const c = await E(i => __f.box(i, true), i), f = (await E(() => __f.furn())).filter(f => f.src === i);
      ok(`${tag}${i} ${kinds[i]} 바꿔도 같은 자리·크기`, a.every((v, k) => k === 1 || k === 4 || Math.abs(v - c[k]) < (kinds[i] === 'fxshaft' ? .3 : .075)), JSON.stringify([a.map(v => +v.toFixed(2)), c.map(v => +v.toFixed(2))]));
      ok(`${tag}${i} ${kinds[i]} 벽에 걸렸다고 나오지 않음`, !f.some(f => f.bad.some(t => /벽/.test(t))), JSON.stringify(f));
    }
    if (!phone) { ok(tag + '붙박이만 옮기면 예시 가구는 그대로', (await E(() => __f.stage())) === stage, ''); await shot('1-all');
      for (let i = 0; i < n; i++) await E(() => __f.undo()); ok(tag + '되돌리면 처음과 같음', !(await E(() => __f.off().length + __f.furn().length))); }
    // 톡 누르면 아무 일도 없고, 꾹 누르면 옮기기·없애기
    for (const doll of [true, false]) { await E(v => __f.doll(v), doll); await wait(900); const nm = tag + (doll ? '미니어처 ' : '전체보기 ');
      let done = 0; for (const k of ['fxbasin', 'fxtub', 'fxtoilet', 'fxcab', 'fxtall', 'fxcounter']) { const i = kinds.indexOf(k); if (i < 0) continue; const s = await E(i => __f.at(i), i); if (!s) { console.log('-    ' + nm + k + ' 가려져 못 누름'); continue; }
        { const d = down(...s); if (!phone) await d; await wait(60); await Promise.all([d, up()]); } await wait(250); ok(nm + k + ' 톡 눌러서는 안 열림', await E(() => document.getElementById('fxPop').hidden && document.getElementById('wallTap').hidden)); await down(...s); await wait(650); await up(); await wait(250);   // 휴대폰: 화면이 그려지기를 기다렸다 떼면 꾹 누른 것이 돼요
        const front = await E(() => document.getElementById('wallTap').hidden); await E(() => { const w = document.getElementById('wallTap'), b = w && !w.hidden && [...w.querySelectorAll('button')].find(q => !/^(고치기|더 고치기|방 치수|허물기|좌우 바꾸기|안팎 바꾸기|문 없애기|문 달기|✕)$/.test(q.textContent)); if (b) b.click(); });   // 벽에 가려진 붙박이는 벽 단추 줄의 그 이름을 눌러요
        const t = await E(() => document.getElementById('fxPop').hidden ? '' : document.getElementById('fxPopName').textContent); ok(nm + k + ' 꾹 누르면 이름과 단추', !!t, t); if (!t) continue; if (!done) await shot('2-pop-' + (doll ? 'mini' : 'all'));
        await E(() => document.getElementById('fxPopGo').click()); ok(nm + k + ' 없애기', (await E(() => __f.off())).join() === '' + i); await E(() => __f.undo()); ok(nm + k + ' 되돌리기', !(await E(() => __f.off().length)));
        // 꾹 눌러 끌기 (벽에 가려진 것은 벽이 먼저 눌려서 빼요)
        if (!front) { done++; continue; }
        const c0 = await E(() => __f.cam()); await down(...s); await wait(650); for (let q = 1; q <= 10; q++) { await move(s[0] + 4 * q, s[1] + 3 * q); await wait(16); } await up(); await wait(400);
        const f1 = (await E(() => __f.furn())).find(f => f.src === i && !f.on), c1 = await E(() => __f.cam()); ok(nm + k + ' 꾹 눌러 끌면 옮겨짐', !!f1); ok(nm + k + ' 끄는 동안 시점은 그대로', c0.every((v, q) => Math.abs(v - c1[q]) < .05), JSON.stringify([c0, c1]));
        if (!done) await shot('3-moved-' + (doll ? 'mini' : 'all')); await E(() => __f.undo()); ok(nm + k + ' 되돌리기 한 번이면 제자리', !(await E(() => __f.off().length + __f.furn().length))); await E(() => __f.redo()); ok(nm + k + ' 다시하기', (await E(() => __f.off())).join() === '' + i); await E(() => __f.undo()); done++; }
      ok(nm + '누를 수 있는 붙박이가 있음', done > 0, JSON.stringify(await E(() => __f.why(0)))); }
    // 돌리기, 지우기, 다시 열기, 원래대로
    const i = Math.max(0, kinds.indexOf('fxbasin')); await E(i => __f.adopt(i), i); const a0 = (await E(() => __f.furn()))[0].ang; await E(() => __f.rot()); let f = (await E(() => __f.furn()))[0]; ok(tag + '돌리기', (f.ang - a0 + 360) % 360 === 90); await shot('4-turned');
    await open(); let g = (await E(() => __f.furn()))[0]; ok(tag + '다시 열어도 그대로', g && g.ang === f.ang && g.x === f.x && (await E(() => __f.off())).join() === '' + i && (await E(() => __f.stage())) === stage, JSON.stringify([g, f]));
    const L = await E(() => __f.share()); if (L) ok(tag + '공유 링크에 담김', L.f[0].type === g.type && L.fx.join() === '' + i, JSON.stringify(L).slice(0, 200));
    await E(i => __f.put(i, false), i); ok(tag + '원래대로', !(await E(() => __f.off().length + __f.furn().length))); await E(() => __f.undo()); ok(tag + '원래대로를 되돌리기', (await E(() => __f.furn().length)) === 1);
    await E(() => __f.sel(0)); await E(() => __f.del()); ok(tag + '옮긴 것 지우기', !(await E(() => __f.furn().length)) && (await E(() => __f.off().length)) === 1); await E(() => { __f.undo(); document.getElementById('fClear').click(); });
    ok(tag + '가구 전체 없애기는 옮긴 붙박이를 두고 감', (await E(() => __f.furn().length)) === 1 && !(await E(() => __f.stage())));
    // 새로 놓기
    await E(() => localStorage.clear()); await open();
    for (const k of ['fxbasin', 'fxtoilet', 'fxtub', 'fxcounter', 'fxcab', 'fxtall', 'fxlow', 'fxshaft']) await E(k => { const c = document.getElementById('fCat'), t = document.getElementById('fType'); c.value = 8; c.onchange(); t.value = k; t.onchange(); document.getElementById('fForm').requestSubmit(); }, k);
    ok(tag + '새로 놓기', (await E(() => __f.furn().length)) === 8 && (await E(() => __f.stage())) === stage); await shot('5-added'); ok(tag + '화면 오류 없음', !errs.length, errs.join(' / ')); await ctx.close();
  };
  await Promise.all([].concat(...list.map(h => [one(h, false), one(h, true)])).map(q => q.catch(e => ok('시험이 끝까지 돌아감', false, e.message)))); await b.close(); srv.close(); console.log(fail ? fail + '개 실패' : '모두 통과'); process.exit(fail ? 1 : 0);
})();
