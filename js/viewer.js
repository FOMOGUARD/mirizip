// 미리집 3D 뷰어: house.json 하나를 읽어 3D 집을 만들고 둘러보기·줄자를 제공해요.
// 주소 예: viewer.html?house=samples/goyang-55a
(async () => {
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const base = (params.get('house') || 'samples/goyang-55a').replace(/[^a-zA-Z0-9_\-/]/g, '').replace(/\/+$/, '');

function fail(msg) { const l = $('loading'); if (l) l.textContent = msg; }
if (!window.THREE) return fail('3D 라이브러리를 불러오지 못했어요. 새로고침해 주세요.');

let house, floorUrl;
const localId = params.get('local');
try {
  if (localId) {
    // 내가 만든 집: 이 브라우저의 저장소에서 읽어요
    const rec = typeof MirijipStore !== 'undefined' && await MirijipStore.get(localId);
    if (!rec) throw new Error('none');
    house = rec.house; floorUrl = URL.createObjectURL(rec.image);
  } else {
    const r = await fetch(base + '/house.json');
    if (!r.ok) throw new Error(r.status);
    house = await r.json(); floorUrl = base + '/' + house.floor.image;
  }
} catch (e) { return fail(localId ? '이 브라우저에서 저장된 집을 찾지 못했어요. 만든 브라우저에서 열어주세요.' : '집 정보를 찾지 못했어요. 주소를 확인해 주세요.'); }

// ---------- 옆 패널 ----------
document.title = house.name + ' 3D 둘러보기 | 미리집';
$('title').textContent = house.name + ' 3D 둘러보기';
$('src').textContent = [house.complex, house.source].filter(Boolean).join(', ') + (house.source ? '(으)로 만든 모델이에요.' : '');
if (house.exclusiveAreaM2) {
  $('area').textContent = house.exclusiveAreaM2.toFixed(2) + '㎡';
  $('pyeong').textContent = '주거전용, 약 ' + (house.exclusiveAreaM2 * 0.3025).toFixed(1) + '평';
}
$('note').textContent = (house.note || '') + ' 천장 높이는 ' + house.ceilingM + 'm로 잡았어요.' + (localId ? ' 이 집은 지금 쓰는 브라우저에만 저장돼 있어요.' : '');
const rooms = house.rooms || [];
rooms.forEach((r, i) => {
  const tr = document.createElement('tr');
  const cells = [r.name, r.areaM2 ? r.areaM2.toFixed(2) + '㎡' : '-', r.widthMm ? r.widthMm.toLocaleString('ko-KR') : ''];
  cells.forEach((t, k) => { const td = document.createElement('td'); if (k) td.className = 'n'; td.textContent = t; tr.appendChild(td); });
  const td = document.createElement('td'); td.className = 'n';
  const b = document.createElement('button'); b.className = 'go'; b.textContent = '가기'; b.onclick = () => goRoom(i);
  td.appendChild(b); tr.appendChild(td); $('rooms').appendChild(tr);
});
if (house.areas && house.areas.length) {
  house.areas.forEach(([k, v]) => {
    const tr = document.createElement('tr');
    const a = document.createElement('td'); a.textContent = k;
    const b = document.createElement('td'); b.className = 'n'; b.textContent = v + '㎡';
    tr.append(a, b); $('areas').appendChild(tr);
  });
} else $('areasBox').hidden = true;

$('loading').remove();

// ---------- 장면 ----------
const view = $('view'), cv = $('cv');
const H = house.ceilingM || 2.3, HEAD = house.doorHeadM || 2.1, R = 230;
const fr = house.floor.rectMm;
const CX = (fr[0] + fr[2]) / 2, CY = (fr[1] + fr[3]) / 2;
const wx = x => (x - CX) / 1000, wz = y => (y - CY) / 1000;

const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, .05, 120);
const darkQ = matchMedia('(prefers-color-scheme: dark)');
const skyCol = () => { scene.background = new THREE.Color(darkQ.matches ? 0x1c222b : 0xdfe6ee); };
skyCol();
darkQ.addEventListener('change', skyCol);

scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc3ad, .85));
const sun = new THREE.DirectionalLight(0xffffff, .55); sun.position.set(-4, 9, 7); scene.add(sun);
const sun2 = new THREE.DirectionalLight(0xffffff, .25); sun2.position.set(5, 6, -6); scene.add(sun2);

