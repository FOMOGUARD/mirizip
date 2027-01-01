// 미리쏙 '화보 사진' 전용: 사진을 찍을 때만 정밀 모델·질감·커튼으로 바꿔 끼우고, 다 찍으면 원래대로 돌려요.
// 모델은 models/photo/ 에 있고(만드는 코드 tools/models/photo.py), 화면에 보이는 가구에 필요한 것만 받아요.
// 크기·자리·이용자가 고른 색은 화면의 가구 그대로예요. 못 받으면 화면의 모양 그대로 찍어요.
(() => {
  const kits = {}, tex = {}, V = '?v=1';
  const SAME = /^(stroller|fridge\d|washer|office|flowers|bedS?|sofa\d|lsofa|chair|coffee|plant|rug|lampT)$/;   // 화면 모델이 이미 정밀해서 그대로 찍는 것들 (사진과 화면의 모양이 같아요)
  const NOISE = `
  float phH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float phN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(phH(i), phH(i + vec2(1., 0.)), f.x), mix(phH(i + vec2(0., 1.)), phH(i + 1.), f.x), f.y); }
  float phFw(vec2 p) { return max(length(dFdx(p)), length(dFdy(p))); }`;
  const MAP = {
    // 나무: 실제 오크 무늬 + 가까이서 보이는 가는 물관
    wood: `{ vec2 q = vUv; float fw = phFw(q); vec3 a = texture2D(rlOak, q * vec2(.9, 1.5)).rgb / .745, b = texture2D(rlOak, q.xy * vec2(.31, .83) + .37).rgb / .745;
      float band = phN(vec2(q.x * 1.7, q.y * 34.)) * .5 + phN(vec2(q.x * 3.1 + 5., q.y * 90.)) * .3, pore = phN(vec2(q.x * 38., q.y * 1500.)); pore = smoothstep(.58, .9, pore) * (1. - smoothstep(.00025, .0011, fw));
      vec3 g = pow(a, vec3(.8)) * pow(b, vec3(.35)); diffuseColor.rgb *= g * (1.03 - .13 * (band - .4)) * mix(vec3(1.), vec3(.74, .69, .63), pore * .4); phR = .47 + .16 * band + .14 * pore; phHt = -pore * .00006 + (a.r - 1.) * .00016; }`,
    // 부클·린넨: 실의 짜임. 멀어지면 자연스럽게 사라져요
    fab: `{ vec2 q = vUv; float fw = phFw(q), k = 1. - smoothstep(.0004, .0016, fw); vec2 c = q / .0021; float w = sin(c.x * 3.1416) * sin(c.y * 3.1416), sl = phN(vec2(q.x * 40., q.y * 900.)) + phN(vec2(q.x * 900., q.y * 40.)); diffuseColor.rgb *= (.93 + .12 * phN(q * 21.) * phN(q * 7. + 3.)) * (1. + k * (.10 * w + .13 * (sl - 1.))); phR = .96; }`,
    knit: `{ vec2 q = vUv; float k = 1. - smoothstep(.0012, .004, phFw(q)); float r = abs(sin(q.x * 3.1416 / .0085)), s = abs(sin((q.y + abs(fract(q.x / .017) - .5) * .012) * 3.1416 / .006)); diffuseColor.rgb *= mix(.9, .62 + .4 * pow(r, .6) * (.55 + .45 * s), k); phHt = k * .0011 * pow(r, .5) * (.6 + .4 * s); phR = 1.; }`,
    pile: `{ vec2 q = vRl.xz; float k = 1. - smoothstep(.0014, .006, phFw(q)), a = phN(q * 420.), b = phN(q * 120. + 7.), c = phN(q * 5.); diffuseColor.rgb *= (.9 + .14 * c) * mix(.93, .66 + .32 * a + .26 * b, k); phHt = k * (.0011 * a + .0016 * b); phR = 1.; }`,
    leaf: '', mat: `{ phR = roughness * (.92 + .16 * phN(vUv * 60.)); }`,
  };
  const kind = r => /wood$/.test(r) || r === 'Tfront' ? 'wood' : r === 'knit' ? 'knit' : r === 'Trug' ? 'pile' : /fab$/.test(r) ? 'fab' : r === 'phleaf' ? 'leaf' : r === 'matte' || r === 'paper' ? 'mat' : '';
  function patch(m, k, extra) {
    m.onBeforeCompile = function (sh) {
      THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, sh); if (extra) Object.assign(sh.uniforms, extra);
      let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat phR = -1., phHt = 0.; uniform sampler2D rlOak;' + (k === 'sheer' ? 'uniform float phGlow;' : '') + NOISE);
      if (MAP[k]) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + MAP[k]).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (phR >= 0.) roughnessFactor = phR;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 gr = sign(det) * (dFdx(phHt) * r1 + dFdy(phHt) * r2); if (abs(det) > 1e-14) normal = normalize(abs(det) * normal - gr); }`);
      if (k === 'fab' || k === 'knit' || k === 'pile') f = f.replace('#include <aomap_fragment>', `{ float nv = saturate(dot(normal, normalize(vViewPosition))); reflectedLight.directDiffuse *= 1. + .55 * pow(1. - nv, 3.); reflectedLight.indirectSpecular *= .35; }\n#include <aomap_fragment>`);   // 천 가장자리의 보송한 잔털
      if (k === 'leaf') f = f.replace('#include <aomap_fragment>', `reflectedLight.directDiffuse *= 1.25;\n#include <aomap_fragment>`);
      // 속커튼: 비스듬히 볼수록 겹쳐 보여 짙어지고, 뒤에서 드는 햇빛에 은은하게 빛나요
      if (k === 'sheer') f = f.replace('#include <output_fragment>', `{ float nv = clamp(abs(dot(normal, normalize(vViewPosition))), .12, 1.), a = 1. - pow(1. - opacity, 1. / nv); float th = .5 + .5 * phN(vec2(vUv.x * 2600., vUv.y * 60.)) ; diffuseColor.a = clamp(a * (.94 + .06 * th), 0., .97); outgoingLight += phGlow * vec3(1., .985, .95) * mix(1., .62, pow(1. - nv, 1.6)); }\n#include <output_fragment>`);
      f = f.replace('#include <tonemapping_fragment>', 'if (!(dot(gl_FragColor, vec4(1.)) < 1e4)) gl_FragColor = vec4(0., 0., 0., 1.);\n#include <tonemapping_fragment>');   // 계산이 깨진 점 하나가 사진 전체를 하얗게 만들지 않게
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => 'ph-' + k; return m;
  }
  const image = (n, srgb, rep) => tex[n] || (tex[n] = new Promise(ok => { const im = new Image(); im.onload = () => { const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.needsUpdate = true; ok(t); }; im.onerror = () => { delete tex[n]; ok(null); }; im.src = 'models/photo/' + n + '.webp' + V; }));
  const model = (n, parse) => kits[n] || (kits[n] = (async () => {
    const r = await fetch('models/photo/' + n + '.bin' + V); if (!r.ok) throw new Error('photo kit ' + n + ' ' + r.status);
    return parse(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())[n];
  })().catch(e => { delete kits[n]; console.warn(e); return null; }));
  const groupsOf = roots => { const a = []; roots.forEach(q => q.traverseVisible(o => { if (o.userData.kits) a.push(o); })); return a; };
  let T = {}; const mats = new Map();
  function material(role, tint) {
    const key = role + (tint ? tint.getHexString() : ''); if (mats.has(key)) return mats.get(key);
    const k = kind(role), o = { vertexColors: true, roughness: .8, envMapIntensity: 1 }, n = (t, s) => { if (t) { o.normalMap = t; o.normalScale = new THREE.Vector2(s, s); } };
    if (k === 'wood') o.map = T.oak; else if (role === 'Tfab') { n(T.boucle, .8); o.map = T.white; } else if (k === 'fab') { n(T.linen, 1.2); o.map = T.white; } else if (k === 'knit') { n(T.knit, .8); o.map = T.white; } else if (k === 'mat') o.map = T.white;
    else if (k === 'leaf') { Object.assign(o, { map: T.leaf, alphaTest: .5, side: THREE.DoubleSide, roughness: .46 }); n(T.leafN, 1); }
    else if (role === 'leaf' || role === 'needle') Object.assign(o, { side: THREE.DoubleSide, roughness: .6 });
    else if (role === 'gloss' || role === 'Tgloss') o.roughness = .2; else if (role === 'black') Object.assign(o, { roughness: .06, envMapIntensity: 1.3 }); else if (role === 'metal') Object.assign(o, { roughness: .26, metalness: .9 }); else if (role === 'ornament') Object.assign(o, { roughness: .16, metalness: .55 });
    else if (role === 'glow') Object.assign(o, { emissive: 0xffd9a0, emissiveIntensity: 1 });
    const m = new THREE.MeshStandardMaterial(o); if (tint) m.color.copy(tint); if (role === 'glow') m.userData.glow = true; if (k) patch(m, k); mats.set(key, m); return m;
  }
  function curtain(pw, ph, seed) {
    const nx = 150, ny = 14, g = new THREE.PlaneGeometry(pw, ph, nx, ny), p = g.attributes.position, u = g.attributes.uv, folds = Math.max(4, Math.round(pw / .085)), rnd = i => { const s = Math.sin((i + 1) * 91.7 + seed * 37.3) * 43758.5; return s - Math.floor(s); };
    for (let i = 0; i < p.count; i++) { const s = p.getX(i) / pw + .5, t = .5 - p.getY(i) / ph, a = s * folds, j = Math.floor(a), f = a - j, w = Math.sin((f + .12 * Math.sin(j * 1.7 + t * 1.3)) * Math.PI * 2), amp = (.024 + .022 * rnd(j)) * (.55 + .45 * Math.min(1, t * 5)) * (1 + .25 * t);
      p.setZ(i, Math.sign(w) * Math.pow(Math.abs(w), .8) * amp + .008 * Math.sin(s * 5 + t * 3 + seed)); p.setX(i, p.getX(i) + .010 * Math.sin(a * 2.4 + t * 4 + seed) * t + (s - .5) * .03 * t); u.setXY(i, s * pw * 1.9, (1 - t) * ph); }
    g.computeVertexNormals(); return g;
  }
  window.MJPhoto = {
    // 필요한 모델·질감 미리 받기
    async load(roots, parse, oak) {
      if (typeof DecompressionStream === 'undefined') return false;
      const names = new Set(); groupsOf(roots).forEach(g => g.userData.kits.forEach(q => !SAME.test(q.n) && names.add(q.n)));
      const c = document.createElement('canvas'); c.width = c.height = 2; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2);
      const [boucle, linen, knit, leaf, leafN] = await Promise.all([image('boucle-n', false, 5), image('linen-n', false, 4), image('knit-n', false, 5), image('leaf', true), image('leaf-n', false), ...[...names].map(n => model(n, parse))]);
      T = { boucle, linen, knit, leaf, leafN, oak, white: T.white || new THREE.CanvasTexture(c) }; this.got = {}; for (const n of names) this.got[n] = await kits[n]; return true;
    },
    // 바꿔 끼우기. 돌려주는 함수를 부르면 원래대로 돌아가요. glow(v)는 커튼·전등이 빛나는 정도예요
    swap(roots, panels) {
      const core = new THREE.CylinderGeometry(.5, .5, 1, 40), coreM = new THREE.MeshStandardMaterial({ side: THREE.BackSide }), undo = [], glow = { phGlow: { value: 0 } }, lit = new Set();
      groupsOf(roots).forEach(g => g.userData.kits.forEach(q => { const k = this.got && this.got[q.n]; if (!k) { q.low.forEach(o => { if (o.visible && o.material.userData.glow) { const m = o.material, g2 = material('glow', null); o.material = g2; lit.add(g2); undo.push(() => { o.material = m; }); } }); return; } const h = new THREE.Group();
        k.parts.forEach(({ role, g: geo }) => { const tr = /^T/.test(role), m = new THREE.Mesh(geo, material(role, tr ? (role === 'Trug' ? q.tint.rug : /^Tw|^Tfr/.test(role) ? q.tint.wood : q.tint.main) : null)); m.scale.set(q.sx, q.sy, q.sz); m.position.y = q.y; m.castShadow = role !== 'glow' && role !== 'Trug'; m.receiveShadow = true; if (m.material.userData.glow) lit.add(m.material); h.add(m); });
        // 속이 빈 탁자 다리 안에 그림자용 심을 넣어, 다리 끝과 바닥 사이로 빛이 새지 않게 해요 (사진에는 안 보여요)
        if (q.n === 'coffee') { const c = new THREE.Mesh(core, coreM); c.scale.set(.86 * q.sx, .36 * q.sy, .46 * q.sz); c.position.y = q.y + .18 * q.sy; c.castShadow = true; h.add(c); }
        q.low.forEach(o => { if (o.visible) { o.visible = false; undo.push(() => { o.visible = true; }); } }); g.add(h); undo.push(() => g.remove(h)); }));
      const sheer = patch(new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 1, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false, map: T.white, envMapIntensity: 0 }), 'sheer', glow);
      panels.forEach((o, i) => { const s = o.userData.sheer, m = new THREE.Mesh(curtain(s.pw, s.ph, i + 1), sheer); m.position.copy(o.position); m.rotation.copy(o.rotation); m.scale.copy(o.scale); m.renderOrder = o.renderOrder; m.receiveShadow = true; o.parent.add(m); o.visible = false; undo.push(() => { o.parent.remove(m); m.geometry.dispose(); o.visible = true; }); });
      return { glow(v, lamp) { glow.phGlow.value = v; lit.forEach(m => { m.emissiveIntensity = lamp; }); }, restore() { undo.reverse().forEach(f => f()); sheer.dispose(); core.dispose(); coreM.dispose(); } };
    },
  };
})();
