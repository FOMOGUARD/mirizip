// 첫 화면 시험: 메인 그림이 실제 3D 화면 파일로 이어지고, 적힌 소파 크기가 샘플 배치와 같은지 확인해요.
// 실행: node tools/test-landing.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let bad = 0; const ok = (n, c) => { if (!c) bad++; console.log((c ? 'OK ' : 'XX ') + n); };
const files = [...html.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].flatMap(m => m[1].split(',').map(s => s.trim().split(' ')[0])).filter(u => /^(images|css|js|samples)\//.test(u) && !u.includes('$'));
ok('첫 화면이 부르는 파일이 모두 있음 (' + files.length + '개)', files.length > 6 && files.every(f => fs.existsSync(path.join(root, f.split('?')[0])) || console.log('  없음:', f)));
ok("메인 그림에 '실제 화면' 표시", /class="hero-pic"[\s\S]*?class="live"[\s\S]*?실제 화면[\s\S]*?<\/a>/.test(html));
ok('메인 그림과 맛보기 버튼을 누르면 같은 샘플 집이 열림', /class="hero-pic" href="viewer\.html\?house=samples\/sample-84a"/.test(html) && /id="ctaTaste" href="viewer\.html\?house=samples\/sample-84a"/.test(html));
const so = (JSON.parse(fs.readFileSync(path.join(root, 'samples/sample-84a/house.json'), 'utf8')).stage || []).find(f => f.type === 'lsofa'), s = so && [0, so.w, so.d];
ok('적힌 소파 크기 = 샘플 배치 소파 크기 ' + (s && s[1] + ' × ' + s[2]), !!s && html.includes(`${s[1]} × ${s[2]} cm`));
ok('올리기 버튼·단지 보기 자리', ['ctaUpload', 'ctaFind', 'start', 'find'].every(i => html.includes(`id="${i}"`)));
console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