const FW = (fr[2] - fr[0]) / 1000, FD = (fr[3] - fr[1]) / 1000;
const floorMat = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
new THREE.TextureLoader().load(floorUrl, t => {
  t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  floorMat.map = t; floorMat.color.set(0xffffff); floorMat.needsUpdate = true;
  floorTex = t; topMats.forEach(applyTop);
});
// 설비 윗면에 평면도 그림의 같은 자리를 붙여서, 개수대·가스레인지·변기 모양이 그대로 보이게 해요
let floorTex = null; const topMats = [];
function applyTop(m) {
  if (!floorTex) return;
  const r = m.userData.r, t = floorTex.clone(); t.needsUpdate = true;
  // 상자 윗면은 v가 +z(도면 아래쪽) 방향이라 세로를 뒤집어 붙여요
  t.repeat.set((r[2] - r[0]) / (fr[2] - fr[0]), -(r[3] - r[1]) / (fr[3] - fr[1]));
  t.offset.set((r[0] - fr[0]) / (fr[2] - fr[0]), 1 - (r[1] - fr[1]) / (fr[3] - fr[1]));
  m.map = t; m.color.set(0xffffff); m.needsUpdate = true;
}
function topMat(r, color) { const m = new THREE.MeshStandardMaterial({ color, roughness: .5 }); m.userData.r = r; topMats.push(m); applyTop(m); return m; }
const floor = new THREE.Mesh(new THREE.PlaneGeometry(FW, FD), floorMat);
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: 0xe4e1da }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -.01; scene.add(ground);

