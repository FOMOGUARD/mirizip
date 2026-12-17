// 메인배너 base64 텍스트가 원본 이미지와 같은지 확인해요.
// 실행: node tools/test-hero-img.js
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

const jpg = fs.readFileSync(path.join(root, 'images/hero-furn.jpg'));
const js = fs.readFileSync(path.join(root, 'js/hero-img.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const parts = [...js.matchAll(/'([A-Za-z0-9+/=]{20,})'/g)].map(m => m[1]);
ok('base64 조각이 있음', parts.length > 100);
const decoded = Buffer.from(parts.join(''), 'base64');
ok('디코딩 결과가 원본과 바이트 동일', decoded.equals(jpg));
ok('JPEG 서명', decoded[0] === 0xff && decoded[1] === 0xd8);
const sha = crypto.createHash('sha256').update(jpg).digest('hex');
ok('원본 해시가 파일에 적혀 있음', js.includes(sha));
ok('index에 heroImg id', html.includes('id="heroImg"'));
ok('index가 hero-img.js 로드', html.includes('src="js/hero-img.js"'));
ok('원본 경로 폴백 유지', html.includes('src="images/hero-furn.jpg"'));
ok('hero-img.js가 UTF-8 텍스트', !js.includes('\uFFFD'));

console.log(`hero-img: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
