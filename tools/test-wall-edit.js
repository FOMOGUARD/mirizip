// 벽·창문 바로 고치기 시험 (js/wall-edit.js)
// 계산: node tools/test-wall-edit.js [집 데이터.json ...]
// 화면 시험은 PC·휴대폰 각각 2분쯤 걸려요. 다른 화면 시험과 같이 돌리지 마세요
// 화면(ONLY=phone 또는 pc로 하나만): NODE_PATH=$(npm root -g) THREE_DIR=<three@0.147.0> node tools/test-wall-edit.js  (SHOT=폴더면 그림)
const fs = require('fs'), path = require('path'), W = require('../js/wall-edit.js'), M = require('../js/measure.js');
const ROOT = path.join(__dirname, '..'), cp = o => JSON.parse(JSON.stringify(o)); let bad = 0, n = 0;
const ok = (t, c, m = '') => { n++; if (!c) { bad++; console.log('FAIL', t, m); } else if (process.env.V) console.log('OK  ', t); };
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(ROOT + '/samples').map(d => `${ROOT}/samples/${d}/house.json`).filter(f => fs.existsSync(f));
const all = h => (h.walls || []).concat(...['windows', 'doors', 'entryDoors'].map(k => (h[k] || []).map(o => o.rectMm)));
const covered = (h, L, a, b) => { const c = L.c; let miss = 0, tot = 0; for (let v = a + 10; v < b; v += 20) { tot++; const [x, y] = L.hz ? [v, c] : [c, v]; if (!all(h).some(r => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3])) miss++; } return 1 - miss / tot; };
let walls = 0, joined = 0; const SCREEN = !!process.env.THREE_DIR;
for (const f of SCREEN ? [] : files) {
  let h = JSON.parse(fs.readFileSync(f)); h = h.house || h; const nm = path.basename(path.dirname(f)) + '/' + path.basename(f), F0 = M.facts(h), seen = new Set();
  F0.rooms.forEach(r => [['x', 'from', -60], ['x', 'to', 60], ['y', 'from', -60], ['y', 'to', 60]].forEach(([ax, e, d]) => {
    const s = r[ax]; if (!s) return; const X = ax === 'x' ? s[e] + d : s.at, Y = ax === 'x' ? s.at : s[e] + d, tag = `${nm} ${r.name} ${ax}${e}`;
    if ((h.splits || []).some(q => X >= q[0] && X <= q[2] && Y >= q[1] && Y <= q[3])) return;   // 벽이 아닌 바닥 경계
    const L = W.lineAt(h, X, Y, ax === 'y'); if (!L) { const solid = all(h).filter(q => X >= q[0] && X <= q[2] && Y >= q[1] && Y <= q[3]); if (solid.length && Math.min(...solid.map(q => Math.min(q[2] - q[0], q[3] - q[1]))) < 450) ok(tag + ' 벽 줄을 찾음', false, [X, Y]); return; }
    const key = [L.hz, Math.round(L.c), L.sel].join(); if (seen.has(key)) return; seen.add(key); walls++;
    ok(tag + ' 두께', L.t1 - L.t0 >= 20 && L.t1 - L.t0 <= 450, L.t1 - L.t0); ok(tag + ' 범위', L.sel[0] >= L.cell[0] && L.sel[1] <= L.cell[1] && L.sel[1] > L.sel[0], JSON.stringify([L.cell, L.sel]));
    const [a, b] = L.sel; if (b - a < 700) return;
    // 트기: 그 자리가 비어요. 다시 막기: 방 넓이가 처음과 같아요(기둥처럼 두꺼운 곳이 고른 두께로 다시 서면 0.3㎡까지 달라질 수 있어요)
    const h1 = cp(h), w1 = W.put(h1, L, a, b, 'open'); ok(tag + ' 트기', !w1 && covered(h1, L, a, b) === 0, w1 || covered(h1, L, a, b));
    const lead = (F, i) => F.rooms[i].lead, F1 = M.facts(h1); if (F1.rooms.some((q, i) => F1.rooms.some((p, k) => k > i && lead(F1, i) === lead(F1, k) && lead(F0, i) !== lead(F0, k)))) joined++;
    const h2 = cp(h1); W.put(h2, L, a, b, 'wall'); const F2 = M.facts(h2), off = F2.rooms.filter((q, i) => q.measured != null && F0.rooms[i].measured != null && Math.abs(q.measured - F0.rooms[i].measured) > .3); ok(tag + ' 다시 막으면 넓이 그대로', !off.length && F2.rooms.every((q, i) => (q.measured == null) === (F0.rooms[i].measured == null)), off.map(q => q.name + q.measured + '/' + F0.rooms[q.i].measured));
    // 통창·창문·문: 그 줄이 끊기지 않아요 (넓이는 막힌 줄로만 재니 위의 '다시 막기'와 같아요)
    for (const k of ['big', 'window', 'door']) {
      const h3 = cp(h), [u, v] = W.suggest(L, k), w = W.put(h3, L, u, v, k); ok(`${tag} ${k}`, !w, w); const list = k === 'door' ? h3.doors : h3.windows, o = list[list.length - 1];
      ok(`${tag} ${k} 자리`, o && Math.abs((L.hz ? o.rectMm[2] - o.rectMm[0] : o.rectMm[3] - o.rectMm[1]) - (v - u)) < 121 && (k !== 'big' || o.sillM === 0), JSON.stringify(o)); ok(`${tag} ${k} 줄이 이어짐`, covered(h3, L, a, b) > covered(h, L, a, b) - 41 / (b - a), covered(h3, L, a, b));
      ok(`${tag} ${k} 벽과 안 겹침`, !h3.walls.some(q => q[0] < o.rectMm[2] - 1 && q[2] > o.rectMm[0] + 1 && q[1] < o.rectMm[3] - 1 && q[3] > o.rectMm[1] + 1), '');
    }
  }));
}
if (!SCREEN) console.log(`집 ${files.length}곳, 벽 ${walls}칸, 터서 방이 이어진 곳 ${joined}칸`); if (!SCREEN) ok('벽을 충분히 봤음', walls > files.length * 5 && joined > files.length);
(async () => {
  if (SCREEN) await screen();
  console.log(bad ? `${n}개 중 ${bad}개 실패` : `${n}개 모두 통과`); process.exit(bad ? 1 : 0);
})();
async function screen() {
  const { chromium } = require('playwright'), http = require('http'), T3 = process.env.THREE_DIR, SHOT = process.env.SHOT;
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  await new Promise(r => srv.on('listening', r));
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const phone of [true, false].filter(v => !process.env.ONLY || (process.env.ONLY === 'phone') === v)) {
    const tag = phone ? '휴대폰 ' : 'PC ', ctx = await b.newContext(phone ? { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true } : { viewport: { width: 1300, height: 800 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https:/, r => { const m = r.request().url().match(/three@0\.147\.0\/([^?]*)/); return m ? r.fulfill({ path: path.join(T3, m[1]), contentType: 'text/javascript' }) : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await p.route(/js\/viewer\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(ROOT + '/js/viewer.js', 'utf8').replace('(function tick() {', `window.__d={idle:()=>saving,mode:()=>mode,eye:() => { const r = cv.getBoundingClientRect(); for (let y = .35; y < .7; y += .05) for (let x = .2; x < .85; x += .05) { const e = { clientX: r.left + r.width * x, clientY: r.top + r.height * y }, h = wallHit(e), l = h && MirijipWalls.lineAt(house0, h.point.x * 1000 + CX, h.point.z * 1000 + CY, h.hz); if (l && l.sel[1] - l.sel[0] > 900 && document.elementFromPoint(e.clientX, e.clientY) === cv && !(furn.length || fxHit(e))) return [e.clientX, e.clientY]; } return null; },ready:()=>dollReady,house:()=>house0,facts:()=>FACTS,furn:()=>furn.length,cam:()=>camera.position.toArray().concat(orbit.target.toArray()),scr:(X,Y)=>{const v=new THREE.Vector3(wx(X),H*wallG.scale.y,wz(Y)).project(camera),r=cv.getBoundingClientRect();return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]},top:(X,Y)=>{const q=__d.scr(X,Y),h=wallHit({clientX:q[0],clientY:q[1]}),l=h&&MirijipWalls.lineAt(house0,h.point.x*1000+CX,h.point.z*1000+CY,h.hz);return document.elementFromPoint(...q)===cv&&l&&l.sel}};\n(function tick() {`) }));
    const ready = async () => { await p.waitForFunction(() => window.__d && __d.ready(), null, { timeout: 60000 }); await p.waitForTimeout(900); }, E = (f, a) => p.evaluate(f, a), tapS = s => phone ? p.locator(s).tap() : p.locator(s).click(), shot = k => SHOT && p.screenshot({ path: `${SHOT}/wall-${phone ? 'phone' : 'pc'}-${k}.png` });
    let loads = 0; p.on('load', () => loads++); const nav = async f => { const n = loads; await f(); await p.waitForTimeout(700); ok(tag + '다시 열지 않고 바뀜', loads === n); await E(() => __d.idle()); }; const cdp = phone && await ctx.newCDPSession(p), hold = async s => { if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s[0], y: s[1] }] }); await p.waitForTimeout(650); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.mouse.move(...s); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); } await p.waitForTimeout(300); };
    await p.goto(`http://localhost:${srv.address().port}/viewer.html?house=samples/goyang-55a`); await ready();
    // 화면에서 실제로 눌리는 안쪽 벽과 바깥벽을 하나씩 골라요
    const h0 = await E(() => __d.house()), F0 = M.facts(h0), spots = []; F0.rooms.forEach(r => [['x', 'from', -60], ['x', 'to', 60], ['y', 'from', -60], ['y', 'to', 60]].forEach(([ax, e, d]) => { const s = r[ax]; if (s) spots.push(ax === 'x' ? [s[e] + d, s.at] : [s.at, s[e] + d]); }));
    const pickS = async want => { for (const q of spots) { const L = W.lineAt(await E(() => __d.house()), q[0], q[1], null); if (!L || L.on !== 'wall' || L.sel[1] - L.sel[0] < 1200 ) continue; const s = await E(q => __d.top(...q), q); if (s && s.join() === L.sel.join() && want(L)) return { q, L }; } return null; };
    const joins = L => { const t = cp(h0); W.put(t, L, ...L.sel, 'open'); const F = M.facts(t); return F.rooms.some((r, i) => F.rooms.some((s, k) => k > i && F.rooms[i].lead === F.rooms[k].lead && F0.rooms[i].lead !== F0.rooms[k].lead)); };
    const outer = L => { const t = cp(h0); W.put(t, L, ...L.sel, 'open'); const F = M.facts(t); return F.rooms.some((r, i) => r.measured == null && F0.rooms[i].measured != null) && !joins(L); };
    const press = async q => { const s = await E(q => __d.scr(...q), q); await hold(s); };
    const A = await pickS(joins); ok(tag + '누를 수 있는 방 사이 벽이 있음', A); if (!A) { await ctx.close(); continue; }
    await press(A.q); ok(tag + '벽을 꾹 누르면 작은 단추', await p.locator('#wallTap').isVisible()); await shot(1);
    await tapS('#wallTap button >> nth=0'); await p.waitForTimeout(400); ok(tag + '고치기 창이 뜸', await p.locator('#wallCard').isVisible()); ok(tag + '고르기 전에는 바꾸기 단추가 잠김', await p.locator('#wallCard .go').isDisabled());
    await tapS('#wallCard [data-k=open]'); const jb = p.locator('.wejoin input'); if (await jb.count() && await jb.isChecked()) await jb.uncheck(); await shot(2);
    const fn = await E(() => __d.furn()), c0 = await E(() => __d.cam()); await nav(() => tapS('#wallCard .go')); ok(tag + '보던 자리 그대로', (await E(() => __d.cam())).every((v, i) => Math.abs(v - c0[i]) < .02) || phone);
    const h1 = await E(() => __d.house()), id = new URL(p.url()).searchParams.get('local'); ok(tag + '벽이 트임', covered(h1, A.L, ...A.L.sel) === 0); ok(tag + '내 집으로 저장됨', !!id); ok(tag + '되돌리기 알림', /텄어요/.test(await p.locator('#vToast').textContent())); await shot(3);
    await p.reload(); await ready(); ok(tag + '새로고침해도 그대로', covered(await E(() => __d.house()), A.L, ...A.L.sel) === 0);
    // 손잡이를 끌어 일부만 통창으로
    const B = await pickS(outer); ok(tag + '누를 수 있는 바깥벽이 있음', B);
    if (B) {
      await press(B.q); await tapS('#wallTap button >> nth=0'); await p.waitForTimeout(400); await tapS('#wallCard [data-k=big]'); const w0 = +await p.locator('#wallCard input[type=number]').first().inputValue(), r = await p.locator('.westrip').boundingBox();
      await E(([x0, x1, y]) => { const c = document.querySelector('.westrip'), f = (t, x) => c.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true })); c.setPointerCapture = () => { }; f('pointerdown', x0); for (let k = 1; k <= 5; k++) f('pointermove', x0 + (x1 - x0) * k / 5); f('pointerup', x1); }, [r.x + 16, r.x + 16 + r.width * .25, r.y + 30]);
      const w1 = +await p.locator('#wallCard input[type=number]').first().inputValue(); ok(tag + '손잡이로 폭이 줄어듦', w1 < w0 * .9 && w1 > w0 * .5, [w0, w1]); await shot(4); await nav(() => tapS('#wallCard .go'));
      const h2 = await E(() => __d.house()), o = h2.windows[h2.windows.length - 1]; ok(tag + '통창이 생김', h2.windows.length === h1.windows.length + 1 && o.sillM === 0 && Math.abs(Math.max(o.rectMm[2] - o.rectMm[0], o.rectMm[3] - o.rectMm[1]) - w1) < 3, JSON.stringify(o)); await shot(5);
      await nav(() => tapS('#vUndo')); ok(tag + '한 번 되돌리면 통창만 없어짐', JSON.stringify((await E(() => __d.house())).windows) === JSON.stringify(h1.windows) && covered(await E(() => __d.house()), A.L, ...A.L.sel) === 0);
    }
    await nav(() => tapS('#vUndo')); ok(tag + '더 되돌리면 처음 벽', JSON.stringify((await E(() => __d.house())).walls) === JSON.stringify(h0.walls)); await nav(() => tapS('#vRedo')); ok(tag + '다시하기', covered(await E(() => __d.house()), A.L, ...A.L.sel) === 0);
    // 1인칭에서 고쳐도 1인칭 그대로예요
    await tapS('#m-fp'); await p.waitForTimeout(900); const eye = await E(() => __d.eye());
    ok(tag + '1인칭에서 누를 벽이 보임', eye); if (eye) { await hold(eye); if (await p.locator('#decorTap').isVisible()) { await tapS('#decorTap button:has-text("창·벽")'); await p.waitForTimeout(200); }   // 커튼에 가린 벽은 커튼 단추 줄에서 이어 가요
      await tapS('#wallTap button >> nth=0'); await p.waitForTimeout(300); await tapS('#wallCard [data-k=window]'); await shot(6);
      await nav(() => tapS('#wallCard .go')); ok(tag + '1인칭에서 고쳐도 1인칭 그대로', await E(() => __d.mode() === 'fp') && /창문/.test(await p.locator('#vToast').textContent())); await shot(7); }
    ok(tag + '오류 없음', !errs.length, errs.join('|')); await ctx.close();
  }
  await b.close(); srv.close();
}
