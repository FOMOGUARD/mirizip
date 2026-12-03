// 미리집 평면도 편집기: 올리기 → 부분 고르기 → 축척 → 벽 → 창문·방 → 저장
(() => {
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const PLAN_MAX = 1400;   // 편집용 평면도의 긴 변(px)
const S = {
  step: 1, src: null, crop: null, plan: null, W: 0, H: 0,
  cal: [], mmPerPx: 0, gray: null, mask: null, undo: [],
  windows: [], rooms: [], tool4: 'add', tool5: 'window', pendingRoom: null
};

// ---------- 화면 전환 ----------
function show(n) {
  if (n >= 2 && !S.src) return;
  if (n >= 3 && !S.plan) makePlan();
  if (n >= 4 && !S.mmPerPx) return;
  if (n === 4 && !S.mask) detect();
  S.step = n;
  for (let i = 1; i <= 6; i++) $('s' + i).hidden = i !== n;
  document.querySelectorAll('#steps li').forEach(li => {
    const k = +li.dataset.s; li.classList.toggle('on', k === n); li.classList.toggle('done', k < n);
  });
  draw();
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(+b.dataset.go)));

// ---------- 1. 파일 올리기 ----------
const drop = $('drop'), msg1 = $('s1msg');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
$('file').addEventListener('change', e => { if (e.target.files[0]) load(e.target.files[0]); });

async function load(file) {
  $('thumbs').innerHTML = ''; msg1.className = 'msg';
  resetAfter(1);
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (!window.pdfjsLib) throw new Error('PDF 도구를 불러오지 못했어요. 새로고침해 주세요.');
      msg1.textContent = 'PDF를 읽는 중이에요…';
      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      msg1.textContent = `${pdf.numPages}쪽짜리 PDF예요. 평면도가 있는 쪽을 골라주세요.`;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 });
        const c = document.createElement('canvas'), sc = 200 / vp.width;
        c.width = 200; c.height = Math.round(vp.height * sc);
        await page.render({ canvasContext: c.getContext('2d'), viewport: page.getViewport({ scale: sc }) }).promise;
        const b = document.createElement('button'); b.type = 'button'; b.append(c, document.createTextNode(i + '쪽'));
        b.onclick = async () => {
          msg1.textContent = i + '쪽을 크게 불러오는 중이에요…';
          const big = document.createElement('canvas'), s2 = Math.min(3200 / Math.max(vp.width, vp.height), 4);
          big.width = Math.round(vp.width * s2); big.height = Math.round(vp.height * s2);
          const bctx = big.getContext('2d'); bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, big.width, big.height);
          await page.render({ canvasContext: bctx, viewport: page.getViewport({ scale: s2 }) }).promise;
          setSource(big);
        };
        $('thumbs').appendChild(b);
      }
    } else if (file.type.startsWith('image/')) {
      const img = await createImageBitmap(file);
      const c = document.createElement('canvas'), s = Math.min(1, 3200 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      setSource(c);
    } else throw new Error('PDF나 이미지 파일만 올릴 수 있어요.');
  } catch (e) { msg1.className = 'msg bad'; msg1.textContent = e.message || '파일을 읽지 못했어요.'; }
}
function setSource(c) { S.src = c; S.crop = null; resetAfter(2); $('empty').hidden = true; show(2); }
function resetAfter(n) {
  if (n <= 2) { S.plan = null; S.crop = n < 2 ? null : S.crop; }
  if (n <= 3) { S.cal = []; S.mmPerPx = 0; }
  S.mask = null; S.gray = null; S.undo = []; S.windows = []; S.rooms = [];
  renderMarks();
}

// ---------- 2. 부분 고르기 ----------
$('cropAll').onclick = () => { S.crop = { x: 0, y: 0, w: S.src.width, h: S.src.height }; cropChanged(); };
function cropChanged() {
  S.plan = null; resetAfter(3);
  const ok = S.crop && S.crop.w > 40 && S.crop.h > 40;
  $('s2next').disabled = !ok;
  $('s2msg').textContent = ok ? '좋아요. 다음으로 넘어가세요.' : '조금 더 크게 감싸주세요.';
  $('s2msg').className = ok ? 'msg ok' : 'msg';
  draw();
}
$('s2next').onclick = () => show(3);
function makePlan() {
  const c = S.crop || { x: 0, y: 0, w: S.src.width, h: S.src.height };
  const s = Math.min(1, PLAN_MAX / Math.max(c.w, c.h));
  const p = document.createElement('canvas'); p.width = Math.round(c.w * s); p.height = Math.round(c.h * s);
  const x = p.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(S.src, c.x, c.y, c.w, c.h, 0, 0, p.width, p.height);
  S.plan = p; S.W = p.width; S.H = p.height;
  const d = x.getImageData(0, 0, S.W, S.H).data, g = new Uint8Array(S.W * S.H);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
  S.gray = g;
}

