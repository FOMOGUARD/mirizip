// 시점 조작·가구 옮기기 시험: 실제 화면 코드에서 마우스와 손가락(CDP 터치)으로 확인해요.
//   THREE_DIR=<three@0.147.0 폴더> node tools/test-drag.js [샘플 이름 ...]      (SHOT=폴더 면 그림도 남겨요)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const list = process.argv.length > 2 ? process.argv.slice(2) : ['goyang-55a', 'seongnam-55b'], T3 = process.env.THREE_DIR, SHOT = process.env.SHOT, SRC = process.env.VIEWER || path.join(root, 'js/viewer.js');
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
let fail = 0; const ok = (n, c, m = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + (c ? '' : m)); if (!c) fail++; };
const HOOK = `window.__d = {
  ready: () => dollReady && !kitWait && stageReady && !!KIT, doll: v => setDoll(v), fp: m => setMode(m), undo: () => undoF(), unlock: i => { furn[i].lock = false; refreshF(); }, lock: i => { furn[i].lock = true; refreshF(); saveF(); }, sel: i => selectF(i < 0 ? null : furn[i]), selType: () => selF && selF.type,
  cam: () => { const o = camera.position.clone().sub(orbit.target); return { az: Math.atan2(o.x, o.z), po: Math.acos(o.y / o.length()), len: o.length(), tx: orbit.target.x, tz: orbit.target.z, yaw: P.yaw, pitch: P.pitch, en: orbit.enabled }; },
  furn: () => furn.map(f => ({ type: f.type, x: f.x, y: f.y, ang: f.ang, lock: !!f.lock, lift: f.lift, key: f.key, on: f.on, deco: f.deco && f.deco.length, bad: f.bad, gy: f.g.position.y })), stage: () => stageAll.items.length, dollOn: () => dollG.visible,
  // 화면에서 그 종류가 실제로 눌리는 점
  at: (type, own) => { camera.updateMatrixWorld(); const r = cv.getBoundingClientRect(), list = own ? furn : stageAll.items; for (const f of list) { if (f.type !== type) continue; for (const [a, b] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) { const [px, py] = toPlan(f, a * f.w * 10, b * f.d * 10), v = new THREE.Vector3(wx(px), f.h / 100 * .9, wz(py)).project(camera), e = { clientX: r.left + (v.x + 1) / 2 * r.width, clientY: r.top + (1 - v.y) / 2 * r.height };
      if (document.elementFromPoint(e.clientX, e.clientY) !== cv) continue; let hit = own ? (h => h && baseOf(h.object.userData.furn.userData.f))(rayAt(e).intersectObjects(furnG.children, true).find(h => h.object.isMesh)) : exampleAt(e); if (hit === f && (q => q && (own ? q.f : q.ex))(editAt(e))) return [e.clientX, e.clientY, list.indexOf(f)]; } } return null; },
  stack: () => { const k = furn.find(o => o.lift && o.on && furn.some(q => q.key === o.on && Math.abs(q.h / 100 - o.lift) < .05)); if (!k) return true; const q = furn.find(q => q.key === k.on), l = k.lift, h = q.h; q.h = h + 10; rebuildF(q); const good = Math.abs(k.lift - (h + 10) / 100) < .001; q.h = h; rebuildF(q); k.lift = l; placeF(k); return good; }, kind: (x, y) => { const q = editAt({ clientX: x, clientY: y }); return q && Object.keys(q).join() + (q.wh ? Math.round(q.wh.distance * 100) : ''); }, tip: () => fDragTip.hidden ? '' : fDragTip.textContent, saved: () => localStorage.getItem(FKEY), decor: () => stageAll.items.length, solids: () => solidFurn().length, add: () => addF({ type: 'desk', name: 't', w: 100, d: 60, h: 73, x: rooms[0].posMm[0], y: rooms[0].posMm[1], ang: 0 }), del: () => { furn.forEach(f => f.lock = false); furn.slice().forEach(delF); } };`;
