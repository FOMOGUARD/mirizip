// 로고 파일 만들기: images/brand의 SVG(로고 가이드의 벡터 그대로)로 파비콘·앱 아이콘·공유 미리보기 그림을 다시 뽑아요.
// 실행: node tools/make-brand.js   (Noto Sans KR 글꼴은 구글 폰트에서 받아요)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, 'images', f)), wr = (f, b) => fs.writeFileSync(path.join(root, 'images', f), b);
const uri = (f, t) => `data:${t};base64,${rd(f).toString('base64')}`, svg = f => uri(f, 'image/svg+xml'), ORANGE = '#D9480F', CREAM = '#FFF6EC', INK = '#2B2118';
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const shot = async (w, h, html, o = {}) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;overflow:hidden;position:relative}img{display:block}</style>${html}`, { waitUntil: 'load' }); await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())])); return p.screenshot({ omitBackground: true, ...o }); };
  // 브라우저 탭: 투명 바탕의 주황 심볼, 크기 7종을 .ico 하나로
  const sizes = [16, 24, 32, 48, 64, 128, 256], pngs = []; for (const s of sizes) pngs.push(await shot(s, s, `<img src="${svg('icons/favicon.svg')}" width="${s}" height="${s}">`));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
  sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(pngs[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += pngs[i].length; });
  wr('icons/favicon.ico', Buffer.concat([head, ...pngs]));
  // 앱·프로필: 주황을 꽉 채운 바탕에 흰 심볼. 가이드 비율은 심볼 칸(96) = 바탕의 70.8%, maskable은 동그랗게 잘려도 안전하게 63%
  const tile = (s, k = .708) => shot(s, s, `<div style="width:100%;height:100%;background:${ORANGE};display:grid;place-items:center"><img src="${svg('brand/symbol-white.svg')}" width="${s * k}" height="${s * k}"></div>`, { omitBackground: false });
  for (const [f, s, k] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512], ['icon-maskable-512', 512, .63], ['profile-1024', 1024]]) wr(`icons/${f}.png`, await tile(s, k));
  // 카톡·문자로 주소를 보냈을 때 보이는 그림: 가로형 로고 + 첫 화면의 실제 3D 화면
  wr('og.jpg', await shot(1200, 630, `<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;800&display=block" rel="stylesheet">
<div style="position:absolute;inset:0;background:${CREAM};color:${INK};font-family:'Noto Sans KR',sans-serif;word-break:keep-all">
<img src="${uri('hero-mini-1600.webp', 'image/webp')}" width="720" style="position:absolute;right:12px;top:104px">
<div style="position:absolute;left:64px;top:0;height:100%;display:flex;flex-direction:column;justify-content:center"><img src="${svg('brand/logo.svg')}" height="92" style="align-self:flex-start">
<p style="font-weight:800;font-size:44px;line-height:1.3;letter-spacing:-.02em;margin-top:44px">우리 집에 가구를<br>미리 놓아보세요</p></div></div>`, { omitBackground: false, type: 'jpeg', quality: 88 }));
  await b.close(); console.log('완료');
})();