// ---------- 3. 축척 ----------
const calMm = $('calMm');
calMm.addEventListener('input', calUpdate);
function calUpdate() {
  const mm = +calMm.value, m = $('s3msg');
  if (S.cal.length < 2) { m.className = 'msg'; m.textContent = S.cal.length ? '두 번째 점을 눌러주세요.' : '두 점을 눌러주세요.'; S.mmPerPx = 0; }
  else {
    const px = Math.hypot(S.cal[1][0] - S.cal[0][0], S.cal[1][1] - S.cal[0][1]);
    if (mm >= 100 && px > 5) {
      S.mmPerPx = mm / px;
      m.className = 'msg ok';
      m.textContent = `평면도 전체 크기는 약 ${fmt(S.W * S.mmPerPx)} × ${fmt(S.H * S.mmPerPx)} mm예요.`;
    } else { S.mmPerPx = 0; m.className = 'msg'; m.textContent = '길이(mm)를 입력해주세요.'; }
  }
  $('s3next').disabled = !S.mmPerPx; S.mask = null;
  draw();
}
$('s3next').onclick = () => show(4);
const fmt = v => Math.round(v).toLocaleString('ko-KR');

// ---------- 4. 벽 찾기와 고치기 ----------
const thr = $('thr'), kern = $('kern');
thr.oninput = () => { $('thrOut').textContent = thr.value; detect(); draw(); };
kern.oninput = () => { $('kOut').textContent = kern.value; detect(); draw(); };
function runs(src, W, H, r, horiz, all) {
  // 한 방향으로 길이 2r+1 창을 훑어 모두(all) 또는 하나라도 1이면 1
  const out = new Uint8Array(W * H), n = 2 * r + 1;
  const L = horiz ? H : W, M = horiz ? W : H;
  for (let a = 0; a < L; a++) {
    let cnt = 0;
    const at = b => horiz ? a * W + b : b * W + a;
    for (let b = -r; b < M + r; b++) {
      const inn = b + r, outb = b - r - 1;
      if (inn >= 0 && inn < M) cnt += src[at(inn)];
      if (outb >= 0 && outb < M) cnt -= src[at(outb)];
      if (b >= 0 && b < M) out[at(b)] = all ? (cnt === n ? 1 : 0) : (cnt > 0 ? 1 : 0);
    }
  }
  return out;
}
function detect() {
  const { W, H, gray } = S, t = +thr.value, r = (+kern.value - 1) / 2;
  let m = new Uint8Array(W * H);
  for (let i = 0; i < m.length; i++) m[i] = gray[i] < t ? 1 : 0;
  if (r > 0) {
    m = runs(m, W, H, r, true, true); m = runs(m, W, H, r, false, true);
    m = runs(m, W, H, r, true, false); m = runs(m, W, H, r, false, false);
  }
  S.mask = m; S.undo = []; overlayDirty = true;
}
function paintRect(r, v) {
  S.undo.push(S.mask.slice()); if (S.undo.length > 30) S.undo.shift();
  const x0 = Math.max(0, Math.round(r.x)), y0 = Math.max(0, Math.round(r.y));
  const x1 = Math.min(S.W, Math.round(r.x + r.w)), y1 = Math.min(S.H, Math.round(r.y + r.h));
  for (let y = y0; y < y1; y++) S.mask.fill(v, y * S.W + x0, y * S.W + x1);
  overlayDirty = true;
}
$('undo').onclick = () => { if (S.undo.length) { S.mask = S.undo.pop(); overlayDirty = true; draw(); } };
document.querySelectorAll('#s4 .tool').forEach(b => b.onclick = () => { S.tool4 = b.dataset.tool; document.querySelectorAll('#s4 .tool').forEach(x => x.setAttribute('aria-pressed', x === b)); });

