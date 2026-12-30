// 확인 UI 순수 로직: 문제 방 고르기 + 신뢰도 게이트 (브라우저·node 공용)
(function (root, factory) { const api = factory(); if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MirijipConfirm = api; })(typeof self !== 'undefined' ? self : this, function () {
  const unnamed = n => /^방\s*\d*$/.test(n || '');
  // rooms: S.rooms, facts: measure.facts().rooms (같은 순서), issueText: assess 문구들
  function problemRooms(rooms, facts, issueText) {
    const cnt = {}; rooms.forEach(r => { if (!unnamed(r.name)) cnt[r.name] = (cnt[r.name] || 0) + 1; });
    const out = [];
    rooms.forEach((r, i) => {
      const f = facts && facts[i], why = [];
      if (unnamed(r.name)) why.push('이름을 못 읽었어요');
      else if (r.guessed) why.push('이름을 짐작했어요');
      if (cnt[r.name] > 1) why.push('같은 이름이 두 번 나와요');
      if (f && f.areaM2 == null && !/실외기|발코니|복도/.test(r.name)) why.push('넓이를 못 쟀어요');
      if (f && (!f.x || !f.y) && !/실외기|발코니|복도/.test(r.name)) why.push('가로·세로를 못 쟀어요');
      if ((issueText || []).some(t => r.name && t.includes(r.name))) why.push('크기가 이상해 보여요');
      if (why.length) out.push({ i, name: r.name, why: [...new Set(why)] });
    });
    return out;
  }
  // gate: ok 바로 / check 확인 후 / block 크기부터 다시 (그래도 진행은 이용자 선택)
  function gate(issues, problems, confirmedCount) {
    const severe = (issues || []).some(t => /벽을 거의|벗어나요|너무 (넓|좁)|하나도 읽지/.test(t));
    if (severe) return { level: 'block', label: '집 크기부터 다시 확인해 주세요' };
    const left = Math.max(0, (problems || []).length - (confirmedCount || 0));
    if (left) return { level: 'check', left, label: `확인할 방 ${left}곳이 남았어요` };
    if ((issues || []).length) return { level: 'check', left: 0, label: '안내를 확인했으면 진행할 수 있어요' };
    return { level: 'ok', left: 0, label: '바로 진행할 수 있어요' };
  }
  // 3D 화면에 '!'로 띄울 확인할 곳. 방마다 check: [{k, t}], 집 전체는 [{k, t}]로 돌려줘요(k: 고친 뒤 저절로 풀 수 있는지 볼 때 써요).
  // 정상인데 표시가 많으면 아무도 안 보니까, 자연스러운 경우는 넣지 않아요:
  // 벽 없이 이어진 현관·주방·거실, 드레스룸이 딸린 침실, 집 폭을 다 쓰는 원룸형 '거실/침실', 바깥으로 트인 실외기실·발코니
  // rooms: house.rooms(짐작한 이름은 guessed), F: measure.facts(), issues: measure.roomIssues() 문구, scaleFrom: 치수 대신 면적으로 맞춘 방법
  function checks(rooms, F, issues, scaleFrom, fixtures) {
    const out = rooms.map(() => []), cnt = {}; rooms.forEach(r => { if (!unnamed(r.name)) cnt[r.name] = (cnt[r.name] || 0) + 1; });
    const add = (i, k, t) => { if (!out[i].some(c => c.k === k)) out[i].push({ k, t }); };
    rooms.forEach((r, i) => {
      const f = F && F.rooms[i];
      if (unnamed(r.name)) add(i, 'name', '도면에서 이 방의 이름을 읽지 못했어요. 이름을 골라 주세요.');
      else if (r.guessed) add(i, 'name', `이름을 읽지 못해서 '${r.name}'(으)로 짐작했어요.`);
      if (cnt[r.name] > 1) add(i, 'dup', `'${r.name}'(이)라는 이름이 두 곳에 있어요.`);
      if (f && f.areaM2 == null && f.group == null && f.inside == null && !/실외기|발코니|복도/.test(r.name)) add(i, 'open', '벽이 덜 막혀서 넓이를 재지 못했어요. 빠진 벽이나 문이 있는지 봐 주세요.');
    });
    (issues || []).forEach(t => {
      const hit = rooms.map((r, i) => i).filter(i => t.includes(rooms[i].name)).sort((a, b) => rooms[b].name.length - rooms[a].name.length);
      const same = /같은 바닥 하나/.test(t);
      if (!hit.length) return;
      const text = t.replace(/ ?원본과 겹쳐서 확인해 주세요\./, '').replace(/^(.+?)[이가] ([\d.]+㎡)/, '$2');
      if (same) {
        const names = t.split(/[이가] 같은 바닥/)[0].split('·'), mem = hit.filter(i => names.includes(rooms[i].name)), main = mem.filter(i => !/드레스|파우더|창고|팬트리/.test(rooms[i].name));
        if (main.length === 1 && /침실|안방/.test(rooms[main[0]].name)) return;
        add(main[0] != null ? main[0] : hit[0], 'merge', `${names.join('·')} 사이의 벽이나 문을 놓친 것 같아요. 빠진 곳을 그려 주세요.`); return;
      }
      const i = hit.find(i => t.startsWith(rooms[i].name)); if (i == null || (/대부분을 차지/.test(t) && /거실|현관/.test(rooms[i].name))) return;   // 현관은 중문 자리로 복도까지 재어져서 길게 나오는 일이 많아요
      add(i, 'size', text);
    });
    // 욕실에 세면대·변기, 주방에 싱크대가 하나도 안 잡혔으면 알려줘요 (3D에서 바로 놓을 수 있어요)
    if (fixtures) rooms.forEach((r, i) => {
      const wet = /욕실|화장실/.test(r.name), kit = /주방/.test(r.name); if (!r.posMm || !(wet || kit)) return;
      const has = (k, d) => fixtures.some(f => f.kind === k && Math.hypot((f.rectMm[0] + f.rectMm[2]) / 2 - r.posMm[0], (f.rectMm[1] + f.rectMm[3]) / 2 - r.posMm[1]) < d);
      const need = wet ? [has('basin', 1800) ? '' : 'fxbasin', has('toilet', 1800) ? '' : 'fxtoilet'].filter(Boolean) : has('counter', 4000) ? [] : ['fxcounter']; if (!need.length) return;
      const nm = need.map(t => ({ fxbasin: '세면대', fxtoilet: '변기', fxcounter: '싱크대' })[t]).join('·');
      out[i].push({ k: 'fx', need, t: `${nm}를 도면에서 찾지 못했어요. 아래 단추로 놓은 뒤 3D에서 자리를 맞춰 주세요.` });
    });
    const whole = [], opens = out.map((c, i) => i).filter(i => out[i].some(c => c.k === 'open'));
    // 바깥벽 한 곳이 뚫리면 여러 방이 한꺼번에 안 재어져요: 방마다 띄우지 않고 한 곳으로 모아요
    if (opens.length >= 3) { opens.forEach(i => { out[i] = out[i].filter(c => c.k !== 'open'); }); whole.push({ k: 'walls', t: '벽이 덜 막힌 곳이 있어서 여러 방의 넓이를 재지 못했어요. 평면도를 보고 빠진 벽을 그려 주세요.' }); }
    if (scaleFrom) whole.push({ k: 'scale', how: scaleFrom, t: scaleFrom === 'rooms' ? '도면에서 치수와 면적을 읽지 못해서 집 크기를 짐작했어요. 아는 길이나 전용면적을 하나만 알려 주시면 집 전체가 맞춰져요.' : '도면에 치수가 없어서 전용면적으로 집 크기를 맞췄어요(길이가 4% 안팎 다를 수 있어요). 아는 길이를 하나만 알려 주시면 집 전체가 맞춰져요.' });
    // 방 넓이가 통째로 이상하면 치수를 잘못 읽은 거예요 (가장 넓은 침실로 봐요)
    const beds = rooms.map((r, i) => /침실|안방/.test(r.name) && F && F.rooms[i] ? F.rooms[i].areaM2 : null).filter(v => v), big = Math.max(...beds);
    if (!scaleFrom && beds.length > 1 && (big < 6 || big > 32)) whole.push({ k: 'scale', how: 'odd', t: `침실이 ${big.toFixed(1)}㎡로 나와서 집 크기를 잘못 읽은 것 같아요. 아는 길이를 하나만 알려 주시면 집 전체가 맞춰져요.` });
    if (rooms.length && !rooms.some(r => /욕실|화장실/.test(r.name))) whole.push({ k: 'miss', t: '욕실을 찾지 못했어요. 도면에 있으면 이름표를 놓아 주세요.' });
    if (rooms.length && !rooms.some(r => /거실/.test(r.name))) whole.push({ k: 'miss', t: '거실을 찾지 못했어요. 도면에 있으면 이름표를 놓아 주세요.' });
    if (!rooms.length) whole.push({ k: 'miss', t: '방 이름을 읽지 못했어요. 도면을 보고 이름표를 놓아 주세요.' });
    return { rooms: out, whole };
  }
  const areaFromDims = (wM, dM) => (wM > 0 && dM > 0 && wM < 20 && dM < 20) ? Math.round(wM * dM * 100) / 100 : null;
  return { checks, problemRooms, gate, areaFromDims, unnamed };
});
