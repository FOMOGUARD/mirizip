// 네이버부동산식 도면 읽기(js/schematic.js) 시험: NM_DIR=<tesseract.js·tesseract.js-core·@tesseract.js-data·pdfjs-dist가 있는 node_modules> node tools/test-schematic.js [실제 캡처 파일]
// 도면은 tools/draw-schematic.js로 그린 가상의 집이에요. SHOT=폴더를 주면 도면 그림을 저장해요.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), NM = process.env.NM_DIR, draw = require('./draw-schematic.js');
if (!NM) { console.log('NM_DIR이 필요해요'); process.exit(2); }
const W = [[0, 0, 10500, 0], [0, 8400, 10500, 8400], [0, 0, 0, 8400], [10500, 0, 10500, 8400], [0, 3600, 3600, 3600], [3000, 0, 3000, 3600], [3000, 2400, 4800, 2400], [4800, 0, 4800, 2400], [3600, 3600, 3600, 7200], [0, 7200, 10500, 7200], [7500, 3900, 7500, 7200], [7500, 3900, 10500, 3900], [8400, 0, 8400, 2400], [8400, 2400, 10500, 2400]];
const PLAN = { w: 10500, h: 8400, walls: W, rooms: [
  { floor: 'bed', box: [0, 0, 3000, 3600] }, { floor: 'bed', box: [0, 3600, 3600, 7200] }, { floor: 'bed', box: [7500, 3900, 10500, 7200] }, { floor: 'tile', box: [0, 7200, 10500, 8400] }, { floor: 'bath', box: [3000, 0, 4800, 2400] }, { floor: 'bath', box: [8400, 0, 10500, 2400] },
  { floor: 'wood', box: [4800, 0, 8400, 3900] }, { floor: 'wood', box: [3000, 2400, 4800, 3600] }, { floor: 'wood', box: [3600, 3600, 7500, 7200] }, { floor: 'wood', box: [8400, 2400, 10500, 3900] }],
  items: [{ kind: 'counter', box: [4800, 0, 8400, 620], sink: [6000, 310] }, { kind: 'counter', box: [7780, 620, 8400, 1400], hob: [8090, 1000] }, { kind: 'hall', box: [9000, 2400, 10500, 3580] }, { kind: 'closet', box: [9000, 3580, 10500, 3900] }, { kind: 'closet', box: [0, 3600, 600, 6000] }, { kind: 'tub', box: [3000, 0, 4800, 780] }],
  bowls: [{ kind: 'toilet', back: 'r', at: [4800, 1200], strip: [780, 2400] }, { kind: 'basin', back: 'r', at: [4800, 1950], strip: [780, 2400] }, { kind: 'toilet', back: 't', at: [9200, 0], strip: [8400, 10500] }, { kind: 'basin', back: 't', at: [9950, 0], strip: [8400, 10500] }],
  opens: [{ at: [3000, 2700], dir: 'v', len: 800, leaf: -1 }, { at: [3300, 2400], dir: 'h', len: 800, leaf: -1 }, { at: [8400, 1450], dir: 'v', len: 800, leaf: 1 }, { at: [3600, 4000], dir: 'v', len: 800, leaf: -1 }, { at: [7750, 3900], dir: 'h', len: 800, leaf: 1 }, { at: [10500, 2560], dir: 'v', len: 900, leaf: 1 },
    { at: [700, 7200], dir: 'h', len: 2200 }, { at: [4200, 7200], dir: 'h', len: 2700 }, { at: [8000, 7200], dir: 'h', len: 2000 }, { at: [700, 8400], dir: 'h', len: 2200 }, { at: [4200, 8400], dir: 'h', len: 2700 }, { at: [8000, 8400], dir: 'h', len: 2000 }, { at: [700, 0], dir: 'h', len: 1600 }],
  labels: [{ t: '침실', at: [1500, 1700], a: '10.80' }, { t: '침실', at: [2000, 5500], a: '12.96' }, { t: '침실', at: [9100, 5700], a: '9.90' }, { t: '거실', at: [5500, 5600], a: '14.04' }, { t: '주방 및 식당', at: [6200, 1900], a: '11.20' }, { t: '발코니', at: [3600, 7800] }],
  dimTop: [3000, 1800, 3600, 2100], dimBottom: [3600, 3900, 3000], foot: '전용:74.52, 공용:22.10, 분양:96.62, 서비스:12.60' };