// ---------- 5. 창문과 방 ----------
document.querySelectorAll('#s5 .tool').forEach(b => b.onclick = () => {
  S.tool5 = b.dataset.tool; document.querySelectorAll('#s5 .tool').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('s5tip').textContent = S.tool5 === 'window' ? '창문 자리(벽이 끊긴 곳)를 드래그로 감싸면 유리창이 생겨요.' : '방 한가운데를 누르고 이름을 적어주세요.';
});
$('roomForm').onsubmit = e => {
  e.preventDefault(); if (!S.pendingRoom) return;
  const a = parseFloat($('roomArea').value);
  S.rooms.push({ name: $('roomName').value.trim(), area: a > 0 ? a : null, x: S.pendingRoom[0], y: S.pendingRoom[1] });
  S.pendingRoom = null; $('roomForm').hidden = true; renderMarks(); draw();
};
$('roomCancel').onclick = () => { S.pendingRoom = null; $('roomForm').hidden = true; draw(); };
function renderMarks() {
  const ul = $('marks'); ul.innerHTML = '';
  S.rooms.forEach((r, i) => addLi(`${r.name}${r.area ? ' · ' + r.area + '㎡' : ''}`, () => S.rooms.splice(i, 1)));
  S.windows.forEach((w, i) => addLi(`창문 ${i + 1} (폭 약 ${fmt(Math.max(w.w, w.h) * S.mmPerPx)}mm)`, () => S.windows.splice(i, 1)));
  function addLi(text, del) {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button');
    s.textContent = text; b.type = 'button'; b.textContent = '삭제'; b.onclick = () => { del(); renderMarks(); draw(); };
    li.append(s, b); ul.appendChild(li);
  }
}

// ---------- 6. 저장 ----------
function rectsFromMask() {
  const { W, H, mask } = S, used = new Uint8Array(W * H), out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
    const i = y * W + x;
    if (mask[i] && !used[i]) {
      let x2 = x; while (x2 < W && mask[y * W + x2] && !used[y * W + x2]) x2++;
      let y2 = y + 1;
      grow: for (; y2 < H; y2++) for (let k = x; k < x2; k++) if (!mask[y2 * W + k] || used[y2 * W + k]) break grow;
      for (let yy = y; yy < y2; yy++) used.fill(1, yy * W + x, yy * W + x2);
      if ((x2 - x) * (y2 - y) >= 6) out.push([x, y, x2, y2]);
      x = x2;
    } else x++;
  }
  return out;
}
$('saveForm').onsubmit = async e => {
  e.preventDefault();
  const m = $('s6msg'), k = S.mmPerPx, R = v => Math.round(v * k);
  const rr = r => [R(r.x), R(r.y), R(r.x + r.w), R(r.y + r.h)];
  const rooms = S.rooms.map(r => ({ name: r.name, areaM2: r.area, widthMm: null, posMm: [R(r.x), R(r.y)] }));
  const live = rooms.find(r => r.name === '거실') || rooms[0];
  const house = {
    name: $('hName').value.trim(), complex: $('hComplex').value.trim(), source: '직접 올린 평면도',
    note: '올린 평면도와 입력한 치수로 만든 근사 모델이에요.',
    ceilingM: +$('hCeil').value || 2.3, doorHeadM: 2.1,
    exclusiveAreaM2: parseFloat($('hArea').value) || null, areas: [],
    floor: { image: 'floor.jpg', rectMm: [0, 0, R(S.W), R(S.H)] },
    walls: rectsFromMask().map(r => [R(r[0]), R(r[1]), R(r[2]), R(r[3])]),
    windows: S.windows.map(w => ({ rectMm: rr(w), sillM: Math.max(w.w, w.h) * k > 1500 ? .3 : .9 })),
    doors: [], entryDoors: [], fixtures: [], rooms,
    start: { posMm: live ? live.posMm : [R(S.W / 2), R(S.H / 2)], lookAtMm: [R(S.W / 2), R(S.H * .3)] }
  };
  try {
    m.className = 'msg'; m.textContent = '저장하는 중이에요…';
    const blob = await new Promise(res => S.plan.toBlob(res, 'image/jpeg', .85));
    const id = MirijipStore.newId();
    await MirijipStore.save({ id, created: Date.now(), house, image: blob });
    location.href = 'viewer.html?local=' + id;
  } catch (err) { m.className = 'msg bad'; m.textContent = '이 브라우저에 저장하지 못했어요. 사생활 보호 모드라면 일반 창에서 다시 해보세요.'; }
};

