// 벽 허물기 시험 (js/wall-edit.js의 piece·carve와 허물기 화면)
//   node tools/test-dig.js [집.json ...]    계산만     THREE_DIR=... ONLY=phone|pc node tools/test-dig.js    화면 (SHOT=폴더, SAMPLE=이름)
const fs = require('fs'), path = require('path'), http = require('http'), W = require('../js/wall-edit.js'), ROOT = path.join(__dirname, '..'), cp = o => JSON.parse(JSON.stringify(o)); let bad = 0, n = 0;
const ok = (t, c, m = '') => { n++; if (!c) { bad++; if (bad < 25) console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t); };
const all = h => (h.walls || []).concat(...['windows', 'doors', 'entryDoors'].map(k => (h[k] || []).map(o => o.rectMm))), at = (h, x, y) => all(h).some(r => x > r[0] + 1 && x < r[2] - 1 && y > r[1] + 1 && y < r[3] - 1), area = r => (r[2] - r[0]) * (r[3] - r[1]);
if (!process.env.THREE_DIR) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(ROOT + '/samples').map(d => `${ROOT}/samples/${d}/house.json`).filter(f => fs.existsSync(f)); let taps = 0, none = 0;
  for (const f of files) {
    let h = JSON.parse(fs.readFileSync(f)); h = h.house || h; const nm = path.basename(path.dirname(f));
    // 벽의 어디를 눌러도 누른 곳이 지워지고, 지우는 넓이는 손바닥만 해요
    h.walls.forEach((r, i) => [[.5, .5], [.02, .5], [.98, .5], [.5, .02], [.3, .9]].forEach(([a, b]) => {
      const X = r[0] + (r[2] - r[0]) * a, Y = r[1] + (r[3] - r[1]) * b; if (Math.min(r[2] - r[0], r[3] - r[1]) < 20) return; taps++;
      const q = W.piece(h, X, Y, null, false); if (!q) { none++; return ok(`${nm} 벽${i} 누른 곳을 찾음`, false, JSON.stringify([r, X, Y])); }
      const w = q.r[2] - q.r[0], d = q.r[3] - q.r[1], c = W.carve(cp(h), [q.r]); ok(`${nm} 벽${i} 한 칸 크기`, q.on !== 'wall' || Math.min(w, d) <= 710 && Math.max(w, d) <= 1000, JSON.stringify([q.r, q.on])); ok(`${nm} 벽${i} 누른 곳이 지워짐`, !at(c, X, Y), JSON.stringify([r, Math.round(X), Math.round(Y), q.r]));
      ok(`${nm} 벽${i} 다른 창·문은 그대로`, q.on !== 'wall' || ['windows', 'doors', 'entryDoors'].every(k => (c[k] || []).length === (h[k] || []).length), JSON.stringify([r, X, Y, q.r]));
    }));
    // 계속 누르면 그 벽이 모두 없어져요 (부스러기가 남지 않아요)
    const g = cp(h); let k = 0; while (g.walls.length && k++ < 600) { const r = g.walls[0], q = W.piece(g, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, null, true); if (!q) { ok(nm + ' 남은 부스러기도 지울 수 있음', false, JSON.stringify(r)); break; } const m = all(g).reduce((s, r) => s + area(r), 0); W.carve(g, [q.r]); if (all(g).reduce((s, r) => s + area(r), 0) >= m) { ok(nm + ' 누를 때마다 줄어듦', false, JSON.stringify([r, q])); break; } } ok(nm + ' 모두 허물 수 있음', !g.walls.length, g.walls.length + ' ' + k);
    (h.windows || []).slice(0, 6).forEach(o => { const r = o.rectMm, q = W.piece(h, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, null, false), c = q && W.carve(cp(h), [q.r]); ok(nm + ' 창을 누르면 창이 빠짐', c && c.windows.length === h.windows.length - 1, JSON.stringify([r, q && q.r])); });
  }
  console.log(`집 ${files.length}곳, ${taps}번 누름, 못 찾음 ${none}`); console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0);
}
(async () => {
  const { chromium } = require('playwright'), T3 = process.env.THREE_DIR, srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const HOOK = `window.__g = { ready: () => dollReady && !kitWait && stageReady && !!KIT, house: () => house0, off: () => fxOff.slice(), hit: (x, y) => { const e = { clientX: x, clientY: y }; if (document.elementFromPoint(x, y) !== cv) return null; const w = wallHit(e), f = fxHit(e); if (f && f.d < (w ? w.distance : 1e9)) return { fx: f.i }; return w && { x: w.point.x * 1000 + CX, y: w.point.z * 1000 + CY, hz: w.hz }; } };`;
  for (const phone of [false, true]) {
    if (process.env.ONLY && (process.env.ONLY === 'phone') !== phone) continue; const tag = phone ? '휴대폰 ' : 'PC ';
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(60000);
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {') }));
    const E = (f, a) => p.evaluate(f, a), wait = t => p.waitForTimeout(t), tap = async (x, y) => { phone ? await p.touchscreen.tap(x, y) : await p.mouse.click(x, y); await wait(450); }, press = s => phone ? p.locator(s).tap() : p.locator(s).click(), shot = async k => { if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `dig-${phone ? 'phone' : 'pc'}-${k}.png`) }); }, ready = async () => { await p.waitForFunction(() => window.__g && __g.ready()); await wait(900); }, nav = async f => { await f(); await wait(2500); };
    const cdp = phone && await ctx.newCDPSession(p), hold = async s => { if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s[0], y: s[1] }] }); await p.waitForTimeout(650); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.mouse.move(...s); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); } await p.waitForTimeout(300); };
    const label = () => p.locator('.digbar:not(.build) .digtxt').textContent(), scan = kind => E(([kind, vw, vh]) => { const o = []; for (let y = 130; y < vh - 170; y += 14) for (let x = 20; x < vw - 20; x += 14) { const h = __g.hit(x, y); if (h && (kind === 'fx') === (h.fx != null)) o.push({ s: [x, y], ...h }); } return o; }, [kind, phone ? 390 : 900, phone ? 610 : 800]);
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${process.env.SAMPLE || 'goyang-55a'}`); await ready();
    const h0 = await E(() => __g.house()), walls = (await scan('wall')).filter(o => { const q = W.piece(h0, o.x, o.y, o.hz, false); return q && q.on === 'wall' && q.L; }), A = walls[0]; ok(tag + '누를 벽이 보임', !!A); if (!A) continue;
    await hold(A.s); ok(tag + '작은 단추에 허물기가 있음', await p.locator('#wallTap .dig').isVisible()); await press('#wallTap .dig'); await wait(500); ok(tag + '누른 곳이 먼저 표시됨', /벽·창 1칸/.test(await label()), await label());
    // 화면이 조금 옮겨질 수 있어 다시 훑어요
    const a0 = W.piece(h0, A.x, A.y, A.hz, false).r, far = (r, o) => o.x < r[0] - 300 || o.x > r[2] + 300 || o.y < r[1] - 300 || o.y > r[3] + 300, B = (await scan('wall')).filter(o => { const q = W.piece(h0, o.x, o.y, o.hz, false); return far(a0, o) && q && q.on === 'wall'; }); const B1 = B[Math.floor(B.length / 2)];
    await tap(...B1.s); ok(tag + '두 번째 벽', /벽·창 2칸/.test(await label()), await label()); await tap(...B1.s); ok(tag + '다시 누르면 빠짐', /벽·창 1칸/.test(await label()), await label()); await wait(450); await tap(...B1.s);
    const F = (await scan('fx')), F1 = F[Math.floor(F.length / 2)]; if (F1) { await tap(...F1.s); ok(tag + '붙박이도 표시', /붙박이 1개/.test(await label()), await label()); } await shot(1); ok(tag + '아직 아무것도 안 바뀜', JSON.stringify(await E(() => __g.house())) === JSON.stringify(h0) && !(await E(() => __g.off().length)));
    await nav(() => press('.digbar:not(.build) .go')); await shot(2); const h1 = await E(() => __g.house()), b1 = W.piece(W.carve(cp(h0), [a0]), B1.x, B1.y, B1.hz, false).r, want = W.carve(cp(h0), [a0, b1]);
    ok(tag + '고른 두 곳이 허물어짐', JSON.stringify(h1.walls) === JSON.stringify(want.walls), h0.walls.length + ' ' + h1.walls.length + ' ' + want.walls.length); if (F1) ok(tag + '붙박이도 없어짐', (await E(() => __g.off())).join() === '' + F1.fx);
    await nav(() => press('#vUndo')); ok(tag + '되돌리기 한 번이면 벽과 붙박이가 모두 돌아옴', JSON.stringify((await E(() => __g.house())).walls) === JSON.stringify(h0.walls) && !(await E(() => __g.off().length))); await nav(() => press('#vRedo')); ok(tag + '다시하기', (await E(() => __g.house())).walls.length === h1.walls.length && (!F1 || (await E(() => __g.off())).join() === '' + F1.fx)); await nav(() => press('#vUndo'));
    // 붙박이만 고르면 다시 열지 않고 바로
    await E(() => document.getElementById('digBtn').click()); await wait(500); const F2 = await scan('fx'), f2 = F2[Math.floor(F2.length / 2)]; if (f2) { await tap(...f2.s); await press('.digbar:not(.build) .go'); await wait(400); ok(tag + '붙박이만 바로 없앰', (await E(() => __g.off())).join() === '' + f2.fx); await press('#vUndo'); await wait(400); ok(tag + '그것도 되돌리기', !(await E(() => __g.off().length))); }
    await E(() => document.getElementById('digBtn').click()); await wait(400); await press('.digbar:not(.build) .digacts button >> nth=0'); ok(tag + '그만두면 닫힘', !(await p.locator('.digbar:not(.build)').isVisible())); ok(tag + '화면 오류 없음', !errs.length, errs.join(' / ')); await ctx.close();
  }
  await b.close(); srv.close(); console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0);
})();
