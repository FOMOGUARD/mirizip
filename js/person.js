// 3인칭 캐릭터: 키 161cm 성인 여성 (모델 models/person.bin, 만드는 코드 tools/models/person.py)
// 걸은 거리에 맞춰 발을 디뎌서 발이 바닥에서 미끄러지지 않아요.
(function (root) {
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const L1 = .39, L2 = .377, HIP = .845, ANK = .078;   // 허벅지·종아리 길이, 고관절·발목 높이 (m)
  function parse(THREE, ab) {
    const dv = new DataView(ab), n = dv.getUint32(4, true); if (dv.getUint32(0, false) !== 0x4d535031) throw new Error('person');
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), b = 8 + n, bones = [], by = {};
    head.bones.forEach(([name, p, at]) => { const o = new THREE.Bone(), q = p < 0 ? [0, 0, 0] : head.bones[p][2]; o.name = name; o.position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]); o.userData.rest = o.position.clone(); if (p >= 0) bones[p].add(o); bones.push(o); by[name] = o; });
    const g = new THREE.Group(), pose = new THREE.Group(); g.add(pose); pose.add(bones[0]); pose.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(bones), F = (src, k, sq) => Float32Array.from(src, v => sq ? v * k * v * k : v * k);
    const LOOK = { skin: { roughness: .62, envMapIntensity: .4 }, cloth: { roughness: .92, envMapIntensity: .28 }, hair: { roughness: .5, envMapIntensity: .55 }, eye: { roughness: .22, envMapIntensity: .5 } };
    head.parts.forEach(([mat, nv, ni, s, oP, oN, oC, oJ, oW, oI]) => {
      const geo = new THREE.BufferGeometry(), at = (k, a, c, nz) => geo.setAttribute(k, new THREE.BufferAttribute(a, c, nz));
      at('position', F(new Int16Array(ab, b + oP, nv * 3), s / 32767), 3); at('normal', F(new Int8Array(ab, b + oN, nv * 3), 1 / 127), 3); at('color', F(new Uint8Array(ab, b + oC, nv * 3), 1 / 255, true), 3);
      at('skinIndex', new Uint8Array(ab.slice(b + oJ, b + oJ + nv * 4)), 4); at('skinWeight', new Uint8Array(ab.slice(b + oW, b + oW + nv * 4)), 4, true); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ab.slice(b + oI, b + oI + ni * 2)), 1));
      const m = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, LOOK[mat]))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; pose.add(m); m.bind(skel, new THREE.Matrix4());
    });
    return { group: g, by };
  }
  // 모델을 못 받았을 때 쓰는 단순한 모양 (키는 같아요)
  function simple(THREE) {
    const g = new THREE.Group(), M = c => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: .8 });
    const add = (geo, c, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, M(c)); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); };
    const S = new THREE.SphereGeometry(1, 20, 14), C = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 16);
    add(S, 0xf3c9ab, 0, 1.49, -.01, .074, .105, .085); add(S, 0x4b3022, 0, 1.52, .02, .084, .092, .095); add(C(.045, .05, .12), 0xf3c9ab, 0, 1.36, .015);
    add(C(.13, .16, .48), 0xd98a72, 0, 1.09, 0, 1, 1, .7); for (const s of [-1, 1]) { add(C(.045, .035, .5), 0xd98a72, s * .2, 1.07, 0); add(C(.075, .045, .8), 0x5a7ea8, s * .083, .47, 0); add(S, 0xefe3d0, s * .083, .03, -.03, .045, .03, .12); }
    return { group: g, by: null };
  }
  function leg(by, S, hipY, f, y, pitch, lean) {   // 발목 자리(앞으로 f, 바닥에서 y)에 맞춰 고관절·무릎·발목을 굽혀요
    const d = Math.max(.2, hipY - y), D = Math.min(Math.hypot(f, d), (L1 + L2) * .9985);
    const a = Math.atan2(f, d) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), k = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
    by['leg' + S].rotation.x = a - lean; by['calf' + S].rotation.x = -k; by['foot' + S].rotation.x = pitch - a + k;
  }
  // s.side: 0 앞으로 걷기 ~ 1 몸을 옆으로 돌려 게걸음 (몸의 오른쪽·왼쪽으로 나아가요)
  // moved: 이번 프레임에 실제로 움직인 거리(m), dt: 초
  function animate(model, s, moved, dt, now) {
    const by = model.by; if (!by) { model.group.position.y = Math.abs(Math.sin((s.ph = (s.ph || 0) + moved * 2.4))) * .02; return; }
    const v = dt > 0 ? moved / dt : 0; s.v = (s.v || 0) + (v - (s.v || 0)) * Math.min(1, dt * 10); s.w = (s.w || 0) + ((v > .12 ? clamp(v / .9, .45, 1) * (s.tight ? .5 : 1) : 0) - (s.w || 0)) * Math.min(1, dt * 9);
    const k = s.side || 0, w = s.w, run = ss(2.3, 3, s.v), st = .57 - .17 * run, C = clamp(.52 + .4 * s.v, .75, 1.85) * (1 - k) + .24 * k, a = C * st / 2;
    s.ph = (s.ph || 0) + moved / C; if (w < .02) s.ph = Math.round(s.ph * 2) / 2 + .14;   // 멈추면 다음 걸음은 발을 떼는 자리에서 시작
    const foot = o => { const u = (((s.ph + o) % 1) + 1) % 1; let f, y = 0, p;
      if (u < st) { const t = u / st; f = a * (1 - 2 * t); p = .26 * (1 - ss(0, .16, t)) - .62 * ss(.62, 1, t); }
      else { const t = (u - st) / (1 - st); f = -a + 2 * a * ss(-.08, 1, t); y = Math.sin(Math.PI * t) * (.045 + .1 * run); p = -.62 + .88 * ss(.1, .85, t); }
      f *= w; p *= w; return { f, p, y: ANK + y * w + (p < 0 ? Math.sin(-p) * .105 : Math.sin(p) * .035) }; };
    const R = foot(0), L = foot(.5), cr = [R.f * k, L.f * k], sw = Math.cos(TAU * (s.ph - .02)) * w * (1 - k); for (const q of [R, L]) { q.f *= 1 - k; q.p *= 1 - k; q.y = ANK + (q.y - ANK) * (1 - .45 * k); }
    const br = Math.sin(now * 1.7), lean = (-.045 * w - .1 * run * w) * (1 - k);
    const need = q => q.y + Math.sqrt(Math.max(.2, (L1 + L2) ** 2 * .995 - q.f * q.f)), hy = HIP - (HIP - Math.min(HIP - .004, need(R), need(L))) * (.82 - .5 * run);
    s.hy = s.hy == null ? hy : s.hy + (hy - s.hy) * Math.min(1, dt * 22);
    const H = by.hips; H.position.y = H.userData.rest.y + s.hy - HIP; H.position.x = Math.sin(TAU * (s.ph - .02)) * -.012 * w; H.rotation.set(lean, sw * .09, Math.sin(TAU * s.ph) * .025 * w);
    const twist = -sw * .19; by.chest.rotation.set(lean * .4 + br * .006, twist, -Math.sin(TAU * s.ph) * .03 * w); by.head.rotation.set(-lean * 1.2 - br * .006, (sw * .1) + Math.sin(now * .43) * Math.sin(now * .29) * .28 * (1 - w), Math.sin(now * .6) * .02 * (1 - w));
    by.pony.rotation.set(-.05 + (.1 + .22 * run) * w + Math.cos(TAU * 2 * s.ph) * .07 * w, 0, Math.sin(TAU * s.ph - .6) * (.13 + .1 * run) * w + Math.sin(now * .9) * .012);
    leg(by, 'R', s.hy, R.f - .012 * (1 - w), R.y, R.p, lean); leg(by, 'L', s.hy, L.f + .016 * (1 - w), L.y, L.p, lean);
    by.legR.rotation.z = Math.atan2(cr[0], HIP) + .03 * k; by.legL.rotation.z = Math.atan2(cr[1], HIP) - .03 * k; by.footR.rotation.z = -by.legR.rotation.z; by.footL.rotation.z = -by.legL.rotation.z;   // 게걸음: 두 발을 번갈아 옆으로 디뎌요
    for (const [S, k, n] of [['R', 1, -1], ['L', -1, 1]]) {
      by['arm' + S].rotation.set(n * sw * (.36 + .3 * run) + .03 - lean, 0, -k * (.265 - .05 * w + br * .006)); by['fore' + S].rotation.set(.2 + (.08 + 1.0 * run) * w + Math.max(0, n * sw) * .2, 0, -k * .06); }
  }
  root.MirijipPerson = { parse, simple, animate };
})(typeof window !== 'undefined' ? window : globalThis);
