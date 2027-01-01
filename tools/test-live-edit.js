// 고친 집을 다시 열지 않고 바로 바꾸기 + 안 열리는 바닥 그림 시험
//   THREE_DIR=... [ONLY=phone|pc] [SAMPLE=이름] [HOUSE=집.json] [SLOW=4] node tools/test-live-edit.js
const fs = require('fs'), path = require('path'), http = require('http'), ROOT = path.join(__dirname, '..'); let bad = 0, n = 0;
const ok = (t, c, m = '') => { n++; if (!c) { bad++; console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t, m); };
(async () => {
  const { chromium } = require('playwright'), T3 = process.env.THREE_DIR, srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html; charset=utf-8' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const HOOK = `window.__g = { ready: () => dollReady && !kitWait && stageReady && !!KIT, house: () => house0, off: () => fxOff.slice(), furn: () => furn.map(f => [f.type, f.x, f.y]), id: () => localId, img: () => img.naturalWidth, lost: () => planLost,
    commit: o => { const t = performance.now(); commitEdit(o); return performance.now() - t; }, put: (L, a, b, k) => commitEdit({ note: [k], mut: h => { MirijipWalls.put(h, L, a, b, k); } }), line: (x, y, hz) => MirijipWalls.lineAt(house0, x, y, hz), add: () => { addF({ type: 'desk', name: '책상', w: 100, d: 50, h: 72, x: Math.round(house0.rooms[0].posMm[0]), y: Math.round(house0.rooms[0].posMm[1]), color: null }); }, idle: () => saving,
    sig: () => { const o = {}; ['wallG', 'upper', 'doorG', 'struct', 'tallG', 'hung'].forEach((k, i) => { o[k] = [wallG, upper, doorG, struct, tallG, hung][i].children.map(m => [m.position.x, m.position.y, m.position.z].map(v => v.toFixed(2)).join()).sort().join('|'); }); o.tab = $('rooms').textContent; o.lab = labels.children.map(s => s.userData.name).join(); o.col = JSON.stringify(COL); o.facts = JSON.stringify(FACTS.rooms.map(f => f.areaM2)); return o; },
    dims: () => { const s = FACTS.lines[0]; return s && showWallPop(s.ax, s.sp.at, [{ ...s.sp }]); } };`;
  for (const phone of [false, true]) {
    if (process.env.ONLY && (process.env.ONLY === 'phone') !== phone) continue; const tag = phone ? '휴대폰 ' : 'PC ';
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(30000);
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {') }));
    if (process.env.HOUSE) await p.route(/house\.json/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify((h => h.house || h)(JSON.parse(fs.readFileSync(process.env.HOUSE)))) }));
    const E = (f, a) => p.evaluate(f, a), wait = t => p.waitForTimeout(t), press = s => phone ? p.locator(s).tap() : p.locator(s).click(), ready = async () => { await p.waitForFunction(() => window.__g && __g.ready()); await wait(900); };
    let loads = 0; p.on('load', () => loads++); const same = async (t, a, c) => { for (const k in a) ok(`${tag}${t}: ${k}`, a[k] === c[k], `${a[k].length} ${c[k].length}`); };
    await p.goto(U + `viewer.html?house=samples/${process.env.SAMPLE || 'goyang-55a'}`); await ready(); if (process.env.SLOW) { const c = await ctx.newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW }); }
    // 1) 벽을 문·통창으로 바꾸거나 막아도 다시 열지 않고 바로 바뀌고, 새로 연 것과 똑같아요
    const s0 = await E(() => __g.sig()), h0 = await E(() => JSON.parse(JSON.stringify(__g.house()))), W = h0.walls.filter(r => Math.max(r[2] - r[0], r[3] - r[1]) > 1500).slice(0, 3), L0 = loads;
    const ms = await E(w => { const L = __g.line((w[0] + w[2]) / 2, (w[1] + w[3]) / 2), m = (L.sel[0] + L.sel[1]) / 2, t = performance.now(); __g.put(L, m - 400, m + 400, 'window'); return performance.now() - t; }, W[0]); console.log(tag + '바로 바꾸는 데', Math.round(ms) + 'ms');
    ok(tag + '창이 하나 늘었음', (await E(() => __g.house().windows.length)) === h0.windows.length + 1); await E(() => __g.idle()); await wait(600); const s1 = await E(() => __g.sig()); ok(tag + '3D도 바뀜', s1.upper !== s0.upper && s1.wallG !== s0.wallG); ok(tag + '다시 열지 않음', loads === L0);
    ok(tag + '주소가 내 집으로', /local=h/.test(p.url())); await p.reload(); await ready(); await same('새로 연 것과 같음', s1, await E(() => __g.sig()));
    // 2) 가구와 섞어 되돌리기: 나중에 한 것부터
    const w2 = W[1]; await E(() => __g.add()); await E(w => { const L = __g.line((w[0] + w[2]) / 2, (w[1] + w[3]) / 2); return __g.put(L, L.sel[0], L.sel[0] + 700, 'open'); }, w2); await E(() => __g.idle()); const L1 = loads, wn = await E(() => __g.house().walls.length); await E(() => __g.add());
    const st = () => E(() => [__g.furn().filter(f => f[0] === 'desk').length, __g.house().walls.length]); const all = await st(); ok(tag + '책상 두 개', all[0] === 2, all.join());
    const go = async (s, t, c) => { await press(s); await E(() => __g.idle()); await wait(250); const v = await st(); ok(tag + t, c(v), v.join()); };
    await go('#vUndo', '되돌리기 1: 책상', v => v[0] === 1 && v[1] === wn); await go('#vUndo', '되돌리기 2: 벽', v => v[0] === 1 && v[1] !== wn); await go('#vUndo', '되돌리기 3: 처음 책상', v => v[0] === 0); await go('#vUndo', '되돌리기 4: 새로 열기 전 창', v => v[0] === 0); await same('처음과 같음', s0, await E(() => __g.sig()));
    await go('#vRedo', '다시 1', v => v[0] === 0); await go('#vRedo', '다시 2', v => v[0] === 1); await go('#vRedo', '다시 3', v => v[0] === 1 && v[1] === wn); await go('#vRedo', '다시 4', v => v[0] === 2); ok(tag + '내내 다시 열지 않음', loads === L1);
    // 3) 저장된 바닥 그림이 안 열려도 치수를 고칠 수 있어요
    const id = await E(() => __g.id()), dims = async t => { await E(() => __g.dims()); const i = p.locator('#wpRows input').first(), v = +(await i.inputValue()); await i.fill(String(v + 100)); await Promise.all([p.waitForNavigation({ timeout: 30000 }).catch(() => { }), press('#wpGo')]); const m = await p.locator('#wpMsg').textContent().catch(() => ''); await ready(); await E(() => __g.dims()); const v2 = +(await p.locator('#wpRows input').first().inputValue()); ok(tag + t, v2 === v + 100, `${v} → ${v2} ${m}`); await press('#wpX'); };
    await dims('치수 고치기'); ok(tag + '평면도 그림 그대로', !(await E(() => __g.lost())));
    const spoil = raw => E(([id, raw]) => new Promise(res => { const r = indexedDB.open('mirijip', 1); r.onsuccess = () => { const s = r.result.transaction('houses', 'readwrite').objectStore('houses'), g = s.get(id); g.onsuccess = () => { const o = g.result; if (raw) delete o.raw; const z = o.image.size; o.image = new Blob([new Uint8Array(z)], { type: 'image/png' }); s.put(o).onsuccess = () => res(!!o.raw); }; }; }), [id, raw]);
    ok(tag + '바이트가 함께 저장됨', await spoil(false)); await p.reload(); await ready(); ok(tag + '바이트로 되살림', !(await E(() => __g.lost())) && (await E(() => __g.img())) > 0);
    await spoil(true); await p.reload(); await ready(); ok(tag + '바이트도 없으면 바닥을 새로 그림', (await E(() => __g.lost())) && (await E(() => __g.img())) > 0); await dims('그림이 없어도 치수 고치기'); ok(tag + '다음에도 이어짐', (await E(() => __g.img())) > 0);
    if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `live-${phone ? 'phone' : 'pc'}.png`) });
    ok(tag + '화면 오류 없음', !errs.length, errs.join(' / ')); await ctx.close();
  }
  await b.close(); srv.close(); console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0);
})();