const struct = new THREE.Group(), upper = new THREE.Group(); scene.add(struct, upper);
const side = new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: .95 });
const top = new THREE.MeshBasicMaterial({ color: 0x26282b });
const wallMats = [side, side, top, side, side, side];
const frameM = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: .6 });
const frameMats = [frameM, frameM, top, frameM, frameM, frameM];
const glass = new THREE.MeshStandardMaterial({ color: 0xa9d3ea, transparent: true, opacity: .32, roughness: .05, metalness: .1, depthWrite: false });
function box(r, y0, y1, mat, group) {
  const w = (r[2] - r[0]) / 1000, d = (r[3] - r[1]) / 1000, h = y1 - y0;
  if (w <= 0 || d <= 0 || h <= 0) return;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(wx((r[0] + r[2]) / 2), y0 + h / 2, wz((r[1] + r[3]) / 2)); group.add(m);
}
const walls = house.walls || [], windows = house.windows || [], doors = house.doors || [], entry = house.entryDoors || [], fixtures = house.fixtures || [];
walls.forEach(r => box(r, 0, H, wallMats, struct));
windows.forEach(w => {
  const r = w.rectMm, sill = w.sillM || 0;
  if (sill > 0) box(r, 0, sill, frameMats, struct);
  box(r, HEAD, H, frameMats, upper);
  const cy = (r[1] + r[3]) / 2, cx = (r[0] + r[2]) / 2, horiz = (r[2] - r[0]) > (r[3] - r[1]);
  box(horiz ? [r[0], cy - 12, r[2], cy + 12] : [cx - 12, r[1], cx + 12, r[3]], sill, HEAD, glass, upper);
});
doors.forEach(d => box(d.rectMm, HEAD, H, wallMats, upper));
const doorMat = new THREE.MeshStandardMaterial({ color: 0x7b6a58, roughness: .7 });
entry.forEach(d => { const r = d.rectMm; box(r, HEAD, H, wallMats, upper); box([r[0] + 10, r[1], r[2] - 10, r[3]], 0, HEAD, doorMat, upper); });
// ---------- 붙박이 설비 ----------
const M = {
  white: new THREE.MeshStandardMaterial({ color: 0xfbfbfa, roughness: .25 }),
  cab: new THREE.MeshStandardMaterial({ color: 0xf1eee8, roughness: .6 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: .7 }),
  shaft: new THREE.MeshStandardMaterial({ color: 0x8d9198, roughness: .9 }),
  water: new THREE.MeshStandardMaterial({ color: 0xdfe9ef, roughness: .1 })
};
const mats6 = (sideM, topM) => [sideM, sideM, topM, sideM, sideM, sideM];
// 벽이 가까운 쪽(변기 물탱크 방향)을 찾아요
function wallSide(r) {
  const near = (x, y) => walls.some(w => x >= w[0] - 160 && x <= w[2] + 160 && y >= w[1] - 160 && y <= w[3] + 160);
  const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, horiz = r[2] - r[0] >= r[3] - r[1];
  const a = horiz ? near(r[0] - 60, cy) : near(cx, r[1] - 60), b = horiz ? near(r[2] + 60, cy) : near(cx, r[3] + 60);
  return { horiz, start: a && !b ? true : (!a && b ? false : (horiz ? true : true)) };
}
function toilet(r) {
  const { horiz, start } = wallSide(r), L = horiz ? r[2] - r[0] : r[3] - r[1], D = horiz ? r[3] - r[1] : r[2] - r[0];
  const tank = Math.min(200, L * .3), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
  // 물탱크
  const tr = horiz ? (start ? [r[0], cy - D * .45, r[0] + tank, cy + D * .45] : [r[2] - tank, cy - D * .45, r[2], cy + D * .45])
                   : (start ? [cx - D * .45, r[1], cx + D * .45, r[1] + tank] : [cx - D * .45, r[3] - tank, cx + D * .45, r[3]]);
  box(tr, 0, .78, M.white, struct);
  // 변기 몸체(타원 기둥)와 시트
  const bl = (L - tank) / 1000, bw = D / 1000 * .9;
  const g = new THREE.CylinderGeometry(.5, .42, .4, 28); const bowl = new THREE.Mesh(g, M.white);
  const bx = horiz ? (start ? r[0] + tank + (L - tank) / 2 : r[2] - tank - (L - tank) / 2) : cx;
  const bz = horiz ? cy : (start ? r[1] + tank + (L - tank) / 2 : r[3] - tank - (L - tank) / 2);
  bowl.scale.set(horiz ? bl : bw, 1, horiz ? bw : bl); bowl.position.set(wx(bx), .2, wz(bz)); struct.add(bowl);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .03, 28), M.cab);
  seat.scale.copy(bowl.scale); seat.position.set(wx(bx), .415, wz(bz)); struct.add(seat);
}
function tub(r) {
  const t = 70, h = .55;
  box([r[0], r[1], r[2], r[1] + t], 0, h, M.white, struct); box([r[0], r[3] - t, r[2], r[3]], 0, h, M.white, struct);
  box([r[0], r[1] + t, r[0] + t, r[3] - t], 0, h, M.white, struct); box([r[2] - t, r[1] + t, r[2], r[3] - t], 0, h, M.white, struct);
  box([r[0] + t, r[1] + t, r[2] - t, r[3] - t], 0, .14, M.white, struct);
  box([r[0] + t, r[1] + t, r[2] - t, r[3] - t], .14, .36, M.water, struct);
}
fixtures.forEach(f => {
  const parts = f.parts && f.parts.length ? f.parts : [f.rectMm];
  const kind = f.kind || (f.heightM >= 2.2 ? 'shaft' : null);
  if (kind === 'shaft') return parts.forEach(r => box(r, 0, H, M.shaft, struct));
  if (kind === 'toilet') return toilet(f.rectMm);
  if (kind === 'tub') return tub(f.rectMm);
  if (kind === 'basin') return parts.forEach(r => { box(r, 0, .8, M.cab, struct); box(r, .8, .86, mats6(M.white, topMat(r, 0xffffff)), struct); });
  if (kind === 'counter') return parts.forEach(r => { box(r, .1, .82, M.cab, struct); box([r[0] + 50, r[1] + 50, r[2] - 50, r[3] - 50], 0, .1, M.shaft, struct); box(r, .82, .87, mats6(M.white, topMat(r, 0xf4f4f2)), struct); });
  if (kind === 'tall') return parts.forEach(r => box(r, 0, 2.1, mats6(M.cab, topMat(r, 0xf1eee8)), struct));
  if (kind === 'cabinet') return parts.forEach(r => box(r, 0, f.heightM || 2.1, mats6(M.wood, topMat(r, 0xe6dccb)), struct));
  parts.forEach(r => box(r, 0, f.heightM || .85, new THREE.MeshStandardMaterial({ color: f.color || '#f2f1ec', roughness: .8 }), struct));
});

