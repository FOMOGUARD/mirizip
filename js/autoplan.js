// 미리쏙 자동 분석: 평면도 그림 한 장에서 축척, 벽, 창문·문, 붙박이 설비, 방을 찾아요.
// 모두 브라우저 안에서 계산하고, 글자 읽기(OCR)는 tesseract.js를 써요.
const MirijipAuto = (() => {
  const TESS = {
    workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/',
    logger: m => { if (window.MirissokWait) MirissokWait.ocr(m); }   // 기다리는 화면의 게이지가 실제 진행을 따라가게 (js/wait.js)
  };
  const ROOM_WORDS = ['거실', '주방', '식당', '침실', '안방', '욕실', '드레스룸', '알파룸', '현관', '다용도실', '발코니', '실외기', '실외기실', '팬트리', '창고', '서재', '파우더룸', '화장실', '드레스', '현관창고', '테라스', '세탁실', '복도', '반침', '현관팬트리', '대피공간'];

  // PDF 글자층의 글자가 정확히 방 이름이면 그 이름을, 아니면 null (짐작하지 않아요)
  function exactRoom(str) {
    const t = String(str || '').replace(/\s+/g, '').replace(/[·∙ㆍ]/g, '/').replace(/\(.*$/, ''), m = t.match(/^([가-힣/]+)([1-4]?)$/); if (!m) return null;
    if (/^(주방|거실|안방)\/(식당|침실|주방|거실)$/.test(m[1])) return m[1];
    return ROOM_WORDS.includes(m[1]) ? m[1] + (/^(침실|욕실|발코니)$/.test(m[1]) ? m[2] : '') : null;
  }

  // ---------- 그림 도우미 ----------
  function pixels(canvas) {
    const W = canvas.width, H = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    const gray = new Uint8Array(W * H), mn = new Uint8Array(W * H), sat = new Uint8Array(W * H), warm = new Int16Array(W * H);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      const r = d[j], g = d[j + 1], b = d[j + 2], lo = Math.min(r, g, b), hi = Math.max(r, g, b);
      gray[i] = (r * 299 + g * 587 + b * 114) / 1000; mn[i] = lo; sat[i] = hi - lo; warm[i] = r - b;
    }
    return { W, H, gray, mn, sat, warm };
  }
  // 한 방향으로 길이 2r+1 창을 훑어 모두(all)/하나라도(any) 1이면 1 — 침식·팽창에 써요
  function runs(src, W, H, r, horiz, all) {
    const out = new Uint8Array(W * H), n = 2 * r + 1, L = horiz ? H : W, M = horiz ? W : H;
    for (let a = 0; a < L; a++) {
      let cnt = 0;
      for (let b = -r; b < M + r; b++) {
        const inn = b + r, outb = b - r - 1;
        if (inn >= 0 && inn < M) cnt += src[horiz ? a * W + inn : inn * W + a];
        if (outb >= 0 && outb < M) cnt -= src[horiz ? a * W + outb : outb * W + a];
        if (b >= 0 && b < M) out[horiz ? a * W + b : b * W + a] = all ? (cnt === n ? 1 : 0) : (cnt > 0 ? 1 : 0);
      }
    }
    return out;
  }
  function open(m, W, H, k) {
    const r = (k - 1) >> 1; if (r <= 0) return m;
    m = runs(m, W, H, r, true, true); m = runs(m, W, H, r, false, true);
    m = runs(m, W, H, r, true, false); return runs(m, W, H, r, false, false);
  }
  function close(m, W, H, k) {
    const r = (k - 1) >> 1; if (r <= 0) return m;
    m = runs(m, W, H, r, true, false); m = runs(m, W, H, r, false, false);
    m = runs(m, W, H, r, true, true); return runs(m, W, H, r, false, true);
  }
  // 연결된 덩어리 찾기 (4방향)
  function components(m, W, H) {
    const lab = new Int32Array(W * H), comps = [], st = new Int32Array(W * H);
    for (let s = 0; s < m.length; s++) {
      if (!m[s] || lab[s]) continue;
      const id = comps.length + 1; let sp = 0, n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      st[sp++] = s; lab[s] = id;
      while (sp) {
        const p = st[--sp], x = p % W, y = (p - x) / W; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = id; st[sp++] = p - 1; }
        if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = id; st[sp++] = p + 1; }
        if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = id; st[sp++] = p - W; }
        if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = id; st[sp++] = p + W; }
      }
      comps.push({ id, n, x0, y0, x1: x1 + 1, y1: y1 + 1 });
    }
    return { lab, comps };
  }
  function rects(mask, W, H, minArea = 6) {
    const used = new Uint8Array(W * H), out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
      const i = y * W + x;
      if (mask[i] && !used[i]) {
        let x2 = x; while (x2 < W && mask[y * W + x2] && !used[y * W + x2]) x2++;
        let y2 = y + 1;
        grow: for (; y2 < H; y2++) for (let k = x; k < x2; k++) if (!mask[y2 * W + k] || used[y2 * W + k]) break grow;
        for (let yy = y; yy < y2; yy++) used.fill(1, yy * W + x, yy * W + x2);
        if ((x2 - x) * (y2 - y) >= minArea) out.push([x, y, x2, y2]);
        x = x2;
      } else x++;
    }
    return out;
  }

  // 벽을 직사각형으로 나누기. 줄마다 훑는 rects는 가장자리가 울퉁불퉁하거나 살짝 기운 벽을 가는 조각으로 쪼개서 통째로 잃어요
  // (장항 21A·성남금토 실측). 잃는 벽이 1.5%를 넘으면 가장 큰 직사각형부터 떼어 내는 방법으로 바꿔요.
  function wallRects(mask, W, H, minT) {
    let all = 0; for (let i = 0; i < mask.length; i++) all += mask[i];
    const ok = r => Math.min(r[2] - r[0], r[3] - r[1]) >= minT, sum = q => q.reduce((a, r) => a + (r[2] - r[0]) * (r[3] - r[1]), 0);
    const quick = rects(mask, W, H).filter(ok); if (sum(quick) > all * .985) return quick;
    const res = [], { lab, comps } = components(mask, W, H);
    for (const c of comps) {
      const w = c.x1 - c.x0, h = c.y1 - c.y0, m = new Uint8Array(w * h); let left = c.n; if (Math.min(w, h) < minT) continue;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = lab[(y + c.y0) * W + x + c.x0] === c.id ? 1 : 0;
      const col = new Int32Array(w + 1), st = new Int32Array(w + 1);
      for (let n = 0; n < 160 && left > 0; n++) {
        let best = 0, B = null; col.fill(0);
        for (let y = 0; y < h; y++) {
          let top = 0;
          for (let x = 0; x <= w; x++) {
            const v = x < w ? (m[y * w + x] ? ++col[x] : (col[x] = 0)) : 0;
            while (top && col[st[top - 1]] >= v) { const q = col[st[--top]], a0 = top ? st[top - 1] + 1 : 0, a = q * (x - a0); if (a > best && q >= minT && x - a0 >= minT) { best = a; B = [a0, y - q + 1, x, y + 1]; } }
            st[top++] = x;
          }
        }
        if (!B || best < minT * minT * 2) break;
        for (let y = B[1]; y < B[3]; y++) m.fill(0, y * w + B[0], y * w + B[2]);
        left -= best; res.push([B[0] + c.x0, B[1] + c.y0, B[2] + c.x0, B[3] + c.y0]);
      }
    }
    return sum(res) > sum(quick) ? res : quick;
  }

  // ---------- 1. 축척: 치수 숫자를 읽고 양쪽 눈금 사이 거리와 맞춰요 ----------
  let tessWorker = null;
  async function worker(lang) {
    if (!window.Tesseract) throw new Error('글자를 읽는 데 필요한 파일을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
    if (tessWorker && tessWorker.lang === lang) return tessWorker.w;
    if (tessWorker) await tessWorker.w.terminate();
    const w = await Tesseract.createWorker(lang, 1, { ...TESS, langPath: TESS.langPath + lang + '@1.0.0/4.0.0_best_int' });
    tessWorker = { lang, w }; return w;
  }
  function findTick(P, x, cy, th, dir, limit, dark = 120, tick = 1.4) {
    // x에서 dir 방향으로 가며, 세로로 길게(글자 키의 2배 이상) 이어진 어두운 선을 찾아요
    // (dark·tick은 이미지용 조절값: 흐린 그림은 눈금이 회색이고 짧아 보여요. PDF는 기본값 그대로예요)
    const { W, H, gray } = P, need = Math.max(6, th * tick), y0 = Math.max(0, Math.round(cy - th * 4)), y1 = Math.min(H - 1, Math.round(cy + th * 4));
    for (let k = 0; k < limit; k++) {
      const xx = Math.round(x + dir * k); if (xx < 0 || xx >= W) return null;
      let run = 0, best = 0;
      for (let y = y0; y <= y1; y++) { if (gray[y * W + xx] < dark) { run++; if (run > best) best = run; } else run = 0; }
      if (best >= need) {
        let e = xx; while (e + dir >= 0 && e + dir < W && colDark(P, e + dir, y0, y1, dark) >= need) e += dir;
        return (xx + e) / 2;
      }
    }
    return null;
  }
  // 벽 두께만큼 굵게 칠한 눈금: 숫자 높이를 지나는 진한 기둥(글자 키의 1.6~8배)의 안쪽 모서리를 찾아요
  function fatTick(P, x, cy, th, dir, limit) {
    const { W, H, gray } = P, y = Math.round(cy), run = xx => { let a = y, b = y; if (gray[y * W + xx] >= 110) return 0; while (a > 0 && gray[(a - 1) * W + xx] < 110 && y - a < th * 9) a--; while (b < H - 1 && gray[(b + 1) * W + xx] < 110 && b - y < th * 9) b++; return b - a + 1; };
    for (let k = 0; k < limit; k++) {
      const xx = Math.round(x + dir * k); if (xx < 0 || xx >= W) return null;
      const h = run(xx); if (h < th * 1.6) continue; if (h > th * 8) return null;
      let e = xx; while (e + dir >= 0 && e + dir < W && run(e + dir) >= th * 1.6) e += dir;
      const w = Math.abs(e - xx) + 1; return w >= Math.max(4, th * .25) && w < h ? { at: dir < 0 ? xx + 1 : xx, w } : null;
    }
    return null;
  }
  function colDark(P, x, y0, y1, dark = 120) {
    let run = 0, best = 0;
    for (let y = y0; y <= y1; y++) { if (P.gray[y * P.W + x] < dark) { run++; if (run > best) best = run; } else run = 0; }
    return best;
  }
  // 누른 곳(qx,qy) 둘레의 글자(숫자) 묶음의 좌우 끝 [x0,x1]. 글자가 없으면 null. (흐린 그림의 글자는 회색이라 dark를 눈금보다 밝게 써요)
  // 치수선처럼 가로로 길게 이어진 줄은 글자로 보지 않아요(줄이 글자를 지나가도 글자 끝에서 멈춰요).
  function textSpan(Q, qx, qy, base, dark) {
    const { W, H, gray } = Q, hb = Math.max(6, Math.round(16 * base) + 4), G = Math.max(3, Math.round(6 * base)), win = Math.round(60 * base) + 20;
    const y0 = Math.max(0, Math.round(qy - hb)), y1 = Math.min(H - 1, Math.round(qy + hb)), cx = Math.round(qx);
    if (cx < 0 || cx >= W) return null;
    const line = new Uint8Array(y1 - y0 + 1);
    for (let y = y0; y <= y1; y++) { let d = 0, n = 0; for (let xx = Math.max(0, cx - win); xx <= Math.min(W - 1, cx + win); xx++) { n++; if (gray[y * W + xx] < dark) d++; } line[y - y0] = d > n * .5 ? 1 : 0; }
    const texty = xx => { if (xx < 0 || xx >= W) return false; for (let y = y0; y <= y1; y++) if (!line[y - y0] && gray[y * W + xx] < dark) return true; return false; };
    let s = -1; for (let d = 0; d <= G * 2 && s < 0; d++) { if (texty(cx - d)) s = cx - d; else if (texty(cx + d)) s = cx + d; }
    if (s < 0) return null;
    let a = s, b = s;
    for (;;) { let k = 1; while (k <= G && !texty(a - k)) k++; if (k > G) break; a -= k; if (s - a > win * 2) return null; }
    for (;;) { let k = 1; while (k <= G && !texty(b + k)) k++; if (k > G) break; b += k; if (b - s > win * 2) return null; }
    return [a, b];
  }
  // 숫자를 못 읽었을 때: 이용자가 치수 숫자 근처를 누르면 그 치수선의 양 끝 눈금을 찾아요.
  // 가로 치수를 먼저 보고, 없으면 세로 치수(그림을 돌려서)를 봐요. 돌려준 값은 P 좌표의 두 점이에요.
  // opt.skipText(이미지용): 누른 곳의 숫자 글자를 먼저 건너뛰고 그 바깥에서 눈금을 찾아요.
  // 작은 그림에서는 숫자 획(예: 3720의 0)이 눈금처럼 보여서 구간을 절반으로 잡는 일이 있었어요.
  // 또 숫자는 구간 가운데에 쓰이니, 찾은 두 눈금의 가운데에서 숫자가 많이 벗어나면 믿지 않아요(직접 두 점을 누르게 해요).
  function snapDim(P, x, y, opt = {}) {
    const base = Math.max(P.W, P.H) / 2000;
    const tryOn = (Q, qx, qy) => {
      const lim = Math.round(Math.max(Q.W, Q.H) * .45);
      let sx0 = qx, sx1 = qx, tc = null;
      if (opt.skipText) { const t = textSpan(Q, qx, qy, base, Math.min(230, (opt.dark || 120) + 40)); if (t) { sx0 = t[0] - 1; sx1 = t[1] + 1; tc = (t[0] + t[1]) / 2; } }
      for (const t of [30, 22, 16, 12, 9, 7, 5]) {
        const th = Math.max(3, t * base);
        const L = findTick(Q, sx0, qy, th, -1, lim, opt.dark), R = findTick(Q, sx1, qy, th, 1, lim, opt.dark);
        if (L == null || R == null || !(R - L > th * 3 && R - L < Q.W * .8)) continue;
        if (opt.skipText && Math.abs((tc == null ? qx : tc) - (L + R) / 2) > (R - L) * .12) continue;
        return { L, R, th };
      }
      return null;
    };
    const h = tryOn(P, x, y);
    if (h) return [[h.L, y], [h.R, y]];
    if (!P.T) {   // 가로세로를 바꾼 그림
      const T = new Uint8Array(P.W * P.H);
      for (let yy = 0; yy < P.H; yy++) for (let xx = 0; xx < P.W; xx++) T[xx * P.H + yy] = P.gray[yy * P.W + xx];
      P.T = { W: P.H, H: P.W, gray: T };
    }
    const v = tryOn(P.T, y, x);
    return v ? [[x, v.L], [x, v.R]] : null;
  }
  // ---------- 이미지 전용: 누른 숫자의 방향에 맞는 구간 고르기 ----------
  // 2026-12-15 QA: 페이지 전체 JPG에서 아래 치수 3720을 누르면 가로 구간 대신 세로 구간이 잡히는 일이 있었어요.
  // snapDim은 '누른 점'에서 가로를 먼저 보고, 못 찾으면 그냥 세로를 봐요. 숫자보다 조금 위(벽과 숫자 사이)를 누르면
  // 가로 눈금 높이에서 벗어나 가로를 못 찾고, 벽 아래 끝~숫자 윗부분을 세로 구간으로 잡았어요.
  // 그래서 이미지는 먼저 누른 곳 가까이의 숫자 글자 덩어리를 찾아 그 '모양'으로 방향을 정해요:
  // 가로로 긴 덩어리(아래·위에 가로로 적힌 숫자) → 가로 구간만, 세로로 긴 덩어리(옆에 세로로 적힌 숫자) → 세로 구간만.
  // 눈금은 누른 점이 아니라 숫자 덩어리의 가운데 높이에서 찾아요. 방향이 확실하지 않으면 후보만 돌려주고 확정하지 않아요.
  // 누른 곳(qx,qy) 가까이의 글자 덩어리 [x0,y0,x1,y1] (Q 좌표, 끝 포함). 없으면 null.
  function textBlob(Q, qx, qy, base, dark) {
    const { W, H, gray } = Q, win = Math.round(90 * base) + 30, reach = Math.round(35 * base) + 12, gmax = Math.round(40 * base) + 10;
    const X0 = Math.max(0, Math.round(qx - win)), Y0 = Math.max(0, Math.round(qy - win)), X1 = Math.min(W - 1, Math.round(qx + win)), Y1 = Math.min(H - 1, Math.round(qy + win));
    const w = X1 - X0 + 1, h = Y1 - Y0 + 1; if (w < 3 || h < 3) return null;
    const lab = new Int32Array(w * h), st = new Int32Array(w * h), comps = [];
    for (let s0 = 0; s0 < w * h; s0++) {
      if (lab[s0] || gray[(Y0 + ((s0 / w) | 0)) * W + X0 + (s0 % w)] >= dark) continue;
      let sp = 0, n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, edge = false; const id = comps.length + 1;
      lab[s0] = id; st[sp++] = s0;
      while (sp) {
        const p = st[--sp], x = p % w, y = (p - x) / w; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx; if (!lab[j] && gray[(Y0 + yy) * W + X0 + xx] < dark) { lab[j] = id; st[sp++] = j; }
        }
      }
      // 글자 한 자 크기만 남겨요: 벽·치수선·눈금처럼 길거나 큰 것, 창 밖으로 이어진 것, 점 같은 티끌은 빼요
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      comps.push({ x0: X0 + x0, y0: Y0 + y0, x1: X0 + x1, y1: Y0 + y1, n, glyph: !edge && n >= 4 && bw <= gmax && bh <= gmax && Math.max(bw, bh) >= 3 && Math.max(bw, bh) <= Math.min(bw, bh) * 6 });
    }
    const gs = comps.filter(c => c.glyph); if (!gs.length) return null;
    const dist = c => Math.hypot(Math.max(0, c.x0 - qx, qx - c.x1), Math.max(0, c.y0 - qy, qy - c.y1));
    const seed = gs.reduce((a, b) => dist(a) <= dist(b) ? a : b);
    if (dist(seed) > reach) return null;
    // 이웃한 글자를 이어요: 글자 사이 틈이 글자 크기보다 작고, 같은 줄(가로든 세로든)에 놓인 것만
    const B = [seed.x0, seed.y0, seed.x1, seed.y1], inB = new Set([seed]); let n = 1;
    const ch = Math.max(seed.x1 - seed.x0, seed.y1 - seed.y0) + 1;
    for (let grew = true; grew;) {
      grew = false;
      for (const c of gs) {
        if (inB.has(c)) continue;
        const gx = Math.max(0, c.x0 - B[2], B[0] - c.x1), gy = Math.max(0, c.y0 - B[3], B[1] - c.y1);
        const ox = Math.min(c.x1, B[2]) - Math.max(c.x0, B[0]), oy = Math.min(c.y1, B[3]) - Math.max(c.y0, B[1]);
        const sameRow = gy === 0 && oy >= Math.min(c.y1 - c.y0, B[3] - B[1]) * .4, sameCol = gx === 0 && ox >= Math.min(c.x1 - c.x0, B[2] - B[0]) * .4;
        if (!((sameRow && gx <= ch * .8) || (sameCol && gy <= ch * .8))) continue;
        if (Math.max(c.x1 - c.x0, c.y1 - c.y0) + 1 > ch * 2.2) continue;
        inB.add(c); n++; grew = true;
        B[0] = Math.min(B[0], c.x0); B[1] = Math.min(B[1], c.y0); B[2] = Math.max(B[2], c.x1); B[3] = Math.max(B[3], c.y1);
      }
    }
    return { box: B, n };
  }
  // 이미지에서 숫자를 눌렀을 때 고를 구간 후보. 돌려주는 값:
  // { dir: 'h'|'v'|null (숫자 모양으로 본 방향), text: 숫자 덩어리 상자, cands: [{dir, pts:[[x,y],[x,y]], len}] (방향이 맞는 것 먼저), sure }
  // sure가 false면 구간을 확정하지 말고 이용자에게 후보를 보여 주며 다시 골라 달라고 해요.
  function snapPick(P, x, y, opt = {}) {
    const base = Math.max(P.W, P.H) / 2000, dark = opt.dark || 160, tdark = Math.min(230, dark + 40);
    if (!P.T) {
      const T = new Uint8Array(P.W * P.H);
      for (let yy = 0; yy < P.H; yy++) for (let xx = 0; xx < P.W; xx++) T[xx * P.H + yy] = P.gray[yy * P.W + xx];
      P.T = { W: P.H, H: P.W, gray: T };
    }
    const t = textBlob(P, x, y, base, tdark);
    if (!t) return { dir: null, text: null, cands: [], sure: false };
    const [bx0, by0, bx1, by1] = t.box, tw = bx1 - bx0 + 1, th0 = by1 - by0 + 1, cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
    const dir = tw >= th0 * 1.4 ? 'h' : th0 >= tw * 1.4 ? 'v' : null;
    // Q에서 (qy 줄의) 글자 [s0,s1] 바깥 양쪽 눈금. 숫자는 두 눈금 가운데쯤에 있고, 글자보다 구간이 길어야 해요.
    const along = (Q, s0, s1, qy, tlen) => {
      const lim = Math.round(Math.max(Q.W, Q.H) * .45), mid = (s0 + s1) / 2;
      for (const k of [30, 22, 16, 12, 9, 7, 5]) {
        const th = Math.max(3, k * base);
        const L = findTick(Q, s0 - 1, qy, th, -1, lim, dark), R = findTick(Q, s1 + 1, qy, th, 1, lim, dark);
        if (L == null || R == null || !(R - L > th * 3 && R - L < Q.W * .8)) continue;
        if (R - L < tlen * 1.3 || Math.abs(mid - (L + R) / 2) > (R - L) * .12) continue;
        return { L, R };
      }
      return null;
    };
    const cands = [];
    const h = along(P, bx0, bx1, cy, tw); if (h) cands.push({ dir: 'h', pts: [[h.L, cy], [h.R, cy]], len: h.R - h.L });
    const v = along(P.T, by0, by1, cx, th0); if (v) cands.push({ dir: 'v', pts: [[cx, v.L], [cx, v.R]], len: v.R - v.L });
    if (dir === 'v') cands.reverse();
    return { dir, text: t.box, cands, sure: !!dir && cands.length > 0 && cands[0].dir === dir };
  }
  // 누른 치수 숫자 덩어리(box: hi 좌표 [x0,y0,x1,y1])만 잘라 숫자를 읽어요. 확인 문구에 미리 채우는 데 써요.
  // 못 읽거나 믿기 어려우면 0을 돌려주고, 그땐 이용자가 직접 입력해요.
  async function readDimNumber(hi, box) {
    if (!box) return 0;
    const [x0, y0, x1, y1] = box, bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const pad = Math.max(4, Math.round(Math.min(bw, bh) * .7));
    const cx0 = Math.max(0, x0 - pad), cy0 = Math.max(0, y0 - pad);
    const cw = Math.min(hi.width - cx0, bw + pad * 2), ch = Math.min(hi.height - cy0, bh + pad * 2);
    if (cw < 8 || ch < 8) return 0;
    const vert = bh > bw * 1.4;   // 세로로 적힌 숫자는 돌려서 읽어요
    const sc = Math.max(2, Math.min(10, 220 / Math.min(cw, ch)));
    const w = await worker('eng');
    // 영역을 어떻게 골랐느냐에 따라 숫자 크기가 달라져 한 가지 방식만으로는 못 읽는 경우가 있어요(라이브 QA).
    // 흑백 기준과 읽기 방식을 바꿔 몇 번 읽고, 같은 숫자가 두 번 나오면 믿어요.
    const votes = {};
    for (const [thr, psm] of [[200, '7'], [160, '7'], [200, '6'], [230, '7']]) {
      const c = document.createElement('canvas');
      c.width = Math.round((vert ? ch : cw) * sc); c.height = Math.round((vert ? cw : ch) * sc);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = true;
      if (vert) { g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(hi, cx0, cy0, cw, ch, 0, 0, cw * sc, ch * sc); }
      else g.drawImage(hi, cx0, cy0, cw, ch, 0, 0, cw * sc, ch * sc);
      // 흐린 회색 숫자는 그대로 읽으면 실패해요(실측). 흑백으로 바꿔서 읽어요.
      const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 < thr ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      g.putImageData(im, 0, 0);
      await w.setParameters({ tessedit_char_whitelist: '0123456789,', tessedit_pageseg_mode: psm });
      const { data } = await w.recognize(c);
      for (const wd of data.words || []) {
        const t = wd.text.replace(/,/g, ''); if (!/^\d{3,5}$/.test(t)) continue;
        const v = +t; if (v < 500 || v > 20000) continue;
        const e = votes[v] || (votes[v] = { n: 0, conf: 0 }); e.n++; e.conf = Math.max(e.conf, wd.confidence);
      }
      const top = Object.entries(votes).sort((a, b) => b[1].n - a[1].n || b[1].conf - a[1].conf)[0];
      if (top && (top[1].conf >= 75 || (top[1].n >= 2 && top[1].conf >= 45))) return +top[0];
    }
    const top = Object.entries(votes).sort((a, b) => b[1].n - a[1].n || b[1].conf - a[1].conf)[0];
    return top && top[1].conf >= 60 ? +top[0] : 0;
  }
  async function readScale(hi, onStep, opt = {}) {
    onStep && onStep('도면의 치수 숫자를 읽는 중이에요');
    const w = await worker('eng');
    await w.setParameters({ tessedit_char_whitelist: '0123456789,()', tessedit_pageseg_mode: '11' });
    const { data } = await w.recognize(hi);
    const P = pixels(hi), fats = []; let cands = [];
    if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.dimWords = MIRIJIP_DEBUG.dimWords || []).push([hi.width, hi.height, (data.words || []).map(q => q.text + ':' + Math.round(q.confidence) + '@' + q.bbox.x0 + ',' + q.bbox.y0 + ',' + (q.bbox.y1 - q.bbox.y0)).join(' ')]);
    let nums = 0;   // 읽은 치수 숫자 개수 (눈금을 찾았든 못 찾았든) — 실패 이유 안내에 써요
    for (const wd of data.words || []) {
      const t = wd.text.replace(/[()]/g, ''); if (!/^\d{1,2},\d{3}$|^\d{3,5}$/.test(t)) continue;
      const v = +t.replace(',', ''); if (v < 500 || v > 20000 || wd.confidence < 55) continue;
      nums++;
      const b = wd.bbox, bw = b.x1 - b.x0, th = b.y1 - b.y0; if (bw < th) continue;
      const cy = (b.y0 + b.y1) / 2, lim = Math.max(200, th * 60);
      const L = findTick(P, b.x0 - 2, cy, th, -1, lim, opt.dark, opt.tick), R = findTick(P, b.x1 + 2, cy, th, 1, lim, opt.dark, opt.tick);
      const fl = fatTick(P, b.x0 - 2, cy, th, -1, lim), fr = fatTick(P, b.x1 + 2, cy, th, 1, lim);
      if (fl && fr && fr.at - fl.at >= th * 4) fats.push({ v, px: fr.at - fl.at, mid: fr.at - fl.at + (fl.w + fr.w) / 2, k: v / (fr.at - fl.at), paren: wd.text.includes('('), L: fl.at, R: fr.at, cy });
      if (L == null || R == null) continue;
      const px = R - L; if (px < th * 4) continue;
      cands.push({ v, px, k: v / px, paren: wd.text.includes('('), L, R, cy });
    }
    // 눈금을 벽 두께만큼 굵게 그린 도면 중에는 숫자가 벽 안쪽끼리의 거리인 것(오산세교 A5)과 벽 가운데끼리의 거리인 것(성남금토)이 있어요.
    // 굵은 눈금끼리 두 가지로 다 재 보고, 안쪽으로 잰 값들이 서로 뚜렷하게 더 잘 맞을 때만 안쪽으로 재요
    if (fats.length >= 3) {
      const spread = f => { const a = fats.map(f).sort((a, b) => a - b), m = a[a.length >> 1]; return a.reduce((q, v) => q + Math.min(.1, Math.abs(v / m - 1)), 0) / a.length; };
      const si = spread(c => c.k), sc = spread(c => c.v / c.mid);
      if (si < .012 && sc > .01 && si < sc * .5) cands = fats;
    }
    if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.dims = MIRIJIP_DEBUG.dims || []).push(cands.map(c => [c.v, Math.round(c.L), Math.round(c.R), +c.px.toFixed(1), +c.k.toFixed(2), cands === fats]));
    const ks = cands.map(c => c.k).sort((a, b) => a - b), med = ks[ks.length >> 1];
    const good = cands.filter(c => Math.abs(c.k / med - 1) < .03);
    if (good.length < 2) return { ok: false, cands, nums };
    const sumV = good.reduce((s, c) => s + c.v, 0), sumP = good.reduce((s, c) => s + c.px, 0);
    // 치수선이 있는 범위 = 평면도가 있는 곳
    const region = [Math.min(...good.map(c => c.L)), Math.min(...good.map(c => c.cy)), Math.max(...good.map(c => c.R)), Math.max(...good.map(c => c.cy))];
    return { ok: true, mmPerPx: sumV / sumP, used: good.length, cands, region, nums };
  }

  // ---------- 2. 벽 ----------
  function walls(P, thr = 60, k = 7, gap = 40, minLen = 0) {
    const { W, H, gray } = P; let m = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) m[i] = gray[i] < thr ? 1 : 0;
    m = close(open(m, W, H, k), W, H, 5);   // 줄무늬처럼 갈라진 벽 틈은 메워요
    // 집 밖의 작은 조각(치수선 눈금 등)은 지워요
    const { lab, comps } = components(m, W, H);
    if (comps.length) {
      // 가장 큰 벽 덩어리에서 시작해, 가까이 붙은 큰 덩어리만 이어서 집으로 봐요
      // (페이지의 다른 그림, 예를 들어 단지 조감도나 입체 그림은 멀리 떨어져 있어서 빠져요)
      const big = comps.reduce((a, b) => a.n > b.n ? a : b), pad = Math.max(W, H) * .006;
      let X0 = big.x0, Y0 = big.y0, X1 = big.x1, Y1 = big.y1, grew = true;
      const used = new Set([big.id]);
      while (grew) {
        grew = false;
        for (const c of comps) {
          if (used.has(c.id) || c.n < big.n * .03) continue;
          if (c.x0 < X1 + gap && c.x1 > X0 - gap && c.y0 < Y1 + gap && c.y1 > Y0 - gap) {
            used.add(c.id); grew = true;
            X0 = Math.min(X0, c.x0); Y0 = Math.min(Y0, c.y0); X1 = Math.max(X1, c.x1); Y1 = Math.max(Y1, c.y1);
          }
        }
      }
      const keep = new Uint8Array(comps.length + 1);
      for (const c of comps) keep[c.id] = (c.n >= big.n * .002 && (Math.max(c.x1 - c.x0, c.y1 - c.y0) >= minLen || Math.min(c.x0 - X0, c.y0 - Y0, X1 - c.x1, Y1 - c.y1) < minLen) && c.x0 > X0 - pad && c.x1 < X1 + pad && c.y0 > Y0 - pad && c.y1 < Y1 + pad) ? 1 : 0;
      for (let i = 0; i < m.length; i++) if (m[i] && !keep[lab[i]]) m[i] = 0;
    }
    // 큰 방 이름의 굵은 획('실'의 세로 획, 숫자 1)이 벽으로 남기도 해요: 홀로 선 짧고 가는 조각인데 둘레에 하얀 글자 테두리가 있으면 지워요
    if (minLen) {
      const q = components(m, W, H);
      for (const c of q.comps) {
        const w = c.x1 - c.x0, h = c.y1 - c.y0; if (Math.max(w, h) > minLen * 1.7 || Math.min(w, h) > minLen * .4) continue;
        const around = g => { const l = [], add = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) l.push(P.mn[y * W + x]); }; for (let x = c.x0; x < c.x1; x++) { add(x, c.y0 - g); add(x, c.y1 - 1 + g); } for (let y = c.y0; y < c.y1; y++) { add(c.x0 - g, y); add(c.x1 - 1 + g, y); } return l.sort((a, b) => a - b); }, at = (l, q) => l[(l.length * q) | 0] || 0;
        const ring = Math.max(...[3, 5, 7].map(g => at(around(g), .2))), far = at(around(Math.round(minLen * .3)), .5);   // 한쪽만 하얀 것(흰 장·흰 문 옆의 벽)은 글자가 아니에요
        if (ring > 228 && ring > far + 8) for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (q.lab[y * W + x] === c.id) m[y * W + x] = 0;
      }
    }
    return m;
  }
  function bbox(m, W, H) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < x0 ? null : [x0, y0, x1 + 1, y1 + 1];
  }
  // 집 바깥: 그림 가장자리에서 하얀 바탕을 따라 채워요
  function outside(P, wall) {
    const { W, H, mn, sat } = P, o = new Uint8Array(W * H), st = new Int32Array(W * H); let sp = 0;
    const ok = i => !o[i] && !wall[i] && mn[i] >= 243 && sat[i] <= 8;
    const push = i => { if (ok(i)) { o[i] = 1; st[sp++] = i; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (sp) {
      const p = st[--sp], x = p % W;
      if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W);
    }
    return o;
  }

  // 현관문이 집 밖으로 열리는 도면: 문이 그리는 호 안쪽의 하얀 종이는 바깥이에요. 그 자리를 돌려주고 바깥으로 칠해요
  function doorPockets(P, wall, out, mmPerPx) {
    const { W, H, mn, sat } = P, px = mm => mm / mmPerPx, m = new Uint8Array(W * H), res = []; for (let i = 0; i < m.length; i++) m[i] = !out[i] && !wall[i] && mn[i] >= 243 && sat[i] <= 8 ? 1 : 0;
    const { lab, comps } = components(m, W, H), g = Math.max(2, Math.round(px(130)));
    for (const c of comps) {
      const w = (c.x1 - c.x0) * mmPerPx, h = (c.y1 - c.y0) * mmPerPx, f = c.n / ((c.x1 - c.x0) * (c.y1 - c.y0));
      if (Math.min(w, h) < 550 || Math.max(w, h) > 1400 || f < .55 || f > .95) continue;   // 사분원은 사각형의 약 79%예요
      let n = 0, o = 0;
      const ray = (x, y, dx, dy) => { n++; while (x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1 && lab[y * W + x] !== c.id) { x += -dx; y += -dy; } for (let t = 1; t < g; t++) { const X = x + dx * t, Y = y + dy * t; if (X < 0 || Y < 0 || X >= W || Y >= H || out[Y * W + X]) { o++; break; } } };
      for (let x = c.x0; x < c.x1; x += 2) { ray(x, c.y0, 0, -1); ray(x, c.y1 - 1, 0, 1); } for (let y = c.y0; y < c.y1; y += 2) { ray(c.x0, y, -1, 0); ray(c.x1 - 1, y, 1, 0); }
      if (o < n * .55) continue;
      for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (lab[y * W + x] === c.id) out[y * W + x] = 1;
      res.push([c.x0, c.y0, c.x1, c.y1]);
    }
    return res;
  }
  // ---------- 3. 창문과 문: 같은 줄에 놓인 두 벽 사이의 틈 ----------
  function openings(P, wall, out, mmPerPx) {
    const { W, H } = P, found = [], mm = v => v * mmPerPx, dbg = typeof window !== 'undefined' && window.MIRIJIP_DEBUG ? (window.MIRIJIP_DEBUG.opens = []) : null;
    const rs = rects(wall, W, H, 20).filter(r => Math.min(r[2] - r[0], r[3] - r[1]) * mmPerPx >= 60);
    const isOut = (x, y) => x < 0 || y < 0 || x >= W || y >= H || out[(y | 0) * W + (x | 0)];
    const wallFrac = (x0, y0, x1, y1) => { let c = 0, n = 0; for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { n++; c += wall[y * W + x]; } return n ? c / n : 0; };
    for (const r of rs) {
      const w = r[2] - r[0], h = r[3] - r[1];
      if (Math.max(w, h) * mmPerPx < 150) continue;
      const ors = Math.max(w, h) < Math.min(w, h) * 2 || Math.max(w, h) * mmPerPx < 600 ? [true, false] : [w >= h];
      for (const horiz of ors) for (const dir of [1, -1]) {
        // 벽 끝 단면에서 실제 벽 두께(띠)를 다시 재요 (잘게 쪼개진 조각이어도 괜찮게)
        const e = dir > 0 ? (horiz ? r[2] - 1 : r[3] - 1) : (horiz ? r[0] : r[1]);
        const c0 = Math.round(horiz ? (r[1] + r[3] - 1) / 2 : (r[0] + r[2] - 1) / 2);
        const at = (along, across) => horiz ? wall[across * W + along] : wall[along * W + across];
        let a0 = c0, a1 = c0;
        while (a0 - 1 >= 0 && at(e, a0 - 1)) a0--;
        while (a1 + 1 < (horiz ? H : W) && at(e, a1 + 1)) a1++;
        a1++;
        // 방 이름 글자의 하얀 테두리가 벽 끝을 갉아 얇아졌으면(오산세교2 85A 욕실1), 조금 안쪽의 온전한 벽 두께로 재요
        if ((a1 - a0) * mmPerPx < 100 && (a1 - a0) * mmPerPx >= 50) {
          const seen = {}; let n = 0;
          for (let k = 2; k * mmPerPx < 450; k++) { const E = e - dir * k; if (E < 0 || E >= (horiz ? W : H) || !at(E, c0)) break; let p = c0, q = c0; while (p > 0 && at(E, p - 1)) p--; while (q + 1 < (horiz ? H : W) && at(E, q + 1)) q++; n++; const T = (q + 1 - p) * mmPerPx; if (T >= 100 && T <= 260) { const K = p + ',' + (q + 1); seen[K] = (seen[K] || 0) + 1; } }
          const b = Object.keys(seen).sort((x, y) => seen[y] - seen[x])[0]; if (b && seen[b] >= 4) [a0, a1] = b.split(',').map(Number);
        }
        const t = a1 - a0;
        // 바깥벽은 도면에서 45cm 넘게 두껍게 그려지기도 해요(의정부고산 외벽 453mm 실측: 상한 450에 3mm 걸려
        // 거실·침실 창 틈을 못 찾아 벽 닫힘 경고가 떴어요). 56cm까지는 벽 끝으로 봐요.
        if (t * mmPerPx < 75 || t * mmPerPx > 560) { if (dbg) dbg.push([r, horiz, dir, 'thick', Math.round(t * mmPerPx)]); continue; }
        let s = e + dir, g = 0, hit = false;
        const maxG = 4600 / mmPerPx, inner0 = a0 + 1, inner1 = a1 - 1;
        // 벽 조각이 잘게 나뉘어 끝에 작은 부스러기가 남았으면, 그 부스러기까지 벽으로 보고 넘어가요
        // (옆으로 꺾이는 벽에 닿은 거면 넘지 않아요: 그건 틈이 아니라 모서리예요)
        const AX = horiz ? H : W, side = (s2, a) => a >= 0 && a < AX && at(s2, a);
        // 창 바로 옆에서 벽이 꺾여 집 안으로 들어가는 모서리(수원당수 55B 알파룸 창): 꺾인 벽 두께만 지나면 바로 창이에요. 창틀 선이 뚜렷할 때만 써요
        const ends = (s2) => { let k = 0; while (k * mmPerPx < 320 && s2 + dir * k >= 0 && s2 + dir * k < (horiz ? W : H)) { let c = 0; for (let a = inner0; a < inner1; a++) c += at(s2 + dir * k, a); if (c < (inner1 - inner0) * .3) return true; k++; } return false; };
        let corner = false, turned = false;
        for (let k = 0; k < 300 / mmPerPx && s >= 0 && s < (horiz ? W : H); k++, s += dir) {
          let c = 0; for (let a = inner0; a < inner1; a++) c += at(s, a);
          if (c < (inner1 - inner0) * .6 && !(c > 0 && k < 3)) break;   // 가장자리 1~2px 흐린 벽 끝도 벽으로 봐요
          if (side(s, a0 - 3) || side(s, a1 + 2)) { if (k > 0 && !turned && !(side(s, a0 - 3) && side(s, a1 + 2)) && ends(s, a0, a1)) turned = true; if (!turned) { corner = true; break; } }
        }
        if (corner) continue;
        for (; g < maxG; g++, s += dir) {
          if (s < 0 || s >= (horiz ? W : H)) break;
          let c = 0; for (let a = inner0; a < inner1; a++) c += at(s, a);
          if (c >= (inner1 - inner0) * .6) { hit = true; break; }
          if (c > 0 && g === 0) break;
        }
        if (!hit || mm(g) < 550) { if (dbg) dbg.push([r, horiz, dir, 'nohit', hit, Math.round(mm(g))]); continue; }
        const lo = dir > 0 ? s - g : s + 1, hi = lo + g;
        const rect = horiz ? [lo, a0, hi, a1] : [a0, lo, a1, hi];
        // 바깥쪽인지 확인: 틈 가운데에서 벽 양옆으로 조금 떨어진 곳
        const cx = (rect[0] + rect[2]) / 2, cy = (rect[1] + rect[3]) / 2, off = t / 2 + 400 / mmPerPx;
        let sideA = 0, sideB = 0;
        for (const f of [-.3, 0, .3]) {
          const px = horiz ? cx + f * (rect[2] - rect[0]) : cx, py = horiz ? cy : cy + f * (rect[3] - rect[1]);
          if (horiz ? isOut(px, cy - off) : isOut(cx - off, py)) sideA++;
          if (horiz ? isOut(px, cy + off) : isOut(cx + off, py)) sideB++;
        }
        if (t * mmPerPx < 100 && (sideA >= 2 || sideB >= 2)) continue;   // 10cm도 안 되는 줄은 집 안 칸막이일 때만 벽 끝으로 봐요
        if (sideA >= 2 && sideB >= 2) { if (dbg) dbg.push([r, horiz, dir, 'bothout']); continue; }          // 양쪽 다 바깥이면 틈이 아니라 그냥 바깥이에요
        // 틈 안에 창틀 선이 있는지, 바깥 하늘인지 봐요
        let dk = 0, of = 0, nn = 0, fr = 0;
        const prof = new Float64Array(horiz ? rect[3] - rect[1] : rect[2] - rect[0]), pc = new Float64Array(prof.length);
        for (let y = rect[1]; y < rect[3]; y++) for (let x = rect[0]; x < rect[2]; x++) {
          const i = y * W + x, k = horiz ? y - rect[1] : x - rect[0]; nn++; prof[k] += P.gray[i]; pc[k]++;
          if (P.gray[i] < 150) dk++; if (out[i]) of++; if (P.gray[i] < 190) fr++;
        }
        // 창틀은 틈을 따라 길게 그은 선이라, 벽 두께 방향으로 보면 밝고 어두운 줄이 번갈아 나와요
        let pm = 0; for (let k = 0; k < prof.length; k++) { prof[k] /= pc[k] || 1; pm += prof[k] / prof.length; }
        let pv = 0; for (let k = 0; k < prof.length; k++) pv += (prof[k] - pm) ** 2 / prof.length;
        const darkFrac = dk / nn, outFrac = of / nn, frameFrac = fr / nn, stripes = Math.sqrt(pv);
        // 하얀 창틀은 옆 바닥과 밝기가 비슷해서 위 두 값으로는 안 보여요. 틈을 따라 끝까지 곧게 그은 선이 몇 줄인지 세요(이어진 바닥에는 없어요)
        let lines = 0; {
          const T = horiz ? rect[3] - rect[1] : rect[2] - rect[0], L = horiz ? rect[2] - rect[0] : rect[3] - rect[1], G = (a, k) => P.gray[horiz ? (rect[1] + k) * W + rect[0] + a : (rect[1] + a) * W + rect[0] + k];
          let last = -9; for (let k = 0; k + 2 < T; k++) { let up = 0, dn = 0; for (let a = 0; a < L; a++) { const d = G(a, k + 2) - G(a, k); if (d > 3) up++; else if (d < -3) dn++; } const s = up > L * .62 ? 1 : dn > L * .62 ? -1 : 0; if (s && (s !== last)) lines++; last = s; }
        }
        if (turned && !(lines >= 3 && stripes >= 12 && (sideA >= 2 || sideB >= 2))) continue;
        if (outFrac > .5 && darkFrac < .02) { if (dbg) dbg.push([rect, 'sky', outFrac, darkFrac]); continue; }
        const len = mm(g), ext = sideA >= 2 || sideB >= 2;
        // 집 안쪽 틈이라도 창틀(회색 선)로 꽉 차 있으면 방과 발코니 사이 창문이에요.
        // 1.3m 넘는 긴 틈이 창틀로 거의 다 차 있으면(고산 침실1 창·침실3 발코니 창 실측 frame .89/.97,
        // 줄무늬는 9.5/11.4로 기준 미달) 문일 수 없으니 창으로 봐요. 안 그러면 문 길이 초과로 버려져 벽이 뚫려요.
        // 하얀 창틀(홍보 이미지, 서울양원)은 곧은 선 수로 봐요. 이어진 바닥은 선이 없거나 밝기가 고르고(줄무늬 2 이하), 넓게 트인 주방은 2.6m가 넘어요
        const framed = lines >= 2 && stripes >= 5 && len > 1300 && (len < 2600 || lines >= 4) && frameFrac < .95;   // 짙은 마루는 나뭇결이 선처럼 보여요
        const kind = !ext ? ((frameFrac >= .28 && stripes >= 12 && len >= 1100) || (len > 1300 && frameFrac >= .75) || framed ? 'window' : 'door') : (darkFrac >= .03 ? 'window' : (len >= 750 && len <= 1300 ? 'entry' : 'window'));
        // 집 안쪽 '창문'은 틈 안이 옆 바닥과 달라야 해요. 어두운 마루는 바닥 자체가 회색이라 창틀로 꽉 찬 것처럼 보여서,
        // 방 한가운데에 가짜 창문이 생겼어요(부천대장 55A·55B 실측). 틈 안과 양옆 색이 같으면 그냥 이어진 바닥이에요.
        if (kind === 'window' && !ext) {
          const mean = d => { let s = 0, w = 0, n = 0; for (let y = rect[1]; y < rect[3]; y++) for (let x = rect[0]; x < rect[2]; x++) { const X = horiz ? x : x + d, Y = horiz ? y + d : y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = Y * W + X; if (wall[i]) continue; s += P.gray[i]; w += P.warm[i]; n++; } return n ? [s / n, w / n] : null; };
          const m0 = mean(0), sd = [mean(-t - 2), mean(t + 2)].filter(Boolean), same = q => Math.abs(q[0] - m0[0]) < 14 && Math.abs(q[1] - m0[1]) < 8;
          // 현관 디딤턱처럼 진한 띠로만 칠한 곳(창틀 줄무늬 없음)은 창이 아니라 트인 통로예요
          if (m0 && m0[0] < 95 && stripes < 12) { if (dbg) dbg.push([rect, 'sill', m0]); continue; }
          if (m0 && sd.some(same) && !(lines >= 4 && stripes >= 12) && !(framed && lines >= 3)) { if (dbg) dbg.push([rect, 'floor', m0, sd, stripes, lines]); continue; }
        }
        if (kind === 'door' && len > 850) {   // 방문 자리로 잡힌 현관 디딤턱(진한 띠)도 트인 통로예요
          let s = 0, n = 0, dk = 0; for (let y = rect[1]; y < rect[3]; y++) for (let x = rect[0]; x < rect[2]; x++) { const i = y * W + x; if (wall[i]) continue; s += P.gray[i]; n++; if (P.gray[i] < 120) dk++; }
          if (n && s / n < 100 && dk > n * .8) { if (dbg) dbg.push([rect, 'sill', s / n]); continue; }
        }
        if (dbg) dbg.push([rect, 'cand', kind, Math.round(len), +frameFrac.toFixed(2), +stripes.toFixed(1), sideA, sideB, +darkFrac.toFixed(3), +outFrac.toFixed(2), lines]);
        if (kind === 'door' && len > 1300 && len < 2600) {
          // 문 옆에 얇게 그린 벽 조각이 벽으로 안 잡혀 틈이 넓어진 경우: 틈을 따라 어두운 정도를 보고
          // 가장 길게 트인 곳만 문으로, 나머지 어두운 곳은 벽으로 채워요
          const n = horiz ? rect[2] - rect[0] : rect[3] - rect[1], th = horiz ? rect[3] - rect[1] : rect[2] - rect[0], dark = new Uint8Array(n);
          for (let k = 0; k < n; k++) { let c = 0; for (let j = 0; j < th; j++) { const x = horiz ? rect[0] + k : rect[0] + j, y = horiz ? rect[1] + j : rect[1] + k; if (P.gray[y * W + x] < 120) c++; } dark[k] = c / th >= .35 ? 1 : 0; }
          let bs = -1, bl = 0; for (let k = 0; k < n;) { if (dark[k]) { k++; continue; } let e = k; while (e < n && !dark[e]) e++; if (e - k > bl) { bl = e - k; bs = k; } k = e; }
          // 벽으로 채울 곳은 거의 다 어두워야 해요. 틈 위에 적힌 방 이름 글자('주방/식당')를 벽으로 채우면 트인 부엌이 막혀요
          let fd = 0, fn = 0; for (let k = 0; k < n; k++) if (k < bs || k >= bs + bl) { fn++; fd += dark[k]; }
          if (bs >= 0 && mm(bl) >= 600 && mm(bl) <= 1200 && fd >= fn * .8) {
            for (let k = 0; k < n; k++) if (k < bs || k >= bs + bl) for (let j = 0; j < th; j++) { const x = horiz ? rect[0] + k : rect[0] + j, y = horiz ? rect[1] + j : rect[1] + k; wall[y * W + x] = 1; }
            const nr = horiz ? [rect[0] + bs, rect[1], rect[0] + bs + bl, rect[3]] : [rect[0], rect[1] + bs, rect[2], rect[1] + bs + bl];
            if (dbg) dbg.push([nr, 'split', Math.round(mm(bl))]);
            if (!found.some(f => f.rect[0] < nr[2] && f.rect[2] > nr[0] && f.rect[1] < nr[3] && f.rect[3] > nr[1])) found.push({ rect: nr, kind: 'door', lenMm: mm(bl) });
            continue;
          }
        }
        if (kind === 'door' && len > 1300 && len < 2800) (P.wide = P.wide || []).push(rect);   // 방문이라기엔 넓은 틈: 현관 옆이면 중문이 그려졌는지 다시 봐요(slideAt)
        if (kind === 'door' && (len > 1300 || len < 600)) { if (dbg) dbg.push([rect, 'doorlen', len]); continue; }
        const ov = f => { const ix = Math.min(f.rect[2], rect[2]) - Math.max(f.rect[0], rect[0]), iy = Math.min(f.rect[3], rect[3]) - Math.max(f.rect[1], rect[1]); return ix > 0 && iy > 0 ? ix * iy / Math.min((rect[2] - rect[0]) * (rect[3] - rect[1]), (f.rect[2] - f.rect[0]) * (f.rect[3] - f.rect[1])) : 0; };
        if (found.some(f => ov(f) > .3)) { if (dbg) dbg.push([rect, 'dup', kind]); continue; }
        found.push({ rect, kind, lenMm: len });
      }
    }
    return found;
  }

  // ---------- 4. 붙박이 설비: 바닥보다 하얗고 무채색인 덩어리 ----------
  function fixtures(P, wall, out, opens, mmPerPx, bb) {
    const { W, H, mn, sat, gray } = P, A = mmPerPx * mmPerPx, EDGE = window.__EDGE || 190;
    const block = new Uint8Array(W * H);
    for (const o of opens) for (let y = o.rect[1]; y < o.rect[3]; y++) block.fill(1, y * W + o.rect[0], y * W + o.rect[2]);
    const inB = i => { const x = i % W, y = (i - x) / W; return x >= bb[0] && x < bb[2] && y >= bb[1] && y < bb[3]; };
    // 바닥 자체가 밝은 회색인 도면(성남금토)은 바닥이 붙박이로 잡혀요. 무채색 바닥이 집의 대부분이면 그 바닥색보다 확실히 하얀 것만 설비로 봐요
    let LT = 219;
    { const h = new Uint32Array(256); let n = 0; for (let i = 0; i < mn.length; i++) if (!wall[i] && !out[i]) { n++; if (sat[i] <= 8) h[mn[i]]++; }
      let c = 0, best = 0, at = 0; for (let v = 0; v < 256; v++) { c += h[v] - (v >= 12 ? h[v - 12] : 0); if (v < 238 && c > best) { best = c; at = v; } }
      if (at >= 205 && best > n * .3) LT = Math.max(LT, Math.min(240, at + 6)); }
    let light = new Uint8Array(W * H), dark = new Uint8Array(W * H);
    for (let i = 0; i < light.length; i++) {
      if (wall[i] || out[i] || block[i] || !inB(i)) continue;
      if (mn[i] >= LT && sat[i] <= 8) light[i] = 1;
      else if (gray[i] >= 85 && gray[i] <= 145 && sat[i] <= 18) dark[i] = 1;
    }
    fixtures.floorLT = LT;
    // 테두리 선(어두운 선) 바로 옆은 빼서, 설비와 타일 바닥이 서로 붙지 않게 해요
    let edge = new Uint8Array(W * H);
    for (let i = 0; i < edge.length; i++) edge[i] = mn[i] < EDGE ? 1 : 0;
    edge = runs(runs(edge, W, H, 1, true, false), W, H, 1, false, false);
    for (let i = 0; i < light.length; i++) if (edge[i]) light[i] = 0;
    const k = Math.max(3, Math.round(90 / mmPerPx) | 1);
    light = open(light, W, H, k); dark = open(dark, W, H, k);
    // 어두운 타일 욕실용: 조금 덜 하얀(음영 있는) 설비도 잡아요. 주변이 어두울 때만 써요.
    let soft = new Uint8Array(W * H), edge2 = new Uint8Array(W * H);
    for (let i = 0; i < soft.length; i++) { edge2[i] = mn[i] < 150 ? 1 : 0; }
    edge2 = runs(runs(edge2, W, H, 1, true, false), W, H, 1, false, false);
    for (let i = 0; i < soft.length; i++) if (!wall[i] && !out[i] && !block[i] && !edge2[i] && inB(i) && LT === 219 && mn[i] >= 185 && sat[i] <= 8 && !light[i]) soft[i] = 1;
    for (let i = 0; i < soft.length; i++) if (light[i]) soft[i] = 1;
    soft = open(close(soft, W, H, 3), W, H, k);
    const res = [];
    for (const [m, tone] of [[light, 'light'], [dark, 'dark'], [soft, 'soft']]) {
      const { lab, comps } = components(m, W, H);
      for (const c of comps) {
        if (tone === 'soft' && res.some(f => f.rect[0] < c.x1 && f.rect[2] > c.x0 && f.rect[1] < c.y1 && f.rect[3] > c.y0)) continue;
        const wmm = (c.x1 - c.x0) * mmPerPx, hmm = (c.y1 - c.y0) * mmPerPx, L = Math.max(wmm, hmm), D = Math.min(wmm, hmm);
        const area = c.n * A / 1e6, fill = c.n / ((c.x1 - c.x0) * (c.y1 - c.y0));
        if (area < .07 || area > 6 || D < 220 || D > 3500 || fill < .25) continue;
        // 덩어리 모양을 사각형 몇 개로 나눠서 실제 모양에 가깝게 세워요
        const sw = c.x1 - c.x0, sub = new Uint8Array(sw * (c.y1 - c.y0));
        for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (lab[y * W + x] === c.id) sub[(y - c.y0) * sw + x - c.x0] = 1;
        const minA = Math.max(4, (150 / mmPerPx) ** 2);
        const parts = rects(sub, sw, c.y1 - c.y0, minA).map(r => [r[0] + c.x0, r[1] + c.y0, r[2] + c.x0, r[3] + c.y0]);
        const rg = ring(P, wall, c, mmPerPx);
        if (tone === 'soft' && rg.bright > 190) continue;
        res.push({ rect: [c.x0, c.y0, c.x1, c.y1], parts, tone: tone === 'soft' ? 'light' : tone, L, D, area, fill, ring: rg });
      }
    }
    for (const f of res) f.kind = classify(f, wall, P, mmPerPx);
    if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.fxAll = res.map(f => f.kind + ' ' + f.tone + ' ' + Math.round(f.L) + 'x' + Math.round(f.D) + ' r' + f.ring.sat.toFixed(0) + '/' + f.ring.bright.toFixed(0) + ' @' + f.rect + ' ' + (f.dd || ''));
    // 주방 상판 모서리에 붙은 작은 조각은 상판의 일부로 합쳐요
    const near = Math.round(150 / mmPerPx);
    for (const f of res) {
      if (f.kind === 'counter' || f.tone !== 'light') continue;
      const c = res.find(g => g.kind === 'counter' && f.area < g.area && f.rect[0] < g.rect[2] + near && f.rect[2] > g.rect[0] - near && f.rect[1] < g.rect[3] + near && f.rect[3] > g.rect[1] - near);
      if (c && f.area < .4) { c.parts.push(...f.parts); c.rect = [Math.min(c.rect[0], f.rect[0]), Math.min(c.rect[1], f.rect[1]), Math.max(c.rect[2], f.rect[2]), Math.max(c.rect[3], f.rect[3])]; f.kind = null; }
    }
    for (const f of res) if (f.kind === 'counter') refineCounter(f, P, wall, out, block, mmPerPx);
    for (const f of res) { const mn2 = 120 / mmPerPx; f.parts = f.parts.filter(p => Math.min(p[2] - p[0], p[3] - p[1]) >= mn2); }
    return res.filter(f => f.kind && f.parts.length);
  }
  // 욕실 설비 가르기: 색기 없는 흰 덩어리(lite)를 크기와 방향으로 욕조·변기·세면대로 나눠요.
  // 등을 댄 벽에서 튀어나온 길이가 폭보다 길면 변기, 아니면 세면대예요. room은 칸 번호 그림이에요
  function sanitary(P, wall, lite, room, mmPerPx, skip, split) {
    const { W, H } = P, px = mm => mm / mmPerPx, cand = [], res = []; lite = open(close(lite, W, H, 5), W, H, Math.max(3, Math.round(px(90)) | 1));
    // 세면대와 변기가 이름 글자의 흰 테두리로 이어져 욕조만 한 덩어리가 됐으면, 가운데 잘록한 곳에서 나눠요 (욕조는 폭이 고르게 차 있어요)
    const cut = c => {
      const w = c.x1 - c.x0, h = c.y1 - c.y0, hz = w >= h, L = Math.max(w, h), D = Math.min(w, h); if (L * mmPerPx < 1050 || L * mmPerPx > 1650 || D * mmPerPx < 400 || D * mmPerPx > 680) return [c];
      const p = new Float32Array(L); for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (lite[y * W + x]) p[hz ? x - c.x0 : y - c.y0]++;
      let b = -1, v = 1e9; for (let k = Math.round(L * .3); k < L * .7; k++) if (p[k] < v) { v = p[k]; b = k; } const top = [...p].sort((x, y) => y - x)[Math.floor(L * .2)]; if (v > top * .6) return [c];
      return [[0, b], [b + 1, L]].map(([a0, a1]) => { const q = { x0: 1e9, y0: 1e9, x1: 0, y1: 0, n: 0 }; for (let y = hz ? c.y0 : c.y0 + a0; y < (hz ? c.y1 : c.y0 + a1); y++) for (let x = hz ? c.x0 + a0 : c.x0; x < (hz ? c.x0 + a1 : c.x1); x++) if (lite[y * W + x] && p[hz ? x - c.x0 : y - c.y0] > top * .5) { q.n++; if (x < q.x0) q.x0 = x; if (x >= q.x1) q.x1 = x + 1; if (y < q.y0) q.y0 = y; if (y >= q.y1) q.y1 = y + 1; } return q; }).filter(q => q.n);
    };
    for (const c of (split ? components(lite, W, H).comps.flatMap(cut) : components(lite, W, H).comps)) {
      const w = c.x1 - c.x0, h = c.y1 - c.y0, L = Math.max(w, h) * mmPerPx, D = Math.min(w, h) * mmPerPx, cx = (c.x0 + c.x1) >> 1, cy = (c.y0 + c.y1) >> 1; if (skip && skip(cx, cy) || c.n < w * h * .45) continue;
      const rm = room[cy * W + cx] || (() => { for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (room[y * W + x]) return room[y * W + x]; return 0; })();
      if (L >= 1100 && L <= 1950 && D >= 520 && D <= 1000) { cand.push({ kind: 'tub', c, rm }); continue; }
      if (L < 330 || L > 1000 || D < 300 || D > 700) continue;
      const d = { l: wallDist(wall, P, c.x0, c.y0, c.y1, -1, 0), r: wallDist(wall, P, c.x1 - 1, c.y0, c.y1, 1, 0), t: wallDist(wall, P, c.y0, c.x0, c.x1, 0, -1), b: wallDist(wall, P, c.y1 - 1, c.x0, c.x1, 0, 1) };
      let back = Object.keys(d).reduce((a, b) => d[a] <= d[b] ? a : b); if (d[back] * mmPerPx > 320) continue;
      const rt = q => q === 't' || q === 'b' ? h / w : w / h;
      // 모서리에 있으면 등을 댄 벽이 둘 중 하나예요: 길게 튀어나온 쪽(변기)으로도 봐 두고, 세면대로 정해지면 가까운 벽을 써요
      const cov = q => { let n = 0, k = 0; const v = q === 't' || q === 'b', a0 = v ? c.x0 : c.y0, a1 = v ? c.x1 : c.y1, e = q === 't' ? c.y0 : q === 'b' ? c.y1 - 1 : q === 'l' ? c.x0 : c.x1 - 1, s = q === 't' || q === 'l' ? -1 : 1; for (let a = a0; a < a1; a += 2) { n++; for (let t = 1; t < px(340); t++) { const x = v ? a : e + s * t, y = v ? e + s * t : a; if (x < 0 || y < 0 || x >= W || y >= H || wall[y * W + x]) { k++; break; } } } return k / n; };
      // 옆 벽 모서리에 살짝 걸친 쪽은 등이 아니에요 (오산세교2 85A 욕실2 세면대)
      if (cov(back) <= .6) { const full = Object.keys(d).filter(q => d[q] * mmPerPx <= 320 && cov(q) > .6); if (full.length) back = full.reduce((a, b) => d[a] <= d[b] ? a : b); }
      const long = Object.keys(d).filter(q => d[q] * mmPerPx <= 340 && (q === back || cov(q) > .6)).reduce((a, b) => rt(a) >= rt(b) ? a : b, back);
      cand.push({ kind: '?', c, rm, back, long, d, ratio: rt(long) });
    }
    // 욕조 안의 물받이·받침 그림은 따로 세지 않아요
    for (let i = cand.length - 1; i >= 0; i--) { const q = cand[i], cx = (q.c.x0 + q.c.x1) / 2, cy = (q.c.y0 + q.c.y1) / 2; if (q.kind === '?' && cand.some(t => t.kind === 'tub' && cx > t.c.x0 && cx < t.c.x1 && cy > t.c.y0 && cy < t.c.y1)) cand.splice(i, 1); }
    for (const rm of new Set(cand.map(q => q.rm))) {
      const small = cand.filter(q => q.rm === rm && q.kind === '?').sort((a, b) => b.ratio - a.ratio), tub = cand.some(q => q.rm === rm && q.kind === 'tub');
      if (!tub && small.length < 2) { if (small[0]) small[0].kind = null; continue; }   // 흰 덩어리 하나만으로는 욕실이라고 보지 않아요
      small.forEach((q, i) => { q.kind = !i && q.ratio > (small.length > 1 ? 1.05 : 1.3) ? 'toilet' : i < 3 ? 'basin' : null; });
    }
    for (const q of cand) if (q.kind && q.kind !== '?') {
      if (q.kind === 'toilet') q.back = q.long; if (q.d) q.gap = q.d[q.back] - 1;
      const r = [q.c.x0, q.c.y0, q.c.x1, q.c.y1], g = Math.max(0, q.gap || 0); if (q.back === 'l') r[0] -= g; else if (q.back === 'r') r[2] += g; else if (q.back === 't') r[1] -= g; else if (q.back === 'b') r[3] += g;
      res.push({ kind: q.kind, rect: r, back: q.back, rm: q.rm });
    }
    return res;
  }
  // 타일 바닥에 색기가 있는 도면(부천대장·성남금토 등)의 욕실: 색기 없는 흰 설비만 골라 다시 나눠요.
  // 변기와 세면대를 둘 다 찾았을 때만, 앞에서 찾은 것 대신 써요
  function rebath(A, rooms, mmPerPx) {
    const { P, wall, lab } = A, { W, H, mn, sat, gray } = P, k = Math.max(2, Math.round(80 / mmPerPx)); if (!lab || A.fx.some(f => f.toned)) return;
    for (const r of rooms) {
      if (!r.box || r.shared || !/욕실|화장실/.test(r.name)) continue;
      const pad = Math.round(500 / mmPerPx), x0 = Math.max(0, r.box[0] - pad), y0 = Math.max(0, r.box[1] - pad), x1 = Math.min(W, r.box[2] + pad), y1 = Math.min(H, r.box[3] + pad), w = x1 - x0, h = y1 - y0, N = w * h;
      const at = i => { const x = i % w; return ((i - x) / w + y0) * W + x + x0; }, reg = new Uint8Array(N), txt = new Uint8Array(N), hs = new Uint32Array(256); let n = 0;
      for (let i = 0; i < N; i++) { const j = at(i); if (lab[j] === r.cid) { reg[i] = 1; n++; if (mn[j] > 90 && mn[j] < 235) hs[Math.min(255, sat[j])]++; } if (!wall[j] && gray[j] < 60) txt[i] = 1; }
      // 방 둘레는 벽 두께 보정만큼 깎여 있으니 조금 넓혀요
      const g = Math.round(90 / mmPerPx), reg2 = runs(runs(reg, w, h, g, true, false), w, h, g, false, false), halo = runs(runs(open(txt, w, h, 3), w, h, k, true, false), w, h, k, false, false);
      let c = 0, all = 0, ts = 0; for (let v = 5; v < 256; v++) all += hs[v]; for (let v = 5; v < 256; v++) { c += hs[v]; if (c >= all / 2) { ts = v; break; } }
      if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.bath = MIRIJIP_DEBUG.bath || []).push([r.name, ts, +(all / n).toFixed(2)]);
      if (ts < 7 || all < n * .3) continue;   // 타일도 무채색이면 이 방법으로는 못 갈라요
      const cut = Math.max(3, Math.round(ts * .5)), m = new Uint8Array(N), sub = { W: w, H: h }, wl = new Uint8Array(N), room = new Int32Array(N);
      for (let i = 0; i < N; i++) { const j = at(i); wl[i] = wall[j]; room[i] = reg2[i] ? 1 : 0; if (reg2[i] && !wall[j] && !halo[i] && sat[j] <= cut && mn[j] >= 135) m[i] = 1; }
      const got = sanitary(sub, wl, m, room, mmPerPx), has = q => got.some(f => f.kind === q);
      if (window.MIRIJIP_DEBUG) MIRIJIP_DEBUG.bath.push(got.map(f => f.kind + ':' + f.rect));
      if (!has('toilet') || !has('basin')) continue;
      // 먼저 찾은 것이 이미 변기 하나·세면대로 말이 되고(욕조 그림 안도 아니고) 욕조도 있으면 그대로 둬요
      const old = A.fx.filter(f => { const cx = (f.rect[0] + f.rect[2]) / 2 - x0, cy = (f.rect[1] + f.rect[3]) / 2 - y0; return cx > 0 && cy > 0 && cx < w && cy < h; }), ko = q => old.filter(f => f.kind === q), tb = got.filter(f => f.kind === 'tub');
      if (ko('toilet').length === 1 && ko('basin').length === 1 && (!tb.length || ko('tub').length) && !ko('toilet').concat(ko('basin')).some(f => tb.some(t => { const cx = (f.rect[0] + f.rect[2]) / 2 - x0, cy = (f.rect[1] + f.rect[3]) / 2 - y0; return cx > t.rect[0] && cx < t.rect[2] && cy > t.rect[1] && cy < t.rect[3]; }))) continue;
      const e = Math.round(250 / mmPerPx), inR = f => { const cx = (f.rect[0] + f.rect[2]) / 2, cy = (f.rect[1] + f.rect[3]) / 2; return cx > r.box[0] - e && cx < r.box[2] + e && cy > r.box[1] - e && cy < r.box[3] + e; };
      A.fx = A.fx.filter(f => f.kind === 'shaft' || !inR(f) || (f.kind === 'tub' && !has('tub')));
      for (const f of got) { const q = [f.rect[0] + x0, f.rect[1] + y0, f.rect[2] + x0, f.rect[3] + y0]; A.fx.push({ kind: f.kind, rect: q, parts: [q], tone: 'light', back: f.back, sure: true }); }
    }
  }
  // 주방 이름은 있는데 조리대를 못 찾은 도면(부천대장 등): 마루와 다른 색의 띠가 벽을 따라 있고 앞이 마루면 조리대예요. ㄱ자도 봐요
  function findBench(A, rooms, mmPerPx) {
    const { P, wall, lab, fx } = A, { W, H, mn, sat } = P, px = mm => mm / mmPerPx, kit = rooms.find(r => /주방|식당/.test(r.name) && r.cid); if (!lab || !kit || fx.some(f => f.kind === 'counter')) return;
    const R = Math.round(px(4000)), x0 = Math.max(0, Math.round(kit.x) - R), y0 = Math.max(0, Math.round(kit.y) - R), x1 = Math.min(W, Math.round(kit.x) + R), y1 = Math.min(H, Math.round(kit.y) + R), w = x1 - x0, h = y1 - y0, at = i => ((i / w | 0) + y0) * W + i % w + x0;
    const hs = new Uint32Array(256), hm = new Uint32Array(256), med = q => { let n = 0, c = 0; for (const v of q) n += v; for (let v = 0; v < 256; v++) { c += q[v]; if (c >= n / 2) return v; } return 0; }; let reg = new Uint8Array(w * h);
    for (let i = 0; i < reg.length; i++) { const j = at(i); if (lab[j] === kit.cid) { reg[i] = 1; if (mn[j] > 80 && mn[j] < 240) hs[sat[j]]++; } }
    const fs = med(hs); for (let i = 0; i < reg.length; i++) if (reg[i] && Math.abs(sat[at(i)] - fs) < 6) hm[mn[at(i)]]++; const fm = med(hm); if (fs < 12) return;   // 바닥이 무채색이면 이 방법으로는 못 갈라요
    const g = Math.round(px(80)); reg = runs(runs(reg, w, h, g, true, false), w, h, g, false, false);
    const odd = v => Math.max(3, Math.round(px(v)) | 1), ops = A.opens.filter(o => o.kind === 'window').map(o => o.rect), wl = i => { const j = at(i); if (wall[j]) return 1; const x = j % W, y = (j - x) / W; return ops.some(r => x >= r[0] && x < r[2] && y >= r[1] && y < r[3]) ? 1 : 0; }, floor = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return 0; const i = y * w + x, j = at(i); return reg[i] && !wall[j] && Math.abs(mn[j] - fm) <= 34 && Math.abs(sat[j] - fs) <= 9 ? 1 : 0; };
    let m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) { const j = at(i); if (reg[i] && !wall[j] && sat[j] < fs * .62) m[i] = 1; }
    m = open(close(m, w, h, odd(200)), w, h, odd(320)); for (let i = 0; i < m.length; i++) if (wl(i)) m[i] = 0;
    const { lab: cl, comps } = components(m, w, h), res = [];
    for (const c of comps) {
      if (Math.max(c.x1 - c.x0, c.y1 - c.y0) < px(1300)) continue;
      const sub = new Uint8Array(w * h); for (let i = 0; i < sub.length; i++) sub[i] = cl[i] === c.id ? 1 : 0;
      const ok = [], maybe = [];
      for (const r of wallRects(sub, w, h, Math.round(px(330)))) {
        const rw = r[2] - r[0], rh = r[3] - r[1], D = Math.min(rw, rh), L = Math.max(rw, rh); if (D > px(1050)) continue;
        const hz = rw >= rh, a0 = hz ? r[0] : r[1], a1 = hz ? r[2] : r[3], sides = [-1, 1].map(d => { let n = 0, wa = 0, fl = 0; const e = d < 0 ? (hz ? r[1] : r[0]) : (hz ? r[3] : r[2]) - 1;
          for (let a = a0; a < a1; a += 2) { n++; for (let t = 0; t < px(300); t++) { const x = hz ? a : e + d * t, y = hz ? e + d * t : a; if (x < 0 || y < 0 || x >= w || y >= h || wl(y * w + x)) { wa++; break; } } const t = Math.round(px(170)); fl += floor(hz ? a : e + d * t, hz ? e + d * t : a); } return { wa: wa / n, fl: fl / n }; });
        if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.bench = MIRIJIP_DEBUG.bench || []).push([r, Math.round(L * mmPerPx), Math.round(D * mmPerPx), sides]);
        if (sides.some((q, i) => q.wa > .6 && sides[1 - i].fl > .4)) ok.push([r[0] + x0, r[1] + y0, r[2] + x0, r[3] + y0]); else if (sides.some(q => q.wa > .6)) maybe.push([r[0] + x0, r[1] + y0, r[2] + x0, r[3] + y0]);
      }
      // ㄱ자 모서리 칸은 앞이 마루가 아니라 옆 조리대예요
      for (const r of maybe) if (ok.some(q => r[0] <= q[2] + 3 && r[2] >= q[0] - 3 && r[1] <= q[3] + 3 && r[3] >= q[1] - 3)) ok.push(r);
      if (ok.reduce((a, r) => a + Math.max(r[2] - r[0], r[3] - r[1]), 0) >= px(1500)) res.push(ok);
    }
    const gapOf = p => Math.min(...p.map(r => Math.hypot(Math.max(r[0] - kit.x, 0, kit.x - r[2]), Math.max(r[1] - kit.y, 0, kit.y - r[3]))));
    res.sort((a, b) => gapOf(a) - gapOf(b));   // 현관 신발장도 같은 색이라, 주방 이름에 가장 가까운 것만 조리대로 봐요
    if (res.length && gapOf(res[0]) < px(2500)) { const p = res[0], q = [0, 1, 2, 3].map(e => Math[e < 2 ? 'min' : 'max'](...p.map(r => r[e]))); A.fx = A.fx.concat({ kind: 'counter', rect: q, parts: p, tone: 'light', sure: true }); }
  }
  // 색을 입힌 도면(오산세교 A5 등): 바닥은 옅은 베이지, 설비는 색기 없는 회색·흰색, 붙박이장은 진한 회색 칸으로 그려요.
  // 이런 도면은 색기만으로 설비와 바닥이 또렷이 갈려서 따로 읽어요. 그런 도면이 아니면 null을 돌려줘요.
  // JPG로 저장하며 생긴 색 얼룩을 고르게: 둘레 몇 픽셀의 색기 평균 (벽·바깥은 빼고)
  function softSat(P, free, r) {
    const { W, H, sat } = P, S = new Float32Array((W + 1) * (H + 1)), C = new Uint32Array((W + 1) * (H + 1)), o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) { let a = 0, c = 0; for (let x = 0; x < W; x++) { const i = y * W + x; if (free[i]) { a += sat[i]; c++; } const k = (y + 1) * (W + 1) + x + 1; S[k] = S[k - W - 1] + a; C[k] = C[k - W - 1] + c; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1), q = (A, X, Y) => A[Y * (W + 1) + X], n = q(C, x1, y1) - q(C, x0, y1) - q(C, x1, y0) + q(C, x0, y0); o[y * W + x] = n ? (q(S, x1, y1) - q(S, x0, y1) - q(S, x1, y0) + q(S, x0, y0)) / n : sat[y * W + x]; }
    return o;
  }
  function tonedFixtures(P, wall, out, opens, mmPerPx, bb) {
    const { W, H, mn, sat, gray } = P, px = mm => mm / mmPerPx, N = W * H, free = new Uint8Array(N), k = Math.max(3, Math.round(px(90)) | 1);
    for (let y = bb[1]; y < bb[3]; y++) for (let x = bb[0]; x < bb[2]; x++) { const i = y * W + x; if (!wall[i] && !out[i]) free[i] = 1; }
    for (const o of opens) for (let y = o.rect[1]; y < o.rect[3]; y++) free.fill(0, y * W + o.rect[0], y * W + o.rect[2]);
    // 집의 맨 바깥 선에 닿은 칸은 외벽 너머 종이라, 바닥 넓이 셈에서 빼요
    { const { lab, comps } = components(free, W, H), e = px(60), off = new Set(comps.filter(c => c.n < N * .05 && (c.x0 <= bb[0] + e || c.y0 <= bb[1] + e || c.x1 >= bb[2] - e || c.y1 >= bb[3] - e)).map(c => c.id)); if (off.size) for (let i = 0; i < N; i++) if (off.has(lab[i])) free[i] = 0; }
    let dark = new Uint8Array(N), lite = new Uint8Array(N), nf = 0; const hs = new Uint32Array(256), hm = new Uint32Array(256), soft = softSat(P, free, Math.max(1, Math.round(px(30))));
    for (let i = 0; i < N; i++) if (free[i]) { nf++; if (soft[i] <= 4 && gray[i] >= 60 && gray[i] <= 150) dark[i] = 1; else if (soft[i] <= 4.2 && mn[i] >= 170 && mn[i] <= 247) lite[i] = 1; if (mn[i] > 150 && mn[i] < 243) hs[sat[i]]++; }
    dark = open(dark, W, H, k);
    let nd = 0, nl = 0, ns = 0; for (let i = 0; i < N; i++) { nd += dark[i]; nl += lite[i]; } for (let v = 0; v < 256; v++) ns += hs[v];
    const med = (h, n) => { let c = 0; for (let v = 0; v < 256; v++) { c += h[v]; if (c >= n / 2) return v; } return 0; }, fs = med(hs, ns);
    let nw = 0; for (let i = 0; i < N; i++) if (free[i] && mn[i] > 150 && Math.abs(sat[i] - fs) <= 3) { hm[mn[i]]++; nw++; } const fm = med(hm, nw);
    if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.toned = [nd / nf, nl / nf, fs, fm, ns / nf].map(v => +v.toFixed(3));
    if (fs < 8 || fs > 40 || nd < nf * .03 || nl > nf * .15 || ns < nf * .6) return null;
    const res = [], solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || wall[y * W + x], add = (kind, rect, parts, o) => res.push({ rect, parts: parts || [rect], kind, tone: kind === 'shaft' || kind === 'cabinet' ? 'dark' : 'light', L: Math.max(rect[2] - rect[0], rect[3] - rect[1]) * mmPerPx, D: Math.min(rect[2] - rect[0], rect[3] - rect[1]) * mmPerPx, area: (rect[2] - rect[0]) * (rect[3] - rect[1]) * mmPerPx * mmPerPx / 1e6, fill: 1, ring: { sat: 0, bright: 200 }, toned: true, ...o });
    // 흐린 테두리 때문에 벽에서 살짝 뜬 사각형을 벽까지 붙여요(12cm 안)
    const snug = r => { r = r.slice(); const lim = Math.max(2, Math.round(px(120))); for (const e of [0, 1, 2, 3]) { const v = e % 2, dir = e < 2 ? -1 : 1, a0 = v ? r[0] : r[1], a1 = v ? r[2] : r[3], at = e < 2 ? r[e] : r[e] - 1, g = []; for (let a = a0; a < a1; a++) { let t = 1; for (; t <= lim; t++) if (v ? solid(a, at + dir * t) : solid(at + dir * t, a)) break; if (t <= lim) g.push(t - 1); } if (g.length > (a1 - a0) * .6) { g.sort((p, q) => p - q); r[e] += dir * g[g.length >> 1]; } } return r; };
    // 1) 진한 회색 칸: 사방이 벽이면 설비 공간(PS), 방 쪽으로 트여 있으면 붙박이장이에요
    const shelf = new Uint8Array(N), g1 = Math.max(2, Math.round(px(130)));
    { const { lab, comps } = components(dark, W, H);
      for (const c of comps) {
        const w = c.x1 - c.x0, h = c.y1 - c.y0; if (c.n * mmPerPx * mmPerPx / 1e6 < .06 || Math.min(w, h) < px(200) || c.n < w * h * .6) continue;
        let n = 0, hit = 0; const probe = (x, y, dx, dy) => { n++; for (let t = 0; t <= g1; t++) if (solid(x + dx * t, y + dy * t)) { hit++; break; } };
        for (let x = c.x0; x < c.x1; x += 2) { probe(x, c.y0, 0, -1); probe(x, c.y1 - 1, 0, 1); } for (let y = c.y0; y < c.y1; y += 2) { probe(c.x0, y, -1, 0); probe(c.x1 - 1, y, 1, 0); }
        if (hit > n * .85) add('shaft', snug([c.x0, c.y0, c.x1, c.y1]));
        else for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (lab[y * W + x] === c.id) shelf[y * W + x] = 1;
      } }
    // 2) 조리대·아일랜드: 바닥보다 밝고 색기가 적은 고른 면. 둘레에 그림자 선이 있고 바깥이 마루 바닥일 때만이에요
    const pale = Uint8Array.from(free, (f, i) => f && mn[i] > fm + 7 && mn[i] < 247 && soft[i] < fs - 1 ? 1 : 0), odd = v => Math.max(3, Math.round(px(v)) | 1), tops = [];
    const isles = components(open(close(pale, W, H, 5), W, H, odd(250)), W, H).comps.map(c => ({ ...c, isle: 1 }));
    // 벽에 붙은 조리대는 개수대·가스레인지 그림에 끊기니 흰 덩어리까지 넣고 더 넓게 이어 봐요
    const benches = components(open(close(pale.map((v, i) => v || lite[i]), W, H, odd(170)), W, H, odd(200)), W, H).comps;
    const isFloor = i => free[i] && Math.abs(mn[i] - fm) <= 16 && Math.abs(soft[i] - fs) <= 4;
    const wins = opens.filter(o => o.kind === 'window').map(o => o.rect), shut = (x, y) => solid(x, y) || wins.some(r => x >= r[0] && x < r[2] && y >= r[1] && y < r[3]);
    for (const c of isles.concat(benches)) {
      const w = c.x1 - c.x0, h = c.y1 - c.y0, L = Math.max(w, h), D = Math.min(w, h), hz = w >= h; if (L < px(800) || L > px(5000) || D < px(220) || D > px(1300) || c.n < w * h * (c.isle ? .72 : .5)) continue;
      // 네 변마다: 그림자 선이 있는 비율, 선 너머가 마루인 비율, 벽(또는 상부장)까지 닿는 비율
      const side = (dx, dy) => { let n = 0, ln = 0, fl = 0, wl = 0; const a0 = dx ? c.y0 : c.x0, a1 = dx ? c.y1 : c.x1, e = Math.round((a1 - a0) * .06);
        for (let a = a0 + e; a < a1 - e; a += 2) { n++; let lo = 255, w1 = 0; for (let t = -2; t < px(520); t++) { const x = dx ? (dx > 0 ? c.x1 - 1 + t : c.x0 - t) : a, y = dy ? (dy > 0 ? c.y1 - 1 + t : c.y0 - t) : a; if (shut(x, y)) { w1 = 1; break; } if (t < px(110)) lo = Math.min(lo, mn[y * W + x]); }
          if (lo < fm - 14) ln++; if (w1) wl++; const t = Math.round(px(180)), x = dx ? (dx > 0 ? c.x1 + t : c.x0 - t) : a, y = dy ? (dy > 0 ? c.y1 + t : c.y0 - t) : a; if (!solid(x, y) && isFloor(y * W + x)) fl++; }
        return n ? { ln: ln / n, fl: fl / n, wl: wl / n } : { ln: 0, fl: 0, wl: 0 }; };
      const s = { l: side(-1, 0), r: side(1, 0), t: side(0, -1), b: side(0, 1) }, v = Object.values(s), rect = [c.x0, c.y0, c.x1, c.y1];
      if (v.filter(q => q.fl > .6 && q.ln > .6).length >= 3 && D >= px(450)) { if (c.isle) { tops.push(rect); add('counter', rect, null, { island: true }); } continue; }
      if (c.isle) continue;
      const [a, b] = hz ? ['t', 'b'] : ['l', 'r'], back = s[a].wl > s[b].wl ? a : b, front = back === a ? b : a;
      if (L < px(1500) || L < D * 1.6 || s[back].wl < .6 || s[front].fl < .6 || s[front].ln < .5) continue;
      // 뒤쪽 벽까지 넓혀서(상부장·개수대 자리 포함) 조리대로 세워요
      const m = (c.x0 + c.x1) >> 1, n = (c.y0 + c.y1) >> 1, reach = [];
      for (let q = 1; q < 8; q++) { let t = 0; const x0 = hz ? c.x0 + Math.round(w * q / 8) : 0, y0 = hz ? 0 : c.y0 + Math.round(h * q / 8); for (; t < px(700); t++) { const x = hz ? x0 : back === 'l' ? m - t : m + t, y = hz ? (back === 't' ? n - t : n + t) : y0; if (solid(x, y)) break; } reach.push(t); }
      reach.sort((p, q) => p - q); const far = reach[2]; if (back === 't') rect[1] = n - far + 1; else if (back === 'b') rect[3] = n + far; else if (back === 'l') rect[0] = m - far + 1; else rect[2] = m + far;
      // 양 끝: 벽까지 65cm 안이고 그 사이가 마루가 아니면 벽까지 이어진 조리대예요
      for (const dir of [-1, 1]) { const at = hz ? (dir < 0 ? rect[0] : rect[2] - 1) : (dir < 0 ? rect[1] : rect[3] - 1), mid = hz ? (rect[1] + rect[3]) >> 1 : (rect[0] + rect[2]) >> 1; let t = 1, fl = 0, n = 0, hit = false;
        for (; t < px(650); t++) { const q = at + dir * t; if (hz ? solid(q, mid) : solid(mid, q)) { hit = true; break; } for (let z = hz ? rect[1] : rect[0]; z < (hz ? rect[3] : rect[2]); z += 2) { n++; if (isFloor(hz ? z * W + q : q * W + z)) fl++; } }
        if (hit && t > 1 && fl < n * .35) rect[(hz ? 0 : 1) + (dir > 0 ? 2 : 0)] = dir < 0 ? at - t + 1 : at + t; }
      const fit = snug(rect); tops.push(fit); add('counter', fit);
    }
    const inTop = (x, y) => tops.some(r => x >= r[0] - 2 && x <= r[2] + 2 && y >= r[1] - 2 && y <= r[3] + 2);
    // 3) 붙박이장: 나란히 붙은 칸은 하나로 이어서 세워요. 조리대 위(상부장)는 빼요
    { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (shelf[y * W + x] && inTop(x, y)) shelf[y * W + x] = 0;
      const j = close(shelf, W, H, Math.max(3, Math.round(px(70)) | 1)); for (let i = 0; i < N; i++) if (wall[i]) j[i] = 0;
      const { lab, comps } = components(j, W, H);
      for (const c of comps) {
        
        const sw = c.x1 - c.x0, sub = new Uint8Array(sw * (c.y1 - c.y0)); for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (lab[y * W + x] === c.id) sub[(y - c.y0) * sw + x - c.x0] = 1;
        const parts = wallRects(sub, sw, c.y1 - c.y0, Math.max(2, Math.round(px(180)))).map(r => snug([r[0] + c.x0, r[1] + c.y0, r[2] + c.x0, r[3] + c.y0]));
        if (parts.length && c.n * mmPerPx * mmPerPx / 1e6 >= .15) add('cabinet', [Math.min(...parts.map(r => r[0])), Math.min(...parts.map(r => r[1])), Math.max(...parts.map(r => r[2])), Math.max(...parts.map(r => r[3]))], parts);
      } }
    // 4) 욕실 설비: 색기 없는 흰색 덩어리
    for (const f of sanitary(P, wall, lite, components(free, W, H).lab, mmPerPx, inTop, true)) add(f.kind, f.rect, null, f.back ? { back: f.back } : null);
    return res;
  }
  // 주방 상판은 개수대·가스레인지 그림 때문에 끊겨 보여서, 주변의 밝은 무채색을 넉넉히 이어 붙여요
  function refineCounter(f, P, wall, out, block, mmPerPx) {
    const { W, mn, sat } = P, pad = Math.round(300 / mmPerPx);
    const x0 = Math.max(0, f.rect[0] - pad), y0 = Math.max(0, f.rect[1] - pad), x1 = Math.min(W, f.rect[2] + pad), y1 = Math.min(P.H, f.rect[3] + pad);
    const w = x1 - x0, h = y1 - y0; let m = new Uint8Array(w * h);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (!wall[i] && !out[i] && !block[i] && mn[i] >= (fixtures.floorLT > 219 ? fixtures.floorLT : 160) && sat[i] <= 12) m[(y - y0) * w + x - x0] = 1; }
    const kc = Math.round(200 / mmPerPx) | 1, ko = Math.round(250 / mmPerPx) | 1;
    m = open(close(m, w, h, kc), w, h, ko);
    const { lab, comps } = components(m, w, h);
    const cx = Math.round((f.parts[0][0] + f.parts[0][2]) / 2) - x0, cy = Math.round((f.parts[0][1] + f.parts[0][3]) / 2) - y0;
    let id = lab[cy * w + cx];
    if (!id && comps.length) id = comps.reduce((a, b) => a.n > b.n ? a : b).id;
    if (!id) return;
    const sub = new Uint8Array(w * h); for (let i = 0; i < sub.length; i++) sub[i] = lab[i] === id ? 1 : 0;
    f.parts = rects(sub, w, h, (200 / mmPerPx) ** 2).map(r => [r[0] + x0, r[1] + y0, r[2] + x0, r[3] + y0]);
  }
  function ring(P, wall, c, mmPerPx) {
    const { W, H, mn, sat } = P, d = Math.max(2, Math.round(120 / mmPerPx));
    let n = 0, s = 0, b = 0;
    for (let y = c.y0 - d; y < c.y1 + d; y++) for (let x = c.x0 - d; x < c.x1 + d; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1) continue;
      const i = y * W + x; if (wall[i]) continue;
      n++; s += sat[i]; b += mn[i];
    }
    return n ? { sat: s / n, bright: b / n } : { sat: 99, bright: 0 };
  }
  // 사각형 한 변에서 바깥쪽으로 가장 가까운 벽까지 거리(px)
  function wallDist(wall, P, at, a0, a1, dx, dy) {
    const { W, H } = P; let best = 1e9;
    for (let a = a0; a < a1; a += 2) {
      for (let k = 1; k < 80; k++) {
        const x = dx ? at + dx * k : a, y = dy ? at + dy * k : a;
        if (x < 0 || y < 0 || x >= W || y >= H) break;
        if (wall[y * W + x]) { if (k < best) best = k; break; }
      }
    }
    return best;
  }
  function classify(f, wall, P, mmPerPx) {
    if (f.tone === 'dark') return f.area >= .1 ? 'shaft' : null;
    const wet = f.ring.sat < 22;   // 주변이 무채색 타일이면 욕실·현관 같은 곳
    const { L, D } = f;
    if (L >= 1900 && D <= 1000) return 'counter';   // 욕조보다 긴 건 주방 상판
    if (wet) {
      if (L >= 1150 && D >= 600 && f.fill > .6) return 'tub';
      if (L >= 300 && L <= 850 && D >= 220 && D <= 560) {
        // 변기는 긴 쪽이 벽과 수직, 세면대는 긴 쪽이 벽과 나란해요
        const [x0, y0, x1, y1] = f.rect, horiz = (x1 - x0) >= (y1 - y0);
        const d = { l: wallDist(wall, P, x0, y0, y1, -1, 0), r: wallDist(wall, P, x1, y0, y1, 1, 0), t: wallDist(wall, P, y0, x0, x1, 0, -1), b: wallDist(wall, P, y1, x0, x1, 0, 1) };
        const ends = horiz ? ['l', 'r'] : ['t', 'b'], endNear = ends.reduce((a, b) => d[a] <= d[b] ? a : b);
        const anyNear = Object.keys(d).reduce((a, b) => d[a] <= d[b] ? a : b);
        const near = d[anyNear] <= 4 ? anyNear : (d[endNear] * mmPerPx <= 400 ? endNear : anyNear), gap = d[near];
        // 세면대는 벽에 딱 붙어 있고, 변기는 물탱크만큼 벽에서 떨어져 그려져요
        if (gap <= 4) return f.fill > .95 ? null : (D >= 280 ? 'basin' : null);
        if (gap * mmPerPx <= 400) {
          const r = f.rect.slice();
          if (near === 'l') r[0] -= gap; else if (near === 'r') r[2] += gap; else if (near === 't') r[1] -= gap; else r[3] += gap;
          const tank = near === 'l' ? [r[0], f.rect[1], f.rect[0], f.rect[3]] : near === 'r' ? [f.rect[2], f.rect[1], r[2], f.rect[3]] : near === 't' ? [f.rect[0], r[1], f.rect[2], f.rect[1]] : [f.rect[0], f.rect[3], f.rect[2], r[3]];
          f.rect = r; f.parts = [...f.parts, tank];
          return 'toilet';
        }
        if (D >= 280) return 'basin';
        return null;
      }
      if (D < 480 && L >= 800) return 'cabinet';
      if (L <= 1000 && D >= 300) return 'basin';
      return null;
    }
    if (D <= 1000 && L >= 700) return 'counter';
    if (D >= 1000 && f.fill < .7) return 'counter';   // ㄱ자 주방 상판
    // 그 밖에 바닥 위에 그려진 하얀 붙박이(신발장·수납장·선반 등)
    if (f.fill >= .7 && f.area >= .12 && f.area <= 2.5 && D >= 250) return D <= 700 && L >= 600 ? 'cabinet' : 'misc';
    return null;
  }


  // 글자 읽기 전에 바닥 무늬·벽·색칠을 지우고 글자 모양의 검은 점만 남겨요 (마루 무늬 위 '거실' 같은 글자를 잘 읽게)
  function cleanText(hi) {
    const P = pixels(hi), { W, H, gray, sat } = P, m = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) m[i] = gray[i] < 105 && sat[i] < 60 ? 1 : 0;
    const { lab, comps } = components(m, W, H), big = Math.max(W, H) * .022, keep = new Uint8Array(comps.length + 1);
    for (const c of comps) { const w = c.x1 - c.x0, h = c.y1 - c.y0; keep[c.id] = w < big && h < big && c.n >= 4 && !(Math.min(w, h) > big * .35) && !(c.n > w * h * .85 && Math.max(w, h) < big * .4) ? 1 : 0; }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let i = 0, j = 0; i < m.length; i++, j += 4) { const v = m[i] && keep[lab[i]] ? 0 : 255; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; }
    g.putImageData(im, 0, 0);
    if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.clean = c;
    return c;
  }
  // 어두운 글자만 검게 남긴 그림 (덩어리 거르지 않음). 타일 바닥 위 '욕실'처럼 글자가 바닥 선과 붙은 경우
  // cleanText의 덩어리 거르기가 글자까지 지워 버려서, 거르지 않은 그림도 함께 읽어요(소사벌·청주 이미지 실측).
  // scale<1이면 줄여서 읽어요: 흐린 글자는 절반 크기가 더 잘 읽히는 양식이 있어요(민락 침실·거실 실측).
  function binText(hi, scale, th, satMax) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(hi.width * scale)); c.height = Math.max(1, Math.round(hi.height * scale));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(hi, 0, 0, c.width, c.height);
    const P = pixels(c), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0, j = 0; i < P.gray.length; i++, j += 4) { const v = P.gray[i] < th && P.sat[i] < satMax ? 0 : 255; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; }
    g.putImageData(im, 0, 0);
    return c;
  }
  // 이름처럼 생긴 글자 묶음(가로로 2~7글자)을 찾아 하나씩 크게 잘라 줘요
  function nameSpots(hi) {
    const { W, H, gray, sat } = pixels(hi), m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = gray[i] < 105 && sat[i] < 60 ? 1 : 0;
    const mx = Math.max(W, H), h0 = mx * .009, h1 = mx * .042, cs = components(m, W, H).comps.filter(q => { const w = q.x1 - q.x0, h = q.y1 - q.y0; return q.n >= 6 && Math.max(w, h) <= h1 * 1.4 && h <= h1 && (Math.min(w, h) < h1 * .45 || q.n < w * h * .6); }).map(q => ({ x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 }));
    let gs = cs.sort((a, b) => a.x0 - b.x0), go = true;
    while (go) {   // 가까운 획끼리 글자로, 글자끼리 이름으로 묶어요
      go = false; const nx = [];
      for (const g of gs) {
        const q = nx.find(o => { const u = Math.max(o.y1, g.y1) - Math.min(o.y0, g.y0), gx = Math.max(o.x0, g.x0) - Math.min(o.x1, g.x1), gy = Math.max(o.y0, g.y0) - Math.min(o.y1, g.y1); return u <= h1 && gx < h0 * .8 && gy < h0 * .5; });
        if (q) { q.x0 = Math.min(q.x0, g.x0); q.y0 = Math.min(q.y0, g.y0); q.x1 = Math.max(q.x1, g.x1); q.y1 = Math.max(q.y1, g.y1); go = true; } else nx.push({ ...g });
      }
      gs = nx;
    }
    return gs.filter(g => { const w = g.x1 - g.x0, h = g.y1 - g.y0; return h >= h0 && h <= h1 && w > h * 1.4 && w < h * 8; }).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0)).slice(0, 36).map(g => {
      const h = g.y1 - g.y0, p = Math.round(h * .5), k = 44 / h, o = document.createElement('canvas'); o.width = Math.round((g.x1 - g.x0 + p * 2) * k); o.height = Math.round((h + p * 2) * k);
      const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high'; x.drawImage(hi, g.x0 - p * .3, g.y0 - p * .3, g.x1 - g.x0 + p * .6, h + p * .6, p * .7 * k, p * .7 * k, (g.x1 - g.x0 + p * .6) * k, (h + p * .6) * k);
      // 글자 색만 남기고 바닥 무늬는 하얗게
      const im = x.getImageData(0, 0, o.width, o.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10, u = v < 80 ? 0 : v > 165 ? 255 : (v - 80) * 3; d[i] = d[i + 1] = d[i + 2] = u; } x.putImageData(im, 0, 0);
      return { canvas: o, box: g };
    });
  }
  // ---------- 5. 방 이름 (한글 읽기) ----------
  async function readRooms(hi, scaleToPlan, onStep, opt = {}) {
    const s2p = scaleToPlan;
    onStep && onStep('방 이름을 읽는 중이에요');
    const w = await worker('kor');
    await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '11' });
    const out = [];
    // 이름 후보에 상자·신뢰도·패스 출처를 내부 메타데이터로 함께 넘겨요(집 데이터 스키마는 그대로예요)
    const mk = (wd, name) => ({ name, x: (wd.bbox.x0 + wd.bbox.x1) / 2 * s2p, y: (wd.bbox.y0 + wd.bbox.y1) / 2 * s2p, box: [wd.bbox.x0 * s2p, wd.bbox.y0 * s2p, wd.bbox.x1 * s2p, wd.bbox.y1 * s2p], conf: wd.confidence, pass: wd.pass, raw: wd.text });
    const snap = wd => ({ t: wd.text, c: Math.round(wd.confidence), b: [wd.bbox.x0, wd.bbox.y0, wd.bbox.x1, wd.bbox.y1].map(Math.round) });
    if (window.MIRIJIP_DEBUG) Object.assign(window.MIRIJIP_DEBUG, { kor: [], ocrRaw: [], ocrMerged: [] });
    // 읽은 단어들을 방 이름 후보로 바꿔 out에 쌓아요 (패스 순서가 곧 중복 제거 우선순위예요)
    const collect = (merged, coreOnly) => {
      for (const wd of merged) {
        const t = fixKo(wd.text.replace(/\s/g, '').replace(/^[^가-힣0-9]+/, '').replace(/[^가-힣0-9]+$/, ''));   // 앞뒤 잡음 기호(”코니, 힘실)) 등)는 떼요
        const base = t.replace(/[0-9]/g, '');
        let hit = ROOM_WORDS.find(r => base === r || (base.length >= 2 && r.startsWith(base) && base.length >= r.length - 1));
        if (!hit && /거실/.test(t) && /침실/.test(t)) hit = '거실/침실';   // 원룸형 '거실/침실' 표기 (소사벌 실측)
        if (!hit && /(공용|부부)욕실/.test(t)) hit = '욕실';
        if (!hit && /방\/식당|주방/.test(t)) hit = '주방/식당';
        if (!hit && /^침실?[0-9]?$/.test(t) && /[0-9실]/.test(t.slice(1))) hit = '침실';
        if (!hit && /^욕실?[0-9]?$/.test(t) && /[0-9실]/.test(t.slice(1))) hit = '욕실';
        if (!hit && /식당/.test(t)) hit = '주방/식당';
        if (!hit && base === '코니') hit = '발코니';   // 발코니에서 '발'만 떨어져 읽힌 경우
        // '실1'처럼 앞 글자가 떨어진 이름은 침실인지 욕실인지 글자만으로 알 수 없어요.
        // 그대로 넘기면 rooms()가 그 방 넓이로 가려요(넓으면 침실, 좁으면 욕실).
        if (!hit && /^실[0-9]?$/.test(t)) { out.push(mk(wd, t)); continue; }
        // '실'이 '일/살'로 뭉개져 읽힌 경우(민락 침실2 '일2')도 같은 힌트로 넘겨요.
        // '욱일'은 욕실 오독이라 넣지 않아요(고산 부부욕실이 침실로 잡혔어요).
        if (!hit && /^[힘림즐]?일[0-9]?$/.test(t) && t.length >= 2) { out.push(mk(wd, '실' + (t.match(/[0-9]/) || [''])[0])); continue; }
        if (!hit && /^살[0-9]$/.test(t)) { out.push(mk(wd, '실' + t[1])); continue; }
        if (!hit && t === '현') hit = '현관';   // 현관의 '관'이 떨어져 '현'만 읽히는 경우(민락·기준 JPG 실측)
        if (!hit && t.length <= 5 && (/\/당$/.test(t) || /^.\/식/.test(t))) hit = '주방/식당';   // '망/당'·'푸/식'처럼 앞뒤가 뭉개진 주방/식당
        if (!hit) hit = fuzzyRoom(base);
        if (!hit) continue;
        // 블록 패스는 거실·침실 구제 전용이에요: '기실→실외기실' 같은 작은 이름 오인(민락 실측)은 받지 않아요
        if (coreOnly && !/거실|침실|욕실|현관|주방|식당/.test(hit)) continue;
        const num = (t.match(/[0-9]/) || [''])[0];
        // 번호는 침실·욕실·발코니만, 1~4만 인정해요. '침실7·욕실7'은 치수·면적표 숫자가 붙은 오독이라
        // 번호를 떼면 뒤 번호 채우기가 빈 번호로 바로잡아요(인천가정2 검증 세트 실측).
        const name = hit + (num && num >= '1' && num <= '4' && /^(침실|욕실|발코니)$/.test(hit) ? num : '');
        out.push(mk(wd, name));
      }
    };
    // 패스 하나 실행: 좌표를 hi 기준으로 되돌리고, 조각을 이어 붙여(0.7배·1.6배) 후보로 쌓아요
    const runPass = async (label, canvas, coordK, coreOnly) => {
      const t0 = performance.now();
      const r = await w.recognize(canvas);
      if (coordK !== 1) r.data.words.forEach(wd => { wd.bbox.x0 *= coordK; wd.bbox.x1 *= coordK; wd.bbox.y0 *= coordK; wd.bbox.y1 *= coordK; });
      if (window.MIRIJIP_DEBUG) {
        (window.MIRIJIP_DEBUG.ocrPasses = window.MIRIJIP_DEBUG.ocrPasses || []).push({ label, ms: Math.round(performance.now() - t0), words: r.data.words.length });
        // 탈락 지점 확정용 덤프: 패스별 원본 단어(좌표는 hi 기준). 조각 잇기가 단어를 바꾸므로 잇기 전에 찍어요
        window.MIRIJIP_DEBUG.ocrRaw.push({ pass: label, words: r.data.words.map(snap) });
      }
      // 작은 그림은 한 이름이 두 조각(알 + 파름)으로 읽히기도 해서, 조금 더 멀리 떨어진 조각까지 이어 붙인 것도 함께 봐요
      if (opt.words) opt.words.push(...r.data.words.map(wd => ({ t: wd.text, c: wd.confidence, pass: label, x: (wd.bbox.x0 + wd.bbox.x1) / 2 * s2p, y: (wd.bbox.y0 + wd.bbox.y1) / 2 * s2p })));
      const merged = mergeLine(r.data.words).concat(mergeLine(r.data.words, 1.6)).map(wd => Object.assign(wd, { pass: label }));
      if (window.MIRIJIP_DEBUG) { window.MIRIJIP_DEBUG.kor.push(...merged.map(x => x.text)); window.MIRIJIP_DEBUG.ocrMerged.push(...merged.map(wd => ({ pass: label, ...snap(wd) }))); }
      collect(merged, coreOnly);
    };
    const has = re => out.some(r => re.test(r.name));
    // 원본·무늬 지운 그림·어두운 글자만 남긴 그림·절반 그림을 읽어요 (글꼴·바닥색에 따라 읽히는 쪽이 달라요)
    const half = binText(hi, .5, 140, 80);   // 흐린 글자는 절반 크기가 더 잘 읽히는 양식이 있어요(민락 침실·거실 실측)
    const passes = [['원본', () => hi, 1], ['무늬제거', () => cleanText(hi), 1], ['어두운글자', () => binText(hi, 1, 105, 60), 1], ['절반', () => half, 2]];
    for (let i = 0; i < passes.length; i++) {
      onStep && onStep(`방 이름을 읽는 중이에요 (${i + 1}/5)`);
      await runPass(passes[i][0], passes[i][1](), passes[i][2]);
    }
    // 1.5배 확대는 가장 비싼 패스(면적 2.25배)예요. 핵심 이름이 다 모이고 이름도 충분히 많으면 건너뛰어요.
    // 확대가 구한 실측(민락 현·침실2, 기준 JPG 현관)은 핵심 이름이 비는 모양이라, 그때는 지금처럼 끝까지 읽어요.
    const coreAll = has(/거실/) && has(/침실/) && has(/욕실|화장실/) && has(/현관/) && has(/주방|식당/);
    if (!(coreAll && new Set(out.map(r => r.name)).size >= 9)) {
      onStep && onStep('방 이름을 읽는 중이에요 (5/5)');
      await runPass('확대', binText(hi, 1.5, 120, 70), 1 / 1.5);
    }
    // 거실·침실이 끝까지 없으면, 흩어진 글자 찾기(psm 11)가 놓친 작은 글자를 블록 단위(psm 6)로 한 번 더 봐요.
    // 민락 이미지 실측: 절반 그림 psm 6에서 '거실'(86)·'임실1'이 읽혔어요(psm 11 다섯 패스에서는 토큰 자체가 없었어요).
    if (!has(/거실/) || !has(/침실/)) {
      onStep && onStep('방 이름을 한 번 더 읽는 중이에요');
      await w.setParameters({ tessedit_pageseg_mode: '6' });
      await runPass('절반·블록', half, 2, true);
      if (!has(/거실/) || !has(/침실/)) await runPass('원본·블록', hi, 1, true);
      await w.setParameters({ tessedit_pageseg_mode: '11' });
    }
    // 이름 글자가 있는 자리만 하나씩 크게 잘라, 방 이름에 쓰는 글자만 써서 다시 읽어요.
    // 흰 테두리를 두른 이름(오산세교 A5)은 전체 그림에서 '즈바'·'요식1'·'침22'처럼 뭉개져 읽혀서, 이 읽기 결과를 가장 먼저 믿어요.
    if (!opt.exact) {
      const spots = nameSpots(hi);
      if (spots.length) {
        onStep && onStep('방 이름을 하나씩 다시 읽는 중이에요');
        await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: [...new Set(ROOM_WORDS.join('') + '안부공용맘/1234')].join('') });
        const hits = [];
        for (const s of spots) {
          const { data } = await w.recognize(s.canvas), t = (data.text || '').replace(/\s/g, '');
          const nm = exactRoom(t) || (/^(부부|공용|안방)욕실\d?$/.test(t) ? '욕실' : null) || (/^주방\/?식당$/.test(t) ? '주방/식당' : null);
          if (window.MIRIJIP_DEBUG) (window.MIRIJIP_DEBUG.spots = window.MIRIJIP_DEBUG.spots || []).push(t + ':' + Math.round(data.confidence) + (nm ? '*' : ''));
          if (nm && data.confidence >= 60) hits.push(mk({ bbox: s.box, confidence: data.confidence, text: t, pass: '이름자리' }, nm));
        }
        await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
        // 같은 자리에서 다르게 읽은 이름은 이쪽으로 바꿔요
        for (const h of hits) for (let i = out.length - 1; i >= 0; i--) { const o = out[i]; if (o.x > h.box[0] - 8 && o.x < h.box[2] + 8 && Math.abs(o.y - h.y) < (h.box[3] - h.box[1]) * .8 && !(o.name.startsWith(h.name) && o.name.length > h.name.length)) out.splice(i, 1); }
        out.unshift(...hits);
      }
    }
    // 같은 이름 근처 중복 제거 (두 번 읽은 것), 번호 없는 이름 옆에 번호 있는 같은 이름이 있으면 번호 있는 쪽을 써요
    const far = r => out.some(q => q !== r && q.name.startsWith(r.name) && q.name.length > r.name.length && Math.hypot(q.x - r.x, q.y - r.y) < 60);
    const fin = out.filter((r, i) => !far(r) && !out.some((q, j) => j < i && q.name === r.name && Math.hypot(q.x - r.x, q.y - r.y) < 60));
    if (window.MIRIJIP_DEBUG) { window.MIRIJIP_DEBUG.ocrNames = fin; window.MIRIJIP_DEBUG.ocrDropped = out.filter(r => !fin.includes(r)); }
    return fin;
  }
  // 그림의 글자를 자리와 함께 그대로 읽기(면적 표 찾기에 써요)
  async function readWords(cv) {
    const w = await worker('kor'); await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '11' });
    return ((await w.recognize(cv)).data.words || []).map(q => ({ t: q.text, c: q.confidence, x0: q.bbox.x0, y0: q.bbox.y0, x1: q.bbox.x1, y1: q.bbox.y1 }));
  }
  // 이 그림에 방 이름이 몇 가지나 적혀 있는지 빠르게 세요(한 번만 읽기). 다락·부분 확대 그림과 진짜 평면도를 가르는 데 써요
  async function countNames(c) {
    const w = await worker('kor'); await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '11' });
    const got = new Set();
    for (const cv of [c, binText(c, 1, 120, 70)]) {
      for (const wd of mergeLine((await w.recognize(cv)).data.words)) { const n = exactRoom(fixKo(wd.text.replace(/\s/g, '').replace(/^[^가-힣0-9]+|[^가-힣0-9]+$/g, ''))); if (n) got.add(n); }
      if (got.size >= 5) break;
    }
    return got.size;
  }
  // 이 글꼴에서 자주 틀리게 읽히는 글자를 바로잡아요 (슬·술→실, 좁→침, 장고→창고 등)
  function fixKo(t) {
    t = t.replace(/[슬술싈쉴]/g, '실').replace(/^헌관/, '현관').replace(/^[좁짐칩칭]/, '침').replace(/장고$/, '창고').replace(/벌고니|바크니|벌코니|발고니/g, '발코니');
    // 마루 무늬 위 작은 글자에서 자주 나오는 오독 (민락·소사벌 이미지 실측): 힘일/림살→침실, 주망/주밍→주방, 현곤→현관, 빌코니→발코니
    t = t.replace(/^[힘림즐](일|살|실)/, '침실').replace(/^임실/, '침실').replace(/^주[망밍명]/, '주방').replace(/^현곤/, '현관').replace(/^빌코니/, '발코니').replace(/[씨시]당$/, '식당').replace(/\/딩$/, '/당').replace(/^거일/, '거실');
    if (/^거실?$/.test(t) || t === '거슬' || t === '거위') t = '거실';
    if (/^드?레?스?룸$/.test(t) && t.length >= 2) t = '드레스룸';
    if (/^알?[파퍼][룸름롬]$/.test(t)) t = '알파룸';
    if (/^방\/식/.test(t)) t = '방/식당';
    return t;
  }
  // 한두 글자 잘못 읽힌 이름 맞추기 (헌관→현관, 알파름→알파룸, 관항고→현관창고, 도실→다용도실)
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function fuzzyRoom(base) {
    if (!/^[가-힣]{2,5}$/.test(base)) return null;
    const ends = ROOM_WORDS.filter(r => r !== '현관팬트리' && r.length >= 4 && r.endsWith(base));
    if (ends.length === 1) return ends[0];
    let best = null, bd = 9, tie = false;
    for (const r of ROOM_WORDS) {
      if (r === '현관팬트리') continue;   // PDF 글자층·두 줄 이름에서만 써요
      const d = lev(base, r), lim = r.length >= 4 ? 2 : 1;
      if (d > lim || r.length === 2) continue;   // 두 글자 이름은 잡음(재·새재 등)과 헷갈려서 짐작하지 않아요
      if (d < bd) { best = r; bd = d; tie = false; } else if (d === bd) tie = true;
    }
    return tie ? null : best;
  }
  function mergeLine(words, gapK = .7) {
    // 한 글자씩 떨어져 읽힌 글자를 같은 줄끼리 이어 붙여요
    const ws = (words || []).filter(w => w.confidence >= 20 && w.text.trim())   // 작은 방 이름은 신뢰도 20대도 있어요(민락 '힘' 29). 이름 맞추기가 엄격해서 잡음은 걸러져요.map(w => ({ text: w.text.trim(), confidence: w.confidence, bbox: { ...w.bbox } }))
      .sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const merged = [];
    for (const w of ws) {
      const h = w.bbox.y1 - w.bbox.y0;
      const m = merged.find(q => { const qh = q.bbox.y1 - q.bbox.y0, cyq = (q.bbox.y0 + q.bbox.y1) / 2, cyw = (w.bbox.y0 + w.bbox.y1) / 2;
        return Math.abs(cyq - cyw) < Math.max(qh, h) * .45 && w.bbox.x0 - q.bbox.x1 < Math.max(qh, h) * gapK && w.bbox.x0 >= q.bbox.x1 - h * .3; });
      if (m) { m.text += w.text; m.bbox.x1 = Math.max(m.bbox.x1, w.bbox.x1); m.bbox.y0 = Math.min(m.bbox.y0, w.bbox.y0); m.bbox.y1 = Math.max(m.bbox.y1, w.bbox.y1); }
      else merged.push(w);
    }
    return merged;
  }
  // 방 면적: 벽과 문틈을 막고 이름 위치에서부터 채워요
  function roomArea(P, wall, out, opens, fixturesList, x, y, mmPerPx) {
    const { W, H } = P, bar = wall.slice();
    for (const o of opens) for (let yy = o.rect[1]; yy < o.rect[3]; yy++) bar.fill(1, yy * W + o.rect[0], yy * W + o.rect[2]);
    const seen = new Uint8Array(W * H), st = new Int32Array(W * H); let sp = 0, n = 0;
    const s0 = (y | 0) * W + (x | 0); if (bar[s0] || out[s0]) return null;
    seen[s0] = 1; st[sp++] = s0;
    while (sp) {
      const p = st[--sp], px = p % W; n++;
      if (out[p]) return null;
      for (const q of [px > 0 ? p - 1 : -1, px < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && !seen[q] && !bar[q]) { seen[q] = 1; st[sp++] = q; }
    }
    return n * mmPerPx * mmPerPx / 1e6;
  }


  // 발코니 확장 점선 찾기: 평면도에서 확장 전 바깥벽 자리는 가는 검은 점선으로 그려요.
  // 점선에서 바깥쪽 벽까지(0.7~2.6m)가 확장된 부분이에요. 방마다 늘어난 면적(㎡)을 돌려줘요.
  function dashExt(P, wall, out, lab, mmPerPx, fx) {
    const { W, H, gray, sat } = P, dk = i => gray[i] < 120 && sat[i] < 40 && !wall[i];
    const dMax = 250 / mmPerPx, gMax = 200 / mmPerPx, segs = [];
    for (const horiz of [true, false]) {
      const L = horiz ? H : W, M = horiz ? W : H, id = (a, b) => horiz ? a * W + b : b * W + a;
      for (let a = 1; a < L - 1; a++) {
        let chain = [];
        const flush = () => {
          if (chain.length >= 6) {
            const ls = chain.map(([s, e]) => e - s), m = ls.reduce((x, y) => x + y) / ls.length;
            const sd = Math.sqrt(ls.reduce((x, y) => x + (y - m) ** 2, 0) / ls.length);
            if ((chain[chain.length - 1][1] - chain[0][0]) * mmPerPx >= 1000 && sd <= Math.max(2, m * .35)) segs.push({ horiz, a, b0: chain[0][0], b1: chain[chain.length - 1][1] });
          }
          chain = [];
        };
        for (let b = 0; b < M;) {
          if (!dk(id(a, b))) { b++; continue; }
          const s = b; while (b < M && dk(id(a, b))) b++;
          const c = (s + b) >> 1, ok = b - s >= 2 && b - s <= dMax && (!dk(id(a - 1, c)) || !dk(id(a + 1, c)));
          if (ok && chain.length && s - chain[chain.length - 1][1] <= gMax) chain.push([s, b]);
          else { flush(); if (ok) chain.push([s, b]); }
        }
        flush();
      }
    }
    // 가까운 줄(두 줄 점선 포함)을 하나로 묶어요
    const near = 500 / mmPerPx, lines = [];
    for (const g of segs) {
      const l = lines.find(q => q.horiz === g.horiz && Math.abs(q.a - g.a) <= near && g.b0 < q.b1 && g.b1 > q.b0);
      if (l) { l.as.push(g.a); l.b0 = Math.min(l.b0, g.b0); l.b1 = Math.max(l.b1, g.b1); l.a = (Math.min(...l.as) + Math.max(...l.as)) / 2; }
      else lines.push({ horiz: g.horiz, a: g.a, as: [g.a], b0: g.b0, b1: g.b1 });
    }
    // 점선 하나가 방 사이 벽을 건너 두 방에 걸쳐 있으면 벽에서 잘라 방마다 따로 계산해요
    const parts = [];
    for (const l of lines) {
      const a0 = Math.round(l.a), id = (a, b) => l.horiz ? a * W + b : b * W + a;
      let s0 = l.b0, inWall = false;
      for (let b = Math.round(l.b0); b <= l.b1; b++) {
        const w = wall[id(a0, b)] || wall[id(Math.round(Math.min(...l.as)), b)] || wall[id(Math.round(Math.max(...l.as)), b)];
        if (w && !inWall) { if ((b - s0) * mmPerPx >= 600) parts.push(Object.assign({}, l, { b0: s0, b1: b })); inWall = true; }
        else if (!w && inWall) { s0 = b; inWall = false; }
      }
      if (!inWall && (l.b1 - s0) * mmPerPx >= 600) parts.push(Object.assign({}, l, { b0: s0, b1: l.b1 }));
    }
    const res = [];
    for (const l of parts) {
      const id = (a, b) => l.horiz ? a * W + b : b * W + a, L = l.horiz ? H : W, a0 = Math.round(l.a);
      let best = null;
      for (const dir of [-1, 1]) {
        const ds = [];
        // 점선을 따라 약 8cm마다 재요. 창문 자리는 벽 속으로 움푹 들어가 있어서, 벽이 있는 곳(짧은 쪽) 값을 써요
        const step = Math.max(1, Math.round(80 / mmPerPx));
        for (let b = Math.round(l.b0 + step); b < l.b1 - step; b += step) {
          let a = a0, n = 0;
          while (a > 0 && a < L - 1 && !wall[id(a, b)] && n * mmPerPx < 3000) { a += dir; n++; }
          if (!wall[id(a, b)]) continue;
          let k = 0; while (a > 0 && a < L - 1 && wall[id(a, b)] && k * mmPerPx < 700) { a += dir; k++; }
          let o = false, j = 0; for (; j < 300 / mmPerPx && a > 0 && a < L - 1; j++, a += dir) if (out[id(a, b)]) { o = true; break; }
          const mm = n * mmPerPx; if (o && mm >= 700 && mm <= 2600) ds.push([n, k, n + k + j]);
        }
        if (ds.length >= 3) { ds.sort((x, y) => x[0] - y[0]); const q = ds[Math.floor(ds.length * .15)], d = q[0], k = q[1], o = q[2]; if (!best || d < best.d) best = { dir, d, k, o }; }
      }
      if (!best) continue;
      // 점선과 바깥벽 사이에 주방 조리대·수납장 같은 붙박이가 있으면 확장선이 아니라 상부장 같은 선이에요
      const sa = Math.min(a0, a0 + best.dir * best.d), sb = Math.max(a0, a0 + best.dir * best.d);
      if ((fx || []).some(f => /counter|cabinet|tub|toilet|basin/.test(f.kind) && (() => { const cb = l.horiz ? (f.rect[0] + f.rect[2]) / 2 : (f.rect[1] + f.rect[3]) / 2, ca = l.horiz ? (f.rect[1] + f.rect[3]) / 2 : (f.rect[0] + f.rect[2]) / 2; return cb > l.b0 && cb < l.b1 && ca > sa && ca < sb; })())) continue;
      // 점선이 지나는 방(덩어리)을 찾아 그 방의 폭만큼 계산해요
      const bm = Math.round((l.b0 + l.b1) / 2);
      let c = 0; for (const off of [0, -3, 3, -6, 6]) { const a = a0 + off; if (a > 0 && a < L && lab[id(a, bm)]) { c = lab[id(a, bm)]; break; } }
      if (!c) continue;
            const ar = Math.round(a0 + best.dir * Math.min(best.d / 2, 300 / mmPerPx)), M = l.horiz ? W : H;
      // 공동주택 면적 규칙: 바깥벽은 벽 안쪽 면까지, 방 사이 벽은 벽 가운데까지 재요 (PDF 실별면적 표와 1% 안에서 맞는 것을 확인했어요)
      const side = st => { let b = bm, n = 0; while (b > 0 && b < M - 1 && !wall[id(ar, b)] && n < M) { b += st; n++; } let k = 0; while (b > 0 && b < M - 1 && wall[id(ar, b)] && k * mmPerPx < 400) { b += st; k++; } let o = false; for (let j = 0; j < 250 / mmPerPx && b > 0 && b < M - 1; j++, b += st) if (out[id(ar, b)]) { o = true; break; } return [n, k, o]; };
      const [n1, k1, o1] = side(-1), [n2, k2, o2] = side(1), seg = l.b1 - l.b0;
      const w = n1 + n2 > seg * 1.25 ? seg : n1 + n2 + (o1 ? 0 : k1 / 2) + (o2 ? 0 : k2 / 2);
      // 점선이 두 줄(옛 바깥벽의 안쪽·바깥 면)이면 방 쪽 줄이 확장 전 경계예요. 거기서 새 바깥벽 안쪽 면까지가 늘어난 깊이예요
      const aRoom = best.dir > 0 ? Math.min(...l.as) : Math.max(...l.as);
      const d = best.d + Math.abs(a0 - aRoom);
      const x = l.horiz ? bm : a0 + best.dir * best.d / 2, y = l.horiz ? a0 + best.dir * best.d / 2 : bm;
      // 화면에 보여줄 확장 부분(바닥 사각형)과 점선 위치
      const sb0 = n1 + n2 > seg * 1.25 ? l.b0 : bm - n1, sb1 = n1 + n2 > seg * 1.25 ? l.b1 : bm + n2, za = aRoom, zb = aRoom + best.dir * d;
      const rows = [...new Set(l.as)].sort((p, q) => p - q), grp = [];
      for (const r of rows) { const gg = grp[grp.length - 1]; if (gg && r - gg[gg.length - 1] <= 3) gg.push(r); else grp.push([r]); }
      const mk = (a0_, a1_, b0_, b1_) => l.horiz ? [b0_, Math.min(a0_, a1_), b1_, Math.max(a0_, a1_)] : [Math.min(a0_, a1_), b0_, Math.max(a0_, a1_), b1_];
      const zone = { rect: mk(za, zb, sb0, sb1), lines: grp.map(gg => { const a = gg.reduce((p, q) => p + q, 0) / gg.length; return l.horiz ? [l.b0, a, l.b1, a] : [a, l.b0, a, l.b1]; }) };
      res.push({ comp: c, ext: w * d * mmPerPx * mmPerPx / 1e6, x, y, zone, wMm: Math.round(w * mmPerPx), dMm: Math.round(d * mmPerPx), o1, o2, k1, k2, seg: Math.round((l.b1 - l.b0) * mmPerPx) });
    }
    if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.dash = { segs: segs.length, lines: parts, res };
    return res;
  }

  // 방 나누기: 벽과 문·창 자리를 막고 집 안쪽을 덩어리로 나눠요.
  // 이름을 읽은 방은 그 이름을, 못 읽은 방은 설비를 보고 이름을 붙여요.
  function rooms(A, ocr, mmPerPx) {
    // 2m가 넘거나 폭이 1m 넘는 욕조는 없어요. 복도나 드레스룸 바닥을 욕조로 보면 그 칸이 욕실이 돼 버려요
    A.fx = A.fx.filter(f => f.sure || f.kind !== 'tub' || Math.max(f.rect[2] - f.rect[0], f.rect[3] - f.rect[1]) * mmPerPx <= 2000 && Math.min(f.rect[2] - f.rect[0], f.rect[3] - f.rect[1]) * mmPerPx <= 1050);
    const { P, wall, out, opens, fx, bb } = A, { W, H } = P; let bar = wall.slice();
    // 두 줄로 쓴 이름(현관 / 창고, 실외기 / 실)은 하나로 합쳐요
    ocr = ocr.map(r => ({ ...r }));
    if (ocr.some(o => /^침실\d/.test(o.name))) ocr.forEach(o => { if (o.name === '거실/침실') o.name = '거실'; });   // 침실1·2가 따로 있으면 원룸형 표기가 아니에요
    for (const a of ocr) for (const b of ocr) {
      if (a === b || a.gone || b.gone) continue;
      const dy = (b.y - a.y) * mmPerPx, dx = Math.abs(b.x - a.x) * mmPerPx, both = a.name + b.name;
      if (dy > 80 && dy < 650 && dx < 450 && ROOM_WORDS.includes(both)) { a.name = both; a.y = (a.y + b.y) / 2; b.gone = true; }
      // 한 줄에 나란히 쓴 '거실/침실'(원룸형)이 두 이름으로 읽힌 경우
      else if (a.name === '거실' && /^침실$/.test(b.name) && Math.abs(dy) < 200 && dx < 900 && ocr.some(o => /^침실\d/.test(o.name))) b.gone = true;   // 침실1·2가 따로 있으면 원룸형이 아니라 거실 글자를 두 번 읽은 거예요
      else if (a.name === '거실' && /^침실$/.test(b.name) && Math.abs(dy) < 200 && dx < 900) { a.name = '거실/침실'; a.x = (a.x + b.x) / 2; b.gone = true; }
      // '주방 / 팬트리'는 주방에 딸린 팬트리, '침실1(안방)'은 침실1이에요
      else if (a.name === '팬트리' && b.name === '주방' && Math.abs(dy) < 200 && dx < 1500 && b.x < a.x) { a.x = (a.x + b.x) / 2; b.gone = true; }
      else if (a.name === '현관' && b.name === '팬트리' && Math.abs(dy) < 200 && dx < 1500 && b.x > a.x) { a.pantry = true; a.x = (a.x + b.x) / 2; b.gone = true; }
      else if (/^침실\d$/.test(a.name) && b.name === '안방' && Math.abs(dy) < 250 && dx < 1500) b.gone = true;
      // '현관창고'와 그 조각 '창고'를 같은 자리에서 두 번 읽은 경우
      else if (a.name !== b.name && a.name.length > b.name.length && a.name.endsWith(b.name) && !a.name.includes('/') && Math.abs(dy) < 500 && dx < 900) b.gone = true;
    }
    // 같은 자리(30cm 안)에서 서로 다른 이름으로 읽혔으면 글자 그대로 맞은 쪽, 그다음 믿음이 높은 쪽만 남겨요('거실' 자리의 '기실→실외기실')
    const sure = r => (r.raw == null || exactRoom(r.raw) ? 1000 : 0) + (r.conf || 0);
    for (const a of ocr) for (const b of ocr) if (a !== b && !a.gone && !b.gone && a.name !== b.name && !/^실\d?$/.test(a.name + b.name) && a.name.replace(/\d/g, '') !== b.name.replace(/\d/g, '') && !a.name.includes(b.name) && !b.name.includes(a.name) && Math.hypot(a.x - b.x, a.y - b.y) * mmPerPx < 300 && sure(a) >= sure(b)) b.gone = true;
    // 거실·주방처럼 한 집에 하나인 이름: 글자 그대로 읽은 것이 있으면, '거' 한 글자나 옆 글자와 길게 붙어 읽힌 것은 버려요
    for (const nm of ['거실', '주방/식당', '현관', '거실/침실']) {
      const l = ocr.filter(o => !o.gone && o.name === nm && o.raw != null), len = o => String(o.raw).replace(/[^가-힣/]/g, '').length, ok = l.filter(o => len(o) >= Math.min(2, nm.length) && len(o) <= nm.length + 1 && String(o.raw).length <= nm.length + 4);
      if (ok.length) l.forEach(o => { if (!ok.includes(o)) o.gone = true; });
    }
    // 아주 흐릿하게(믿음 30 아래) 비슷한 글자로 짐작한 이름은 문 그림 같은 것을 글자로 본 거예요
    for (const a of ocr) if (a.raw != null && a.conf < 30 && !exactRoom(a.raw) && !/^(침실|욕실|실)\d?$/.test(a.name)) a.gone = true;
    // 읽은 이름은 줄이지 않고 도면 표기 그대로 써요(예전에는 '실외기실'을 '실외기'로 줄였는데, 3D에서 잘린 이름처럼 보였어요)
    ocr = ocr.filter(r => !r.gone);
    for (const o of opens) for (let y = o.rect[1]; y < o.rect[3]; y++) bar.fill(1, y * W + o.rect[0], y * W + o.rect[2]);
    // 벽 사이 머리카락만 한 틈으로 방이 이어지지 않게 벽을 살짝 두껍게 봐요
    const rr = Math.max(1, Math.round(40 / mmPerPx));
    bar = runs(runs(bar, W, H, rr, true, false), W, H, rr, false, false);
    const free = new Uint8Array(W * H);
    for (let i = 0; i < free.length; i++) { const x = i % W, y = (i - x) / W; free[i] = !bar[i] && !out[i] && x >= bb[0] && x < bb[2] && y >= bb[1] && y < bb[3] ? 1 : 0; }
    const { lab, comps } = components(free, W, H); A.lab = lab; const A2 = mmPerPx * mmPerPx / 1e6;
    if (window.MIRIJIP_DEBUG) Object.assign(window.MIRIJIP_DEBUG, { lab, comps });
    // 벽을 살짝 두껍게 본 만큼(rr) 방 둘레가 깎였으니 둘레 × rr 만큼 되돌려 넓이를 맞춰요
    const per = new Float64Array(comps.length + 1);
    for (let i = W; i < lab.length - W; i++) { const L = lab[i]; if (L && (lab[i - 1] !== L || lab[i + 1] !== L || lab[i - W] !== L || lab[i + W] !== L)) per[L]++; }
    for (const c of comps) c.nA = c.n + per[c.id] * rr;
    const regs = comps.filter(c => c.nA * A2 >= .8);
    if (window.MIRIJIP_DEBUG) {
      const labAt = r => (r.x >= 0 && r.y >= 0 && r.x < W && r.y < H) ? lab[(r.y | 0) * W + (r.x | 0)] : 0;
      window.MIRIJIP_DEBUG.regs = regs.map(c => ({ cid: c.id, area: Math.round(c.nA * A2 * 100) / 100, box: [c.x0, c.y0, c.x1, c.y1], names: ocr.filter(r => labAt(r) === c.id).map(r => r.name) }));
      // 어느 덩어리에도 안 들어간 이름(orphan): 중심이 벽·장벽·작은 조각 위에 떨어진 경우예요
      window.MIRIJIP_DEBUG.orphans = ocr.filter(r => !regs.some(c => c.id === labAt(r))).map(r => ({ name: r.name, x: Math.round(r.x), y: Math.round(r.y), lab: labAt(r), pass: r.pass, raw: r.raw }));
    }
    const exts = A.sch ? [] : dashExt(P, wall, out, lab, mmPerPx, fx);
    const res = [];
    const kitIds = new Set(fx.filter(f => f.kind === 'counter').map(f => lab[(((f.rect[1] + f.rect[3]) / 2) | 0) * W + (((f.rect[0] + f.rect[2]) / 2) | 0)]).filter(Boolean));
    ocr.filter(r => /주방|식당/.test(r.name)).forEach(r => { const L = lab[(r.y | 0) * W + (r.x | 0)]; if (L) kitIds.add(L); });
    const nextToKitchen = id => opens.some(o => {
      if (o.kind !== 'door') return false;
      const r = o.rect, mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2, d = Math.min(r[2] - r[0], r[3] - r[1]) / 2 + 250 / mmPerPx;
      const horiz = r[2] - r[0] > r[3] - r[1], pts = horiz ? [[mx, my - d], [mx, my + d]] : [[mx - d, my], [mx + d, my]];
      const ls = pts.map(([x, y]) => (x >= 0 && y >= 0 && x < W && y < H) ? lab[(y | 0) * W + (x | 0)] : 0);
      return ls.includes(id) && ls.some(L => kitIds.has(L));
    });
    for (const c of regs) {
      const at = (x, y) => lab[(y | 0) * W + (x | 0)] === c.id;
      const names = ocr.filter(r => at(r.x, r.y));
      const inside = f => at((f.rect[0] + f.rect[2]) / 2, (f.rect[1] + f.rect[3]) / 2) || f.parts.some(p => at((p[0] + p[2]) / 2, (p[1] + p[3]) / 2));
      const kinds = fx.filter(inside).map(f => f.kind), area = c.nA * A2;
      // '실1' 힌트: 제대로 읽은 이름이 같은 덩어리에 있으면 버리고, 없으면 넓이로 침실/욕실을 가려요
      const proper = names.filter(n => !/^실\d?$/.test(n.name));
      // 넓은 곳(8㎡ 이상)에 '드레스룸'만 제대로 읽히고 '실1'이 따로 있으면 드레스룸이 딸린 침실이에요(성남금토 55B·55D)
      if (proper.length && area >= 8 && !proper.some(n => /침실|거실|주방|식당|알파/.test(n.name))) names.filter(n => /^실[1-4]$/.test(n.name)).slice(0, 1).forEach(n => proper.push({ ...n, name: '침' + n.name }));
      let useNames = proper.length ? proper : [...new Map(names.map(n => { const d = n.name.slice(1); const nm = (area >= 4.5 ? '침실' : '욕실') + (d >= '1' && d <= '4' ? d : ''); return [nm, { ...n, name: nm }]; })).values()];
      if (useNames.some(n => /\d$/.test(n.name))) useNames = useNames.filter(n => /\d$/.test(n.name) || !useNames.some(q => q.name.startsWith(n.name) && q !== n));   // '실'과 '실3'이 같은 방에 있으면 번호 있는 쪽만
      useNames = [...new Map(useNames.map(n => [n.name, n])).values()];   // 같은 덩어리에서 같은 이름을 두 번 읽으면 한 번만 (이미지에서 '주방/식당'이 두 번 나온 실측)
      // 복합 이름의 조각이 따로 읽힌 경우('주방/식당'+'식당', '거실/침실'+'침실') 조각은 빼요
      useNames = useNames.filter(n => !useNames.some(q => q !== n && q.name.includes('/') && q.name.split('/').includes(n.name)));
      // 덩어리 안에서 가장 넓게 트인 곳을 이름표 자리로 써요
      let cx = 0, cy = 0; for (let y = c.y0; y < c.y1; y += 2) for (let x = c.x0; x < c.x1; x += 2) if (lab[y * W + x] === c.id) { cx += x; cy += y; }
      const n4 = Math.max(1, c.n / 4); cx /= n4; cy /= n4;
      if (!at(cx, cy)) { const n = names[0]; if (n) { cx = n.x; cy = n.y; } }
      const box = [c.x0, c.y0, c.x1, c.y1], shared = useNames.length > 1;
      // 발코니 확장 부분: 함께 쓰는 덩어리면 점선에 가장 가까운 이름의 방에 붙여요
      const myExt = exts.filter(e => e.comp === c.id), mine = n => myExt.filter(e => !useNames.length || useNames.reduce((a, q) => Math.hypot(q.x - e.x, q.y - e.y) < Math.hypot(a.x - e.x, a.y - e.y) ? q : a) === n), extOf = n => mine(n).reduce((a, e) => a + e.ext, 0), zonesOf = n => mine(n).map(e => e.zone);
      if (useNames.length) useNames.forEach(n => { const no = /실외기|발코니|다용도|피난|창고|현관|욕실|화장실/.test(n.name); res.push({ name: n.name, x: n.x, y: n.y, area: useNames.length === 1 ? area : null, ext: no ? 0 : extOf(n), zones: no ? [] : zonesOf(n), box, shared, cid: c.id }); });   // 발코니·실외기 등은 확장하지 않는 곳이에요
      else {
        let name = null;
        if ((kinds.includes('tub') || kinds.includes('toilet') || kinds.includes('basin')) && !kinds.includes('counter') && area < 9) name = '욕실';   // 욕실은 넓어도 9㎡ 안쪽이에요. 세면대만 읽혀도 욕실이에요(JPG에서 변기가 세면대로 읽히는 경우)
        else if (kinds.includes('counter') || area >= 25) name = '주방·거실';
        else if (kinds.includes('shaft') && area < 2.5) name = null;
        else if (Math.min(c.x1 - c.x0, c.y1 - c.y0) * mmPerPx < 1650 && area < 5 && (c.y1 > bb[3] - 700 / mmPerPx || c.y0 < bb[1] + 700 / mmPerPx || c.x0 < bb[0] + 700 / mmPerPx || c.x1 > bb[2] - 700 / mmPerPx)) name = '발코니';   // 집 가장자리의 좁고 긴 곳
        else if (area >= 2) {
          // 이름 못 읽은 큰 방(6㎡ 이상, 조리대·욕실 설비 없음)은 침실일 때가 대부분이에요
          // (민락 침실2·3, 고산 침실1·2(6.43㎡)가 '방 1·2'로만 나왔어요). 거실은 보통 주방과 트여 있어 위에서 잡혀요.
          name = area >= 6 ? '침실' : '방';
          // 이름표 없이 X로만 그려진 실외기실(의정부고산 59B 왼쪽 칸, 약 4.9㎡): 집 가장자리에 있고
          // 바닥이 목재색(따뜻함 큼)이 아니라 흰색·회색이면 실외기실로 짐작해요. 이미 읽은 실외기실이 있으면 안 해요.
          const edge = c.y1 > bb[3] - 700 / mmPerPx || c.y0 < bb[1] + 700 / mmPerPx || c.x0 < bb[0] + 700 / mmPerPx || c.x1 > bb[2] - 700 / mmPerPx;
          if (area < 5 && edge && !ocr.some(r => /실외기/.test(r.name))) {
            let n = 0, warm = 0, sat = 0;
            for (let y = c.y0; y < c.y1; y += 2) for (let x = c.x0; x < c.x1; x += 2) { const i = y * W + x; if (lab[i] === c.id) { n++; warm += P.warm[i]; sat += P.sat[i]; } }
            if (n && warm / n < 12 && sat / n < 25) name = '실외기실';
          }
        }
        // 주방과 문으로 바로 이어진 좁은 곳은 발코니보다 다용도실일 때가 많아요 (세탁기·보일러 자리).
        // 다만 깊이 1.4m 이하의 얕은 가장자리 칸은 발코니예요(기준 JPG 발코니 1.09m 깊이가 거실 문 때문에
        // 다용도실로 바뀌었어요). 다용도실은 세탁기가 들어가야 해서 그보다 깊어요.
        const minDim = Math.min(c.x1 - c.x0, c.y1 - c.y0) * mmPerPx;
        if (((name === '발코니' && minDim > 1400) || (name === '방' && area < 5)) && nextToKitchen(c.id)) name = '다용도실';
        // 색을 입힌 도면은 붙박이장을 빠짐없이 그려서, 칸 넓이의 1/4 넘게 차지하면 팬트리(주방 옆)·드레스룸이에요.
        // 이름이 없는 작은 칸은 어디로 문이 나 있는지로 가려요: 주방이면 다용도실, 창으로 침실과 마주 보면 발코니, 그 안쪽 칸은 실외기실
        if (name && name !== '욕실' && area < 7 && fx.some(f => f.toned)) {
          const shelf = fx.filter(f => f.kind === 'cabinet' && inside(f)).reduce((a, f) => a + f.parts.reduce((q, p) => q + (p[2] - p[0]) * (p[3] - p[1]) * A2, 0), 0);
          const faces = o => { const r = o.rect, hz = r[2] - r[0] > r[3] - r[1], mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2, d = Math.min(r[2] - r[0], r[3] - r[1]) / 2 + 250 / mmPerPx; return (hz ? [[mx, my - d], [mx, my + d]] : [[mx - d, my], [mx + d, my]]).map(([x, y]) => x >= 0 && y >= 0 && x < W && y < H ? lab[(y | 0) * W + (x | 0)] : 0); };
          const inWin = opens.some(o => o.kind === 'window' && faces(o).includes(c.id) && faces(o).some(v => v && v !== c.id && regs.some(q => q.id === v)));
          if (shelf > area * .25) name = nextToKitchen(c.id) ? '팬트리' : '드레스룸';
          else if (nextToKitchen(c.id)) name = '다용도실';
          else if (inWin) name = '발코니';
          else if (Math.min(c.x1 - c.x0, c.y1 - c.y0) * mmPerPx >= 700 && !ocr.some(r => /실외기/.test(r.name)) && opens.some(o => o.kind === 'window' && faces(o).includes(c.id))) name = '실외기실';
        }
        if (name && minDim < 700) name = null;   // 깊이 70cm도 안 되는 띠는 방이 아니라 창 바깥 턱이에요
        if (name && at(cx, cy)) res.push({ name, x: cx, y: cy, area, ext: extOf(null), zones: zonesOf(null), guessed: true, box: [c.x0, c.y0, c.x1, c.y1], cid: c.id });
      }
    }
    // 현관문은 찾았는데 '현관'이라는 글자가 없는 도면: 문 바로 안쪽에 현관 이름표를 놓아요(이미 이름이 있는 큰 공간의 한쪽일 때만)
    if (!res.some(r => /현관/.test(r.name))) {
      const o = opens.find(q => q.kind === 'entry'); if (o) {
        const r = o.rect, hz = r[2] - r[0] > r[3] - r[1], mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2, d = Math.min(r[2] - r[0], r[3] - r[1]) / 2 + 700 / mmPerPx;
        for (const [x, y] of hz ? [[mx, my - d], [mx, my + d]] : [[mx - d, my], [mx + d, my]]) {
          const id = x >= 0 && y >= 0 && x < W && y < H ? lab[(y | 0) * W + (x | 0)] : 0, host = res.filter(q => q.cid === id);
          if (!id || !host.length || !host.some(q => /거실|주방|식당|복도/.test(q.name))) continue;
          host.forEach(q => { q.shared = true; q.area = null; });
          res.push({ name: '현관', x, y, area: null, ext: 0, zones: [], box: host[0].box.slice(), shared: true, cid: id }); break;
        }
      }
    }
    // 같은 이름이 두 번 나왔는데 하나가 다른 이름의 방 안에 있으면 글자를 잘못 읽은 것이에요(창릉 55C 주방 안의 '다용도실')
    for (let i = res.length - 1; i >= 0; i--) if (res[i].shared && !/\d$/.test(res[i].name) && res.some((q, j) => j !== i && q.name === res[i].name && !q.shared)) res.splice(i, 1);
    joinSame(res, opens, lab, W, H, rr);
    dropFragments(res, mmPerPx);
    // 이름 없는 칸에 문이 세 곳 넘게 나 있으면 방이 아니라 복도예요. 거실·주방 쪽의 '문'은 문이 아니라 트인 곳이라 이어 줘요
    for (const r of res.filter(q => q.guessed && /^(방|다용도실|침실|팬트리|드레스룸)/.test(q.name) || q.name === '현관' && !q.shared && q.area > 6)) {
      const face = o => { const q = o.rect, hz = q[2] - q[0] > q[3] - q[1], mx = (q[0] + q[2]) >> 1, my = (q[1] + q[3]) >> 1, d = Math.round(Math.min(q[2] - q[0], q[3] - q[1]) / 2 + 250 / mmPerPx); return (hz ? [[mx, my - d], [mx, my + d]] : [[mx - d, my], [mx + d, my]]).map(([x, y]) => x >= 0 && y >= 0 && x < W && y < H ? lab[y * W + x] : 0); };
      const ds = opens.filter(o => o.kind === 'door' && !o.joins && face(o).includes(r.cid)), live = res.filter(q => /거실|주방|식당/.test(q.name)).map(q => q.cid);
      if (ds.length < 3 || r.name !== '현관' && opens.some(o => o.kind === 'window' && face(o).includes(r.cid) && face(o).includes(0))) continue;
      const gate = ds.filter(o => face(o).some(v => live.includes(v))).sort((a, b) => b.lenMm - a.lenMm)[0]; if (!gate) continue;
      gate.joins = true; const id = face(gate).find(v => v !== r.cid);
      if (r.name === '현관') {   // 이름은 남기고 거실과 이어진 곳으로 봐요(현관 바닥의 경계는 hallSplit이 따로 찾아요)
        res.forEach(q => { if (q.cid === id || q === r) { q.shared = true; q.area = null; } }); r.cid = id; A.hallGate = gate.rect.slice(); continue;
      }
      res.forEach(q => { if (q.cid === r.cid && q !== r) q.cid = id; });
      res.splice(res.indexOf(r), 1);
    }
    // 읽은 이름이 가까이 있으면 짐작한 이름은 빼요 (같은 방이 선 때문에 둘로 나뉜 경우)
    const nearR = 1800 / mmPerPx;
    for (let i = res.length - 1; i >= 0; i--) {
      const r = res[i], wet = r.name === '욕실';   // 변기·욕조가 있는 칸은 옆 방 이름이 가까워도 욕실로 남겨요
      if (r.guessed && r.name !== '실외기실' && res.some(q => !q.guessed && Math.hypot(q.x - r.x, q.y - r.y) < nearR && (!wet || /욕실|화장실/.test(q.name)))) res.splice(i, 1);
      // 작은 조각을 '주방·거실'로 짐작했는데 읽은 거실·주방이 따로 있으면 그 조각은 중복이에요 (청주 이미지 실측 2.4㎡ 조각)
      else if (r.guessed && r.name === '주방·거실' && r.area > 0 && r.area < 5 && res.some(q => !q.guessed && /거실|주방/.test(q.name))) res.splice(i, 1);
    }
    // 욕실 과다 짐작 정리: 한 집에 욕실이 4곳 넘게 나올 일은 드물어요(민락에서 설비 오인식으로 5곳).
    // 읽은 이름은 두고, 가장 작은 짐작 욕실(2.5㎡ 미만)부터 빼서 3곳까지만 남겨요.
    while (res.filter(r => /^욕실/.test(r.name)).length > 3) {
      const cand = res.filter(r => r.guessed && r.name === '욕실' && r.area > 0 && r.area < 2.5).sort((a, b) => a.area - b.area)[0];
      if (!cand) break;
      res.splice(res.indexOf(cand), 1);
    }
    // '드레스룸'과 조각 이름 '드레스'가 함께 있으면 조각은 중복이에요(인천 84A·84C 검증 세트 실측).
    if (res.some(r => r.name === '드레스룸')) for (let i = res.length - 1; i >= 0; i--) if (res[i].name === '드레스') res.splice(i, 1);
    // 같은 번호가 두 번이면(발코니2 중복, 고산 74A 실측) 뒤쪽을 빈 번호로 바꿔요.
    for (const base of ['침실', '욕실', '발코니']) {
      const seen = new Set();
      for (const r of res) {
        const m = r.name.match(new RegExp('^' + base + '([1-4])$'));
        if (!m) continue;
        if (!seen.has(m[1])) { seen.add(m[1]); continue; }
        for (let k = 1; k < 7; k++) if (!seen.has(String(k))) { r.name = base + k; seen.add(String(k)); break; }
      }
    }
    // 번호 없는 침실('실'로만 읽혔거나 크게 짐작한 경우)에 빈 번호 붙이기: 넓은 쪽부터, 침실1·3이 있으면 침실2로.
    // 번호 있는 침실이 없고 번호 없는 침실이 여럿이면 넓은 쪽부터 1·2·3으로 구분해요.
    const bedPlain = res.filter(r => r.name === '침실').sort((a, b) => (b.area || 0) - (a.area || 0));
    if (bedPlain.length > 1 || res.some(q => /^침실\d$/.test(q.name))) for (const r of bedPlain) { for (let k = 1; k < 7; k++) if (!res.some(q => q.name === '침실' + k)) { r.name = '침실' + k; break; } }
    // '현관 / 팬트리'라고 한 줄에 적은 곳: 바로 옆의 이름 없는 작은 칸이 팬트리예요
    for (const e of ocr.filter(o => o.pantry)) {
      const near = r => Math.max(r.box[0] - e.x, e.x - r.box[2], r.box[1] - e.y, e.y - r.box[3]) * mmPerPx, c = res.filter(r => r.guessed && r.area < 5 && near(r) > 0 && near(r) < 1500).sort((a, b) => near(a) - near(b))[0];
      if (c) { c.name = '팬트리'; c.guessed = false; }
    }
    // 욕실이 한 곳도 없는 집은 없어요. 이름을 못 읽은 작은 칸 가운데 바깥 창이 없는 곳이 욕실이에요(서울양원 14A: 어두운 타일이라 글자도 변기도 놓쳤어요)
    if (!res.some(r => /욕실|화장실/.test(r.name))) {
      const face = o => { const q = o.rect, hz = q[2] - q[0] > q[3] - q[1], mx = (q[0] + q[2]) >> 1, my = (q[1] + q[3]) >> 1, d = Math.round(Math.min(q[2] - q[0], q[3] - q[1]) / 2 + 250 / mmPerPx); return (hz ? [[mx, my - d], [mx, my + d]] : [[mx - d, my], [mx + d, my]]).map(([x, y]) => x >= 0 && y >= 0 && x < W && y < H ? lab[y * W + x] : 0); };
      const c = res.filter(r => r.guessed && r.area > 1.4 && r.area < 7 && opens.some(o => o.kind === 'door' && face(o).includes(r.cid)) && !opens.some(o => o.kind === 'window' && face(o).includes(r.cid))).sort((a, b) => Math.abs(a.area - 3.3) - Math.abs(b.area - 3.3))[0];
      if (c) c.name = '욕실';
    }
    // 짐작한 욕실에 번호 붙이기: 읽은 이름에 욕실1이 있으면 욕실2로
    for (const r of res) if (r.guessed && r.name === '욕실') { for (let k = 1; k < 5; k++) if (!res.some(q => q.name === '욕실' + k)) { if (res.some(q => /^욕실\d$/.test(q.name))) r.name = '욕실' + k; break; } }
    // 같은 이름은 번호를 붙여 구분해요
    const cnt = {};
    for (const r of res) if (r.guessed && (r.name === '방' || r.name === '욕실' || r.name === '발코니')) { cnt[r.name] = (cnt[r.name] || 0) + 1; }
    const k = {};
    for (const r of res.slice().sort((a, b) => (b.area || 0) - (a.area || 0))) if (r.guessed && cnt[r.name] > 1) {
      if (r.name === '방') { k[r.name] = (k[r.name] || 0) + 1; r.name += ' ' + k[r.name]; }
      else { const base = r.name; for (let n = 1; n < 7; n++) if (!res.some(q => q.name === base + n)) { r.name = base + n; break; } }
    }
    // 이름 읽은 발코니가 둘 이상이면(발코니-1·-2의 번호를 못 읽은 경우) 왼쪽부터 번호를 붙여요
    const bal = res.filter(r => r.name === '발코니');
    if (bal.length > 1 && !res.some(r => /^발코니\d$/.test(r.name))) bal.slice().sort((a, b) => a.x - b.x).forEach((r, i) => { r.name = '발코니' + (i + 1); });
    else if (bal.length && res.some(r => /^발코니\d$/.test(r.name))) for (const r of bal) { for (let k = 1; k < 7; k++) if (!res.some(q => q.name === '발코니' + k)) { r.name = '발코니' + k; break; } }
    // 공용욕실·부부욕실처럼 둘 다 '욕실'로 읽힌 경우도 번호로 구분해요 (같은 이름 경고 방지)
    const bath = res.filter(r => r.name === '욕실');
    if (bath.length > 1 && !res.some(r => /^욕실\d$/.test(r.name))) bath.slice().sort((a, b) => a.x - b.x).forEach((r, i) => { r.name = '욕실' + (i + 1); });
    return res;
  }

  // 같은 이름의 방이 '열린 곳' 하나로 맞붙어 있으면 한 방으로 합쳐요.
  // 2026-12-15 QA: 장항 44A 발코니가 가운데 벽 토막(침실1·거실 사이 벽 끝) 아래 틈을 '문'으로 찾는 바람에 두 덩어리로 나뉘었어요.
  // 한쪽은 이름 '발코니'를 읽고 다른 쪽은 '발코니'로 짐작해서, 이름표 위치에 따라 발코니가 2곳(방 10곳, 같은 이름 경고)이 되거나
  // 한쪽이 조용히 빠졌어요(발코니 넓이가 절반).
  // 합치는 기준 (모두 맞아야 해요):
  //  1) 두 방의 이름이 같아요(번호·띄어쓰기 빼고). 읽은 이름과 짐작한 이름이 섞여도 돼요.
  //  2) 두 덩어리 사이에 찾은 열린 곳(문·창 틈, 현관문은 빼요) 하나가 있고, 그 양쪽이 바로 두 덩어리예요.
  //  3) 그 열린 곳이 두 덩어리가 맞닿는 단면 전체(작은 쪽 단면 길이의 80% 이상)를 가로질러요. 사이에 벽이 하나도 없다는 뜻이에요.
  //     벽에 난 진짜 문은 양옆에 벽이 남아 단면보다 좁으니 합치지 않아요. 벽으로 나뉜 발코니 두 곳(앞·뒤 발코니 등)도 그대로 둬요.
  // 합칠 수 없어 같은 이름이 남으면 create.js assess의 '같은 이름' 경고가 그대로 떠요.
  // 합칠 때 쓴 열린 곳에는 o.joins = true를 붙여요: 문이 아니니 3D와 넓이 계산에서 빼요(create.js).
  function joinSame(res, opens, lab, W, H, rr) {
    const base = n => n.replace(/[\s0-9]/g, ''), up = {}, root = id => up[id] ? root(up[id]) : id;
    const L = (x, y) => (x >= 0 && y >= 0 && x < W && y < H) ? lab[y * W + x] : 0;
    // 덩어리 id의 한 줄(가로 y줄 또는 세로 x줄) 단면 길이
    const cross = (id, vert, at, from, to) => { let n = 0; for (let t = from; t < to; t++) if ((vert ? L(at, t) : L(t, at)) === id) n++; return n; };
    for (const o of opens) {
      if (o.kind === 'entry') continue;
      const [x0, y0, x1, y1] = o.rect.map(Math.round), vert = x1 - x0 < y1 - y0;   // vert: 세로로 선 틈 → 왼쪽·오른쪽 덩어리를 나눠요
      const d = rr + 2, sa = vert ? x0 - d : y0 - d, sb = vert ? x1 + d : y1 + d, t0 = vert ? y0 : x0, t1 = vert ? y1 : x1;
      const cnt = (at) => { const m = {}; for (let t = t0; t < t1; t++) { const v = vert ? L(at, t) : L(t, at); if (v) m[v] = (m[v] || 0) + 1; } return m; };
      const ma = cnt(sa), mb = cnt(sb), top = m => Object.entries(m).sort((p, q) => q[1] - p[1])[0];
      const ta = top(ma), tb = top(mb); if (!ta || !tb) continue;
      const a0 = +ta[0], b0 = +tb[0], a = root(a0), b = root(b0), len = t1 - t0; if (a === b) continue;
      if (ta[1] < len * .8 || tb[1] < len * .8) continue;   // 틈 양쪽 거의 전부가 그 두 덩어리여야 해요
      // 단면: 틈 바로 옆 줄에서 덩어리가 차지하는 길이(틈 밖까지 넓게 봐요). 틈이 그 단면의 80% 이상이어야 '벽 없음'
      const span = Math.max(len * 3, 40), fa = Math.min(cross(a0, vert, sa, t0 - span, t1 + span), cross(b0, vert, sb, t0 - span, t1 + span));
      if (len < fa * .8) continue;
      const ra = res.find(r => r.cid === a), rb = res.find(r => r.cid === b);
      if (!ra || !rb || base(ra.name) !== base(rb.name)) continue;
      const keep = !ra.guessed || rb.guessed ? ra : rb, drop = keep === ra ? rb : ra;
      keep.area = keep.area != null && drop.area != null ? keep.area + drop.area : null;
      keep.box = [Math.min(keep.box[0], drop.box[0]), Math.min(keep.box[1], drop.box[1]), Math.max(keep.box[2], drop.box[2]), Math.max(keep.box[3], drop.box[3])];
      keep.ext = (keep.ext || 0) + (drop.ext || 0); keep.zones = (keep.zones || []).concat(drop.zones || []);
      keep.guessed = keep.guessed && drop.guessed; keep.joined = (keep.joined || 1) + (drop.joined || 1);
      up[drop.cid] = keep.cid; res.forEach(r => { if (r.cid === drop.cid) r.cid = keep.cid; });
      res.splice(res.indexOf(drop), 1);
      o.joins = true;
    }
  }

  // 조각 덩어리 정리: 벽·설비 선 때문에 실제 방 옆에 작은 칸이 따로 잡히면 이름 없는 '방'·'발코니'로 짐작돼
  // 방 수가 늘어요. 이름 짐작한 작은 칸(2㎡ 미만)이
  // 같은 종류의 큰 방 바로 옆(상자 간격 60cm 이내)에 붙어 있을 때만 조각으로 보고 빼요.
  // 이름을 읽은 방과 홀로 떨어진 작은 칸(진짜 작은 발코니일 수 있어요)은 그대로 둬요.
  function dropFragments(res, mmPerPx) {
    const base = n => n.replace(/[\s0-9]/g, ''), gap = 600 / mmPerPx;
    const near = (a, b) => a.box && b.box && a.box[0] - gap < b.box[2] && b.box[0] - gap < a.box[2] && a.box[1] - gap < b.box[3] && b.box[1] - gap < a.box[3];
    for (let i = res.length - 1; i >= 0; i--) {
      const r = res[i];
      // 작은 짐작 욕실(1.6㎡ 미만)이 큰 방 바로 옆에 있으면 설비 선으로 갈라진 조각이에요
      // (민락: 실제 욕실이 둘로 갈라진 1.19㎡ 조각과 발코니 안 1.17㎡ 조각이 욕실 4·5로 나왔어요)
      // 함께 쓰는 덩어리는 area가 비어 있어도 큰 방이에요(민락 거실·주방 덩어리 옆 욕실 조각 실측)
      if (r.guessed && r.name === '욕실' && r.area > 0 && r.area < 1.6 && res.some(q => q !== r && (q.area >= 2 || q.shared) && near(r, q))) { res.splice(i, 1); continue; }
      if (!r.guessed || (r.name !== '방' && r.name !== '발코니') || !(r.area > 0 && r.area < 2)) continue;
      const big = res.some(q => q !== r && (q.area >= 2 || q.shared) && near(r, q) && (r.name === '방' ? !q.guessed : base(q.name) === '발코니'));
      if (big) res.splice(i, 1);
    }
    return res;
  }

  // ---------- 모두 합쳐서 집 정보 만들기 ----------
  // 집 둘레 막기: 바닥색이 벽 없이 바로 하얀 종이와 맞닿은 곳(환기 창살, 옅게 그린 창)은 창으로 채워요.
  // 한 곳만 뚫려 있어도 그쪽 방들이 '바깥'과 이어져 넓이를 못 재고 3D에서도 벽이 비어 보여요.
  function seal(P, wall, out, opens, mmPerPx) {
    const { W, H } = P, bar = wall.slice(), px = mm => mm / mmPerPx, th = Math.max(3, Math.round(px(150)));
    for (const o of opens) for (let y = o.rect[1]; y < o.rect[3]; y++) bar.fill(1, y * W + o.rect[0], y * W + o.rect[2]);
    // 바깥(종이)과 3픽셀 안에서 만나는 바닥 픽셀
    const near = runs(runs(out, W, H, 2, true, false), W, H, 2, false, false), m = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) m[i] = near[i] && !out[i] && !bar[i] && P.mn[i] < 243 ? 1 : 0;
    const add = [];
    // 발코니 옆면처럼 트인 곳이 다른 옅은 그림(난간 그림자, 실외기 자리)과 ㄱ자로 이어지면 통째로 버려져서, 가로 줄과 세로 줄을 따로 봐요
    const q0 = Math.max(3, Math.round(px(140))), line = hz => components(runs(runs(m, W, H, q0, hz, true), W, H, q0, hz, false), W, H).comps.filter(c => hz ? c.x1 - c.x0 > c.y1 - c.y0 : c.y1 - c.y0 > c.x1 - c.x0);
    // 하얀 창틀은 종이만큼 밝아서 위 조건에 안 걸려요. 밝기를 안 보고 한 번 더 찾되, 벽 사이를 곧게 막는 것만 써요
    const first = components(m, W, H).comps.concat(line(false), line(true)); for (let i = 0; i < m.length; i++) m[i] = near[i] && !out[i] && !bar[i] ? 1 : 0;
    const second = line(false).concat(line(true)).filter(c => Math.max(c.x1 - c.x0, c.y1 - c.y0) > px(600)); second.forEach(c => { c.white = true; });
    for (const c of first.concat(second)) {
      const w = c.x1 - c.x0, h = c.y1 - c.y0, L = Math.max(w, h), D = Math.min(w, h);
      if (L < px(300) || L > px(5000) || D > px(350)) continue;
      const hz = w >= h, cx = (c.x0 + c.x1) >> 1, cy = (c.y0 + c.y1) >> 1;
      const pads = [-1, 1].map(d => { let n = 0; for (let k = 2; k < px(400); k++) { const x = hz ? cx : cx + d * k, y = hz ? cy + d * k : cy; if (x < 0 || y < 0 || x >= W || y >= H || out[y * W + x]) n++; } return n; });
      const o = pads[0] > pads[1] ? 1 : -1, T = Math.max(th, D);   // 집 안쪽으로 두께를 줘요
      // 양 끝에 벽이 닿아 있을 때만: 집 밖으로 삐져나온 문 그림·화살표에는 만들지 않아요
      const reach = [0, 0], hits = [-1, 1].filter(d => { for (let k = 0; k < px(420); k++) for (let a = -T; a <= T; a++) { const x = hz ? (d < 0 ? c.x0 - k : c.x1 - 1 + k) : cx + a, y = hz ? cy + a : (d < 0 ? c.y0 - k : c.y1 - 1 + k); if (x >= 0 && y >= 0 && x < W && y < H && wall[y * W + x]) { reach[d < 0 ? 0 : 1] = Math.max(0, k - 1); return true; } } return false; }).length;
      if (hits < 2) continue;
      // 안쪽이 바로 벽이나 이미 찾은 창이면 트인 곳이 아니라 벽 겉의 색띠예요
      { let n = 0, bad = 0; for (let a = hz ? c.x0 : c.y0; a < (hz ? c.x1 : c.y1); a++) for (let k = D + 1; k < D + px(350); k += 2) { const b = hz ? (o > 0 ? c.y0 + k : c.y1 - 1 - k) : (o > 0 ? c.x0 + k : c.x1 - 1 - k), i = hz ? b * W + a : a * W + b; n++; if (bar[i] || out[i]) bad++; } if (bad > n * .4) continue; }
      const rect = hz ? [c.x0, o > 0 ? c.y0 : c.y1 - T, c.x1, o > 0 ? c.y0 + T : c.y1] : [o > 0 ? c.x0 : c.x1 - T, c.y0, o > 0 ? c.x0 + T : c.x1, c.y1];
      if (hz) { rect[0] -= reach[0]; rect[2] += reach[1]; } else { rect[1] -= reach[0]; rect[3] += reach[1]; }   // 둥글게 그린 창 끝까지
      if (opens.concat(add).some(f => f.rect[0] < rect[2] && f.rect[2] > rect[0] && f.rect[1] < rect[3] && f.rect[3] > rect[1])) continue;
      add.push({ rect, kind: 'window', lenMm: (L + reach[0] + reach[1]) * mmPerPx, sealed: true, ...(c.white ? { white: true } : {}) });
    }
    return opens.concat(add);
  }
  // 하얀 바닥의 현관(장항 21A)은 현관문 틈으로 '바깥' 색칠이 흘러 들어와요. 폭 1.1m가 안 되는 틈으로만 이어진,
  // 거의 벽으로 둘러싸인 0.8~8㎡ 공간은 집 안으로 되돌려요.
  function reclaim(P, wall, out, mmPerPx, gapMm = 550, most = .28) {
    const { W, H } = P, r = Math.max(2, Math.round(gapMm / mmPerPx)); let far = runs(runs(out, W, H, r, true, true), W, H, r, false, true);
    // 그림 가장자리에서 넓은 길로만 닿는 바깥
    for (let y = 0; y < H; y++) for (const x of [0, W - 1]) if (out[y * W + x]) far[y * W + x] = 1;
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) if (out[y * W + x]) far[y * W + x] = 1;
    const big = components(far, W, H), sz = big.comps.reduce((a, b) => a && a.n > b.n ? a : b, null); if (!sz) return;
    for (let i = 0; i < far.length; i++) far[i] = big.lab[i] === sz.id ? 1 : 0;
    far = runs(runs(far, W, H, r, true, false), W, H, r, false, false);
    const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = out[i] && !far[i] ? 1 : 0;
    const { lab, comps } = components(m, W, H), A2 = mmPerPx * mmPerPx / 1e6;
    for (const c of comps) {
      if (c.n * A2 < .8 || c.n * A2 > 8) continue;
      let open = 0, all = 0;
      for (let y = Math.max(1, c.y0); y < Math.min(H - 1, c.y1); y++) for (let x = Math.max(1, c.x0); x < Math.min(W - 1, c.x1); x++) { const i = y * W + x; if (lab[i] !== c.id) continue; for (const q of [i - 1, i + 1, i - W, i + W]) if (lab[q] !== c.id) { all++; if (out[q]) open++; } }
      if (open / all < most) for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (lab[y * W + x] === c.id) out[y * W + x] = 0;
    }
  }
  // 두꺼운 벽 사이 창에 그은 창틀 선이 가는 벽으로 남기도 해요(고덕강일 계열 창). 앞뒤 두꺼운 벽의 띠 한가운데를 지나는 가는 줄이면 창틀이라 지워요
  function dropFrames(P, wall, mmPerPx) {
    const { W, H } = P, out = outside(P, wall), isOut = (x, y) => x < 0 || y < 0 || x >= W || y >= H || out[(y | 0) * W + (x | 0)];
    const rs = rects(wall, W, H, 12), thin = [];
    const tone = r => { if (r.tone == null) { let s = 0, n = 0; for (let y = r[1]; y < r[3]; y++) for (let x = r[0]; x < r[2]; x++) { n++; s += P.gray[y * W + x]; } r.tone = s / n; } return r.tone; };
    for (const horiz of [true, false]) {
      const A = horiz ? [0, 2] : [1, 3], C = horiz ? [1, 3] : [0, 2], T = r => r[C[1]] - r[C[0]], thick = rs.filter(r => T(r) * mmPerPx >= 150);
      for (const r of rs) {
        const t = T(r); if (t > 8 || t * mmPerPx > 125 || r[A[1]] - r[A[0]] < t * 1.4) continue;
        const near = side => thick.some(q => { const g = side > 0 ? q[A[0]] - r[A[1]] : r[A[0]] - q[A[1]]; return g > -3 && g * mmPerPx < 3500 && T(q) >= t * 2 && q[C[0]] <= r[C[0]] - 2 && q[C[1]] >= r[C[1]] + 2; });
        if (!near(1) || !near(-1)) continue;
        // 집 안 칸막이는 두고, 한쪽이 집 바깥인 창만 지워요
        const mid = (r[A[0]] + r[A[1]]) / 2, c = (r[C[0]] + r[C[1]]) / 2, o = 550 / mmPerPx, a = horiz ? isOut(mid, c - o) : isOut(c - o, mid), b = horiz ? isOut(mid, c + o) : isOut(c + o, mid);
        if (a !== b && tone(r) > 25 + Math.min(...thick.map(tone))) thin.push(r);   // 진짜 벽이면 두꺼운 벽만큼 까매요
      }
    }
    for (const r of thin) for (let y = r[1]; y < r[3]; y++) wall.fill(0, y * W + r[0], y * W + r[2]);
  }
  function analyze(plan, mmPerPx) {
    if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.plan = plan;
    const P = pixels(plan), wall = walls(P, 60, mmPerPx > 9.5 ? 5 : 7, Math.round(2500 / mmPerPx), Math.round(600 / mmPerPx));
    dropFrames(P, wall, mmPerPx);
    const bb = bbox(wall, P.W, P.H) || [0, 0, P.W, P.H];
    const out = outside(P, wall); reclaim(P, wall, out, mmPerPx); reclaim(P, wall, out, mmPerPx, 750, .2);
    const swing = doorPockets(P, wall, out, mmPerPx), found = openings(P, wall, out, mmPerPx), near = Math.round(200 / mmPerPx);
    if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.swing = swing;
    // 바깥으로 문이 열리는 자리의 틈은 현관문이에요
    for (const o of found) if (o.kind !== 'entry' && o.lenMm >= 700 && o.lenMm <= 1400 && swing.some(r => { const ix = Math.min(r[2], o.rect[2]) - Math.max(r[0], o.rect[0]), iy = Math.min(r[3], o.rect[3]) - Math.max(r[1], o.rect[1]), hz = o.rect[2] - o.rect[0] > o.rect[3] - o.rect[1]; return hz ? iy > -near && iy < near && ix > (o.rect[2] - o.rect[0]) * .6 : ix > -near && ix < near && iy > (o.rect[3] - o.rect[1]) * .6; })) o.kind = 'entry';
    const opens = seal(P, wall, out, found, mmPerPx);
    const fx = tonedFixtures(P, wall, out, opens, mmPerPx, bb) || fixtures(P, wall, out, opens, mmPerPx, bb);
    // 집의 맨 바깥 선에 붙은 것은 벽 너머 종이예요. 붙박이와 바깥 선 사이에는 외벽이 있어야 해요
    const e = 60 / mmPerPx, inn = fx.filter(f => f.sure || f.rect[0] > bb[0] + e && f.rect[1] > bb[1] + e && f.rect[2] < bb[2] - e && f.rect[3] < bb[3] - e);
    return { P, wall, bb, out, opens, fx: inn };
  }
  // 욕실인데 세면대를 못 찾았으면, 따뜻한 색 바닥과 구별되는 무채색(회백색) 덩어리를 세면대로 찾아요
  function findBasins(P, wall, rooms, fx, mmPerPx) {
    const WET = /욕실|화장실|샤워|파우더/, k = Math.max(3, Math.round(90 / mmPerPx) | 1), pad = Math.max(2, Math.round(30 / mmPerPx));
    for (const room of rooms) {
      if (!room.box || room.shared || !WET.test(room.name)) continue;
      const e = Math.round(150 / mmPerPx), X0 = Math.max(0, room.box[0] - e), Y0 = Math.max(0, room.box[1] - e), X1 = Math.min(P.W, room.box[2] + e), Y1 = Math.min(P.H, room.box[3] + e), w = X1 - X0, h = Y1 - Y0;
      if (w <= 0 || h <= 0) continue;
      const inside = f => { const cx = (f.rect[0] + f.rect[2]) / 2, cy = (f.rect[1] + f.rect[3]) / 2; return cx >= X0 && cx <= X1 && cy >= Y0 && cy <= Y1; };
      if (fx.some(f => f.kind === 'basin' && inside(f))) continue;
      let m = new Uint8Array(w * h);
      for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
        const i = y * P.W + x; if (wall[i] || P.warm[i] > 4 || P.mn[i] < 150 || P.mn[i] > 236) continue;
        if (fx.some(f => x >= f.rect[0] - pad && x < f.rect[2] + pad && y >= f.rect[1] - pad && y < f.rect[3] + pad)) continue;
        m[(y - Y0) * w + x - X0] = 1;
      }
      m = open(m, w, h, k);
      const { lab, comps } = components(m, w, h);
      let best = null;
      for (const c of comps) {
        let [x0, y0, x1, y1] = [c.x0, c.y0, c.x1, c.y1];
        const col = x => { let n = 0; for (let y = y0; y < y1; y++) if (lab[y * w + x] === c.id) n++; return n / (y1 - y0); };
        const row = y => { let n = 0; for (let x = x0; x < x1; x++) if (lab[y * w + x] === c.id) n++; return n / (x1 - x0); };
        // 세면대 옆에 붙은 긴 띠(선반·벽 마감)는 잘라내요
        for (let t = 0; t < 2; t++) {
          if (y1 - y0 > x1 - x0) { const mc = col((x0 + x1) >> 1) < .8; while (mc && x1 - x0 > 3 && col(x1 - 1) > .88) x1--; while (mc && x1 - x0 > 3 && col(x0) > .88) x0++; while (y1 - y0 > 3 && row(y0) < .3) y0++; while (y1 - y0 > 3 && row(y1 - 1) < .3) y1--; }
          else { const mr = row((y0 + y1) >> 1) < .8; while (mr && y1 - y0 > 3 && row(y1 - 1) > .88) y1--; while (mr && y1 - y0 > 3 && row(y0) > .88) y0++; while (x1 - x0 > 3 && col(x0) < .3) x0++; while (x1 - x0 > 3 && col(x1 - 1) < .3) x1--; }
        }
        let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (lab[y * w + x] === c.id) n++;
        const L = Math.max(x1 - x0, y1 - y0) * mmPerPx, D = Math.min(x1 - x0, y1 - y0) * mmPerPx, fill = n / ((x1 - x0) * (y1 - y0));
        if (window.MIRIJIP_DEBUG) console.warn("basin?", [room.name, x0 + X0, y0 + Y0, x1 + X0, y1 + Y0, Math.round(L), Math.round(D), fill.toFixed(2)]);
        if (L < 330 || L > 900 || D < 280 || D > 650 || fill < .5) continue;
        const r = [x0 + X0, y0 + Y0, x1 + X0, y1 + Y0];
        const near = Math.min(wallDist(wall, P, r[0], r[1], r[3], -1, 0), wallDist(wall, P, r[2], r[1], r[3], 1, 0), wallDist(wall, P, r[1], r[0], r[2], 0, -1), wallDist(wall, P, r[3], r[0], r[2], 0, 1)) * mmPerPx;
        if (near > 350) continue;
        if (!best || fill > best.fill) best = { rect: r, parts: [r], kind: 'basin', tone: 'light', fill };
      }
      if (best) fx.push(best);
    }
  }
  // 방 이름으로 설비 걸러내기: 현관·창고·발코니 바닥 타일이나 방 이름 글씨를 변기·조리대로 잘못 본 것을 빼요
  const WETN = /욕실|화장실|샤워|파우더/, KITN = /주방|식당|부엌|다용도|세탁|키친/, NOFX = /현관|창고|발코니|실외기|피난|대피|침실|거실|알파|드레스|팬트리|방\s*\d/;
  function sane(fx, rooms, mmPerPx, A) {
    const named = rooms.filter(r => r.name && !/^방 \d+$/.test(r.name));
    if (!named.length) return fx;
    // 변기는 욕실 안에만 있어요. 욕실 상자(조금 넓혀서) 밖에 있는 변기 모양은 가구·타일 오인식으로 보고 빼고,
    // 욕실 하나에는 변기 1개만 남겨요(가장 가까운 것). 욕실을 하나도 못 찾았으면 이 검사는 건너뛰어요.
    const wetRooms = rooms.filter(r => WETN.test(r.name) && r.box);
    if (wetRooms.length) {
      const pad = 300 / mmPerPx, keepToilet = new Set();
      for (const wr of wetRooms) {
        const inside = fx.filter(f => f.kind === 'toilet' && (() => { const cx = (f.rect[0] + f.rect[2]) / 2, cy = (f.rect[1] + f.rect[3]) / 2; return cx >= wr.box[0] - pad && cx <= wr.box[2] + pad && cy >= wr.box[1] - pad && cy <= wr.box[3] + pad; })());
        // 크기와 비율이 변기(폭 35~45cm, 길이 60~80cm)에 가장 가까운 것을 변기로 보고, 비슷하면 이름에 가까운 것을 골라요
        const far = f => Math.hypot((f.rect[0] + f.rect[2]) / 2 - wr.x, (f.rect[1] + f.rect[3]) / 2 - wr.y) * mmPerPx, size = f => { const w = (f.rect[2] - f.rect[0]) * mmPerPx, h = (f.rect[3] - f.rect[1]) * mmPerPx; return [Math.max(w, h), Math.min(w, h)]; };
        const off = f => { const [l, d] = size(f); return Math.max(0, 560 - l, l - 850) / 200 + Math.max(0, 300 - d, d - 480) / 100 + Math.max(0, 1.4 - l / d) * 2 + far(f) / 3000; };
        inside.sort((a, b) => off(a) - off(b));
        // 세면대를 못 찾은 욕실에 네모반듯한 '변기'가 하나 더 있으면 그건 세면대예요
        const inR = f => { const cx = (f.rect[0] + f.rect[2]) / 2, cy = (f.rect[1] + f.rect[3]) / 2; return cx >= wr.box[0] - pad && cx <= wr.box[2] + pad && cy >= wr.box[1] - pad && cy <= wr.box[3] + pad; };
        if (inside.length > 1 && !fx.some(f => f.kind === 'basin' && inR(f))) { const b = inside.slice(1).find(f => { const [l, d] = size(f); return l / d < 1.5 && d >= 300 && l <= 800; }); if (b) { b.kind = 'basin'; } }
        if (inside[0]) keepToilet.add(inside[0]);
      }
      fx = fx.filter(f => f.kind !== 'toilet' || keepToilet.has(f));
    }
    // 드레스룸 안의 진한 회색 칸은 설비 공간(PS)이 아니라 붙박이장이에요. 맞붙은 조각은 하나로 이어요
    if (A && A.lab) {
      const cid = f => { const x = Math.round((f.rect[0] + f.rect[2]) / 2), y = Math.round((f.rect[1] + f.rect[3]) / 2), dr = rooms.filter(r => r.name === '드레스룸'); let b = 0; for (const r of dr) if (Math.hypot(r.x - x, r.y - y) * mmPerPx < 2600 && (!r.box || x >= r.box[0] - 9 && x <= r.box[2] + 9 && y >= r.box[1] - 9 && y <= r.box[3] + 9)) b = 1; return b && !rooms.some(r => r.name !== '드레스룸' && r.box && !r.shared && x > r.box[0] && x < r.box[2] && y > r.box[1] && y < r.box[3]); };
      const g = fx.filter(f => f.kind === 'shaft' && cid(f)).map(f => f.rect.slice());
      if (g.length) {
        const old = fx.filter(f => f.kind === 'shaft' && cid(f)), T = 260 / mmPerPx;
        for (let again = true; again;) { again = false; for (let i = 0; i < g.length && !again; i++) for (let j = i + 1; j < g.length && !again; j++) for (const ax of [0, 1]) { const a = g[i], b = g[j], c = 1 - ax, ov = Math.min(a[c + 2], b[c + 2]) - Math.max(a[c], b[c]), gap = Math.max(a[ax], b[ax]) - Math.min(a[ax + 2], b[ax + 2]); if (gap < T && ov > Math.min(a[c + 2] - a[c], b[c + 2] - b[c]) * .6 && Math.max(a[c + 2], b[c + 2]) - Math.min(a[c], b[c]) < 750 / mmPerPx) { g[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; g.splice(j, 1); again = true; break; } } }
        fx = fx.filter(f => !old.includes(f)).concat(g.filter(r => Math.min(r[2] - r[0], r[3] - r[1]) * mmPerPx > 250).map(r => ({ kind: 'cabinet', rect: r, parts: [r.slice()], toned: true })));
      }
    }
    const lim = 1300 / mmPerPx;   // 이름 글씨가 설비 바로 곁(1.3m 안)에 있을 때만 그 방 이름으로 판단해요
    return fx.filter(f => {
      if (f.sure || !['toilet', 'tub', 'basin', 'counter'].includes(f.kind)) return true;
      const cx = (f.rect[0] + f.rect[2]) / 2, cy = (f.rect[1] + f.rect[3]) / 2;
      if (f.kind !== 'counter') {
        const w = (f.rect[2] - f.rect[0]) * mmPerPx, h = (f.rect[3] - f.rect[1]) * mmPerPx;
        if (f.kind === 'tub' && (Math.max(w, h) > 2000 || Math.min(w, h) > 1050)) return false;   // 이만한 욕조는 없어요. 점선이나 붙박이장이 둘러싼 바닥이에요
        // 설비가 실제로 놓인 칸의 이름을 봐요. 욕실이 따로 있는데 욕실이 아닌 칸(드레스룸·현관·팬트리)에 있으면 잘못 본 거예요
        const id = A && A.lab ? A.lab[Math.round(cy) * A.P.W + Math.round(cx)] : 0, here = id ? rooms.filter(r => r.cid === id) : [];
        if (here.length) return here.some(r => WETN.test(r.name)) || !here.some(r => NOFX.test(r.name) || KITN.test(r.name));
        if (id && f.kind === 'basin' && wetRooms.length && !fx.some(o => (o.kind === 'toilet' || o.kind === 'tub') && A.lab[Math.round((o.rect[1] + o.rect[3]) / 2) * A.P.W + Math.round((o.rect[0] + o.rect[2]) / 2)] === id)) return false;
      }
      let best = null, bd = Infinity;
      for (const r of named) { const d = Math.hypot(r.x - cx, r.y - cy); if (d < bd) { bd = d; best = r; } }
      if (!best || bd > lim) return true;
      if (f.kind === 'counter') return !NOFX.test(best.name) || KITN.test(best.name);
      return WETN.test(best.name) || !NOFX.test(best.name) && !KITN.test(best.name);
    });
  }
  // 큰 창(거실·침실 앞 발코니 창 등)의 창틀 줄이 얇은 벽으로 읽혀서 창이 벽으로 막히는 경우를 고쳐요:
  // 같은 줄에 있는 두꺼운 벽 두 개 사이가 얇은 조각(16cm 미만)으로만 채워져 있으면, 그 사이를 창으로 바꿔요
  function frameWindows(h, okWin) {
    const thick = h.walls.filter(r => Math.min(r[2] - r[0], r[3] - r[1]) >= 180);
    const opens = h.windows.map(w => w.rectMm).concat(h.doors.map(d => d.rectMm), h.entryDoors.map(d => d.rectMm));
    const drop = new Set(), add = [];
    for (const ax of [0, 1]) {
      const a0 = ax, a1 = ax + 2, b0 = 1 - ax, b1 = 3 - ax;   // a: 벽이 이어지는 방향, b: 두께 방향
      for (const A of thick) {
        const tA = A[b1] - A[b0];
        let best = null;
        for (const B of thick) {
          if (B === A || B[a0] <= A[a1]) continue;
          const ov = Math.min(A[b1], B[b1]) - Math.max(A[b0], B[b0]);
          if (ov < Math.min(tA, B[b1] - B[b0]) * .7) continue;
          if (!best || B[a0] < best[a0]) best = B;
        }
        if (!best) continue;
        const g0 = A[a1], g1 = best[a0], gap = g1 - g0; if (gap < 600 || gap > 5000) continue;
        const y0 = Math.max(A[b0], best[b0]), y1 = Math.min(A[b1], best[b1]);
        const box = ax === 0 ? [g0, y0 - 40, g1, y1 + 40] : [y0 - 40, g0, y1 + 40, g1];
        const inside = q => q[0] >= box[0] - 5 && q[2] <= box[2] + 5 && q[1] >= box[1] - 5 && q[3] <= box[3] + 5;
        const touch = q => q[0] < box[2] && q[2] > box[0] && q[1] < box[3] && q[3] > box[1];
        if (thick.some(q => q !== A && q !== best && touch(q))) continue;
        if (opens.some(q => touch(q) && (Math.min(q[a1], g1) - Math.max(q[a0], g0)) > gap * .3)) continue;
        const thin = h.walls.filter(q => !thick.includes(q) && inside(q));
        if (!thin.length || h.walls.some(q => !thick.includes(q) && touch(q) && !inside(q))) continue;
        const rect = ax === 0 ? [g0, y0, g1, y1] : [y0, g0, y1, g1];
        if (okWin && !okWin(rect)) continue;
        thin.forEach(q => drop.add(q));
        add.push({ rectMm: rect, sillM: gap > 1500 ? .3 : .9 }); opens.push(rect);
      }
    }
    if (add.length) { h.walls = h.walls.filter(q => !drop.has(q)); h.windows.push(...add); }
    return h;
  }
  // 현관: 바깥으로 난 틈은 문짝 선 때문에 창으로 읽히기 쉬워요. 현관 이름 가까이의 바깥 틈(0.75~1.3m)은 현관문으로,
  // 현관과 복도 사이 턱(타일 경계) 때문에 생긴 넓은 '문'(1.1m 넘음)은 문 없는 통로로 봐요
  function fixEntry(h) {
    const gw = h.rooms.filter(r => r.posMm && /^현관$/.test(r.name)); if (!gw.length) return h;
    const others = h.rooms.filter(r => r.posMm && !/^현관$/.test(r.name));
    const near = (q, lim) => { const c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], d = Math.min(...gw.map(r => Math.hypot(r.posMm[0] - c[0], r.posMm[1] - c[1])));
      return d < lim && !others.some(r => Math.hypot(r.posMm[0] - c[0], r.posMm[1] - c[1]) < d); };
    const len = q => Math.max(q[2] - q[0], q[3] - q[1]);
    // 대피공간·발코니처럼 현관과 먼 곳의 틈을 현관문으로 본 것은, 현관 곁에 맞는 틈이 있으면 그쪽으로 바꿔요
    if (!h.entryDoors.length || !h.entryDoors.some(o => near(o.rectMm, 2600))) {
      const w = h.windows.find(o => len(o.rectMm) >= 750 && len(o.rectMm) <= 1300 && near(o.rectMm, 1800));
      if (w) { h.windows = h.windows.filter(o => o !== w).concat(h.entryDoors.map(o => ({ rectMm: o.rectMm, sillM: .9 }))); h.entryDoors = [{ rectMm: w.rectMm }]; }
    }
    const sill = h.doors.filter(o => !o.slide && len(o.rectMm) > 1100 && near(o.rectMm, 1500));
    h.doors = h.doors.filter(o => !sill.includes(o));
    // 그 턱이 현관 타일과 마루의 경계예요
    if (sill.length === 1 && !h.splits) { const q = sill[0].rectMm, hz = q[2] - q[0] > q[3] - q[1], c = Math.round(hz ? (q[1] + q[3]) / 2 : (q[0] + q[2]) / 2); h.splits = [hz ? [q[0], c - 24, q[2], c + 24] : [c - 24, q[1], c + 24, q[3]]]; }
    return h;
  }
  // 현관 바닥(타일)과 복도 마루의 경계: 벽이 없어도 바닥색이 벽에서 벽까지 한 줄로 바뀌는 곳이에요.
  // 그 줄로 막았을 때 현관만 담긴 1.2~6㎡ 칸이 되는 경우에만 써요. 아니면 경계를 만들지 않아요
  function hallSplit(A, rooms, mm) {
    const r = rooms.find(q => q.name === '현관' && q.shared); if (!r || !A.lab) return null;
    const { P, lab } = A, { W, H } = P, x0 = Math.round(r.x), y0 = Math.round(r.y), id = lab[y0 * W + x0]; if (!id) return null;
    const med = l => l.sort((a, b) => a - b)[l.length >> 1], nearIt = (r, seen) => { const p = Math.round(250 / mm); for (let y = Math.max(0, r[1] - p); y < r[3] + p; y += 2) for (let x = Math.max(0, r[0] - p); x < r[2] + p; x += 2) if (seen.has(y * W + x)) return true; return false; }, step = Math.max(1, Math.round(60 / mm)); let best = null;
    // 가운데가 벽에 걸리면(현관 옆 욕실 벽) 양옆 2m 안에서 열린 쪽으로 비켜 가요
    const shift = (at, c) => { for (let k = 1; k < 2000 / mm; k++) for (const v of [c + k, c - k]) if (v > 0 && lab[at(v)] === id && lab[at(v + 3)] === id) return v; return -1; };
    // 한 줄(가로로 갈 때는 세로줄)의 벽에서 벽까지와 그 가운데 색
    const line = (hz, t, c) => { const at = v => hz ? v * W + t : t * W + v, lim = hz ? H : W; if (t < 0 || t >= (hz ? W : H) || lab[at(c)] !== id && !((c = shift(at, c)) >= 0)) return null; let a = c, b = c; while (a > 0 && lab[at(a - 1)] === id) a--; while (b < lim - 1 && lab[at(b + 1)] === id) b++; const v = []; for (let k = a; k <= b; k++) { const g = P.gray[at(k)]; if (g > 110) v.push(g * 1000 + P.warm[at(k)]); } return v.length < 5 ? null : { a, b, g: med(v) / 1000 }; };
    for (const hz of [true, false]) for (const dir of [1, -1]) {
      const p0 = hz ? x0 : y0, c = hz ? y0 : x0, base = []; for (let k = -3; k <= 3; k++) { const l = line(hz, p0 + k * step, c); if (l) base.push(l.g); }
      if (base.length < 4) continue; const g0 = med(base);
      for (let k = 2; k * step * mm < 2600; k++) {
        const l = line(hz, p0 + dir * k * step, c); if (!l) break; if (Math.abs(l.g - g0) < 9) continue;
        let same = 0; for (let j = 1; j <= 8; j++) { const q = line(hz, p0 + dir * (k + j) * step, c); if (q && Math.abs(q.g - g0) >= 9) same++; } if (same < 7) continue;
        const t = p0 + dir * k * step, len = (l.b - l.a) * mm; if (len < 800 || len > 2800) break;
        const cut = hz ? [t - 1, l.a - 2, t + 2, l.b + 3] : [l.a - 2, t - 1, l.b + 3, t + 2], seen = new Set([y0 * W + x0]), st = [y0 * W + x0]; let bad = false; const max = 6e6 / (mm * mm);
        while (st.length && !bad) { const i = st.pop(), x = i % W, y = (i - x) / W; if (seen.size > max) bad = true; for (const j of [i - 1, i + 1, i - W, i + W]) { const X = j % W, Y = (j - X) / W; if (lab[j] !== id || seen.has(j) || X >= cut[0] && X < cut[2] && Y >= cut[1] && Y < cut[3]) continue; seen.add(j); st.push(j); } }
        const m2 = seen.size * mm * mm / 1e6; if (bad || m2 < 1.2 || rooms.some(q => q !== r && seen.has(Math.round(q.y) * W + Math.round(q.x))) || A.hallGate && nearIt(A.hallGate, seen)) continue;
        if (!best || len < best.len) best = { len, cut }; break;
      }
    }
    return best && best.cut;
  }
  // 창문 두 줄(안쪽 창·바깥 창) 사이의 기둥 벽을 문으로 잘못 본 것 빼기: 문 양 끝 모두 양옆에 창이 붙어 있으면 문이 아니에요
  function dropPierDoors(h) {
    const T = 40, ws = h.windows.map(w => w.rectMm);
    // 세로로 긴 문이면 (x는 그대로, y끝) / 가로로 긴 문이면 축을 바꿔서 봐요
    const sides = (r, vert, e) => {
      const g = q => vert ? q : [q[1], q[0], q[3], q[2]], R = g(r);
      const L = ws.some(w => { const q = g(w); return e >= q[1] - T && e <= q[3] + T && Math.abs(q[2] - R[0]) < T; });
      const Rr = ws.some(w => { const q = g(w); return e >= q[1] - T && e <= q[3] + T && Math.abs(q[0] - R[2]) < T; });
      return L && Rr;
    };
    h.doors = h.doors.filter(d => {
      const r = d.rectMm, vert = r[3] - r[1] > r[2] - r[0], ends = vert ? [r[1], r[3]] : [r[0], r[2]];
      if (ends.every(e => sides(r, vert, e))) { h.walls.push(r); return false; }
      return true;
    });
    return h;
  }
  // ---------- 현관과 집 안 사이: 열린 통로인지, 중문이 있는지 ----------
  // 미닫이 중문은 가는 선 두세 줄이 나란히(살짝 어긋나게) 그려져요. 마루 턱은 넓은 띠라서 가는 선이 없어요.
  // 가는 선(9cm 이하)이 통로의 70% 넘게 이어지고, 두 줄이거나 서로 어긋나 있으면 그 줄들의 [처음, 끝](두께 방향 픽셀)을 돌려줘요
  function slideAt(A, r, mm) {
    const { W, H, gray } = A.P, hz = r[2] - r[0] > r[3] - r[1], a0 = hz ? r[0] : r[1], a1 = hz ? r[2] : r[3], b0 = (hz ? r[1] : r[0]), b1 = (hz ? r[3] : r[2]), at = (a, b) => hz ? b * W + a : a * W + b;
    const D = b1 - b0, most = Math.max(2, Math.round(90 / mm)), ref = Math.max(2, Math.round(60 / mm)), lines = []; let cols = 0;   // lines[칸] = 그 칸을 지나는 가는 선들의 [시작, 끝]
    for (let a = a0; a < a1; a++) {
      let w = 0; for (let b = b0; b < b1; b++) if (A.wall[at(a, b)]) w++; if (w > D * .15) continue; cols++; const l = []; lines.push(l);
      for (let b = b0; b < b1; b++) {
        const i = at(a, b); if (A.wall[i]) continue; const g = gray[i]; let u = b, d = b;
        while (u > b0 && b - u <= most && gray[at(a, u - 1)] < g + 14) u--; while (d < b1 - 1 && d - b <= most && gray[at(a, d + 1)] < g + 14) d++;
        if (d - u + 1 > most || u - ref < 0 || d + ref >= (hz ? H : W)) continue; const p = at(a, u - ref), q = at(a, d + ref);
        if (!A.wall[p] && !A.wall[q] && Math.min(gray[p], gray[q]) - g > 34) { const z = l[l.length - 1]; if (z && b - z[1] <= 1) z[1] = b; else l.push([b, b]); }
      }
    }
    if (cols * mm < 700) return null;
    const mid = z => (z[0] + z[1]) / 2, span = 170 / mm;
    for (let b = b0; b < b1; b++) {   // 두께 방향 17cm 안에 든 선만 모아 봐요
      const on = lines.map(l => l.filter(z => z[0] >= b && z[1] <= b + span)).filter(l => l.length); if (on.length < cols * .7) continue;
      const c = on.map(l => mid(l[0])).sort((x, y) => x - y), spread = (c[Math.floor(c.length * .85)] - c[Math.floor(c.length * .15)]) * mm, twin = on.filter(l => l.length > 1 && (mid(l[l.length - 1]) - mid(l[0])) * mm >= 18).length;
      if (spread < 18 && twin < cols * .4) continue; const all = [].concat(...on); return [Math.min(...all.map(z => z[0])), Math.max(...all.map(z => z[1])) + 1];
    }
    return null;
  }
  // 바닥색이 가장 크게 바뀌는 줄(타일이 끝나고 마루 턱이 시작하는 곳). dir: 현관에서 집 안으로 가는 방향
  function tileEdge(A, r, hz, dir, mm) {
    const { W, H, gray, warm } = A.P, a0 = hz ? r[0] : r[1], a1 = hz ? r[2] : r[3], b0 = hz ? r[1] : r[0], b1 = hz ? r[3] : r[2], q = Math.max(2, Math.round(40 / mm)), at = (a, b) => hz ? b * W + a : a * W + b, line = [];
    for (let b = b0 - q * 2; b < b1 + q * 2; b++) { const g = []; if (b >= 0 && b < (hz ? H : W)) for (let a = a0; a < a1; a++) { const i = at(a, b); if (!A.wall[i]) g.push(gray[i] * 1000 + warm[i] + 500); } g.sort((x, y) => x - y); const m = g[g.length >> 1]; line.push(g.length > (a1 - a0) * .3 ? [Math.floor(m / 1000), m % 1000 - 500] : null); }
    const jump = line.map((v, k) => { const x = line[k - q], y = line[k + q]; return x && y ? Math.abs(x[0] - y[0]) + 2 * Math.abs(x[1] - y[1]) : 0; }), top = Math.max(...jump); if (top < 10) return (b0 + b1) >> 1;
    const ks = jump.map((v, k) => k).filter(k => jump[k] >= top * .75), k0 = dir > 0 ? ks[0] : ks[ks.length - 1]; let k = k0; for (let j = k0; jump[j] >= top * .75; j += dir) if (jump[j] > jump[k]) k = j;
    return Math.min(b1 - 2, Math.max(b0 + 1, b0 - q * 2 + k));
  }
  // 집 안쪽에서 현관과 다른 공간 사이에 잡힌 '창문'은 창이 아니에요. 중문이 그려져 있으면 중문으로, 아니면 열린 통로(바닥 경계만)로 바꿔요
  function hallGate(A, rooms, mm) {
    const { W, H } = A.P, lab = A.lab, r = rooms.find(q => q.name === '현관'); if (!r || !lab) return null;
    const id = lab[Math.round(r.y) * W + Math.round(r.x)]; if (!id) return null; const gate = { drop: new Set(), split: null, slide: null };
    const look = q => {   // 통로 양옆: 한쪽은 현관 바닥, 다른 쪽도 집 안(바깥·벽 아님)이어야 해요. 현관에서 집 안으로 가는 방향을 돌려줘요
      const hz = q[2] - q[0] > q[3] - q[1], e = Math.round(120 / mm), n = [[0, 0], [0, 0]]; let all = 0;
      for (let k = .1; k < .95; k += .1) { all++; [-1, 1].forEach((s, j) => { const x = Math.round(hz ? q[0] + (q[2] - q[0]) * k : s < 0 ? q[0] - e : q[2] + e), y = Math.round(hz ? s < 0 ? q[1] - e : q[3] + e : q[1] + (q[3] - q[1]) * k), i = y * W + x; if (x < 0 || y < 0 || x >= W || y >= H) return; if (lab[i] === id) n[j][0]++; else if (lab[i] && !A.out[i]) n[j][1]++; }); }
      const f = j => n[j][0] >= all * .4 && n[j][0] + n[1 - j][1] > all * .9 && n[1 - j][1] >= all * .5; return { hz, dir: f(0) ? 1 : f(1) ? -1 : 0, same: n[0][0] >= all * .4 && n[1][0] >= all * .4 };
    };
    const near = q => Math.hypot((q[0] + q[2]) / 2 - r.x, (q[1] + q[3]) / 2 - r.y) * mm < 2600, airy = q => rooms.some(o => o !== r && /실외기|발코니|세탁|다용도|창고|팬트리|수납/.test(o.name) && lab[Math.round(o.y) * W + Math.round(o.x)] !== id && (() => { const hz = q[2] - q[0] > q[3] - q[1], e = 200 / mm, c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; return [-1, 1].some(s => { const x = Math.round(hz ? c[0] : s < 0 ? q[0] - e : q[2] + e), y = Math.round(hz ? s < 0 ? q[1] - e : q[3] + e : c[1]); return lab[y * W + x] && lab[y * W + x] === lab[Math.round(o.y) * W + Math.round(o.x)]; }); })());
    const put = (q, hz, s) => { const [u, v] = s, c = (u + v) / 2, t = Math.max(v - u, Math.round(110 / mm)) / 2; gate.slide = (hz ? [q[0], c - t, q[2], c + t] : [c - t, q[1], c + t, q[3]]).map(Math.round); };
    const cands = A.opens.filter(o => o.kind === 'window' || o.kind === 'door' && o.lenMm >= 1000).map(o => ({ o, q: o.rect.map(Math.round) })).concat((A.P.wide || []).map(q => ({ q: q.map(Math.round) })));
    for (const { o, q } of cands) {
      if (o && r.shared) continue;   // 현관이 거실과 한 바닥이면 어느 창이 현관 것인지 알 수 없어요(강남 원룸의 방 미닫이창)
      const len = Math.max(q[2] - q[0], q[3] - q[1]) * mm; if (len < 700 || len > 3000 || !near(q) || airy(q)) continue;
      const { hz, dir, same } = look(q); if (!dir && !(same && !o)) continue;
      const s = slideAt(A, q, mm); if (s) { if (o) gate.drop.add(o); if (!gate.slide) put(q, hz, s); continue; }
      if (!o || o.kind !== 'window') continue;
      gate.drop.add(o); const e = tileEdge(A, q, hz, dir, mm); gate.split = gate.split || (hz ? [q[0] - 2, e - 1, q[2] + 2, e + 2] : [e - 1, q[1] - 2, e + 2, q[3] + 2]);
    }
    return gate.drop.size || gate.slide ? gate : null;
  }
  function toHouse(A, mmPerPx, rooms, meta) {
    A = Object.assign({}, A); const gate = A.sch ? null : hallGate(A, rooms, mmPerPx);
    if (gate) A.opens = A.opens.filter(o => !gate.drop.has(o));
    // 네이버부동산식 도면(js/schematic.js)은 설비를 기호로 정확히 읽어 와서, 색으로 다시 찾거나 거르지 않아요
    if (!A.sch) { rebath(A, rooms, mmPerPx); findBench(A, rooms, mmPerPx); findBasins(A.P, A.wall, rooms, A.fx, mmPerPx); }
    // 실외기실·발코니·세탁실의 어두운 타일 바닥은 설비 공간(PS)이 아니에요
    const TILE = rooms.filter(r => r.box && !r.shared && /실외기|발코니|세탁|다용도/.test(r.name));
    A.fx = A.fx.filter(f => f.kind !== 'shaft' || !TILE.some(r => { const x = (f.rect[0] + f.rect[2]) / 2, y = (f.rect[1] + f.rect[3]) / 2; return x > r.box[0] && x < r.box[2] && y > r.box[1] && y < r.box[3]; }));
    if (!A.sch) A = Object.assign({}, A, { fx: sane(A.fx, rooms, mmPerPx, A) });
    const { P, wall, bb, opens, fx } = A, R = v => Math.round(v * mmPerPx), rr = r => [R(r[0]), R(r[1]), R(r[2]), R(r[3])];
    const pad = Math.round(400 / mmPerPx);
    const fl = [Math.max(0, bb[0] - pad), Math.max(0, bb[1] - pad), Math.min(P.W, bb[2] + pad), Math.min(P.H, bb[3] + pad)];
    const H = { walls: [], windows: [], doors: [] };
    const wm = wall.slice();
    const wins = opens.filter(o => o.kind === 'window');
    for (const o of wins) for (let y = o.rect[1]; y < o.rect[3]; y++) wm.fill(0, y * P.W + o.rect[0], y * P.W + o.rect[2]);
    const heights = { tub: .55, toilet: .42, basin: .85, counter: .87, cabinet: 2.1, misc: .9, shaft: 0 };
    const live = rooms.find(r => r.name === '거실') || rooms[0];
    // 벽 틈의 가는 선이 창틀인지: 한쪽이 바깥이나 발코니·실외기실일 때만이에요(욕조 테두리·붙박이장 문은 창이 아니에요)
    const hall = A.sch ? null : gate ? gate.slide ? null : gate.split : hallSplit(A, rooms, mmPerPx);
    const airy = (x, y) => { x = Math.round(x / mmPerPx); y = Math.round(y / mmPerPx); return x < 0 || y < 0 || x >= P.W || y >= P.H || A.out[y * P.W + x] || rooms.some(r => r.box && !r.shared && /실외기|발코니|세탁|다용도/.test(r.name) && x >= r.box[0] && x < r.box[2] && y >= r.box[1] && y < r.box[3]); };
    const okWin = q => { const hz = q[2] - q[0] > q[3] - q[1], cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2; return [300, 600].some(d => hz ? airy(cx, q[1] - d) || airy(cx, q[3] + d) : airy(q[0] - d, cy) || airy(q[2] + d, cy)); };
    const tidy = h => A.sch ? h : dropPierDoors(fixEntry(frameWindows(h, okWin)));
    return tidy({
      name: meta.name, complex: meta.complex || '', source: '올린 평면도',
      note: '평면도와 도면 치수를 자동으로 읽어 만든 근사 모델이에요.',
      ceilingM: meta.ceilingM || 2.3, doorHeadM: 2.1, exclusiveAreaM2: meta.areaM2 || null, areas: [],
      floor: { image: 'floor.jpg', rectMm: rr(fl), cropPx: fl },
      walls: wallRects(wm, P.W, P.H, Math.max(2, Math.ceil(25 / mmPerPx))).map(rr),
      windows: wins.map(o => ({ rectMm: rr(o.rect), sillM: o.lenMm > 1500 ? .3 : .9 })),
      doors: opens.filter(o => o.kind === 'door').map(o => ({ rectMm: rr(o.rect) })).concat(gate && gate.slide ? [{ rectMm: rr(gate.slide), slide: 1 }] : []),
      entryDoors: opens.filter(o => o.kind === 'entry').map(o => ({ rectMm: rr(o.rect) })),
      extZones: rooms.flatMap(r => r.ext > .3 ? r.zones || [] : []).map(z => ({ rectMm: rr(z.rect), lines: z.lines.map(rr) })),
      fixtures: fx.map(f => ({ rectMm: rr(f.rect), parts: f.parts.map(rr), kind: f.kind, heightM: heights[f.kind] || null, back: f.back, ...(f.sink != null || f.hob != null ? { spots: { sink: f.sink, hob: f.hob } } : {}) })),
      // areaM2는 확장 전 면적(PDF 표 값, 없으면 바닥 넓이에서 확장 부분을 뺀 값), extM2는 점선 바깥 확장 면적이에요
      rooms: rooms.map(r => ({ name: r.name, areaM2: r.area ? Math.round((r.fromPdf ? r.area : r.area - (r.ext || 0)) * 100) / 100 : null, extM2: r.ext > .3 ? Math.round(r.ext * 100) / 100 : null, src: r.fromPdf ? 'pdf' : 'geo', widthMm: r.widthMm || null, posMm: [R(r.x), R(r.y)], rectMm: r.box ? rr(r.box) : null, shared: !!r.shared })),
      start: { posMm: live ? [R(live.x), R(live.y)] : [R((bb[0] + bb[2]) / 2), R((bb[1] + bb[3]) / 2)], lookAtMm: [R((bb[0] + bb[2]) / 2), R(bb[1] + (bb[3] - bb[1]) * .3)] },
      ...(A.sch && A.sch.splits.length ? { splits: A.sch.splits.map(rr) } : hall ? { splits: [rr(hall)] } : {})
    });
  }
  // 따로 쓰는 글자 읽기 도구(PDF 쪽 고르기에서 주택형 표시 읽기용). 자동 분석용 도구와 섞이지 않게 새로 만들어요.
  const newWorker = lang => Tesseract.createWorker(lang, 1, { ...TESS, langPath: TESS.langPath + lang + '@1.0.0/4.0.0_best_int' });
  // 원하는 만큼 넓히기 (js/schematic.js에서 써요)
  const grow = (m, W, H, r) => runs(runs(m, W, H, r, true, false), W, H, r, false, false);
  // 숫자 단어만 읽기 (치수선을 따라가 맞추는 양식용)
  // 작은 칸에 적힌 넓이 숫자(12.96) 하나 읽기: 검은 글자만 남겨 크게 읽어요
  async function readArea(src, x, y, w, h) {
    const k = Math.max(1, Math.min(8, 170 / h)), c = document.createElement('canvas'); c.width = Math.round(w * k) + 40; c.height = Math.round(h * k) + 40; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 20, 20, w * k, h * k);
    const base = g.getImageData(0, 0, c.width, c.height), wk = await worker('eng'), out = []; await wk.setParameters({ tessedit_char_whitelist: '0123456789.', tessedit_pageseg_mode: '11' });
    for (const th of [110, 150]) { const im = new ImageData(new Uint8ClampedArray(base.data), c.width, c.height), d = im.data; for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 < th ? 0 : 255; g.putImageData(im, 0, 0);
      for (const q of (await wk.recognize(c)).data.words || []) out.push({ t: q.text, c: q.confidence, x: x + ((q.bbox.x0 + q.bbox.x1) / 2 - 20) / k, y: y + ((q.bbox.y0 + q.bbox.y1) / 2 - 20) / k }); }
    return out;
  }
  async function readNums(cv) {
    const w = await worker('eng'); await w.setParameters({ tessedit_char_whitelist: '0123456789,.', tessedit_pageseg_mode: '11' });
    return ((await w.recognize(cv)).data.words || []).filter(q => q.confidence >= 50).map(q => ({ t: q.text, c: q.confidence, x0: q.bbox.x0, y0: q.bbox.y0, x1: q.bbox.x1, y1: q.bbox.y1 }));
  }
  return { newWorker, slideAt, exactRoom, countNames, readWords, components, open, close, grow, wallRects, outside, reclaim, readNums, readArea, readScale, readDimNumber, snapDim, snapPick, readRooms, rooms, joinSame, dropFragments, analyze, roomArea, toHouse, rects, pixels, walls };
})();
