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
  const areaFromDims = (wM, dM) => (wM > 0 && dM > 0 && wM < 20 && dM < 20) ? Math.round(wM * dM * 100) / 100 : null;
  return { problemRooms, gate, areaFromDims, unnamed };
});
