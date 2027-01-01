// 소품 시험: node tools/test-props.js [집] (THREE_DIR=three@0.147.0 폴더)
// 가구를 옮기고 지우고 되돌려도 소품이 맞는지, 저장·공유에 섞이지 않는지, 끄기와 전체 없애기가 되는지 봐요.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), T3 = process.env.THREE_DIR, houses = process.argv[2] ? [process.argv[2]] : ['goyang-55a', 'goyang-55b', 'goyang-55c', 'seongnam-55a', 'seongnam-55b', 'seongnam-55c', 'seongnam-55d', 'seongnam-55e', 'seongnam-55f'];
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '  ok ' : 'FAIL ', n, v ? '' : x); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const h of houses) { const c = await b.newContext({ viewport: { width: 900, height: 700 } }), p = await c.newPage(); p.setDefaultTimeout(200000); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() === 404) errs.push('404 ' + r.url()); });
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/(.*)$/); return m && T3 ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, async r => { const s = await (await r.fetch()).text(); r.fulfill({ contentType: 'text/javascript', body: s.replace('dollReady = true;\n', 'dollReady = true; window.__ev = x => eval(x);\n') }); });
    const E = x => p.evaluate(x => __ev(x), x), go = async () => { await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${h}`); await p.waitForFunction(() => window.__ev && __ev('!!KIT && kit2On && dollStageBuilt !== null')); await p.waitForTimeout(500); };
    await go(); console.log(h);
    // 예시 배치
    const fx = await E(`fixtureProps().map(q => q.map(e => e[0]))`); ok('주방에 싱크볼·인덕션 하나씩', fx[0].filter(n => n === 'kSink').length === 1 && fx[0].filter(n => n === 'kHob').length === 1, fx[0].join());
    const st = await E(`dollG.children.filter(g => g.userData.prop).map(g => g.userData.ex.type)`); ok('예시 가구 위 소품: ' + st.length + '곳', ['coffee', 'desk', 'drawer'].some(t => st.includes(t)) && st.length >= 4, st.join());
    // 소품이 상판을 넘지 않는지 (늘어지는 덩굴·퍼진 꽃은 빼고 바닥 자리로 봐요)
    ok('상판 밖으로 나간 소품 없음', await E(`stageAll.items.every((f, i, a) => propsFor(f, a, 0).every(([n, x, , z, ry]) => { const [hx, hz] = propHalf(n), c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); return /^(bBunny|bBear|sThrow|sBig|bRabbit|bMobile)$/.test(n) || (Math.abs(x) + hx * c + hz * s <= f.w / 200 + .001 && Math.abs(z) + hx * s + hz * c <= f.d / 200 + .001); }))`));
    // 예시를 내 가구로 바꾸고 옮기기
    await E(`(adoptStage(stageAll.items[0]), saveF(), 0)`); const mine = await E(`furn.filter(f => f.g.userData.prop).map(f => f.type)`); ok('내 가구로 바꿔도 소품 그대로', mine.join() === st.join(), mine.join() + ' / ' + st.join());
    ok('저장 값에 소품이 섞이지 않음', !(await E('serF()')).match(/deco|prop/));
    const mv = await E(`(() => { const f = furn.find(f => f.g.userData.prop && f.type !== 'night' && f.type !== 'tv'), q = f.g.userData.prop, v = () => q.getWorldPosition(new THREE.Vector3()).toArray(), a = v(); f.x += 100; f.y += 50; placeF(f); refreshF(); f.g.updateMatrixWorld(true); const b = v(); return [q === f.g.userData.prop, b[0] - a[0], b[2] - a[2], f.x]; })()`);
    ok('가구를 옮기면 소품도 같이', mv[0] && Math.abs(mv[1] - .1) < 1e-3 && Math.abs(mv[2] - .05) < 1e-3, mv.join());
    const big = await E(`(() => { const f = furn.find(f => f.g.userData.prop && ['coffee', 'drawer', 'desk', 'cabinet'].includes(f.type)), n = f.g.userData.propKey; f.w = 50; rebuildF(f); refreshF(); const m = f.g.userData.propKey || '[]'; return [n !== m, JSON.parse(m).length, f.g.children.filter(c => c === f.g.userData.prop).length]; })()`); ok('크기를 바꾸면 소품도 다시 맞춤', big[0] && big[2] <= 1, big.join());
    const cnt = await E(`(() => { const f = furn.find(f => f.g.userData.prop), g = f.g; f.lock = false; delF(f); refreshF(); return !furnG.children.includes(g); })()`); ok('지우면 소품도 사라짐', cnt);
    await E(`(undoF(), 0)`); ok('되돌리면 다시 나옴', (await E(`furn.filter(f => f.g.userData.prop).length`)) >= mine.length - 1);
    // 끄기·켜기, 전체 없애기
    await E(`(document.getElementById('t-prop').click(), 0)`); ok('소품 숨기기', await E(`!decorG.visible && propG.visible && furn.every(f => !f.g.userData.prop)`)); await go(); ok('다시 열어도 숨김', await E(`!propsOn && document.getElementById('t-prop').getAttribute('aria-pressed') === 'true' && furn.every(f => !f.g.userData.prop)`)); await E(`(document.getElementById('t-prop').click(), 0)`); ok('다시 보이기', await E(`decorG.visible && furn.some(f => f.g.userData.prop)`));
    await E(`(document.getElementById('fClear').click(), 0)`); ok('가구 전체 없애기: 살림도 치움', await E(`!furn.length && !decorG.visible && !dollG.children.some(g => g.userData.prop)`));
    ok('오류 없음', !errs.length, errs.join(' | ')); await c.close(); }
  await b.close(); srv.close(); console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
})();
