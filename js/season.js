// 연말 시즌 장식(메인 화면): 11월 25일~1월 1일에는 눈 내리기·가랜드·배너 위 트리가 자동으로 켜져요.
// 끄기/켜기 버튼을 누르면 그 선택을 이 브라우저에 저장해요(localStorage). 주소에 ?season=on / ?season=off 를 붙이면 미리 볼 수 있어요.
// 배너 이미지를 갈아 끼워도 장식은 그대로예요: 이미지가 아니라 배너 틀(.hero-pic) 위에 얹는 방식이라서요.
const MirijipSeason = (() => {
  const KEY = 'mirijip-season';
  // 시즌 기간: 11/25~12/31, 그리고 1/1
  const isSeason = (dt = new Date()) => { const m = dt.getMonth() + 1, d = dt.getDate(); return (m === 11 && d >= 25) || m === 12 || (m === 1 && d === 1); };
  // 켜짐 판단: 주소 미리보기(?season=) > 저장된 선택 > 시즌 자동
  const resolve = ({ date = new Date(), pref = null, query = null } = {}) =>
    query === 'on' ? true : query === 'off' ? false : pref === 'on' ? true : pref === 'off' ? false : isSeason(date);

  if (typeof document === 'undefined') return { isSeason, resolve, KEY };

  const query = new URLSearchParams(location.search).get('season');
  let pref = null; try { pref = localStorage.getItem(KEY); } catch (e) { }
  let on = resolve({ pref, query });
  // 시즌이 아니고 꺼져 있으면 버튼도 장식도 만들지 않아요(평소 화면 그대로). 시즌 중이거나 켜져 있을 때만 토글을 보여줘요.
  if (!on && !isSeason() && !query) return { isSeason, resolve, KEY };

  const BULBS = ['#e4572e', '#f2c14e', '#7fb069', '#5b8e7d', '#e88ca0', '#6aa9d8'];
  const garlandSVG = () => {   // 물결 가랜드 + 전구. 넓은 화면·좁은 화면 모두 모양이 찌그러지지 않게 slice로 잘라요
    let s = '<svg viewBox="0 0 1200 56" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">';
    for (let k = 0; k < 4; k++) s += `<path d="M${k * 300} 2 Q${k * 300 + 150} 58 ${(k + 1) * 300} 2" fill="none" stroke="#2f6b3a" stroke-width="3.5" stroke-linecap="round"/>`;
    let n = 0;
    for (let k = 0; k < 4; k++) for (const t of [.14, .32, .5, .68, .86]) {
      const x = k * 300 + 300 * t, y = 2 * (1 - t) * t * 56 + 2;
      s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 6}" stroke="#2f6b3a" stroke-width="2"/><circle class="tw" style="animation-delay:${(n % 6) * .27}s" cx="${x}" cy="${y + 11}" r="5.5" fill="${BULBS[n++ % BULBS.length]}"/>`;
    }
    return s + '</svg>';
  };
  const treeSVG = () => {   // 배너 위에 얹는 트리 그림(장식 구슬·조명은 반짝여요)
    let orn = '', n = 0;
    for (const [cx, cy] of [[38, 78], [60, 70], [82, 80], [48, 98], [72, 96], [60, 112], [34, 116], [86, 118], [50, 130], [74, 132]])
      orn += `<circle class="tw" style="animation-delay:${(n % 6) * .3}s" cx="${cx}" cy="${cy}" r="4" fill="${BULBS[n++ % BULBS.length]}"/>`;
    return `<svg viewBox="0 0 120 164" aria-hidden="true" focusable="false">
      <polygon points="60,2 64,13 76,13 66,20 70,32 60,24 50,32 54,20 44,13 56,13" fill="#f2c14e"/>
      <path d="M60 26 L88 74 Q60 64 32 74 Z" fill="#2f6b3a"/><path d="M60 52 L96 108 Q60 96 24 108 Z" fill="#357a42"/>
      <path d="M60 80 L104 140 Q60 128 16 140 Z" fill="#2a6134"/>
      <path d="M36 70 Q60 84 84 70 M28 104 Q60 120 92 104 M22 136 Q60 150 98 136" fill="none" stroke="#f2c14e" stroke-width="2.4" stroke-dasharray="1 6" stroke-linecap="round"/>
      ${orn}<rect x="53" y="140" width="14" height="12" rx="2" fill="#6b4a2f"/>
      <rect x="40" y="150" width="40" height="11" rx="3" fill="#9e2b25"/>
      <rect x="18" y="146" width="15" height="13" rx="2" fill="#b03a2e"/><rect x="23.5" y="146" width="4" height="13" fill="#f2c14e"/>
      <rect x="88" y="148" width="14" height="11" rx="2" fill="#2e5f8a"/><rect x="93" y="148" width="4" height="11" fill="#f2c14e"/></svg>`;
  };

  let built = false, canvas, ctx, flakes = [], raf = 0, last = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function build() {
    if (built) return; built = true;
    canvas = document.createElement('canvas'); canvas.className = 'season-snow season-deco'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas); ctx = canvas.getContext('2d');
    // 장식은 눈 내리기만: 가랜드·트리는 시안 구도를 해쳐서 뺐어요
  }
  function sizeSnow() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(70, Math.min(W < 700 ? 110 : 170, Math.round(W * H / 9000)));
    flakes = Array.from({ length: count }, () => {
      const depth = Math.pow(Math.random(), 1.6);            // 0=멀리(작고 느림) 1=가까이(크고 빠름·흐림)
      return { x: Math.random() * W, y: Math.random() * H, depth,
        r: .7 + depth * 3.4, v: 16 + depth * 74 + Math.random() * 12,
        sway: Math.random() * 6.28, swayAmp: 6 + depth * 26, swaySpd: .5 + Math.random() * .9,
        a: .28 + depth * .62, rot: Math.random() * 6.28, rotV: (Math.random() - .5) * .8 };
    }).sort((a, b) => a.depth - b.depth);
  }
  // 부드러운 눈송이 스프라이트(가까운 눈은 초점이 흐리게)
  const sprite = (() => { const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.85)');
    gr.addColorStop(.75, 'rgba(240,246,255,.28)'); gr.addColorStop(1, 'rgba(240,246,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })();
  function draw(dt, t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const gust = Math.sin(t / 4200) * 14 + Math.sin(t / 1700) * 6;   // 바람이 천천히 세졌다 약해져요
    for (const f of flakes) {
      if (dt) {
        f.y += f.v * dt;
        f.x += (Math.sin(t / 1000 * f.swaySpd + f.sway) * f.swayAmp + gust * (.3 + f.depth)) * dt;
        f.rot += f.rotV * dt;
        if (f.y > innerHeight + 8) { f.y = -8; f.x = Math.random() * innerWidth; }
        if (f.x > innerWidth + 8) f.x = -8; if (f.x < -8) f.x = innerWidth + 8;
      }
      const d = f.r * (2.6 + f.depth * 2.2);   // 가까운 눈일수록 크게 번져요
      ctx.globalAlpha = f.a * (0.82 + 0.18 * Math.sin(t / 700 + f.sway * 3));
      ctx.drawImage(sprite, f.x - d / 2, f.y - d / 2, d, d);
      if (f.depth < .45) {   // 먼 눈은 또렷한 알갱이로
        ctx.globalAlpha = Math.min(1, f.a + .25);
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * .62, 0, 6.29);
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.strokeStyle = 'rgba(140,165,200,.30)'; ctx.lineWidth = .5; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  function startSnow() {
    build(); sizeSnow(); cancelAnimationFrame(raf);
    if (reduced.matches) { draw(0, 0); return; }   // 움직임 줄이기 설정이면 가만히 있는 눈만 보여줘요
    last = performance.now();
    const step = now => { if (!on || document.hidden) { raf = 0; return; } draw(Math.min(.05, (now - last) / 1000), now); last = now; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  let resizeT; addEventListener('resize', () => { if (!on) return; clearTimeout(resizeT); resizeT = setTimeout(startSnow, 180); });
  document.addEventListener('visibilitychange', () => { if (on && !document.hidden && !raf) startSnow(); });
  if (reduced.addEventListener) reduced.addEventListener('change', () => { if (on) startSnow(); });

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'season-toggle';
  btn.onclick = () => {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { }
    apply();
    if (typeof mjT === 'function') mjT('season_toggle', { on: on ? 1 : 0 });
  };
  function apply() {
    document.body.classList.toggle('season-on', on);
    btn.textContent = on ? '시즌 장식 끄기' : '시즌 장식 켜기';
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? '연말 시즌 장식 끄기' : '연말 시즌 장식 켜기');
    if (on) startSnow(); else { cancelAnimationFrame(raf); raf = 0; if (ctx) ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  // 휴대폰에서는 떠 있는 버튼이 메인 그림을 가려서 메뉴(☰) 안에 넣어요
  const small = matchMedia('(max-width:820px)'), nav = document.querySelector('.top nav');
  const place = () => (small.matches && nav ? nav : document.body).appendChild(btn);
  if (small.addEventListener) small.addEventListener('change', place);
  place();
  apply();
  return { isSeason, resolve, KEY, get on() { return on; } };
})();
if (typeof module !== 'undefined') module.exports = MirijipSeason;
