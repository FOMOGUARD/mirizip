# 미리집

분양 팸플릿의 평면도로 새 집을 3D로 만들어, 입주 전에 걸어보고 방 크기를 재볼 수 있는 웹서비스예요.

**바로 써보기:** https://fomoguard.github.io/mirizip/

## 지금 되는 것
- 첫 화면(서비스 소개)
- 3D 보기: 전체 보기, 1인칭, 3인칭 걷기, 측정, 벽 낮추기
- 예시 집: 고양창릉 A-4BL 신혼희망타운 55A형
- 내 평면도로 만들기(`create.html`): PDF·이미지 올리기 → 평면도 부분 고르기 → 치수 하나로 축척 맞추기 → 벽 자동 찾기와 고치기 → 창문·방 이름 → 브라우저에 저장

## 폴더 구조
- `index.html` 첫 화면
- `viewer.html` + `js/viewer.js` 3D 보기 화면. `viewer.html?house=samples/집폴더` 로 열어요.
- `samples/집폴더/house.json` 집 한 채의 정보(벽, 창, 문, 방 이름·면적, mm 단위)
- `samples/집폴더/floor.jpg` 바닥에 까는 평면도 그림

## 내 컴퓨터에서 열어보기
폴더에서 `python3 -m http.server` 를 실행한 뒤 브라우저에서 http://localhost:8000 을 열어요.

## 주의
팸플릿 평면도를 바탕으로 한 근사 모델이라 실제와 수 cm 차이가 날 수 있어요.
