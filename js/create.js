// 미리쏙 만들기: 평면도 올리기 → 집 부분 고르기 → 자동으로 3D 만들기
// (자동 결과가 틀렸을 때만 '직접 고치기'로 벽·창문·방 이름을 손볼 수 있어요)
(() => {
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
// 한글 글꼴에 글자표(ToUnicode)가 없는 PDF도 면적 표를 읽고 그릴 수 있게 Adobe 글자 지도(cmaps)를 함께 써요
const PDF_CMAPS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/';
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const PLAN_MAX = 1400;   // 분석용 평면도의 긴 변(px)
const HI_MAX = 3000;     // 숫자 읽기용 고해상도 그림의 긴 변(px)
const WIDE_MAX = 6500;   // 넓게 골랐을 때 숫자를 찾기 위한 크기
const S = {
  view: '1', scanId: 0, src: null, page: null, srcScale: 1, fileName: '', crop: null,
  plan: null, hi: null, W: 0, H: 0, mmPerPx: 0, cal: [],
  A: null, wall: null, opens: [], rooms: [], undo: [],
  tool4: 'add', tool5: 'window', pendingRoom: null, busy: false
};
const SECTIONS = ['1', '2', 'A', '3', '4', '5'];
S.cmp = 'mix'; S.cmpA = .8; S.problems=[]; S.confirmed=new Set(); S.editI=null; S.facts=null;
const Q = new URLSearchParams(location.search), REVIEW = Q.get('review') === '1', PICK = Q.get('pick') === '1';   // review: 예전 확인 화면(시험용), pick: 집 부분부터 고르기
const STEP_OF = { 1: 1, 2: 2, A: 3, 3: 3, 4: 3, 5: 3 };
const fmt = v => Math.round(v).toLocaleString('ko-KR');
const m1 = v => (v / 1000).toFixed(1);
const Wait = window.MirissokWait;   // 기다리는 화면 (js/wait.js)

// ---------- 화면 전환 ----------
function show(v) {
  v = String(v);
  if (v !== '1' && !S.src) return;
  if (['4', '5'].includes(v) && !S.A) return;
  S.view = v; if (v !== 'A') Wait.stop();
  SECTIONS.forEach(k => { $('s' + k).hidden = k !== v; });
  const n = STEP_OF[v];
  document.querySelectorAll('#steps li').forEach(li => {
    const k = +li.dataset.s; li.classList.toggle('on', k === n); li.classList.toggle('done', k < n);
  });
  if (v === 'A' && S.A) summarize();
  if (v === '5') renderMarks();
  overlayDirty = true; draw();
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { if (!S.busy) show(b.dataset.go); }));

// ---------- 1. 파일 올리기 ----------
const drop = $('drop'), msg1 = $('s1msg');
// PC: 점선 칸을 빗나가도 되게 화면 어디에 놓아도 받아요 (예전에는 빈 곳에 놓으면 브라우저가 파일을 열며 화면을 떠났어요)
const picking1 = () => !$('s1').hidden && !S.busy;
['dragenter', 'dragover'].forEach(t => addEventListener(t, e => { e.preventDefault(); if (picking1()) drop.classList.add('over'); }));
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && picking1()) load(f); });
for (const id of ['file', 'file2']) $(id).addEventListener('change', e => { const f = e.target.files[0]; if (f) load(f); e.target.value = ''; });   // 비워 둬야 같은 파일을 다시 골라도 읽어요
// 읽기 도구가 내는 영어 오류를 이용자가 할 일로 바꿔요
function fileError(e, isPdf, size) {
  const t = (e && e.message) || '';
  if (/[가-힣]/.test(t)) return t;
  if (!size) return '빈 파일이에요. 파일을 다시 받아서 올려 주세요.';
  if (e && e.name === 'PasswordException') return '비밀번호가 걸린 PDF예요. 비밀번호를 풀어서 다시 저장하거나, 평면도 화면을 캡처해서 올려 주세요.';
  if (isPdf) return 'PDF를 열지 못했어요. 파일이 망가졌을 수 있으니 다시 받거나, 평면도 화면을 캡처해서 올려 주세요.';
  return '이 이미지를 열지 못했어요. JPG나 PNG로 저장하거나, 평면도 화면을 캡처해서 올려 주세요.';
}

async function load(file) {
  if (typeof mjT === 'function') mjT('upload_plan', { kind: /pdf/i.test(file.type) ? 'pdf' : 'image' });
  $('thumbs').innerHTML = ''; msg1.className = 'msg'; S.scanId++; document.querySelectorAll('.tnote').forEach(n => n.remove());
  // 파일 종류에 따라 안내만 다르게 보여요 (읽는 방식은 그대로)
  const kind = $('s1kind'), isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  kind.hidden = false;
  kind.className = 'kind' + (isPdf ? '' : ' img');
  kind.textContent = isPdf ? '📄 PDF 파일이에요. 도면의 치수까지 자동으로 읽어서 가장 정확해요.'
    : file.type.startsWith('image/') ? '🖼 이미지 파일이에요(시험 중). 도면 숫자를 못 읽으면 크기를 짐작해서 만들고, 3D에서 바로 고칠 수 있어요.' : '';
  if (!kind.textContent) kind.hidden = true;
  S.fileName = file.name.replace(/\.[^.]+$/, '');
  $('s1').classList.add('picked');   // 고른 뒤에는 진행 글과 쪽 그림이 맨 위에 오고, 파일 단추는 그 아래로 가요
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (!window.pdfjsLib) throw new Error('PDF를 읽는 데 필요한 파일을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
      msg1.className = 'msg busy'; msg1.textContent = 'PDF를 읽는 중이에요…';
      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), cMapUrl: PDF_CMAPS, cMapPacked: true }).promise;
      const N = pdf.numPages, scan = ++S.scanId;
      // 쪽마다 주택형(44A 등)·평면도 여부를 글자층에서 먼저 읽어요(빠름). 평면도로 보이는 쪽은 앞에 모아 보여줘요.
      const info = [];
      // 쪽마다 글자층 읽기는 서로 기다릴 필요가 없어 한꺼번에 해요(쪽이 많을수록 썸네일이 빨리 떠요)
      if (N === 1) { try { info[1] = await MirijipPages.textInfo(await pdf.getPage(1)); } catch (e) { } }
      if (N > 1) { msg1.textContent = 'PDF 쪽을 살펴보는 중이에요…'; await Promise.all(Array.from({ length: N }, (_, k) => k + 1).map(async i => { try { info[i] = await MirijipPages.textInfo(await pdf.getPage(i)); } catch (e) { info[i] = null; } })); }
      const all = Array.from({ length: N }, (_, k) => k + 1), plans = all.filter(i => info[i] && info[i].plan);
      const front = plans.length && plans.length < N;
      const order = front ? [...plans, ...all.filter(i => !plans.includes(i))] : all;
      msg1.className = 'msg'; msg1.textContent = N === 1 ? '아래 쪽을 눌러주세요.' : front ? `${N}쪽짜리 PDF예요. 평면도로 보이는 쪽을 앞에 모았어요. 원하는 주택형을 눌러주세요.` : `${N}쪽짜리 PDF예요. 평면도가 있는 쪽을 골라주세요.`;
      const head = t => { const h = document.createElement('p'); h.className = 'thead'; h.textContent = t; $('thumbs').appendChild(h); };
      const btns = [];
      if (front) head('평면도로 보이는 쪽');
      for (const i of order) {
        if (front && i === order[plans.length]) head('다른 쪽');
        const page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 });
        const c = document.createElement('canvas'), sc = 200 / vp.width;
        c.width = 200; c.height = Math.round(vp.height * sc);
        await page.render({ canvasContext: c.getContext('2d'), viewport: page.getViewport({ scale: sc }) }).promise;
        const b = document.createElement('button'); b.type = 'button';
        const cap = document.createElement('span'); cap.className = 'cap'; cap.append(i + '쪽');
        // 주택형은 평면도 쪽이 있으면 그 쪽에만 붙여요(마감재 표 등 다른 쪽엔 안 붙여요)
        b.append(c, cap); thumbTag(b, info[i] && (!plans.length || info[i].plan) ? info[i].label : ''); btns[i] = b;
        b.onclick = async () => {
          S.scanId++;   // 쪽을 골랐으면 주택형 찾기는 멈춰요
          if (S.opening || S.busy) return; S.opening = true;
          msg1.textContent = ''; if (!PICK) Wait.start();
          try {
          const s2 = Math.min(2400 / Math.max(vp.width, vp.height), 4);
          const big = await renderPage(page, s2, 0, 0, Math.round(vp.width * s2), Math.round(vp.height * s2));
          S.typeHint = /^\d{2,3}[A-F]$/.test(b.dataset.ty || '') ? b.dataset.ty : '';
          setSource(big, page, s2);
          } catch (e) { console.warn(e); Wait.stop(); msg1.className = 'msg bad'; msg1.textContent = '이 쪽을 불러오지 못했어요. 다시 눌러 주세요.'; }
          finally { S.opening = false; }
        };
        $('thumbs').appendChild(b);
      }
      // 글자층으로 평면도 쪽·주택형을 못 찾은 PDF(그림 팸플릿 등): 썸네일을 다 보여준 뒤,
      // 뒤에서 쪽마다 색 배지의 주택형 글자를 읽어 표시하고, 찾은 쪽을 앞에 모아요.
      // (글자층이 조금 있어도 주택형이 없으면 배지를 봐야 해요. 예전엔 글자층이 있으면 건너뛰어 표시가 안 됐어요)
      if (N > 1 && !plans.length) scanBadges(pdf, btns, scan);
      if (pdf.numPages === 1) $('thumbs').querySelector('button').click();
    } else if (file.type.startsWith('image/')) {
      const img = await createImageBitmap(file);
      const c = document.createElement('canvas'), s = Math.min(1, 4000 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      levels(c);
      msg1.className = 'msg';
      msg1.textContent = Math.max(img.width, img.height) < 1800
        ? `그림이 작아요(${img.width}×${img.height}). 치수 숫자를 못 읽으면 크기를 짐작해서 만들고, 3D에서 고칠 수 있어요. 가장 정확한 건 PDF예요.`
        : '';
      S.typeHint = '';
      setSource(c, null, 1);
    } else throw new Error('PDF나 이미지 파일만 올릴 수 있어요.');
  } catch (e) { console.warn(e); msg1.className = 'msg bad'; msg1.textContent = fileError(e, isPdf, file.size); $('s1').classList.remove('picked');
    if (/불러오지 못했어요/.test(msg1.textContent)) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '다시 시도하기'; b.style.cssText = 'display:block;margin-top:10px;min-height:44px;padding:0 20px;border-radius:10px;border:1px solid currentColor;background:none;color:inherit;font:inherit;cursor:pointer'; b.onclick = () => location.reload(); msg1.appendChild(b); } }
}
// 썸네일 아래 쪽 번호 옆에 주택형 표시(읽은 게 확실할 때만)
function thumbTag(b, label) {
  if (!label) return;
  b.dataset.ty = label;
  const t = document.createElement('b'); t.className = 'ty'; t.textContent = label;
  b.querySelector('.cap').appendChild(t); b.classList.add('typed'); b.setAttribute('aria-label', b.querySelector('.cap').textContent.replace(/쪽/, '쪽 ') + ' 주택형');
}
async function scanBadges(pdf, btns, scan) {
  const note = document.createElement('p'); note.className = 'tnote'; note.textContent = '평면도가 있는 쪽을 찾는 중이에요… 그냥 골라도 돼요.';
  $('thumbs').before(note);
  let w = null; const hits = [], shapes = [];
  // 주택형을 읽은 쪽 = 평면도 쪽으로 보고 앞에 모아요(쪽 번호 순서는 그대로). 읽을 때마다 다시 모아요.
  const reorder = () => {
    hits.sort((a, b) => a - b);
    const box = $('thumbs');
    box.querySelectorAll('.thead').forEach(h => h.remove());
    const head = t => { const h = document.createElement('p'); h.className = 'thead'; h.textContent = t; return h; };
    box.prepend(head('평면도로 보이는 쪽'));
    let anchor = box.firstChild;
    for (const i of hits) { anchor.after(btns[i]); anchor = btns[i]; }
    anchor.after(head('다른 쪽'));
    msg1.textContent = `${pdf.numPages}쪽짜리 PDF예요. 평면도로 보이는 쪽을 앞에 모았어요. 원하는 주택형을 눌러주세요.`;
  };
  const add = i => { if (!hits.includes(i) && btns[i]) { hits.push(i); if (hits.length < pdf.numPages) reorder(); } };
  try {
    // 1) 쪽마다 색 배지 후보만 먼저 모아요(그리기만, 빠름). 주택형 배지는 보통 크니 큰 배지가 있는 쪽부터 읽어요.
    //    예전엔 1쪽부터 쪽마다 배지 8개까지 OCR해서 평면도 쪽(뒤쪽) 표시가 한참 늦었어요.
    const jobs = [];
    for (let i = 1; i <= pdf.numPages && S.scanId === scan; i++) {
      const page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 }), sc = 1400 / vp.width;
      const c = await renderPage(page, sc, 0, 0, 1400, Math.round(vp.height * sc));
      // 검은 벽이 네모나게 모인 그림이 있으면 글자를 못 읽어도 평면도 쪽이에요. 옵션 안내에 작게 넣은 그림(폭의 15% 안쪽)은 앞에 모으지 않아요
      const shape = MirijipPages.planShape(c), big = shape >= .155; if (big) { shapes.push(i); add(i); }
      const cans = MirijipPages.badges(c, 4); if (big) cans.push(...MirijipPages.colorTitle(c));
      if (!cans.length || (shape && !big)) continue;
      jobs.push({ i, cans, big, area: Math.max(0, ...cans.map(k => k.box ? k.box.w * k.box.h : 0)), pageArea: 1400 * Math.round(vp.height * sc) });
    }
    // 주택형 배지는 그 쪽에서 보통 가장 큰 색 네모예요(기준 팸플릿 평면도 쪽 배지 면적이 다른 쪽 후보보다 훨씬 커요).
    // 큰 배지가 있는 쪽부터 읽어야 평면도 쪽이 스캔 초반에 앞에 모여요. 쪽 순서대로 읽으면 평면도 쪽이 뒤쪽일 때
    // 한참 뒤에야 모여서 안 된 것처럼 보여요(2026-12-16 라이브 재QA: 11쪽 찾는 중에도 원래 순서).
    // 단, 쪽 넓이의 2%를 넘는 색 덩어리는 배지보다 사진·그림일 때가 많아 순서를 뒤로 미뤄요
    // (기준 팸플릿 11쪽 사진 덩어리가 평면도 배지보다 커서, 그대로면 그 OCR부터 하느라 앞 모음이 늦어져요).
    const score = j => { const cap = j.pageArea * .02; return j.area <= cap ? j.area : cap * cap / j.area; };
    jobs.sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0) || score(b) - score(a));
    // 2) 쪽마다 큰 배지 후보 두 개까지만 먼저 읽어요(주택형 배지는 보통 그 쪽에서 가장 크거나 두 번째로 커요.
    //    휴대폰 브라우저는 그림 색이 조금 달라 후보 순서가 바뀔 수 있어 하나만 보면 평면도 쪽을 놓칠 수 있어요).
    //    후보를 전부 읽으면 평면도 쪽 표시·앞 모음이 수십 초 늦어져 안 된 것처럼 보여요(라이브 QA).
    //    못 읽은 쪽만 나머지 후보를 마저 읽어요. 후보를 읽다가 주택형을 찾으면 그 쪽은 바로 멈춰요:
    //    작은 후보에서 엉뚱한 주택형이 더 쌓이면 3개 이상이 돼 표시 자체를 버리게 돼요(9쪽 44A 누락 의심 경로).
    for (const pass of [0, 1]) {
      for (const job of jobs) {
        // 모양으로 평면도 쪽을 찾았으면 다른 쪽(단지 배치도·옵션표)의 배지는 읽지 않아요: 기다리는 시간이 줄고, 엉뚱한 쪽이 앞에 오지 않아요
        if (shapes.length >= 2 && !job.big) continue;
        if (S.scanId !== scan) break;
        if (btns[job.i] && btns[job.i].classList.contains('typed')) continue;
        const cans = pass ? job.cans.slice(2) : job.cans.slice(0, 2);
        if (!cans.length) continue;
        note.textContent = `주택형 글자를 찾는 중이에요(${job.i}쪽)… 그냥 골라도 돼요.`;
        if (!w) { w = await MirijipAuto.newWorker('eng'); try { await w.setParameters({ tessedit_char_whitelist: '0123456789ABCDEFS' }); } catch (e) { } }
        const types = [];
        for (const k of cans) { if (S.scanId !== scan) break; for (const t of await MirijipPages.readBadges(w, [k], job.big)) if (!types.includes(t)) types.push(t); if (types.length) break; }
        const lb = MirijipPages.label(types);
        if (lb && S.scanId === scan && btns[job.i] && !btns[job.i].classList.contains('typed')) {
          thumbTag(btns[job.i], lb); add(job.i);
        }
      }
    }
    if (S.scanId === scan) {
      if (hits.length && hits.length < pdf.numPages) reorder();
      note.textContent = hits.length ? '' : '그림으로 된 PDF라 주택형 글자를 읽지 못했어요. 그림을 보고 골라주세요.';
    }
  } catch (e) { note.textContent = ''; }
  finally { if (w) w.terminate(); if (S.scanId !== scan) note.remove(); }
}
// 사진·캡처는 종이가 회색이거나 벽이 덜 검을 수 있어요: 가장 밝은 바탕은 흰색, 가장 어두운 선은 검은색이 되게 펴요
function levels(c) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, n = d.length / 4;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0]++;
  const at = q => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= n * q) return v; } return 255; };
  const lo = at(.005), hi = at(.9);   // 어두운 0.5%는 검은색, 밝은 쪽(바탕)은 흰색으로
  if (hi - lo < 40 || (lo <= 60 && hi >= 235)) return;   // 바탕이 이미 하얗고 선이 검은 그림(캡처·PDF 그림)은 그대로 둬요
  const k = 255 / (hi - lo);
  for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = Math.max(0, Math.min(255, (d[i + j] - lo) * k));
  g.putImageData(im, 0, 0);
}
// PDF 한 쪽의 일부분(x,y,w,h: 배율 scale 기준 픽셀)을 그려요
async function renderPage(page, scale, x, y, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  await page.render({ canvasContext: g, viewport: page.getViewport({ scale, offsetX: -x, offsetY: -y }) }).promise;
  return c;
}
function setSource(c, page, scale) {
  // 페이지 전체를 그대로 읽어요: 집 평면도는 자동으로 찾고, 면적 표·주의 문구도 페이지 어디에 있든 읽을 수 있어요.
  // 결과가 이상할 때만 '집 부분 직접 고르기'로 영역을 좁혀요.
  Object.assign(S, { src: c, page, srcScale: scale, crop: { x: 0, y: 0, w: c.width, h: c.height }, plan: null, hi: null, A: null, mmPerPx: 0 });
  $('s2next').disabled = false; $('s2msg').className = 'msg'; $('s2msg').textContent = '지금은 페이지 전체를 쓰고 있어요. 집 부분을 드래그로 감싸면 그 부분만 읽어요.';
  $('empty').hidden = true; S.choices = null; if (PICK) show(2); else runAuto();
}

