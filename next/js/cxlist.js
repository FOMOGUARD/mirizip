// 단지 목록을 입주 시기로 묶고 줄 세우기 (첫 화면 '미리 만들어 둔 단지')
// samples/catalog.json의 moveIn은 'YYYY-MM'. 모르면 빈 글자로 두고 '미정'으로 보여요. moved: 입주가 이미 시작된 것을 확인한 단지
const CxList = (() => {
  const ym = s => { const m = /^(\d{4})-(\d{2})$/.exec(s || ''); return m ? { y: +m[1], m: +m[2], n: +m[1] * 12 + +m[2] - 1 } : null; };
  const month = d => d.getFullYear() * 12 + d.getMonth();
  // 묶음: 앞으로 입주할 곳은 반년씩, 지난 곳은 '입주한 단지', 모르면 '미정'
  const bucket = (c, now) => { const t = ym(c.moveIn); if (!t) return c.moved ? { id: 'done', label: '입주한 단지' } : { id: 'tbd', label: '미정' };
    if (c.moved || t.n < month(now)) return { id: 'done', label: '입주한 단지' };
    const h = t.m <= 6 ? 1 : 2; return { id: `${t.y}h${h}`, label: `${t.y}년 ${h === 1 ? '상반기' : '하반기'}` }; };
  const text = c => { const t = ym(c.moveIn); return t ? `${t.y}년 ${t.m}월 입주${c.moved ? '' : ' 예정'}` : c.moved ? '입주한 단지' : '입주 시기 미정'; };
  // 줄: 입주가 가까운 예정 단지 → 최근에 입주한 단지 → 미정
  const sort = (list, now) => { const k = c => { const b = bucket(c, now).id, t = ym(c.moveIn); return b === 'tbd' ? [2, 0] : b === 'done' ? [1, t ? -t.n : 0] : [0, t.n]; };
    return list.map((c, i) => [c, k(c), i]).sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1] || a[2] - b[2]).map(a => a[0]); };
  const buckets = (list, now) => { const o = []; sort(list, now).forEach(c => { const b = bucket(c, now), e = o.find(x => x.id === b.id); if (e) e.n++; else o.push({ ...b, n: 1 }); }); return o; };
  const words = c => [c.name, c.alias, c.region, c.supplier, text(c), c.moveIn].filter(Boolean).join(' ').toLowerCase();
  const match = (c, q) => { const w = words(c), flat = w.replace(/\s/g, ''); return q.trim().toLowerCase().split(/\s+/).every(k => w.includes(k) || flat.includes(k)); };
  return { bucket, text, sort, buckets, match };
})();
if (typeof module !== 'undefined') module.exports = CxList;
