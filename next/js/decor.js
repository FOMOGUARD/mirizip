// 미리쏙 꾸미기: 공간마다 바닥재를 고르고, 창마다 커튼을 바꿔요.
// 고른 값(sty)은 가구 배치와 함께 저장돼서 되돌리기·저장한 배치·링크·보관 파일에 그대로 따라가요.
//   sty.f: [{ p:[x,y], m, c?, t? }] p가 있는 공간 전체, r:[x0,y0,x1,y1]이 있으면 그 공간 안에서 네모 부분만 (m 바닥재, c 색, t 방향 돌림)
//   sty.c: [{ p:[x,y], t, c?, d?, o? }] p에 있는 창의 커튼 (t 유형, c 색, d 무늬, o 여닫음)
// 자리는 모두 도면 좌표(mm)예요. 방 번호로 적으면 벽을 고칠 때 엉뚱한 방으로 옮겨 가요.
(function (root) {
  'use strict';
  const FLOORS = {
    light: { n: '밝은 오크', k: 'plank', c: [229, 207, 174] }, oak: { n: '오크', k: 'plank', c: [207, 166, 116] }, walnut: { n: '월넛', k: 'plank', c: [134, 93, 64] },
    ash: { n: '그레이', k: 'plank', c: [181, 170, 155] }, white: { n: '화이트', k: 'plank', c: [233, 225, 211] }, herr: { n: '헤링본', k: 'herr', c: [214, 177, 129] },
    stone: { n: '베이지그레이', k: 'porce', c: [190, 181, 168], s: 400 }, porce: { n: '밝은 포세린', k: 'porce', c: [212, 205, 195], s: 600 }, ivory: { n: '아이보리', k: 'tile', c: [233, 227, 215], s: 600 }, gray: { n: '연회색', k: 'tile', c: [203, 202, 198], s: 600 }, dark: { n: '진회색', k: 'tile', c: [116, 116, 117], s: 300 },
    marble: { n: '대리석', k: 'marble', c: [240, 238, 234], s: 800 }, terra: { n: '테라조', k: 'terra', c: [228, 224, 216], s: 600 }, mat: { n: '시공 매트', k: 'mat', c: [236, 229, 214], s: 600 }
  };
  const WOODS = ['light', 'oak', 'walnut', 'ash', 'white', 'herr'], TILES = ['stone', 'porce', 'ivory', 'gray', 'dark', 'marble', 'terra', 'mat'];
  const CUR = { none: '없음', sheer: '속커튼', drape: '천 커튼', double: '겹커튼', roller: '롤스크린', blind: '블라인드' };
  const PAT = { '': '무지', l: '리넨', s: '줄무늬', c: '체크' }, OPEN = { o: '걷기', h: '반만', x: '치기' };
  const COLORS = [['아이보리', '#f4ecdc'], ['화이트', '#ffffff'], ['베이지', '#d8c4a6'], ['그레이', '#a9aaa8'], ['차콜', '#54565b'], ['세이지', '#a1b096'], ['네이비', '#3d4b68'], ['핑크', '#deb9b0'], ['우드', '#b08254']];
  const BASE = { sheer: '#fdfaf2', drape: '#d8c4a6', double: '#d8c4a6', roller: '#f4ecdc', blind: '#ffffff' };
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // ---------- 바닥재 무늬: 도면 좌표(mm)마다 색을 계산해요 ----------
  const fl = Math.floor, rnd = k => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - fl(s); }, mod = (a, b) => ((a % b) + b) % b;
  const ns = (x, y) => { const i = fl(x), j = fl(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => rnd(p * 1.31 + q * 57.7); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  // 판 하나: 판마다 밝기가 조금 다르고 결이 흘러요. a 길이 방향, b 폭 방향, e 가장자리까지 거리(mm)
  const wood = (id, a, b, e, px) => (.92 + rnd(id) * .14 + Math.sin(a * .008 + Math.sin(b * .07 + id * 3.1) * 2.4 + rnd(id + 7) * 6) * .032 + (ns(a * .012 + id, b * .16) - .5) * .09) * (e < px * .5 ? .85 : e < px * 1.5 ? .95 : 1);
  function painter(e, px) {   // px: 그림 한 점의 크기(mm). 이음매는 적어도 한 점 굵기로 그려요
    const F = FLOORS[e.m] || FLOORS.oak, C = e.c && /^#[0-9a-f]{6}$/i.test(e.c) ? rgb(e.c) : F.c, o = [0, 0, 0], set = f => { o[0] = Math.min(255, C[0] * f); o[1] = Math.min(255, C[1] * f); o[2] = Math.min(255, C[2] * f); return o; };
    const S = F.s, g = Math.max(3, px), edge = (x, y) => Math.min(mod(x, S), mod(y, S)) < g, one = (x, y) => .98 + rnd(fl(x / S) * 7.7 + fl(y / S) * 91.3) * .035;
    const f = {
      plank: (x, y) => { const W = 165, L = 1500, row = fl(y / W), off = rnd(row) * L, col = fl((x + off) / L), b = y - row * W, a = mod(x + off, L); return set(wood(row * 131 + col, a, b, Math.min(b, a), px)); },
      herr: (x, y) => { const W = 110, n = 5, u = (x + y) * .7071 / W, v = (y - x) * .7071 / W, i = fl(u), j = fl(v), k = mod(i - j, 2 * n); let a, b, id; if (k < n) { a = u - (i - k); b = v - j; id = (i - k) * 17.3 + j * 5.9; } else { a = j + k - n + 1 - v; b = u - i; id = i * 11.7 + (j + k - n) * 23.1 + 400; } return set(wood(id, a * W, b * W, Math.min(a, b, n - a, 1 - b) * W * 1.4, px) * (k < n ? 1.02 : .96)); },
      tile: (x, y) => set((edge(x, y) ? .84 : 1) * one(x, y) * (.985 + ns(x * .006, y * .006) * .03)),
      // 포세린: 시멘트 같은 얼룩과 아주 옅은 결, 장마다 조금 다른 색, 가늘고 밝은 줄눈 (욕실·현관의 기본 타일)
      porce: (x, y) => { const d = Math.min(mod(x, S), mod(y, S), S - mod(x, S), S - mod(y, S)), w = Math.max(2.4, px * .7); if (d < w) return set(1.17); const t = rnd(fl(x / S) * 3.7 + fl(y / S) * 17.9) * 60, v = Math.abs(Math.sin((x * .8 + y) * .0042 + ns(x * .005 + t, y * .005) * 6 + t)); return set((d < w + px ? .955 : 1) * (.955 + rnd(fl(x / S) * 7.7 + fl(y / S) * 91.3) * .07 + (ns(x * .007 + t, y * .007) - .5) * .085 + (ns(x * .03, y * .03 + t) - .5) * .04 + Math.pow(1 - v, 14) * .035)); },
      mat: (x, y) => { const d = Math.min(mod(x, S), mod(y, S)); return set(d < g ? .87 : d < 22 ? .955 : 1); },
      marble: (x, y) => { const t = rnd(fl(x / S) * 3.1 + fl(y / S) * 13.7) * 40, w = ns(x * .0021 + t, y * .0021) * 5 + ns(x * .008, y * .008 + t) * 1.4, v = Math.abs(Math.sin((x + y * .7) * .0019 + w + t)); return set((edge(x, y) ? .88 : 1) * (1 - Math.pow(1 - v, 9) * .26 - ns(x * .0016 + t, y * .0016) * .045)); },
      terra: (x, y) => { set(edge(x, y) ? .86 : 1); for (const z of [46, 25]) { const i = fl(x / z), j = fl(y / z), h = rnd(i * 3.7 + j * 71.9 + z), r = z * (.16 + .2 * rnd(h * 97)); if (h > .42 && Math.hypot(x - (i + .5) * z, (y - (j + .5) * z) * (.7 + h * .6)) < r) { const c = [[150, 140, 128], [193, 150, 122], [120, 124, 122], [206, 188, 150]][fl(h * 997) % 4]; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; break; } } return o; }
    }[F.k];
    return e.t ? (x, y) => f(y, x) : f;
  }
  // 고르는 단추에 보여줄 작은 그림
  function swatch(e, w = 88, h = 60, px = 13) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), f = painter(e, px); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = f(i * px + 90, j * px + 40), k = (j * w + i) * 4; im.data[k] = q[0]; im.data[k + 1] = q[1]; im.data[k + 2] = q[2]; im.data[k + 3] = 255; } x.putImageData(im, 0, 0); return c; }

  // ---------- 공간 나누기: 벽·창·문으로 막힌 한 칸 ----------
  const S0 = 25;   // 칸 크기(mm)
  function zones(H) {   // H: { fr, walls, windows, entry, doors, splits, rooms }
    const fr = H.fr, W = Math.ceil((fr[2] - fr[0]) / S0), D = Math.ceil((fr[3] - fr[1]) / S0), N = W * D, bar = new Uint8Array(N), door = new Uint8Array(N), lab = new Int32Array(N), st = new Int32Array(N), list = [null];
    const mark = (r, a) => { const x0 = Math.max(0, fl((r[0] - fr[0]) / S0)), x1 = Math.min(W, Math.ceil((r[2] - fr[0]) / S0)), y0 = Math.max(0, fl((r[1] - fr[1]) / S0)), y1 = Math.min(D, Math.ceil((r[3] - fr[1]) / S0)); for (let y = y0; y < y1; y++) if (x1 > x0) a.fill(1, y * W + x0, y * W + x1); };
    H.walls.concat(H.windows, H.entry).forEach(r => mark(r, bar)); H.doors.concat(H.splits || []).forEach(r => { mark(r, bar); mark(r, door); });
    for (let s = 0; s < N; s++) { if (bar[s] || lab[s]) continue; const z = { i: list.length, n: 0, edge: false, names: [], p: null }; list.push(z); let sp = 0; st[sp++] = s; lab[s] = z.i;
      while (sp) { const i = st[--sp], x = i % W; z.n++; if (!x || x === W - 1 || i < W || i >= N - W) z.edge = true; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !bar[j] && !lab[j]) { lab[j] = z.i; st[sp++] = j; } } }
    // 문턱은 양쪽 공간이 가운데까지 나눠 갖고, 벽 밑으로는 한 칸만 들어가 벽과 바닥 사이에 틈이 안 보이게 해요
    const grow = ok => { const src = lab.slice(); let ch = 0; for (let i = 0; i < N; i++) { if (src[i] || !ok(i)) continue; const x = i % W, v = (x && src[i - 1]) || (x < W - 1 && src[i + 1]) || (i >= W && src[i - W]) || (i < N - W && src[i + W]); if (v) { lab[i] = v; ch++; } } return ch; };
    while (grow(i => door[i])); grow(() => true);
    const at = (x, y) => { const cx = fl((x - fr[0]) / S0), cy = fl((y - fr[1]) / S0); for (let r = 0; r < 9; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = cx + i, b = cy + j; if (a >= 0 && b >= 0 && a < W && b < D && lab[b * W + a]) return lab[b * W + a]; } return 0; };
    H.rooms.forEach(r => { if (!r.posMm) return; const z = list[at(...r.posMm)]; if (z) { z.names.push(r.name); z.p = z.p || r.posMm.slice(); } });
    list.forEach(z => { if (z) z.name = z.names.length > 3 ? z.names.slice(0, 2).join('·') + ' 외' : z.names.join('·'); });
    return { W, D, fr, lab, list, at };
  }
  // 욕실·현관·발코니처럼 물 쓰는 공간은, 바닥재를 고르지 않았으면 레퍼런스와 같은 타일을 기본으로 깔아요 (저장하지는 않아요)
  const WET = /욕실|화장실|샤워|파우더/, TILED = /욕실|화장실|샤워|파우더|현관|발코니|베란다|다용도|실외기|세탁|보일러|대피/;
  function tiled(Z, list) {
    const own = new Set(list.filter(e => !e.r && FLOORS[e.m]).map(e => Z.at(...e.p))), add = [];
    Z.list.forEach(z => { if (!z || !z.p || own.has(z.i)) return; if (!z.names.every(n => TILED.test(n))) return add.push({ p: z.p, m: 'light' }); add.push({ p: z.p, m: z.names.some(n => WET.test(n)) ? 'stone' : 'porce' }); });
    return add.concat(list);
  }
  // 고른 바닥재만 그린 그림 (나머지는 투명). 없으면 null
  function floorCanvas(Z, list, outside) {
    const jobs = [], fr = Z.fr;
    list.filter(e => !e.r).concat(list.filter(e => e.r)).forEach(e => { if (!FLOORS[e.m]) return; const z = Z.at(...e.p); if (z) jobs.push({ e, z, r: e.r }); });
    if (!jobs.length) return null;
    const w = fr[2] - fr[0], d = fr[3] - fr[1], px = Math.max(5, Math.max(w, d) / 2048), W = Math.ceil(w / px), D = Math.ceil(d / px), c = document.createElement('canvas'); c.width = W; c.height = D;
    const x = c.getContext('2d'), im = x.createImageData(W, D), q = im.data, by = new Map(); jobs.forEach(j => { j.f = painter(j.e, px); j.tile = /tile|porce/.test(FLOORS[j.e.m].k); if (!by.has(j.z)) by.set(j.z, []); by.get(j.z).unshift(j); });   // 나중에 깐 것이 위
    let out = null; if ([...by.keys()].some(z => Z.list[z].edge)) out = outside(Z.W, Z.D, S0);   // 창을 놓쳐 바깥과 이어진 공간은 집 모양까지만
    for (let j = 0; j < D; j++) { const cy = Math.min(Z.D - 1, fl(j * px / S0)) * Z.W, Y = fr[1] + (j + .5) * px; for (let i = 0; i < W; i++) {
      const ci = cy + Math.min(Z.W - 1, fl(i * px / S0)), L = by.get(Z.lab[ci]); if (!L || (out && Z.list[Z.lab[ci]].edge && out[ci])) continue; const X = fr[0] + (i + .5) * px;
      for (const o of L) { if (o.r && (X < o.r[0] || X > o.r[2] || Y < o.r[1] || Y > o.r[3])) continue; const v = o.f(X, Y), k = (j * W + i) * 4; q[k] = v[0]; q[k + 1] = v[1]; q[k + 2] = v[2]; q[k + 3] = o.tile ? 247 : 255; break; } } }
    x.putImageData(im, 0, 0); return c;
  }

  // ---------- 커튼 모양 ----------
  const texs = {};
  function pattern(d) {   // 흰 바탕 무늬에 고른 색을 곱해요
    if (!d) return null; if (texs[d]) return texs[d];
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
    if (d === 's') { x.fillStyle = 'rgba(60,50,40,.34)'; x.fillRect(0, 0, 22, 64); }
    else if (d === 'c') { x.fillStyle = 'rgba(60,50,40,.24)'; x.fillRect(0, 0, 26, 64); x.fillRect(0, 0, 64, 26); }
    else for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(60,50,40,${.05 + rnd(i) * .2})`; x.fillRect(i, 0, 1, 64); x.fillStyle = `rgba(60,50,40,${.05 + rnd(i + 99) * .2})`; x.fillRect(0, i, 64, 1); }
    const t = texs[d] = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
  }
  const defCur = w => { const r = w.rectMm; return Math.max(r[2] - r[0], r[3] - r[1]) >= 1500 && (w.sillM || 0) < .7 && !w.bare ? { t: 'drape', c: '#f6f1e7', o: 'o' } : { t: 'none' }; };   // 넓은 창에는 처음부터 크림색 천 커튼을 걷어 둬요
  // 가로가 창 방향, +z가 방 안쪽인 묶음을 만들어요
  function curtain(w, e, M, H, HEAD) {
    const g = new THREE.Group(), r = w.rectMm, L = Math.max(r[2] - r[0], r[3] - r[1]) / 1000, sill = w.sillM || 0, top = Math.min(H - .06, HEAD + .07), full = sill < .7 || L >= 1.5, col = new THREE.Color(e.c || BASE[e.t]);
    const mat = (o, d) => { const m = new THREE.MeshStandardMaterial({ color: e.c || e.t !== 'sheer' ? col.clone().convertSRGBToLinear() : 0xfdfaf2, roughness: .95, side: THREE.DoubleSide, ...o }), t = pattern(d); if (t) m.map = t; return m; };
    const add = (geo, m, y, z, x = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    const rod = z => { const o = add(new THREE.CylinderGeometry(.014, .014, L + .24, 12), M.handle, top, z); o.rotation.z = Math.PI / 2; o.userData.rod = true; };
    const cloth = (part, m, z, sheer) => [-1, 1].forEach(sd => {
      const pw = L * part, bot = full ? .02 : Math.max(.02, sill - .18), ph = top - .01 - bot, folds = Math.max(4, Math.round(pw / (sheer ? .07 : .06))), geo = new THREE.PlaneGeometry(pw, ph, Math.min(360, folds * 14), sheer ? 1 : 8), p = geo.attributes.position, uv = geo.attributes.uv, amp = sheer ? Math.min(.045, .02 + .012 / Math.max(.2, part * 2)) : .038;
      const tone = []; for (let i = 0; i < p.count; i++) {
        const k = (p.getX(i) / pw + .5) * folds, lo = .5 - p.getY(i) / ph, j = Math.floor(k); if (sheer) { const q = Math.sin(k * Math.PI * 2); tone.push(1, 1, 1); p.setZ(i, q * amp); uv.setXY(i, p.getX(i) * 1.6 / .16, p.getY(i) / .16); continue; }
        // 천 커튼: 두툼한 물결 주름. 아래로 갈수록 넓게 퍼지고 주름마다 깊이와 기울기가 조금씩 달라요
        const r0 = rnd(j + 11), r1 = rnd(j + 12), f = k - j, mixr = r0 + (r1 - r0) * f * f * (3 - 2 * f), a = (k + .16 * Math.sin(k * 1.7 + 2) * lo + .05 * Math.sin(lo * 5 + j)) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a) + .13 * Math.sin(3 * a), dz = amp * (.62 + .5 * mixr) * (.72 + .28 * Math.min(1, lo * 5));
        p.setZ(i, q * dz); p.setX(i, p.getX(i) * (.9 + .12 * lo) - c * .004 + sd * .04 * pw * (1 - lo)); const v = (.84 + .2 * Math.sqrt(Math.max(0, .5 + .5 * q))) * (1 - .04 * lo) * (p.getY(i) + ph / 2 < .09 ? 1.06 : 1); tone.push(v, v * .992, v * .975); uv.setXY(i, p.getX(i) * 1.6 / .16, p.getY(i) / .16); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); m.vertexColors = !sheer; geo.computeVertexNormals(); const o = add(geo, m, bot + ph / 2, z, sd * (L / 2 - pw / 2 + .04));
      if (!sheer) { const n = geo.parameters.widthSegments + 1, top = []; for (let i = 0; i < n; i += 2) top.push(new THREE.Vector3(p.getX(i), ph / 2 - .004, p.getZ(i))); const hem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), n, .0065, 5), m.clone()); hem.material.vertexColors = false; hem.material.map = null; hem.material.emissiveIntensity *= 1.6; o.add(hem); }   // 접어 박은 윗단: 위에서 볼 때 천 두께가 보여요 o.renderOrder = sheer ? 3 : 0; if (!sheer) { o.castShadow = true; o.receiveShadow = true; } else if (!e.c) o.userData.sheer = { pw, ph };   // 사진에서는 기본 속커튼만 정밀한 주름으로 바꿔요
    });
    const thin = () => mat({ transparent: true, opacity: .5, depthWrite: false }, ''), PART = { o: .24, h: .38, x: .515 }[e.o] || .24;
    if (e.t === 'sheer') { rod(0); cloth(PART, mat({ transparent: true, opacity: .5, depthWrite: false }, e.d), 0, true); }
    else if (e.t === 'drape') { rod(0); cloth(e.o === 'h' ? .34 : e.o === 'x' ? .515 : Math.min(.15, .36 / L), mat({ emissive: col.clone().convertSRGBToLinear(), emissiveIntensity: .2 }, e.d), 0); }   // 얇은 천에 빛이 스며요
    else if (e.t === 'double') { const s = thin(); s.color.set(0xfdfaf2); rod(-.05); rod(.05); cloth(.515, s, -.05, true); g.children.slice(-2).forEach(o => { o.userData.sheer = { pw: L * .515, ph: o.geometry.parameters.height }; }); cloth({ o: .13, h: .34, x: .515 }[e.o] || .13, mat({}, e.d), .05); }
    else {
      const bot = Math.max(.03, sill - (sill > .3 ? .12 : 0)), all = top - bot, h = all * ({ o: .16, h: .55, x: 1 }[e.o] || .55), W = L + .08, z = -.05;
      const head = add(new THREE.BoxGeometry(W, e.c && e.t === 'blind' ? .05 : .07, e.c && e.t === 'blind' ? .055 : .07), e.c && e.t === 'blind' ? mat({ roughness: .6 }, '') : M.frame, top - .035, z); head.castShadow = true;
      if (e.t === 'roller') { const geo = new THREE.PlaneGeometry(W - .04, h), uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / .16, p.getY(i) / .16); const o = add(geo, mat({}, e.d), top - .04 - h / 2, z); o.castShadow = o.receiveShadow = true; add(new THREE.BoxGeometry(W - .04, .025, .02), M.frame, top - .04 - h, z); }
      else {   // 블라인드 살: 걷으면 위에 촘촘히 모여요
        const half = e.o === 'h', n = half ? Math.max(4, Math.round(h / .072)) + 5 : Math.max(6, Math.round(all / .055)), gap = half ? (h - .04) / (n - 5) : h / n, pos = [], nor = [], b = new THREE.BoxGeometry(W - .04, half ? .006 : .004, half ? .044 : .05).toNonIndexed(); b.rotateX(half ? 1.12 : e.o === 'x' ? .95 : .35); const bp = b.attributes.position, bn = b.attributes.normal;
        for (let k = 0; k < n; k++) for (let i = 0; i < bp.count; i++) { pos.push(bp.getX(i), bp.getY(i) - (half && k >= n - 5 ? (n - 5) * gap + (k - n + 5) * .009 : k * gap), bp.getZ(i)); nor.push(bn.getX(i), bn.getY(i), bn.getZ(i)); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); const o = add(geo, mat({ roughness: .6 }, ''), top - .09, z); o.castShadow = o.receiveShadow = true;
      }
    }
    return g;
  }
  const inR = (r, p, pad) => p[0] >= r[0] - pad && p[0] <= r[2] + pad && p[1] >= r[1] - pad && p[1] <= r[3] + pad, mid = r => [Math.round((r[0] + r[2]) / 2), Math.round((r[1] + r[3]) / 2)];
  const curOf = (sty, w) => sty.c.find(e => inR(w.rectMm, e.p, 40));
  // 방 치수를 바꾸거나 크기를 맞추면 고른 자리도 함께 옮겨요
  const move = (sty, fx, fy) => { (sty.f || []).concat(sty.c || []).forEach(e => { e.p = [fx(e.p[0]), fy(e.p[1])]; if (e.r) e.r = [fx(e.r[0]), fy(e.r[1]), fx(e.r[2]), fy(e.r[3])]; }); return sty; };
  // 저장·링크에서 온 값은 모양이 맞는 것만 받아요
  const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(v => typeof v === 'number' && isFinite(v)), hx = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined;
  const clean = s => ({ f: (s && Array.isArray(s.f) ? s.f : []).filter(e => e && nums(e.p, 2) && FLOORS[e.m] && (!e.r || nums(e.r, 4))).map(e => ({ p: e.p, r: e.r || undefined, m: e.m, c: hx(e.c), t: e.t ? 1 : undefined })), c: (s && Array.isArray(s.c) ? s.c : []).filter(e => e && nums(e.p, 2) && CUR[e.t]).map(e => ({ p: e.p, t: e.t, c: hx(e.c), d: PAT[e.d] ? e.d || undefined : undefined, o: OPEN[e.o] ? e.o : undefined })) });

  // ---------- 고르는 화면 ----------
  // C: { view, scene, Z, windows, rooms, wx, wz, cx, cy, get, set(sty, done), quiet, cover, focus, toast, floorPoint(e), mode, near(x,y) }
  function start(C) {
    const $ = id => document.getElementById(id), card = $('decorCard'), pop = $('decorTap'), G = new THREE.Group(); C.scene.add(G);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }, button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', on); return b; };
    const copy = () => JSON.parse(JSON.stringify(C.get())), log = (n, p) => { if (typeof mjT === 'function') mjT(n, p); };
    let now = null, picking = false, redo = null, drag = null, fade = 0;
    const roomName = p => { const z = C.Z.list[C.Z.at(...p)]; return z && z.name || ''; }, winName = w => { const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1], m = mid(r), t = (hz ? r[3] - r[1] : r[2] - r[0]) / 2 + 200, s = C.inSign(w), a = C.near(...(hz ? [m[0], m[1] + s * t] : [m[0] + s * t, m[1]])) || C.near(...(hz ? [m[0], m[1] - s * t] : [m[0] - s * t, m[1]])); return a ? a.name : '창'; };
    const size = w => (Math.max(w.rectMm[2] - w.rectMm[0], w.rectMm[3] - w.rectMm[1]) / 1000).toFixed(1) + 'm';
    // 바뀔 자리를 3D 바닥에 잠깐 색으로 보여줘요
    function clearG() { clearInterval(fade); G.children.forEach(o => { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); }); G.clear(); }
    function plate(r, op, tex) { const m = new THREE.Mesh(new THREE.PlaneGeometry((r[2] - r[0]) / 1000, (r[3] - r[1]) / 1000), new THREE.MeshBasicMaterial({ color: 0x2f6bff, transparent: true, opacity: op, depthWrite: false, map: tex || null })); m.rotation.x = -Math.PI / 2; m.position.set(C.wx((r[0] + r[2]) / 2), .014, C.wz((r[1] + r[3]) / 2)); m.renderOrder = 6; G.add(m); return m; }
    function flash() {
      clearG(); if (!now || now.k !== 'f') return; let m;
      if (now.r) m = plate(now.r, .4); else { const Z = C.Z, c = document.createElement('canvas'); c.width = Z.W; c.height = Z.D; const x = c.getContext('2d'), im = x.createImageData(Z.W, Z.D); for (let i = 0; i < Z.lab.length; i++) if (Z.lab[i] === now.z) im.data.fill(255, i * 4, i * 4 + 4); x.putImageData(im, 0, 0); m = plate([Z.fr[0], Z.fr[1], Z.fr[0] + Z.W * S0, Z.fr[1] + Z.D * S0], .4, new THREE.CanvasTexture(c)); }
      fade = setInterval(() => { m.material.opacity -= .02; if (m.material.opacity <= 0) clearG(); }, 50);
    }
    function close() { hidePop(); picking = false; drag = null; clearG(); C.view.classList.remove('decoron'); if (card.hidden) return; now = null; card.hidden = true; card.textContent = ''; C.cover(0, false); }
    function hidePop() { pop.hidden = true; }
    function showPop(e, name, btns) {
      const r = C.view.getBoundingClientRect(); pop.textContent = ''; const x = button('x', '✕', hidePop); x.setAttribute('aria-label', '닫기'); pop.append(el('span', '', name), ...btns.map(([t, go]) => button('', t, () => { hidePop(); go(); })), x);
      pop.hidden = false; const w = pop.offsetWidth / 2 + 8; pop.style.left = Math.round(Math.min(r.width - w, Math.max(w + (C.view.safeL || 0), e.clientX - r.left))) + 'px'; const y = e.clientY - r.top, low = y < 190; pop.style.top = Math.round(low ? Math.max(66, y + 26) : y) + 'px'; pop.style.transform = low ? 'translate(-50%,0)' : '';
    }
    const topRect = (p, z) => C.get().f.filter(e => e.r && inR(e.r, p, 0) && C.Z.at(...e.p) === z).pop();
    const spot = e => { const p = C.floorPoint(e); if (!p) return null; const z = C.Z.at(...p), q = C.Z.list[z]; return !q || (q.edge && !q.names.length) ? null : { p, z, q }; };
    function tapFloor(e) {   // 바닥을 꾹: 작은 단추 먼저. 창이 떠 있으면 바로 그 자리로 옮겨요
      const s = spot(e); if (!s) return hidePop(); const { p, z, q } = s;
      const o = topRect(p, z), go = () => openFloor(z, p, o && o.r); if (!card.hidden) return go(); showPop(e, (q.name || '이 공간') + ' 바닥', [['바닥재 바꾸기', go], ['벽 세우기', () => C.build(p)], ...(C.gate && C.gate(p) ? [['중문 달기', C.gate(p)]] : [])]);
    }
    function tapCurtain(i, e, behind) {   // behind = 커튼에 가린 창·벽을 고치러 가기
      if (!card.hidden) return openCurtain(i); showPop(e, CUR[style(i).t], [['바꾸기', () => openCurtain(i)], ['없애기', () => { putCur(i, { t: 'none' }); C.toast('커튼을 없앴어요', { label: '되돌리기', go: C.undo }); log('curtain_remove'); }], ...(behind ? [['창·벽', behind]] : [])]);
    }
    const style = i => curOf(C.get(), C.windows[i]) || defCur(C.windows[i]);

    const scrollOf = q => { const o = keepX[q]; return o || 0; }, keepX = {};   // 다시 그려도 옆으로 밀어 둔 자리를 지켜요
    function head(t) { ['.dcgrids', '.dcpick', '.dccolors'].forEach(q => { const o = card.querySelector(q); keepX[q] = o ? o.scrollLeft : 0; }); card.textContent = ''; const h = el('div', 'chkhead'), x = button('chkx', '✕', close); x.setAttribute('aria-label', '닫기'); h.append(el('b', '', t), x); card.append(h); }
    function show() { const first = card.hidden; card.hidden = false; C.view.classList.add('decoron'); C.cover(Math.max(1, card.offsetHeight - 56), false); if (first) card.scrollTop = 0; }
    const pickRow = (cls, items, cur, on) => { const d = el('div', cls); items.forEach(([k, t]) => { const b = button('', t, () => on(k)); b.setAttribute('aria-pressed', k === cur); d.append(b); }); return d; };
    const colorIn = (v, on) => { const l = el('label', 'dccol'), i = el('input'); i.type = 'color'; i.value = v; i.addEventListener('change', () => on(i.value)); l.append(i, el('span', '', '직접 고르기')); return l; };

    // ----- 바닥재 -----
    const key = e => C.Z.at(...e.p), mine = s => now.r ? s.f.find(e => e.r && e.r.join() === now.r.join()) : s.f.filter(e => !e.r && key(e) === now.z).pop();
    function putFloor(ch) {   // ch가 null이면 원래 바닥으로
      const s = copy(), old = mine(s), i = s.f.indexOf(old), keep = s.f.filter(e => now.r ? e !== old : e.r || key(e) !== now.z);
      if (ch) { const e = { p: old ? old.p : now.p.map(Math.round), ...(now.r ? { r: now.r } : {}), ...(old ? { m: old.m, c: old.c, t: old.t } : { m: 'oak' }), ...ch }; now.r && i >= 0 ? keep.splice(i, 0, e) : keep.push(e); }
      s.f = keep; C.set(s); clearG();
    }
    function openFloor(z, p, r) { hidePop(); C.quiet(); now = { k: 'f', z, p: p || C.Z.list[z].p, r: r || null }; flash(); drawFloor(); C.focus(now.r ? mid(now.r) : now.p); log('floor_open'); }
    function drawFloor() {
      const q = C.Z.list[now.z], nm = q.name || '이 공간', e = mine(C.get()); head(now.r ? `${nm} 바닥 일부` : `${nm} 바닥`);
      const both = el('div', 'dcgrids'), grid = (t, ids) => { const g = el('div', 'dcgrid'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', t); ids.forEach(m => { const b = button('', '', () => { putFloor({ m, c: undefined }); drawFloor(); log('floor_pick', { m }); }); b.dataset.m = m; b.setAttribute('aria-pressed', !!e && e.m === m); b.append(sw(m), el('span', '', FLOORS[m].n)); g.append(b); }); const s = el('div'); s.append(el('p', 'dclab', t), g); both.append(s); };
      grid('마루', WOODS); grid('타일·매트', TILES); const sx = scrollOf('.dcgrids'); card.append(both); both.scrollLeft = sx;
      const row = el('div', 'dcrow'); if (e) { row.append(button('dcb', '↻ 방향 돌리기', () => { putFloor({ t: e.t ? undefined : 1 }); drawFloor(); }), colorIn(e.c || hex(FLOORS[e.m].c), c => { putFloor({ c }); drawFloor(); })); }
      { if (now.r && e) row.append(button('dcb', '다시 그리기', () => pickRect(e))); row.append(button('dcb', now.r ? '공간 전체로' : '일부만 깔기', () => { if (now.r) openFloor(now.z, now.p); else pickRect(); })); }
      card.append(row);
      const foot = el('div', 'chkfoot'), back = button('', now.r ? '이 부분 지우기' : '원래 바닥으로', () => { putFloor(null); if (now.r) openFloor(now.z, now.p); else drawFloor(); }); back.disabled = !e; foot.append(back, button('go', '완료', close)); card.append(foot); show();
    }
    const sws = {}, sw = m => { const s = sws[m] || (sws[m] = swatch({ m })), c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); return c; };
    // 네모로 일부만: 3D 바닥 위를 끌면 그 네모에만 깔아요 (두 손가락은 그대로 화면 움직이기)
    function pickRect(old) { picking = true; redo = old || null; clearG(); head('어디에 깔까요?'); card.append(el('p', 'chkwhy', '3D에서 새로 깔 곳을 네모 모양으로 끌어 주세요. 벽을 넘어가도 이 공간 안에만 깔려요.')); const f = el('div', 'chkfoot'); f.className = 'chkfoot one'; f.append(button('', '취소', () => { picking = false; clearG(); drawFloor(); })); card.append(f); show(); }
    const rectOf = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map(v => Math.round(v / 10) * 10);
    function done(r) { picking = false; drag = null; const p = seed(r) || now.p; if (redo) { const s = copy(), e = s.f.find(o => o.r && o.r.join() === redo.r.join()); now.r = r; now.p = p; if (e) { e.r = r; e.p = p; C.set(s); } redo = null; } now.r = r; now.p = p; flash(); drawFloor(); }
    function seed(r) { const Z = C.Z; for (let k = 0; k < 400; k++) { const p = [r[0] + (r[2] - r[0]) * (k ? rnd(k) : .5), r[1] + (r[3] - r[1]) * (k ? rnd(k + 999) : .5)].map(Math.round), i = fl((p[0] - Z.fr[0]) / S0), j = fl((p[1] - Z.fr[1]) / S0); if (i >= 0 && j >= 0 && i < Z.W && j < Z.D && Z.lab[j * Z.W + i] === now.z) return p; } return null; }
    const eat = e => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
    C.view.addEventListener('pointerdown', e => { if (!picking || !e.target.matches('#cv')) return; if (!e.isPrimary) { drag = null; clearG(); return; } if (e.button) return; const p = C.floorPoint(e); eat(e); if (p) { drag = { a: p, b: p, id: e.pointerId }; try { e.target.setPointerCapture(e.pointerId); } catch (x) { } } }, true);
    C.view.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; eat(e); const p = C.floorPoint(e); if (!p) return; drag.b = p; clearG(); const r = rectOf(drag.a, p); if (r[2] - r[0] > 20 && r[3] - r[1] > 20) plate(r, .42); }, true);
    C.view.addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id) return; eat(e); const r = rectOf(drag.a, drag.b), was = now.z; drag = null; if (r[2] - r[0] < 200 || r[3] - r[1] < 200) { clearG(); return C.toast('조금 더 크게 끌어 주세요'); } if (!seed(r)) { now.z = C.Z.at(...mid(r)); if (!seed(r)) { now.z = was; clearG(); return C.toast('집 안쪽 바닥 위에서 끌어 주세요'); } } done(r); }, true);
    C.view.addEventListener('pointercancel', () => { if (drag) { drag = null; clearG(); } }, true);

    // ----- 커튼 -----
    function putCur(i, ch, base) { const s = copy(); setCur(s, i, { ...(base || curOf(s, C.windows[i]) || defCur(C.windows[i])), ...ch }); C.set(s); }
    function setCur(s, i, e) { const w = C.windows[i]; s.c = s.c.filter(o => !inR(w.rectMm, o.p, 40)); s.c.push({ p: mid(w.rectMm), t: e.t, ...(e.t === 'none' ? {} : { c: e.c, d: e.d || undefined, o: e.o || 'o' }) }); }
    function openCurtain(i) { hidePop(); C.quiet(); now = { k: 'c', i }; drawCurtain(); C.focusWin(C.windows[i]); log('curtain_open'); }
    function drawCurtain() {
      const i = now.i, w = C.windows[i], e = style(i); head(`${winName(w)} 창 커튼`);
      const put = ch => { putCur(i, ch); drawCurtain(); }, kx = scrollOf('.dcpick'), cx = scrollOf('.dccolors'); card.append(pickRow('dcpick', Object.entries(CUR), e.t, t => { put({ t, c: undefined, d: undefined, o: t === 'none' ? undefined : e.o || (t === 'roller' || t === 'blind' ? 'h' : 'o') }); log('curtain_pick', { t }); }));
      if (e.t !== 'none') {
        const cur = e.c || BASE[e.t], cs = el('div', 'dccolors'); COLORS.forEach(([n, c]) => { const b = button('', '', () => put({ c })); b.title = n; b.setAttribute('aria-label', '커튼 색 ' + n); b.setAttribute('aria-pressed', cur === c); b.style.setProperty('--c', c); cs.append(b); }); cs.append(colorIn(cur, c => put({ c }))); card.append(el('p', 'dclab', '색'), cs);
        const f = (t, o, v, k) => { const d = el('div', 'dcline'); d.append(el('span', '', t), pickRow('dcseg', Object.entries(o), v, x => put({ [k]: x || undefined }))); card.append(d); };
        f('열기', e.t === 'roller' || e.t === 'blind' ? { o: '올리기', h: '반만', x: '내리기' } : OPEN, e.o || 'o', 'o'); if (e.t !== 'blind') f('무늬', PAT, e.d || '', 'd');
      }
      const foot = el('div', 'chkfoot'); foot.append(button('', e.t === 'none' ? '모든 창 없애기' : '모든 창에 똑같이', () => { all(style(i)); drawCurtain(); C.toast(e.t === 'none' ? '커튼을 모두 없앴어요' : '커튼이 달린 창을 모두 똑같이 바꿨어요', { label: '되돌리기', go: C.undo }); }), button('go', '완료', close)); card.append(foot); show(); const a = card.querySelector('.dcpick'), b = card.querySelector('.dccolors'); a.scrollLeft = kx; if (b) b.scrollLeft = cx;
    }
    function all(e) { const s = copy(); C.windows.forEach((w, i) => { if (style(i).t !== 'none' || (now && now.k === 'c' && now.i === i)) setCur(s, i, e); }); C.set(s); }

    // ----- 아래 시트의 목록 -----
    function lists() {
      const s = C.get(), F = $('dfList'), L = $('dcList'); F.textContent = L.textContent = '';
      const li = (pic, t, sub, go, label) => { const l = el('li'), b = button('go', '바꾸기', go); b.setAttribute('aria-label', label + ' 바꾸기'); if (pic) l.append(pic); l.append(el('span', 'nm', t), el('span', 'sz', sub), b); return l; };
      C.Z.list.forEach((z, i) => { if (!z || !z.names.length) return; const e = s.f.filter(o => !o.r && key(o) === i).pop(), n = s.f.filter(o => o.r && key(o) === i).length, pic = e ? swatch(e, 40, 40, 22) : el('i', 'dcnone'); F.append(li(pic, z.name, (e ? FLOORS[e.m].n : '도면대로') + (n ? ` + 일부 ${n}곳` : ''), () => openFloor(i), z.name + ' 바닥')); });
      C.windows.forEach((w, i) => { const e = style(i), nm = winName(w); L.append(li(null, `${nm} 창`, `${size(w)} · ${CUR[e.t]}`, () => openCurtain(i), nm + ' 커튼')); });
      const on = C.windows.some((w, i) => style(i).t !== 'none'); $('dcNone').hidden = !on; $('dfReset').hidden = !s.f.length; $('dcBox').hidden = !C.windows.length;
    }
    $('dcNone').onclick = () => { all({ t: 'none' }); C.toast('커튼을 모두 없앴어요', { label: '되돌리기', go: C.undo }); };
    $('dfReset').onclick = () => { const s = copy(); s.f = []; C.set(s); C.toast('바닥을 모두 도면대로 되돌렸어요', { label: '되돌리기', go: C.undo }); };
    // 되돌리기로 값이 바뀌면 떠 있는 창도 맞춰요
    function sync() { lists(); if (card.hidden || !now || picking) return; if (now.k === 'c') drawCurtain(); else { if (now.r && !mine(C.get()) && now.had) now.r = null; drawFloor(); } if (now && now.k === 'f') now.had = !!mine(C.get()); }
    lists();
    return { tapFloor, floorAt: e => !!spot(e), tapCurtain, openCurtain, openFloor, hidePop, close, sync, style, busy: () => !card.hidden, picking: () => picking };
  }
  const api = { FLOORS, tiled, CUR, zones, floorCanvas, painter, curtain, defCur, curOf, move, clean, start };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MirissokDecor = api;
})(typeof self !== 'undefined' ? self : this);
