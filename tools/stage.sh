#!/bin/bash
# 시험판 올리기: dev 브랜치의 사이트를 main 브랜치의 next/ 폴더로 복사해요.
# 시험용 주소: https://fomoguard.github.io/mirizip/next/  (실제 서비스 주소는 그대로)
set -e
cd "$(dirname "$0")/.."
git checkout -q main
rm -rf next && mkdir next
git archive dev index.html create.html viewer.html v.html about.html render.html css js images models samples | tar -x -C next
# 시험판 표시 + 검색에 안 나오게
for f in next/index.html next/create.html next/viewer.html next/v.html next/about.html next/render.html; do
  sed -i 's|<head>|<head>\n<meta name="robots" content="noindex">|' "$f"
  sed -i 's|<body>|<body>\n<div style="position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:99;background:#e8590c;color:#fff;font:600 11px sans-serif;padding:2px 10px;border-radius:0 0 8px 8px;pointer-events:none">시험판</div>|' "$f"
done
git add next
git commit -q -m "시험판(next/) 갱신: dev $(git rev-parse --short dev)" || echo "바뀐 것 없음"
echo "시험판 준비 완료 (dev $(git rev-parse --short dev))"
