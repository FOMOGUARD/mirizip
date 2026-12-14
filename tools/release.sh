#!/bin/bash
# 실제 서비스에 반영: 시험판에서 확인한 dev를 main으로 합쳐요. 반영 기록은 RELEASES.md에 남겨요.
set -e
cd "$(dirname "$0")/.."
git checkout -q main
git merge -q --no-ff dev -m "실서비스 반영: dev $(git rev-parse --short dev)"
echo "- $(date +%F) $(git rev-parse --short HEAD): ${1:-반영}" >> RELEASES.md
git add RELEASES.md && git commit -q -m "반영 기록"
echo "반영 완료. 되돌리려면: git revert -m 1 <합친 커밋>"
