// 방마다 어울리는 조명 모양과 빛: 토끼 무드등, 주름갓 스탠드, 아치 장스탠드, 한지 조명, 책상 스탠드, 랜턴, 유리볼 조명.
// 모양은 코드로 직접 만들어요 (외부 파일·상표 없음). 단위는 m, 바닥 가운데가 기준점, 앞면은 +z예요.
// light: w 밝기, c 빛 색(0 노란 전구색 ~ 1 하얀 주백색), y 빛이 나오는 높이 비율, halo 번지는 크기, dx 빛 자리가 옆으로 치우친 정도(가로 비율)
(function (root) {
  'use strict';
  const LIGHT = {
    basic: { w: 1, c: .1, y: .8, halo: 1 }, rabbit: { w: .5, c: 0, y: .5, halo: 1.25 }, pleat: { w: .8, c: .05, y: .74, halo: 1 }, arc: { w: 1.05, c: .15, y: .8, halo: .55, dx: .3 },
    paper: { w: .75, c: .05, y: .55, halo: 1.5 }, desk: { w: .95, c: .75, y: .86, halo: .6, dx: -.12 }, lantern: { w: .5, c: 0, y: .45, halo: .8 }, globe: { w: .7, c: .2, y: .68, halo: 1.05 }, mush: { w: .75, c: .1, y: .7, halo: 1 }
  };
  const SIZE = { rabbit: [.22, .2, .38], pleat: [.28, .28, .44], arc: [.8, .32, 1.7], paper: [.34, .34, 1.1], desk: [.34, .18, .46], lantern: [.17, .17, .3], globe: [.24, .24, .36], mush: [.3, .3, .38] };
  let mats = null;
  function M(T) {
    if (mats) return mats; const s = (c, o) => { const m = new T.MeshStandardMaterial(Object.assign({ color: new T.Color(c).convertSRGBToLinear(), roughness: .6, envMapIntensity: .5 }, o)); return m; };
    const glow = (c, e, k) => s(c, { emissive: new T.Color(e).convertSRGBToLinear(), emissiveIntensity: k, roughness: .7 });
    const rib = document.createElement('canvas'); rib.width = 128; rib.height = 8; { const x = rib.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 0); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 2 ? '#fffaf0' : '#d8c4a4'); x.fillStyle = g; x.fillRect(0, 0, 128, 8); } const rt = new T.CanvasTexture(rib); rt.encoding = T.sRGBEncoding; rt.wrapS = T.RepeatWrapping; rt.repeat.set(12, 1);
    const pap = document.createElement('canvas'); pap.width = 8; pap.height = 256; { const x = pap.getContext('2d'); x.fillStyle = '#fff6e6'; x.fillRect(0, 0, 8, 256); for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(150,112,70,.5)'; x.fillRect(0, i * 16, 8, 1.6); x.fillStyle = 'rgba(190,150,100,.16)'; x.fillRect(0, i * 16 + 2, 8, 5); } } const pt = new T.CanvasTexture(pap); pt.encoding = T.sRGBEncoding;
    // 우윳빛 유리갓: 아래쪽 안이 가장 밝고 위와 가장자리로 갈수록 은은해져요 (lathe의 세로 좌표)
    const opa = document.createElement('canvas'); opa.width = 4; opa.height = 128; { const x = opa.getContext('2d'), g = x.createLinearGradient(0, 128, 0, 0); [[0, '#ffdcae'], [.3, '#ffd9a8'], [.45, '#fff6ea'], [.62, '#fff4e6'], [.8, '#f9e0c0'], [1, '#e8c79c']].forEach(q => g.addColorStop(...q)); x.fillStyle = g; x.fillRect(0, 0, 4, 128); } const ot = new T.CanvasTexture(opa); ot.encoding = T.sRGBEncoding;
    // 놋쇠 갓: 둥근 금속에 방이 비친 것처럼 밝고 어두운 띠를 둘러요 (가로 좌표가 갓을 한 바퀴 돌아요)
    const brs = document.createElement('canvas'); brs.width = 256; brs.height = 4; { const x = brs.getContext('2d'), g = x.createLinearGradient(0, 0, 256, 0); [[0, '#a08a62'], [.1, '#f3e6c8'], [.2, '#b49c70'], [.36, '#7d6844'], [.5, '#a08a62'], [.6, '#f6ead0'], [.7, '#b49c70'], [.86, '#7d6844'], [1, '#a08a62']].forEach(q => g.addColorStop(...q)); x.fillStyle = g; x.fillRect(0, 0, 256, 4); } const bt = new T.CanvasTexture(brs); bt.encoding = T.sRGBEncoding; bt.wrapS = T.RepeatWrapping;
    return mats = { brassCup: s(0xf2ece4, { map: bt, metalness: .4, roughness: .32, envMapIntensity: 1.6 }), bunny: glow(0xb0a4a8, 0xf8d4cc, .36), bunnyLow: glow(0xd4b89c, 0xffb888, .46), bunnyIn: glow(0xffd9cb, 0xffa98a, .42), dot: s(0x4a382d, { roughness: .4 }), cheek: s(0xf3b3a0, { emissive: new T.Color(0xf0a088).convertSRGBToLinear(), emissiveIntensity: .35 }), pleat: Object.assign(glow(0xffffff, 0xffcf92, .6), { map: rt, emissiveMap: rt, side: T.DoubleSide }), paper: Object.assign(glow(0xb4a8b0, 0xf6d6d6, .5), { map: pt, emissiveMap: pt }), bulb: glow(0xa89c98, 0xffdcc0, .6), white: glow(0xb8acaa, 0xffe6d6, .62), glass: glow(0xc2b6b4, 0xffdcc4, .5), opal: Object.assign(glow(0xaea2ae, 0xf6d8e0, .5), { map: ot, emissiveMap: ot }),
      brass: s(0xad946c, { metalness: .85, roughness: .3, envMapIntensity: 1.35 }), cream: s(0xeee6d9, { roughness: .32 }), sage: s(0x9aa68c, { roughness: .35 }), oak: s(0xb98b5a, { roughness: .55 }), black: s(0x3a3835, { roughness: .4, metalness: .35 }), chrome: s(0xd9d6cf, { metalness: .55, roughness: .3, envMapIntensity: 1.1 }) };
  }
  function build(T, v) {
    const g = new T.Group(), m = M(T), add = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, sh = true) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = sh && !mat.emissiveIntensity || mat === m.cream; o.receiveShadow = true; g.add(o); return o; };
    const ball = (r, mat, x, y, z, sx, sy, sz) => add(new T.SphereGeometry(r, 22, 15), mat, x, y, z, sx, sy, sz), cyl = (a, b, h, mat, x, y, z, n = 32) => add(new T.CylinderGeometry(a, b, h, n), mat, x, y, z), lathe = (p, mat, n = 40) => add(new T.LatheGeometry(p.map(q => new T.Vector2(q[0], q[1])), n), mat);
    const tube = (p, r, mat) => add(new T.TubeGeometry(new T.CatmullRomCurve3(p.map(q => new T.Vector3(...q))), 48, r, 10), mat);
    if (v === 'rabbit') {   // 앉아 있는 토끼: 동그란 머리, 쫑긋한 귀, 통통한 몸
      ball(.084, m.bunnyLow, 0, .09, 0, 1.04, 1.08, .98); ball(.067, m.bunny, 0, .205, .006, 1.12, .96, 1);
      [-1, 1].forEach(s => { const e = ball(.05, m.bunny, s * .03, .308, 0, .4, 1.36, .36); e.rotation.z = -s * .13; const i = ball(.05, m.bunnyIn, s * .0305, .307, .0125, .22, 1.02, .16); i.rotation.z = -s * .13;
        ball(.029, m.bunnyLow, s * .045, .025, .064, 1, .82, 1.35); ball(.02, m.bunnyLow, s * .07, .112, .048, .85, 1.5, .85); ball(.0088, m.dot, s * .026, .212, .0705); ball(.0095, m.cheek, s * .042, .194, .063, 1, .7, .4); });
      ball(.0062, m.cheek, 0, .2, .0745, 1.25, .8, .6); ball(.024, m.bunny, 0, .06, -.082);
    } else if (v === 'pleat') {   // 도자기 몸통에 주름 잡힌 갓
      lathe([[0, 0], [.052, 0], [.058, .008], [.072, .05], [.076, .085], [.062, .13], [.03, .165], [.018, .185], [.016, .215], [0, .215]], m.cream); cyl(.006, .006, .06, m.brass, 0, .235, 0, 12);
      const sh = new T.CylinderGeometry(.078, .138, .2, 144, 1, true), p = sh.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)) * (1 + .018 * Math.cos(a * 48)); p.setX(i, Math.cos(a) * r); p.setZ(i, Math.sin(a) * r); } sh.computeVertexNormals(); add(sh, m.pleat, 0, .335, 0);
      [[.139, .236], [.079, .434]].forEach(([r, y]) => { const t = add(new T.TorusGeometry(r, .003, 8, 60), m.cream, 0, y, 0); t.rotation.x = Math.PI / 2; }); cyl(.076, .076, .002, m.bulb, 0, .43, 0);
    } else if (v === 'arc') {   // 둥글게 휜 놋쇠 장스탠드
      cyl(.145, .15, .022, m.brass, -.25, .011, 0, 48); tube([[-.25, .02, 0], [-.25, .8, 0], [-.245, 1.28, 0], [-.19, 1.56, 0], [-.04, 1.68, 0], [.12, 1.66, 0], [.215, 1.55, 0]], .0095, m.brass);
      const sh = add(new T.SphereGeometry(.15, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), m.brassCup, .232, 1.4, 0, 1, .98, 1); sh.material.side = T.DoubleSide; sh.rotation.z = -.1; ball(.055, m.bulb, .232, 1.425, 0); cyl(.018, .024, .03, m.brass, .222, 1.55, 0, 20);
    } else if (v === 'paper') {   // 은은하게 비치는 한지 조명
      lathe([[.02, .07], [.11, .07], [.145, .12], [.162, .3], [.166, .58], [.158, .86], [.138, 1.03], [.1, 1.085], [.02, 1.085]], m.paper, 48); [0, 1, 2].forEach(i => { const a = i * 2.094 + .5, l = cyl(.008, .006, .1, m.oak, Math.cos(a) * .1, .045, Math.sin(a) * .1, 10); l.rotation.z = -Math.cos(a) * .18; l.rotation.x = Math.sin(a) * .18; }); [[.112, .071], [.1, 1.086]].forEach(([r, y]) => { const t = add(new T.TorusGeometry(r, .005, 8, 48), m.oak, 0, y, 0); t.rotation.x = Math.PI / 2; });
    } else if (v === 'desk') {   // 길고 얇은 등이 달린 책상 스탠드
      cyl(.075, .078, .016, m.chrome, .09, .008, 0, 40); cyl(.007, .007, .4, m.chrome, .09, .21, 0, 14); ball(.014, m.brass, .09, .415, 0);
      const b = add(new T.BoxGeometry(.3, .014, .034), m.chrome, -.015, .428, 0); b.rotation.z = .06; const l = add(new T.BoxGeometry(.24, .005, .024), m.white, -.035, .4185, 0); l.rotation.z = .06;
    } else if (v === 'lantern') {   // 손잡이 달린 작은 랜턴
      cyl(.07, .075, .022, m.oak, 0, .011, 0); cyl(.055, .055, .13, m.glass, 0, .088, 0); cyl(.072, .062, .026, m.sage, 0, .166, 0); cyl(.03, .05, .02, m.sage, 0, .189, 0); [0, 1, 2, 3].forEach(i => { const a = i * Math.PI / 2 + .785; cyl(.0035, .0035, .135, m.brass, Math.cos(a) * .063, .088, Math.sin(a) * .063, 8); });
      add(new T.TorusGeometry(.058, .0045, 8, 40, Math.PI), m.brass, 0, .198, 0, 1, 1.55, 1);
    } else if (v === 'mush') {   // 놋쇠 받침에 버섯 모양 우윳빛 유리갓
      cyl(.07, .074, .012, m.brass, 0, .006, 0, 40); lathe([[.03, .012], [.02, .03], [.022, .1], [.03, .16], [.034, .2], [0, .2]], m.brass, 28);
      lathe([[.02, .2], [.12, .197], [.138, .2], [.147, .212], [.15, .238], [.143, .28], [.124, .322], [.09, .356], [.045, .375], [0, .38]], m.opal, 48);
    } else {   // globe: 나무 받침 위의 우윳빛 유리볼
      cyl(.055, .06, .018, m.oak, 0, .009, 0); cyl(.011, .013, .11, m.brass, 0, .07, 0, 16); cyl(.034, .024, .02, m.brass, 0, .13, 0); ball(.112, m.glass, 0, .244, 0);
    }
    return g;
  }
  // 가구 크기(w×d×h m)에 꼭 맞게 늘려요
  const BODY = { rabbit: 'bunny', pleat: 'cream', arc: 'brass', paper: 'oak', desk: 'chrome', lantern: 'sage', globe: 'oak', mush: 'brass' };   // 색을 고르면 바뀌는 부분
  function furn(T, v, w, d, h, col) { const g = build(T, v), s = SIZE[v] || SIZE.globe; if (col) { const o = M(T)[BODY[v]], c = o.clone(); c.color.copy(col); g.children.forEach(k => { if (k.material === o) k.material = c; }); } g.scale.set(w / s[0], h / s[2], d / s[1]); return g; }
  root.MJLamps = { LIGHT, SIZE, furn };
})(typeof window !== 'undefined' ? window : globalThis);