const ceil = new THREE.Mesh(new THREE.PlaneGeometry(FW, FD), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
ceil.rotation.x = Math.PI / 2; ceil.position.y = H; ceil.visible = false; scene.add(ceil);

// 방 이름표
function label(lines, scale) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = lines[1] ? 200 : 120;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = 'rgba(255,255,255,.92)';
  x.font = '800 64px "Noto Sans KR",sans-serif'; x.fillStyle = '#1b1d1f';
  x.strokeText(lines[0], 256, 58); x.fillText(lines[0], 256, 58);
  if (lines[1]) { x.font = '500 46px "Noto Sans KR",sans-serif'; x.strokeText(lines[1], 256, 140); x.fillStyle = '#2346c8'; x.fillText(lines[1], 256, 140); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(scale, scale * c.height / c.width, 1); return s;
}
const labels = new THREE.Group(); scene.add(labels);
function makeLabels() {
  labels.clear();
  rooms.forEach(r => {
    const s = label([r.name, r.areaM2 ? r.areaM2.toFixed(2) + '㎡' : ''], r.areaM2 > 5 ? 1.5 : 1.1);
    s.position.set(wx(r.posMm[0]), 1.5, wz(r.posMm[1])); labels.add(s);
  });
}
makeLabels();
if (document.fonts) document.fonts.ready.then(makeLabels);

// 3인칭 캐릭터
const avatar = new THREE.Group();
const am = new THREE.MeshStandardMaterial({ color: 0x2346c8, roughness: .6 });
const body = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, 1.15, 20), am); body.position.y = .72; avatar.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 20, 16), new THREE.MeshStandardMaterial({ color: 0xf0c9a5 })); head.position.y = 1.47; avatar.add(head);
const nose = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, .12), am); nose.position.set(0, 1.1, -.2); avatar.add(nose);
avatar.visible = false; scene.add(avatar);

// 충돌 판정 (mm)
const COL = walls.concat(...fixtures.map(f => f.parts && f.parts.length ? f.parts : [f.rectMm]), windows.map(w => w.rectMm), entry.map(d => d.rectMm));
function free(x, z) {
  const X = x * 1000 + CX, Y = z * 1000 + CY;
  for (const r of COL) { const dx = Math.max(r[0] - X, 0, X - r[2]), dy = Math.max(r[1] - Y, 0, Y - r[3]); if (dx * dx + dy * dy < R * R) return false; }
  return true;
}

// ---------- 조작 ----------
const orbit = new THREE.OrbitControls(camera, cv);
orbit.enableDamping = true; orbit.maxPolarAngle = 1.48; orbit.minDistance = 2; orbit.maxDistance = 30;
let touched = false;
cv.addEventListener('pointerdown', () => touched = true, { once: true });
cv.addEventListener('wheel', () => touched = true, { once: true });
function fitOverview() {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2, hf = Math.atan(Math.tan(v) * camera.aspect);
  const d = Math.max((FW / 2 + 1.2) / Math.tan(hf), (FD / 2 + 1.5) / Math.tan(v)) * 1.05;
  orbit.target.set(0, 0, .3); camera.position.set(0, d * .84, .3 + d * .54); camera.lookAt(orbit.target); orbit.update();
}

