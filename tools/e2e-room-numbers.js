// 브라우저 시험: 단지 샘플 집을 3D 뷰어로 열어, 실별 면적 표의 넓이와 3D 이름표의 넓이가 같은지 방마다 비교해요.
// (2026-12-15 '실외기실이 표에선 재지 못함, 이름표엔 1.54㎡' 정리 때 씀. 만든 집은 tools/e2e-image-scale.js로 만들기 화면 요약까지 함께 봐요)
// 준비(한 번): cd /tmp/h && npm i three@0.147.0   (CDN 대신 로컬 파일을 써요)
// 실행: NM=/tmp/h/node_modules node tools/e2e-room-numbers.js goyang-55a seongnam-55c ...
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = process.env.REPO || path.join(__dirname, '..'), NM = process.env.NM || '/tmp/h/node_modules';
(async () => {
  const b = await chromium.launch();
  for (const h of process.argv.slice(2)) {
    const pg = await b.newPage({ viewport: { width: 1200, height: 800 } });
    await pg.route('**/*', async r => { const u = new URL(r.request().url()); let f = null;
      if (u.host === 'mj.test') f = path.join(REPO, u.pathname); else if (u.host === 'cdn.jsdelivr.net') { const m = u.pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.*)$/); if (m) f = path.join(NM, m[1], m[2]); }
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      let body = fs.readFileSync(f); if (f.endsWith('js/viewer.js')) body = Buffer.from(body.toString().replace('function label(lines, scale) {', 'function label(lines, scale) { if (lines.length > 1) (window.__L = window.__L || []).push(lines.slice());'));
      r.fulfill({ body, contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.json') ? 'application/json' : f.endsWith('.css') ? 'text/css' : 'application/octet-stream' }); });
    await pg.goto('http://mj.test/viewer.html?house=samples/' + h);
    await pg.waitForFunction(() => window.__L && document.querySelectorAll('#rooms tr').length, null, { timeout: 60000 });
    const tbl = await pg.$$eval('#rooms tr', rs => rs.map(r => [...r.children].map(c => c.textContent.trim())));
    const L = await pg.evaluate(() => { const seen = new Set(); return window.__L.filter(l => { const k = l.join('|'); if (seen.has(k)) return false; seen.add(k); return true; }); });
    // 비교: 표에서 방 이름별 넓이 칸, 이름표에서 넓이 줄
    const tA = {}; tbl.forEach(r => { tA[r[0]] = r[1]; });
    const bad = [];
    L.forEach(([n, a, note]) => { const ks = Object.entries(tA); const t = ks.find(([k]) => k === n) || ks.find(([k]) => k.split(/벽 없이/)[0].split('·').includes(n)) || (note && note.startsWith('면적표: ') ? ks.find(([k]) => k === note.slice(5)) : null); const ta = t ? t[1] : '(표에 없음)';
      const num = s => (s.match(/([\d.]+)㎡/) || [])[1];
      if (a && num(a) !== num(ta)) bad.push(`${n}: 이름표 ${a} / 표 ${ta}`);
      if (!a && num(ta) && !(t[0] !== n)) bad.push(`${n}: 이름표 숫자 없음(${note}) / 표 ${ta}`); });
    console.log(h, bad.length ? 'MISMATCH ' + bad.join(' ; ') : 'OK', '|', L.map(l => l[0] + ':' + (l[1] || '-') + (l[2] ? '(' + l[2] + ')' : '')).join(' '));
    await pg.close();
  }
  await b.close();
})();
