// 평면도를 3D로 바꾸는 동안 보여주는 화면: 미리쏙 로고가 차오르는 게이지.
// 눈금은 꾸며낸 시간이 아니라 실제 진행(몇 번째 단계인지, 글자를 몇 번 읽었는지)을 따라가요.
// 글자를 몇 번 읽을지는 그림마다 달라서 미리 알 수 없으니, 한 단계 안에서는 끝에 가까울수록 천천히 차고 뒤로는 가지 않아요.
((root, make) => { if (typeof module === 'object' && module.exports) module.exports = make(null); else root.MirissokWait = make(root.document); })(this, doc => {
  // 단계마다 [시작 %, 끝 %, 글자 읽기 횟수(대략), 지금 하는 일]. 실제 평면도로 잰 시간 비율이에요 (2027-01-02)
  const STEPS = [
    [0, 22, 3, '평면도를 찾고 있어요'],
    [22, 50, 2, '도면 숫자로 집 크기를 맞추고 있어요'],
    [50, 56, 1, '벽과 창문, 문을 세우고 있어요'],
    [56, 58, 1, '욕실과 주방을 채우고 있어요'],
    [58, 90, 5, '방 이름을 읽고 있어요'],
    [90, 97, 1, '3D 집의 문을 열고 있어요']
  ];
  const TIPS = [
    '곧 <b>“이 소파, 우리 집에 쏙 들어갈까?”</b>를 3D에서 바로 확인할 수 있어요.',
    '올린 평면도는 <b>내 기기에서만</b> 처리하고 서버로 보내지 않아요.',
    '다 만들어지면 <b>1인칭</b>으로 집 안을 직접 걸어 볼 수 있어요.',
    '확실하지 않은 곳에는 <b>!</b>를 띄워 드려요. 3D에서 눌러 바로 고칠 수 있어요.',
    '가구 사이 <b>통로가 좁지 않은지</b>도 걸어 보면 알 수 있어요.'
  ];
  // work: 이 단계에서 끝낸 글자 읽기 횟수(읽는 중이면 소수), sec: 이 단계에서 지난 시간
  function percent(step, work, sec) {
    const [a, b, n] = STEPS[step], x = work / n + sec / 40;
    return a + (b - a) * (1 - Math.exp(-1.7 * x));
  }
  const api = { STEPS, percent, start, step, ocr, finish, stop, on: () => live };
  let live = false, box = null, cur = 0, t0 = 0, done = 0, part = 0, shown = 0, timer = 0, tipT = 0, tipI = 0, dl = 0, title = '', lock = null;
  if (!doc) return api;
  const $ = s => box.querySelector(s);
  function build() {
    box = doc.createElement('div'); box.className = 'lw'; box.id = 'wait'; box.hidden = true;
    box.innerHTML = '<a class="lwhome" href="./" aria-label="미리쏙 첫 화면으로"><span aria-hidden="true">←</span>처음으로</a>'
      + '<div><div class="lwlogo" role="progressbar" aria-label="3D 집 만들기" aria-valuemin="0" aria-valuemax="100"><span class="lwghost"></span><span class="lwfill"><i></i></span><span class="lwslot"></span><span class="lwsq"></span></div>'
      + '<p class="lwpct" aria-hidden="true"></p><p class="lwnow" role="status"></p><p class="lwnote">보통 1분 안팎 걸려요. 이 화면을 켜 둔 채 기다려 주세요.</p><p class="lwtip"></p></div>';
    doc.getElementById('stage').appendChild(box);
    const slow = doc.getElementById('slowNote'); if (slow) $('.lwnote').after(slow);   // 오래 걸릴 때의 '직접 고르기'도 여기서 눌러요
  }
  function paint(p) {
    shown = Math.max(shown, Math.min(100, p)); const n = Math.floor(shown);
    $('.lwfill i').style.transform = `translateY(${(100 - shown).toFixed(1)}%)`;
    $('.lwpct').textContent = n + '%'; $('.lwlogo').setAttribute('aria-valuenow', n); doc.title = `${n}% 만드는 중 | 미리쏙`;
  }
  function loop() {
    paint(percent(cur, done + part, (Date.now() - t0) / 1000));
    say();
  }
  // 글자 읽기 도구는 처음 한 번 내려받아요. 인터넷이 느리면 오래 걸리니 따로 알려 줘요
  function say() { const t = dl && Date.now() - dl > 1500 ? '글자 읽는 도구를 받고 있어요 (처음 한 번만)' : STEPS[cur][3]; if ($('.lwnow').textContent !== t) $('.lwnow').textContent = t; }
  function tip() { const el = $('.lwtip'); el.classList.add('sw'); setTimeout(() => { el.innerHTML = TIPS[tipI++ % TIPS.length]; el.classList.remove('sw'); }, 300); }
  async function awake() { try { if (live && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); if (!live) lock.release(); } } catch (e) { } }   // 기다리는 동안 휴대폰 화면이 꺼지지 않게
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) awake(); });
  function start() {
    if (live) return; if (!box) build();
    live = true; title = doc.title; shown = 0; cur = 0; done = part = dl = 0; t0 = Date.now(); tipI = 0;
    box.className = 'lw'; box.hidden = false; doc.documentElement.classList.add('lwon');
    $('.lwtip').innerHTML = TIPS[tipI++]; loop(); timer = setInterval(loop, 250); tipT = setInterval(tip, 6000); awake();
  }
  function step(i) { if (!live || i <= cur || !STEPS[i]) return; paint(STEPS[i][0]); cur = i; done = part = 0; t0 = Date.now(); say(); }
  // 글자 읽기 도구(Tesseract)가 알려 주는 진행 상황
  function ocr(m) {
    if (!live || !m) return;
    if (m.status === 'recognizing text') { dl = 0; if (m.progress >= 1) { done++; part = 0; } else part = Math.max(part, m.progress || 0); }
    else if (/^load/.test(m.status || '')) { if (!dl && m.progress < 1) dl = Date.now(); if (m.progress >= 1) dl = 0; }
  }
  // 다 됐어요: 집이 가득 차고 네모가 쏙 들어가요
  function finish() {
    if (!live) return Promise.resolve();
    clearInterval(timer); clearInterval(tipT); cur = 5; dl = 0; paint(100); $('.lwnow').textContent = '우리 집 완성, 쏙!'; box.classList.add('done');
    return new Promise(r => setTimeout(r, 650));
  }
  function stop() {
    if (!live) return; live = false; clearInterval(timer); clearInterval(tipT); box.hidden = true; doc.documentElement.classList.remove('lwon'); doc.title = title; if (lock) lock.release();
  }
  return api;
});