let mode = 'ov', measuring = false, low = false, ovPos = null;
const st = house.start || { posMm: rooms[0] ? rooms[0].posMm : [CX, CY], lookAtMm: [CX, fr[3]] };
const P = { x: wx(st.posMm[0]), z: wz(st.posMm[1]), yaw: 0, pitch: -.05 };
P.yaw = Math.atan2(-(wx(st.lookAtMm[0]) - P.x), -(wz(st.lookAtMm[1]) - P.z));
placeNear(P.x, P.z);

const hintEl = $('hint'), joy = $('joy'), knob = $('knob');
const coarse = matchMedia('(pointer:coarse)').matches;
const HINTS = { ov: '<b>드래그</b> 회전 · <b>휠</b> 확대 · <b>오른쪽 드래그</b> 이동', fp: '<b>W A S D</b> 이동 · <b>드래그</b> 둘러보기 · <b>Shift</b> 빨리 걷기', tp: '<b>W A S D</b> 이동 · <b>드래그</b> 방향 바꾸기', meas: '바닥의 <b>두 지점</b>을 차례로 누르세요' };
const btn = { ov: $('m-ov'), fp: $('m-fp'), tp: $('m-tp') };
const tMeas = $('t-meas'), tLow = $('t-low');
function setMode(m) {
  if (mode === 'ov' && m !== 'ov') ovPos = camera.position.clone();
  if (m === 'ov' && mode !== 'ov' && ovPos) { camera.position.copy(ovPos); camera.lookAt(orbit.target); }
  mode = m; for (const k in btn) btn[k].setAttribute('aria-pressed', k === m);
  orbit.enabled = m === 'ov'; camera.fov = m === 'fp' ? 75 : 60; camera.updateProjectionMatrix();
  ceil.visible = m === 'fp'; avatar.visible = m === 'tp';
  joy.hidden = !(coarse && m !== 'ov');
  if (m !== 'ov' && measuring) setMeas(false);
  if (m !== 'ov' && low) setLow(false);
  labels.children.forEach(s => s.material.opacity = m === 'fp' ? .85 : 1); labels.position.y = m === 'fp' ? .6 : 0;
  hintEl.innerHTML = measuring ? HINTS.meas : HINTS[m];
  cv.focus();
}
function setMeas(on) { measuring = on; tMeas.setAttribute('aria-pressed', on); if (on && mode !== 'ov') setMode('ov'); hintEl.innerHTML = on ? HINTS.meas : HINTS[mode]; }
function setLow(on) { low = on; tLow.setAttribute('aria-pressed', on); struct.scale.y = on ? .42 : 1; upper.visible = !on; labels.position.y = on ? -.6 : 0; if (on && mode !== 'ov') setMode('ov'); }
btn.ov.onclick = () => setMode('ov'); btn.fp.onclick = () => setMode('fp'); btn.tp.onclick = () => setMode('tp');
tMeas.onclick = () => setMeas(!measuring); tLow.onclick = () => setLow(!low);
hintEl.innerHTML = HINTS.ov;
if (params.get('low') === '1') setLow(true);

function placeNear(x, z) {
  for (let a = 0; a < 40; a++) for (let k = 0; k < 8; k++) {
    const ang = k * Math.PI / 4, rr = a * .08, nx = x + Math.cos(ang) * rr, nz = z + Math.sin(ang) * rr;
    if (free(nx, nz)) { P.x = nx; P.z = nz; return; }
  }
}
function goRoom(i) {
  const x = wx(rooms[i].posMm[0]), z = wz(rooms[i].posMm[1]);
  if (mode === 'ov') {
    const off = camera.position.clone().sub(orbit.target); off.setLength(Math.min(off.length(), 6.5));
    orbit.target.set(x, 0, z); camera.position.copy(orbit.target).add(off);
  } else {
    placeNear(x, z);
  }
  if (innerWidth <= 760) view.scrollIntoView({ behavior: 'smooth' });
}

const keys = {};
addEventListener('keydown', e => { keys[e.code] = true; if (mode !== 'ov' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let drag = null;
cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId }; if (mode !== 'ov') cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId || mode === 'ov') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  P.yaw -= dx * .005; if (mode === 'fp') P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch - dy * .004));
});
cv.addEventListener('pointerup', e => {
  if (drag && mode === 'ov' && measuring && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) measureAt(e);
  drag = null;
});

