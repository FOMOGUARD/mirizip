// 꾹 눌러야 열리기(전체 보기·3인칭·1인칭)와 벽 세우기 시험
//   node tools/test-hold.js    계산만     THREE_DIR=... ONLY=phone|pc [VIEW=ov|tp|fp|build] [SHOT=폴더] node tools/test-hold.js    화면
const fs = require('fs'), path = require('path'), http = require('http'), W = require('../js/wall-edit.js'), ROOT = path.join(__dirname, '..'); let bad = 0, n = 0;
const ok = (t, c, m = '') => { n++; if (!c) { bad++; if (bad < 40) console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t, m); }, over = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;
const finish = () => { console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0); };
if (!process.env.THREE_DIR) {
  for (const d of fs.readdirSync(ROOT + '/samples')) {
    const f = `${ROOT}/samples/${d}/house.json`; if (!fs.existsSync(f)) continue; const h = JSON.parse(fs.readFileSync(f)), t = W.usual(h), fr = h.floor.rectMm; ok(`${d} 흔한 벽 두께`, t >= 60 && t <= 260, t);
    // 집 안 여기저기에 세워도: 이미 있는 벽·창·문과 안 겹치고, 원래 것은 그대로예요
    for (let i = 0; i < 60; i++) {
      const hz = i % 2 === 0, x = fr[0] + (fr[2] - fr[0]) * ((i * 7) % 60) / 60, y = fr[1] + (fr[3] - fr[1]) * ((i * 23) % 60) / 60, B = W.settle(h, { hz, c: hz ? y : x, from: (hz ? x : y) - 600, to: (hz ? x : y) + 600, t, t0: t }), g = JSON.parse(JSON.stringify(h));
      ok(`${d} ${i} 길이가 크게 안 바뀜`, Math.abs(B.to - B.from - 1200) <= 181, B.to - B.from); const r = (B.hz ? [B.from, B.c - B.t / 2, B.to, B.c + B.t / 2] : [B.c - B.t / 2, B.from, B.c + B.t / 2, B.to]).map(Math.round), out = W.raise(g, r), all = (h.walls || []).filter(q => Math.min(q[2] - q[0], q[3] - q[1]) >= 20).concat(...['windows', 'doors', 'entryDoors'].map(k => (h[k] || []).map(o => o.rectMm)));
      ok(`${d} ${i} 안 겹침`, !out.some(p => all.some(q => over(p, q))), JSON.stringify(out)); ok(`${d} ${i} 원래 벽 그대로`, JSON.stringify(g.walls.slice(0, h.walls.length)) === JSON.stringify(h.walls) && JSON.stringify(g.windows) === JSON.stringify(h.windows));
    }
  }
  finish();
}
(async () => {
  const { chromium } = require('playwright'), T3 = process.env.THREE_DIR, srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html; charset=utf-8' : /js$/.test(f) ? 'text/javascript' : /css$/.test(f) ? 'text/css' : 'application/octet-stream' }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const HOOK = `window.__g = { ready: () => dollReady && !kitWait && stageReady && !!KIT, mode: () => mode, setMode, sel: () => selF && selF.type, selP: () => selF && [selF.x, selF.y], nF: () => furn.length, house: () => house0, cam: () => camera.position.toArray().concat(P.yaw).map(v => v.toFixed(3)).join(), desel: () => selectF(null), idle: () => saving, building: () => wallUI.building(), put: (x, y, yaw) => { P.x = wx(x); P.z = wz(y); P.yaw = yaw; },
    kind: (x, y) => { const e = { clientX: x, clientY: y }; if (document.elementFromPoint(x, y) !== cv) return null; const q = editAt(e); return !q ? null : q.f ? 'furn' : q.ex ? 'ex' : q.dim ? 'dim' : q.cur != null ? 'cur' : q.wh ? 'wall' : q.fx >= 0 ? 'fx' : 'floor'; },
    pops: () => ['wallTap', 'decorTap', 'fxPop', 'wallPop', 'wallCard', 'decorCard'].filter(k => !$(k).hidden).join(), ghost: () => { const r = view.getBoundingClientRect(), k = [...document.querySelectorAll('.wk')].map(g => { const q = g.getBoundingClientRect(); return [q.x + 22, q.y + 22]; }); return k; } };`;
  for (const phone of [false, true]) {
    if (process.env.ONLY && (process.env.ONLY === 'phone') !== phone) continue; const T0 = phone ? '휴대폰 ' : 'PC ', VW = phone ? 390 : 900, VH = phone ? 640 : 800;
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(30000); const cdp = await ctx.newCDPSession(p);
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'js/viewer.js'), 'utf8').replace('(function tick() {', () => HOOK + '\n(function tick() {') }));
    const E = (f, a) => p.evaluate(f, a), wait = t => p.waitForTimeout(t), shot = async k => { if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `hold-${phone ? 'phone' : 'pc'}-${k}.png`) }); };
    const down = (x, y) => phone ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : p.mouse.move(x, y).then(() => p.mouse.down()), move = (x, y) => phone ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : p.mouse.move(x, y), up = () => phone ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : p.mouse.up();
    const press = async (x, y, ms, dx = 0, dy = 0) => { await down(x, y); await wait(ms); for (let k = 1; k <= 6 && (dx || dy); k++) { await move(x + dx * k / 6, y + dy * k / 6); await wait(25); } await up(); await wait(200); }, tapEl = s => phone ? p.locator(s).first().tap() : p.locator(s).first().click();
    const scan = () => E(([w, h]) => { const o = {}; for (let y = 150; y < h - 60; y += 22) for (let x = 24; x < w - 24; x += 22) { const k = __g.kind(x, y); if (!k) continue; const all = [[6, 0], [-6, 0], [0, 6], [0, -6]].every(([a, b]) => __g.kind(x + a, y + b) === k); if (all) (o[k] = o[k] || []).push([x, y]); } return o; }, [VW, VH]);
    const POP = { wall: /wallTap/, floor: /decorTap/, cur: /decorTap/, fx: /fxPop/ };
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/${process.env.SAMPLE || 'goyang-55a'}`); await p.waitForFunction(() => window.__g && __g.ready()); await wait(1200);
    for (const view of ['ov', 'tp', 'fp']) {
      if (process.env.VIEW && process.env.VIEW !== view) continue; const tag = T0 + { ov: '전체 보기 ', tp: '3인칭 ', fp: '1인칭 ' }[view]; if (view !== 'ov') { await E(v => __g.setMode(v), view); await wait(900); }
      const found = await scan(), kinds = Object.keys(found); if (process.env.V) console.log(tag, kinds.map(k => k + found[k].length).join(' ')); ok(tag + '벽·바닥이 보임', !!found.wall && !!found.floor, kinds.join());
      const h0 = await E(() => JSON.stringify(__g.house()));
      for (const k of ['wall', 'floor', 'cur', 'fx', 'ex']) {
        const L = found[k]; if (!L) continue; const [x, y] = L[Math.floor(L.length / 2)]; await E(() => __g.desel());
        await press(x, y, 60); ok(`${tag}${k} 톡 눌러서는 아무것도 안 열림`, !(await E(() => __g.pops())) && !(await E(() => __g.sel())) && (await E(() => __g.nF())) === 0, (await E(() => __g.pops())) + (await E(() => __g.sel())));
        await press(x, y, 60, 70, 10); ok(`${tag}${k} 밀면 시점만`, !(await E(() => __g.pops())) && (await E(() => __g.nF())) === 0); if (view === 'ov') await press(x + 70, y + 10, 60, -70, -10); else await E(() => 0);
      }
      const f2 = await scan();
      for (const k of ['wall', 'floor', 'cur', 'fx']) {
        const L = f2[k]; if (!L) continue; const [x, y] = L[Math.floor(L.length / 2)], c0 = await E(() => __g.cam()); await press(x, y, 700); const v = await E(() => __g.pops()); ok(`${tag}${k} 꾹 누르면 단추가 뜸`, POP[k].test(v), v); ok(`${tag}${k} 보기가 그대로`, (await E(() => __g.mode())) === view); if (k === 'wall') await shot(view + '-wall'); await E(() => 0); await tapEl(`#${v.split(',')[0]} .x, #${v.split(',')[0]} #fxPopX`); await wait(120); ok(`${tag}${k} 닫힘`, !(await E(() => __g.pops())));
      }
      // 단추 안의 고치기까지: 벽 고치기 카드, 바닥재 카드
      if (f2.wall) { const [x, y] = f2.wall[Math.floor(f2.wall.length / 2)]; await press(x, y, 700); await tapEl('#wallTap button:has-text("고치기")'); await wait(400); ok(tag + '벽 고치기 카드', /wallCard/.test(await E(() => __g.pops())) && (await E(() => __g.mode())) === view); await shot(view + '-card'); await tapEl('#wallCard .chkx'); await wait(300); }
      { const f3 = await scan(), L = f3.floor; if (L) { const [x, y] = L[Math.floor(L.length / 2)]; await press(x, y, 700); await tapEl('#decorTap button:has-text("바닥재")'); await wait(400); ok(tag + '바닥재 카드', /decorCard/.test(await E(() => __g.pops())) && (await E(() => __g.mode())) === view); await tapEl('#decorCard [data-m]'); await wait(300); await shot(view + '-floor'); await tapEl('#decorCard .chkx'); await wait(300); } }
      // 붙박이: 꾹 누른 채 끌면 옮겨지고, 예시 가구도 꾹 누른 뒤 끌면 옮겨져요
      for (const k of ['fx', 'ex']) { const f = (await scan())[k]; if (!f || view === 'fp') continue; const [x, y] = f[Math.floor(f.length / 2)]; await press(x, y, 700, 40, 30); ok(`${tag}${k} 꾹 누르고 끌면 옮겨짐`, !!(await E(() => __g.sel())) && !(await E(() => __g.pops())), await E(() => __g.sel())); await shot(view + '-' + k); const a = await E(() => __g.selP()); if (k === 'ex' && a) { await E(() => 0); } await E(() => __g.desel()); await tapEl('#vUndo'); await wait(500); }
      ok(tag + '집 구조는 그대로', (await E(() => JSON.stringify(__g.house()))) === h0);
    }
    if (!process.env.VIEW || process.env.VIEW === 'build') for (const view of ['ov', 'tp']) {
      const tag = T0 + '벽 세우기 ' + view + ' '; await E(v => __g.setMode(v), view); await wait(900); const n0 = await E(() => __g.house().walls.length), f = (await scan()).floor, [x, y] = f[Math.floor(f.length / 2)];
      await press(x, y, 700); await tapEl('#decorTap button:has-text("벽 세우기")'); await wait(400); ok(tag + '벽이 떠 있음', await E(() => __g.building())); ok(tag + '아직 안 바뀜', (await E(() => __g.house().walls.length)) === n0); await shot('build-' + view + '-1');
      const c = async () => { const k = await E(() => __g.ghost()); return [(k[0][0] + k[1][0]) / 2, (k[0][1] + k[1][1]) / 2]; }, txt = () => p.locator('.build .digtxt').textContent(); const a = await c(); await down(...a); await wait(60); for (let i = 1; i <= 5; i++) { await move(a[0] + 8 * i, a[1] - 6 * i); await wait(40); } await up(); await wait(200); const a2 = await c(); ok(tag + '바로 끌려 옮겨짐', Math.hypot(a2[0] - a[0], a2[1] - a[1]) > 12, a.concat(a2).map(Math.round).join());
      const t0 = await txt(), k = (await E(() => __g.ghost()))[1], dir = [k[0] - a2[0], k[1] - a2[1]], m = Math.hypot(...dir); await down(...k); await wait(60); for (let i = 1; i <= 5; i++) { await move(k[0] - dir[0] / m * 5 * i, k[1] - dir[1] / m * 5 * i); await wait(40); } await up(); await wait(200); ok(tag + '끝을 끌면 길이가 바뀜', (await txt()) !== t0, t0 + ' → ' + await txt());
      await tapEl('.build button:has-text("돌리기")'); await wait(150); await tapEl('.build button:has-text("돌리기")'); await wait(150); if (await p.locator('.build .go').isDisabled()) await E(() => 0); const U = p.url(); await tapEl('.build .go'); await wait(300); const n1 = await E(() => __g.house().walls.length); ok(tag + '벽이 늘어남', n1 > n0, n0 + '→' + n1); ok(tag + '이어서 세울 수 있음', await E(() => __g.building())); ok(tag + '보기가 그대로', (await E(() => __g.mode())) === view); await shot('build-' + view + '-2');
      await tapEl('.build button:has-text("그만두기")'); await wait(200); ok(tag + '끝냄', !(await E(() => __g.building()))); await E(() => __g.idle()); await tapEl('#vUndo'); await E(() => __g.idle()); await wait(300); ok(tag + '되돌리기', (await E(() => __g.house().walls.length)) === n0);
    }
    ok(T0 + '화면 오류 없음', !errs.length, errs.join(' / ')); await ctx.close();
  }
  await b.close(); srv.close(); finish();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