// ---------- 2. 부분 고르기 ----------
$('cropAll').onclick = () => { S.crop = { x: 0, y: 0, w: S.src.width, h: S.src.height }; cropChanged(); };
function cropChanged() {
  const ok = S.crop && S.crop.w > 40 && S.crop.h > 40;
  $('s2next').disabled = !ok;
  $('s2msg').textContent = ok ? '좋아요. 이제 "자동으로 3D 만들기"를 눌러주세요.' : '조금 더 크게 감싸주세요.';
  $('s2msg').className = ok ? 'msg ok' : 'msg';
  draw();
}
$('s2next').onclick = () => runAuto(true);

// ---------- 3. 자동으로 만들기 ----------
const STEPS = ['평면도를 크게 읽기', '도면 숫자로 실제 크기 맞추기', '벽·창문·문 찾기', '욕조·세면대·주방 같은 설비 찾기', '방 이름 읽기'];
function prog(i, state, note) {
  const ul = $('prog');
  if (!ul.children.length) STEPS.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
  const li = ul.children[i]; li.className = state; if (state === 'run') Wait.step(i);
  li.textContent = STEPS[i] + (note ? ` · ${note}` : '');
}
const tick = () => new Promise(r => setTimeout(r, 30));

async function makeImages(hiMax = HI_MAX) {
  const c = S.crop;
  let hi;
  if (S.page) {
    // PDF는 고른 부분만 다시 선명하게 그려요
    const f = Math.min(hiMax / Math.max(c.w, c.h), 12 / S.srcScale), sc = S.srcScale * f;
    hi = await renderPage(S.page, sc, Math.round(c.x * f), Math.round(c.y * f), Math.round(c.w * f), Math.round(c.h * f));
  } else {
    const f = Math.min(hiMax / Math.max(c.w, c.h), 3);
    hi = document.createElement('canvas'); hi.width = Math.round(c.w * f); hi.height = Math.round(c.h * f);
    const g = hi.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(S.src, c.x, c.y, c.w, c.h, 0, 0, hi.width, hi.height);
  }
  const s = Math.min(1, PLAN_MAX / Math.max(hi.width, hi.height));
  const p = document.createElement('canvas'); p.width = Math.round(hi.width * s); p.height = Math.round(hi.height * s);
  const g = p.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(hi, 0, 0, p.width, p.height);
  Object.assign(S, { hi, plan: p, W: p.width, H: p.height, hiP: null, planP: null, hb: null });
  if (!S.page && S.core) whiten();
  eraseMarks(); cleanAround();
}