// 휴대폰 조이스틱
let jx = 0, jy = 0, jid = null;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  jx = x; jy = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`;
}
joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); joyMove(e); e.stopPropagation(); });
joy.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e); });
const joyEnd = e => { if (e.pointerId === jid) { jid = null; jx = jy = 0; knob.style.transform = ''; } };
joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);

// 줄자
const ACC = 0x2346c8, mGroup = new THREE.Group(); scene.add(mGroup);
let mA = null;
const measVal = $('measVal'), measTip = $('measTip'), measClear = $('measClear');
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function dot(p) { const s = new THREE.Mesh(new THREE.SphereGeometry(.06, 16, 12), new THREE.MeshBasicMaterial({ color: ACC, depthTest: false })); s.renderOrder = 10; s.position.copy(p); s.position.y = .03; mGroup.add(s); }
function measureAt(e) {
  const r = cv.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(plane, p)) return;
  if (!mA || mGroup.children.length >= 4) { mGroup.clear(); mA = p.clone(); dot(p); measVal.textContent = '두 번째 지점을 누르세요'; measTip.textContent = '첫 지점을 찍었어요.'; measClear.hidden = false; return; }
  dot(p);
  const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([mA.clone().setY(.03), p.clone().setY(.03)]), new THREE.LineBasicMaterial({ color: ACC, depthTest: false }));
  ln.renderOrder = 9; mGroup.add(ln);
  const mm = Math.round(mA.distanceTo(p) * 100) * 10;
  const s = label([mm.toLocaleString('ko-KR') + ' mm'], 1.4); s.material.depthTest = false; s.renderOrder = 11;
  s.position.copy(mA).add(p).multiplyScalar(.5); s.position.y = .35; mGroup.add(s);
  measVal.textContent = mm.toLocaleString('ko-KR') + ' mm'; measTip.textContent = '약 ' + (mm / 10).toLocaleString('ko-KR') + ' cm예요. 다시 누르면 새로 재요.'; mA = null;
}
measClear.onclick = () => { mGroup.clear(); mA = null; measVal.textContent = '줄자로 재보세요'; measTip.textContent = '위의 줄자를 켜고 바닥의 두 지점을 누르면 거리가 mm로 나와요.'; measClear.hidden = true; };

new ResizeObserver(() => {
  const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (!touched && mode === 'ov') { fitOverview(); const cam = (params.get('cam') || '').split(',').map(Number); if (cam.length === 6 && cam.every(isFinite)) { camera.position.set(cam[0], cam[1], cam[2]); orbit.target.set(cam[3], cam[4], cam[5]); orbit.update(); } }
}).observe(view);

// ---------- 매 프레임 ----------
const clock = new THREE.Clock();
function step(dt) {
  const run = keys.ShiftLeft || keys.ShiftRight;
  P.yaw += (((keys.ArrowLeft || keys.KeyQ) ? 1 : 0) - ((keys.ArrowRight || keys.KeyE) ? 1 : 0)) * dt * 1.8;
  let f = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - jy;
  let s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + jx;
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const sp = (run ? 2.6 : 1.4) * dt;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp;
  if (dx && free(P.x + dx, P.z)) P.x += dx;
  if (dz && free(P.x, P.z + dz)) P.z += dz;
  if (mode === 'fp') { camera.position.set(P.x, 1.6, P.z); camera.rotation.order = 'YXZ'; camera.rotation.set(P.pitch, P.yaw, 0); }
  else {
    avatar.position.set(P.x, 0, P.z); avatar.rotation.y = P.yaw;
    camera.position.set(P.x - fx * 2.4, 3.1, P.z - fz * 2.4); camera.lookAt(P.x + fx * 1.2, .9, P.z + fz * 1.2);
  }
}
(function tick() {
  const dt = Math.min(clock.getDelta(), .05);
  if (mode === 'ov') orbit.update(); else step(dt);
  renderer.render(scene, camera); requestAnimationFrame(tick);
})();
})();
