// 미리쏙 PDF 쪽 고르기 도우미: 쪽마다 주택형(44A, 59B 같은 글자)과 평면도가 있을 법한지 알아내요.
// - 글자가 들어 있는 PDF: 글자층에서 바로 읽어요(빠르고 정확해요).
// - 그림으로만 된 PDF(스캔·이미지 팸플릿): 색 바탕에 흰 글씨로 쓴 주택형 표시(배지)를 찾아 그 부분만 글자 읽기를 해요.
// 확실하지 않으면 아무것도 표시하지 않아요. 한 쪽에 주택형이 3개 넘게 보이면(단지 배치도·목차) 표시하지 않아요.
const MirijipPages = (() => {
  // 주택형: 두세 자리 숫자 + A~F (+주거약자용 S). 'A-4BL'처럼 글자가 앞에 오거나, 층(15F)처럼 3개 넘게 몰린 쪽은 걸러져요.
  const TYPE_RE = /(?<![0-9A-Za-z])(\d{2,3})\s*([A-F])(S?)(?![A-Za-z])/g;
  const ROOM_RE = /침실|거실|욕실|발코니|주방|현관|드레스룸|다용도|알파룸|실외기/g;

  const UNIT_RE = /단\s*위\s*세\s*대|평\s*면\s*도|U\s*N\s*I\s*T\s*P\s*L\s*A\s*N/i;

  // 글자에서 주택형 목록(겹친 것 하나로, S는 같은 평면이라 뺌)
  function typesFrom(str) {
    const out = [];
    for (const m of str.matchAll(TYPE_RE)) {
      const n = +m[1]; if (n < 14 || n > 200) continue;   // 전용면적으로 있을 법한 숫자만
      const t = m[1] + m[2]; if (!out.includes(t)) out.push(t);
    }
    // 층 표시(15F 14F …)는 F 붙은 숫자가 여러 개라서 알 수 있어요. 그럴 땐 F는 모두 빼요(55F 같은 주택형은 한 쪽에 하나뿐이에요)
    if (out.filter(t => t.endsWith('F')).length >= 2) return out.filter(t => !t.endsWith('F'));
    return out;
  }
  // 보여줄 주택형: 1~2개일 때만(그 이상은 목차·배치도라 어느 하나라고 할 수 없어요)
  const label = types => types.length >= 1 && types.length <= 2 ? types.join('·') : '';
  // 평면도가 있을 법한 쪽: 주택형이 1~2개로 확실하고, 방 이름이 3번 넘게 나오고, 면적(㎡)이나 치수 숫자가 함께 있는 쪽.
  // (치수가 그림으로 그려져 글자층에 없는 팸플릿이 많아서 ㎡도 봐요. 마감재 표는 방 이름은 많지만 ㎡가 없어요)
  function planLike(str, types) {
    const rooms = (str.match(ROOM_RE) || []).length, dims = (str.match(/(?<![\d.,])\d{3,4}(?![\d.,])/g) || []).length, m2 = (str.match(/\d\s*㎡/g) || []).length;
    if (!!label(types) && rooms >= 3 && (m2 >= 3 || (dims >= 5 && dims <= 300))) return true;
    // 주택형에 글자가 없거나('29', '44') 한 쪽에 여러 개(40A~40D)여도, '단위세대·평면도' 제목에 방 이름과 ㎡가 넉넉하면 평면도 쪽이에요
    return ((str.replace(/\s/g, '').match(ROOM_RE) || []).length >= 6) && m2 >= 6 && UNIT_RE.test(str);
  }
  async function textInfo(page) {
    const t = await page.getTextContent(), str = t.items.map(x => x.str).join(' ');
    if (!str.trim()) return null;   // 글자층이 없어요(그림 PDF)
    const types = typesFrom(str);
    const plan = planLike(str, types); let lb = label(types);
    if (plan && !lb) {   // 40A~40D처럼 숫자가 하나면 '40', 주택형 글자가 없으면 표에 적힌 전용면적의 앞 숫자('29')
      const n = [...new Set(types.map(t => t.replace(/[A-F]$/, '')))], a = [...new Set([...str.matchAll(/전\s*용\s*면\s*적\s*(\d{2,3})\.\d+/g)].map(m => m[1]))];
      lb = types.length ? (n.length === 1 ? n[0] : '') : a.length === 1 ? a[0] : '';
    }
    return { types, label: lb, plan };
  }

  // ---------- 그림 PDF: 색 배지 찾기 ----------
  // 4px 칸으로 줄여 '진한 색' 칸을 이어 붙이고, 속이 꽉 찬 네모(배지) 안의 밝은 글씨만 검게 뽑아 새 그림으로 만들어요.
  function badges(c, max = 8, tall = .25) {
    const W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const B = 4, gw = Math.floor(W / B), gh = Math.floor(H / B), col = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let s = 0; for (let yy = 0; yy < B; yy++) { const i = ((gy * B + yy) * W + gx * B) * 4; for (let xx = 0; xx < B; xx++) { const k = i + xx * 4, mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]); if (mx > 60 && (mx - mn) / mx > .35) s++; } }
      col[gy * gw + gx] = s >= B * B / 2 ? 1 : 0;
    }
    // 배지 안의 흰 글씨 칸은 색 칸이 아니라서 구멍이 돼요. 구멍이 있어도 한 덩어리로 보도록 겉테두리 상자로 봐요.
    const seen = new Uint8Array(gw * gh), found = [], q = new Int32Array(gw * gh);
    for (let s0 = 0; s0 < gw * gh; s0++) {
      if (!col[s0] || seen[s0]) continue;
      let h = 0, t = 0, n = 0, x0 = gw, y0 = gh, x1 = 0, y1 = 0; q[t++] = s0; seen[s0] = 1;
      while (h < t) { const p = q[h++], x = p % gw, y = (p - x) / gw; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const v of [p - 1, p + 1, p - gw, p + gw]) if (v >= 0 && v < gw * gh && !seen[v] && col[v] && Math.abs((v % gw) - x) <= 1) { seen[v] = 1; q[t++] = v; } }
      const bw = (x1 - x0 + 1) * B, bh = (y1 - y0 + 1) * B;
      if (bw < 24 || bh < 20 || bw > W * .3 || bh > H * tall) continue;
      if (n / ((x1 - x0 + 1) * (y1 - y0 + 1)) < .55) continue;   // 꽉 찬 네모만
      found.push({ x: x0 * B, y: y0 * B, w: bw, h: bh, n });
    }
    found.sort((a, b) => b.w * b.h - a.w * a.h);
    const out = [];
    for (const r of found) {
      // 바탕(색)보다 밝은 점 = 글씨
      let sum = 0, cnt = 0;
      for (let y = r.y; y < r.y + r.h; y += 2) for (let x = r.x; x < r.x + r.w; x += 2) { const k = (y * W + x) * 4, mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]); if (mx > 60 && (mx - mn) / mx > .35) { sum += (d[k] + d[k + 1] + d[k + 2]) / 3; cnt++; } }
      if (!cnt) continue; const fillL = sum / cnt;
      const Z = 2, P = 16, o = document.createElement('canvas'); o.width = r.w * Z + P * 2; o.height = r.h * Z + P * 2;
      const g = o.getContext('2d'), im = g.createImageData(o.width, o.height), e = im.data; e.fill(255);
      let ink = 0;
      for (let y = 0; y < r.h * Z; y++) for (let x = 0; x < r.w * Z; x++) {
        const k = ((r.y + (y / Z | 0)) * W + r.x + (x / Z | 0)) * 4, L = (d[k] + d[k + 1] + d[k + 2]) / 3;
        if (L > fillL + 50 && L > 170) { const j = ((y + P) * o.width + x + P) * 4; e[j] = e[j + 1] = e[j + 2] = 0; ink++; }
      }
      const fr = ink / (r.w * r.h * Z * Z);
      if (fr < .03 || fr > .6) continue;   // 글씨가 없거나 거의 다 흰 것(사진 조각)은 빼요
      g.putImageData(im, 0, 0); o.box = r; out.push(o);
      if (out.length >= max) break;
    }
    return out;
  }
  // ---------- 그림 PDF: 평면도처럼 생긴 그림 찾기 ----------
  // 주택형을 못 읽어도(글자 없는 '44', 작은 '14A'), 가로세로로 곧은 검은 벽이 네모나게 모여 있으면 평면도예요.
  // 비스듬한 조감도는 곧은 줄이 짧아서, 사진은 검은 곳이 뭉쳐 있어서 빠져요. 돌려주는 값은 그림 폭에 견준 평면도 크기(0이면 없음)예요.
  function planShape(c) {
    const W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, k = W / 1400;
    const dark = new Uint8Array(W * H), hr = new Uint16Array(W * H), vr = new Uint16Array(W * H);
    for (let i = 0; i < W * H; i++) { const a = d[i * 4], b = d[i * 4 + 1], e = d[i * 4 + 2]; dark[i] = Math.max(a, b, e) < 85 ? 1 : 0; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W;) { if (!dark[y * W + x]) { x++; continue; } let e = x; while (e < W && dark[y * W + e]) e++; for (let q = x; q < e; q++) hr[y * W + q] = e - x; x = e; }
    for (let x = 0; x < W; x++) for (let y = 0; y < H;) { if (!dark[y * W + x]) { y++; continue; } let e = y; while (e < H && dark[e * W + x]) e++; for (let q = y; q < e; q++) vr[q * W + x] = e - y; y = e; }
    const L = 26 * k, t0 = 3 * k, t1 = 26 * k, B = 7, gw = Math.ceil(W / B), gh = Math.ceil(H / B), hz = new Uint16Array(gw * gh), vt = new Uint16Array(gw * gh);
    for (let i = 0; i < W * H; i++) { if (!dark[i]) continue; const x = i % W, g = ((i - x) / W / B | 0) * gw + (x / B | 0); if (hr[i] >= L && vr[i] >= t0 && vr[i] <= t1) hz[g]++; else if (vr[i] >= L && hr[i] >= t0 && hr[i] <= t1) vt[g]++; }
    const seen = new Uint8Array(gw * gh), R = Math.round(56 * k / B) || 1; let best = 0;
    const lum = (x, y) => { const i = (y * W + x) * 4; return Math.min(d[i], d[i + 1], d[i + 2]); };
    for (let s = 0; s < gw * gh; s++) {
      if (seen[s] || hz[s] + vt[s] < 6) continue;
      const q = [s]; seen[s] = 1; let x0 = gw, x1 = 0, y0 = gh, y1 = 0, a = 0, b = 0;
      while (q.length) { const p = q.pop(), x = p % gw, y = (p - x) / gw; a += hz[p]; b += vt[p]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const v = Y * gw + X; if (!seen[v] && hz[v] + vt[v] >= 6) { seen[v] = 1; q.push(v); } } }
      const w = (x1 - x0 + 1) * B, h = (y1 - y0 + 1) * B, f = (a + b) / (w * h), size = Math.sqrt(w * h) / W;
      if (Math.min(w, h) < W * .07 || size < .12 || f < .035 || f > .4 || Math.min(a, b) < Math.max(a, b) * .2) continue;
      // 둘레는 빈 종이여야 하고(사진·조감도 속 검은 줄이 아니라), 안쪽 바닥은 밝아야 해요
      let rn = 0, rw = 0, fn = 0, fl = 0, m = Math.round(14 * k), X0 = x0 * B, Y0 = y0 * B;
      for (let y = Math.max(0, Y0 - m); y < Math.min(H, Y0 + h + m); y += 2) for (let x = Math.max(0, X0 - m); x < Math.min(W, X0 + w + m); x += 2) {
        const inside = x >= X0 && x < X0 + w && y >= Y0 && y < Y0 + h, v = lum(x, y);
        if (!inside) { rn++; if (v > 222) rw++; } else if (!dark[y * W + x]) { fn++; if (v > 130) fl++; }
      }
      if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.shape = MIRIJIP_DEBUG.shape || []).push([X0, Y0, w, h, +f.toFixed(3), +(a / w / h).toFixed(3), +(b / w / h).toFixed(3), +(rw / rn).toFixed(2), +(fl / fn).toFixed(2)]);
      if (!(rw >= rn * .8 && fl >= fn * .8) && !(rw >= rn * .97 && fl >= fn * .4 && f >= .1)) continue;   // 뒤쪽은 짙은 마루를 칠한 평면도(부천대장)
      best = Math.max(best, size);
    }
    return best;
  }
  // 배지 그림들에서 주택형 읽기. 한 단어 전체가 주택형 모양이고 믿음 점수 80 이상일 때만 써요.
  // 배지 OCR 단어 하나가 주택형인지: 앞뒤 구두점은 떼고 봐요('44A.'처럼 읽히는 경우)
  function typeWord(text, confidence) {
    const m = /^(\d{2,3})([A-F])S?$/.exec(String(text || '').trim().replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, ''));
    return m && confidence >= 80 && +m[1] >= 14 && +m[1] <= 200 ? m[1] + m[2] : '';
  }
  // 상자 없이 색 글씨로만 쓴 주택형('46A', 수원당수): 쪽 위쪽 왼편·오른편에서 색 글씨만 검게 뽑아요
  function colorTitle(c) {
    const W = c.width, H = Math.round(c.height * .24), w = Math.round(W * .3), g0 = c.getContext('2d', { willReadFrequently: true }), out = [];
    for (const x0 of [0, W - w]) {
      const im = g0.getImageData(x0, 0, w, H), d = im.data; let n = 0;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), on = mx - mn > 45; if (on) n++; d[i] = d[i + 1] = d[i + 2] = on ? 0 : 255; d[i + 3] = 255; }
      if (n < 60 || n > w * H * .06) continue;   // 색 바탕이 넓으면 글씨만 있는 게 아니에요
      const t = document.createElement('canvas'); t.width = w; t.height = H; t.getContext('2d').putImageData(im, 0, 0);
      const o = document.createElement('canvas'); o.width = w * 2; o.height = H * 2; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, o.width, o.height); o.keep = true; out.push(o);
    }
    return out;
  }
  // 흰 바탕 검은 글씨 그림에서 가장 큰 글자 한 줄만 바짝 잘라 키워요. 배지 안의 작은 글씨('26A 16세대')나 네모 테두리가 섞이면 큰 '26A'도 못 읽어요
  function bigLine(c) {
    const W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, seen = new Uint8Array(W * H), cs = [];
    for (let s = 0; s < W * H; s++) {
      if (seen[s] || d[s * 4] > 128) continue;
      const q = [s]; seen[s] = 1; let x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0;
      while (q.length) { const p = q.pop(), x = p % W, y = (p - x) / W; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const v of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (v >= 0 && v < W * H && !seen[v] && d[v * 4] <= 128) { seen[v] = 1; q.push(v); } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (h >= 22 && h > w * .75 && h < w * 7 && h < H * .6 && n > w * h * .15) cs.push({ x0, x1, y0, y1, h, id: s });
    }
    let best = null;
    for (const a of cs) {
      const row = cs.filter(b => b.h <= a.h * 1.1 && b.h >= a.h * .55 && Math.abs(b.y1 - a.y1) <= a.h * .12).sort((p, q) => p.x0 - q.x0), i = row.indexOf(a), g = [a];
      for (let k = i + 1; k < row.length && row[k].x0 - g[g.length - 1].x1 < a.h * .6; k++) g.push(row[k]);
      if (g.length >= 2 && g.length <= 4 && (i === 0 || a.x0 - row[i - 1].x1 >= a.h * .6) && (!best || a.h > best[0].h * 1.05)) best = g;
    }
    if (!best) return null;
    const x0 = Math.min(...best.map(b => b.x0)) - 3, y0 = Math.min(...best.map(b => b.y0)) - 3, w = Math.max(...best.map(b => b.x1)) + 4 - x0, h = Math.max(...best.map(b => b.y1)) + 4 - y0, z = 56 / h, o = document.createElement('canvas');
    o.width = Math.round(w * z) + 40; o.height = 96; const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high'; g.drawImage(c, x0, y0, w, h, 20, 20, Math.round(w * z), 56); o.keep = true; o.big = true;
    return o;
  }
  // bare: 평면도 쪽인 게 확실하면 글자 없는 숫자('44')도 주택형으로 받아요
  async function readBadges(worker, cans, bare) {
    const types = [];
    if (bare) cans = cans.flatMap(c => [bigLine(c), c].filter(Boolean));
    for (let c of cans) {
      if (types.length && bare) break;
      // 사진 덩어리처럼 큰 후보는 줄여서 읽어요(주택형 배지 그림은 보통 가로 320px 안쪽이라 그대로예요).
      // 큰 그림 OCR은 휴대폰에서 몇 초씩 걸려 평면도 쪽 앞 모음을 늦춰요.
      if (c.width > 320 && !c.keep) { const s = 320 / c.width, o = document.createElement('canvas'); o.width = 320; o.height = Math.round(c.height * s); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); c = o; }
      const { data } = await worker.recognize(c);
      for (const w of data.words || []) {
        const t = typeWord(c.big ? w.text.trim().replace(/^(\d\d)8$/, '$1B') : w.text, w.confidence) ||   // 큰 글자만 자른 그림의 '468'은 46B예요
          (bare && c.big && w.confidence >= 85 && /^\d{2}$/.test(w.text.trim()) && +w.text >= 14 ? w.text.trim() : '');
        if (t && !types.includes(t)) types.push(t);
      }
    }
    return types;
  }
  return { typesFrom, label, planLike, textInfo, badges, planShape, colorTitle, bigLine, readBadges, typeWord };
})();
if (typeof module !== 'undefined') module.exports = MirijipPages;
