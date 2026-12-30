// 3인칭 캐릭터: 키 161cm 한국인 성인 여성 (모델 models/person.bin, 만드는 코드 tools/models/person.py)
// 걸은 거리에 맞춰 발을 디뎌서 발이 바닥에서 미끄러지지 않아요.
(function (root) {
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const LOOK = { skin: { map: 'skin', roughness: .52, envMapIntensity: .45 }, eye: { map: 'eye', roughness: .08, envMapIntensity: .9 }, lash: { map: 'lash', roughness: .8, transparent: true, depthWrite: false, side: 2 }, hair: { map: 'hair', roughness: .66, envMapIntensity: .55, alphaTest: .42, side: 2 },
    jeans: { map: 'jeans', side: 2, roughness: .9, envMapIntensity: .3 }, knit: { map: 'knit', side: 2, normalMap: 'knitN', roughness: .95, envMapIntensity: .28 }, rib: { map: 'rib', normalMap: 'ribN', roughness: .95, envMapIntensity: .28 }, sock: { map: 'sock', roughness: .95, envMapIntensity: .28 } };
  const picture = (THREE, ab, at, [mime, o, n], srgb) => new Promise((ok, no) => {   // 모델 파일 안에 든 그림. 사진 저장에서도 쓰게 캔버스로 옮겨요
    const url = URL.createObjectURL(new Blob([new Uint8Array(ab, at + o, n)], { type: mime })), im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); URL.revokeObjectURL(url); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.encoding = THREE.sRGBEncoding; ok(t); };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('person picture')); }; im.src = url; });
  async function parse(THREE, ab) {
    const dv = new DataView(ab), n = dv.getUint32(4, true); if (dv.getUint32(0, false) !== 0x4d535032) throw new Error('person');
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), b = 8 + n, bones = [], by = {}, tex = {}, lids = [];
    await Promise.all(Object.entries(head.tex).map(async ([k, v]) => { tex[k] = await picture(THREE, ab, b, v, !/N$/.test(k)); }));
    head.bones.forEach(([name, p, at]) => { const o = new THREE.Bone(), q = p < 0 ? [0, 0, 0] : head.bones[p][2]; o.name = name; o.position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]); o.userData.rest = o.position.clone(); if (p >= 0) bones[p].add(o); bones.push(o); by[name] = o; });
    const g = new THREE.Group(), pose = new THREE.Group(); g.add(pose); pose.add(bones[0]); pose.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(bones), F = (src, k) => Float32Array.from(src, v => v * k);
    head.parts.forEach(q => {
      const geo = new THREE.BufferGeometry(), nv = q.nv, at = (k, a, c, nz) => geo.setAttribute(k, new THREE.BufferAttribute(a, c, nz));
      at('position', F(new Int16Array(ab, b + q.P, nv * 3), q.s / 32767), 3); at('normal', F(new Int8Array(ab, b + q.N, nv * 3), 1 / 127), 3); at('uv', F(new Int16Array(ab, b + q.U, nv * 2), q.us / 32767), 2);
      at('skinIndex', new Uint8Array(ab.slice(b + q.J, b + q.J + nv * 4)), 4); at('skinWeight', new Uint8Array(ab.slice(b + q.W, b + q.W + nv * 4)), 4, true); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ab.slice(b + q.I, b + q.I + q.ni * 2)), 1));
      if (q.ds) { geo.morphAttributes.position = [new THREE.BufferAttribute(F(new Int8Array(ab, b + q.D, nv * 3), q.ds / 127), 3)]; geo.morphTargetsRelative = true; }
      const L = Object.assign({}, LOOK[q.m]); L.map = tex[L.map]; if (L.normalMap) L.normalMap = tex[L.normalMap];
      const m = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial(L)); m.name = q.m; m.castShadow = q.m !== 'lash' && q.m !== 'eye'; m.receiveShadow = q.m !== 'lash'; m.frustumCulled = false; pose.add(m); m.bind(skel, new THREE.Matrix4()); if (q.ds) lids.push(m);
    });
    return { group: g, by, lids, dim: head.dim };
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
  function leg(by, { l1: L1, l2: L2 }, S, hipY, f, y, pitch, lean) {   // 발목 자리(앞으로 f, 바닥에서 y)에 맞춰 고관절·무릎·발목을 굽혀요
    const d = Math.max(.2, hipY - y), D = Math.min(Math.hypot(f, d), (L1 + L2) * .9985);
    const a = Math.atan2(f, d) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), k = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
    by['leg' + S].rotation.x = a - lean; by['calf' + S].rotation.x = -k; by['foot' + S].rotation.x = pitch - a + k;
  }
  // moved: 이번 프레임에 실제로 움직인 거리(m), dt: 초
  function animate(model, s, moved, dt, now) {
    const by = model.by; if (!by) { model.group.position.y = Math.abs(Math.sin((s.ph = (s.ph || 0) + moved * 2.4))) * .02; return; }
    const { l1: L1, l2: L2, hip: HIP, ank: ANK } = model.dim, v = dt > 0 ? moved / dt : 0; s.v = (s.v || 0) + (v - (s.v || 0)) * Math.min(1, dt * 10); s.w = (s.w || 0) + ((v > .12 ? clamp(v / .9, .45, 1) * (s.tight ? .5 : 1) : 0) - (s.w || 0)) * Math.min(1, dt * 9);
    const w = s.w, run = ss(2.3, 3, s.v), st = .57 - .17 * run, C = clamp(.52 + .4 * s.v, .75, 1.85), a = C * st / 2;
    s.ph = (s.ph || 0) + moved / C; if (w < .02) s.ph = Math.round(s.ph * 2) / 2 + .14;   // 멈추면 다음 걸음은 발을 떼는 자리에서 시작
    const foot = o => { const u = (((s.ph + o) % 1) + 1) % 1; let f, y = 0, p;
      if (u < st) { const t = u / st; f = a * (1 - 2 * t); p = .26 * (1 - ss(0, .16, t)) - .62 * ss(.62, 1, t); }
      else { const t = (u - st) / (1 - st); f = -a + 2 * a * ss(-.08, 1, t); y = Math.sin(Math.PI * t) * (.045 + .1 * run); p = -.62 + .88 * ss(.1, .85, t); }
      f *= w; p *= w; return { f, p, y: ANK + y * w + (p < 0 ? Math.sin(-p) * .105 : Math.sin(p) * .035) }; };
    const R = foot(0), L = foot(.5), sw = Math.cos(TAU * (s.ph - .02)) * w, br = Math.sin(now * 1.7), lean = -.045 * w - .1 * run * w;
    const need = q => q.y + Math.sqrt(Math.max(.2, (L1 + L2) ** 2 * .995 - q.f * q.f)), hy = HIP - (HIP - Math.min(HIP - .004, need(R), need(L))) * (.82 - .5 * run);
    s.hy = s.hy == null ? hy : s.hy + (hy - s.hy) * Math.min(1, dt * 22);
    const H = by.hips; H.position.y = H.userData.rest.y + s.hy - HIP; H.position.x = Math.sin(TAU * (s.ph - .02)) * -.012 * w; H.rotation.set(lean, sw * .09, Math.sin(TAU * s.ph) * .025 * w);
    const twist = -sw * .19; by.chest.rotation.set(lean * .4 + br * .006, twist, -Math.sin(TAU * s.ph) * .03 * w); by.head.rotation.set(-lean * 1.2 - br * .006, (sw * .1) + Math.sin(now * .43) * Math.sin(now * .29) * .28 * (1 - w), Math.sin(now * .6) * .02 * (1 - w));
    by.pony.rotation.set(-(.03 + .10 * run) * w + Math.cos(TAU * 2 * s.ph) * .06 * w, 0, Math.sin(TAU * s.ph - .6) * (.09 + .06 * run) * w + Math.sin(now * .9) * .008);
    leg(by, model.dim, 'R', s.hy, R.f - .012 * (1 - w), R.y, R.p, lean); leg(by, model.dim, 'L', s.hy, L.f + .016 * (1 - w), L.y, L.p, lean);
    if (s.nb == null || now > s.nb + .2) s.nb = now + 1.8 + Math.random() * 3.4;   // 2~5초에 한 번 눈을 깜빡여요
    const lid = Math.max(0, 1 - Math.abs(now - s.nb - .08) / .08); model.lids.forEach(m => { m.morphTargetInfluences[0] = lid; });
    for (const [S, k, n] of [['R', 1, -1], ['L', -1, 1]]) {
      by['arm' + S].rotation.set(n * sw * (.36 + .3 * run) + .03 - lean, 0, k * (-.01 + .02 * w + br * .006)); by['fore' + S].rotation.set(.06 + (.08 + 1.0 * run) * w + Math.max(0, n * sw) * .2, 0, -k * .06); }
  }
  root.MirijipPerson = { parse, simple, animate };
})(typeof window !== 'undefined' ? window : globalThis);
