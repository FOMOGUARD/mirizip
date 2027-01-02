// 중문 시험: 두꺼운 창문도 고칠 수 있는지, 중문으로 바꾸기·닫기·없애기·놓기, 도면에 그린 중문과 마루 턱 가리기
// 계산: node tools/test-slide.js
// 화면(1분쯤, ONLY=phone 또는 pc): NODE_PATH=$(npm root -g) THREE_DIR=<three@0.147.0> node tools/test-slide.js  (SHOT=폴더면 그림)
const fs = require('fs'), path = require('path'), vm = require('vm'), W = require('../js/wall-edit.js'), ROOT = path.join(__dirname, '..'), cp = o => JSON.parse(JSON.stringify(o));
let bad = 0, n = 0; const ok = (t, c, m = '') => { n++; if (!c) { bad++; console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t); };
// 고양창릉 55C를 잘못 읽었던 모습: 현관과 복도 사이에 47.7cm 두께의 창문이 서 있어요
const GATE = [10242, 8189, 11467, 8666], BASE = JSON.parse(fs.readFileSync(ROOT + '/samples/goyang-55c/house.json')), H0 = cp(BASE.house || BASE);
H0.walls = [].concat(...H0.walls.map(r => r[0] < GATE[2] && r[2] > GATE[0] && r[1] < GATE[3] && r[3] > GATE[1] ? [[r[0], r[1], Math.max(r[0], GATE[0]), r[3]], [Math.min(r[2], GATE[2]), r[1], r[2], r[3]], [Math.max(r[0], GATE[0]), r[1], Math.min(r[2], GATE[2]), GATE[1]], [Math.max(r[0], GATE[0]), GATE[3], Math.min(r[2], GATE[2]), r[3]]].filter(q => q[2] - q[0] >= 20 && q[3] - q[1] >= 20) : [r]));
H0.windows.push({ rectMm: GATE, sillM: .3 });
const GT = process.env.GATE ? process.env.GATE.split(',').map(Number) : GATE, inGate = o => { const r = o.rectMm, x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2; return x > GT[0] && x < GT[2] && y > GT[1] - 200 && y < GT[3] + 200; }, wins = h => h.windows.filter(inGate).length, slides = h => h.doors.filter(d => d.slide);
if (!process.env.THREE_DIR) {
  for (const [x, y] of [[10900, 8400], [10900, 8195], [10900, 8660], [10300, 8300]]) {
    const L = W.lineAt(H0, x, y), P = W.piece(H0, x, y); ok(`두꺼운 창문이 눌림 ${x},${y}`, L && L.on === 'windows', JSON.stringify(L)); ok('두꺼운 창문이 허물기로도 골라짐', P && P.on === 'windows', JSON.stringify(P)); if (!L) continue;
    for (const k of ['open', 'slide', 'wall']) { const h = cp(H0), e = W.put(h, L, ...W.suggest(L, k), k); ok(`${k}로 바뀌고 창문은 없어짐`, !e && !wins(h) && slides(h).length === (k === 'slide' ? 1 : 0), e || JSON.stringify(h.doors)); }
    const h = cp(H0); W.carve(h, [P.r]); ok('허물면 창문이 없어짐', !wins(h));
  }
  { const h = cp(H0); h.windows = h.windows.filter(o => !inGate(o)); const g = W.addSlide(h, [GATE[0], 8200, GATE[2], 8320]); ok('트인 곳에 중문이 달림', g && slides(h).length === 1); ok('좁은 곳에는 안 달림', !W.addSlide(cp(H0), [10260, 8900, 10700, 9020])); ok('같은 자리에 두 번 안 달림', !W.addSlide(h, [GATE[0], 8200, GATE[2], 8320])); }
  // 도면 그림: 1px = 10mm, 폭 1.6m 두께 48cm 통로. 가는 선이 있으면 중문, 넓은 띠나 테두리 선뿐이면 턱
  const box = { window: {}, document: { createElement: () => ({ getContext: () => ({}) }) }, self: {}, console }; vm.createContext(box); vm.runInContext(fs.readFileSync(ROOT + '/js/autoplan.js', 'utf8') + ';this.A = MirijipAuto;', box);
  const at = draw => { const Wd = 200, Hd = 90, gray = new Uint8Array(Wd * Hd).fill(225), wall = new Uint8Array(Wd * Hd), R = (x0, y0, x1, y1, g) => { for (let y = y0; y < y1; y++) gray.fill(g, y * Wd + x0, y * Wd + x1); }; draw(R); return box.A.slideAt({ P: { W: Wd, H: Hd, gray }, wall }, [20, 20, 180, 68], 10); };
  ok('세 짝 중문', at(R => { for (let k = 0; k < 3; k++) { R(20 + k * 53, 34 + k * 5, 76 + k * 53, 39 + k * 5, 60); R(21 + k * 53, 35 + k * 5, 75 + k * 53, 38 + k * 5, 250); } })); ok('회색으로 칠한 두 짝 중문', at(R => { R(20, 36, 105, 40, 90); R(98, 43, 180, 47, 90); }));
  ok('마루 턱은 중문이 아님', !at(R => R(20, 30, 180, 62, 200))); ok('진한 턱은 중문이 아님', !at(R => R(20, 30, 180, 62, 60))); ok('테두리만 그린 턱은 중문이 아님', !at(R => { R(20, 28, 180, 29, 60); R(20, 60, 180, 61, 60); })); ok('이어진 마루는 중문이 아님', !at(R => { for (let y = 5; y < 90; y += 12) R(0, y, 200, y + 1, 205); })); ok('선 하나는 중문이 아님', !at(R => R(20, 40, 180, 42, 60)));
}
const end = () => { console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0); };
if (!process.env.THREE_DIR) end(); else screen().then(end, e => { console.error(e); process.exit(1); });
async function screen() {
  const { chromium } = require('playwright'), http = require('http'), T3 = process.env.THREE_DIR, SHOT = process.env.SHOT, house = process.env.HOUSE ? JSON.parse(fs.readFileSync(process.env.HOUSE)) : H0, G = GT;
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (q.url.startsWith('/samples/goyang-55c/house.json')) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify(house)); } if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  await new Promise(r => srv.on('listening', r)); const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  await Promise.all([true, false].filter(v => !process.env.ONLY || (process.env.ONLY === 'phone') === v).map(async phone => {
    const tag = phone ? '휴대폰 ' : 'PC ', ctx = await b.newContext(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1300, height: 800 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/viewer.js', 'utf8').replace('(function tick() {', `window.__d={idle:()=>saving,house:()=>house0,ready:()=>!!floor.material.map&&stageReady,look:(x,y,d=5)=>{const X=wx(x),Z=wz(y);orbit.target.set(X,0,Z);camera.position.set(X,d,Z-d*.55);orbit.update();camera.updateMatrixWorld(true)},scr:(x,y,z)=>{camera.updateMatrixWorld(true);const v=new THREE.Vector3(wx(x),z,wz(y)).project(camera),r=cv.getBoundingClientRect();return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]},leaves:()=>doorG.children.filter(o=>o.userData.leaf&&o.material===M.slide).length};(function tick() {`) }));
    const E = (f, a) => p.evaluate(f, a), tap = async s => { await (phone ? p.locator(s).tap() : p.locator(s).click()); await p.waitForTimeout(350); }, shot = k => SHOT && p.screenshot({ path: `${SHOT}/slide-${phone ? 'phone' : 'pc'}-${k}.png` }), cdp = phone && await ctx.newCDPSession(p), house = () => E(() => __d.house()), done = async () => { await p.waitForTimeout(600); await E(() => __d.idle()); };
    const hold = async s => { if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s[0], y: s[1] }] }); await p.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.mouse.move(...s); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); } await p.waitForTimeout(350); };
    const open = async () => { await p.waitForFunction(() => window.__d && __d.ready(), null, { timeout: 60000 }); await p.waitForTimeout(900); if (await p.locator('.keepbar button, #keepBar button').first().isVisible().catch(() => false)) await p.locator('.keepbar button, #keepBar button').first().click(); }, cx = (G[0] + G[2]) / 2, cy = (G[1] + G[3]) / 2, look = async () => { await E(q => __d.look(...q), [cx, cy]); await p.waitForTimeout(500); }, press = async (x, y, z) => hold(await E(q => __d.scr(...q), [x, y, z])), pop = () => p.locator('#wallTap').innerText().catch(() => '');
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/goyang-55c`); await open(); await look(); await shot(0);
    await press(cx, G[1], .15); ok(tag + '두꺼운 창문을 꾹 누르면 단추가 뜸', /창문/.test(await pop()), await pop()); await shot(1);
    await tap('#wallTap button:has-text("고치기")'); ok(tag + '중문을 고를 수 있음', await p.locator('#wallCard [data-k=slide]').isVisible()); await tap('#wallCard [data-k=slide]'); await shot(2); await tap('#wallCard .go'); await done();
    let h = await house(); const G1 = slides(h)[0]; ok(tag + '창문이 중문으로 바뀜', G1 && !wins(h), JSON.stringify(h.doors)); ok(tag + '중문이 3D에 그려짐', await E(() => __d.leaves()) >= 8); await look(); await shot(3);
    if (G1) {
      const r = G1.rectMm, mid = (r[1] + r[3]) / 2, at = [r[0] + (r[2] - r[0]) * .2, mid, 1.0];
      await press(...at); ok(tag + '중문을 꾹 누르면 중문 단추', /중문/.test(await pop()) && /닫기/.test(await pop()), await pop()); await shot(4); await tap('#wallTap button:has-text("닫기")'); await done(); ok(tag + '닫힘', slides(await house())[0].shut === true); await shot(5);
      await p.reload(); await open(); await look(); ok(tag + '새로고침해도 중문이 그대로', slides(await house()).length === 1 && await E(() => __d.leaves()) >= 8);
      await press(...at); await tap('#wallTap button:has-text("중문 없애기")'); await done(); h = await house(); ok(tag + '중문을 없애면 열린 통로', !slides(h).length && !wins(h) && (h.splits || []).length > 0); await look(); await shot(6);
    }
    // 벽을 세우지 않고 바로 달기: 현관 입구에 뜬 단추, 현관 바닥 꾹 누르기
    await p.locator('.gatechip').waitFor({ state: 'visible', timeout: 5000 }).catch(() => { }); ok(tag + '현관 입구에 중문 달기 단추가 뜸', await p.locator('.gatechip').isVisible()); await shot('chip');
    await tap('.gatechip button >> nth=0'); await done(); ok(tag + '한 번 눌러 중문이 달림', slides(await house()).length === 1 && inGate(slides(await house())[0]), JSON.stringify(slides(await house()))); await shot('chip2'); ok(tag + '달면 단추가 사라짐', !await p.locator('.gatechip').isVisible());
    await tap('#vUndo'); await done(); await look(); await press(cx, G[3] + 60, 0); const fl = p.locator('.fxpop button:has-text("중문 달기")'); ok(tag + '현관 바닥을 꾹 눌러도 중문 달기가 나옴', await fl.isVisible()); if (await fl.isVisible()) { await tap('.fxpop button:has-text("중문 달기")'); await done(); ok(tag + '바닥 단추로도 중문이 달림', slides(await house()).length === 1); await tap('#vUndo'); await done(); }
    // 다시 놓기: 가구 놓기 탭에서
    await tap('#sTabs [data-t=furn]'); await p.waitForTimeout(400); await shot(7); if (phone) { await p.locator('.tchips button', { hasText: '놓은 가구' }).tap(); await p.waitForTimeout(400); } await p.locator('#fSlide').scrollIntoViewIfNeeded({ timeout: 40000 }); await tap('#fSlide'); await p.waitForTimeout(700); ok(tag + '중문이 현관 자리에 떠 있음', /중문 폭/.test(await p.locator('.digbar.build').innerText())); await shot(8);
    await tap('.digbar.build .go'); await done(); h = await house(); const s = slides(h)[0]; ok(tag + '놓은 중문이 현관 입구에 있음', s && inGate(s) && s.rectMm[2] - s.rectMm[0] > 900, JSON.stringify(s)); await look(); await shot(9);
    await tap('#vUndo'); await done(); ok(tag + '되돌리면 없어짐', !slides(await house()).length); ok(tag + '오류 없음', !errs.length, errs.join('|')); await ctx.close();
  }));
  await b.close(); srv.close();
}