// ---------- 그림판 ----------
let overlay = document.createElement('canvas'), overlayDirty = true;
function buildOverlay() {
  overlay.width = S.W; overlay.height = S.H;
  const o = overlay.getContext('2d'), img = o.createImageData(S.W, S.H), d = img.data;
  for (let i = 0; i < S.mask.length; i++) if (S.mask[i]) { d[i * 4] = 230; d[i * 4 + 1] = 40; d[i * 4 + 2] = 40; d[i * 4 + 3] = 150; }
  o.putImageData(img, 0, 0); overlayDirty = false;
}
let drag = null;
function fit() {
  const img = S.step === 2 ? S.src : S.plan; if (!img) return;
  const bw = stage.clientWidth - 32, bh = stage.clientHeight - 32, s = Math.min(bw / img.width, bh / img.height);
  cv.style.width = Math.floor(img.width * s) + 'px'; cv.style.height = Math.floor(img.height * s) + 'px';
}
new ResizeObserver(fit).observe(stage);
function draw() {
  const img = S.step === 2 ? S.src : S.plan;
  if (!img) { cv.width = 0; return; }
  if (cv.width !== img.width || cv.height !== img.height) { cv.width = img.width; cv.height = img.height; }
  fit();
  ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0);
  const lw = Math.max(2, img.width / 500);
  ctx.lineWidth = lw;
  if (S.step === 2) {
    const c = drag && drag.rect || S.crop;
    if (c) {
      ctx.fillStyle = 'rgba(20,30,60,.45)';
      ctx.beginPath(); ctx.rect(0, 0, img.width, img.height); ctx.rect(c.x, c.y + c.h, c.w, -c.h); ctx.fill('evenodd');
      ctx.strokeStyle = '#2346c8'; ctx.strokeRect(c.x, c.y, c.w, c.h);
    }
  }
  if (S.step === 3) {
    ctx.strokeStyle = '#2346c8'; ctx.fillStyle = '#2346c8';
    S.cal.forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], lw * 2.5, 0, 7); ctx.fill(); });
    if (S.cal.length === 2) { ctx.beginPath(); ctx.moveTo(...S.cal[0]); ctx.lineTo(...S.cal[1]); ctx.stroke(); }
  }
  if (S.step >= 4 && S.mask) { if (overlayDirty) buildOverlay(); ctx.drawImage(overlay, 0, 0); }
  if (S.step === 4 && drag && drag.rect) {
    const r = drag.rect; ctx.fillStyle = S.tool4 === 'add' ? 'rgba(230,40,40,.5)' : 'rgba(255,255,255,.7)'; ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  if (S.step === 5) {
    ctx.fillStyle = 'rgba(80,160,230,.55)'; ctx.strokeStyle = '#1565c0';
    S.windows.forEach(w => { ctx.fillRect(w.x, w.y, w.w, w.h); ctx.strokeRect(w.x, w.y, w.w, w.h); });
    if (drag && drag.rect) { const r = drag.rect; ctx.fillRect(r.x, r.y, r.w, r.h); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fs = Math.max(14, img.width / 60);
    S.rooms.forEach(r => {
      ctx.font = `800 ${fs}px "Noto Sans KR",sans-serif`; ctx.lineWidth = fs / 4; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#2346c8';
      ctx.strokeText(r.name, r.x, r.y); ctx.fillText(r.name, r.x, r.y);
    });
    if (S.pendingRoom) { ctx.fillStyle = '#2346c8'; ctx.beginPath(); ctx.arc(S.pendingRoom[0], S.pendingRoom[1], lw * 3, 0, 7); ctx.fill(); }
  }
}
function pt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
const norm = (a, b) => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) });
cv.addEventListener('pointerdown', e => { if (!cv.width) return; cv.setPointerCapture(e.pointerId); drag = { a: pt(e), rect: null }; });
cv.addEventListener('pointermove', e => {
  if (!drag) return; const b = pt(e);
  if ([2, 4, 5].includes(S.step) && Math.hypot(b[0] - drag.a[0], b[1] - drag.a[1]) > 4) { drag.rect = norm(drag.a, b); draw(); }
});
cv.addEventListener('pointerup', e => {
  if (!drag) return; const d = drag; drag = null; const b = pt(e);
  if (S.step === 2 && d.rect) { S.crop = d.rect; cropChanged(); }
  else if (S.step === 3) { if (S.cal.length >= 2) S.cal = []; S.cal.push(b); calUpdate(); }
  else if (S.step === 4 && d.rect) { paintRect(d.rect, S.tool4 === 'add' ? 1 : 0); draw(); }
  else if (S.step === 5) {
    if (S.tool5 === 'window' && d.rect) { S.windows.push(d.rect); paintRect(d.rect, 0); renderMarks(); draw(); }
    else if (S.tool5 === 'room' && !d.rect) { S.pendingRoom = b; $('roomForm').hidden = false; $('roomName').value = ''; $('roomArea').value = ''; $('roomName').focus(); draw(); }
  }
  else draw();
});
cv.addEventListener('pointercancel', () => { drag = null; draw(); });
show(1);
})();
