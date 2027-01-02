// 미리쏙 '고화질 변환' 전용: 빛이 다니는 길을 실제처럼 계산하는 사진 엔진 (패스 트레이싱).
// 1) 화면과 같은 3D를 그려 점마다 재질(색·결·거칠기)을 얻고, 2) 그 점에서 빛이 창·해·등까지 가는 길을 쏘아 밝기를 구해요.
// 재질은 3D 화면의 것을 그대로 쓰니 가구 크기·자리·색이 화면과 같아요. 전부 이 기기 안에서만 계산하고 밖으로 보내지 않아요.
// 사진을 칸으로 나눠 한 칸씩 완성해요: 휴대폰 메모리를 적게 쓰고, 몇 %까지 됐는지도 정확히 알 수 있어요.
(() => {
  const TW = 2048, GOLD = [];
  { let x = 1.1; for (let i = 0; i < 40; i++) x = Math.pow(1 + x, 1 / 9); for (let i = 1; i <= 8; i++) GOLD.push(Math.pow(1 / x, i) % 1); }   // 점을 고르게 흩뿌리는 수열 (8가지 방향)
  const wait = ms => new Promise(r => setTimeout(r, ms || 0));

  // ---------- 집 전체 삼각형을 상자 나무(BVH)로 묶기 ----------
  function build(tri, n) {   // tri: 삼각형마다 9개 수
    const bb = new Float32Array(n * 6), ct = new Float32Array(n * 3), idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) { idx[i] = i; for (let k = 0; k < 3; k++) { const a = tri[i * 9 + k], b = tri[i * 9 + 3 + k], c = tri[i * 9 + 6 + k], lo = Math.min(a, b, c), hi = Math.max(a, b, c); bb[i * 6 + k] = lo; bb[i * 6 + 3 + k] = hi; ct[i * 3 + k] = (lo + hi) / 2; } }
    const nodes = new Float32Array(n * 2 * 8 + 16), BIN = 12, cnt = new Uint32Array(BIN), box = new Float32Array(BIN * 6), R = new Float32Array(BIN * 6), rc = new Uint32Array(BIN); let used = 2, deep = 0;
    const area = (o, i) => { const x = o[i + 3] - o[i], y = o[i + 4] - o[i + 1], z = o[i + 5] - o[i + 2]; return x < 0 ? 0 : x * y + y * z + z * x; };
    const grow = (o, i, q, j) => { for (let k = 0; k < 3; k++) { if (q[j + k] < o[i + k]) o[i + k] = q[j + k]; if (q[j + 3 + k] > o[i + 3 + k]) o[i + 3 + k] = q[j + 3 + k]; } };
    const clr = (o, i) => { o[i] = o[i + 1] = o[i + 2] = 1e9; o[i + 3] = o[i + 4] = o[i + 5] = -1e9; };
    const st = [[0, 0, n, 1]], nb = new Float32Array(6), cb = new Float32Array(6), t = new Float32Array(6);
    while (st.length) {
      const [ni, a, b, dp] = st.pop(), m = b - a; deep = Math.max(deep, dp); clr(nb, 0); clr(cb, 0);
      for (let i = a; i < b; i++) { const q = idx[i]; grow(nb, 0, bb, q * 6); for (let k = 0; k < 3; k++) { const c = ct[q * 3 + k]; if (c < cb[k]) cb[k] = c; if (c > cb[k + 3]) cb[k + 3] = c; } }
      let best = 1e30, bx = -1, bs = 0;
      if (m > 2 && dp < 30) for (let k = 0; k < 3; k++) {
        const lo = cb[k], w = cb[k + 3] - lo; if (w < 1e-6) continue; const s = BIN / w * .9999; cnt.fill(0); for (let i = 0; i < BIN; i++) clr(box, i * 6);
        for (let i = a; i < b; i++) { const q = idx[i], j = ((ct[q * 3 + k] - lo) * s) | 0; cnt[j]++; grow(box, j * 6, bb, q * 6); }
        clr(t, 0); let c = 0; for (let j = BIN - 1; j > 0; j--) { grow(t, 0, box, j * 6); c += cnt[j]; R.set(t, j * 6); rc[j] = c; }
        clr(t, 0); c = 0; for (let j = 0; j < BIN - 1; j++) { grow(t, 0, box, j * 6); c += cnt[j]; if (!c || !rc[j + 1]) continue; const v = area(t, 0) * c + area(R, (j + 1) * 6) * rc[j + 1]; if (v < best) { best = v; bx = k; bs = j; } }
      }
      const o = ni * 8; for (let k = 0; k < 3; k++) { nodes[o + k] = nb[k]; nodes[o + 4 + k] = nb[k + 3]; }
      if (bx < 0 || (m <= 4 && best + area(nb, 0) * 1.2 >= area(nb, 0) * m)) { if (m <= 8 || dp >= 30) { nodes[o + 3] = a; nodes[o + 7] = m; continue; } bx = -2; }
      let mid;
      if (bx === -2) mid = (a + b) >> 1;
      else { const lo = cb[bx], s = BIN / (cb[bx + 3] - lo) * .9999; let i = a, j = b - 1; while (i <= j) { if ((((ct[idx[i] * 3 + bx] - lo) * s) | 0) <= bs) i++; else { const q = idx[i]; idx[i] = idx[j]; idx[j] = q; j--; } } mid = i; }
      const l = used; used += 2; nodes[o + 3] = l; nodes[o + 7] = 0; st.push([l, a, mid, dp + 1], [l + 1, mid, b, dp + 1]);
    }
    return { nodes, used, idx, deep };
  }
  const floatTex = (T, a, texels) => { const h = Math.ceil(texels / TW), d = a.length === TW * h * 4 ? a : (() => { const q = new Float32Array(TW * h * 4); q.set(a.subarray(0, Math.min(a.length, q.length))); return q; })(), t = new T.DataTexture(d, TW, h, T.RGBAFormat, T.FloatType); t.internalFormat = 'RGBA32F'; t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; };

  // 그림 한 장의 평균색 (튕긴 빛에 물건 색이 묻어나는 데 써요)
  const avg = new WeakMap();
  function tone(im) {
    if (!im || !im.width) return [1, 1, 1]; if (avg.has(im)) return avg.get(im); let r = [.6, .6, .6];
    try { const k = document.createElement('canvas'); k.width = k.height = 8; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data, a = [0, 0, 0]; let n = 0; for (let i = 0; i < 256; i += 4) if (d[i + 3] > 100) { for (let j = 0; j < 3; j++) a[j] += (d[i + j] / 255) ** 2.2; n++; } if (n) r = a.map(v => v / n); } catch (e) { }
    avg.set(im, r); return r;
  }
  // 거울·TV·마루에 비친 물건에도 무늬가 보이게, 넓게 쓰인 무늬 그림을 작게 모아 둬요
  const AT = 256, AN = 24;
  function atlas(T, S) {
    const top = S.maps.slice().sort((a, b) => b.a - a.a).slice(0, AN), slot = new Map(), d = new Uint8Array(AT * AT * 4 * Math.max(1, top.length)), k = document.createElement('canvas'); k.width = k.height = AT; const x = k.getContext('2d', { willReadFrequently: true });
    top.forEach(q => { try { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, AT, AT); if (q.t.flipY) { x.translate(0, AT); x.scale(1, -1); } x.drawImage(q.t.image, 0, 0, AT, AT); const p = x.getImageData(0, 0, AT, AT).data, n = slot.size, a = tone(q.t.image); d.set(p, n * AT * AT * 4); slot.set(q.i, [n, a]); } catch (e) { } });
    const t = new T.DataArrayTexture(d, AT, AT, Math.max(1, top.length)); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.needsUpdate = true; return { t, slot };
  }
  function kindOf(m) {   // 재질을 어떻게 다룰지
    if (m.visible === false) return 'skip'; if (m.userData.trace) return m.userData.trace;
    if (m.type === 'MeshBasicMaterial') return m.transparent || m.colorWrite === false ? 'skip' : m.toneMapped === false ? 'lit' : 'plain';
    if (!/Standard|Physical/.test(m.type)) return 'skip';
    if (m.transparent && m.opacity < .35 && m.roughness < .12) return m.opacity > .25 && m.metalness < .2 ? 'vase' : 'glass';   // vase: 꽃병·컵. 창유리와 달리 몸통이 살짝 뿌옇게 보여요
    return m.transparent && m.opacity < .97 ? 'clear' : m.userData.glow || (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * m.emissiveIntensity > .12 && m.emissive.getHex() !== 0xd92d20 && m.emissive.getHex() !== 0x3b82f6) ? 'glow' : 'std';
  }
  function collect(T, scene) {
    const list = []; let n = 0; scene.updateMatrixWorld(true);
    scene.traverseVisible(o => { if (!o.isMesh || !o.geometry.attributes.position) return; const ms = [].concat(o.material), ks = ms.map(kindOf); if (ks.every(k => k === 'skip')) return; list.push([o, ms, ks]); n += ((o.geometry.index || o.geometry.attributes.position).count / 3) | 0; });
    const tri = new Float32Array(n * 9), col = new Float32Array(n), uv = new Float32Array(n * 6), lay = new Int16Array(n).fill(-1), maps = new Map(), v = new T.Vector3(); let c = 0;
    for (const [o, ms, ks] of list) {
      if (o.userData.floorTrace) continue;
      const g = o.geometry, P = g.attributes.position, I = g.index, C = g.attributes.color, E = o.matrixWorld.elements, cnt = I ? I.count : P.count, w = new Float32Array(P.count * 3), flat = P.array instanceof Float32Array && !P.isInterleavedBufferAttribute && !o.isSkinnedMesh && P.itemSize === 3;
      for (let i = 0; i < P.count; i++) { let x, y, z; if (flat) { x = P.array[i * 3]; y = P.array[i * 3 + 1]; z = P.array[i * 3 + 2]; } else { v.fromBufferAttribute(P, i); if (o.isSkinnedMesh) o.boneTransform(i, v); x = v.x; y = v.y; z = v.z; } w[i * 3] = E[0] * x + E[4] * y + E[8] * z + E[12]; w[i * 3 + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; w[i * 3 + 2] = E[2] * x + E[6] * y + E[10] * z + E[14]; }
      const groups = ms.length > 1 && g.groups.length ? g.groups : [{ start: 0, count: cnt, materialIndex: 0 }];
      for (const q of groups) {
        const m = ms[q.materialIndex || 0], k = ks[q.materialIndex || 0]; if (!m || k === 'skip' || k === 'glass' || k === 'vase' || k === 'clear' || k === 'glow' || k === 'lit' || k === 'sheer') continue;   // 유리·속커튼·전등갓은 빛을 막지 않아요
        const U = g.attributes.uv, im = m.map && m.map.image, mp = im && im.width > 32 && U ? (maps.get(m.map) || maps.set(m.map, { i: maps.size, a: 0, t: m.map }).get(m.map)) : null; if (mp && m.map.matrixAutoUpdate) m.map.updateMatrix(); const X = mp && m.map.matrix.elements, t = tone(im), cr = m.color.r * t[0], cg = m.color.g * t[1], cb = m.color.b * t[2], kk = m.metalness > .5 ? .7 : 1, vc = m.vertexColors && C;
        for (let i = q.start; i + 2 < Math.min(cnt, q.start + q.count); i += 3) {
          const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2;
          for (let j = 0; j < 3; j++) { tri[c * 9 + j] = w[a * 3 + j]; tri[c * 9 + 3 + j] = w[b * 3 + j]; tri[c * 9 + 6 + j] = w[d * 3 + j]; }
          const o9 = c * 9, ux = tri[o9 + 3] - tri[o9], uy = tri[o9 + 4] - tri[o9 + 1], uz = tri[o9 + 5] - tri[o9 + 2], vx = tri[o9 + 6] - tri[o9], vy = tri[o9 + 7] - tri[o9 + 1], vz = tri[o9 + 8] - tri[o9 + 2];
          if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-10) continue;
          let r = cr, gg = cg, bb = cb; if (vc) { r *= (C.getX(a) + C.getX(b) + C.getX(d)) / 3; gg *= (C.getY(a) + C.getY(b) + C.getY(d)) / 3; bb *= (C.getZ(a) + C.getZ(b) + C.getZ(d)) / 3; }
          if (mp) { lay[c] = mp.i; mp.a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); [a, b, d].forEach((h, j) => { const x = U.getX(h), y = U.getY(h); uv[c * 6 + j * 2] = X[0] * x + X[3] * y + X[6]; uv[c * 6 + j * 2 + 1] = X[1] * x + X[4] * y + X[7]; }); }
          const mx = Math.max(r, gg, bb), s = mx > .86 ? .86 / mx : 1, e = x => Math.round(Math.sqrt(Math.max(0, x * s * kk)) * 255); col[c++] = e(r) * 65536 + e(gg) * 256 + e(bb);
        }
      }
    }
    return { tri: tri.subarray(0, c * 9), col: col.subarray(0, c), n: c, uv, lay, maps: [...maps.values()] };
  }

  // ---------- 재질을 그림 세 장으로 그리기 ----------
  const G_OUT = { std: '', lit: 'gEm = totalEmissiveRadiance;', clear: 'if (rlHash(gl_FragCoord.xy) > diffuseColor.a) discard; gEm = gl_FragColor.rgb * 0.;', sheer: 'if (rlHash(gl_FragCoord.xy) > diffuseColor.a) discard; gTr = 1.; gEm = vec3(0.);', leaf: 'gTr = 1.; gEm = vec3(0.);', mirror: 'gAl = vec3(.9); gMe = .9; gRo = .0;', glow: 'gEm = totalEmissiveRadiance * vec3(1.15, .9, .62);', floor: '',
    glass: 'float gF = .04 + .96 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 5.); gF = min(1., gF * 1.8) * smoothstep(.1, .5, gF); if (fract((rlSeed - 1.) / 7. * .61803399 + .5) >= gF) discard; gAl = vec3(.98); gMe = .9; gRo = .0;',
    vase: 'float gF = .04 + .96 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 4.); gF = .1 + .6 * gF; if (fract((rlSeed - 1.) / 7. * .61803399 + .5) >= gF) discard; gAl = vec3(.9, .93, .92); gMe = 0.; gRo = .05;' };
  const G_TAIL = k => `
    vec3 gAl = max(diffuseColor.rgb, 0.), gEm = vec3(0.); float gMe = metalnessFactor * .8, gRo = clamp(roughnessFactor, .03, 1.), gTr = 0.;
    vec3 gDx = dFdx(vRl), gDy = dFdy(vRl);   // 유리 점을 솎아 내기 전에 재야 휴대폰에서도 방향이 맞아요
    ${G_OUT[k] || ''}
    float gMx = max(gAl.r, max(gAl.g, gAl.b)); if (gMx > .88 && gMe < .85) gAl *= .88 / gMx;
    vec3 gNs = inverseTransformDirection(normal, viewMatrix), gNg = normalize(cross(gDx, gDy)); if (dot(gNg, cameraPosition - vRl) < 0.) gNg = -gNg; if (!(dot(gNg, gNg) > .5)) gNg = gNs; if (!(dot(gNs, gNs) > .5)) gNs = gNg; if (dot(gNs, gNg) < 0.) gNs = normalize(gNs - gNg * 2. * dot(gNs, gNg));
    gl_FragColor = vec4(sqrt(gAl), gTr > .5 ? 1. : gMe); gN = vec4(rlOct(gNs), rlOct(gNg)); gE = vec4(sqrt(clamp(gEm / 8., 0., 1.)), gRo);
  }`;
  const G_PARS = `
    layout(location = 1) out highp vec4 gN; layout(location = 2) out highp vec4 gE; uniform float rlSeed;
    float rlHash(vec2 p) { uvec3 q = uvec3(uvec2(p), uint(rlSeed)); q = q * 1664525u + 1013904223u; q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; q ^= q >> 16u; q.x += q.y * q.z; return float(q.x >> 8u) / 16777216.; }
    vec2 rlOct(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); return n.y >= 0. ? n.xz : (1. - abs(n.zx)) * vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); }`;
  // 화면 재질 하나하나에 '빛 대신 재질 값을 내보내는' 꼬리를 잠깐 붙였다가 떼요
  function dress(T, scene, seed, basics) {
    const undo = [], seen = new Map(), extra = [];
    scene.traverseVisible(o => {
      if (!o.isMesh) { if (o.isSprite || o.isLine || o.isPoints) { o.visible = false; undo.push(() => { o.visible = true; }); } return; }
      const arr = Array.isArray(o.material), ms = [].concat(o.material);
      if (ms.every(m => kindOf(m) === 'skip')) { o.visible = false; undo.push(() => { o.visible = true; }); return; }
      let ch = false; const ns = ms.map(m => {
        const k = kindOf(m); if (k !== 'lit' && k !== 'plain' && k !== 'skip') { if (!seen.has(m)) seen.set(m, k); return m; }
        ch = true; if (basics.has(m)) return basics.get(m); const q = new T.MeshStandardMaterial({ color: m.color, map: m.map, roughness: .8, side: m.side, visible: k !== 'skip' }); if (k === 'lit') { q.emissive.copy(m.color).multiplyScalar(4); q.userData.lit = true; } basics.set(m, q); extra.push(q); seen.set(q, k === 'lit' ? k : 'std'); return q;
      });
      if (ch) { const old = o.material; o.material = arr ? ns : ns[0]; undo.push(() => { o.material = old; }); }
    });
    seen.forEach((k, m) => {
      const own = ['onBeforeCompile', 'customProgramCacheKey'].map(f => [f, Object.prototype.hasOwnProperty.call(m, f), m[f]]), [, , obc] = own[0], key = own[1][2], tr = m.transparent, dw = m.depthWrite, bl = m.blending, em = m.envMap, en = m.envMapIntensity;
      m.onBeforeCompile = function (sh, r) {
        obc.call(this, sh, r); sh.uniforms.rlSeed = seed; let f = sh.fragmentShader; const at = f.indexOf('#include <tonemapping_fragment>');
        if (!/varying vec3 vRl/.test(f)) { f = f.replace('#include <common>', '#include <common>\nvarying vec3 vRl;'); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRl;').replace('#include <project_vertex>', '#include <project_vertex>\nvRl = (modelMatrix * vec4(transformed, 1.)).xyz;'); }
        const cut = f.indexOf('#include <tonemapping_fragment>'); f = f.slice(0, cut) + G_TAIL(k); sh.fragmentShader = f.replace('#include <common>', '#include <common>' + G_PARS);
      };
      m.customProgramCacheKey = function () { return 'tr-' + k + key.call(this); }; m.transparent = false; m.depthWrite = true; m.blending = T.NoBlending; const pf = m.polygonOffsetFactor; m.polygonOffsetFactor *= .1; m.envMap = null; m.needsUpdate = true;   // 바닥을 앞으로 당기는 값은 그림이 작을수록 커져서 러그를 덮어요
      undo.push(() => { own.forEach(([f, has, v]) => { if (has) m[f] = v; else delete m[f]; }); m.transparent = tr; m.depthWrite = dw; m.blending = bl; m.polygonOffsetFactor = pf; m.envMap = em; m.envMapIntensity = en; m.needsUpdate = true; });
    });
    return () => { undo.reverse().forEach(f => f()); extra.forEach(m => m.dispose()); };
  }

  // ---------- 빛 길 계산 셰이더 ----------
  const VERT = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
  const PW = 14, LM = 16;   // 창과 등을 몇 개까지 볼지
  const TRACE = `
precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oS; layout(location = 2) out vec4 oA; layout(location = 3) out vec4 oI;
uniform sampler2D gA, gN, gE, gD, tNode, tTri, tEnv, tFloor; uniform sampler2D tUv; uniform highp sampler2DArray tAt; uniform vec3 lumA[${AN}]; uniform mat4 invPV; uniform vec3 eye; uniform ivec2 org; uniform int frame, sub; uniform float seq[8];
uniform vec3 sunD, sunE, skyZ, skyH, skyG, ceilE, amb; uniform float sunR, envK, lampR, ceilY, glowK; uniform vec4 flR; uniform vec4 envM;
uniform int nP, nL, nNode, open, half2; uniform float cap; uniform float lut[17], gy; uniform vec3 bgC, bgK; uniform vec4 pA[${PW}], pB[${PW}]; uniform vec4 lA[${LM}], lB[${LM}];
uvec3 sd; vec2 rot[4];
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec2 rnd() { sd = pcg(sd); return vec2(sd.xy >> 8u) / 16777216.; }
// 이웃한 점끼리 겹치지 않게 고르게 퍼진 번호(힐베르트 곡선). 같은 횟수로도 얼룩이 훨씬 적어요
float hil(ivec2 p) { int x = p.x & 63, y = p.y & 63, d = 0; for (int s = 32; s > 0; s >>= 1) { int a = (x & s) > 0 ? 1 : 0, b = (y & s) > 0 ? 1 : 0; d += s * s * ((3 * a) ^ b); if (b == 0) { if (a == 1) { x = 63 - x; y = 63 - y; } int t = x; x = y; y = t; } } return float(d); }
vec2 even(ivec2 c, int k) { return fract(vec2(.7548776662, .5698402910) * hil(c + ivec2(k * 23, k * 41)) + float(k) * .37); }
vec3 oct(vec2 e) { vec3 v = vec3(e.x, 1. - abs(e.x) - abs(e.y), e.y); if (v.y < 0.) v.xz = (1. - abs(v.zx)) * vec2(v.x >= 0. ? 1. : -1., v.z >= 0. ? 1. : -1.); return normalize(v); }
mat3 basis(vec3 n) { float s = n.z >= 0. ? 1. : -1., a = -1. / (s + n.z), b = n.x * n.y * a; return mat3(vec3(1. + s * n.x * n.x * a, s * b, -s * n.x), vec3(b, s + n.y * n.y * a, -n.y), n); }
vec3 cosDir(vec3 n, vec2 u) { float r = sqrt(u.x), a = u.y * 6.2831853; return normalize(basis(n) * vec3(r * cos(a), r * sin(a), sqrt(max(0., 1. - u.x)))); }
ivec2 tx(int i) { return ivec2(i & ${TW - 1}, i >> ${Math.log2(TW)}); }
// 상자에 닿는 거리 (안 닿으면 아주 큰 값)
float slab(vec3 a, vec3 b, vec3 o, vec3 iv, float tm) { vec3 p = (a - o) * iv, q = (b - o) * iv, l = min(p, q), h = max(p, q); float n = max(max(l.x, l.y), max(l.z, 0.)), f = min(min(h.x, h.y), min(h.z, tm)); return n <= f ? n : 1e20; }
bool rayHit(vec3 o, vec3 d, inout float tm, bool any, out int id) {
  vec3 iv = 1. / (abs(d) + 1e-7) * vec3(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1., d.z < 0. ? -1. : 1.); int st[32]; int sp = 0, cur = 0; id = -1; vec4 A = texelFetch(tNode, tx(0), 0), B = texelFetch(tNode, tx(1), 0);
  for (int g = 0; g < 1600; g++) {
    bool pop = true;
    if (B.w > .5) { int a = int(A.w + .5), n = int(B.w + .5);
      for (int i = a; i < a + n; i++) { vec4 v = texelFetch(tTri, tx(i * 3), 0); vec3 e1 = texelFetch(tTri, tx(i * 3 + 1), 0).xyz, e2 = texelFetch(tTri, tx(i * 3 + 2), 0).xyz, p = cross(d, e2), s = o - v.xyz, q = cross(s, e1); float det = dot(e1, p); if (abs(det) < 1e-12) continue; det = 1. / det; float u = dot(s, p) * det, w = dot(d, q) * det, t = dot(e2, q) * det; if (u >= 0. && w >= 0. && u + w <= 1. && t > 1e-5 && t < tm) { tm = t; id = i; if (any) return true; } } }
    else { int l = int(A.w + .5); vec4 a0 = texelFetch(tNode, tx(l * 2), 0), b0 = texelFetch(tNode, tx(l * 2 + 1), 0), a1 = texelFetch(tNode, tx(l * 2 + 2), 0), b1 = texelFetch(tNode, tx(l * 2 + 3), 0); float t0 = slab(a0.xyz, b0.xyz, o, iv, tm), t1 = slab(a1.xyz, b1.xyz, o, iv, tm);
      if (t0 < 1e19 || t1 < 1e19) { pop = false; if (t0 <= t1) { A = a0; B = b0; if (t1 < 1e19 && sp < 32) st[sp++] = l + 1; } else { A = a1; B = b1; if (t0 < 1e19 && sp < 32) st[sp++] = l; } } }
    if (pop) { bool ok = false; while (sp > 0) { int k = st[--sp]; A = texelFetch(tNode, tx(k * 2), 0); B = texelFetch(tNode, tx(k * 2 + 1), 0); if (slab(A.xyz, B.xyz, o, iv, tm) < 1e19) { ok = true; break; } } if (!ok) break; }
  }
  return id >= 0;
}
bool blocked(vec3 o, vec3 d, float t) { int id; return rayHit(o, d, t, true, id); }
vec3 sky(vec3 d) { return d.y > 0. ? mix(skyH, skyZ, sqrt(d.y)) : mix(skyH * .8, skyG, smoothstep(0., .18, -d.y)); }
vec3 view(vec3 d) { vec2 uv = vec2(atan(d.z, d.x) * .15915494 + .5 + envM.x, asin(clamp(d.y, -1., 1.)) * .31830989 + .5 + envM.y); vec3 c = pow(textureLod(tEnv, vec2(fract(uv.x), uv.y), 0.).rgb, vec3(2.2)); float l = dot(c, vec3(.2126, .7152, .0722)); return (mix(vec3(l), c, .66) * vec3(.95, .92, .9) + vec3(.08, .08, .08)) * envK; }
// 창: 크기·방향·거리를 보고 골라, 창 안의 한 점으로 그림자 선을 쏴요
vec3 portal(vec3 p, vec3 n, vec3 ng, vec2 u, float pick) {
  float w[${PW}], s = 0.; for (int i = 0; i < nP; i++) { vec3 c = vec3(pA[i].x, (pB[i].z + pB[i].w) * .5, pA[i].y), d = c - p; float r2 = dot(d, d) + .1, side = -(d.x * pB[i].x + d.z * pB[i].y) * 1.; float ar = pA[i].z * (pB[i].w - pB[i].z); w[i] = ar / r2 * (side > -.02 ? 1. : .0) * (max(dot(n, d) / sqrt(r2), 0.) + .15) * (max(side, 0.) / sqrt(r2) + .05); s += w[i]; }
  if (s <= 0.) return vec3(0.); float k = pick * s; int j = nP - 1; for (int i = 0; i < nP; i++) { if (k < w[i]) { j = i; break; } k -= w[i]; } if (w[j] <= 0.) return vec3(0.);
  vec2 t = vec2(-pB[j].y, pB[j].x); float a = (u.x - .5) * pA[j].z; vec3 q = vec3(pA[j].x + t.x * a, mix(pB[j].z, pB[j].w, u.y), pA[j].y + t.y * a), d = q - p; float r2 = dot(d, d), r = sqrt(r2); d /= r; float cs = -dot(d, vec3(pB[j].x, 0., pB[j].y)), cn = dot(n, d); if (cs <= 0. || cn <= 0. || dot(ng, d) <= 0.) return vec3(0.);
  if (blocked(p, d, 30.)) return vec3(0.); float g = cn * cs / max(r2, .02) * pA[j].z * (pB[j].w - pB[j].z) * s / w[j]; return sky(d) * min(g, 12.) * .31830989; }
vec3 sunny(vec3 p, vec3 n, vec3 ng, vec2 u) { float a = u.x * 6.2831853, r = sqrt(u.y) * sunR; vec3 d = normalize(basis(sunD) * vec3(cos(a) * r, sin(a) * r, 1.)); float c = dot(n, d); if (c <= 0. || dot(ng, d) <= 0. || sunE.r <= 0.) return vec3(0.); return blocked(p, d, 40.) ? vec3(0.) : sunE * c * .31830989; }
vec3 lamps(vec3 p, vec3 n, vec3 ng, vec2 u, float pick) {
  float w[${LM}], s = 0.; for (int i = 0; i < nL; i++) { vec3 d = lA[i].xyz - p; float r2 = dot(d, d) + .05; w[i] = lA[i].w / r2 * (max(dot(n, d) / sqrt(r2), 0.) + .08); s += w[i]; } if (s <= 0.) return vec3(0.);
  float k = pick * s; int j = nL - 1; for (int i = 0; i < nL; i++) { if (k < w[i]) { j = i; break; } k -= w[i]; }
  float z = 1. - 2. * u.x, q = sqrt(max(0., 1. - z * z)), a = u.y * 6.2831853; float R = lB[j].w; vec3 o = lA[j].xyz + vec3(q * cos(a), z, q * sin(a)) * abs(R), d = o - p; float r2 = dot(d, d), r = sqrt(r2); d /= r; float c = dot(n, d); if (c <= 0. || dot(ng, d) <= 0.) return vec3(0.); float cone = R < 0. ? smoothstep(.45, .9, d.y) : 1.; if (cone <= 0. || blocked(p, d, r - .01)) return vec3(0.);
  return lB[j].rgb * cone * c / max(r2, .03) * .31830989 * s / w[j] * lA[j].w; }
vec3 triCol(float v) { float r = floor(v / 65536.), g = floor((v - r * 65536.) / 256.), b = v - r * 65536. - g * 256.; vec3 c = vec3(r, g, b) / 255.; return c * c; }
// 부딪힌 자리의 색과 방향
void surf(int id, vec3 p, vec3 d, bool fine, out vec3 n, out vec3 al, out vec3 em) { vec4 v = texelFetch(tTri, tx(id * 3), 0); vec3 e1 = texelFetch(tTri, tx(id * 3 + 1), 0).xyz, e2 = texelFetch(tTri, tx(id * 3 + 2), 0).xyz; n = normalize(cross(e1, e2)); if (dot(n, d) > 0.) n = -n; al = triCol(v.w); em = vec3(0.);
  if (fine) { vec4 b = texelFetch(tUv, tx(id * 2 + 1), 0); if (b.z > .5) { vec4 a = texelFetch(tUv, tx(id * 2), 0); vec3 q = p - v.xyz; float d00 = dot(e1, e1), d01 = dot(e1, e2), d11 = dot(e2, e2), d20 = dot(q, e1), d21 = dot(q, e2), de = d00 * d11 - d01 * d01; if (de > 1e-14) { float s = (d11 * d20 - d01 * d21) / de, t = (d00 * d21 - d01 * d20) / de; int k = int(b.z + .5) - 1; vec3 c = pow(textureLod(tAt, vec3(a.xy * (1. - s - t) + a.zw * s + b.xy * t, float(k)), 0.).rgb, vec3(2.2)); al = min(al * c / max(lumA[k], vec3(.02)), vec3(.9)); } } }
  if (p.y < .012 && n.y > .9) { vec2 uv = (p.xz - flR.xy) * flR.zw; if (uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.) { vec4 f = textureLod(tFloor, vec2(uv.x, 1. - uv.y), 0.); if (f.a > .5) al = pow(f.rgb, vec3(2.2)); } }
  if (p.y > ceilY && n.y < -.9) em = ceilE; }
vec3 skyAt(vec3 p, vec3 n) { vec3 d = cosDir(n, rnd()); return blocked(p, d, 30.) ? vec3(0.) : sky(d); }
vec3 direct(vec3 p, vec3 n, vec3 ng) {   // 튕긴 자리에서는 해·창·등 가운데 하나만 골라 쏴요
  float ps = sunE.r > 0. ? .4 : 0., pl = nL > 0 ? .25 : 0., pw = 1. - ps - pl; vec2 a = rnd(), b = rnd(); if (a.x < ps) return sunny(p, n, ng, b) / ps; if (a.x < ps + pl) return lamps(p, n, ng, b, a.y) / pl; if (open > 0) { vec3 d = cosDir(n, b); return blocked(p, d, 30.) ? vec3(0.) : sky(d) / pw; } return portal(p, n, ng, b, a.y) / pw; }
vec3 path(vec3 o, vec3 d, bool first, out bool miss) {   // 이 방향에서 오는 빛
  vec3 L = vec3(0.), T = vec3(1.); miss = false;
  for (int b = 0; b < 4; b++) { float t = 60.; int id; if (!rayHit(o, d, t, false, id)) { if (b == 0) miss = true; break; }
    vec3 p = o + d * t, n, al, em; surf(id, p, d, b == 0 && !first, n, al, em); p += n * .0015; L += T * em; T *= al; L += T * (b == 0 && !first ? sunny(p, n, n, rnd()) + (open > 0 ? skyAt(p, n) : portal(p, n, n, rnd(), rnd().x)) + (nL > 0 ? lamps(p, n, n, rnd(), rnd().x) : vec3(0.)) : direct(p, n, n)); if (b == 3) { L += T * amb; break; }
    if (b > 0) { float q = clamp(max(T.r, max(T.g, T.b)) * 1.3, .1, 1.); if (rnd().x > q) break; T /= q; }
    d = cosDir(n, rnd()); o = p; }
  return L; }
vec3 vndf(vec3 v, float a, vec2 u) { vec3 h = normalize(vec3(a * v.x, a * v.y, v.z)); float l = h.x * h.x + h.y * h.y; vec3 t1 = l > 0. ? vec3(-h.y, h.x, 0.) / sqrt(l) : vec3(1., 0., 0.), t2 = cross(h, t1); float r = sqrt(u.x), f = 6.2831853 * u.y, x = r * cos(f), y = r * sin(f), s = .5 * (1. + h.z); y = (1. - s) * sqrt(max(0., 1. - x * x)) + s * y; vec3 n = x * t1 + y * t2 + sqrt(max(0., 1. - x * x - y * y)) * h; return normalize(vec3(a * n.x, a * n.y, max(1e-4, n.z))); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); float z = texelFetch(gD, c, 0).r; vec2 res = vec2(textureSize(gD, 0)); vec4 q = invPV * vec4((vec2(c) + .5) / res * 2. - 1., z * 2. - 1., 1.); vec3 p = q.xyz / q.w, V = normalize(eye - p);
  sd = uvec3(uvec2(c + org), uint(frame)); 
  #define R2(i, k) fract(vec2(seq[i], seq[i + 1]) + even(c + org, k))
  vec2 uP = R2(0, 0), uS = R2(2, 1), uB = R2(4, 2), uL = R2(6, 3);
  if (z >= 1.) { vec3 b;
    if (open > 0) { float v = 1.; if (V.y > .02 && eye.y > gy) { vec3 g = eye - V * ((eye.y - gy) / V.y); vec3 d = cosDir(vec3(0., 1., 0.), uP); v = blocked(g + vec3(0., .002, 0.), d, 6.) ? 0. : 1.; v = mix(1., v, .45 * smoothstep(40., 20., length(g.xz))); }   // 흰 바탕에 집이 떠 보이지 않게 옅은 그늘만
      vec3 w = clamp(bgC, 0., 1.) * 16.; ivec3 i = ivec3(min(w, 15.)); vec3 f = w - vec3(i); b = (vec3(lut[i.x], lut[i.y], lut[i.z]) * (1. - f) + vec3(lut[i.x + 1], lut[i.y + 1], lut[i.z + 1]) * f) * bgK * mix(vec3(.08, .065, .055), vec3(1.), v); }
    else b = view(-V); oC = vec4(b, 0.); oS = vec4(0.); oA = vec4(1., 1., 1., 0.); oI = vec4(0.); return; }
  vec4 a = texelFetch(gA, c, 0), nn = texelFetch(gN, c, 0), e = texelFetch(gE, c, 0); vec3 al = a.rgb * a.rgb, N = oct(nn.xy), Ng = oct(nn.zw), em = e.rgb * e.rgb * 8. * glowK; float ro = e.a, me = a.a > .95 ? 0. : a.a / .8, far = length(eye - p); bool thin = a.a > .95;
  vec3 N0 = N; if (thin && rnd().x < .5) { N = -N; Ng = -Ng; }   // 얇은 천·잎: 뒤에서 든 빛도 비쳐요
  vec3 o = p + Ng * (.0015 + far * .0004); bool mir = a.a > .8 && !thin; if (mir) me = 1.;
  // 퍼지는 빛
  vec3 D = vec3(0.), I = vec3(0.);   // D: 해·등(또렷한 그림자), I: 하늘빛·튕긴 빛(부드러운 빛). 따로 모아야 얼룩을 더 세게 지울 수 있어요
  if (me < .95) { D += sunny(o, N, Ng, uS); vec2 r = rnd(); if (open > 0) { vec3 d = cosDir(N, uP); if (dot(d, Ng) > 0. && !blocked(o, d, 30.)) I += sky(d); } else I += portal(o, N, Ng, uP, r.x); if (nL > 0) D += lamps(o, N, Ng, uL, r.y);
    if (half2 == 0 || ((c.x + c.y + frame) & 1) == 0) { vec3 d = cosDir(N, uB); if (dot(d, Ng) > 0.) { bool ms; I += min(path(o, d, true, ms), vec3(min(3., cap))) * (half2 == 0 ? 1. : 2.); } } if (p.y > ceilY && N.y < -.9) I += ceilE * .6; }
  // 비치는 빛 (마루·타일·화면·유리·금속)
  vec3 S = vec3(0.), F0 = mix(vec3(.04), al, me), Nv = dot(N0, V) > 0. ? N0 : normalize(N0 - 1.02 * dot(N0, V) * V); float fr0 = pow(1. - clamp(dot(Nv, V), 0., 1.), 5.), ps = mir ? 1. : clamp(max(F0.g, .04) + fr0 * (1. - ro), .0, 1.) ; ps = mir || me > .5 ? 1. : ro > .85 ? 0. : clamp(ps * 4., ro < .2 ? .7 : .25, 1.);
  if (ps > 0. && rnd().x < ps) { mat3 B = basis(Nv); vec3 v = V * B; float al2 = max(ro * ro, .0008); vec3 h = mir ? vec3(0., 0., 1.) : vndf(v, al2, rnd()); vec3 l = reflect(-v, h); if (l.z > 0.) { vec3 d = B * l; float un = dot(d, Ng); if (un < .01 && ro < .25) { d = normalize(d + Ng * (.02 - un)); un = .01; } if (un > 0.) { vec3 F = F0 + (max(vec3(1. - ro) * mix(.3, 1., smoothstep(.004, .05, dot(al, vec3(.333)))), F0) - F0) * pow(1. - clamp(dot(v, h), 0., 1.), 5.); if (mir) F = al; float a2 = al2 * al2, gl = 2. * l.z / (l.z + sqrt(a2 + (1. - a2) * l.z * l.z)), gv = 2. * v.z / (v.z + sqrt(a2 + (1. - a2) * v.z * v.z)); float G1 = 1. / (1. + (1. / gl - 1.) + (1. / gv - 1.)) / gv; bool ms; vec3 r = path(o, d, false, ms); if (ms) r = open > 0 ? sky(d) : view(d); if (mir) { h = vec3(0., 0., 1.); bool m2; vec3 r2 = path(o, d, false, m2); if (m2) r2 = r; r = (r + r2) * .5; } S = min(F * (mir ? 1. : G1) * min(r, vec3(cap * 2.)) / ps, vec3(8.)); } } }
  vec3 C = D * al * (1. - me); I *= al * (1. - me); float lm = dot(D, vec3(.2126, .7152, .0722)), li = dot(I / (al * (1. - me) + .004), vec3(.2126, .7152, .0722)); S += em;
  if (!(dot(C + S + I, vec3(1.)) < 1e4)) { C = vec3(0.); S = vec3(0.); I = vec3(0.); lm = li = 0.; }
  float ls = dot(S - em, vec3(.2126, .7152, .0722)); oC = vec4(C, min(lm * lm, 400.)); oS = vec4(S, min(ls * ls, 400.)); oA = vec4(al * (1. - me), ro); oI = vec4(I, min(li * li, 400.));
}`;
  const NRM = `precision highp float; layout(location = 0) out vec4 o; uniform sampler2D gN, gD; uniform mat4 invPV; uniform vec3 eye; uniform float k;
vec3 oct(vec2 e) { vec3 v = vec3(e.x, 1. - abs(e.x) - abs(e.y), e.y); if (v.y < 0.) v.xz = (1. - abs(v.zx)) * vec2(v.x >= 0. ? 1. : -1., v.z >= 0. ? 1. : -1.); return normalize(v); }
void main() { ivec2 c = ivec2(gl_FragCoord.xy); float z = texelFetch(gD, c, 0).r; if (z >= 1.) { o = vec4(0., 0., 0., 40.) * k; return; } vec4 q = invPV * vec4((vec2(c) + .5) / vec2(textureSize(gD, 0)) * 2. - 1., z * 2. - 1., 1.); o = vec4(oct(texelFetch(gN, c, 0).xy), min(length(eye - q.xyz / q.w), 40.)) * k; }`;
  const ADD = `precision highp float; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c; layout(location = 3) out vec4 d; uniform sampler2D t0, t1, t2, t3; uniform float k; void main() { ivec2 p = ivec2(gl_FragCoord.xy); a = texelFetch(t0, p, 0) * k; b = texelFetch(t1, p, 0) * k; c = texelFetch(t2, p, 0) * k; d = texelFetch(t3, p, 0) * k; }`;
  // ---------- 알갱이 지우기: 결·모서리는 그대로 두고 밝기만 고르게 ----------
  // 색을 뺀 '빛'만 골라 펴서 나뭇결·천 짜임은 흐려지지 않아요
  const PREP = `precision highp float; layout(location = 0) out vec4 oD; layout(location = 1) out vec4 oS; layout(location = 2) out vec4 oI; uniform sampler2D t0, t1, t2, t3; uniform float k, n;
  void main() { ivec2 p = ivec2(gl_FragCoord.xy), z = textureSize(t0, 0) - 1; vec3 W = vec3(.2126, .7152, .0722); vec3 A = texelFetch(t2, p, 0).rgb * k + .004; vec4 D = texelFetch(t0, p, 0) * k, S = texelFetch(t1, p, 0) * k, I = texelFetch(t3, p, 0) * k; D.rgb /= A; I.rgb /= A;
    vec3 m = vec3(0.), m2 = vec3(0.), v2 = vec3(0.); for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { if (x == 0 && y == 0) continue; ivec2 q = clamp(p + ivec2(x, y), ivec2(0), z); vec3 a = texelFetch(t2, q, 0).rgb * k + .004; vec4 d = texelFetch(t0, q, 0) * k, s = texelFetch(t1, q, 0) * k, i = texelFetch(t3, q, 0) * k; vec3 l = vec3(dot(d.rgb / a, W), dot(s.rgb, W), dot(i.rgb / a, W)); m += l; m2 += l * l; v2 += vec3(d.a, s.a, i.a); }
    m /= 24.; m2 /= 24.; v2 /= 24.; vec3 sg = sqrt(max(m2 - m * m, vec3(0.))), l = vec3(dot(D.rgb, W), dot(S.rgb, W), dot(I.rgb, W)), f = min(vec3(1.), (m + vec3(2.5, mix(1., 3., smoothstep(.1, .4, texelFetch(t2, p, 0).a * k)), 2.) * sg + 1e-5) / max(l, vec3(1e-5))), va = max(v2 - m * m, vec3(0.)) / n;   // 혼자만 번쩍이는 점을 눌러요
    oD = vec4(D.rgb * f.x, va.x); oS = vec4(S.rgb * f.y, va.y); oI = vec4(I.rgb * f.z, va.z); }`;
  const BLUR = `precision highp float; layout(location = 0) out vec4 oD; layout(location = 1) out vec4 oS; layout(location = 2) out vec4 oI; uniform sampler2D tD, tS, tI, t2, tN; uniform float k, px; uniform int st;
  void main() { ivec2 p = ivec2(gl_FragCoord.xy), z = textureSize(tD, 0) - 1; vec3 W = vec3(.2126, .7152, .0722); vec4 D = texelFetch(tD, p, 0), S = texelFetch(tS, p, 0), J = texelFetch(tI, p, 0), N = texelFetch(tN, p, 0), A = texelFetch(t2, p, 0) * k; if (N.w > 39.) { oD = D; oS = S; oI = J; return; } float nl = length(N.xyz); vec3 n = N.xyz / max(nl, 1e-3);
    float lD = dot(D.rgb, W), lS = dot(S.rgb, W), lI = 0., vI = 0., wl = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(p + ivec2(x, y) * st, ivec2(0), z); vec4 M = texelFetch(tN, q, 0); float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) * (dot(M.xyz, n) > .8 && abs(M.w - N.w) < .05 * N.w ? 1. : .001); vec4 i = texelFetch(tI, q, 0); lI += dot(i.rgb, W) * w; vI += i.a * w; wl += w; } lI /= wl; vI /= wl;   // 이웃과 비교할 밝기도 먼저 고르게 해요
    float sD = 3.2 * sqrt(D.a) + .006 * lD + 1e-5, sS = 2.5 * sqrt(S.a) + 1e-5, sI = 5. * sqrt(vI) + .02 * lI + 1e-5, soft = smoothstep(.04, .4, A.a); vec3 w = vec3(0.), v = vec3(0.), cD = vec3(0.), cS = vec3(0.), cI = vec3(0.);
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { ivec2 q = p + ivec2(x, y) * st; if (any(lessThan(q, ivec2(0))) || any(greaterThan(q, z))) continue; float h = (x == 0 ? .375 : abs(x) == 1 ? .25 : .0625) * (y == 0 ? .375 : abs(y) == 1 ? .25 : .0625); vec4 M = texelFetch(tN, q, 0), d = texelFetch(tD, q, 0), s = texelFetch(tS, q, 0), i = texelFetch(tI, q, 0), a = texelFetch(t2, q, 0) * k; if (M.w > 39.) continue;
      float nd = max(dot(n, M.xyz / max(length(M.xyz), 1e-3)), 0.); nd = pow(max(nd, 1e-4), mix(3., 48., smoothstep(.82, .98, nl))); float dz = abs(M.w - N.w) / (px * N.w * float(st) * 6. + .01 * N.w), g = h * nd * exp(-dz), ra = exp(-abs(a.a - A.a) * 14.);
      vec3 e = vec3(g * exp(-abs(dot(d.rgb, W) - lD) / sD), g * ra * mix(x == 0 && y == 0 ? 1. : .5, 1., soft) * exp(-abs(dot(s.rgb, W) - lS) / sS) * exp(-length(a.rgb - A.rgb) * 6.), g * exp(-abs(dot(i.rgb, W) - lI) / sI));
      cD += d.rgb * e.x; cS += s.rgb * e.y; cI += i.rgb * e.z; w += e; v += vec3(d.a, s.a, i.a) * e * e; }
    v /= max(w * w, vec3(1e-9)); oD = vec4(cD / max(w.x, 1e-6), v.x); oS = vec4(cS / max(w.y, 1e-6), v.y); oI = w.z > 1e-5 ? vec4(cI / w.z, v.z) : J; }`;
  // ---------- 카메라: 노출·흰색 맞춤·빛 번짐·필름 색 ----------
  const LAST = `precision highp float; layout(location = 0) out vec4 o; uniform sampler2D tD, tS, tI, t2, tB; uniform float k, ex, grain, bloom, vig; uniform vec3 wb; uniform vec2 off, full; uniform vec2 org;
  float hs(vec2 p) { uvec2 q = uvec2(p); uint h = q.x * 374761393u + q.y * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; return float((h ^ (h >> 16u)) >> 8u) / 16777216.; }
  // 필름처럼: 어두운 곳은 또렷하게, 밝은 곳은 부드럽게 하얘져요
  vec3 cu(vec3 x) { return (x * (.22 * x + .03) + .002) / (x * (.22 * x + .3) + .06) - .0333; }
  vec3 film(vec3 c) { c = max(c, 0.); float m = max(c.r, max(c.g, c.b)); c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), .35 * smoothstep(1.2, 6., m)); c = clamp(cu(c * 2.) / cu(vec3(13.)), 0., 1.); float l = dot(c, vec3(.2126, .7152, .0722)); c = clamp(l + (c - l) * 1.06, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); return mix(c, c * c * (3. - 2. * c), .42); }
  void main() { ivec2 p = ivec2(gl_FragCoord.xy) + ivec2(off); vec2 uv = (gl_FragCoord.xy + org) / full; vec4 A = texelFetch(t2, p, 0) * k; vec3 c = (texelFetch(tD, p, 0).rgb + texelFetch(tI, p, 0).rgb) * (A.rgb + .004) + texelFetch(tS, p, 0).rgb;
    c *= ex * wb; c += texture(tB, uv).rgb * bloom; vec2 v = (uv - .5) * vec2(1.1, 1.); c *= 1. - vig * smoothstep(.1, .62, dot(v, v) * 1.25); c = film(c);
    float l = dot(c, vec3(.3, .6, .1)), g = hs(gl_FragCoord.xy + org) + hs(gl_FragCoord.yx + org.yx + 91.) - 1.; c += g * grain * (1. - abs(l - .4)) + (hs(gl_FragCoord.xy + org + 7.) - .5) / 255.; o = vec4(c, 1.); }`;

  // 바탕색이 카메라를 거친 뒤에도 화면과 같은 색이 되도록 거꾸로 셈한 표
  const LUT = (() => { const cu = x => (x * (.22 * x + .03) + .002) / (x * (.22 * x + .3) + .06) - .0333, f = v => { let c = Math.min(1, Math.max(0, cu(v * 2) / cu(13))); c = c < .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055; return c + (c * c * (3 - 2 * c) - c) * .42; }, a = []; for (let i = 0; i <= 16; i++) { let lo = 0, hi = 6.5; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (f(m) < i / 16) lo = m; else hi = m; } a.push(lo); } return a; })();

  async function shoot(q) {
    const { scene, camera, renderer } = q, T = window.THREE, gl = renderer.getContext(), t0 = performance.now(), say = k => q.onStep && q.onStep(k), dead = () => { if (q.stop()) throw new Error('photo stopped'); if (gl.isContextLost()) throw new Error('context lost'); };
    if (!renderer.capabilities.isWebGL2 || (gl.getParameter(gl.MAX_DRAW_BUFFERS) < 4) || !(renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'))) return null;
    const bin = [], keep = x => { bin.push(x); return x; }, seed = { value: 1 }, basics = new Map(), auto = renderer.autoClear, clr = [renderer.getClearColor(new T.Color()), renderer.getClearAlpha()], shadow = renderer.shadowMap.enabled, env = scene.environment, bg = scene.background, tm = renderer.toneMapping; let undress = null;
    const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; keep(quad.geometry); const qs = new T.Scene(); qs.add(quad);
    const mk = (f, u, more) => keep(new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'in vec3 position;\n' + VERT, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([a, b]) => [a, { value: b }])), depthTest: false, depthWrite: false, toneMapped: false, ...more }));
    // GPU가 밀리지 않게, 일이 끝났다는 신호를 기다려요. 기다리는 동안 화면의 %도 움직여요
    const fence = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); let n = 0; for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; if (r === gl.WAIT_FAILED || gl.isContextLost()) break; await wait(n++ < 4 ? 0 : 4); if (q.stop()) break; } gl.deleteSync(s); dead(); };
    try {
      say(.01); await wait(); const S = collect(T, scene); dead(); if (S.n < 20) return null; await wait(); const B = build(S.tri, S.n); dead();
      const tri = new Float32Array(TW * Math.ceil(S.n * 3 / TW) * 4); for (let i = 0; i < S.n; i++) { const j = B.idx[i] * 9, o = i * 12, a = S.tri; for (let k = 0; k < 3; k++) { tri[o + k] = a[j + k]; tri[o + 4 + k] = a[j + 3 + k] - a[j + k]; tri[o + 8 + k] = a[j + 6 + k] - a[j + k]; } tri[o + 3] = S.col[B.idx[i]]; }
      const tTri = keep(floatTex(T, tri, S.n * 3)), tNode = keep(floatTex(T, B.nodes.subarray(0, B.used * 8), B.used * 2)), info = { tris: S.n, nodes: B.used, deep: B.deep, build: Math.round(performance.now() - t0) }; const A = atlas(T, S), uvt = new Float32Array(TW * Math.ceil(S.n * 2 / TW) * 4), lumA = new Array(AN).fill(0).map(() => new T.Vector3(1, 1, 1)); A.slot.forEach(([n, a]) => lumA[n].set(...a)); keep(A.t);
      for (let i = 0; i < S.n; i++) { const j = B.idx[i], q = S.lay[j] >= 0 && A.slot.get(S.lay[j]), o = i * 8; for (let k = 0; k < 6; k++) uvt[o + k] = S.uv[j * 6 + k]; uvt[o + 6] = q ? q[0] + 1 : 0; } const tUv = keep(floatTex(T, uvt, S.n * 2));
      say(.03); await wait();
      const v4 = (a, n) => { while (a.length < n) a.push(new T.Vector4()); return a.slice(0, n); }, P = q.portals.slice(0, PW), L = q.lamps.slice(0, LM), near = camera.near, far = camera.far;
      const mt = mk(TRACE, { gA: null, gN: null, gE: null, gD: null, tNode, tTri, tUv, tAt: A.t, lumA, tEnv: q.env, tFloor: q.floor.tex, invPV: new T.Matrix4(), eye: camera.getWorldPosition(new T.Vector3()), org: new T.Vector2(), frame: 0, sub: 0, seq: GOLD.slice(), sunD: q.sun.dir.clone().normalize(), sunE: q.sun.color, skyZ: q.sky[0], skyH: q.sky[1], skyG: q.sky[2], ceilE: q.ceil, amb: new T.Vector3(.02, .02, .02), sunR: q.sun.size || .012, envK: 1, ceilY: q.ceilY, glowK: 1, gy: q.groundY || 0, lut: new Array(17).fill(1), bgC: q.bg || new T.Vector3(1, 1, 1), bgK: new T.Vector3(1, 1, 1), flR: q.floor.rect, envM: q.envM || new T.Vector4(), nP: P.length, nL: L.length, nNode: B.used, open: q.open ? 1 : 0, half2: q.half === false ? 0 : 1, cap: 3,
        pA: v4(P.map(w => new T.Vector4(w.x, w.z, w.len, 0)), PW), pB: v4(P.map(w => new T.Vector4(w.nx, w.nz, w.y0, w.y1)), PW), lA: v4(L.map(l => new T.Vector4(l.x, l.y, l.z, l.k)), LM), lB: v4(L.map(l => new T.Vector4(l.r, l.g, l.b, l.size)), LM) });
      const add = mk(ADD, { t0: null, t1: null, t2: null, t3: null, k: 1 }, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true }), nrm = mk(NRM, { gN: null, gD: null, invPV: new T.Matrix4(), eye: camera.getWorldPosition(new T.Vector3()), k: 1 }, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true }), prep = mk(PREP, { t0: null, t1: null, t2: null, t3: null, k: 1, n: 1 }), blur = mk(BLUR, { tD: null, tS: null, tI: null, t2: null, tN: null, k: 1, px: .001, st: 1 }), last = mk(LAST, { tD: null, tS: null, tI: null, t2: null, tB: null, k: 1, ex: 1, grain: .012, bloom: q.open ? .03 : .1, vig: q.open ? 0 : .22, wb: new T.Vector3(1, 1, 1), off: new T.Vector2(), full: new T.Vector2(), org: new T.Vector2() });
      renderer.shadowMap.enabled = false; scene.environment = null; scene.background = null; renderer.toneMapping = T.NoToneMapping; undress = dress(T, scene, seed, basics); renderer.setClearColor(0, 0);
      const rt = (w, h, n, type, opt) => { const r = keep(new T.WebGLMultipleRenderTargets(w, h, n, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, type: T.HalfFloatType, depthBuffer: false, ...opt })); return r; };
      const pass = (m, to, sc) => { quad.material = m; renderer.setRenderTarget(to); if (to && sc) { to.scissorTest = true; to.scissor.set(...sc); renderer.setRenderTarget(to); } renderer.autoClear = false; renderer.render(qs, flat); if (to && sc) { to.scissorTest = false; } };
      const wipe = to => { renderer.setRenderTarget(to); renderer.clear(true, true, false); };
      // 한 벌의 그림판 (칸 크기만큼)
      const set = (w, h) => { const G = rt(w, h, 3, 0, { depthBuffer: true }); G.texture[0].type = G.texture[2].type = T.UnsignedByteType; G.depthTexture = keep(new T.DepthTexture(w, h, T.UnsignedIntType)); return { w, h, G, one: rt(w, h, 4), sum: rt(w, h, 4), nrm: rt(w, h, 1), a: rt(w, h, 3), b: rt(w, h, 3) }; };
      const free = s => { [s.G, s.one, s.sum, s.nrm, s.a, s.b].forEach(r => { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); bin.splice(bin.indexOf(r), 1); }); };
      // 카메라 한 칸을 n번 계산해 모아요. one에는 24번까지만 모았다가 sum으로 옮겨, 작은 값이 사라지지 않게 해요
      let slice = 1, cost = 0; const KEEP = 24, mSeq = n => GOLD.map(g => (.5 + n * g) % 1);
      const gather = async (s, rect, FW, FH, n, per, step, from) => {
        const [x, y] = rect, u = mt.uniforms; wipe(s.sum); wipe(s.one); wipe(s.nrm); let part = 0; const views = Math.min(24, Math.ceil(n / per));
        mt.blending = T.CustomBlending; mt.blendEquation = T.AddEquation; mt.blendSrc = mt.blendDst = T.OneFactor; mt.transparent = true;
        u.gA.value = s.G.texture[0]; u.gN.value = s.G.texture[1]; u.gE.value = s.G.texture[2]; u.gD.value = s.G.depthTexture; u.org.value.set(x, FH - y - s.h);
        for (let i = 0; i < n; i++) {
          if (i % per === 0) { const j = i / per | 0, jx = (.5 + j * .7548776662) % 1 - .5, jy = (.5 + j * .5698402909) % 1 - .5; camera.setViewOffset(FW, FH, x + jx, y + jy, s.w, s.h); camera.updateMatrixWorld(); seed.value = (from + i) * 7 + 1; renderer.setRenderTarget(s.G); renderer.autoClear = true; renderer.render(scene, camera); u.invPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(); if (j < views) { const b = nrm.uniforms; b.gN.value = s.G.texture[1]; b.gD.value = s.G.depthTexture; b.invPV.value.copy(u.invPV.value); b.k.value = 1 / views; pass(nrm, s.nrm); } }
          u.frame.value = from + i; mSeq(from + i).forEach((v, k) => { u.seq.value[k] = v; }); const t = performance.now(), hh = Math.ceil(s.h / slice);
          for (let y0 = 0; y0 < s.h; y0 += hh) { pass(mt, s.one, [0, y0, s.w, Math.min(hh, s.h - y0)]); if (slice > 1) await fence(); }
          if (slice === 1) await fence(); const ms = performance.now() - t; cost = cost ? cost * .7 + ms * .3 : ms; slice = Math.max(1, Math.min(24, Math.round(cost / 90)));   // 한 번에 시키는 일을 0.1초쯤으로 나눠 화면이 멈추지 않게 해요
          if (++part === KEEP || i === n - 1) { const a = add.uniforms; [0, 1, 2, 3].forEach(k => { a['t' + k].value = s.one.texture[k]; }); pass(add, s.sum); wipe(s.one); part = 0; }
          step && step((i + 1) / n);
        }
        camera.clearViewOffset();
      };
      const clean = (s, n, px, rounds) => { const u = prep.uniforms, b = blur.uniforms; [0, 1, 2, 3].forEach(k => { u['t' + k].value = s.sum.texture[k]; }); u.k.value = 1 / n; u.n.value = n; pass(prep, s.a); let from = s.a, to = s.b; b.t2.value = s.sum.texture[2]; b.tN.value = s.nrm.texture[0]; b.k.value = 1 / n; b.px.value = px; for (let i = 0; i < rounds; i++) { b.tD.value = from.texture[0]; b.tS.value = from.texture[1]; b.tI.value = from.texture[2]; b.st.value = 1 << i; pass(blur, to); [from, to] = [to, from]; } return from; };
      // ---- 1) 작게 찍어 밝기·색·걸리는 시간을 재요 ----
      const asp = q.W / q.D, pw = Math.round(Math.sqrt(q.pilot || 70000) * Math.sqrt(asp)), ph = Math.round(pw / asp), fovPx = 2 * Math.tan(camera.fov * Math.PI / 360), ps = set(pw, ph); mt.uniforms.envK.value = .2;
      await gather(ps, [0, 0], pw, ph, 2, 1, null, 0); const bad = (renderer.info.programs || []).find(p => p.diagnostics && !p.diagnostics.runnable); if (bad) throw new Error('photo shader'); let tp = performance.now(); await gather(ps, [0, 0], pw, ph, 1, 1, null, 0); const PN = q.pilotN || Math.max(8, Math.min(24, Math.round(7000 / (performance.now() - tp)))); tp = performance.now(); await gather(ps, [0, 0], pw, ph, PN, 2, k => say(.03 + .05 * k), 0); const per = (performance.now() - tp) / PN / (pw * ph);   // 점 하나에 걸리는 시간
      const put = f => { const r = keep(new T.WebGLRenderTarget(pw, ph, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })); pass(f, r); return r; };
      const fin = clean(ps, PN, fovPx / ph, 4), join = mk(`precision highp float; layout(location = 0) out vec4 o; uniform sampler2D tD, tS, tI, t2, tN; uniform float k; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 A = texelFetch(t2, p, 0) * k; o = vec4((texelFetch(tD, p, 0).rgb + texelFetch(tI, p, 0).rgb) * (A.rgb + .004) + texelFetch(tS, p, 0).rgb, texelFetch(tN, p, 0).w); }`, { tD: fin.texture[0], tS: fin.texture[1], tI: fin.texture[2], t2: ps.sum.texture[2], tN: ps.nrm.texture[0], k: 1 / PN });
      // 밝기 읽기: 소수 그림은 못 읽는 휴대폰이 있어서, 로그로 바꿔 보통 그림(8비트)에 담아 읽어요
      const m0 = put(join), enc = mk('precision highp float; layout(location = 0) out vec4 o; uniform sampler2D t; void main() { vec4 c = texelFetch(t, ivec2(gl_FragCoord.xy), 0); o = vec4((log2(max(c.rgb, vec3(.00025))) + 12.) / 16., c.a > 30. ? 0. : 1.); }', { t: m0.texture }), m8 = keep(new T.WebGLRenderTarget(pw, ph, { depthBuffer: false, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter })), a8 = new Uint8Array(pw * ph * 4); pass(enc, m8); renderer.readRenderTargetPixels(m8, 0, 0, pw, ph, a8);
      const lum = [], rgb = []; for (let i = 0; i < a8.length; i += 4) { if (a8[i + 3] < 128) continue; const c = [0, 1, 2].map(j => 2 ** (a8[i + j] / 255 * 16 - 12)), l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722; lum.push(l); rgb.push([l, c]); }
      if (lum.length < 50) return null; const so = lum.slice().sort((a, b) => a - b), mid = so[Math.floor(so.length * .6)], lg = Math.exp(lum.reduce((a, l) => a + Math.log(l + 1e-4), 0) / lum.length); if (!(mid > 1e-6)) return null;
      const p85 = so[Math.floor(so.length * .85)], ex = Math.min((q.key || .54) / (mid * .6 + lg * .4), (q.top || .82) / p85), av = [0, 0, 0]; let cn = 0; rgb.forEach(([l, c]) => { if (l > mid * .7 && l < mid * 2.5) { c.forEach((v, k) => { av[k] += v / l; }); cn++; } }); const want = q.white || [1.05, 1, .925], wb = cn ? want.map((w, k) => Math.min(1.6, Math.max(.6, ((w * av[1]) / Math.max(av[k], 1e-4)) ** .6))) : [1, 1, 1];
      mt.uniforms.envK.value = (q.envGain || 2) / ex; mt.uniforms.glowK.value = (q.glow || 6) / ex; mt.uniforms.cap.value = (q.cap || 10) / ex; last.uniforms.ex.value = ex; last.uniforms.wb.value.fromArray(wb); if (q.open) { mt.uniforms.lut.value = LUT; mt.uniforms.bgK.value.fromArray(wb.map(w => 1 / (ex * w))); } Object.assign(info, { ex, mid, lg, p85, wb, per: per * 1e6 });
      // 빛 번짐: 작은 사진의 아주 밝은 곳만 크게 퍼뜨려요
      await gather(ps, [0, 0], pw, ph, 8, 1, k => say(.08 + .01 * k), 0); const f2 = clean(ps, 8, fovPx / ph, 4); Object.assign(join.uniforms.tD, { value: f2.texture[0] }); join.uniforms.tS.value = f2.texture[1]; join.uniforms.tI.value = f2.texture[2]; join.uniforms.k.value = 1 / 8; const b0 = put(join);
      const bl = mk(`precision highp float; layout(location = 0) out vec4 o; uniform sampler2D t; uniform vec2 d; uniform float e, c; void main() { vec2 z = vec2(textureSize(t, 0)), uv = gl_FragCoord.xy / z; vec3 s = vec3(0.); float w = 0.; for (int i = -24; i <= 24; i++) { float g = exp(-float(i * i) / 150.); vec3 v = texture(t, uv + d * float(i) / z).rgb * e; s += max(v - c, vec3(0.)) * g; w += g; } o = vec4(s / w, 1.); }`, { t: b0.texture, d: new T.Vector2(1, 0), e: ex, c: .9 }); const b1 = put(bl); bl.uniforms.t.value = b1.texture; bl.uniforms.d.value.set(0, 1); bl.uniforms.e.value = 1; bl.uniforms.c.value = 0; const b2 = put(bl); last.uniforms.tB.value = b2.texture; free(ps); dead();
      // ---- 2) 기기 속도에 맞춰 몇 번씩 쏠지 정하고, 칸마다 완성해요 ----
      const left = q.maxMs - (performance.now() - t0), px = q.W * q.D; let N = Math.floor(left * .88 / (per * px * 1.12)), W = q.W, H = q.D; N = Math.min(q.max || 256, N); const few = Math.min(q.min || 20, q.max || 256); if (N < few) { const k = Math.max(.45, Math.sqrt(N / few)); W = Math.round(W * k / 2) * 2; H = Math.round(H * k / 2) * 2; N = Math.min(q.max || 256, Math.floor(left * .88 / (per * W * H * 1.12))); } N = Math.max(8, N);
      const M = 36, CAP = q.tile || 1024, nx = Math.ceil(W / CAP), ny = Math.ceil(H / CAP), cw = Math.ceil(W / nx), chh = Math.ceil(H / ny), out = document.createElement('canvas'), g = out.getContext('2d'); out.width = W; out.height = H; Object.assign(info, { W, H, N, tiles: nx * ny });
      const tw = Math.min(W, cw + M * 2), th = Math.min(H, chh + M * 2), s = set(tw, th); renderer.setSize(tw, th, false); last.uniforms.full.value.set(W, H); let k0 = 0; const order = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) order.push([i, j]); let rate = per * tw * th * 1.1;
      for (const [i, j] of order) {
        const x = Math.max(0, Math.min(W - tw, i * cw - M)), y = Math.max(0, Math.min(H - th, j * chh - M)), n = Math.max(8, Math.min(N, Math.floor((q.maxMs - (performance.now() - t0)) * .96 / (order.length - k0) / rate))), at = performance.now();   // 기기가 뜨거워져 느려지면 남은 칸의 횟수를 줄여 시간을 지켜요
        await gather(s, [x, y], W, H, n, Math.max(1, Math.round(n / 48)), k => say(.09 + .9 * (k0 + k) / order.length), 0);
        const r = clean(s, n, fovPx / H, q.rounds || (N < 120 ? 5 : 4)), u = last.uniforms; if (q.probe) q.probe({ r, s, N: n, tw, th, renderer, ex, wb, join, pass, T, info }); u.tD.value = r.texture[0]; u.tS.value = r.texture[1]; u.tI.value = r.texture[2]; u.t2.value = s.sum.texture[2]; u.k.value = 1 / n; u.org.value.set(x, H - y - th); renderer.setRenderTarget(null); renderer.setViewport(0, 0, tw, th); pass(last, null);
        const sx = i * cw, sy = j * chh, w = Math.min(cw, W - sx), h = Math.min(chh, H - sy); g.drawImage(renderer.domElement, sx - x, sy - y, w, h, sx, sy, w, h); k0++; q.onTile && q.onTile(out, k0 / order.length); await fence(); rate = (performance.now() - at) / n;
      }
      // 마지막 확인: 까맣거나 하얗기만 한 그림은 실패로 봐요
      const c8 = document.createElement('canvas'); c8.width = c8.height = 16; const x8 = c8.getContext('2d'); x8.drawImage(out, 0, 0, 16, 16); const d8 = x8.getImageData(0, 0, 16, 16).data, l8 = []; for (let i = 0; i < 1024; i += 4) l8.push((d8[i] + d8[i + 1] + d8[i + 2]) / 3); const hi = Math.max(...l8), lo = Math.min(...l8); if (hi < 24 || lo > 246 || hi - lo < 6) return null;
      info.ms = Math.round(performance.now() - t0); return { canvas: out, n: N, info };
    } finally {
      if (undress) undress(); camera.clearViewOffset(); renderer.setRenderTarget(null); renderer.autoClear = auto; renderer.setClearColor(clr[0], clr[1]); renderer.shadowMap.enabled = shadow; renderer.toneMapping = tm; scene.environment = env; scene.background = bg; bin.forEach(x => { if (x.depthTexture) x.depthTexture.dispose(); x.dispose(); });
    }
  }
  window.MJTrace = { shoot, build };
})();
