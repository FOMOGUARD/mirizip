// 반려동물(고등어 고양이·토이푸들): 모델 models/cat.bin·dog.bin (만드는 코드 tools/models/pet.py)
// 걸은 거리에 맞춰 네 발을 디뎌서 발이 바닥에서 미끄러지지 않아요. 천천히는 한 발씩(걷기), 빠르면 대각선 두 발씩(총총걸음) 디뎌요.
(function (root) {
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, fr = x => x - Math.floor(x);
  // C: 한 바퀴에 나아가는 거리(보폭, m), up: 발 드는 높이, trot: 총총걸음으로 바뀌는 빠르기(m/s)
  const KIND = {
    cat: { C: [.24, .20, .46], up: .030, trot: [1.25, 1.8], run: [2.1, 2.9], in: .45, bob: .0035, sway: 1, fur: { hairs: 620, layers: 6, curl: 0 } },
    dog: { C: [.20, .15, .44], up: .034, trot: [.55, .95], run: [2.3, 3.1], in: .15, bob: .0085, sway: .7, fur: { hairs: 330, layers: 7, curl: 1 } }
  };
  // ---------- 털: 겉면을 몇 겹 겹쳐 그리고, 겹마다 털 가닥 자리만 남겨서 보송한 윤곽을 만들어요 ----------
  function furMat(THREE, o) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, envMapIntensity: .3 }), base = m.onBeforeCompile; m.userData.cloth = !o.curl;
    m.onBeforeCompile = function (sh, r) {
      if (base) base.call(this, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float shell, furLen; varying vec3 vFur; varying float vSh, vFl;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFur = position; vSh = shell; vFl = furLen; transformed += (normal * shell + vec3(0., ${o.curl ? '-.1' : '-.3'}, ${o.curl ? '.05' : '.55'}) * shell * shell) * furLen;`);   // 털끝은 뒤·아래로 누워요
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vFur; varying float vSh, vFl;
          float fH(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 q = vFur * ${o.hairs.toFixed(1)}; ${o.curl ? 'q += 1.1 * sin(q.yzx * .55 + vSh * 2.2);' : ''} vec3 c = floor(q); float id = fH(c + 61.), tip = .45 + .55 * id, d = length(fract(q) - .5);
            if (vSh > .01 && (vFl < .0004 || vSh > tip || d > .78 * (1. - .72 * vSh / tip))) discard;
            diffuseColor.rgb *= mix(1., mix(${o.curl ? '.80' : '.76'}, 1.12, vSh) * (${o.curl ? '.96 + .08' : '.92 + .16'} * id), smoothstep(.0004, .003, vFl)); }`);
    };
    const key = m.customProgramCacheKey; m.customProgramCacheKey = function () { return (key ? key.call(this) : '') + 'fur' + o.curl; }; return m;
  }
  function parse(THREE, ab, kind) {
    const dv = new DataView(ab), n = dv.getUint32(4, true); if (dv.getUint32(0, false) !== 0x4d535031) throw new Error('pet');
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), b = 8 + n, bones = [], by = {}, K = KIND[kind];
    head.bones.forEach(([name, p, at]) => { const o = new THREE.Bone(), q = p < 0 ? [0, 0, 0] : head.bones[p][2]; o.name = name; o.position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]); o.userData.rest = o.position.clone(); o.userData.at = at; if (p >= 0) bones[p].add(o); bones.push(o); by[name] = o; });
    const g = new THREE.Group(), pose = new THREE.Group(); g.add(pose); pose.add(bones[0]); pose.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(bones), F = (src, k, sq) => Float32Array.from(src, v => sq ? v * k * v * k : v * k);
    const LOOK = { skin: { roughness: .7, envMapIntensity: .35 }, nose: { roughness: .38, envMapIntensity: .5 }, eye: { roughness: .12, envMapIntensity: .7 } };
    head.parts.forEach(([mat, nv, ni, s, oP, oN, oC, oJ, oW, oI, oF]) => {
      const fur = mat === 'fur', geo = fur ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(), at = (k, a, c, nz) => geo.setAttribute(k, new THREE.BufferAttribute(a, c, nz));
      at('position', F(new Int16Array(ab, b + oP, nv * 3), s / 32767), 3); at('normal', F(new Int8Array(ab, b + oN, nv * 3), 1 / 127), 3); at('color', F(new Uint8Array(ab, b + oC, nv * 3), 1 / 255, true), 3);
      at('skinIndex', new Uint8Array(ab.slice(b + oJ, b + oJ + nv * 4)), 4); at('skinWeight', new Uint8Array(ab.slice(b + oW, b + oW + nv * 4)), 4, true); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ab.slice(b + oI, b + oI + ni * 2)), 1));
      if (fur) { at('furLen', F(new Uint8Array(ab, b + oF, nv), 1e-4), 1); const L = K.fur.layers + 1; geo.instanceCount = L; geo.setAttribute('shell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: L }, (_, i) => i / (L - 1)), 1)); }
      const m = new THREE.SkinnedMesh(geo, mat === 'glint' ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }) : fur ? furMat(THREE, K.fur) : new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, LOOK[mat])));
      m.castShadow = false; m.receiveShadow = mat !== 'glint'; m.frustumCulled = false; pose.add(m); m.bind(skel, new THREE.Matrix4());
      if (fur) {   // 그림자는 털 겹마다 그리지 않고 몸 한 겹으로만 만들어요
        const sg = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) sg.setAttribute(k, geo.attributes[k]); sg.setIndex(geo.index);
        const c = new THREE.SkinnedMesh(sg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); c.castShadow = true; c.frustumCulled = false; pose.add(c); c.bind(skel, new THREE.Matrix4()); }
    });
    // 발밑 그늘: 집 안은 햇빛 그림자가 옅어서, 바닥에 떠 보이지 않게 부드러운 그늘을 깔아요
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(60,40,24,.42)'); gr.addColorStop(.45, 'rgba(60,40,24,.26)'); gr.addColorStop(1, 'rgba(60,40,24,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(.26, .50), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(0, .017, .02); g.add(sh);
    const at = k => by[k].userData.at, tails = Object.keys(by).filter(k => /^tail/.test(k)).length, V = (a, c) => [c[1] - a[1], c[2] - a[2]], len = v => Math.hypot(v[0], v[1]), ang = v => Math.atan2(v[1], v[0]);
    const legs = [['h', 'R', 0], ['f', 'R', 1], ['h', 'L', 2], ['f', 'L', 3]].map(([t, S]) => {
      const N = (t === 'f' ? ['scap', 'fup', 'flo', 'fme', 'fpa'] : [null, 'hup', 'hlo', 'hme', 'hpa']).map(k => k && k + S), P = N.map(k => k && at(k)), a = V(P[1], P[2]), c = V(P[2], P[3]), m = V(P[3], P[4]);
      return { front: t === 'f', side: S === 'R' ? 1 : -1, root: by[t === 'f' ? 'chest' : 'hips'], b: N.map(k => k && by[k]), P, l1: len(a), l2: len(c), a0: ang(a), c0: ang(c), m, bend: Math.sign(a[0] * c[1] - a[1] * c[0]) };
    });
    return { group: g, pose, by, kind, legs, tails, M: new THREE.Matrix4(), M2: new THREE.Matrix4(), v: new THREE.Vector3() };
  }
  // 가슴·엉덩이 뼈가 놓인 자리 (몸 기준)
  function local(o, top, out, tmp) { out.identity(); for (let b = o; b && b !== top; b = b.parent) { b.updateMatrix(); tmp.copy(b.matrix); out.premultiply(tmp); } return out; }
  // 발끝 자리(x, y, z)와 발목 기울기에 맞춰 어깨(엉덩이)·무릎·발목을 굽혀요
  function leg(m, L, x, y, z, heel, toe, swing) {
    local(L.root, m.pose, m.M, m.M2); const e = m.M.elements, pitch = Math.atan2(e[6], e[5]); m.M2.copy(m.M).invert(); const t = m.v.set(x, y, z).applyMatrix4(m.M2), r = L.root.userData.at, P = L.P;
    let J = [P[1][1] - r[1], P[1][2] - r[2]], sc = 0;
    if (L.front) { const S = [P[0][1] - r[1], P[0][2] - r[2]], d = [J[0] - S[0], J[1] - S[1]]; sc = clamp((t.z - (P[4][2] - r[2])) * -2.4, -.36, .36) * -1; J = [S[0] + d[0] * Math.cos(sc) - d[1] * Math.sin(sc), S[1] + d[0] * Math.sin(sc) + d[1] * Math.cos(sc)]; L.b[0].rotation.x = sc; }   // 어깨뼈가 앞뒤로 미끄러져요
    const h = heel - pitch, W = [t.y - (L.m[0] * Math.cos(h) - L.m[1] * Math.sin(h)), t.z - (L.m[0] * Math.sin(h) + L.m[1] * Math.cos(h))], dy = W[0] - J[0], dz = W[1] - J[1];
    const D = clamp(Math.hypot(dy, dz), .03, (L.l1 + L.l2) * .996), A = Math.acos(clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1)), a = Math.atan2(dz, dy) - L.bend * A, ey = J[0] + Math.cos(a) * L.l1, ez = J[1] + Math.sin(a) * L.l1, n = D / Math.hypot(dy, dz), c = Math.atan2(J[1] + dz * n - ez, J[0] + dy * n - ey);
    const wrap = q => Math.atan2(Math.sin(q), Math.cos(q)), r1 = wrap(a - L.a0) - sc, r2 = wrap(c - L.c0) - sc - r1;
    const X = P[1][0] - r[0]; L.b[1].rotation.set(r1, 0, clamp((t.x - X - (P[4][0] - P[1][0])) / Math.max(.08, -dy), -.5, .5)); L.b[2].rotation.x = r2; L.b[3].rotation.x = h - sc - r1 - r2; L.b[4].rotation.x = toe - heel;
  }
  // moved: 이번 프레임에 실제로 움직인 거리(m), turn: 몸을 돌린 각도(rad), dt: 초
  function animate(m, s, moved, turn, dt, now) {
    const K = KIND[m.kind], cat = m.kind === 'cat', by = m.by, v = dt > 0 ? moved / dt : 0, k = q => Math.min(1, dt * q);
    s.v = (s.v || 0) + (v - (s.v || 0)) * k(10); s.w = (s.w || 0) + ((v > .06 ? clamp(v / .45, .4, 1) : 0) - (s.w || 0)) * k(8); s.turn = (s.turn || 0) + ((dt > 0 ? clamp(turn / dt, -5, 5) : 0) - (s.turn || 0)) * k(7);
    const w = s.w, trot = ss(K.trot[0], K.trot[1], s.v), run = ss(K.run[0], K.run[1], s.v), C = clamp(K.C[0] + K.C[1] * s.v, .22, K.C[2] + .28 * run), st = mix(mix(.62, .5, trot), .36, run), a = C * st / 2;
    s.ph = (s.ph || 0) + moved / C; const bend = clamp(s.turn * .085, -.3, .3), off = mix(mix(.25, .5, trot), .42, run), gap = mix(.5, .16, run), ph = s.ph, br = Math.sin(now * (cat ? 2 : 2.7)), idle = 1 - w;
    // 몸통: 걸을 때 어깨와 엉덩이가 번갈아 오르내리고, 도는 쪽으로 허리가 휘어요
    const c1 = Math.cos(TAU * ph), s1 = Math.sin(TAU * ph), c2 = Math.cos(TAU * 2 * (ph + .06)), H = by.hips, hy = -.003 * w - .008 * run - (cat ? .004 * w : 0) + c2 * K.bob * w * (1 + trot);
    H.position.set(s1 * .0035 * w * K.sway, H.userData.rest.y + hy, H.userData.rest.z); const gal = Math.sin(TAU * (ph + .1)) * run;
    H.rotation.set(gal * .16, -c1 * .075 * w * (1 - run) + bend * .5, s1 * .05 * w * K.sway * (1 - run)); by.spine.rotation.set(-gal * .17, c1 * .06 * w * (1 - run) - bend * .9 * -1, -s1 * .03 * w); by.chest.rotation.set(-gal * .17 + br * .006 * idle, c1 * .06 * w * (1 - run) + bend * .8, -s1 * .05 * w * (1 - run));
    // 고개: 걸을 때는 앞을 보고 거의 흔들리지 않아요. 멈추면 가끔 두리번거려요
    const look = Math.sin(now * .37) * Math.sin(now * .23 + 1) * .6 * idle, tilt = (cat ? .05 : .16) * Math.sin(now * .31 + 2) * ss(.55, .9, Math.sin(now * .47)) * idle;
    by.neck.rotation.set((cat ? .16 : .04) * w + .22 * run + br * .008 * idle + c2 * .03 * w * trot, look * .45 + bend * .6 - c1 * .03 * w, 0); by.head.rotation.set((cat ? -.13 : -.04) * w - .2 * run + gal * .1 - hy * 2, look * .55 + bend * .5 - c1 * .015 * w, tilt);
    // 네 발: 뒤 오른발 → 앞 오른발 → 뒤 왼발 → 앞 왼발
    for (const L of m.legs) {
      const u = fr(ph + (L.side < 0 ? gap : 0) + (L.front ? 1 - off : 0)), P = L.P[4]; let f, y = 0, heel, toe;
      if (u < st) { const t = u / st; f = a * (1 - 2 * t); heel = L.front ? .62 * ss(.68, 1, t) : .1 - .35 * ss(0, .5, t) + .95 * ss(.5, 1, t); toe = .5 * ss(.82, 1, t); y = .010 * ss(.82, 1, t); }
      else { const t = (u - st) / (1 - st); f = -a + 2 * a * ss(-.05, .98, t); y = mix(.010, 0, t) + Math.sin(Math.PI * Math.pow(t, .8)) * (K.up + .02 * run); heel = L.front ? .62 + 1.0 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - .62 * t : mix(.7, .1, ss(.1, 1, t)) + .25 * Math.sin(Math.PI * t); toe = (L.front ? 1.3 : .9) * Math.sin(Math.PI * Math.pow(t, .7)) + .5 * (1 - t) - .15 * Math.sin(Math.PI * t) * t; }
      const x = P[0] * (1 - K.in * w * (1 - run)), stand = (L.front ? 1 : -1) * L.side * .006 * idle;
      leg(m, L, x + Math.sin(bend) * (P[2]) * .8 * w, P[1] + y * w, P[2] - f * w * .97 - stand, heel * w, toe * w);
    }
    // 꼬리: 고양이는 세워서 끝을 살랑, 강아지는 좌우로 흔들흔들
    s.tx = (s.tx || 0) + ((cat ? mix(.62, 1, w) - .75 * run : 1 - .2 * run) - (s.tx || 0)) * k(3);
    for (let i = 0; i < m.tails; i++) { const T = by['tail' + i].rotation, q = i / Math.max(1, m.tails - 1);
      if (cat) { const up = [.62, .36, .16, 0, -.3, -.5][i] * s.tx; T.set(-up, 0, 0); T.y = Math.sin(now * 1.25 - i * .75) * (.04 + .16 * q) * (.6 + .4 * idle) + (i ? 0 : -bend * .8); T.z = Math.sin(now * .9 - i * .6) * .10 * q; }
      else T.set(-[.95, .32, .12][i] * s.tx, Math.sin(now * mix(8.5, 12, w) - i * .5) * [.30, .22, .12][i] * (.55 + .45 * Math.max(w, ss(-.2, .5, Math.sin(now * .6)))) - (i ? 0 : bend * .5), 0); }
    // 귀와 눈
    for (const [S, n, o] of [['R', 1, 0], ['L', -1, 2.1]]) { const fl = Math.pow(Math.max(0, Math.sin(now * .83 + o * 1.7)), 60); const E = by['ear' + S].rotation;
      if (cat) E.set(.35 * run + fl * .12, -n * (.1 * Math.sin(now * .5 + o) * idle + fl * .45), -n * (.06 * run)); else { s.ear = (s.ear || 0) + ((c2 * .20 * trot + .45 * run) * w - (s.ear || 0)) * k(14); E.set(.25 * run + c2 * .05 * w, 0, n * (.05 * w + Math.max(-.1, s.ear) + fl * .15)); }
      const bl = fr(now / (cat ? 4.6 : 3.7)), dur = cat ? .07 : .045, lid = bl < dur ? Math.sin(Math.PI * bl / dur) : 0; by['lid' + S].rotation.x = (cat ? .66 : 1) - 1.45 * lid; }
  }
  root.MirijipPets = { parse, animate, KIND };
})(typeof window !== 'undefined' ? window : globalThis);