const flip = p => { const f = b => [p.w - b[2], b[1], p.w - b[0], b[3]], pt = a => [p.w - a[0], a[1]]; return { ...p, walls: p.walls.map(b => [p.w - b[2], b[1], p.w - b[0], b[3]]), rooms: p.rooms.map(r => ({ ...r, box: f(r.box) })), items: p.items.map(q => ({ ...q, box: f(q.box), sink: q.sink && pt(q.sink), hob: q.hob && pt(q.hob) })),
  bowls: p.bowls.map(b => ({ ...b, back: { l: 'r', r: 'l' }[b.back] || b.back, at: pt(b.at), strip: 'lr'.includes(b.back) ? b.strip : [p.w - b.strip[1], p.w - b.strip[0]] })), opens: p.opens.map(o => o.dir === 'h' ? { ...o, at: [p.w - o.at[0] - o.len, o.at[1]] } : { ...o, at: pt(o.at), leaf: o.leaf && -o.leaf }), labels: p.labels.map(l => ({ ...l, at: pt(l.at) })), dimTop: [...p.dimTop].reverse(), dimBottom: [...p.dimBottom].reverse() }; };
const CASES = { '기본': [PLAN], '좌우로 뒤집은 집': [flip(PLAN)], '치수 없음': [PLAN, .062, { noDims: true }], '휴대폰 화면 캡처': [flip(PLAN), .085, {}, true] };
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } };
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const run = async (name, make, buf) => {
    const pg = await b.newPage(); pg.on('pageerror', e => ok(false, name + ' ' + e.message));
    await pg.route('**/*', r => { const u = new URL(r.request().url()); let f = null; if (u.host === 'mj.test') f = path.join(ROOT, decodeURIComponent(u.pathname)); else if (u.host === 'cdn.jsdelivr.net') { const m = u.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)(?:@[^/]+)?\/(.*)$/); if (m) f = path.join(NM, m[1], m[2]); } else if (u.host === 'cdnjs.cloudflare.com') f = path.join(NM, 'pdfjs-dist/build', path.basename(u.pathname));
      if (/^(blob|data):/.test(u.protocol)) return r.continue(); if (!f || !fs.existsSync(f)) return r.abort(); let body = fs.readFileSync(f); if (f.endsWith('js/create.js')) body = body.toString().replace(/\n\}\)\(\);\s*$/, '\nwindow.S=S;window.__built=()=>buildHouse(formMeta());\n})();\n');
      r.fulfill({ body, contentType: f.endsWith('js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.css') ? 'text/css' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } }); });
    await pg.addInitScript(() => { window.MIRIJIP_DEBUG = {}; }); await pg.goto('http://mj.test/create.html?review=1');
    if (make) { await pg.evaluate(`window.drawSchematic=${draw}`); buf = Buffer.from((await pg.evaluate(([p, k, o, phone]) => { let c = drawSchematic(p, k, o); if (phone) { const q = document.createElement('canvas'); q.width = c.width + 60; q.height = Math.round(q.width * 2.1); const g = q.getContext('2d'); g.fillRect(0, 0, q.width, q.height); g.fillStyle = '#fff'; g.fillRect(0, 0, q.width, 120); g.fillRect(0, (q.height - c.height) / 2 | 0, q.width, c.height); g.drawImage(c, 30, (q.height - c.height) / 2 | 0); g.fillStyle = '#c9c9c9'; g.fillRect(0, q.height - 180, q.width, 180); c = q; } return c.toDataURL('image/png'); }, make)).split(',')[1], 'base64'); }
    if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, name.replace(/\s/g, '_') + '.png'), buf);
    await pg.setInputFiles('#file', { name: 'plan.png', mimeType: 'image/png', buffer: buf });
    try { await pg.waitForFunction(() => window.S && ['sum', 's2', 's3'].some(i => !document.getElementById(i).hidden) && !S.busy, null, { timeout: 80000 }); } catch (e) { ok(false, name + ' 시간 초과'); return; }
    const r = await pg.evaluate(() => { let h = null; try { h = __built().house; } catch (e) { } return { sch: !!S.sch, why: document.getElementById('s2msg').textContent + ' / ' + document.getElementById('s3why').textContent + JSON.stringify(MIRIJIP_DEBUG.planPick), h, F: h && MirijipMeasure.facts(h).rooms.map(f => [f.name, f.areaM2]), D: { det: MIRIJIP_DEBUG.schDetect, sch: MIRIJIP_DEBUG.sch, fx: MIRIJIP_DEBUG.schFx, mm: S.mmPerPx } }; }); await pg.close();
    if (process.env.V) console.log(name, JSON.stringify(r.D), JSON.stringify(r.F), r.h && JSON.stringify(r.h.fixtures.map(f => [f.kind, ...f.rectMm, f.back])));
    if (!r.h) { ok(false, name + ' 집을 만들지 못함: ' + r.why); return; } const x = r.h.walls.flatMap(w => [w[0], w[2]]), y = r.h.walls.flatMap(w => [w[1], w[3]]), cnt = k => r.h.fixtures.filter(f => f.kind === k).length;
    return { ...r, w: Math.max(...x) - Math.min(...x) - 150, d: Math.max(...y) - Math.min(...y) - 150, cnt, names: r.h.rooms.map(q => q.name).sort().join(' ') };
  };
  await Promise.all(Object.entries(CASES).filter(([k]) => !process.env.ONLY || k.includes(process.env.ONLY)).map(async ([name, make]) => {
    const r = await run(name, make); if (!r) return; ok(r.sch, name + ' 양식 알아보기');
    ok(Math.abs(r.w / 10500 - 1) < .02 && Math.abs(r.d / 8400 - 1) < .02, `${name} 집 크기 ${r.w}×${r.d}`);
    ok(r.names === '거실 발코니 욕실1 욕실2 주방/식당 침실1 침실2 침실3 현관', name + ' 방 이름: ' + r.names);
    ok(r.F.every(f => f[1] != null), name + ' 넓이: ' + r.F.join(' '));
    ok(r.h.doors.length === 5 && r.h.entryDoors.length === 1 && r.h.windows.length === 7, `${name} 문 ${r.h.doors.length} 현관문 ${r.h.entryDoors.length} 창 ${r.h.windows.length}`);
    ok(r.cnt('tub') === 1 && r.cnt('toilet') === 2 && r.cnt('basin') === 2 && r.cnt('counter') === 2 && r.cnt('cabinet') === 2 && !r.cnt('misc'), name + ' 설비: ' + r.h.fixtures.map(f => f.kind));
    const S0 = r.h.fixtures.filter(f => f.kind === 'toilet' || f.kind === 'basin').map(f => f.back).sort().join(''); ok(S0 === (make[0] === PLAN ? 'rrtt' : 'lltt'), name + ' 변기·세면대 방향 ' + S0); ok((r.h.splits || []).length === 1, name + ' 현관 경계');
  }));
  for (const f of process.argv.slice(2)) { const r = await run(path.basename(f), null, fs.readFileSync(f)); if (r) console.log(path.basename(f), r.sch, r.w + '×' + r.d, r.F.join(' '), '| 문', r.h.doors.length, '현관문', r.h.entryDoors.length, '창', r.h.windows.length, '|', r.h.fixtures.map(q => q.kind).join(' '));
    // 그림 옆에 expected.json이 있으면 정답과 견줘요 (실제 캡처는 공개 저장소에 넣지 않아요)
    const ef = path.join(path.dirname(f), 'expected.json'), e = r && fs.existsSync(ef) ? JSON.parse(fs.readFileSync(ef)) : null;
    if (e && e.file === path.basename(f)) { const has = r.F.join(' '); ok(r.h.doors.length === e.doors && r.h.entryDoors.length === e.entryDoors && r.h.windows.length === e.windows, '캡처 문·창'); for (const k in e.rooms) ok(has.split(' ').includes(k + ',' + e.rooms[k]), '캡처 ' + k + ' ' + has); for (const k of e.unprintedRooms) ok(has.includes(k + ','), '캡처 ' + k + ' ' + has); } }
  await b.close(); console.log(bad ? `✗ ${n}개 중 ${bad}개 실패` : `✓ ${n}개 통과`); process.exit(bad ? 1 : 0);
})();
