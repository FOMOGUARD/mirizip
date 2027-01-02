// 미리쏙 3D 뷰어: house.json 하나를 읽어 3D 집을 만들고 둘러보기·측정을 제공해요.
// 주소 예: viewer.html?house=samples/goyang-55a
(async () => {
const $ = id => document.getElementById(id);
// 길게 누르기(iOS 텍스트/전체 선택·복사 메뉴)가 가구 잡기와 겹치지 않게 막아요. 입력칸은 그대로 둬요.
const noSelect = e => { if (!e.target.closest || !e.target.closest('input,textarea,select,[contenteditable]')) e.preventDefault(); };
document.addEventListener('contextmenu', noSelect);
document.addEventListener('selectstart', noSelect);
const params = new URLSearchParams(location.search);
// 카카오톡 공유 자리: 설정값(js/config.js) 또는 주소의 ?kakao=1/0 (시험용)
const kakaoOn = params.has('kakao') ? params.get('kakao') === '1' : !!(window.MIRIJIP_CONFIG && window.MIRIJIP_CONFIG.kakaoShare);
// 링크 주소는 # 뒤만 다를 때가 있어요. 그러면 브라우저가 화면을 새로 열지 않아 보던 집이 그대로 남으니, 집 정보가 바뀌면 직접 새로 열어요
const linkPart = h => (h.match(/[#&][sd]=[^&]*/) || [''])[0], linkNow = linkPart(location.hash);
addEventListener('hashchange', () => { if (linkPart(location.hash) !== linkNow) location.reload(); });
// 받은 링크: #s=(등록된 집 이름.)짧은 글자 → js/link.js로 풀어요. #d=는 12/30 전에 보낸 긴 링크예요 (계속 열려야 해요)
const linkS = location.hash.match(/[#&]s=(?:([\w/-]+)\.)?([\w-]+)/), linkD = linkS ? linkS[2] : (location.hash.match(/[#&]d=([^&]+)/) || [])[1];
const base = (linkS && linkS[1] ? 'samples/' + linkS[1] : params.get('house') || 'samples/goyang-55a').replace(/[^a-zA-Z0-9_\-/]/g, '').replace(/\/+$/, '');

function fail(msg) { const l = $('loading'); if (!l) return; l.textContent = ''; l.style.zIndex = 'auto'; const t = document.createElement('span'); t.textContent = msg; const b = document.createElement('button'); b.type = 'button'; b.textContent = '다시 시도하기'; b.style.cssText = 'display:block;margin:12px auto 0;min-height:44px;padding:0 20px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--card,#fff);color:inherit;font:inherit;cursor:pointer'; b.onclick = () => location.reload(); l.append(t, b); }
if (!window.THREE || !THREE.OrbitControls) return fail('3D 화면을 여는 데 필요한 파일을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');

let house, floorUrl;
// 링크로 받은 집: 주소 # 뒤에 집 구조와 가구 배치가 압축돼 들어 있어요 (서버 없이 링크만으로 열려요)
async function unpackLink(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/'), bin = atob(b64), u8 = Uint8Array.from(bin, c => c.charCodeAt(0));
  if (!window.DecompressionStream) throw new Error('old');
  const txt = await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  return JSON.parse(txt);
}
const hashStr = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
let shared = null;
// 어느 집인지 모르는 주소면 예시 집을 대신 보여주지 않아요 (받은 사람이 그 집으로 잘못 알 수 있어요)
if (!linkD && (params.has('s') || linkPart(location.hash) || (!params.get('house') && !params.get('local')))) return fail('링크에 집 정보가 없어요. 링크가 잘렸을 수 있으니, 보낸 사람에게 링크를 다시 받아 전체를 열어주세요.');
if (linkD) { try { shared = linkS ? MirissokLink.unpack(linkD) : await unpackLink(linkD); } catch (e) { return fail('링크가 잘렸거나 이 브라우저가 너무 오래됐어요. 링크 전체를 복사해 최신 브라우저에서 열어주세요.'); } }
let localId = shared ? null : params.get('local');
let KEY = shared ? 'link:' + hashStr(linkD) : (params.get('local') || base);
try {
  if (shared && shared.h) {
    house = shared.h; floorUrl = null;   // 평면도 그림은 링크에 담지 않아서, 방 모양으로 바닥을 새로 그려요
  } else if (localId) {
    // 내가 만든 집: 이 브라우저의 저장소에서 읽어요
    const rec = typeof MirijipStore !== 'undefined' && await MirijipStore.get(localId);
    if (!rec) throw new Error('none');
    house = rec.house; floorUrl = URL.createObjectURL(rec.image);
  } else {
    const r = await fetch(base + '/house.json');
    if (!r.ok) throw new Error(r.status);
    house = await r.json();
    // 미리 등록한 집(floor.redraw)은 팸플릿 그림을 쓰지 않고 방 모양으로 바닥을 새로 그려요 (?draw=1로 시험 가능)
    floorUrl = house.floor.redraw || params.get('draw') === '1' ? null : base + '/' + house.floor.image;
  }
} catch (e) { return fail(localId ? '이 브라우저에서 저장된 집을 찾지 못했어요. 만든 브라우저에서 열어주세요.' : '집 정보를 찾지 못했어요. 주소를 확인해 주세요.'); }

const house0 = JSON.parse(JSON.stringify(house));
if (typeof mjT === 'function') mjT('house_view', { kind: shared ? 'link' : localId ? 'mine' : 'sample', house: localId ? 'mine' : base });   // 불러온 그대로의 집 (치수 고치기·되돌리기에 써요)
// ---------- 옆 패널 ----------
if (shared) { const b = $('sharedNote'); b.hidden = false; b.textContent = '링크로 받은 집이에요' + (shared.n ? ` · '${String(shared.n).slice(0, 30)}' 배치` : '') + '. 여기서 가구를 옮겨도 보낸 사람의 배치는 바뀌지 않고, 이 기기에만 저장돼요.'; }
document.title = house.name + ' 3D 둘러보기 | 미리쏙';
$('title').textContent = house.name + ' 3D 둘러보기';
// 받침이 있으면 '으로'·'을', 없거나 ㄹ이면 '로'. 숫자·영어로 끝나 알 수 없으면 '(으)로'로 둬요
const roFor = t => { const c = String(t).replace(/['")\]]+$/, '').slice(-1).charCodeAt(0) - 44032; return c >= 0 && c < 11172 ? (c % 28 && c % 28 !== 8 ? '으로' : '로') : '(으)로'; };
$('src').textContent = [house.complex, house.source].filter(Boolean).join(', ') + (house.source ? roFor(house.source) + ' 만든 모델이에요.' : '');
if (house.exclusiveAreaM2) {
  $('area').textContent = house.exclusiveAreaM2.toFixed(2) + '㎡';
  $('pyeong').textContent = '주거전용, 약 ' + (house.exclusiveAreaM2 * 0.3025).toFixed(1) + '평';
  $('pkArea').textContent = house.exclusiveAreaM2.toFixed(2) + '㎡ · 약 ' + (house.exclusiveAreaM2 * 0.3025).toFixed(1) + '평';
}
{ const c = params.get('c'); if (c && /^[\w-]+$/.test(c)) document.querySelector('.home').href = './?c=' + c + '#find'; }   // 단지에서 왔으면 처음으로 = 그 단지 목록
$('note').textContent = (house.note || '') + ' 천장 높이는 ' + house.ceilingM + 'm로 잡았어요.' + (localId ? ' 이 집은 지금 쓰는 브라우저에만 저장돼 있어요. 저장 메뉴의 [내 집 파일로 보관]으로 파일을 남겨 두면 다른 기기에서도 열 수 있어요.' : '');
const rooms = house.rooms || [];
// 실별면적 표는 발코니 확장 전 면적이라, 점선 바깥 확장 부분(extM2)을 더해 지금 3D와 같은 '확장 후' 면적을 보여줘요
const extSum = Math.round(rooms.reduce((a, r) => a + (r.areaM2 && r.extM2 ? r.extM2 : 0), 0) * 100) / 100;
if (extSum > 0) {
  $('thNow').textContent = '확장 후'; $('thPre').hidden = false;
  $('extBox').hidden = false;
  const base = house.exclusiveAreaM2;
  $('extNow').textContent = base ? '발코니 확장 후 약 ' + (base + extSum).toFixed(2) + '㎡ (약 ' + ((base + extSum) * 0.3025).toFixed(1) + '평)' : '발코니 확장으로 약 ' + extSum.toFixed(2) + '㎡ 넓어져요';
  const hasTbl = rooms.some(r => r.src === 'pdf');
  if (!hasTbl && !base) $('extNow').textContent = '발코니 확장으로 약 ' + extSum.toFixed(1) + '㎡ 넓어진 것으로 보여요';
  $('extTxt').textContent = hasTbl ? '공고 면적(확장 전)에 점선 바깥으로 늘어난 ' + extSum.toFixed(2) + '㎡를 더했어요.' + (house.extZones && house.extZones.length ? ' 보기 설정의 [확장 부분 보기]로 늘어난 바닥을 볼 수 있어요.' : '')
    : '이 평면도에는 실별 면적 표가 없어서, 도면의 점선(확장 전 벽 자리)으로 잰 대략값이에요. 정확한 면적은 면적 표가 있는 PDF로 만들면 나와요.'; $('extTxt').title = '평면도의 점선은 확장 전 바깥벽 자리예요. 늘어난 넓이는 공고와 같은 규칙(바깥벽은 안쪽 면, 방 사이 벽은 가운데까지)으로 쟀어요.';
}
// 3D를 만든 벽 데이터로 방마다 바닥을 직접 재서(js/measure.js) 공고 면적과 대조하고, 가구 놓을 안쪽 치수를 보여줘요
let meas = [], FACTS = { rooms: [], groups: [], lines: [] };
// 방 숫자(넓이·안쪽 가로×세로·이어진 공간 묶음)는 한 곳(js/measure.js facts)에서 계산해서 표·3D 이름표·3D 치수가 같이 써요
try { meas = MirijipMeasure.measure(house); FACTS = MirijipMeasure.facts(house, meas); } catch (e) { console.warn(e); }
const m2 = v => (v / 1000).toFixed(2);
const dimTxt = (x, y) => x && y ? m2(x.len) + '×' + m2(y.len) : '';
const PLAN_AREA = house.areaFrom === 'plan', AREA_NM = PLAN_AREA ? '도면에 적힌 넓이' : '공고 면적';   // 네이버부동산식 도면은 방 이름 아래에 넓이가 적혀 있어요
function roomTable() {
$('rooms').textContent = ''; let nOk = 0, nWarn = 0; const warns = [], whys = [], doneG = new Set();
rooms.forEach((r, i) => {
  const F = FACTS.rooms[i] || {}, g = F.group != null ? FACTS.groups[F.group] : null;
  if (g) { if (doneG.has(g.id)) return; doneG.add(g.id); }
  const tr = document.createElement('tr');
  const now = g ? g.areaM2 : F.areaM2 != null ? F.areaM2 : null, m = meas[i];
  const tdA = document.createElement('td'); tdA.className = 'n'; tdA.textContent = now ? now.toFixed(2) + '㎡' : F.inside != null ? (rooms[F.inside].areaName || rooms[F.inside].name) + '에 포함' : '재지 못함';
  if (F.inside != null) { tdA.classList.add('why'); tdA.title = '벽 없이 이어져 있어 PDF 표에서 함께 적힌 넓이예요'; }
  else if (!now) { tdA.classList.add('why'); tdA.title = F.why || ''; whys.push((r.areaName || r.name) + ': ' + (F.why || '잴 수 없었어요.')); }
  else if (F.areaSrc === 'measured' || g) tdA.title = '3D 벽 안쪽 바닥을 직접 잰 넓이예요';
  // 공고 면적(표 값)이 있는 방만 대조해요. 거실+주방처럼 트인 공간은 나눌 수 없어 대조하지 않아요
  if (!g && m && m.legalM2 && now && r.src === 'pdf' && !m.shared && m.sharedWith == null) {
    const d = m.legalM2 / now - 1, sp = document.createElement('span');
    if (Math.abs(d) <= .03) { sp.className = 'ok'; sp.textContent = '✓'; sp.title = r.extEst != null ? '확장 전 면적은 PDF 표 값, 늘어난 넓이(' + r.extM2.toFixed(2) + '㎡)는 3D 벽으로 직접 잰 값이에요' : '3D에서 잰 넓이 ' + m.legalM2.toFixed(2) + '㎡, ' + AREA_NM + (PLAN_AREA ? '와 ' : '과 ') + (d * 100).toFixed(1) + '% 차이'; nOk++; }
    else { sp.className = 'warn'; sp.textContent = '⚠'; sp.title = '3D에서 잰 넓이 ' + m.legalM2.toFixed(2) + '㎡, ' + (d > 0 ? '+' : '') + (d * 100).toFixed(1) + '% 차이'; nWarn++; warns.push(r.name + '(3D ' + m.legalM2.toFixed(2) + '㎡, ' + (d > 0 ? '+' : '') + (d * 100).toFixed(1) + '%)'); }
    tdA.appendChild(sp);
  }
  // 표에는 공고 표의 이름(예: 거실·주방·식당·복도)을, 3D 이름표에는 평면도 이름(거실)을 써요. 이어진 공간은 이름을 모아 한 줄로
  const nmTxt = g ? g.names.join('·') : (r.areaName || r.name);
  const cells = [nmTxt];
  if (extSum > 0) cells.push(!g && r.extM2 && r.areaM2 ? r.areaM2.toFixed(2) : !g && r.areaM2 ? '같음' : '');
  const dt = g ? dimTxt(g.x, g.y) : dimTxt(F.x, F.y);
  cells.push(dt ? (g ? '가장 긴 곳 ' : F.open ? '이어진 곳까지 ' : '') + dt : '재지 못함');
  cells.forEach((t, k) => { const td = document.createElement('td'); if (k) td.className = 'n'; if (extSum > 0 && k === 1) td.className = 'n pre'; if (k === cells.length - 1 && k) td.className = 'n dim' + (dt ? '' : ' why'); td.textContent = t; tr.appendChild(td); if (k === 0) tr.appendChild(tdA); });
  if (!dt && !g) whys.push(nmTxt + ': ' + (F.dimWhy || '가로·세로를 잴 수 없었어요.'));
  // 방 이름을 누르면 그 방으로 가요
  const gi = g ? g.tagOn : i, nm = tr.firstChild, b = document.createElement('button'); b.className = 'goname'; b.textContent = nmTxt; b.title = rooms[gi].name + roFor(rooms[gi].name) + ' 가기'; b.onclick = () => goRoom(gi);
  nm.textContent = ''; nm.appendChild(b);
  if (g) { const sm = document.createElement('small'); sm.className = 'gnote'; sm.textContent = '벽 없이 이어진 공간'; nm.appendChild(sm); }
  $('rooms').appendChild(tr);
});
// 숫자 기준 안내: 이용자가 가구 크기를 판단하는 숫자라 무엇을 잰 값인지 분명히 적어요
const KIJUN = '안쪽 치수는 벽 안쪽 면부터 맞은편 벽 안쪽 면까지 잰 가로×세로(m)예요(벽 두께를 뺀, 가구를 놓을 수 있는 크기). 방 이름 자리에서 재고, 3D 전체 치수 화살표와 같은 숫자예요. 넓이는 ' + (PLAN_AREA ? '도면에 적혀 있는 방은 그 값(방 사이 벽 두께의 절반까지 포함), 적혀 있지 않은 방은' : 'PDF 면적 표가 있는 방은 표 값(공고 면적: 방 사이 벽 두께의 절반까지 포함), 표가 없는 방은') + ' 3D 벽 안쪽 바닥을 잰 값이에요.'
  + (FACTS.groups.length ? ' 벽 없이 이어진 곳(' + FACTS.groups.map(g => g.names.join('·')).join(' / ') + ')은 방마다 나눌 벽이 없어서 한 공간으로 쟀어요. 가로×세로는 그 공간에서 가장 긴 곳이에요.' : '')
  + (whys.length ? ' 재지 못한 곳: ' + whys.join(' / ') : '') + ' 방 이름을 누르면 그 방으로 가요.';
if (nOk + nWarn) {
  $('chkNote').hidden = false;
  $('chkNote').textContent = '✓는 3D 벽으로 직접 잰 넓이가 ' + AREA_NM + (PLAN_AREA ? '와' : '과') + ' 3% 안에서 맞는 방이에요(' + nOk + '곳). ' + (nWarn ? '⚠ 방은 차이가 커서 확인이 필요해요: ' + warns.join(', ') + '. ' : '') + KIJUN;
} else if (FACTS.rooms.some(f => f.x || f.y)) {
  $('chkNote').hidden = false; $('chkNote').textContent = KIJUN;
}
}
roomTable();
if (house.areas && house.areas.length) {
  house.areas.forEach(([k, v]) => {
    const tr = document.createElement('tr');
    const a = document.createElement('td'); a.textContent = k;
    const b = document.createElement('td'); b.className = 'n'; b.textContent = v + '㎡';
    tr.append(a, b); $('areas').appendChild(tr);
  });
} else $('areasBox').hidden = true;

// 기다리는 화면은 3D가 처음 그려질 때까지 둬요 (예전에는 여기서 바로 없애서 빈 화면이 보였어요).
let loadEl = $('loading');
function loaded() {
  const l = loadEl; if (!l) return; loadEl = null; clearTimeout(loadLate);
  l.style.pointerEvents = 'none'; l.classList.add('done'); setTimeout(() => l.classList.add('out'), 420); setTimeout(() => l.remove(), 800);
}
const loadLate = setTimeout(loaded, 15000);   // 무슨 일이 있어도 화면을 계속 가리지는 않아요

// ---------- 장면 ----------
const view = $('view'), cv = $('cv');
const H = house.ceilingM || 2.3, HEAD = house.doorHeadM || 2.1, R = 230;
const fr = house.floor.rectMm;
const CX = (fr[0] + fr[2]) / 2, CY = (fr[1] + fr[3]) / 2;
const wx = x => (x - CX) / 1000, wz = y => (y - CY) / 1000;

const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.75 : 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, .03, 120);
const darkQ = matchMedia('(prefers-color-scheme: dark)');
let skyTex = null, mode = 'ov', doll = params.get('doll') !== '0', dollReady = false, dollStageBuilt = null;   // 기본 전체보기는 미니어처 스타일, ?doll=0이면 예전 보기
// 높은 층 창밖: 눈높이가 20층쯤(약 55m)일 때 보이는 아파트 단지·나무·먼 산·하늘을 직접 그려요 (외부 사진 없음)
let cityTex = null;
function cityView() {
  if (cityTex) return cityTex; let k = 11; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647, EYE = 55;
  cityTex = canvasTex(2048, 1024, (x, w, h) => {
    const R = w / (Math.PI * 2), hz = h / 2, mix = (c, f, a = 1) => { const q = c.map((v, i) => v + ([214, 226, 236][i] - v) * f); return `rgba(${q.map(Math.round).join(',')},${a})`; };
    const wrap = (cx, ww, f) => { f(cx); if (cx - ww < 0) f(cx + w); if (cx + ww > w) f(cx - w); };
    const sky = x.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#6ea6dc'); sky.addColorStop(.6, '#a9cdec'); sky.addColorStop(1, '#e9f1f5'); x.fillStyle = sky; x.fillRect(0, 0, w, hz + 2);
    const puff = (cx, cy, rx, ry, c, a) => wrap(cx, rx, X => { x.save(); x.translate(X, cy); x.scale(1, ry / rx); const q = x.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); x.fillStyle = q; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore(); });
    for (let i = 0; i < 16; i++) { const cx = rnd() * w, cy = hz * (.5 + rnd() * .38); for (let j = 0; j < 9; j++) puff(cx + (rnd() - .5) * 130, cy + (rnd() - .5) * 14, 22 + rnd() * 42, 7 + rnd() * 11, '255,255,255', .34); }
    for (const [f, amp, c, off] of [[3, 15, [132, 156, 170], 3], [5, 10, [116, 144, 140], 1]]) { x.fillStyle = mix(c, .5); x.beginPath(); x.moveTo(0, hz + 12); for (let i = 0; i <= w; i += 4) { const t = i / w * Math.PI * 2; x.lineTo(i, hz - 3 - amp * (.55 + .3 * Math.sin(t * f + off) + .2 * Math.sin(t * f * 2 + off * 2) + .08 * Math.sin(t * 23))); } x.lineTo(w, hz + 12); x.fill(); }
    const gr = x.createLinearGradient(0, hz, 0, h); gr.addColorStop(0, '#cfdbdb'); gr.addColorStop(.1, '#a9bba6'); gr.addColorStop(.3, '#86a07c'); gr.addColorStop(1, '#6f8868'); x.fillStyle = gr; x.fillRect(0, hz, w, h - hz);
    const road = (a0, d0, ang, wd) => { for (const [k, c] of [[1, [176, 180, 180]], [.05, [236, 236, 228]]]) for (let t = -900; t < 900; t += 6) { const P = t => { const X = Math.cos(a0) * d0 + Math.cos(ang) * t, Y = Math.sin(a0) * d0 + Math.sin(ang) * t, d = Math.hypot(X, Y); return [((Math.atan2(Y, X) / (Math.PI * 2) + 1) % 1) * w, hz + Math.atan(EYE / d) * R, d]; }, A = P(t), B = P(t + 7); if (Math.abs(A[0] - B[0]) > w / 2) continue; x.strokeStyle = mix(c, Math.min(.8, A[2] / 1500)); x.lineWidth = Math.max(.5, wd * k * EYE / (A[2] * A[2]) * R * 1.6 + k); x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); } };
    for (let i = 0; i < 7; i++) road(i * .9 + .3, 110 + (i % 3) * 90, i * .9 + 1.87 + (i % 2) * .3, 16);
    const L = []; for (let i = 0; i < 5200; i++) { const d = 70 + 1400 * rnd() ** 1.25; const a = rnd() * w; for (let j = 0; j < 3; j++) L.push({ d: d * (.97 + rnd() * .06), tr: 1, a: a + (rnd() - .5) * 2200 / d, s: rnd() }); }
    for (let c = 0; c < 64; c++) { const d0 = 200 + 1300 * rnd() ** 1.2, a0 = rnd() * w, hh = 42 + rnd() * 30, tone = [[242, 238, 230], [234, 229, 220], [238, 240, 242], [226, 218, 206]][rnd() * 4 | 0], pt = [[150, 166, 182], [176, 152, 128], [136, 158, 142], [160, 160, 166]][rnd() * 4 | 0]; for (let j = 0; j < 4; j++) { const d = Math.max(190, d0 + (rnd() - .5) * 160); L.push({ d, a: a0 + (rnd() - .5) * 190 / d0 * R * 2, w: 24 + rnd() * 26, h: hh + (rnd() - .5) * 8, tone, pt, t: rnd() }); } }
    L.sort((a, b) => b.d - a.d).forEach(o => { const f = Math.min(.8, o.d / 2300), y0 = hz + Math.atan(EYE / o.d) * R;
      if (o.tr) { const r = Math.max(1.3, (1.7 + o.s * 1.7) / o.d * R), g = 88 + o.s * 44; puff(o.a, y0 - r * .6, r * 1.5, r, mix([g * .8, g * 1.08, g * .62], f).replace(/rgba\(|,1\)/g, ''), .9); return; }
      const ww = o.w / o.d * R, y1 = hz - Math.atan((o.h - EYE) / o.d) * R, H1 = y0 - y1, sd = ww * (.16 + o.t * .2), fl = 2.9 / o.d * R;
      wrap(o.a, ww + sd, X => { x.fillStyle = mix(o.tone.map(v => v * .8), f); x.fillRect(X - sd, y1, sd + .5, H1); x.fillStyle = mix(o.tone, f); x.fillRect(X, y1, ww, H1); x.fillStyle = mix(o.pt, f); x.fillRect(X, y1, ww * .1, H1); x.fillRect(X - sd, y1 - fl * .5, ww + sd, Math.max(.8, fl * .5)); x.fillStyle = mix(o.tone.map(v => v * .9), f); x.fillRect(X + ww * .42, y1 - fl * 1.5, ww * .18, fl * 1.5);
        x.fillStyle = mix([116, 134, 152], f, .62); const u = Math.max(2, Math.round(o.w / 9)), cw = ww * .84 / u; if (fl > 1.3) for (let y = y1 + fl * .6; y < y0 - fl; y += fl) for (let q = 0; q < u; q++) x.fillRect(X + ww * .13 + cw * q + cw * .1, y, cw * .76, fl * .5); }); });
    const hzG = x.createLinearGradient(0, hz - 26, 0, hz + 60); hzG.addColorStop(0, 'rgba(236,242,245,0)'); hzG.addColorStop(.35, 'rgba(236,242,245,.42)'); hzG.addColorStop(1, 'rgba(236,242,245,0)'); x.fillStyle = hzG; x.fillRect(0, hz - 26, w, 86);
  });
  cityTex.mapping = THREE.EquirectangularReflectionMapping; cityTex.wrapT = THREE.ClampToEdgeWrapping; cityTex.minFilter = THREE.LinearFilter; cityTex.generateMipmaps = false; cityTex.needsUpdate = true; return cityTex;
}
// 모든 집을 아늑한 아파트 모형으로 보여요. 집 파일에 mood:"plain"이나 high:false를 적으면 예전처럼 밝은 단색 배경·1층 바깥이에요
const MOOD = house.mood || 'cozy', HIGH = house.high !== false, CALM = !!house.calm;   // calm: 소품을 몇 개만 두는 집
const skyCol = () => { scene.background = doll && mode === 'ov' ? new THREE.Color(MOOD === 'cozy' ? 0xfffdfa : 0xfbf8f3) : mode !== 'ov' && HIGH ? cityView() : mode !== 'ov' && skyTex ? skyTex : new THREE.Color(darkQ.matches ? 0x1c222b : 0xdfe6ee); };   // 1·3인칭에서는 다크 모드여도 창밖은 밝은 하늘
skyCol();
darkQ.addEventListener('change', skyCol);

const FW = (fr[2] - fr[0]) / 1000, FD = (fr[3] - fr[1]) / 1000;
const hemi = new THREE.HemisphereLight(0xfff4e0, 0xcbb59a, .62); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3b8, .95); sun.position.set(-5, 8, 6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 10; sun.shadow.bias = -.0002; sun.shadow.normalBias = .03;
const sc = Math.max(FW, FD) / 2 + (HIGH ? 1.6 : 1); Object.assign(sun.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc, near: 1, far: 30 });
scene.add(sun);
const sun2 = new THREE.DirectionalLight(0xdfeaf5, .32); sun2.position.set(5, 6, -6); scene.add(sun2);
// 하늘빛 그림자(멈춘 화면 전용): sun2가 프레임마다 하늘의 다른 쪽에서 비추고 그 그림자를 모아 구석 그늘을 만들어요. 평소에는 그림자 범위를 0으로 줄여 아무 것도 안 가려요
const SKY = { on: false, r: sc * 1.3 }; sun2.castShadow = true; sun2.shadow.mapSize.set(1024, 1024); sun2.shadow.bias = -.0004; sun2.shadow.normalBias = .035; sun2.shadow.autoUpdate = false;
function skyShadow(on) { SKY.on = on; const c = sun2.shadow.camera, r = on ? SKY.r : 1e-4; Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: .5, far: 40 }); c.updateProjectionMatrix(); sun2.shadow.autoUpdate = on; sun2.shadow.needsUpdate = true; }
skyShadow(false);
const ROOF_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); ROOF_DEPTH.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  if (projectionMatrix[0][0] < ${(1 / (sc * 1.15)).toFixed(6)}) gl_Position = vec4(3., 3., 3., 1.);`); };   // 햇빛을 막는 천장은 하늘빛은 막지 않아요
let envFull = null, envSoft = null;
// ---------- 방 안의 빛 지도 ----------
// 위에서 본 집을 10cm 칸으로 나눠, 칸마다 창빛(r)·램프 빛(g)·구석 그늘(a)을 미리 계산해 둬요. 벽·바닥·가구 재질이 모두 이 그림 한 장을 읽어요.
// 벽이 빛을 막는 것까지 계산하면서도 실제 전등을 여러 개 켜는 것보다 훨씬 가벼워요 (휴대폰용). 계산은 아래 bakeLight가 해요.
const WALL_GRAIN = `
  float wgN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
  float wgH(vec2 p) { return wgN(p * vec2(110., 330.)) + .6 * wgN(p * vec2(300., 170.)); }
  vec3 wallGrain(vec3 n) { vec3 w = inverseTransformDirection(n, viewMatrix); if (abs(w.y) > .5) return n; vec3 t = normalize(vec3(-w.z, 0., w.x)); vec2 p = vec2(dot(vRl, t), vRl.y); float e = .0012, h = wgH(p); vec2 g = vec2(wgH(p + vec2(e, 0.)) - h, wgH(p + vec2(0., e)) - h) * rlGrain; return normalize((viewMatrix * vec4(w - t * g.x - vec3(0., g.y, 0.), 0.)).xyz); }`;   // 사진에서만 보이는 벽지의 잔잔한 결
// 오래 걸리는 사진 전용: 빛이 실제 물리처럼 퍼지게(코사인·거리 제곱) 하고, 바닥에 진짜 나뭇결과 방이 비친 모습을 입혀요
THREE.ShaderChunk.lights_pars_begin = 'uniform float rlReal;\n' + THREE.ShaderChunk.lights_pars_begin
  .replace('float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );', 'float distanceFalloff = rlReal > 0. ? 1.0 / ( lightDistance * lightDistance + 0.12 ) : 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );')
  .replace('return smoothstep( coneCosine, penumbraCosine, angleCosine );', 'return rlReal > 0. ? max( angleCosine, 0. ) * smoothstep( coneCosine, coneCosine + .05, angleCosine ) : smoothstep( coneCosine, penumbraCosine, angleCosine );');
const FLOOR_PARS = `
  uniform sampler2D rlOak, rlMir; uniform mat4 rlMirM; uniform vec4 rlMirK; vec3 flN = vec3(0.);
  float flH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float srgbL(float c) { return pow(c, 2.2); }`;
const FLOOR_MAP = `
#ifdef USE_MAP
  if (rlReal > 0.) { vec3 mean = texture2D(map, vUv, 4.5).rgb * diffuse;
    if (mean.r - mean.b > .1 * mean.r) { vec2 q = vRl.xz; float row = floor(q.y / .165), off = flH(vec2(row, 3.)) * 1.22, col = floor((q.x + off) / 1.22), id = flH(vec2(row, col));
      vec2 u = vec2((q.x + off) / .82 + id * 7.3, (fract(q.y / .165) * .165 + id * 5.) / .55); vec3 g = texture2D(rlOak, u).rgb / .745; float e = min(min(fract(q.y / .165), 1. - fract(q.y / .165)) * .165, min(fract((q.x + off) / 1.22), 1. - fract((q.x + off) / 1.22)) * 1.22);
      diffuseColor.rgb = mean * pow(g, vec3(1.35)) * (.9 + .2 * flH(vec2(id, 9.))) * mix(.5, 1., smoothstep(.0004, .0022, e)); } }
#endif
`;
const FLOOR_MIRROR = `
  if (rlMirK.x > 0.) { vec4 m = rlMirM * vec4(vRl, 1.); vec2 uv = m.xy / m.w; float c = saturate(dot(normal, normalize(vViewPosition))); reflectedLight.indirectSpecular += texture2D(rlMir, uv + rlMirK.zw).rgb * rlMirK.y * (.045 + .955 * pow(1. - c, 5.)); }`;
// 사진용 빛이 벽·바닥 바로 앞에 놓였을 때 그 둘레만 하얗게 타지 않게, 아주 가까운 거리의 세기를 눌러요 (평소 화면은 안 써요)
for (const k in THREE.ShaderChunk) THREE.ShaderChunk[k] = THREE.ShaderChunk[k].replace('max( pow( lightDistance, decayExponent ), 0.01 )', 'max( pow( lightDistance, decayExponent ), 0.07 )');
const RL = { rlGrade: { value: 0 }, rlReal: { value: 0 }, rlIbl: { value: 1 }, rlOak: { value: null }, rlMir: { value: null }, rlMirM: { value: new THREE.Matrix4() }, rlMirK: { value: new THREE.Vector4() }, rlGrain: { value: 0 }, rlMap: { value: null }, rlMin: { value: new THREE.Vector2(-FW / 2, -FD / 2) }, rlInv: { value: new THREE.Vector2(1 / FW, 1 / FD) }, rlK: { value: new THREE.Vector4(0, 0, 0, 1) }, rlCove: { value: 0 }, rlTint: { value: new THREE.Vector3(1, .66, .34) }, rlLeaf: { value: new THREE.Vector4() }, rlObj: { value: null }, rlObjK: { value: 0 }, rlTile: { value: new THREE.Vector3(1, 1, 1) } };   // rlTile: 마루에 입히는 따뜻한 색을 타일(투명도 97%로 표시)에는 덜 입혀요
   // rlObj: 가구가 벽에 드리우는 부드러운 그림자 지도(r 차지한 정도, g 높이, b 벽이 모인 구석)   // rlK: 창빛, 램프 빛, 그늘 세기, 벽 높이 비율. rlCove: 천장 둘레 간접등이 벽을 타고 내려오는 빛
// 창밖 나뭇잎 사이로 들어온 햇살: 해(첫 번째 방향 빛)에만 얼룩을 입혀요. 하늘빛에는 입히지 않아요
const LEAF_LIGHT = `float lfK = 1.;
  if (rlLeaf.w > 0. && rlK.x > 0.) { vec2 q = vRl.xz - rlLeaf.xy * (vRl.y / rlLeaf.z); vec3 ln = inverseTransformDirection(normal, viewMatrix); float ls = 1. - abs(ln.y), lb = texture2D(rlMap, (vRl.xz + ln.xz * .15 - rlMin) * rlInv).b, lf = lfN(mat2(.8, .6, -.6, .8) * q * vec2(2.2, 4.6)) * .6 + lfN(mat2(.5, -.87, .87, .5) * q * vec2(6., 11.)) * .4, gu = abs(fract(dot(q, normalize(vec2(-rlLeaf.y, rlLeaf.x))) / .58) - .5) * .58, gv = abs(fract(q.y / .74 + .3) - .5) * .74, pane = smoothstep(.012, .05, gu) * smoothstep(.01, .055, gv); lfK = mix(1., smoothstep(.33, .55, lf) * mix(.25, 1., pane), rlLeaf.w * (1. - lb * ls) * (1. - step(${(H - .03).toFixed(3)}, vRl.y / rlK.w))); }
` + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, geometry, directLight );', 'getDirectionalLightInfo( directionalLight, geometry, directLight ); if ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= lfK;');
THREE.MeshStandardMaterial.prototype.customProgramCacheKey = function () { return 'rl' + (this.userData.cloth ? 'c' : '') + (this.userData.glow ? 'g' : '') + (this.userData.stucco ? 's' : '') + (this.userData.noleaf ? 'n' : '') + (this.userData.fill ? 'w' : ''); };   // 천·전등갓은 셰이더가 조금 달라요
THREE.MeshStandardMaterial.prototype.onBeforeCompile = function (sh) {
  Object.assign(sh.uniforms, RL);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRl;').replace('#include <project_vertex>', '#include <project_vertex>\nvRl = (modelMatrix * vec4(transformed, 1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRl; uniform sampler2D rlMap; uniform vec2 rlMin, rlInv; uniform vec4 rlK; uniform float rlGrain, rlIbl, rlCove, rlGrade; uniform vec3 rlTint, rlTile; uniform vec4 rlLeaf; uniform sampler2D rlObj; uniform float rlObjK; float lfN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }' + (this.userData.wall ? WALL_GRAIN : this.userData.floor ? FLOOR_PARS : ''))
    .replace('#include <map_fragment>', '#include <map_fragment>' + (this.userData.stucco ? '\n  { vec2 sp = abs(vRl.y) > 0. ? vec2(vRl.x + vRl.y * .37, vRl.z + vRl.y * .93) : vRl.xz; diffuseColor.rgb *= .955 + .05 * lfN(sp * 95.) + .04 * lfN(sp * 38.) + .03 * lfN(sp * 3.1); }\n' : '') + (this.userData.floor ? '\n#ifdef USE_MAP\n  diffuseColor.rgb *= mix(vec3(1.), rlTile / max(diffuse, vec3(.02)), smoothstep(.994, .976, diffuseColor.a) * step(.9, diffuseColor.a));\n#endif\n' : '') + (this.userData.floor && !this.userData.own ? FLOOR_MAP : ''))
    .replace('#include <lights_fragment_begin>', this.userData.noleaf ? '#include <lights_fragment_begin>' : LEAF_LIGHT)
    .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n  iblIrradiance *= rlReal > 0. ? 0. : rlIbl;' + (this.userData.floor ? '\n  if (rlReal > 0.) { radiance = vec3(0.); clearcoatRadiance = vec3(0.); }' : ''))
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + (this.userData.floor ? FLOOR_MIRROR : ''))
    .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  if (rlGrade > 0.) { vec3 gc = max(gl_FragColor.rgb, 0.); float gl = dot(gc, vec3(.2126, .7152, .0722)); gc = max(mix(vec3(gl), gc, 1.1), 0.) * mix(vec3(1.025, .98, .93), vec3(1.01, .98, .965), smoothstep(.7, 1., gl)); gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(gc, vec3(1.19)), rlGrade); }   // 아늑한 집: 조금 더 진하고 따뜻하게')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (this.userData.glow ? '\n  totalEmissiveRadiance *= mix(vec3(.96, .74, .6), vec3(1.), smoothstep(.45, .97, vColor.g));' : ''))
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (this.userData.wall ? '\n  if (rlGrain > 0.) normal = wallGrain(normal);' : '')).replace('#include <aomap_fragment>', (this.userData.cloth ? '{ float fz = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5); reflectedLight.directDiffuse *= 1. + .45 * fz; reflectedLight.indirectDiffuse *= 1. + .35 * fz; reflectedLight.directSpecular *= .3; }   // 천 가장자리의 보송한 잔털\n' : '') + `if (rlReal > 0.) { reflectedLight.directSpecular *= metalnessFactor * .5; }   // 빛 자리마다 생기는 점 모양 반짝임을 빼요. 반짝임은 방 사진(환경 반사)이 맡아요
#include <aomap_fragment>
  if (rlK.x + rlK.y + rlK.z > 0.) {
    vec3 rn = inverseTransformDirection(geometry.normal, viewMatrix); vec4 L = texture2D(rlMap, (vRl.xz + rn.xz * .15 - rlMin) * rlInv); L.rg *= L.rg;
    float y = vRl.y / rlK.w, side = 1. - abs(rn.y), low = 1. - smoothstep(0., .45, y);
    float ao = 1. - rlK.z * (1. - L.a) * mix(1. - smoothstep(.02, .5, y), .75, side) - rlK.z * .22 * side * low * low;
    if (rlCove > 0.) { vec3 ow = mix(vec3(1.), vec3(.72, .785, .925) * (.9 + .16 * smoothstep(.2, 2.3, y)), L.b * side); reflectedLight.directDiffuse *= ow; reflectedLight.indirectDiffuse *= ow; }   // 바깥벽은 회베이지
    reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .5);
    if (rlK.w < 1. && y > ${(H - .02).toFixed(3)}) reflectedLight.directDiffuse *= 1. - .9 * side;   // 낮춘 벽보다 키 큰 가구(냉장고·책장)의 옆면에 햇빛 경계가 줄처럼 생기지 않게
    if (rlK.w >= 1.) reflectedLight.directDiffuse *= 1. - side * smoothstep(${(H - .09).toFixed(3)}, ${(H - .04).toFixed(3)}, vRl.y);   // 걸을 때 벽 맨 위에 햇빛이 톱니처럼 새지 않게
    reflectedLight.directDiffuse *= 1. - .68 * L.b * side * step(.001, rlK.x);   // 집 바깥벽은 햇빛에 하얗게 날아가지 않게
    reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .76, .55) * .16 * side * (1. - L.b) * (1. - smoothstep(.1, 1.1, y));   // 마루에서 벽으로 되비치는 따뜻한 빛
    vec4 rlo = rlObjK > 0. ? texture2D(rlObj, (vRl.xz + rn.xz * .15 - rlMin) * rlInv) : vec4(0.); float room = rlObjK > 0. ? clamp(.22 + 2.3 * L.g, 0., 1.5) : 1.;   // 방마다 다른 밝기와 빛 색
    if (rlCove > 0.) { float dn = max(0., ${H.toFixed(3)} - y); reflectedLight.indirectDiffuse += material.diffuseColor * mix(vec3(1., .79, .6), vec3(.93, .89, .84), rlo.a) * rlCove * room * (1. - L.b) * (side * (.85 * exp(-dn * 2.6) + .3 * exp(-dn * .9)) + .5 * max(0., -rn.y) * (.4 + 1.1 * (1. - L.a))) * mix(1., ao, .5) + material.diffuseColor * vec3(.96, .91, .88) * (.075 + .2 * smoothstep(.25, -.35, dot(rn.xz, rlLeaf.xy)) + .1 * (1. - clamp(reflectedLight.directDiffuse.g * 4., 0., 1.))) * L.b * side; }   // 위에서 벽을 타고 내려오며 옅어지는 간접등
    float up = (vRl.y - .95) * .9;
    reflectedLight.indirectDiffuse += material.diffuseColor * (vec3(1., .93, .82) * L.r * rlK.x * (.75 + .25 * rn.y) + mix(rlTint, vec3(.95, .91, .86), rlo.a) * L.g * rlK.y / (1. + up * up * 1.6)) * ao;
    if (rlObjK > 0.) { vec4 o = texture2D(rlObj, (vRl.xz + rn.xz * .1 - rlMin) * rlInv); float hh = o.g / max(o.r, .02) * 2.5;
      float sh = smoothstep(.05, .5, o.r) * (1. - smoothstep(hh - .12, hh + .22, y)) * side * .52 + smoothstep(.54, .82, o.b) * .42 * side + (1. - smoothstep(0., .28, y)) * side * .24;
      reflectedLight.indirectDiffuse *= 1. - min(.56, sh * .8) * rlObjK * (1. - L.b) * vec3(.94, 1., 1.05); }   // 가구 뒤 벽과 방 구석에 지는 부드러운 그림자
    ${this.userData.fill ? 'if (rlCove > 0. && rlK.w < 1.) { vec3 wi = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) / max(material.diffuseColor, vec3(.02)); reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .93, .88) * .34 * side * (1. - L.b) * (1. - smoothstep(.15, 1.0, wi.g)) * (.55 + .45 * smoothstep(0., 1.2, y)); reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .97, .95) * .5 * side * smoothstep('+(H - .03).toFixed(3)+', '+(H - .012).toFixed(3)+', y); }' : ''}   // 등이 없는 방의 벽도 탁한 밤색으로 가라앉지 않게
  }`);
};
// 환경광: 따뜻한 창빛이 있는 방을 절차적으로 만들어 반사와 간접광으로 써요 (외부 파일 없음)
try {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xf3e7d3);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({ color: 0xfff1d6 }));
  win.position.set(-8, 5, 4); win.lookAt(0, 1, 0); envScene.add(win);
  const bounce = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ color: 0xd9c3a3 }));
  bounce.rotation.x = Math.PI / 2; bounce.position.y = -3; envScene.add(bounce);
  const skyP = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ color: 0xeaf2f8 }));
  skyP.rotation.x = Math.PI / 2; skyP.position.y = 9; envScene.add(skyP);
  const pmrem = new THREE.PMREMGenerator(renderer);
  envFull = pmrem.fromScene(envScene, .04).texture; scene.environment = envFull;
  // 미니어처용: 같은 방을 어둡게 한 번 더 구워요. 사방에서 고르게 밝으면 그림자와 색이 하얗게 날아가요
  envScene.background.multiplyScalar(.5); [win, bounce, skyP].forEach(m => m.material.color.multiplyScalar(.5));
  envSoft = pmrem.fromScene(envScene, .04).texture;
} catch (e) { /* 환경광 실패해도 기존 조명으로 동작해요 */ }

// ---------- 재질 ----------
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
// 욕실 벽 타일: 400mm 정사각 베이지그레이 포세린 열여섯 장(한 장이 1.6m). 시멘트처럼 은은한 얼룩, 장마다 조금씩 다른 색, 가늘고 밝은 줄눈
const TILE_M = 1.6, tileTex = canvasTex(1024, 1024, (x, w, h) => {
  const n = 4, q = w / n; let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = (R() - .5) * 9, a = i * q, b = j * q; x.save(); x.beginPath(); x.rect(a, b, q, q); x.clip(); x.fillStyle = `rgb(${[204, 191, 174].map(c => Math.round(c + v))})`; x.fillRect(a, b, q, q);
    for (let k = 0; k < 42; k++) { const r = 14 + R() * 84, px = a + R() * q, py = b + R() * q, o = .012 + R() * .034; x.save(); x.translate(px, py); x.rotate(R() * 3); x.scale(1, .35 + R() * .6); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, k % 2 ? `rgba(255,246,230,${o})` : `rgba(112,96,76,${o})`); g.addColorStop(1, k % 2 ? 'rgba(255,246,230,0)' : 'rgba(112,96,76,0)'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); }
    for (let k = 0; k < 420; k++) { x.fillStyle = k % 2 ? `rgba(255,250,240,${R() * .14})` : `rgba(90,76,58,${R() * .12})`; x.fillRect(a + R() * q, b + R() * q, 1 + R() * 1.6, 1 + R() * 1.6); }
    x.fillStyle = 'rgba(255,250,240,.28)'; x.fillRect(a + 2, b + 2, q - 4, 1.4); x.fillStyle = 'rgba(80,66,48,.26)'; x.fillRect(a + 2, b + q - 3.6, q - 4, 1.6); x.fillRect(a + q - 3.4, b + 2, 1.4, q - 4); x.restore(); }
  x.fillStyle = '#ece4d8'; for (let k = 0; k <= n; k++) { x.fillRect(k * q - 2.5, 0, 5, h); x.fillRect(0, k * q - 2.5, w, 5); }
});
// 조리대 상판: 옅은 결이 흐르는 밝은 인조대리석 (한 장이 1.2m)
const stoneTex = canvasTex(1024, 1024, (x, w, h) => {
  x.fillStyle = '#dfd5c9'; x.fillRect(0, 0, w, h); const wrap = f => { for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) { x.save(); x.translate(a, b); f(); x.restore(); } };
  for (let k = 0; k < 60; k++) { const px = Math.random() * w, py = Math.random() * h, r = 60 + Math.random() * 150, a = .08 + Math.random() * .09; wrap(() => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, k % 3 ? `rgba(196,184,168,${a})` : `rgba(255,255,255,${a * 2})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }); }
  for (let k = 0; k < 26; k++) { let px = Math.random() * w, py = Math.random() * h, a = .5 + Math.random() * .7; const P = [[px, py]]; for (let i = 0; i < 26; i++) { a += (Math.random() - .5) * .9; a = Math.max(.1, Math.min(1.4, a)); px += Math.cos(a) * 20; py += Math.sin(a) * 20; P.push([px, py]); } wrap(() => { x.strokeStyle = `rgba(150,136,118,${.13 + (k % 5) * .05})`; x.lineWidth = .8 + (k % 4) * .7; x.beginPath(); P.forEach(([u, v], i) => i ? x.lineTo(u, v) : x.moveTo(u, v)); x.stroke(); }); }
  for (let i = 0; i < 15000; i++) { const z = 1.6 + Math.random() ** 2 * 6; x.fillStyle = `rgba(${i % 3 ? '140,122,102' : '255,255,255'},${Math.random() * .42})`; x.fillRect(Math.random() * w, Math.random() * h, z, z); }
});
// 거울: 회청색 바탕에 비스듬한 빛 반사 줄
const mirrorTex = canvasTex(128, 256, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w * .6, h); g.addColorStop(0, '#d3cec4'); g.addColorStop(.5, '#b7b1a6'); g.addColorStop(1, '#a39b8f');
  x.fillStyle = g; x.fillRect(0, 0, w, h); x.filter = 'blur(7px)';
  x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.moveTo(w * .1, h); x.lineTo(w * .5, h); x.lineTo(w, h * .35); x.lineTo(w, h * .1); x.fill(); x.filter = 'none';
});
// 유리에 비치는 하늘·바깥 풍경 (밝은 하늘, 수평선, 아래는 회색 땅)
const skyEnv = canvasTex(256, 128, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fb6d8'); g.addColorStop(.46, '#e3eef6'); g.addColorStop(.5, '#b9c0c4'); g.addColorStop(1, '#7e8488');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(150,160,168,${.3 + Math.random() * .3})`; const bw = 8 + Math.random() * 22, bh = 6 + Math.random() * 20; x.fillRect(Math.random() * w, h * .5 - bh, bw, bh); }
});
skyEnv.mapping = THREE.EquirectangularReflectionMapping;
// 창유리: 옅은 푸른빛에 비스듬한 반사 줄 두 개
const glassTex = canvasTex(256, 256, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#b9d3e1'); g.addColorStop(1, '#8fb0c2'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.moveTo(0, h * .55); x.lineTo(0, h * .75); x.lineTo(w * .75, 0); x.lineTo(w * .55, 0); x.fill();
  x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(0, h * .85); x.lineTo(0, h * .9); x.lineTo(w * .9, 0); x.lineTo(w * .85, 0); x.fill();
});
// 1·3인칭에서 창밖으로 보이는 하늘
skyTex = canvasTex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7fa9d4'); g.addColorStop(.55, '#cfe0ee'); g.addColorStop(1, '#e9eef2'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const wallTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#f6ead6'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(120,95,65,${Math.random() * .035})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, [3, 1]);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallTex, roughness: .94, envMapIntensity: .35 }),
  wallTop: new THREE.MeshBasicMaterial({ color: 0x2b2d31 }),
  base: new THREE.MeshStandardMaterial({ color: 0xe8ddcb, roughness: .6 }),
  frame: new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: .4 }),
  alu: new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: .3, metalness: .75, envMapIntensity: 1.1 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: glassTex, transparent: true, opacity: .3, roughness: .03, metalness: .2, envMap: skyEnv, envMapIntensity: 1.1, depthWrite: false }),
  white: new THREE.MeshStandardMaterial({ color: 0xfcfcfb, roughness: .18 }),
  bowl: new THREE.MeshStandardMaterial({ color: 0xfbfaf7, vertexColors: true, roughness: .16, envMapIntensity: .9, side: THREE.DoubleSide }),
  porcelain: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .1, envMapIntensity: 1.0 }),
  cab: new THREE.MeshStandardMaterial({ color: 0xefe9df, roughness: .55, envMapIntensity: .4 }),
  cabDoor: new THREE.MeshStandardMaterial({ color: 0xf3ede3, roughness: .5, envMapIntensity: .45 }), gap: new THREE.MeshStandardMaterial({ color: 0x8f8577, roughness: .9, envMapIntensity: .2 }), steel: new THREE.MeshStandardMaterial({ color: 0xa9a8a6, roughness: .28, metalness: .8, envMapIntensity: 1.2 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xd9c8ad, roughness: .58, envMapIntensity: .4 }),
  lock: new THREE.MeshStandardMaterial({ color: 0x1d1c1b, roughness: .35, envMapIntensity: .6 }),
  woodDoor: new THREE.MeshStandardMaterial({ color: 0xe3d5bf, roughness: .6 }),
  handle: new THREE.MeshStandardMaterial({ color: 0x9da2a8, roughness: .3, metalness: .8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x4b443f, roughness: .8 }),
  shaft: new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: .95 }),
  water: new THREE.MeshStandardMaterial({ color: 0xd7e6ee, roughness: .05, transparent: true, opacity: .75 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xffffff, map: mirrorTex, roughness: .05, metalness: .1, emissive: 0x3a342c, emissiveIntensity: .4 }),
  led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffeccb).convertSRGBToLinear(), toneMapped: false }),
  tile: new THREE.MeshStandardMaterial({ color: 0xffffff, map: tileTex, roughness: .42, envMapIntensity: .55 }),
  door: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .62, envMapIntensity: .35, map: canvasTex(256, 512, (x, w, h) => {   // 짙은 월넛 결의 현관문
    x.fillStyle = '#6b6058'; x.fillRect(0, 0, w, h); let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 260; k++) { const a = R() * w, d = R() * 7 - 3.5, f = .004 + R() * .008, q = R() * 6; x.strokeStyle = k % 3 ? `rgba(44,36,30,${.05 + R() * .16})` : `rgba(160,144,130,${.05 + R() * .1})`; x.lineWidth = .5 + R() * 1.1; x.beginPath(); for (let y = 0; y <= h; y += 16) x.lineTo(a + Math.sin(y * f + q) * d, y); x.stroke(); }
  }) }),
  slide: new THREE.MeshStandardMaterial({ color: 0x3b3d41, roughness: .5, metalness: .25 }),   // 중문 틀
  sill: new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: .3 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0xd3bf9f, roughness: .55 }),   // 방문: 벽(흰색)과 구분되게 연한 나무색
  ...Object.fromEntries([['', 0xffffff, .3, .9], ['On', 0x2346c8, .16, .8], ['Bad', 0xd92d20, .3, .95]].flatMap(([k, c, a, b]) => ['swing', 'swingLine'].map((n, i) => [n + k, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), transparent: true, opacity: i ? b : a, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })])))   // 방문이 열리는 자리: 평소 흰색, 가구를 고르면 파랑, 막히면 빨강
};
// 화면에 보이는 색 그대로 나오게: 위에 적은 색은 화면 색(sRGB)이라 빛 계산용 값으로 바꿔야 해요. 안 바꾸면 하얗게 떠 보여요.
// 사진 저장은 예전 색에 맞춰 빛을 조절해 둬서, 찍는 동안만 예전 색으로 되돌려요(matLook(false)).
const LOOK = ['base', 'alu', 'cab', 'cabDoor', 'wood', 'woodDoor', 'handle', 'dark', 'shaft', 'door', 'sill', 'leaf'].map(k => [M[k], M[k].color.clone(), M[k].color.clone().convertSRGBToLinear()]);
M.wall.userData.wall = M.wall.userData.fill = true; M.wall.customProgramCacheKey = () => 'wall-grain';
LOOK.push([M.wall, M.wall.color.clone(), new THREE.Color(0xf7ece0).convertSRGBToLinear()]);
function matLook(on) { LOOK.forEach(([m, raw, lin]) => m.color.copy(on ? lin : raw)); }
matLook(true);
const COZY = MOOD === 'cozy';
M.trim = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xf3ece3).convertSRGBToLinear(), roughness: .6, envMapIntensity: .3 });
M.sash = COZY ? new THREE.MeshStandardMaterial({ color: new THREE.Color(0xc3c1bd).convertSRGBToLinear(), roughness: .34, metalness: .45, envMapIntensity: 1.3 }) : M.frame;   // 아늑한 집의 창틀은 얇은 은빛 새시
if (COZY) { M.glass.opacity = .17; M.cabDoor.color.multiply(new THREE.Color(.94, .92, .91)); }
const wallMats = [M.wall, M.wall, M.wallTop, M.wall, M.wall, M.wall];
// 미니어처 벽: 윗면은 회베이지, 안팎 면은 벽지 결이 있는 미색. 창은 은회색 금속 틀과 옅은 통유리
const SHELL = { side: new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallTex, roughness: .94, envMapIntensity: .35 }), out: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x958c87).convertSRGBToLinear(), roughness: .95, envMapIntensity: .35 }), top: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x959193).convertSRGBToLinear(), roughness: .95, envMapIntensity: .3 }),
  post: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x68696a).convertSRGBToLinear(), roughness: .42, metalness: .55, envMapIntensity: 1.1 }), rail: new THREE.MeshStandardMaterial({ color: new THREE.Color(0xc2c3c4).convertSRGBToLinear(), roughness: .3, metalness: .5, envMapIntensity: 1.3 }),
  glass: new THREE.MeshStandardMaterial({ color: new THREE.Color(0xd8ddd2).convertSRGBToLinear(), transparent: true, opacity: .16, roughness: .05, metalness: .1, envMap: skyEnv, envMapIntensity: .9, depthWrite: false }) };
SHELL.slab = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xb9a48d).convertSRGBToLinear(), emissive: 0x17120f, roughness: .8, envMapIntensity: .3 }); SHELL.slab.userData.stucco = true;
SHELL.out.userData.stucco = SHELL.top.userData.stucco = true; SHELL.post.userData.noleaf = SHELL.rail.userData.noleaf = true;   // 창틀에는 나뭇잎 그늘이 얼룩처럼 보여서 빼요
const mats6 = (sideM, topM) => [sideM, sideM, topM, sideM, sideM, sideM];

// ---------- 바닥: 평면도 색을 보고 나무 마루·타일로 다시 그려요 (글씨와 점선은 지워져요) ----------
const floorMat = new THREE.MeshPhysicalMaterial({ color: 0xeeeeee, roughness: .34, metalness: 0, clearcoat: .28, clearcoatRoughness: .5, envMapIntensity: .55 });
floorMat.userData.floor = true; floorMat.customProgramCacheKey = () => 'photo-floor';
let floorTex = null, stageReady = false, planPix = null, planLost = !!house.floor.drawn; const topMats = [], DOLL_FLOOR = 0xe6bd8c;   // planLost: 올린 평면도 그림을 못 열어서 바닥을 새로 그린 집
const floorFail = () => { stageReady = true; if (dollReady) { dollStageBuilt = null; syncDollVisual(); } };
const img = new Image();
img.onload = () => {
  floorTex = new THREE.Texture(img); floorTex.encoding = THREE.sRGBEncoding; floorTex.needsUpdate = true;
  topMats.forEach(applyTop);
  let t, pix = null;
  try { pix = planLost || house.floor.redraw ? null : planPixels(img); } catch (e) { } planPix = pix;   // 바닥을 새로 그린 집은 그림에 문이 없으니 짐작해서 달아요
  try { buildDoors(pix); } catch (e) { console.warn(e); }
  try { refreshF(); } catch (e) { }
  try { stageReady = true; if (dollReady) { dollStageBuilt = null; syncDollVisual(); } } catch (e) { console.warn(e); }   // 방문 자리를 안 뒤에 예시 가구를 놓아야 문을 막지 않아요
  try { t = new THREE.CanvasTexture(realFloor(img)); } catch (e) { t = floorTex.clone(); }
  t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true;
  floorMat.map = t; floorMat.alphaTest = .5; floorMat.color.set(doll && mode === 'ov' ? DOLL_FLOOR : 0xffffff); floorMat.needsUpdate = true;
};
// 링크로 받은 집·미리 등록한 집은 평면도 그림이 없어서, 방마다 나무 마루·타일 바닥을 새로 그려요
function drawnFloor() {
  const k = 10, c = document.createElement('canvas'); c.width = Math.ceil((fr[2] - fr[0]) / k); c.height = Math.ceil((fr[3] - fr[1]) / k);
  const g = c.getContext('2d'); g.fillStyle = '#f2e2cc'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#d6d6d4';
  rooms.forEach((r, i) => { const q = meas[i] && meas[i].bbox; if (q && /욕실|화장실|현관|발코니|다용도|실외기|세탁|창고|샤워/.test(r.name)) g.fillRect((q[0] - fr[0]) / k, (q[1] - fr[1]) / k, (q[2] - q[0]) / k, (q[3] - q[1]) / k); });
  return c.toDataURL('image/png');
}
if (!floorUrl) floorUrl = drawnFloor();
// 저장해 둔 그림이 안 열리면(아이폰 사파리에서 가끔): 저장소에서 한 번 더 꺼내 보고, 그래도 안 되면 방 모양으로 바닥을 그려서 이어가요.
// 전에는 여기서 멈춰서, 치수를 고칠 때마다 '바닥 그림을 아직 불러오는 중이에요'만 나왔어요
let imgTry = 0;
img.onerror = async () => {
  const n = imgTry++;
  if (!n && localId) { try { const rec = await MirijipStore.get(localId); floorUrl = URL.createObjectURL(rec.image); img.src = floorUrl; return; } catch (e) { } }
  if (n < 2 && !planLost) { console.warn('평면도 그림을 못 열어 바닥을 새로 그려요'); planLost = true; floorUrl = drawnFloor(); img.src = floorUrl; return; }
  floorFail();
};
img.src = floorUrl;
const imgReady = () => img.complete && img.naturalWidth ? Promise.resolve() : new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('image')), 8000); const go = () => { clearTimeout(t); res(); }; img.addEventListener('load', go, { once: true }); });
// 평면도 밝기표 (문 열림 호 찾기에 써요)
function planPixels(im) {
  const W = Math.min(im.naturalWidth, 2400), Hh = Math.round(im.naturalHeight * W / im.naturalWidth);
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, Hh);
  const d = x.getImageData(0, 0, W, Hh).data, L = new Uint8Array(W * Hh);
  for (let i = 0; i < W * Hh; i++) L[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
  return { W, H: Hh, L, sx: (fr[2] - fr[0]) / W, sy: (fr[3] - fr[1]) / Hh };
}
function realFloor(im) {
  const W = Math.min(im.naturalWidth, 2400), Hh = Math.round(im.naturalHeight * W / im.naturalWidth);
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d');
  x.drawImage(im, 0, 0, W, Hh);
  const id = x.getImageData(0, 0, W, Hh), d = id.data, n = W * Hh, mmpp = (fr[2] - fr[0]) / W;
  // 1) 점마다 나무색(따뜻한 베이지)인지 타일색(무채색 회색)인지 봐요
  const cls = new Uint8Array(n); let wr = 0, wg = 0, wb = 0, wn = 0, tr = 0, tg = 0, tb = 0, tn = 0;
  // 따뜻한 회색 타일(발코니·현관)이 나무로 칠해지지 않게, 이 평면도의 나무색 기준을 따로 정해요
  let thrW = 14;
  {
    const hist = new Float64Array(64);
    for (let i = 0; i < n; i += 3) { const r = d[i * 4], b = d[i * 4 + 2], g = d[i * 4 + 1], mn = Math.min(r, g, b), mx = Math.max(r, g, b), rb = r - b; if (mn > 140 && mx < 250 && rb >= 4 && rb < 64) hist[rb]++; }
    let pk = 24; for (let k = 24; k < 64; k++) if (hist[k] > hist[pk]) pk = k;
    let lo = 0, hi = 0; for (let k = 15; k <= 21; k++) lo += hist[k]; for (let k = 24; k < 64; k++) hi += hist[k];
    if (hi && lo > hi * .15) thrW = Math.max(14, Math.min(26, pk - 12));
  }
  // 회색빛이 도는 옅은 마루(오산세교 85A)는 나무색이 약해서 온 집이 타일로 칠해졌어요.
  // 이름을 아는 침실과 욕실 바닥 색을 견줘서, 침실이 뚜렷이 더 따뜻하면 그 가운데를 기준으로 삼아요
  {
    const warmOf = re => { const v = []; rooms.forEach(q => { if (!re.test(q.name) || !q.rectMm || q.shared) return; const [a, b, c1, e] = q.rectMm.map((t, j) => Math.round((t - fr[j % 2]) / mmpp)); for (let y = Math.max(0, b); y < Math.min(Hh, e); y += 3) for (let xx = Math.max(0, a); xx < Math.min(W, c1); xx += 3) { const i = (y * W + xx) * 4, mn = Math.min(d[i], d[i + 1], d[i + 2]), mx = Math.max(d[i], d[i + 1], d[i + 2]); if (mn > 120 && mx < 245) v.push(d[i] - d[i + 2]); } }); v.sort((p, q) => p - q); return v.length > 50 ? v[v.length >> 1] : null; };
    const wd = warmOf(/침실|안방/), tl = warmOf(/욕실|화장실/);
    if (wd != null && wd < thrW + 3 && wd >= 7 && (tl == null || wd - tl >= 3)) thrW = tl == null ? wd * .7 : (wd + Math.max(0, tl)) / 2;
  }
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    if (mn > 140 && r - b >= thrW && mx < 250) { cls[i] = 1; wr += r; wg += g; wb += b; wn++; }
    else if (mx - mn <= Math.max(14, thrW) && mn >= 110 && mx <= 236) { cls[i] = 2; tr += r; tg += g; tb += b; tn++; }
  }
  if (!wn && !tn) return c;
  // 2) 글씨·선처럼 가는 부분은 주변 바닥 종류로 메워요 (몇 번 번지게 하기)
  const reach = Math.max(3, Math.round(45 / mmpp));
  for (let pass = 0; pass < reach; pass++) {
    let changed = 0; const src = cls.slice();
    for (let y = 1; y < Hh - 1; y++) for (let xx = 1; xx < W - 1; xx++) {
      const i = y * W + xx; if (src[i]) continue;
      const v = src[i - 1] || src[i + 1] || src[i - W] || src[i + W];
      if (v) { cls[i] = v; changed++; }
    }
    if (!changed) break;
  }
  // 3) 바닥 안의 흰 얼룩(신발장 해칭·기호 등, 1.5㎡ 이하로 막힌 밝은 곳)도 주변 바닥으로 메워요
  {
    const ok = new Uint8Array(n), seen = new Uint8Array(n), stack = new Int32Array(n), maxA = 1500000 / (mmpp * mmpp);
    const light = i => !cls[i] && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 165;
    for (let s0 = 0; s0 < n; s0++) {
      if (seen[s0] || !light(s0)) continue;
      let top = 0, edge = false; const comp = []; stack[top++] = s0; seen[s0] = 1;
      while (top) {
        const i = stack[--top]; comp.push(i); const y = (i / W) | 0, xx = i - y * W;
        if (!xx || !y || xx === W - 1 || y === Hh - 1) edge = true;
        for (const j of [xx > 0 ? i - 1 : -1, xx < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < Hh - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && light(j)) { seen[j] = 1; stack[top++] = j; }
      }
      if (!edge && comp.length < maxA) comp.forEach(i => ok[i] = 1);
    }
    for (let pass = 0; pass < 400; pass++) {
      let changed = 0; const src = cls.slice();
      for (let i = W; i < n - W; i++) { if (!ok[i] || src[i]) continue; const v = src[i - 1] || src[i + 1] || src[i - W] || src[i + W]; if (v) { cls[i] = v; changed++; } }
      if (!changed) break;
    }
  }
  // 4) 작은 얼룩(마루 속 타일 조각, 타일 속 마루 조각)은 둘러싼 바닥 종류로 합쳐요
  {
    const seen = new Uint8Array(n), stack = new Int32Array(n), minA = 600000 / (mmpp * mmpp);
    for (let s0 = 0; s0 < n; s0++) {
      if (seen[s0] || !cls[s0]) continue;
      const k = cls[s0]; let top = 0, cnt = 0; stack[top++] = s0; seen[s0] = 1; const comp = [];
      const nb = [0, 0, 0];
      while (top) {
        const i = stack[--top]; comp.push(i); cnt++;
        const y = (i / W) | 0, xx = i - y * W;
        for (const j of [xx > 0 ? i - 1 : -1, xx < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < Hh - 1 ? i + W : -1]) {
          if (j < 0) continue;
          if (cls[j] === k) { if (!seen[j]) { seen[j] = 1; stack[top++] = j; } } else nb[cls[j]]++;
        }
      }
      if (cnt < minA) { const other = 3 - k; if (nb[other] > nb[0] * .25 && nb[other] > 0) comp.forEach(i => cls[i] = other); }
    }
  }
  let outE = null;
  // 4.5) 방마다 바닥 종류를 하나로 정해 통째로 칠해요.
  //      평면도의 문 열림 호·글씨·세탁기 기호 같은 회색 선이 타일로 읽혀 마루 속에 얼룩처럼 남거나,
  //      욕실 타일 사이에 마루 조각이 끼는 걸 막아요. (벽·창·문으로 나뉜 칸 = 방 하나)
  try {
    const C = 50, GW = Math.ceil((fr[2] - fr[0]) / C), GH = Math.ceil((fr[3] - fr[1]) / C), N = GW * GH, bar = new Uint8Array(N), dm = new Uint8Array(N);
    const mark = (r, arr) => { const x0 = Math.max(0, Math.floor((r[0] - fr[0]) / C)), x1 = Math.min(GW, Math.ceil((r[2] - fr[0]) / C)), y0 = Math.max(0, Math.floor((r[1] - fr[1]) / C)), y1 = Math.min(GH, Math.ceil((r[3] - fr[1]) / C)); for (let y = y0; y < y1; y++) arr.fill(1, y * GW + x0, y * GW + x1); };
    walls.concat(windows.map(w => w.rectMm), entry.map(d => d.rectMm)).forEach(r => mark(r, bar));
    doors.forEach(d => { mark(d.rectMm, bar); mark(d.rectMm, dm); });
    (house.splits || []).forEach(q => { mark(q, bar); mark(q, dm); });   // 벽 없이 나뉜 현관 바닥: 경계에서 타일과 마루를 나눠요
    const lab = new Int32Array(N), st = new Int32Array(N), edgeL = new Set(); let nc = 0; outE = new Uint8Array(n);   // 그림 가장자리에 닿는 칸 = 집 밖이라 칠하지 않아요
    for (let s0 = 0; s0 < N; s0++) {
      if (bar[s0] || lab[s0]) continue; nc++; let sp = 0; st[sp++] = s0; lab[s0] = nc;
      while (sp) { const i = st[--sp], x = i % GW; if (!x || x === GW - 1 || i < GW || i >= N - GW) edgeL.add(nc); for (const j of [x ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < N && !bar[j] && !lab[j]) { lab[j] = nc; st[sp++] = j; } }
    }
    // 문 자리(문턱)는 옆 방 바닥으로 이어 칠해요
    for (let pass = 0; pass < 6; pass++) { const src = lab.slice(); for (let i = 0; i < N; i++) if (dm[i] && !src[i]) { const x = i % GW; const v = (x && src[i - 1]) || (x < GW - 1 && src[i + 1]) || src[i - GW] || src[i + GW]; if (v) lab[i] = v; } }
    const cellOf = i => { const y = (i / W) | 0, xx = i - y * W; return Math.min(GH - 1, Math.floor(y * (fr[3] - fr[1]) / Hh / C)) * GW + Math.min(GW - 1, Math.floor(xx * mmpp / C)); };
    const vote = new Float64Array((nc + 1) * 3);
    for (let i = 0; i < n; i += 2) { const L = lab[cellOf(i)]; if (L) vote[L * 3 + cls[i]]++; }
    const pick = new Uint8Array(nc + 1), byName = new Uint8Array(nc + 1);
    const TILE = /욕실|화장실|샤워|파우더|현관|발코니|다용도|실외기|세탁|보일러|대피/, WOOD = /침실|거실|주방|식당|알파|드레스|방|서재|팬트리|안방|키친/;
    rooms.forEach(r => {
      if (!r.posMm) return; const gx = Math.floor((r.posMm[0] - fr[0]) / C), gy = Math.floor((r.posMm[1] - fr[1]) / C); if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return;
      const L = lab[gy * GW + gx], k = TILE.test(r.name) ? 2 : WOOD.test(r.name) ? 1 : 0; if (!L || !k) return;
      byName[L] = byName[L] && byName[L] !== k ? 3 : k;     // 한 칸에 마루 방·타일 방이 같이 있으면(3) 색 투표로 정해요
    });
    rooms.forEach(r => { if (!r.posMm) return; const gx = Math.floor((r.posMm[0] - fr[0]) / C), gy = Math.floor((r.posMm[1] - fr[1]) / C); if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) edgeL.delete(lab[gy * GW + gx]); });   // 방 이름이 있는 칸은 틈으로 밖과 이어져도 집 안이에요
    // 침실 바닥까지 타일색으로 읽히는 회색 마루(동탄2 A58): 색으로는 마루와 타일을 못 가리니, 이름이 섞인 칸은 마루로 칠해요
    { let a = 0, b = 0; for (let L = 1; L <= nc; L++) if (byName[L] === 1) { a += vote[L * 3 + 1]; b += vote[L * 3 + 2]; }
      if (b > a * 3) {
        for (let L = 1; L <= nc; L++) if (byName[L] === 3) byName[L] = 1;
        wr = wg = wb = wn = tr = tg = tb = tn = 0;   // 마루색과 타일색도 방 이름대로 다시 재요
        for (let i = 0; i < n; i += 3) { if (cls[i] !== 2) continue; const k = byName[lab[cellOf(i)]], r = d[i * 4], g = d[i * 4 + 1], q = d[i * 4 + 2]; if (k === 1) { wr += r; wg += g; wb += q; wn++; } else if (k === 2) { tr += r; tg += g; tb += q; tn++; } }
      } }
    for (let L = 1; L <= nc; L++) { const w = vote[L * 3 + 1], t = vote[L * 3 + 2]; pick[L] = byName[L] === 1 || byName[L] === 2 ? byName[L] : (w || t ? (w >= t ? 1 : 2) : 0); }
    for (let i = 0; i < n; i++) { const L = lab[cellOf(i)]; if (!L) continue; if (edgeL.has(L)) { cls[i] = 0; outE[i] = 1; continue; } if (pick[L] && byName[L] !== 3) cls[i] = pick[L]; }
    // 마루와 타일이 함께 있는 칸(현관·거실·주방)에 남은 진한 자국(붙박이장·디딤턱 그림)은 옆 바닥을 이어 칠해요
    { const mix = new Uint8Array(n); let q = []; for (let i = 0; i < n; i++) { const L = lab[cellOf(i)]; if (L && byName[L] === 3 && !edgeL.has(L)) { mix[i] = 1; if (cls[i]) q.push(i); } }
      while (q.length) { const nx = []; for (const i of q) { const x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < n && mix[j] && !cls[j]) { cls[j] = cls[i]; nx.push(j); } } q = nx; } }
  } catch (e) { console.warn(e); }
  // 5) 이용자가 비운 붙박이 자리는 바로 옆 바닥 종류로 칠해요
  allFx.forEach((f, k) => {
    if (!fxOff.includes(k)) return;
    const q = f.rectMm.map((v, j) => Math.round((v - fr[j % 2]) / mmpp)), pad = Math.round(200 / mmpp), cnt = [0, 0, 0];
    for (let y = Math.max(0, q[1] - pad); y < Math.min(Hh, q[3] + pad); y++) for (let xx = Math.max(0, q[0] - pad); xx < Math.min(W, q[2] + pad); xx++) {
      if (xx >= q[0] && xx < q[2] && y >= q[1] && y < q[3]) continue; cnt[cls[y * W + xx]]++;
    }
    const v = cnt[1] >= cnt[2] ? 1 : 2; if (!cnt[1] && !cnt[2]) return;
    for (let y = Math.max(0, q[1]); y < Math.min(Hh, q[3]); y++) cls.fill(v, y * W + Math.max(0, q[0]), y * W + Math.min(W, q[2]));
  });
  if (!wn) wn = 1; if (!tn) tn = 1;
  // 마루색: 평면도 색에 실제 원목(오크) 색을 반쯤 섞어 더 실감 나게
  const OAK = [205, 162, 110], W0 = [wr / wn * .45 + OAK[0] * .55, wg / wn * .45 + OAK[1] * .55, wb / wn * .45 + OAK[2] * .55];
  const plank = 190 / mmpp, plankL = 1200 / mmpp, TL = MirissokDecor.painter({ m: 'porce' }, mmpp), rnd = k => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5; return s - Math.floor(s); };
  for (let y = 0; y < Hh; y++) for (let xx = 0; xx < W; xx++) {
    const i = (y * W + xx) * 4, k = cls[y * W + xx];
    if (k === 1) {
      const row = Math.floor(y / plank), off = rnd(row) * plankL, col = Math.floor((xx + off) / plankL), id = row * 131 + col;
      // 판마다 색이 조금씩 다르고, 결무늬가 흐르고, 판 사이 이음매는 어둡게
      const yy = y % plank, v = .86 + rnd(id) * .22, grain = Math.sin((xx + off) * .045 + Math.sin(y * .5 + id * 3.1) * 2.6 + rnd(id + 7) * 6) * .055 + Math.sin((xx + off) * .21 + y * .9) * .02;
      const knot = rnd(id + 13) > .85 ? Math.max(0, 1 - Math.hypot(((xx + off) % plankL) - plankL * rnd(id + 3), (yy - plank / 2) * 3) / (plank * .6)) * .12 : 0;
      const seam = yy < 1.2 || ((xx + off) % plankL) < 1.2 ? .78 : (yy < 2.2 ? .93 : 1), f = (v + grain - knot) * seam;
      d[i] = Math.min(255, W0[0] * f); d[i + 1] = Math.min(255, W0[1] * f); d[i + 2] = Math.min(255, W0[2] * f);
    } else if (k === 2) {
      const q = TL(xx * mmpp, y * mmpp); d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 247;   // 도면의 회색 대신 밝은 포세린 타일로 깔아요
    }
  }
  // 6) 집 바깥(평면도 여백·안내 점선·다른 그림)은 투명하게 지워 집 모양대로만 바닥이 보이게 해요
  try {
    const out = outsideMask(W, Hh, mmpp);
    if (out) for (let i = 0; i < n; i++) if (out[i]) d[i * 4 + 3] = 0;
    if (outE) for (let i = 0; i < n; i++) if (outE[i]) d[i * 4 + 3] = 0;
  } catch (e) { console.warn(e); }
  x.putImageData(id, 0, 0); return c;
}
// 벽·창문·현관문으로 둘러싼 집 바깥을 찾아요. 놓친 창문(틈)으로 새어 들어가지 않게 1.3m보다 좁은 틈은 막힌 걸로 봐요.
function outsideMask(W, Hh, mmpp) {
  const C = 50, GW = Math.ceil((fr[2] - fr[0]) / C), GH = Math.ceil((fr[3] - fr[1]) / C), N = GW * GH, bar = new Uint8Array(N);
  const solids = walls.concat(windows.map(w => w.rectMm), entry.map(d => d.rectMm), allFx.filter(f => f.kind === 'shaft').map(f => f.rectMm));
  for (const r of solids) {
    const x0 = Math.max(0, Math.floor((r[0] - fr[0]) / C)), x1 = Math.min(GW, Math.ceil((r[2] - fr[0]) / C)), y0 = Math.max(0, Math.floor((r[1] - fr[1]) / C)), y1 = Math.min(GH, Math.ceil((r[3] - fr[1]) / C));
    for (let y = y0; y < y1; y++) bar.fill(1, y * GW + x0, y * GW + x1);
  }
  const dist = seed => {   // 가까운 seed 칸까지 거리(칸 단위, 대략 원형)
    const D = new Float32Array(N).fill(1e9), a = 1, b = Math.SQRT2;
    for (let i = 0; i < N; i++) if (seed[i]) D[i] = 0;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x; let v = D[i]; if (x) v = Math.min(v, D[i - 1] + a); if (y) { v = Math.min(v, D[i - GW] + a); if (x) v = Math.min(v, D[i - GW - 1] + b); if (x < GW - 1) v = Math.min(v, D[i - GW + 1] + b); } D[i] = v; }
    for (let y = GH - 1; y >= 0; y--) for (let x = GW - 1; x >= 0; x--) { const i = y * GW + x; let v = D[i]; if (x < GW - 1) v = Math.min(v, D[i + 1] + a); if (y < GH - 1) { v = Math.min(v, D[i + GW] + a); if (x < GW - 1) v = Math.min(v, D[i + GW + 1] + b); if (x) v = Math.min(v, D[i + GW - 1] + b); } D[i] = v; }
    return D;
  };
  const R = 1300 / C, Db = dist(bar), far = new Uint8Array(N), st = new Int32Array(N); let sp = 0;
  const push = i => { if (!far[i] && Db[i] > R) { far[i] = 1; st[sp++] = i; } };
  for (let x = 0; x < GW; x++) { push(x); push((GH - 1) * GW + x); }
  for (let y = 0; y < GH; y++) { push(y * GW); push(y * GW + GW - 1); }
  while (sp) { const i = st[--sp], x = i % GW; if (x) push(i - 1); if (x < GW - 1) push(i + 1); if (i >= GW) push(i - GW); if (i < N - GW) push(i + GW); }
  const Df = dist(far), outC = new Uint8Array(N); let nOut = 0;
  for (let i = 0; i < N; i++) if (!bar[i] && Df[i] <= R + .5) { outC[i] = 1; nOut++; }
  if (nOut > N * .7 || nOut === 0) return null;   // 이상하면 지우지 않아요
  const out = new Uint8Array(W * Hh), sy = (fr[3] - fr[1]) / Hh;
  for (let y = 0; y < Hh; y++) { const gy = Math.min(GH - 1, Math.floor(y * sy / C)) * GW; for (let x = 0; x < W; x++) out[y * W + x] = outC[gy + Math.min(GW - 1, Math.floor(x * mmpp / C))]; }
  return out;
}
// 설비 윗면에는 원래 평면도 그림을 붙여서 개수대·가스레인지 모양이 보이게 해요
let topPix = null;
function darkTop(r) {   // 색을 칠한 도면은 장·조리대를 진한 회색으로 그려요. 그대로 붙이면 윗면이 까매지니 그림을 안 붙여요
  try {
    const im = floorTex.image, k = Math.min(1, 700 / Math.max(im.width, im.height));
    if (!topPix || topPix.im !== im) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); topPix = { im, w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }; }
    const { w, h, d } = topPix, X = v => (v - fr[0]) / (fr[2] - fr[0]) * w, Y = v => (v - fr[1]) / (fr[3] - fr[1]) * h; let a = 0, n = 0;
    for (let y = Math.max(0, Math.round(Y(r[1]))); y < Math.min(h, Y(r[3])); y++) for (let x = Math.max(0, Math.round(X(r[0]))); x < Math.min(w, X(r[2])); x++) { const i = (y * w + x) * 4; a += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; n++; }
    return n > 0 && a / n < 165;
  } catch (e) { return false; }
}
function applyTop(m) {
  if (!floorTex || darkTop(m.userData.r)) return;
  const r = m.userData.r, t = floorTex.clone(); t.needsUpdate = true;
  // 윗면 그림이 평면도와 같은 방향으로 보이게 (예전엔 위아래가 뒤집혀 글씨가 거꾸로 보였어요)
  t.repeat.set((r[2] - r[0]) / (fr[2] - fr[0]), (r[3] - r[1]) / (fr[3] - fr[1]));
  t.offset.set((r[0] - fr[0]) / (fr[2] - fr[0]), 1 - (r[3] - fr[1]) / (fr[3] - fr[1]));
  m.map = t; m.color.set(0xffffff); m.needsUpdate = true;
}
// 돌 상판: 크기에 맞춰 무늬가 늘어나지 않게, 윗면과 옆면에 같은 돌을 입혀요
function stoneMats(r) { const w = (r[2] - r[0]) / 1000, d = (r[3] - r[1]) / 1000, m = (a, b) => { const t = stoneTex.clone(); t.needsUpdate = true; t.repeat.set(a / 1.2, b / 1.2); t.offset.set((r[0] % 1200) / 1200, (r[1] % 1200) / 1200); return new THREE.MeshStandardMaterial({ color: MOOD === 'cozy' ? 0xe9dccd : 0xffffff, map: t, roughness: .3, envMapIntensity: .5 }); }, x = m(w, .04), z = m(d, .04); return [z, z, m(w, d), x, x, x]; }
// 파인 자리(세면볼·싱크볼): 속을 먼저 그리고, 보이지 않는 뚜껑으로 그 자리를 지켜요. 그래서 상판을 뚫지 않아도 깊이가 보여요
const HOLE = new THREE.MeshBasicMaterial({ colorWrite: false });
const sunk = (bowl, lid) => { bowl.renderOrder = -3; lid.renderOrder = -2; lid.castShadow = bowl.castShadow = lid.receiveShadow = bowl.receiveShadow = false; };
function topMat(r, color) { const m = new THREE.MeshStandardMaterial({ color, roughness: .35 }); if (FXV) return m; m.userData.r = r; topMats.push(m); applyTop(m); return m; }
const floor = new THREE.Mesh(new THREE.PlaneGeometry(FW, FD), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
// 이용자가 고른 바닥재: 도면으로 그린 바닥은 그대로 두고 그 위에 얇게 덮어요 (js/decor.js). 깨지거나 잘못 읽힌 바닥도 이걸로 가려져요
const topFloorMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .34, clearcoat: .28, clearcoatRoughness: .5, envMapIntensity: .55, alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), TOP_DOLL = new THREE.Color(.8, .755, .69), TOP_WARM = new THREE.Color(1, .765, .64);
topFloorMat.userData.floor = topFloorMat.userData.own = true; topFloorMat.customProgramCacheKey = () => 'own-floor';
const topFloor = new THREE.Mesh(floor.geometry, topFloorMat); topFloor.position.z = .002; topFloor.receiveShadow = true; topFloor.visible = false; floor.add(topFloor);
topFloor.onBeforeRender = () => { topFloorMat.roughness = floorMat.roughness; topFloorMat.clearcoat = floorMat.clearcoat; if (floorMat.color.getHex() === DOLL_FLOOR) topFloorMat.color.copy(cozy() ? TOP_WARM : TOP_DOLL); else topFloorMat.color.set(cozy() ? 0xf0cfac : 0xffffff); };
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: 0xe9dfd0 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -.19;   // 받침판 윗면과 겹치면 주변이 깜빡여요(z-파이팅)
ground.receiveShadow = true; scene.add(ground);

// wallG: 벽(벽 낮추기 때 낮아져요), struct: 설비, tallG: 키 큰 붙박이장, hung: 벽에 거는 것(상부장·거울), upper: 문·창 위 벽과 창틀, doorG: 방문
const struct = new THREE.Group(), upper = new THREE.Group(), wallG = new THREE.Group(), tallG = new THREE.Group(), hung = new THREE.Group(), doorG = new THREE.Group();
scene.add(struct, upper, wallG, tallG, hung, doorG);
let hiddenNow = [];
const swings = []; let doorsOn_ = true;
// bare: 예시 가구를 더 보여주지 않기. '가구 전체 없애기'를 눌렀거나 예시를 내 가구로 바꾼 집이에요. 저장할 때는 배치 끝에 {bare:1}로 남겨요
// 옮긴 붙박이(세면대·싱크대 등)만 있을 때는 예시 가구를 그대로 보여줘요
const isFx = f => (FTYPES[f.type] || {}).m === 'fx', own = () => furn.some(f => !isFx(f));
let bare = false; const hasStage = () => !own() && !bare, stageKey = () => hasStage() ? true : bare || furn.some(f => f.ex) ? 'none' : false;
let furn = [];       // 놓은 가구들   // 방문이 휩쓰는 1/4 원 (가구 겹침 확인용)
function box(r, y0, y1, mat, group = struct, shadow = true) {
  const w = (r[2] - r[0]) / 1000, d = (r[3] - r[1]) / 1000, h = y1 - y0;
  if (w <= 0 || d <= 0 || h <= 0) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(wx((r[0] + r[2]) / 2), y0 + h / 2, wz((r[1] + r[3]) / 2));
  m.castShadow = shadow; m.receiveShadow = true; group.add(m); return m;
}
const overlap = (a, b, pad = 0) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;
// 아주 얇은 조각 벽(그림 테두리 찌꺼기)은 빼요
// 아주 얇은 조각 벽은 빼고, 벽 조각 사이의 1~6cm 틈은 메워서 벽이 갈라져 보이지 않게 해요 (js/measure.js cleanWalls: 숫자 계산과 같은 벽)
const walls = MirijipMeasure.cleanWalls(house);
// 붙박이 없애기·옮기기: 없앤 붙박이(세면대·변기·욕조·싱크대·붙박이장·설비 벽)는 번호를 fxOff에 적고 3D에서 빼요. 옮긴 것은 원래 것을 빼고 같은 모양의 가구(m:'fx')로 놓아요
let FXKEY = 'mirijip-fxoff:' + KEY; const allFx = house.fixtures || [];
let fxOff = []; try { fxOff = JSON.parse(localStorage.getItem(FXKEY) || (shared ? JSON.stringify(shared.fx || []) : '[]')) || []; } catch (e) { }
const windows = house.windows || [], doors = house.doors || [], entry = house.entryDoors || [];
const fxActive = () => allFx.filter((f, i) => !fxOff.includes(i));
let fixtures = fxActive();
const isWall = (x, y) => walls.some(w => x >= w[0] && x <= w[2] && y >= w[1] && y <= w[3]);

// ---------- 벽과 걸레받이 ----------
function buildWalls() {
walls.forEach(r => box(r, 0, H, wallMats, wallG));
walls.forEach(r => { if (Math.min(r[2] - r[0], r[3] - r[1]) >= 60) box([r[0] - 8, r[1] - 8, r[2] + 8, r[3] + 8], 0, .07, M.base, wallG, false); });

// ---------- 창문: 창틀·창짝·유리 ----------
windows.forEach(w => {
  const u0 = upper.children.length;
  const r = w.rectMm, sill = w.sillM || 0, horiz = (r[2] - r[0]) >= (r[3] - r[1]);
  const L = horiz ? r[2] - r[0] : r[3] - r[1], T = horiz ? r[3] - r[1] : r[2] - r[0];
  if (sill > 0) box(r, 0, sill, [M.wall, M.wall, M.sill, M.wall, M.wall, M.wall], wallG);   // 창 아래 벽, 윗면은 대리석 창대
  { const hd = box(r, HEAD, H, wallMats, upper); if (hd && L >= 1500 && sill < .7) hd.userData.winHead = true; }   // 미니어처에서는 넓은 창 위 벽을 빼서 안이 잘 보이게 해요
  // 축 따라 a~b, 두께 방향 c~d 로 사각형 만들기
  const seg = (a, b, c, d) => horiz ? [r[0] + a, r[1] + c, r[0] + b, r[1] + d] : [r[0] + c, r[1] + a, r[0] + d, r[1] + b];
  const slim = COZY && L >= 1500, ft = slim ? 36 : 55, st = slim ? 28 : 45, th = slim ? .034 : .05, c0 = T / 2 - 45, c1 = T / 2 + 45;      // 창틀은 벽 두께 가운데에 90mm
  if (COZY) {   // 몰딩: 창 둘레를 감싸는 얇은 마감과 아래 창대·레일 두 줄
    const mo = (a, b, y0, y1, e = 32) => [[-e, 0], [T, T + e]].forEach(([u, v]) => box(seg(a, b, u, v), y0, y1, M.trim, upper)), y0 = Math.max(0, sill - .05);
    mo(-60, 0, y0, HEAD + .06); mo(L, L + 60, y0, HEAD + .06); if (!(L >= 1500 && sill < .7)) mo(-60, L + 60, HEAD, HEAD + .06); if (sill > .06) mo(-75, L + 75, sill - .05, sill, 46);
    [c0 + 20, c1 - 26].forEach(v => box(seg(ft, L - ft, v, v + 6), sill + .034, sill + .046, M.handle, upper, false));
  }
  box(seg(0, L, c0, c1), sill, sill + th, M.sash, upper); box(seg(0, L, c0, c1), HEAD - th, HEAD, M.sash, upper);
  box(seg(0, ft, c0, c1), sill, HEAD, M.sash, upper); box(seg(L - ft, L, c0, c1), sill, HEAD, M.sash, upper);
  // 미닫이 창짝: 폭 1.8m마다 2짝
  const n = Math.max(2, Math.round(L / 900)), pw = (L - ft * 2) / n;
  for (let k = 0; k < n; k++) {
    const a = ft + k * pw - (k ? 20 : 0), b = ft + (k + 1) * pw + (k < n - 1 ? 20 : 0), lane = k % 2 ? [c0 + 8, T / 2 - 2] : [T / 2 + 2, c1 - 8];
    box(seg(a, a + st, lane[0], lane[1]), sill + .05, HEAD - .05, M.sash, upper);
    box(seg(b - st, b, lane[0], lane[1]), sill + .05, HEAD - .05, M.sash, upper);
    box(seg(a, b, lane[0], lane[1]), sill + .05, sill + .1, M.sash, upper);
    box(seg(a, b, lane[0], lane[1]), HEAD - .1, HEAD - .05, M.sash, upper);
    const gm = box(seg(a + st, b - st, (lane[0] + lane[1]) / 2 - 3, (lane[0] + lane[1]) / 2 + 3), sill + .1, HEAD - .1, M.glass, upper, false);
    if (gm) gm.renderOrder = 2;
    // 손잡이
    // 창짝 손잡이(잠금)는 창 높이 가운데, 두 창짝이 만나는 쪽에 달아요
    const hm = Math.min(HEAD - .25, Math.max(sill + .25, (sill + HEAD) / 2));
    box(seg(k % 2 ? a + 50 : b - 60, k % 2 ? a + 60 : b - 50, lane[0] - 12, lane[0]), hm - .07, hm + .07, M.handle, upper, false);
  }
  upper.children.slice(u0).forEach(o => { o.userData.winPart = true; });
});
}
buildWalls();
// 고층 아파트(HIGH): 집 바깥 둘레에 층 바닥판을, 바닥까지 내려오는 바깥 창에 유리 난간을 붙여요. 보기용이라 면적·치수 계산에는 넣지 않아요
const deckG = new THREE.Group(), railG = new THREE.Group(); scene.add(deckG, railG);
function buildHigh() {
  if (!HIGH) return; [deckG, railG].forEach(g => { g.children.forEach(o => o.geometry.dispose()); g.clear(); });
  const G = stageGrid(), runs = list => { const by = {}; list.forEach(q => { for (const hz of [true, false]) for (const sg of [1, -1]) {
    const p = hz ? (sg > 0 ? q[3] : q[1]) : (sg > 0 ? q[2] : q[0]), [a, b] = hz ? [q[0], q[2]] : [q[1], q[3]], out = t => [90, 170].every(k => (hz ? G.at(t, p + sg * k) : G.at(p + sg * k, t)) === -2), key = [hz ? 1 : 0, sg, Math.round(p / 12)].join(); let st = null;
    for (let t = a; t < b + 50; t += 50) { const on = t < b && out(Math.min(t + 25, b - 1)); if (on && st == null) st = t; if (!on && st != null) { (by[key] = by[key] || []).push([st, Math.min(t, b), p, hz, sg]); st = null; } } } });
    return Object.values(by).flatMap(l => l.sort((u, v) => u[0] - v[0]).reduce((o, c) => { const m = o[o.length - 1]; if (m && c[0] - m[1] <= 130) { m[1] = Math.max(m[1], c[1]); m[2] = m[4] > 0 ? Math.max(m[2], c[2]) : Math.min(m[2], c[2]); } else o.push(c.slice()); return o; }, [])).filter(q => q[1] - q[0] > 150); };   // 바깥을 보는 면을 한 줄로 이어요
  const strip = ([a, b, p, hz, sg], inn, ex, y0, y1, g, e = 0, sh = true) => { const u = Math.min(p - sg * inn, p + sg * ex), v = Math.max(p - sg * inn, p + sg * ex); return box(hz ? [a - e, u, b + e, v] : [u, a - e, v, b + e], y0, y1, [SHELL.out, SHELL.out, SHELL.top, SHELL.out, SHELL.out, SHELL.out], g, sh); };
  runs(walls.concat(windows.map(w => w.rectMm), entry.map(d => d.rectMm))).forEach(q => {
    const big = windows.some(w => { const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1]; return hz === q[3] && Math.max(r[2] - r[0], r[3] - r[1]) >= 1500 && (w.sillM || 0) < .7 && Math.abs((q[4] > 0 ? r[hz ? 3 : 2] : r[hz ? 1 : 0]) - q[2]) < 200; });
    if (!big) return strip(q, 120, 70, -.3, .025, deckG, 70);
    strip(q, 120, 330, -.3, .02, deckG, 70); strip([q[0], q[1], q[2] + q[4] * 330, q[3], q[4]], 70, 0, .02, .11, deckG, 70);   // 큰 창 앞: 타일을 깐 좁은 바닥과 낮은 턱
    const u = Math.min(q[2], q[2] + q[4] * 262), v = Math.max(q[2], q[2] + q[4] * 262), n = Math.max(1, Math.round((q[1] - q[0]) / 300)); for (let i = 0; i < n; i++) { const a = q[0] + (q[1] - q[0]) * i / n + 2, b = q[0] + (q[1] - q[0]) * (i + 1) / n - 2; box(q[3] ? [a, u, b, v] : [u, a, v, b], .02, .026, SHELL.slab, deckG, false); } });
  windows.forEach(w => { const q = w.rectMm, hz = q[2] - q[0] >= q[3] - q[1], L = hz ? q[2] - q[0] : q[3] - q[1]; if (L < 1200 || (w.sillM || 0) > .7) return; const c = hz ? (q[0] + q[2]) / 2 : (q[1] + q[3]) / 2;
    for (const sg of [1, -1]) { const p = hz ? (sg > 0 ? q[3] : q[1]) : (sg > 0 ? q[2] : q[0]); if ([150, 300].some(k => (hz ? G.at(c, p + sg * k) : G.at(p + sg * k, c)) !== -2)) continue;
      const bar = (a, b, y0, y1, e0, e1, m, sh = true) => { const u = Math.min(p + sg * e0, p + sg * e1), v = Math.max(p + sg * e0, p + sg * e1), o = hz ? q[0] : q[1]; return box(hz ? [o + a, u, o + b, v] : [u, o + a, v, o + b], y0, y1, m, railG, sh); };
      bar(-20, L + 20, 1.12, 1.16, 12, 58, M.sash); bar(-20, L + 20, .06, .1, 20, 50, M.sash); const n = Math.max(2, Math.round(L / 1100)); for (let k = 0; k <= n; k++) bar(-10 + L * k / n - 8, -10 + L * k / n + 18, .06, 1.12, 22, 48, M.sash);
      const g = bar(0, L, .1, 1.12, 32, 40, M.glass, false); if (g) g.renderOrder = 3; } });
}
// ---------- 미니어처 벽 겉면과 창 ----------
// 미니어처에서는 벽 조각 대신 하나로 이어 붙인 겉면(js/shell.js)과 얇은 금속 틀·통유리 창을 보여줘요. 원래 벽·창틀은 눌러서 고치는 데 그대로 써요
const shellG = new THREE.Group(), frameG = new THREE.Group(); scene.add(shellG, frameG); shellG.visible = frameG.visible = false;
function buildShell() {
  [shellG, frameG].forEach(g => { g.children.forEach(o => o.geometry.dispose()); g.clear(); });
  const B = walls.map(r => ({ r, y0: 0, y1: H })), rim = (r, y0, y1) => { if (y1 - y0 > .01) B.push({ r, y0, y1 }); };
  windows.forEach(w => { const r = w.rectMm, sill = w.sillM || 0, L = Math.max(r[2] - r[0], r[3] - r[1]), big = L >= 1500 && sill < .7; rim(r, 0, sill); if (!big) rim(r, HEAD, H); miniWindow(r, sill, big); });
  doors.concat(entry).forEach(d => rim(d.rectMm, HEAD, H));
  allFx.forEach((f, i) => { if (!fxOff.includes(i) && (f.kind || (f.heightM >= 2.2 ? 'shaft' : '')) === 'shaft') (f.parts && f.parts.length ? f.parts : [f.rectMm]).forEach(r => B.push({ r, y0: 0, y1: H })); });   // 설비 벽도 벽과 한 덩어리로
  const g = MJShell.build(B, { H, wx, wz }), side = new THREE.Mesh(g.side, SHELL.side), top = new THREE.Mesh(g.top, SHELL.top); side.castShadow = side.receiveShadow = top.receiveShadow = true; shellG.add(side, top);
}
function miniWindow(r, sill, big) {
  const hz = r[2] - r[0] >= r[3] - r[1], L = hz ? r[2] - r[0] : r[3] - r[1], T = hz ? r[3] - r[1] : r[2] - r[0], c = T / 2, top = big ? H * .955 : HEAD, P = big ? 46 : 42, k = big ? 34 : 30;
  const bar = (a, b, u, v, y0, y1, m, sh = true) => box(hz ? [r[0] + a, r[1] + u, r[0] + b, r[1] + v] : [r[0] + u, r[1] + a, r[0] + v, r[1] + b], y0, y1, m, frameG, sh);
  bar(0, L, c - 62, c + 62, sill, sill + .022, SHELL.rail); [-34, 26].forEach(d => bar(0, L, c + d, c + d + 9, sill + .022, sill + .034, SHELL.post, false));   // 아래 레일 두 줄
  bar(0, L, c - k / 2 - 3, c + k / 2 + 3, top - .03, top, SHELL.rail);
  const n = Math.max(2, Math.round(L / (big ? 1250 : 700)));
  for (let i = 0; i <= n; i++) { const x = i === 0 ? P / 2 : i === n ? L - P / 2 : L * i / n; bar(x - P / 2, x + P / 2, c - k / 2, c + k / 2, sill + .022, top - .012, SHELL.post); bar(x - P / 2 - 3, x + P / 2 + 3, c - k / 2 - 4, c + k / 2 + 4, top - .012, top + .012, SHELL.cap, false); }   // 기둥마다 흰 마개
  bar(0, L, c - 5, c + 9, top - .002, top + .004, SHELL.edge, false);   // 창틀 윗면에 하늘이 비친 밝은 줄
  const g = bar(P, L - P, c - 4, c + 4, sill + .03, top - .03, SHELL.glass, false); if (g) g.renderOrder = 3;
}
// ---------- 커튼 (js/decor.js) ----------
// 넓은 창에는 처음부터 속커튼을 달고, 이용자가 창마다 없애거나 바꿀 수 있어요. 창틀과 같은 묶음(upper)이라 벽을 낮추면 함께 숨겨져요.
let sty = { f: [], c: [] };   // 고른 바닥재(f)·커튼(c). 가구 배치 끝에 {sty}로 함께 저장해요
const curG = windows.map(() => null), curSign = w => { const r = w.rectMm; return r[2] - r[0] >= r[3] - r[1] ? (CY > (r[1] + r[3]) / 2 ? 1 : -1) : (CX > (r[0] + r[2]) / 2 ? 1 : -1); };
function hangCurtains() {
  windows.forEach((w, i) => {
    const e = MirissokDecor.curOf(sty, w) || MirissokDecor.defCur(w), key = JSON.stringify([e.t, e.c, e.d, e.o]), old = curG[i]; if (old && old.key === key) return;
    if (old && old.g) { upper.remove(old.g); old.g.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); if (o.material !== M.handle && o.material !== M.frame) o.material.dispose(); }); }
    curG[i] = { key, g: null }; if (e.t === 'none') return;
    const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1], sg = curSign(w), off = (hz ? r[3] - r[1] : r[2] - r[0]) / 2000 + .13, g = MirissokDecor.curtain(w, e, M, H, HEAD);   // 벽 안쪽으로 13cm 띄워요
    g.position.set(wx((r[0] + r[2]) / 2) + (hz ? 0 : sg * off), 0, wz((r[1] + r[3]) / 2) + (hz ? sg * off : 0)); g.rotation.y = hz ? (sg > 0 ? 0 : Math.PI) : sg * Math.PI / 2;
    g.traverse(o => { if (o.isMesh) o.userData.cur = i; }); g.children.forEach(o => { if (o.userData.rod) o.visible = !(doll && mode === 'ov'); }); upper.add(g); curG[i].g = g;
  });
}
hangCurtains();

// ---------- 문: 문틀과 문 위 벽 ----------
function doorFrame(r, mat) {
  const horiz = (r[2] - r[0]) >= (r[3] - r[1]), f = 40, e = 12;
  if (horiz) { box([r[0], r[1] - e, r[0] + f, r[3] + e], 0, HEAD, mat, upper); box([r[2] - f, r[1] - e, r[2], r[3] + e], 0, HEAD, mat, upper); box([r[0], r[1] - e, r[2], r[3] + e], HEAD - .04, HEAD, mat, upper); }
  else { box([r[0] - e, r[1], r[2] + e, r[1] + f], 0, HEAD, mat, upper); box([r[0] - e, r[3] - f, r[2] + e, r[3]], 0, HEAD, mat, upper); box([r[0] - e, r[1], r[2] + e, r[3]], HEAD - .04, HEAD, mat, upper); }
}
// 문선: 벽면에 덧댄 얇은 테두리(폭 5cm). 문이 있는 자리가 멀리서도 보여요
function casing(r) {
  const hz = (r[2] - r[0]) >= (r[3] - r[1]), L = hz ? r[2] - r[0] : r[3] - r[1], T = hz ? r[3] - r[1] : r[2] - r[0]; if (L < 550 || L > 1150) return;
  const q = (a, b, u, v) => hz ? [r[0] + a, r[1] + u, r[0] + b, r[1] + v] : [r[0] + u, r[1] + a, r[0] + v, r[1] + b];
  [[-16, 0], [T, T + 16]].forEach(([u, v]) => { [[-50, 0], [L, L + 50]].forEach(([a, b]) => box(q(a, b, u, v), 0, HEAD + .05, M.frame, upper)); box(q(0, L, u, v), HEAD, HEAD + .05, M.frame, upper); });
}
// 중문: 짙은 얇은 틀에 유리를 끼운 미닫이문. 1.1m부터는 세 짝(3연동), 그보다 좁으면 두 짝이에요
// d.slide: 문짝이 모이는 쪽(1 앞쪽 끝, -1 뒤쪽 끝), d.shut: 닫힘. 처음에는 열려 있어서 지나다닐 길이 보여요
function slide3D(d) {
  const r = d.rectMm, hz = (r[2] - r[0]) >= (r[3] - r[1]), L = hz ? r[2] - r[0] : r[3] - r[1], c = hz ? (r[1] + r[3]) / 2 : (r[0] + r[2]) / 2, f = 40, n = L >= 1100 ? 3 : 2, top = HEAD - .045, at = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  const seg = (a, b, u, v) => { if (d.slide < 0) [a, b] = [L - b, L - a]; return hz ? [r[0] + a, c + u, r[0] + b, c + v] : [c + u, r[1] + a, c + v, r[1] + b]; };
  doorFrame(hz ? [r[0], c - 55, r[2], c + 55] : [c - 55, r[1], c + 55, r[3]], M.slide); box(seg(f, L - f, -50, 50), 0, .012, M.slide, upper, false);   // 틀과 바닥 레일
  const w = (L - f * 2) / n + 24, step = d.shut ? (L - f * 2 - w) / (n - 1) : w * .13;
  for (let k = 0; k < n; k++) {
    const a = f + step * k, b = a + w, u = (k - (n - 1) / 2) * 32 - 13, v = u + 26, e = 32, add = (q, y0, y1, m, sh) => { const o = box(q, y0, y1, m, doorG, sh); if (o) { o.userData.leaf = true; o.userData.at = at; } return o; };
    add(seg(a, a + e, u, v), .014, top, M.slide); add(seg(b - e, b, u, v), .014, top, M.slide); add(seg(a + e, b - e, u, v), .014, .014 + .09, M.slide); add(seg(a + e, b - e, u, v), top - .045, top, M.slide);
    const g = add(seg(a + e, b - e, u + 10, v - 10), .104, top - .045, M.glass, false); if (g) g.renderOrder = 2;
    if (k === n - 1) { add(seg(b - 24, b - 10, u - 14, u), .85, 1.25, M.handle, false); add(seg(b - 24, b - 10, v, v + 14), .85, 1.25, M.handle, false); }
  }
}
function buildFrames() {
doors.forEach(d => { box(d.rectMm, HEAD, H, wallMats, upper); if (d.slide) slide3D(d); else { doorFrame(d.rectMm, M.frame); casing(d.rectMm); } });
entry.forEach(d => {
  const r = d.rectMm, horiz = (r[2] - r[0]) >= (r[3] - r[1]), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
  box(r, HEAD, H, wallMats, upper); doorFrame(r, M.dark);
  box(horiz ? [r[0] + 40, cy - 25, r[2] - 40, cy + 25] : [cx - 25, r[1] + 40, cx + 25, r[3] - 40], 0, HEAD - .04, M.door, upper);
  // 도어록과 손잡이 (양면)
  const P = horiz ? (a, b, u, v) => [r[2] - 40 - b, cy + Math.min(u, v), r[2] - 40 - a, cy + Math.max(u, v)] : (a, b, u, v) => [cx + Math.min(u, v), r[3] - 40 - b, cx + Math.max(u, v), r[3] - 40 - a];
  for (const s of [-1, 1]) { box(P(70, 135, s * 25, s * 50), .86, 1.2, M.lock, upper, false); box(P(88, 117, s * 50, s * 92), .93, .955, M.lock, upper, false); box(P(88, 225, s * 78, s * 96), .93, .955, M.lock, upper, false); box(P(84, 121, s * 50, s * 52), 1.05, 1.17, M.handle, upper, false); }
});
}
buildFrames();
// ---------- 방문: 평면도에 그려진 문 열림 호(1/4 원)를 찾아 경첩 위치와 여는 방향을 정해요 ----------
// pix: 평면도 그림의 밝기 정보. 못 찾으면 방 안쪽으로 열리게 추정해요.
function buildDoors(pix) {
  // 그 자리에 가는 선이 지나가는지: 선을 가로지르는 방향(nx, ny)으로 양옆보다 밝으면 +, 어두우면 - (차이만큼). 타일·글씨처럼 한쪽만 다른 곳은 0
  const lum = (x, y) => { const a = (x - fr[0]) / pix.sx - .5, b = (y - fr[1]) / pix.sy - .5, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= pix.W - 1 || j >= pix.H - 1) return NaN; const p = a - i, q = b - j, k = j * pix.W + i, L = pix.L; return (L[k] * (1 - p) + L[k + 1] * p) * (1 - q) + (L[k + pix.W] * (1 - p) + L[k + pix.W + 1] * p) * q; };
  const wd = pix ? Math.max(45, 2.2 * pix.sx) : 0;
  const ridge = (x, y, nx, ny) => { let m = 0; for (const q of [-pix.sx, 0, pix.sx]) { const X = x + nx * q, Y = y + ny * q, c = lum(X, Y), d1 = c - lum(X + nx * wd, Y + ny * wd), d2 = c - lum(X - nx * wd, Y - ny * wd); if (d1 * d2 > 0) { const v = Math.min(Math.abs(d1), Math.abs(d2)); if (v > Math.abs(m)) m = Math.sign(d1) * v; } } return m; };
  // 경첩 H에서 u(닫힘)·v(열림) 쪽으로 난 문 그림 점수: 열린 문짝(곧은 막대)이나 열림 호(1/4 원). 실제 도면 13장의 문 70개로 맞춘 값이에요(70개 중 47개 → 61개)
  const drawn = (H, u, v, W) => {
    let bar = 0, arc = 0;
    for (let a = 44; a <= 92; a += 2) { const t = a * Math.PI / 180, dx = Math.cos(t) * u[0] + Math.sin(t) * v[0], dy = Math.cos(t) * u[1] + Math.sin(t) * v[1], nx = -Math.sin(t) * u[0] + Math.cos(t) * v[0], ny = -Math.sin(t) * u[1] + Math.cos(t) * v[1];
      for (let o = -10; o <= 70; o += 16) { const at = k => ridge(H[0] + o * u[0] + W * k * dx, H[1] + o * u[1] + W * k * dy, nx, ny); let P = 0, Q = 0, e = 0, n = 0;
        for (let k = .2; k < .949; k += .05) { const g = at(k); n++; if (g > 7) P++; else if (g < -7) Q++; } if (Math.max(P, Q) / n < .5) continue;
        const sg = P >= Q ? 1 : -1; for (let k = 1.15; k < 1.449; k += .05) if (at(k) * sg > 7) e++;   // 문 길이를 지나서도 이어지면 타일 줄이나 가구 선이에요
        bar = Math.max(bar, Math.max(P, Q) / n - Math.max(0, e / 6 - .2) - (a >= 86 ? .2 : 0) - (sg < 0 ? .3 : 0)); } }
    for (let r = .9; r < 1.099; r += .02) { let c = 0, n = 0; for (let a = 12; a < 80; a += 4) { const t = a * Math.PI / 180, nx = Math.cos(t) * u[0] + Math.sin(t) * v[0], ny = Math.cos(t) * u[1] + Math.sin(t) * v[1]; n++; if (ridge(H[0] + W * r * nx, H[1] + W * r * ny, nx, ny) < -6) c++; } arc = Math.max(arc, c / n); }
    if (arc >= .58) arc += .3; return Math.max(bar, arc) + .3 * Math.min(bar, arc);
  };
  // 그 자리의 방. 겹치면 작은 방(거실 테두리는 옆방까지 덮어요), 테두리를 모르면 벽에 안 막히고 보이는 가장 가까운 방 이름표
  const roomAt = (x, y) => rooms.filter(r => r.rectMm && x >= r.rectMm[0] && x <= r.rectMm[2] && y >= r.rectMm[1] && y <= r.rectMm[3]).sort((a, b) => (a.rectMm[2] - a.rectMm[0]) * (a.rectMm[3] - a.rectMm[1]) - (b.rectMm[2] - b.rectMm[0]) * (b.rectMm[3] - b.rectMm[1]))[0] || rooms.filter(r => r.posMm).map(r => [Math.hypot(r.posMm[0] - x, r.posMm[1] - y), r]).filter(([d, r]) => { if (d > 3500) return false; for (let k = 0; k < 1; k += 60 / d) if (isWall(x + (r.posMm[0] - x) * k, y + (r.posMm[1] - y) * k)) return false; return true; }).sort((a, b) => a[0] - b[0]).map(q => q[1])[0];
  const OPENSPACE = /거실|주방|식당|현관|복도|홀/;
  doors.forEach(d => {
    const r = d.rectMm, horiz = (r[2] - r[0]) >= (r[3] - r[1]), L = horiz ? r[2] - r[0] : r[3] - r[1];
    if (L < 550 || L > 1150) return;                       // 너무 좁거나 넓은 곳은 문 없는 통로로 봐요
    if (d.slide) return;                                   // 중문은 slide3D가 그려요
    if (d.leaf === false) return;                          // 검수한 집: 문짝 없는 통로라고 정해 둔 곳
    const leafW = L - 80;
    // 검수한 집은 평면도에서 확인한 경첩 위치(hinge)와 여는 쪽(nv)을 그대로 써요
    if (!d.swing && d.hinge && d.nv && d.u) { const hinge = d.hinge, nv = d.nv, u = d.u; door3D(r, hinge, u, nv, leafW); return; }
    if (d.swing) {   // 직접 고친 문: [경첩이 있는 끝(0·1), 열리는 쪽(-1·1)]. 자리를 숫자로 적지 않아서 치수를 바꿔도 따라가요
      const [k, n] = d.swing; door3D(r, horiz ? [k ? r[2] - 40 : r[0] + 40, n > 0 ? r[3] : r[1]] : [n > 0 ? r[2] : r[0], k ? r[3] - 40 : r[1] + 40], horiz ? [k ? -1 : 1, 0] : [0, k ? -1 : 1], horiz ? [0, n] : [n, 0], leafW); return;
    }
    const cands = [];
    for (const n of [-1, 1]) for (const h of [0, 1]) {
      // 경첩점, 문이 닫혔을 때 방향 u, 열리는 쪽 n
      const hinge = horiz ? [h ? r[2] - 40 : r[0] + 40, n > 0 ? r[3] : r[1]] : [n > 0 ? r[2] : r[0], h ? r[3] - 40 : r[1] + 40];
      const u = horiz ? [h ? -1 : 1, 0] : [0, h ? -1 : 1], nv = horiz ? [0, n] : [n, 0];
      const q = roomAt((r[0] + r[2]) / 2 + nv[0] * 700, (r[1] + r[3]) / 2 + nv[1] * 700);
      cands.push({ hinge, u, nv, score: pix ? drawn(hinge, u, nv, leafW) + (q && /침실|안방|욕실|화장실|다용도|대피/.test(q.name) ? .2 : 0) : 0 });   // 문은 보통 방·욕실 안쪽으로 열려요
    }
    cands.sort((a, b) => b.score - a.score);
    let c = cands[0];
    const mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2, priv = [-1, 1].some(n => { const q = horiz ? roomAt(mx, my + n * 700) : roomAt(mx + n * 700, my); return q && !/거실|현관/.test(q.name) && /침실|안방|욕실|화장실|서재|작은방|큰방|다용도실|세탁실|실외기실|발코니|대피/.test(q.name); });
    if (pix && c.score < .8 && !d.leaf && !priv) return;   // 평면도에 문이 안 보이는 곳은 문 없는 통로예요. 침실·욕실과 직접 단 문은 방향을 짐작해서 달아요
    const guess = !pix || c.score < .8;
    if (guess) {
      // 추정: 방(침실·욕실 등) 쪽으로 열리고, 경첩은 벽 모서리 쪽
      const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
      const inside = n => { const p = horiz ? [cx, cy + n * 700] : [cx + n * 700, cy]; const rm = roomAt(p[0], p[1]); return rm && !OPENSPACE.test(rm.name) ? 2 : (isWall(p[0], p[1]) ? 0 : 1); };
      const n = inside(1) >= inside(-1) ? 1 : -1;
      const pool = cands.filter(k => (horiz ? k.nv[1] : k.nv[0]) === n);
      // 붙박이에 안 부딪히고, 열면 옆벽에 붙는 쪽
      const cost = k => { let v = isWall(k.hinge[0] - k.u[0] * 120 + k.nv[0] * 150, k.hinge[1] - k.u[1] * 120 + k.nv[1] * 150) ? 0 : 1; const fx = [].concat(...fixtures.map(f => f.parts && f.parts.length ? f.parts : [f.rectMm]));
        for (let a = 15; a <= 90; a += 15) for (const q of [.5, .75, 1]) { const t = a * Math.PI / 180, x = k.hinge[0] + leafW * q * (Math.cos(t) * k.u[0] + Math.sin(t) * k.nv[0]), y = k.hinge[1] + leafW * q * (Math.cos(t) * k.u[1] + Math.sin(t) * k.nv[1]); if (fx.some(f => x > f[0] && x < f[2] && y > f[1] && y < f[3]) || (a < 80 && isWall(x, y))) v += .5; } return v - k.score; };
      c = pool.map(k => [cost(k), k]).sort((a, b) => a[0] - b[0])[0][1];
    }
    const { hinge, u, nv } = c;
    if (params.get('dbg')) console.log('door', JSON.stringify(r), 'hinge', JSON.stringify(hinge.map(Math.round)), 'u', JSON.stringify(u), 'n', JSON.stringify(nv), 'score', cands.map(k => k.score.toFixed(2)).join(' / '), guess ? 'guess' : 'drawn');
    door3D(r, hinge, u, nv, leafW, guess);
  });
  function door3D(r, hinge, u, nv, leafW, guess = false) {
    const sw = { hinge, u, nv, R: leafW, r, guess, max: 90, by: null, at: null, side: u[0] * nv[1] - u[1] * nv[0] }; swings.push(sw);
    const leaf = new THREE.Mesh(leafGeo(leafW / 1000, HEAD - .05, sw.side), [M.leaf, M.handle]); leaf.position.set(wx(hinge[0]), .01, wz(hinge[1]));
    leaf.castShadow = leaf.receiveShadow = true; leaf.userData.leaf = true; leaf.userData.at = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; doorG.add(leaf); sw.leaf = leaf;
    // 바닥에 문이 휩쓰는 자리(1/4 원)와 테두리: 가구 놓을 때 피해야 할 자리. 러그(1cm) 위에서도 보이게 살짝 띄워요
    const P2 = (k, a) => { const t = a * Math.PI / 180; return [wx(hinge[0] + k * (Math.cos(t) * u[0] + Math.sin(t) * nv[0])), 0, wz(hinge[1] + k * (Math.cos(t) * u[1] + Math.sin(t) * nv[1]))]; };
    const geo = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([].concat(...pos), 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const fp = [P2(0, 0)], fi = [], lp = [], li = []; for (let a = 0; a <= 90; a += 5) { fp.push(P2(leafW, a)); if (a) fi.push(0, fp.length - 2, fp.length - 1); }
    for (let a = 0; a < 90; a += 7.5) { const n = lp.length; lp.push(P2(leafW - 26, a), P2(leafW, a), P2(leafW - 26, a + 4.5), P2(leafW, a + 4.5)); li.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }   // 점선
    sw.fan = [geo(fp, fi), geo(lp, li)].map((g, i) => { const m = new THREE.Mesh(g, i ? M.swingLine : M.swing); m.position.y = .014 + i * .002; m.renderOrder = 1; m.userData.swing = true; doorG.add(m); return m; });
  }
  doorLimits(); doorPose(0, true);
}
// 문짝: 경첩이 원점, 닫힌 쪽이 +x. 앞뒤 면에 얇은 몰딩 두 칸, 양면에 레버 손잡이. 한 덩어리라 숨길 때 통째로 숨겨져요
function leafGeo(w, h, side) {
  const pos = [], nor = [], uv = [], idx = [], groups = []; const T = .036;
  const add = (x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), n = pos.length / 3; g.translate((x0 + x1) / 2, (y0 + y1) / 2, side > 0 ? -(z0 + z1) / 2 : (z0 + z1) / 2); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); g.index.array.forEach(i => idx.push(i + n)); g.dispose(); };
  const mark = (fn, m) => { const s0 = idx.length; fn(); groups.push([s0, idx.length - s0, m]); };
  mark(() => {
    add(.003, w - .003, 0, h, 0, T);
    const mx = .11, b = .014, e = .006, mid = h * .44;
    for (const [z0, z1] of [[-e, 0], [T, T + e]]) for (const [y0, y1] of [[.13, mid - .05], [mid + .05, h - .13]]) { add(mx, w - mx, y0, y0 + b, z0, z1); add(mx, w - mx, y1 - b, y1, z0, z1); add(mx, mx + b, y0 + b, y1 - b, z0, z1); add(w - mx - b, w - mx, y0 + b, y1 - b, z0, z1); }
  }, 0);
  mark(() => { const x = w - .06, y = .96; for (const f of [-1, 1]) { const z = v => f < 0 ? -v : T + v, q = (a, b2) => [Math.min(z(a), z(b2)), Math.max(z(a), z(b2))]; add(x - .024, x + .024, y - .024, y + .024, ...q(0, .008)); add(x - .009, x + .009, y - .009, y + .009, ...q(.008, .045)); add(x - .125, x + .011, y - .01, y + .01, ...q(.036, .052)); } for (const v of [.25, h - .25]) add(-.006, .012, v - .05, v + .05, side > 0 ? 0 : 0, .006); }, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); groups.forEach(q => g.addGroup(...q)); return g;
}
// ---------- 방문이 실제로 어디까지 열리는지 ----------
const AJAR = 68, CLOSE_R = 2.5, OPEN_R = 1.7;   // 전체 보기에서는 살짝 덜 연 모습(벽에 붙으면 위에서 안 보여요). 걸을 때는 1.7m 안에서 열리고 2.5m 밖에서 닫혀요
// 문짝에 부딪힐 수 있는 가구: 납작한 러그·매트, 문보다 높이 걸린 것은 빼요
const inDoorway = f => f.h >= 3 && (f.lift || 0) < HEAD - .05 && (FTYPES[f.type] || {}).m !== 'rug';
const doorFurn = () => !dollReady ? [] : (own() || !dollG.visible ? furn : stageAll.items.concat(furn)).filter(inDoorway);
// 가구 f 때문에 문이 멈추는 각도(0~90). 90이면 다 열려요
function limitOf(sw, f) {
  if (Math.hypot(f.x - sw.hinge[0], f.y - sw.hinge[1]) > sw.R + Math.hypot(f.w, f.d) * 5) return 90;
  for (let a = 0; a <= 90; a += 2) { const t = a * Math.PI / 180, x = Math.cos(t) * sw.u[0] + Math.sin(t) * sw.nv[0], y = Math.cos(t) * sw.u[1] + Math.sin(t) * sw.nv[1]; for (let k = 40; k <= sw.R; k += 30) if (insideF(f, sw.hinge[0] + x * k, sw.hinge[1] + y * k, 15)) return Math.max(0, a - 2); }
  return 90;
}
const doorW = (sw, a = sw.max) => a >= 88 ? sw.R : Math.max(0, sw.R * Math.sin(a * Math.PI / 180) - 36);   // 그만큼 열렸을 때 사람이 지나갈 폭(mm)
function doorLimits() {
  const list = doorFurn(); swings.forEach(sw => { sw.max = 90; sw.by = null; list.forEach(f => { const a = limitOf(sw, f); if (a < sw.max) { sw.max = a; sw.by = f; } }); });
  doorHot();
}
// 바닥 표시 색: 평소에는 옅게, 가구를 고르거나 끄는 동안에는 진하게, 가구에 막힌 문은 빨갛게
function doorHot() {
  const edit = dollReady && !!(selF || fDrag);
  swings.forEach(sw => { const k = sw.max < 85 ? 'Bad' : edit ? 'On' : ''; sw.fan[0].material = M['swing' + k]; sw.fan[1].material = M['swingLine' + k]; });
}
// 가구 f가 막는 문 중 가장 덜 열리는 것을 말로: '문이 40°까지만 열려요 · 지나갈 폭 약 45cm'
function doorTell(f) {
  let best = null; swings.forEach(sw => { const a = limitOf(sw, f); if (a < 85 && (!best || a < best[0])) best = [a, sw]; }); if (!best) return '';
  const [a, sw] = best, cm = Math.round(doorW(sw, a) / 10); return a < 8 ? '문이 안 열려요' : `문이 ${Math.round(a / 5) * 5}°까지만 열려요 · ` + (cm < 30 ? '지나가기 힘들어요' : `지나갈 폭 약 ${cm}cm`);
}
// 막힌 문짝은 걸을 때도 실제로 걸려요
const leafSeg = sw => { const t = sw.max * Math.PI / 180; return [sw.hinge[0], sw.hinge[1], sw.hinge[0] + sw.R * (Math.cos(t) * sw.u[0] + Math.sin(t) * sw.nv[0]), sw.hinge[1] + sw.R * (Math.cos(t) * sw.u[1] + Math.sin(t) * sw.nv[1])]; };
function segD([x0, y0, x1, y1], X, Y) { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy))); return Math.max(0, Math.hypot(X - x0 - t * dx, Y - y0 - t * dy) - 18); }
function doorPose(dt, now = false) {
  swings.forEach(sw => {
    let to = Math.min(sw.max, AJAR);
    if (mode !== 'ov') { const d = Math.hypot(P.x - wx((sw.r[0] + sw.r[2]) / 2), P.z - wz((sw.r[1] + sw.r[3]) / 2)); if (d < OPEN_R) sw.open = true; else if (d > CLOSE_R) sw.open = false; to = sw.open ? sw.max : 0; } else sw.open = false;
    if (sw.at === to) return; sw.at = now || sw.at == null || Math.abs(to - sw.at) < .3 ? to : sw.at + (to - sw.at) * Math.min(1, dt * 7);
    const t = sw.at * Math.PI / 180; sw.leaf.rotation.y = -Math.atan2(Math.cos(t) * sw.u[1] + Math.sin(t) * sw.nv[1], Math.cos(t) * sw.u[0] + Math.sin(t) * sw.nv[0]);
  });
}
// 문짝과 바닥 표시를 켜고 꺼요. 벽을 낮추면 문짝도 벽만큼 낮아져요
function doorShow() {
  doorG.visible = doorsOn_; const cut = low && !(doll && mode === 'ov');
  doorG.children.forEach(o => { if (o.userData.leaf) { o.visible = doorsOn_; o.scale.y = cut ? .42 : 1; } if (o.userData.swing) o.visible = doorsOn_; });
}

// ---------- 붙박이 설비 ----------
// 사각형의 네 변 중 벽에 붙은 변을 찾아요 (앞면 = 벽이 없는 쪽)
let FXV = null;   // 옮길 수 있는 붙박이를 만들 때: 벽 대신 정해 준 방향(뒤쪽 = 위)으로 그려요
function sides(r, gap = 120) {
  if (FXV) return { t: true, b: false, l: true, r: true };
  const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
  const probe = (pts) => pts.filter(([x, y]) => isWall(x, y)).length >= 2;
  const xs = [r[0] + (r[2] - r[0]) * .2, cx, r[0] + (r[2] - r[0]) * .8], ys = [r[1] + (r[3] - r[1]) * .2, cy, r[1] + (r[3] - r[1]) * .8];
  return {
    t: probe(xs.map(x => [x, r[1] - gap])), b: probe(xs.map(x => [x, r[3] + gap])),
    l: probe(ys.map(y => [r[0] - gap, y])), r: probe(ys.map(y => [r[2] + gap, y]))
  };
}
// 앞면에 문짝을 붙여요 (폭 약 450mm마다 한 짝, 손잡이 포함)
function doorsOn(r, side, y0, y1, mat, depth = 18, handleLow = false, g = struct) {
  const horiz = side === 't' || side === 'b', L = horiz ? r[2] - r[0] : r[3] - r[1];
  const n = Math.max(1, Math.round(L / 450)), w = L / n, slimTop = handleLow === 'none';   // none: 손잡이 없이 문 위쪽 틈에 손을 넣어 여는 장
  { const q = side === 't' ? [r[0] + 2, r[1] - 6, r[2] - 2, r[1]] : side === 'b' ? [r[0] + 2, r[3], r[2] - 2, r[3] + 6] : side === 'l' ? [r[0] - 6, r[1] + 2, r[0], r[3] - 2] : [r[2], r[1] + 2, r[2] + 6, r[3] - 2]; box(q, y0 + .004, y1 - .002, M.gap, g, false); }   // 문짝 사이로 보이는 어두운 틈
  for (let k = 0; k < n; k++) {
    const a = (horiz ? r[0] : r[1]) + k * w + 2, b = a + w - 4;
    const rr = side === 't' ? [a, r[1] - depth, b, r[1]] : side === 'b' ? [a, r[3], b, r[3] + depth] : side === 'l' ? [r[0] - depth, a, r[0], b] : [r[2], a, r[2] + depth, b];
    box(rr, y0 + .005, y1 - (slimTop ? .024 : .005), mat, g, false); if (slimTop) continue;
    const hx = k % 2 ? a + 40 : b - 40, hl = 9;
    const hr = side === 't' ? [hx - hl, r[1] - depth - 12, hx + hl, r[1] - depth] : side === 'b' ? [hx - hl, r[3] + depth, hx + hl, r[3] + depth + 12] : side === 'l' ? [r[0] - depth - 12, hx - hl, r[0] - depth, hx + hl] : [r[2] + depth, hx - hl, r[2] + depth + 12, hx + hl];
    // 손잡이 높이: 아래 장은 문 위쪽, 위에 달린 장은 문 아래쪽, 키 큰 장은 손이 닿는 1m 안팎(세로로 긴 손잡이)
    if (handleLow === 'mid') box(hr, Math.max(y0 + .1, .92), Math.min(y1 - .1, 1.18), M.handle, g, false);
    else if (handleLow) box(hr, y0 + .04, y0 + .12, M.handle, g, false); else box(hr, y1 - .12, y1 - .04, M.handle, g, false);
  }
}
const fronts = s => Object.keys(s).filter(k => !s[k]);
const backOf = s => Object.keys(s).filter(k => s[k]);
function strip(r, side, d) { return side === 't' ? [r[0], r[1], r[2], r[1] + d] : side === 'b' ? [r[0], r[3] - d, r[2], r[3]] : side === 'l' ? [r[0], r[1], r[0] + d, r[3]] : [r[2] - d, r[1], r[2], r[3]]; }
function longFronts(r, s) {
  const horiz = r[2] - r[0] >= r[3] - r[1], f = fronts(s);
  const pref = f.filter(k => horiz ? (k === 't' || k === 'b') : (k === 'l' || k === 'r'));
  return pref.length ? pref : f.slice(0, 1);
}
function wallSide(r) {
  const s = sides(r, 160), horiz = r[2] - r[0] >= r[3] - r[1];
  return { horiz, start: horiz ? (s.l || !s.r) : (s.t || !s.b) };
}
const GLOW_RECT = new THREE.MeshBasicMaterial({ map: canvasTex(128, 192, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.filter = 'blur(13px)'; x.fillStyle = 'rgb(150,116,78)'; x.fillRect(27, 37, w - 54, h - 74); x.filter = 'none'; }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
const fxTops = [];   // 소품을 올릴 붙박이 윗면
function toilet(r, back) {
  // back: 물탱크(벽) 쪽을 house.json에서 정해 줄 수 있어요 ('t','b','l','r')
  const { horiz, start } = back ? { horiz: back === 'l' || back === 'r', start: back === 'l' || back === 't' } : wallSide(r), L = horiz ? r[2] - r[0] : r[3] - r[1], D = Math.min(horiz ? r[3] - r[1] : r[2] - r[0], 420);
  const tank = Math.min(190, L * .3), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, tw = D * .95;
  const tr = horiz ? (start ? [r[0], cy - tw / 2, r[0] + tank, cy + tw / 2] : [r[2] - tank, cy - tw / 2, r[2], cy + tw / 2])
                   : (start ? [cx - tw / 2, r[1], cx + tw / 2, r[1] + tank] : [cx - tw / 2, r[3] - tank, cx + tw / 2, r[3]]);
  fxTops.push({ k: 'tank', r: tr, back: horiz ? (start ? 'l' : 'r') : (start ? 't' : 'b'), y: .83 });
  const k = horiz ? (start ? 'l' : 'r') : (start ? 't' : 'b'), ry = { t: 0, l: Math.PI / 2, b: Math.PI, r: -Math.PI / 2 }[k], put = (m, sh = true) => { const c = Math.cos(ry), q = Math.sin(ry), { x, z } = m.position; m.position.x = wx(cx) + x * c + z * q; m.position.z = wz(cy) - x * q + z * c; m.rotation.y = ry; m.castShadow = m.receiveShadow = sh; struct.add(m); return m; };
  // 타원 고리를 쌓아 만든 몸통·시트·뚜껑 (뒤가 벽, 앞이 +z). rows: [반폭, 뒤 z, 앞 z, 높이]
  const TW = tw / 1000, TL = L / 1000, T0 = tank / 1000, zb = -TL / 2, fr = Math.min(zb + T0 + .56, TL / 2), hw = D / 1000 * .46;
  const skin = (rows, mat, n = 40, flat = 0) => { const V = [], I = []; rows.forEach(([w, a, b, y]) => { for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), e = q < 0 ? .45 : .92; V.push(Math.sign(c) * Math.pow(Math.abs(c), q < 0 ? .5 : .95) * w, y, (a + b) / 2 + Math.sign(q) * Math.pow(Math.abs(q), e) * (b - a) / 2); } });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, a + n, b, b, a + n, b + n); } const c = V.length / 3, r = rows[rows.length - 1]; V.push(0, r[3], (r[1] + r[2]) / 2); for (let i = 0; i < n; i++) I.push(c - n + i, c, c - n + (i + 1) % n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals(); return put(new THREE.Mesh(g, mat)); };
  const z1 = zb + T0 * .6; skin([[hw * .68, zb + .01, fr - .13, 0], [hw * .7, zb + .01, fr - .115, .06], [hw * .74, zb + .01, fr - .09, .18], [hw * .9, zb + .01, fr - .03, .29], [hw * .99, zb + .01, fr - .004, .355], [hw, zb + .01, fr, .385], [hw * .985, zb + .012, fr - .004, .396], [hw * .95, zb + .02, fr - .012, .4]], M.porcelain);
  skin([[hw * .97, z1, fr - .002, .403], [hw, z1, fr + .002, .41], [hw * .99, z1, fr, .42], [hw * .96, z1, fr - .006, .424]], M.white);   // 시트
  skin([[hw * .97, z1, fr - .001, .428], [hw * 1.0, z1, fr + .003, .435], [hw * .99, z1, fr, .446], [hw * .93, z1 + .01, fr - .016, .453], [hw * .5, z1 + .08, fr - .12, .458]], M.white);   // 닫은 뚜껑
  skin([[TW / 2 * .92, zb + .004, zb + T0 * .93, .39], [TW / 2 * .97, zb + .004, zb + T0 * .97, .5], [TW / 2 * .97, zb + .004, zb + T0 * .97, .785], [TW / 2 * .96, zb + .004, zb + T0 * .96, .79]], M.porcelain);
  skin([[TW / 2 * .98, zb + .002, zb + T0, .793], [TW / 2, zb + .002, zb + T0 * 1.02, .8], [TW / 2, zb + .002, zb + T0 * 1.02, .82], [TW / 2 * .96, zb + .006, zb + T0 * .98, .83]], M.porcelain);   // 물탱크와 뚜껑
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .006, 24), M.steel); b.position.set(TW * .28, .833, zb + T0 * .5); put(b); }
}
function tub(r) {
  const h = .55, s = sides(r), W = (r[2] - r[0]) / 1000, D = (r[3] - r[1]) / 1000, X = wx((r[0] + r[2]) / 2), Z = wz((r[1] + r[3]) / 2);
  const rr = (w, d, q, g) => { const x = w / 2, y = d / 2; g.moveTo(-x + q, -y); g.lineTo(x - q, -y); g.quadraticCurveTo(x, -y, x, -y + q); g.lineTo(x, y - q); g.quadraticCurveTo(x, y, x - q, y); g.lineTo(-x + q, y); g.quadraticCurveTo(-x, y, -x, y - q); g.lineTo(-x, -y + q); g.quadraticCurveTo(-x, -y, -x + q, -y); return g; };
  const put = (g, y, m, sh) => { g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.set(X, y, Z); o.castShadow = sh; o.receiveShadow = true; struct.add(o); }, sh = rr(W - .016, D - .016, .03, new THREE.Shape()), iw = Math.max(.1, W - .17), id = Math.max(.1, D - .17); sh.holes.push(rr(iw, id, Math.min(.16, id * .4), new THREE.Path()));
  put(new THREE.ExtrudeGeometry(sh, { depth: h - .008, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 3, curveSegments: 10 }), 0, M.porcelain, true);   // 둥근 테두리와 안쪽 벽
  put(new THREE.ShapeGeometry(rr(iw + .01, id + .01, Math.min(.16, id * .4), new THREE.Shape()), 10), .12, M.porcelain, false); put(new THREE.ShapeGeometry(rr(iw - .004, id - .004, Math.min(.16, id * .4), new THREE.Shape()), 10), .36, M.water, false);
  // 수전: 짧은 변 중 벽에 붙은 쪽
  const horiz = r[2] - r[0] >= r[3] - r[1], cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
  const end = horiz ? (s.l ? 'l' : 'r') : (s.t ? 't' : 'b');
  const fp = end === 'l' ? [r[0] + 10, cy - 40, r[0] + 60, cy + 40] : end === 'r' ? [r[2] - 60, cy - 40, r[2] - 10, cy + 40] : end === 't' ? [cx - 40, r[1] + 10, cx + 40, r[1] + 60] : [cx - 40, r[3] - 60, cx + 40, r[3] - 10];
  box(fp, h + .1, h + .15, M.steel, struct, false);
  { const k = horiz ? (s.t || !s.b ? 't' : 'b') : (s.l || !s.r ? 'l' : 'r'); fxTops.push({ k: 'tub', r, back: k, y: h }); }
}
// 사각형의 각 변에서 실제 벽까지 거리(mm, 못 찾으면 큰 값)
function wallGap(r, side, max = 450) {
  if (FXV) return side === 't' ? 0 : 1e9;
  const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, ws = [.25, .5, .75];
  for (let d = 0; d <= max; d += 10) {
    const pts = side === 't' ? ws.map(k => [r[0] + (r[2] - r[0]) * k, r[1] - d - 5]) : side === 'b' ? ws.map(k => [r[0] + (r[2] - r[0]) * k, r[3] + d + 5])
      : side === 'l' ? ws.map(k => [r[0] - d - 5, r[1] + (r[3] - r[1]) * k]) : ws.map(k => [r[2] + d + 5, r[1] + (r[3] - r[1]) * k]);
    if (pts.filter(([x, y]) => isWall(x, y) || fixtures.some(f => f.kind === 'shaft' && x >= f.rectMm[0] && x <= f.rectMm[2] && y >= f.rectMm[1] && y <= f.rectMm[3])).length >= 2) return d;
  }
  return 1e9;
}
function basin(r0, back0) {
  // 세면대 뒤쪽 = 가장 가까운 벽. 평면도에서 벽과 살짝 떨어져 그려졌으면 벽까지 붙여요
  const gaps = { t: wallGap(r0, 't'), b: wallGap(r0, 'b'), l: wallGap(r0, 'l'), r: wallGap(r0, 'r') };
  const back = back0 || Object.keys(gaps).reduce((a, b) => gaps[a] <= gaps[b] ? a : b), g = gaps[back] < 300 ? gaps[back] : 0;
  const r = r0.slice(); if (back === 't') r[1] -= g; else if (back === 'b') r[3] += g; else if (back === 'l') r[0] -= g; else r[2] += g;
  const opp = { t: 'b', b: 't', l: 'r', r: 'l' }[back];
  box(r, .28, .74, M.cab); doorsOn(r, opp, .28, .74, M.cabDoor, 14, 'none');   // 벽에 매단 하부장
  const hz = back === 't' || back === 'b', w = (r[2] - r[0]) / 1000, d = (r[3] - r[1]) / 1000, W = hz ? w : d, D = hz ? d : w, cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, ry = { t: 0, l: Math.PI / 2, b: Math.PI, r: -Math.PI / 2 }[back];
  // 도기 상판: 앞이 둥근 얇은 판 + 안으로 파인 네모난 볼 (뒤는 벽, 앞은 +z)
  const rr = (w, d, r, g = new THREE.Shape(), ox = 0, oz = 0) => { const x = w / 2, y = d / 2; r = Math.min(r, x, y); g.moveTo(ox - x + r, oz - y); g.lineTo(ox + x - r, oz - y); g.quadraticCurveTo(ox + x, oz - y, ox + x, oz - y + r); g.lineTo(ox + x, oz + y - r); g.quadraticCurveTo(ox + x, oz + y, ox + x - r, oz + y); g.lineTo(ox - x + r, oz + y); g.quadraticCurveTo(ox - x, oz + y, ox - x, oz + y - r); g.lineTo(ox - x, oz - y + r); g.quadraticCurveTo(ox - x, oz - y, ox - x + r, oz - y); return g; };
  const G = new THREE.Group(); G.position.set(wx(cx), 0, wz(cy)); G.rotation.y = ry; const put = (m, sh = true) => { m.castShadow = m.receiveShadow = sh; m.updateMatrix(); G.updateMatrix(); m.applyMatrix4(G.matrix); struct.add(m); return m; };
  const bw = Math.min(W * .74, .52), bd = Math.min(D * .6, .34), bz = -D * .5 + D - bd / 2 - Math.min(.05, D * .09), slab = new THREE.ExtrudeGeometry(rr(W, D, .03), { depth: .09, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 3, curveSegments: 6 }); slab.rotateX(Math.PI / 2); slab.scale((W) / (W + .012), 1, D / (D + .012));
  { const m = new THREE.Mesh(slab, M.porcelain); m.position.y = .834; put(m); }
  // 볼: 위가 넓고 아래로 갈수록 좁아지며 모서리가 둥근 그릇. 아래로 갈수록 그늘이 져요
  { const V = [], C = [], I = [], n = 48, rows = [[1, 0, 1], [.975, -.012, .97], [.95, -.05, .9], [.9, -.085, .84], [.76, -.108, .8], [.4, -.116, .8], [.001, -.118, .8]], sq = a => { const c = Math.cos(a), q = Math.sin(a), k = .42; return [Math.sign(c) * Math.pow(Math.abs(c), k), Math.sign(q) * Math.pow(Math.abs(q), k)]; };
    rows.forEach(([k, y, c]) => { for (let i = 0; i < n; i++) { const [a, b] = sq(i / n * Math.PI * 2); V.push(a * bw / 2 * k, y, bz + b * bd / 2 * k); C.push(c, c * .99, c * .975); } }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const bowl = new THREE.Mesh(g, M.bowl); bowl.position.y = .8405;
    const L = new THREE.BufferGeometry(); L.setAttribute('position', new THREE.Float32BufferAttribute(V.slice(0, n * 3).concat([0, 0, bz]), 3)); L.setIndex([...Array(n).keys()].flatMap(i => [n, (i + 1) % n, i])); const lid = new THREE.Mesh(L, HOLE); lid.position.y = .8412; put(bowl, false); put(lid, false); sunk(bowl, lid);
    const dr = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .006, 24), M.steel); dr.position.set(0, .726, bz - bd * .08); put(dr, false); dr.renderOrder = -3; }
  fxTops.push({ k: 'basin', r, back, y: .84 });
  // 수전: 볼 뒤에서 솟아 앞으로 굽은 둥근 관
  { const z0 = Math.max(-D / 2 + .035, bz - bd / 2 - .035), cv = new THREE.CatmullRomCurve3([[0, .84, z0], [0, .95, z0], [0, .99, z0 + .02], [0, 1.0, z0 + .07], [0, .975, z0 + .12], [0, .955, z0 + .125]].map(p => new THREE.Vector3(...p))); put(new THREE.Mesh(new THREE.TubeGeometry(cv, 24, .0115, 12), M.steel));
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.021, .023, .016, 24), M.steel); b.position.set(0, .848, z0); put(b); const h = new THREE.Mesh(new THREE.CapsuleGeometry(.0065, .055, 4, 10), M.steel); h.rotation.z = Math.PI / 2 - .25; h.position.set(.04, .915, z0); put(h); }
  // 거울: 세면대 뒤 벽면에 평평하게 붙여요 (두께 15mm, 세면대 폭에 맞춤)
  const horiz = back === 't' || back === 'b', a0 = (horiz ? r[0] : r[1]) + 20, a1 = (horiz ? r[2] : r[3]) - 20;
  const face = back === 't' ? r[1] : back === 'b' ? r[3] : back === 'l' ? r[0] : r[2];
  const mm = back === 't' ? [a0, face, a1, face + 15] : back === 'b' ? [a0, face - 15, a1, face] : back === 'l' ? [face, a0, face + 15, a1] : [face - 15, a0, face, a1];
  box(mm, 1.1, 1.85, M.mirror, hung, false);
  { const e = 11, q = { t: [a0 - e, face, a1 + e, face + 9], b: [a0 - e, face - 9, a1 + e, face], l: [face, a0 - e, face + 9, a1 + e], r: [face - 9, a0 - e, face, a1 + e] }[back]; box(q, 1.1 - e / 1000, 1.85 + e / 1000, M.led, hung, false);   // 거울 뒤 간접 조명
    const o = new THREE.Mesh(new THREE.PlaneGeometry((a1 - a0) / 1000 + .5, 1.25), GLOW_RECT); o.position.set(horiz ? wx((a0 + a1) / 2) : wx(face + (back === 'l' ? 10 : -10)), 1.475, horiz ? wz(face + (back === 't' ? 10 : -10)) : wz((a0 + a1) / 2)); o.rotation.y = ry; o.renderOrder = 2; hung.add(o); }
}
function counter(f, parts) {
  parts.forEach(r => {
    const s = sides(r), fr2 = longFronts(r, s);
    box([r[0] + 20, r[1] + 20, r[2] - 20, r[3] - 20], .1, .84, M.cab);
    box([r[0] + 60, r[1] + 60, r[2] - 60, r[3] - 60], 0, .1, M.dark, struct, false);
    fr2.forEach(k => doorsOn(r, k, .1, .845, M.cabDoor, 16, 'none'));
    const top = [r[0] - 22, r[1] - 22, r[2] + 22, r[3] + 22].map((v, i) => {
      // 벽 쪽으로는 튀어나오지 않게
      if (i === 0 && s.l) return r[0]; if (i === 2 && s.r) return r[2]; if (i === 1 && s.t) return r[1]; if (i === 3 && s.b) return r[3]; return v;
    }); box(top, .845, .88, stoneMats(top));
    // 상부장: 벽에 붙은 긴 변 위쪽. 창문이 있으면 창 양옆으로 나눠 달아요
    const long = r[2] - r[0] > (r[3] - r[1]) * 1.25 ? 'tb' : r[3] - r[1] > (r[2] - r[0]) * 1.25 ? 'lr' : 'tblr';
    (FXV ? ['t'] : backOf(s).filter(k => long.includes(k))).forEach(k => {
      const horiz = k === 't' || k === 'b', A = horiz ? r[0] : r[1], B = horiz ? r[2] : r[3], dep = Math.min(350, horiz ? r[3] - r[1] : r[2] - r[0]), u0 = strip(r, k, dep), opp = { t: 'b', b: 't', l: 'r', r: 'l' }[k];
      let seg = [[A, B]]; if (!FXV) windows.filter(w => overlap(w.rectMm, u0, 200)).forEach(w => { const a = (horiz ? w.rectMm[0] : w.rectMm[1]) - 60, b = (horiz ? w.rectMm[2] : w.rectMm[3]) + 60; seg = seg.flatMap(([c, d]) => b <= c || a >= d ? [[c, d]] : [[c, a], [b, d]]); });
      const cut = (q, a, b) => horiz ? [a, q[1], b, q[3]] : [q[0], a, q[2], b];
      box(strip(r, k, 8), .88, FXV || seg.length === 1 && seg[0][0] === A ? 1.5 : Math.min(...windows.filter(w => overlap(w.rectMm, u0, 200)).map(w => Math.max(.9, w.sillM || 0)), 1.5), M.tile, hung, false);   // 벽 타일(백스플래시)
      seg.filter(([a, b]) => b - a >= 420).forEach(([a, b]) => {
        const u = cut(u0, a, b); box(u, 1.5, H - .05, M.cab, hung); doorsOn(u, opp, 1.5, H - .05, M.cabDoor, 12, 'none', hung); box(cut(strip(r, k, 8), a, b), .88, 1.5, M.tile, hung, false);
        const n = strip(u, k, 60), m = horiz ? [a + 40, n[1] + 20, b - 40, n[3] - 15] : [n[0] + 20, a + 40, n[2] - 15, b - 40]; box(m, 1.488, 1.5, M.led, hung, false);   // 상부장 밑 조명과 벽에 번진 빛
        washOn(k, k === 't' ? r[1] + 11 : k === 'b' ? r[3] - 11 : k === 'l' ? r[0] + 11 : r[2] - 11, a, b, .885, 1.49);
      });
    });
  });
}
// 벽을 타고 내려오는 은은한 빛 (위가 밝고 아래로 옅어져요)
const WASH_TEX = canvasTex(64, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgb(150,118,80)'); g.addColorStop(.25, 'rgb(92,70,46)'); g.addColorStop(1, 'rgb(0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); const e = x.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,0,.85)'); e.addColorStop(.12, 'rgba(0,0,0,0)'); e.addColorStop(.88, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.85)'); x.fillStyle = e; x.fillRect(0, 0, w, h); });
const WASH = new THREE.MeshBasicMaterial({ map: WASH_TEX, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
function washOn(k, p, a, b, y0, y1) {
  const hz = k === 't' || k === 'b', m = new THREE.Mesh(new THREE.PlaneGeometry((b - a) / 1000, y1 - y0), WASH); m.position.set(hz ? wx((a + b) / 2) : wx(p), (y0 + y1) / 2, hz ? wz(p) : wz((a + b) / 2)); m.rotation.y = { t: 0, l: Math.PI / 2, b: Math.PI, r: -Math.PI / 2 }[k]; m.renderOrder = 2; hung.add(m); return m;
}
function cabinet(f, parts, h, door) {
  const g = h > 1.2 ? tallG : struct;
  parts.forEach(r => {
    const s = sides(r);
    box(r, 0, h, mats6(M.cab, topMat(r, 0xece8e1)), g);
    longFronts(r, s).forEach(k => doorsOn(r, k, .05, h - .02, door, 18, 'none', g));
  });
}
// 붙박이마다 만든 3D 조각을 기억해 두었다가, 없애거나 옮기면 다시 불러오지 않고 바로 빼요
const FXG = [struct, tallG, hung, upper], fxMesh = new Map();   // 붙박이 → 3D 조각들 (집 정보와 따로 둬요: 링크에 섞이지 않게)
function buildAllFx() {
allFx.forEach((f, i) => {
  const before = FXG.map(g => new Set(g.children));
  const t0 = fxTops.length; buildFx(f); fxTops.slice(t0).forEach(q => { q.i = i; });
  const ms = []; FXG.forEach((g, k) => g.children.forEach(m => { if (!before[k].has(m)) ms.push([g, m]); })); fxMesh.set(f, ms);
  if (fxOff.includes(i)) fxMesh.get(f).forEach(([g, m]) => g.remove(m));
});
}
buildAllFx();
// 샤워부스: 집 파일의 booth [{ rectMm, back: 수전이 달린 벽, glass: 유리를 세울 변들 }]. 유리판과 가는 은색 틀, 벽의 홈 선반, 바닥 배수구
(house.booth || []).forEach(q => {
  const r = q.rectMm, y1 = 1.98, E = { l: [r[0], r[1], r[0] + 10, r[3]], r: [r[2] - 10, r[1], r[2], r[3]], t: [r[0], r[1], r[2], r[1] + 10], b: [r[0], r[3] - 10, r[2], r[3]] };
  (q.glass || []).forEach(k => { const e = E[k.slice(0, 1)].slice(), hz = e[2] - e[0] > e[3] - e[1], cut = k.length > 1 ? +k.slice(1) / 100 : 1; if (hz) e[2] = e[0] + (e[2] - e[0]) * cut; else e[3] = e[1] + (e[3] - e[1]) * cut;
    const g = box(e, .02, y1, SHELL.glass, hung, false); if (g) g.renderOrder = 3; const o = hz ? [e[0], e[1] - 5, e[2], e[3] + 5] : [e[0] - 5, e[1], e[2] + 5, e[3]]; box(o, 0, .02, M.steel, hung, false); box(o, y1, y1 + .018, M.steel, hung, false);
    [0, 1].forEach(a => box(hz ? [a ? e[2] - 16 : e[0], o[1], a ? e[2] : e[0] + 16, o[3]] : [o[0], a ? e[3] - 16 : e[1], o[2], a ? e[3] : e[1] + 16], 0, y1 + .018, M.steel, hung, false)); });
});
// 옮길 수 있는 붙박이: 벽을 등진 쪽을 뒤(-z)로 두고 (0,0) 둘레에 같은 모양으로 만들어요
const FX_H = { basin: 85, toilet: 83, tub: 55, counter: 88 };   // 모양을 만들 때 쓰는 원래 높이(cm)
function fxFurn(g, f, kind) {
  const hw = f.w * 5, hd = f.d * 5, r = [CX - hw, CY - hd, CX + hw, CY + hd], h = f.h / 100, n = FXG.map(k => k.children.length), t0 = fxTops.length;
  FXV = kind;
  try {
    if (kind === 'shaft') box(r, 0, Math.min(h, H - .006), M.shaft, tallG);
    else if (kind === 'toilet') toilet(r, 't'); else if (kind === 'basin') basin(r, 't'); else if (kind === 'tub') tub(r); else if (kind === 'counter') counter(f, [r]);
    else if (kind === 'low') box(r, 0, h, mats6(M.cab, topMat(r, 0xf2f1ec)));
    else cabinet(f, [r], h, kind === 'tall' ? M.cabDoor : M.woodDoor);
  } finally { FXV = null; }
  fxTops.length = t0;
  // 재질은 가구마다 따로 둬요 (걸림 표시로 빨갛게 바꿀 때 집 전체가 물들지 않게)
  const own = new Map(), col = f.color && new THREE.Color(f.color).convertSRGBToLinear(), tint = kind === 'counter' ? [M.cabDoor] : [M.cab, M.cabDoor, M.woodDoor, M.porcelain, M.shaft];
  const mine = m => { if (m === M.mirror) return m; if (!own.has(m)) { const c = m.clone(); c.visible = true; if (col && tint.includes(m)) c.color.copy(col); own.set(m, c); } return own.get(m); };
  FXG.forEach((src, k) => {
    const sub = new THREE.Group(), ms = src.children.slice(n[k]); if (!ms.length) return;
    ms.forEach(m => { m.material = Array.isArray(m.material) ? m.material.map(mine) : mine(m.material); sub.add(m); });
    if (src === struct) sub.scale.y = FX_H[kind] ? f.h / FX_H[kind] : 1;
    else Object.defineProperty(sub, 'scale', { configurable: true, enumerable: true, value: src.scale });   // 벽 낮추기·미니어처에서 집에 붙은 장과 같은 높이로 줄어요
    if (src === hung) Object.defineProperty(sub, 'visible', { configurable: true, enumerable: true, get: () => hung.visible && !!g.userData.atWall, set: () => { } });   // 상부장·거울은 벽을 등졌을 때만 보여요
    g.add(sub);
  });
}
// 뒤쪽에 벽이 있는지 (창문 앞이면 상부장을 달지 않아요)
function fxAtWall(f) {
  const at = k => [-.3, 0, .3].map(a => toPlan(f, f.w * 10 * a, -f.d * 5 - k));
  return [40, 110, 160].some(k => at(k).filter(([x, y]) => isWall(x, y)).length >= 2) && !(FTYPES[f.type].kind === 'counter' && [40, 110, 160].some(k => at(k).some(([x, y]) => windows.some(w => x > w.rectMm[0] - 100 && x < w.rectMm[2] + 100 && y > w.rectMm[1] - 100 && y < w.rectMm[3] + 100))));
}
function buildFx(f) {
  const parts = f.parts && f.parts.length ? f.parts : [f.rectMm];
  const kind = f.kind || (f.heightM >= 2.2 ? 'shaft' : null);
  if (kind === 'shaft') return parts.forEach(r => box(r, 0, H - .006, M.shaft, tallG));   // 벽 윗면과 같은 높이면 겹친 곳이 깜빡여서 살짝 낮춰요
  if (kind === 'toilet') return toilet(f.rectMm, f.back);
  if (kind === 'tub') return tub(f.rectMm);
  if (kind === 'basin') return basin(f.rectMm, f.back);
  if (kind === 'counter') return counter(f, parts);
  if (kind === 'tall') return cabinet(f, parts, 2.1, M.cabDoor);
  if (kind === 'cabinet') return cabinet(f, parts, f.heightM || 2.1, M.woodDoor);
  parts.forEach(r => box(r, 0, f.heightM || .85, mats6(M.cab, topMat(r, 0xf2f1ec))));
}

// ---------- 욕실 벽 타일 ----------
const WET = /욕실|화장실|샤워|파우더/;
// 욕실 안쪽에서 벽을 넘지 않고 닿는 면에만 타일을 붙여요 (거실 쪽 벽에 타일이 붙지 않게)
const reach = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40); for (let k = 1; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; if (Math.hypot(x - b[0], y - b[1]) > 70 && isWall(x, y)) return false; } return true; };
function wetTiles() {
const wetRooms = rooms.filter(r => WET.test(r.name) && r.rectMm && !r.shared).map(r => r.rectMm), wetC = wetRooms.map(r => r.posMm || null);
rooms.filter(r => WET.test(r.name) && r.rectMm && !r.shared).forEach((r, k) => wetC[k] = r.posMm);
allFx.filter(f => f.kind === 'tub' || f.kind === 'toilet').forEach(f => {
  // 방 범위를 못 받은 옛 집: 변기·욕조 둘레 1.2m를 욕실로 봐요
  if (!wetRooms.some(w => overlap(w, f.rectMm))) { const r = f.rectMm; wetRooms.push([r[0] - 1200, r[1] - 1200, r[2] + 1200, r[3] + 1200]); wetC.push([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]); }
});
wetRooms.forEach((room0, ri) => {
  const room = [room0[0] - 50, room0[1] - 50, room0[2] + 50, room0[3] + 50]; // 벽과 방 경계 사이 틈까지 덮어요
  walls.forEach(w => {
    if (!overlap(w, room, 150)) return;
    const faces = [
      ['l', [w[0] - 6, Math.max(w[1], room[1]), w[0], Math.min(w[3], room[3])], [w[0] - 60, (Math.max(w[1], room[1]) + Math.min(w[3], room[3])) / 2]],
      ['r', [w[2], Math.max(w[1], room[1]), w[2] + 6, Math.min(w[3], room[3])], [w[2] + 60, (Math.max(w[1], room[1]) + Math.min(w[3], room[3])) / 2]],
      ['t', [Math.max(w[0], room[0]), w[1] - 6, Math.min(w[2], room[2]), w[1]], [(Math.max(w[0], room[0]) + Math.min(w[2], room[2])) / 2, w[1] - 60]],
      ['b', [Math.max(w[0], room[0]), w[3], Math.min(w[2], room[2]), w[3] + 6], [(Math.max(w[0], room[0]) + Math.min(w[2], room[2])) / 2, w[3] + 60]]
    ];
    faces.forEach(([k, rr, p]) => {
      if (rr[2] - rr[0] <= 0 || rr[3] - rr[1] <= 0) return;
      if (p[0] < room0[0] - 40 || p[0] > room0[2] + 40 || p[1] < room0[1] - 40 || p[1] > room0[3] + 40 || isWall(p[0], p[1])) return;
      if (wetC[ri] && !isWall(wetC[ri][0], wetC[ri][1]) && !reach(wetC[ri], p)) return;
      const len = Math.max(rr[2] - rr[0], rr[3] - rr[1]) / 1000, mat = M.tile.clone(); if (!COZY) mat.color.setRGB(1, .93, .84); mat.map = tileTex.clone(); mat.map.needsUpdate = true; mat.map.repeat.set(len / TILE_M, H / TILE_M);
      box(rr, 0, H, mat, wallG, false);
    });
  });
});
}
wetTiles();

const ceil = new THREE.Mesh(new THREE.PlaneGeometry(FW, FD), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
ceil.rotation.x = Math.PI / 2; ceil.position.y = H - .006; ceil.visible = false; scene.add(ceil);
// 1인칭일 때 실내가 어둡지 않게 천장 조명
const lamp = new THREE.PointLight(0xfff3e0, 0, 8, 2); scene.add(lamp);

// 방 이름표
// 둘째 줄(넓이)도 읽기 쉽게 이름과 비슷한 크기·굵기로 써요
const LBL_NAME = 64, LBL_AREA = 54, LBL_NOTE = 40;
function label(lines, scale) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = lines[2] ? 250 : lines[1] ? 200 : 120;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = 'rgba(255,255,255,.92)';
  // 긴 이름도 잘리지 않게 칸(490px)에 맞춰 글씨 크기를 줄여요
  const fit = (t, w, px) => { let k = px; x.font = `${w} ${k}px "Noto Sans KR",sans-serif`; while (k > 18 && x.measureText(t).width > 470) { k -= 2; x.font = `${w} ${k}px "Noto Sans KR",sans-serif`; } };
  // 글자가 실제로 차지하는 가로 길이(화면에서 이름표끼리 겹치는지 볼 때 써요)
  let tw = 0; const wid = t => { tw = Math.max(tw, x.measureText(t).width + 16); };
  fit(lines[0], 800, LBL_NAME); x.fillStyle = '#1b1d1f'; wid(lines[0]);
  x.strokeText(lines[0], 256, 58); x.fillText(lines[0], 256, 58);
  if (lines[1]) { fit(lines[1], 700, LBL_AREA); wid(lines[1]); x.strokeText(lines[1], 256, 140); x.fillStyle = '#2346c8'; x.fillText(lines[1], 256, 140); }
  if (lines[2]) { fit(lines[2], 500, LBL_NOTE); wid(lines[2]); x.strokeText(lines[2], 256, 212); x.fillStyle = '#5b6170'; x.fillText(lines[2], 256, 212); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(scale, scale * c.height / c.width, 1);
  s.userData.main = { map: t, fill: Math.min(1, tw / c.width), ratio: c.height / c.width }; return s;
}
const labels = new THREE.Group(); scene.add(labels);
function makeLabels() {
  labels.clear();
  rooms.forEach((r, ri) => {
    // 이름표 넓이도 표와 같은 값(FACTS)이에요. 벽 없이 이어진 공간은 대표 방(거실 등) 이름표에만 공간 전체 넓이를 적어요
    const F = FACTS.rooms[ri] || {}, g = F.group != null ? FACTS.groups[F.group] : null;
    // 2026-12-15: 예전에는 FACTS에 넓이가 없으면 그림에서 짐작한 넓이(house.rooms[].areaM2)를 대신 적어서,
    // 표·요약은 '재지 못함'인데 이름표만 숫자(실외기실 1.54㎡ 등)가 나왔어요. 이제 이름표도 FACTS 값만 쓰고, 없으면 표와 같은 말을 적어요.
    const now = g ? (g.tagOn === ri ? g.areaM2 : null) : F.areaM2 != null ? F.areaM2 : null;
    const miss = !g && now == null ? (F.inside != null ? (rooms[F.inside].areaName || rooms[F.inside].name) + '에 포함' : '넓이 재지 못함') : '';
    const s = label([r.name, now ? (g ? '이어진 공간 ' : '') + now.toFixed(2) + '㎡' : '', g ? (g.tagOn === ri ? g.names.join('·') : '') : miss || (r.areaName && now ? '면적표: ' + r.areaName : r.extM2 && r.areaM2 ? '확장 전 ' + r.areaM2.toFixed(2) + '㎡' : '')], now > 5 ? 1.5 : 1.1);
    s.position.set(wx(r.posMm[0]), 1.5, wz(r.posMm[1])); s.userData.big = now || 0; s.userData.name = r.name;
    // 좁은 곳에서 이웃 이름표와 겹칠 때 쓰는 이름만 있는 작은 이름표
    const m = label([r.name], s.scale.x); s.userData.mini = m.userData.main; m.material.dispose();
    s.userData.base = s.scale.x; labels.add(s);
  });
  try { labelDepth(); } catch (e) { }   // 처음 만들 때는 아직 보기 모드가 정해지기 전이라 건너뛰어요
}
// 전체 보기에서 이름표가 벽·붙박이장에 가려 '발코니'가 '코니'로 잘려 보이지 않게, 이름표를 늘 맨 앞에 그려요.
// 1·3인칭에서는 벽 너머 방 이름이 비쳐 보이면 헷갈리니 예전처럼 벽에 가려지게 둬요.
function labelDepth() { labels.children.forEach(s => { s.material.depthTest = mode !== 'ov'; s.renderOrder = mode === 'ov' ? 10 : 0; s.center.set(.5, .5); if (s.userData.main) { useLabel(s, s.userData.main); s.scale.set(s.userData.base, s.userData.base * s.userData.main.ratio, 1); } }); }
// 전체 보기 이름표 크기: 멀리서도 이름이 최소 lblMin()(글자 높이), 가까이 당겨도 LBL_MAX_PX를 넘지 않게 맞추고,
// 이름표끼리 겹치면 작은 방 이름표를 위·아래로 비켜 놓고, 화면 가장자리에 걸리면 안쪽으로 당겨요.
const LBL_MAX_PX = 26, LBL_TIGHT_PX = 12; const lblMax = () => doll && mode === 'ov' ? 20 : LBL_MAX_PX;   // TIGHT: 좁은 곳에서 이웃과 겹칠 때만 쓰는 가장 작은 글자
const lblMin = () => doll && mode === 'ov' ? (MOB.matches ? 13 : 15) : MOB.matches ? 16 : 18;   // 이름 글자 최소 높이(px): 휴대폰 16, 큰 화면 18
const lv = new THREE.Vector3();
function useLabel(sp, v) { if (sp.material.map !== v.map) { sp.material.map = v.map; sp.material.needsUpdate = true; } sp.userData.cur = v; }
function sizeLabels() {
  if (sizing) { labels.children.forEach(sp => { sp.visible = false; }); labels.userData.rects = []; return; }   // 크기를 바꾸는 동안에는 치수만 보이게
  if (mode !== 'ov' || !labels.visible) return;
  const W = view.clientWidth, Hh = view.clientHeight, f = camera.projectionMatrix.elements[5] * Hh / 2, placed = [], lmin = lblMin();
  const list = labels.children.map(sp => {
    sp.getWorldPosition(lv); const p = lv.clone().project(camera); lv.applyMatrix4(camera.matrixWorldInverse);
    // 이름 글자 높이 = 이름표 너비 × 64/512. 이 높이가 lblMin()~LBL_MAX_PX 안에 들게 키우거나 줄여요
    const ppm = f / Math.max(.1, -lv.z), nat = sp.userData.base * ppm * LBL_NAME / 512;
    const wpx = sp.userData.base * ppm * Math.max(lmin, Math.min(lblMax(), nat)) / nat;   // 이름표 전체 너비(px)
    return { sp, wpx, x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * Hh, off: p.z > 1, ppm };
  }).sort((a, b) => b.sp.userData.big - a.sp.userData.big);
  const setL = (L, v, x, y, s1) => { const sp = L.sp, wp = L.wpx * s1, w = wp / L.ppm; useLabel(sp, v); sp.scale.set(w, w * v.ratio, 1); sp.center.set(.5 - (x - L.x) / wp, .5 + (y - L.y) / (wp * v.ratio)); };
  const hit = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 3 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 1;
  const OFFS = [[0, 0], [0, -.7], [0, .7], [-.5, 0], [.5, 0], [-.5, -.7], [.5, -.7], [-.5, .7], [.5, .7], [0, -1.4], [0, 1.4]];
  // 이름표 하나를 v(넓이까지/이름만) 모양, s1 배율로 (x,y) 둘레에서 안 겹치는 자리에 둬 봐요. 화면 가장자리(위 버튼 줄 62px 포함) 안으로 당겨요
  const tryAt = (L, v, s1, others) => {
    const w = L.wpx * s1 * v.fill, h = L.wpx * s1 * v.ratio, cx = x => Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x)), cy = y => Math.max(62 + h / 2, Math.min(Hh - h / 2 - 4, y));
    for (const [dx, dy] of OFFS) { const c = { x: cx(L.x + dx * w), y: cy(L.y + dy * h), w, h, v, s1, L }; if (!others.some(q => hit(c, q))) return c; }
    return null;
  };
  const shown = list.filter(L => !(L.off || L.x < 0 || L.x > W || L.y < 0 || L.y > Hh));
  list.forEach(L => { if (!shown.includes(L)) setL(L, L.sp.userData.main, L.x, L.y, 1); });   // 방이 화면 밖이면 그대로
  // 1) 먼저 방 이름만: 넓은 방부터 이름만 있는 이름표를 겹치지 않게 놓고, 자리가 없으면 글자를 LBL_TIGHT_PX까지 줄여요
  for (const L of shown) {
    const tight = Math.min(1, LBL_TIGHT_PX / (L.wpx * LBL_NAME / 512)), v = L.sp.userData.mini;
    let c = tryAt(L, v, 1, placed) || tryAt(L, v, tight, placed);
    // 그래도 자리가 없으면 겹쳐 두지 않고 숨겨요(넓은 방부터 놓으니 숨는 건 작은 방이에요. 면적 표에는 그대로 있어요)
    if (!c) { c = tryAt(L, v, tight, []); c.crowded = true; c.hide = true; }
    c.name = L.sp.userData.name; placed.push(c);
  }
  // 2) 이름이 다 놓인 뒤, 넓이 줄까지 들어갈 자리가 있는 방만 넓이까지 적힌 이름표로 바꿔요(이름이 넓이에 가려지지 않게)
  // 전체 치수를 켠 동안은 치수 숫자가 주인공이라 이름표를 이름만 둬요(넓이 줄이 치수 숫자를 가리거나 숫자가 숨지 않게)
  placed.forEach((c, i) => {
    if (c.crowded || c.s1 < 1 || dimOn) return;
    const others = placed.filter((q, j) => j !== i), m = tryAt(c.L, c.L.sp.userData.main, 1, others);
    if (m) { m.name = c.name; placed[i] = m; }
  });
  placed.forEach(c => { setL(c.L, c.v, c.x, c.y, c.s1); c.L.sp.visible = !c.hide; });
  labels.userData.rects = placed.filter(c => !c.hide);
}
makeLabels();
if (document.fonts) document.fonts.ready.then(makeLabels);

// ---------- 3인칭 캐릭터: 키 161cm 성인 여성 (js/person.js, models/person.bin) ----------
const avatar = new THREE.Group(); let person = null, personAsk = false; const gait = {};
avatar.visible = false; scene.add(avatar);
function loadPerson() {   // 3인칭을 처음 켤 때 받아요. 못 받으면 같은 키의 단순한 모양으로 보여줘요
  if (personAsk) return; personAsk = true;
  const put = m => { person = m; avatar.add(m.group); };
  fetch('models/person.bin?v=1').then(r => { if (!r.ok) throw new Error('person ' + r.status); return r.arrayBuffer(); }).then(ab => put(MirijipPerson.parse(THREE, ab)))
    .catch(e => { console.warn('캐릭터 모델을 못 받아 단순한 모양으로 그려요', e); put(MirijipPerson.simple(THREE)); });
}

// ---------- 누구의 시선으로 볼까요: 사람 · 댕댕이 · 고앵이 ----------
// eye: 1인칭 눈높이(m), r: 몸 반지름(mm, 벽에 닿는 거리), top: 서 있는 높이(m)·fr: 가구 사이를 지나는 반너비(mm) — 이보다 높고 넓게 빈 가구 밑은 지나가요, look: 3인칭에서 바라볼 높이, cam: 3인칭 카메라 거리, fov: 1인칭 시야각
const WHO = {
  person: { eye: 1.58, r: 230, top: 1.5, look: .8, cam: 4.08, fov: 75, walk: 1.4, run: 2.6, hint: '' },
  dog: { eye: .32, r: 150, top: .37, fr: 110, look: .26, cam: 2.2, fov: 95, walk: 1.6, run: 3.2, hint: '댕댕이 눈높이 32cm (푸들·말티즈 같은 소형견)' },
  cat: { eye: .27, r: 120, top: .36, fr: 90, look: .18, cam: 1.6, fov: 100, walk: 1.2, run: 3, hint: '고앵이 눈높이 27cm' }
};
let who = WHO.person;
const pets = {};
function petModel(kind) {   // 강아지(토이푸들): 등 높이 26cm, 고양이(고등어): 등 높이 25cm. 모양과 걸음은 js/pets.js, 못 받으면 단순한 모양으로 보여줘요
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  fetch('models/' + kind + '.bin?v=1').then(r => { if (!r.ok) throw new Error('pet ' + r.status); return r.arrayBuffer(); }).then(ab => { const m = MirijipPets.parse(THREE, ab, kind); g.add(m.group); g.userData.pet = m; g.userData.gait = {}; })
    .catch(e => { console.warn('반려동물 모델을 못 받아 단순한 모양으로 그려요', e); simplePet(g, kind); });
  return g;
}
function simplePet(g, kind) {
  const cat = kind === 'cat', S = cat ? .6 : .68;
  const mk = (c, r) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: r });   // 화면 색 그대로 (안 그러면 하얗게 떠요)
  const fur = mk(cat ? 0x9a948d : 0xc98f55, .85), dark = mk(0x2b2522, .5), pink = mk(0xe8a0a0, .7);
  const m = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const body = m(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(.11 * S, .26 * S, 8, 24) : new THREE.CylinderGeometry(.11 * S, .11 * S, .48 * S, 12), fur, 0, .3 * S, 0); body.rotation.x = Math.PI / 2;
  for (const [x, z] of [[-.07, -.13], [.07, -.13], [-.07, .13], [.07, .13]]) m(new THREE.CylinderGeometry(.03 * S, .028 * S, .22 * S, 8), fur, x * S, .11 * S, z * S);
  const head = m(new THREE.SphereGeometry(.1 * S, 16, 12), fur, 0, .44 * S, -.26 * S);
  m(new THREE.BoxGeometry(.08 * S, .07 * S, .1 * S), fur, 0, .41 * S, -.35 * S);          // 주둥이
  m(new THREE.SphereGeometry(.018 * S, 8, 6), dark, 0, .43 * S, -.4 * S);                  // 코
  for (const x of [-.04, .04]) m(new THREE.SphereGeometry(.014 * S, 8, 6), dark, x * S, .47 * S, -.34 * S);   // 눈
  for (const x of [-.055, .055]) {
    const ear = cat ? m(new THREE.ConeGeometry(.035 * S, .08 * S, 4), fur, x * S, .55 * S, -.25 * S) : m(new THREE.BoxGeometry(.04 * S, .1 * S, .025 * S), fur, x * 1.35 * S, .44 * S, -.24 * S);
    if (!cat) ear.rotation.z = x > 0 ? -.25 : .25;
    if (cat) m(new THREE.ConeGeometry(.02 * S, .045 * S, 4), pink, x * S, .54 * S, -.235 * S);
  }
  const tail = m(new THREE.CylinderGeometry(.015 * S, (cat ? .02 : .025) * S, (cat ? .38 : .2) * S, 8), fur, 0, (cat ? .42 : .4) * S, (cat ? .3 : .27) * S);
  tail.rotation.x = cat ? .35 : -.7;
}
function setWho(k) {
  who = WHO[k] || WHO.person;
  if (k !== 'person' && !pets[k]) pets[k] = petModel(k);
  document.querySelectorAll('#whoSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.who === k));
  if (!free(P.x, P.z)) placeNear(P.x, P.z);
  if (mode === 'tp') showAll();   // 앞 캐릭터 때문에 비치게 둔 가구를 바로 되돌려요
  showAvatar(); if (mode === 'fp') { camera.fov = who.fov; camera.updateProjectionMatrix(); }
  hintEl.innerHTML = (measuring ? HINTS.meas : HINTS[mode]) + (who.hint ? ' · ' + who.hint : '');
}
// 몸이 길어서 코끝이나 엉덩이가 벽에 닿을 것 같으면 빈 쪽으로 살짝 옮겨 그려요. 걷는 자리와 부딪히는 규칙은 그대로예요
function petPose(av, moved, turn, dt) {
  const m = av.userData.pet, s = av.userData.gait; if (!m) { av.position.y = moved ? Math.abs(Math.sin(performance.now() * .012)) * .025 : 0; return; }
  const fx = -Math.sin(P.face), fz = -Math.cos(P.face), room = k => { for (let d = .12; d < .30; d += .03) { const X = (P.x + fx * d * k) * 1000 + CX, Y = (P.z + fz * d * k) * 1000 + CY; if (COL.some(r => nearRect(r, X, Y, 30)) || hitsLow(X, Y)) return d; } return .30; };
  const a = room(1), b = room(-1), to = (Math.max(0, .27 - b) - Math.max(0, .25 - a)) * (a < .25 && b < .27 ? .5 : 1); s.off = (s.off || 0) + (to - (s.off || 0)) * Math.min(1, dt * 9);
  av.position.x += fx * s.off; av.position.z += fz * s.off; MirijipPets.animate(m, s, moved, turn, dt, performance.now() / 1000);
}
function curAvatar() { return who === WHO.dog ? pets.dog : who === WHO.cat ? pets.cat : avatar; }
function showAvatar() { [avatar, pets.dog, pets.cat].forEach(a => { if (a) a.visible = false; }); const a = curAvatar(); if (a) a.visible = mode === 'tp'; if (mode === 'tp' && a === avatar) loadPerson(); }

// 충돌 판정 (mm)
const solidRects = () => walls.concat(...fixtures.map(f => f.parts && f.parts.length ? f.parts : [f.rectMm]), windows.map(w => w.rectMm), entry.map(d => d.rectMm));
let COL = solidRects();
// 몸이 부딪히는 가구: 놓은 가구, 아직 안 놓았으면 화면에 보이는 예시 가구. 러그·매트와 벽에 건 액자는 지나가요
const bulky = f => f.h >= 5 && !f.lift && !['rug', 'art'].includes((FTYPES[f.type] || {}).m);
function nearRect(r, X, Y, R) { const dx = Math.max(r[0] - X, 0, X - r[2]), dy = Math.max(r[1] - Y, 0, Y - r[3]); return dx * dx + dy * dy < R * R; }
function hitsFurn(X, Y, R, list) {   // 돌려 놓은 가구도 실제 모양대로 (가구 기준 좌표로 바꿔서 재요)
  return list.some(f => { const t = -f.ang * Math.PI / 180, dx = X - f.x, dy = Y - f.y, a = dx * Math.cos(t) - dy * Math.sin(t), b = dx * Math.sin(t) + dy * Math.cos(t); return partsOf(f).some(q => nearRect(q, a, b, R)); });
}
// 반려동물: 화면에 그려진 가구 모양 그대로, 바닥에서 키 높이까지 막힌 곳만 부딪혀요. 식탁·책상·의자 밑은 다리만 피하면 지나가요
function petFurn() { return (!dollReady ? [] : own() || !dollG.visible ? furn : stageAll.items.concat(furn)).filter(bulky); }
const lowMaps = new Map(), LC = 20;   // 2cm 칸
// 바닥에서 top(m)까지 가구가 차지하는 바닥 칸 (한 칸 LC mm, 둘레 여유 pad mm)
function lowHit(f, top, pad, LC) {
  const g = f.g || stageG.get(f); if (!g) return null;
  const x0 = -f.w * 5 - pad, y0 = -f.d * 5 - pad, W = Math.ceil(-2 * x0 / LC), D = Math.ceil(-2 * y0 / LC), hit = new Uint8Array(W * D), lo = .02, hi = top + .01;
  const mark = (x, z) => { const i = Math.floor((x * 1000 - x0) / LC), j = Math.floor((z * 1000 - y0) / LC); if (i >= 0 && j >= 0 && i < W && j < D) hit[j * W + i] = 1; };
  const cut = (P, y, up) => { const o = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], a = up ? p.y >= y : p.y <= y, b = up ? q.y >= y : q.y <= y; if (a) o.push(p); if (a !== b) o.push(p.clone().lerp(q, (y - p.y) / (q.y - p.y))); }); return o; };
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  g.traverse(m => { if (!m.isMesh || m.userData.deco || m.material.isMeshBasicMaterial) return;   // 가짜 그림자와 위 소품은 빼요
    m4.multiplyMatrices(inv, m.matrixWorld); const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, V = []; for (let i = 0; i < p.count; i++) V.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m4));
    for (let t = 0; t < n; t += 3) { let T = [0, 1, 2].map(k => V[ix ? ix.getX(t + k) : t + k]); if (T.every(v => v.y > hi) || T.every(v => v.y < lo)) continue;
      if (T.every(v => v.y <= hi && v.y >= lo) && Math.max(T[0].x, T[1].x, T[2].x) - Math.min(T[0].x, T[1].x, T[2].x) < LC / 1000 && Math.max(T[0].z, T[1].z, T[2].z) - Math.min(T[0].z, T[1].z, T[2].z) < LC / 1000) { T.forEach(v => mark(v.x, v.z)); continue; }   // 한 칸보다 작은 조각은 꼭짓점만
      T = cut(cut(T, lo, true), hi, false); if (!T.length) continue;
      T.forEach((a, i) => { const b = T[(i + 1) % T.length], k = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 1000 / (LC / 2)) || 1; for (let q = 0; q <= k; q++) mark(a.x + (b.x - a.x) * q / k, a.z + (b.z - a.z) * q / k); });
      const xs = T.map(v => v.x), zs = T.map(v => v.z), st = LC / 1000;   // 넓은 판은 안쪽도 채워요
      for (let x = Math.min(...xs) + st / 2; x < Math.max(...xs); x += st) for (let z = Math.min(...zs) + st / 2; z < Math.max(...zs); z += st) { const c = T.map((a, i) => { const b = T[(i + 1) % T.length]; return (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x); }); if (c.every(v => v >= 0) || c.every(v => v <= 0)) mark(x, z); } } });
  return { x0, y0, W, D, hit };
}
function lowMap(f) {
  const key = [f.type, f.w, f.d, f.h, who.top, !!KIT].join(); if (lowMaps.has(key)) return lowMaps.get(key);
  const o = lowHit(f, who.top, who.fr + 3 * LC, LC); if (!o) return null; const { x0, y0, W, D, hit } = o;
  // 몸 너비만큼 넓히고, 밖에서 걸어 들어갈 수 없는 속(장롱 안 등)은 모두 막아요
  const R = who.fr / LC, k = Math.ceil(R), wide = new Uint8Array(W * D);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (hit[j * W + i]) for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) if (a * a + b * b <= R * R && i + a >= 0 && i + a < W && j + b >= 0 && j + b < D) wide[(j + b) * W + i + a] = 1;
  const open = new Uint8Array(W * D), q = [0]; open[0] = 1;
  while (q.length) { const p = q.pop(), i = p % W; for (const n of [i ? p - 1 : -1, i < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * D && !wide[n] && !open[n]) { open[n] = 1; q.push(n); } }
  const out = { x0, y0, W, D, open }; lowMaps.set(key, out); return out;
}
function hitsLow(X, Y) {
  return petFurn().some(f => { const dx = X - f.x, dy = Y - f.y; if (Math.hypot(dx, dy) > Math.hypot(f.w, f.d) * 5 + who.fr + 80) return false;
    const t = -f.ang * Math.PI / 180, a = dx * Math.cos(t) - dy * Math.sin(t), b = dx * Math.sin(t) + dy * Math.cos(t), m = lowMap(f); if (!m) return partsOf(f).some(q => nearRect(q, a, b, who.fr));
    const i = Math.floor((a - m.x0) / LC), j = Math.floor((b - m.y0) / LC); return i >= 0 && j >= 0 && i < m.W && j < m.D && !m.open[j * m.W + i]; });
}
// 사람: 화면에 보이는 가구 모양 그대로(바닥~1.5m), 가장 가까운 벽·가구까지의 거리(mm)를 재요. 좁은 통로 규칙은 js/walk.js
const WALK = MirissokWalk, footMaps = new Map(), FC = 10, FPAD = 320;   // 1cm 칸
const footKey = f => [f.type, f.w, f.d, f.h, !!KIT].join();
function footMap(f) {
  const key = footKey(f); if (footMaps.has(key)) return footMaps.get(key);
  const o = lowHit(f, WHO.person.top, FPAD, FC); if (!o) return null; const { x0, y0, W, D, hit } = o;
  // 밖에서 들어갈 수 없는 속(장롱 안, 침대 밑)은 채워요: 손가락만 한 틈(6cm)으로는 못 들어간다고 봐요
  const fill = () => { const d = new Float32Array(W * D); for (let p = 0; p < d.length; p++) d[p] = hit[p] ? 0 : 1e6; const q2 = Math.SQRT2, put = (p, v) => { if (v < d[p]) d[p] = v; };
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const p = j * W + i; if (i) put(p, d[p - 1] + 1); if (j) { put(p, d[p - W] + 1); if (i) put(p, d[p - W - 1] + q2); if (i < W - 1) put(p, d[p - W + 1] + q2); } }
    for (let j = D - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const p = j * W + i; if (i < W - 1) put(p, d[p + 1] + 1); if (j < D - 1) { put(p, d[p + W] + 1); if (i < W - 1) put(p, d[p + W + 1] + q2); if (i) put(p, d[p + W - 1] + q2); } }
    return d; };
  let d = fill(); const open = new Uint8Array(W * D), q = [0]; open[0] = 1;
  while (q.length) { const p = q.pop(), i = p % W; for (const n of [i ? p - 1 : -1, i < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * D && !open[n] && d[n] * FC >= 30) { open[n] = 1; q.push(n); } }
  for (let p = 0; p < W * D; p++) if (!open[p] && d[p] * FC >= 30) hit[p] = 1;
  // 정확한 거리: 줄마다, 칸마다 가장 가까운 막힌 칸을 찾아요
  const G = new Float32Array(W * D), out = new Float32Array(W * D), K = Math.ceil(FPAD / FC);
  for (let i = 0; i < W; i++) { let v = 1e4; for (let j = 0; j < D; j++) { v = hit[j * W + i] ? 0 : v + 1; G[j * W + i] = v; } v = 1e4; for (let j = D - 1; j >= 0; j--) { v = hit[j * W + i] ? 0 : v + 1; if (v < G[j * W + i]) G[j * W + i] = v; } }
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { let m = G[j * W + i] ** 2; for (let k = 1; k <= K && k * k < m; k++) { if (i >= k) m = Math.min(m, k * k + G[j * W + i - k] ** 2); if (i + k < W) m = Math.min(m, k * k + G[j * W + i + k] ** 2); } out[j * W + i] = m ? Math.min(FPAD, Math.max(0, Math.sqrt(m) - .5) * FC) : 0; }
  const res = { x0, y0, W, D, d: out }; footMaps.set(key, res); return res;
}
const rectD = (r, X, Y) => Math.hypot(Math.max(r[0] - X, 0, X - r[2]), Math.max(r[1] - Y, 0, Y - r[3]));
function furnD(f, X, Y) {
  const t = -f.ang * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), dx = X - f.x, dy = Y - f.y, a = dx * c - dy * s, b = dx * s + dy * c, far = Math.max(0, Math.hypot(Math.max(0, Math.abs(a) - f.w * 5), Math.max(0, Math.abs(b) - f.d * 5))); if (far > FPAD) return far;
  const m = footMap(f); if (!m) return Math.min(...partsOf(f).map(q => rectD(q, a, b)));
  const u = (a - m.x0) / FC - .5, v = (b - m.y0) / FC - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= m.W - 1 || j >= m.D - 1) return Math.max(far, FPAD - FC);
  const p = j * m.W + i, x = u - i, y = v - j; return (m.d[p] * (1 - x) + m.d[p + 1] * x) * (1 - y) + (m.d[p + m.W] * (1 - x) + m.d[p + m.W + 1] * x) * y;
}
let nearC = [], nearF = [], nearL = [], nearAt = null;
function gather(X, Y) { const R = 2200; nearAt = [X, Y]; nearC = COL.filter(r => rectD(r, X, Y) < R); nearF = petFurn().filter(f => Math.hypot(f.x - X, f.y - Y) - Math.hypot(f.w, f.d) * 5 < R); nearL = doorsOn_ ? swings.filter(w => w.max < 75 && Math.hypot(w.hinge[0] - X, w.hinge[1] - Y) < R).map(leafSeg) : []; }   // 걷는 자리 둘레 것만 재요 (한 프레임에 한 번 새로 모아요)
function wallD(X, Y) { let m = 2000; for (const r of nearC) { const d = rectD(r, X, Y); if (d < m) m = d; } return m; }
function bodyD(X, Y) { let m = wallD(X, Y); for (const f of nearF) { if (Math.hypot(X - f.x, Y - f.y) - Math.hypot(f.w, f.d) * 5 - 100 > m) continue; const d = furnD(f, X, Y); if (d < m) m = d; } for (const q of nearL) { const d = segD(q, X, Y); if (d < m) m = d; } return m; }
const byFurn = (X, Y) => nearF.some(f => furnD(f, X, Y) < 15) || nearL.some(q => segD(q, X, Y) < 15);
function free(x, z, withFurn = true, R = 0) {   // R: 사람이 서는 데 필요한 둘레 (없으면 옆으로 돌아선 몸)
  const X = x * 1000 + CX, Y = z * 1000 + CY;
  if (who === WHO.person) { gather(X, Y); return (withFurn ? bodyD(X, Y) : wallD(X, Y)) >= (R || WALK.SIDE) - 2; }
  return !COL.some(r => nearRect(r, X, Y, who.r)) && !(withFurn && hitsLow(X, Y));
}

// ---------- 조작 ----------
const orbit = new THREE.OrbitControls(camera, cv);
orbit.enableDamping = true; orbit.maxPolarAngle = 1.48; orbit.minDistance = 2; orbit.maxDistance = 30;
orbit.screenSpacePanning = false;   // 화면 이동은 바닥면을 따라요 (집이 위아래로 뜨거나 가라앉지 않아요)
// 전체 보기 한 손가락 밀기는 지도처럼 시점 위치가 이동해요(회전 아님). 회전은 두 손가락 비틀기,
// 마우스는 왼쪽 드래그 회전(위아래로 끌면 내려다보는 높이도 바뀜)·오른쪽 드래그 이동이에요. 가구 위 한 손가락은 가구 옮기기가 우선해요.
orbit.touches.ONE = THREE.TOUCH.PAN;
orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };   // 12/24에 둘 다 이동으로 바뀌어 PC에서 돌려 볼 수 없던 것을 되돌렸어요
window.addEventListener('keydown', e => { if (mode !== 'ov' || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const st = .45, fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x); let mv = null;
  const k = e.key.toLowerCase();
  if (e.key === 'ArrowUp' || k === 'w') mv = fwd; else if (e.key === 'ArrowDown' || k === 's') mv = fwd.clone().negate();
  else if (e.key === 'ArrowRight' || k === 'd') mv = right; else if (e.key === 'ArrowLeft' || k === 'a') mv = right.clone().negate();
  if (mv) { e.preventDefault(); orbit.target.addScaledVector(mv, st); camera.position.addScaledVector(mv, st); clampOverviewTarget(); } });
orbit.touches.TWO = null;   // 두 손가락은 아래 전용 처리로 맡겨요: 함께 밀면 이동, 벌리고 오므리면 확대, 비틀면 회전 (가구 위에서 시작해도 돼요)
// 한 손가락으로 세게 밀어도 집을 화면 밖으로 잃지 않게, 보는 중심은 집 둘레 2m 안으로만 옮겨요
function clampOverviewTarget() {
  const x = Math.max(-FW / 2 - 2, Math.min(FW / 2 + 2, orbit.target.x));
  const z = Math.max(-FD / 2 - 2, Math.min(FD / 2 + 2, orbit.target.z));
  if (x !== orbit.target.x || z !== orbit.target.z) { camera.position.x += x - orbit.target.x; camera.position.z += z - orbit.target.z; orbit.target.x = x; orbit.target.z = z; }
}
let touched = false;
cv.addEventListener('pointerdown', () => touched = true, { once: true });
cv.addEventListener('wheel', () => touched = true, { once: true });
// 미니어처 구도: 창이 있는 앞쪽 위에서 비스듬히 내려다보고, 집의 네 귀퉁이가 화면 안에 모두 들어올 때까지 거리를 맞춰요.
// (예전에는 어림한 거리라 휴대폰 첫 화면에서 집 양옆이 잘렸어요)
function fitMiniature() {
  const side = camera.aspect < .9 && FW > FD, dir = (side ? new THREE.Vector3(.5, .86, .05) : new THREE.Vector3(-.05, .86, .5)).normalize();
  const topPx = Math.min(.12, 45 / Math.max(300, view.clientHeight || 600));   // 위쪽 버튼 줄만큼 살짝 내려요 (화면 높이 절반이 1)
  const box8 = []; for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [-.1, H]) box8.push(new THREE.Vector3(x * (FW / 2 + .2), y, z * (FD / 2 + .2)));
  let d = Math.max(FW, FD) * 2; const t = new THREE.Vector3();
  camera.clearViewOffset();
  for (let k = 0; k < 14; k++) {
    camera.position.copy(t).addScaledVector(dir, d); camera.lookAt(t); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    box8.forEach(c => { const q = c.clone().project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
    const half = d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), fwd = new THREE.Vector3(-dir.x, 0, -dir.z).normalize();
    t.addScaledVector(right, (x0 + x1) / 2 * half * camera.aspect).addScaledVector(fwd, ((y0 + y1) / 2 + topPx) * half / dir.y);
    d *= Math.max((x1 - x0) / 2 / .95, (y1 - y0) / 2 / (.9 - topPx));
  }
  orbit.maxDistance = Math.min(90, Math.max(30, d * 1.2));   // 넓은 집은 세로로 긴 휴대폰에서 30m로는 다 안 들어와 양옆이 잘렸어요
  orbit.target.copy(t); camera.position.copy(t).addScaledVector(dir, d); camera.lookAt(t); orbit.update(); viewShift();
}
function fitOverview() {
  if (doll && mode === 'ov') { fitMiniature(); return; }
  const v = THREE.MathUtils.degToRad(camera.fov) / 2, hf = Math.atan(Math.tan(v) * camera.aspect);
  // 세로로 긴 휴대폰 화면에서 가로로 긴 집은 옆에서 보도록 돌려서, 집이 잘리지 않고 크게 보이게 해요
  const side = camera.aspect < .9 && FW > FD, A = side ? FD : FW, B = side ? FW : FD;
  const d = Math.max((A / 2 + 1.2) / Math.tan(hf), (B / 2 + 1.5) / Math.tan(v)) * (camera.aspect < .9 ? 1.18 : 1.05);
  orbit.target.set(0, 0, side ? 0 : .3);
  if (side) camera.position.set(d * .54, d * .84, 0); else camera.position.set(0, d * .84, .3 + d * .54);
  camera.lookAt(orbit.target); orbit.update();
}

let measuring = false, low = false, ovPos = null;
const st = (house.start && house.start.posMm) ? house.start : { posMm: rooms[0] ? rooms[0].posMm : [CX, CY], lookAtMm: [CX, fr[3]] };
const P = { x: wx(st.posMm[0]), z: wz(st.posMm[1]), yaw: 0, pitch: -.05, elev: .63, zoom: 1, vx: 0, vz: 0, face: null };
// 3인칭: 마우스 휠·두 손가락 벌리기로 카메라를 가까이/멀리 (0.55배 ~ 2.5배)
const setZoom = z => { P.zoom = Math.max(.55, Math.min(Math.max(2.5, Math.max(FW, FD) * 1.8 / who.cam), z)); };   // 멀리 보기는 집 전체가 보일 만큼까지
cv.addEventListener('wheel', e => { if (mode !== 'tp') return; e.preventDefault(); setZoom(P.zoom * Math.exp(e.deltaY * .0012)); }, { passive: false });
// 1·3인칭 두 손가락: 전체 보기처럼 비틀면 비튼 만큼 그대로 돌고, 벌리고 오므리면 가까이·멀리(3인칭), 함께 밀면 한 손가락처럼 둘러봐요
let pinch0 = null;
const tcy = e => (e.touches[0].clientY + e.touches[1].clientY) / 2;
const tc = e => [(e.touches[0].clientX + e.touches[1].clientX) / 2, Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)];
// 둘러보기: 좌우는 몸을 돌리고, 위아래는 1인칭은 고개를, 3인칭은 카메라를 위아래로 움직여요
function lookBy(dx, dy) {
  P.yaw -= dx * .005;
  if (mode === 'fp') P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch - dy * .004));
  else P.elev = Math.max(.12, Math.min(1.4, P.elev + dy * .004));
}
// 3D 화면에 댄 손가락만 세요. 조이스틱을 잡은 손가락까지 세면, 걸으면서 화면을 돌릴 때 두 손가락 조작으로 잘못 봐요
const cvT = e => ({ touches: e.targetTouches });
const twoStart = e => {
  const t = cvT(e); if (mode === 'ov' || t.touches.length !== 2) { pinch0 = null; return; }
  if (e.type === 'touchstart') cancelFDragForPan();   // 가구 위에서 시작했어도 화면 조작으로 봐요
  const [cx, d] = tc(t); pinch0 = { d, cx, cy: tcy(t), a: tang(t) };
};
cv.addEventListener('touchstart', twoStart, { passive: true });
cv.addEventListener('touchmove', e => {
  const t = cvT(e); if (!pinch0 || mode === 'ov' || t.touches.length !== 2) return;
  const [cx, d] = tc(t), cy = tcy(t), a = tang(t); lookBy(cx - pinch0.cx, cy - pinch0.cy);
  if (d > 40 && pinch0.d > 40) { const da = a - pinch0.a; P.yaw += Math.atan2(Math.sin(da), Math.cos(da)); }   // 손가락이 너무 가까우면 각도가 흔들려서 믿지 않아요
  if (mode === 'tp' && d > 10 && pinch0.d > 10) setZoom(P.zoom * pinch0.d / d);
  pinch0 = { d, cx, cy, a };
}, { passive: true });
for (const t of ['touchend', 'touchcancel']) cv.addEventListener(t, twoStart, { passive: true });
// 전체 보기: 두 손가락을 함께 상하좌우로 밀면 화면이 그 방향으로 움직이고, 벌리고 오므리면 확대·축소,
// 서로 반대 방향으로 비틀면(한 손가락은 위로, 한 손가락은 아래로) 집이 그 방향으로 돌아요 (동시에 가능해요)
const tang = e => Math.atan2(e.touches[1].clientY - e.touches[0].clientY, e.touches[1].clientX - e.touches[0].clientX);
let pan2 = null;
cv.addEventListener('touchstart', e => {
  if (mode !== 'ov' || e.touches.length !== 2) return;
  cancelFDragForPan();   // 가구 위에서 시작했어도 가구 옮기기가 아니라 화면 조작으로 봐요
  const [cx, d] = tc(e); pan2 = { cx, cy: tcy(e), d, a: tang(e), acc: 0 };
}, { passive: true });
cv.addEventListener('touchmove', e => {
  if (!pan2 || mode !== 'ov' || e.touches.length !== 2) return;
  e.preventDefault();
  const [cx, d] = tc(e), cy = tcy(e), dx = cx - pan2.cx, dy = cy - pan2.cy;
  const dist = camera.position.distanceTo(orbit.target);
  const wpp = 2 * dist * Math.tan(camera.fov * Math.PI / 360) / (cv.clientHeight || 600);   // 화면 1픽셀이 몇 m인지
  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); right.y = 0;
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1); up.y = 0;
  if (right.lengthSq() > 1e-6 && up.lengthSq() > 1e-6) {
    // 손가락이 간 방향으로 집이 따라오게, 카메라와 보는 중심을 반대쪽으로 옮겨요 (바닥면 위에서만)
    const move = right.normalize().multiplyScalar(-dx * wpp).add(up.normalize().multiplyScalar(dy * wpp));
    orbit.target.add(move); camera.position.add(move);
  }
  if (pan2.d > 10 && d > 10) {   // 손가락 사이가 벌어지면 가까이, 오므리면 멀리
    const off = camera.position.clone().sub(orbit.target);
    const len = Math.max(orbit.minDistance, Math.min(orbit.maxDistance, off.length() * pan2.d / d));
    camera.position.copy(orbit.target).add(off.setLength(len));
  }
  // 비틀기: 두 손가락을 잇는 선의 각도가 바뀐 만큼, 보는 중심을 축으로 카메라를 돌려요.
  // 손가락을 시계 방향으로 비틀면 집도 시계 방향으로 돌아 보여요. 중심 이동·간격 변화와는 따로 계산돼서
  // 함께 밀기(이동)·벌리기(확대)와 겹치지 않아요. 작은 각도 흔들림은 모았다가 0.6도를 넘을 때만 반영해요.
  const a = tang(e);
  let da = a - pan2.a; da = Math.atan2(Math.sin(da), Math.cos(da));   // -180~180도로 접어요
  if (d > 40) {   // 손가락이 너무 가까우면 각도가 흔들려서 믿지 않아요
    pan2.acc += da;
    if (Math.abs(pan2.acc) > .01) {
      const off = camera.position.clone().sub(orbit.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), pan2.acc);
      camera.position.copy(orbit.target).add(off);
      pan2.acc = 0;
    }
  } else pan2.acc = 0;
  pan2 = { cx, cy, d, a, acc: pan2.acc };
  camera.lookAt(orbit.target); orbit.update();
}, { passive: false });
const pan2End = e => { if (e.touches.length < 2) pan2 = null; };
cv.addEventListener('touchend', pan2End, { passive: true });
cv.addEventListener('touchcancel', pan2End, { passive: true });
P.yaw = Math.atan2(-(wx(st.lookAtMm[0]) - P.x), -(wz(st.lookAtMm[1]) - P.z));
placeNear(P.x, P.z);

const hintEl = $('hint'), joy = $('joy'), knob = $('knob');
const coarse = matchMedia('(pointer:coarse)').matches;
const HINTS = { ov: coarse ? '<b>한 손가락 밀기</b> 이동 · <b>두 손가락 비틀기</b> 회전 · <b>벌리기</b> 확대 · <b>꾹 누르기</b> 가구·벽·바닥 고치기'
  : '<b>왼쪽 드래그</b> 돌려 보기(위아래도) · <b>오른쪽 드래그·W A S D</b> 이동 · <b>휠</b> 확대 · <b>꾹 누르기</b> 가구 옮기기, 벽·창문·바닥 고치기', fp: '<b>W A S D</b> 이동 · <b>드래그</b> 둘러보기(위아래도) · <b>R F</b> 위·아래 보기 · <b>Shift</b> 빨리 걷기 · <b>꾹 누르기</b> 고치기', tp: '<b>W A S D</b> 이동 · <b>드래그</b> 좌우·위아래로 둘러보기 · <b>휠</b> 가까이·멀리 · <b>R F</b> 높이 · <b>꾹 누르기</b> 고치기', meas: '측정 중: 바닥·벽·설비의 <b>두 지점</b>을 차례로 누르세요 (끌면 화면만 움직여요)' };
const btn = { ov: $('m-ov'), fp: $('m-fp'), tp: $('m-tp') };
const tMeas = $('t-meas'), tLow = $('t-low');
document.querySelectorAll('#whoSeg button').forEach(b => b.onclick = () => { setWho(b.dataset.who); if (mode === 'ov') setMode(b.dataset.who === 'person' ? 'tp' : 'fp'); closeMenu(); });
// 보기 설정 메뉴: 자주 안 쓰는 켜고 끄기는 여기에 모아요
const menuBtn = $('t-menu'), vMenu = $('vMenu');
function closeMenu() { vMenu.hidden = true; menuBtn.setAttribute('aria-expanded', false); }
menuBtn.onclick = e => {
  e.stopPropagation(); vMenu.hidden = !vMenu.hidden; menuBtn.setAttribute('aria-expanded', !vMenu.hidden);
  if (!vMenu.hidden && typeof sheetClose === 'function') sheetClose();   // 휴대폰: 설정 메뉴가 시트 뒤에 숨지 않게
  // 좁은 화면에서 메뉴가 화면 밖으로 나가지 않게 옆으로 당겨요
  vMenu.style.left = ''; if (!vMenu.hidden) { const r = vMenu.getBoundingClientRect(), W = view.clientWidth; if (r.right > W - 8) vMenu.style.left = (vMenu.offsetLeft - (r.right - W + 8)) + 'px'; }
};
document.addEventListener('pointerdown', e => { if (!vMenu.hidden && !e.target.closest('.vmenu')) closeMenu(); });
function menuDot() { menuBtn.classList.toggle('on', [...vMenu.querySelectorAll('.vitem')].some(b => (b.getAttribute('aria-pressed') === 'true') !== (b.id === 't-doll')) || who !== WHO.person); }
new MutationObserver(menuDot).observe(vMenu, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
// ---------- 휴대폰: 아래 시트 (눌러서 열고 닫기, 끌어서 올리고 내리기) ----------
const MOB = matchMedia('(max-width:760px),(max-height:500px)'), LAND = matchMedia('(max-height:500px) and (min-width:560px)'), sheet = $('sheet'), grip = $('grip'), sBody = $('sBody');
// 휴대폰: 기능을 탭 3개(가구 놓기·면적·치수·저장·보내기)로 나눠요. 탭은 시트가 닫혀 있어도 보여서 바로 눌러 열어요
let sTab = 'furn';
let fTray = null;   // 휴대폰 가구 놓기: 그림 줄·전체 목록·고른 가구 막대 (js/furn-tray.js)
function sheetTab(t) { sTab = t; sheet.dataset.tab = t; sheet.querySelectorAll('.stabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t)); sBody.scrollTop = 0; if (fTray) fTray.state(); }
sheetTab('furn'); if (MOB.matches) $('roomsBox').open = true;   // 휴대폰: 면적 탭에서 실별 표를 바로 보여줘요
$('sTabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (decorUI) decorUI.close();
  if (!MOB.matches) { sheetTab(b.dataset.t); sheet.scrollTop = 0; if (typeof mjT === 'function') mjT('sheet_tab', { tab: b.dataset.t }); return; }
  if (sheet.classList.contains('open') && sTab === b.dataset.t) sheetSet(false); else { sheetTab(b.dataset.t); sheetSet(true); if (typeof mjT === 'function') mjT('sheet_tab', { tab: b.dataset.t }); }
});
function sheetSet(open) {
  sheet.classList.toggle('open', open); grip.setAttribute('aria-expanded', open); grip.setAttribute('aria-label', open ? '3D 크게 보기' : '메뉴 펼치기');
  $('gripTxt').textContent = open ? '▼ 3D 크게 보기' : ''; if (!open) sBody.scrollTop = 0;
  if (fTray) fTray.state(); viewShift();
}
// 휴대폰 세로: 시트가 3D 아래쪽을 덮는 만큼 그림을 위로 옮겨, 집이 보이는 위쪽 가운데에 오게 해요.
// 3D 크기는 그대로라 가구를 끄는 중에 시트가 접혀도 가구가 손가락 밑에서 튀지 않아요
let cardDx = 0; const cardMove = new THREE.Vector3();   // 카드를 여는 동안 옮긴 시점. 닫으면 보던 곳으로 되돌려요
function coverBy(h, room) {
  if (!h) { cardDx = 0; if (cardMove.lengthSq()) { orbit.target.sub(cardMove); if (mode === 'ov') camera.position.sub(cardMove); else if (ovPos) ovPos.sub(cardMove); cardMove.set(0, 0, 0); if (mode === 'ov') orbit.update(); } }
  if (h !== cardH || room !== cardRoom) { cardH = h; cardRoom = room; viewShift(); }
}
// 고치는 곳이 카드에 가리지 않게: 휴대폰 세로는 시점을 옮기고, 넓은 화면은 그림을 옆으로 옮겨 그려요
function focusAt(x, y) {
  if (mode !== 'ov') return;
  if (MOB.matches && !LAND.matches) { touched = true; const d = new THREE.Vector3(wx(x), orbit.target.y, wz(y)).sub(orbit.target); orbit.target.add(d); camera.position.add(d); cardMove.add(d); orbit.update(); return; }
  const right = cardRight(); if (!right) return; camera.updateMatrixWorld();
  const w = view.clientWidth, px = (new THREE.Vector3(wx(x), .5, wz(y)).project(camera).x + 1) / 2 * w + (camera.view && camera.view.enabled ? camera.view.offsetX : 0);
  let mv = LAND.matches ? right / 2 : 0; if (px + mv > w - 70) mv = Math.max(0, w - 70 - px); if (px + mv < right + 70) mv = right + 120 - px;
  cardDx = -Math.round(mv); viewShift();
}
function cardRight() { const c = [...view.querySelectorAll('.chkcard')].find(c => !c.hidden); return c ? c.offsetLeft + c.offsetWidth : 0; }
// 가구 그림 줄이 열려 있으면, 남은 곳에 집 전체가 들어오게 조금 작게 그려요. 시점은 그대로라 닫으면 보던 모습으로 돌아와요
function trayShift(w, h) {
  const T = 62, avail = h - Math.max(0, fTray.low() - (view.parentElement.clientHeight - h)) - T; if (avail < 60) return true;
  camera.clearViewOffset(); camera.updateMatrixWorld(); let y0 = Infinity, y1 = -Infinity, v = new THREE.Vector3();
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, doll ? H * wallG.scale.y : H]) { v.set(x * FW / 2, y, z * FD / 2).project(camera); const Y = v.z < 1 ? (1 - v.y) / 2 * h : NaN; y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
  const whole = y1 - y0 <= h * 1.05 && y0 > -h * .3 && y1 < h * 1.3, k = whole ? Math.max(1, Math.min(2.2, (y1 - y0 + 12) / avail)) : 1, c = whole ? (y0 + y1) / 2 : h / 2, m = T + avail / 2;
  camera.setViewOffset(w, h, (w - w * k) / 2, c - m * k, w * k, h * k); return true;
}
let cardH = 0, cardRoom = false;   // 확인 카드(js/check.js)가 아래쪽을 덮는 높이
function viewShift() {
  const w = view.clientWidth, h = view.clientHeight;
  if (!MOB.matches || LAND.matches) {
    // 가로 화면: 오른쪽 서랍이 덮으면 왼쪽으로, 왼쪽 고치기 카드가 덮으면 오른쪽으로 옮겨 그려요. PC는 고치는 곳이 카드 밑에 숨을 때만 옮겨요
    const card = [...view.querySelectorAll('.chkcard')].find(c => !c.hidden), cut = LAND.matches && sheet.classList.contains('open') ? sheet.offsetWidth - $('sTabs').offsetWidth : 0;
    const dx = Math.round(cut ? cut / 2 : card ? (cardRoom || (LAND.matches && !cardDx) ? -(card.offsetLeft + card.offsetWidth) / 2 : cardDx) : 0);
    const up = fTray && !dx ? Math.round(Math.max(fTray.panel() / 2 - 24, cardUp)) : 0;   // 가로 화면과 PC에서 색·크기를 고르는 동안
    if (dx || up) camera.setViewOffset(w, h, dx, up, w, h); else camera.clearViewOffset(); return;
  }
  if (fTray && !cardH && mode === 'ov' && fTray.low() && trayShift(w, h)) return;
  if (fTray && !cardH && fTray.panel()) { camera.setViewOffset(w, h, 0, Math.round((fTray.panel() - (view.parentElement.clientHeight - h)) / 2), w, h); return; }   // 색·크기를 고르는 동안
  const dy = MOB.matches && !LAND.matches && cardH ? Math.round(cardRoom ? cardH - h / 2 - 10 : cardH / 2) : MOB.matches && !LAND.matches && sheet.classList.contains('open') ? Math.round((sheet.offsetHeight - (view.parentElement.clientHeight - h)) / 2) : 0;
  if (dy > 0) camera.setViewOffset(w, h, 0, dy, w, h); else camera.clearViewOffset();
}
function sheetClose() { if (MOB.matches) sheetSet(false); }
let gripD = null;
grip.addEventListener('pointerdown', e => { if (!MOB.matches || LAND.matches) return; if (fTray && fTray.gripStart(e)) return grip.setPointerCapture(e.pointerId); gripD = { y: e.clientY, t: performance.now(), open: sheet.classList.contains('open'), h: sheet.offsetHeight, peek: view.parentElement.clientHeight - view.clientHeight, moved: false }; grip.setPointerCapture(e.pointerId); sheet.classList.add('drag'); });
grip.addEventListener('pointermove', e => {
  if (fTray && fTray.gripMove(e)) return; if (!gripD) return; const dy = e.clientY - gripD.y; if (Math.abs(dy) > 6) gripD.moved = true;
  const closedY = gripD.h - gripD.peek, y = Math.max(0, Math.min(closedY, (gripD.open ? 0 : closedY) + dy)); sheet.style.transform = `translateY(${y}px)`;
});
const gripEnd = e => {
  if (fTray && fTray.gripEnd(e)) return; if (!gripD) return; const d = gripD; gripD = null; sheet.classList.remove('drag'); sheet.style.transform = '';
  const dy = e.clientY - d.y, v = dy / Math.max(1, performance.now() - d.t);
  if (!d.moved) sheetSet(!d.open); else sheetSet(v < -.3 || (v <= .3 && (d.open ? dy < d.h * .3 : -dy > d.h * .25)));
};
grip.addEventListener('pointerup', gripEnd); grip.addEventListener('pointercancel', gripEnd);
grip.addEventListener('click', e => { if (!MOB.matches) return; e.preventDefault(); });
// 측정값은 휴대폰에선 3D 화면 위에 띄워요 (시트가 닫혀 있어도 보이게)
const measHome = $('measBox').parentElement, measNext = $('measBox').nextElementSibling;
function placeMeas() { const mb = $('measBox'); if (MOB.matches) { if (mb.parentElement !== view) view.appendChild(mb); } else if (mb.parentElement !== measHome) measHome.insertBefore(mb, measNext); }
MOB.addEventListener('change', () => { placeMeas(); if (!MOB.matches) sheetSet(false); });
placeMeas();
// 휴대폰: 처음 들어왔을 때 한 번만 3D 조작 방법을 한 줄로 알려줘요 (몇 초 뒤나 화면을 만지면 사라져요)
const tourWant = !!window.MirissokTour && MirissokTour.want(params, !!shared); let tour = null;   // 처음이면 짧은 사용법(js/tour.js)이 대신 알려줘요
if (MOB.matches && !tourWant) try {
  if (!localStorage.getItem('mirijip-mhint5')) {   // 한 손가락 이동으로 바뀌어서, 예전에 본 분께도 한 번만 다시 보여줘요
    localStorage.setItem('mirijip-mhint5', '1');
    // 2026-12-15 QA: 만든 집을 처음 열면 위에 치수 안내(#dimBar)도 떠서 두 안내가 겹쳐 읽혔어요.
    // 안내는 한 번에 하나만: 치수 안내가 떠 있으면 그것을 닫은 뒤에 이 한 줄을 보여줘요.
    const show = () => {
      const mh = document.createElement('div'); mh.className = 'mhint'; mh.setAttribute('role', 'status');
      mh.textContent = '한 손가락으로 밀어 이동, 두 손가락으로 돌리기' + (LAND.matches ? ' · ' : '\n') + '가구·벽·바닥은 꾹 누르면 고칠 수 있어요';
      view.appendChild(mh);
      const off = () => { mh.classList.add('off'); setTimeout(() => mh.remove(), 500); view.removeEventListener('pointerdown', off); };
      setTimeout(off, 7000); view.addEventListener('pointerdown', off);
    };
    // 치수 안내는 집을 다 그린 뒤에 켜지니, 잠깐 기다렸다가 봐요
    const db = $('dimBar');
    setTimeout(() => {
      if (!db || db.hidden) return show();
      const mo = new MutationObserver(() => { if (db.hidden) { mo.disconnect(); show(); } }); mo.observe(db, { attributes: true, attributeFilter: ['hidden'] });
    }, 1200);
  }
} catch (e) { }
function setMode(m) {
  if (m === 'ov') passShow(null);
  if (m !== mode) if (typeof mjT === 'function') mjT('view_mode', { mode: m });
  if (mode === 'ov' && m !== 'ov') ovPos = camera.position.clone();
  if (m === 'ov' && mode !== 'ov' && ovPos) { camera.position.copy(ovPos); camera.lookAt(orbit.target); }
  mode = m; skyCol(); nearLabels(); for (const k in btn) btn[k].setAttribute('aria-pressed', k === m);
  orbit.enabled = m === 'ov'; camera.fov = m === 'fp' ? who.fov : doll && m === 'ov' ? 36 : 60; camera.updateProjectionMatrix();
  ceil.visible = m === 'fp' && !low; showAvatar(); showAll(); lamp.intensity = m === 'ov' ? 0 : .75;
  if (dollReady) syncDollVisual(); else { sun.intensity = m === 'ov' ? .95 : .3; hemi.intensity = m === 'ov' ? .72 : .6; }
  joy.hidden = !(coarse && m !== 'ov');
  labels.children.forEach(s => s.material.opacity = m === 'fp' ? .85 : 1); labelDepth(); placeLabels(); labels.children.forEach(sp => sp.scale.multiplyScalar(m === 'fp' ? .5 : m === 'tp' ? .6 : 1));   // labelDepth가 원래 크기로 되돌린 뒤 1인칭은 반으로
  hintEl.innerHTML = (measuring ? HINTS.meas : HINTS[m]) + (m !== 'ov' && who.hint ? ' · ' + who.hint : '');
  cv.focus();
}
function setMeas(on) { if (on && !measuring) if (typeof mjT === 'function') mjT('measure'); measuring = on; $('measBox').hidden = !on && $('measClear').hidden; placeMeas(); if (on) { if (MOB.matches) sheetClose(); else $('measBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } tMeas.setAttribute('aria-pressed', on); if (dollReady) { furnBar(); decorUI.close(); } hintEl.innerHTML = on ? HINTS.meas : HINTS[mode]; if (!on) { mA = null; } }
// 벽 낮추기: 벽과 키 큰 장만 약 1m로 낮추고, 변기·싱크대 같은 설비는 실제 높이 그대로예요 (어느 보기에서나)
function setLow(on) {
  showAll(); low = on; tLow.setAttribute('aria-pressed', on);
  wallG.scale.y = tallG.scale.y = on ? .42 : 1; upper.visible = hung.visible = !on;
  doorShow();
  ceil.visible = mode === 'fp' && !on; placeLabels(); if (dollReady) syncDollVisual();
}
// 1·3인칭에서 카메라 바로 앞의 방 이름표는 화면을 가리니 잠깐 숨겨요
const lblTmp = new THREE.Vector3();
function nearLabels() { labels.children.forEach(s => { s.getWorldPosition(lblTmp); s.visible = mode === 'ov' || lblTmp.distanceTo(camera.position) > 2.2; }); }
function placeLabels() { labels.position.y = mode === 'fp' ? .6 : mode === 'tp' ? .75 : (doll && mode === 'ov' ? 0 : low ? -.6 : 0); }
function setDoors(on) { showAll(); doorsOn_ = on; tDoor.setAttribute('aria-pressed', !on); doorShow(); try { refreshF(); } catch (e) { } }
const tDoor = $('t-door'); tDoor.onclick = () => setDoors(!doorsOn_);
// 방 이름 숨기기: 가구를 놓을 때 이름표가 방해되면 끌 수 있어요(이 기기에 기억해요)
const tLbl = $('t-lbl'), LBLKEY = 'mirijip-labels-off';
function setLabels(on) { labels.visible = on; tLbl.setAttribute('aria-pressed', !on); try { on ? localStorage.removeItem(LBLKEY) : localStorage.setItem(LBLKEY, '1'); } catch (e) { } }
tLbl.onclick = () => setLabels(!labels.visible);
try { if (localStorage.getItem(LBLKEY)) setLabels(false); } catch (e) { }
// 발코니 확장 부분: 기본은 확장된 집 그대로 보여주고, 누르면 늘어난 바닥을 색칠하고 확장 전 경계(점선)를 보여줘요
const extG = new THREE.Group(); extG.visible = false; scene.add(extG);
(house.extZones || []).forEach(z => {
  const r = z.rectMm, pl = new THREE.Mesh(new THREE.PlaneGeometry((r[2] - r[0]) / 1000, (r[3] - r[1]) / 1000), new THREE.MeshBasicMaterial({ color: 0x3d7bff, transparent: true, opacity: .35, depthWrite: false, toneMapped: false }));
  pl.rotation.x = -Math.PI / 2; pl.position.set(wx((r[0] + r[2]) / 2), .012, wz((r[1] + r[3]) / 2)); pl.renderOrder = 5; extG.add(pl);
  (z.lines || []).forEach(l => {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(wx(l[0]), .016, wz(l[1])), new THREE.Vector3(wx(l[2]), .016, wz(l[3]))]);
    const ln = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0x1b2a6b, dashSize: .08, gapSize: .06 })); ln.computeLineDistances(); ln.renderOrder = 6; extG.add(ln);
    // 선이 잘 보이게 얇은 띠도 같이 깔아요
    const len = Math.hypot(l[2] - l[0], l[3] - l[1]) / 1000, n = Math.max(1, Math.floor(len / .14));
    for (let k = 0; k < n; k++) { const t0 = (k * .14) / len, t1 = Math.min(1, (k * .14 + .08) / len); if (t0 >= 1) break;
      const ax = l[0] + (l[2] - l[0]) * t0, ay = l[1] + (l[3] - l[1]) * t0, bx = l[0] + (l[2] - l[0]) * t1, by = l[1] + (l[3] - l[1]) * t1;
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(Math.abs(bx - ax), 25) / 1000, Math.max(Math.abs(by - ay), 25) / 1000), new THREE.MeshBasicMaterial({ color: 0x1b2a6b, depthWrite: false }));
      seg.rotation.x = -Math.PI / 2; seg.position.set(wx((ax + bx) / 2), .018, wz((ay + by) / 2)); seg.renderOrder = 7; extG.add(seg); }
  });
});
const tExt = $('t-ext');
if (house.extZones && house.extZones.length) { tExt.hidden = false; tExt.onclick = () => { extG.visible = !extG.visible; tExt.setAttribute('aria-pressed', extG.visible); }; }
if (params.get('ext') === '1' && house.extZones && house.extZones.length) { extG.visible = true; tExt.setAttribute('aria-pressed', true); }
labelDepth();
btn.ov.onclick = () => { if (mode === 'ov') { touched = false; cardMove.set(0, 0, 0); fitOverview(); } else setMode('ov'); };   // 이미 전체 보기면 집이 화면에 다 들어오게 처음 자리로 돌아와요
 btn.fp.onclick = () => setMode('fp'); btn.tp.onclick = () => setMode('tp');
tMeas.onclick = () => setMeas(!measuring); tLow.onclick = () => { if (doll && mode === 'ov' && typeof setDoll === 'function') { setDoll(false); setLow(true); } else setLow(!low); };
hintEl.innerHTML = HINTS.ov;
if (params.get('low') === '1') setLow(true);
// 확인용: ?pose=x,y(mm),방향(도),fp|tp
// 1·3인칭에서 고친 뒤 보던 자리로 다시 여는 것(pose)은 맨 아래에서 해요: 여기서는 아직 준비되지 않은 것이 있어 화면이 비었어요

// 가장 가까운 빈자리로. 되도록 벽 너머가 아닌 같은 방 안에서 찾아요
function placeNear(x, z) {
  const X = x * 1000 + CX, Y = z * 1000 + CY, open = (nx, nz) => { for (let k = 1; k <= 20; k++) { const a = X + (nx - x) * 50 * k, b = Y + (nz - z) * 50 * k; if (isWall(a, b)) return false; } return true; };
  for (const R of who === WHO.person ? [who.r, 0] : [0]) for (const same of [true, false]) for (let a = 0; a < 40; a++) for (let k = 0; k < 16; k++) {
    const ang = k * Math.PI / 8, rr = a * .08, nx = x + Math.cos(ang) * rr, nz = z + Math.sin(ang) * rr;
    if (free(nx, nz, true, R) && (!same || open(nx, nz))) { P.x = nx; P.z = nz; return true; }
  }
  return false;
}
function goRoom(i) {
  const x = wx(rooms[i].posMm[0]), z = wz(rooms[i].posMm[1]);
  if (mode === 'ov') {
    const off = camera.position.clone().sub(orbit.target); off.setLength(Math.min(off.length(), 6.5));
    orbit.target.set(x, 0, z); camera.position.copy(orbit.target).add(off);
  } else {
    placeNear(x, z);
  }
  sheetClose();
}

const keys = {};
cv.addEventListener('pointerdown', () => { const a = document.activeElement; if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) a.blur(); });
addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return; keys[e.code] = true; if (mode !== 'ov' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let drag = null;
const downs = new Set();   // 3D 화면에 대고 있는 손가락들. 둘 중 하나를 떼도 남은 손가락으로 이어서 돌려요
cv.addEventListener('pointerdown', e => { downs.add(e.pointerId); drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId, multi: downs.size > 1 }; if (mode !== 'ov') cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId || mode === 'ov') return;
  const dx = drag.x == null ? 0 : e.clientX - drag.x, dy = drag.x == null ? 0 : e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (!pinch0) lookBy(dx, dy);   // 두 손가락일 땐 위의 두 손가락 처리로
});
const dragEnd = e => {
  downs.delete(e.pointerId);
  if (e.type === 'pointerup' && drag && drag.id === e.pointerId && measuring && !drag.multi && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) measureAt(e);
  drag = mode !== 'ov' && downs.size ? { id: [...downs][0], x: null, multi: true } : null;   // 이어받은 손가락은 다음 움직임부터 재서 화면이 튀지 않아요
};
cv.addEventListener('pointerup', dragEnd); cv.addEventListener('pointercancel', dragEnd);

// 휴대폰 조이스틱 (잡으면 걷는 중이니, 화면에 먼저 댄 손가락은 꾹 누르기가 아니라 둘러보기로 봐요)
let jx = 0, jy = 0, jid = null;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  jx = x; jy = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`;
}
joy.addEventListener('pointerdown', e => { clearFPend(); jid = e.pointerId; joy.setPointerCapture(jid); joyMove(e); e.stopPropagation(); });
joy.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e); });
const joyEnd = e => { if (e.pointerId === jid) { jid = null; jx = jy = 0; knob.style.transform = ''; } };
joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
// 카카오톡 같은 앱 안에서 링크를 열면, CSS(touch-action)만으로는 앱이 손가락을 가져가 화면을 통째로 끌어내릴 수 있어요.
// 조이스틱·3D 화면·시트 손잡이에서 시작한 터치는 처음부터 이 화면 것이라고 알려서 막아요.
// 셋 다 pointer 이벤트로 움직이니 조작은 그대로고, 버튼·입력칸·시트 안 스크롤은 건드리지 않아요.
const holdTouch = e => { if (e.cancelable) e.preventDefault(); };
for (const el of [joy, cv, grip]) for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, holdTouch, { passive: false });

// 측정: 바닥·벽·설비 어디든 두 지점을 눌러 거리 재기 (모든 보기 방식에서)
const ACC = 0x2346c8, mGroup = new THREE.Group(); scene.add(mGroup);
let mA = null;
const measVal = $('measVal'), measTip = $('measTip'), measClear = $('measClear');
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
// 측정 점: 작은 점 + 얇은 고리 (가운데가 정확한 위치예요)
function dot(p) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(.008, 12, 8), new THREE.MeshBasicMaterial({ color: ACC, depthTest: false })); s.renderOrder = 10; s.position.copy(p); mGroup.add(s);
  const r = new THREE.Mesh(new THREE.RingGeometry(.022, .028, 32), new THREE.MeshBasicMaterial({ color: ACC, depthTest: false, side: THREE.DoubleSide, transparent: true, opacity: .8 }));
  r.renderOrder = 10; r.position.copy(p); r.lookAt(camera.position); mGroup.add(r);
}
// 화면 1픽셀이 그 자리에서 몇 mm인지 (누를 때 생기는 오차 크기)
function pxMm(p) { const d = camera.position.distanceTo(p), h = view.clientHeight || 600; return 2 * d * Math.tan(camera.fov * Math.PI / 360) / h * 1000; }
// 벽 면·모서리 가까이 누르면 그 면에 딱 맞춰요 (벽 사이 거리를 정확히 잴 수 있게)
function snapWall(p) {
  const X = p.x * 1000 + CX, Y = p.z * 1000 + CY, tol = Math.max(15, pxMm(p) * 6);
  let sx = null, sy = null, bx = tol, by = tol;
  for (const r of SOLID()) {
    if (Y >= r[1] - tol && Y <= r[3] + tol) for (const e of [r[0], r[2]]) { const d = Math.abs(X - e); if (d < bx) { bx = d; sx = e; } }
    if (X >= r[0] - tol && X <= r[2] + tol) for (const e of [r[1], r[3]]) { const d = Math.abs(Y - e); if (d < by) { by = d; sy = e; } }
  }
  const q = p.clone(); if (sx != null) q.x = (sx - CX) / 1000; if (sy != null) q.z = (sy - CY) / 1000;
  return { q, snapped: sx != null || sy != null };
}
let mSnapA = false;
function pick(e) {
  const r = cv.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const targets = [floor, struct, wallG, tallG, furnG]; [upper, hung, doorG, ceil].forEach(g => { if (g.visible) targets.push(g); });
  const hit = ray.intersectObjects(targets, true).find(h => h.object.visible && h.object.material !== M.glass && !h.object.userData.swing);
  if (hit) return hit.point.clone();
  const p = new THREE.Vector3(); return ray.ray.intersectPlane(plane, p) ? p : null;
}
function measureAt(e) {
  const p0 = pick(e); if (!p0) return;
  const sn = snapWall(p0), p = sn.q;
  if (!mA || mGroup.children.length >= 5) { mGroup.clear(); mA = p.clone(); mSnapA = sn.snapped; dot(p); measVal.textContent = '두 번째 지점을 누르세요'; measTip.textContent = sn.snapped ? '첫 지점을 벽 면에 맞췄어요.' : '첫 지점을 찍었어요.'; measClear.hidden = false; return; }
  dot(p);
  const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([mA, p]), new THREE.LineBasicMaterial({ color: ACC, depthTest: false }));
  ln.renderOrder = 9; mGroup.add(ln);
  const flat = Math.hypot(p.x - mA.x, p.z - mA.z), dy = Math.abs(p.y - mA.y);
  // 높이 차가 거의 없거나 수평 거리가 크면 바닥 기준 거리, 거의 수직이면 높이를 보여줘요
  const vertical = flat < .05 && dy > .05, mm = Math.round((vertical ? dy : flat) * 1000);
  const txt = mm.toLocaleString('ko-KR') + ' mm';
  const s = label([txt, vertical ? '높이' : (dy >= .03 ? '높이 차 ' + Math.round(dy * 100) + 'cm' : '')], 1.1); s.material.depthTest = false; s.renderOrder = 11;
  s.position.copy(mA).add(p).multiplyScalar(.5); s.position.y += .25; mGroup.add(s);
  // 예상 오차: 벽 면에 맞춘 점은 도면 그대로(±1cm 안), 빈 바닥을 누른 점은 화면 몇 픽셀만큼 어긋날 수 있어요
  const errOne = sn2 => sn2 ? 0 : Math.max(3, pxMm(p) * 3), err = Math.round(errOne(mSnapA) + errOne(sn.snapped));
  measVal.textContent = txt + (err ? `  ±${err}` : '');
  measTip.textContent = (vertical ? '높이예요. ' : '바닥에서 잰 수평 거리예요. ') + '약 ' + (mm / 10).toLocaleString('ko-KR') + ' cm. '
    + (err ? `누른 위치 때문에 ±${err}mm쯤 차이 날 수 있어요. 벽 가까이 누르면 벽 면에 딱 맞춰서 더 정확해요. 화면을 확대하면 오차가 줄어요.` : '양쪽 다 벽 면에 맞춰서 도면 치수 그대로예요.') + ' 다시 누르면 새로 재요.'; mA = null;
}
measClear.onclick = () => { mGroup.clear(); mA = null; measVal.textContent = '첫 번째 지점을 누르세요'; measTip.textContent = '위의 측정을 켜고 두 지점을 차례로 누르면 거리가 mm로 나와요.'; measClear.hidden = true; if (!measuring) $('measBox').hidden = true; };

// ---------- 가구 놓아보기 ----------
// 크기(cm)를 넣으면 종류별 모양을 실제 크기로 만들어요. 앞면은 +z 쪽, 바닥 가운데가 기준점이에요.
// 종류: m = 모양, cat = 분류, 크기는 cm 기본값(흔한 국내 제품 크기), c = 기본 색
const FCATS = ['침실', '거실', '주방·가전', '수납', '서재·운동', '반려동물·생활', '직접 만들기 (모양 고르기)', '아기·아이', '욕실·싱크대·붙박이장'], FCAT_ORDER = [0, 1, 2, 8, 3, 4, 7, 5, 6];   // 6은 늘 '직접 만들기'예요
// k: 1이면 models/kit2.bin(국민템은 kit3.bin)의 모델을 원래 색(c)으로 그려요. 2이면 예전 모양이 따로 없는 새 가구예요
const FTYPES = {
  bedS: { cat: 0, n: '싱글 침대', m: 'bed', w: 100, d: 205, h: 85, c: 0xd8c8b0 }, bedSS: { cat: 0, n: '슈퍼싱글 침대', m: 'bed', w: 115, d: 210, h: 85, c: 0xd8c8b0 },
  bed: { cat: 0, n: '퀸 침대', m: 'bed', w: 160, d: 210, h: 90, c: 0xd8c8b0 }, bedK: { cat: 0, n: '킹 침대', m: 'bed', w: 190, d: 210, h: 90, c: 0xd8c8b0 },
  bedLow: { cat: 0, n: '저상형 침대(헤드 없음)', m: 'lowbed', w: 160, d: 205, h: 35, c: 0xc49c6c, k: 1 }, bunk: { cat: 0, n: '2층 침대', m: 'bunk', w: 105, d: 210, h: 160, c: 0xd3ae7e, k: 1 },
  crib: { cat: 7, n: '아기 침대', m: 'crib', w: 70, d: 130, h: 90, c: 0xe3cba4, k: 1 }, vanity: { cat: 0, n: '화장대', m: 'vanity', w: 80, d: 40, h: 140, c: 0xe2cba6, k: 1 },
  night: { cat: 0, n: '협탁', m: 'drawer', w: 45, d: 40, h: 50, c: 0xe9e2d6 },
  sofa1: { cat: 1, n: '1인 소파', m: 'sofa', w: 90, d: 85, h: 85, c: 0x8f9aa6 }, sofa2: { cat: 1, n: '2인 소파', m: 'sofa', w: 160, d: 88, h: 85, c: 0x8f9aa6 },
  sofa: { cat: 1, n: '3인 소파', m: 'sofa', w: 210, d: 92, h: 85, c: 0x8f9aa6 }, lsofa: { cat: 1, n: 'L자·카우치 소파', m: 'lsofa', w: 250, d: 160, h: 85, c: 0x8f9aa6 },
  coffee: { cat: 1, n: '거실 테이블', m: 'coffee', w: 100, d: 50, h: 40, c: 0xb98f62 }, tv: { cat: 1, n: 'TV장(거실장)', m: 'drawer', w: 180, d: 40, h: 45, c: 0xd4bfa0 },
  tvset: { cat: 1, n: 'TV (스탠드)', m: 'tvset', w: 145, d: 30, h: 95, c: 0x222326 }, rug: { cat: 1, n: '러그·카펫', m: 'rug', w: 200, d: 140, h: 1, c: 0xd9cfc0 },
  recliner: { cat: 1, n: '안마의자', m: 'recliner', w: 80, d: 140, h: 115, c: 0x8c7763, k: 1 }, piano: { cat: 1, n: '피아노', m: 'piano', w: 150, d: 60, h: 120, c: 0x1f1d1b, k: 1 },
  lamp: { cat: 1, n: '스탠드 조명', m: 'lamp', w: 40, d: 40, h: 160, c: 0xf3efe6 },
  lamparc: { cat: 1, n: '아치 장스탠드', m: 'lamp', v: 'arc', w: 80, d: 32, h: 170, c: 0xb08f5c }, lamppaper: { cat: 0, n: '한지 조명', m: 'lamp', v: 'paper', w: 34, d: 34, h: 110, c: 0xfff6e6 }, lamppleat: { cat: 0, n: '주름갓 스탠드', m: 'lamp', v: 'pleat', w: 28, d: 28, h: 44, c: 0xeee6d9 }, lampglobe: { cat: 1, n: '유리볼 조명', m: 'lamp', v: 'globe', w: 24, d: 24, h: 36, c: 0xfffaf2 }, lampmush: { cat: 0, n: '버섯 스탠드', m: 'lamp', v: 'mush', w: 30, d: 30, h: 38, c: 0xb08f5c },
  lamprabbit: { cat: 7, n: '토끼 무드등', m: 'lamp', v: 'rabbit', w: 22, d: 20, h: 38, c: 0xfff4e6 }, lampdesk: { cat: 4, n: '책상 스탠드', m: 'lamp', v: 'desk', w: 34, d: 18, h: 46, c: 0xd9d6cf }, lamplantern: { cat: 1, n: '랜턴 조명', m: 'lamp', v: 'lantern', w: 17, d: 17, h: 30, c: 0x9aa68c }, plant: { cat: 1, n: '화분', m: 'plant', w: 45, d: 45, h: 120, c: 0x5f8a58 },
  art: { cat: 1, n: '액자·벽그림', m: 'art', w: 80, d: 6, h: 110, c: 0xe8e0d0 }, artleaf: { cat: 1, n: '식물 그림 액자', m: 'art', a: 'leaf', w: 50, d: 4, h: 70, c: 0xe8e0d0 }, arthill: { cat: 1, n: '풍경 액자 (가로)', m: 'art', a: 'hill', w: 100, d: 4, h: 65, c: 0xe8e0d0 },
  artline: { cat: 1, n: '선 그림 액자 (검은 틀)', m: 'art', a: 'line', w: 50, d: 4, h: 70, c: 0xe8e0d0 }, artset: { cat: 1, n: '액자 3개 세트', m: 'art', a: 'set', w: 150, d: 4, h: 62, c: 0xe8e0d0 }, artcanvas: { cat: 1, n: '캔버스 그림 (질감)', m: 'art', a: 'canvas', w: 80, d: 5, h: 80, c: 0xe8e0d0 },
  artkid: { cat: 7, n: '아이방 액자 2개 세트', m: 'art', a: 'kid', w: 76, d: 4, h: 44, c: 0xe8e0d0 }, olive: { cat: 1, n: '올리브나무', m: 'olive', w: 55, d: 55, h: 140, c: 0x7d8f6a, k: 2 }, areca: { cat: 1, n: '야자 화분 (라탄 바구니)', m: 'areca', w: 70, d: 70, h: 145, c: 0x6f9a4a, k: 2 },
  monstera: { cat: 1, n: '몬스테라', m: 'monstera', w: 65, d: 65, h: 90, c: 0x4f7a42, k: 2 }, sanse: { cat: 1, n: '산세베리아 (나무 받침)', m: 'sanse', w: 36, d: 36, h: 85, c: 0x55784f, k: 2 },
  xtree: { cat: 1, n: '크리스마스 트리', m: 'xtree', w: 90, d: 90, h: 180, c: 0x1e4d2a },
  fridge1: { cat: 2, n: '일반 냉장고(위아래)', m: 'fridge1', w: 70, d: 75, h: 180, c: 0xdfe2e5 }, fridge: { cat: 2, n: '양문형 냉장고', m: 'fridge', w: 91, d: 93, h: 180, c: 0xdfe2e5 },
  fridge4: { cat: 2, n: '4도어 냉장고', m: 'fridge4', w: 91, d: 93, h: 185, c: 0xdfe2e5 }, kimchi: { cat: 2, n: '김치냉장고(스탠드)', m: 'fridge4', w: 80, d: 80, h: 185, c: 0xe6e2dc },
  chest: { cat: 2, n: '김치냉장고(뚜껑형)', m: 'chest', w: 95, d: 65, h: 85, c: 0xf0ece4, k: 1 }, table: { cat: 2, n: '식탁(사각)', m: 'table', w: 140, d: 80, h: 73, c: 0xb98f62 },
  round: { cat: 2, n: '식탁(원형)', m: 'round', w: 100, d: 100, h: 73, c: 0xb98f62 }, chair: { cat: 2, n: '식탁 의자', m: 'chair', w: 45, d: 50, h: 85, c: 0x6d6f73 },
  washer: { cat: 2, n: '드럼 세탁기', m: 'washer', w: 70, d: 80, h: 100, c: 0xf3f4f5 }, topload: { cat: 2, n: '통돌이 세탁기', m: 'topload', w: 65, d: 70, h: 105, c: 0xf3f4f5, k: 1 },
  dryer: { cat: 2, n: '건조기', m: 'washer', w: 70, d: 80, h: 100, c: 0xe9ebee }, styler: { cat: 2, n: '의류관리기(스타일러)', m: 'styler', w: 45, d: 60, h: 185, c: 0x6a6d72, k: 1 },
  aircon: { cat: 2, n: '스탠드 에어컨', m: 'aircon', w: 40, d: 35, h: 180, c: 0xf6f3ec, k: 1 }, island: { cat: 2, n: '아일랜드 식탁', m: 'drawer', w: 150, d: 60, h: 90, c: 0xf1ede6 },
  wardrobe: { cat: 3, n: '옷장', m: 'wardrobe', w: 120, d: 60, h: 200, c: 0xefebe4 }, hanger: { cat: 3, n: '행거(드레스룸)', m: 'hanger', w: 120, d: 50, h: 180, c: 0xc49c6c, k: 1 },
  drawer: { cat: 3, n: '서랍장', m: 'drawer', w: 80, d: 45, h: 80, c: 0xf1ede6 }, shelf: { cat: 3, n: '책장·선반', m: 'shelf', w: 80, d: 30, h: 180, c: 0xe9e2d6 },
  cabinet: { cat: 3, n: '수납장(문 달린)', m: 'wardrobe', w: 80, d: 40, h: 90, c: 0xf1ede6 }, shoes: { cat: 3, n: '신발장', m: 'wardrobe', w: 90, d: 35, h: 110, c: 0xf1ede6 },
  desk: { cat: 4, n: '책상', m: 'desk', w: 120, d: 60, h: 73, c: 0xc9a77c }, ldesk: { cat: 4, n: 'ㄱ자 책상', m: 'ldesk', w: 160, d: 140, h: 73, c: 0xc49c6c, k: 1 }, office: { cat: 4, n: '사무용 의자', m: 'office', w: 65, d: 65, h: 110, c: 0x3a3c40 },
  treadmill: { cat: 4, n: '러닝머신', m: 'treadmill', w: 80, d: 180, h: 135, c: 0xd9d5cc, k: 1 }, bike: { cat: 4, n: '실내 자전거', m: 'bike', w: 55, d: 110, h: 120, c: 0xe6e1d6, k: 1 },
  cattower: { cat: 5, n: '캣타워', m: 'cattower', w: 60, d: 50, h: 150, c: 0xe3d6bf, k: 1 }, catwheel: { cat: 5, n: '캣휠', m: 'wheel', w: 110, d: 40, h: 120, c: 0xd3ae7e, k: 1 },
  petbed: { cat: 5, n: '반려동물 방석·집', m: 'petbed', w: 70, d: 55, h: 25, c: 0xc9b79c, k: 1 }, fence: { cat: 5, n: '반려동물 울타리', m: 'fence', w: 120, d: 120, h: 70, c: 0xe3cba4, k: 1 },
  litter: { cat: 5, n: '고양이 화장실', m: 'litter', w: 55, d: 45, h: 40, c: 0xd8d2c6, k: 2 }, playmat: { cat: 7, n: '놀이매트', m: 'rug', w: 200, d: 140, h: 4, c: 0xf0e6d4, k: 1 },
  stroller: { cat: 7, n: '유모차', m: 'stroller', w: 55, d: 85, h: 105, c: 0x3f4248 }, bicycle: { cat: 5, n: '자전거', m: 'bicycle', w: 60, d: 170, h: 100, c: 0x8fa99a, k: 1 },
  rack: { cat: 5, n: '빨래 건조대', m: 'rack', w: 150, d: 60, h: 100, c: 0xe6e6e2, k: 1 }, cart: { cat: 5, n: '바퀴 달린 수납 카트', m: 'cart', w: 45, d: 35, h: 80, c: 0xf1ece2, k: 2 },
  mirror: { cat: 0, n: '전신거울', m: 'mirror', w: 60, d: 40, h: 165, c: 0xc49c6c, k: 2 }, lounge: { cat: 1, n: '라운지 의자', m: 'lounge', w: 72, d: 78, h: 82, c: 0xe6d9c2, k: 2 }, rattan: { cat: 1, n: '라탄 의자', m: 'rattan', w: 66, d: 62, h: 80, c: 0xefe6d6, k: 2 },
  ottoman: { cat: 1, n: '스툴·오토만', m: 'ottoman', w: 50, d: 50, h: 42, c: 0xd9c4a0, k: 2 }, beanbag: { cat: 1, n: '빈백', m: 'beanbag', w: 85, d: 95, h: 75, c: 0xb9c0a4, k: 2 }, side: { cat: 1, n: '사이드 테이블', m: 'side', w: 45, d: 45, h: 50, c: 0xc49c6c, k: 2 },
  console: { cat: 1, n: '콘솔', m: 'console', w: 110, d: 35, h: 80, c: 0xc49c6c, k: 2 }, bench: { cat: 1, n: '벤치', m: 'bench', w: 110, d: 38, h: 45, c: 0xc49c6c, k: 2 }, movetv: { cat: 1, n: '이동식 TV', m: 'movetv', w: 72, d: 42, h: 125, c: 0xf4f1ea, k: 2 },
  planter: { cat: 1, n: '화단(긴 화분)', m: 'planter', w: 90, d: 28, h: 50, c: 0xb98a5a, k: 2 }, purifier: { cat: 2, n: '공기청정기', m: 'purifier', w: 38, d: 38, h: 75, c: 0xf6f3ec, k: 2 }, fan: { cat: 2, n: '선풍기·서큘레이터', m: 'fan', w: 36, d: 36, h: 95, c: 0xf6f3ec, k: 2 },
  robovac: { cat: 2, n: '로봇청소기 (스테이션)', m: 'robovac', w: 42, d: 50, h: 50, c: 0xf6f3ec, k: 2 }, vacuum: { cat: 2, n: '무선청소기 (거치대)', m: 'vacuum', w: 28, d: 28, h: 115, c: 0xc98a6b, k: 2 }, dish: { cat: 2, n: '식기세척기', m: 'dish', w: 60, d: 60, h: 85, c: 0xf4f1ea, k: 2 },
  range: { cat: 2, n: '렌지대·홈바 (전자레인지·밥솥)', m: 'range', w: 80, d: 45, h: 120, c: 0xd3ae7e, k: 2 }, water: { cat: 2, n: '정수기', m: 'water', w: 26, d: 40, h: 50, c: 0xf6f3ec, k: 2 }, barstool: { cat: 2, n: '바 의자', m: 'barstool', w: 42, d: 42, h: 92, c: 0xe0d0b4, k: 2 },
  trash: { cat: 2, n: '휴지통', m: 'trash', w: 30, d: 30, h: 55, c: 0xf1ece2, k: 2 }, laundry: { cat: 3, n: '빨래바구니', m: 'laundry', w: 45, d: 38, h: 55, c: 0xd6c8b2, k: 2 }, bowls: { cat: 5, n: '반려동물 밥그릇', m: 'bowls', w: 42, d: 22, h: 16, c: 0xc49c6c, k: 2 },
  babyroom: { cat: 7, n: '베이비룸 (안전 울타리+매트)', m: 'babyroom', w: 200, d: 150, h: 62, c: 0xf7f2e8, k: 2 }, change: { cat: 7, n: '기저귀 갈이대', m: 'change', w: 80, d: 55, h: 95, c: 0xe3cba4, k: 2 }, highchair: { cat: 7, n: '아기 식탁의자', m: 'highchair', w: 52, d: 56, h: 92, c: 0xf4eee2, k: 2 },
  bouncer: { cat: 7, n: '바운서', m: 'bouncer', w: 48, d: 80, h: 58, c: 0xd8c7ab, k: 2 }, jumper: { cat: 7, n: '점퍼루', m: 'jumper', w: 80, d: 80, h: 82, c: 0xa9c4ae, k: 2 }, kidshelf: { cat: 7, n: '아이 책장 (전면책장)', m: 'kidshelf', w: 80, d: 35, h: 85, c: 0xe3cba4, k: 2 },
  toybox: { cat: 7, n: '장난감 정리함', m: 'toybox', w: 90, d: 35, h: 80, c: 0xe3cba4, k: 2 }, kidtable: { cat: 7, n: '아이 책상·의자', m: 'kidtable', w: 80, d: 95, h: 48, c: 0xe3cba4, k: 2 }, slide: { cat: 7, n: '실내 미끄럼틀', m: 'slide', w: 60, d: 140, h: 85, c: 0xa9c4ae, k: 2 },
  rocker: { cat: 7, n: '흔들목마', m: 'rocker', w: 34, d: 75, h: 68, c: 0xe8d8bd, k: 2 }, tent: { cat: 7, n: '인디언 텐트', m: 'tent', w: 120, d: 120, h: 155, c: 0xf5ecdc, k: 2 }, playkit: { cat: 7, n: '주방놀이', m: 'playkit', w: 70, d: 32, h: 95, c: 0xe3cba4, k: 2 },
  babybath: { cat: 7, n: '아기 욕조', m: 'babybath', w: 80, d: 46, h: 25, c: 0xf4f1ea, k: 2 }, potty: { cat: 7, n: '유아 변기', m: 'potty', w: 32, d: 36, h: 30, c: 0xa9c4ae, k: 2 },
  // 국민템: 많이 쓰는 제품의 실제 크기에 맞춘 우리 디자인이에요 (models/kit3.bin, 상표 이름은 쓰지 않아요)
  panelfridge: { cat: 2, n: '컬러 패널 냉장고 (4도어)', m: 'panelfridge', w: 91, d: 93, h: 185, c: 0xefc3bd, k: 2 }, washtower: { cat: 2, n: '세탁건조 타워', m: 'washtower', w: 70, d: 83, h: 189, c: 0xdccfb8, k: 2 },
  rolltv: { cat: 1, n: '스탠드 이동식 TV (27형)', m: 'rolltv', w: 62, d: 40, h: 108, c: 0xf6f3ec, k: 2 }, tallshelf: { cat: 3, n: '높은 책장 (폭 80)', m: 'tallshelf', w: 80, d: 28, h: 202, c: 0xf8f6f1, k: 2 },
  bumperbed: { cat: 7, n: '범퍼침대', m: 'bumperbed', w: 140, d: 196, h: 50, c: 0xe6dccb, k: 2 }, foldchange: { cat: 7, n: '접이식 기저귀 갈이대', m: 'foldchange', w: 74, d: 65, h: 130, c: 0xf3e8d6, k: 2 },
  edutable: { cat: 7, n: '놀이 테이블 (건반·버튼)', m: 'edutable', w: 50, d: 42, h: 45, c: 0xa9c4ae, k: 2 }, mobile: { cat: 7, n: '아기 모빌 (스탠드)', m: 'mobile', w: 54, d: 46, h: 85, c: 0xf6f3ec, k: 2 },
  hentoy: { cat: 7, n: '꼬꼬닭 장난감', m: 'hentoy', w: 26, d: 21, h: 22, c: 0xf2c84b, k: 2 },
  kidbed: { cat: 7, n: '아이 침대 (체크 이불)', m: 'kidbed', w: 100, d: 200, h: 78, c: 0xe3cba4, k: 2 }, dollhouse: { cat: 7, n: '인형집', m: 'dollhouse', w: 50, d: 30, h: 62, c: 0xf8f4ec, k: 2 }, lowshelf: { cat: 7, n: '낮은 그림책장', m: 'lowshelf', w: 90, d: 32, h: 60, c: 0xf8f4ec, k: 2 },
  juterug: { cat: 1, n: '둥근 러그', m: 'rug', kit: 'juterug', w: 160, d: 160, h: 2, c: 0xe2d3ba, k: 2 },
  roundrug: { cat: 7, n: '둥근 러그 (물방울)', m: 'rug', kit: 'roundrug', w: 150, d: 150, h: 2, c: 0xf3ead9, k: 2 }, oakshelf: { cat: 3, n: '원목 책장 (책·화분)', m: 'oakshelf', w: 90, d: 30, h: 195, c: 0xb9854f, k: 2 }, oakshelf2: { cat: 3, n: '원목 책장 (책·바구니)', m: 'oakshelf', kit: 'oakshelf2', w: 90, d: 30, h: 195, c: 0xb9854f, k: 2 },
  outdoor: { cat: 2, n: '에어컨 실외기', m: 'outdoor', w: 80, d: 34, h: 72, c: 0xe9e6de, k: 2 },
  // 붙박이: 도면에서 읽은 것을 옮기거나, 빠진 것을 새로 놓을 때 써요 (모양은 fxFurn)
  fxbasin: { cat: 8, n: '세면대', m: 'fx', kind: 'basin', w: 60, d: 50, h: 85, c: 0xf7f5f1 }, fxtoilet: { cat: 8, n: '변기', m: 'fx', kind: 'toilet', w: 42, d: 70, h: 83, c: 0xffffff }, fxtub: { cat: 8, n: '욕조', m: 'fx', kind: 'tub', w: 160, d: 75, h: 55, c: 0xffffff },
  fxcounter: { cat: 8, n: '싱크대·조리대', m: 'fx', kind: 'counter', w: 240, d: 60, h: 88, c: 0xf7f5f1 }, fxcab: { cat: 8, n: '붙박이장', m: 'fx', kind: 'cabinet', w: 180, d: 60, h: 210, c: 0xe3d5bf }, fxtall: { cat: 8, n: '키 큰 장', m: 'fx', kind: 'tall', w: 60, d: 60, h: 210, c: 0xf7f5f1 },
  fxlow: { cat: 8, n: '낮은 수납장', m: 'fx', kind: 'low', w: 90, d: 45, h: 85, c: 0xf2efe9 }, fxshaft: { cat: 8, n: '설비 벽 (기둥)', m: 'fx', kind: 'shaft', w: 60, d: 60, h: 230, c: 0xe9e7e2 },
  box: { cat: 6, n: '상자 모양 (기본)', m: 'box', w: 60, d: 60, h: 60, c: 0xcfc7bb }, cyl: { cat: 6, n: '둥근 기둥 모양 (휴지통·화분 등)', m: 'cyl', w: 40, d: 40, h: 60, c: 0xcfc7bb },
  ctable: { cat: 6, n: '다리 달린 판 (테이블·벤치 등)', m: 'table', w: 100, d: 50, h: 45, c: 0xb98f62 }, cround: { cat: 6, n: '둥근 판 (원형 테이블 등)', m: 'round', w: 60, d: 60, h: 50, c: 0xb98f62 },
  cshelf: { cat: 6, n: '칸 있는 선반 모양', m: 'shelf', w: 80, d: 30, h: 120, c: 0xe9e2d6 }, cdoor: { cat: 6, n: '문 달린 장 모양', m: 'wardrobe', w: 80, d: 45, h: 120, c: 0xf1ede6 },
  cstack: { cat: 6, n: '층층이 쌓은 모양 (캣타워·계단식)', m: 'cattower', w: 60, d: 50, h: 150, c: 0xcfc7bb }, cl: { cat: 6, n: 'ㄱ자 모양 (코너장·L자 선반 등)', m: 'lbox', w: 120, d: 120, h: 80, c: 0xcfc7bb }, cflat: { cat: 6, n: '바닥에 까는 모양 (매트 등)', m: 'rug', w: 150, d: 100, h: 2, c: 0xd9cfc0 }
};
// 가구 기본색: 흰 벽·나무 바닥과 확실히 구분되게 분류마다 진한 색을 써요 (원래 어두운 가구는 그 색 그대로)
const CAT_COL = [0x7a5c44, 0x7d6650, 0x6f7d6a, 0xa98a68, 0x7a7f8c, 0xb08a7a, 0xa3906e, 0xb99a78, 0xf2efe9];
const lum = c => { const k = new THREE.Color(c); return .299 * k.r + .587 * k.g + .114 * k.b; };
const defCol = t => t.k || t.m === 'fx' || lum(t.c) < .3 ? t.c : CAT_COL[t.cat] != null ? CAT_COL[t.cat] : 0x6b7280;
const furnG = new THREE.Group(); scene.add(furnG);
let FKEY = 'mirijip-furn:' + KEY, CLKEY = 'mirijip-cleared:' + KEY, FOKEY = 'mirijip-furnok:' + KEY;
const cleared = () => { try { return (JSON.parse(localStorage.getItem(CLKEY) || '[]') || []).filter(d => d && FTYPES[d.type] && d.w > 0); } catch (e) { return []; } };
if (shared && localStorage.getItem(FKEY) == null) try { localStorage.setItem(FKEY, JSON.stringify(shared.f || [])); } catch (e) { }
let selF = null, fid = 1;
function fmesh(g, w, h, d, x, y, z, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, .005), Math.max(h, .005), Math.max(d, .005)), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
function fcyl(g, r0, r1, h, x, y, z, mat, seg = 28) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
// 둥근 쿠션: 모서리만 둥근 상자(라운드 박스)예요. 타원체는 동그랗게 보여 쿠션답지 않았어요.
// 일반 BufferGeometry라 실사 렌더 쪽(r163)도 정점 데이터 그대로 되읽어요. 외형 크기는 그대로예요.
function fcush(g, w, h, d, x, y, z, mat) {
  const r = Math.min(w, h, d) * .42, geo = new THREE.BoxGeometry(w, h, d, 6, 6, 6), pos = geo.attributes.position;
  const inner = [w / 2 - r, h / 2 - r, d / 2 - r], v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i);
    c.set(Math.max(-inner[0], Math.min(inner[0], v.x)), Math.max(-inner[1], Math.min(inner[1], v.y)), Math.max(-inner[2], Math.min(inner[2], v.z)));
    const diff = v.clone().sub(c); if (diff.lengthSq() > 1e-9) v.copy(c).add(diff.normalize().multiplyScalar(r));
    pos.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
// 접지 그림자(AO 느낌): 가구 아래 부드러운 어둠을 깔아 바닥에 붙어 보이게
const CONTACT_TEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 62); g.addColorStop(0, 'rgba(58,42,24,.46)'); g.addColorStop(.62, 'rgba(58,42,24,.24)'); g.addColorStop(1, 'rgba(60,45,30,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t; })();
// 절차적 재질: 외부 파일 없이 캔버스로 만든 천·나무결·러그 무늬 (128~256px, 모바일 부담 적게)
const FAB_TEX = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#f2ede3'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 2) { x.fillStyle = `rgba(105,90,75,${.09 + (i % 4) * .03})`; x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); }
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(90,75,60,${Math.random() * .12})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); } }, [3, 3]);
const WOOD_TEX = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#f1e8d8'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 64; i++) { const y = Math.random() * h; x.strokeStyle = `rgba(125,88,52,${.06 + Math.random() * .14})`; x.lineWidth = .6 + Math.random() * 1.8;
    x.beginPath(); x.moveTo(0, y); for (let px = 0; px <= w; px += 16) x.lineTo(px, y + Math.sin(px * .05 + i) * 2.2); x.stroke(); } }, [1, 1]);
const RUG_TEX = canvasTex(512, 384, (x, w, h) => { x.fillStyle = '#e9e2d4'; x.fillRect(0, 0, w, h);
  const tri = (pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(px * w, py * h) : x.moveTo(px * w, py * h)); x.closePath(); x.fill(); };
  tri([[0,1],[.34,.28],[.52,1]], '#b7c0ae'); tri([[.34,.28],[.58,.62],[.52,1]], '#d9c8a8');
  tri([[.58,.62],[.86,.18],[1,.72],[.72,1],[.52,1]], '#cfc4ae'); tri([[.86,.18],[1,0],[1,.72]], '#e5ddcb');
  tri([[0,0],[.3,0],[.34,.28],[0,.62]], '#c9c2b2'); tri([[.3,0],[.62,0],[.58,.62],[.34,.28]], '#f0e9da');
  tri([[.62,0],[.86,.18],[.58,.62]], '#a8b39a'); tri([[0,.62],[.34,.28],[0,1]], '#d9c8a8');
  x.strokeStyle = 'rgba(90,80,65,.35)'; x.lineWidth = 2;
  for (let i = 0; i < 26; i++) { x.beginPath(); x.moveTo(0, i * h / 25); x.lineTo(w, i * h / 25 + 14); x.stroke(); }
  for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(90,75,55,${Math.random() * .1})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); } }, [1, 1]);
// TV 화면: 산·들판 풍경이 켜진 화면 (검은 화면보다 실제 집 사진처럼 보여요)
const TV_TEX = canvasTex(1024, 576, (x, w, h) => {   // 안개 낀 산과 호수: 집 색과 어울리는 차분한 화면
  const g = x.createLinearGradient(0, 0, 0, h * .62); g.addColorStop(0, '#8fb0c4'); g.addColorStop(.55, '#dfe3dc'); g.addColorStop(1, '#f3dfc4'); x.fillStyle = g; x.fillRect(0, 0, w, h); const sun = x.createRadialGradient(w * .66, h * .44, 4, w * .66, h * .44, w * .2); sun.addColorStop(0, 'rgba(255,244,216,.95)'); sun.addColorStop(.18, 'rgba(255,232,190,.6)'); sun.addColorStop(1, 'rgba(255,226,180,0)'); x.fillStyle = sun; x.fillRect(0, 0, w, h);
  const ridge = (b, a, c, s) => { x.beginPath(); x.moveTo(0, h * .64); for (let i = 0; i <= 128; i++) { const t = i / 128; x.lineTo(t * w, h * (b - a * (Math.abs(Math.sin(t * 5.1 + s)) * .62 + Math.abs(Math.sin(t * 11.3 + s * 2.3)) * .26 + Math.abs(Math.sin(t * 29 + s * 5)) * .09))); } x.lineTo(w, h * .64); x.closePath(); const q = x.createLinearGradient(0, h * (b - a), 0, h * .64); q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); x.fillStyle = q; x.fill(); };
  ridge(.56, .32, ['#a3b4b9', '#dcdad0'], .4); ridge(.6, .24, ['#7c9493', '#c3c9bd'], 2.1); ridge(.635, .15, ['#55706a', '#92a497'], 4.2);
  x.save(); x.beginPath(); x.rect(0, h * .64, w, h * .36); x.clip(); x.translate(0, h * 1.28); x.scale(1, -1); x.globalAlpha = .75; x.drawImage(x.canvas, 0, 0, w, h * .64, 0, 0, w, h * .64); x.restore();   // 호수에 비친 산
  for (let i = 0; i < 90; i++) { const y = h * (.645 + .35 * Math.random() ** 1.4); x.fillStyle = i % 2 ? 'rgba(255,246,226,.16)' : 'rgba(58,82,82,.13)'; x.fillRect(Math.random() * w, y, 40 + Math.random() * 190, 1 + (y / h - .64) * 7); }
  for (let i = 0; i < 46; i++) { const px = i < 30 ? Math.random() * w * .3 : w * (.84 + Math.random() * .18), s = h * (.1 + Math.random() * .16), b = h * 1.02; x.fillStyle = `rgb(${34 + Math.random() * 18},${54 + Math.random() * 20},${44 + Math.random() * 12})`; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(px, b - s * (1.25 - k * .1)); x.lineTo(px + s * (.1 + k * .055), b - s * (.8 - k * .24)); x.lineTo(px - s * (.1 + k * .055), b - s * (.8 - k * .24)); x.fill(); } }   // 앞쪽 나무
});
// ---------- 액자 ----------
// 그림은 처음 쓸 때 한 번만 캔버스에 그려요(외부 그림 없음). 그림 둘레의 여백 종이와 틀 안쪽 그늘까지 한 장에 넣어요.
const ART_MAT = { form: .1, leaf: .14, line: .12, hill: .09, arch: .12, canvas: 0, bunny: .09, balloon: .09 }, ART_FRAME = { line: 'ink', arch: 'white', hill: 'walnut' }, artTexs = {}, artMats = {};
const ART_DRAW = {
  // 겹친 둥근 면: 세이지·베이지
  form(x, w, h, R) { const wide = w > h, blob = (cx, cy, rx, ry, c, sd) => { x.fillStyle = c; x.beginPath(); for (let k = 0; k <= 60; k++) { const a = k / 60 * 6.2832, r = 1 + .09 * Math.sin(2 * a + sd) + .05 * Math.cos(3 * a + sd * 2), px = (cx + Math.cos(a) * rx * r) * w, py = (cy + Math.sin(a) * ry * r) * h; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.fill(); };
    if (wide) { blob(.3, .5, .2, .34, '#d8c4a3', 1); blob(.5, .58, .19, .3, '#a9b28d', 2.4); blob(.7, .46, .15, .33, '#7f9069', .6); blob(.62, .24, .07, .11, '#d79f78', 0); } else { blob(.5, .26, .27, .17, '#cdd1b4', 1); blob(.48, .5, .31, .19, '#dcc8a8', 2.2); blob(.53, .76, .27, .18, '#7f9069', .5); blob(.66, .4, .09, .06, '#d79f78', 0); }
    x.strokeStyle = 'rgba(92,78,58,.55)'; x.lineWidth = w * .006; x.beginPath(); wide ? (x.moveTo(.14 * w, .7 * h), x.bezierCurveTo(.35 * w, .2 * h, .6 * w, .95 * h, .86 * w, .36 * h)) : (x.moveTo(.3 * w, .9 * h), x.bezierCurveTo(.8 * w, .7 * h, .2 * w, .4 * h, .68 * w, .12 * h)); x.stroke(); },
  // 물감으로 그린 잎 가지
  leaf(x, w, h, R) { const u = Math.min(w, h), L = (px, py, a, l, c) => { x.save(); x.translate(px, py); x.rotate(a); const g = x.createLinearGradient(0, 0, 0, -l); g.addColorStop(0, c[0]); g.addColorStop(1, c[1]); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * .36, -l * .3, l * .26, -l * .8, 0, -l); x.bezierCurveTo(-l * .26, -l * .8, -l * .36, -l * .3, 0, 0); x.fill(); x.strokeStyle = 'rgba(255,255,245,.4)'; x.lineWidth = u * .004; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l * .9); x.stroke(); x.restore(); };
    for (const [bx, lean, n, l] of w > h ? [[.34, -.1, 7, .3], [.64, .12, 8, .34]] : [[.5, .05, 9, .4]]) { x.strokeStyle = '#7d8660'; x.lineWidth = u * .009; x.beginPath(); x.moveTo(bx * w, h * .95); x.quadraticCurveTo((bx + lean * .2) * w, h * .5, (bx + lean) * w, h * .1); x.stroke(); for (let k = 0; k < n; k++) { const t = .14 + .8 * k / (n - 1), px = (bx + lean * t * t) * w, py = h * (.95 - .85 * t); L(px, py, (k % 2 ? 1 : -1) * (1.05 - t * .5) + lean, u * l * (1.1 - t * .55), k % 3 ? ['rgba(104,126,82,.92)', 'rgba(158,176,128,.85)'] : ['rgba(132,150,106,.9)', 'rgba(188,196,156,.85)']); } L((bx + lean) * w, h * .11, lean, u * l * .5, ['rgba(120,142,94,.9)', 'rgba(182,194,148,.85)']); } },
  // 한 줄로 그린 꽃병
  line(x, w, h) { const u = Math.min(w, h * .72), X = v => w / 2 + v * u, Y = v => h * .9 - v * u; x.fillStyle = 'rgba(214,178,146,.55)'; x.beginPath(); x.arc(X(.12), Y(.72), u * .27, 0, 7); x.fill(); x.strokeStyle = '#34322e'; x.lineWidth = u * .011; x.lineJoin = x.lineCap = 'round';
    x.beginPath(); x.moveTo(X(-.07), Y(.42)); x.bezierCurveTo(X(-.06), Y(.34), X(-.24), Y(.27), X(-.2), Y(.12)); x.bezierCurveTo(X(-.18), Y(.02), X(-.1), Y(0), X(0), Y(0)); x.bezierCurveTo(X(.1), Y(0), X(.18), Y(.02), X(.2), Y(.12)); x.bezierCurveTo(X(.24), Y(.27), X(.06), Y(.34), X(.07), Y(.42)); x.closePath(); x.stroke();
    for (const [e, top] of [[-.24, .86], [.02, 1.02], [.25, .8]]) { x.beginPath(); x.moveTo(X(e * .1), Y(.42)); x.quadraticCurveTo(X(e * .3), Y(.68), X(e), Y(top)); x.stroke(); for (let k = 1; k < 5; k++) { const t = k / 4.4, px = e * .1 * (1 - t) ** 2 + 2 * t * (1 - t) * e * .3 + t * t * e, py = .42 * (1 - t) ** 2 + 2 * t * (1 - t) * .68 + t * t * top, s = k % 2 ? 1 : -1; x.beginPath(); x.moveTo(X(px), Y(py)); x.quadraticCurveTo(X(px + s * .1), Y(py + .02), X(px + s * .12), Y(py + .11)); x.quadraticCurveTo(X(px + s * .01), Y(py + .1), X(px), Y(py)); x.stroke(); } } },
  // 겹겹의 산과 낮은 해
  hill(x, w, h, R) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f3e3cd'); g.addColorStop(.6, '#f6eee0'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#e9b58c'; x.beginPath(); x.arc(w * .66, h * .34, Math.min(w, h) * .12, 0, 7); x.fill();
    ['#d9d3bf', '#bcc2a5', '#98a583', '#748765', '#566a4d'].forEach((c, k) => { const b = h * (.44 + k * .115); x.fillStyle = c; x.beginPath(); x.moveTo(0, h); x.lineTo(0, b); for (let q = 0; q <= 50; q++) x.lineTo(q / 50 * w, b + h * (.075 * Math.sin(q * .13 + k * 2.1) + .035 * Math.sin(q * .31 + k * 4.7))); x.lineTo(w, h); x.fill(); }); },
  // 무지개 모양 아치
  arch(x, w, h) { const r = Math.min(w, h * .8) * .46, cx = w / 2, cy = h * .78; ['#c98f6e', '#e5bf9c', '#a9b28d', '#ecdcc2'].forEach((c, k) => { x.strokeStyle = c; x.lineWidth = r * .17; const q = r * (.9 - k * .215); x.beginPath(); x.moveTo(cx - q, h * .9); x.lineTo(cx - q, cy); x.arc(cx, cy, q, Math.PI, 0); x.lineTo(cx + q, h * .9); x.stroke(); }); x.fillStyle = '#dca57c'; x.beginPath(); x.arc(cx + r * .62, h * .17, r * .16, 0, 7); x.fill(); },
  // 두껍게 바른 물감 결
  canvas(x, w, h, R) { x.fillStyle = '#dccdb2'; x.fillRect(0, 0, w, h); for (let b = 0; b < 15; b++) for (let k = 0; k < 9; k++) { const c = k < 2 ? 'rgba(255,252,243,.75)' : k > 6 ? 'rgba(128,104,72,.5)' : 'rgba(214,196,168,.55)'; x.strokeStyle = c; x.lineWidth = h * .006; x.beginPath(); for (let q = 0; q <= 40; q++) { const t = q / 40, y = h * ((b + k / 9) / 14 - .03 + .055 * Math.sin(t * 4.2 + b * .32) + .02 * Math.sin(t * 9 + b)); q ? x.lineTo(t * w, y) : x.moveTo(t * w, y); } x.stroke(); }
    x.fillStyle = 'rgba(112,128,86,.72)'; x.beginPath(); x.arc(w * .63, h * .37, Math.min(w, h) * .17, 0, 7); x.fill(); },
  bunny(x, w, h) { const u = Math.min(w, h), X = v => w / 2 + v * u, Y = v => h / 2 + v * u, e = (a, b, rx, ry, c, r = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(X(a), Y(b), rx * u, ry * u, r, 0, 7); x.fill(); }; e(0, .1, .42, .36, '#e7ead8'); for (const s of [-1, 1]) { e(s * .1, -.24, .062, .19, '#f9f3e8', s * .12); e(s * .1, -.23, .03, .13, '#edc4b6', s * .12); } e(0, .24, .2, .2, '#f9f3e8'); e(0, .02, .19, .17, '#fbf6ec'); for (const s of [-1, 1]) { e(s * .075, .01, .016, .02, '#4b423a'); e(s * .115, .06, .03, .019, '#f0c6b8'); } e(0, .05, .016, .011, '#c98f7c'); e(0, .17, .055, .03, '#a9b28d'); },
  balloon(x, w, h) { const u = Math.min(w, h), X = v => w / 2 + v * u, Y = v => h / 2 + v * u; x.fillStyle = '#eef0e2'; for (const [a, b, r] of [[-.28, .22, .09], [-.18, .19, .12], [-.06, .23, .08], [.24, -.26, .07], [.33, -.24, .09]]) { x.beginPath(); x.arc(X(a), Y(b), r * u, 0, 7); x.fill(); } ['#dca57c', '#f4e5cc', '#a9b28d', '#f4e5cc', '#dca57c'].forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.ellipse(X(0), Y(-.1), u * (.26 - 0), u * .28, 0, 0, 7); x.save(); x.clip(); x.fillRect(X(-.26 + k * .104), Y(-.4), u * .106, u * .6); x.restore(); }); x.strokeStyle = '#8a7658'; x.lineWidth = u * .009; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(X(s * .12), Y(.145)); x.lineTo(X(s * .055), Y(.28)); x.stroke(); } x.fillStyle = '#c39a68'; x.fillRect(X(-.065), Y(.28), u * .13, u * .09); }
};
function artTex(k, w, h) {
  const q = Math.round(Math.log2(w / h) * 4) / 4, key = k + q; if (artTexs[key]) return artTexs[key]; const r = 2 ** q, W = Math.round(512 * Math.min(1, r)), Hh = Math.round(512 * Math.min(1, 1 / r)); let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  return artTexs[key] = canvasTex(W, Hh, x => {
    const u = Math.min(W, Hh), m = ART_MAT[k] * u, iw = W - 2 * m, ih = Hh - 2 * m; x.fillStyle = '#f8f3e9'; x.fillRect(0, 0, W, Hh); x.save(); x.translate(m, m); x.beginPath(); x.rect(0, 0, iw, ih); x.clip(); x.fillStyle = '#f3ecdf'; x.fillRect(0, 0, iw, ih); ART_DRAW[k](x, iw, ih, R); x.restore();
    for (let i = 0; i < 2600; i++) { x.fillStyle = i % 2 ? `rgba(255,255,255,${R() * .12})` : `rgba(96,78,52,${R() * .07})`; x.fillRect(R() * W, R() * Hh, 1.5, 1.5); }   // 종이 결
    if (m) { x.strokeStyle = 'rgba(120,104,80,.35)'; x.lineWidth = 1.2; x.strokeRect(m, m, iw, ih); x.strokeStyle = 'rgba(255,255,255,.9)'; x.strokeRect(m - 1.6, m - 1.6, iw + 3.2, ih + 3.2); }
    if (k !== 'canvas') for (const [a, b, c, d2] of [[0, 0, 0, u * .05], [0, 0, u * .035, 0]]) { const g = x.createLinearGradient(a, b, c, d2); g.addColorStop(0, 'rgba(70,54,34,.34)'); g.addColorStop(1, 'rgba(70,54,34,0)'); x.fillStyle = g; x.fillRect(0, 0, W, Hh); } });   // 틀이 드리운 그늘
}
function artFrameMat(k) { return artMats[k] || (artMats[k] = k === 'ink' ? new THREE.MeshStandardMaterial({ color: new THREE.Color(0x33312e).convertSRGBToLinear(), roughness: .45, envMapIntensity: .5 }) : k === 'white' ? new THREE.MeshStandardMaterial({ color: new THREE.Color(0xf6f2ea).convertSRGBToLinear(), roughness: .5, envMapIntensity: .4 }) : new THREE.MeshStandardMaterial({ color: new THREE.Color(k === 'walnut' ? 0x94694a : 0xd2aa78).convertSRGBToLinear(), map: kitTex('oak', 1), roughness: .5, envMapIntensity: .5 })); }
// 틀 하나: 모서리를 살짝 깎은 테두리 + 안으로 들어간 그림. (x0, y0)은 그림 가운데
function artOne(g, k, w, h, d, x0, y0, col) {
  const pm = artMats['p' + k + Math.round(Math.log2(w / h) * 4)] || (artMats['p' + k + Math.round(Math.log2(w / h) * 4)] = new THREE.MeshStandardMaterial({ map: artTex(k, w, h), roughness: k === 'canvas' ? .95 : .7, envMapIntensity: .3 })), put = (o, z) => { o.position.set(x0, y0, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  if (k === 'canvas') { const edge = artMats.edge || (artMats.edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xe6dccb).convertSRGBToLinear(), roughness: .95, envMapIntensity: .2 })); put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d - .002), edge), -.001); put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), pm), d / 2 + .0005).castShadow = false; return; }
  const t = Math.min(.022, Math.min(w, h) * .07), b = .0025, s = new THREE.Shape(), q = new THREE.Path(), R = (p, a, c) => { p.moveTo(-a, -c); p.lineTo(a, -c); p.lineTo(a, c); p.lineTo(-a, c); p.closePath(); };
  R(s, w / 2 - b, h / 2 - b); R(q, w / 2 - t, h / 2 - t); s.holes.push(q); let m = artFrameMat(ART_FRAME[k] || 'oak'); if (col) { m = m.clone(); m.color.copy(col); }
  put(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: Math.max(.006, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1 }), m), -d / 2 + b); put(new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * t + .004, h - 2 * t + .004), pm), d / 2 - .012).castShadow = false;
}
function artHang(g, a, w, h, d, col, own) {   // 세트는 정해진 가로 안에 나눠 걸어요. own: 내 가구는 걸림 표시(빨강)를 따로 받게 재질을 나눠요
  if (own) { artHang(g, a, w, h, d, col); g.traverse(o => { if (o.isMesh) o.material = o.material.clone(); }); return; }
  const y = h / 2 + .25; if (a !== 'set' && a !== 'kid') return artOne(g, a, w, h, d, 0, y, col);
  const L = a === 'set' ? ['leaf', 'arch', 'line'] : ['bunny', 'balloon'], gap = w * .055, fw = (w - gap * (L.length - 1)) / L.length; L.forEach((k, i) => artOne(g, k, fw, h, d, -w / 2 + fw / 2 + i * (fw + gap), y, col));
}
// ---------- 가구 모델 묶음 (models/kit.bin) ----------
// 직접 만든 모델(tools/models/kit.py)을 한 파일로 받아요. 못 받으면 아래 코드로 그리는 예전 모양을 그대로 써요.
let KIT = null, kit2On = false, kitWait = true;   // kitWait: 모델을 기다리는 동안 예시 가구를 그리지 않아요 (모양이 바뀌며 깜빡이지 않게)
const KIT_TEX = {}, kitMats = new Map();
function kitTex(n, rep) {   // 그림을 캔버스에 옮겨 써요: 오기 전엔 밝은 단색이고, 실사 사진으로 넘길 때도 빠지지 않아요
  if (KIT_TEX[n]) return KIT_TEX[n];
  const t = KIT_TEX[n] = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#e0e0e0'; x.fillRect(0, 0, w, h); }, [rep, rep]), im = new Image();
  im.onload = () => { t.image.getContext('2d').drawImage(im, 0, 0, 512, 512); t.needsUpdate = true; }; im.src = 'models/' + n + '.jpg'; return t;
}
// 천 질감: 밝기 그림과 요철(노멀) 그림 한 벌. size = 그림 한 장이 덮는 폭(m) — tools/models/tex.py가 만들어요
const CLOTH = { linen: [.2, .9], loop: [.5, 1.1], knit: [.42, 1.5] };
function checkTex(b) {   // 깅엄 체크 (그림 한 장 = 20cm, 체크 4칸): 초록, b면 베이지
  const k = b ? 'checkb' : 'check'; return KIT_TEX[k] || (KIT_TEX[k] = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#fbf6ec'; x.fillRect(0, 0, w, h); const q = w / 8; x.fillStyle = b ? 'rgba(205,170,135,.42)' : 'rgba(126,132,106,.52)'; for (let i = 0; i < 8; i += 2) { x.fillRect(i * q, 0, q, h); x.fillRect(0, i * q, w, q); } for (let i = 0; i < h; i += 2) { x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(0, i, w, 1); x.fillRect(i, 0, 1, h); } }, b ? [4, 4] : [3.4, 3.4]));
}
function clothTex(n, bump) {
  const key = n + (bump ? '-n' : ''); if (KIT_TEX[key]) return KIT_TEX[key];
  const r = 1 / CLOTH[n][0], t = KIT_TEX[key] = canvasTex(512, 512, (x, w, h) => { x.fillStyle = bump ? '#8080ff' : '#dbdbdb'; x.fillRect(0, 0, w, h); }, [r, r]), im = new Image(); if (bump) t.encoding = THREE.LinearEncoding;
  im.onload = () => { t.image.getContext('2d').drawImage(im, 0, 0, 512, 512); t.needsUpdate = true; }; im.src = 'models/' + key + '.webp?v=3'; return t;
}
// gzip 풀기: 브라우저에 있는 기능을 쓰고, 없는 옛 브라우저(iOS 16.3 이하)에서는 직접 풀어요
async function unzip(ab) {
  const s = new Uint8Array(ab); if (s[0] !== 31 || s[1] !== 139) return ab;
  if (typeof DecompressionStream !== 'undefined') return new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return inflate(s).buffer;
}
function inflate(s) {   // RFC 1951. 이름 없이 묶은 gzip(머리글 10바이트)만 다뤄요
  const n = new DataView(s.buffer, s.byteOffset).getUint32(s.length - 4, true), out = new Uint8Array(n); let p = 10, b = 0, k = 0, o = 0, last;
  const bits = c => { while (k < c) { b |= s[p++] << k; k += 8; } const v = b & ((1 << c) - 1); b >>>= c; k -= c; return v; };
  const tree = L => { const c = new Uint16Array(16), at = new Uint16Array(16), sym = new Uint16Array(L.length); L.forEach(l => c[l]++); c[0] = 0; for (let i = 1; i < 16; i++) at[i] = at[i - 1] + c[i - 1]; L.forEach((l, i) => { if (l) sym[at[l]++] = i; }); return { c, sym }; };
  const read = t => { let code = 0, first = 0, i = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.c[l]; if (code - c < first) return t.sym[i + code - first]; i += c; first = (first + c) << 1; code <<= 1; } throw new Error('inflate'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  do {
    last = bits(1); const type = bits(2); let lt, dt;
    if (!type) { b = k = 0; const len = s[p] | s[p + 1] << 8; p += 4; out.set(s.subarray(p, p + len), o); p += len; o += len; continue; }
    if (type === 1) { lt = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = tree(Array(30).fill(5)); }
    else { const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = Array(19).fill(0), L = []; for (let i = 0; i < hc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const ct = tree(cl);
      while (L.length < hl + hd) { const v = read(ct); if (v < 16) L.push(v); else { const q = v === 16 ? L[L.length - 1] : 0; let r = v === 16 ? 3 + bits(2) : v === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) L.push(q); } } lt = tree(L.slice(0, hl)); dt = tree(L.slice(hl)); }
    for (;;) { const v = read(lt); if (v < 256) out[o++] = v; else if (v === 256) break; else { let len = LB[v - 257] + bits(LX[v - 257]); const d = read(dt), dist = DB[d] + bits(d < 4 ? 0 : (d >> 1) - 1); while (len--) { out[o] = out[o - dist]; o++; } } }
  } while (!last);
  return out;
}
function kitParse(ab) {
  const dv = new DataView(ab), n = dv.getUint32(4, true); if (dv.getUint32(0, false) !== 0x4d534b31) throw new Error('kit');
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), b = 8 + n, out = {};
  const F = (src, k, sq) => { const a = new Float32Array(src.length); for (let i = 0; i < a.length; i++) { const v = src[i] * k; a[i] = sq ? v * v : v; } return a; };
  for (const name in head) out[name] = { n: name, d: head[name].d, parts: head[name].p.map(([role, nv, ni, s, oP, oN, oU, oC, oI]) => { const g = new THREE.BufferGeometry(), at = (k, a, c) => g.setAttribute(k, new THREE.BufferAttribute(a, c));
    at('position', F(new Int16Array(ab, b + oP, nv * 3), s / 32767), 3); at('normal', F(new Int8Array(ab, b + oN, nv * 3), 1 / 127), 3); at('uv', oU < 0 ? new Float32Array(nv * 2) : F(new Int16Array(ab, b + oU, nv * 2), 1 / 4095), 2); at('color', F(new Uint8Array(ab, b + oC, nv * 3), 1 / 255, true), 3);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(ab, b + oI, ni), 1)); return { role, g }; }) };
  return out;
}
// 부품 재질: T로 시작하면 이용자가 고른 색을 입히고, 나머지는 모델에 들어 있는 색을 그대로 써요
const CLOTH_OF = r => r === 'Trug' ? 'loop' : r === 'knit' ? 'knit' : /fab$/.test(r) ? 'linen' : '';
function kitMat(role, tint, share) {
  const key = role + (tint ? tint.getHex() : ''); if (share && kitMats.has(key)) return kitMats.get(key);
  if (role === 'hole') return HOLE;
  const o = { vertexColors: true, roughness: .85, envMapIntensity: .35 };
  if (/wood$/.test(role) || role === 'Tfront') Object.assign(o, { map: kitTex('oak', 1), roughness: .56, envMapIntensity: .5 });
  else if (CLOTH_OF(role)) { const c = CLOTH_OF(role), k = CLOTH[c][1]; Object.assign(o, { map: clothTex(c), normalMap: clothTex(c, true), normalScale: new THREE.Vector2(k, k), roughness: .97, envMapIntensity: .22 }); }
  else if (/^check/.test(role)) Object.assign(o, { map: checkTex(role === 'checkb'), normalMap: clothTex('linen', true), normalScale: new THREE.Vector2(.7, .7), roughness: .97, envMapIntensity: .22 });
  else if (role === 'glass') Object.assign(o, { vertexColors: false, color: 0xe9f3ef, roughness: .04, metalness: .1, envMapIntensity: 1.6, transparent: true, opacity: .3, depthWrite: false });
  else if (role === 'gloss' || role === 'Tgloss') Object.assign(o, { roughness: .28, envMapIntensity: .7 });
  else if (role === 'bowl') Object.assign(o, { roughness: .3, metalness: .55, envMapIntensity: 1.1, side: THREE.DoubleSide });
  else if (role === 'metal') Object.assign(o, { roughness: .32, metalness: .75, envMapIntensity: 1 });
  else if (/^leaf/.test(role)) Object.assign(o, { roughness: .62, side: THREE.DoubleSide });
  else if (role === 'glow') Object.assign(o, { emissive: 0xfaead2, emissiveIntensity: .93, toneMapped: false }   /* 색 보정을 거치면 회색으로 죽어서, 켜진 갓은 그대로 보여요 */);
  else if (role === 'screen') Object.assign(o, { map: TV_TEX, emissive: 0xffffff, emissiveMap: TV_TEX, emissiveIntensity: .55, roughness: .25 });
  const m = new THREE.MeshStandardMaterial(o); if (CLOTH_OF(role)) m.userData.cloth = true; if (role === 'glow') { m.userData.glow = true; m.color.multiplyScalar(.04); } if (tint) m.color.copy(tint); if (/^T/.test(role) && o.map) m.color.multiplyScalar(1.12); if (/^leaf/.test(role) && !tint) m.color.setRGB(1.13, 1.03, .85); else if (role === 'matte') m.color.multiplyScalar(.86); else if (role === 'fab' || role === 'knit') m.color.setRGB(1.06, 1.03, 1.07);   // 질감 때문에 어두워진 만큼 되돌려요
  if (share) kitMats.set(key, m); return m;
}
// 종류와 크기에 맞는 모델 이름. 원래 크기와 비율이 너무 다르면(늘어나 이상해 보이면) 쓰지 않아요
function kitPick(t, w, d, h) {
  if (t.m === 'art' || t.v) return null;   // 액자는 크기에 맞춰 그때그때 만들어요. 직접 만들기도 비율이 맞으면 같은 모델을 써요
  if (t.k) return KIT && KIT[t === FTYPES.playmat ? 'playmat' : t.kit || t.m] || null;   // 새 모델은 비율이 달라도 그대로 늘려 써요
  const m = t.m, n = m === 'bed' ? (w >= 1.3 ? 'bed' : 'bedS') : m === 'sofa' ? (w < 1.25 ? 'sofa1' : w < 1.85 ? 'sofa2' : 'sofa3') : m === 'drawer' ? (h <= .65 && w >= 1 ? 'tv' : w < .65 ? 'night' : 'drawer')
    : m === 'wardrobe' ? (h > 1.4 ? 'wardrobe' : 'cabinet') : m === 'lamp' ? (h < .8 ? 'lampT' : 'lampF') : m === 'fridge' ? 'fridge2' : m;
  const k = KIT && KIT[n]; if (!k || !k.d[0]) return null; if (m === 'rug') return k;
  const q = [w / k.d[0], h / k.d[2]].concat(m === 'tvset' ? [] : [d / k.d[1]]); return Math.max(...q) / Math.min(...q) > 2 ? null : k;
}
function kitAdd(g, k, sx, sy, sz, y, tint, share) {
  const low = []; if (!k.two) (g.userData.kits = g.userData.kits || []).push({ n: k.n, sx, sy, sz, y, tint, low });   // 화보 사진이 같은 자리에 정밀 모델을 끼울 수 있게 적어 둬요
  k.parts.forEach(({ role, g: geo }) => { const tr = /^T/.test(role) || (role === 'leafm' && tint.leaf), m = new THREE.Mesh(geo, kitMat(role, tr ? (role === 'leafm' ? tint.leaf : role === 'Trug' ? tint.rug : /^Tw|^Tfr/.test(role) ? tint.wood : tint.main) : null, share));
    m.scale.set(sx, sy, sz); m.position.y = y; m.castShadow = role !== 'glow' && role !== 'Trug' && role !== 'glass'; m.receiveShadow = true; g.add(m); low.push(m); });
}
function kitFurn(g, f, t, w, d, h, col) {
  const k = kitPick(t, w, d, h); if (!k) return false;
  const oak = ['table', 'round', 'coffee', 'chair', 'desk'].includes(t.m) && !f.color ? new THREE.Color(0xc49c6c).convertSRGBToLinear() : col;
  kitAdd(g, k, w / k.d[0], t.m === 'rug' ? (t.k ? Math.max(h, .018) / k.d[2] : Math.max(1, h / k.d[2])) : h / k.d[2], d / k.d[1], 0, { main: col, wood: oak, rug: f.color || t.k ? col : new THREE.Color(0xeadbc5).convertSRGBToLinear(), leaf: f.color && t.m === 'xtree' ? new THREE.Color(Math.min(3, col.r / .045), Math.min(3, col.g / .13), Math.min(3, col.b / .05)) : null }, f.id == null);
  return true;
}
function buildFurn(f) {
  const g = new THREE.Group(), w = f.w / 100, d = f.d / 100, h = f.h / 100, t = FTYPES[f.type] || FTYPES.box, col = (f.color ? new THREE.Color(f.color) : new THREE.Color(defCol(t))).convertSRGBToLinear();   // 고른 색(화면 색) 그대로 보이게
  const fabModel = ['bed','lowbed','bunk','crib','sofa','lsofa','recliner','petbed'].includes(t.m);   // 천 질감은 패브릭 가구에만
  const main = new THREE.MeshStandardMaterial(fabModel ? { color: col, roughness: .92, map: FAB_TEX, bumpMap: FAB_TEX, bumpScale: .5, envMapIntensity: .25 } : { color: col, roughness: .55, envMapIntensity: .5 }), dark = new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: .7 }), soft = new THREE.MeshStandardMaterial({ color: 0xfbfaf7, roughness: .95, map: FAB_TEX, bumpMap: FAB_TEX, bumpScale: .7, envMapIntensity: .25 }), metal = M.handle.clone();
  const woodM = new THREE.MeshStandardMaterial({ color: f.color ? col : new THREE.Color(0xa97c50).convertSRGBToLinear(), roughness: .55, map: kitTex('oak', 1), envMapIntensity: .45 }); // 원목은 분류색(초록 등)이 아니라 나무색으로
  const appl = new THREE.MeshPhysicalMaterial({ color: col, roughness: .24, metalness: .08, clearcoat: .5, clearcoatRoughness: .35, envMapIntensity: .85 });   // 가전: 질감 없이 매끈하게
  const accent = new THREE.MeshStandardMaterial({ color: 0xc47b58, roughness: .9, map: FAB_TEX });
  const accent2 = new THREE.MeshStandardMaterial({ color: 0x8a9a7b, roughness: .9, map: FAB_TEX });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x2c3338, roughness: .1, metalness: .3, transparent: true, opacity: .8 });
  const legs = (top, inset = .04, s = .04, mat = dark) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fmesh(g, s, top, s, a * (w / 2 - inset), top / 2, b * (d / 2 - inset), mat); };
  const line = (x, y, z, lw, lh) => fmesh(g, lw, lh, .006, x, y, z, dark);
  const handleV = (x, y, len = .18) => fmesh(g, .015, len, .02, x, y, d / 2 + .012, metal);
  const handleH = (x, y, len = .14) => fmesh(g, len, .015, .02, x, y, d / 2 + .012, metal);
  // 절차 모델 디테일: 같은 색의 명암 변형·이음새(파이핑)·테이퍼 다리로 박스 느낌을 줄여요.
  // 모든 부품은 가구 외형(w×d×h) 안에 넣어 치수·충돌 판정은 그대로예요.
  const shade = (mat, dl, rough) => { const m = mat.clone(); m.color = mat.color.clone().convertLinearToSRGB(); m.color.offsetHSL(0, 0, dl); m.color.convertSRGBToLinear(); if (rough != null) m.roughness = rough; return m; }; // 선형 색에 offsetHSL을 바로 쓰면 초록이 주황으로 틀어져요
  const mainD = shade(main, -.055), mainL = shade(main, .045), seamM = shade(main, -.16, .95), woodD = shade(woodM, -.07, .42);
  const pipeX = (len, x, y, z, mat = seamM, r = .006) => { const m = fcyl(g, r, r, len, x, y, z, mat, 8); m.rotation.z = Math.PI / 2; return m; };
  const pipeZ = (len, x, y, z, mat = seamM, r = .006) => { const m = fcyl(g, r, r, len, x, y, z, mat, 8); m.rotation.x = Math.PI / 2; return m; };
  const pipeY = (len, x, y, z, mat = seamM, r = .006) => fcyl(g, r, r, len, x, y, z, mat, 8);
  // 아래로 갈수록 가늘어지고 살짝 벌어지는 원목 다리 (모던 가구 느낌)
  const taperLegs = (top, inset = .07, mat = woodD) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = fcyl(g, .024, .013, top, a * (w / 2 - inset), top / 2, b * (d / 2 - inset), mat, 12);
    leg.rotation.z = -a * .06; leg.rotation.x = b * .06; } };
  // 상판 베벨: 넓은 판 아래 좁은 판을 겹쳐 모서리가 얇아 보이게
  const bevelTop = (tw, td, y, th, mat = woodM) => { fmesh(g, tw, th * .55, td, 0, y - th * .275, 0, mat); fmesh(g, tw - .05, th * .45, td - .05, 0, y - th * .775, 0, shade(mat, -.04)); };
  const bedBody = (fh, withHead) => {
    const mt = Math.min(.25, Math.max(.12, h * .3)), hb = withHead ? Math.min(.09, d * .1) : 0, legH = Math.min(.09, fh * .35);
    taperLegs(legH, .08, woodD);
    fmesh(g, w, fh - legH, d, 0, legH + (fh - legH) / 2, 0, main);                       // 프레임
    fmesh(g, w - .02, .025, d - .02, 0, fh - .012, 0, mainD);                            // 프레임 상단 그림자선
    [-1, 1].forEach(k => fmesh(g, .018, fh - legH - .04, d - .1, k * (w / 2 - .009), legH + (fh - legH) / 2, 0, mainD)); // 옆판 결
    const mz = hb / 2, md = d - hb - .05;
    fcush(g, w - .05, mt, md, 0, fh + mt / 2, mz, soft);                                 // 매트리스(둥근 모서리)
    pipeX(w - .08, 0, fh + mt - .015, mz + md / 2 - .02, shade(soft, -.14), .007);       // 매트리스 파이핑
    [-1, 1].forEach(k => pipeZ(md - .06, k * (w / 2 - .045), fh + mt - .015, mz, shade(soft, -.14), .007));
    if (withHead) { const hh = h - fh; fmesh(g, w, h, hb, 0, h / 2, -d / 2 + hb / 2, mainD);
      const np2 = Math.max(2, Math.round(w / .42)), pw2 = (w - .06) / np2;              // 패딩 헤드보드 패널+세로 이음새
      for (let k = 0; k < np2; k++) { const cx = -w / 2 + .03 + pw2 * (k + .5);
        fcush(g, pw2 - .018, hh - .04, .055, cx, fh + hh / 2, -d / 2 + hb + .012, main);
        if (k) pipeY(hh - .08, cx - pw2 / 2, fh + hh / 2, -d / 2 + hb + .035, seamM, .005); } }
    const pw = w > 1.2 ? w * .38 : w * .72, np = w > 1.2 ? 2 : 1;
    for (let k = 0; k < np; k++) { const px = np === 1 ? 0 : (k ? 1 : -1) * w * .24, py = fh + mt + .04, pz = -d / 2 + hb + .27;
      const pil = fcush(g, pw, .14, Math.min(.44, d * .22), px, py, pz, soft); pil.rotation.x = -.14;
      const fl = fcush(g, pw + .035, .035, Math.min(.47, d * .235), px, py - .045, pz + .01, shade(soft, -.05)); fl.rotation.x = -.14; } // 베개 플랜지
    const duvet = new THREE.MeshStandardMaterial({ color: 0xe9e2d4, roughness: .98, map: FAB_TEX, bumpMap: FAB_TEX, bumpScale: .9, envMapIntensity: .22 });
    fcush(g, w - .02, .1, d * .58, 0, Math.min(fh + mt + .045, h - .055), d * .17, duvet);                   // 이불
    fcush(g, w - .04, .055, d * .17, 0, Math.min(fh + mt + .085, h - .03), -d * .055, shade(duvet, .03));   // 이불 접힌 단
    for (let k = 1; k < 4; k++) pipeZ(d * .5, -w / 2 + w * k / 4, fh + mt + .092, d * .18, shade(duvet, -.12), .005); // 이불 퀼팅선
    const thr = fcush(g, w - .04, .04, d * .15, 0, Math.min(fh + mt + .085, h - .025), d * .37, accent2); thr.rotation.y = .012; // 발치 스로우
    for (let k = 0; k < 9; k++) pipeZ(.045, -w / 2 + .08 + (w - .16) * k / 8, fh + mt + .07, d * .37 + d * .075 - .01, shade(accent2, -.12), .004); // 스로우 술
  };
  if (t.v && window.MJLamps) g.add(MJLamps.furn(THREE, t.v, w, d, h, f.color ? col : null)); else if (t.m === 'fx') fxFurn(g, f, t.kind); else if (!kitFurn(g, f, t, w, d, h, col)) switch (t.m) {
    case 'bed': bedBody(Math.min(.3, h * .35), true); break;
    case 'lowbed': bedBody(Math.max(.05, h - .25), false); break;
    case 'bunk': { const pf = h * .55; [-1, 1].forEach(a => [-1, 1].forEach(b => fmesh(g, .06, h, .06, a * (w / 2 - .03), h / 2, b * (d / 2 - .03), main)));
      fmesh(g, w, .12, d, 0, .25, 0, main); fmesh(g, w - .08, .15, d - .08, 0, .38, 0, soft); fmesh(g, w, .12, d, 0, pf, 0, main); fmesh(g, w - .08, .15, d - .08, 0, pf + .13, 0, soft);
      fmesh(g, w, .05, .03, 0, h - .05, d / 2 - .02, main); for (let k = 1; k < 5; k++) fmesh(g, .3, .03, .03, w / 2 - .2, pf * k / 5, d / 2 + .02, main); break; }
    case 'crib': fmesh(g, w, .1, d, 0, .3, 0, main); fmesh(g, w - .04, .1, d - .04, 0, .4, 0, soft); for (const [a, b, L, isX] of [[0, -1, w, 1], [0, 1, w, 1], [-1, 0, d, 0], [1, 0, d, 0]]) {
        fmesh(g, isX ? L : .03, .04, isX ? .03 : L, a * (w / 2 - .015), h - .02, b * (d / 2 - .015), main); const n = Math.round(L / .08); for (let k = 0; k <= n; k++) { const o = -L / 2 + L * k / n; fmesh(g, .02, h - .3, .02, isX ? o : a * (w / 2 - .015), .3 + (h - .3) / 2, isX ? b * (d / 2 - .015) : o, main); } }
      legs(.3, .03, .04, main); break;
    case 'vanity': { const th = .03, top = Math.min(.75, h); fmesh(g, w, th, d, 0, top - th / 2, 0, main); legs(top - th, .03, .04, main);
      fmesh(g, w * .3, .18, d - .04, w * .32, top - .12, 0, main); handleH(w * .32, top - .12, .08);
      if (h > top + .1) { fmesh(g, w * .6, h - top - .05, .03, 0, top + (h - top) / 2, -d / 2 + .03, main); fmesh(g, w * .55, h - top - .1, .01, 0, top + (h - top) / 2, -d / 2 + .05, M.mirror); } break; }
    case 'sofa': { const sh = Math.min(.45, h * .5), arm = Math.min(.2, w * .12), bd = Math.min(.25, d * .3), ah = Math.min(h, sh + .2), legH = .09;
      taperLegs(legH, .08, woodD);
      fcush(g, w, sh * .55, d, 0, legH + sh * .275, 0, main);                            // 베이스(둥근 모서리)
      pipeX(w - arm * 2 - .04, 0, legH + sh * .55 - .01, d / 2 - .012, seamM, .006);     // 베이스 앞 이음새
      fcush(g, w, h - legH, bd, 0, legH + (h - legH) / 2, -d / 2 + bd / 2, main);        // 등받이 프레임(둥근 모서리)
      [-1, 1].forEach(k => { fcush(g, arm, ah - legH, d, k * (w / 2 - arm / 2), legH + (ah - legH) / 2, 0, main);
        const roll = fcyl(g, arm * .42, arm * .42, d - .04, k * (w / 2 - arm / 2), ah, 0, mainL, 18); roll.rotation.x = Math.PI / 2;
        fcush(g, arm - .03, ah - legH - .16, .035, k * (w / 2 - arm / 2), legH + (ah - legH) / 2 - .02, d / 2 - .018, mainD); // 팔걸이 앞 패널
        pipeZ(d - .1, k * (w / 2 - .012), ah - .045, 0, seamM, .005); });                // 팔걸이 옆 파이핑
      const iw = w - arm * 2, n = Math.max(1, Math.round(iw / .62)), cw = iw / n;
      for (let k = 0; k < n; k++) { const cx = -iw / 2 + cw * (k + .5);
        fcush(g, cw - .018, sh * .46, d - bd - .02, cx, legH + sh * .76, bd / 2 + .01, mainL);   // 좌석 쿠션
        pipeX(cw - .07, cx, legH + sh * .97, d / 2 - .035, seamM, .006);                 // 좌석 앞 파이핑
        if (k) pipeZ(d - bd - .12, cx - cw / 2, legH + sh * .95, bd / 2 + .01, seamM, .005); // 쿠션 사이 이음새
        const bc = fcush(g, cw - .018, h - sh - .02, .17, cx, sh + (h - sh) / 2 + .005, -d / 2 + bd + .055, mainL); bc.rotation.x = -.12; // 등 쿠션(기울기)
        const bp = pipeX(cw - .08, cx, h - .035, -d / 2 + bd + .075, seamM, .006); bp.rotation.x = -.12; }
      if (w >= 1.4) { const p1 = fcush(g, .38, .38, .14, -iw / 2 + .24, sh + .22, -d / 2 + bd + .17, accent); p1.rotation.set(-.18, .15, .08);
        pipeX(.3, -iw / 2 + .24, sh + .39, -d / 2 + bd + .235, shade(accent, -.15), .005);
        const p2 = fcush(g, .36, .36, .14, iw / 2 - .23, sh + .21, -d / 2 + bd + .17, accent2); p2.rotation.set(-.18, -.12, -.06); }
      break; }
    case 'lsofa': { const sh = Math.min(.45, h * .5), bd = .25, sd = Math.min(.95, d * .6), arm = .18, legH = .09;
      const lcw = Math.min(.95, w * .4); [[-w / 2 + .08, -d / 2 + .08], [w / 2 - .08, -d / 2 + .08], [-w / 2 + .08, -d / 2 + sd - .08], [w / 2 - .08, d / 2 - .08], [w / 2 - lcw + .08, d / 2 - .08]].forEach(([x, z]) => fcyl(g, .024, .013, legH, x, legH / 2, z, woodD, 12));   // ㄱ자라서 비어 있는 모서리에는 다리를 두지 않아요
      fmesh(g, w, sh - legH, sd, 0, legH + (sh - legH) / 2, -d / 2 + sd / 2, main);
      fmesh(g, w, h - legH, bd, 0, legH + (h - legH) / 2, -d / 2 + bd / 2, main);
      const cw = Math.min(.95, w * .4);
      fmesh(g, cw, sh - legH, d - sd, w / 2 - cw / 2, legH + (sh - legH) / 2, d / 2 - (d - sd) / 2, main); // 카우치 부분
      fmesh(g, arm, sh + .2 - legH, sd, -w / 2 + arm / 2, legH + (sh + .2 - legH) / 2, -d / 2 + sd / 2, main);
      fmesh(g, arm, sh + .2 - legH, d, w / 2 - arm / 2, legH + (sh + .2 - legH) / 2, 0, main);
      [-1, 1].forEach(k => { const roll = fcyl(g, arm * .42, arm * .42, (k < 0 ? sd : d) - .04, k * (w / 2 - arm / 2), sh + .2, k < 0 ? -d / 2 + sd / 2 : 0, mainL, 18); roll.rotation.x = Math.PI / 2; });
      const iw = w - arm * 2, n = Math.max(2, Math.round(iw / .62)), cwid = iw / n;
      for (let k = 0; k < n; k++) { const cx = -iw / 2 + cwid * (k + .5);
        fcush(g, cwid - .018, .17, sd - bd - .02, cx, sh + .045, -d / 2 + bd + (sd - bd) / 2, mainL);
        const bc = fcush(g, cwid - .018, h - sh - .02, .17, cx, sh + (h - sh) / 2 + .005, -d / 2 + bd + .055, mainL); bc.rotation.x = -.12;
        if (k) pipeZ(sd - bd - .12, cx - cwid / 2, sh + .12, -d / 2 + bd + (sd - bd) / 2, seamM, .005); }
      fcush(g, cw - arm - .02, .17, d - sd - .02, w / 2 - arm - (cw - arm) / 2, sh + .045, d / 2 - (d - sd) / 2, mainL); // 카우치 쿠션
      pipeX(cw - arm - .08, w / 2 - arm - (cw - arm) / 2, sh + .12, d / 2 - .035, seamM, .006);
      if (w >= 1.6) { const p1 = fcush(g, .36, .36, .14, -iw / 2 + .23, sh + .22, -d / 2 + bd + .17, accent); p1.rotation.set(-.18, .14, .07); }
      break; }
    case 'ldesk': case 'lbox': { const [p1, p2] = partsOf(f).map(q => q.map(v => v / 1000)), tk = t.m === 'ldesk' ? .03 : h;
      [p1, p2].forEach(q => fmesh(g, q[2] - q[0], tk, q[3] - q[1], (q[0] + q[2]) / 2, h - tk / 2, (q[1] + q[3]) / 2, main));
      if (t.m === 'ldesk') [[p1[0] + .03, p1[1] + .03], [p1[0] + .03, p1[3] - .03], [p1[2] - .03, p1[1] + .03], [p2[0] + .03, p2[3] - .03], [p2[2] - .03, p2[3] - .03]].forEach(([x, z]) => fmesh(g, .04, h - .03, .04, x, (h - .03) / 2, z, dark));
      break; }
    case 'coffee': { const top = fcyl(g, .5, .5, .025, 0, h - .013, 0, new THREE.MeshPhysicalMaterial({ color: 0xdfe9e6, roughness: .08, metalness: 0, transparent: true, opacity: .55 }), 40); top.scale.set(w, 1, d); fmesh(g, .22, .025, .16, -w * .22, h + .013, 0, accent); fcyl(g, .045, .06, .14, w * .26, h + .07, 0, accent2, 16); fmesh(g, w - .08, .02, d - .08, 0, h * .3, 0, main); legs(h - .04, .04, .04, main); break; }
    case 'tvset': { const sw = w, sh = Math.min(h - .1, sw * .58); fmesh(g, sw, sh, .05, 0, h - sh / 2, 0, new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: .3 }));
      fmesh(g, sw - .02, sh - .02, .002, 0, h - sh / 2, .026, new THREE.MeshStandardMaterial({ map: TV_TEX, emissive: 0xffffff, emissiveMap: TV_TEX, emissiveIntensity: .55, roughness: .25 }));
      fmesh(g, .08, h - sh, .05, 0, (h - sh) / 2, 0, dark); fmesh(g, Math.min(.5, sw * .4), .02, d, 0, .01, 0, dark); break; }
    case 'rug': fmesh(g, w, Math.max(h, .01), d, 0, Math.max(h, .01) / 2, 0, new THREE.MeshStandardMaterial({ color: f.color ? col : 0xffffff, roughness: 1, map: RUG_TEX })); break; // 기본 러그는 무늬 색 그대로 (어두운 기본색을 곱하면 검게 보여요)
    case 'recliner': { fmesh(g, w, .45, d * .55, 0, .225, -d * .1, main); fmesh(g, w, h, .3, 0, h / 2, -d / 2 + .15, main);
      fmesh(g, w * .7, .3, d * .4, 0, .25, d / 2 - d * .2, main); [-1, 1].forEach(k => fmesh(g, .15, .65, d * .55, k * (w / 2 - .075), .325, -d * .1, main)); break; }
    case 'piano': fmesh(g, w, h, d * .55, 0, h / 2, -d / 2 + d * .275, main); fmesh(g, w, .1, d * .45, 0, .72, d / 2 - d * .225, main);
      fmesh(g, w - .1, .015, .16, 0, .78, d / 2 - .1, soft); fmesh(g, .06, .72, d * .45, -w / 2 + .03, .36, d / 2 - d * .225, main); fmesh(g, .06, .72, d * .45, w / 2 - .03, .36, d / 2 - d * .225, main); break;
    case 'lamp': { for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + .5, leg = fcyl(g, .011, .011, h - .18, Math.cos(a) * .13, (h - .18) / 2, Math.sin(a) * .13, metal, 10); leg.rotation.z = Math.cos(a) * .17; leg.rotation.x = -Math.sin(a) * .17; }
      fcyl(g, Math.min(w, d) * .34, Math.min(w, d) * .46, .32, 0, h - .16, 0, new THREE.MeshStandardMaterial({ color: col, roughness: .95, emissive: 0xffc98a, emissiveIntensity: .5, side: THREE.DoubleSide }));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.045, 14, 10), new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffd9a0, emissiveIntensity: 2.2 })); bulb.position.y = h - .2; g.add(bulb); break; }
    case 'plant': fcyl(g, Math.min(w, d) * .3, Math.min(w, d) * .24, Math.min(.4, h * .35), 0, Math.min(.4, h * .35) / 2, 0, new THREE.MeshStandardMaterial({ color: 0xe7e2da, roughness: .8 }));
      { const potH = Math.min(.4, h * .35), greens = [0x5f8a58, 0x6f9a63, 0x4e7a4c, 0x7fae72];
        fcyl(g, .025, .035, h - potH, 0, potH + (h - potH) / 2, 0, new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: .9 }), 10);
        for (let k = 0; k < 16; k++) { const a = k * 2.4, rr = (k % 3) * .13, leaf = new THREE.Mesh(new THREE.SphereGeometry(.5, 12, 9),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(greens[k % 4]).convertSRGBToLinear(), roughness: .95 }));
          leaf.scale.set(w * (.42 + (k % 3) * .1), (h - potH) * .34, d * (.42 + ((k + 1) % 3) * .1));
          leaf.position.set(Math.cos(a) * rr * w, potH + (h - potH) * (.35 + (k % 4) * .17), Math.sin(a) * rr * d);
          leaf.castShadow = true; g.add(leaf); } } break;
    case 'art': artHang(g, t.a || 'form', w, Math.min(h, 1.1), d, f.color ? col : null, f.id != null); break;
    case 'xtree': { // 크리스마스 트리: 원뿔을 층층이 쌓고 별·장식 구슬·조명 점을 달아요. 가로·깊이·높이를 바꾸면 그 크기에 맞춰 다시 만들어져요
      const mn = Math.min(w, d), potH = Math.min(.3, h * .15), y0 = potH * .8, y1 = h * .9;
      const leafBase = f.color ? col : new THREE.Color(0x1e4d2a).convertSRGBToLinear();
      const leafM = [0, .035, -.03].map(dl => { const c2 = leafBase.clone().convertLinearToSRGB(); c2.offsetHSL(0, 0, dl); c2.convertSRGBToLinear(); return new THREE.MeshStandardMaterial({ color: c2, roughness: .95, map: FAB_TEX }); }); // 질감까지 있어야 다른 가구 재질과 섞이지 않아요
      const skirt = fcyl(g, mn * .34, mn * .38, .015, 0, .008, 0, new THREE.MeshStandardMaterial({ color: 0x9e2b25, roughness: .95 }), 32); skirt.scale.z = d / w;
      const pot = fcyl(g, mn * .2, mn * .15, potH, 0, potH / 2, 0, new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: .85 }), 24); pot.scale.z = d / w;
      fcyl(g, mn * .045, mn * .06, y0 + .1, 0, (y0 + .1) / 2, 0, new THREE.MeshStandardMaterial({ color: 0x5d4030, roughness: .95 }), 10);
      const tiers = 4, th = (y1 - y0) * .44, gap = tiers > 1 ? (y1 - y0 - th) / (tiers - 1) : 0, R = i => w * .48 * (1 - i * .2);
      for (let i = 0; i < tiers; i++) { const cone = new THREE.Mesh(new THREE.ConeGeometry(R(i), th, 26), leafM[i % 3]);
        cone.position.y = y0 + th / 2 + i * gap; cone.scale.z = d / w; cone.castShadow = cone.receiveShadow = true; g.add(cone); }
      const rnd = k => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };   // 다시 그려도 장식 자리가 같게
      const ballG = new THREE.SphereGeometry(1, 10, 8);
      const ballM = [0xc0392b, 0xd4a017, 0xe8e8ec, 0x2e5f8a].map(c2 => new THREE.MeshStandardMaterial({ color: c2, roughness: .25, metalness: .55 }));
      const os = Math.max(.014, Math.min(.032, mn * .036));
      for (let i = 0; i < tiers; i++) for (let k = 0; k < 7; k++) { const n = i * 7 + k, a = rnd(n) * Math.PI * 2, fr = .06 + rnd(n + 50) * .5, rr = R(i) * (1 - fr);
        const b = new THREE.Mesh(ballG, ballM[n % 4]); b.scale.setScalar(os * (.8 + rnd(n + 90) * .5));
        b.position.set(Math.cos(a) * rr, y0 + i * gap + fr * th, Math.sin(a) * rr * d / w); b.castShadow = true; g.add(b); }
      const bulbM = [0xffd98a, 0xff9d7a, 0xa8d8ff, 0xffb3c8].map(c2 => new THREE.MeshStandardMaterial({ color: c2, roughness: .4, emissive: c2, emissiveIntensity: .9 }));
      for (let k = 0; k < 36; k++) { const t2 = k / 35, a = t2 * Math.PI * 7 + .6, rr = w * .48 * (1 - t2 * .62);
        const b = new THREE.Mesh(ballG, bulbM[k % 4]); b.scale.setScalar(Math.max(.008, mn * .013));
        b.position.set(Math.cos(a) * rr, y0 + .03 + t2 * (y1 - y0 - .06), Math.sin(a) * rr * d / w); g.add(b); }
      { const sr = Math.max(.045, Math.min(.13, mn * .14)), shape = new THREE.Shape();   // 꼭대기 별
        for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? sr * .45 : sr, px = Math.cos(a) * rr, py = Math.sin(a) * rr; k ? shape.lineTo(px, py) : shape.moveTo(px, py); }
        shape.closePath();
        const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .025, bevelEnabled: false }),
          new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: .3, metalness: .6, emissive: 0xd99a1f, emissiveIntensity: .45 }));
        star.position.set(0, h - sr, -.0125); star.castShadow = true; g.add(star); }
      [[-1, 0xb03a2e], [1, 0x2e5f8a]].forEach(([sd, c2]) => { const gs = mn * .2;   // 발치 선물 상자
        fmesh(g, gs, gs * .75, gs, sd * w * .3, gs * .375, d * .3, new THREE.MeshStandardMaterial({ color: c2, roughness: .8 }));
        fmesh(g, gs * 1.02, gs * .78, gs * .22, sd * w * .3, gs * .39, d * .3, new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: .6 })); });
      break; }
    case 'fridge': case 'fridge1': case 'fridge4': { fmesh(g, w, h, d, 0, h / 2, 0, appl);
      if (t.m === 'fridge') { line(0, h / 2, d / 2 + .002, .006, h - .04); [-1, 1].forEach(k => handleV(k * .04, h * .58, h * .35)); }
      else if (t.m === 'fridge1') { const sp = h * .68; line(0, sp, d / 2 + .002, w - .02, .006); handleV(-w / 2 + .06, sp + .25, .3); handleV(-w / 2 + .06, sp - .25, .3); }
      else { const sp = h * .55; line(0, sp, d / 2 + .002, w - .02, .006); line(0, sp + (h - sp) / 2, d / 2 + .002, .006, h - sp - .04); line(0, sp / 2, d / 2 + .002, w - .02, .006);
        [-1, 1].forEach(k => handleV(k * .04, sp + .3, .3)); handleH(0, sp - .05, w * .5); handleH(0, sp / 2 - .05, w * .5); } break; }
    case 'chest': fmesh(g, w, h - .04, d, 0, (h - .04) / 2, 0, appl); fmesh(g, w, .04, d, 0, h - .02, 0, appl); line(0, h * .6, d / 2 + .002, w - .04, .006); handleH(0, h - .08, w * .4); break;
    case 'desk': case 'table': { const th = .04; bevelTop(w, d, h, th, woodM);
      if (t.m === 'desk') { fmesh(g, .54, .34, .025, -w * .12, h + .24, -d / 2 + .14, dark);   // 모니터
        fmesh(g, .5, .3, .006, -w * .12, h + .24, -d / 2 + .155, new THREE.MeshStandardMaterial({ color: 0x9fc4e8, emissive: 0x6a9fd8, emissiveIntensity: .5, roughness: .3 }));
        fmesh(g, .07, .14, .04, -w * .12, h + .07, -d / 2 + .14, dark);
        fmesh(g, .62, .006, .34, -w * .12, h + .004, d * .05, accent2); fmesh(g, .38, .018, .14, -w * .12, h + .012, d * .08, soft);                          // 키보드
        fcyl(g, .04, .035, .09, w * .32, h + .045, d * .05, accent, 18);                        // 머그
        fmesh(g, .2, .03, .15, w * .3, h + .015, -d * .22, accent2); }                          // 책
      fmesh(g, w - .14, .07, .025, 0, h - th - .045, d / 2 - .075, woodD);                // 앞 에이프런
      fmesh(g, w - .14, .07, .025, 0, h - th - .045, -d / 2 + .075, woodD);
      [-1, 1].forEach(k => fmesh(g, .025, .07, d - .17, k * (w / 2 - .075), h - th - .045, 0, woodD));
      taperLegs(h - th, .07, woodD);
      if (t.m === 'desk') { const dw = Math.min(.42, w * .36), dh = Math.min(.34, h * .45); // 서랍 유닛+손잡이
        fmesh(g, dw, dh, d - .12, w / 2 - dw / 2 - .03, h - th - dh / 2 - .01, 0, shade(woodM, .03));
        for (let k = 0; k < 2; k++) { const fy = h - th - dh * (k + .5) / 2 - .01;
          fmesh(g, dw - .03, dh / 2 - .018, .014, w / 2 - dw / 2 - .03, fy, d / 2 - .055, shade(woodM, .07));
          handleH(w / 2 - dw / 2 - .03, fy + dh / 8, Math.min(.13, dw * .4)); }
        fcyl(g, .032, .032, .006, -w / 2 + .14, h - .003, -d / 2 + .13, dark, 20); }      // 케이블 홀
      if (t.m === 'table' && t.cat !== 6 && w >= .9) { fmesh(g, w * .72, .006, Math.min(.34, d * .42), 0, h + .003, 0, accent); // 러너
        fcyl(g, .045, .065, .15, 0, h + .08, 0, accent2, 16);
        [-1, 1].forEach(k => fcyl(g, .11, .11, .008, k * w * .28, h + .007, d * .22, soft, 24)); } // 접시 자리
      break; }
    case 'round': { const r = Math.min(w, d) / 2;
      fcyl(g, r, r * .97, .022, 0, h - .011, 0, woodM, 44); fcyl(g, r - .035, r - .06, .02, 0, h - .032, 0, woodD, 44); // 베벨 상판
      fcyl(g, .035, .05, h - .07, 0, (h - .04) / 2 + .015, 0, woodD, 20);                // 테이퍼 기둥
      fcyl(g, r * .42, r * .48, .025, 0, .013, 0, woodD, 36); break; }
    case 'chair': { const sh = Math.min(.45, h * .55);
      taperLegs(sh - .01, .035, woodD);
      [-1, 1].forEach(k => pipeZ(d - .09, k * (w / 2 - .035), sh * .38, 0, woodD, .011)); // 옆 스트레처
      pipeX(w - .09, 0, sh * .3, d / 2 - .035, woodD, .011);                              // 앞 발받침
      bevelTop(w, d - .02, sh + .03, .035, woodM);                                        // 좌판 틀
      fcush(g, w - .045, .045, d - .09, 0, sh + .045, .015, accent);                      // 좌석 쿠션
      pipeX(w - .1, 0, sh + .062, d / 2 - .045, shade(accent, -.16), .005);
      [-1, 1].forEach(k => { const post = fcyl(g, .016, .02, h - sh, k * (w / 2 - .035), sh + (h - sh) / 2, -d / 2 + .035, woodD, 12); post.rotation.x = .07; });
      const back = fcush(g, w - .05, h - sh - .06, .055, 0, sh + (h - sh) / 2 + .01, -d / 2 + .045, main); back.rotation.x = .09; // 곡선 등받이
      const rail = pipeX(w - .04, 0, h - .025, -d / 2 + .028, woodD, .017); rail.rotation.x = .09; // 상단 레일
      pipeX(w - .12, 0, sh + (h - sh) * .55, -d / 2 + .078, seamM, .005);                 // 등받이 이음새
      break; }
    case 'office': { const sh = Math.min(.48, h * .45);
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5 + .3, sx = Math.cos(a) * w * .36, sz = Math.sin(a) * d * .36;
        const spoke = fmesh(g, w * .38, .025, .045, sx / 2, .055, sz / 2, dark); spoke.rotation.y = -a;
        const caster = new THREE.Mesh(new THREE.SphereGeometry(.032, 12, 10), dark); caster.position.set(sx, .032, sz); caster.castShadow = true; g.add(caster); }
      fcyl(g, .026, .026, sh - .1, 0, (sh + .05) / 2, 0, metal, 14);                     // 가스 실린더
      fcyl(g, .04, .04, .05, 0, sh - .055, 0, dark, 14);
      fcush(g, w * .78, .09, d * .72, 0, sh, .01, main);                                  // 좌석 쿠션
      pipeX(w * .62, 0, sh + .032, d * .34, seamM, .006);
      const back = fcush(g, w * .72, h - sh - .04, .075, 0, sh + (h - sh) / 2 + .01, -d * .33, main); back.rotation.x = .1; // 곡선 등받이
      fcush(g, w * .5, .13, .05, 0, sh + .13, -d * .27, mainD);                           // 요추 패드
      [-1, 1].forEach(k => { fmesh(g, .03, .17, .03, k * (w / 2 - .045), sh + .1, -d * .05, dark);
        fcush(g, .065, .035, d * .42, k * (w / 2 - .045), sh + .2, 0, mainD); });         // 팔걸이
      break; }
    case 'washer': case 'topload': { fmesh(g, w, h, d, 0, h / 2, 0, appl);
      if (t.m === 'washer') { fcyl(g, Math.min(w, h) * .3, Math.min(w, h) * .3, .03, 0, h * .45, d / 2 + .015, glassM, 32).rotation.x = Math.PI / 2; fmesh(g, w * .9, .08, .01, 0, h - .07, d / 2 + .005, dark); }
      else { fmesh(g, w * .8, .01, d * .6, 0, h + .005, d * .08, glassM); fmesh(g, w, .14, .08, 0, h + .07, -d / 2 + .04, appl); } break; }
    case 'styler': fmesh(g, w, h, d, 0, h / 2, 0, appl); fmesh(g, w - .04, h - .08, .01, 0, h / 2, d / 2 + .005, glassM); handleV(w / 2 - .05, h * .55, .4); break;
    case 'aircon': fmesh(g, w, h, d, 0, h / 2, 0, appl); fmesh(g, w * .8, h * .25, .01, 0, h * .78, d / 2 + .005, dark); fcyl(g, w * .3, w * .3, .01, 0, h * .45, d / 2 + .005, dark).rotation.x = Math.PI / 2; break;
    case 'hanger': [-1, 1].forEach(k => { fmesh(g, .03, h, .03, k * (w / 2 - .015), h / 2, 0, main); fmesh(g, .03, .03, d, k * (w / 2 - .015), .015, 0, main); });
      fmesh(g, w, .025, .025, 0, h - .05, 0, main); fmesh(g, w, .02, d, 0, .25, 0, main);
      for (let k = 0; k < Math.round(w / .12); k++) fmesh(g, .015, h * .5, d * .8, -w / 2 + .1 + k * .12, h * .62, 0, new THREE.MeshStandardMaterial({ color: [0xc9d3de, 0xe2d6c4, 0x8a8f99, 0xf2efe9][k % 4], roughness: .95 })); break;
    case 'treadmill': fmesh(g, w, .2, d, 0, .1, 0, dark); fmesh(g, w * .65, .02, d * .85, 0, .21, d * .05, main);
      [-1, 1].forEach(k => fmesh(g, .05, h - .2, .05, k * (w / 2 - .05), .2 + (h - .2) / 2, -d / 2 + .1, dark)); fmesh(g, w, .2, .15, 0, h - .1, -d / 2 + .1, dark); break;
    case 'wardrobe': case 'shelf': case 'drawer': {
      const legH = t.m === 'drawer' && h <= .6 ? .09 : .05;                              // TV장은 다리 달린 낮은 장
      if (legH > .05) taperLegs(legH, .07, woodD); else fmesh(g, w - .04, .05, d - .04, 0, .025, -.01, dark);
      const bh = h - legH - .025;
      fmesh(g, w, bh, d - .015, 0, legH + bh / 2, -.0075, main);                          // 몸통(앞면 인셋 자리)
      bevelTop(w, d, h, .025, shade(main, .035));                                         // 상판
      const front = (fx, fy, fw, fh2) => { fmesh(g, fw, fh2, .016, fx, fy, d / 2 - .008, mainL);
        fmesh(g, fw - .035, fh2 - .035, .006, fx, fy, d / 2 + .001, shade(main, .015)); }; // 인셋 도어/서랍 앞판
      const barHandle = (hx, hy, len) => { pipeX(len, hx, hy, d / 2 + .022, metal, .007);
        [-1, 1].forEach(k => pipeZ(.024, hx + k * (len / 2 - .012), hy, d / 2 + .01, metal, .005)); };
      if (t.m === 'shelf') { const n = Math.max(2, Math.round(h / .35));
        for (let k = 1; k < n; k++) fmesh(g, w - .04, .02, .005, 0, legH + bh * k / n, d / 2 + .003, dark);
        const rnd2 = k => { const x = Math.sin(k * 91.7 + 47.3) * 24634.6; return x - Math.floor(x); };
        for (let k = 0; k < n; k++) { let bx = -w / 2 + .05; const by = legH + bh * k / n; // 책등 소품
          while (bx < w / 2 - .09) { const bw2 = .022 + rnd2(k * 31 + bx * 100) * .02, bh2 = Math.min(bh / n - .05, .19 + rnd2(bx * 57 + k) * .07);
            if (rnd2(bx * 13 + k * 7) > .22) fmesh(g, bw2, bh2, .16, bx + bw2 / 2, by + bh2 / 2 + .012, d / 2 - .1, new THREE.MeshStandardMaterial({ color: [0x8a9a7b, 0xc47b58, 0x5f748c, 0xd9cfc0, 0x74655a][Math.floor(rnd2(bx * 71 + k) * 5)], roughness: .9 }));
            bx += bw2 + .004; } } }
      else if (t.m === 'wardrobe') { const n = Math.max(1, Math.round(w / .5));
        for (let k = 0; k < n; k++) front(-w / 2 + w * (k + .5) / n, legH + bh / 2, w / n - .014, bh - .02);
        const hy = h > 1.2 ? Math.min(1.1, h * .52) : h - .16;
        for (let k = 0; k < n; k++) { const hx = -w / 2 + w * (k + .5) / n + (n > 1 ? (k % 2 ? -1 : 1) * (w / n * .36) : w / n * .36);
          pipeY(Math.min(.2, h * .22), hx, hy, d / 2 + .022, metal, .007);
          [-1, 1].forEach(q => pipeZ(.024, hx, hy + q * Math.min(.085, h * .09), d / 2 + .01, metal, .005)); } }
      else { const cols = w >= 1.1 ? Math.max(2, Math.round(w / .55)) : 1, rows = Math.max(1, Math.round(bh / .2));
        for (let cx2 = 0; cx2 < cols; cx2++) for (let ry = 0; ry < rows; ry++) {
          const fx = -w / 2 + w * (cx2 + .5) / cols, fy = legH + bh * (ry + .5) / rows;
          front(fx, fy, w / cols - .014, bh / rows - .014);
          barHandle(fx, fy + bh / rows / 2 - .045, Math.min(.17, w / cols * .34)); } }
      break; }
    case 'cattower': { // 기둥 위에 판을 층층이, 맨 위는 쿠션
      const n = Math.max(2, Math.round(h / .45)), post = Math.min(.1, w * .15);
      fmesh(g, w, .04, d, 0, .02, 0, main);
      for (let k = 1; k <= n; k++) { const y = h * k / n, side = k % 2 ? 1 : -1, pw = k === n ? w * .7 : w * .6, pd = d * .8;
        fcyl(g, post / 2, post / 2, h * k / n - h * (k - 1) / n, side * (w / 2 - post), (y + h * (k - 1) / n) / 2, 0, new THREE.MeshStandardMaterial({ color: 0xcdb48c, roughness: 1 }));
        fmesh(g, pw, .03, pd, -side * (w / 2 - pw / 2), y - .015, 0, main); if (k === n) fmesh(g, pw - .04, .05, pd - .04, -side * (w / 2 - pw / 2), y + .025, 0, soft); }
      break; }
    case 'wheel': { const r = Math.min(w, h) / 2; const tor = new THREE.Mesh(new THREE.TorusGeometry(r - .03, .03, 10, 40), main); tor.scale.z = d / .06 * .9; tor.position.y = r; tor.castShadow = true; g.add(tor);
      fmesh(g, w * .7, .05, d, 0, .025, 0, dark); break; }
    case 'petbed': { const rim = Math.min(.08, w * .12); fmesh(g, w, Math.min(.06, h), d, 0, Math.min(.06, h) / 2, 0, soft);
      fmesh(g, w, h, rim, 0, h / 2, -d / 2 + rim / 2, main); [-1, 1].forEach(k => fmesh(g, rim, h, d, k * (w / 2 - rim / 2), h / 2, 0, main)); fmesh(g, w, h * .5, rim, 0, h * .25, d / 2 - rim / 2, main); break; }
    case 'fence': { const t2 = .03; for (const [a, b, L, isX] of [[0, -1, w, 1], [0, 1, w, 1], [-1, 0, d, 0], [1, 0, d, 0]]) {
        fmesh(g, isX ? L : t2, .03, isX ? t2 : L, a * (w / 2 - t2 / 2), h - .015, b * (d / 2 - t2 / 2), main); fmesh(g, isX ? L : t2, .03, isX ? t2 : L, a * (w / 2 - t2 / 2), .05, b * (d / 2 - t2 / 2), main);
        const n = Math.round(L / .1); for (let k = 0; k <= n; k++) { const o = -L / 2 + L * k / n; fmesh(g, .02, h - .05, .02, isX ? o : a * (w / 2 - t2 / 2), (h - .05) / 2 + .025, isX ? b * (d / 2 - t2 / 2) : o, main); } } break; }
    case 'stroller': { const wr = Math.min(.1, d * .14), sy = h * .5, hr = Math.min(w * .44, d * .34), front = d / 2 - wr;   // 유모차: 바퀴·X자 다리·요람·둥근 차양·손잡이
      [-1, 1].forEach(a => { [-1, 1].forEach(b => { const c = fcyl(g, wr, wr, .035, a * (w / 2 - .025), wr, b * front, dark, 20); c.rotation.z = Math.PI / 2; const hub = fcyl(g, wr * .45, wr * .45, .04, a * (w / 2 - .025), wr, b * front, soft, 14); hub.rotation.z = Math.PI / 2; });
        [-1, 1].forEach(b => { const L = Math.hypot(front * 2, sy - wr), leg = fcyl(g, .011, .011, L, a * (w / 2 - .055), (sy + wr) / 2, 0, metal, 8); leg.rotation.x = b * Math.atan2(front * 2, sy - wr); });
        const z0 = -d * .2, z1 = -d / 2 + .02, L2 = Math.hypot(z1 - z0, h - .02 - sy), arm = fcyl(g, .011, .011, L2, a * (w / 2 - .055), (sy + h - .02) / 2, (z0 + z1) / 2, metal, 8); arm.rotation.x = Math.atan2(z1 - z0, h - .02 - sy); });
      const bar = fcyl(g, .017, .017, w - .08, 0, h - .02, -d / 2 + .02, dark, 12); bar.rotation.z = Math.PI / 2;
      fcush(g, w * .82, h * .22, d * .72, 0, sy + h * .06, d * .03, main);                 // 요람
      fcush(g, w * .7, .05, d * .6, 0, sy + h * .17, d * .04, soft);                       // 안쪽 이불
      const hood = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, Math.PI, Math.PI, 0, Math.PI / 2), shade(main, -.05)); hood.material.side = THREE.DoubleSide;   // 뒤쪽 반만 덮는 둥근 차양
      hood.scale.set(w * .42, h * .32, hr); hood.position.set(0, sy + h * .13, 0); hood.castShadow = true; g.add(hood);
      break; }
    case 'bicycle': case 'bike': { const wr = t.m === 'bike' ? .12 : Math.min(.35, h * .35);
      const wheel = z => { const tor = new THREE.Mesh(new THREE.TorusGeometry(wr, .025, 8, 32), dark); tor.rotation.y = Math.PI / 2; tor.position.set(0, wr, z); tor.castShadow = true; g.add(tor); };
      if (t.m === 'bike') { fmesh(g, w, .06, d, 0, .03, 0, dark); fmesh(g, .08, h * .55, .08, 0, h * .3, d * .1, main); fmesh(g, .2, .06, .28, 0, h * .58, d * .1, soft); fmesh(g, .08, h * .7, .08, 0, h * .4, -d * .3, main); fmesh(g, w, .04, .04, 0, h - .02, -d * .32, dark); wheel(-d * .35); }
      else { wheel(-d / 2 + wr + .02); wheel(d / 2 - wr - .02); fmesh(g, .04, .04, d - wr * 2.2, 0, wr * 1.6, 0, main); fmesh(g, .2, .05, .25, 0, h * .9, d * .18, soft); fmesh(g, w, .03, .03, 0, h - .015, -d / 2 + wr + .05, dark); fmesh(g, .03, h - wr * 1.6, .03, 0, wr * 1.6 + (h - wr * 1.6) / 2, -d / 2 + wr + .05, dark); }
      break; }
    case 'rack': { [-1, 1].forEach(k => { fmesh(g, .03, h, .03, k * (w / 2 - .015), h / 2, -d / 2 + .015, main); fmesh(g, .03, h, .03, k * (w / 2 - .015), h / 2, d / 2 - .015, main); });
      for (let k = 0; k < 6; k++) fmesh(g, w, .015, .015, 0, h - .01, -d / 2 + d * (k + .5) / 6, main); break; }
    case 'cyl': fcyl(g, w / 2, w / 2, h, 0, h / 2, 0, main, 32).scale.z = d / w; break;
    default: fmesh(g, w, h, d, 0, h / 2, 0, main);
  }
  // 윤곽선: 밝은 곳에서도 가구 모양이 또렷하게 보이게 겉 모서리에 진한 선을 그려요
  const edgeM = new THREE.LineBasicMaterial({ color: 0x1d1f23, transparent: true, opacity: .22 });
  g.children.slice().forEach(m => { if (m.isMesh && m.geometry.type === 'BoxGeometry' && m.material === main) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeM); e.position.copy(m.position); e.rotation.copy(m.rotation); e.scale.copy(m.scale); g.add(e); } });
  if (t.m !== 'rug') { const cs = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, d * 1.3), new THREE.MeshBasicMaterial({ map: CONTACT_TEX, transparent: true, depthWrite: false })); cs.rotation.x = -Math.PI / 2; cs.position.y = .006; cs.renderOrder = 1; g.add(cs); }
  // 고른 가구와 걸린 가구를 표시하는 바닥 테두리
  const ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + .02, .001, d + .02)), new THREE.LineBasicMaterial({ color: ACC, depthTest: false, transparent: true }));
  ring.position.y = .01; ring.renderOrder = 12; ring.visible = false; ring.userData.ring = true; g.add(ring);
  g.userData.f = f; g.traverse(o => o.userData.furn = g);
  return g;
}
// 예시 배치에서 온 가구에만 있는 값: lift 바닥에서 뜬 높이(m), key·on 함께 움직이는 짝(TV장-TV, 협탁-스탠드, 식탁-의자), deco 예전에 저장된 소품 자리(지금은 propsFor가 정해요), ex 예시에서 옴
function placeF(f) {
  f.g.position.set(wx(f.x), f.lift || 0, wz(f.y)); f.g.rotation.y = -f.ang * Math.PI / 180;
  if (!f.key) return;
  const a = f.at || f, t = (f.ang - a.ang) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  if (a.x !== f.x || a.y !== f.y || t) furn.forEach(k => { if (k.on !== f.key) return; const dx = k.x - a.x, dy = k.y - a.y; k.x = f.x + dx * c - dy * s; k.y = f.y + dx * s + dy * c; k.ang = (((k.ang + f.ang - a.ang) % 360) + 360) % 360; placeF(k); });
  f.at = { x: f.x, y: f.y, ang: f.ang };
}
const mated = (a, b) => (a.on && a.on === b.key) || (b.on && b.on === a.key);
// 서로 부딪힐 수 있는 두 가구인지: 러그, 함께 움직이는 짝, 위아래로 떨어진 것(협탁 위 스탠드, 소파 위 액자)은 아니에요
function clash(a, b) {
  const m = o => (FTYPES[o.type] || {}).m, lo = o => (o.lift || 0) + (o.lift && m(o) === 'art' ? .25 : 0), hi = o => (o.lift || 0) + o.h / 100;
  return a !== b && m(a) !== 'rug' && m(b) !== 'rug' && !mated(a, b) && (!(a.lift || b.lift) || (lo(a) < hi(b) - .03 && lo(b) < hi(a) - .03));
}
// 가구 바닥면(회전 포함) 위의 점: 가구 기준 (a, b) mm → 평면도 좌표
function toPlan(f, a, b) { const t = f.ang * Math.PI / 180, c = Math.cos(t), s2 = Math.sin(t); return [f.x + a * c - b * s2, f.y + a * s2 + b * c]; }
// 가구 바닥 모양: ㄱ자 가구는 빈 모서리를 빼고 두 직사각형으로 봐요 (가구 기준 mm, [a0,b0,a1,b1])
function partsOf(f) {
  const W = f.w * 10, D = f.d * 10, m = (FTYPES[f.type] || {}).m, L = (sd, cw) => [[-W / 2, -D / 2, W / 2, -D / 2 + sd], [W / 2 - cw, -D / 2 + sd, W / 2, D / 2]];
  if (m === 'lsofa') return L(Math.min(950, D * .6), Math.min(950, W * .4));
  if (m === 'ldesk') return L(Math.min(700, D * .45), Math.min(700, W * .45));
  if (m === 'lbox') return L(Math.min(600, D * .5), Math.min(600, W * .5));
  return [[-W / 2, -D / 2, W / 2, D / 2]];
}
function insideF(f, x, y, m = 0) { const t = -f.ang * Math.PI / 180, dx = x - f.x, dy = y - f.y, a = dx * Math.cos(t) - dy * Math.sin(t), b = dx * Math.sin(t) + dy * Math.cos(t); return partsOf(f).some(q => a > q[0] + m && a < q[2] - m && b > q[1] + m && b < q[3] - m); }
function partRects(f) { return partsOf(f).map(q => { const pts = [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]].map(([a, b]) => toPlan(f, a, b)); return [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]; }); }
function rectOf(f) { const hw = f.w * 5, hd = f.d * 5, pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => toPlan(f, a, b)); return [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]; }
function furnRects() { return [].concat(...furn.filter(f => f.h >= 5).map(partRects)); }
function samples(f, n = 12, m = 15) { const out = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = (f.w * 10 - 2 * m) * (i / n - .5), b = (f.d * 10 - 2 * m) * (j / n - .5); if (partsOf(f).some(q => a >= q[0] - 1 && a <= q[2] + 1 && b >= q[1] - 1 && b <= q[3] + 1)) out.push(toPlan(f, a, b)); } return out; }
// 겹침 검사: 벽·창, 붙박이, 방문 열림 범위, 다른 가구 (회전한 모양 그대로 점을 찍어 확인)
function conflicts(f) {
  const pts = samples(f), out = [], inR = (q, [x, y]) => x > q[0] && x < q[2] && y > q[1] && y < q[3];
  const any = rs => rs.some(q => pts.some(p => inR(q, p)));
  const seat = f.seat && f.seat[0] === f.x && f.seat[1] === f.y && f.seat[2] === f.ang;
  if (!seat && (any(walls) || any(windows.map(w => w.rectMm)) || any(entry.map(d => d.rectMm)))) out.push('벽에 걸려요');
  if (any([].concat(...fixtures.map(fx => fx.parts && fx.parts.length ? fx.parts : [fx.rectMm])))) out.push('싱크대·변기 같은 붙박이와 겹쳐요');
  if (doorsOn_ && inDoorway(f) && swings.some(sw => limitOf(sw, f) < 85)) out.push('방문이 열리는 범위에 걸려요');
  if (!(seat && f.ex) && furn.some(o => clash(f, o) && pts.some(([x, y]) => insideF(o, x, y, 15)))) out.push('다른 가구와 겹쳐요');
  return out;
}
// 벽 가까이(12cm 안) 끌면 벽면에 딱 붙여요. 다른 가구 옆면에도 맞춰 붙어요. (반듯한 방향일 때)
// 가구가 벽·창·현관문에 걸치거나 집 밖에 있는지 (벽 건너뛰기 확인용)
function hitsWall(f) {
  const r = rectOf(f); if (r[0] < fr[0] || r[1] < fr[1] || r[2] > fr[2] || r[3] > fr[3]) return true;
  return walls.concat(windows.map(w => w.rectMm), entry.map(d => d.rectMm)).some(q => r[0] < q[2] - 2 && r[2] > q[0] + 2 && r[1] < q[3] - 2 && r[3] > q[1] + 2);
}
function snapF(f, pushOnly = false) {
  if (Math.abs(((f.ang % 90) + 90) % 90) > .01 && Math.abs(((f.ang % 90) + 90) % 90 - 90) > .01) return '';
  const r = rectOf(f), near = 120, inside = 60, ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 40;
  const solids = walls.concat(windows.map(w => w.rectMm), entry.map(d => d.rectMm), [].concat(...fixtures.filter(fx => fx.kind === 'shaft' || fx.kind === 'tall' || fx.kind === 'cabinet').map(fx => fx.parts && fx.parts.length ? fx.parts : [fx.rectMm])), [].concat(...furn.filter(o => clash(f, o)).map(partRects)));
  // 1) 벽 속으로 파고들었으면 가까운 쪽으로 밀어내요
  for (let it = 0; it < 3; it++) {
    const rr = rectOf(f); let mx = 0, my = 0;
    for (const q of solids) {
      if (!(rr[0] < q[2] - 1 && rr[2] > q[0] + 1 && rr[1] < q[3] - 1 && rr[3] > q[1] + 1)) continue;
      const pxr = q[2] - rr[0], pxl = rr[2] - q[0], pyd = q[3] - rr[1], pyu = rr[3] - q[1];
      const dx = pxr < pxl ? pxr : -pxl, dy = pyd < pyu ? pyd : -pyu;
      if (Math.abs(dx) <= Math.abs(dy)) { if (Math.abs(dx) > Math.abs(mx)) mx = dx; } else if (Math.abs(dy) > Math.abs(my)) my = dy;
    }
    if (!mx && !my) break; f.x += mx; f.y += my;
  }
  if (pushOnly) return '';
  const r2 = rectOf(f); r.splice(0, 4, ...r2);
  let bx = null, by = null;
  for (const q of solids) {
    if (ov(r[1], r[3], q[1], q[3])) {
      const g1 = r[0] - q[2], g2 = q[0] - r[2];          // 왼쪽 면 / 오른쪽 면
      if (g1 > -inside && g1 < near && (bx === null || Math.abs(g1) < Math.abs(bx))) bx = g1;
      if (g2 > -inside && g2 < near && (bx === null || Math.abs(g2) < Math.abs(bx))) bx = -g2;
    }
    if (ov(r[0], r[2], q[0], q[2])) {
      const g1 = r[1] - q[3], g2 = q[1] - r[3];
      if (g1 > -inside && g1 < near && (by === null || Math.abs(g1) < Math.abs(by))) by = g1;
      if (g2 > -inside && g2 < near && (by === null || Math.abs(g2) < Math.abs(by))) by = -g2;
    }
  }
  if (bx !== null) f.x -= bx; if (by !== null) f.y -= by;
  return bx !== null || by !== null ? '벽에 붙였어요' : '';
}
const RED = new THREE.Color(0xd92d20), OKC = 0x16a34a;   // 걸림 = 빨강, 잘 들어감 = 초록
// 벽·문에 걸린 경우는 같은 말로 알려줘요
const badText = (bad, f) => bad.some(t => /벽/.test(t)) ? '벽이나 문에 걸려 있어요' : f && /방문/.test(bad[0]) && doorTell(f).split(' · ')[0].replace('까지만', '만') || bad[0];
function paintF(f) {
  const bad = conflicts(f); f.bad = bad; clearTimeout(doorLimits.t); doorLimits.t = setTimeout(doorLimits, 0); if (isFx(f)) f.g.userData.atWall = fxAtWall(f);
  f.g.traverse(o => { if (o.userData.deco) return; if (o.userData.ring) { o.visible = o.parent === (selF && selF.g) || bad.length > 0; o.material.color.set(bad.length ? 0xd92d20 : OKC); }
    else if (o.isMesh && o.material.isMeshStandardMaterial && o.material !== M.mirror) {
      const m = o.material;
      if (!m.userData.baseEmissive) { m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEmissiveIntensity = m.emissiveIntensity; }
      m.emissive = bad.length ? RED : m.userData.baseEmissive.clone(); // 걸림 표시를 끄면 TV 화면·조명 원래 빛으로 돌아가요
      m.emissiveIntensity = bad.length ? .55 : m.userData.baseEmissiveIntensity;
    } });
  return bad;
}
const fCat = $('fCat'), fType = $('fType'), fW = $('fW'), fD = $('fD'), fH = $('fH'), fName = $('fName'), fList = $('fList'), fColor = $('fColor');
let colorTouched = false, editing = null;
FCAT_ORDER.forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = FCATS[k]; fCat.appendChild(o); });
const hex = c => '#' + new THREE.Color(c).getHexString();
// 자주 쓰는 색: 한국 집에 잘 어울리는 따뜻한 무채·우드·포인트 색을 눌러서 바로 골라요.
// 원하는 색이 없으면 위 색 칸을 눌러 직접 고를 수 있어요(기존 RGB 직접 등록 그대로).
const FPRESETS = [['따뜻한 흰색', '#f7f2e9'], ['아이보리', '#efe3d0'], ['연베이지', '#d8c3a5'], ['밝은 우드', '#c8a87c'], ['오크 우드', '#a67c52'], ['월넛', '#6f4e37'], ['웜그레이', '#a8a29e'], ['차콜', '#4b4b4f'], ['세이지 그린', '#8a9a7b'], ['딥 그린', '#3f5a4c'], ['테라코타', '#c47b58'], ['딥 네이비', '#33415c']];
const fPresetBtns = [];
function markPreset() {   // 지금 고른 색과 같은 프리셋에만 ✓와 테두리를 보여줘요(기본색일 때는 표시 없음)
  const cur = fColor.value.toLowerCase();
  fPresetBtns.forEach(b => { const on = colorTouched && b.dataset.c === cur; b.setAttribute('aria-pressed', on); b.style.outline = on ? '2px solid var(--acc)' : 'none'; b.style.outlineOffset = '1px'; b.firstChild.textContent = on ? '✓' : ''; });
}
{
  const box = document.createElement('div'); box.id = 'fPresets';
  const cap = document.createElement('p'); cap.textContent = '자주 쓰는 색'; cap.style.cssText = 'margin:8px 0 4px;font-size:13px;font-weight:600';
  const grid = document.createElement('div'); grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
  FPRESETS.forEach(([nm, c]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.title = nm; b.setAttribute('aria-label', '가구 색 고르기: ' + nm); b.setAttribute('aria-pressed', 'false');
    b.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:2px;min-width:52px;min-height:44px;padding:4px 2px;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:11px;cursor:pointer';
    const sw = document.createElement('span'); sw.style.cssText = `display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:${c};border:1px solid var(--line);font-size:16px;font-weight:700;color:${lum(c) > .6 ? '#4b4237' : '#fff'}`;
    const lb = document.createElement('span'); lb.textContent = nm;
    b.append(sw, lb); b.onclick = () => { fColor.value = c; colorTouched = true; markPreset(); };
    fPresetBtns.push(b); grid.appendChild(b);
  });
  const note = document.createElement('p'); note.textContent = '원하는 색이 없으면 위 색 칸을 눌러 직접 고를 수 있어요.'; note.style.cssText = 'margin:4px 0 0;font-size:12px;color:var(--mute)';
  box.append(cap, grid, note);
  const row = fColor.closest('.frow') || fColor.parentElement; row.after(box);
}
function fillTypes(keep) {
  fType.textContent = '';
  for (const k in FTYPES) if (FTYPES[k].cat === +fCat.value) { const o = document.createElement('option'); o.value = k; o.textContent = FTYPES[k].n; fType.appendChild(o); }
  if (keep && FTYPES[keep] && FTYPES[keep].cat === +fCat.value) fType.value = keep;
}
const shortName = t => t.n.replace(/\(.*\)/, '').trim();
function fillDefaults() { const t = FTYPES[fType.value]; fW.value = t.w; fD.value = t.d; fH.value = t.h; fName.placeholder = '예: 우리집 ' + shortName(t); fColor.value = hex(defCol(t)); colorTouched = false; markPreset(); fErr(''); }
fCat.onchange = () => { fillTypes(); fillDefaults(); };
fType.onchange = fillDefaults; fillTypes(); fillDefaults();
fColor.oninput = () => { colorTouched = true; markPreset(); };
$('fColorReset').onclick = () => { fColor.value = hex(defCol(FTYPES[fType.value])); colorTouched = false; markPreset(); };
// 되돌리기: 저장할 때마다 바로 전 모습을 쌓아 두었다가 하나씩 꺼내요
const serF = () => JSON.stringify(furn.map(({ type, name, w, d, h, x, y, ang, color, lock, lift, key, on, deco, ex, src, top, seat }) => ({ type, name, w, d, h, x: on ? Math.round(x) : x, y: on ? Math.round(y) : y, ang, color, lock: lock || undefined, lift, key, on, deco, ex, src, top, seat })).concat(bare ? [{ bare: 1 }] : [], fxOff.length ? [{ off: fxOff }] : [], sty.f.length || sty.c.length ? [{ sty }] : []));   // off: 없애거나 옮긴 붙박이 번호, sty: 고른 바닥재·커튼
let undoS = [], redoS = [], lastS = null, restoring = false;
let houseBack = null, houseFwd = null;   // 벽·창문 고치기 되돌리기: 가구를 더 되돌릴 것이 없으면 집을 되돌려요
function histBtns() { const u = !undoS.length && !houseBack, r = !redoS.length && !(houseFwd && !undoS.length); $('fUndo').disabled = $('vUndo').disabled = u; $('fRedo').disabled = $('vRedo').disabled = r; $('vHist').hidden = u && r; }
function restoreF(s, keepFx = false) {
  restoring = true; if (editing) endEdit();
  furn.forEach(f => furnG.remove(f.g)); furn = []; selF = null; bare = false;
  try { const all = JSON.parse(s), o = all.find(d => d.off); putSty((all.find(d => d.sty) || {}).sty); if (o || !keepFx) putFxOff(o ? o.off : []); all.forEach(d => { if (d.bare) bare = true; else if (FTYPES[d.type] && d.w > 0) addF(d, false); }); } catch (e) { }
  restoring = false; lastS = serF(); refreshF(); saveF(); histBtns();
}
// 고른 바닥재·커튼을 화면에 입혀요 (저장은 부르는 쪽에서)
let decorUI = null, styF = '', styT = setTimeout(() => layFloor(), 30), ZN = null;   // 바닥재를 고르지 않은 집도 기본 바닥(밝은 마루·타일)을 깔아요
const decorZ = () => ZN || (ZN = MirissokDecor.zones({ fr, walls, windows: windows.map(w => w.rectMm), entry: entry.map(d => d.rectMm), doors: doors.map(d => d.rectMm), splits: house.splits || [], rooms }));
function putSty(s) {
  sty = MirissokDecor.clean(s); hangCurtains(); const k = JSON.stringify(sty.f); if (k !== styF) { styF = k; clearTimeout(styT); styT = setTimeout(layFloor, 20); } if (decorUI) decorUI.sync();
}
function layFloor() {
  let c = null; try { c = MirissokDecor.floorCanvas(decorZ(), MirissokDecor.tiled(decorZ(), sty.f), outsideMask); } catch (e) { console.warn(e); }
  if (topFloorMat.map) topFloorMat.map.dispose(); topFloor.visible = !!c; if (!c) { topFloorMat.map = null; return; }
  const t = new THREE.CanvasTexture(c), first = !topFloorMat.map; t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); topFloorMat.map = t; if (first) topFloorMat.needsUpdate = true;
}
const HOUSE = '#house';   // 가구 되돌리기 차례 사이에 끼워 둔 '여기서 벽을 고쳤어요' 표시
function undoF() { while (undoS[undoS.length - 1] === HOUSE && !houseBack) undoS.pop(); if (!undoS.length || undoS[undoS.length - 1] === HOUSE) return houseBack && houseBack(); { const t = $('vToast'); if (t) t.hidden = true; } redoS.push(serF()); restoreF(undoS.pop()); }
function redoF() { while (redoS[redoS.length - 1] === HOUSE && !houseFwd) redoS.pop(); if (redoS[redoS.length - 1] === HOUSE) return houseFwd(); if (!redoS.length) return houseFwd && !undoS.length && houseFwd(); undoS.push(serF()); restoreF(redoS.pop()); }
function saveF() {
  const s = serF();
  if (!restoring && lastS !== null && s !== lastS) { undoS.push(lastS); if (undoS.length > 80) undoS.shift(); redoS = []; }
  if (!restoring) lastS = s; histBtns();
  if (tour && tour.live()) return;   // 사용법을 따라 하며 놓은 것은 연습이라 저장하지 않아요
  try { localStorage.setItem(FKEY, s); }
  catch (e) { const w = $('fSelWarn'); if (w) { w.textContent = '이 브라우저에 저장하지 못했어요. 저장 공간이 가득 찼을 수 있어요.'; w.className = 'fwarn'; } }
}
function rebuildF(f) { if (f.key && f.h0 !== f.h) furn.forEach(o => { if (o.on === f.key && o.lift && Math.abs(o.lift - f.h0 / 100) < .05) { o.lift = f.h / 100; placeF(o); } }); f.h0 = f.h;   // 받치는 가구의 높이를 바꾸면 위에 올린 TV·스탠드도 따라가요
  furnG.remove(f.g); f.g = buildFurn(f); furnG.add(f.g); placeF(f); }
function startEdit(f) {
  editing = f; fCat.value = FTYPES[f.type].cat; fillTypes(f.type); fW.value = f.w; fD.value = f.d; fH.value = f.h; fName.value = f.name;
  fColor.value = f.color || hex(defCol(FTYPES[f.type])); colorTouched = !!f.color; markPreset(); fErr('');
  $('fSubmit').textContent = '고른 가구 바꾸기'; $('fCancel').hidden = false; sheetTab('furn'); if (MOB.matches) sheetSet(true); $('fForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function endEdit() { editing = null; $('fSubmit').textContent = '집에 놓기'; $('fCancel').hidden = true; fName.value = ''; fillDefaults(); }
$('fCancel').onclick = endEdit;
$('fEdit').onclick = () => { if (selF) startEdit(selF); };
function refreshF() {
  if (dollReady) bakeSoon();
  if (dollReady && doll && mode === 'ov' && dollStageBuilt !== stageKey()) buildDollhouse();
  else if (dollReady && !(doll && mode === 'ov')) { dollG.visible = hasStage(); if (dollG.visible && dollStageBuilt !== true) buildDollhouse(); }   // 걸어 다니는 중에 가구를 놓으면 예시 가구는 바로 치워요 (안 부딪히는 가구가 남아 보이지 않게)
  propsSync(); furn.forEach(paintF);
  fList.textContent = '';
  furn.filter(f => !(isFx(f) && f.on)).forEach(f => {
    const li = document.createElement('li'); if (f.bad.length) li.className = 'bad';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = f.name;
    if (f.lock) nm.textContent = '📌 ' + f.name;
    const sz = document.createElement('span'); sz.className = 'sz'; sz.textContent = `${f.w}×${f.d}×${f.h}`;
    const b = document.createElement('button'); b.className = 'go'; b.type = 'button'; b.textContent = '고르기'; b.onclick = () => { selectF(f); goF(f); };
    li.append(nm, sz, b); fList.appendChild(li);
  });
  $('fClear').textContent = own() || !bare ? '🗑 가구 전체 없애기' : '🛋 예시 가구 다시 놓기';
  $('fBack').hidden = own() || !bare || !cleared().length; furnBar();
  const sel = $('fSel'); sel.hidden = !selF; if (fTray) fTray.sync(); doorLimits();
  if (selF) {
    $('fSelName').textContent = selF.name; $('fSelSize').textContent = `가로 ${selF.w} · 깊이 ${selF.d} · 높이 ${selF.h} cm`;
    const w = $('fSelWarn'); w.textContent = selF.bad.length ? (selF.bad.some(t => /벽|방문/.test(t)) ? '벽이나 문에 걸려 있어요: ' : '') + selF.bad.map(t => /방문/.test(t) && doorTell(selF) || t).join(' · ') : '✓ 걸리는 곳 없이 잘 들어가요'; w.className = 'fwarn' + (selF.bad.length ? '' : ' ok');
    if (selF.lock) { w.textContent = '📌 고정돼 있어요. 꾹 누르면 옮길 수 있고, 돌리거나 바꾸려면 고정을 풀어 주세요.'; w.className = 'fwarn ok'; }
    $('fLock').textContent = selF.lock ? '📌 고정 풀기' : '📌 고정';
    $('fLock').setAttribute('aria-pressed', !!selF.lock);
    ['fEdit', 'fRot', 'fDel'].forEach(id => $(id).disabled = !!selF.lock);
  }
}
function lockF(f) { f.lock = !f.lock; if (fDrag && fDrag.f === f) fDrag = null; refreshF(); saveF(); }
$('fLock').onclick = () => { if (selF) lockF(selF); };
$('fUndo').onclick = $('vUndo').onclick = undoF;
$('fRedo').onclick = $('vRedo').onclick = redoF;
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redoF() : undoF(); }
  else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); redoF(); }
});
function addF(data, select = true) {
  const f = Object.assign({ id: fid++, ang: 0 }, data); if (!('ang' in data) && 'rot' in data) f.ang = (+data.rot || 0) * 90; if (!isFinite(f.ang)) f.ang = 0; delete f.rot; f.h0 = f.h; f.g = buildFurn(f); furnG.add(f.g); placeF(f); furn.push(f);
  if (select) selF = f; refreshF(); saveF(); return f;
}
function selectF(f) { selF = f; refreshF(); }
function goF(f) { sheetClose(); if (mode === 'ov') { const off = camera.position.clone().sub(orbit.target); orbit.target.set(wx(f.x), 0, wz(f.y)); camera.position.copy(orbit.target).add(off); } }
function spawnPoint() {
  if (mode === 'ov') return [orbit.target.x * 1000 + CX, orbit.target.z * 1000 + CY];
  return [(P.x - Math.sin(P.yaw) * 1.3) * 1000 + CX, (P.z - Math.cos(P.yaw) * 1.3) * 1000 + CY];
}
// 빈 자리 찾기: 시작점에서 가까운 곳부터 돌며 벽·붙박이·문·다른 가구와 안 겹치는 자리를 찾아요.
// 같은 방(시작점에서 벽에 막히지 않고 보이는 곳)에서만 찾고, 없으면 가장 덜 걸리는 자리를 써요.
function freeSpot(f, x0, y0, first = [], must = null) {
  const keep = [f.x, f.y]; let best = null, bestN = Infinity;
  const tryAt = (x, y) => {
    f.x = Math.round(x); f.y = Math.round(y);
    if (hitsWallStrict(f) || (must && !must(f))) return false;
    const n = conflicts(f).length; if (n < bestN) { bestN = n; best = [f.x, f.y]; }
    return n === 0;
  };
  let ok = false;
  for (const [x, y] of first) if (reach([x0, y0], [x, y]) && tryAt(x, y)) { ok = true; break; }
  if (!ok && reach([x0, y0], [x0, y0]) && tryAt(x0, y0)) ok = true;
  for (let r = 150; !ok && r <= 4000; r += 150) {
    const n = Math.max(8, Math.round(2 * Math.PI * r / 250));
    for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n, x = x0 + r * Math.cos(a), y = y0 + r * Math.sin(a); if (!reach([x0, y0], [x, y])) continue; if (tryAt(x, y)) { ok = true; break; } }
  }
  if (ok) return true;
  [f.x, f.y] = best || keep; return false;
}
// 가구가 집 밖이거나 벽·창·현관문 속에 걸치는지 (회전한 모양 그대로)
function hitsWallStrict(f) {
  const r = rectOf(f); if (r[0] < fr[0] || r[1] < fr[1] || r[2] > fr[2] || r[3] > fr[3]) return true;
  return conflicts(f).includes('벽에 걸려요');
}
// 크기 입력 확인: 조용히 무시하지 않고 무엇이 잘못됐는지 알려줘요
function fErr(t) { const el = $('fErr'); el.textContent = t; el.hidden = !t; [fW, fD, fH].forEach(i => i.removeAttribute('aria-invalid')); }
const sizeWhy = (nm, raw, lo, hi) => { const n = +raw; return raw === '' ? `${nm}를 적어 주세요.` : !isFinite(n) ? `${nm}에는 숫자만 적어 주세요.` : n <= 0 ? `${nm}는 0보다 커야 해요. cm 단위로 적어 주세요(예: 120).` : n < lo ? `${nm}가 너무 작아요. ${lo}cm 이상으로 적어 주세요.` : n > hi ? `${nm}가 너무 커요. ${hi}cm 이하로 적어 주세요. 혹시 mm로 적으셨다면 10으로 나눠 주세요.` : ''; };
function checkSize() {
  const v = [[fW, '가로', 10, 800], [fD, '깊이', 10, 800], [fH, '높이', 1, 300]];
  for (const [el, nm, lo, hi] of v) {
    const why = sizeWhy(nm, el.value.trim(), lo, hi);
    if (why) { fErr(why); el.setAttribute('aria-invalid', 'true'); el.focus(); return false; }
  }
  fErr(''); return true;
}
[fW, fD, fH].forEach(el => el.addEventListener('input', () => { if (!$('fErr').hidden) checkSize(); }));
// 새 가구를 빈 자리에 놓아요. auto면 알맞은 방을 골라 놓고, 놓은 방 이름을 돌려줘요
function putNew(data, auto = false) {
  const t = FTYPES[data.type], [x, y] = spawnPoint(), tmp = Object.assign({ ang: 0 }, data, { x: Math.round(x), y: Math.round(y) }); let room = null;
  const ex = stageFor(t);
  { const now = furn; if (t.m === 'fx' && hasStage()) furn = now.concat(stageAll.items); try { room = auto && roomSpot(tmp); if (!room) freeSpot(tmp, x, y); } finally { furn = now; } }   // 붙박이를 놓을 때는 예시 가구가 그대로 있으니 피해서 놓아요
  const put = addF(Object.assign(data, { x: tmp.x, y: tmp.y, ang: tmp.ang })); exToast(put, ex); return [put, room, !!ex];
}
// 첫 가구를 놓으면 예시 가구가 치워져요. 같이 두고 싶으면 한 번에 되살려요
const stageFor = t => t.m !== 'fx' && hasStage() && stageAll.items.length ? stageAll : null;
function exToast(put, ex) {
  if (ex && tour && tour.live()) { if (furn.includes(put) && !bare) { adoptStage(null, ex, put); saveF(); } return; }   // 사용법을 따라 하다 꾸며 둔 집이 텅 비지 않게, 겹치는 것만 빼고 그대로 둬요
  if (ex) toast('예시 가구는 치웠어요', { label: '예시도 같이 두기', go: () => {
    if (!furn.includes(put) || bare) return;   // 그사이 지웠거나 전체를 비웠으면 그만둬요
    adoptStage(null, ex, put); saveF(); toast('겹치는 것만 빼고 예시 가구를 함께 놓았어요');
  } });
}
// 가구마다 어울리는 방. 벽에 등을 대는 가구는 벽에 붙여 놓아요. 한 방을 가까이 보고 있으면 보고 있는 곳에 놓아요
const ROOM_FOR = [/침실|안방/, /거실/, /주방|식당|부엌/, /드레스|침실|안방/, /알파|서재|침실/, /거실/, null, /침실[2-9]|침실|안방/, /욕실|화장실/], ROOM_TYPE = { washer: /다용도|세탁|발코니/, dryer: /다용도|세탁|발코니/, topload: /다용도|세탁|발코니/, washtower: /다용도|세탁|발코니/, fxcounter: /주방|부엌/, fxtall: /주방|부엌/, fxcab: /침실|안방|드레스/, fxlow: /주방|거실/, shoes: /현관/, aircon: /거실/, purifier: /거실/, fan: /거실/, robovac: /거실/, vacuum: /거실/ };
const TO_WALL = /^(bed|lowbed|bunk|crib|bumperbed|sofa|lsofa|recliner|tvset|wardrobe|shelf|tallshelf|desk|vanity|mirror|piano|console|hanger|fridge\d?|panelfridge|chest|washer|topload|washtower|styler|aircon|range|dish|kidshelf|toybox|playkit|cattower|fx)$/;
function roomSpot(f) {
  if (mode !== 'ov' || camera.position.distanceTo(orbit.target) < 9) return null;
  const t = FTYPES[f.type], want = ROOM_TYPE[f.type] || ROOM_FOR[t.cat]; if (!want) return null;
  const wall = TO_WALL.test(t.m) || (t.m === 'drawer' && f.type !== 'island'), at = q => fxAtWall(q) && !hitsWall(q);
  for (const r of rooms.filter(r => r.posMm && want.test(r.name)).sort((a, b) => (b.areaM2 || 0) - (a.areaM2 || 0))) {
    const mine = q => roomAt(q.x, q.y) === r, [x, y] = r.posMm;
    for (const ang of wall ? [0, 90, 270, 180] : [0]) { const q = { ...f, x, y, ang }; if (freeSpot(q, x, y, [], v => mine(v) && (!wall || at(v)))) { snapF(q); if (!conflicts(q).length) { f.x = Math.round(q.x); f.y = Math.round(q.y); f.ang = ang; return r.name; } } }
    if (wall) { const q = { ...f, x, y }; if (freeSpot(q, x, y, [], mine)) { f.x = q.x; f.y = q.y; return r.name; } }
  }
  return false;   // 어울리는 방이 없거나 빈 자리가 없어요
}
$('fForm').addEventListener('submit', e => {
  e.preventDefault(); if (typeof mjT === 'function') mjT('furniture_add', { type: $('fType').value });
  if (!checkSize()) return;
  const w = +fW.value, d = +fD.value, h = +fH.value;
  const t = FTYPES[fType.value], data = { type: fType.value, name: fName.value.trim() || shortName(t), w, d, h, color: colorTouched ? fColor.value : null };
  if (editing && editing.lock) { endEdit(); return; }
  if (editing && furn.includes(editing)) { Object.assign(editing, data); rebuildF(editing); snapF(editing); placeF(editing); selF = editing; refreshF(); saveF(); endEdit(); return; }
  putNew(data);
  sheetClose();   // 휴대폰: 놓은 가구가 바로 보이게 시트를 내려요
  fName.value = '';
  // 입력칸에 글자 커서가 남아 있으면 W·A·S·D·방향키가 칸으로 들어가 사람이 안 움직여요 → 놓은 뒤 커서를 빼요
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
});
function rot90(f) { if (f.lock) return; f.ang = (Math.round(f.ang / 90) * 90 + 90) % 360; placeF(f); snapF(f); placeF(f); refreshF(); saveF(); }
$('fRot').onclick = () => { if (selF) rot90(selF); };
function delF(f) { if (f.lock) return; const gone = o => o === f || (f.key && o.on === f.key && (o.lift || isFx(o))); furn.filter(gone).forEach(o => furnG.remove(o.g)); furn = furn.filter(o => !gone(o));   // 위에 올린 것(TV·스탠드)도 같이 지워요
  if (selF === f) selF = null; if (editing === f) endEdit(); refreshF(); saveF(); }
// 가구 전체 없애기: 예시 가구와 내가 놓은 가구(고정 포함)를 모두 치워요. 되돌리기 한 번으로 돌아오니 따로 묻지 않아요
// 없애기 전 배치를 따로 적어 둬서, 다음에 열어도 '없앤 가구 되살리기'로 돌아올 수 있어요
$('fClear').onclick = () => clearF();
$('fBack').onclick = () => {
  const old = cleared(); if (!old.length) return; restoring = true; old.forEach(d => addF(d, false)); restoring = false;
  refreshF(); saveF(); sheetClose(); toast('없앤 가구를 되살렸어요');
};
// 3D가 처음 열리면 예시 가구를 둘지 화면에서 바로 고르게 해요. 고른 뒤에는 '가구 놓기' 맨 위 단추로 언제든 바꿔요
function furnBar() { let seen = false; try { seen = !!localStorage.getItem(FOKEY); } catch (e) { } $('furnBar').hidden = seen || !!shared || !dollReady || mode !== 'ov' || measuring || !hasStage() || !stageAll.items.length; }
const furnOk = () => { try { localStorage.setItem(FOKEY, '1'); } catch (e) { } furnBar(); };
$('fbKeep').onclick = () => { furnOk(); toast(MOB.matches ? "'가구 놓기 → 놓은 가구'에서 언제든 없앨 수 있어요" : "'가구 놓기'에서 언제든 없앨 수 있어요"); if (typeof mjT === 'function') mjT('stage_keep'); };
$('fbClear').onclick = () => { furnOk(); clearF(); };
function clearF() {
  const clear = own() || !bare; if (editing) endEdit(); furnOk();
  if (clear && own()) try { localStorage.setItem(CLKEY, JSON.stringify(JSON.parse(serF()).filter(d => d.type && !isFx(d)))); } catch (e) { }
  furn.forEach(f => { if (!isFx(f)) furnG.remove(f.g); }); furn = furn.filter(isFx);   // 옮긴 세면대·싱크대는 가구가 아니라 그대로 둬요
  selF = null; bare = clear; refreshF(); saveF(); sheetClose();
  toast(clear ? '가구를 모두 없앴어요' : '예시 가구를 다시 놓았어요', { label: '되돌리기', go: undoF });
  if (typeof mjT === 'function') mjT(clear ? 'furniture_clear' : 'stage_restore');
}
let toastT = 0, toastAt = 0;
cv.addEventListener('pointerdown', () => { const el = $('vToast'); if (el && !el.hidden && !el.classList.contains('act') && performance.now() - toastAt > 900) el.hidden = true; });   // 화면을 만지면 안내 글은 비켜요
function toast(t, act) {   // 3D 화면 아래쪽에 잠깐 뜨는 한 줄
  let el = $('vToast'); if (!el) { el = document.createElement('div'); el.id = 'vToast'; el.className = 'vtoast'; el.setAttribute('role', 'status'); view.appendChild(el); }
  el.textContent = t; el.classList.toggle('act', !!act);
  if (act) { const b = document.createElement('button'); b.type = 'button'; b.textContent = act.label; b.onclick = () => { el.hidden = true; act.go(); }; el.appendChild(b); }
  el.hidden = false; toastAt = performance.now(); clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, act ? 9000 : 4500);
}
$('fDel').onclick = () => { if (selF) delF(selF); };
// 복사: 원본 옆(오른쪽·왼쪽·앞·뒤 순서)에 원본과 떨어뜨려 놓아요. 맞닿아 하나처럼 보이지 않게
// 사이를 가구 깊이만큼(최대 1m) 띄우고, 방이 좁아 자리가 모자라면 30cm까지 줄여요. 그래도 같은 방에 빈 자리가 없으면 만들지 않고 알려줘요.
const DUP_GAP_MIN = 300, DUP_GAP_MAX = 1000;
const rectGap = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);   // 두 상자 사이 빈틈(mm), 겹치면 0 아래
function dupF(f) {
  const { type, name, w, d, h, ang, color, top } = f, tmp = { type, name, w, d, h, ang, x: f.x, y: f.y }, src = rectOf(f);
  const want = Math.max(DUP_GAP_MIN, Math.min(DUP_GAP_MAX, d * 10));
  const side = g => { const sx = w * 10 + g, sy = d * 10 + g; return [[sx, 0], [-sx, 0], [0, sy], [0, -sy], [sx, sy], [-sx, sy], [sx, -sy], [-sx, -sy]].map(([a, b]) => toPlan(f, a, b)); };
  const apart = t => rectGap(rectOf(t), src) >= DUP_GAP_MIN - 1;
  // 2026-12-15 QA(휴대폰): 바닥에서는 원본과 92cm 떨어졌는데, 비스듬히 내려다보는 화면에서는 뒤쪽 복사본이 원본 위에 딱 붙어
  // 가구 하나처럼 보였어요. 그래서 먼저 '화면에서도' 원본과 떨어져 보이는 자리(두 가구가 화면에 비친 네모 사이가 14px 이상)를 찾고,
  // 그런 자리가 없을 때만 바닥에서 떨어진 자리를 써요.
  const so = screenBox(f), SGAP = so ? Math.max(14, .25 * Math.min(so[2] - so[0], so[3] - so[1])) : 14;
  const onScreenApart = t => { const q = screenBox(t); return !so || !q || Math.max(q[0] - so[2], so[0] - q[2], q[1] - so[3], so[1] - q[3]) >= SGAP; };
  const first = side(want).concat(side(Math.max(want, d * 10 * 2)), side(DUP_GAP_MIN));
  let ok = freeSpot(tmp, f.x, f.y, first, t => apart(t) && onScreenApart(t));
  if (!ok) { tmp.x = f.x; tmp.y = f.y; ok = freeSpot(tmp, f.x, f.y, first, apart); }
  if (!ok) { toast('옆에 빈 자리가 없어 복사하지 못했어요. 가구를 넓은 곳으로 옮긴 뒤 다시 눌러 주세요.'); return null; }
  const c = addF({ type, name, w, d, h, ang, color, top, x: tmp.x, y: tmp.y });
  toast('복사했어요. 새 가구가 골라져 있어요(반짝인 쪽).'); flashF(c);
  return c;
}
// 방금 만든 가구를 잠깐 파랗게 반짝여서 어디 생겼는지 보이게 해요
function flashF(f) {
  let n = 0; const on = () => { if (!furn.includes(f)) return; const lit = n % 2 === 0;
    f.g.traverse(o => { if (o.isMesh && !o.userData.deco && o.material && o.material.isMeshStandardMaterial && o.material !== M.mirror) { const m = o.material; if (!m.userData.baseEmissive) { m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEmissiveIntensity = m.emissiveIntensity; } m.emissive = lit ? new THREE.Color(0x3b82f6) : m.userData.baseEmissive.clone(); m.emissiveIntensity = lit ? .6 : m.userData.baseEmissiveIntensity; } });
    if (++n < 6) setTimeout(on, 220); else paintF(f); };
  on();
}
$('fDup').onclick = () => { if (selF) dupF(selF); };
addEventListener('keydown', e => { if (!selF || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; if (e.code === 'KeyR') rot90(selF); else if (e.code === 'Delete' || e.code === 'Backspace') delF(selF); else if (e.code === 'Escape') selectF(null); });
restoring = true;
try { const saved = JSON.parse(localStorage.getItem(FKEY) || '[]') || []; bare = saved.some(d => d && d.bare);   // 먼저 정해야 놓는 동안 저장될 때 빠지지 않아요
  putSty((saved.find(d => d && d.sty) || {}).sty || (saved.length ? null : house.sty));
  (saved.length ? saved : (house.furnPreset || [])).forEach(d => { if (d.bare) bare = true; else if (FTYPES[d.type] && d.w > 0) addF(d, false); }); } catch (e) { }
restoring = false; lastS = serF(); histBtns();

// ---------- 미니어처 집 보기 (프로토타입) ----------
// 첨부 이미지 방향: 낮은 벽 + 대각선 아이소메트릭 + 따뜻한 햇빛 + 소품 자동 배치.
// 실제 가구(furn)는 건드리지 않아요. 가구가 비어 있으면 예시 배치까지 깔고,
// 이미 배치한 집이면 작은 소품과 주방·욕실 디테일만 더해 겹침을 피합니다.
const dollG = new THREE.Group(); dollG.visible = false; scene.add(dollG);
const dollMat = (c, rough = .85) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: rough });
let stageRec = null;   // 지금 깔고 있는 예시 배치 기록
function dollBox(w, h, d, x, y, z, mat, ry = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; dollG.add(m); return m; }
function dollPlace(type, xMm, yMm, ang = 0, opt = {}) {
  const t = FTYPES[type]; if (!t) return null;
  if (xMm < fr[0] + 150 || xMm > fr[2] - 150 || yMm < fr[1] + 150 || yMm > fr[3] - 150) return null;   // 집 밖 연출 금지
  const f = Object.assign({ type, name: t.n, w: t.w, d: t.d, h: t.h, x: xMm, y: yMm, ang }, opt);
  const g = buildFurn(f); g.position.set(wx(xMm), opt.y || 0, wz(yMm)); g.rotation.y = -ang * Math.PI / 180;
  g.traverse(o => { delete o.userData.furn; if (o.userData.ring) o.visible = false; }); g.userData.tall = !opt.y && f.h >= 95;   // 3인칭에서 사람을 가리면 잠깐 숨길 키 큰 가구
  if (stageRec) { stageG.set(f, g); stageRec.items.push(f); f.y = yMm; f.lift = opt.y || undefined; g.userData.ex = f; }
  dollG.add(g);
  return g;
}
// ---------- 가구·주방·욕실 위 소품 ----------
// 가구 종류와 크기를 보고 화면에 그릴 때마다 정해요. 저장·공유 링크에는 넣지 않고, 크기 재기와 걸림 판단에도 쓰지 않아요.
// 가구 위 소품은 가구에 붙어 있어 옮기거나 돌리거나 지우면 함께 움직여요. 위에 다른 물건(TV·스탠드)이 있으면 그 자리는 비워요.
const propG = new THREE.Group(), decorG = new THREE.Group(); scene.add(propG); propG.add(decorG);   // propG: 싱크볼·인덕션, decorG: 주방·욕실 소품
let propsOn = true; try { propsOn = localStorage.getItem('mj_props') !== '0'; } catch (e) { }
const PROP_KIT = /^books$/, propSize = new Map();   // 사진용 정밀 모델이 있는 소품은 따로 두고, 나머지는 재질별로 한 덩어리로 합쳐요
const PROP_BASE = { dPlace: [.21, .15], dVase: .07, flowers: .062, lVase: .05, lDry: .045, kTools: .06, lDiff: .037, lTrail: .064, lPlant: .06, wPens: .04, dWild: .062, kGreens: .08, dRose: .042, dTulip: .05, dBranch: .086, lFern: .06, dMini: .037, tCup: .036, dTumbler: .055 };   // 위가 퍼진 모양은 바닥 크기로 자리를 봐요
function propHalf(n) {
  if (propSize.has(n)) return propSize.get(n); let [x, z] = [].concat(PROP_BASE[n] || 0, PROP_BASE[n] || 0).slice(0, 2);
  if (!x) KIT[n].parts.forEach(({ g }) => { g.computeBoundingBox(); const b = g.boundingBox; x = Math.max(x, -b.min.x, b.max.x); z = Math.max(z, -b.min.z, b.max.z); });
  propSize.set(n, [x, z]); return [x, z];
}
// list: [이름, x, y, z, 돌린 각도(라디안)] m 단위
function propBuild(list) {
  const out = new THREE.Group(), by = {}, mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  list.forEach(([n, x, y, z, ry, sz, sx]) => { const k = KIT[n]; if (!k) return;
    if (PROP_KIT.test(n)) { const g = new THREE.Group(); kitAdd(g, k, 1, 1, 1, 0, {}, true); g.position.set(x, y, z); g.rotation.y = ry; out.add(g); return; }
    const m = mx.clone().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), one.set(sx || 1, 1, sz || 1)); k.parts.forEach(p => (by[p.role] = by[p.role] || []).push([p.g, m])); });
  for (const role in by) { let nv = 0, ni = 0; by[role].forEach(([g]) => { nv += g.attributes.position.count; ni += g.index.count; });
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni); let v = 0, i = 0;
    by[role].forEach(([g, m]) => { const a = g.attributes, e = m.elements, p = a.position.array, r = a.normal.array, c = a.position.count;
      for (let k = 0; k < c * 3; k += 3) { const o = v * 3 + k; for (let s = 0; s < 3; s++) { P[o + s] = e[s] * p[k] + e[4 + s] * p[k + 1] + e[8 + s] * p[k + 2] + e[12 + s]; N[o + s] = e[s] * r[k] + e[4 + s] * r[k + 1] + e[8 + s] * r[k + 2]; } }
      U.set(a.uv.array, v * 2); C.set(a.color.array, v * 3); const ix = g.index.array; for (let k = 0; k < ix.length; k++) I[i++] = ix[k] + v; v += c; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const o = new THREE.Mesh(g, kitMat(role, null, true)); o.castShadow = role !== 'glow' && role !== 'glass'; o.receiveShadow = true; o.userData.own = true; if (role === 'bowl' || role === 'hole') { o.renderOrder = role === 'bowl' ? -3 : -2; o.castShadow = o.receiveShadow = false; } out.add(o); }
  out.traverse(o => o.userData.deco = true); return out;
}
const propDrop = g => { g.traverse(o => { if (o.userData.own) o.geometry.dispose(); }); if (g.parent) g.parent.remove(g); };
// 상판 하나에 소품 올리기: 넘치거나, 서로 겹치거나, 다른 물건이 있는 자리는 건너뛰어요
function propTop(area, y0, busy, oval) {
  const [x0, z0, x1, z1] = area, out = [], used = [];
  const put = (n, x, z, ry = 0) => { if (!KIT[n]) return false; const [a, b] = propHalf(n), c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hx = a * c + b * s, hz = a * s + b * c, r = [x - hx, z - hz, x + hx, z + hz];
    if (r[0] < x0 || r[1] < z0 || r[2] > x1 || r[3] > z1) return false;
    if (oval) { const rx = (x1 - x0) / 2, rz = (z1 - z0) / 2, k = c > .99 || s > .99 ? .86 : 1; if ([[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([i, j]) => Math.hypot((x + i * hx * k - (x0 + x1) / 2) / rx, (z + j * hz * k - (z0 + z1) / 2) / rz) > 1)) return false; }
    if (used.some(u => r[0] < u[2] && u[0] < r[2] && r[1] < u[3] && u[1] < r[3]) || busy(r)) return false;
    used.push(r); out.push([n, +x.toFixed(3), y0, +z.toFixed(3), ry]); return true; };
  return { out, put };
}
// 가구 하나에 어울리는 소품 고르기. no: 같은 종류 가운데 몇 번째인지(같은 가구가 여러 개면 조금씩 다르게)
function propsFor(f, all, no) {
  const t = FTYPES[f.type]; if (!KIT || !t || t.cat === 6 || (!propsOn && t.kind !== 'counter')) return [];
  const w = f.w / 100, d = f.d / 100, h = f.h / 100, L = -w / 2, R = w / 2, B = -d / 2, F = d / 2, m = t.m === 'fx' ? t.kind : t.m, pi = Math.PI, th = -f.ang * pi / 180, ct = Math.cos(th), sn = Math.sin(th), top = (f.lift || 0) + h;
  // 이 가구 위로 올라온 다른 가구 (의자는 식탁 밑으로 들어가니 빼요)
  const over = all.filter(o => o !== f && !['chair', 'rug', 'art', 'rattan', 'lounge'].includes(FTYPES[o.type].m) && (o.lift || 0) + o.h / 100 > top + .02 && Math.hypot(o.x - f.x, o.y - f.y) < (Math.hypot(o.w, o.d) + Math.hypot(f.w, f.d)) * 5).map(o => {
    let a = 9, b = 9, c = -9, e = -9; for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, py] = toPlan(o, i * o.w * 5, j * o.d * 5), dx = (px - f.x) / 1000, dy = (py - f.y) / 1000, x = dx * ct - dy * sn, y = dx * sn + dy * ct; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); e = Math.max(e, y); } return [a, b, c, e]; });
  const busy = r => over.some(u => r[0] < u[2] && u[0] < r[2] && r[1] < u[3] && u[1] < r[3]), T = (oval, area) => propTop(area || [L + .012, B + .012, R - .012, F - .012], h, busy, oval);
  if (m === 'lsofa' && KIT.sBig) { const k = kitPick(t, w, d, h); return k ? [['sBig', R - .56 * w / k.d[0], .478 * h / k.d[2], F - .012, 0]] : []; }   // 카우치 끝에 비스듬히 흘러내리는 담요
  if (m === 'sofa' || m === 'lsofa') { const k = kitPick(t, w, d, h); return k && w >= 1.25 && KIT.sThrow ? [['sThrow', L + .085 * w / k.d[0], .578 * h / k.d[2], (m === 'lsofa' ? B + .47 : 0) + .1, 0]] : []; }   // 팔걸이에 걸친 담요
  if (m === 'vanity') { const y = Math.min(.75 / 1.4, 1) * h, { out, put } = propTop([L + .02, B + .05, R - .02, F - .01], y, busy); put('bJewel', -w * .3, .03); put('dMini', w * .4, .02) || put('lDiff', w * .38, .02); put('bRabbit', w * .22, B + .13) ; put('bTissue', w * .1, F - .08); return out; }
  if (m === 'console') { const { out, put } = T(); if (!over.length) { put('lWed', 0, B + .13); put(no % 2 ? 'dWild' : 'dBranch', -w * .34, 0, no) || put('lVase', -w * .34, 0, no); put(no % 2 ? 'lGlobe' : 'lRadio', w * .32, 0); put('lCandles', w * .1, F - .12); put('bCup', -w * .14, F - .08); } return out; }
  // 국민템 소품: 아기 침대 난간의 모빌, 매트 위 꼬꼬닭
  if (m === 'crib' && KIT.bMobile) return [['bMobile', R - .022, h, B + d * .3, pi / 2]];
  if ((m === 'babyroom' || t === FTYPES.playmat) && KIT.bHen && w > .9 && d > .9) return [['bHen', m === 'babyroom' ? w * .2 : -w * .3, m === 'babyroom' ? .03 : h, m === 'babyroom' ? 0 : d * .3, .5]];
  if (m === 'side') { const { out, put } = T(true); if (over.length) return out; if (CALM && put('dWild', 0, 0)) return out; if (no % 2) { put('lCactus', 0, -.05); put('bCup', .06, d * .24); } else { put('bBook', -.03, -.04, .3); put(KIT.dTumbler ? 'dTumbler' : 'bCup', w * .22, d * .16) || put('bCup', w * .22, d * .16); } return out; }
  if (m === 'piano') { const { out, put } = T(false, [L + .02, B + .02, R - .02, -.02]); put('lWed', -w * .3, B + .14); put('lClock', w * .08, B + .13); put('dMini', w * .34, B + .14, 1) || put('lVase', w * .34, B + .14, 1); return out; }
  if (m === 'range') { const { out, put } = T(); put('kToast', -w * .22, 0); put('dBread', w * .24, .02) || put('dFruit', w * .24, 0); return out; }
  if (m === 'chest' || m === 'dish') { const { out, put } = T(); put(m === 'dish' ? 'dWine' : 'dFruit', -w * .22, 0); if (m === 'dish' && w < .8) put('lFern', w * .24, 0); if (w >= .8) put('lTrail', w * .3, 0); return out; }
  if (m === 'coffee' && no % 2 && w >= .62) { const { out, put } = T(true); put('lCandles', -w * .3, 0); put('dFruit', w * .28, 0) || put('bCup', w * .28, 0); put('bBook', 0, .02, .2); return out; }
  if (t.m === 'fx') {
    if (m === 'basin') return w < .42 ? [] : [['tAmber', R - .055, h, B + .13, -pi / 2], KIT.dRose && w >= .5 ? [w >= .75 ? 'dRose' : 'dMini', L + .06, h, B + .07, 0] : ['tCup', L + .05, h, B + .07, 0]];
    if (m === 'toilet') return w < .24 ? [] : [['tRoll', 0, h, B + Math.min(.095, d * .15), 0]];
    if (m === 'tub') return [['tBath', R - .22, h, B + .042, 0]];
    if (m !== 'counter' || d < .33) return [];
    const tp = f.top || (w >= 1.5 ? { s: -f.w / 4, h: f.w / 4 } : w >= .8 ? { s: 0 } : {}), k = Math.min(1, (d - .02) / .54), sx = tp.s != null && tp.h != null ? Math.min(1, Math.abs(tp.s - tp.h) / 69) : 1, out = [];   // sx: 짧은 조리대에서 둘이 겹치지 않게 폭도 줄여요
    if (tp.s != null && w >= .7) out.push(['kSink', tp.s / 100, h, B + (k < 1 ? .01 + .31 * k : Math.max(.325, d / 2 + .01)), 0, k, sx]);
    if (tp.h != null && w >= .6) { out.push(['kHob', tp.h / 100, h, B + d / 2 + .01, 0, k, sx]); if (KIT.kOven && propsOn && d > .48) out.push(['kOven', tp.h / 100, h - .88, F + .016, 0]); }
    return out;
  }
  if (m === 'coffee') { const { out, put } = T(true); if (w < .62) { put('flowers', -w * .16, -.02, 1) && put('bCup', w * .2, d * .1); return out; }
    if (KIT.bStack) { put('flowers', w * .04, -d * .17, no) || put('flowers', -w * .33, 0, no); put('bStack', -w * .19, d * .17, .1) || put('bStack', w * .2, 0, .1); put('lCandle', w * .2, d * .17) || put('bCup', w * .36, 0); return out; }
    put('flowers', -w * .33, 0, no); put('books', w * .295, 0, .1); put('lTray', -w * .03, d * .03) || put('bCup', 0, d * .12); return out; }
  if (m === 'table') { if (h < .6 || h > 1.15) return []; const { out, put } = T(); if (w < .7) { put('flowers', 0, 0); return out; }
    const sx = R - (w >= 1.5 ? .33 : .25), sz = F - .17; if (w >= 1.5 && KIT.dGreen && CALM) { put('dVase', -.06, -.03, 1); put('dGreen', .34, .06, .05); return out; }
    if (w >= 1.5) { [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => put('dPlace', a * sx, b * sz, b > 0 ? 0 : pi)); put(no % 2 ? 'dTulip' : 'dVase', -.16, 0, 1) || put('dVase', -.16, 0, 1); put('dApples', .14, -.02); }
    else { put('dVase', 0, w >= 1 ? 0 : -d * .2, 1); put('dPlace', -sx, sz); put('dPlace', sx, -sz, pi); put('dApples', sx - .04, sz - .01) || put('bCup', sx, sz); put('dCandle', -sx, -sz + .06); } return out; }
  if (m === 'round') { if (h < .6) { const { out, put } = T(true); put(CALM ? 'flowers' : 'lVase', -w * .12, -.04) ; put('bCup', w * .18, d * .14); return out; }
    const { out, put } = T(true); put('dTulip', 0, 0, 1) || put('dVase', 0, 0, 1); if (d >= .9) { put('dPlace', 0, F - .235); put('dPlace', 0, B + .235, pi); } put('dApples', w * .3, 0) || put('bCup', w * .28, .05); put('dCandle', -w * .28, 0); return out; }
  if (f.type === 'island') { const { out, put } = T(); CALM && put('kGreens', L + .24, -.02) || put('dTulip', L + .2, -.04) || put('dVase', L + .2, -.04); CALM && put('dGreen', R - .3, .04) || put('dFruit', R - .24, 0) || put('dApples', R - .24, 0); put('dWine', w * .06, -.03) || put('dTea', 0, .03); put('dBread', -w * .14, .04); return out; }
  if (m === 'desk' || m === 'ldesk') { const dd = m === 'ldesk' ? partsOf(f)[0][3] / 1000 : F, kit = m === 'desk' && kitPick(t, w, d, h), { out, put } = T(false, [L + .012, B + .012, R - .012, dd - .012]);
    if (kit) { const s = w / kit.d[0], z = d / kit.d[1], keep = [(-.21) * s, -.14 * z, .15 * s, .2 * z], b2 = busy; over.push(keep, [.2 * s, .0, .33 * s, .12 * z], [.33 * s, B, R, .02]); }   // 책상 모델에 이미 있는 노트북·머그·스탠드 자리
    else { put(no % 2 ? 'wTab' : 'wLap', m === 'ldesk' ? -w * .1 : 0, (B + dd) / 2 - .01); put('lLamp', R - .13, B + .13); }
    if (CALM) { put('wPens', L + .2, B + .12); put('lFern', L + .13, F - .16) || put('lFern', w * .2, B + .09); return out; }
    if (!put(no % 2 ? 'lFern' : 'lRow', L + (no % 2 ? .12 : .15), B + .11)) put('lPlant', L + .12, B + .11); if (!(no % 2) && w >= 1.3) put('lFern', w * .2, B + .09); put('wPens', L + .33, B + .09) || put('wPens', L + .07, 0); if (!(no % 2) && KIT.dTumbler) put('dTumbler', R - .13, dd - .1, .6) || put('dTumbler', L + .4, B + .1, .6); put('wNote', L + .15, dd - .14); put(no % 2 ? 'bCup' : 'lClock', R - .1, dd - .1); if (m === 'ldesk') put('lGlobe', R - .2, F - .2); return out; }
  if (m === 'drawer' && h <= .65 && w >= 1) { const { out, put } = T();   // TV장: 가운데는 TV 자리라 양 끝부터
    if (CALM) { [L + .2, R - .2, L + .32, R - .32].some(x => put('dWild', x, .02, no)); put('lCandles', R - .5, F - .12); return out; }
    put('dWild', L + .1, -.02, no) || put('lVase', L + .1, -.02, no) || put('lDiff', L + .08, 0); put('lLamp', R - .11, -.03) || put('lDiff', R - .08, 0); put('lClock', R - .28, F - .07) || put('lClock', R - .08, F - .05); put(no % 2 ? 'lRadio' : 'lCandles', L + .3, .03); put('books', -w * .2, .02, .15); put('lFrame', w * .16, -.05); put('lArch', 0, .02); return out; }
  if (f.type === 'night' || (m === 'drawer' && w < .65 && h <= .75)) { const { out, put } = T();
    if (!over.length) { put('lLamp', L + .11, B + .11); if (no % 2) { put('bBook', R - .11, F - .13, .1) || put('bCup', R - .06, F - .07); } else { put('bCup', R - .07, F - .08); put('lClock', R - .08, B + .06); } return out; }
    if (CALM && w >= .5 && [[L + .1, F - .1], [R - .1, F - .1], [L + .1, 0], [R - .1, 0]].some(([x, z]) => put('dRose', x, z) || put('dMini', x, z))) return out;   // 등 옆 작은 꽃병
    (no % 2 ? ['dMini', 'lClock', 'bCup'] : ['bCup', 'lClock']).some(n => { for (const z of [F - .07, 0, B + .07]) for (const x of [R - .06, L + .06, 0]) if (put(n, x, z)) return true; return false; }); return out; }
  if (m === 'drawer' && h <= 1.3) { const { out, put } = T(); put('bMirror', -w * .27, B + .13); put(no % 2 ? 'dWild' : 'dBranch', w * .32, B + .12, no) || put(no % 2 ? 'lVase' : 'flowers', w * .32, B + .12, no); put('bJewel', w * .03, F - .12); if (w >= .75) put('lFrame', w * .06, B + .09); if (w >= 1) put('bTissue', w * .3, F - .1); return out; }
  if (m === 'wardrobe' && h <= 1.3) { const { out, put } = T(); put(no % 2 ? 'lRadio' : 'lWed', -w * .22, B + .13) || put('lFrame', -w * .22, B + .1); put(no % 2 ? 'dWild' : 'dRose', w * .3, -.01, no) || put('lDry', w * .3, -.01, no); put('lDiff', w * .1, .03); put('bTissue', -w * .2, F - .08); return out; }
  if (m === 'shelf' && h <= 1.85) { const { out, put } = T(); put('lTrail', R - .17, F - .085); put(no % 2 ? 'lGlobe' : 'lFrame', -w * .17, -.01) || put('lClock', -w * .2, 0); return out; }
  if (m === 'tallshelf') { const { out, put } = T(); if (!(no % 2)) put('lTrail', R - .16, F - .085); return out; }
  if (m === 'washer' && h <= 1.1) { const { out, put } = T(); put('tTowel', -w * .18, 0, .05); put('lFern', w * .24, -d * .2) || put('tBath', w * .22, -d * .2) || put('lDiff', w * .3, 0); return out; }
  if (m === 'bed' && w < 1.3 && (all.some(o => /^(toybox|kidshelf|rocker|tent|kidtable|playkit)$/.test(o.type)) || ((f.ex || stageAll.items.includes(f)) && !no))) return no % 2 ? [['bBear', w * .2, h * .62, B + .5, -.25]] : [['bBunny', w * .2, h * .62, B + .5, -.25]];   // 아이 가구가 있거나 예시 배치면 작은 침대에 인형 하나
  return [];
}
// 붙박이(싱크대·세면대·변기·욕조) 위: 집마다 한 번 계산해요. 벽을 등지는 쪽이 뒤예요
const BACK_ANG = { t: 0, l: Math.PI / 2, b: Math.PI, r: -Math.PI / 2 };   // 이만큼 돌리면 소품 앞면이 방 안쪽을 봐요
function fixtureProps(baby) {   // baby: 아기용품이 놓인 집이면 젖병 소독기와 젖병도 올려요
  const base = [], deco = [], inR = (q, x, y, g = 0) => x > q[0] - g && x < q[2] + g && y > q[1] - g && y < q[3] + g;
  const solid = fixtures.map(f => f.parts && f.parts.length ? f.parts : [f.rectMm]).flat();
  // 주방: 조리대를 긴 변을 따라 5cm 칸으로 나눠, 창 앞에 싱크볼을 두고 알맞게 떨어진 곳에 인덕션을 둬요
  const segs = []; fixtures.filter(f => f.kind === 'counter').forEach(f => (f.parts && f.parts.length ? f.parts : [f.rectMm]).forEach((r, pi) => {
    const hz = r[2] - r[0] >= r[3] - r[1], len = hz ? r[2] - r[0] : r[3] - r[1], dep = hz ? r[3] - r[1] : r[2] - r[0]; if (len < 500 || dep < 330 || dep > 1100) return;
    const hit = k => { let c = 0; for (let i = 1; i < 10; i++) { const a = len * i / 10, p = g => k === 't' ? [r[0] + a, r[1] - g] : k === 'b' ? [r[0] + a, r[3] + g] : k === 'l' ? [r[0] - g, r[1] + a] : [r[2] + g, r[1] + a]; if ([60, 120, 200].some(g => { const [x, y] = p(g); return isWall(x, y) || windows.some(w => inR(w.rectMm, x, y, 20)); })) c++; } return c; };
    const [back, n0] = (hz ? ['t', 'b'] : ['l', 'r']).map(k => [k, hit(k)]).sort((a, b) => b[1] - a[1])[0]; if (n0 < 4) return; const v = { t: [0, 1], b: [0, -1], l: [1, 0], r: [-1, 0] }[back];
    const pt = (t, z) => { const o = back === 't' ? r[1] : back === 'b' ? r[3] : back === 'l' ? r[0] : r[2]; return hz ? [r[0] + t, o + v[1] * z] : [o + v[0] * z, r[1] + t]; };   // t: 긴 변 자리, z: 벽에서 떨어진 거리
    const n = Math.floor(len / 50), cell = []; for (let i = 0; i < n; i++) { const t = (i + .5) * 50, c = pt(t, dep / 2), own = segs.some(q => inR(q.r, c[0], c[1])), front = [150, 400].some(k => { const p = pt(t, dep + k); return isWall(p[0], p[1]) || solid.some(q => inR(q, p[0], p[1])); }), p = pt(t, -90);
      const win = windows.some(w => inR(w.rectMm, p[0], p[1], 40) || inR(w.rectMm, ...pt(t, -200), 40)), cab = !windows.some(w => overlap(w.rectMm, strip(r, back, Math.min(350, dep)), 200)) && len >= 600; cell.push({ t, own, front, win, cab, busy: own || t < 40 || t > len - 40 }); }
    const sp = f.spots || {}, on = v => Array.isArray(v) ? (v[0] === pi ? v[1] : null) : v, at = { sink: on(sp.sink), hob: on(sp.hob) };   // 도면에서 읽은 자리: 0~1, 또는 [몇 번째 조리대 조각, 0~1]
    const fix = Array.isArray(sp.sink) || Array.isArray(sp.hob), fit = (v, half) => v == null || !fix ? 1 : Math.max(.6, Math.min(1, (Math.min(v, 1 - v) * len - 50) / half)), ks = fit(at.sink, 380), kh = fit(at.hob, 310), sq = fix && at.sink != null && at.hob != null ? Math.max(.6, Math.min(1, (Math.abs(at.sink - at.hob) * len - 50) / (380 * ks + 310 * kh))) : 1;
    segs.push({ r, len, dep, back, pt, cell, at, ks: sq * ks, kh: sq * kh }); }));   // ks·kh: 짧은 조리대에서는 도면 자리에 들어가게 싱크볼·인덕션 폭을 줄여요
  const free = (g, t, half, k = 'busy') => { let any = false; for (const c of g.cell) if (Math.abs(c.t - t) < half) { if (c.busy || c[k]) return false; any = true; } return any && t - half >= 25 && t + half <= g.len - 25; };
  const mark = (g, t, half) => g.cell.forEach(c => { if (Math.abs(c.t - t) < half) c.busy = true; }), dist = (g, t, o) => { const a = g.pt(t, 300), b = o.g.pt(o.t, 300); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const best = (half, score, k, w) => { let b = null, bs = -1e9; segs.forEach(g => g.cell.forEach(c => { if (!free(g, c.t, half * (w ? g[w] : 1), k)) return; const v = score(g, c.t, c); if (v > bs) { bs = v; b = { g, t: c.t }; } })); return b; };
  const add = (to, n, o, z, y = .88, sz = 1, sx = 1) => { const p = o.g.pt(o.t, z); to.push([n, wx(p[0]), y, wz(p[1]), BACK_ANG[o.g.back], sz, sx]); }, thin = g => Math.min(1, (g.dep - 20) / 540);   // 얕게 그려진 조리대에서는 싱크볼·인덕션 깊이를 맞춰 줄여요
  const mid = (g, k) => { const c = g.cell.filter(q => q[k]); return c.length ? (c[0].t + c[c.length - 1].t) / 2 : null; };
  let sink = null, hob = null; const was = segs.map(g => g.cell.map(c => c.busy));
  for (const end of [0, 1]) {   // 인덕션 놓을 자리가 안 남으면 싱크볼을 한쪽 끝으로 밀어요
    segs.forEach((g, i) => g.cell.forEach((c, k) => { c.busy = was[i][k]; }));
    sink = best(380, (g, t) => { const m = mid(g, 'win'); if (g.at.sink != null) return 100 - Math.abs(t - g.at.sink * g.len) / 100; return   /* 도면에 그려진 자리 */ g.len / 1000 + (m != null ? 6 - Math.abs(t - m) / 400 : -Math.abs(t - g.len * .35) / 1000) - end * Math.min(...g.cell.filter(c => !c.front && !c.busy).map(c => Math.abs(c.t - t)).slice(0, 1), 9e3) / 100; }, 'front', 'ks');
    if (!sink) break; mark(sink.g, sink.t, 375 * sink.g.ks);
    hob = best(310, (g, t, c) => g.at.hob != null ? 100 - Math.abs(t - g.at.hob * g.len) / 100 : -Math.abs(dist(g, t, sink) - 1200) / 300 - (c.win ? 1.5 : 0) - (Math.min(t, g.len - t) < 420 ? .8 : 0), 'front', 'kh'); if (hob) break; }
  if (sink) { const k = thin(sink.g); add(base, 'kSink', sink, k < 1 ? 10 + 310 * k : Math.max(325, sink.g.dep / 2 + 10), .88, k, sink.g.ks); }
  if (hob) { mark(hob.g, hob.t, 300 * hob.g.kh); const z = hob.g.dep / 2 + 10; add(base, 'kHob', hob, z, .88, thin(hob.g), hob.g.kh);
    const side = (n, dx, dz) => add(deco, n, { g: hob.g, t: hob.t + (/[lb]/.test(hob.g.back) ? -dx : dx) }, z + dz * thin(hob.g), .889); const cab = d => (hob.g.cell.find(c => Math.abs(c.t - hob.t - (/[lb]/.test(hob.g.back) ? -d : d)) < 26) || {}).cab; if (KIT.kOven && hob.g.dep > 480) add(deco, 'kOven', hob, hob.g.dep + 16, 0); side('kPot', cab(145) && !cab(-145) ? -145 : 145, -105); side('kPan', -145, 100); }
  // 벽에 안 붙은 조리대(아일랜드)에는 꽃병과 사과 접시
  if (CALM && KIT.kGreens) fixtures.filter(f => f.kind === 'counter').forEach(f => { const r = f.rectMm; if (segs.some(g => overlap(g.r, r)) || r[2] - r[0] < 1100) return; const y = (f.heightM || .87) + .012, cy = wz((r[1] + r[3]) / 2); deco.push(['kGreens', wx(r[0] + (r[2] - r[0]) * .28), y, cy, 0, 1], ['dGreen', wx(r[0] + (r[2] - r[0]) * .68), y, cy, .2, 1]); });
  // 남은 자리에 살림을 놓아요. 빈 조리대도 절반쯤은 남겨요
  if (sink || hob) { let room = segs.reduce((a, g) => a + g.cell.filter(c => !c.busy).length * 50, 0) * .75; const near = (o, k) => o ? (g, t) => -Math.abs(dist(g, t, o) - k) / 100 : () => 0;
    for (const [n, sc] of CALM && KIT.kCut ? [['kCut', near(hob, 620)], [KIT.kGreens ? 'kGreens' : 'flowers', near(sink, 640)], ['kAmber', near(sink, 560)], ['tSoap', near(hob, 520)], ['kHerb', near(sink, 2600)]] : [...(baby ? [['kSteril', near(sink, 700)], ['kMilk', near(sink, 560)]] : []), ['kOils', near(hob, 460)], ['flowers', near(sink, 520)], ['kHerb', near(sink, 560)], ['kBoard', near(hob, 560)], ['kRice', near(hob, 2400)], ['kMugs', near(sink, 620)], ['kKettle', near(sink, 900)], ['kTools', near(hob, 480)], ['kCoffee', near(sink, 2200)], ['kJars', near(hob, 1100)], ['kToast', near(hob, 1500)], ['dFruit', near(sink, 1500)], ['kRack', near(sink, 650)], ['dWine', near(hob, 1900)], ['dBread', near(hob, 1300)]]) {
      if (!KIT[n]) continue;
      const [hx, hz] = propHalf(n), half = hx * 1000 + 25; if (half * 2 > room) continue; const wall = n === 'kBoard' || n === 'kCut', o = best(half, (g, t, c) => (hz * 2000 + 40 > g.dep ? -1e10 : 0) + sc(g, t) - (wall && c.win ? 9 : 0) - (n === 'kGreens' && g.cell.some(q => q.cab && Math.abs(q.t - t) < 170) ? 9 : 0) - (CALM && g !== (sink || hob).g ? 9 : 0)); if (!o) continue;
      mark(o.g, o.t, half); room -= half * 2; const c = o.g.cell.find(q => Math.abs(q.t - o.t) < 26), D = o.g.dep, B = 35 + hz * 1000;   // 상부장 밑이면 위에서도 보이게 조금 앞으로 꺼내요
      add(deco, n, o, wall ? B + 10 : c.cab ? Math.min(D - 40 - hz * 1000, 350 + hz * 1000) : Math.min(B + 40, D / 2), .88, n === 'kGreens' ? .76 : 1); } }
  // 욕실
  fxTops.filter(q => !fxOff.includes(q.i)).forEach(q => { const a = BACK_ANG[q.back], v = [Math.sin(a), Math.cos(a)], u = [v[1], -v[0]], r = q.r, hz = q.back === 't' || q.back === 'b', W = (hz ? r[2] - r[0] : r[3] - r[1]) / 1000, D = (hz ? r[3] - r[1] : r[2] - r[0]) / 1000, cx = wx((r[0] + r[2]) / 2), cz = wz((r[1] + r[3]) / 2);
    const put = (n, x, z, ry = 0) => deco.push([n, cx + u[0] * x + v[0] * z, q.y, cz + u[1] * x + v[1] * z, a + ry]);   // x: 옆, z: 앞(+)뒤(-)
    if (q.k === 'basin') { if (W >= .42) { put('tAmber', W / 2 - .055, -D / 2 + .13, -Math.PI / 2); if (KIT.dRose && W >= .5) put(W >= .75 ? 'dRose' : 'dMini', -W / 2 + .06, -D / 2 + .07); else put('tCup', -W / 2 + .05, -D / 2 + .07); } }
    else if (q.k === 'tank') { if (W >= .24 && !CALM) put('tRoll', 0, 0); }
    else if (q.k === 'tub') put('tBath', W / 2 - .22, -D / 2 + .042); });
  (house.booth || []).forEach(q => { if (!KIT.tShower) return; const r = q.rectMm, a = BACK_ANG[q.back], hz = q.back === 't' || q.back === 'b', x = hz ? (r[0] + r[2]) / 2 : q.back === 'l' ? r[0] : r[2], y = hz ? (q.back === 't' ? r[1] : r[3]) : (r[1] + r[3]) / 2; deco.push(['tShower', wx(x), 0, wz(y), a, 1], ['tSoap', wx(x + (hz ? r[2] - r[0] : 0) * .3), 1.06, wz(y + (hz ? 60 * (q.back === 't' ? 1 : -1) : (r[3] - r[1]) * .3)), a, 1]); });
  return [base, deco];
}
let fxKey = null, fxNow = [], shoeG = null;   // shoeG: 예시 배치의 현관 신발
function propsSync() {
  if (!KIT || !dollReady) return;
  const baby = (own() ? furn : stageAll.items).some(f => /^(crib|babyroom|change|foldchange|bumperbed|highchair|bouncer|babybath)$/.test(f.type)), key = `${baby}|${kit2On}:${fxOff}`;
  if (fxKey !== key) { fxKey = key; fxNow.forEach(propDrop); const [a, b] = fixtureProps(baby); fxNow = [propBuild(a), propBuild(b)]; propG.add(fxNow[0]); decorG.add(fxNow[1]); }
  decorG.visible = propsOn && !(bare && !own());   // '가구 전체 없애기'를 하면 살림도 치워요
  if (shoeG) shoeG.visible = propsOn;
  const one = (f, g, all, n) => { const list = propsFor(f, all, n), key = JSON.stringify(list); if ((g.userData.propKey || '[]') === key) return; if (g.userData.prop) propDrop(g.userData.prop); g.userData.propKey = key; const p = g.userData.prop = list.length ? propBuild(list) : null; if (p) { p.traverse(o => { if (g.userData.f && g.parent === furnG) o.userData.furn = g; }); g.add(p); } };
  const run = (all, gOf) => { const cnt = {}; all.forEach(f => { const g = gOf(f), k = FTYPES[f.type].m === 'bed' && f.w < 130 ? 'bedS' : f.type; cnt[k] = (cnt[k] || 0) + 1; if (g) one(f, g, all, cnt[k] - 1); }); };
  run(furn, f => f.g);
  if (stageAll.items.length) { const m = new Map(); dollG.children.forEach(g => { if (g.userData.ex) m.set(g.userData.ex, g); }); run(stageAll.items, f => m.get(f)); }
}
function setProps(on) { propsOn = on; try { localStorage.setItem('mj_props', on ? '1' : '0'); } catch (e) { } $('t-prop').setAttribute('aria-pressed', !on); propsSync(); }
$('t-prop').onclick = () => setProps(!propsOn); $('t-prop').setAttribute('aria-pressed', !propsOn);
// 예시 가구를 내 가구로 바꿔요: 보이는 모습 그대로 옮기고, 시점을 돌리다 눌리지 않게 모두 고정해 둬요. 고른 예시(src)에 해당하는 가구를 돌려줘요
let stageAll = { items: [] }; const stageG = new WeakMap();   // stageG: 예시 가구 → 화면에 그린 모양
// all: 옮길 예시 묶음, mine: 이미 놓은 내 가구(이것과 겹치는 예시는 빼요)
function adoptStage(src, all = stageAll, mine = null) {
  const { items } = all, art = f => FTYPES[f.type].m === 'art', out = items.map(f => ({ type: f.type, name: shortName(FTYPES[f.type]), w: f.w, d: f.d, h: f.h, x: f.x, y: f.y, ang: f.ang, color: f.color || null, lift: f.lift, ex: 1 }));   // 꾹 눌러야 잡히니 고정해 두지 않아요. 고른 뒤 바로 돌리고 늘리고 지울 수 있어요
  const under = (x, y, y0) => out.find(o => !o.lift && !art(o) && Math.abs(o.h / 100 - y0) < .1 && insideF(o, x, y));   // 이 높이에서 밑을 받치는 가구
  let n = 0; const tie = (o, p) => { p.key = p.key || 'k' + ++n; o.on = p.key; };
  out.forEach(o => {
    if (o.lift && !art(o)) { const p = under(o.x, o.y, o.lift); if (p) tie(o, p); }
    else if (o.type === 'chair') { const p = out.find(q => q.type === 'table' && samples(o).some(([x, y]) => insideF(q, x, y))); if (p) tie(o, p); }
  });
  bare = true;   // 이제 내 가구라서, 하나씩 다 지워도 예시가 다시 나타나지 않아요
  // 하나씩 addF로 넣으면 그때마다 다시 그리고 저장하니 한 번에 넣어요
  if (mine) { const hit = out.filter(o => clash(o, mine) && (samples(o).some(([x, y]) => insideF(mine, x, y)) || samples(mine).some(([x, y]) => insideF(o, x, y))));
    const gone = new Set(hit); out.forEach(o => { if (o.on && hit.some(h => h.key === o.on)) gone.add(o); }); for (let i = out.length; i--;) if (gone.has(out[i])) out.splice(i, 1); }
  out.forEach(o => { o.id = fid++; o.h0 = o.h; o.g = buildFurn(o); furnG.add(o.g); placeF(o); furn.push(o); });
  // 러그 끝이 벽에 살짝 들어가 있던 것은 벽에 맞게 줄여요 (빨간 걸림 표시가 뜨지 않게)
  out.filter(o => o.type === 'rug').forEach(o => { let n = 0; while (conflicts(o).length && n++ < 12) { if (o.w >= o.d) o.w -= 10; else o.d -= 10; } if (n) rebuildF(o); });
  // 일부러 가까이 붙여 둔 예시(소파 옆 의자, 벽에 기댄 협탁)는 옮기기 전까지 '걸려요'를 띄우지 않아요
  out.forEach(o => { if (conflicts(o).some(t => /벽|다른 가구/.test(t))) o.seat = [o.x, o.y, o.ang]; });
  refreshF(); if (typeof mjT === 'function') mjT('stage_adopt', { n: out.length });
  return out[items.indexOf(src)];
}
// ---------- 빛 지도 굽기 ----------
const lightG = new THREE.Group(); scene.add(lightG); let rlRoof = null, stagePut = [], stageLamps = [], bakeT = 0;
const HALO_TEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,150,.75)'); g.addColorStop(.35, 'rgba(255,200,125,.28)'); g.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; })();
// 햇빛 방향: 창이 가장 넓은 쪽에서 비스듬히 들어와요 (비슷하면 앞쪽)
const sunDir = new THREE.Vector3(-.42, .78, .9);
// 전등 하나의 빛: [x, y, 윗면 높이, 밝기, 빛 색(0 노란 전구색~1 하얀색), 번짐 크기, 빛 높이]. 종류마다 밝기와 색이 달라요 (js/lamps.js LIGHT)
function lampAt(f) {
  const v = FTYPES[f.type].v, q = (window.MJLamps && MJLamps.LIGHT[v || 'basic']) || { w: 1, c: .1, halo: 1 }, top = f.h / 100 + (f.lift || 0), a = (f.ang || 0) * Math.PI / 180, o = (q.dx || 0) * f.w * 10;
  return [f.x + Math.cos(a) * o, f.y + Math.sin(a) * o, top, q.w, q.c, q.halo, v ? (f.lift || 0) + f.h / 100 * q.y : top - (top > 1.2 ? .22 : .12)];
}
// 번진 불빛 그림은 카메라를 보고 서 있어서 뒤 벽을 가로지르면 잘린 줄이 생겨요. 화면 자리는 그대로 두고 깊이만 카메라 쪽으로 k(m) 당겨요
function haloNear(m, k) { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `mvPosition.xyz *= max(.3, 1. - ${k.toFixed(3)} / length(mvPosition.xyz));\n  gl_Position = projectionMatrix * mvPosition;`); }; m.customProgramCacheKey = () => 'halo' + k.toFixed(3); }
// 집 파일에 lights가 없으면 방 이름과 넓이에 맞춰 보이지 않는 천장등을 달아요: [세기, 빛 색(0 노란빛~1 흰빛)]
const ROOM_LIGHT = [[/욕실|화장실|샤워|파우더/, .6, .65], [/현관/, .46, .15], [/주방|식당/, .6, .5], [/거실/, .42, .08], [/서재|알파/, .55, .6], [/드레스|팬트리|창고/, .46, .45], [/다용도|세탁|보일러/, .55, .8], [/발코니|베란다|실외기|대피/, .16, .2], [/침실|안방|방/, .3, .05], [/./, .36, .2]];
function roomLights() {
  return rooms.filter(r => r.posMm).map(r => { const [, w, c] = ROOM_LIGHT.find(q => q[0].test(r.name || '방')), a = r.areaM2 || (r.shared || !r.rectMm ? 12 : (r.rectMm[2] - r.rectMm[0]) * (r.rectMm[3] - r.rectMm[1]) / 1e6), R = Math.max(1.5, Math.min(3, .75 * Math.sqrt(a) + .4)); return [r.posMm[0], r.posMm[1], 2.2, w, R, c]; });
}
function bakeLight() {
  if (!stageReady) return; bakeIn([fr[0] - 300, fr[1] - 300, fr[2] + 300, fr[3] + 300]);
}
function bakeIn(fr) {
  const S = 100, G = stageGrid(), W = Math.ceil((fr[2] - fr[0]) / S), D = Math.ceil((fr[3] - fr[1]) / S), n = W * D, wall = new Uint8Array(n), out = new Uint8Array(n), ctr = (i, j) => [fr[0] + (i + .5) * S, fr[1] + (j + .5) * S];
  const cover = (q, f) => { for (let j = Math.max(0, Math.floor((q[1] - fr[1]) / S)); j < Math.min(D, Math.ceil((q[3] - fr[1]) / S)); j++) for (let i = Math.max(0, Math.floor((q[0] - fr[0]) / S)); i < Math.min(W, Math.ceil((q[2] - fr[0]) / S)); i++) { const [x, y] = ctr(i, j), ox = Math.min(x + 50, q[2]) - Math.max(x - 50, q[0]), oy = Math.min(y + 50, q[3]) - Math.max(y - 50, q[1]); if (ox > 0 && oy > 0) f(j * W + i, ox * oy / 1e4); } };
  walls.concat(entry.map(d => d.rectMm)).forEach(q => { const thin = Math.min(q[2] - q[0], q[3] - q[1]) < 100; cover(q, (p, a) => { if (a > (thin ? .2 : .45)) wall[p] = 1; }); });
  for (let p = 0; p < n; p++) { const [x, y] = ctr(p % W, (p / W) | 0); if ([[-25, -25], [25, -25], [-25, 25], [25, 25]].every(([a, b]) => G.at(x + a, y + b) === -2)) out[p] = 1; }
  // 창마다 30cm 간격으로 빛점을 놓아요. 한쪽은 방, 다른 쪽은 바깥인 창만 빛이 들어와요
  const src = [], face = {}; windows.forEach(w => { const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1], L = hz ? r[2] - r[0] : r[3] - r[1], cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, th = (hz ? r[3] - r[1] : r[2] - r[0]) / 2;
    const side = sg => { for (let s = 60; s < 320; s += 50) { const v = G.at(cx + (hz ? 0 : sg * (th + s)), cy + (hz ? sg * (th + s) : 0)); if (v !== -1) return v; } return -2; }, a = side(-1), b = side(1); if ((a >= 0) === (b >= 0)) return;
    const sg = a >= 0 ? -1 : 1, k = Math.max(1, Math.round(L / 300)), big = Math.min(1, .45 + .55 * (1 - Math.min(1, (w.sillM || 0) / 1.1))); const f = (hz ? 'y' : 'x') + -sg; face[f] = (face[f] || 0) + L * big;
    for (let q = 0; q < k; q++) { const t = -L / 2 + L * (q + .5) / k; src.push([cx + (hz ? t : sg * (th + 60)), cy + (hz ? sg * (th + 60) : t), hz ? 0 : sg, hz ? sg : 0, L / k / 300 * big]); } });
  { const best = Object.keys(face).sort((a, b) => face[b] * (b === 'y1' ? 1.25 : 1) - face[a] * (a === 'y1' ? 1.25 : 1))[0] || 'y1'; const [x, z] = { y1: [-.42, .9], 'y-1': [-.42, -.9], x1: [.9, .42], 'x-1': [-.9, .42] }[best]; sunDir.set(x, .52, z); }
  const seen = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), m = Math.ceil(L / 70); for (let k = 1; k < m; k++) { const i = ((x0 + (x1 - x0) * k / m - fr[0]) / S) | 0, j = ((y0 + (y1 - y0) * k / m - fr[1]) / S) | 0; if (wall[j * W + i]) return false; } return true; };
  const lamps = stageLamps.concat(furn.filter(f => FTYPES[f.type].m === 'lamp').map(lampAt));
  // 집 파일에 적힌 집 자체의 등(lights: [x, y, 높이 m, 세기, 퍼짐 m]): 기구는 안 보이고 빛만 보여요. 퍼짐을 적으면 천장등처럼 넓고 고르게, 없으면 매입등처럼 동그랗게 비춰요. 가구를 모두 치우면 같이 꺼요
  const hidden = bare && !own() ? [] : Array.isArray(house.lights) ? house.lights : cozy() ? roomLights() : [];
  // 주방 상판 위 은은한 조명
  const kitchen = []; fixtures.filter(f => f.kind === 'counter').forEach(f => { const r = f.rectMm, hz = r[2] - r[0] >= r[3] - r[1], L = hz ? r[2] - r[0] : r[3] - r[1]; if (L < 1200) return; const k = Math.round(L / 600); for (let q = 0; q < k; q++) { const t = (q + .5) / k; kitchen.push([hz ? r[0] + L * t : (r[0] + r[2]) / 2, hz ? (r[1] + r[3]) / 2 : r[1] + L * t, 1.3, .16]); } });
  const A = new Float32Array(n), B = new Float32Array(n), K = new Float32Array(n);   // K: 빛 색(하얀 정도) × 밝기
  for (let p = 0; p < n; p++) { if (wall[p] || out[p]) continue; const [x, y] = ctr(p % W, (p / W) | 0);
    for (const [sx, sy, nx, ny, w] of src) { const dx = x - sx, dy = y - sy, d2 = (dx * dx + dy * dy) / 1e6, c = (dx * nx + dy * ny) / 1000; if (c < -.05 || d2 > 64) continue; const v = w * (c + .15) / (Math.sqrt(d2) + .3) / (d2 + .9); if (v > .004 && seen(sx, sy, x, y)) A[p] += v; }
    for (const [lx, ly, , w, R, kc] of hidden) { if (!R) continue; const q = ((x - lx) ** 2 + (y - ly) ** 2) / 1e6 / (R * R); if (q < 1 && seen(lx, ly, x, y)) { const v = w * (1 - q) ** 2; B[p] += v; K[p] += v * (kc || 0); } }
    for (const [lx, ly, , w, kc] of lamps.concat(hidden.filter(l => !l[4]).map(l => [l[0], l[1], l[2], l[3], l[5] || 0]), kitchen.map(l => l.concat(.5)))) { const d2 = ((x - lx) ** 2 + (y - ly) ** 2) / 1e6; if (d2 > 7) continue; const v = w * .42 / (d2 + .28) * (1 - d2 / 7) ** 2; if (v > .004 && seen(lx, ly, x, y)) { B[p] += v; K[p] += v * (kc || 0); } } }
  // 벽 칸은 옆 방 칸의 밝기를 이어받아, 경계가 검게 보이지 않게 해요
  for (let t = 0; t < 2; t++) for (const F of [A, B, K]) { const o = F.slice(); for (let p = 0; p < n; p++) if (wall[p] && !o[p]) { let m = 0; const x = p % W; for (const [d, ok] of [[-1, x > 0], [1, x < W - 1], [-W, p >= W], [W, p < n - W]]) if (ok) m = Math.max(m, o[p + d]); F[p] = m; } }
  const B0 = new Uint8Array(n);
  // 집 바깥쪽 벽면은 안쪽 불빛이 비치지 않게 고른 밝기로 둬요
  for (let p = 0; p < n; p++) { const x = p % W; if (out[p] || (wall[p] && (!x || x === W - 1 || p < W || p >= n - W || out[p - 1] || out[p + 1] || out[p - W] || out[p + W]))) { A[p] = .3; B[p] = 0; B0[p] = 255; } }
  const blur = (F, rad) => { for (const [st, len, ln, step] of [[W, D, W, 1], [1, W, D, W]]) { const line = new Float32Array(len), dd = st === W ? W : 1; for (let a = 0; a < ln; a++) { const o = a * step; for (let k = 0; k < len; k++) line[k] = F[o + k * dd]; for (let k = 0; k < len; k++) { let v = 0, c = 0; for (let q = -rad; q <= rad; q++) { const u = Math.min(len - 1, Math.max(0, k + q)), w = rad + 1 - Math.abs(q); v += line[u] * w; c += w; } F[o + k * dd] = v / c; } } } };
  // 구석 그늘: 벽과 가구가 차지한 자리를 부드럽게 번지게 해요
  const O = new Float32Array(n); for (let p = 0; p < n; p++) if (wall[p]) O[p] = 1; const solid = (q, k) => cover(q, (p, a) => { O[p] = Math.min(1, O[p] + a * k); });
  fixtures.forEach(f => (f.parts && f.parts.length ? f.parts : [f.rectMm]).forEach(q => solid(q, .8))); stagePut.concat(furn).filter(f => f.h >= 25).forEach(f => partRects(f).forEach(q => solid(q, .7)));
  for (let p = 0; p < n; p++) if (out[p]) O[p] = 0;
  blur(O, 3); for (let p = 0; p < n; p++) if (out[p]) O[p] *= .3; const px = new Uint8Array(n * 4);
  for (let p = 0; p < n; p++) { px[p * 4] = 255 * Math.sqrt(Math.min(1, A[p] * .5)); px[p * 4 + 1] = 255 * Math.sqrt(Math.min(1, B[p] * .7)); px[p * 4 + 2] = B0[p]; px[p * 4 + 3] = 255 * (1 - Math.min(1, O[p])); }
  const t = new THREE.DataTexture(px, W, D, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; if (RL.rlMap.value) RL.rlMap.value.dispose(); RL.rlMap.value = t; RL.rlMin.value.set(wx(fr[0]), wz(fr[1])); RL.rlInv.value.set(1000 / (W * S), 1000 / (D * S));
  if (cozy()) { const P = new Float32Array(n), Q = new Float32Array(n), C = new Float32Array(n); for (let p = 0; p < n; p++) if (wall[p]) C[p] = 1;
    stagePut.concat(furn).filter(f => f.h >= 25 && !(f.lift > 1) && FTYPES[f.type].m !== 'art').forEach(f => partRects(f).forEach(q => cover(q, (p, a) => { if (wall[p]) return; P[p] = Math.max(P[p], a); Q[p] = Math.max(Q[p], a * Math.min(1, (f.h / 100 + (f.lift || 0)) / 2.5)); })));
    blur(P, 2); blur(Q, 2); blur(C, 5); const o = new Uint8Array(n * 4); for (let p = 0; p < n; p++) { o[p * 4] = 255 * P[p]; o[p * 4 + 1] = 255 * Q[p]; o[p * 4 + 2] = 255 * C[p]; o[p * 4 + 3] = 255 * Math.min(1, K[p] / Math.max(.02, B[p])); }
    const t2 = new THREE.DataTexture(o, W, D, THREE.RGBAFormat); t2.minFilter = t2.magFilter = THREE.LinearFilter; t2.needsUpdate = true; if (RL.rlObj.value) RL.rlObj.value.dispose(); RL.rlObj.value = t2; }
  // 햇빛만 막는 보이지 않는 천장: 햇살이 창으로만 들어와 바닥에 창 모양이 생겨요
  lightG.children.slice().forEach(o => { lightG.remove(o); if (o.isMesh) o.geometry.dispose(); }); const V = [], I = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { if (out[j * W + i]) continue; let e = i; while (e < W && !out[j * W + e]) e++; const k = V.length / 3, x0 = wx(fr[0] + i * S), x1 = wx(fr[0] + e * S), z0 = wz(fr[1] + j * S), z1 = wz(fr[1] + (j + 1) * S); V.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1); I.push(k, k + 2, k + 1, k, k + 3, k + 2); i = e; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I);
  rlRoof = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); rlRoof.castShadow = true; rlRoof.customDepthMaterial = ROOF_DEPTH; rlRoof.renderOrder = -5; rlRoof.frustumCulled = false; lightG.add(rlRoof);
  // 아늑한 집 미니어처: 받침 위에 놓인 모형처럼 집 둘레에 부드러운 그림자를 깔아요
  if (cozy()) { const pad = 14, w2 = W + pad * 2, d2 = D + pad * 2, F = new Float32Array(w2 * d2); for (let p = 0; p < n; p++) if (!out[p]) F[(pad + ((p / W) | 0)) * w2 + pad + p % W] = 1;
    for (let k = 0; k < 3; k++) for (const [len, ln, st, nx] of [[w2, d2, 1, w2], [d2, w2, w2, 1]]) for (let a = 0; a < ln; a++) { const l = new Float32Array(len); for (let i = 0; i < len; i++) { let v = 0; for (let q = -3; q <= 3; q++) v += i + q < 0 || i + q >= len ? 0 : F[a * nx + (i + q) * st]; l[i] = v / 7; } for (let i = 0; i < len; i++) F[a * nx + i * st] = l[i]; }
    const c = document.createElement('canvas'); c.width = w2; c.height = d2; const x = c.getContext('2d'), im = x.createImageData(w2, d2); for (let p = 0; p < F.length; p++) { im.data[p * 4] = 84; im.data[p * 4 + 1] = 62; im.data[p * 4 + 2] = 44; im.data[p * 4 + 3] = 150 * F[p]; } x.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const m = new THREE.Mesh(new THREE.PlaneGeometry(w2 * S / 1000, d2 * S / 1000), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(wx(fr[0] + W * S / 2), -.31, wz(fr[1] + D * S / 2)); m.name = 'shade'; m.renderOrder = -6; lightG.add(m); }
  lamps.forEach(([x, y, , w, kc, hl, hy]) => { const cz = cozy(), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: cz ? .2 + .2 * w : .55, color: cz ? new THREE.Color(0xff9850).lerp(new THREE.Color(0xffe2c0), kc) : 0xffffff })); s.scale.setScalar((cz ? 1.15 : .6) * hl); haloNear(s.material, (cz ? .6 : .32) * hl); s.position.set(wx(x), hy, wz(y)); lightG.add(s); });
  lightMode();
}
// 목표 그림의 벽: 노란 베이지 대신 따뜻하고 밝은 크림색 (선형 값)
const WALL_WARM = new THREE.Color().setRGB(1.12, .925, .77), LEAF_WARM = new THREE.Color().setRGB(.98, .86, .735), LEAF_COZY = new THREE.Color().setRGB(.77, .675, .595);
[M.wall, SHELL.side].forEach(m => { m.shadowSide = THREE.DoubleSide; }); SHELL.side.userData.fill = true;   // 방구석 이음새로 햇빛이 실처럼 새지 않게
const WALL_COZY = new THREE.Color().setRGB(.605, .552, .53), WALL_ROOM = new THREE.Color().setRGB(.94, .88, .85), TOP_COZY = new THREE.Color(0xd6c8be).convertSRGBToLinear();   // 아늑한 집의 벽: 노란빛을 뺀 따뜻한 회베이지
const cozy = () => MOOD === 'cozy' && !(bare && !own());
// 보기 방식에 맞춰 햇빛·빛 지도의 세기를 정해요. 사진을 찍는 동안에는 꺼요(사진은 따로 맞춘 빛을 써요)
function lightMode(photo) {
  const mini = doll && mode === 'ov', on = !photo && !!RL.rlMap.value && (mini || mode !== 'ov') && !low;
  lightG.visible = on; RL.rlGrade.value = on && cozy() ? (mini ? 1 : .8) : 0; RL.rlCove.value = on && cozy() ? (mini ? 1 : .6) : 0; RL.rlIbl.value = on && cozy() ? (mini ? .26 : .45) : 1; RL.rlK.value.set(on ? (mini ? .95 : .45) : 0, on ? 2.1 : 0, on ? .8 : 0, mini ? MINI_H : 1); if (!on) { if (!photo) matLook(true); return; }
  M.wall.color.copy(cozy() ? mini ? WALL_COZY : WALL_ROOM : WALL_WARM); SHELL.side.color.copy(M.wall.color); RL.rlTile.value.set(...(mini ? cozy() ? [1.1, 1, .89] : [.97, .9, .81] : [1, 1, 1])); if (mini) M.wallTop.color.copy(cozy() ? TOP_COZY : DOLL_TOP); RL.rlObjK.value = cozy() && RL.rlObj.value ? 1 : 0; RL.rlLeaf.value.set(sunDir.x, sunDir.z, sunDir.y, mini && cozy() ? .72 : 0); RL.rlTint.value.set(...(cozy() ? [1, .76, .53] : [1, .66, .34])); M.leaf.color.copy(cozy() ? LEAF_COZY : LEAF_WARM); rlRoof.position.y = mini ? H * MINI_H - .008 : H + .004; lightG.children.forEach(o => { if (o.name === 'shade') o.visible = mini; }); sun.position.copy(sunDir).multiplyScalar(11);
  if (mini) { sun.color.set(0xffd8ac); sun.intensity = 3.3; sun2.color.set(0xfff3e4); sun2.position.set(1.5, 9, 5); sun2.intensity = .4; hemi.intensity = .36;
    if (cozy()) { RL.rlK.value.set(.22, 2.05, 1, MINI_H); sun.color.set(0xffcb98); sun.intensity = 4.4; sun2.intensity = 0; hemi.intensity = .48; renderer.toneMappingExposure = .91; } else renderer.toneMappingExposure = 1.02;
    [[M.cab, 0xe1d2c1], [M.cabDoor, 0xe8dac9], [M.woodDoor, 0xdccbb4], [M.gap, 0x6e6254]].forEach(([m, c]) => { if (cozy()) m.color.set(c).convertSRGBToLinear(); }); }   // 아늑한 집(mood): 해 질 무렵처럼 낮 빛을 낮추고 집 안 등이 방을 밝히게 해요
  else { sun.color.set(0xffd9a8); sun.intensity = 2.6; hemi.intensity = .5; sun2.intensity = .2; lamp.intensity = .4; renderer.toneMappingExposure = 1.08; sun2.color.set(0xdfeaf5);
    if (cozy()) { RL.rlK.value.set(.24, 1.35, 1, 1); sun.color.set(0xffcf8e); sun.intensity = 3; hemi.intensity = .5; renderer.toneMappingExposure = .96; sun2.intensity = 0; } }
}
function bakeSoon() { clearTimeout(bakeT); bakeT = setTimeout(bakeLight, 160); }
// ---------- 예시 배치 ----------
// 방 모양을 5cm 칸으로 나눠, 벽에 등을 대는 자리 중 문·창·붙박이·지나다니는 길을 막지 않는 가장 좋은 자리를 골라요.
// 가구의 앞면은 ang 0일 때 도면 아래쪽(+y)이에요. (0 아래, 90 왼쪽, 180 위, 270 오른쪽을 봐요)
const FRONT = { 0: [0, 1], 90: [-1, 0], 180: [0, -1], 270: [1, 0] };
function stageGrid() {
  const S = 50, W = Math.ceil((fr[2] - fr[0]) / S), D = Math.ceil((fr[3] - fr[1]) / S), own = new Int16Array(W * D).fill(-1), bl = new Uint8Array(W * D);
  const ctr = (i, j) => [fr[0] + (i + .5) * S, fr[1] + (j + .5) * S];
  const solid = walls.concat(windows.map(w => w.rectMm), doors.map(d => d.rectMm), entry.map(d => d.rectMm), [].concat(...fixtures.map(f => f.parts && f.parts.length ? f.parts : [f.rectMm])));
  solid.forEach(q => { for (let j = Math.max(0, Math.floor((q[1] - fr[1]) / S)); j < Math.min(D, Math.ceil((q[3] - fr[1]) / S)); j++) for (let i = Math.max(0, Math.floor((q[0] - fr[0]) / S)); i < Math.min(W, Math.ceil((q[2] - fr[0]) / S)); i++) {
    const [x, y] = ctr(i, j); if (x > q[0] && x < q[2] && y > q[1] && y < q[3]) bl[j * W + i] = 1; } });
  // 벽 조각 사이 25cm 이하의 좁은 틈은 막아요: 집 바깥이 틈으로 새어 들어와 방을 잘못 나누지 않게
  const b0 = bl.slice(); for (let p = 0; p < W * D; p++) { if (!b0[p]) continue; for (const [d, m] of [[1, W - 1 - p % W], [W, D - 1 - ((p / W) | 0)]]) for (let k = 2; k <= Math.min(6, m); k++) if (b0[p + d * k]) { for (let t = 1; t < k; t++) bl[p + d * t] = 1; break; } }
  // 방 이름 자리와 집 바깥에서 동시에 퍼져 나가요: 벽 없이 트인 거실·주방은 가까운 쪽 이름을 따라가요
  let q = []; const seed = (p, k) => { if (!bl[p] && own[p] < 0) { own[p] = k; q.push(p); } };
  for (let i = 0; i < W; i++) { seed(i, 999); seed((D - 1) * W + i, 999); } for (let j = 0; j < D; j++) { seed(j * W, 999); seed(j * W + W - 1, 999); }
  rooms.forEach((r, k) => { let b = -1, bd = 1e9; for (let p = 0; p < W * D; p++) { if (bl[p] || own[p] >= 0) continue; const [x, y] = ctr(p % W, (p / W) | 0), d = Math.hypot(x - r.posMm[0], y - r.posMm[1]); if (d < bd) { bd = d; b = p; } } if (b >= 0 && bd < 800) seed(b, k); });
  while (q.length) { const n = []; for (const p of q) { const x = p % W; for (const [d, ok] of [[-1, x > 0], [1, x < W - 1], [-W, p >= W], [W, p < W * (D - 1)]]) { const t = p + d; if (ok && !bl[t] && own[t] < 0) { own[t] = own[p]; n.push(t); } } } q = n; }
  // 방 번호(0~), 막힌 곳 -1, 집 바깥 -2
  const at = (x, y) => { const i = Math.floor((x - fr[0]) / S), j = Math.floor((y - fr[1]) / S); if (i < 0 || j < 0 || i >= W || j >= D) return -2; const p = j * W + i; return bl[p] ? -1 : own[p] === 999 ? -2 : own[p]; };
  return { W, D, own, ctr, at };
}
function dollStage(full) {
  const G = stageGrid(), { at } = G, put = stagePut = []; stageLamps = [];   // put: 자리를 차지한 예시 가구
  const tall = f => f.h >= 5;
  // 문·통로 앞 60cm와 1인칭 시작 자리는 비워 둬요
  const keep = [[st.posMm[0] - 350, st.posMm[1] - 350, st.posMm[0] + 350, st.posMm[1] + 350]];
  { const a = Math.atan2(st.lookAtMm[1] - st.posMm[1], st.lookAtMm[0] - st.posMm[0]), x = st.posMm[0] + Math.cos(a) * 600, y = st.posMm[1] + Math.sin(a) * 600; keep.push([x - 350, y - 350, x + 350, y + 350]); }
  doors.concat(entry).forEach(d => { const r = d.rectMm; keep.push(r[2] - r[0] >= r[3] - r[1] ? [r[0], r[1] - 600, r[2], r[3] + 600] : [r[0] - 600, r[1], r[2] + 600, r[3]]); });
  const inR = (q, x, y) => x > q[0] && x < q[2] && y > q[1] && y < q[3];
  const winAt = (x, y, m) => windows.some(w => inR([w.rectMm[0] - m, w.rectMm[1] - m, w.rectMm[2] + m, w.rectMm[3] + m], x, y));
  let bal = [];
  // 발코니로 나가는 큰 창 앞 가운데도 비워 둬요 (양쪽이 모두 방이고 바닥까지 내려온 창)
  windows.forEach(w => { const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1], x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2, m = (hz ? r[3] - r[1] : r[2] - r[0]) / 2 + 100; if ((w.sillM ?? 1) > .3 || Math.max(r[2] - r[0], r[3] - r[1]) < 1200) return;
    if (hz ? at(x, y - m) >= 0 && at(x, y + m) >= 0 : at(x - m, y) >= 0 && at(x + m, y) >= 0) bal.push(hz ? [x - 400, r[1] - 500, x + 400, r[3] + 500] : [r[0] - 500, y - 400, r[2] + 500, y + 400]); });
  const mk = (type, opt, x, y, ang) => { const t = FTYPES[type]; return Object.assign({ type, name: t.n, w: t.w, d: t.d, h: t.h }, opt, { x, y, ang }); };
  const blocked = f => { const c = furn, dv = doorsOn_; furn = c.concat(put.filter(tall)); doorsOn_ = true; const v = conflicts(f).length > 0; furn = c; doorsOn_ = dv; return v; };
  const fits = (f, k, o = {}) => {
    const pts = samples(f, 8, 10); if (!pts.every(([x, y]) => [].concat(k).includes(at(x, y)))) return false;
    if (!o.tight && pts.some(([x, y]) => keep.some(q => inR(q, x, y)) || bal.some(q => inR(q, x, y)))) return false;
    if (blocked(f)) return false;
    if (o.gap) { const v = FRONT[f.ang], g = Object.assign({}, f, { d: o.gap / 10, h: 10, x: f.x + v[0] * (f.d * 5 + o.gap / 2), y: f.y + v[1] * (f.d * 5 + o.gap / 2) });   // 앞쪽에 설 자리
      if (samples(g, 5, 30).some(([x, y]) => at(x, y) < 0 || put.some(p => tall(p) && insideF(p, x, y)))) return false; }
    return true; };
  // 걸어 다닐 길 확인: 이 가구를 놓아도 원래 갈 수 있던 방에 모두 걸어갈 수 있는지 (10cm 칸, 몸 반지름 23cm)
  const WS = 100, WW = Math.ceil((fr[2] - fr[0]) / WS), WD = Math.ceil((fr[3] - fr[1]) / WS), wxy = p => [fr[0] + (p % WW + .5) * WS, fr[1] + (((p / WW) | 0) + .5) * WS]; let wBase = null;
  const flood = list => { const bl = wBase.slice(), seen = new Uint8Array(WW * WD), cnt = {}; let s0 = -1, sd = 1e9;
    for (const f of list) { const m = Math.hypot(f.w, f.d) * 5 + 240; for (let p = 0; p < bl.length; p++) { if (bl[p]) continue; const [x, y] = wxy(p); if (Math.abs(x - f.x) < m && Math.abs(y - f.y) < m && hitsFurn(x, y, 230, [f])) bl[p] = 1; } }
    for (let p = 0; p < bl.length; p++) if (!bl[p]) { const [x, y] = wxy(p), d = Math.hypot(x - st.posMm[0], y - st.posMm[1]); if (d < sd) { sd = d; s0 = p; } }
    if (s0 < 0) return cnt; const q = [s0]; seen[s0] = 1;
    while (q.length) { const p = q.pop(), i = p % WW, k = at(...wxy(p)); cnt[k] = (cnt[k] || 0) + 1; for (const n of [i ? p - 1 : -1, i < WW - 1 ? p + 1 : -1, p - WW, p + WW]) if (n >= 0 && n < bl.length && !bl[n] && !seen[n]) { seen[n] = 1; q.push(n); } }
    return cnt; };
  const walkable = f => { if (!tall(f)) return true;
    if (!wBase) { wBase = new Uint8Array(WW * WD); for (let p = 0; p < wBase.length; p++) { const [x, y] = wxy(p); if (COL.some(r => nearRect(r, x, y, 230))) wBase[p] = 1; } }
    const c = put.filter(tall), a = flood(c), b = flood(c.concat(f)); return Object.keys(a).every(k => k < 0 || a[k] < 4 || (b[k] || 0) >= a[k] * .35); };
  const show = f => { if (FTYPES[f.type].m === 'lamp') stageLamps.push(lampAt(f)); dollPlace(f.type, f.x, f.y, f.ang, { w: f.w, d: f.d, h: f.h, ...(f.color ? { color: f.color } : {}), ...(f.lift ? { y: f.lift } : {}) }); return f; };
  const add = f => { put.push(f); return show(f); };
  // 벽에 등을 대고 놓기
  const onWall = (type, k, opt, o, score, list) => {   // list를 주면 놓지 않고 가능한 자리만 모아요
    if (k < 0) return null; const no = []; for (let n = 0; n < 8; n++) { let best = null, bs = -1e9;
    for (const ang of [0, 90, 180, 270]) { const v = FRONT[ang], f = mk(type, opt, 0, 0, ang), hd = f.d * 5;
      for (let j = 0; j < G.D; j += 2) for (let i = 0; i < G.W; i += 2) {
        if (G.own[j * G.W + i] !== k) continue; const [x, y] = G.ctr(i, j); let b = -1;
        for (let s = 0; s <= 110 && b < 0; s += 10) if (at(x - v[0] * (hd + s), y - v[1] * (hd + s)) !== k) b = s;
        if (b < 0) continue; f.x = x - v[0] * (b - 15); f.y = y - v[1] * (b - 15);
        // 등 뒤 양 끝이 모두 막힌 벽이어야 해요 (통로를 등지지 않게)
        const hw = f.w * 5 - 40, bx = f.x - v[0] * (hd + 60), by = f.y - v[1] * (hd + 60);
        if ([-hw, 0, hw].some(s => at(bx + v[1] * s, by + v[0] * s) !== -1)) continue;
        if (o.wall && [-hw, hw].some(s => { const px = bx + v[1] * s, py = by + v[0] * s; return fixtures.some(q => q.kind !== 'shaft' && (q.parts && q.parts.length ? q.parts : [q.rectMm]).some(r => inR(r, px, py))); })) continue;   // 조리대·장을 등지지 않게
        const win = [-hw, 0, hw].some(s => winAt(bx + v[1] * s, by + v[0] * s, 60)), sc = list ? 0 : score(f, win, v); if (sc <= bs && !list) continue;
        if (list && win) continue; if (no.some(q => Math.hypot(q.x - f.x, q.y - f.y) < 300)) continue;
        if (fits(f, k, o)) { if (list) { list.push(Object.assign({}, f)); continue; } bs = sc; best = Object.assign({}, f); }
      } }
    if (!best || walkable(best)) return best && add(best); no.push(best); } return null; };   // 길을 막으면 다음으로 좋은 자리를 찾아요
  // 가운데에 놓기: 원하는 곳에서 가장 가까운 빈자리
  const near = (type, k, opt, x0, y0, ang, max, o = {}) => { if ([].concat(k)[0] < 0) return null; const no = []; for (let n = 0; n < 8; n++) { let best = null, bd = max;
    for (let j = 0; j < G.D; j += 2) for (let i = 0; i < G.W; i += 2) { if (![].concat(k).includes(G.own[j * G.W + i])) continue; const [x, y] = G.ctr(i, j), d = Math.hypot(x - x0, y - y0); if (d >= bd || no.some(q => Math.hypot(q.x - x, q.y - y) < 300)) continue; const f = mk(type, opt, x, y, ang); if (fits(f, k, o)) { bd = d; best = f; } }
    if (!best || walkable(best)) return best && add(best); no.push(best); } return null; };
  let tree = null, lounge = null;   // 트리는 식탁까지 놓은 다음 남은 자리에 놓아요
  const at1 = (type, k, opt, x, y, ang, o) => { const f = mk(type, opt, x, y, ang); return fits(f, k, o) ? add(f) : null; };
  const run = (x, y, dx, dy, k, max) => { let n = 0; while (n < max && at(x + dx * n, y + dy * n) === k) n += 50; return n; };
  const sides = f => { let n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(f.x + a * (f.w * 5 + 150), f.y + b * (f.d * 5 + 150)) === -1) n++; return n; };   // 구석일수록 커요
  const now = new Date(), xmas = now.getMonth() === 11 || now.getMonth() === 10 && now.getDate() >= 25 || !now.getMonth() && now.getDate() === 1, TREE = xmas ? ['xtree', 65, 125, 55, 110] : ['plant', 55, 130, 50, 120];   // 크리스마스 트리는 11/25~1/1에만, 그 밖에는 잎이 큰 화분
  const pre = full && Array.isArray(house.stage) ? house.stage.map(f => f.type === 'xtree' && !xmas ? { ...f, type: 'plant', w: 50, d: 50, h: 120 } : f) : null;   // 집 파일에 손으로 짠 예시 배치(stage)가 있으면 그대로 써요
  const find = (re, always) => pre && !always ? -1 : rooms.findIndex(r => re.test(r.name));
  const L = find(/거실/), K = find(/주방|식당/), ONE = L >= 0 && /침실|안방/.test(rooms[L].name);   // ONE: 거실과 침실이 한 방인 집(원룸 등)
  beds = pre ? [] : rooms.map((r, i) => [i, /안방/.test(r.name) ? 0 : +((r.name.match(/침실\s*(\d)/) || [])[1] || 0)]).filter(([i, n]) => /안방|침실\s*\d/.test(rooms[i].name) && !(ONE && i === L)).sort((a, b) => a[1] - b[1]).map(q => q[0]), at0 = re => beds.find(i => re.test(rooms[i].name)) ?? -1;   // 안방이 따로 있으면 안방이 첫 번째 침실이에요
  const B1 = at0(/안방/) >= 0 ? at0(/안방/) : at0(/침실\s*1/), B2 = B1 >= 0 && /안방/.test(rooms[B1].name) ? beds.find(i => i !== B1) ?? -1 : at0(/침실\s*2/), B3 = beds.find(i => i !== B1 && i !== B2) ?? -1, A = find(/알파|서재/), E = find(/현관$/, true), ST = find(/현관\s*창고|창고/, true);
  const plant = (k, s, type = 'plant', h = 105) => onWall(type, k, { w: 42 * s, d: 42 * s, h: h * s }, {}, (f, w) => sides(f) * 10 + (w ? 4 : 0));   // 방마다 다른 나무를 놓아요
  // 가구 뒤 벽에 액자 걸기 (창·빈 곳에는 안 걸어요)
  const frame = (f, w, h, type = 'art') => { const v = FRONT[f.ang], x = f.x - v[0] * (f.d * 5 - 25), y = f.y - v[1] * (f.d * 5 - 25);
    if ([-w * 5, 0, w * 5].every(s => { const bx = x - v[0] * 120 + v[1] * s, by = y - v[1] * 120 + v[0] * s; return at(bx, by) === -1 && !winAt(bx, by, 60) && !fixtures.some(q => inR(q.rectMm, bx, by)); })) dollPlace(type, x, y, f.ang, { w, d: 4, h, y: .7 }); };
  if (pre) pre.forEach(q => { if (!FTYPES[q.type]) return; const { type, x, y, ang, ...opt } = q, f = mk(type, opt, x, y, ang); if (f.lift || f.h < 5 || type === 'art') show(f); else add(f); });
  if (!full) {   // 이미 가구를 놓은 집: 빈 구석에 소품만 조금
    if (L >= 0) { plant(L, 1, 'olive', 125); onWall('lamp', L, { w: 36, d: 36, h: 150 }, {}, f => sides(f)); } plant(B1, .85, 'sanse', 95); return;
  }
  // 냉장고: 조리대 끝 바로 옆 벽에 먼저 자리를 잡아요 (키 큰 장과 조리대 사이 빈 칸이 있으면 거기)
  if (K >= 0) { const cs = [].concat(...fixtures.filter(q => q.kind === 'counter').map(q => q.parts && q.parts.length ? q.parts : [q.rectMm])), gapTo = (f, r) => { const hw = FRONT[f.ang][0] ? f.d * 5 : f.w * 5, hd = FRONT[f.ang][0] ? f.w * 5 : f.d * 5; return Math.hypot(Math.max(0, r[0] - f.x - hw, f.x - hw - r[2]), Math.max(0, r[1] - f.y - hd, f.y - hd - r[3])); };
    const nearC = f => Math.min(...cs.map(r => gapTo(f, r)));
    // 조리대 쪽으로 걸어갈 수 있는 자리만 (벽 너머 팬트리에는 놓지 않아요)
    const open = f => { const v = FRONT[f.ang], x = f.x + v[0] * (f.d * 5 + 300), y = f.y + v[1] * (f.d * 5 + 300); return cs.some(r => { const a = Math.max(r[0], Math.min(r[2], x)), b = Math.max(r[1], Math.min(r[3], y)), n = Math.ceil(Math.hypot(a - x, b - y) / 60); for (let i = 1; i < n; i++) if (walls.some(w => inR(w, x + (a - x) * i / n, y + (b - y) * i / n))) return false; return true; }); };
    // 양옆이 장·조리대·벽으로 막힌 칸(냉장고 자리)이 가장 좋아요
    const niche = f => { const v = FRONT[f.ang]; return [-1, 1].every(s => at(f.x + v[1] * s * (f.w * 5 + 90), f.y + v[0] * s * (f.w * 5 + 90)) === -1); };
    const score = (f, max) => { const g = nearC(f); return g > Math.abs(max) || max < 0 && !niche(f) || !open(f) ? -1e9 : 1000 - g / 10 + sides(f) * 12 + (rooms[K].posMm ? -Math.hypot(f.x - rooms[K].posMm[0], f.y - rooms[K].posMm[1]) / 400 : 0); };
    const ks = L >= 0 && L !== K && at(...rooms[L].posMm) >= 0 ? [K, L] : [K], put1 = (type, w, d, max, tight) => ks.some(k => onWall(type, k, { w, d, h: 180, color: '#dcd6cc' }, { gap: 500, wall: true, tight }, f => score(f, max)));
    const sz = ONE ? [['fridge1', 62, 66], ['fridge1', 55, 60]] : [['fridge4', 91, 76], ['fridge1', 70, 70], ['fridge1', 60, 65]];
    if (cs.length) [-1800, 120, 1500].some(max => sz.some(([type, w, d]) => put1(type, w, d, max) || d < 70 && put1(type, w, d, max, true))); }   // 냉장고 칸 → 조리대 바로 옆 → 1.5m 안
  if (ONE) bedroom(L, B1 < 0, true);   // 한 방에서 자고 지내는 집은 침대부터 놓아요
  if (L >= 0) {
    const c = rooms[L].posMm, TV = { w: 170, d: 38, h: 42, color: '#b98f62' }, tvs = [];
    onWall('tv', L, TV, { gap: 600 }, null, tvs); if (!tvs.length) { TV.w = 120; onWall('tv', L, TV, { gap: 600 }, null, tvs); }   // 창을 가리지 않고 TV를 둘 수 있는 자리들
    // 소파와 마주 보는 TV 자리: 옆으로 어긋난 정도가 작을수록 좋아요
    const facing = f => { const v = FRONT[f.ang]; let b = null, bo = 900; for (const t of tvs) { if (t.ang !== (f.ang + 180) % 360) continue; const dist = v[0] ? (t.x - f.x) * v[0] : (t.y - f.y) * v[1], off = Math.abs(v[0] ? t.y - f.y : t.x - f.x); if (dist > 1900 && dist < 4800 && off < bo) { bo = off; b = t; } } return b && [b, bo]; };
    const sofa = !ONE && onWall('sofa', L, { w: 205, d: 92, h: 82, color: '#8b8c76' }, { gap: 900 }, (f, w, v) => { const t = facing(f); return (w ? -40 : 0) + (t ? 40 - t[1] / 40 : 0) - Math.hypot(f.x - c[0], f.y - c[1]) / 300; })
      || onWall('sofa2', L, { w: 150, d: 85, h: 80, color: '#8b8c76' }, { gap: 700 }, (f, w) => (w ? -40 : 0) - Math.hypot(f.x - c[0], f.y - c[1]) / 300);
    if (sofa) { const v = FRONT[sofa.ang], opp = (sofa.ang + 180) % 360;
      const m = facing(sofa), tv = m && fits(m[0], L, { gap: 600 }) ? add(m[0]) : onWall('tv', L, TV, { gap: 600 }, (f, w) => w ? -1e9 : f.ang === sofa.ang ? -200 : -Math.hypot(f.x - sofa.x, f.y - sofa.y) / 300);
      const face = tv && tv.ang === opp, dist = face ? Math.abs(v[0] ? tv.x - sofa.x : tv.y - sofa.y) : 2400;
      if (tv) { show(mk('tvset', { w: Math.min(125, tv.w - 10), d: 24, h: 80, lift: .42 }, tv.x, tv.y, tv.ang)); if (tv.w >= 150) { const q = FRONT[tv.ang]; show(mk('lampmush', { w: 28, d: 28, h: 36, lift: .42 }, tv.x + q[1] * (tv.w * 5 - 170), tv.y + q[0] * (tv.w * 5 - 170), tv.ang)); } }
      const rx = sofa.x + v[0] * Math.min(1150, dist / 2), ry = sofa.y + v[1] * Math.min(1150, dist / 2);
      show(mk('rug', { w: 240, d: Math.max(120, Math.min(180, dist / 10 - 70)), h: 1, color: '#e3d7c3' }, rx, ry, sofa.ang));
      at1('coffee', L, { w: 95, d: 50, h: 36, color: '#b98f62' }, sofa.x + v[0] * 1000, sofa.y + v[1] * 1000, sofa.ang, { tight: true });
      frame(sofa, 130, 56, 'artset');
      // 라운지 의자: 러그 옆에서 탁자를 보게, 옆에는 작은 탁자
      lounge = () => { const u = [v[1], v[0]]; let ch = null; for (const go of [1050, 1300, 800, 1550]) for (const s of [1, -1]) for (const far of [1450, 1650, 1300, 1200, 1120]) { if (ch) break; const ang = +Object.keys(FRONT).find(a => FRONT[a][0] === -s * u[0] && FRONT[a][1] === -s * u[1]), x = sofa.x + v[0] * go + u[0] * s * far, y = sofa.y + v[1] * go + u[1] * s * far, f = mk('lounge', { color: '#e6d9c2' }, x, y, ang); if (fits(f, L, {}) && walkable(f)) ch = add(f);
        if (ch) for (const q of [-1, 1]) { const t = mk('side', { w: 42, d: 42, h: 48, color: '#b98f62' }, x + v[0] * q * 640, y + v[1] * q * 640, 0); if (fits(t, L, {}) && walkable(t)) { add(t); break; } } } };
      // 작은 크리스마스 트리: 소파·TV 가까운 구석. 창 바로 앞이나 앞쪽 벽에 가려 안 보이는 자리는 피해요
      tree = () => onWall(TREE[0], L, { w: TREE[1], d: TREE[1], h: TREE[2] }, {}, (f, w) => sides(f) * 8 - Math.hypot(f.x - rx, f.y - ry) / 250 - (winAt(f.x, f.y, 700) ? 25 : 0) - (run(f.x, f.y, 0, 1, L, 1200) < 1000 ? 14 : 0))
        || near(TREE[0], L, { w: TREE[3], d: TREE[3], h: TREE[4] }, rx, ry, 0, 4000);
      onWall('lamp', L, { w: 36, d: 36, h: 150 }, {}, f => sides(f) * 4 - Math.hypot(f.x - sofa.x, f.y - sofa.y) / 100);
    }
    plant(L, 1.15, 'olive', 120); onWall('purifier', L, { w: 34, d: 34, h: 68 }, {}, (f, w) => (w ? -20 : 0) + sides(f) * 5);
  }
  if (K >= 0) { const c = rooms[K].posMm, both = L >= 0 ? [K, L] : [K]; let t = null, six = false, flat = true;
    // 의자까지 들어가는 자리를 찾아요: 6인용이 안 되면 4인용
    for (const [w, d, n, far] of [[180, 185, 6, 2600], [125, 180, 4, 2600], [80, 165, 2, 2600], [125, 180, 4, 4500]]) { const no = [], sep = far > 2600 ? 700 : 150; for (let tryN = 0; tryN < (far > 2600 ? 12 : 6); tryN++) { let bd = far; t = null;
      for (const a of [true, false]) for (let j = 0; j < G.D; j += 2) for (let i = 0; i < G.W; i += 2) { if (!both.includes(G.own[j * G.W + i])) continue; const [x, y] = G.ctr(i, j), q = Math.hypot(x - c[0], y - c[1]); if (q >= bd || no.some(e => Math.hypot(e.x - x, e.y - y) < sep)) continue;
        const z = { type: 'box', w: a ? w : d, d: a ? d : w, h: 73, ang: 0, x, y }; if (fits(z, both)) { bd = q; t = z; flat = a; } }
      if (!t || walkable(t)) break; no.push(t); t = null; }
      if (t) { put.push(t); six = n; dollPlace('table', t.x, t.y, flat ? 0 : 90, { w, d: 78, h: 73, color: '#b98f62' }); break; } }
    if (t) { for (const s of [-1, 1]) for (const o of six === 6 ? [-560, 0, 560] : six === 4 ? [-300, 300] : [0]) dollPlace('chair', flat ? t.x + o : t.x + s * 560, flat ? t.y + s * 560 : t.y + o, flat ? (s < 0 ? 0 : 180) : (s < 0 ? 270 : 90), { w: 44, d: 48, h: 82, color: '#c9a77c' }); }
  }
  if (lounge) lounge(); if (tree) tree();
  // 침실: 창이 아닌 벽에 머리를 대고, 양쪽에 협탁이 들어가며 벽 가운데에 가까운 자리를 먼저 골라요
  function bedroom(k, main, one) { if (k < 0) return; let bed = null;
    const keepBal = bal; for (const b of [bal, []]) { if (bed || b !== bal && !bal.length) break; bal = b;   // 자리가 없을 만큼 좁으면 발코니 창 앞을 조금 가리더라도 침대는 놓아요
    for (const [type, opt] of one ? [['bedSS', { color: '#c9a07a' }], ['bedS', { color: '#c9a07a' }]] : main ? [['bed', { color: '#c9a07a' }], ['bedSS', { color: '#c9a07a' }], ['bedS', { color: '#c9a07a' }]] : [['bedS', { color: '#c9a07a' }]]) {
      bed = onWall(type, k, opt, { gap: one ? 250 : 350 }, (f, w, v) => { const hw = f.w * 5 + 30, hx = f.x - v[0] * (f.d * 5 - 200), hy = f.y - v[1] * (f.d * 5 - 200), u = [v[1], v[0]];
        const a = run(hx + u[0] * hw, hy + u[1] * hw, u[0], u[1], k, 2500), b = run(hx - u[0] * hw, hy - u[1] * hw, -u[0], -u[1], k, 2500);
        const foot = run(f.x + v[0] * (f.d * 5 + 20), f.y + v[1] * (f.d * 5 + 20), v[0], v[1], k, 1500);
        return main ? (w ? -80 : 0) + (a >= 450 ? 15 : 0) + (b >= 450 ? 15 : 0) - Math.abs(a - b) / 60 + Math.min(foot, 1000) / 50 : (w ? -30 : 0) + (run(f.x, f.y, 0, 1, k, 1500) < 1200 ? -8 : 0) + (Math.min(a, b) < 150 ? 20 : 0) + Math.max(a, b) / 200 + Math.min(foot, 800) / 80; });
      if (bed) break; } }
    bal = keepBal;
    if (bed) { const v = FRONT[bed.ang], u = [v[1], v[0]];
      for (const s of main ? [-1, 1] : [-1, 1]) { const x = bed.x - v[0] * (bed.d * 5 - 200) + u[0] * s * (bed.w * 5 + 230), y = bed.y - v[1] * (bed.d * 5 - 200) + u[1] * s * (bed.w * 5 + 230);
        const n = at1('night', k, { w: 40, d: 38, h: 48, color: '#b98f62' }, x, y, bed.ang, { tight: true }); if (n) show(mk('lampmush', { w: 30, d: 30, h: 38, lift: .48 }, x + u[0] * s * 60 - v[0] * 50, y + u[1] * s * 60 - v[1] * 50, 0)); }
      frame(bed, main ? 90 : 60, 50, main ? 'art' : 'arthill');
      show(mk('rug', { w: bed.w + (main ? 90 : 60), d: 150, h: 1, color: '#ddd0ba' }, bed.x + v[0] * 420, bed.y + v[1] * 420, bed.ang)); }
    if (one) { const d = onWall('desk', k, { w: 100, d: 50, h: 73, color: '#c9a77c' }, { gap: 600 }, (f, w) => (w ? -20 : 0) + sides(f) * 3);
      if (d) { const v = FRONT[d.ang]; at1('chair', k, { w: 44, d: 48, h: 82, color: '#c9a77c' }, d.x + v[0] * 540, d.y + v[1] * 540, (d.ang + 180) % 360, { tight: true }); }
      return; }
    if (main) onWall('drawer', k, { w: 90, d: 42, h: 80, color: '#c49c6c' }, { gap: 600 }, (f, w) => (w ? -50 : 0) + sides(f) * 6);
    else { const d = onWall('desk', k, { w: 105, d: 55, h: 73, color: '#c9a77c' }, { gap: 650 }, (f, w) => (w ? 6 : 0) + sides(f) * 3);
      if (d) { const v = FRONT[d.ang]; at1('chair', k, { w: 44, d: 48, h: 82, color: '#c9a77c' }, d.x + v[0] * 540, d.y + v[1] * 540, (d.ang + 180) % 360, { tight: true }); }
      onWall('shelf', k, { w: 75, d: 30, h: 140, color: '#c49c6c' }, { gap: 450 }, (f, w) => (w ? -50 : 0) + sides(f) * 6); }
    if (main) plant(k, .85, 'areca', 150); else plant(k, .8, k % 2 ? 'sanse' : 'monstera', k % 2 ? 100 : 90); }
  // 아이방: 서재가 따로 있으면 두 번째 침실을 아이방으로 꾸며요
  const kids = k => { if (k < 0) return; const c = rooms[k].posMm;
    const bed = onWall('kidbed', k, { w: 98, d: 198, h: 78, color: '#dcbd98' }, { gap: 350 }, (f, w, v) => (w ? -30 : 0) + sides(f) * 12 + (run(f.x, f.y, 0, 1, k, 1500) < 1200 ? -8 : 0));
    const low = onWall('lowshelf', k, { w: 82, d: 32, h: 56 }, { gap: 450 }, (f, w) => (w ? -30 : 0) + sides(f) * 6 - (bed ? Math.hypot(f.x - bed.x, f.y - bed.y) / 400 : 0) - (run(f.x, f.y, 0, 1, k, 900) < 600 ? 10 : 0)); if (low) show(mk('lamprabbit', { w: 28, d: 26, h: 44, lift: .57 }, low.x, low.y, low.ang));
    onWall('tent', k, { w: 105, d: 105, h: 145 }, { gap: 300 }, (f, w) => (w ? -6 : 0) + sides(f) * 8 - (run(f.x, f.y, 0, 1, k, 1500) < 1100 ? 14 : 0)) || onWall('kidshelf', k, { w: 75, d: 32, h: 82 }, { gap: 400 }, (f, w) => (w ? -20 : 0) + sides(f) * 5);
    const r = near('rocker', k, { w: 32, d: 70, h: 64 }, c[0], c[1], 0, 1600) || near('rocker', k, { w: 32, d: 70, h: 64 }, c[0], c[1], 90, 1600);
    show(mk('roundrug', { w: 145, d: 145, h: 2, color: '#e8d5bf' }, r ? r.x : c[0], r ? r.y : c[1], 0)); onWall('kidshelf', k, { w: 70, d: 30, h: 80 }, { gap: 350 }, (f, w) => (w ? -20 : 0) + sides(f) * 5); if (bed) frame(bed, 70, 42, 'artkid'); };
  bedroom(B1, true); if (A >= 0) kids(B2); else bedroom(B2, false); bedroom(B3, false);
  if (B1 >= 0) onWall('mirror', B1, { w: 50, d: 34, h: 155 }, { gap: 400 }, (f, w) => (w ? -40 : 0) + sides(f) * 3);
  // 드레스룸 옷걸이, 발코니 라탄 의자와 화단
  if (!pre) rooms.forEach((rm, k) => { const c = rm.posMm;
    if (/드레스/.test(rm.name)) { for (const w of [150, 120, 90]) if (onWall('hanger', k, { w, d: 45, h: 170 }, { tight: true }, (f, q) => (q ? -10 : 0) + sides(f) * 3)) break; onWall('laundry', k, { w: 38, d: 32, h: 48 }, {}, f => sides(f)); }
    if (/세탁|다용도/.test(rm.name)) { for (const [w, d] of [[70, 80], [62, 64]]) if (onWall('washtower', k, { w, d }, { gap: 300 }, f => sides(f) * 8) || onWall('washtower', k, { w, d }, { tight: true }, f => sides(f) * 8)) break; onWall('laundry', k, { w: 38, d: 32, h: 48 }, {}, f => sides(f)); }   // 세탁실에는 세탁건조 타워와 빨래 바구니
    if (/실외기/.test(rm.name)) onWall('outdoor', k, {}, { tight: true }, f => sides(f) * 4);
    if (/발코니|베란다|테라스/.test(rm.name)) { for (const [w, d] of [[110, 26], [80, 24], [55, 22]]) if (onWall('planter', k, { w, d, h: 46 }, {}, (f, q) => (q ? 8 : 0) + sides(f) * 3)) break; for (const ang of [0, 90, 270, 180]) if (near('rattan', k, { w: 58, d: 56, h: 74 }, c[0], c[1], ang, 1800, { tight: true })) break; near('side', k, { w: 34, d: 34, h: 44, color: '#b98f62' }, c[0], c[1], 0, 1800); } });
  if (A >= 0) { const d = onWall('desk', A, { w: 110, d: 58, h: 73, color: '#c9a77c' }, { gap: 700 }, (f, w) => (w ? -10 : 0) + sides(f) * 4);
    if (d) { const v = FRONT[d.ang]; !cozy() && at1('office', A, { w: 55, d: 55, h: 95, color: '#8a8d92' }, d.x + v[0] * 590, d.y + v[1] * 590, (d.ang + 180) % 360, { tight: true })
      || [0, 1, -1].some(q => at1('chair', A, { w: 42, d: 44, h: 80, color: '#c9a77c' }, d.x + v[0] * 520 + v[1] * q * 250, d.y + v[1] * 520 + v[0] * q * 250, (d.ang + 180) % 360, { tight: true })); }
    if (d && cozy()) { const v = FRONT[d.ang], x = d.x + v[0] * 480, y = d.y + v[1] * 480; if ([[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => at(x + a * 800, y + b * 800) === A)) show(mk('rug', { w: 160, d: 160, h: 1, color: '#dfcdb9' }, x, y, 0)); }   // 책상 밑 러그
    onWall('oakshelf', A, { w: 85, d: 30, h: 190, color: '#b98f69' }, { gap: 450 }, (f, w) => (w ? -50 : 0) + sides(f) * 6); plant(A, .8); }
  // 현관 바닥에 신발 두 켤레
  if (E >= 0 && KIT && KIT.hShoes) { const c = rooms[E].posMm; let b = null, bd = 1500; for (let j = 0; j < G.D; j++) for (let i = 0; i < G.W; i++) { const [x, y] = G.ctr(i, j), e = Math.min(...entry.map(q => Math.hypot(x - (q.rectMm[0] + q.rectMm[2]) / 2, y - (q.rectMm[1] + q.rectMm[3]) / 2))); if (e < bd && [[-260, -170], [260, -170], [-260, 170], [260, 170], [0, 0]].every(([p, q]) => at(x + p, y + q) === E)) { bd = e; b = [x, y]; } }
    if (b) { shoeG = propBuild([['hShoes', wx(b[0]), 0, wz(b[1]), 0]]); dollG.add(shoeG); } }
  // 유모차: 현관 창고에 넣고, 창고가 없거나 좁으면 현관에 둬요
  for (const k of [ST, E]) { if (k < 0) continue; const c = rooms[k].posMm; let s = null;
    if (!CALM && !ONE) for (const o of k === ST ? [{ tight: true }] : [{}]) for (const [w, d] of [[55, 85], [48, 75]]) for (const ang of [0, 90]) if (!s) s = near('stroller', k, { w, d, h: 100, color: cozy() ? '#cbbfac' : '#c98a6b' }, c[0], c[1] - 200, ang, k === ST ? 700 : 1500, o);
    if (s) break; }
}
function buildDollhouse() {
  if (!stageReady || kitWait) return;
  dollG.clear();
  // 미니어처 받침판: 집 모양 아래 크림색 슬래브
  if (!cozy()) { const slab = dollBox(FW + .7, .12, FD + .7, 0, -.07, 0, dollMat(0xefe6da, .9)); slab.castShadow = false;
  dollBox(FW + .78, .035, FD + .78, 0, -.145, 0, dollMat(0xe4d5bd, .9)).castShadow = false;
  // 받침판 아래 부드러운 그림자 (심즈처럼 집이 떠 보이지 않게)
  const slabShadow = new THREE.Mesh(new THREE.PlaneGeometry(FW + 2.4, FD + 2.4),
    new THREE.MeshBasicMaterial({ map: CONTACT_TEX, transparent: true, depthWrite: false, opacity: .55 }));
  slabShadow.rotation.x = -Math.PI / 2; slabShadow.position.y = -.185; slabShadow.renderOrder = 0; dollG.add(slabShadow); }
  const stage = hasStage(); dollStageBuilt = stageKey();
  stageRec = { items: [] };
  try { if (dollStageBuilt !== 'none') dollStage(stage); else { stagePut = []; stageLamps = []; } } finally { stageAll = stageRec; stageRec = null; }   // 예시에서 온 가구가 있으면 빈 구석 소품을 또 놓지 않아요
  buildHigh(); buildShell();
  bakeSoon();
  propsSync();
}
const DOLL_TOP = new THREE.Color(0xddcdbd).convertSRGBToLinear();
const MINI_H = .88;   // 미니어처 벽 높이 비율: 냉장고·세탁건조 타워·높은 책장(202cm)이 벽 위로 나오지 않을 높이예요
// 겉면(shellG)과 같은 자리에 있는 원래 벽·창대 면은 모두 숨겨요. 하나라도 남으면 두 면이 번갈아 보이며 깜박여요
function miniHeight(on) { [upper, hung, doorG, railG].forEach(g => { g.scale.y = on ? MINI_H : 1; }); [shellG, frameG].forEach(g => { g.scale.y = MINI_H; g.visible = on; }); M.wall.visible = M.wallTop.visible = M.shaft.visible = M.sill.visible = !on; railG.visible = !on; }
function winHeads(on) { curG.forEach(q => { if (q && q.g) q.g.children.forEach(o => { if (o.userData.rod) o.visible = on; }); }); upper.children.forEach(o => { if (o.userData.winHead || o.userData.winPart) o.visible = on; }); }
// 사진을 찍는 동안만 사진용 빛에 맞춰 둔 예전 색·벽으로 바꿔요
function photoLook(on) { const mini = doll && mode === 'ov'; miniHeight(mini && !on); matLook(!on); winHeads(on || !mini); if (mini) { floorMat.color.set(on ? 0xffffff : DOLL_FLOOR); if (on) M.wallTop.color.set(0xe0cdb0); else M.wallTop.color.copy(DOLL_TOP); } lightMode(on); }
function syncDollVisual() {
  const on = doll && mode === 'ov';
  const b = $('t-doll'); if (b) b.setAttribute('aria-pressed', doll);
  if (on) {
    if (dollStageBuilt !== stageKey()) buildDollhouse();
    dollG.visible = true;
    wallG.scale.y = tallG.scale.y = MINI_H; miniHeight(true); upper.visible = hung.visible = true; winHeads(false);   // 창·문도 벽과 같은 비율로, 넓은 창 위 벽은 빼요
    doorShow();
    ceil.visible = false;
    camera.fov = 36; camera.updateProjectionMatrix();
    sun.color.set(0xffd2a0); sun.intensity = 1.7; sun.position.set(-4.5, 8.5, 7); sun2.position.set(5, 6, -6); sun2.intensity = .16; hemi.intensity = .5; if (envSoft) scene.environment = envSoft;
    renderer.toneMappingExposure = 1.02; ground.visible = false; M.wallTop.color.set(DOLL_TOP); floorMat.color.set(DOLL_FLOOR);
  } else {
    winHeads(true); miniHeight(false); ground.visible = !HIGH || mode === 'ov'; if (envFull) scene.environment = envFull;
    dollG.visible = hasStage();   // 미니어처를 풀어도 예시 배치 가구는 그대로 보여요
    if (dollG.visible && dollStageBuilt !== true) buildDollhouse();
    wallG.scale.y = tallG.scale.y = low ? .42 : 1; upper.visible = hung.visible = !low;
    doorShow();
    ceil.visible = mode === 'fp' && !low;
    camera.fov = mode === 'fp' ? who.fov : 60; camera.updateProjectionMatrix();
    sun.color.set(0xffe3b8); sun.intensity = mode === 'ov' ? .95 : .3; sun.position.set(-5, 8, 6); sun2.position.set(5, 6, -6); sun2.intensity = .32; hemi.intensity = mode === 'ov' ? .72 : .6;
    ground.material.color.set(0xe9dfd0); M.wallTop.color.set(0x2b2d31); renderer.toneMappingExposure = 1.16; floorMat.color.set(0xffffff);
  }
  tLow.setAttribute('aria-pressed', low && !on); lightMode(); if (!RL.rlMap.value) bakeSoon();
  skyCol(); placeLabels(); furnBar(); doorLimits();
}
function setDoll(on) {
  doll = on;
  if (on && mode !== 'ov') setMode('ov');
  syncDollVisual(); fitOverview();
  if (typeof mjT === 'function') mjT(on ? 'dollhouse_on' : 'dollhouse_off', { staged: hasStage() });
}
dollReady = true;
// 가구 모델 받기: 오면 이미 놓은 가구와 예시 가구를 새 모델로 바꿔 그려요. 4초 안에 안 오면 우선 예전 모양으로 보여줘요
{ const show = () => { kitWait = false; dollStageBuilt = null; syncDollVisual(); }, late = setTimeout(show, 4000);
  const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('kit ' + r.status); return r.arrayBuffer(); }).then(unzip).then(kitParse), two = Promise.all([get('models/kit2.bin?v=11'), get('models/kit3.bin?v=11').catch(e => { console.warn('국민템 모델을 못 받았어요', e); return {}; })]).then(([a, b]) => Object.assign(a, b));
  // 자주 안 쓰는 모델과 새 소품(kit2)은 1.5초까지만 기다리고, 늦으면 오는 대로 바꿔 그려요
  const more = two.then(k => { for (const n in k) k[n].two = true; return k; }); more.catch(() => { }); const join = k => { Object.assign(KIT, k); kit2On = true; };
  get('models/kit.bin?v=13').then(async k => { KIT = k; const early = await Promise.race([more.catch(() => null), new Promise(r => setTimeout(r, 1500))]); if (early) join(early); furn.forEach(rebuildF); refreshF(); if (early) return;
      more.then(k => { join(k); const mine = f => FTYPES[f.type].k; furn.filter(mine).forEach(rebuildF); refreshF(); if (stageAll.items.length) { dollStageBuilt = null; syncDollVisual(); } }).catch(e => console.warn('새 가구 모델을 못 받아 기본 모양으로 그려요', e)); })
    .catch(e => { console.warn('가구 모델을 못 받아 기본 모양으로 그려요', e); furn.forEach(rebuildF); refreshF(); }).finally(() => { clearTimeout(late); show(); }); }
{ const b = $('t-doll'); if (b) { b.setAttribute('aria-pressed', doll); b.onclick = () => setDoll(!doll); }
  if (doll && mode === 'ov') setTimeout(() => { syncDollVisual(); if (!touched) fitOverview(); }, 0);
  else syncDollVisual(); }
// 고치기는 모두 '꾹 누르기'로 열려요: 가구, 붙박이, 벽·창문·문, 커튼, 바닥, 치수 숫자. 전체 보기·1인칭·3인칭, 손가락·마우스 모두 같아요.
// 시점을 옮기다가 눌리는 일이 잦아서예요(2026-12-31 로빈 요청). 꾹 누르기 전에 움직이거나 떼면 시점 조작이고, 아무것도 안 바뀌어요.
// 이미 고른 가구만 기다리지 않고 바로 끌 수 있어요(터치는 빠르게 밀면 시점 이동, 천천히 끌면 가구 옮기기).
const fRay = new THREE.Raycaster(); let fDrag = null, fPend = null;
function rayAt(e) { const r = cv.getBoundingClientRect(); fRay.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera); return fRay; }
const F_GESTURE = { movePx: 14, fastMs: 130, selectedFastMs: 80, holdMs: 260, lockHoldMs: 450, lockSlopPx: 8 };
function furnGestureIntent(dist, moveMs, selected) {
  if (dist < F_GESTURE.movePx) return 'wait';
  return moveMs <= (selected ? F_GESTURE.selectedFastMs : F_GESTURE.fastMs) ? 'pan' : 'drag';
}
function clearFPend() { if (fPend) { clearTimeout(fPend.timer); clearTimeout(fPend.ring); fPend = null; ring.hidden = true; } }
function sheetGhostOnDrag() {
  // 휴대폰: 시트가 열린 채 가구를 끌면 끄는 동안은 시트를 흐리게 해 3D가 비쳐 보이게 하고, 손을 떼면 시트를 내려요
  if (MOB.matches && sheet.classList.contains('open')) {
    sheet.classList.add('ghost');
    const up = () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); sheet.classList.remove('ghost'); sheetClose(); };
    addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }
}
// 가구 위에 올라간 것(TV·스탠드)을 끌면 받치는 가구를 잡아요
const baseOf = f => ((f.lift || isFx(f)) && f.on && furn.find(o => o.key === f.on)) || f;
function startFDrag(f, e, held = false) {
  f = baseOf(f); selectF(f); sheetGhostOnDrag();
  if (f.lock && !held) return false;
  const p = new THREE.Vector3(); if (!rayAt(e).ray.intersectPlane(plane, p)) return false;
  fDrag = { f, id: e.pointerId, ox: f.x - (p.x * 1000 + CX), oy: f.y - (p.z * 1000 + CY), sx0: f.x, sy0: f.y };
  orbit.enabled = false; try { cv.setPointerCapture(e.pointerId); } catch (err) { }
  dragTip(f); return true;
}
const backView = q => { if (mode === 'ov') { camera.position.copy(q.camPos); orbit.target.copy(q.camTgt); camera.lookAt(orbit.target); } };
function pickupFPend(e) {   // 판단이 '가구 옮기기'로 나면, 기다리는 동안 살짝 움직인 시점을 원래대로 돌리고 가구를 잡아요
  const q = fPend; clearFPend(); if (!q) return;
  backView(q);
  tapAt = null; drag = null;
  const f = q.ex ? adoptStage(q.f) : q.fx >= 0 ? adoptFx(q.fx) : q.f; if (!f) return;
  if (startFDrag(f, e, true)) { if (navigator.vibrate) navigator.vibrate(10); } else if (q.ex || q.fx >= 0) saveF();   // 예시를 바꾼 것은 손을 뗄 때 한 번에 저장해서, 되돌리기 한 번이면 예시로 돌아가요
}
let tapAt = null;
const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };   // 3인칭에서 앞을 가려 잠깐 숨긴 벽·가구는 눌리지 않게
function exampleAt(e) {   // 누른 자리의 예시 가구 (위에 올린 TV·스탠드면 그대로 돌려주고, 잡을 때 받치는 가구로 바뀌어요)
  if (own() || !dollG.visible) return null;
  for (const h of rayAt(e).intersectObjects(dollG.children.filter(o => o.userData.ex), true)) { if (!h.object.isMesh || !seen(h.object)) continue; let o = h.object; while (o && !o.userData.ex) o = o.parent; if (o) { exDist = h.distance; return o.userData.ex; } }
  return null;
}
let exDist = 0, exTipT = 0;
// 누른 자리에서 고칠 수 있는 것 하나를 골라요. 앞에 있는 것이 먼저예요
// { f, d } 놓은 가구, { ex } 예시 가구, { fx } 붙박이, { cur } 커튼, { wh } 벽·창문·문, { dim } 치수 숫자, { floor } 바닥
function editAt(e) {
  const h0 = furn.length ? rayAt(e).intersectObjects(furnG.children, true).find(h => h.object.isMesh && seen(h.object)) : null, ds = dimAt(e); if (ds) return { dim: ds };
  const wh = wallHit(e), ch = curtainHit(e), ex = exampleAt(e), exD = ex ? exDist : Infinity, fh = fxHit(e), d = [h0 ? h0.distance : Infinity, exD, fh ? fh.d : Infinity, ch ? ch.d : Infinity, wh ? wh.distance : Infinity], m = Math.min(...d);
  if (h0) { const f = h0.object.userData.furn.userData.f; if (h0.distance === m || (selF && baseOf(f) === baseOf(selF))) return { f }; }   // 고른 가구는 벽에 조금 가려도 잡혀요
  if (m === Infinity) return decorUI.floorAt(e) ? { floor: 1 } : null;
  if (m === d[1]) return { ex }; if (m === d[2]) return { fx: fh.i }; if (m === d[3]) return { cur: ch.i, wh }; return { wh, fx: fh ? fh.i : -1 };
}
// 벽·창·바닥·커튼·붙박이를 꾹 눌렀을 때: 그 자리에 작은 단추를 띄워요
function openEdit(q, e) {
  const wall = (w, other) => wallUI.tap(w.point.x * 1000 + CX, w.point.z * 1000 + CY, w.hz, e, other); hidePops();
  if (selF) selectF(null); if (navigator.vibrate) navigator.vibrate(12);
  if (q.dim) { const sd = { ...q.dim.sp }; return showWallPop(q.dim.ax, sd.at, [sd]); }
  if (q.cur != null) return decorUI.tapCurtain(q.cur, e, q.wh && MirijipWalls.lineAt(house0, q.wh.point.x * 1000 + CX, q.wh.point.z * 1000 + CY, q.wh.hz) && (() => wall(q.wh, curtainFor(q.wh.point))));
  if (q.wh) return wall(q.wh, q.fx >= 0 ? { name: fxName(allFx[q.fx]), go: () => showFxPop(q.fx, e) } : curtainFor(q.wh.point)) || (q.fx >= 0 && showFxPop(q.fx, e));
  if (q.fx >= 0) return showFxPop(q.fx, e); if (q.floor) decorUI.tapFloor(e);
}
const hidePops = () => { hideFxPop(); wallUI.hidePop(); decorUI.hidePop(); };
// 누르고 있는 동안 손가락 둘레에 동그라미가 차올라요. 다 차면 열려요
const ring = document.createElement('div'); ring.className = 'holdring'; ring.hidden = true; ring.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle class="go" cx="32" cy="32" r="28" pathLength="100"/></svg>'; view.appendChild(ring);
function ringOn(e, ms) { const r = view.getBoundingClientRect(); ring.style.left = e.clientX - r.left + 'px'; ring.style.top = e.clientY - r.top + 'px'; ring.style.setProperty('--t', ms - 140 + 'ms'); ring.hidden = false; }
let tapTips = 0;
const HOLD_TIP = () => `고치려면 ${coarse ? '손가락을 대고' : '마우스를'} 꾹 누르고 계세요`;
cv.addEventListener('pointerdown', e => {
  if (measuring) return;
  if (wallUI.digging()) { tapAt = e.isPrimary && !(e.pointerType === 'mouse' && e.button) ? { x: e.clientX, y: e.clientY } : null; return; }   // 허물 곳을 고르는 동안에는 가구를 잡지 않아요
  if (!e.isPrimary || fPend || fDrag) { clearFPend(); wallUI.release(true); return; }   // 두 번째 손가락은 화면 조작(두 손가락 처리)으로 넘겨요
  if (e.pointerType === 'mouse' && e.button !== 0) return;   // 오른쪽·가운데 버튼은 시점 조작만
  if (wallUI.building()) {   // 벽 세우기: 떠 있는 벽을 잡으면 옮기고, 다른 곳은 시점 조작이에요
    if (wallUI.grab(e)) { orbit.enabled = false; try { cv.setPointerCapture(e.pointerId); } catch (err) { } e.stopImmediatePropagation(); e.preventDefault(); } else tapAt = { x: e.clientX, y: e.clientY };
    return;
  }
  tapAt = { x: e.clientX, y: e.clientY }; const q0 = editAt(e); if (!q0) return;
  const f = q0.f ? q0.f : q0.ex || null, on = !!q0.f && !!selF && (q0.f === selF || baseOf(q0.f) === baseOf(selF)), held = !on || !!baseOf(f).lock;
  const ms = held ? F_GESTURE.lockHoldMs : F_GESTURE.holdMs, move = !!f, q = fPend = { f, q0, on, fx: move || q0.wh || q0.fx == null ? -1 : q0.fx, ex: !!q0.ex, held, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), ts: e.timeStamp, ms, moveT: 0, selected: on, camPos: camera.position.clone(), camTgt: orbit.target.clone(), timer: 0 };
  if (held) q.ring = setTimeout(() => { if (fPend === q) ringOn(e, ms); }, 140);
  // 화면이 버벅이면 손을 뗀 소식이 시계보다 늦게 와요. 시계가 울린 뒤 두 장면쯤 더 기다렸다 잡아서, 톡 누른 것이 꾹 누르기가 되지 않게 해요
  q.timer = setTimeout(() => { if (fPend === q) q.timer = setTimeout(() => requestAnimationFrame(() => setTimeout(() => { if (fPend === q) fire(q); }, 0)), 30); }, ms - 30);   // 밀기 소식은 장면을 그리기 직전에 몰려와서, 한 장면을 더 보고 정해요
}, { capture: true });
// 꾹 누르기가 끝났을 때: 가구는 바로 잡아 끌고, 나머지는 작은 단추를 띄워요. 붙박이는 단추가 뜬 채로 끌면 그대로 옮겨져요
let held1 = null;
// 화면이 버벅여 움직임이 한꺼번에 와도, 처음 밀기 시작한 때가 꾹 누른 시간을 채운 뒤인지 봐요
function heldLong(e, q) { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : [], m = (L.length ? L : [e]).find(v => Math.hypot(v.clientX - q.x, v.clientY - q.y) > F_GESTURE.lockSlopPx) || e; return m.timeStamp - q.ts >= q.ms; }
function fire(q) {
  if (tour) tour.held();
  const e = { clientX: q.lx, clientY: q.ly, pointerId: q.id }; if (q.f) { hidePops(); return pickupFPend(e); }
  clearFPend(); backView(q); tapAt = null; drag = null; orbit.enabled = false; held1 = { ...q, x: q.lx, y: q.ly }; try { cv.setPointerCapture(q.id); } catch (err) { }   // 뜬 단추가 마우스를 가려도 이어서 끌 수 있게
  openEdit(q.q0, e);
}
cv.addEventListener('pointermove', e => {
  if (wallUI.moving(e)) { e.stopImmediatePropagation(); return; }
  if (fPend && e.pointerId === fPend.id && fPend.held && heldLong(e, fPend)) fire(fPend);
  if (held1 && e.pointerId === held1.id) {   // 붙박이 단추가 뜬 채로 끌면 옮겨요
    e.stopImmediatePropagation(); const q = held1; if (q.fx < 0 || Math.hypot(e.clientX - q.x, e.clientY - q.y) < 10) return;
    held1 = null; hidePops(); const f = adoptFx(q.fx); if (f && !startFDrag(f, e, true)) saveF(); return;
  }
  if (fPend && e.pointerId === fPend.id) {
    const q = fPend; q.lx = e.clientX; q.ly = e.clientY;
    const dist = Math.hypot(e.clientX - q.x, e.clientY - q.y), now = performance.now();
    if (dist > 3 && !q.moveT) q.moveT = now;
    if (q.held) { if (dist > F_GESTURE.lockSlopPx) clearFPend(); return; }   // 꾹 누르기 전에 움직이면 시점 조작이에요
    const intent = furnGestureIntent(dist, q.moveT ? now - q.moveT : 0, q.selected);
    if (intent === 'pan') clearFPend();          // 빠른 스와이프: 시점 이동 그대로, 가구 선택은 안 건드려요
    else if (intent === 'drag') { pickupFPend(e); e.stopImmediatePropagation(); }
    return;
  }
  if (!fDrag || e.pointerId !== fDrag.id) return;
  const p = new THREE.Vector3(); if (!rayAt(e).ray.intersectPlane(plane, p)) return;
  // 벽을 뚫고 지나가지 않게 조금씩 옮기며 밀어내요 (문 열린 곳으로는 지나갈 수 있어요)
  const f = fDrag.f, tx = p.x * 1000 + CX + fDrag.ox, ty = p.z * 1000 + CY + fDrag.oy, n = Math.min(60, Math.ceil(Math.hypot(tx - f.x, ty - f.y) / 40));
  const sx = (tx - f.x) / Math.max(n, 1), sy = (ty - f.y) / Math.max(n, 1);
  for (let k = 0; k < n; k++) { f.x += sx; f.y += sy; snapF(f, true); }
  // 벽에 막힌 채로 손가락을 벽 너머로 한참(70cm 넘게) 끌면, 벽을 건너 손가락 쪽 방에 놓아요. 살짝 밀 때는 벽에 딱 붙어 멈춰요
  const gap = Math.hypot(tx - f.x, ty - f.y);
  if (gap > 700) {
    const hx = f.x, hy = f.y; f.x = tx; f.y = ty; snapF(f, true);
    if (hitsWall(f) || Math.hypot(tx - f.x, ty - f.y) > gap - 400) { f.x = hx; f.y = hy; }
  }
  snapF(f); f.x = Math.round(f.x); f.y = Math.round(f.y); placeF(f); paintF(f); dragTip(f);
  e.stopImmediatePropagation();
}, { capture: true });
// 창을 누르면 뜨는 단추에 커튼도 함께 보여줘요 (커튼이 없는 창에도 달 수 있게)
function curtainFor(pt) { const x = pt.x * 1000 + CX, y = pt.z * 1000 + CY, i = windows.findIndex(w => { const r = w.rectMm; return x > r[0] - 60 && x < r[2] + 60 && y > r[1] - 60 && y < r[3] + 60; }); return i >= 0 && { name: decorUI.style(i).t === 'none' ? '커튼 달기' : '커튼', go: () => decorUI.openCurtain(i) }; }
const fEnd = e => {
  if (wallUI.release(e.type === 'pointercancel')) { orbit.enabled = mode === 'ov'; return; }
  const pend = fPend && e.pointerId === fPend.id ? fPend : null; if (pend) { if (e.type === 'pointerup' && pend.held && e.timeStamp - pend.ts >= pend.ms && Math.hypot(e.clientX - pend.x, e.clientY - pend.y) <= F_GESTURE.lockSlopPx) fire(pend); else clearFPend(); }   // 화면이 느려 시계가 늦었어도, 실제로 꾹 누른 시간이 찼으면 열어요 (그사이 밀었으면 시점 조작이라 안 열어요)
  if (held1 && e.pointerId === held1.id) { held1 = null; orbit.enabled = mode === 'ov'; return; }
  const t = tapAt, tap = t && !fDrag && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 5; tapAt = null;
  if (wallUI.digging()) { if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 8) digAt(e); return; }
  if (tap) {   // 톡 누르기는 아무것도 고치지 않아요: 떠 있는 단추를 접고, 고른 가구를 놓아요
    if (wallUI.building()) return wallUI.goto(e);
    if (pend) backView(pend); const quick = !!pend && !pend.on && pend.held && !measuring, had = !!selF || [fxPop, $('wallTap'), $('decorTap')].some(o => !o.hidden);
    if (selF && !(pend && pend.on)) selectF(null); if (!measuring) { hidePops(); if (quick && !had && tapTips < 2) { tapTips++; toast(HOLD_TIP()); } }
    return;
  }
  if (!fDrag || e.pointerId !== fDrag.id) return; { const f = fDrag.f, p = f.on && !f.lift && furn.find(o => o.key === f.on); if (p && Math.hypot(f.x - p.x, f.y - p.y) > Math.hypot(p.w, p.d) * 5 + 500) delete f.on; }   // 식탁에서 멀리 옮긴 의자는 이제 따로 움직여요
  fDrag = null; dragTip(null); orbit.enabled = mode === 'ov'; refreshF(); saveF();
};
cv.addEventListener('pointerup', fEnd, { capture: true }); cv.addEventListener('pointercancel', e => { tapAt = null; if (fPend) clearFPend(); fEnd(e); }, { capture: true });
// 두 손가락 화면 이동이 시작되면 가구 옮기기는 없던 일로 해요 (가구는 원래 자리로, 화면 이동이 우선이에요)
function cancelFDragForPan() {
  grips.cancel();
  clearFPend(); held1 = null; if (wallUI.release(true)) orbit.enabled = mode === 'ov';
  if (!fDrag) return;
  const f = fDrag.f; f.x = fDrag.sx0; f.y = fDrag.sy0; placeF(f); paintF(f);
  fDrag = null; dragTip(null); orbit.enabled = mode === 'ov'; refreshF(); saveF();
}

// 가구를 누르면 그 위에 바로 뜨는 도구: 돌리기(누르면 90°, 끌면 자유 회전), 복사, 지우기
const tv = new THREE.Vector3();
// 가구가 화면에서 차지하는 네모(바닥 네 귀퉁이 + 윗면 네 귀퉁이를 화면에 비춘 것)
function screenBox(f) {
  const hw = f.w * 5, hd = f.d * 5, H = f.h / 100; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, front = false;
  for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    const [px, py] = toPlan(f, a, b);
    for (const z of [0, H]) {
      tv.set(wx(px), z, wz(py)).project(camera); if (tv.z < 1) front = true;
      const X = (tv.x + 1) / 2 * view.clientWidth, Y = (1 - tv.y) / 2 * view.clientHeight;
      x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
    }
  }
  return front ? [x0, y0, x1, y1] : null;
}
// 2026-12-15 QA: 끄는 동안에는 도구 상자를 숨겨서 빨간 표시만 보이고, 무엇에 걸렸는지는 손을 뗀 뒤에야 나왔어요.
// 끄는 동안 가구 바로 위(자리가 없으면 아래)에 걸림 여부 한 줄만 띄워요. 가구는 가리지 않아요.
const fDragTip = document.createElement('div'); fDragTip.className = 'fdragtip'; fDragTip.hidden = true; view.appendChild(fDragTip);
function dragTip(f, text) {
  clearTimeout(exTipT); const b = f && screenBox(f); if (!b) { fDragTip.hidden = true; return; }
  const bad = f.bad && f.bad.length;
  fDragTip.textContent = text || (bad ? '⚠ ' + (/방문/.test(f.bad[0]) && doorTell(f) || f.bad[0]) : '✓ 잘 들어가요'); fDragTip.className = 'fdragtip ' + (bad ? 'bad' : 'ok'); fDragTip.hidden = false;
  const w = fDragTip.offsetWidth, h = fDragTip.offsetHeight, W = view.clientWidth, H = view.clientHeight;
  let y = b[1] - h - 8; if (y < 62) y = Math.min(H - h - 6, b[3] + 8);
  const x = Math.max(6, Math.min(W - w - 6, (b[0] + b[2]) / 2 - w / 2));
  fDragTip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
}
// 가구나 붙박이를 고르면 가로·깊이·높이 치수가 붙고, 누르면 화살표와 줄자로 늘리고 줄여요 (js/resize.js)
const canGrip = f => !fDrag && !f.lock && !measuring, pxBox = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const gripRay = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), gripWall = (x, y) => isWall(x, y) || windows.some(w => pxBox(w.rectMm, x, y)) || entry.some(d => pxBox(d.rectMm, x, y));
const tallF = f => isFx(f) || FTYPES[f.type].cat === 6 ? FTYPES[f.type].cat === 6 || /^(cabinet|tall|low|shaft)$/.test(FTYPES[f.type].kind) : f.h >= 12 && FTYPES[f.type].m !== 'rug';   // 높이도 바꿀 수 있는 것
const grips = MirissokResize.start({
  view, camera, sel: () => selF, can: canGrip, toPlan, maxH: () => Math.round(H * 100), tall: f => tallF(f),
  world: (v, x, y, z) => v.set(wx(x), z, wz(y)),
  ray: (e, z) => { gripRay.constant = -z; const p = new THREE.Vector3(); return rayAt(e).ray.intersectPlane(gripRay, p) && [p.x * 1000 + CX, p.z * 1000 + CY]; },
  solid: gripWall,
  other: f => { const fr2 = [].concat(...fixtures.map(q => q.parts && q.parts.length ? q.parts : [q.rectMm])), near = furn.filter(o => o !== f && (isFx(o) || (!isFx(f) && !f.lift && !o.lift && o.on !== f.key && f.on !== o.key && clash(f, o)))).map(o => { const v = o.ang % 180 === 90, a = (v ? o.d : o.w) * 5, b = (v ? o.w : o.d) * 5; return [o.x - a, o.y - b, o.x + a, o.y + b]; }), all = fr2.concat(near).filter(r => !pxBox(r, f.x, f.y)); return (x, y) => gripWall(x, y) || all.some(r => pxBox(r, x, y)); },
  live: f => { rebuildF(f); paintF(f); }, done: () => { refreshF(); saveF(); }, low: () => fTray ? fTray.cover() : 0, pick: k => { if (fTray) fTray.dim(k); }
});
const fitFx = () => { if (!selF || selF.lock) return; toast(grips.fit(selF) ? '벽까지 채웠어요. 마음에 안 들면 되돌리기를 눌러 주세요' : '더 채울 자리가 없어요. 크기 단추로 바꿀 수 있어요'); };
let cardUp = 0;   // PC와 가로 화면: 고른 가구가 아래 카드에 가리면 그만큼만 집을 올려 그려요
function placeTool() {
  if (!fDrag && !sizing && (!MOB.matches || LAND.matches)) {
    const b = selF && mode === 'ov' && !grips.busy() && screenBox(selF), c = b ? fTray.cover() : 0, want = c && b[1] < view.clientHeight ? Math.max(0, Math.min(view.clientHeight * .4, cardUp + b[3] + 48 - (view.clientHeight - c))) : 0;
    if (Math.abs(want - cardUp) > 1) { cardUp += (want - cardUp) * .25; if (!want && cardUp < 2) cardUp = 0; viewShift(); }
  }
  grips.place(); if (fTray) fTray.tick(!measuring && !(fDrag && fDrag.fresh) && !frameBar && !renderOverlay && !wallUI.building() && !wallUI.digging());
}
// 크기를 바꾸는 동안: 보던 방향 그대로 가구에 가까이 가고, 다 하면 보던 자리로 돌아와요. 그사이 직접 시점을 움직였으면 그대로 둬요
let sizeCam = null, camFly = 0, sizing = false;
function flyCam(p, t, then) {
  cancelAnimationFrame(camFly); const p0 = camera.position.clone(), t0 = orbit.target.clone(), s0 = performance.now(), go = () => { const k = Math.min(1, (performance.now() - s0) / 280), e = 1 - (1 - k) ** 3; orbit.target.lerpVectors(t0, t, e); camera.position.lerpVectors(p0, p, e); if (k < 1) camFly = requestAnimationFrame(go); else if (then) then(); }; go();
}
function sizeZoom(on) {
  sizing = on;
  if (!on) { const q = sizeCam; sizeCam = null; if (q && !q.moved && mode === 'ov') { touched = q.touched; flyCam(q.p, q.t); } viewShift(); return; }
  if (mode !== 'ov' || !selF) return; viewShift(); const f = selF, h = view.clientHeight, low = fTray.cover(), t = new THREE.Vector3(wx(f.x), (f.lift || 0) + Math.min(f.h / 200, .6), wz(f.y)), dir = camera.position.clone().sub(orbit.target), d0 = dir.length();
  const r = Math.hypot(f.w, f.d, f.h) / 200 + .25, k = Math.tan(camera.fov * Math.PI / 360), d = Math.min(d0, Math.max(orbit.minDistance, r * 1.25 / (k * Math.min(view.clientWidth / h * .94, Math.max(.25, (h - low - 70) / h)))));
  sizeCam = { p: camera.position.clone(), t: orbit.target.clone(), touched, moved: false }; touched = true; flyCam(t.clone().add(dir.multiplyScalar(d / d0)), t);
}

// 붙박이 목록: 어느 방 것인지, 크기는 얼마인지 보여주고 옮기거나 없애거나 되살려요
const fxDist = (q, c) => Math.hypot(Math.max(q[0] - c[0], 0, c[0] - q[2]), Math.max(q[1] - c[1], 0, c[1] - q[3]));
const fxBB = k => meas[k] && (meas[k].bbox || (meas[k].sharedWith != null && meas[meas[k].sharedWith] && meas[meas[k].sharedWith].bbox));
const fxRoom = c => { let best = '', bd = Infinity; rooms.forEach((r, k) => { const q = fxBB(k); if (!q || fxDist(q, c) > 300 || !r.posMm) return; const d = Math.hypot(r.posMm[0] - c[0], r.posMm[1] - c[1]); if (d < bd) { bd = d; best = r.name; } }); return best; };
const fxKind = f => ({ tall: ['fxtall', '키 큰 장'], cabinet: ['fxcab', '붙박이장'], basin: ['fxbasin', '세면대'], toilet: ['fxtoilet', '변기'], tub: ['fxtub', '욕조'], counter: ['fxcounter', '싱크대'], shaft: ['fxshaft', '설비 벽'] })[f.kind || (f.heightM >= 2.2 ? 'shaft' : '')] || ['fxlow', '붙박이 수납'];
const fxName = f => { const r = f.rectMm, rm = fxRoom([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]); return (rm ? rm + ' ' : '') + fxKind(f)[1]; };
let floorBusy = false;
function repaintFloor() {
  if (floorBusy || !img.complete || !img.naturalWidth) return; floorBusy = true;
  setTimeout(() => { try { const t = new THREE.CanvasTexture(realFloor(img)); t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (floorMat.map) floorMat.map.dispose(); floorMat.map = t; floorMat.needsUpdate = true; } catch (e) { console.warn(e); } floorBusy = false; }, 30);
}
// 없앤 붙박이 목록을 바꿔요. 저장은 부르는 쪽에서 한 번만 해요(되돌리기 한 번에 돌아오게)
function putFxOff(list) {
  list = [...new Set(list)].filter(i => allFx[i]).sort((a, b) => a - b); if (list.join() === fxOff.join()) return;
  allFx.forEach((f, i) => { const was = fxOff.includes(i), off = list.includes(i); if (was !== off) fxMesh.get(f).forEach(([g, m]) => off ? g.remove(m) : g.add(m)); });
  fxOff = list; try { localStorage.setItem(FXKEY, JSON.stringify(fxOff)); } catch (e) { }
  fixtures = fxActive();
  COL = solidRects(); if (shellG.children.length) buildShell();   // 설비 벽을 없애거나 되살리면 미니어처 벽도 다시 맞춰요
  repaintFloor(); refreshFx(); hideFxPop();
}
function setFxOff(i, off) {
  const f = allFx[i]; if (!f || fxOff.includes(i) === off) return;
  if (!off) { furn.filter(o => o.src === i).forEach(o => furnG.remove(o.g)); furn = furn.filter(o => o.src !== i); if (selF && !furn.includes(selF)) selF = null; if (editing && !furn.includes(editing)) endEdit(); }   // 되살리면 옮겨 둔 것은 치워요
  putFxOff(off ? fxOff.concat(i) : fxOff.filter(k => k !== i)); refreshF(); saveF();
}
// 붙박이를 옮길 수 있는 것으로 바꿔요: 원래 것은 빼고, 같은 자리에 같은 크기·방향으로 놓아요 (저장은 부르는 쪽에서)
function adoptFx(i) {
  const f = allFx[i]; if (!f || fxOff.includes(i)) return null;
  const [type, nm] = fxKind(f), kind = FTYPES[type].kind, all = kind === 'toilet' || kind === 'tub' || kind === 'basin' || !(f.parts && f.parts.length) ? [f.rectMm] : f.parts, bigA = Math.max(...all.map(r => (r[2] - r[0]) * (r[3] - r[1]))), parts = all.filter(r => (r[2] - r[0]) * (r[3] - r[1]) > bigA * (Math.min(r[2] - r[0], r[3] - r[1]) < 150 ? .12 : .02)), ANG = { t: 0, r: 90, b: 180, l: 270 }, OPP = { t: 'b', b: 't', l: 'r', r: 'l' };
  const name = nm, tops = kind === 'counter' && KIT ? fixtureProps(false)[0] : [], key = parts.length > 1 ? 'x' + i : undefined, big = r => (r[2] - r[0]) * (r[3] - r[1]);
  const out = parts.slice().sort((a, b) => big(b) - big(a)).map((r0, k) => {
    const r = r0.slice(), s = sides(r), hz = r[2] - r[0] >= r[3] - r[1]; let ang;
    if (kind === 'toilet') { const v = wallSide(r); ang = ANG[f.back || (v.horiz ? (v.start ? 'l' : 'r') : (v.start ? 't' : 'b'))]; }
    else if (kind === 'basin') { const g = { t: wallGap(r, 't'), b: wallGap(r, 'b'), l: wallGap(r, 'l'), r: wallGap(r, 'r') }, b = f.back || Object.keys(g).reduce((a, c) => g[a] <= g[c] ? a : c), q = g[b] < 300 ? g[b] : 0; if (b === 't') r[1] -= q; else if (b === 'b') r[3] += q; else if (b === 'l') r[0] -= q; else r[2] += q; ang = ANG[b]; }
    else if (kind === 'tub') ang = hz ? (s.l ? 0 : 180) : (s.t ? 90 : 270);   // 수전이 달린 쪽이 그대로이게
    else if (kind === 'counter') ang = ANG[hz ? (s.t || !s.b ? 't' : 'b') : (s.l || !s.r ? 'l' : 'r')];
    else ang = ANG[OPP[longFronts(r, s)[0] || (hz ? 'b' : 'r')]];
    const W = (r[2] - r[0]) / 10, D = (r[3] - r[1]) / 10, side = ang % 180 === 90, o = { type, name, w: Math.max(5, Math.floor(side ? D : W)), d: Math.max(5, Math.floor(side ? W : D)), h: kind === 'shaft' ? Math.round(H * 100) : kind === 'cabinet' ? Math.round((f.heightM || 2.1) * 100) : kind === 'low' ? Math.round((f.heightM || .85) * 100) : FTYPES[type].h, x: Math.round((r[0] + r[2]) / 2), y: Math.round((r[1] + r[3]) / 2), ang, color: null, src: i };
    if (kind === 'counter') { o.top = {}; const c = Math.cos(ang * Math.PI / 180), z = Math.sin(ang * Math.PI / 180); tops.forEach(([n, px, , pz]) => { const x = px * 1000 + CX - o.x, y = pz * 1000 + CY - o.y; if (Math.abs(x) <= (r[2] - r[0]) / 2 && Math.abs(y) <= (r[3] - r[1]) / 2) o.top[n === 'kSink' ? 's' : 'h'] = Math.round((x * c + y * z) / 10); }); }
    if (key) { if (k) o.on = key; else o.key = key; } return o;
  });
  putFxOff(fxOff.concat(i));
  out.forEach(o => { o.id = fid++; o.h0 = o.h; o.g = buildFurn(o); furnG.add(o.g); placeF(o); furn.push(o); });
  out.forEach(o => { if (conflicts(o).some(t => /벽/.test(t))) o.seat = [o.x, o.y, o.ang]; });   // 도면에서 벽에 살짝 물려 그려진 것은 제자리에 있는 동안 '벽에 걸려요'를 띄우지 않아요
  selF = out[0]; refreshF(); if (typeof mjT === 'function') mjT('fixture_adopt', { kind });
  return out[0];
}
function refreshFx() {
  const ul = $('fxList'); if (!ul) return; ul.textContent = '';
  const items = allFx.map((f, i) => ({ f, i }));
  $('fxBox').hidden = !items.length;
  items.forEach(({ f, i }) => {
    const r = f.rectMm, off = fxOff.includes(i);
    const li = document.createElement('li'); if (off) li.className = 'off';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = fxName(f) + (!off ? '' : furn.some(o => o.src === i) ? ' (옮김)' : ' (없앰)');
    const sz = document.createElement('span'); sz.className = 'sz'; sz.textContent = `${Math.round(Math.max(r[2] - r[0], r[3] - r[1]) / 10)}×${Math.round(Math.min(r[2] - r[0], r[3] - r[1]) / 10)}cm`;
    const b = document.createElement('button'); b.className = 'go'; b.type = 'button'; b.textContent = !off ? '없애기' : furn.some(o => o.src === i) ? '원래대로' : '되살리기';
    b.onclick = () => setFxOff(i, !off);
    li.append(nm, sz); if (!off) { const m = document.createElement('button'); m.className = 'go'; m.type = 'button'; m.textContent = '옮기기'; m.onclick = () => moveFx(i, true); li.append(m); }
    li.append(b); ul.appendChild(li);
  });
}
refreshFx();
// 3D에서 붙박이를 누르면 그 자리에 '옮기기·돌리기'와 '없애기' 단추가 떠요
const fxPop = $('fxPop');
function hideFxPop() { fxPop.hidden = true; }
function moveFx(i, go) { hideFxPop(); const f = adoptFx(i); if (!f) return; saveF(); if (go) goF(f); toast('치수를 누르면 크기를 바꾸고, 가운데를 끌면 옮겨져요'); }
function fxHit(e) {
  const meshes = []; allFx.forEach((f, i) => { if (!fxOff.includes(i)) fxMesh.get(f).forEach(([g, m]) => { if (!g.visible) return; m.userData.fxi = i; meshes.push(m); }); });
  if (!meshes.length) return null;
  const h = rayAt(e).intersectObjects(meshes, true).find(q => seen(q.object)); if (!h) return null;
  let o = h.object; while (o && o.userData.fxi == null) o = o.parent; return o ? { i: o.userData.fxi, d: h.distance } : null;
}
function showFxPop(i, e) {
  const r = view.getBoundingClientRect();
  $('fxPopName').textContent = fxName(allFx[i]);
  $('fxPopMove').onclick = () => moveFx(i);
  $('fxPopGo').onclick = () => { const n = fxName(allFx[i]); setFxOff(i, true); toast(`${n}${/[가-힣]$/.test(n) && (n.charCodeAt(n.length - 1) - 44032) % 28 ? '을' : '를'} 없앴어요`, { label: '되돌리기', go: () => setFxOff(i, false) }); };
  fxPop.hidden = false; const hw = fxPop.offsetWidth / 2 + 8, sl = view.safeL || 0, y = e.clientY - r.top, low = y < 130;   // 이름이 길어도 화면 밖으로 나가지 않게
  fxPop.style.left = Math.round(Math.min(r.width - hw, Math.max(hw + sl, e.clientX - r.left))) + 'px';
  fxPop.style.top = Math.round(low ? Math.max(66, y + 26) : y) + 'px'; fxPop.style.transform = low ? 'translate(-50%,0)' : '';
}
$('fxPopX').onclick = hideFxPop;

// ---------- 방 치수 고치기 (벽을 꾹 눌러 뜨는 단추나 치수 숫자에서) ----------
// 벽 양쪽 방의 안쪽 치수(벽 면~벽 면)를 보여주고, 숫자를 바꾸면 그 방만 늘이거나 줄여요.
// 늘리는 선 너머의 벽·창·문·붙박이·가구·바닥 그림을 모두 같이 옮겨서, 다른 방 크기는 그대로예요.
let LKEY = 'mirijip-layouts:' + KEY;
const wallPop = $('wallPop'), wpG = new THREE.Group(); scene.add(wpG);
const SOLID = () => walls.concat(windows.map(w => w.rectMm), doors.map(d => d.rectMm), entry.map(d => d.rectMm));
// 그 자리에서 벽에 막히지 않고 바로 보이는 방 이름표 중 가장 가까운 방
const roomAt = (x, y) => { let best = null, bd = Infinity; rooms.forEach(r => { const q = r.posMm; if (!q) return; const dd = Math.hypot(q[0] - x, q[1] - y); if (dd < bd && reach([x, y], q)) { bd = dd; best = r; } }); return best; };
let wpCur = null;
// 톡 누른 벽·창문·문 (커튼은 뒤에 있는 창으로 봐요). 바닥에 그린 문 열리는 자리는 바닥으로 봐요. hz: 눌린 면으로 안 벽 방향, 윗면이면 모름
function wallHit(e) {
  const t = []; [wallG, upper, doorG].forEach(g => { if (g.visible) g.traverse(o => { if (o.isMesh && o.visible && o.userData.cur == null && !o.userData.swing) t.push(o); }); });
  const h = rayAt(e).intersectObjects(t, false)[0]; if (!h) return null;
  const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); h.hz = Math.abs(n.y) > .6 ? null : Math.abs(n.z) > Math.abs(n.x);
  const at = h.object.userData.at || (h.object.parent.userData || {}).at; if (at) { h.point.set(wx(at[0]), h.point.y, wz(at[1])); h.hz = null; } return h;   // 열린 문짝을 누르면 그 문이에요

}
function curtainHit(e) { if (!upper.visible) return null; const t = []; curG.forEach(q => { if (q && q.g) q.g.traverse(o => { if (o.isMesh && o.visible) t.push(o); }); }); const h = rayAt(e).intersectObjects(t, false)[0]; return h ? { i: h.object.userData.cur, d: h.distance } : null; }
function openWallEdit(e) {
  const targets = []; wallG.traverse(o => { if (o.isMesh) targets.push(o); });
  const h = rayAt(e).intersectObjects(targets, false)[0]; if (!h) return false;
  const X = h.point.x * 1000 + CX, Y = h.point.z * 1000 + CY, sol = SOLID();
  const r = sol.find(q => X >= q[0] - 15 && X <= q[2] + 15 && Y >= q[1] - 15 && Y <= q[3] + 15); if (!r) return false;
  const ax = (r[2] - r[0]) <= (r[3] - r[1]) ? 'x' : 'y';   // 세로로 긴 벽이면 가로(x) 치수를 고쳐요
  const at = ax === 'x' ? Math.min(r[3] - 8, Math.max(r[1] + 8, Y)) : Math.min(r[2] - 8, Math.max(r[0] + 8, X));
  const solidAt = v => sol.some(q => ax === 'x' ? (v > q[0] && v < q[2] && at >= q[1] && at <= q[3]) : (v > q[1] && v < q[3] && at >= q[0] && at <= q[2]));
  const lo = ax === 'x' ? fr[0] : fr[1], hi = ax === 'x' ? fr[2] : fr[3];
  // 벽 면의 정확한 좌표(벽 사각형의 가장자리)를 돌려줘요
  const edge = (u, dir) => { const qs = sol.filter(q => ax === 'x' ? (u > q[0] && u < q[2] && at >= q[1] && at <= q[3]) : (u > q[1] && u < q[3] && at >= q[0] && at <= q[2])); if (!qs.length) return u; const i = ax === 'x' ? 0 : 1; return dir > 0 ? Math.min(...qs.map(q => q[i])) : Math.max(...qs.map(q => q[i + 2])); };
  const march = (from, dir) => { for (let v = from + dir * 5; v > lo && v < hi; v += dir * 5) if (solidAt(v)) { let u = v; while (solidAt(u - dir)) u -= dir; return edge(u, dir); } return null; };
  const a = ax === 'x' ? r[0] : r[1], b = ax === 'x' ? r[2] : r[3];
  const sides = [];
  const s1 = march(a, -1); if (s1 != null && a - s1 > 250) sides.push({ len: Math.round(a - s1), line: a, from: s1, to: a });
  const s2 = march(b, 1); if (s2 != null && s2 - b > 250) sides.push({ len: Math.round(s2 - b), line: s2, from: b, to: s2 });
  if (!sides.length) return false;
  sides.forEach(sd => {
    const mid = (sd.from + sd.to) / 2, rm = ax === 'x' ? roomAt(mid, at) : roomAt(at, mid);
    sd.name = rm ? rm.name : '';
  });
  return showWallPop(ax, at, sides);
}
function showWallPop(ax, at, sides) {
  wpCur = { ax, at, sides };
  const rows = $('wpRows'); rows.textContent = '';
  sides.forEach((sd, i) => {
    const l = document.createElement('label'), sp = document.createElement('span'), inp = document.createElement('input');
    sp.textContent = (sd.name || (i ? '저쪽 공간' : '이쪽 공간')) + (ax === 'x' ? ' 안쪽 폭' : ' 안쪽 깊이');
    Object.assign(inp, { type: 'number', inputMode: 'numeric', min: 300, step: 1, value: sd.len }); inp.dataset.i = i;
    const u = document.createElement('small'); u.textContent = 'mm';
    const w = document.createElement('span'); w.style.cssText = 'display:flex;align-items:center;gap:4px;font-weight:400'; w.append(inp, u);
    l.append(sp, w); rows.appendChild(l); sd.inp = inp;
  });
  $('wpMsg').textContent = ''; wallPop.hidden = false; hideFxPop(); wallUI.close(); $('dimBar').hidden = true;
  // 잰 구간을 바닥에 선으로 보여줘요
  wpG.clear();
  sides.forEach((sd, i) => {
    const len = (sd.to - sd.from) / 1000, mat = new THREE.MeshBasicMaterial({ color: i ? 0xf08c00 : ACC, depthTest: false });
    const m = new THREE.Mesh(new THREE.BoxGeometry(ax === 'x' ? len : .03, .02, ax === 'x' ? .03 : len), mat); m.renderOrder = 9;
    const c = (sd.from + sd.to) / 2; m.position.set(ax === 'x' ? wx(c) : wx(at), .04, ax === 'x' ? wz(at) : wz(c)); wpG.add(m);
  });
  return true;
}
function closeWallEdit() { wallPop.hidden = true; wpG.clear(); wpCur = null; $('dimBar').hidden = !dimOn; }

// ---------- 전체 치수 보기: 방마다 안쪽 폭·깊이를 3D 바닥에 숫자로 보여줘요 ----------
// 처음 만든 직후에는 자동으로 켜져서 도면과 맞는지 확인하게 하고, '확인 끝'을 누르면 그 뒤로는 저절로 안 켜져요.
const dimG = new THREE.Group(); dimG.visible = false; scene.add(dimG);
let dimOn = false;
// 계산은 js/measure.js에 있어요 (만들기 화면 요약도 같은 값을 써요)
const spanAt = (ax, x, y) => MirijipMeasure.spanAt(SOLID(), fr, ax, x, y);
function dimLabel(txt) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 96;
  g.fillStyle = 'rgba(35,70,200,.95)'; g.beginPath(); g.roundRect(8, 16, 240, 64, 32); g.fill();
  g.font = '800 44px "Noto Sans KR",sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 50);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, sizeAttenuation: false })); sp.renderOrder = 12; sp.scale.set(.1, .0375, 1); return sp;
}
function buildDims() {
  // 그릴 선은 FACTS.lines(js/measure.js facts): 표·요약과 같은 숫자이고, 같은 공간에서 같은 구간은 한 번만 들어 있어요
  dimG.clear();
  FACTS.lines.forEach(({ ax, sp, room }) => {
    {
      const r = rooms[room], n0 = dimG.children.length;
      sp.name = r.name;
      const len = sp.len / 1000, c = (sp.from + sp.to) / 2, mat = new THREE.MeshBasicMaterial({ color: ACC, depthTest: false });
      const at3 = (v, a) => ax === 'x' ? [wx(v), wz(a)] : [wx(a), wz(v)];
      const bar = (gx, gz, v, a) => { const m = new THREE.Mesh(new THREE.BoxGeometry(gx, .01, gz), mat); m.renderOrder = 11; const [X, Z] = at3(v, a); m.position.set(X, .05, Z); dimG.add(m); };
      bar(ax === 'x' ? len : .014, ax === 'x' ? .014 : len, c, sp.at);
      // 양 끝: 벽에 닿는 짧은 눈금 + 화살촉 모양 → 어디부터 어디까지 잰 값인지 보이게
      [[sp.from, 1], [sp.to, -1]].forEach(([v, dir]) => {
        bar(ax === 'x' ? .014 : .26, ax === 'x' ? .26 : .014, v, sp.at);
        const tri = new THREE.Mesh(new THREE.ConeGeometry(.045, .14, 3), mat); tri.renderOrder = 11; const [X, Z] = at3(v + dir * 70, sp.at);
        tri.position.set(X, .05, Z); tri.rotation.set(ax === 'x' ? 0 : -dir * Math.PI / 2, 0, ax === 'x' ? dir * Math.PI / 2 : 0); dimG.add(tri);
      });
      const lb = dimLabel(sp.len.toLocaleString()); const [X, Z] = at3(c, sp.at); lb.position.set(X, .12, Z); lb.userData.span = { ax, sp }; lb.userData.len = sp.len; dimG.add(lb); lb.userData.parts = dimG.children.slice(n0); lb.userData.at = ax === 'x' ? [(sp.from + sp.to) / 2, sp.at] : [sp.at, (sp.from + sp.to) / 2];
    }
  });
}
// 숫자끼리 화면에서 겹치면 긴 치수를 남기고 짧은 쪽은 잠깐 숨겨요 (확대하면 다시 보여요)
const dimTmp = new THREE.Vector3();
// 1·3인칭에서는 지금 있는 방 것만 보여요 (벽 너머 숫자와 '!'가 비쳐 헷갈리지 않게)
const nearSee = p => mode === 'ov' || reach([P.x * 1000 + CX, P.z * 1000 + CY], p);
function declutterDims() {
  if (!dimOn) return;
  const W = cv.clientWidth, Hh = cv.clientHeight, boxes = [];
  const sps = dimG.children.filter(o => o.isSprite).sort((a, b) => b.userData.len - a.userData.len);
  // 방 이름표가 실제로 놓인 네모(sizeLabels가 비켜 놓은 자리)와 겹치는 치수 숫자는 숨겨요
  const lb = labels.visible && mode === 'ov' && labels.userData.rects ? labels.userData.rects : [];
  sps.forEach(s => {
    const on = nearSee(s.userData.at); s.userData.parts.forEach(o => { o.visible = on; }); if (!on) return;
    s.getWorldPosition(dimTmp); const d = dimTmp.distanceTo(camera.position); dimTmp.project(camera);
    const x = (dimTmp.x + 1) / 2 * W, y = (1 - dimTmp.y) / 2 * Hh, hh = Hh * .0375 / 2 * .7, hw = hh * 2.7;
    const hit = boxes.some(b => Math.abs(b[0] - x) < b[2] + hw && Math.abs(b[1] - y) < b[3] + hh) || lb.some(c => Math.abs(c.x - x) < c.w / 2 + hw && Math.abs(c.y - y) < c.h / 2 + hh);
    s.visible = !hit; if (!hit) boxes.push([x, y, hw, hh]);
  });
}
function setDims(on, save) {
  dimOn = on; if (on) { if (!dimG.children.length) buildDims(); }
  dimG.visible = on; $('dimBar').hidden = !on; $('dimBtn').setAttribute('aria-pressed', on); $('t-dim').setAttribute('aria-pressed', on); $('dimBtn').textContent = on ? '📐 전체 치수 숨기기' : '📐 3D에 전체 치수 보기';
  if (!on && save) { try { localStorage.setItem('mirijip-dimok:' + KEY, '1'); } catch (e) { } }
}
function dimAt(e) {
  if (!dimOn) return null;
  const h = rayAt(e).intersectObjects(dimG.children.filter(o => o.isSprite && o.visible), false)[0];
  return h ? h.object.userData.span : null;
}
$('dimBtn').onclick = () => setDims(!dimOn, true); $('t-dim').onclick = () => { setDims(!dimOn, true); closeMenu(); };
$('dimDone').onclick = () => setDims(false, true);
if (params.get('check') === '1') setTimeout(() => setDims(true), 600);
$('wpX').onclick = closeWallEdit;
// 좌표 하나를 옮겨요: 선(X) 너머는 d만큼, 줄일 때 사라지는 띠 안은 선 앞으로 모아요
const shiftV = (c, X, d) => c >= X ? c + d : (d < 0 && c > X + d ? X + d : c);
function shiftHouse(h0, ax, X, d) {
  const h = JSON.parse(JSON.stringify(h0)), i0 = ax === 'x' ? 0 : 1;
  const R = q => { if (!q) return q; q[i0] = shiftV(q[i0], X, d); q[i0 + 2] = shiftV(q[i0 + 2], X, d); return q; };
  const Pt = q => { if (q) q[i0] = shiftV(q[i0], X, d); return q; };
  const ok = q => q[2] - q[0] > 0 && q[3] - q[1] > 0;
  h.walls = (h.walls || []).map(R).filter(ok);
  ['windows', 'doors', 'entryDoors'].forEach(k => { h[k] = (h[k] || []).map(o => (R(o.rectMm), o)).filter(o => ok(o.rectMm)); });
  (h.fixtures || []).forEach(f => { R(f.rectMm); if (f.parts) f.parts = f.parts.map(R).filter(ok); });
  (h.rooms || []).forEach(r => { R(r.rectMm); Pt(r.posMm); });
  (h.extZones || []).forEach(z => { R(z.rectMm); (z.lines || []).forEach(l => { l[i0] = shiftV(l[i0], X, d); l[i0 + 2] = shiftV(l[i0 + 2], X, d); }); });
  if (h.start) { Pt(h.start.posMm); Pt(h.start.lookAtMm); }
  R(h.floor.rectMm); delete h.floor.cropPx;
  return h;
}
// 바닥 그림도 같은 선에서 늘리거나(선 바로 앞 바닥을 이어 붙여요) 줄여요
function shiftImage(img, fr, ax, X, d) {
  const W = img.naturalWidth, Hh = img.naturalHeight, k = ax === 'x' ? W / (fr[2] - fr[0]) : Hh / (fr[3] - fr[1]);
  const p = Math.round((X - (ax === 'x' ? fr[0] : fr[1])) * k), dp = Math.round(d * k);
  const c = document.createElement('canvas'); c.width = ax === 'x' ? W + dp : W; c.height = ax === 'x' ? Hh : Hh + dp;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  if (ax === 'x') {
    if (dp > 0) { g.drawImage(img, 0, 0, p, Hh, 0, 0, p, Hh); g.drawImage(img, Math.max(0, p - 3), 0, 3, Hh, p, 0, dp, Hh); g.drawImage(img, p, 0, W - p, Hh, p + dp, 0, W - p, Hh); }
    else { g.drawImage(img, 0, 0, p + dp, Hh, 0, 0, p + dp, Hh); g.drawImage(img, p, 0, W - p, Hh, p + dp, 0, W - p, Hh); }
  } else {
    if (dp > 0) { g.drawImage(img, 0, 0, W, p, 0, 0, W, p); g.drawImage(img, 0, Math.max(0, p - 3), W, 3, 0, p, W, dp); g.drawImage(img, 0, p, W, Hh - p, 0, p + dp, W, Hh - p); }
    else { g.drawImage(img, 0, 0, W, p + dp, 0, 0, W, p + dp); g.drawImage(img, 0, p, W, Hh - p, 0, p + dp, W, Hh - p); }
  }
  return new Promise(res => c.toBlob(res, 'image/png'));
}
const shiftFurn = (json, ax, X, d) => { try { const a = JSON.parse(json || '[]'); a.forEach(f => { if (f.sty) { const g = v => shiftV(v, X, d), id = v => v; MirissokDecor.move(f.sty, ax === 'x' ? g : id, ax === 'x' ? id : g); return; } if (ax === 'x') f.x = shiftV(f.x, X, d); else f.y = shiftV(f.y, X, d); }); return JSON.stringify(a); } catch (e) { return json; } };
$('wpGo').onclick = async () => {
  if (!wpCur) return;
  const { ax, sides } = wpCur, msg = $('wpMsg');
  const ch = sides.map(sd => ({ ax, line: sd.line, len: sd.len, name: sd.name, v: Math.round(+sd.inp.value) })).filter(o => isFinite(o.v) && o.v !== o.len);
  if (!ch.length) { msg.textContent = '숫자를 바꾼 뒤 적용을 눌러주세요.'; return; }
  const bad = badDims(ch); if (bad) { msg.textContent = bad; return; }
  $('wpGo').disabled = true; msg.style.color = 'var(--mute)'; msg.textContent = '바꾸는 중이에요…';
  try { await commitEdit({ dims: ch }); }
  catch (e) { console.error(e); msg.style.color = ''; msg.textContent = '바꾸지 못했어요. 새로고침 후 다시 해 주세요.'; $('wpGo').disabled = false; }
};
const badDims = ch => ch.some(o => !(o.v >= 300) || Math.abs(o.v - o.len) > 3000) ? '한 번에 3m 넘게 바꾸거나 30cm보다 좁게 만들 수는 없어요.' : '';
// 집 데이터를 고쳐서 저장하고, 보던 자리 그대로 다시 열어요. 직전 상태는 prev에 남겨 되돌릴 수 있어요.
// dims: [{ax, line, len, v, name}] 방 치수, mut(h): 이름·벽 고치기, scale: 집 전체 배율, note: 바꾼 내용 한 줄, q: 다시 열 때 붙일 주소 값
// walls: 벽·창문만 고침(가구 자리는 그대로라, 되돌려도 그 뒤에 옮긴 가구를 건드리지 않아요)
async function commitEdit({ dims = [], mut, scale, note = [], q: extra = {}, cutFx = [] }) {
  if (!dims.length && !scale) { const h = cp(house0); if (mut) mut(h); if (sameSize(h)) return applyNow(h, { note, cutFx, next: extra.next }); }
  await saving.catch(() => { }); await imgReady();
  // 먼 쪽(선이 큰 쪽)부터 옮겨야 앞의 선 위치가 안 바뀌어요
  const ch = dims.slice().sort((p, q) => q.line - p.line), L = note.slice();
  let h = cp(house0), fJ = localStorage.getItem(FKEY), lJ = localStorage.getItem(LKEY), im = img;
  const rec0 = localId ? await MirijipStore.get(localId) : null, origImage = await floorBlob(rec0);
  let blob = origImage;
  if (mut) mut(h);
  const layouts = fn => { fJ = fn(fJ); try { const ls = JSON.parse(lJ || '[]'); ls.forEach(o => { o.items = fn(o.items); }); lJ = JSON.stringify(ls); } catch (e) { } };
  for (const { ax, line, len, v, name } of ch) {
    const d = v - len;
    blob = await shiftImage(im, h.floor.rectMm, ax, line, d);
    // 다음 선을 위해 그림·바닥 크기를 바뀐 것으로 바꿔요
    h = shiftHouse(h, ax, line, d);
    layouts(j => shiftFurn(j, ax, line, d));
    im = await new Promise((res, rej) => { const n = new Image(); n.onload = () => res(n); n.onerror = () => rej(new Error('image')); n.src = URL.createObjectURL(blob); });
    L.push(`${name || '방'} ${ax === 'x' ? '폭' : '깊이'} ${len.toLocaleString()}→${v.toLocaleString()}mm`);
  }
  if (scale) { MirijipCheck.scaleHouse(h, scale); layouts(j => { if (j == null) return j; try { const a = JSON.parse(j); a.forEach(f => { if (f.sty) MirissokDecor.move(f.sty, v => Math.round(v * scale), v => Math.round(v * scale)); if (f.x != null) { f.x *= scale; f.y *= scale; } if (f.src != null) { f.w = Math.round(f.w * scale); f.d = Math.round(f.d * scale); if (f.seat) f.seat = [f.x, f.y, f.ang]; } }); return JSON.stringify(a); } catch (e) { return j; } }); }
  if (ch.length || scale) h.note = (h.note || '').replace(/ 치수를 직접 고친 집이에요\.$/, '') + ' 치수를 직접 고친 집이에요.';
  if (planLost) h.floor.drawn = 1;
  const prev = { prev: trail(rec0 && rec0.prev), note: L.join(', '), house: house0, image: ch.length ? origImage : null, f: localStorage.getItem(FKEY), l: localStorage.getItem(LKEY), fx: localStorage.getItem(FXKEY) };
  const id = localId || MirijipStore.newId(), rec = rec0 || { id, created: Date.now() };
  await MirijipStore.save({ ...rec, house: h, image: blob, prev, next: null });
  if (fJ != null) localStorage.setItem('mirijip-furn:' + id, fJ);
  if (lJ != null) localStorage.setItem('mirijip-layouts:' + id, lJ);
  if (id !== KEY && localStorage.getItem(FXKEY) != null) localStorage.setItem('mirijip-fxoff:' + id, localStorage.getItem(FXKEY));
  sessionStorage.setItem('mirijip-fixed:' + id, L.join(', '));
  reopen(id, extra, !scale);
}
const cp = o => JSON.parse(JSON.stringify(o));
// 저장은 차례대로 뒤에서 해요 (화면은 먼저 바뀌어요)
let saving = Promise.resolve();
const queue = fn => (saving = saving.catch(() => { }).then(fn));
const saveFail = e => { console.error(e); toast('바꾼 집을 저장하지 못했어요. 저장 공간을 비우거나 새로고침 후 다시 해 주세요.'); };
const floorBlob = async rec => localId && !planLost && rec && rec.image ? rec.image : (await fetch(floorUrl)).blob();
// 집 크기·이름이 그대로면(벽·창문·문·이름표만 바뀌면) 다시 열지 않고 그 자리에서 바꿀 수 있어요
const sameSize = h => ['ceilingM', 'doorHeadM', 'name', 'complex', 'exclusiveAreaM2'].every(k => h[k] === house0[k]) && h.floor.rectMm.join() === house0.floor.rectMm.join() && JSON.stringify(h.fixtures || []) === JSON.stringify(house0.fixtures || []);
const swap = (dst, src) => { dst.length = 0; src.forEach(o => dst.push(o)); };
const drop = g => { g.traverse(o => { if (o.isMesh || o.isLine) { o.geometry.dispose(); if (o.material.map && o.material.map.image === tileTex.image) { o.material.map.dispose(); o.material.dispose(); } } }); };
// 벽·창문·문이 바뀐 집으로 3D를 바로 다시 세워요. 바닥 그림, 가구, 보던 자리는 그대로 둬요
function setHouse(h) {
  Object.keys(house0).forEach(k => { delete house0[k]; }); Object.assign(house0, cp(h)); h = cp(h);
  const own = { windows, doors, entryDoors: entry, rooms }; Object.keys(house).forEach(k => { if (!own[k] && k !== 'fixtures' && !(k in h)) delete house[k]; });
  Object.keys(h).forEach(k => { if (!own[k] && k !== 'fixtures') house[k] = h[k]; }); for (const k in own) { swap(own[k], h[k] || []); house[k] = own[k]; }
  swap(walls, MirijipMeasure.cleanWalls(house));
  showAll(); fxMesh.forEach(ms => ms.forEach(([, m]) => drop(m))); [wallG, upper, doorG, struct, tallG, hung].forEach(g => { drop(g); g.clear(); });
  topMats.length = fxTops.length = swings.length = curG.length = 0; windows.forEach(() => curG.push(null));
  buildWalls(); hangCurtains(); buildFrames(); buildAllFx(); wetTiles(); try { buildDoors(planPix); } catch (e) { console.warn(e); }
  COL = solidRects(); ZN = null; fxKey = null;
  try { meas = MirijipMeasure.measure(house); Object.assign(FACTS, MirijipMeasure.facts(house, meas)); } catch (e) { console.warn(e); }
  roomTable(); makeLabels(); if (dimOn) buildDims(); else dimG.clear();
  if (doll && mode === 'ov' ? stageHit() : dollG.visible && stageHit()) dollStageBuilt = null;   // 예시 가구는 새 벽에 걸릴 때만 다시 놓아요
  furn.forEach(placeF); refreshFx(); syncDollVisual(); refreshF(); styF = ''; putSty(sty); bakeSoon();
  if (!free(P.x, P.z)) placeNear(P.x, P.z);
  clearTimeout(setHouse.t); setHouse.t = setTimeout(repaintFloor, 350);
}
const stageHit = () => hasStage() && stageAll.items.some(f => f.h >= 5 && !f.lift && FTYPES[f.type].m !== 'art' && hitsWallStrict(f));
// 예시 집이나 링크로 받은 집을 처음 고치면, 이 브라우저의 '내 집'으로 새로 만들어 이어서 고쳐요
function adoptHouse() {
  const id = MirijipStore.newId(), old = { FKEY, LKEY, FXKEY }; localId = KEY = id; FKEY = 'mirijip-furn:' + id; CLKEY = 'mirijip-cleared:' + id; FOKEY = 'mirijip-furnok:' + id; LKEY = 'mirijip-layouts:' + id; FXKEY = 'mirijip-fxoff:' + id;
  const mv = (a, b) => { try { const v = localStorage.getItem(a); if (v != null) localStorage.setItem(b, v); } catch (e) { } }; for (const k in old) mv(old[k], { FKEY, LKEY, FXKEY }[k]);
  return id;
}
const steps = (back, fwd) => { houseBack = back ? () => hop('prev', 'next') : null; houseFwd = fwd ? () => hop('next', 'prev') : null; histBtns(); };
function applyNow(h, { note, cutFx, next }) {
  const isNew = !localId, get = k => localStorage.getItem(k), txt = note.join(', '), was = { keepF: true, cutFx, note: txt, house: cp(house0), image: null, f: get(FKEY), l: get(LKEY), fx: get(FXKEY) };
  if (planLost) h.floor.drawn = 1;
  if (isNew) adoptHouse(); const id = localId;
  setHouse(h); if (cutFx.length) { putFxOff(fxOff.concat(cutFx)); refreshF(); lastS = serF(); try { localStorage.setItem(FKEY, lastS); } catch (e) { } }
  undoS.push(HOUSE); redoS = []; steps(true, false);
  if (checkUI) checkUI.refresh(next); $('editNote').hidden = false; $('editTxt').textContent = `바꿨어요: ${txt}.`; toast(`✓ ${txt}`, { label: '되돌리기', go: () => houseBack && houseBack() });
  queue(async () => { const rec = isNew ? { id, created: Date.now() } : await MirijipStore.get(id); await MirijipStore.save({ ...rec, house: h, image: await floorBlob(rec), prev: { prev: trail(rec.prev), ...was }, next: null });
    if (isNew) history.replaceState(null, '', 'viewer.html?local=' + id); }).catch(saveFail);   // 다 저장한 뒤에 주소를 바꿔요 (그 전에 새로고침해도 빈 집이 안 뜨게)
}
// 되돌리기는 열 번까지 이어서 할 수 있어요
function trail(p, n = 9) { return !p ? null : n < 1 ? null : { ...p, prev: trail(p.prev, n - 1) }; }
// 보던 자리 그대로 다시 열어요
function reopen(id, extra = {}, sameSize = true) {
  const q = new URLSearchParams({ local: id, ...extra }); if (dimOn) q.set('check', '1');
  if (mode === 'ov') { const cp = camera.position, t = orbit.target; if (sameSize) q.set('cam', [cp.x, cp.y, cp.z, t.x, t.y, t.z].map(v => v.toFixed(3)).join(',')); }
  else q.set('pose', [Math.round(P.x * 1000 + CX), Math.round(P.z * 1000 + CY), Math.round(P.yaw * 180 / Math.PI), mode].join(','));
  location.replace('viewer.html?' + q.toString());
}
// 집을 한 단계 뒤(prev)나 앞(next)으로. 지금 모습은 반대쪽에 쌓아 둬요. 그림이 안 바뀐 단계는 image가 비어 있어요
const KS = [['f', 'mirijip-furn:'], ['l', 'mirijip-layouts:'], ['fx', 'mirijip-fxoff:']];
function hop(from, to) {
  const back = from === 'prev', a = back ? undoS : redoS, i = a.lastIndexOf(HOUSE); if (i >= 0) a.splice(i, 1); (back ? redoS : undoS).push(HOUSE);
  const t = $('vToast'); if (t) t.hidden = true; if (wallUI.busy() || wallUI.digging()) wallUI.close();
  return queue(async () => {
    const rec = await MirijipStore.get(localId), p = rec && rec[from]; if (!p) return steps(!!(rec && rec.prev), !!(rec && rec.next));
    const now = { house: rec.house, image: p.image ? rec.image : null, keepF: p.keepF, cutFx: p.cutFx, note: p.note, [to]: rec[to] || null }; KS.forEach(([k, n]) => { now[k] = localStorage.getItem(n + localId); });
    const save = () => MirijipStore.save({ ...rec, house: p.house, image: p.image || rec.image, [from]: p[from] || null, [to]: now });
    const fx = !p.cutFx || !p.cutFx.length ? null : back ? fxOff.filter(k => !p.cutFx.includes(k)) : [...new Set(fxOff.concat(p.cutFx))];   // 벽과 함께 허문 붙박이만 되살리거나 다시 빼요. 그 뒤에 옮긴 가구는 그대로예요
    if (p.keepF && !p.image && sameSize(p.house)) {
      setHouse(p.house); if (fx) { putFxOff(fx); refreshF(); lastS = serF(); localStorage.setItem(FKEY, lastS); }
      steps(!!(back ? p.prev : true), !!(back ? true : p.next)); if (checkUI) checkUI.refresh(); $('editNote').hidden = !houseBack; $('editTxt').textContent = '직접 고친 집이에요.'; return save();
    }
    await save(); if (!p.keepF) KS.forEach(([k, n]) => { if (p[k] != null) localStorage.setItem(n + localId, p[k]); }); else if (fx) localStorage.setItem(FXKEY, JSON.stringify(fx));
    sessionStorage.removeItem('mirijip-fixed:' + localId); reopen(localId, {}, true);
  }).catch(saveFail);
}
$('editUndo').onclick = () => houseBack && houseBack();
// 방금 고친 내용 알림 + 되돌리기
if (localId) {
  const fixed = sessionStorage.getItem('mirijip-fixed:' + localId);
  queue(() => MirijipStore.get(localId)).then(rec => {
    if (!undoS.includes(HOUSE)) steps(!!(rec && rec.prev), !!(rec && rec.next)); if (!rec || !rec.prev) return;
    $('editNote').hidden = false;
    $('editTxt').textContent = fixed ? `바꿨어요: ${fixed}.` : '직접 고친 집이에요.';
    if (fixed) { sessionStorage.removeItem('mirijip-fixed:' + localId); toast(`✓ ${fixed}`, { label: '되돌리기', go: () => houseBack && houseBack() }); }
  }).catch(() => { });
}

// ---------- 배치 저장·불러오기, 사진·파일로 보내기 ----------

const lMsg = t => { $('lMsg').textContent = t; };
const getL = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]') || []; } catch (e) { return []; } };
function putL(arr) { try { localStorage.setItem(LKEY, JSON.stringify(arr)); return true; } catch (e) { lMsg('저장 공간이 가득 차서 저장하지 못했어요.'); return false; } }
const ymd = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function refreshL() {
  const ul = $('lList'); ul.textContent = ''; const cur = serF();
  getL().forEach(L => {
    const li = document.createElement('li'); if (L.items === cur) li.className = 'cur';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = L.name;
    const sz = document.createElement('span'); sz.className = 'sz'; let n = 0; try { n = JSON.parse(L.items).filter(o => o.type).length; } catch (e) { } sz.textContent = `가구 ${n}개 · ${ymd(L.at)}`;
    const ld = document.createElement('button'); ld.className = 'go'; ld.type = 'button'; ld.textContent = '불러오기';
    ld.onclick = () => { const s = serF(); if (s !== L.items) { undoS.push(s); redoS = []; restoreF(L.items, !(L.at > 1798700000000)); } lMsg(`'${L.name}' 배치를 불러왔어요. 되돌리기로 전 배치로 돌아갈 수 있어요.`); refreshL(); };
    const ov = document.createElement('button'); ov.className = 'go'; ov.type = 'button'; ov.textContent = '덮어쓰기'; ov.title = '지금 배치로 바꿔 저장';
    ov.onclick = () => { if (!ov.dataset.sure) { ov.dataset.sure = 1; ov.textContent = '정말 덮어쓰기'; return; } const a = getL(), i = a.findIndex(o => o.id === L.id); if (i >= 0) { a[i].items = serF(); a[i].at = Date.now(); if (putL(a)) lMsg(`'${L.name}'에 지금 배치를 저장했어요.`); } refreshL(); };
    const del = document.createElement('button'); del.className = 'go'; del.type = 'button'; del.textContent = '지우기';
    del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = '정말 지우기'; return; } putL(getL().filter(o => o.id !== L.id)); refreshL(); };
    const row = document.createElement('div'); row.className = 'lbtn'; row.append(ld, ov, del);
    const top = document.createElement('div'); top.className = 'ltop'; top.append(nm, sz);
    li.append(top, row); ul.appendChild(li);
  });
}
$('lForm').addEventListener('submit', e => {
  e.preventDefault(); if (!furn.length && !sty.f.length && !sty.c.length) { lMsg('먼저 가구를 놓거나 바닥재·커튼을 골라 주세요.'); return; }
  if (typeof mjT === 'function') mjT('layout_save', { n: furn.length });
  const a = getL(), name = $('lName').value.trim() || ('배치 ' + (a.length + 1));
  a.push({ id: Date.now().toString(36), name, at: Date.now(), items: serF() });
  if (putL(a)) { lMsg(`'${name}'${roFor(name)} 저장했어요. 기기를 바꿔도 남기려면 '내 집 파일로 보관'도 눌러 두세요.`); $('lName').value = ''; }
  refreshL();
});
refreshL();
const _saveF = saveF; saveF = function () { _saveF(); refreshL(); };
// 파일 이름은 어느 기기에서도 깨지지 않게 영문·숫자만 써요 (예: mirijip-55A-1208-1430)
const safeName = t => { const d = new Date(), z = n => String(n).padStart(2, '0'); return 'mirijip-' + (String(t || '').replace(/[^A-Za-z0-9]+/g, '').slice(0, 20) || 'house') + '-' + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()); };
async function shareOrDownload(blob, fname, title) {
  const file = new File([blob], fname, { type: blob.type });
  if (navigator.canShare && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return '보내기 창을 열었어요.'; } catch (e) { if (e.name === 'AbortError') return ''; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); return `'${fname}' 파일을 내려받았어요.`;
}
// ---------- 기본 실사 사진: 고품질 래스터 ----------
// 브라우저 패스 트레이싱은 모바일에서 샘플을 충분히 쌓기 어려워 노이즈를 지우면
// 흐려지고, 색도 별도 장면 변환 과정에서 틀어졌어요. 기본 사진은 같은 장면·같은
// 재질을 그대로 고해상도로 다시 그려요: 슈퍼샘플링, 소프트 섀도, 접지 AO,
// 환경 반사, ACES 톤매핑을 한 번에 적용해 몇 초 안에 선명하고 색이 정확한 사진을 만듭니다.
// 패스 트레이싱(openPathtrace)은 화면에서 더 부르지 않아요. 오래 걸리는 사진은 PHOTO_REAL이 맡아요.
const PHOTO_PLAN = { renderW: 2560, renderH: 1920, outW: 1920, outH: 1440, shadow: 4096, exposure: 1.0,
  passes: 96, maxMs: 60000, sun: 2.7, sky: 1.45, bounce: 2.7, fill: .24, grain: .7, key: .72, ibl: .6, touch: .8 };   // 아래 줄: 여러 장 합치기의 장수·최대 시간·빛 세기
// 오래 걸리는 사진: 빛이 튕기는 길을 따라가 만든 빛 자리로 훨씬 많이 찍어요 (최대 2분)
const PHOTO_REAL = { outW: 3072, outH: 2048, passes: 2200, maxMs: 200000, sun: 3.6, room: .75, grain: .26, key: .8, mirror: 160, pilot: 24 };
const PHOTO_TRACE = { sizes: [[3072, 2048], [2400, 1600], [1800, 1200]], maxMs: 100000, max: 192, min: 10, sun: 9, sunOpen: 8, opt: {} };   // 빛 길을 계산하는 사진: 크기(고장 나면 한 단계씩 작게), 최대 시간, 점마다 쏘는 횟수의 상한
let photoEnvRT = null;
// 천장 가까이 올라오는 붙박이장: 카메라 바로 앞을 가리지 않게 벽처럼 다뤄요
function tallRects() { const b = new THREE.Box3(), out = []; tallG.updateMatrixWorld(true); tallG.traverse(o => { if (o.isMesh && o.visible) { b.setFromObject(o); out.push([b.min.x * 1000 + CX, b.min.z * 1000 + CY, b.max.x * 1000 + CX, b.max.z * 1000 + CY]); } });
  fixtures.filter(f => f.kind === 'counter').forEach(f => (f.parts && f.parts.length ? f.parts : [f.rectMm]).forEach(q => out.push(q.slice()))); return out; }   // 조리대 위에 서서 찍지 않게
// 사진은 이용자가 보고 있는 화면의 시점·범위 그대로 찍어요. 가로세로 비율도 화면과 같고, 크기(화소 수)만 키워요
function photoFrame(w, h) { const a = Math.max(.3, Math.min(3.5, view.clientWidth / Math.max(1, view.clientHeight))), max = Math.min(4096, renderer.capabilities.maxTextureSize || 4096), k = Math.min(1, max / Math.sqrt(w * h * Math.max(a, 1 / a))), n = v => Math.round(v * k / 2) * 2; return [n(Math.sqrt(w * h * a)), n(Math.sqrt(w * h / a))]; }
// ---------- 사진: 빛을 조금씩 옮겨 여러 장 찍고 합치기 ----------
// 한 장마다 해·창·천장·바닥에서 빛이 나오는 자리를 바꿔 그림자까지 그리고 모두 평균 내요.
// 그러면 그림자 끝이 부드러워지고 구석과 가구 밑이 자연스럽게 어두워져요. 전부 이 기기 안에서만 계산해요.
let photoBusy = false, photoStop = false, viewTex = null;
// 창밖 풍경: 직접 그린 흐릿한 하늘·먼 아파트·나무 (작게 그려 늘려서 초점이 나간 느낌)
function viewScene() {
  if (HIGH) return cityView();
  if (viewTex) return viewTex;
  let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  viewTex = canvasTex(768, 384, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h * .52); g.addColorStop(0, '#7fb2e2'); g.addColorStop(.6, '#b9d8f0'); g.addColorStop(1, '#f3f4ee'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const puff = (cx, cy, r, c) => { const q = x.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); x.fillStyle = q; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
    for (let i = 0; i < 60; i++) puff(rnd() * w, h * (.26 + rnd() * .16), 14 + rnd() * 26, 'rgba(255,255,255,.4)');
    for (let i = 0; i < 34; i++) { const bw = 9 + rnd() * 13, bh = 8 + rnd() * 26, bx = rnd() * w, y0 = h * .535, v = rnd() * 26; x.fillStyle = `rgb(${196 + v | 0},${198 + v | 0},${200 + v | 0})`; x.fillRect(bx, y0 - bh, bw, bh); x.fillStyle = 'rgba(110,130,152,.5)'; for (let a = 2; a < bh - 2; a += 3) x.fillRect(bx + 1.5, y0 - bh + a, bw - 3, 1.2); }
    x.fillStyle = '#c3cbbf'; x.fillRect(0, h * .51, w, h * .49);
    for (let i = 0; i < 420; i++) { const c = 100 + rnd() * 70; puff(rnd() * w, h * (.54 + rnd() * .12), 4 + rnd() * 9, `rgba(${c * .92 | 0},${c * 1.02 | 0},${c * .66 | 0},.8)`); }
  });
  viewTex.mapping = THREE.EquirectangularReflectionMapping; viewTex.wrapT = THREE.ClampToEdgeWrapping; viewTex.minFilter = THREE.LinearFilter; viewTex.generateMipmaps = false; viewTex.needsUpdate = true; return viewTex;
}
// 사진에 담길 방의 빛 자리: 창(안쪽 방향 포함)과 방 안 점들
function photoRoom(focus) {
  const { at } = stageGrid(), mm = (x, z) => [x * 1000 + CX, z * 1000 + CY], ids = new Set();
  const dir = camera.getWorldDirection(new THREE.Vector3()); [[focus.x, focus.z], [camera.position.x + dir.x * .4, camera.position.z + dir.z * .4], [camera.position.x + dir.x * 1.5, camera.position.z + dir.z * 1.5]].forEach(([x, z]) => { const v = at(...mm(x, z)); if (v >= 0) ids.add(v); });
  if (!ids.size) return null; const near = [], far = [];
  for (let y = fr[1] + 100; y < fr[3]; y += 200) for (let x = fr[0] + 100; x < fr[2]; x += 200) { const v = at(x, y); if (v < 0 || [[250, 0], [-250, 0], [0, 250], [0, -250]].some(([a, b]) => at(x + a, y + b) < 0)) continue; (ids.has(v) ? near : far).push([wx(x), wz(y)]); }
  const wins = []; windows.forEach(w => { const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1], cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, th = (hz ? r[3] - r[1] : r[2] - r[0]) / 2; const side = sg => { for (let s = 60; s < 400; s += 50) { const v = at(cx + (hz ? 0 : sg * (th + s)), cy + (hz ? sg * (th + s) : 0)); if (v !== -1) return v; } return -2; };
    const a = side(-1), b = side(1); if ((a >= 0) === (b >= 0)) return; const sg = a >= 0 ? -1 : 1, id = Math.max(a, b), len = (hz ? r[2] - r[0] : r[3] - r[1]) / 1000, y0 = w.sillM || 0, y1 = Math.min(HEAD, H - .1);
    wins.push({ x: wx(cx), z: wz(cy), hz, nx: hz ? 0 : sg, nz: hz ? sg : 0, off: th / 1000 + .16, len, y0, y1, area: len * Math.max(.3, y1 - y0), mine: ids.has(id) }); });
  const mine = wins.filter(w => w.mine);
  const lamps = furn.filter(f => FTYPES[f.type].m === 'lamp').map(f => [f.x, f.y, f.h / 100 + (f.lift || 0)]).concat(own() ? [] : stageLamps).filter(l => ids.has(at(l[0], l[1])) || ids.has(at(l[0] + 200, l[1])) || ids.has(at(l[0] - 200, l[1]))).slice(0, 3);
  return { near, far, wins: mine.length ? mine : wins, all: wins, lamps };
}
const PHOTO_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// 실제 바깥 사진(하늘·나무, CC0). 못 받으면 그린 풍경을 써요
let viewPhoto = null;
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.appendChild(s); });
async function photoKit() { if (!window.MJPhoto) await loadScript('js/photo-real.js?v=4'); return MJPhoto.load([furnG, dollG, propG], kitParse, kitTex('oak', 1)); }
function loadViewPhoto() { if (HIGH) return Promise.resolve(null); return viewPhoto || (viewPhoto = new Promise(ok => { const im = new Image(); im.onload = () => { const t = canvasTex(1536, 768, (x, w, h) => x.drawImage(im, 0, 0, w, h)); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; ok(t); }; im.onerror = () => { viewPhoto = null; ok(null); }; im.src = 'models/view.jpg'; })); }
// 빛 알갱이를 창(햇빛·하늘빛)과 램프에서 쏘아, 벽·바닥·가구에 부딪힌 자리마다 새 빛 자리를 만들어요.
// 부딪힌 물건 색이 빛에 묻어나서, 초록 소파 옆 벽은 살짝 초록빛, 나무 바닥 위는 따뜻한 빛이 돼요.
async function photonLights(room, sd, sunE, count, onStep, ceilL) {
  const ray = new THREE.Raycaster(), groups = [wallG, struct, tallG, hung, upper, doorG, furnG, dollG, propG, floor, ceil].filter(o => o.visible), solid = [], avg = new Map();
  scene.updateMatrixWorld(true); groups.forEach(g => g.traverseVisible(o => { if (!o.isMesh || !o.geometry.attributes.position) return; const m = [].concat(o.material)[0]; if (!m || m === M.glass || (m.transparent && m.opacity < .95)) return; solid.push(o); }));
  const tone = m => { if (avg.has(m)) return avg.get(m); const c = m.color ? m.color.clone() : new THREE.Color(.7, .7, .7); const im = m.map && m.map.image; if (im && im.width) try { const k = document.createElement('canvas'); k.width = k.height = 8; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data, a = [0, 0, 0]; let n = 0; for (let i = 0; i < 256; i += 4) if (d[i + 3] > 128) { for (let j = 0; j < 3; j++) a[j] += (d[i + j] / 255) ** 2.2; n++; } if (n) { c.r *= a[0] / n; c.g *= a[1] / n; c.b *= a[2] / n; } } catch (e) { }
    if (m.metalness > .5) c.multiplyScalar(.6); ['r', 'g', 'b'].forEach(k => { c[k] = Math.min(.92, Math.max(.02, c[k])); }); avg.set(m, c); return c; };
  let seed = 12345; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const src = []; room.all.forEach(w => { const c = Math.max(0, -(sd.x * w.nx + sd.z * w.nz)) , g = w.mine ? 4 : 1; if (c > .05) src.push({ w, sun: true, f: sunE * c * w.area * .9, g, col: [1.12, 1, .8] }); src.push({ w, f: Math.PI * w.area * .9, g, col: [.96, 1, 1.07] }); });
  room.lamps.forEach(l => src.push({ l, f: Math.PI * 4 * PHOTO_LAMP, g: 2, col: [1.35, .98, .55] }));
  if (ceilL) src.push({ top: true, f: Math.PI * ceilL * room.near.length * .04, g: 2, col: [1.06, 1, .9] });
  const all = src.reduce((a, q) => a + q.f * q.g, 0); if (!all) return []; const out = [], v = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), nx = new THREE.Vector3(1, 0, 0), nm = new THREE.Matrix3();
  const cosDir = n => { t1.copy(Math.abs(n.y) > .9 ? nx : up).cross(n).normalize(); t2.copy(n).cross(t1); const a = rnd() * 6.2832, q = rnd(), k = Math.sqrt(q); return new THREE.Vector3().addScaledVector(t1, Math.cos(a) * k).addScaledVector(t2, Math.sin(a) * k).addScaledVector(n, Math.sqrt(1 - q)); };
  let shot = 0, rest = performance.now(); ray.near = .001; ray.far = 40;
  while (out.length < count && shot < count * 6) {
    shot++; let k = rnd() * all, s = src[0]; for (const q of src) { s = q; k -= q.f * q.g; if (k <= 0) break; }
    let o, d; if (s.top) { const k = room.near[Math.floor(rnd() * room.near.length)]; o = new THREE.Vector3(k[0], H - .05, k[1]); d = cosDir(v.set(0, -1, 0)); } else if (s.l) { d = lampDir(s.l, rnd(), rnd()); o = lampPos(s.l, d); } else { const w = s.w, u = (rnd() - .5) * w.len; o = new THREE.Vector3(w.x + (w.hz ? u : 0) + w.nx * w.off, w.y0 + (w.y1 - w.y0) * rnd(), w.z + (w.hz ? 0 : u) + w.nz * w.off); d = s.sun ? sd.clone().negate() : cosDir(v.set(w.nx, 0, w.nz)); }
    const col = s.col.slice(), f = all / s.g;
    for (let b = 0; b < 7 && out.length < count; b++) {
      ray.set(o, d); const h = ray.intersectObjects(solid, false)[0]; if (!h || h.distance < 1e-4) break;
      const m = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material, a = tone(m), p = Math.max(a.r, a.g, a.b); if (rnd() > p) break;
      col[0] *= a.r / p; col[1] *= a.g / p; col[2] *= a.b / p; const n = h.face.normal.clone().applyMatrix3(nm.getNormalMatrix(h.object.matrixWorld)).normalize(); if (n.dot(d) > 0) n.negate();
      o = h.point.clone().addScaledVector(n, .012); out.push({ p: o, n, c: col.slice(), f }); d = cosDir(n);
    }
    if (performance.now() - rest > 40) { onStep && onStep(Math.min(1, out.length / count)); await new Promise(q => setTimeout(q, 0)); if (photoStop) throw new Error('photo stopped'); rest = performance.now(); }
  }
  out.forEach(q => { q.f /= shot; }); return out;
}
// 큰 사진을 찍다 화면이 꺼진 적이 있으면(메모리 부족) 다음에는 한 단계 작게 찍어요
const PHOTO_SIZES = [[3072, 2048], [2400, 1600], [1800, 1200]], photoFlag = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem('mj_photo_big') || '{}'); localStorage.setItem('mj_photo_big', JSON.stringify(v)); } catch (e) { } return {}; };
let photoStep = 0; const photoSize = () => { const [w, h] = PHOTO_SIZES[Math.min(photoStep, PHOTO_SIZES.length - 1)], max = renderer.capabilities.maxTextureSize || 4096; return PHOTO_REAL.fixed || w > max ? {} : { outW: w, outH: h }; };
const PHOTO_LAMP = .42;   // 램프 한 개의 밝기 (하늘빛 1 기준)
const lampDir = (l, a, b) => { const t = l[2] > 1.2, y = t ? -(.25 + .75 * a) : 1 - 2 * a, q = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(b * 6.2832) * q, y, Math.sin(b * 6.2832) * q); };   // 큰 램프는 갓 아래로, 작은 램프는 사방으로
const lampPos = (l, d) => new THREE.Vector3(wx(l[0]), l[2] > 1.2 ? l[2] - .3 : l[2] - .14, wz(l[1])).addScaledVector(d, l[2] > 1.2 ? .08 : .17);
async function photoPasses(focus, onStep, real) {
  if (!renderer.capabilities.isWebGL2 || !stageReady) return null;
  const gl = renderer.getContext(); if (!renderer.extensions.has('EXT_color_buffer_half_float') && !renderer.extensions.has('EXT_color_buffer_float')) return null;
  const room = photoRoom(focus); if (!room || !room.near.length) return null;
  const P = real ? { ...PHOTO_PLAN, ...PHOTO_REAL, ...photoSize() } : PHOTO_PLAN; let [W, D] = photoFrame(P.outW, P.outH); const N = P.passes, t0 = performance.now(), half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
  const one = new THREE.WebGLRenderTarget(W, D, half), sum = new THREE.WebGLRenderTarget(W, D, { ...half, depthBuffer: false }), tiny = new THREE.WebGLRenderTarget(64, 48, { depthBuffer: false });
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const mk = (frag, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: PHOTO_VERT, fragmentShader: 'varying vec2 vUv; uniform sampler2D t;' + frag, uniforms: { t: { value: null }, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const add = mk('uniform float k; void main() { vec3 c = texture2D(t, vUv).rgb; if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.); gl_FragColor = vec4(min(c, vec3(12.)) * k, 1.); }', { k: { value: 1 } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const meter = mk('void main() { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) s += texture2D(t, vUv + (vec2(float(i), float(j)) - 1.5) / vec2(256., 192.)).rgb; gl_FragColor = vec4(sqrt(clamp(s / 16. / 4., 0., 1.)), 1.); }', {});
  // 마무리: 밝기를 맞추고, 색이 바래지 않는 방식(Khronos PBR Neutral)으로 화면 색으로 바꿔요
  const last = mk(`uniform float ex, film; uniform vec3 wb; float r1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() { vec3 c = texture2D(t, vUv).rgb; vec3 b = vec3(0.); float n = 0.; for (int i = 0; i < 24; i++) { float a = float(i) * 2.39996, q = sqrt(float(i) + .5) * .0065; vec3 s = texture2D(t, vUv + vec2(cos(a), sin(a) * ${(W / D).toFixed(4)}) * q).rgb; b += max(s * ex - 1.1, 0.); n += 1.; } c = c * ex * wb + min(b / n, vec3(1.)) * .22;
      float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)), st = .76; if (p > st) { float d = 1. - st, np = 1. - d * d / (p + d - st); c *= np / p; float g = 1. - 1. / (.15 * (p - np) + 1.); c = mix(c, vec3(np), g); }
      float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, film > 0. ? .93 : 1.06), 0.); if (film > 0.) { vec3 s = c * c * (3. - 2. * c); c = mix(c, mix(c, s, .5) * vec3(1.02, 1., .985), film); float e = length((vUv - .5) * vec2(1.2, 1.)); c *= 1. - film * .22 * smoothstep(.45, .95, e); } c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (r1(gl_FragCoord.xy) - .5) / 255., 1.); }`, { ex: { value: 1 }, wb: { value: new THREE.Vector3(1, 1, 1) }, film: { value: real ? .55 : 0 } });
  const draw = (m, tex, to) => { quad.material = m; m.uniforms.t.value = tex; renderer.setRenderTarget(to); renderer.render(quad, flat); };
  // 빛: 해 하나 + 창에서 드는 하늘빛 + 천장·바닥·벽에 튕긴 빛. 모두 그림자를 만들어요
  const spot = (c, sz) => { const l = new THREE.SpotLight(c, 1, 0, 1.22, 1, 2); l.castShadow = true; l.shadow.mapSize.set(sz, sz); l.shadow.bias = -.002; l.shadow.normalBias = .025; l.shadow.camera.near = .06; l.shadow.camera.far = 14; l.shadow.radius = 2; scene.add(l, l.target); return l; };
  const old = { phys: renderer.physicallyCorrectLights, tone: renderer.toneMapping, auto: renderer.autoClear, vis: [hemi, sun2, lamp].map(l => l.visible), mirK: RL.rlMirK.value.clone(), fl: [floorMat.roughness, floorMat.clearcoat, floorMat.color.clone()], envI: [], clip: renderer.clippingPlanes, bg: scene.background, env: scene.environment, grain: RL.rlGrain.value, tileB: M.tile.bumpScale, top: M.wallTop.color.clone(), glass: [M.glass.opacity, M.glass.envMapIntensity, M.glass.specularIntensity], wall: M.wall.color.clone(), roof: lightG.children.map(o => o.visible), lg: lightG.visible, ceilSh: ceil.castShadow, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), kids: scene.children.filter(o => o.isLight && ![hemi, sun, sun2, lamp].includes(o) && o.visible) };
  let swap = null, shotTex = null; const decals = [], extraRT = [], extra = [], matsNow = () => { const a = []; scene.traverseVisible(o => { if (o.isMesh) a.push(...[].concat(o.material).filter(m => m && 'envMapIntensity' in m)); }); return a; }; let cube = null, envRT = null, mir = null, dome = null, done = 0;
  try {
    const sky = spot(0xffffff, 1024), bou = spot(0xffffff, 1024); extra.push(sky, sky.target, bou, bou.target);
    if (!real) room.lamps.forEach(([x, y, h]) => { const l = new THREE.PointLight(0xffc27c, 1.1, 4, 2); l.position.set(wx(x), Math.max(.35, h - .2), wz(y)); scene.add(l); extra.push(l); });
    // 화면용 가짜 그림자(바닥에 깐 그림)는 빛을 받지 않아 사진에서는 오히려 가구 밑을 밝혀요. 빠른 사진에서는 검은색으로 바꿔 어둡게만 하고, 오래 걸리는 사진에서는 빼요. 벽 윗면도 같은 이유로 흰 선이 되지 않게 어둡게
    scene.traverse(o => { if (o.visible && o.material && o.material.map === CONTACT_TEX) { const m = o.material; if (decals.some(q => q[0] === o)) return; decals.push([o, m, m.color.getHex(), m.opacity]); if (real) o.visible = false; else { m.color.set(0); m.opacity = Math.min(1, P.touch * (m.opacity < 1 ? .8 : 1)); } } }); M.wallTop.color.setRGB(.22, .2, .17);
    old.kids.forEach(l => { l.visible = false; }); sun2.visible = lamp.visible = false; hemi.visible = true; hemi.color.set(0xfffaf3); hemi.groundColor.set(0xd9c3a5); hemi.intensity = .5;
    ceil.castShadow = true; if (rlRoof) { lightG.visible = true; lightG.children.forEach(o => { o.visible = o === rlRoof; }); rlRoof.position.y = H - .01; }
    renderer.physicallyCorrectLights = true; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor(0, 1);
    scene.background = viewScene(); RL.rlGrain.value = P.grain; M.glass.opacity = .1; M.glass.envMapIntensity = .5; M.wall.color.setRGB(1.0, 1.02, 1.08);
    // 해: 가장 큰 창에서 비스듬히
    const big = room.wins.slice().sort((a, b) => b.area - a.area)[0], sd = new THREE.Vector3(-.5, .75, .6);
    if (big) { const px = -big.nz, pz = big.nx, s = ((camera.position.x - big.x) * px + (camera.position.z - big.z) * pz) > 0 ? -1 : 1; sd.set(-big.nx + px * s * .5, .6, -big.nz + pz * s * .5); } sd.normalize();
    sun.color.set(0xffe9cf); sun.intensity = P.sun; sun.target.position.set(focus.x, 1, focus.z); sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 1.5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 30 }); sun.shadow.camera.updateProjectionMatrix(); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    const area = room.wins.reduce((a, w) => a + w.area, 0), R2 = (n, k) => (.5 + n * [.8191725134, .6710436067, .5497004779, .4502995221, .3688][k]) % 1, vec = new THREE.Vector3();
    const setLights = n => {
      const a = R2(n, 0) * 6.2832, b = Math.sqrt(R2(n, 1)) * .045; vec.set(Math.cos(a) * b, Math.sin(a) * b * .6, Math.sin(a) * b); sun.position.copy(sun.target.position).add(sd.clone().add(vec).normalize().multiplyScalar(14)); sun.target.updateMatrixWorld();
      if (area) { let q = R2(n, 2) * area, w = room.wins[0]; for (const o of room.wins) { w = o; if (q < o.area) break; q -= o.area; } const u = (Math.min(1, q / w.area) - .5) * w.len * .9, y = w.y0 + (w.y1 - w.y0) * (.08 + .84 * R2(n, 3)), px = w.hz ? u : 0, pz = w.hz ? 0 : u;
        sky.position.set(w.x + px + w.nx * w.off, y, w.z + pz + w.nz * w.off); sky.target.position.set(sky.position.x + w.nx, y - .12, sky.position.z + w.nz); sky.color.set(0xf4f7ff); sky.intensity = PHOTO_PLAN.sky * Math.min(area, 6); } else sky.intensity = 0;
      const pool = n % 6 === 5 && room.far.length ? room.far : room.near, k = pool[Math.floor(R2(n, 0) * pool.length)], kind = n % 3, jx = (R2(n, 4) - .5) * .2, jz = (R2(n, 1) - .5) * .2;
      if (kind < 2) { bou.position.set(k[0] + jx, H - .06, k[1] + jz); bou.target.position.set(k[0] + jx + .001, 0, k[1] + jz); bou.color.set(0xfff4e6); bou.intensity = PHOTO_PLAN.bounce; }
      else { bou.position.set(k[0] + jx, .1, k[1] + jz); bou.target.position.set(k[0] + jx + .001, 2, k[1] + jz); bou.color.set(0xffdcb4); bou.intensity = PHOTO_PLAN.bounce * .9; }
      sky.target.updateMatrixWorld(); bou.target.updateMatrixWorld();
    };
    if (real) {
      // ---- 오래 걸리는 사진 ----
      const say = (a, b) => k => onStep && onStep(a + (b - a) * k), sizes = [0, 0]; renderer.setSize(W, D, false);
      hemi.visible = false; sun.color.setRGB(1.12, 1, .8); RL.rlReal.value = 1; scene.environment = null; floorMat.roughness = .55; floorMat.clearcoat = 0; floorMat.color.set(0xffffff); M.wall.color.setRGB(1.0, 1.03, 1.1);
      [...new Set(matsNow())].forEach(m => { old.envI.push([m, m.envMapIntensity]); m.envMapIntensity = m === M.glass ? .35 : m === M.wall ? 0 : 1; });
      M.glass.specularIntensity = 0; M.glass.opacity = .05; RL.rlOak.value = kitTex('oak', 1); M.tile.bumpScale = 0;
      const photo = await loadViewPhoto(), dm = new THREE.MeshBasicMaterial({ map: photo || viewScene(), side: THREE.BackSide, depthWrite: false, toneMapped: false }); dm.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .68) * .82 + .11;'); };   // 창밖은 실내에 맞춰 찍은 사진처럼 옅고 환하게
      dome = new THREE.Mesh(new THREE.SphereGeometry(18, 48, 32), dm); dome.position.copy(camera.position); dome.position.y -= 3.4; dome.scale.x = -1; dome.rotation.y = 1.1; dome.renderOrder = -20; scene.background = null; scene.add(dome); camera.far = Math.max(camera.far, 60); camera.updateProjectionMatrix();
      const hd = await photoKit().catch(e => { console.warn(e); return false; });
      const vpl = await photonLights(room, sd, P.sun, N * 2, say(0, .1), P.room); if (vpl.length < 40) return null;
      if (hd) { const pan = []; upper.traverseVisible(o => { if (o.userData.sheer) pan.push(o); }); swap = MJPhoto.swap([furnG, dollG, propG], pan); }   // 빛 자리는 가벼운 모델로 계산하고, 찍을 때만 정밀 모델로
      // 길 하나에서 나온 빛들이 몰리지 않게 순서를 섞어요
      let sh = 77; for (let i = vpl.length - 1; i > 0; i--) { sh = (sh * 48271) % 2147483647; const j = sh % (i + 1); [vpl[i], vpl[j]] = [vpl[j], vpl[i]]; }
      const wsum = room.all.reduce((a, w) => a + w.area * (w.mine ? 4 : 1), 0), lampN = room.lamps.length, L6 = lampN ? 6 : 0, bouB = spot(0xffffff, 1024); extra.push(bouB, bouB.target);
      [sky, bou, bouB].forEach(l => { l.angle = 1.42; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = .05; l.shadow.normalBias = .012; l.shadow.bias = -.0003; });
      const aim = (l, o, n) => { l.position.copy(o); l.target.position.copy(o).add(n); l.target.updateMatrixWorld(); };
      const useV = (l, v, k) => { aim(l, v.p, v.n); l.color.setRGB(v.c[0], v.c[1], v.c[2]); l.intensity = v.f / Math.PI * k; };
      const lights = (n) => {
        const a = R2(n, 0) * 6.2832, b = Math.sqrt(R2(n, 1)) * .03; vec.set(Math.cos(a) * b, Math.sin(a) * b * .6, Math.sin(a) * b); sun.position.copy(sun.target.position).add(sd.clone().add(vec).normalize().multiplyScalar(14)); sun.target.updateMatrixWorld();
        let q = R2(n, 2) * wsum, w = room.all[0]; for (const o of room.all) { w = o; const k = o.area * (o.mine ? 4 : 1); if (q < k) break; q -= k; }
        if (w) { const u = (Math.min(1, q / (w.area * (w.mine ? 4 : 1))) - .5) * w.len * .96, y = w.y0 + (w.y1 - w.y0) * (.03 + .94 * R2(n, 3)); aim(sky, vec.set(w.x + (w.hz ? u : 0) + w.nx * w.off, y, w.z + (w.hz ? 0 : u) + w.nz * w.off).clone(), new THREE.Vector3(w.nx, 0, w.nz)); sky.color.setRGB(.96, 1, 1.07); sky.intensity = .9 * wsum / (w.mine ? 4 : 1); } else sky.intensity = 0;
        const M2 = vpl.length; useV(bou, vpl[(n * 2) % M2], M2 / 2);
        if (L6 && n % L6 === 0) { const l = room.lamps[(n / L6 | 0) % lampN], d = lampDir(l, R2(n, 1), R2(n, 4)); aim(bouB, lampPos(l, d), d); bouB.color.setRGB(1.35, .98, .55); bouB.intensity = 4 * PHOTO_LAMP * L6 * lampN; }
        else if (n % 6 === 1 || n % 6 === 4) { const k = room.near[Math.floor(R2(n, 0) * room.near.length)]; aim(bouB, vec.set(k[0] + (R2(n, 1) - .5) * .2, H - .05, k[1] + (R2(n, 4) - .5) * .2).clone(), new THREE.Vector3(0, -1, 0)); bouB.color.setRGB(1.06, 1, .9); bouB.intensity = P.room * room.near.length * .04 * 3; }   // 천장 조명: 넓고 약하게
        else useV(bouB, vpl[(n * 2 + 1) % M2], M2 / 2 * 6 / (lampN ? 3 : 4));
      };
      // 여러 장을 to에 모아요. 휴대폰이 밀리지 않게 두 장마다 기다려요
      const dot = new Uint8Array(4), gather = async (cam, tmp, to, from, count, w, h, step, limit) => {
        const B = 32, part = new THREE.WebGLRenderTarget(w, h, { ...half, depthBuffer: false }); extraRT.push(part); renderer.setRenderTarget(part); renderer.clear(); renderer.setRenderTarget(to); renderer.clear(); let got = 0,   // 32장씩 먼저 모아야 작은 값이 사라지지 않아요
          flush = () => { add.uniforms.k.value = B / count; draw(add, part.texture, to); renderer.setRenderTarget(part); renderer.clear(); }, rest = performance.now();
        for (let n = 0; n < count; n++) {
          lights(from + n); cam.setViewOffset(w, h, R2(n, 2) - .5, R2(n, 0) - .5, w, h);
          if (RL.rlMirK.value.x > 0) { const a = R2(n, 4) * 6.2832, b = Math.sqrt(-Math.log(1 - R2(n, 3) * .97)) * .011; RL.rlMirK.value.z = Math.cos(a) * b; RL.rlMirK.value.w = Math.sin(a) * b * 1.6; }
          renderer.setRenderTarget(tmp); renderer.autoClear = true; renderer.render(scene, cam); renderer.autoClear = false; add.uniforms.k.value = 1 / B; draw(add, tmp.texture, part); got++; if (got % B === 0 || got === count) flush();
          if (n % 2) renderer.readRenderTargetPixels(tiny, 0, 0, 1, 1, dot);
          if (photoStop) throw new Error('photo stopped'); if (gl.isContextLost()) throw new Error('context lost');
          if (performance.now() - rest > 60) { step && step(got / count); await new Promise(r => setTimeout(r, 0)); rest = performance.now(); if (limit && rest - t0 > limit && (got >= 40 || (got >= 12 && rest - t0 > limit + 8000))) break; }
        }
        if (got % B && got < count) flush(); cam.clearViewOffset(); part.dispose(); return got;
      };
      const read = tex => { draw(meter, tex, tiny); const px = new Uint8Array(64 * 48 * 4); renderer.readRenderTargetPixels(tiny, 0, 0, 64, 48, px); const l = []; for (let i = 0; i < px.length; i += 4) l.push(((px[i] / 255) ** 2 * .2126 + (px[i + 1] / 255) ** 2 * .7152 + (px[i + 2] / 255) ** 2 * .0722) * 4); l.sort((a, b) => a - b); return { px, l, mid: l[Math.floor(l.length * .55)] }; };
      // 1) 작게 먼저 찍어 밝기를 재고, 창밖 밝기와 방이 비칠 그림을 준비해요
      const sw = 512, shh = 384, a1 = new THREE.WebGLRenderTarget(sw, shh, half), a2 = new THREE.WebGLRenderTarget(sw, shh, { ...half, depthBuffer: false }); sizes[0] = a1; sizes[1] = a2; extraRT.push(a1, a2);
      dm.color.setScalar(.2); await gather(camera, a1, a2, 0, P.pilot, sw, shh, say(.12, .15)); const m1 = read(a2.texture).mid; if (!(m1 > 1e-5)) return null; const ex0 = P.key / m1; dm.color.setRGB(3.1 / ex0, 2.95 / ex0, 2.7 / ex0); if (swap) swap.glow(.62 / ex0, 1.5 / ex0);
      const spots = [sun, sky, bou, bouB]; spots.forEach(l => { l.visible = false; }); hemi.visible = true; hemi.color.set(0xffffff); hemi.groundColor.set(0xe8d8c4); hemi.intensity = 1; renderer.setRenderTarget(a2); renderer.autoClear = true; renderer.render(scene, camera); renderer.autoClear = false; hemi.intensity = m1 / Math.max(1e-4, read(a2.texture).mid);
      cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }); renderer.autoClear = true; const cc = new THREE.CubeCamera(.1, 40, cube); cc.position.set(focus.x, 1.2, focus.z).lerp(vec.set(camera.position.x, 1.2, camera.position.z), .3); scene.add(cc); cc.update(renderer, scene); scene.remove(cc); const pm = new THREE.PMREMGenerator(renderer); envRT = pm.fromCubemap(cube.texture); pm.dispose(); scene.environment = envRT.texture; hemi.intensity *= ceil.visible ? .16 : .4; spots.forEach(l => { l.visible = true; });   // 구석이 까맣게 죽지 않게 아주 약한 바탕 빛
      // 2) 바닥에 비칠 방: 바닥 아래에서 올려다본 거울 시점으로 찍어요
      const mw = W >> 1, mh = D >> 1, b1 = new THREE.WebGLRenderTarget(mw, mh, half); mir = new THREE.WebGLRenderTarget(mw, mh, { ...half, depthBuffer: false }); extraRT.push(b1);
      const mc = camera.clone(), f = camera.getWorldDirection(new THREE.Vector3()); mc.position.y *= -1; mc.up.set(0, -1, 0); mc.up.set(0, 1, 0); mc.lookAt(mc.position.x + f.x, mc.position.y - f.y, mc.position.z + f.z); mc.updateMatrixWorld(); mc.updateProjectionMatrix();
      floor.visible = false; renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -.004)]; await gather(mc, b1, mir, 7, P.mirror, mw, mh, say(.15, .25)); floor.visible = true; renderer.clippingPlanes = old.clip;
      RL.rlMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse); RL.rlMir.value = mir.texture; RL.rlMirK.value.set(1, .85, 0, 0);
      // 3) 본 촬영. 몇 장 먼저 찍어 속도를 재고, 시간 안에 충분히 못 모을 기기면 크기를 줄여요
      if (!P.fixed) for (let i = photoStep; i < PHOTO_SIZES.length - 1; i++) { const q = performance.now(), n = 8; await gather(camera, one, sum, 3, n, W, D); const each = (performance.now() - q) / n; if ((P.maxMs - (performance.now() - t0)) / each > 650) break; [W, D] = photoFrame(...PHOTO_SIZES[i + 1]); one.setSize(W, D); sum.setSize(W, D); renderer.setSize(W, D, false); }
      done = await gather(camera, one, sum, 0, N, W, D, say(.25, 1), P.maxMs);
      if (done < N) { renderer.setRenderTarget(one); renderer.clear(); add.uniforms.k.value = N / done; draw(add, sum.texture, one); shotTex = one.texture; }   // 시간이 다 돼 덜 모았으면, 모은 만큼으로 밝기를 되돌려요
    } else {
    renderer.setSize(W, D, false); setLights(0);
    // 방 안을 한 번 둘러 찍어, 바닥과 유리·금속에 실제 방이 비치게 해요
    scene.environment = null; cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }); const cc = new THREE.CubeCamera(.1, 40, cube); cc.position.set(focus.x, 1.35, focus.z).lerp(vec.set(camera.position.x, 1.35, camera.position.z), .35);
    hemi.intensity = 1.6; scene.add(cc); cc.update(renderer, scene); scene.remove(cc); const pm = new THREE.PMREMGenerator(renderer); envRT = pm.fromCubemap(cube.texture); pm.dispose(); scene.environment = envRT.texture; hemi.intensity = PHOTO_PLAN.fill; RL.rlIbl.value = P.ibl;   // 방 사진에서 오는 빛은 그림자를 모르니, 가구 밑이 뜨지 않게 줄여요
    add.uniforms.k.value = 1 / N; renderer.setRenderTarget(sum); renderer.clear(); let rest = performance.now(); const dot = new Uint8Array(4);
    for (let n = 0; n < N; n++) {
      setLights(n + 1); camera.setViewOffset(W, D, R2(n, 2) - .5, R2(n, 0) - .5, W, D);
      renderer.setRenderTarget(one); renderer.autoClear = true; renderer.render(scene, camera);
      renderer.autoClear = false; draw(add, one.texture, sum); done = n + 1;
      if (gl.isContextLost()) return null;
      if (n % 2) renderer.readRenderTargetPixels(tiny, 0, 0, 1, 1, dot);   // 그래픽 장치가 일을 마칠 때까지 기다려, 휴대폰에서 일이 한꺼번에 쌓이지 않게
      if (photoStop) throw new Error('photo stopped');
      if (performance.now() - rest > 60) { onStep && onStep(done / N); await new Promise(r => setTimeout(r, 0)); rest = performance.now(); }
      if (performance.now() - t0 > P.maxMs && done >= 12) break;   // 느린 기기는 모인 만큼만 써요
    }
    }
    if (!shotTex) shotTex = sum.texture;
    // 밝기 자동 맞춤: 화면의 밝은 쪽 벽이 늘 비슷한 밝기로 나오게
    draw(meter, shotTex, tiny); const px = new Uint8Array(64 * 48 * 4); renderer.readRenderTargetPixels(tiny, 0, 0, 64, 48, px);
    const lum = []; for (let i = 0; i < px.length; i += 4) lum.push(((px[i] / 255) ** 2 * .2126 + (px[i + 1] / 255) ** 2 * .7152 + (px[i + 2] / 255) ** 2 * .0722) * 4); lum.sort((a, b) => a - b);
    const mid = lum[Math.floor(lum.length * .6)]; if (!(mid > 1e-4)) return null; last.uniforms.ex.value = Math.min(60, P.key / mid);
    // 흰 벽이 누렇게 뜨지 않게, 밝은 부분의 평균 색을 재서 따뜻함만 조금 남겨요
    const av = [0, 0, 0]; let c = 0; for (let i = 0; i < px.length; i += 4) { const v = [0, 1, 2].map(k => (px[i + k] / 255) ** 2 * 4), l = v[0] * .2126 + v[1] * .7152 + v[2] * .0722; if (l > mid * .7 && l < mid * 1.8) { v.forEach((q, k) => { av[k] += q; }); c++; } }
    if (c) { const want = real ? [1.03, 1, .935] : [1.07, 1, .885], g = av[1]; last.uniforms.wb.value.fromArray(want.map((q, k) => Math.min(1.7, Math.max(.6, ((q * g) / Math.max(av[k], 1e-4)) ** .8)))); }
    draw(last, shotTex, null); return { n: done, w: W, h: D, ex: last.uniforms.ex.value };
  } finally {
    if (swap) swap.restore();
    renderer.setRenderTarget(null); renderer.autoClear = old.auto; renderer.physicallyCorrectLights = old.phys; renderer.toneMapping = old.tone; renderer.setClearColor(old.cc, old.ca); camera.clearViewOffset();
    extra.forEach(l => { scene.remove(l); if (l.shadow && l.shadow.map) l.shadow.map.dispose(); if (l.dispose) l.dispose(); }); [hemi, sun2, lamp].forEach((l, i) => { l.visible = old.vis[i]; }); old.kids.forEach(l => { l.visible = true; });
    decals.slice().reverse().forEach(([o, m, c, a]) => { o.visible = true; m.color.setHex(c); m.opacity = a; }); M.wallTop.color.copy(old.top); scene.background = old.bg; scene.environment = old.env; RL.rlGrain.value = old.grain; RL.rlIbl.value = 1; M.tile.bumpScale = old.tileB; [M.glass.opacity, M.glass.envMapIntensity, M.glass.specularIntensity] = old.glass; M.wall.color.copy(old.wall); lightG.visible = old.lg; lightG.children.forEach((o, i) => { o.visible = old.roof[i]; }); ceil.castShadow = old.ceilSh;
    if (dome) { scene.remove(dome); dome.geometry.dispose(); dome.material.dispose(); } old.envI.forEach(([m, v]) => { m.envMapIntensity = v; }); [floorMat.roughness, floorMat.clearcoat] = old.fl; floorMat.color.copy(old.fl[2]); floor.visible = true; sun.visible = true; RL.rlReal.value = 0; RL.rlMirK.value.copy(old.mirK); RL.rlMir.value = null; renderer.clippingPlanes = old.clip;
    [one, sum, tiny, cube, envRT, mir, ...extraRT].forEach(x => x && x.dispose()); [add, meter, last].forEach(m => m.dispose()); quad.geometry.dispose();
  }
}
// 찍은 화면을 그림 파일로: 가운데에 옅은 미리쏙 로고만 넣고 띠나 다른 글은 넣지 않아요
async function photoSheet(shrink, real, src = cv) {
  const [OW, OH] = shrink ? photoFrame(PHOTO_PLAN.outW, PHOTO_PLAN.outH) : [src.width, src.height], c = document.createElement('canvas'), g = c.getContext('2d'); c.width = OW; c.height = OH;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, src.width, src.height, 0, 0, OW, OH);
  const px = Math.round(Math.min(OW * .075, OH * .1));
  g.shadowColor = 'rgba(40,30,20,.5)'; g.shadowBlur = px * .16; MJLogo(g, OW / 2, OH / 2, px, 'rgba(255,255,255,.4)');
  const blob = await new Promise(q => real ? c.toBlob(q, 'image/jpeg', .95) : c.toBlob(q, 'image/png')); if (!blob) throw new Error('photo blob');
  return { c, blob };
}
// 전체보기·미니어처·벽 낮추기 사진: 화면과 같은 빛으로 조금씩 어긋나게 여러 장 그려 평균 내요. real이면 정밀 모델을 끼우고 해를 조금씩 옮겨 그림자를 부드럽게 해요
async function screenPhoto(onStep, real) {
  const t0 = performance.now(), hidden = [], hide = o => { if (o && o.visible) { hidden.push(o); o.visible = false; } }, pr = renderer.getPixelRatio(), sp = sun.position.clone(), oak = RL.rlOak.value, soft = doll && mode === 'ov' && !low && still.on, N = real ? 160 : soft ? 48 : 16, trash = []; let swap = null, done = 0;
  photoBusy = true;
  try {
    [labels, dimG, mGroup].forEach(hide); scene.traverse(o => { if (o.userData && (o.userData.swing || o.userData.ring) || o.isLine || o.isLineSegments) hide(o); });
    if (real) { if (await photoKit().catch(e => { console.warn(e); return false; })) { const pan = []; upper.traverseVisible(o => { if (o.userData.sheer) pan.push(o); }); swap = MJPhoto.swap([furnG, dollG, propG], pan); swap.glow(.1, 1); RL.rlOak.value = kitTex('oak', 1); } if (photoStop) throw new Error('photo stopped'); }
    const [W, D] = photoFrame(...(real ? [2400, 1600] : [PHOTO_PLAN.outW, PHOTO_PLAN.outH])), gl = renderer.getContext();
    camera.clearViewOffset(); camera.aspect = view.clientWidth / view.clientHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(1); renderer.setSize(W, D, false);
    const many = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'));
    if (!many) { renderer.render(scene, camera); done = 1; }
    else {
      const B = 16, half = { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false }, sum = new THREE.WebGLRenderTarget(W, D, half), part = new THREE.WebGLRenderTarget(W, D, half), tex = new THREE.FramebufferTexture(W, D, THREE.RGBAFormat), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
      const mk = (frag, more) => new THREE.ShaderMaterial({ vertexShader: PHOTO_VERT, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float k; void main() { gl_FragColor = vec4(' + frag + ', 1.); }', uniforms: { t: { value: null }, k: { value: 1 / N } }, depthTest: false, depthWrite: false, toneMapped: false, ...more });
      const add = mk('texture2D(t, vUv).rgb * k', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }), put = mk('texture2D(t, vUv).rgb'), at = new THREE.Vector2(), auto = renderer.autoClear;
      trash.push(sum, part, tex, quad.geometry, add, put); const draw = (m, t, to) => { quad.material = m; m.uniforms.t.value = t; renderer.setRenderTarget(to); renderer.autoClear = false; renderer.render(quad, flat); renderer.autoClear = auto; };
      const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); const wipe = t => { renderer.setRenderTarget(t); renderer.setClearColor(0, 1); renderer.clear(); renderer.setClearColor(cc, ca); }; wipe(sum); wipe(part); let rest = performance.now();
      try {
        if (soft) skyShadow(true);   // 전체 보기 사진은 화면이 멈췄을 때와 같은 부드러운 그늘로
        for (let n = 0; n < N; n++) {
          const q = k => (.5 + n * [.8191725134, .6710436067, .5497004779, .4502995221][k]) % 1; if (!soft) camera.setViewOffset(W, D, q(0) - .5, q(1) - .5, W, D);
          if (real && !soft) { const a = q(2) * 6.2832, b = Math.sqrt(q(3)) * .3; sun.position.set(sp.x + Math.cos(a) * b, sp.y + Math.sin(a) * b * .4, sp.z + Math.sin(a) * b); }
          renderer.setRenderTarget(null); if (soft) still.shade(n, W, D, 1, () => renderer.render(scene, camera)); else renderer.render(scene, camera); renderer.copyFramebufferToTexture(at, tex); add.uniforms.k.value = 1 / B; draw(add, tex, part); done = n + 1; if (done % B === 0) { add.uniforms.k.value = B / N; draw(add, part.texture, sum); wipe(part); }   // 조금씩 모아야 색이 틀어지지 않아요
         
          if (n % 2) renderer.readRenderTargetPixels(sum, 0, 0, 1, 1, new Uint16Array(4)); if (photoStop) throw new Error('photo stopped'); if (gl.isContextLost()) throw new Error('context lost');
          if (performance.now() - rest > 60) { onStep && onStep(done / N); await new Promise(r => setTimeout(r, 0)); rest = performance.now(); if (real && rest - t0 > PHOTO_REAL.maxMs && done >= B && done % B === 0) break; }
        }
        put.uniforms.k.value = 1; if (done < N) put.fragmentShader = put.fragmentShader.replace('texture2D(t, vUv).rgb', `texture2D(t, vUv).rgb * ${(N / done).toFixed(6)}`); draw(put, sum.texture, null);
      } finally { renderer.setRenderTarget(null); renderer.autoClear = auto; }
    }
    const { c, blob } = await photoSheet(false, real);
    return { canvas: c, blob, width: c.width, height: c.height, ms: Math.round(performance.now() - t0), passes: done, real: !!(real && many) };
  } finally {
    if (soft) skyShadow(false); if (swap) swap.restore(); RL.rlOak.value = oak; sun.position.copy(sp); hidden.forEach(o => { o.visible = true; }); trash.forEach(x => x.dispose()); camera.clearViewOffset(); renderer.setPixelRatio(pr);
    const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); viewShift(); photoBusy = false;
  }
}
// ---------- 고화질 변환: 빛 길을 실제처럼 계산하는 사진 (js/photo-trace.js) ----------
// 가구·벽·색은 화면에 보이는 그대로 쓰고, 빛만 처음부터 다시 계산해요: 창으로 드는 하늘빛과 햇살, 켜진 등, 벽·바닥에 튕긴 빛, 마루에 비친 창.
async function tracePhoto(onStep, onTile) {
  if (!renderer.capabilities.isWebGL2 || !stageReady) return null;
  if (!window.MJTrace) await loadScript('js/photo-trace.js?v=2'); const t0 = performance.now(), open = !ceil.visible, mini = doll && mode === 'ov', focus = new THREE.Vector3(P.x, 0, P.z), room = open ? { all: [], wins: [] } : photoRoom(focus); if (!room) return null;   // open: 천장을 걷고 내려다보는 전체 보기·벽 낮추기
  const hidden = [], hide = o => { if (o && o.visible) { hidden.push(o); o.visible = false; } }, w0 = view.clientWidth, h0 = view.clientHeight, pr = renderer.getPixelRatio(), old = { real: RL.rlReal.value, oak: RL.rlOak.value, grain: RL.rlGrain.value, wall: M.wall.color.clone(), st: SHELL.top.color.clone(), so: SHELL.out.color.clone(), bump: M.tile.bumpScale }, marks = []; let swap = null; photoBusy = true;
  try {
    [labels, dimG, mGroup, extG, ground].forEach(hide); scene.traverse(o => { if (o.userData && (o.userData.swing || o.userData.ring)) hide(o); });
    if (await photoKit().catch(e => { console.warn(e); return false; })) { const pan = []; upper.traverseVisible(o => { if (o.userData.sheer) pan.push(o); }); swap = MJPhoto.swap([furnG, dollG, propG], pan); } if (photoStop) throw new Error('photo stopped');
    lightMode(true); hide(lightG); RL.rlReal.value = 1; RL.rlOak.value = kitTex('oak', 1); RL.rlGrain.value = .3; M.mirror.userData.trace = 'mirror'; marks.push(M.mirror); curG.forEach(q => q && q.g && q.g.traverse(o => { if (o.isMesh && o.visible && o.material.side === THREE.DoubleSide) { o.material.userData.trace = o.material.transparent ? 'sheer' : 'leaf'; marks.push(o.material); } })); if (!open) M.wall.color.setRGB(.86, .825, .785); else if (mini && cozy()) { SHELL.top.color.setRGB(.50, .385, .315); SHELL.out.color.setRGB(.42, .33, .27); }   // 아늑한 집의 벽 윗면: 화면과 같은 따뜻한 베이지로
    const wins = room.all.map(w => ({ ...w })), day = room.wins.length > 0, big = room.wins.slice().sort((a, b) => b.area - a.area)[0], sd = sunDir.clone().normalize();   // 해는 화면에서 비추던 쪽 그대로. 그쪽에 창이 없는 방이면 이 방의 가장 큰 창 쪽에서
    if (big && !room.wins.some(w => w.mine && -(sd.x * w.nx + sd.z * w.nz) > .25)) sd.set(-big.nx - big.nz * .55, .62, -big.nz + big.nx * .55).normalize();
    const at = open ? orbit.target : camera.position, lit = bare && !own() ? [] : stageLamps.concat(furn.filter(f => FTYPES[f.type].m === 'lamp').map(lampAt)), near = lit.map(l => [l, Math.hypot(wx(l[0]) - at.x, wz(l[1]) - at.z)]).sort((a, b) => a[1] - b[1]).slice(0, open ? 16 : 8);
    const env = HIGH ? cityView() : await loadViewPhoto() || viewScene(), [W, D] = photoFrame(...PHOTO_TRACE.sizes[Math.min(photoStep, PHOTO_TRACE.sizes.length - 1)]), k = (r, g, b, v) => new THREE.Vector3(r * v, g * v, b * v);
    camera.clearViewOffset(); camera.aspect = w0 / h0; camera.updateProjectionMatrix(); renderer.setPixelRatio(1); const q = wins.filter(w => w.mine).length;
    const r = await MJTrace.shoot({ scene, camera, renderer, W, D, maxMs: Math.max(PHOTO_TRACE.maxMs * .4, PHOTO_TRACE.maxMs - (performance.now() - t0)), max: PHOTO_TRACE.max, min: PHOTO_TRACE.min, onStep, onTile, stop: () => photoStop, portals: wins, open, bg: scene.background && scene.background.isColor ? new THREE.Vector3(...scene.background.clone().convertLinearToSRGB().toArray()) : undefined, groundY: -.31, env, ceilY: open ? 99 : H - .05, ceil: k(1, .93, .84, q ? .075 : .45), sky: open ? [k(1, .97, .93, 1), k(1, .95, .88, .8), k(1, .95, .9, .5)] : [k(.72, .86, 1.08, 1), k(1, 1, 1, 1.15), k(.8, .82, .74, .42)], sun: { dir: sd, color: k(1, .86, .66, open ? PHOTO_TRACE.sunOpen : PHOTO_TRACE.sun), size: open ? .03 : .014 },
      lamps: near.map(([l]) => ({ x: wx(l[0]), y: l[6], z: wz(l[1]), size: .045, k: (open ? 1.5 : .34) * l[3], r: 1.3, g: .88 + .1 * l[4], b: .5 + .3 * l[4] })), floor: { tex: floorMat.map, rect: new THREE.Vector4(wx(fr[0]), wz(fr[1]), 1000 / (fr[2] - fr[0]), 1000 / (fr[3] - fr[1])) }, tile: MOB.matches ? 768 : 1024, ...(!open ? {} : cozy() ? { white: [1.6, 1, .72], key: .4, top: .68 } : { white: [1.3, 1, .8], key: .47, top: .76 }), ...PHOTO_TRACE.opt });   // 휴대폰은 칸을 작게 나눠 메모리를 아껴요
    if (!r) return null; const { c, blob } = await photoSheet(false, true, r.canvas); return { canvas: c, blob, width: c.width, height: c.height, ms: Math.round(performance.now() - t0), passes: r.n, real: true, info: r.info };
  } finally {
    if (swap) swap.restore(); RL.rlReal.value = old.real; RL.rlOak.value = old.oak; RL.rlGrain.value = old.grain; M.wall.color.copy(old.wall); SHELL.top.color.copy(old.st); SHELL.out.color.copy(old.so); marks.forEach(m => { delete m.userData.trace; }); hidden.forEach(o => { o.visible = true; }); lightMode();
    camera.clearViewOffset(); renderer.setPixelRatio(pr); const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); viewShift(); photoBusy = false;
  }
}
let photoPose = null;   // '사진 저장'을 누른 순간의 시점. 고화질 변환도 같은 자리에서 찍어요
async function makeRasterPhoto(onStep, real, onTile) {
  while (photoBusy) await new Promise(r => setTimeout(r, 50));   // 앞서 그만둔 사진이 정리될 때까지
  photoStop = false;
  const t0 = performance.now();
  if (photoPose) { camera.position.copy(photoPose.pos); camera.quaternion.copy(photoPose.quat); camera.updateMatrixWorld(); }
  if (real) {
    const f = photoFlag(); photoStep = Math.min(PHOTO_SIZES.length - 1, (f.step || 0) + (f.run ? 1 : 0)); photoFlag({ step: photoStep, run: 1 }); let r = null;   // run이 남아 있으면 지난번에 찍다가 화면이 꺼진 거예요
    try { r = await tracePhoto(onStep, onTile); } catch (e) { if (photoStop) { photoFlag({ step: photoStep }); throw e; } console.warn('photo trace', e); }
    photoFlag({ step: r ? photoStep : Math.min(PHOTO_SIZES.length - 1, photoStep + 1) }); if (r) return r;   // 안 되면 아래의 예전 방식으로 찍어요
  }
  if (mode === 'ov' || low) return screenPhoto(onStep, real);   // 전체보기·미니어처·벽 낮추기: 화면에 보이는 빛과 색 그대로
  const hidden = [];
  const hide = (o) => { if (o && o.visible) { hidden.push(o); o.visible = false; } };
  hide(labels); hide(dimG); hide(mGroup); hide(extG); hide(ground); // 예시 가구도 화면에 보이면 그대로 찍어요
  scene.traverse((o) => {
    if (o.userData && (o.userData.swing || o.userData.ring)) hide(o);
    if (o.isLine || o.isLineSegments || o.isSprite || o.isPoints) hide(o); // 윤곽선·이름표는 사진에서 빼요
  });
  const prev = {
    w: view.clientWidth, h: view.clientHeight, pr: renderer.getPixelRatio(),
    exposure: renderer.toneMappingExposure, shadowType: renderer.shadowMap.type,
    shadowSize: sun.shadow.mapSize.x, shadowRadius: sun.shadow.radius,
    shadowBias: sun.shadow.bias, shadowNormalBias: sun.shadow.normalBias,
    sunPos: sun.position.clone(), sunTarget: sun.target.position.clone(),
    sun: sun.intensity, sun2: sun2.intensity, hemi: hemi.intensity,
    hemiSky: hemi.color.getHex(), hemiGround: hemi.groundColor.getHex(),
    lamp: lamp.intensity, lampPos: lamp.position.clone(),
    camPos: camera.position.clone(), camQuat: camera.quaternion.clone(),
    fov: camera.fov, far: camera.far, aspect: camera.aspect, background: scene.background,
    environment: scene.environment,
    ceil: ceil.visible, upper: upper.visible, hung: hung.visible, doorG: doorG.visible,
    wallY: wallG.scale.y, tallY: tallG.scale.y,
    leaves: doorG.children.filter((o) => o.userData.leaf).map((o) => [o, o.visible]),
  };
  photoBusy = true; photoLook(true);
  const matState = [];
  const extraLights = [];
  try {
    // 시점·화각·보이는 벽과 천장은 화면 그대로 둬요
    scene.background = skyTex || new THREE.Color(0xdfe6ee);
    camera.aspect = prev.w / prev.h;
    camera.clearViewOffset(); camera.updateProjectionMatrix();

    // 환경 반사: 하늘 텍스처를 PMREM으로 바꿔 재질에 은은히 비치게 해요.
    try {
      if (!photoEnvRT) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        photoEnvRT = pmrem.fromEquirectangular(skyEnv);
        pmrem.dispose();
      }
      scene.environment = photoEnvRT.texture;
    } catch (e) { console.warn('photo env', e); }
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    scene.traverse((o) => {
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => {
        if (!m || matState.some((x) => x[0] === m)) return;
        matState.push([m, m.envMapIntensity, m.map && m.map.anisotropy, m.emissive && m.emissive.clone(), m.emissiveIntensity]);
        if (m.emissive && (m.emissive.getHex() === 0xd92d20 || m.emissive.getHex() === 0x3b82f6)) { m.emissive = new THREE.Color(0); m.emissiveIntensity = 0; } // 걸림·반짝임 표시는 사진에 넣지 않아요
        if ('envMapIntensity' in m) m.envMapIntensity = m === M.glass ? 1.1 : 0.25; m.needsUpdate = true; // 환경 반사를 새로 켜면 셰이더를 다시 만들어야 색이 안 틀어져요
        if (m.map) { m.map.anisotropy = maxAniso; }
      });
    });

    // 조명: 창 방향 햇빛(직접광) + 하늘/바닥 환경광 + 약한 천장·반사광.
    const focus = new THREE.Vector3(P.x, 0, P.z);   // 이용자가 서 있는 방을 기준으로 빛을 계산해요
    const win = windows.slice().sort((a, b) =>
      Math.max(b.rectMm[2] - b.rectMm[0], b.rectMm[3] - b.rectMm[1]) -
      Math.max(a.rectMm[2] - a.rectMm[0], a.rectMm[3] - a.rectMm[1]))[0];
    if (win) {
      const wc = new THREE.Vector3(wx((win.rectMm[0] + win.rectMm[2]) / 2), 1.6, wz((win.rectMm[1] + win.rectMm[3]) / 2));
      const outward = wc.clone().sub(new THREE.Vector3(0, 1.6, 0));
      if (outward.lengthSq() < 0.01) outward.set(-1, 0, 0.4);
      outward.normalize();
      sun.position.copy(wc).add(outward.multiplyScalar(7)).add(new THREE.Vector3(0, 5.5, 0));
    } else sun.position.set(-6, 8, 5);
    sun.target.position.copy(focus); sun.target.updateMatrixWorld();
    sun.intensity = 0.95; sun.color.set(0xffe7c4);
    sun2.intensity = 0.14; sun2.color.set(0xdcecf7);
    hemi.intensity = 0.45; hemi.color.set(0xfff6e8); hemi.groundColor.set(0xcbb59a);
    lamp.position.set(focus.x, Math.max(1.7, H - 0.35), focus.z); lamp.intensity = 0.18;
    const bounce = new THREE.DirectionalLight(0xffe9d2, 0.12);
    bounce.position.set(focus.x + 2, 0.4, focus.z + 3); bounce.target.position.copy(focus);
    scene.add(bounce, bounce.target); extraLights.push(bounce);

    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.shadow.mapSize.set(PHOTO_PLAN.shadow, PHOTO_PLAN.shadow);
    sun.shadow.radius = 10; sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.018;
    const sc2 = Math.max(FW, FD) / 2 + 1;
    Object.assign(sun.shadow.camera, { left: -sc2, right: sc2, top: sc2, bottom: -sc2, near: 0.5, far: 30 });
    sun.shadow.camera.updateProjectionMatrix();
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = PHOTO_PLAN.exposure;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setPixelRatio(1); scene.updateMatrixWorld(true);
    // 여러 장을 찍어 합치는 방식이 먼저예요. 기기가 못 버티면 예전처럼 한 장으로 찍어요.
    let many = null; if (real) { const f = photoFlag(); photoStep = Math.min(PHOTO_SIZES.length - 1, (f.step || 0) + (f.run ? 1 : 0)); photoFlag({ step: photoStep, run: 1 }); }   // run이 남아 있으면 지난번에 찍다가 화면이 꺼진 거예요
    try { if (real) many = await photoPasses(focus, onStep, true); } catch (e) { if (photoStop) throw e; console.warn('photo real', e); }
    finally { if (real) photoFlag({ step: many || photoStop ? photoStep : Math.min(PHOTO_SIZES.length - 1, photoStep + 1) }); }
    try { if (!many) { many = await photoPasses(focus, onStep); if (many) many.plain = true; } } catch (e) { if (photoStop) throw e; console.warn('photo passes', e); }
    if (!many) {
      renderer.setSize(...photoFrame(PHOTO_PLAN.renderW, PHOTO_PLAN.renderH), false);
      renderer.render(scene, camera);
      renderer.render(scene, camera); // 그림자·텍스처가 준비된 두 번째 프레임을 찍어요
    }

    const { c, blob } = await photoSheet(!many, real);
    return { canvas: c, blob, width: c.width, height: c.height, ms: Math.round(performance.now() - t0), passes: many ? many.n : 1, real: !!(real && many && !many.plain) };
  } finally {
    photoBusy = false;
    extraLights.forEach((l) => { scene.remove(l); scene.remove(l.target); });
    matState.forEach(([m, envI, aniso, em, ei]) => {
      if ('envMapIntensity' in m) m.envMapIntensity = envI;
      if (m.map && aniso != null) m.map.anisotropy = aniso;
      if (em) { m.emissive = em; m.emissiveIntensity = ei; }
      m.needsUpdate = true;
    });
    photoLook(false);
    hidden.forEach((o) => { o.visible = true; });
    ceil.visible = prev.ceil; upper.visible = prev.upper; hung.visible = prev.hung;
    doorG.visible = prev.doorG; wallG.scale.y = prev.wallY; tallG.scale.y = prev.tallY;
    prev.leaves.forEach(([o, v]) => { o.visible = v; });
    scene.background = prev.background; scene.environment = prev.environment;
    camera.position.copy(prev.camPos); camera.quaternion.copy(prev.camQuat);
    camera.fov = prev.fov; camera.far = prev.far; camera.aspect = prev.aspect; camera.updateProjectionMatrix();
    sun.position.copy(prev.sunPos); sun.target.position.copy(prev.sunTarget); sun.target.updateMatrixWorld();
    sun.intensity = prev.sun; sun2.intensity = prev.sun2; hemi.intensity = prev.hemi;
    hemi.color.setHex(prev.hemiSky); hemi.groundColor.setHex(prev.hemiGround);
    lamp.intensity = prev.lamp; lamp.position.copy(prev.lampPos);
    renderer.toneMappingExposure = prev.exposure; renderer.shadowMap.type = prev.shadowType;
    sun.shadow.mapSize.set(prev.shadowSize, prev.shadowSize);
    sun.shadow.radius = prev.shadowRadius; sun.shadow.bias = prev.shadowBias; sun.shadow.normalBias = prev.shadowNormalBias;
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.setPixelRatio(prev.pr); renderer.setSize(prev.w, prev.h, false);
    if (view.clientWidth !== prev.w || view.clientHeight !== prev.h) { prev.w = view.clientWidth; prev.h = view.clientHeight; renderer.setSize(prev.w, prev.h, false); }   // 찍는 동안 화면을 돌렸을 때
    camera.aspect = prev.w / prev.h; camera.updateProjectionMatrix(); viewShift();
  }
}
async function saveRasterPhoto() {
  if (typeof mjT === 'function') mjT('save_photo_raster');
  const btn = $('shotBtn'); btn.disabled = true;
  try {
    const photo = await makeRasterPhoto();
    lMsg(await shareOrDownload(photo.blob, safeName(house.name) + '.png', house.name));
  } catch (e) { console.warn(e); lMsg('사진을 만들지 못했어요. 다시 한 번 눌러 주세요.'); }
  finally { btn.disabled = false; }
}
// 예전 이름으로 부르는 폴백 경로도 이제 고품질 래스터 사진을 써요.
const savePhotoFast = saveRasterPhoto;
let photoOverlay = null, photoUrl = null;
function closePhoto() {
  photoStop = true; photoPose = null;
  if (photoOverlay) { photoOverlay.remove(); photoOverlay = null; }
  if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
}
// 휴대폰은 아래 시트가 화면을 가리니, 시트를 내리고 전체 화면으로 구도를 맞춘 뒤 찍어요. PC는 보이는 그대로 바로 찍어요
let frameBar = null;
function closeFrame() { if (frameBar) { frameBar.remove(); frameBar = null; } }
function openPhoto() {
  if (!MOB.matches) return shootPhoto();
  sheetClose(); closeFrame(); const b = document.createElement('div'); frameBar = b; b.id = 'photoFrame'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', '사진 구도 맞추기');
  b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:55;background:#241d16;color:#fffaf1;padding:8px 12px calc(8px + env(safe-area-inset-bottom));display:flex;gap:8px;align-items:center;font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif';
  const bt = 'font:inherit;font-size:15px;font-weight:700;border-radius:12px;min-height:48px;padding:0 16px;cursor:pointer;white-space:nowrap;';
  b.innerHTML = `<span style="flex:1;font-size:13px;line-height:1.4">보이는 화면 그대로 찍혀요.<br>구도를 맞춰 주세요.</span><button type="button" id="frameNo" style="${bt}background:transparent;color:#fffaf1;border:1px solid #57493a">취소</button><button type="button" id="frameGo" style="${bt}background:#e8a04c;color:#2a1c0d;border:0">찍기</button>`;
  if (LAND.matches) {   // 가로로 들었을 때는 오른쪽 메뉴 자리에 세워, 찍히는 화면을 가리지 않게
    const w = Math.max(68, innerWidth - view.getBoundingClientRect().right); b.style.cssText += `;left:auto;top:0;width:${w}px;box-sizing:border-box;padding:8px 4px;flex-direction:column;justify-content:center;text-align:center`;
    b.querySelector('span').style.cssText = 'font-size:11px;line-height:1.35'; b.querySelector('span').innerHTML = '화면 그대로<br>찍혀요'; b.querySelectorAll('button').forEach(q => { q.style.padding = '0'; q.style.width = '100%'; });
  }
  document.body.appendChild(b); b.querySelector('#frameNo').onclick = closeFrame; b.querySelector('#frameGo').onclick = () => { closeFrame(); shootPhoto(); };
}
async function shootPhoto() {
  if (typeof mjT === 'function') mjT('save_photo');
  closePhoto(); closeRender(); photoPose = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
  const o = document.createElement('div'), [pw, ph] = photoFrame(1200, 800);
  o.className = 'pho'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', '사진 저장'); o.style.setProperty('--pr', (pw / ph).toFixed(4));
  o.innerHTML = '<div class="phostage"><div class="phopaper" id="photoPaper"><img id="photoImg" alt="사진 미리보기" hidden><canvas id="photoDev" aria-hidden="true" hidden></canvas>'
    + '<div class="lwlogo" id="photoLogo" aria-hidden="true"><span class="lwghost"></span><span class="lwfill"><i></i></span><span class="lwslot"></span><span class="lwsq"></span></div></div>'
    + '<div class="phowait" id="photoWait"><p class="phonow">사진을 인화중입니다</p><p class="phopct" id="photoPct" role="progressbar" aria-label="사진 인화" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">0%</p></div></div>'
    + '<div class="phobar"><h1>사진 저장</h1><p id="photoStatus" role="status" aria-live="polite">보고 있던 화면 그대로 찍어요. 이 기기 안에서만 만들어요.</p>'
    + '<div class="phobtns"><button type="button" id="photoSave" class="go" disabled>이 사진 저장하기</button><button type="button" id="photoPath" disabled>고화질 변환</button><button type="button" id="photoClose">닫기</button></div></div>';
  document.body.appendChild(o); photoOverlay = o;
  const el = q => o.querySelector(q), save = el('#photoSave'), more = el('#photoPath'), status = el('#photoStatus'); let shown = null, busy = false;
  el('#photoClose').onclick = closePhoto;
  // 인화 중: 종이 위로 사진이 떠오르고 %가 올라가요. 숫자는 실제로 끝낸 계산의 비율이에요 (뒤로 가지 않아요)
  let pct = 0, t0 = 0, said = ''; const tell = s => { if (s !== said) status.textContent = said = s; };
  const develop = k => { if (photoOverlay !== o) return; pct = Math.max(pct, Math.min(.99, k)); const n = Math.floor(pct * 100), p = el('#photoPct'); p.textContent = n + '%'; p.setAttribute('aria-valuenow', n); el('.lwfill i').style.transform = `translateY(${100 - n}%)`; o.style.setProperty('--dev', pct.toFixed(3)); };
  const begin = real => { pct = 0; said = ''; t0 = performance.now(); o.classList.add('dev'); o.classList.toggle('real', !!real); el('#photoWait').hidden = false; el('#photoLogo').hidden = !!real; develop(0); };
  const end = () => { o.classList.remove('dev', 'real'); el('#photoWait').hidden = true; el('#photoLogo').hidden = true; el('#photoDev').hidden = true; };
  const left = () => { const s = (performance.now() - t0) / 1000; if (pct < .15 || s < 6) return ''; const r = s / pct * (1 - pct); return r < 10 ? ' 거의 다 됐어요.' : r < 55 ? ` 약 ${Math.ceil(r / 10) * 10}초 남았어요.` : ` 약 ${Math.ceil(r / 60)}분 남았어요.`; };
  const show = photo => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    shown = photo; photoUrl = URL.createObjectURL(photo.blob); const img = el('#photoImg'); img.src = photoUrl; img.hidden = false; end();
    save.disabled = false; tell(`완성했어요. ${photo.width}×${photo.height} · ${(photo.ms / 1000).toFixed(1)}초 걸렸어요.${photo.real ? '' : ' 실제로 찍은 것 같은 사진은 고화질 변환을 눌러 주세요 (보통 1~2분).'}`);
  };
  save.onclick = async () => { save.disabled = true; lMsg(await shareOrDownload(shown.blob, safeName(house.name) + (/jpeg/.test(shown.blob.type) ? '.jpg' : '.png'), house.name)); save.disabled = false; };
  // 오래 걸리는 사진: 먼저 찍은 사진 위로 완성된 칸부터 차례로 바뀌어요. 다시 누르면 그만둬요
  const MORE = '고화질 변환';
  more.onclick = async () => {
    if (busy) { photoStop = true; more.disabled = true; return; }
    if (typeof mjT === 'function') mjT('save_photo_real');
    busy = true; more.textContent = '그만두기'; save.disabled = true; let lock = null, stopped = false;
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { }   // 찍는 동안 화면이 꺼지지 않게
    begin(true); tell('빛이 들어오는 길을 살펴보고 있어요. 보통 1~2분 걸려요. 이 화면을 켜 둔 채 기다려 주세요.');
    try {
      const photo = await makeRasterPhoto(k => { develop(k); const l = left(); if (l) tell('창으로 든 빛을 방 구석구석 비추고 있어요.' + l); }, true, c => { if (photoOverlay !== o) return; const d = el('#photoDev'), m = Math.min(1, 1400 / Math.max(c.width, c.height)), w = Math.round(c.width * m), h = Math.round(c.height * m); if (d.width !== w || d.height !== h) { d.width = w; d.height = h; } d.hidden = false; const x = d.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(c, 0, 0, w, h); });
      if (photoOverlay !== o) return;
      if (photo.real) { show(photo); more.textContent = MORE; }
      else { end(); tell('이 기기에서는 고화질 변환을 끝까지 하지 못했어요. 지금 보이는 사진은 저장할 수 있고, 다시 눌러 볼 수도 있어요.'); more.textContent = MORE; }
    } catch (e) {
      stopped = photoStop; if (!stopped) console.warn(e);
      if (photoOverlay === o) { end(); tell(stopped ? '그만뒀어요. 지금 보이는 사진은 저장할 수 있어요.' : '사진을 만들지 못했어요. 지금 보이는 사진은 저장할 수 있고, 다시 눌러 볼 수도 있어요.'); more.textContent = MORE; }
    } finally { busy = false; save.disabled = !shown; more.disabled = false; if (lock) lock.release().catch(() => { }); }
  };
  try {
    begin(false); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const photo = await makeRasterPhoto(develop);
    if (photoOverlay !== o) return;
    show(photo); more.disabled = false; save.focus();
  } catch (e) {
    if (photoStop) return; console.warn(e);
    if (photoOverlay === o) { end(); tell('사진을 만들지 못했어요. 닫고 다시 눌러 주세요.'); more.disabled = false; }
  }
}
// --- 예전 방식: 패스 트레이싱 분리 모듈 연결 (지금은 버튼에서 부르지 않아요) ---
// 사진 버튼을 누르면 같은 페이지 안에서 실사 렌더 모듈(three 0.163)을 바로 불러요.
// iframe·IndexedDB·postMessage 전달 단계가 없어 iOS에서 장면이 중간에 사라질 곳이 없어요.
// 가구 크기·배치는 장면 JSON 그대로라 정확도가 유지되고, AI 보정은 쓰지 않아요.
let renderOverlay = null, renderRun = 0;
function closeRender() {
  renderRun++;
  if (renderOverlay) { renderOverlay.remove(); renderOverlay = null; }
  if (window.__mirijipInlineRender) delete window.__mirijipInlineRender;
}
// 실사 렌더를 못 불러오면 캡처로 몰래 저장하지 않아요. 이유를 보여주고 사용자가 고르게 해요.
function renderFailedUI(msg, err) {
  closeRender();
  const o = document.createElement('div');
  o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', '실사 사진 안내');
  o.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(23,19,16,.92);color:#fffaf1;display:flex;align-items:center;justify-content:center;padding:20px';
  o.innerHTML = '<div style="max-width:420px;width:100%"><h2 style="font-size:19px;margin:0 0 8px">실사 사진을 불러오지 못했어요</h2>'
    + '<p style="font-size:14px;line-height:1.6;color:#cbbfa9;margin:0 0 16px"></p>'
    + '<div style="display:flex;flex-direction:column;gap:8px">'
    + '<button type="button" data-a="retry" style="min-height:52px;border:0;border-radius:12px;background:#e8a04c;color:#2a1c0d;font:inherit;font-weight:700;cursor:pointer">실사 사진 다시 시도하기</button>'
    + '<button type="button" data-a="fast" style="min-height:52px;border:1px solid #57493a;border-radius:12px;background:transparent;color:#fffaf1;font:inherit;cursor:pointer">기본 사진으로 저장하기</button>'
    + '<button type="button" data-a="close" style="min-height:52px;border:0;border-radius:12px;background:transparent;color:#cbbfa9;font:inherit;cursor:pointer">닫기</button></div></div>';
  o.querySelector('p').textContent = msg + ' 기본 사진은 고해상도 래스터로 바로 만들어요.' + (err ? ' 오류 정보: ' + (err.name || 'Error') + ' - ' + (err.message || String(err)) : '');
  o.addEventListener('click', (e) => {
    const a = e.target && e.target.dataset && e.target.dataset.a; if (!a) return;
    o.remove(); if (renderOverlay === o) renderOverlay = null;
    if (a === 'retry') openPathtrace(); else if (a === 'fast') saveRasterPhoto();
  });
  document.body.appendChild(o); renderOverlay = o;
  o.querySelector('[data-a="retry"]').focus();
}
function renderPayload(opts = {}) {
  // 사진에 나오면 안 되는 것(이름표·치수·측정·아바타·선택 테두리·문 열림 표시)을 잠깐 숨기고 복제해요.
  showAll(); // 1·3인칭에서 카메라를 가려 잠깐 숨긴 벽을 되돌려요 (안 그러면 벽이 빠진 사진이 돼요)
  const hidden = [];
  const hide = (o) => { if (o && o.visible) { hidden.push(o); o.visible = false; } };
  hide(labels); hide(dimG); hide(mGroup); hide(avatar); hide(extG); hide(ground); hide(dollG);
  Object.values(pets).forEach(hide);
  scene.traverse((o) => { if (o.userData && (o.userData.swing || o.userData.ring)) hide(o); });
  // 실사 사진은 전체보기(도면) 상태 그대로 찍지 않아요. 벽을 전체 높이로 되돌리고 천장·창틀·
  // 벽걸이·문짝까지 갖춘 실내 상태로 복제해요. 카메라는 렌더 쪽이 가구 중심 방 안 눈높이로 다시 잡아요.
  photoLook(true);
  const prevState = { ceil: ceil.visible, upper: upper.visible, hung: hung.visible, doorG: doorG.visible,
    wallY: wallG.scale.y, tallY: tallG.scale.y,
    leaves: doorG.children.filter((o) => o.userData.leaf).map((o) => [o, o.visible]) };
  ceil.visible = true; upper.visible = true; hung.visible = true; doorG.visible = doorsOn_;
  wallG.scale.y = 1; tallG.scale.y = 1;
  prevState.leaves.forEach(([o]) => { o.visible = doorsOn_; o.scale.y = 1; });
  // 가구 userData에는 서로를 가리키는 참조(furn<->가구 정보)와 이름표 텍스처가 들어 있어요.
  // 그대로 복제하면 순환 참조로 실패해 실사 렌더가 캡처로 떨어져요. 복제 동안만 비워 둬요.
  const savedUserData = [];
  scene.traverse((o) => {
    if (o.userData && Object.keys(o.userData).length) {
      savedUserData.push([o, o.userData]);
      const keep = {};
      if (o.userData.swing) keep.swing = true;
      if (o.userData.ring) keep.ring = true;
      if (o.userData.renderExclude) keep.renderExclude = true;
      o.userData = keep;
    }
  });
  let json;
  try {
    scene.updateMatrixWorld(true); // toJSON은 matrix를 쓰므로 위치·회전이 최신인지 보장해요
    const clone = scene.clone(true);
    clone.background = null; clone.environment = null;
    const drop = [];
    clone.traverse((o) => {
      if (o === clone) return;
      // 이름표·윤곽선·선택 테두리 같은 선/스프라이트는 사진에 없고, 렌더 쪽이 되읽지도 못해요.
      if (!o.visible || o.isLine || o.isLineSegments || o.isSprite || o.isPoints) { drop.push(o); return; }
      // 별 모양(ExtrudeGeometry)도 렌더 쪽이 되읽지 못해 같은 크기의 상자로 바꿔요.
      if (o.isMesh && o.geometry && o.geometry.type === 'ExtrudeGeometry') {
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox, sz = new THREE.Vector3(); bb.getSize(sz);
        const ctr = new THREE.Vector3(); bb.getCenter(ctr);
        o.geometry = new THREE.BoxGeometry(Math.max(sz.x, .01), Math.max(sz.y, .01), Math.max(sz.z, .01));
        o.geometry.translate(ctr.x, ctr.y, ctr.z);
      }
    });
    drop.forEach((o) => o.parent && o.parent.remove(o));
    json = clone.toJSON();
  } finally {
    savedUserData.forEach(([o, u]) => { o.userData = u; });
    hidden.forEach((o) => { o.visible = true; });
    photoLook(false);
    ceil.visible = prevState.ceil; upper.visible = prevState.upper; hung.visible = prevState.hung;
    doorG.visible = prevState.doorG; wallG.scale.y = prevState.wallY; tallG.scale.y = prevState.tallY;
    prevState.leaves.forEach(([o, v]) => { o.visible = v; }); doorShow();
  }
  // 같은 그림 텍스처가 dataURL로 중복돼 페이로드가 커지는 걸 막아요 (설비 윗면 등)
  if (Array.isArray(json.images) && Array.isArray(json.textures)) {
    const byUrl = new Map(), remap = new Map(), imgs = [];
    json.images.forEach((img) => {
      if (img && img.url && byUrl.has(img.url)) remap.set(img.uuid, byUrl.get(img.url));
      else { if (img && img.url) byUrl.set(img.url, img.uuid); imgs.push(img); }
    });
    json.textures.forEach((t) => { if (t && remap.has(t.image)) t.image = remap.get(t.image); });
    json.images = imgs;
  }
  if (opts.lite) {
    // 저장 공간/메모리가 부족한 기기용 가벼운 장면: 그림 텍스처(dataURL)만 빼고
    // 가구 크기·배치·색은 그대로 둬요. 실사 렌더 자체는 계속할 수 있어요.
    delete json.images; delete json.textures;
    (json.materials || []).forEach((m) => {
      if (!m) return;
      Object.keys(m).forEach((k) => { if (k === 'map' || /Map$/.test(k)) delete m[k]; });
    });
  }
  camera.updateMatrixWorld();
  const cur = serF(), L = getL().find((o) => o.items === cur);
  // toJSON 결과에 함수 같은 값이 섞이면 저장/복원이 실패해요.
  // JSON 왕복으로 순수 데이터만 남겨요.
  return JSON.parse(JSON.stringify({
    type: 'mirijip-render', v: 1, scene: json,
    camera: {
      position: camera.position.toArray(),
      quaternion: camera.quaternion.toArray(),
      fov: camera.fov,
      aspect: view.clientWidth / Math.max(1, view.clientHeight),
    },
    meta: {
      title: house.name + (L ? ' · ' + L.name : ''),
      furnitureCount: furn.length,
      mode,
      // 전체보기·3인칭에서는 지금 카메라(위에서 본 도면)를 쓰지 않고, 렌더 쪽이 가구 중심 방 안
      // 눈높이 1.5m 실내 사진 구도를 자동으로 잡아요. 1인칭은 이용자가 잡은 시점을 그대로 써요.
      autoPhoto: mode !== 'fp',
      ceilingM: H,
      geo: {
        bounds: fr.slice(),
        rooms: rooms.map((r) => ({ name: r.name, pos: r.posMm, rect: r.rectMm || null })),
        furniture: furn.map((f) => ({ type: f.type, x: f.x, y: f.y, w: f.w, d: f.d, h: f.h, ang: f.ang })),
        walls: walls.concat(tallRects()),
        windows: windows.map((w) => ({ rect: w.rectMm, sill: w.sillM || 0 })),
      },
    },
  }));
}
async function openPathtrace() {
  if (typeof mjT === 'function') mjT('save_photo_render');
  closeRender();
  let payload;
  try { payload = renderPayload(); }
  catch (err) { console.warn('renderPayload fail', err); renderFailedUI('지금 집 장면을 실사 렌더로 넘기지 못했어요.', err); return; }
  const run = ++renderRun;
  const o = document.createElement('div');
  o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', '실사 사진으로 저장하기');
  o.style.cssText = 'position:fixed;inset:0;z-index:60;background:#171310;color:#fffaf1;display:flex;flex-direction:column;font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif';
  o.innerHTML = '<div style="flex:1;display:flex;align-items:center;justify-content:center;padding:12px;min-height:0"><canvas id="renderCv" aria-label="실사 렌더 미리보기" style="max-width:100%;max-height:100%;border-radius:12px;background:#241d16"></canvas></div>'
    + '<div style="padding:14px 16px calc(16px + env(safe-area-inset-bottom));background:#241d16;border-top:1px solid #3a2f26">'
    + '<h1 style="font-size:17px;margin:0 0 4px">실사 사진으로 저장하기</h1>'
    + '<p style="margin:0 0 12px;font-size:13px;color:#cbbfa9;line-height:1.5">보조 방식이에요. 빛 반사를 오래 계산하지만 기기에 따라 노이즈가 생길 수 있어요. 최대 3분까지 걸리고 중간에 그만둘 수도 있어요.</p>'
    + '<div id="bar" hidden role="progressbar" aria-label="사진 만드는 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="height:10px;border-radius:99px;background:#171310;overflow:hidden;margin:12px 0 6px"><i id="barFill" style="display:block;height:100%;width:0%;background:#e8a04c;transition:width .3s"></i></div>'
    + '<p id="status" role="status" aria-live="polite" aria-atomic="true" style="font-size:13px;color:#cbbfa9;min-height:20px;margin:0">실사 렌더를 불러오는 중이에요…</p>'
    + '<p id="diag" style="font-size:12px;color:#ffb4a2;min-height:16px;margin:2px 0 0;word-break:break-word"></p>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
    + '<button type="button" id="startBtn" disabled style="font:inherit;font-size:15px;font-weight:700;border:0;border-radius:12px;padding:12px 16px;min-height:48px;cursor:pointer;background:#e8a04c;color:#2a1c0d;flex:1 1 160px">사진 만들기</button>'
    + '<button type="button" id="saveBtn" hidden style="font:inherit;font-size:15px;font-weight:700;border-radius:12px;padding:12px 16px;min-height:48px;cursor:pointer;background:transparent;color:#fffaf1;border:1px solid #57493a">이 사진 저장하기</button>'
    + '<button type="button" id="cancelBtn" hidden style="font:inherit;font-size:15px;font-weight:700;border-radius:12px;padding:12px 16px;min-height:48px;cursor:pointer;background:transparent;color:#fffaf1;border:1px solid #57493a">그만두기</button>'
    + '<button type="button" id="fastBtn" style="font:inherit;font-size:15px;font-weight:700;border-radius:12px;padding:12px 16px;min-height:48px;cursor:pointer;background:transparent;color:#fffaf1;border:1px solid #57493a">기본 사진으로 저장</button>'
    + '<button type="button" id="closeBtn" style="font:inherit;font-size:15px;font-weight:700;border-radius:12px;padding:12px 16px;min-height:48px;cursor:pointer;background:transparent;color:#fffaf1;border:1px solid #57493a">닫기</button>'
    + '</div></div>';
  document.body.appendChild(o); renderOverlay = o;
  const statusEl = o.querySelector('#status'), diagEl = o.querySelector('#diag');
  // 모듈(CDN)이 아직 안 왔어도 닫기·빠른 캡처는 바로 눌려요. 모듈이 뜨면 render.js가 덮어써요.
  o.querySelector('#closeBtn').onclick = () => closeRender();
  o.querySelector('#fastBtn').onclick = () => { closeRender(); saveRasterPhoto(); };
  window.__mirijipInlineRender = {
    payload, run,
    onAction: (msg) => {
      if (run !== renderRun) return;
      if (msg.type === 'mirijip-render-closed') closeRender();
      else if (msg.type === 'mirijip-render-fallback') { closeRender(); saveRasterPhoto(); }
    },
  };
  const bootTimer = setTimeout(() => {
    if (run === renderRun && window.__renderBootedRun !== run) {
      statusEl.textContent = '실사 렌더 파일이 아직 안 왔어요. 인터넷 연결을 확인하거나 기본 사진으로 저장해 주세요.';
      diagEl.textContent = '오류 정보: 렌더 모듈 로딩 20초 초과 (CDN 또는 브라우저 모듈 지원 문제일 수 있어요)';
    }
  }, 20000);
  try {
    // 닫았다 다시 열어도 모듈이 새로 뜨게 실행 번호를 붙여요(장면은 메모리로 직접 전달).
    await import(new URL('js/render.js?v=20261218-render12&run=' + run, location.href).href);
    clearTimeout(bootTimer);
  } catch (err) {
    clearTimeout(bootTimer);
    console.warn('render module load fail', err);
    if (run === renderRun) {
      statusEl.textContent = '빛 반사 렌더를 불러오지 못했어요. 기본 사진으로 저장하거나 닫아 주세요.';
      diagEl.textContent = '오류 정보: ' + (err && err.name || 'Error') + ' - ' + (err && err.message || String(err));
    }
  }
}
$('shotBtn').onclick = openPhoto;

// 내 집 파일로 보관: 집·바닥 그림·지금 배치·저장한 배치를 파일 하나로 (js/store.js MirijipFile). 첫 화면 '보관한 파일 열기'로 다시 열어요
$('keepBtn').onclick = async () => {
  const btn = $('keepBtn'), msg = $('keepMsg'); btn.disabled = true; msg.className = 'fwarn ok'; msg.textContent = '파일을 만드는 중이에요…';
  if (typeof mjT === 'function') mjT('house_keep', { n: furn.length });
  try {
    const image = await (await fetch(floorUrl)).blob(), h = JSON.parse(JSON.stringify(house0));
    const t = await MirijipFile.send(await MirijipFile.make({ house: h, image, key: KEY, current: serF(), fxOff }), MirijipFile.name(house.name));
    msg.textContent = t && t + ' 드라이브나 카카오톡 나에게 보내기에 넣어 두면 다른 기기에서도 열 수 있어요.';
  } catch (e) { console.warn(e); msg.textContent = '파일을 만들지 못했어요. 크롬이나 사파리에서 다시 해 주세요.'; }
  btn.disabled = false;
};

// 보관한 파일 열기: 지금 집은 그대로 두고, 파일 속 집을 새 집으로 저장해 바로 열어요
$('openBtn').onclick = () => $('openFile').click();
$('openFile').addEventListener('change', async e => {
  const f = e.target.files[0], msg = $('keepMsg'); if (!f) return;
  msg.className = 'fwarn ok'; msg.textContent = '파일을 여는 중이에요…';
  if (typeof mjT === 'function') mjT('house_open', { from: 'viewer' });
  try { location.href = 'viewer.html?local=' + encodeURIComponent(await MirijipFile.open(f)); }
  catch (err) { msg.className = 'fwarn'; msg.textContent = MirijipFile.why(err); }
  e.target.value = '';
});

$('sendBtn').onclick = async () => {
  if (typeof mjT === 'function') mjT('share_link', { n: furn.length });
  // 링크 하나에 집 구조와 지금 가구 배치를 담아요. 받은 사람은 링크만 누르면 바로 3D로 봐요
  const btn = $('sendBtn'); btn.disabled = true;
  try {
    const cur = serF(), L = getL().find(o => o.items === cur), payload = {};
    if (L) payload.n = L.name;
    payload.f = JSON.parse(cur).filter(o => !o.off).map(o => o.bare || o.sty ? o : { ...o, x: Math.round(o.x), y: Math.round(o.y), ang: Math.round(o.ang * 100) / 100 });   // 1mm보다 작은 자리는 링크만 길게 해요
    if (fxOff.length) payload.fx = fxOff;
    const mine = localId || (shared && shared.h);
    if (mine) { const h = JSON.parse(JSON.stringify(house)); if (h.floor) delete h.floor.cropPx; delete h.check; delete h.guessArea; h.rooms.forEach(r => delete r.check); payload.h = h; }
    // 소수점이 긴 숫자(0.7400000000000001 같은 높이)는 링크에 담을 수 없어서 셋째 자리까지만 남겨요
    const code = MirissokLink.pack(JSON.parse(JSON.stringify(payload), (k, v) => typeof v === 'number' ? +v.toFixed(3) : v)), reg = /^samples\/([\w/-]+)$/.exec(base);
    // ?s=는 링크마다 다른 짧은 표시예요(집 정보 아님). 주소가 달라야 저장된 예전 화면이나 보던 집이 남지 않고 새로 열려요
    const url = location.origin + location.pathname + '?s=' + hashStr(code).slice(0, 4) + (mine || reg ? '' : '&house=' + encodeURIComponent(base).replace(/%2F/g, '/')) + '#s=' + (!mine && reg ? reg[1] + '.' : '') + code;
    const out = $('linkOut'); out.value = url; out.hidden = false;   // 복사가 막혀도 링크는 늘 보여줘요
    let done = false;
    if (!kakaoOn && navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: house.name + ' 미리쏙', url }); done = true; } catch (e) { if (e.name === 'AbortError') { btn.disabled = false; return; } } }
    if (!done) {
      // 카카오톡 안 브라우저처럼 복사가 막힌 곳: 예전 방식으로 한 번 더 해보고, 그래도 안 되면 직접 복사하게 안내해요
      let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch (e) { out.focus(); out.select(); out.setSelectionRange(0, url.length); try { ok = document.execCommand('copy'); } catch (e2) { } }
      if (!ok) { lMsg('이 브라우저에서는 자동 복사가 막혀 있어요. 위 칸의 링크를 길게 눌러 (컴퓨터는 Ctrl+C) 복사한 뒤 붙여넣어 보내세요.'); btn.disabled = false; return; }
    }
    lMsg((done ? '보내기 창을 열었어요.' : kakaoOn ? '링크를 복사했어요. 카카오톡 대화방이나 문자에 붙여넣어 보내세요.' : '링크를 복사했어요. 카톡이나 문자에 붙여넣어 보내세요.') + ' 받은 사람은 링크를 누르면 바로 3D로 보고, 가구도 옮겨볼 수 있어요.');
  } catch (e) { lMsg('링크를 만들지 못했어요. 최신 크롬·사파리에서 다시 해 주세요.'); }
  btn.disabled = false;
};

// ---------- 카카오톡 공유 자리 (설정값 kakaoShare, js/config.js) ----------
// 켜면 버튼을 한국 메신저 공유 화면에 익숙한 순서로 둥근 아이콘 줄로 바꿔요: 카카오톡 → 링크 복사 → 사진 저장.
// 링크(카카오톡·링크 복사)는 받은 사람이 3D로 바로 열고, 사진은 지금 화면 그림 한 장이라는 걸 줄 아래에 적어요.
// 꺼져 있으면 아무것도 바꾸지 않아요(예전 화면 그대로).
function kakaoSlot() {
  const send = $('sendBtn'), shot = $('shotBtn'), row = send.parentElement, tip = row.previousElementSibling;
  const bar = document.createElement('div'); bar.className = 'sharebar'; bar.id = 'shareBar';
  const kk = document.createElement('button'); kk.type = 'button'; kk.id = 'kakaoBtn';
  const ico = (cls, svg) => `<span class="si ${cls}" aria-hidden="true">${svg}</span>`;
  kk.innerHTML = ico('kakao', '<svg viewBox="0 0 24 24" width="26" height="26"><path fill="#191600" d="M12 4C7 4 3 7.1 3 11c0 2.5 1.7 4.7 4.2 6l-.9 3.3c-.1.3.2.5.5.4l3.9-2.6c.4 0 .8.1 1.3.1 5 0 9-3.1 9-7s-4-7.2-9-7.2z"/></svg>') + '<span class="sl">카카오톡</span>';
  send.className = shot.className = '';
  send.innerHTML = ico('link', '🔗') + '<span class="sl">링크 복사</span>';
  shot.innerHTML = ico('photo', '📷') + '<span class="sl">사진 저장</span>';
  bar.append(kk, send, shot);
  const h = document.createElement('p'); h.className = 'sharehead'; h.textContent = '친구·가족에게 보내기';
  const sub = document.createElement('p'); sub.className = 'ftip sharesub';
  sub.innerHTML = '<span><b>카카오톡·링크 복사</b>: 받은 사람이 링크를 누르면 지금 배치 그대로 3D로 열고 가구도 옮겨봐요.</span><span><b>사진 저장</b>: 보고 있는 화면 그대로 크고 선명한 사진으로 저장해요.</span>';
  if (tip && tip.classList.contains('ftip')) tip.remove();
  row.replaceWith(h, bar, sub);
  kk.onclick = () => {
    if (typeof mjT === 'function') mjT('share_kakao_slot');   // 실제 연동 전, 얼마나 누르는지 보려고 남겨요
    lMsg('카카오톡으로 바로 보내기는 준비 중이에요. 지금은 링크 복사를 누른 뒤 카카오톡 대화방에 붙여넣어 보내 주세요.');
  };
}
if (kakaoOn) kakaoSlot();

let tallView = null;
new ResizeObserver(() => {
  view.safeL = parseFloat(getComputedStyle(view).getPropertyValue('--sl')) || 0;   // 가로로 든 아이폰의 카메라 자리(노치) 폭
  if (photoBusy) return;   // 사진을 찍는 중이면 끝난 뒤에 맞춰요
  const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix(); viewShift();
  const tall = h > w; if (tallView !== null && tall !== tallView && coarse && mode === 'ov' && !cardH) touched = false; tallView = tall;   // 휴대폰을 돌리면 집이 다시 화면에 꼭 맞게
  if (!touched && mode === 'ov') { fitOverview(); const cam = (params.get('cam') || '').split(',').map(Number); if (cam.length === 6 && cam.every(isFinite)) { camera.position.set(cam[0], cam[1], cam[2]); orbit.target.set(cam[3], cam[4], cam[5]); orbit.update(); touched = true; } }
}).observe(view);

// ---------- 좁은 통로 안내 (규칙은 js/walk.js) ----------
const walkS = {}; let walkT = 0;
// 좁은 곳에서는 천천히, 아주 좁으면 몸을 옆으로 돌려서(turn 0~1) 걸어요
function paceNow(dt) {
  const w = Math.min(walkS.here || 2000, walkS.path ? walkS.path.w : 2000), on = w < WALK.TURN ? 1 : 0; walkS.turn = (walkS.turn || 0) + (on - (walkS.turn || 0)) * Math.min(1, dt * (on ? 9 : 6)); if (!on && walkS.turn < .01) walkS.turn = 0;
  const want = on ? .42 : w < WALK.EASY ? .72 : 1; walkS.pace = (walkS.pace || 1) + (want - (walkS.pace || 1)) * Math.min(1, dt * 8); return walkS.pace;
}
const PASS = { ok: ['#2f9e44', '편하게 지나가요', ''], snug: ['#f08c00', '살짝 불편해요', '조금 좁지만 그대로 지나가요'], side: ['#f08c00', '살짝 불편해요', '몸을 옆으로 돌려 지나가요'], no: ['#e03131', '지나가기 힘들어요', '가구를 조금 옮겨 보세요'] };
// 가구에 막혀 덜 열리는 문 앞에 서면 어디까지 열리는지, 지나갈 폭이 얼마인지 알려줘요
function doorGap(X, Y) {
  if (!doorsOn_) return null; let sw = null, bd = 1100; swings.forEach(w => { const d = Math.hypot((w.r[0] + w.r[2]) / 2 - X, (w.r[1] + w.r[3]) / 2 - Y); if (w.max < 75 && d < bd) { bd = d; sw = w; } }); if (!sw) return null;
  const t = sw.max * Math.PI / 180, k = sw.R * Math.cos(t), w = doorW(sw);
  return { w, lv: WALK.level(w), a: [sw.hinge[0] + sw.u[0] * sw.R, sw.hinge[1] + sw.u[1] * sw.R], b: [sw.hinge[0] + k * (Math.cos(t) * sw.u[0] + Math.sin(t) * sw.nv[0]), sw.hinge[1] + k * (Math.cos(t) * sw.u[1] + Math.sin(t) * sw.nv[1])], sub: sw.max < 8 ? '문이 안 열려요' : `문이 ${Math.round(sw.max / 5) * 5}°까지만 열려요` };
}
let passEl = null, passG = null, passK = '';
function passShow(g) {
  if (mode === 'ov' || photoBusy) g = null; const k = g ? [g.sub || '', g.lv, g.w / 10 | 0, g.a[0] | 0, g.a[1] | 0].join() : ''; if (k === passK) return; passK = k;
  if (!passEl) { if (!g) return; passEl = document.createElement('div'); passEl.id = 'passTip'; passEl.className = 'passtip'; passEl.setAttribute('role', 'status'); view.appendChild(passEl);
    passG = new THREE.Group(); const m = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: .92, depthTest: false, depthWrite: false, toneMapped: false }); for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m()); o.renderOrder = 40; passG.add(o); } scene.add(passG); }
  passEl.hidden = !g; passG.visible = !!g; if (!g) return;
  const [c, t, sub0] = PASS[g.lv], sub = g.sub || sub0, cm = Math.floor(g.w / 10 + .05); passEl.dataset.lv = g.lv; passEl.innerHTML = `<b><i></i>${t}</b><span>통로 폭 ${cm}cm${sub ? ' · ' + sub : ''}</span>`;
  const ax = wx(g.a[0]), az = wz(g.a[1]), bx = wx(g.b[0]), bz = wz(g.b[1]), L = Math.hypot(bx - ax, bz - az) || .01; passG.position.set((ax + bx) / 2, .025, (az + bz) / 2); passG.rotation.y = -Math.atan2(bz - az, bx - ax);
  passG.children.forEach((o, i) => { o.material.color.set(c).convertSRGBToLinear(); o.scale.set(i ? .025 : L, 1, i ? .2 : .045); o.position.x = i ? (i * 2 - 3) * (L / 2 - .0125) : 0; });
}

// ---------- 매 프레임 ----------
const clock = new THREE.Clock();
function step(dt) {
  const run = keys.ShiftLeft || keys.ShiftRight;
  P.yaw += (((keys.ArrowLeft || keys.KeyQ) ? 1 : 0) - ((keys.ArrowRight || keys.KeyE) ? 1 : 0)) * dt * 1.8;
  const pv = ((keys.PageUp || keys.KeyR && !selF) ? 1 : 0) - ((keys.PageDown || keys.KeyF) ? 1 : 0);
  if (pv) { if (mode === 'fp') P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch + pv * dt * 1.2)); else P.elev = Math.max(.12, Math.min(1.4, P.elev - pv * dt * 1.2)); }
  let f = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - jy;
  let s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + jx;
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const sp = who === WHO.person && mode === 'tp' ? (run ? 3.2 : 1.9) : (run ? who.run : who.walk);
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  // 출발·멈춤이 뚝 끊기지 않게 속도를 짧게 따라붙여요
  const vk = Math.min(1, dt * 11); P.vx += ((fx * f + rx * s) * sp - P.vx) * vk; P.vz += ((fz * f + rz * s) * sp - P.vz) * vk;
  if (!f && !s && Math.hypot(P.vx, P.vz) < .05) P.vx = P.vz = 0;
  // 가구를 사람 자리에 놓았거나 예시 가구 속에서 시작했으면 바로 옆 빈자리로 비켜서요
  let wf = true; if (!free(P.x, P.z)) wf = placeNear(P.x, P.z);   // 빈자리가 전혀 없을 때만 가구를 무시하고 빠져나와요
  const man = who === WHO.person, x0 = P.x, z0 = P.z, pace = man && wf ? paceNow(dt) : 1, dx = P.vx * dt * pace, dz = P.vz * dt * pace;
  if (man && wf) { const X = P.x * 1000 + CX, Y = P.z * 1000 + CY, now = performance.now() / 1000; walkT = Math.max(walkT + dt, now);
    gather(X, Y); const cold = nearF.find(f => !footMaps.has(footKey(f))); if (cold) footMap(cold);   // 다가가기 전에 한 프레임에 하나씩 미리 재 둬요
    const q = WALK.step(walkS, X, Y, dx * 1000, dz * 1000, dt, walkT, bodyD); P.x = wx(q.x); P.z = wz(q.y); if (q.x === X && q.y === Y && (f || s)) { P.vx *= .8; P.vz *= .8; }
    const wg = WALK.watch(walkS, q.x, q.y, X, Y, walkT, bodyD, byFurn); passShow(doorGap(q.x, q.y) || wg); }
  else { passShow(null);
  if (dx) { if (free(P.x + dx, P.z, wf)) P.x += dx; else P.vx = 0; }
  if (dz) { if (free(P.x, P.z + dz, wf)) P.z += dz; else P.vz = 0; } }
  const mx = P.x - x0, mz = P.z - z0, moved = Math.hypot(mx, mz);
  lamp.position.set(P.x, H - .15, P.z);
  if (mode === 'fp') { camera.position.set(P.x, who.eye, P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(P.pitch, P.yaw, 0); }
  else {
    const av = curAvatar(), pet = av !== avatar;
    // 걷는 쪽으로 몸을 돌려요. 서 있을 때는 화면을 돌려도 그대로 서 있어요
    if (P.face == null) P.face = P.yaw; const face0 = P.face;
    if (moved > dt * .15) { const to = Math.atan2(-mx, -mz), d = Math.atan2(Math.sin(to - P.face), Math.cos(to - P.face)); P.face += d * Math.min(1, dt * 10); }
    av.position.set(P.x, 0, P.z); av.rotation.y = P.face + (pet ? 0 : walkS.turn || 0) * Math.PI / 2;
    if (pet) petPose(av, moved, P.face - face0, dt);
    if (!pet && person) { const ax = -Math.sin(P.face) * .3, az = -Math.cos(P.face) * .3; gait.side = walkS.turn || 0; gait.tight = !free(P.x + ax, P.z + az); }   // 바로 앞이 막혔으면 보폭을 줄여 발이 가구에 파묻히지 않게
    if (!pet && person) MirijipPerson.animate(person, gait, moved, dt, performance.now() / 1000);
    const R3 = who.cam * P.zoom, ahead = who === WHO.person ? 1.1 : .5 * Math.min(1, P.zoom) ** 1.5, hz = R3 * Math.cos(P.elev), lx = P.x + fx * ahead, lz = P.z + fz * ahead;
    camera.position.set(lx - fx * hz, who.look + R3 * Math.sin(P.elev), lz - fz * hz); camera.lookAt(lx, who.look, lz);
    camera.updateMatrixWorld(); clearView();
  }
  nearLabels();
}
// 3인칭: 카메라와 사람 사이를 가리는 벽·장은 잠깐 숨겨서 좁은 방 안도 보이게 해요
const OCC = () => [wallG, tallG, upper, hung, doorG, furnG].concat(dollG.visible ? dollG.children.filter(o => o.userData.tall) : []);
function showAll() { unhide(); ghosts.forEach((t, g) => setGhost(g, false)); ghosts.clear(); }
function unhide() { hiddenNow.forEach(o => o.visible = true); hiddenNow = []; }
// 반려동물이 식탁 밑이나 가구 뒤에 있으면, 가리는 가구를 통째로 비치게 해서 어디 있는지 보여줘요
const ghosts = new Map(), ghostMats = new WeakMap();
function setGhost(g, on) { g.traverse(m => { if (!m.isMesh || m.material.isMeshBasicMaterial) return;
  if (on && !m.userData.solidMat) { let q = ghostMats.get(m.material); if (!q) { q = m.material.clone(); q.transparent = true; q.opacity = .28; q.depthWrite = false; ghostMats.set(m.material, q); } m.userData.solidMat = m.material; m.material = q; }
  else if (!on && m.userData.solidMat) { m.material = m.userData.solidMat; delete m.userData.solidMat; } }); }
function ghostView() {
  const now = performance.now(), from = camera.position, bx = Math.sin(P.face) * who.fr / 1000, bz = Math.cos(P.face) * who.fr / 1000, list = petFurn();
  for (const [x, y, z] of [[P.x - bx, who.eye, P.z - bz], [P.x, who.top * .6, P.z], [P.x + bx, who.top * .6, P.z + bz]]) {
    const dir = new THREE.Vector3(x, y, z).sub(from), dist = dir.length(); occRay.set(from, dir.normalize()); occRay.far = dist - .03;
    for (const f of list) { const g = f.g || stageG.get(f); if (!g || ghosts.get(g) === now) continue;
      const R = Math.hypot(f.w, f.d) / 200 + .1, c = new THREE.Vector3(wx(f.x), f.h / 200, wz(f.y)); if (occRay.ray.distanceSqToPoint(c) > R * R + (f.h / 200) ** 2) continue;   // 멀리 비껴간 가구는 건너뛰어요
      if (occRay.intersectObject(g, true).some(h => h.object.isMesh)) { if (!ghosts.has(g)) setGhost(g, true); ghosts.set(g, now); } }
  }
  ghosts.forEach((t, g) => { if (now - t > 300) { setGhost(g, false); ghosts.delete(g); } });   // 다리 사이로 언뜻 보일 때 깜빡이지 않게 조금 더 비쳐 둬요
}
const occRay = new THREE.Raycaster();
function clearView() {
  const pet = who !== WHO.person; if (pet) unhide(); else showAll();
  if (pet) ghostView();
  const groups = (pet ? [wallG, tallG, upper, hung, doorG] : OCC()).filter(g => g.visible), from = camera.position;
  for (const y of [.15, .8, 1.5].map(v => v * (who.eye + .1) / 1.68)) for (const side of [-.3, -.15, 0, .15, .3].map(v => v * (who === WHO.person ? 1 : .5))) {
    const to = new THREE.Vector3(P.x + Math.cos(P.yaw) * side, y, P.z - Math.sin(P.yaw) * side), dir = to.clone().sub(from), dist = dir.length();
    occRay.set(from, dir.normalize()); occRay.far = dist - .05;
    occRay.intersectObjects(groups, true).forEach(h => { if (h.object.visible && !h.object.userData.swing) { h.object.visible = false; hiddenNow.push(h.object); } });
  }
}
// ---------- 벽·창문을 톡 눌러 바로 고치기 (js/wall-edit.js) ----------
function digAt(e) {
  const wh = wallHit(e), fh = fxHit(e); if (fh && fh.d < (wh ? wh.distance : Infinity)) { const f = allFx[fh.i], b = new THREE.Box3(); fxMesh.get(f).forEach(([g, m]) => b.expandByObject(m)); return wallUI.digTap({ fx: fh.i, rs: f.parts && f.parts.length ? f.parts : [f.rectMm], h: Math.min(H, Math.max(.3, b.max.y)) }); }
  if (wh) wallUI.digTap({ x: wh.point.x * 1000 + CX, y: wh.point.z * 1000 + CY, hz: wh.hz });
}
const wallUI = MirijipWalls.start({
  dropFx: (list, note) => { putFxOff(fxOff.concat(list)); refreshF(); saveF(); toast(note, { label: '되돌리기', go: undoF }); },
  // 그 문이 지금 열리는 모양: [경첩 끝, 여는 쪽], 문짝이 없으면 null
  swing: r => { const s = swings.find(q => q.r.join() === r.join()); return s ? Object.assign([s.u[0] + s.u[1] < 0 ? 1 : 0, s.nv[0] + s.nv[1]], { guess: s.guess }) : null; }, showDoors: () => { if (!doorsOn_) setDoors(true); },
  view, scene, house: house0, rooms, wx, wz, roomAt, commit: commitEdit, dims: openWallEdit, height: () => H * wallG.scale.y, camera, toast, mats: wallMats, fr,
  ray: (e, y) => { gripRay.constant = -y; const p = new THREE.Vector3(); return rayAt(e).ray.intersectPlane(gripRay, p) && [p.x * 1000 + CX, p.z * 1000 + CY]; }, hits: (e, list) => rayAt(e).intersectObjects(list, false)[0],
  // 벽을 처음 띄울 자리: 전체 보기는 화면 가운데, 1·3인칭은 사람 앞 1.6m
  front: () => { if (mode !== 'ov') return [(P.x - Math.sin(P.yaw) * 1.6) * 1000 + CX, (P.z - Math.cos(P.yaw) * 1.6) * 1000 + CY]; const r = cv.getBoundingClientRect(); gripRay.constant = 0; const p = new THREE.Vector3(); return rayAt({ clientX: r.left + r.width / 2, clientY: r.top + r.height * .45 }).ray.intersectPlane(gripRay, p) ? [p.x * 1000 + CX, p.z * 1000 + CY] : [CX, CY]; },
  cover: coverBy,
  quiet: () => { closeWallEdit(); hideFxPop(); decorUI.close(); if (checkUI) checkUI.close(); if (dimOn) setDims(false); if (selF) selectF(null); closeMenu(); sheetClose(); },
  flip: hz => { const r = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); return (hz ? r.x : r.z) < 0; },
  // 현관 입구의 '중문 달기' 단추: 전체 보기에서, 다른 일을 하지 않을 때만 띄워요. low는 아래에서 시트·막대가 덮는 높이
  id: () => localId, calm: () => mode === 'ov' && !measuring && !selF && !fDrag && !fPend && !sheet.classList.contains('open') && !dimOn && ![...view.querySelectorAll('.chkcard,.decorcard,.fxpop')].some(o => !o.hidden && o.offsetParent),
  low: () => 80 + (MOB.matches && !LAND.matches ? Math.max(0, view.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top) : 0),
  // 휴대폰: 고치는 벽이 카드 위 남은 곳 가운데에 보이게 시점을 옮겨요
  focus: focusAt
});
decorUI = MirissokDecor.start({
  view, scene, get Z() { return decorZ(); }, windows, build: p => wallUI.build(p), gate: p => wallUI.gate(p), wx, wz, near: roomAt, inSign: curSign, mode: () => mode, toast, undo: undoF, get: () => sty,
  set: s => { putSty(s); saveF(); },
  floorPoint: e => { const h = rayAt(e).intersectObject(floor, false)[0]; return h ? [h.point.x * 1000 + CX, h.point.z * 1000 + CY] : null; },
  cover: coverBy,
  quiet: () => { closeWallEdit(); hideFxPop(); wallUI.close(); if (checkUI) checkUI.close(); if (dimOn) setDims(false); if (selF) selectF(null); closeMenu(); sheetClose(); },
  // 커튼은 방 안쪽에 달려 있어서, 밖에서 보고 있었다면 안쪽에서 창을 바라보게 돌려요
  focusWin: w => {
    if (mode !== 'ov') return; const r = w.rectMm, hz = r[2] - r[0] >= r[3] - r[1], sg = curSign(w), L = Math.max(r[2] - r[0], r[3] - r[1]) / 1000, d = Math.max(MOB.matches ? 7 : 6, L * (MOB.matches ? 3.6 : 2.4)), a = .82, side = .25 * d;
    touched = true; orbit.target.set(wx((r[0] + r[2]) / 2), .5, wz((r[1] + r[3]) / 2)); const f = sg * d * Math.cos(a);
    camera.position.copy(orbit.target).add(hz ? new THREE.Vector3(side, d * Math.sin(a), f) : new THREE.Vector3(f, d * Math.sin(a), side)); camera.lookAt(orbit.target); orbit.update(); if (LAND.matches) { cardDx = -Math.round(cardRight() / 2); viewShift(); }
  },
  // 고치는 곳이 카드 위 남은 화면에 보이게 시점을 옮겨요
  focus: p => focusAt(p[0], p[1])
});
// 안드로이드의 '뒤로 가기'(PC는 Esc)는 화면을 나가지 않고 열려 있는 것부터 닫아요. CloseWatcher가 없는 브라우저는 예전 그대로예요
if ('CloseWatcher' in window) {
  const shown = id => { const e = $(id); return e && !e.hidden; }, LAYERS = [
    [() => renderOverlay && renderOverlay.querySelector('#photoClose'), () => renderOverlay.querySelector('#photoClose').click()],
    [() => $('frameNo'), () => $('frameNo').click()],
    [() => shown('vMenu'), closeMenu], [() => shown('fxPop'), hideFxPop], [() => shown('wallTap'), () => wallUI.hidePop()], [() => shown('decorTap'), () => decorUI.hidePop()],
    [() => shown('wallPop'), closeWallEdit], [() => shown('decorCard'), () => decorUI.close()], [() => shown('wallCard') || view.classList.contains('digging'), () => wallUI.close()], [() => shown('chkCard'), () => checkUI && checkUI.close()],
    [() => fTray.sub(), () => fTray.back()], [() => selF, () => selectF(null)], [() => fTray.big(), () => fTray.small()], [() => MOB.matches && sheet.classList.contains('open'), () => sheetSet(false)], [() => tour && tour.on(), () => tour.skip()]];
  let cw = null;
  setInterval(() => {
    const top = LAYERS.find(l => l[0]());
    if (top && !cw) { cw = new CloseWatcher(); cw.onclose = () => { cw = null; const t = LAYERS.find(l => l[0]()); if (t) t[1](); }; } else if (!top && cw) { cw.destroy(); cw = null; }
  }, 250);
}
orbit.addEventListener('start', () => { if (sizeCam) { sizeCam.moved = true; cancelAnimationFrame(camFly); } wallUI.hidePop(); decorUI.hidePop(); });   // 시점을 움직이면 작은 단추는 접어요
// ---------- 휴대폰 가구 놓기: 그림 줄과 고른 가구 막대 ----------
// 그림 줄에서 놓은 가구를 맞추는 동안에는 벽을 낮춰서, 앞쪽 벽에 가리지 않고 다 보이게 해요. 다른 것을 고르거나 완료하면 되돌아와요
let fresh = null, peekK = MINI_H;
function peekWalls() {
  if (fresh && fresh !== selF && !(fDrag && fDrag.f === fresh)) fresh = null; const mini = doll && mode === 'ov'; if (!mini) { peekK = MINI_H; return; }
  const to = (fresh || (selF && (MOB.matches || sizeCam))) && !frameBar && !renderOverlay ? .26 : MINI_H; if (peekK === to && wallG.scale.y === to) return;
  peekK = Math.abs(to - peekK) < .02 ? to : peekK + (to - peekK) * .3; [wallG, tallG, upper, hung, doorG, shellG, frameG].forEach(g => { g.scale.y = peekK; });
}
const newData = type => { const t = FTYPES[type]; return { type, name: shortName(t), w: t.w, d: t.d, h: t.h, color: null }; };
// 그림 줄에서 끌어 온 가구를 손가락 조금 위(lift)에 만들어 그대로 끌게 해요. 손을 그림 줄로 되돌려 떼면(back) 없던 일로 해요
function dragNew(type, e, lift, back) {
  const p = new THREE.Vector3(); if (!rayAt({ clientX: e.clientX, clientY: e.clientY - lift }).ray.intersectPlane(plane, p)) return false;
  const was = selF, ex = stageFor(FTYPES[type]); restoring = true; const f = addF({ ...newData(type), x: Math.round(p.x * 1000 + CX), y: Math.round(p.z * 1000 + CY) }); restoring = false;
  const undo = () => { if (fDrag && fDrag.f === f) fDrag = null; furnG.remove(f.g); furn = furn.filter(o => o !== f); selF = was; dragTip(null); orbit.enabled = mode === 'ov'; refreshF(); saveF(); };
  if (!startFDrag(f, e, true)) { undo(); return false; } fDrag.fresh = true; fresh = f; if (navigator.vibrate) navigator.vibrate(10);
  const off = () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', no, true); }, no = q => { if (q.pointerId === e.pointerId) { off(); undo(); } };
  const up = q => { if (q.pointerId !== e.pointerId) return; if (back(q)) return no(q); off(); setTimeout(() => {
    if (!furn.includes(f)) return; if (typeof mjT === 'function') mjT('furniture_add', { type, by: 'drag' });
    if (hitsWallStrict(f)) { const s = { ...f, x: f.x, y: f.y }, r = roomSpot(s) || (freeSpot(s, ...spawnPoint()) && ' '); if (r) { f.x = s.x; f.y = s.y; f.ang = s.ang; placeF(f); refreshF(); saveF(); undoS.pop(); histBtns(); toast(r === ' ' ? '집 안 빈 자리에 놓았어요' : `${r}에 놓았어요`); } }
    exToast(f, ex);
  }, 0); };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', no, true); return true;
}
fTray = MirissokTray.start({
  sheet, view, MOB, LAND, types: FTYPES, cats: FCATS, order: FCAT_ORDER, shortName, colors: FPRESETS, toast, badText, why: sizeWhy, isFx, tab: () => sTab, tall: tallF, axis: grips.axis, ruler: grips.ruler, zoom: sizeZoom, orig: f => isFx(f) || f.ex || FTYPES[f.type].cat === 6 ? null : { w: FTYPES[f.type].w, d: FTYPES[f.type].d, h: FTYPES[f.type].h }, mode: () => mode, shift: viewShift, sel: () => selF, pick: selectF,
  count: () => furn.filter(f => !isFx(f)).length, baseColor: f => hex(defCol(FTYPES[f.type])), still: () => !fDrag && !grips.busy(), open: () => { sheetTab('furn'); sheetSet(true); }, close: sheetClose, canDrag: () => mode === 'ov' && !measuring, drag: dragNew,
  slide: () => wallUI.build(null, true), fit: fitFx, rot: rot90, copy: dupF, del: delF, lock: lockF,
  put: type => { if (typeof mjT === 'function') mjT('furniture_add', { type }); const [put, room, ex] = putNew(newData(type), true); fresh = put; sheetClose(); if (room && !ex) toast(`${room}에 놓았어요. 끌어서 옮길 수 있어요`); else if (room === false && !ex) toast('어울리는 방에 빈 자리가 없어 빈 곳에 놓았어요. 끌어서 옮겨 주세요'); },
  turn: (f, a) => { f.ang = a; placeF(f); paintF(f); }, turned: f => { snapF(f); placeF(f); refreshF(); saveF(); },
  color: (f, c, end) => { if (f.lock) return; f.color = c; rebuildF(f); paintF(f); if (end) { refreshF(); saveF(); } },
  resized: (f, name) => { if (!name) { rebuildF(f); snapF(f); placeF(f); } refreshF(); saveF(); },
  seen: k => { try { const q = 'mirissok-tip-' + k, had = localStorage.getItem(q); localStorage.setItem(q, '1'); return !!had; } catch (e) { return true; } }
});
$('digBtn').onclick = () => wallUI.dig();
$('wallBtn').onclick = () => { sheetClose(); toast('고칠 벽이나 창문을 꾹 눌러 주세요'); };
$('buildBtn').onclick = () => wallUI.build();
$('slideBtn').onclick = $('fSlide').onclick = () => wallUI.build(null, true);
// ---------- '!' 확인할 곳: 내가 만든 집에서만 (js/check.js) ----------
// '!' 확인할 곳에서 빠진 세면대·변기·싱크대를 그 방에 바로 놓아요
function putFx(type, i) {
  const t = FTYPES[type], q = rooms[i] && rooms[i].posMm; if (!t || !q) return;
  const data = { type, name: shortName(t).split('·')[0], w: t.w, d: t.d, h: t.h, color: null }, tmp = Object.assign({ x: q[0], y: q[1], ang: 0 }, data), now = furn;
  if (hasStage()) furn = now.concat(stageAll.items); let best = null;
  try { for (const ang of [0, 90, 180, 270]) { const s = { ...tmp, ang }; const good = freeSpot(s, q[0], q[1], [], t => fxAtWall(t) && !hitsWall(t)); if (good) { best = s; break; } } if (!best) freeSpot(tmp, q[0], q[1]); } finally { furn = now; }
  const s = best || tmp; addF({ ...data, x: Math.round(s.x), y: Math.round(s.y), ang: s.ang });
}
const checkUI = localId && window.MirijipCheck ? MirijipCheck.start({ putFx,
  view, camera, rooms, house: house0, FACTS, fr, img, wx, wz, id: localId, fresh: params.get('fresh') === '1', next: params.get('next'),
  see: nearSee, mode: () => mode, overview: () => { if (mode !== 'ov') setMode('ov'); }, go: i => { touched = true; goRoom(i); if (MOB.matches) { const o = camera.position.clone().sub(orbit.target); if (o.length() < 9) camera.position.copy(orbit.target).add(o.setLength(9)); } }, fit: () => { touched = false; fitOverview(); },
  cover: coverBy, quiet: () => { closeWallEdit(); wallUI.close(); decorUI.close(); if (dimOn) setDims(false); if (selF) selectF(null); closeMenu(); }, badDims, commit: commitEdit,
  // 다시 열지 않고 확인만 끝낸 것: 집 데이터에서 표시만 지워 저장해요
  save: () => queue(async () => { const rec = await MirijipStore.get(localId); await MirijipStore.save({ ...rec, house: cp(house0) }); })
}) : null;
{ const ps = (params.get('pose') || '').split(','); if (ps.length >= 3 && ps.slice(0, 3).every(v => isFinite(+v))) { P.x = wx(+ps[0]); P.z = wz(+ps[1]); P.yaw = +ps[2] * Math.PI / 180; setMode(ps[3] === 'tp' ? 'tp' : 'fp'); } }
// ---------- 처음 쓰는 분을 위한 짧은 사용법 (js/tour.js) ----------
if (window.MirissokTour) {
  const calm = () => { if (measuring) setMeas(false); closeWallEdit(); wallUI.close(); decorUI.close(); if (checkUI && !$('chkCard').hidden) checkUI.close(); hidePops(); if (selF) selectF(null); closeMenu(); sheetClose(); };
  // 꾹 눌러 볼 가구: 방금 놓은 것부터, 화면에서 벽이나 카드에 가리지 않고 바로 잡히는 것을 골라요
  const where = f => { const v = new THREE.Vector3(wx(f.x), Math.min(f.h / 100, 1.2) * .6 * wallG.scale.y, wz(f.y)).project(camera), r = cv.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  const pickSpot = only => { camera.updateMatrixWorld(); for (const f of only ? [only] : furn.filter(f => !isFx(f) && !f.lock).reverse().concat(hasStage() ? stageAll.items : []).slice(0, 40)) { const [x, y] = where(f); if ([[0, 0], [-30, 0], [30, 0], [0, -30], [0, 45]].some(([a, b]) => document.elementFromPoint(x + a, y + b) !== cv)) continue; const q = editAt({ clientX: x, clientY: y }); if (q && (q.f === f || q.ex === f)) return () => where(f); } return null; };
  // 사용법을 시작하기 전 모습을 적어 뒀다가, 마치거나 건너뛰면 가구·바닥재·벽을 그대로 되돌려요
  let was = null; const marks = a => a.filter(o => o === HOUSE).length;
  const mark = () => { was = { k: localStorage.getItem(FKEY), s: serF(), u: undoS.slice(), r: redoS.slice() }; };
  const reset = async () => {
    const w = was; if (!w) return; const n = marks(undoS) - marks(w.u), same = serF() === w.s; if (same && n <= 0 && undoS.length === w.u.length) return;
    if (!same) restoreF(w.s); for (let i = 0; i < n && houseBack; i++) await houseBack(); undoS = w.u.slice(); redoS = w.r.slice(); histBtns(); { const t = $('vToast'); if (t) t.hidden = true; } $('editNote').hidden = !houseBack;
    try { if (n > 0) localStorage.setItem(FKEY, w.s); else if (w.k == null) localStorage.removeItem(FKEY); else localStorage.setItem(FKEY, w.k); } catch (e) { }   // 저장해 둔 것도 시작 전 그대로
  };
  tour = MirissokTour.start({ mark, reset: () => { calm(); reset(); },
    app: view.parentElement, cv, view, coarse, MOB, toast, mode: () => mode, tab: () => sTab, count: () => furn.filter(f => !isFx(f)).length,
    overview: fit => { calm(); if (mode !== 'ov') setMode('ov'); if (fit) fitOverview(); }, busy: () => !!(renderOverlay || frameBar || photoBusy), ended: () => { calm(); reset(); was = null; furnBar(); },
    spot: f => { f = furn.includes(f) ? f : null; let s = f && pickSpot(f); if (f && !s) { const d = new THREE.Vector3(wx(f.x), orbit.target.y, wz(f.y)).sub(orbit.target); orbit.target.add(d); camera.position.add(d); orbit.update(); s = pickSpot(f); } if (!s) { fitOverview(); s = pickSpot(); } return s; }, sel: () => selF,
    rooms: () => { const b = $('roomsBox'), s = MOB.matches ? sBody : sheet; b.open = true; s.scrollTop += b.getBoundingClientRect().top - s.getBoundingClientRect().top - (MOB.matches ? 0 : $('sTabs').offsetHeight); },   // 방 크기 표가 바로 보이게
    pose: () => ({ mode, x: P.x, z: P.z, yaw: P.yaw, pitch: mode === 'fp' ? P.pitch : P.elev, tx: orbit.target.x, tz: orbit.target.z, az: orbit.getAzimuthalAngle(), pol: orbit.getPolarAngle(), dist: camera.position.distanceTo(orbit.target) })
  });
  $('t-tour').onclick = () => { closeMenu(); tour.open(false); };
  if (tourWant) { const wait = setInterval(() => { if (loadEl || !dollReady) return; clearInterval(wait); setTimeout(() => tour.on() || tour.open(true), 900); }, 200); }
}
// ---------- 멈춘 화면 다듬기 ----------
// 미니어처를 가만히 보고 있으면 햇빛·하늘빛 방향과 화면 위치를 조금씩 바꿔 가며 여러 장을 그려 평균을 내요: 부드러운 그림자, 구석 그늘, 매끈한 가장자리가 생겨요.
// 다 모으면 더 그리지 않아서 평소보다 배터리를 덜 써요. 시점이나 집이 조금이라도 바뀌면 바로 평소 화면으로 돌아가요.
const still = (() => {
  const gl2 = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float')), B = 8; let N = params.has('still') ? Math.max(0, +params.get('still') || 0) : matchMedia('(pointer:coarse)').matches ? 48 : 72;
  let R = null, n = 0, t0 = 0, last = 0, busy = null, slow = 0;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), at = new THREE.Vector2(), size = new THREE.Vector2(), cc = new THREE.Color(); quad.frustumCulled = false;
  const mk = (frag, u, more) => new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D t, t2; uniform float a, b; void main() { gl_FragColor = ' + frag + '; }', uniforms: { t: { value: null }, t2: { value: null }, a: { value: 1 }, b: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const add = mk('texture2D(t, vUv) * a', 0, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }), put = mk('texture2D(t, vUv) * a + texture2D(t2, vUv) * b');
  const pass = (m, to) => { quad.material = m; const auto = renderer.autoClear; renderer.setRenderTarget(to); renderer.autoClear = false; renderer.render(quad, flat); renderer.autoClear = auto; };
  const wipe = t => { renderer.getClearColor(cc); const ca = renderer.getClearAlpha(); renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.setClearColor(cc, ca); };
  const drop = () => { if (R) { R.sum.dispose(); R.part.dispose(); R.tex.dispose(); R = null; } };
  function make(W, H2) { if (R && R.W === W && R.H === H2) return; drop(); const o = { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false }; R = { W, H: H2, sum: new THREE.WebGLRenderTarget(W, H2, o), part: new THREE.WebGLRenderTarget(W, H2, o), tex: new THREE.FramebufferTexture(W, H2, THREE.RGBAFormat) }; }
  // 화면에 보이는 모든 것의 상태를 숫자 하나로: 하나라도 바뀌면 값이 달라져요
  function sig() {
    let h = 17; const f = v => { h = (Math.imul(h, 31) + ((v * 8192) | 0)) | 0; }, c = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; for (let i = 0; i < 16; i++) { f(c[i]); f(p[i]); }
    f(RL.rlGrade.value); f(sun.intensity); f(sun.position.x); f(hemi.intensity); f(renderer.toneMappingExposure); f(RL.rlMap.value ? RL.rlMap.value.id : 0); f(RL.rlObj.value ? RL.rlObj.value.id : 0); f(cv.width); f(cv.height);
    const go = o => { if (!o.visible) return; const e = o.matrixWorld.elements; f(e[12]); f(e[13]); f(e[14]); f(e[0]); f(e[5]); f(e[8]); if (o.geometry) f(o.geometry.id); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(m => { f(m.id); if (m.map) f(m.map.version); if (m.normalMap) f(m.normalMap.version); if (m.opacity !== undefined) f(m.opacity); if (m.color) { f(m.color.r); f(m.color.g); f(m.color.b); } if (m.emissive) f(m.emissiveIntensity + m.emissive.r); if (m.map) f(m.map.id + m.map.version); }); const k = o.children; for (let i = 0; i < k.length; i++) go(k[i]); };
    go(scene); return h;
  }
  // 한 장: i번째 햇빛 자리·하늘 방향·화면 어긋남으로 그려요
  const seq = (i, k) => (.5 + i * [.8191725134, .6710436067, .5497004779, .4502995221, .7548776662, .5698402910][k]) % 1;
  // 그린 뒤에는 빛의 자리(matrixWorld)까지 되돌려요. 안 그러면 sig가 달라져 모으기를 끝없이 다시 시작하고, 집이 0.5초마다 깜빡여요
  function shade(i, W, H2, dpr, go) {
    const sp = sun.position.clone(), v = camera.view && camera.view.enabled ? { ...camera.view } : null, keep = [hemi.intensity, sun2.intensity, sun2.color.clone(), sun2.position.clone(), RL.rlK.value.z, RL.rlObjK.value], jx = (seq(i, 0) - .5) / dpr, jy = (seq(i, 1) - .5) / dpr;
    try {
      if (v) camera.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX + jx, v.offsetY + jy, v.width, v.height); else camera.setViewOffset(W / dpr, H2 / dpr, jx, jy, W / dpr, H2 / dpr);
      const a = seq(i, 2) * 6.2832, b = Math.sqrt(seq(i, 3)) * sp.length() * .03, u = new THREE.Vector3(-sp.z, 0, sp.x).normalize(), w = new THREE.Vector3().crossVectors(sp, u).normalize(); sun.position.copy(sp).addScaledVector(u, Math.cos(a) * b).addScaledVector(w, Math.sin(a) * b);
      const ph = seq(i, 4) * 6.2832, z = Math.sqrt(1 - seq(i, 5) * .97), q = Math.sqrt(1 - z * z); sun2.position.set(Math.cos(ph) * q * 20, z * 20, Math.sin(ph) * q * 20);
      STILL_LIGHT(); go();
    } finally { sun.position.copy(sp); [hemi.intensity, sun2.intensity] = keep; sun2.color.copy(keep[2]); sun2.position.copy(keep[3]); RL.rlK.value.z = keep[4]; RL.rlObjK.value = keep[5]; sun.updateMatrixWorld(); sun2.updateMatrixWorld(); if (v) camera.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height); else camera.clearViewOffset(); }
  }
  function one() {
    renderer.getDrawingBufferSize(size); const W = size.x, H2 = size.y; make(W, H2); if (!n) { wipe(R.sum); wipe(R.part); }
    renderer.setRenderTarget(null); shade(n, W, H2, renderer.getPixelRatio(), () => renderer.render(scene, camera)); renderer.copyFramebufferToTexture(at, R.tex);
    add.uniforms.t.value = R.tex; add.uniforms.a.value = 1 / B; pass(add, R.part); n++;
    const k = n % B || B, blocks = (n - k) / B;   // 다 모은 묶음 수와 지금 묶음에 든 장수
    put.uniforms.t.value = R.sum.texture; put.uniforms.t2.value = R.part.texture; const M2 = Math.ceil(N / B); put.uniforms.a.value = M2 * B / n; put.uniforms.b.value = B / n; pass(put, null);
    if (k === B) { add.uniforms.t.value = R.part.texture; add.uniforms.a.value = 1 / M2; pass(add, R.sum); wipe(R.part); } renderer.setRenderTarget(null);
  }
  const off = () => { if (SKY.on) skyShadow(false); n = 0; };
  const force = k => { off(); N = k; skyShadow(true); while (n < N) one(); busy = null; };   // 그림 찍는 도구에서 한 번에 k장을 모을 때
  return { shade, force, get n() { return n; }, N, get on() { return !!gl2 && N > 0; },
    // 이번 화면을 맡았으면 true
    frame() {
      if (!gl2 || !N || !doll || mode !== 'ov' || low || document.hidden || slow > 2) { if (n || SKY.on) off(); return false; }
      const now = performance.now(), h = sig(); if (h !== busy) { busy = h; last = now; off(); return false; }
      if (now - last < 320) return false; if (n >= N) return true;
      if (!SKY.on) skyShadow(true); if (!n) t0 = now;
      do one(); while (n < N && performance.now() - now < 9); if (n === 8 && now - t0 > 9000) slow++; return true;
    } };
})();
function STILL_LIGHT() { const c = cozy(); sun2.color.set(0xfff0e0); sun2.intensity = c ? 1.0 : .9; hemi.intensity *= c ? .28 : .45; RL.rlK.value.z *= .55; RL.rlObjK.value *= .6; }
(function tick() {
  if (photoBusy) { clock.getDelta(); requestAnimationFrame(tick); return; }   // 사진을 찍는 동안 시점이 움직이지 않게
  const dt = Math.min(clock.getDelta(), .05);
  if (mode === 'ov') { orbit.update(); clampOverviewTarget();
    const cd = camera.position.distanceTo(orbit.target), nn = Math.max(.08, cd / 90), ff = cd * 5 + 30;
    if (Math.abs(camera.near - nn) > nn * .25 || Math.abs(camera.far - ff) > ff * .25) { camera.near = nn; camera.far = ff; camera.updateProjectionMatrix(); } }
  else { if (camera.near > .05) { camera.near = .05; camera.updateProjectionMatrix(); } step(dt); }   // 가까이 볼 때 몸이 잘려 보이지 않게
  doorPose(dt);
  if (!renderOverlay) { sizeLabels(); placeTool(); peekWalls(); wallUI.place(); declutterDims(); if (!still.frame()) renderer.render(scene, camera); if (checkUI) checkUI.place(); if (loadEl && !kitWait) loaded(); } requestAnimationFrame(tick);
})();

addEventListener('pagehide', () => { const f = photoFlag(); if (f.run) photoFlag({ step: f.step || 0 }); });   // 스스로 나간 건 고장으로 세지 않아요
})();