const near = (a, b, t = .02) => Math.abs(a - b) < t;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const one = async (h, phone) => {
    const tag = h + (phone ? ' 휴대폰 ' : ' PC '), ctx = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => { const s = fs.readFileSync(SRC, 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {').replace('declutterDims(); renderer.render(scene, camera);', 'declutterDims(); if (window.__draw) { renderer.render(scene, camera); } else scene.updateMatrixWorld();');   // 그림은 찍을 때만 그려요(시험을 빠르게)
      r.fulfill({ contentType: 'text/javascript', body: s }); });
    const open = async () => { await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${h}`); await p.waitForFunction(() => window.__d && __d.ready(), null, { timeout: 60000 }); await p.waitForTimeout(1500); };
    const E = (f, a) => p.evaluate(f, a), cdp = phone && await ctx.newCDPSession(p), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const down = (x, y) => phone ? T('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down()), move = (x, y) => phone ? T('touchMove', x, y) : p.mouse.move(x, y), up = () => phone ? T('touchEnd') : p.mouse.up();
    const drag = async (x, y, dx, dy, hold = 0) => { await down(x, y); if (hold) await p.waitForTimeout(hold); for (let k = 1; k <= 8; k++) { await move(x + dx * k / 8, y + dy * k / 8); await p.waitForTimeout(16); } await up(); await settle(); };
    const settle = async () => { let a = '', n = 0; for (let k = 0; k < 40 && n < 2; k++) { await p.waitForTimeout(150); const b = await E(() => { const c = __d.cam(); return [c.az, c.po, c.tx, c.tz, c.len].map(v => v.toFixed(3)).join(); }); n = a === b ? n + 1 : 0; a = b; } };   // 미끄러지듯 멈추는 움직임이 끝날 때까지
    const shot = async n => { if (!SHOT) return; await E(() => { window.__draw = 1; }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(SHOT, `${h}-${phone ? 'phone' : 'pc'}-${n}.png`) }); await E(() => { window.__draw = 0; }); await p.waitForTimeout(100); };
    await open();
    if (!phone) {
      for (const doll of [true, false]) { await E(v => __d.doll(v), doll); await p.waitForTimeout(900); const nm = tag + (doll ? '미니어처 ' : '전체보기 ');
        let c0 = await E(() => __d.cam()); await drag(60, 700, 120, 0); let c = await E(() => __d.cam()); ok(nm + '왼쪽 드래그 좌우 = 돌아감', !near(c.az, c0.az, .1) && near(c.po, c0.po), JSON.stringify([c0, c]));
        c0 = c; await drag(60, 600, 0, -90); c = await E(() => __d.cam()); ok(nm + '왼쪽 드래그 위아래 = 높이 바뀜', !near(c.po, c0.po, .1) && near(c.az, c0.az, .06), JSON.stringify([c0, c]));
        c0 = c; await p.mouse.move(60, 600); await p.mouse.down({ button: 'right' }); await p.mouse.move(100, 560, { steps: 6 }); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(800); c = await E(() => __d.cam()); ok(nm + '오른쪽 드래그 = 이동', Math.hypot(c.tx - c0.tx, c.tz - c0.tz) > .1 && near(c.az, c0.az, .06), JSON.stringify([c0, c]));
        c0 = c; await p.mouse.wheel(0, 300); await p.waitForTimeout(700); c = await E(() => __d.cam()); ok(nm + '휠 = 확대·축소', !near(c.len, c0.len, .1)); }
      for (const m of ['fp', 'tp']) { await E(v => __d.fp(v), m); const c0 = await E(() => __d.cam()); await drag(640, 400, 100, 60); const c = await E(() => __d.cam()); ok(tag + m + ' 드래그 = 둘러보기', !near(c.yaw, c0.yaw, .1)); }
    }
    await E(() => localStorage.clear()); await open();
    // 예시 가구
    let s = await E(() => __d.at('coffee') || __d.at('lounge') || __d.at('sofa') || __d.at('bed')); ok(tag + '예시 가구가 눌림', !!s); if (!s) { await ctx.close(); return; }
    const c0 = await E(() => __d.cam()); await drag(s[0], s[1], 60, 30); let c = await E(() => __d.cam()); ok(tag + '예시 가구 위에서 바로 끌면 시점만 바뀜', !(await E(() => __d.furn().length)) && (!near(c.az, c0.az, .02) || Math.hypot(c.tx - c0.tx, c.tz - c0.tz) > .05), JSON.stringify([c0, c]));
    await open(); s = await E(() => __d.at('coffee') || __d.at('lounge') || __d.at('sofa') || __d.at('bed'));
    await down(s[0], s[1]); await p.waitForTimeout(60); await up(); await p.waitForTimeout(200); ok(tag + '예시 가구를 톡 누르면 안내만', /꾹/.test(await E(() => (document.getElementById('vToast') || {}).textContent || '')) && !(await E(() => __d.furn().length))); await shot('0-tip');
    await p.waitForTimeout(400); const n = await E(() => __d.stage()); await shot('1-before');
    const cb = await E(() => __d.cam()); await down(s[0], s[1]); await p.waitForTimeout(650); let f0 = await E(() => __d.furn()); await shot('2-held');
    ok(tag + '꾹 누르면 예시 가구가 모두 내 가구로 바뀜', f0.length === n && f0.every(f => !f.lock) && !(await E(() => __d.dollOn() && __d.stage())), f0.length + '/' + n);
    ok(tag + '받치는 가구 높이를 바꾸면 위에 올린 것도 따라감', await E(() => __d.stack()));
    ok(tag + '바뀐 가구에 걸림 표시가 없음', !f0.some(f => f.bad && f.bad.length), JSON.stringify(f0.filter(f => f.bad && f.bad.length)));
    ok(tag + 'TV·스탠드는 올려진 채', f0.filter(f => f.lift).length > 0 && f0.filter(f => f.lift).every(f => near(f.gy, f.lift)));
    for (let k = 1; k <= 10; k++) { await move(s[0] + 5 * k, s[1] + 3 * k); await p.waitForTimeout(16); } await up(); await p.waitForTimeout(500); await shot('3-moved');
    let f1 = await E(() => __d.furn()); const mv = f1.map((f, i) => Math.hypot(f.x - f0[i].x, f.y - f0[i].y)); c = await E(() => __d.cam());
    ok(tag + '잡은 가구만 옮겨지고 시점은 그대로', mv[s[2]] > 80 && mv.filter(v => v > 1).length === 1 && near(c.az, cb.az, .03) && near(c.tx, cb.tx, .05) && c.en, JSON.stringify([mv, cb, c]));
    // 고정된 내 가구
    await E(([i, j]) => { __d.lock(i); __d.lock(j); }, [s[2], 0]); s = await E(i => __d.at(__d.furn()[i].type, true), s[2]); f0 = f1; if (s) { await E(() => __d.sel(-1)); await drag(s[0], s[1], 50, 20); f1 = await E(() => __d.furn()); ok(tag + '고정 가구는 바로 끌면 안 움직임', f1.every((f, i) => f.x === f0[i].x && f.y === f0[i].y)); }
    await E(i => __d.sel(i), 0); ok(tag + '고정 가구에는 돌리기·지우기 버튼이 안 보임', await E(() => ['fSpin', 'fTrash'].every(i => getComputedStyle(document.getElementById(i)).display === 'none')));
    // 식탁·TV장은 짝과 같이
    for (const type of ['tv', 'table']) { await E(() => __d.doll(true)); await p.waitForTimeout(700); s = await E(t => __d.at(t, true), type); if (!s) { console.log('-    ' + tag + type + ' 화면에서 못 누름, 건너뜀'); continue; }
      f0 = await E(() => __d.furn()); const kids = f0.map((f, i) => f.on && f.on === f0[s[2]].key ? i : -1).filter(i => i >= 0); await drag(s[0], s[1], type === 'tv' ? 0 : -14, 14, 650); f1 = await E(() => __d.furn()); const dx = f1[s[2]].x - f0[s[2]].x, dy = f1[s[2]].y - f0[s[2]].y;
      ok(tag + type + ' 옮기면 짝 ' + kids.length + '개도 같이', kids.length > 0 && Math.hypot(dx, dy) > 20 && kids.every(i => near(f1[i].x - f0[i].x, dx, 2) && near(f1[i].y - f0[i].y, dy, 2)), JSON.stringify([kids, dx, dy, kids.map(i => [f1[i].x - f0[i].x, f1[i].y - f0[i].y])])); }
    // 다시 열어도 그대로, 고정을 풀면 바로 끌림, 전체보기에서도
    f0 = await E(() => __d.furn()); await open(); f1 = await E(() => __d.furn()); ok(tag + '다시 열어도 배치 그대로', f1.length === f0.length && f1.every((f, i) => near(f.x, f0[i].x, 1) && f.gy === f0[i].gy && f.deco === f0[i].deco), '');
    await E(() => __d.doll(false)); await p.waitForTimeout(900); s = await E(() => __d.at('coffee', true) || __d.at('lounge', true) || __d.at('sofa', true) || __d.at('sofa2', true));
    if (s) { if (process.env.V) console.log('kind', await E(([x, y]) => __d.kind(x, y), s)); f0 = await E(() => __d.furn()); await drag(s[0], s[1], -40, 30, 650); f1 = await E(() => __d.furn()); ok(tag + '전체보기에서도 고정 가구를 꾹 눌러 옮김', Math.hypot(f1[s[2]].x - f0[s[2]].x, f1[s[2]].y - f0[s[2]].y) > 40, JSON.stringify([s, f0[s[2]], f1[s[2]]]));  await shot('4-plain');
      await E(i => { __d.unlock(i); __d.sel(i); }, s[2]); const t = await E(t => __d.at(t, true), f1[s[2]].type); if (t) { f0 = f1; for (const [dx, dy] of [[-30, -10], [30, 10], [0, -30]]) { await drag(t[0], t[1], dx, dy, phone ? 350 : 0); f1 = await E(() => __d.furn()); if (Math.hypot(f1[t[2]].x - f0[t[2]].x, f1[t[2]].y - f0[t[2]].y) > 40) break; }   // 벽·가구에 맞닿은 쪽으로는 안 밀리니 다른 쪽으로도 끌어 봐요
        ok(tag + '고정을 풀면 ' + (phone ? '짧게 눌러도' : '바로 끌어') + ' 옮겨짐', Math.hypot(f1[t[2]].x - f0[t[2]].x, f1[t[2]].y - f0[t[2]].y) > 40); } }
    await E(() => localStorage.clear()); await open(); s = await E(() => __d.at('bed') || __d.at('sofa')); if (s) { await drag(s[0], s[1], 20, 10, 650); await E(() => __d.undo()); ok(tag + '되돌리기 한 번이면 예시 배치로', !(await E(() => __d.furn().length)) && (await E(() => __d.stage())) === n); }
    // 가구 전체 없애기
    const click = () => E(() => document.getElementById('fClear').click()).then(() => p.waitForTimeout(400)), empty = () => E(() => !__d.furn().length && !__d.decor() && !__d.solids()), label = () => E(() => document.getElementById('fClear').textContent);
    await E(() => localStorage.clear()); await open(); await click(); ok(tag + '예시 가구만 있을 때 전체 없애기', await empty() && /다시 놓기/.test(await label())); await shot('5-cleared');
    await E(() => __d.undo()); ok(tag + '되돌리면 예시가 돌아옴', (await E(() => __d.stage())) === n); await click();
    for (const v of [false, true]) { await E(v => __d.doll(v), v); ok(tag + (v ? '미니어처' : '전체보기') + '에서도 비어 있음', await empty()); }
    await E(() => __d.fp('tp')); ok(tag + '3인칭에서도 비어 있음', await empty() && !(await E(() => __d.dollOn()))); await open(); ok(tag + '다시 열어도 비어 있음', await empty());
    await E(() => { __d.add(); }); ok(tag + '없앤 뒤 놓은 가구만 있음', (await E(() => __d.furn().length)) === 1 && !(await E(() => __d.decor()))); await E(() => __d.del()); ok(tag + '그 가구를 지워도 예시가 안 나옴', await empty());
    await click(); ok(tag + '예시 가구 다시 놓기', (await E(() => __d.stage())) === n && !(await E(() => __d.furn().length)));
    s = await E(() => __d.at('bed') || __d.at('sofa')); if (s) { await drag(s[0], s[1], 20, 10, 650); await E(() => __d.add()); await click(); ok(tag + '고정·내 가구도 모두 없어짐', await empty()); await E(() => __d.undo()); ok(tag + '되돌리면 모두 돌아옴', (await E(() => __d.furn().length)) === n + 1); }
    ok(tag + '오류 없음', !errs.length, errs.join('|')); await ctx.close();
  };
  await Promise.all(list.flatMap(h => [false, true].map(ph => one(h, ph).catch(e => ok(h + (ph ? ' 휴대폰' : ' PC'), false, e.message.slice(0, 300))))));
  await b.close(); srv.close(); if (fail) { console.log(fail + '개 실패'); process.exit(1); } console.log('\n모두 통과');
})();
