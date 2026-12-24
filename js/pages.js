// 미리쏙 PDF 쪽 고르기 도우미: 쪽마다 주택형(44A, 59B 같은 글자)과 평면도가 있을 법한지 알아내요.
// - 글자가 들어 있는 PDF: 글자층에서 바로 읽어요(빠르고 정확해요).
// - 그림으로만 된 PDF(스캔·이미지 팸플릿): 색 바탕에 흰 글씨로 쓴 주택형 표시(배지)를 찾아 그 부분만 글자 읽기를 해요.
// 확실하지 않으면 아무것도 표시하지 않아요. 한 쪽에 주택형이 3개 넘게 보이면(단지 배치도·목차) 표시하지 않아요.
const MirijipPages = (() => {
  // 주택형: 두세 자리 숫자 + A~F (+주거약자용 S). 'A-4BL'처럼 글자가 앞에 오거나, 층(15F)처럼 3개 넘게 몰린 쪽은 걸러져요.
  const TYPE_RE = /(?<![0-9A-Za-z])(\d{2,3})\s*([A-F])(S?)(?![A-Za-z])/g;
  const ROOM_RE = /침실|거실|욕실|발코니|주방|현관|드레스룸|다용도|알파룸|실외기/g;

  // 글자에서 주택형 목록(겹친 것 하나로, S는 같은 평면이라 뺌)
  function typesFrom(str) {
    const out = [];
    for (const m of str.matchAll(TYPE_RE)) {
      const n = +m[1]; if (n < 15 || n > 200) continue;   // 전용면적으로 있을 법한 숫자만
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
    return !!label(types) && rooms >= 3 && (m2 >= 3 || (dims >= 5 && dims <= 300));
  }
  async function textInfo(page) {
    const t = await page.getTextContent(), str = t.items.map(x => x.str).join(' ');
    if (!str.trim()) return null;   // 글자층이 없어요(그림 PDF)
    const types = typesFrom(str);
    return { types, label: label(types), plan: planLike(str, types) };
  }

  // ---------- 그림 PDF: 색 배지 찾기 ----------
  // 4px 칸으로 줄여 '진한 색' 칸을 이어 붙이고, 속이 꽉 찬 네모(배지) 안의 밝은 글씨만 검게 뽑아 새 그림으로 만들어요.
  function badges(c, max = 8) {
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
      if (bw < 24 || bh < 20 || bw > W * .3 || bh > H * .25) continue;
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
  // 배지 그림들에서 주택형 읽기. 한 단어 전체가 주택형 모양이고 믿음 점수 80 이상일 때만 써요.
  // 배지 OCR 단어 하나가 주택형인지: 앞뒤 구두점은 떼고 봐요('44A.'처럼 읽히는 경우)
  function typeWord(text, confidence) {
    const m = /^(\d{2,3})([A-F])S?$/.exec(String(text || '').trim().replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, ''));
    return m && confidence >= 80 && +m[1] >= 15 && +m[1] <= 200 ? m[1] + m[2] : '';
  }
  async function readBadges(worker, cans) {
    const types = [];
    for (let c of cans) {
      // 사진 덩어리처럼 큰 후보는 줄여서 읽어요(주택형 배지 그림은 보통 가로 320px 안쪽이라 그대로예요).
      // 큰 그림 OCR은 휴대폰에서 몇 초씩 걸려 평면도 쪽 앞 모음을 늦춰요.
      if (c.width > 320) { const s = 320 / c.width, o = document.createElement('canvas'); o.width = 320; o.height = Math.round(c.height * s); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); c = o; }
      const { data } = await worker.recognize(c);
      for (const w of data.words || []) {
        const t = typeWord(w.text, w.confidence);
        if (t && !types.includes(t)) types.push(t);
      }
    }
    return types;
  }
  return { typesFrom, label, planLike, textInfo, badges, readBadges, typeWord };
})();
if (typeof module !== 'undefined') module.exports = MirijipPages;