let slowTimer = null;
$('slowCrop').onclick = () => { S.runId = (S.runId || 0) + 1; S.busy = false; clearTimeout(slowTimer); $('slowNote').hidden = true; Wait.stop(); askCrop('평면도 부분만 드래그로 감싸 주세요. 도면 숫자(치수)까지 포함하면 자동으로 크기를 맞춰요.'); };
async function runAuto(userCrop) {
  if (S.busy) return; S.busy = true;
  const chosen = userCrop && userCrop.box;   // 여러 평면도 중에 눌러서 고른 것
  if (!chosen) S.choices = null;
  const runId = S.runId = (S.runId || 0) + 1, alive = () => S.runId === runId;
  clearTimeout(slowTimer); $('slowNote').hidden = true;
  slowTimer = setTimeout(() => { if (alive() && S.busy) $('slowNote').hidden = false; }, 45000);
  Object.assign(S, { core: null, A: null, mmPerPx: 0, cal: [], scaleAuto: false, scaleFrom: '', names: null, words: null, sch: null, pick: null, manual: false, hb: null, planP: null, calBad: '', autoMm: 0 });
  $('prog').innerHTML = ''; $('sum').hidden = true; show('A'); Wait.start();
  try {
    prog(0, 'run'); await tick();
    // 넓게 고르면(페이지 전체 등) 숫자가 작아지니 더 크게 그려서 읽어요
    let wide = S.crop.w * S.crop.h > S.src.width * S.src.height * .3;
    const wideCrop = { ...S.crop };
    await makeImages(wide ? WIDE_MAX : HI_MAX);
    if (chosen) { const k = S.W / S.crop.w; if (cropTo(houseCore(chosen.map(v => Math.round(v * k))), S.page ? .2 : .25)) { wide = false; await makeImages(HI_MAX); if (!alive()) return; } }
    else if (!userCrop && wide) {
      // 페이지 전체(펼침면 PDF·캡처 이미지): 평면도(가로·세로 벽)를 먼저 찾아 그 부분만 써요.
      // 펼침면은 조감도·옆 쪽·표까지 한 장이라 전체를 읽으면 과대 결과·시간 초과가 나요(팸플릿 검증 2026-12-16).
      // 평면도가 여러 개거나 확실하지 않으면 이용자에게 영역을 골라 달라고 해요.
      const pk = await pickPlan(); if (!alive()) return;
      if (!pk.box) { prog(0, 'bad', '평면도를 확실히 못 찾았어요'); S.busy = false; clearTimeout(slowTimer); askCrop(pk.why, pk.many); return; }
      if (cropTo(pk.box, S.page ? .2 : .25)) { wide = false; await makeImages(HI_MAX); if (!alive()) return; }
    }
    const planCropped = !!S.page && (!userCrop || !!chosen) && !wide;
    prog(0, 'ok'); draw();
    prog(1, 'run'); await tick();
    let sc = { ok: false };
    // 네이버부동산식 도면(가는 벽 줄, 색칠한 바닥)은 그리는 규칙이 달라서 따로 읽어요
    try { S.sch = MirijipSchematic.detect(S.plan); } catch (e) { console.warn(e); }
    try { sc = S.sch ? await scaleSch() : sc; if (!sc.ok) sc = await scaleRead(); } catch (e) { console.warn(e); }
    if (!alive()) return;
    if (!sc.ok && !S.page && !userCrop && !wide && wideCrop.w * wideCrop.h > S.src.width * S.src.height * .3) {
      // 이미지 여백 25%는 치수 숫자를 넣기 위한 것이지만, 옆 표·큰 제목까지 들어오면 숫자 읽기가 통째로 실패해요
      // (의정부고산 전체 페이지 이미지 실측: 숫자 0개). 여백을 4%로 좁혀 한 번 더 읽고, 그래도 안 되면 원래 여백으로 돌아가요.
      const keepCrop = { ...S.crop }, keepCore = S.core;
      S.core = null; S.crop = { ...wideCrop }; await makeImages(WIDE_MAX);
      const pk2 = await pickPlan(); if (!alive()) return;
      if (pk2.box && cropTo(pk2.box, .04)) {
        await makeImages(HI_MAX); if (!alive()) return;
        let sc2 = { ok: false };
        try { sc2 = await scaleRead(); } catch (e) { console.warn(e); }
        if (!alive()) return;
        if (sc2.ok) { sc = sc2; draw(); }
        else { S.crop = keepCrop; S.core = keepCore; await makeImages(HI_MAX); if (!alive()) return; draw(); }
      } else { S.crop = keepCrop; S.core = keepCore; await makeImages(HI_MAX); if (!alive()) return; draw(); }
    }
    if (sc.ok && sc.region && !planCropped) {
      // 치수선이 있는 곳만 평면도로 다시 잘라요 (페이지의 다른 그림은 빼요)
      // 숫자를 일부만 읽어도 집이 잘리지 않게, 집 벽 덩어리가 있는 곳까지 꼭 포함해요
      let [x0, y0, x1, y1] = sc.region; const hw = S.hi.width, hh = S.hi.height;
      try {
        const hb = S.page ? houseBox() : planPick().box, f = hw / S.W;
        if (hb && hb[0] * f < x1 && hb[2] * f > x0 && hb[1] * f < y1 + hh * .2 && hb[3] * f > y0 - hh * .2) {
          // 숫자 영역은 집 둘레(집 크기의 25%) 안쪽만 믿고, 집 전체는 꼭 넣어요 (휴대폰 화면 캡처의 다른 글자·막대 때문에 넓어지지 않게)
          const H0 = hb.map(v => v * f), e = .25 * Math.max(H0[2] - H0[0], H0[3] - H0[1]);
          x0 = Math.min(H0[0], Math.max(x0, H0[0] - e)); y0 = Math.min(H0[1], Math.max(y0, H0[1] - e)); x1 = Math.max(H0[2], Math.min(x1, H0[2] + e)); y1 = Math.max(H0[3], Math.min(y1, H0[3] + e));
        }
      } catch (e) { console.warn(e); }
      const rw = x1 - x0, rh = y1 - y0;
      if (rw > hw * .15 && rh > hh * .15 && rw * rh < hw * hh * .6) {
        const k = S.crop.w / hw, m = .08;
        const nx0 = Math.max(0, S.crop.x + (x0 - rw * m) * k), ny0 = Math.max(0, S.crop.y + (y0 - rh * m) * k);
        const nx1 = Math.min(S.src.width, S.crop.x + (x1 + rw * m) * k), ny1 = Math.min(S.src.height, S.crop.y + (y1 + rh * m) * k);
        S.crop = { x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 };
        await makeImages(HI_MAX); draw();
        let sc2 = { ok: false };
        try { sc2 = await scaleRead(); } catch (e) { console.warn(e); }
        sc = sc2.ok ? sc2 : { ...sc, mmPerPx: sc.mmPerPx * (S.crop.w / S.hi.width) / k };
      }
    }
    if (sc.ok) {   // 읽은 숫자로 잰 집이 말이 안 되는 크기면(다른 그림의 숫자를 읽은 경우) 믿지 않아요
      const d = houseSizeMm(sc.mmPerPx * S.hi.width / S.W); if (!d || !sizeOk(d)) sc = { ok: false, nums: sc.nums };
    }
    if (!sc.ok) {
      // 치수가 없거나 못 읽은 도면: 멈추지 않고 전용면적으로 크기를 맞춰 3D부터 보여줘요
      try { const a = await scaleFromArea(true); if (a) sc = a; } catch (e) { console.warn(e); }
      if (!alive()) return;
    }
    if (sc.ok) {
      S.scaleAuto = !sc.fromArea;
      S.mmPerPx = sc.mmPerPx * S.hi.width / S.W;
      prog(1, 'ok', sc.fromArea ? '전용면적으로 맞춤' : `숫자 ${sc.used}개 확인`);
    } else {
      prog(1, 'bad', '숫자를 못 읽었어요');
      // 페이지 전체라면 집 그림(가장 큰 검은 벽 덩어리)이 있는 곳으로 좁혀서 크게 보여줘요: 누르기도 쉽고 벽도 더 잘 읽혀요
      if (wide) { try { await zoomToHouse(); } catch (e) { console.warn(e); } }
      failWhy(sc);
      S.busy = false; clearTimeout(slowTimer); $('slowNote').hidden = true; $('calMm').value = ''; calUpdate(); show(3);
      return;
    }
    await finishAuto(); if (alive()) { clearTimeout(slowTimer); $('slowNote').hidden = true; }
  } catch (e) {
    madeError(e, alive);
  }
}
function madeError(e, alive) {
  console.error(e); if (!alive()) return; S.busy = false; Wait.stop(); clearTimeout(slowTimer); $('slowNote').hidden = true;
  $('sum').hidden = true;
  const li = document.createElement('li'); li.className = 'bad'; li.textContent = '만들다가 문제가 생겼어요. 영역을 다시 골라 보세요.'; $('prog').appendChild(li);
}
// ---------- 이미지 전용: 평면도 영역 찾기 · 숫자 두 번 읽기 · 실패 이유 ----------
// 검은 덩어리들을 가까운 것끼리 묶고, 묶음마다 '가로·세로 벽 비율'을 재요.
// 평면도는 벽이 거의 다 가로·세로라 비율이 높고(0.8 이상), 비스듬히 본 입체 그림(조감도)은 낮아요(0.3 이하).
function planPick(only) {
  let rivals = null;
  const A = MirijipAuto, P = A.pixels(S.plan), W = P.W, H = P.H, g = P.gray, m = new Uint8Array(W * H);
  for (let i = 0; i < m.length; i++) m[i] = g[i] < 80 ? 1 : 0;
  for (let y = 0; y < H; y++) { let d = 0; for (let x = 0; x < W; x++) d += m[y * W + x]; if (d > W * .9) m.fill(0, y * W, y * W + W); }
  for (let x = 0; x < W; x++) { let d = 0; for (let y = 0; y < H; y++) d += m[y * W + x]; if (d > H * .9) for (let y = 0; y < H; y++) m[y * W + x] = 0; }
  dropNonPlan(m, W, H);
  const cs = Math.max(2, Math.round(Math.max(W, H) * .015)), GW = Math.ceil(W / cs), GH = Math.ceil(H / cs);
  const cnt = new Uint16Array(GW * GH), gd = new Uint8Array(GW * GH);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) cnt[((y / cs) | 0) * GW + ((x / cs) | 0)]++;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (cnt[y * GW + x] >= 2)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < GH && xx >= 0 && xx < GW) gd[yy * GW + xx] = 1; }
  const lab = new Int32Array(GW * GH), cl = [];
  for (let s0 = 0; s0 < gd.length; s0++) {
    if (!gd[s0] || lab[s0]) continue;
    const id = cl.length + 1, st = [s0]; lab[s0] = id; let x0 = GW, y0 = GH, x1 = 0, y1 = 0;
    while (st.length) {
      const q = st.pop(), x = q % GW, y = (q - x) / GW;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue; const j = yy * GW + xx; if (gd[j] && !lab[j]) { lab[j] = id; st.push(j); } }
    }
    cl.push({ box: [x0 * cs, y0 * cs, Math.min(W, (x1 + 1) * cs), Math.min(H, (y1 + 1) * cs)], n: 0, ax: 0 });
  }
  // 검은 부분을 직사각형으로 나눠요: 가로·세로 벽은 굵은 직사각형, 비스듬한 벽은 한 줄짜리 가는 조각이 돼요
  for (const r of A.rects(m, W, H, 1)) {
    const id = lab[(((r[1] + r[3]) / 2 / cs) | 0) * GW + (((r[0] + r[2]) / 2 / cs) | 0)]; if (!id) continue;
    const C = cl[id - 1], a = (r[2] - r[0]) * (r[3] - r[1]); C.n += a; if (r[2] - r[0] >= 3 && r[3] - r[1] >= 3) C.ax += a;
  }
  const all = cl.filter(c => c.n > W * H * .002).map(c => ({ ...c, ax: c.ax / c.n })).sort((a, b) => b.n - a.n);
  if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.planPick = all.map(c => ({ box: c.box, n: c.n, ax: +c.ax.toFixed(2) }));
  const ASK = ' 그림에서 <b>집 평면도를 치수 숫자까지 포함해서</b> 드래그로 감싸 주세요.';
  if (!all.length) return { box: null, why: '그림에서 평면도의 검은 벽을 찾지 못했어요.' + ASK };
  const plans = all.filter(c => c.n >= all[0].n * .25 && c.ax >= .45);   // 평면도 .58 이상, 입체 그림 .25 이하(가진 팸플릿 19쪽 실측)
  if (!plans.length) return { box: null, why: '그림에서 위에서 내려다본 평면도를 찾지 못했어요. 입체 그림(조감도)이나 사진만 있는 것 같아요. 평면도가 있는 그림을 올려 주시거나, 이 그림 안에 평면도가 있다면' + ASK.replace(' 그림에서', '') };
  { const th = thinPlan(plans, all); if (th) return { box: th }; }
  // only: 방 이름을 세어 고른 평면도. rivals: 검은 벽이 비슷하게 많아서 이름을 세어 봐야 하는 것들
  if (only) plans.splice(0, plans.length, only);
  else if (plans.length > 1 && plans[1].n > plans[0].n * .4) rivals = plans.filter(c => c.n > plans[0].n * .4);
  if (plans.length > 1 && plans[1].n > plans[0].n * .5) return { box: null, rivals, many: plans.filter(c => c.n > plans[0].n * .5).map(c => c.box).sort((a, b) => a[0] - b[0]), why: '평면도가 여러 개 있어요. 그림에서 <b>우리 집 평면도를 눌러 주세요.</b>' };
  // 넓은 창·문 때문에 벽이 둘로 끊겨 한쪽 방이 빠졌는지 봐요: 바닥색이 이어져 있고 바로 옆에 붙은 벽 묶음이면 같은 집이에요 (오산세교2 85A를 잘라 올린 그림)
  let core = houseCore(plans[0].box); const near = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]) < Math.max(core[2] - core[0], core[3] - core[1]) * .12, rest = all.filter(c => c !== plans[0] && c.ax >= .45 && c.n >= plans[0].n * .04 && near(c.box, core));
  if (rest.length) {
    const u = rest.reduce((q, c) => [Math.min(q[0], c.box[0]), Math.min(q[1], c.box[1]), Math.max(q[2], c.box[2]), Math.max(q[3], c.box[3])], core), w = houseCore(u), area = q => (q[2] - q[0]) * (q[3] - q[1]), e = cs * 2;
    if (area(w) > area(core) * 1.05 && area(w) < area(core) * 2.5 && w[0] <= core[0] + e && w[1] <= core[1] + e && w[2] >= core[2] - e && w[3] >= core[3] - e) core = w;
  }
  return { box: core, rivals };
}
// 평면도 벽이 아닌 검은 그림을 덩어리마다 지워요: 비스듬한 벽(조감도), 글자, 흰 글씨를 넣은 검은 상자(제목·안내 띠).
// 조감도와 평면도가 바짝 붙어 있으면 한 묶음으로 보여 평면도까지 '입체 그림'으로 버려졌어요(서울공릉 17A~40A).
// 검은 띠는 가로·세로로 반듯해서 가장 큰 벽으로 잡혔어요(82㎡ 옵션 안내 한 장).
function dropNonPlan(m, W, H) {
  const A = MirijipAuto, L = Math.max(W, H), { lab, comps } = A.components(m, W, H), ax = new Uint32Array(comps.length + 1), bad = new Uint8Array(comps.length + 1), bar = new Uint32Array(comps.length + 1);
  for (const r of A.rects(m, W, H, 1)) if (r[2] - r[0] >= 3 && r[3] - r[1] >= 3) { const w = r[2] - r[0], h = r[3] - r[1], i = lab[((r[1] + r[3]) >> 1) * W + ((r[0] + r[2]) >> 1)]; ax[i] += w * h; if (Math.min(w, h) >= 4 && Math.max(w, h) > Math.min(w, h) * 4) bar[i] = Math.max(bar[i], w, h); }
  // 벽이 반듯하고 길게(덩어리의 1/4 넘게) 이어진 것은 가장자리가 조금 지저분해도 평면도 벽이에요
  for (const c of comps) {
    const w = c.x1 - c.x0, h = c.y1 - c.y0, f = ax[c.id] / c.n, fill = c.n / (w * h);
    // 흰 글씨: 상자 안쪽(가장자리 15% 빼고)에 있는 밝은 점. 벽 토막은 속이 꽉 차 있어요
    let hole = 0; if (fill > .66 && Math.min(w, h) >= L * .009) for (let y = c.y0 + Math.ceil(h * .15); y < c.y1 - h * .15; y++) for (let x = c.x0 + Math.ceil(w * .15); x < c.x1 - w * .15; x++) if (!m[y * W + x]) hole++;
    bad[c.id] = Math.max(w, h) < L * .012 ? f < .5 : f < (bar[c.id] > Math.max(w, h) * .27 ? .3 : .45) || (hole > 12 && Math.max(w, h) > L * .04) ? 1 : 0;
  }
  for (let i = 0; i < m.length; i++) if (m[i] && bad[lab[i]]) m[i] = 0;
}
// 평면도로 보이는 것이 여럿이면 방 이름을 세어 봐요: 이름이 4가지 넘게 적힌 것이 하나뿐이고 나머지는 거의 없으면(다락, 옵션별 부분 확대) 그것이 집이에요
async function pickPlan() {
  const pk = planPick(); if (!pk.rivals) return pk;
  const cnt = [];
  for (const c of pk.rivals.slice(0, 5)) {
    const b = c.box, q = S.crop.w / S.W, r = [S.crop.x + b[0] * q, S.crop.y + b[1] * q, (b[2] - b[0]) * q, (b[3] - b[1]) * q], k = Math.min(S.page ? 6 : 3, 1500 / Math.max(r[2], r[3]));
    let cv; if (S.page) cv = await renderPage(S.page, S.srcScale * k, Math.round(r[0] * k), Math.round(r[1] * k), Math.round(r[2] * k), Math.round(r[3] * k));
    else { cv = document.createElement('canvas'); cv.width = Math.round(r[2] * k); cv.height = Math.round(r[3] * k); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(S.src, r[0], r[1], r[2], r[3], 0, 0, cv.width, cv.height); }
    try { cnt.push([await MirijipAuto.countNames(cv), c]); } catch (e) { return pk; }
  }
  cnt.sort((a, b) => b[0] - a[0]); if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.nameCount = cnt.map(c => c[0]);
  return cnt[0][0] >= 4 && cnt[1][0] <= 3 && cnt[1][0] <= cnt[0][0] * .5 ? planPick(cnt[0][1]) : pk;
}
// 네이버부동산식 도면은 벽이 가는 줄이라, 넓은 창에서 벽이 여러 덩어리로 끊겨 '평면도가 여러 개'로 보여요.
// 덩어리들을 모두 담은 부분을 크게 그려 그 양식인지 보고, 맞으면 이어진 집 전체를 돌려줘요. 떨어진 곳에 큰 평면도가 또 있으면 고르게 해요
function thinPlan(plans, all) {
  const u = all.filter(c => c.ax >= .45).reduce((q, c) => [Math.min(q[0], c.box[0]), Math.min(q[1], c.box[1]), Math.max(q[2], c.box[2]), Math.max(q[3], c.box[3])], plans[0].box), m = .05 * Math.max(u[2] - u[0], u[3] - u[1]);
  const b = [Math.max(0, u[0] - m), Math.max(0, u[1] - m), Math.min(S.W, u[2] + m), Math.min(S.H, u[3] + m)], w = b[2] - b[0], h = b[3] - b[1], k = 1400 / Math.max(w, h), f = S.hi.width / S.W, c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(S.hi, b[0] * f, b[1] * f, w * f, h * f, 0, 0, c.width, c.height);
  let d = null; try { d = MirijipSchematic.detect(c); } catch (e) { console.warn(e); } if (!d) return null;
  const q = [b[0] + d.bb[0] / k, b[1] + d.bb[1] / k, b[0] + d.bb[2] / k, b[1] + d.bb[3] / k], inside = c => { const x = (c.box[0] + c.box[2]) / 2, y = (c.box[1] + c.box[3]) / 2; return x > q[0] && x < q[2] && y > q[1] && y < q[3]; }, sum = a => a.reduce((s, c) => s + c.n, 0);
  return sum(plans.filter(c => !inside(c))) > sum(plans.filter(inside)) * .5 ? null : q.map(Math.round);
}
// 평면도 묶음 안에서 '집'만 골라요. 집은 벽과 바닥색이 한 덩어리로 이어져 있고, 치수선·면적 표·욕실 확대 동그라미는
// 하얀 종이로 떨어져 있어요. 종이가 아닌 곳을 이어(가는 안내선은 끊고) 검은 벽이 가장 많은 덩어리를 집으로 봐요.
// (성남금토: 표와 확대 동그라미가 집과 한 묶음으로 잡혀 크게 틀렸어요)
function houseCore(box) {
  const A = MirijipAuto, P = A.pixels(S.plan), W = P.W, H = P.H, L = Math.max(box[2] - box[0], box[3] - box[1]);
  let m = new Uint8Array(W * H); const lim = Math.min(243, paperTone(P, box) - 6);
  for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) { const i = y * W + x; m[i] = P.mn[i] < lim || P.sat[i] > 8 ? 1 : 0; }
  m = A.open(m, W, H, 7);
  const { lab, comps } = A.components(m, W, H); if (!comps.length) return box;
  const dark = new Uint32Array(comps.length + 1); for (let i = 0; i < m.length; i++) if (lab[i] && P.gray[i] < 60 && P.sat[i] < 40) dark[lab[i]]++;
  // 색칠한 이름 상자(거의 다 검은 네모)는 집이 아니에요
  const cs = comps.filter(c => dark[c.id] && dark[c.id] < (c.x1 - c.x0) * (c.y1 - c.y0) * .7); if (!cs.length) return box;
  const big = cs.reduce((a, b) => dark[a.id] >= dark[b.id] ? a : b), gap = L * .012;
  let [X0, Y0, X1, Y1] = [big.x0, big.y0, big.x1, big.y1]; const used = new Set([big.id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const c of cs) if (!used.has(c.id) && c.x0 < X1 + gap && c.x1 > X0 - gap && c.y0 < Y1 + gap && c.y1 > Y0 - gap) {
      used.add(c.id); grew = true; X0 = Math.min(X0, c.x0); Y0 = Math.min(Y0, c.y0); X1 = Math.max(X1, c.x1); Y1 = Math.max(Y1, c.y1);
    }
  }
  return Math.max(X1 - X0, Y1 - Y0) > L * .3 && Math.min(X1 - X0, Y1 - Y0) > L * .12 ? [X0, Y0, X1, Y1] : box;
}
// 상자 테두리에서 가장 흔한 밝은 색(종이 색). 옅은 회색 바탕 위에 그린 도면은 바탕도 '집 안'으로 보여서, 이 색을 기준으로 바깥을 가려요
function paperTone(P, b) {
  const h = new Uint32Array(256); let n = 0;
  const add = (x, y) => { const i = y * P.W + x; if (x >= 0 && y >= 0 && x < P.W && y < P.H) { n++; if (P.sat[i] <= 10) h[P.mn[i]]++; } };
  for (let x = b[0]; x < b[2]; x += 2) for (const d of [1, 4]) { add(x, b[1] + d); add(x, b[3] - 1 - d); } for (let y = b[1]; y < b[3]; y += 2) for (const d of [1, 4]) { add(b[0] + d, y); add(b[2] - 1 - d, y); }
  let t = 255, m = 0; for (let v = 2; v < 254; v++) { const s = h[v - 2] + h[v - 1] + h[v] + h[v + 1] + h[v + 2]; if (s > m) { m = s; t = v; } }
  return m > n * .4 && t >= 215 && t < 248 ? t : 255;
}
function whiten() {
  const t = paperTone(MirijipAuto.pixels(S.plan), [0, 0, S.W, S.H]); if (t > 250) return;
  for (const c of [S.hi, S.plan]) { const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, k = 255 / (t - 3); for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = Math.min(255, d[i] * k); g.putImageData(im, 0, 0); }
}
// 집 둘레에서 집이 아닌 큰 검은 그림(욕실 확대 동그라미, 표 줄, 색칠한 상자)을 지워요. 치수 숫자와 눈금은 작아서 그대로 남아요.
function cleanAround(all) {   // all: 눈금까지 다 지우기 (크기를 읽은 뒤, 눈금이 벽이 되지 않게)
  if (!S.core) return;
  const k = S.hi.width / S.crop.w, q = S.core, b = [(q[0] - S.crop.x) * k, (q[1] - S.crop.y) * k, (q[2] - S.crop.x) * k, (q[3] - S.crop.y) * k], L = Math.max(b[2] - b[0], b[3] - b[1]), pad = L * .012;
  const P = MirijipAuto.pixels(S.hi), m = new Uint8Array(P.W * P.H); for (let i = 0; i < m.length; i++) m[i] = P.gray[i] < 110 ? 1 : 0;
  const g = S.hi.getContext('2d'), g2 = S.plan.getContext('2d'), s = S.plan.width / S.hi.width; g.fillStyle = g2.fillStyle = '#fff';
  for (const c of MirijipAuto.components(m, P.W, P.H).comps) {
    if (Math.max(c.x1 - c.x0, c.y1 - c.y0) < L * .06 || !(c.x1 <= b[0] - pad || c.x0 >= b[2] + pad || c.y1 <= b[1] - pad || c.y0 >= b[3] + pad)) continue;
    const w = c.x1 - c.x0, h = c.y1 - c.y0; if (!all && c.n > w * h * .3 && Math.max(w, h) > Math.min(w, h) * 2.5 && Math.max(w, h) < L * .2) continue;   // 굵게 그린 치수 눈금(반만 굵은 것도)은 남겨요. 작은 집은 눈금이 집에 견줘 길어요
    const r = [c.x0 - 3, c.y0 - 3, c.x1 - c.x0 + 6, c.y1 - c.y0 + 6];
    g.fillRect(...r); g2.fillRect(...r.map(v => v * s));
  }
}
// 평면도 위에 덧그린 표시(옵션 번호 ❶❷, 빨간 점선 테두리, 안내선·동그라미)는 벽을 끊거나 바닥·가구에 그대로 찍혀요.
// 분석용 그림에서만 지우고, 지운 자리는 양옆 그림을 이어서 메워요(양 끝이 벽이면 벽으로, 아니면 바닥으로).
function eraseMarks() {
  const A = MirijipAuto, g = S.plan.getContext('2d'), P = A.pixels(S.plan), { W, H } = P, L = Math.max(W, H), hole = new Uint8Array(W * H);
  const im = g.getImageData(0, 0, W, H), d = im.data;
  { // 1) 색 선: 진한 색이 가늘게 이어진 것, 그리고 같은 색 토막이 여럿 늘어선 점선
    const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = P.sat[i] > 45 ? 1 : 0;
    const fat = A.open(m, W, H, 11), { lab, comps } = A.components(m, W, H), n = new Uint32Array(comps.length + 1), hue = new Map(), soft = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) if (fat[i] && lab[i]) n[lab[i]]++;
    const thin = c => Math.min(c.x1 - c.x0, c.y1 - c.y0) <= Math.max(5, L * .006);
    const bad = new Set(comps.filter(c => { const w = c.x1 - c.x0, h = c.y1 - c.y0; return Math.max(w, h) > L * .06 && (c.n < w * h * .2 || thin(c)) && n[c.id] < c.n * .05 && c.n > (thin(c) ? 60 : 150); }).map(c => c.id));
    const small = comps.filter(c => !bad.has(c.id) && c.n >= 4 && Math.max(c.x1 - c.x0, c.y1 - c.y0) < L * .06 && !n[c.id]);
    const sum = new Map(small.map(c => [c.id, [0, 0, 0]])); for (let i = 0; i < m.length; i++) { const q = lab[i] && sum.get(lab[i]); if (q) { q[0] += d[i * 4]; q[1] += d[i * 4 + 1]; q[2] += d[i * 4 + 2]; } }
    const hk = c => { const [r, gg, b] = sum.get(c.id), mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), e = mx - mn; return Math.floor((((mx === r ? (gg - b) / e + 6 : mx === gg ? (b - r) / e + 2 : (r - gg) / e + 4) % 6) + .5) % 6); };
    for (const c of small) { const k = hk(c); if (!hue.has(k)) hue.set(k, []); hue.get(k).push(c); }
    let dash = 0;
    for (const l of hue.values()) {
      if (l.length < 24) continue;
      // 점선 토막은 옆에 줄지어 있는 이웃이 있어요(같은 줄에 가까이). 외딴 색 점(꽃·음식 그림)은 그대로 둬요
      const near = L * .022, mid = l.map(c => [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2]);
      const mine = []; l.forEach((c, i) => { let k = 0; for (let j = 0; j < l.length && !k; j++) { if (j === i) continue; const dx = Math.abs(mid[i][0] - mid[j][0]), dy = Math.abs(mid[i][1] - mid[j][1]); if (dx <= near && dy <= 3 || dy <= near && dx <= 3) k++; } if (k || thin(c) && Math.max(c.x1 - c.x0, c.y1 - c.y0) > Math.min(c.x1 - c.x0, c.y1 - c.y0) * 4) mine.push(c); });
      // 벽에 붙거나 흐려서 토막으로 안 잡힌 나머지도, 점선과 색조가 같고 가는 것이면 함께 지워요
      if (mine.length < 24) continue;
      // 글자 가장자리의 색 번짐도 자잘한 색 토막이에요. 점선은 줄 방향으로 누운 토막이 한 줄에 여섯 개 넘게 이어져요
      const lay = mine.map(c => [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, c.x1 - c.x0, c.y1 - c.y0]), rich = lay.filter(a => { let r = 0, q = 0; for (const b of lay) { const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); if (dy <= 1.5 && dx < near * 4 && a[2] >= a[3] && b[2] >= b[3]) r++; if (dx <= 1.5 && dy < near * 4 && a[3] >= a[2] && b[3] >= b[2]) q++; } return Math.max(r, q) > 6; }).length;
      const tot = mine.reduce((q, c) => { const v = sum.get(c.id); return [q[0] + v[0], q[1] + v[1], q[2] + v[2]]; }, [0, 0, 0]), hu = (r, gg, b) => { const mx = Math.max(r, gg, b), e = mx - Math.min(r, gg, b); return !e ? 0 : 60 * (((mx === r ? (gg - b) / e + 6 : mx === gg ? (b - r) / e + 2 : (r - gg) / e + 4)) % 6); }, H0 = hu(...tot);
      const same = i => { if (P.sat[i] <= 26) return false; const t = Math.abs(hu(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - H0); return Math.min(t, 360 - t) < 16; };
      // 원목 바닥의 결도 가는 색 줄이에요. 같은 색조가 그림에 넓게 깔려 있으면 점선이 아니라 바닥이에요
      let wide = 0; for (let i = 0; i < m.length; i += 3) if (same(i)) wide++;
      if (window.MIRIJIP_DEBUG) (MIRIJIP_DEBUG.dashHue = MIRIJIP_DEBUG.dashHue || []).push([rich, Math.round(H0), Math.round((Math.max(...tot) - Math.min(...tot)) / mine.reduce((q, c) => q + c.n, 0)), mine.length, +(wide * 3 / m.length * 100).toFixed(2)]);
      if (rich < 5 || wide * 3 > m.length * .035) continue;
      mine.forEach(c => bad.add(c.id)); dash += mine.length;
      for (let i = 0; i < m.length; i++) if (!fat[i] && same(i)) soft[i] = 1;
    }
    if (window.MIRIJIP_DEBUG) MIRIJIP_DEBUG.dashMarks = dash;
    if (bad.size) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (soft[y * W + x] || lab[y * W + x] && bad.has(lab[y * W + x])) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
        const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = Y * W + X;
        if (P.gray[i] < 75 && P.sat[i] <= 18 && !soft[i]) continue;   // 점선에 붙은 가는 벽은 갉지 않아요
        if (Math.max(Math.abs(a), Math.abs(b)) <= 1 || P.sat[i] > 12 && (Math.max(Math.abs(a), Math.abs(b)) <= 2 || P.sat[i] > 20)) hole[i] = 1;   // 번진 옅은 색까지
      }
    }
  }
  { // 2) 옵션 번호를 적은 검은 동그라미. 떨어져 있는 것으로 크기를 알아낸 뒤, 벽에 붙어 한 덩어리가 된 것도 그 크기로 찾아요
    const b = new Uint8Array(W * H); for (let i = 0; i < b.length; i++) b[i] = P.gray[i] < 90 && P.sat[i] < 40 ? 1 : 0;
    const q = A.components(b, W, H), at = (x, y, id) => q.lab[y * W + x] === id;
    const c = q.comps.filter(c => { const w = c.x1 - c.x0, h = c.y1 - c.y0, e = Math.max(1, Math.round(w * .1)); return w > L * .011 && w < L * .045 && Math.abs(w - h) <= Math.max(2, w * .14) && c.n > w * h * .4 && c.n < w * h * .82 && ![[c.x0 + e, c.y0 + e], [c.x1 - 1 - e, c.y0 + e], [c.x0 + e, c.y1 - 1 - e], [c.x1 - 1 - e, c.y1 - 1 - e]].some(p => at(p[0], p[1], c.id)) && at(c.x0 + 1, (c.y0 + c.y1) >> 1, c.id) && at(c.x1 - 2, (c.y0 + c.y1) >> 1, c.id) && at((c.x0 + c.x1) >> 1, c.y0 + 1, c.id) && at((c.x0 + c.x1) >> 1, c.y1 - 2, c.id); });
    let grp = []; for (const k of c) { const w = k.x1 - k.x0, l = c.filter(o => Math.abs(o.x1 - o.x0 - w) <= 3); if (l.length >= 3 && l.length > grp.length) grp = l; }
    const dots = grp.map(k => [(k.x0 + k.x1 - 1) / 2, (k.y0 + k.y1 - 1) / 2]);
    if (dots.length) {
      const R = grp.map(k => (k.x1 - k.x0) / 2).sort((x, y) => x - y)[grp.length >> 1], r2 = Math.ceil(R), cand = [];
      const lit = new Uint8Array(W * H); for (let i = 0; i < lit.length; i++) lit[i] = P.gray[i] > 170 ? 1 : 0;
      const free = (x, y) => !dots.some(o => Math.hypot(o[0] - x, o[1] - y) < R * 1.6);
      for (const t of A.components(lit, W, H).comps) {   // 검은 동그라미 속 하얀 숫자에서 시작해요
        const h = t.y1 - t.y0, w = t.x1 - t.x0; if (h < R * .6 || h > R * 1.6 || w > R * 1.3) continue;
        const X = (t.x0 + t.x1) / 2, Y = (t.y0 + t.y1) / 2; if (!free(X, Y)) continue;
        let best = null;
        for (let cy = Math.round(Y - R * .3); cy <= Y + R * .3; cy++) for (let cx = Math.round(X - R * .75); cx <= X + R * .75; cx++) {
          if (cx - r2 < 1 || cy - r2 < 1 || cx + r2 >= W - 1 || cy + r2 >= H - 1) continue;
          let rim = 0, rn = 0, out = 0, on = 0, white = 0, all = 0;
          for (let a = 0; a < 48; a++) { const u = Math.cos(a * Math.PI / 24), v = Math.sin(a * Math.PI / 24), p = k => b[Math.round(cy + v * k) * W + Math.round(cx + u * k)]; rn++; rim += p(R * .88); const Q = [Math.round(cx + u * (R + 3)), Math.round(cy + v * (R + 3))]; if (Q[0] > 0 && Q[1] > 0 && Q[0] < W && Q[1] < H) { on++; out += b[Q[1] * W + Q[0]]; } }
          if (rim < rn * .93 || out > on * .72) continue;
          for (let y = -r2; y <= r2; y += 2) for (let x = -r2; x <= r2; x += 2) if (x * x + y * y < R * R * .8) { all++; white += lit[(cy + y) * W + cx + x]; }
          if (white < all * .06 || white > all * .5) continue;
          const sc = rim / rn - out / on; if (!best || sc > best[2]) best = [cx, cy, sc];
        }
        if (best) cand.push(best);
      }
      cand.sort((x, y) => y[2] - x[2]).forEach(k => { if (free(k[0], k[1])) dots.push([k[0], k[1]]); });
      for (const [cx, cy] of dots) { const r = R + 3; for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r + 1); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r + 1); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) hole[y * W + x] = 2; }
    }
    if (window.MIRIJIP_DEBUG) MIRIJIP_DEBUG.dots = dots.length;
  }
  // 3) 메우기: 가로·세로로 구멍 양 끝을 보고, 양 끝이 다 벽이면 벽, 아니면 더 가까운 쪽 바닥색
  const src = new Uint8ClampedArray(d), go = (i, k, x, lim) => { let c = 1; while (c <= lim) { const j = i + k * c; if (j < 0 || j >= hole.length || (Math.abs(k) === 1 && ((j / W) | 0) !== ((i / W) | 0))) return null; if (!hole[j]) return [j, c]; c++; } return null; }, lum = j => src[j * 4] * .3 + src[j * 4 + 1] * .59 + src[j * 4 + 2] * .11;
  // 벽이 이어지는지: 양 끝이 어둡고, 어두운 줄이 구멍 밖으로 어느 정도 더 나가야 해요(동그라미 옆 검은 TV·가전 그림은 벽이 아니에요)
  const run = (q, k) => { let c = 0, j = q[0]; const v = lum(j); while (c < 14 && j >= 0 && j < hole.length && !hole[j] && lum(j) < 75) { c++; j += k; } return [c, v]; };
  const wallTo = (p, q, k, line) => { if (!p || !q || lum(p[0]) >= 75 || lum(q[0]) >= 75) return false; const a = run(p, -k), b = run(q, k); return p[1] + q[1] < (line ? 32 : 12) || Math.min(a[0], b[0]) >= 12 && Math.abs(a[1] - b[1]) < 20; };
  let any = false;
  for (let i = 0; i < hole.length; i++) {
    if (!hole[i]) continue; any = true;
    if (hole[i] === 1 && P.gray[i] < 66) { const v = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; continue; }   // 벽 위에 겹쳐 그린 점선은 벽색으로
    const l = [go(i, -1, 0, 90), go(i, 1, 0, 90), go(i, -W, 0, 90), go(i, W, 0, 90)], hz = wallTo(l[0], l[1], 1, hole[i] === 1), vt = wallTo(l[2], l[3], W, hole[i] === 1);
    if (hz || vt) { const e = hz ? [l[0], l[1], 1] : [l[2], l[3], W], v = [e[0][0], e[1][0], e[0][0] - 2 * e[2], e[1][0] + 2 * e[2]].filter(q => q >= 0 && q < hole.length && !hole[q]), j = v.reduce((a, b) => lum(b) < lum(a) ? b : a); for (let c = 0; c < 3; c++) d[i * 4 + c] = src[j * 4 + c]; continue; }
    // 바닥은 네 방향 색을 가까운 만큼 섞어서 자국이 안 보이게 해요
    const f = l.filter(q => q && lum(q[0]) >= 75), use = f.length ? f : l.filter(Boolean); let w = 0; const v = [0, 0, 0];
    for (const [j, k] of use) { const t = 1 / (k * k); w += t; for (let c = 0; c < 3; c++) v[c] += src[j * 4 + c] * t; }
    if (w) for (let c = 0; c < 3; c++) d[i * 4 + c] = v[c] / w;
  }
  if (any) g.putImageData(im, 0, 0);
}
// S.plan 좌표의 상자로 S.crop을 좁혀요 (mgF: 상자 큰 변에 대한 여유 비율, 치수 숫자까지 들어오게)
function cropTo(b, mgF) {
  const [x0, y0, x1, y1] = b, w = x1 - x0, h = y1 - y0;
  if (w * h > S.W * S.H * .7) return false;
  const k = S.crop.w / S.W, mg = mgF * Math.max(w, h);
  const nx0 = Math.max(0, S.crop.x + (x0 - mg) * k), ny0 = Math.max(0, S.crop.y + (y0 - mg) * k);
  const nx1 = Math.min(S.src.width, S.crop.x + (x1 + mg) * k), ny1 = Math.min(S.src.height, S.crop.y + (y1 + mg) * k);
  S.core = [S.crop.x + x0 * k, S.crop.y + y0 * k, S.crop.x + x1 * k, S.crop.y + y1 * k];
  S.crop = { x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 };
  return true;
}
function askCrop(why, many) {
  const k = S.crop && S.W ? S.crop.w / S.W : 1;
  S.choices = many && many.length > 1 ? many.map(b => [S.crop.x + b[0] * k, S.crop.y + b[1] * k, S.crop.x + b[2] * k, S.crop.y + b[3] * k]) : null;
  S.crop = null; show(2);
  $('s2next').disabled = true; $('s2msg').className = 'msg bad'; $('s2msg').innerHTML = why;
  $('s2').classList.toggle('many', !!S.choices); if (S.choices) setTimeout(() => stage.scrollIntoView({ block: 'end', behavior: 'smooth' }), 60);
}
// 숫자 읽기. PDF는 그대로예요. 이미지는 늘린 그림이 흐려서 가는 눈금을 놓칠 수 있어,
// 원래 크기로도 한 번 더 읽어 보고 숫자가 더 많이 맞는 쪽을 써요.
const IMG_TICK = { dark: 160, tick: .9 };   // 이미지의 치수 눈금은 흐리고 짧아요(숫자 키와 비슷): 회색 선까지, 짧은 눈금도 눈금으로 봐요. 실측: 기준 JPG 전체 페이지에서 눈금 길이 기준 1.4면 구간 눈금을 놓쳐 전체 폭으로 잡혔고 .9에서 자동 축척이 됐어요
async function scaleRead() {
  const r = await scaleReadH(); if (r.ok) return r;
  // 가로로 적힌 치수로 안 되면, 그림을 돌려 세로로 적힌 치수(집 양옆)를 읽어요
  const c = document.createElement('canvas'); c.width = S.hi.height; c.height = S.hi.width;
  const g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(S.hi, 0, 0);
  const v = await MirijipAuto.readScale(c, null, S.page ? {} : IMG_TICK); if (!v.ok) return r;
  const H = S.hi.height, q = v.region;
  return { ...v, region: [q[1], H - q[2], q[3], H - q[0]] };
}
async function scaleReadH() {
  if (S.page) return MirijipAuto.readScale(S.hi);
  const a = await MirijipAuto.readScale(S.hi, null, IMG_TICK);
  const c = S.crop, kk = S.hi.width / c.w;
  if (kk <= 1.05) return a;
  const o = document.createElement('canvas'); o.width = Math.round(c.w); o.height = Math.round(c.h);
  const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.drawImage(S.src, c.x, c.y, c.w, c.h, 0, 0, o.width, o.height);
  let b; try { b = await MirijipAuto.readScale(o, null, IMG_TICK); } catch (e) { console.warn(e); return a; }
  const nums = Math.max(a.nums || 0, b.nums || 0), k2 = S.hi.width / o.width;
  if (b.ok && (!a.ok || b.used > a.used)) return { ...b, nums, mmPerPx: b.mmPerPx / k2, region: b.region && b.region.map(v => v * k2) };
  return { ...a, nums };
}
// 숫자를 못 읽었을 때 이유를 알려줘요 (이미지일 때만 자세히)
const WHY_DEFAULT = '그림이 작거나 흐려서 도면 숫자를 자동으로 읽지 못했어요. 숫자 하나만 알려주시면 이어서 만들어요.';
// 이미지: 숫자 확인 화면은 숫자를 누르기 쉽게 집 부분만 크게 보여 줘요. 버튼으로 페이지 전체를 볼 수 있어요.
function s3Whole(on) {
  S.s3whole = on; const part = S.crop && (S.crop.w < S.src.width - 2 || S.crop.h < S.src.height - 2);
  $('s3whole').hidden = !part; $('s3whole').textContent = on ? '집 부분 크게 보기' : '페이지 전체 보기';
  $('s3imgTip').innerHTML = !part
    ? '그림 전체를 화면에 맞춰 보여 줘요. 숫자가 작아서 누르기 어려우면 아래 <b>이전</b>을 누르고, 평면도 부분만 좁게 감싸면 크게 보여요.'
    : on ? '페이지 전체예요. 파란 상자가 숫자를 누르는 화면에 크게 보이는 부분이에요. 그림을 한 번 누르거나 <b>집 부분 크게 보기</b>를 누르면 돌아가요. 필요한 숫자가 상자 밖에 있으면 아래 <b>이전</b>을 눌러 직접 감싸 주세요.'
      : '숫자를 누르기 쉽게 <b>집 부분만 크게</b> 보여 줘요(페이지의 나머지는 화면에서 빠져 있어요). 전체를 보려면 아래 버튼을 누르세요.';
  draw();
}
$('s3whole').onclick = () => s3Whole(!S.s3whole);
let S3TIP = '';
function failWhy(sc) {
  const el = $('s3why'); $('s3img').hidden = !!S.page; if (!S.page) s3Whole(false); else S.s3whole = false;
  // 이미지: 누른 구간으로 잰 집 크기를 미리 보여 주고, 말이 안 되는 크기는 막는 데 써요 (S.plan 좌표의 벽 상자)
  S.pick = null; S.manual = false; S.calBad = ''; S.hb = null; S.planP = null; renderPick();
  if (!S3TIP) S3TIP = $('s3tip').innerHTML;
  $('s3tip').innerHTML = S.page ? S3TIP : '파란 선이 엉뚱하면 아래 <b>두 점 직접 찍기</b>를 누르고, 숫자 구간의 <b>한쪽 끝 눈금</b>과 <b>반대쪽 끝 눈금</b>을 차례로 누르세요. 긴 치수(전체 폭 등)를 고를수록 더 정확해요.';
  if (S.page) { el.textContent = WHY_DEFAULT; return; }
  const n = (sc && sc.nums) || 0, size = `${S.src.width}×${S.src.height}`;
  el.textContent = n === 0
    ? `도면 숫자를 하나도 읽지 못했어요. 그림(${size})이 작거나 흐려서 숫자가 잘 안 보여요. 팸플릿 PDF가 있으면 PDF로 올리면 자동으로 돼요. 아니면 숫자 하나만 알려 주시면 이어서 만들어요.`
    : `도면 숫자를 ${n}개 읽었지만, 치수선 양 끝 눈금을 정확히 찾지 못했어요. 숫자 하나만 알려 주시면 이어서 만들어요.`;
}
// 평면도 그림에서 집(가장 큰 검은 벽 덩어리)이 있는 곳 [x0,y0,x1,y1] (S.plan 픽셀)
function houseBox() {
  const P = MirijipAuto.pixels(S.plan);
  // 휴대폰 화면의 상태 막대·아래 바처럼 가로로 꽉 찬 어두운 줄·세로 줄은 미리 지워요 (가장 큰 벽 덩어리로 잡히지 않게)
  { const g = P.gray, W = P.W, H = P.H;
    for (let y = 0; y < H; y++) { let d = 0; for (let x = 0; x < W; x++) if (g[y * W + x] < 80) d++; if (d > W * .9) g.fill(255, y * W, y * W + W); }
    for (let x = 0; x < W; x++) { let d = 0; for (let y = 0; y < H; y++) if (g[y * W + x] < 80) d++; if (d > H * .9) for (let y = 0; y < H; y++) g[y * W + x] = 255; } }
  const m = MirijipAuto.walls(P, 80, 3, Math.round(S.W * .02));
  let x0 = P.W, y0 = P.H, x1 = 0, y1 = 0;
  for (let y = 0; y < P.H; y++) for (let x = 0; x < P.W; x++) if (m[y * P.W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0, h = y1 - y0;
  return w < P.W * .08 || h < P.H * .08 ? null : [x0, y0, x1, y1];
}
async function zoomToHouse() {
  const hb = S.page ? houseBox() : planPick().box; if (!hb) return;
  const [x0, y0, x1, y1] = hb, w = x1 - x0, h = y1 - y0, P = { W: S.W, H: S.H };
  if (w * h > P.W * P.H * .7) return;
  const k = S.crop.w / S.W, mg = .2 * Math.max(w, h);   // 치수 숫자까지 들어오게 여유를 둬요
  const nx0 = Math.max(0, S.crop.x + (x0 - mg) * k), ny0 = Math.max(0, S.crop.y + (y0 - mg) * k);
  const nx1 = Math.min(S.src.width, S.crop.x + (x1 + mg) * k), ny1 = Math.min(S.src.height, S.crop.y + (y1 + mg) * k);
  S.crop = { x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 };
  await makeImages(HI_MAX);
}
// 치수 숫자가 없는 도면: 전용면적으로 크기를 맞춰요. 반환 mmPerPx는 S.hi 픽셀 기준.
// 1) 면적 표에 서비스면적까지 있으면 전용+서비스 2) 전용만 있으면 '벽 바깥까지 잰 넓이 ÷ 전용' 비율
// 3) 표가 없으면 고른 쪽의 주택형 숫자(44A → 약 44.9㎡) 4) 그것도 없으면 침실 수로 짐작해요.
// 비율은 치수로 맞춘 집 13곳에서 쟀어요: 발코니를 넓힌 47~56㎡형 1.72~1.91(평균 1.82, 12/30에 수원당수·창릉·성남금토로 다시 잼), 안 넓힌 26~44㎡형 1.42~1.51.
// 비율의 흔들림(±8%)은 길이로 ±4%라서, 이렇게 맞춘 집은 3D에서 '집 크기 확인' 표시를 띄워요.
const FOOT_EXT = 1.8, FOOT_PLAIN = 1.46;
async function scaleSch() {
  const c = S.crop, k = Math.max(1, Math.min(4, 2400 / Math.max(c.w, c.h))), cv = document.createElement('canvas'); cv.width = Math.round(c.w * k); cv.height = Math.round(c.h * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high'; g.drawImage(S.src, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
  const a = MirijipSchematic.dims(cv, await MirijipAuto.readNums(cv));
  // 세로 치수(집 옆)도 돌려서 읽고, 가로와 서로 맞는지 봐요
  const r = document.createElement('canvas'); r.width = cv.height; r.height = cv.width; const h = r.getContext('2d'); h.translate(r.width, 0); h.rotate(Math.PI / 2); h.drawImage(cv, 0, 0);
  const b = MirijipSchematic.dims(r, await MirijipAuto.readNums(r));
  const q = a && b ? (Math.abs(a.mmPerPx / b.mmPerPx - 1) < .03 ? { mmPerPx: (a.mmPerPx * a.used + b.mmPerPx * b.used) / (a.used + b.used), used: a.used + b.used } : a.used >= b.used ? a : b) : a || b;
  return q ? { ok: true, used: q.used, mmPerPx: q.mmPerPx * k * c.w / S.hi.width } : { ok: false };
}
// 그림에 적힌 전용면적 읽기(이미지, 글자가 그림으로 된 PDF). 글자가 띄엄띄엄 떨어져 읽혀서 같은 줄끼리 이어 붙이고, 숫자 바로 앞 이름을 봐요.
// '발코니 계'(확장 전 발코니 넓이 합)나 서비스면적이 함께 있으면 크기를 훨씬 정확하게 맞출 수 있어요.
async function printedArea() {
  if (S.printed && S.printed.src === S.src) return S.printed;
  const s = S.src, k = Math.min(2.2, 3400 / Math.max(s.width, s.height)), c = document.createElement('canvas'); c.width = Math.round(s.width * k); c.height = Math.round(s.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height);
  const ws = (await MirijipAuto.readWords(c)).filter(w => w.t.trim() && w.y1 - w.y0 < c.height * .06), out = { src: s, ex: 0, svc: 0 };
  if (window.MIRIJIP_DEBUG) MIRIJIP_DEBUG.areaWords = ws;
  const mid = w => (w.y0 + w.y1) / 2, hh = w => w.y1 - w.y0;
  // 숫자 뒤의 ㎡는 0이나 1로 읽히기도 해서, 소수 둘째 자리까지만 써요
  const num = t => { const m = /(\d{1,3})[.,](\d{2})/.exec(t.replace(/[^\d.,]/g, '')); return m ? parseFloat(m[1] + '.' + m[2]) : 0; };
  const pick = async (re, not) => {
    for (const w of ws) {
      if (!/[가-힣]/.test(w.t)) continue;
      // 이 글자에서 시작해 오른쪽으로 숫자가 나올 때까지 이어 붙여요
      const h = Math.max(...ws.filter(q => Math.abs(mid(q) - mid(w)) < hh(w) * .5 && /[가-힣]/.test(q.t) && q.x0 >= w.x0 && q.x0 < w.x1 + hh(w) * 4).map(hh)), row = ws.filter(q => Math.abs(mid(q) - mid(w)) < h * .6 && q.x0 >= w.x0 && q.x0 < w.x0 + h * 26).sort((a, b) => a.x0 - b.x0);
      let label = '', end = w.x1;
      for (const q of row) {
        const v = num(q.t);
        if (v && /^\D{0,3}\d/.test(q.t)) { if (re.test(label) && !not.test(label) && q.x0 - end < h * 12) return v; break; }
        const t = q.t.replace(/[^가-힣]/g, ''); if (t) { label += t; end = q.x1; }
        // 이름은 읽었는데 숫자를 못 읽었으면 그 오른쪽만 오려서 다시 읽어요
        if (re.test(label) && !not.test(label) && /적$|용$|계$/.test(label) && !row.some(z => z.x0 > q.x0 && num(z.t) && z.x0 - end < h * 12)) {
          for (const n of await MirijipAuto.readArea(c, end + h * .1, mid(q) - h * .9, h * 7, h * 1.8)) { const u = num(n.t); if (n.c > 40 && u >= 5) return u; }
        }
      }
    }
    return 0;
  };
  const ex = await pick(/^(주?거?)?전용(면?적?)$/, /공용/); if (ex >= 12 && ex <= 200) out.ex = ex;
  if (out.ex) { const v = await pick(/^(서비스면?적?|발코니(면적)?[계게]|발코니면적)$/, /초과|확장/); if (v > 1 && v < out.ex * .8) out.svc = v; }
  return S.printed = out;
}
// 색 상자 안의 흰 글씨로 크게 적힌 주택형(84A 등). 전용면적이 안 적힌 홍보 이미지에서 크기를 맞출 때 써요
async function titleType() {
  let w = null;
  try {
    const cans = MirijipPages.badges(S.src, 4, .5); if (!cans.length) return '';
    w = await MirijipAuto.newWorker('eng'); await w.setParameters({ tessedit_char_whitelist: '0123456789ABCDEFS' });
    const t = []; for (const c of cans) { for (const v of await MirijipPages.readBadges(w, [c])) if (!t.includes(v)) t.push(v); if (t.length) break; }
    return t.length && new Set(t.map(v => parseInt(v, 10))).size === 1 ? t[0] : '';
  } catch (e) { console.warn(e); return ''; } finally { if (w) w.terminate(); }
}
async function scaleFromArea(allowGuess) {
  const tbl = await readAreaTable(S.page), get = k => { const v = tbl && tbl.house.find(([n]) => n === k); return v ? v[1] : 0; };
  let ex = get('주거전용'), svc = get('서비스면적') || get('발코니계');
  if (!ex && !S.sch) { const p = await printedArea(); if (p.ex) { ex = p.ex; svc = p.svc; if (!$('hArea').value) $('hArea').value = ex; } }
  if (!ex && S.sch) { await roomNames(); const p = MirijipSchematic.printedAreas((S.words || []).filter(w => w.pass === '어두운글자')); if (p.ex) { ex = p.ex; svc = p.svc; } }
  let how = svc ? 'table' : 'area';
  if (!ex && !S.typeHint) S.typeHint = await titleType();
  if (!ex && S.typeHint) { ex = parseInt(S.typeHint, 10) + .9; svc = 0; how = 'type'; }
  if (!ex && allowGuess) {
    const names = new Set((await roomNames()).map(r => r.name)), beds = [...names].filter(n => /^침실\d/.test(n)).length || (names.has('침실') && !names.has('거실/침실') ? 2 : 0);
    ex = [26.9, 36.9, 46.9, 59.9, 84.9][Math.min(4, beds)]; svc = 0; how = 'rooms';
  }
  if (!(ex >= 12 && ex <= 200)) return null;
  const k = S.W / S.crop.w, hb = S.core ? [(S.core[0] - S.crop.x) * k, (S.core[1] - S.crop.y) * k, (S.core[2] - S.crop.x) * k, (S.core[3] - S.crop.y) * k] : houseBox(); if (!hb) return null;
  const foot = svc ? 0 : ex * (ex < 45 ? FOOT_PLAIN : FOOT_EXT);
  const guess = Math.sqrt((svc ? (ex + svc) : foot) * 1e6 / ((hb[2] - hb[0]) * (hb[3] - hb[1]) * .88));
  const A = MirijipAuto.analyze(S.plan, guess), bb = A.bb; if (!bb) return null;
  let inside = 0;
  for (let y = bb[1]; y < bb[3]; y++) for (let x = bb[0]; x < bb[2]; x++) if (!A.out[y * S.W + x]) inside++;
  let mmPlan = svc ? MirijipMeasure.areaScaleMmPerPx(ex, svc, inside, bb[2] - bb[0], bb[3] - bb[1]) : 0;
  if (!mmPlan && !svc && inside) { mmPlan = Math.sqrt(foot * 1e6 / inside); if (!sizeOk([(bb[2] - bb[0]) * mmPlan, (bb[3] - bb[1]) * mmPlan])) mmPlan = 0; }
  if (!mmPlan) return null;
  S.scaleFrom = how; S.guessArea = ex;
  return { ok: true, fromArea: true, used: 0, mmPerPx: mmPlan * S.W / S.hi.width };
}
// 방 이름: PDF 글자층에 도면 이름이 있으면 그걸 써요(그림을 읽는 것보다 정확하고 빨라요). 없으면 그림에서 읽어요.
async function roomNames() {
  if (S.names) return S.names;
  const runId = S.runId, keep = v => S.runId === runId ? S.names = v : v;   // 그만둔 읽기의 결과가 새로 고른 그림에 남지 않게
  let t = [];
  try { t = await textNames(); } catch (e) { console.warn(e); }
  if (new Set(t.map(r => r.name)).size >= 5 && t.some(r => /거실|침실/.test(r.name))) return keep(t);
  let o = []; S.words = []; try { o = await MirijipAuto.readRooms(S.hi, S.W / S.hi.width, null, { words: S.words }); } catch (e) { console.warn(e); }
  const all = t.concat(o.filter(r => !t.some(q => Math.hypot(q.x - r.x, q.y - r.y) < S.W * .04)));
  // '주방/'과 '식당'을 두 줄로 쓴 이름(서울공릉)은 한쪽만, 또는 따로따로 읽혀요. 식당이 혼자 있는 집은 없으니 '주방/식당'으로 봐요
  const eat = all.find(r => r.name === '식당'), cook = all.filter(r => /주방/.test(r.name));
  if (eat && !cook.length) eat.name = '주방/식당';
  else if (eat && cook.length === 1 && cook[0].name === '주방' && Math.abs(cook[0].x - eat.x) < S.W * .05 && Math.abs(cook[0].y - eat.y) < S.W * .07) { cook[0].name = '주방/식당'; all.splice(all.indexOf(eat), 1); }
  return keep(all);
}
async function textNames() {
  if (!S.page) return [];
  const vp = S.page.getViewport({ scale: S.srcScale }), k = S.W / S.crop.w, q = S.core || [S.crop.x, S.crop.y, S.crop.x + S.crop.w, S.crop.y + S.crop.h], out = [];
  const its = (await S.page.getTextContent()).items, used = new Set();
  for (const it of its) {
    if (used.has(it)) continue;
    // '주방/'과 '식당'을 두 줄로 나눠 쓴 이름은 이어 읽어요
    let str = it.str; if (/^\s*[가-힣]+\s*\/\s*$/.test(str)) { const h = it.height || 8, n = its.find(o => o !== it && /^\s*[가-힣]+\s*$/.test(o.str) && Math.abs(o.transform[4] + o.width / 2 - it.transform[4] - it.width / 2) < h * 1.5 && it.transform[5] - o.transform[5] > 0 && it.transform[5] - o.transform[5] < h * 2.2); if (n && MirijipAuto.exactRoom(str.trim() + n.str.trim())) { str = str.trim() + n.str.trim(); used.add(n); const i = out.findIndex(q => q.it === n); if (i >= 0) out.splice(i, 1); } }
    const name = MirijipAuto.exactRoom(str); if (!name) continue;
    const [x, y] = vp.convertToViewportPoint(it.transform[4] + it.width / 2, it.transform[5] + (it.height || 0) * .35);
    if (x > q[0] && x < q[2] && y > q[1] && y < q[3]) out.push({ name, x: (x - S.crop.x) * k, y: (y - S.crop.y) * k, conf: 100, pass: '글자층', it });
  }
  return out.map(({ it, ...r }) => r);
}
async function finishAuto() {
  const runId = S.runId, gone = () => S.runId !== runId;   // 기다리다 '직접 고르기'를 누르면 하던 일은 여기서 그만둬요
  S.busy = true; show('A'); Wait.start();
  prog(2, 'run'); await tick();
  cleanAround(true);
  let A = null; if (S.sch) try { A = MirijipSchematic.analyze(S.plan, S.mmPerPx); } catch (e) { console.warn(e); }
  if (!A) { S.sch = null; A = MirijipAuto.analyze(S.plan, S.mmPerPx); }
  // 이미지에서 직접 맞춘 축척으로 찾은 벽이 말이 안 되는 크기면(예: 0.8m × 0.9m) 결과를 만들지 않고 숫자 화면으로 돌아가요
  if (!S.page && !S.scaleAuto && !S.scaleFrom) {
    const d = wallSizeMm(A.wall, S.mmPerPx);
    if (!d || !sizeOk(d)) {
      prog(2, 'bad', '크기가 이상해요');
      S.busy = false; S.A = null; S.mmPerPx = 0; S.cal = []; S.snapped = false; if (S.pick) S.pick.cands = [];
      S.calBad = d ? `${RETRY} 고른 구간으로 재 보니 집이 약 ${m1(d[0])}m × ${m1(d[1])}m예요(보통 집은 가로·세로 3~20m). 치수 숫자를 다시 눌러 주세요.` : '고른 구간으로는 벽을 찾지 못했어요. 치수 숫자를 다시 눌러 주세요.';
      show(3); calUpdate();
      return;
    }
  }
  S.A = A; S.wall = A.wall.slice(); S.opens = A.opens.map(o => ({ ...o, rect: o.rect.slice() })); S.undo = [];
  const n = k => S.opens.filter(o => o.kind === k).length;
  prog(2, 'ok', `창문 ${n('window')} · 문 ${n('door') + n('entry')}`);
  prog(3, 'ok', A.fx.length ? `${A.fx.length}개` : '못 찾았어요');
  overlayDirty = true; draw();
  prog(4, 'run'); await tick();
  let ocr = await roomNames(); if (gone()) return;
  const place = () => { const q = S.sch ? MirijipSchematic.names(A, ocr, S.mmPerPx) : ocr; S.rooms = MirijipAuto.rooms(A, q, S.mmPerPx).map(r => ({ ...r })); if (S.sch) S.rooms.forEach(r => { if (q.some(o => o.color && o.x === r.x && o.y === r.y)) r.guessed = true; }); S.confirmed = new Set(); S.editI = null; };
  place();
  if (S.sch) try {
    // 방 이름 아래에 적힌 넓이 숫자는 그 자리만 오려서 한 번 더 읽어요
    const q = S.crop.w / S.W, mm = S.mmPerPx;
    for (const r of S.rooms) { if (r.guessed) continue; try { for (const n of await MirijipAuto.readArea(S.src, S.crop.x + (r.x - 650 / mm) * q, S.crop.y + (r.y + 100 / mm) * q, 1300 / mm * q, 620 / mm * q)) S.words.push({ t: n.t, c: n.c, pass: '넓이자리', x: (n.x - S.crop.x) / q, y: (n.y - S.crop.y) / q }); } catch (e) { console.warn(e); } }
    MirijipSchematic.areas(A, S.rooms, S.words, mm);
    // 적힌 넓이끼리 서로 맞는데 지금 크기와 2.5% 넘게 다르면(치수를 못 읽어 짐작한 경우 등) 적힌 넓이에 맞춰요
    const k = MirijipSchematic.rescale(A, S.rooms, mm), ok = k > .6 && k < 1.6, B = ok && Math.abs(k - 1) > .025 ? MirijipSchematic.analyze(S.plan, mm * k) : null;
    if (B) { S.mmPerPx = mm * k; A = S.A = B; S.wall = A.wall.slice(); S.opens = A.opens.map(o => ({ ...o, rect: o.rect.slice() })); place(); MirijipSchematic.areas(A, S.rooms, S.words, S.mmPerPx); }
    if (ok) { S.scaleFrom = ''; S.scaleAuto = true; }
    const p = MirijipSchematic.printedAreas((S.words || []).filter(w => w.pass === '어두운글자')); if (p.ex && !$('hArea').value) $('hArea').value = p.ex;
  } catch (e) { console.warn(e); }
  // 같은 방(발코니 등)을 둘로 나누던 '문'은 문이 아니었어요(autoplan joinSame): 3D 문과 넓이 계산에서 빼요
  { const fake = new Set(A.opens.filter(o => o.joins).map(o => o.rect.join())); if (fake.size) { S.opens = S.opens.filter(o => !fake.has(o.rect.join())); overlayDirty = true; } }
  // 진행 표시 개수는 최종 S.opens 기준으로 다시 써요(가짜 문을 뺀 뒤 요약과 어긋나지 않게)
  prog(2, 'ok', `창문 ${n('window')} · 문 ${n('door') + n('entry')}`);
  const table = await readAreaTable(S.page); if (gone()) return; S.table = table;
  if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.table = S.table;
  if (S.table) matchTable(S.rooms, S.table);
  if (S.table && !$('hArea').value) { const ex = S.table.house.find(([k]) => k === '주거전용'); if (ex) $('hArea').value = ex[1]; }
  prog(4, 'ok', S.rooms.length ? `${S.rooms.length}곳` : '못 읽었어요');
  if (!$('hName').value) $('hName').value = autoName();
  S.busy = false;
  // 벽 밖이나 틈새를 발코니로 짐작한 것: 바닥이 재어지지 않으면 방이 아니에요
  try { const F = MirijipMeasure.facts(buildHouse(formMeta()).house); S.rooms = S.rooms.filter((r, i) => !(r.guessed && /발코니/.test(r.name) && F.rooms[i] && F.rooms[i].areaM2 == null && F.rooms[i].group == null)); const bal = S.rooms.filter(r => /^발코니\d$/.test(r.name)); if (bal.length === 1) bal[0].name = '발코니'; } catch (e) { console.warn(e); }
  // 확인 단계 없이 바로 3D로 넘어가요. 확실하지 않은 곳은 3D 화면에 '!'로 떠서 거기서 고쳐요(js/check.js).
  if (!REVIEW && wallSizeMm(S.wall, S.mmPerPx)) {
    const li = document.createElement('li'); li.className = 'run'; li.textContent = '3D로 여는 중이에요'; $('prog').appendChild(li); Wait.step(5);
    if (await saveHouse(true)) return;
    li.remove();
  }
  Wait.stop();
  $('sum').hidden = false; $('saveMsg').className === 'msg bad' && $('saveMsg').scrollIntoView();
  summarize(); overlayDirty = true; draw();
}

// 집 이름: 파일 이름에서 앱이 붙인 말과 날짜 숫자를 떼고, 주택형을 알면 붙여요
function autoName() {
  const f = (S.fileName || '').replace(/^(TalkFile|KakaoTalk|Screenshot|IMG|image|photo|scan|document)[\s_-]*/i, '').replace(/_+/g, ' ').replace(/\.(pdf|jpe?g|png)$/i, '').trim();
  const n = /[가-힣A-Za-z]{2}/.test(f) && f.replace(/[^\d]/g, '').length < 9 ? f.slice(0, 34) : '우리 집';
  return S.typeHint && !n.includes(S.typeHint) ? n + ' ' + S.typeHint : n;
}

// 벽 덩어리의 바깥 가로·세로(mm)
function wallSizeMm(wall, mmPerPx) {
  let x0 = S.W, y0 = S.H, x1 = -1, y1 = -1;
  for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) if (wall[y * S.W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : [(x1 - x0 + 1) * mmPerPx, (y1 - y0 + 1) * mmPerPx];
}
const KIND = { tub: '욕조', toilet: '변기', basin: '세면대', counter: '주방 조리대', tall: '키 큰 장', cabinet: '수납장', shaft: '설비 공간(PS·AD)', misc: '기타 붙박이' };
// 저장할 집 데이터 만들기 (요약과 저장이 같은 계산을 써요)
function buildHouse(meta) {
  const house = MirijipAuto.toHouse({ ...S.A, wall: S.wall, opens: S.opens }, S.mmPerPx, S.rooms, meta);
  applyAreaTable(house, S.table);
  let ms = [];
  // 확장한 방: 늘어난 넓이 = 3D 벽으로 잰 방 넓이(공고 규칙) − PDF 표의 확장 전 면적.
  // 점선만 보고 깊이를 짐작하는 것보다 정확해서, 둘이 크게 다르지 않으면 이 값을 써요.
  try {
    ms = MirijipMeasure.measure(house);
    if (S.table) MirijipMeasure.joinTableRow(house, S.table.rooms, ms);
    house.rooms.forEach((r, i) => {
      const m = ms[i]; if (!m || !m.legalM2 || r.src !== 'pdf' || !r.areaM2 || !r.extM2 || m.shared || m.sharedWith != null) return;
      const e = m.legalM2 - r.areaM2;
      if (e > .2 && e < r.extM2 * 1.6 + .5 && e > r.extM2 * .35) { r.extEst = r.extM2; r.extM2 = Math.round(e * 100) / 100; }
    });
  } catch (e) { console.warn(e); }
  // 3D 화면에 '!'로 띄울 곳을 집 데이터에 함께 적어 둬요
  try {
    const F = MirijipMeasure.facts(house, ms.length ? ms : undefined), C = MirijipConfirm.checks(house.rooms.map((r, i) => ({ name: r.name, posMm: r.posMm, guessed: !!(S.rooms[i] && S.rooms[i].guessed) })), F, MirijipMeasure.roomIssues(house, F), S.scaleFrom, house.fixtures);
    if (S.sch && S.rooms.some(r => r.printed && r.fromPdf)) house.areaFrom = 'plan';   // 넓이가 면적 표가 아니라 도면 방 이름 아래에 적힌 값이에요
    house.rooms.forEach((r, i) => { if (C.rooms[i].length) r.check = C.rooms[i]; });
    if (C.whole.length) house.check = C.whole;
    if (S.scaleFrom) house.guessArea = S.guessArea;   // 집 크기를 맞출 때 쓴 전용면적: 3D에서 면적을 고치면 이 값과 견줘 다시 맞춰요
  } catch (e) { console.warn(e); }
  return { house, ms };
}
const formMeta = () => ({ name: $('hName').value.trim(), complex: $('hComplex').value.trim(), ceilingM: +$('hCeil').value || 2.3, areaM2: parseFloat($('hArea').value) || null });

// ---------- 결과 믿을 만한지 솔직하게 알려주기 ----------
// 틀린 결과로 가구를 놓지 않게, 의심스러운 점을 모아 보여줘요. 하나라도 있으면 '불안' 판정이에요.
function assess(house, ms) {
  const out = [], rooms = house.rooms || [];
  if (!S.scaleAuto && !S.scaleFrom) out.push('도면 치수를 자동으로 읽지 못해서, 직접 알려 주신 숫자로 크기를 맞췄어요. 누른 치수선과 숫자가 맞는지 확인해 주세요.');
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  (house.walls || []).forEach(w => { x0 = Math.min(x0, w[0]); y0 = Math.min(y0, w[1]); x1 = Math.max(x1, w[2]); y1 = Math.max(y1, w[3]); });
  const W = (x1 - x0) / 1000, H = (y1 - y0) / 1000;
  if (!(W > 0 && H > 0)) out.push('벽을 거의 찾지 못했어요.');
  else if (W < 3 || W > 20 || H < 3 || H > 20) out.push(`집 크기가 ${W.toFixed(1)}m × ${H.toFixed(1)}m로, 보통 집 크기(가로·세로 3~20m)를 벗어나요. 집 부분이나 크기 맞춤이 잘못됐을 수 있어요.`);
  else if (W * H > 200 || W * H < 15) out.push(`집 바깥 크기가 약 ${Math.round(W * H)}㎡로 보통 집보다 너무 ${W * H > 200 ? '넓어요' : '좁아요'}. 크기 맞춤이 잘못됐을 수 있어요.`);
  if (!rooms.length) out.push('방 이름을 하나도 읽지 못했어요.');
  else {
    const noName = rooms.filter(r => /^방\s*\d*$/.test(r.name));
    if (noName.length) out.push(`이름을 읽지 못한 방이 ${noName.length}곳 있어요('방'으로 표시). 어느 방인지 확인해 주세요.`);
    const cnt = {}; rooms.forEach(r => { if (!/^방\s*\d*$/.test(r.name)) cnt[r.name] = (cnt[r.name] || 0) + 1; });
    const dup = Object.keys(cnt).filter(k => cnt[k] > 1);
    if (dup.length) out.push(`같은 이름의 방이 두 번 이상 나왔어요: ${dup.join(', ')}. 방 사이 벽이나 이름을 잘못 읽었을 수 있어요.`);
    if (!rooms.some(r => /욕실|화장실/.test(r.name))) out.push('욕실을 찾지 못했어요.');
    if (!rooms.some(r => /거실|침실|안방/.test(r.name))) out.push('거실이나 침실을 찾지 못했어요.');
    else if (!rooms.some(r => /거실/.test(r.name))) out.push('거실을 찾지 못했어요. 거실이 다른 방과 하나로 합쳐졌을 수 있어요.');
    // 실외기실·발코니는 도면에서 바깥으로 트여 그려지는 일이 많아서(환기 창살) 빼고 봐요
    const open = rooms.filter((r, i) => ms.length && !ms[i] && !/실외기|발코니|복도/.test(r.name));
    if (open.length) out.push(`벽으로 닫히지 않은 것 같은 곳이 있어요: ${open.map(r => r.name).join(', ')}. 벽이나 창문을 놓쳤을 수 있어요.`);
  }
  // 방 하나가 틀어진 경우(현관·욕실이 거실만큼 크게, 한 변이 집 전체만큼, 같은 바닥에 침실·욕실이 섞임): js/measure.js roomIssues
  // 집 크기부터 틀렸으면 방 기준도 다 틀리니, 집 크기가 정상일 때만 봐요
  if (W >= 3 && W <= 20 && H >= 3 && H <= 20 && ms.length) { try { out.push(...MirijipMeasure.roomIssues(house, MirijipMeasure.facts(house, ms))); } catch (e) { console.warn(e); } }
  return { W, H, issues: out };
}


// ---------- 확인 UI: 문제 방만 표시하고 탭해 빠르게 고치기 ----------
const NAME_CHIPS=['거실','주방/식당','침실1','침실2','침실3','욕실1','욕실2','현관','드레스룸','다용도실','발코니','알파룸'];
function renderConfirm(){
  const box=$('confirmBox'); if(!box) return;
  box.hidden=!S.problems.length;
  if(!S.problems.length){ $('roomEdit').hidden=true; return; }
  const left=S.problems.filter(x=>!S.confirmed.has(x.i)).length;
  $('confirmTitle').textContent=left?`⚠️ 확인할 방 ${left}곳`:'✓ 확인 완료';
  const chips=$('confirmChips'); chips.innerHTML='';
  S.problems.forEach(x=>{const b=document.createElement('button');b.type='button';b.textContent=(S.confirmed.has(x.i)?'✓ ':'')+S.rooms[x.i].name;b.className=S.confirmed.has(x.i)?'done':'';b.setAttribute('aria-pressed',S.editI===x.i);b.onclick=()=>openRoomEdit(x.i);chips.appendChild(b);});
}
function openRoomEdit(i){
  S.editI=i; const r=S.rooms[i], f=S.facts&&S.facts.rooms[i], prob=S.problems.find(x=>x.i===i);
  $('roomEdit').hidden=false; $('roomEditTitle').textContent=r.name+' 확인'; $('roomEditWhy').textContent=prob?prob.why.join(' · '):'';
  $('editName').value=/^방\s*\d*$/.test(r.name)?'':r.name;
  $('editW').value=f&&f.x?(f.x.len/1000).toFixed(2):''; $('editD').value=f&&f.y?(f.y.len/1000).toFixed(2):'';
  const nc=$('nameChips'); nc.innerHTML='';
  NAME_CHIPS.forEach(n=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.onclick=()=>{$('editName').value=n;};nc.appendChild(b);});
  editArea(); renderConfirm(); draw();
  $('roomEdit').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function editArea(){ const a=MirijipConfirm.areaFromDims(+$('editW').value,+$('editD').value); $('editArea').textContent=a?`넓이는 약 ${a.toFixed(2)}㎡로 저장돼요.`:'가로·세로를 넣으면 넓이를 계산해요.'; }
['editW','editD'].forEach(id=>$(id).addEventListener('input',editArea));
function finishEdit(save){
  const i=S.editI; if(i==null) return; const r=S.rooms[i];
  if(save){
    const name=$('editName').value.trim(); if(name){r.name=name; r.guessed=false;}
    const a=MirijipConfirm.areaFromDims(+$('editW').value,+$('editD').value);
    if(a){r.area=a; r.fromPdf=false; r.ext=0; r.widthMm=Math.round(+$('editW').value*1000);}
  }
  S.confirmed.add(i); S.editI=null; $('roomEdit').hidden=true; summarize(); draw();
}
$('editSave').onclick=()=>finishEdit(true);
$('editOk').onclick=()=>finishEdit(false);
$('confirmAll').onclick=()=>{S.problems.forEach(x=>S.confirmed.add(x.i)); S.editI=null; $('roomEdit').hidden=true; summarize(); draw();};

function summarize() {
  if (!S.A) return;
  let built; try { built = buildHouse(formMeta()); } catch (e) { console.warn(e); }
  const house = built && built.house, ms = (built && built.ms) || [];
  const A = house ? assess(house, ms) : { W: 0, H: 0, issues: ['결과를 확인하지 못했어요.'] };
  S.risky = A.issues.length > 0;
  try { S.facts = house ? MirijipMeasure.facts(house, ms.length ? ms : undefined) : null; } catch(e){ S.facts=null; }
  S.problems = window.MirijipConfirm ? MirijipConfirm.problemRooms(S.rooms, S.facts && S.facts.rooms, A.issues) : [];
  S.gate = window.MirijipConfirm ? MirijipConfirm.gate(A.issues, S.problems, S.problems.filter(x=>S.confirmed.has(x.i)).length) : {level:'ok'};
  renderConfirm();
  const head = $('sumHead');
  const leftRooms = S.problems.filter(x=>!S.confirmed.has(x.i)).length;
  if (S.risky) {
    head.className = 'msg warn'; head.textContent = '인식이 불안한 부분이 있어요. 평면도와 맞는지 꼭 확인해 주세요.';
  } else if (leftRooms > 0) {
    head.className = 'msg warn'; head.textContent = `거의 다 만들었어요. 집 크기는 약 ${A.W.toFixed(1)}m × ${A.H.toFixed(1)}m예요. 아래 방 ${leftRooms}곳만 확인해 주세요.`;
  } else {
    head.className = 'msg ok'; head.textContent = `다 만들었어요! 집 크기는 약 ${A.W.toFixed(1)}m × ${A.H.toFixed(1)}m예요.`;
  }
  const rl = $('riskList'); rl.innerHTML = '';
  A.issues.forEach(t => { const li = document.createElement('li'); li.textContent = t; rl.appendChild(li); });
  $('sumRisk').hidden = !S.risky;
  const left = S.problems.filter(x=>!S.confirmed.has(x.i)).length;
  $('goBtn').hidden = S.risky; $('escape').hidden = !S.risky;
  $('goBtn').disabled = left>0; $('escGo').disabled = left>0;
  $('goBtn').textContent = left ? `확인할 방 ${left}곳 남았어요` : '3D로 보기';
  $('escGo').textContent = left ? `확인할 방 ${left}곳 남았어요` : (S.gate.level==='block' ? '크기가 틀릴 수 있어도 진행하기' : '그래도 3D로 진행하기');
  const n = kd => S.opens.filter(o => o.kind === kd).length;
  // 요약을 그릴 때마다 진행 표시도 같은 개수로 맞춰요(어느 경로로 S.opens가 바뀌어도 두 숫자가 어긋나지 않게)
  prog(2, 'ok', `창문 ${n('window')} · 문 ${n('door') + n('entry')}`);
  const cnt = {}; (house ? house.fixtures : S.A.fx).forEach(f => { cnt[f.kind] = (cnt[f.kind] || 0) + 1; });   // 걸러낸 뒤 실제 집에 들어가는 설비만 세요
  const fx = Object.keys(KIND).filter(kd => cnt[kd]).map(kd => KIND[kd] + (cnt[kd] > 1 ? ' ' + cnt[kd] : '')).join(', ');
  const rows = [
    ...(S.risky && A.W > 0 ? [['집 크기', `약 ${A.W.toFixed(1)}m × ${A.H.toFixed(1)}m`]] : []),
    ['창문', n('window') + '개'], ['문', n('door') + n('entry') + '개'],
    ['붙박이 설비', fx || '찾지 못했어요'],
    ...(S.table ? [['PDF 면적 표', `방 ${S.rooms.filter(r => r.fromPdf).length}곳 면적을 표에서 가져왔어요`]] : []),
    ['방', S.rooms.length ? S.rooms.length + '곳' : '이름을 읽지 못했어요']
  ];
  const ul = $('sumList'); ul.innerHTML = '';
  rows.forEach(([a, b]) => { const li = document.createElement('li'), s = document.createElement('span'), t = document.createElement('span'); s.textContent = a; t.textContent = b; t.style.textAlign = 'right'; li.append(s, t); ul.appendChild(li); });
  // 방마다 넓이와 안쪽 가로×세로: 3D 표·이름표·전체 치수와 같은 계산(js/measure.js facts)이에요
  if (house) {
    let F = null; try { F = MirijipMeasure.facts(house, ms.length ? ms : undefined); } catch (e) { console.warn(e); }
    const m2 = v => (v / 1000).toFixed(2), done = new Set();
    const add = (name, txt, cls) => { const li = document.createElement('li'), s = document.createElement('span'), t = document.createElement('span'); li.className = 'sub' + (cls ? ' ' + cls : ''); s.textContent = name; t.textContent = txt; t.style.textAlign = 'right'; li.append(s, t); ul.appendChild(li); };
    if (F) {
      add('방 숫자 기준', '벽 안쪽(가구 놓는 크기)', 'kijun');
      F.rooms.forEach(f => {
        const g = f.group != null ? F.groups[f.group] : null;
        if (g) { if (done.has(g.id)) return; done.add(g.id); }
        const x = g ? g.x : f.x, y = g ? g.y : f.y, a = g ? g.areaM2 : f.areaM2;
        const dim = x && y ? `${g ? '가장 긴 곳 ' : f.open ? '이어진 곳까지 ' : '안쪽 '}${m2(x.len)} × ${m2(y.len)}m` : '가로·세로를 재지 못했어요';
        const ar = a != null ? ` · ${a.toFixed(2)}㎡` : g ? '' : f.inside != null ? ` · 넓이는 ${F.rooms[f.inside].name}에 포함` : ' · 넓이를 재지 못했어요';
        add(g ? g.names.join('·') + ' (벽 없이 이어진 공간)' : f.name, dim + ar);
      });
    }
  }
}

// ---------- 숫자를 못 읽었을 때: 직접 축척 ----------
const calMm = $('calMm');
calMm.addEventListener('input', calUpdate);
function calUpdate() {
  if (!S.page) return calUpdateImg();
  const mm = +calMm.value, m = $('s3msg');
  S.mmPerPx = 0;
  if (S.cal.length < 2) { m.className = 'msg'; m.textContent = S.cal.length ? '두 번째 끝 눈금을 눌러주세요.' : '치수 숫자 하나를 눌러주세요.'; }
  else if (!(mm >= 100)) { m.className = 'msg'; m.textContent = (S.snapped ? '파란 선이 그 숫자의 구간이에요. ' : '') + '그 숫자(mm)를 입력해주세요.'; }
  else {
    const px = Math.hypot(S.cal[1][0] - S.cal[0][0], S.cal[1][1] - S.cal[0][1]);
    if (mm >= 100 && px > 5) {
      S.mmPerPx = mm / px; m.className = 'msg ok';
      m.textContent = `그림 전체 크기는 약 ${m1(S.W * S.mmPerPx)}m × ${m1(S.H * S.mmPerPx)}m예요.`;
    } else { m.className = 'msg'; m.textContent = '길이(mm)를 입력해주세요.'; }
  }
  $('s3next').disabled = !S.mmPerPx;
  draw();
}
$('s3next').onclick = () => { S.scaleAuto = false; prog(1, 'ok', '직접 맞춤'); const id = S.runId; finishAuto().catch(e => madeError(e, () => S.runId === id)); };

// ---------- 이미지: 숫자를 눌러 고른 구간을 확인받고, 말이 안 되는 크기는 막아요 ----------
// (PDF는 위 calUpdate 그대로예요)
const HOUSE_MIN = 3000, HOUSE_MAX = 20000;   // 집 가로·세로가 이 범위(mm) 밖이면 구간을 잘못 고른 것으로 봐요 (assess와 같은 기준)
const DIR_KO = { h: '가로', v: '세로' };
const RETRY = '구간을 잘못 골랐을 수 있어요. 파란 선이 숫자 구간과 맞는지 확인해 주세요.';
// 이 축척이면 집(벽 덩어리)이 몇 mm × 몇 mm가 되는지: '벽 찾기'(analyze)와 같은 방법·같은 값으로 미리 재요
function houseSizeMm(mmPerPx) {
  if (!mmPerPx || !S.plan) return null;
  const key = mmPerPx.toFixed(5);
  if (S.hb && S.hb.key === key) return S.hb.d;
  let d = null;
  try {
    if (!S.planP) S.planP = MirijipAuto.pixels(S.plan);
    d = wallSizeMm(MirijipAuto.walls(S.planP, 60, 7, Math.round(2500 / mmPerPx), Math.round(600 / mmPerPx)), mmPerPx);
  } catch (e) { console.warn(e); }
  S.hb = { key, d }; return d;
}
const sizeOk = d => d[0] >= HOUSE_MIN && d[0] <= HOUSE_MAX && d[1] >= HOUSE_MIN && d[1] <= HOUSE_MAX;
function calUpdateImg() {
  const mm = +calMm.value, m = $('s3msg'), P = S.pick;
  S.mmPerPx = 0;
  const say = (cls, html) => { m.className = 'msg' + (cls ? ' ' + cls : ''); m.innerHTML = html; };
  if (S.calBad && S.cal.length < 2) say('bad', S.calBad);
  else if (S.manual && S.cal.length < 2) say('', S.cal.length ? '이제 <b>반대쪽 끝 눈금</b>을 눌러 주세요.' : '숫자 구간의 <b>한쪽 끝 눈금</b>을 눌러 주세요. (두 점 직접 찍기)');
  else if (!S.manual && S.cal.length < 2) {
    if (!P) say('', '치수 숫자 하나를 눌러 주세요.');
    else if (!P.text) say('bad', '누른 곳에서 치수 숫자를 찾지 못했어요. 숫자 글자 <b>한가운데</b>를 다시 눌러 주세요. 숫자가 작아 잘 안 눌리면 <b>두 점 직접 찍기</b>로 양 끝 눈금을 차례로 누르세요.');
    else if (!P.cands.length) say('bad', `숫자는 찾았지만 그 숫자 양옆의 끝 눈금을 찾지 못했어요. 다른 치수 숫자를 누르거나 <b>두 점 직접 찍기</b>를 써 주세요.`);
    else say('warn', `어느 구간인지 확실하지 않아서 정하지 않았어요. 점선 후보 중 <b>누른 숫자의 양 끝 눈금을 잇는 것</b>을 아래에서 골라 주세요. 맞는 것이 없으면 다른 숫자를 눌러 주세요.`);
  } else {
    const px = Math.hypot(S.cal[1][0] - S.cal[0][0], S.cal[1][1] - S.cal[0][1]);
    const what = S.snapped && P && P.cands[P.i] ? `파란 선으로 표시한 ${DIR_KO[P.cands[P.i].dir]} 구간` : '파란 선으로 이은 구간';
    if (!(mm >= 100) || px <= 5) say('', `${what}이 누른 숫자 양옆의 끝 눈금까지인지 확인하고, 그 숫자(mm)를 입력해 주세요.`);
    else {
      const k = mm / px, d = houseSizeMm(k);
      if (d && !sizeOk(d)) {
        say('bad', `${RETRY} 이대로면 집이 약 ${m1(d[0])}m × ${m1(d[1])}m가 돼요(보통 집은 가로·세로 3~20m). 입력한 ${fmt(mm)}mm가 도면 숫자와 같은지도 봐 주세요. 숫자를 다시 누르거나 <b>두 점 직접 찍기</b>를 써 주세요.`);
      } else {
        S.mmPerPx = k;
        say('ok', `${what}이 ${fmt(mm)}mm인가요? 맞으면 <b>계속 만들기</b>를 눌러 주세요.` + (d ? ` 집 크기는 약 ${m1(d[0])}m × ${m1(d[1])}m가 돼요.` : ''));
      }
    }
  }
  renderPick();
  $('s3next').disabled = !S.mmPerPx;
  draw();
}
// 구간 고르기 버튼: 후보가 여러 개면 후보마다, 고른 뒤에는 '구간 바꾸기'. 언제나 '두 점 직접 찍기'.
function renderPick() {
  const box = $('s3pick'), P = S.pick; box.innerHTML = '';
  if (S.page) { box.hidden = true; return; }
  const add = (text, on, pressed) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = text; if (pressed != null) b.setAttribute('aria-pressed', pressed); b.onclick = on; box.appendChild(b); };
  if (P && P.cands.length && !S.manual) {
    if (S.cal.length < 2) P.cands.forEach((c, i) => add(`${'①②'[i]} ${DIR_KO[c.dir]} 구간 쓰기`, () => usePick(i)));
    else if (P.cands.length > 1) add('구간 바꾸기', () => usePick((P.i + 1) % P.cands.length));
  }
  add(S.manual ? '숫자 눌러 자동으로 찾기' : '두 점 직접 찍기', () => { S.manual = !S.manual; S.cal = []; S.snapped = false; S.calBad = ''; if (S.manual) S.pick = null; calUpdate(); }, S.manual);
  box.hidden = false;
}
function usePick(i) {
  const P = S.pick; if (!P || !P.cands[i]) return;
  P.i = i; S.cal = P.cands[i].pts.map(q => q.slice()); S.snapped = true; S.calBad = '';
  // 읽어 둔 숫자가 있으면 미리 채워서 '이 구간이 ○○mm인가요?' 확인이 바로 나오게 해요.
  // 이용자가 직접 고친 숫자는 건드리지 않아요(자동으로 채운 값일 때만 바꿔요).
  if (P.mm && (!calMm.value || +calMm.value === S.autoMm)) { calMm.value = P.mm; S.autoMm = P.mm; }
  calUpdate(); calMm.focus();
}
// 숫자 확인 화면에서 그림을 눌렀을 때 (이미지)
function s3TapImg(b) {
  S.calBad = '';
  if (S.manual) { if (S.cal.length >= 2) S.cal = []; S.cal.push(b); S.snapped = false; calUpdate(); return; }
  let r = { cands: [], text: null, sure: false, dir: null }, rawText = null;
  try {
    if (!S.hiP) S.hiP = MirijipAuto.pixels(S.hi);
    const k = S.hi.width / S.W;
    r = MirijipAuto.snapPick(S.hiP, b[0] * k, b[1] * k, IMG_TICK);
    rawText = r.text;
    r.cands = r.cands.map(c => ({ dir: c.dir, pts: c.pts.map(q => [q[0] / k, q[1] / k]) }));
    if (r.text) r.text = r.text.map(v => v / k);
  } catch (e) { console.warn(e); }
  S.pick = { ...r, i: 0, mm: 0 };
  if (window.MIRIJIP_DEBUG) window.MIRIJIP_DEBUG.pick = S.pick;
  if (r.sure) usePick(0);
  else { S.cal = []; S.snapped = false; calUpdate(); }
  // 누른 숫자 자체를 읽어 미리 채워요. 예전엔 빈 입력칸에 직접 넣어야 확인 문구가 나왔어요.
  // 읽는 동안 다른 숫자를 누르면 늦게 온 결과는 버려요.
  if (rawText && r.cands.length) {
    const pick = S.pick;
    if (!calMm.value) calMm.placeholder = '숫자 읽는 중…';
    MirijipAuto.readDimNumber(S.hi, rawText).then(mm => {
      calMm.placeholder = '예: 3800';
      if (!mm || S.pick !== pick) return;
      pick.mm = mm;
      if (S.cal.length === 2 && S.snapped && (!calMm.value || +calMm.value === S.autoMm)) { calMm.value = mm; S.autoMm = mm; calUpdate(); }
    }).catch(e => { calMm.placeholder = '예: 3800'; console.warn(e); });
  }
}

// ---------- PDF 글자 층에서 면적 표 읽기 ----------
// 분양 팸플릿 PDF에는 '실별면적' 표가 글자로 들어 있는 경우가 많아요. 그림을 읽는 것보다 정확해요.
const HOUSE_KEYS = ['주거전용', '주거공용', '기타공용', '주차장', '지하주차장', '계약면적', '발코니계', '초과발코니', '발코니초과면적', '서비스면적'];
const normName = t => t.replace(/\s+/g, '').replace(/[·∙ㆍ]/g, '/');
async function readAreaTable(page) {
  if (!page) return null;
  let tc; try { tc = await page.getTextContent(); } catch (e) { return null; }
  const items = tc.items.filter(it => it.str && it.str.trim()).map(it => ({ s: it.str.trim(), x: it.transform[4], y: it.transform[5] }));
  items.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    // 같은 줄: 줄 안의 어느 글자와든 높이 차이가 2pt 안이면 (숫자와 한글 글꼴의 기준선이 조금 달라요)
    const ln = lines.find(l => l.items.some(i => Math.abs(i.y - it.y) < 2));
    if (ln) ln.items.push(it); else lines.push({ y: it.y, items: [it] });
  }
  const rooms = {}, house = [], sums = []; let hasService = false;
  for (const ln of lines) {
    ln.items.sort((a, b) => a.x - b.x);
    const toks = ln.items.flatMap(it => it.s.split(/\s+/));
    let name = '', skip = false;
    for (const t of toks) {
      const num = /^\d{1,3}(,\d{3})*\.\d{1,4}(㎡|m2)?$/.test(t);
      if (num) {
        if (name && !skip) {
          let k = normName(name); const v = parseFloat(t.replace(/,/g, ''));
          { const m = /^.{3,}?(욕실\d?|현관|발코니\d?|침실\d?)$/.exec(k); if (m && !/[\/·]/.test(k) && !HOUSE_KEYS.includes(k) && /도어|손잡이|시설/.test(k)) k = m[1]; }   // 옆 설명 글('욕실 포켓도어')이 같은 줄에 붙은 것
          if (k === '전용면적') k = '주거전용'; else if (/공용면적$/.test(k)) k = k.replace(/면적$/, '');   // 서울공릉은 '전용면적·주거공용면적'으로 적어요
          if (HOUSE_KEYS.includes(k)) house.push([k, v]);
          else if (k === '합계' || k === '계') sums.push(v);
          else if (v > 0 && v < 80 && !(k in rooms)) rooms[k] = v;
          skip = true;
        }
        name = '';
      } else if (/면적$|^구분$|^세대$|^서비스$/.test(t)) { if (t === '서비스면적' || t === '서비스') hasService = true; name = ''; skip = false; }
      else if (/^[가-힣/·]+\d?$/.test(t) || (/^\d$/.test(t) && name)) { if (skip) { skip = false; } name += t; }
      else { name = ''; skip = false; }
    }
  }
  // 서비스면적 합계는 '합계' 줄로만 나와요(예: 인천가정2 74A 합계 35.71㎡). 실별 합계(=주거전용)와 구분해 넣어요.
  if (hasService && !house.some(([k]) => k === '서비스면적')) {
    const ex = house.find(([k]) => k === '주거전용');
    const svc = ex && typeof MirijipMeasure !== 'undefined' ? MirijipMeasure.serviceFromSums(ex[1], sums) : 0;
    if (svc) house.push(['서비스면적', svc]);
  }
  return Object.keys(rooms).length || house.length ? { rooms, house } : null;
}

// PDF 면적 표와 방을 맞춰요. 이름을 읽은 방은 이름으로, 이름을 못 읽은 방(방 1, 욕실 등)은
// 표에서 아직 안 쓴 이름 중 확장 전 넓이가 가장 비슷한 것(20% 안)으로 이름과 면적을 채워요.
function matchTable(rooms, tbl) {
  const used = new Set();
  for (const r of rooms) { const k = normName(r.name), v = tbl.rooms[k]; if (v) { r.geoArea = r.area; r.area = v; r.fromPdf = true; used.add(k); } }
  // 번호만 못 읽은 방(침실)이 하나, 표에 남은 같은 이름 번호(침실3)가 하나면 그 번호로 확정해요
  for (const base of ['침실', '욕실']) {
    const un = rooms.filter(r => r.name === base && !r.fromPdf && r.area);
    const keys = Object.keys(tbl.rooms).filter(k => !used.has(k) && new RegExp('^' + base + '\\d$').test(k));
    if (un.length === 1 && keys.length === 1) { const r = un[0]; r.geoArea = r.area; r.name = keys[0]; r.area = tbl.rooms[keys[0]]; r.fromPdf = true; r.byArea = true; used.add(keys[0]); }
  }
  const left = Object.entries(tbl.rooms).filter(([k]) => !used.has(k) && !/발코니|합계|^계$|^기타/.test(k));   // '기타'는 방 이름이 아니라서 넓이로 붙이지 않아요
  const pairs = [];
  for (const r of rooms) {
    if (r.fromPdf || !r.area) continue;
    // 이름 없는 방(짐작)과, 번호만 못 읽은 방(침실→침실3)만 표 이름으로 채워요
    if (!r.guessed && !left.some(([k]) => k.startsWith(r.name) && k !== r.name)) continue;
    const pre = r.area - (r.ext || 0);
    for (const [k, v] of left) {
      if (!r.guessed && !k.startsWith(r.name)) continue;
      if (/^욕실/.test(r.name) !== /^욕실/.test(k)) continue;   // 욕실은 욕실끼리만
      const e = Math.abs(pre / v - 1); if (e < .2) pairs.push({ r, k, v, e });
    }
  }
  pairs.sort((a, b) => a.e - b.e);
  for (const p of pairs) {
    if (used.has(p.k) || p.r.fromPdf) continue;
    used.add(p.k); p.r.geoArea = p.r.area; p.r.name = p.k; p.r.area = p.v; p.r.fromPdf = true; p.r.byArea = true;
  }
}
function applyAreaTable(house, tbl) {
  if (!tbl) return 0;
  let n = 0;
  for (const r of house.rooms) {
    const v = tbl.rooms[normName(r.name)];
    if (v) { r.areaM2 = v; n++; }
  }
  if (tbl.house.length) house.areas = tbl.house.map(([k, v]) => [k, String(v)]);
  const ex = tbl.house.find(([k]) => k === '주거전용');
  if (ex && !house.exclusiveAreaM2) house.exclusiveAreaM2 = ex[1];
  if (n) house.note += ' 방 면적은 PDF에 적힌 실별면적 표 값이에요.';
  return n;
}

// ---------- 저장하고 3D로 보기 ----------
$('toEdit').onclick = () => show(4);
$('saveForm').onsubmit = e => { e.preventDefault(); saveHouse(); };
async function saveHouse(wait) {
  const m = $('saveMsg');
  try {
    m.className = 'msg'; m.textContent = '저장하는 중이에요…';
    const { house } = buildHouse(formMeta());
    const [x0, y0, x1, y1] = house.floor.cropPx;
    const fl = document.createElement('canvas'); fl.width = x1 - x0; fl.height = y1 - y0;
    fl.getContext('2d').drawImage(S.plan, x0, y0, fl.width, fl.height, 0, 0, fl.width, fl.height);
    const blob = await new Promise(res => fl.toBlob(res, 'image/jpeg', .88));
    const id = MirijipStore.newId();
    await MirijipStore.save({ id, created: Date.now(), house, image: blob });
    if (typeof mjT === 'function') mjT('create_done');
    if (wait) { clearTimeout(slowTimer); $('slowNote').hidden = true; await Wait.finish(); }
    location.href = 'viewer.html?local=' + id + '&fresh=1'; return true;
  } catch (err) {
    console.error(err); m.className = 'msg bad';
    m.textContent = '이 브라우저에 저장하지 못했어요. 사생활 보호 모드라면 일반 창에서 다시 해보세요.'; return false;
  }
}

// ---------- 결과 확인: 원본과 겹쳐 보기 · 불안할 때 고르는 길 ----------
let flipT = null;
function setCmp(m) {
  S.cmp = m;
  document.querySelectorAll('#cmpBar [data-cmp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cmp === m));
  $('cmpA').disabled = m !== 'mix'; draw();
}
function stopFlip() { if (flipT) { clearInterval(flipT); flipT = null; $('cmpFlip').setAttribute('aria-pressed', false); $('cmpFlip').textContent = '▶ 번갈아 보기'; } }
document.querySelectorAll('#cmpBar [data-cmp]').forEach(b => b.onclick = () => { stopFlip(); setCmp(b.dataset.cmp); });
$('cmpA').oninput = e => { S.cmpA = +e.target.value / 100; if (S.cmp !== 'mix') setCmp('mix'); else draw(); };
$('cmpFlip').onclick = () => {
  if (flipT) { stopFlip(); setCmp('mix'); return; }
  $('cmpFlip').setAttribute('aria-pressed', true); $('cmpFlip').textContent = '■ 멈추기';
  setCmp('orig'); flipT = setInterval(() => { if (S.view !== 'A') return stopFlip(); setCmp(S.cmp === 'orig' ? 'res' : 'orig'); }, 900);
};
$('escPdf').onclick = () => { stopFlip(); show(1); $('file').click(); };
$('escArea').onclick = () => { stopFlip(); show(2); };

// ---------- 직접 고치기: 벽 ----------
function paintRect(r, v) {
  S.undo.push({ wall: S.wall.slice(), opens: S.opens.slice() }); if (S.undo.length > 30) S.undo.shift();
  const x0 = Math.max(0, Math.round(r.x)), y0 = Math.max(0, Math.round(r.y));
  const x1 = Math.min(S.W, Math.round(r.x + r.w)), y1 = Math.min(S.H, Math.round(r.y + r.h));
  for (let y = y0; y < y1; y++) S.wall.fill(v, y * S.W + x0, y * S.W + x1);
  if (v === 1) S.opens = S.opens.filter(o => !(o.rect[0] < x1 && o.rect[2] > x0 && o.rect[1] < y1 && o.rect[3] > y0));
  overlayDirty = true;
}
$('undo').onclick = () => { const u = S.undo.pop(); if (u) { S.wall = u.wall; S.opens = u.opens; overlayDirty = true; draw(); } };
document.querySelectorAll('#s4 .tool').forEach(b => b.onclick = () => { S.tool4 = b.dataset.tool; document.querySelectorAll('#s4 .tool').forEach(x => x.setAttribute('aria-pressed', x === b)); });

// ---------- 직접 고치기: 창문과 방 이름 ----------
document.querySelectorAll('#s5 .tool').forEach(b => b.onclick = () => {
  S.tool5 = b.dataset.tool; document.querySelectorAll('#s5 .tool').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('s5tip').textContent = S.tool5 === 'window' ? '창문 자리(벽이 끊긴 곳)를 드래그로 감싸면 유리창이 생겨요.' : '방 한가운데를 누르고 이름을 적어주세요.';
});
$('roomForm').onsubmit = e => {
  e.preventDefault(); if (!S.pendingRoom) return;
  const [x, y] = S.pendingRoom, A = S.A;
  const area = MirijipAuto.roomArea(A.P, S.wall, A.out, S.opens, A.fx, x, y, S.mmPerPx);
  S.rooms.push({ name: $('roomName').value.trim(), x, y, area: area && area < 80 ? area : null });
  S.pendingRoom = null; $('roomForm').hidden = true; renderMarks(); draw();
};
$('roomCancel').onclick = () => { S.pendingRoom = null; $('roomForm').hidden = true; draw(); };
function renderMarks() {
  const ul = $('marks'); ul.innerHTML = '';
  S.rooms.forEach(r => addLi(r.name + (r.area ? ` · ${r.area.toFixed(1)}㎡` : ''), () => S.rooms.splice(S.rooms.indexOf(r), 1)));
  S.opens.filter(o => o.kind === 'window').forEach((o, i) => addLi(`창문 ${i + 1} (폭 약 ${fmt(o.lenMm)}mm)`, () => S.opens.splice(S.opens.indexOf(o), 1)));
  function addLi(text, del) {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button');
    s.textContent = text; b.type = 'button'; b.textContent = '삭제'; b.onclick = () => { del(); overlayDirty = true; renderMarks(); draw(); };
    li.append(s, b); ul.appendChild(li);
  }
}

// ---------- 그림판 ----------
const overlay = document.createElement('canvas'); let overlayDirty = true;
const OPEN_COL = { window: 'rgba(30,120,240,.6)', door: 'rgba(245,140,0,.7)', entry: 'rgba(245,140,0,.7)' };
function buildOverlay() {
  overlay.width = S.W; overlay.height = S.H;
  const o = overlay.getContext('2d'), img = o.createImageData(S.W, S.H), d = img.data;
  for (let i = 0; i < S.wall.length; i++) if (S.wall[i]) { d[i * 4] = 230; d[i * 4 + 1] = 40; d[i * 4 + 2] = 40; d[i * 4 + 3] = 150; }
  o.putImageData(img, 0, 0);
  for (const op of S.opens) { o.fillStyle = OPEN_COL[op.kind] || OPEN_COL.door; o.fillRect(op.rect[0], op.rect[1], op.rect[2] - op.rect[0], op.rect[3] - op.rect[1]); }
  o.fillStyle = 'rgba(128,40,220,.35)'; o.strokeStyle = 'rgba(110,20,200,.9)'; o.lineWidth = 2;
  for (const f of S.A.fx) for (const p of f.parts) { o.fillRect(p[0], p[1], p[2] - p[0], p[3] - p[1]); o.strokeRect(p[0], p[1], p[2] - p[0], p[3] - p[1]); }
  overlayDirty = false;
}
let drag = null;
const shownImage = () => S.view === '2' || (S.view === '3' && S.s3whole) ? S.src : (S.view === '1' ? null : S.plan);
function fit() {
  const img = shownImage(); if (!img) return;
  const bw = stage.clientWidth - 32, bh = stage.clientHeight - 32, s = Math.min(bw / img.width, bh / img.height);
  cv.style.width = Math.floor(img.width * s) + 'px'; cv.style.height = Math.floor(img.height * s) + 'px';
}
new ResizeObserver(fit).observe(stage);
function draw() {
  const img = shownImage();
  if (!img) { if (S.view === '1' && S.src) { cv.width = 0; } return; }
  if (cv.width !== img.width || cv.height !== img.height) { cv.width = img.width; cv.height = img.height; }
  fit();
  ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0);
  const lw = Math.max(2, img.width / 500);
  ctx.lineWidth = lw;
  const v = S.view;
  if (v === '2' || (v === '3' && S.s3whole)) {
    // 숫자 확인 화면의 '페이지 전체 보기'도 같은 모양: 지금 크게 보여 주는 집 부분을 파란 상자로 표시해요
    const c = v === '2' ? (drag && drag.rect || S.crop) : S.crop;
    if (c) {
      ctx.fillStyle = 'rgba(20,30,60,.45)';
      ctx.beginPath(); ctx.rect(0, 0, img.width, img.height); ctx.rect(c.x, c.y + c.h, c.w, -c.h); ctx.fill('evenodd');
      ctx.strokeStyle = '#2346c8'; ctx.strokeRect(c.x, c.y, c.w, c.h);
    } else if (v === '2' && S.choices) S.choices.forEach((b, i) => {
      const R = Math.max(18, img.width / 45), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
      ctx.fillStyle = 'rgba(35,70,200,.12)'; ctx.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); ctx.strokeStyle = '#2346c8'; ctx.lineWidth = lw * 1.5; ctx.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = '#2346c8'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `800 ${R * 1.1}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i + 1, x, y);
    });
    return;
  }
  if (v === '3') {
    const P = S.pick;
    if (P && !S.page) {
      // 찾은 숫자 덩어리(옅은 상자)와, 확정 전 후보(점선 + 번호)
      if (P.text) { ctx.strokeStyle = 'rgba(35,70,200,.55)'; ctx.setLineDash([]); const t = P.text, pad = lw * 2; ctx.strokeRect(t[0] - pad, t[1] - pad, t[2] - t[0] + pad * 2, t[3] - t[1] + pad * 2); }
      if (S.cal.length < 2) P.cands.forEach((c, i) => {
        ctx.strokeStyle = '#e8590c'; ctx.setLineDash([lw * 4, lw * 3]); ctx.beginPath(); ctx.moveTo(...c.pts[0]); ctx.lineTo(...c.pts[1]); ctx.stroke(); ctx.setLineDash([]);
        const mx = (c.pts[0][0] + c.pts[1][0]) / 2, my = (c.pts[0][1] + c.pts[1][1]) / 2, fs = Math.max(14, img.width / 60);
        ctx.font = `800 ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = fs / 4; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#e8590c';
        const lx = c.dir === 'h' ? mx : mx + fs, ly = c.dir === 'h' ? my - fs : my;
        ctx.strokeText('①②'[i], lx, ly); ctx.fillText('①②'[i], lx, ly); ctx.lineWidth = lw;
      });
    }
    ctx.strokeStyle = '#2346c8'; ctx.fillStyle = '#2346c8';
    S.cal.forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], lw * 2.5, 0, 7); ctx.fill(); });
    if (S.cal.length === 2) { ctx.beginPath(); ctx.moveTo(...S.cal[0]); ctx.lineTo(...S.cal[1]); ctx.stroke(); }
    return;
  }
  if (!S.A) return;
  if (overlayDirty) buildOverlay();
  // 결과 확인 화면: 원본만 / 겹쳐 보기(진하기 조절) / 결과만
  const cmp = v === 'A' ? S.cmp : 'mix';
  if (cmp === 'orig') return;
  if (cmp === 'res') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, img.width, img.height); }
  ctx.globalAlpha = cmp === 'res' ? 1 : (v === 'A' ? S.cmpA : 1);
  ctx.drawImage(overlay, 0, 0);
  ctx.globalAlpha = 1;
  if (drag && drag.rect) {
    const r = drag.rect;
    ctx.fillStyle = v === '4' ? (S.tool4 === 'add' ? 'rgba(230,40,40,.5)' : 'rgba(255,255,255,.75)') : 'rgba(30,120,240,.5)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.max(14, img.width / 70);
  const shown = v==='A' ? S.problems.map(x=>({r:S.rooms[x.i],i:x.i})) : S.rooms.map((r,i)=>({r,i}));
  shown.forEach(({r,i}) => {
    if(v==='A'){ ctx.beginPath(); ctx.arc(r.x,r.y,fs*1.15,0,7); ctx.fillStyle=S.confirmed.has(i)?'rgba(35,70,200,.18)':'rgba(230,126,34,.28)'; ctx.fill(); ctx.lineWidth=lw*1.6; ctx.strokeStyle=S.confirmed.has(i)?'#2346c8':'#e67e22'; ctx.stroke(); }
    ctx.font = `800 ${fs}px "Noto Sans KR",sans-serif`; ctx.lineWidth = fs / 4; ctx.strokeStyle = '#fff'; ctx.fillStyle = v==='A'&&!S.confirmed.has(i)?'#b85c00':'#2346c8';
    ctx.strokeText((v==='A'&&S.confirmed.has(i)?'✓ ':'')+r.name, r.x, r.y); ctx.fillText((v==='A'&&S.confirmed.has(i)?'✓ ':'')+r.name, r.x, r.y);
  });
  if (S.pendingRoom) { ctx.fillStyle = '#2346c8'; ctx.beginPath(); ctx.arc(S.pendingRoom[0], S.pendingRoom[1], lw * 3, 0, 7); ctx.fill(); }
}
function pt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
const norm = (a, b) => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) });
const drawable = () => ['2', '4', '5'].includes(S.view) && !S.busy;
cv.addEventListener('pointerdown', e => { if (!cv.width || S.busy) return; cv.setPointerCapture(e.pointerId); drag = { a: pt(e), rect: null }; });
cv.addEventListener('pointermove', e => {
  if (!drag) return; const b = pt(e);
  if (drawable() && Math.hypot(b[0] - drag.a[0], b[1] - drag.a[1]) > 4) { drag.rect = norm(drag.a, b); draw(); }
});
cv.addEventListener('pointerup', e => {
  if (!drag) return; const d = drag; drag = null; const b = pt(e), v = S.view;
  const ch = v === '2' && (!d.rect || Math.max(d.rect.w, d.rect.h) < cv.width * .03) && S.choices && S.choices.find(q => b[0] >= q[0] && b[0] <= q[2] && b[1] >= q[1] && b[1] <= q[3]);
  if (ch) {   // 평면도 여러 개 중 하나를 눌렀어요: 화면 전체 좌표로 돌려놓고 그 상자로 좁혀요
    S.crop = { x: 0, y: 0, w: S.src.width, h: S.src.height }; runAuto({ box: ch });
  }
  else if (v === '2' && d.rect) { S.crop = d.rect; cropChanged(); }
  else if (v === '3' && S.s3whole) { s3Whole(false); }   // 전체 보기에서 누르면 집 부분 화면으로 돌아가요
  else if (v === '3' && !S.page) s3TapImg(b);
  else if (v === '3') {
    // 숫자 근처를 한 번 누르면 그 치수선의 양 끝 눈금을 자동으로 찾아요. 못 찾으면 두 점을 직접 눌러요.
    let snap = null;
    if (S.cal.length !== 1) {
      try {
        if (!S.hiP) S.hiP = MirijipAuto.pixels(S.hi);
        const k = S.hi.width / S.W, r = MirijipAuto.snapDim(S.hiP, b[0] * k, b[1] * k, S.page ? undefined : { skipText: true, dark: IMG_TICK.dark });   // 이미지: 숫자 글자를 건너뛰고 눈금을 찾아요
        if (r) snap = r.map(q => [q[0] / k, q[1] / k]);
      } catch (e) { console.warn(e); }
    }
    if (snap) { S.cal = snap; S.snapped = true; }
    else { if (S.cal.length >= 2) S.cal = []; S.cal.push(b); S.snapped = false; }
    calUpdate(); if (snap) calMm.focus();
  }
  else if (v === '4' && d.rect) { paintRect(d.rect, S.tool4 === 'add' ? 1 : 0); draw(); }
  else if (v === '5') {
    if (S.tool5 === 'window' && d.rect) {
      const r = d.rect, rect = [Math.round(r.x), Math.round(r.y), Math.round(r.x + r.w), Math.round(r.y + r.h)];
      paintRect(r, 0);
      S.opens.push({ rect, kind: 'window', lenMm: Math.max(r.w, r.h) * S.mmPerPx });
      overlayDirty = true; renderMarks(); draw();
    } else if (S.tool5 === 'room' && !d.rect) {
      S.pendingRoom = b; $('roomForm').hidden = false; $('roomName').value = ''; $('roomName').focus(); draw();
    }
  }
  else if (v==='A' && S.problems.length) {
    let best=null,bd=1e18; S.problems.forEach(x=>{const r=S.rooms[x.i],d=Math.hypot(r.x-b[0],r.y-b[1]); if(d<bd){bd=d;best=x.i;}});
    if(best!=null && bd < Math.max(70, cv.width/12)) openRoomEdit(best); else draw();
  }
  else draw();
});
cv.addEventListener('pointercancel', () => { drag = null; draw(); });
// 3D에서 '뒤로'로 돌아오면 브라우저가 다 찬 게이지 화면을 그대로 되살려요: 처음(파일 올리기)으로 돌려놔요
addEventListener('pageshow', e => { if (e.persisted && Wait.on()) { S.runId = (S.runId || 0) + 1; S.busy = false; Wait.stop(); msg1.textContent = ''; show(1); } });
show(1);
})();
