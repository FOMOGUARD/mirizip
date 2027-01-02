// 처음 쓰는 분을 위한 짧은 사용법: 3D 화면 위에서 직접 해 보며 익혀요. 하면 저절로 넘어가고, 언제든 '건너뛰기'로 닫아요
//   돌려 보기 → 걷기 → 가구 놓기 → 꾹 눌러 고치기 → 방 크기 → 저장·공유
// 화면을 막지 않아요: 카드만 눌리고, 손짓 그림과 테두리는 손가락이 그대로 지나가요. 3D 쪽 일은 viewer.js가 넘겨준 C로만 해요
(function (root) {
  const KEY = 'mirissok-tour', get = () => { try { return localStorage.getItem(KEY); } catch (e) { return '1'; } }, put = v => { try { localStorage.setItem(KEY, v); localStorage.setItem('mirijip-mhint5', '1'); } catch (e) { } };
  // 처음 연 화면에서 저절로 물어볼까요? 링크로 받은 집과 자동 시험 도구에서는 묻지 않아요 (?tour=1이면 언제나 열려요)
  const want = (params, shared) => params.get('tour') === '1' || (!get() && !shared && !params.has('pose') && !navigator.webdriver);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };

  function start(C) {
    const $ = id => document.getElementById(id), { app, cv, view, coarse, MOB } = C, log = (n, p) => { if (typeof mjT === 'function') mjT(n, p); };
    const card = el('section', 'tour'), head = el('div', 'tohead'), dots = el('div', 'todots'), skipB = el('button', 'toskip', '건너뛰기'), title = el('h2'), text = el('p'), chips = el('div', 'tochips'), foot = el('div', 'tofoot'), noB = el('button', 'tono', '건너뛰기'), nextB = el('button', 'tonext', '다음');
    card.hidden = true; card.setAttribute('aria-label', '사용법'); const live = el('div'); live.setAttribute('aria-live', 'polite'); live.append(title, text); dots.setAttribute('role', 'img');
    head.append(dots, skipB); foot.append(noB, nextB); card.append(head, live, chips, foot);
    const ring = el('div', 'toring'), hand = el('div', 'tohand'); ring.hidden = hand.hidden = true; [ring, hand].forEach(e => e.setAttribute('aria-hidden', 'true')); app.append(ring, hand, card);
    hand.innerHTML = '<i class="d1"></i><i class="d2"></i><svg class="fin" viewBox="0 0 48 56"><path d="M17 30V9a5 5 0 0 1 10 0v15l11 2.6a6 6 0 0 1 4.6 6.6L41 44a11 11 0 0 1-11 9.5h-4a12 12 0 0 1-9.7-5L7 35.5a4.3 4.3 0 0 1 6.3-5.8z"/></svg><svg class="mou" viewBox="0 0 48 68"><rect x="3" y="3" width="42" height="62" rx="21"/><path class="l" d="M23 4A20 20 0 0 0 4 24v5h19z"/><path class="r" d="M25 4a20 20 0 0 1 19 20v5H25z"/><rect class="w" x="21" y="12" width="6" height="13" rx="3"/></svg>';

    // 해 보면 표시되는 작은 목표들. sum에 쌓인 만큼 움직이면 된 것으로 봐요
    const LOOK = coarse ? [['pan', '이동', '한 손가락으로 집을 밀어 보세요'], ['turn', '돌리기', '두 손가락을 대고 비틀어 보세요'], ['zoom', '확대', '두 손가락을 벌리거나 오므려 보세요']]
      : [['turn', '돌리기', '마우스 왼쪽 버튼을 누른 채 끌어 보세요'], ['zoom', '확대', '마우스 휠을 굴려 보세요'], ['pan', '이동', '오른쪽 버튼을 누른 채 끌어 보세요']];
    const WALK = [['walk', '걷기', coarse ? '왼쪽 아래 동그라미를 밀면 걸어가요' : '키보드 W A S D를 누르면 걸어가요'], ['yaw', '둘러보기', coarse ? '빈 곳을 손가락으로 밀면 둘러볼 수 있어요' : '마우스를 누른 채 끌면 둘러볼 수 있어요']];
    const NEED = { pan: .8, turn: .35, zoom: coarse ? .14 : .08, walk: 1.2, yaw: .5 };
    const tab = t => app.querySelector(`.stabs [data-t=${t}]`), opened = t => C.tab() === t && (!MOB.matches || $('sheet').classList.contains('open'));
    const goal = (G, more) => { const g = G.find(g => sum[g[0]] < NEED[g[0]]); return g ? { text: g[2], goals: G, ...more(g[0]) } : { goals: G, text: G[G.length - 1][2], ok: true }; };
    // 단계마다 지금 보여 줄 것을 돌려줘요: text 글, ring 테두리를 두를 것, hand 손짓, ok 해냈음, info 읽고 '다음'을 누르는 것
    const STEPS = [
      { k: 'look', t: '집을 이리저리 돌려 보세요', in: () => C.overview(), now: () => goal(LOOK, k => ({ hand: k })) },
      { k: 'walk', t: '집 안을 걸어 보세요', in: () => C.overview(), now: () => C.mode() === 'ov' ? { text: "위의 '3인칭'을 눌러 집 안으로 들어가요", ring: $('m-tp') } : goal(WALK, k => ({ ring: k === 'walk' && coarse ? $('joy') : null, hand: k === 'yaw' ? 'look' : null })) },
      { k: 'furn', t: '가구를 놓아 보세요', in: () => { C.overview(true); mine = null; n0 = C.count(); }, now: () => C.count() > n0 ? (mine = C.sel() || mine, { text: '실제 크기 그대로 놓였어요', ok: true, slow: 1 })
        : !opened('furn') ? { text: "'가구 놓기'를 누르세요", ring: tab('furn') } : MOB.matches ? { text: '마음에 드는 가구를 톡 누르세요', ring: app.querySelector('.tcards') } : { text: "종류를 고르고 '집에 놓기'를 누르세요", ring: $('fSubmit') } },
      { k: 'hold', t: '꾹 눌러서 바꿔요', in: () => { C.overview(); held = false; spot = null; spotAt = performance.now() + 450; }, now: () => held ? { text: '누른 채 끌면 옮겨지고, 단추로 돌리기·색·크기를 바꿔요. 벽·창문·문·바닥도 꾹 누르면 고칠 수 있어요.', info: true } : { text: spot ? '이 가구를 꾹 누르고 계세요' : '가구나 벽, 바닥을 꾹 누르고 계세요', hand: 'hold', at: spot } },
      { k: 'size', t: '방 크기를 확인해요', in: () => { C.reset(); C.overview(); }, now: () => seen ? { text: '방마다 넓이와 가로·세로 길이가 나와요. 가구를 사기 전에 여기서 확인하세요.', info: true } : { text: "'면적·치수'를 누르세요", ring: tab('info') } },
      { k: 'end', t: '이제 다 아셨어요!', in: () => C.overview(), now: () => ({ text: "연습하며 바꾼 것은 처음대로 돌려놨어요. 가족에게 보내거나 사진으로 남길 때는 '저장·공유'를 누르세요.", ring: tab('save'), info: true, last: true }) }
    ];
    let mine = null, at = -2, n0 = 0, held = false, seen = false, spot = null, spotAt = 0, timer = 0, okAt = 0, last = null, sum = {}, down = false, key = '', show = null, raf = 0, ox = 0, oy = 0;
    const zero = () => { sum = { pan: 0, turn: 0, zoom: 0, walk: 0, yaw: 0 }; last = null; };
    const on = () => at > -2;

    // 손가락(마우스)이 집 위에 있는 동안 움직인 것만 세요. 저절로 움직인 시점은 세지 않아요
    let moved = 0; addEventListener('pointerdown', e => { if (e.target === cv) down = true; }, true); ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => { if (e.isPrimary || e.pointerType === 'mouse') { if (down) moved = performance.now(); down = false; } }, true)); addEventListener('wheel', () => { moved = performance.now(); }, { capture: true, passive: true });
    function measure() {
      const c = C.pose(), p = last; last = c; if (!p || p.mode !== c.mode) return; const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const mine = down || performance.now() - moved < 600;   // 손을 뗀 직후에 늦게 그려진 움직임까지 세요
      if (c.mode !== 'ov') { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 1) sum.walk += d; if (mine) sum.yaw += turn(c.yaw, p.yaw) + Math.abs(c.pitch - p.pitch); return; }
      if (!mine) return;
      sum.pan += Math.hypot(c.tx - p.tx, c.tz - p.tz); sum.turn += turn(c.az, p.az) + Math.abs(c.pol - p.pol); sum.zoom += Math.abs(Math.log(c.dist / p.dist));
    }

    // 테두리와 손짓은 매 장면 누를 곳을 따라가요. 브라우저마다 화면 기준점이 달라도 맞게, 그린 자리를 다시 재서 어긋난 만큼 옮겨요
    const PAD = 4, put2 = (e, x, y) => { e.style.left = x + ox + 'px'; e.style.top = y + oy + 'px'; };
    function aim(q) {
      const t = q.ring && q.ring.offsetParent !== null ? q.ring.getBoundingClientRect() : null, A = app.getBoundingClientRect(); ring.hidden = !t;
      if (t) {
        const x = Math.max(A.left + 2, t.left - PAD), y = Math.max(A.top + 2, t.top - PAD), w = Math.min(A.right - 2, t.right + PAD) - x, h = Math.min(A.bottom - 2, t.bottom + PAD) - y, r = parseFloat(getComputedStyle(q.ring).borderTopLeftRadius) || 8;
        if (w < 8 || h < 8) { ring.hidden = true; } else { ring.style.width = w + 'px'; ring.style.height = h + 'px'; ring.style.borderRadius = q.ring.id === 'joy' ? '50%' : Math.min(r, h / 2) + PAD + 'px'; put2(ring, x, y); const b = ring.getBoundingClientRect(); if (Math.abs(b.left - x) > .5 || Math.abs(b.top - y) > .5) { ox += x - b.left; oy += y - b.top; put2(ring, x, y); } }
      }
      const v = view.getBoundingClientRect(), a = q.at ? q.at() : q.hand && q.hand !== 'hold' ? [v.left + v.width * .5, Math.max(card.getBoundingClientRect().bottom + 70, v.top + v.height * .62)] : null; hand.hidden = !a; if (!a) return;
      const c = `tohand ${q.hand} ${coarse ? 'touch' : 'mouse'}${down ? ' off' : ''}`; if (hand.className !== c) hand.className = c; put2(hand, a[0], a[1]);
    }
    const follow = () => { if (!on()) return; if (show) aim(show); raf = requestAnimationFrame(follow); };
    function paint(s, q, good) {
      const k = [at, q.text, good, q.info, q.goals && q.goals.map(g => sum[g[0]] >= NEED[g[0]]).join()].join('|'); if (k === key) return; key = k;
      card.classList.toggle('good', !!good); title.textContent = good ? '✓ 잘했어요!' : s.t; text.textContent = q.text; chips.hidden = !q.goals; chips.textContent = '';
      (q.goals || []).forEach(g => { const d = sum[g[0]] >= NEED[g[0]]; chips.append(el('span', d ? 'on' : '', (d ? '✓ ' : '') + g[1])); });
      dots.textContent = ''; for (let i = 0; i < STEPS.length - 1; i++) dots.append(el('i', i < at ? 'on' : i === at ? 'now' : '')); dots.hidden = !!q.last; dots.setAttribute('aria-label', `${STEPS.length - 1}개 가운데 ${at + 1}번째`);
      skipB.hidden = !!q.last; noB.hidden = true; nextB.textContent = q.last ? '시작하기' : '다음'; nextB.className = q.info ? 'tonext go' : 'tonext'; foot.hidden = !!good; foot.className = q.info ? 'tofoot' : 'tofoot slim';
    }
    function tick() {
      if (at < 0) return; const busy = C.busy(); card.hidden = busy; if (busy) { show = null; ring.hidden = hand.hidden = true; return; }
      const s = STEPS[at]; measure(); if (s.k === 'size' && !seen && opened('info')) { seen = true; C.rooms(); }
      if (s.k === 'hold' && !held && !spot && spotAt && performance.now() > spotAt) { spot = C.spot(mine); spotAt = 0; }
      const q = s.now(), good = !!q.ok || okAt > 0; paint(s, q, good); show = good ? {} : q; card.classList.toggle('side', s.k === 'walk' && C.mode() !== 'ov'); aim(show);
      if (good && !okAt) okAt = performance.now() + (q.slow ? 1700 : 1000); else if (okAt && performance.now() > okAt) go(at + 1);
    }
    function go(i) {
      if (i >= STEPS.length) return end(true); at = i; okAt = 0; seen = false; key = ''; zero(); STEPS[i].in(); card.className = 'tour'; log('tour_step', { step: STEPS[i].k }); tick();
    }
    const begin = () => { C.mark(); go(0); };
    function open(ask) {   // ask: 먼저 물어봐요. 아니면(다시 보기) 바로 시작해요
      if (on()) end(false, true); cancelAnimationFrame(raf); app.classList.add('touring'); card.hidden = false; clearInterval(timer); timer = setInterval(tick, 90); raf = requestAnimationFrame(follow); if (!ask) { log('tour_start', { by: 'menu' }); return begin(); }
      at = -1; key = ''; card.className = 'tour ask'; title.textContent = '처음이신가요?'; text.textContent = '직접 해 보면서 1분이면 다 익혀요.'; dots.hidden = skipB.hidden = chips.hidden = true; foot.hidden = noB.hidden = false; foot.className = 'tofoot'; nextB.textContent = '사용법 보기'; nextB.className = 'tonext go';
    }
    function end(done, quiet) {
      if (!on()) return; const s = at < 0 ? 'ask' : STEPS[at].k; at = -2; show = null; clearInterval(timer); card.hidden = ring.hidden = hand.hidden = true; app.classList.remove('touring'); if (quiet) return C.reset();
      put(done ? 'done' : 'skip'); log(done ? 'tour_done' : 'tour_skip', { step: s }); C.ended(); if (!done) C.toast("사용법은 위쪽 ⚙에서 다시 볼 수 있어요");
    }
    skipB.onclick = noB.onclick = () => end(false); nextB.onclick = () => { if (at < 0) { log('tour_start', { by: 'first' }); begin(); } else go(at + 1); };
    return { on, live: () => at >= 0, open, skip: () => end(false), held: () => { held = true; } };
  }
  root.MirissokTour = { want, start };
})(window);
