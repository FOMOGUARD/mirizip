# 가구·소품 모델

- `kit.bin`: 미리쏙이 직접 만든 가구·소품 34가지. 만드는 코드는 `tools/models/kit.py`(Blender)와 `tools/models/pack.py`예요. 외부 3D 모델은 들어 있지 않아요.
- `oak.jpg`, `carpet.jpg`: Poly Haven의 CC0(출처 표시 없이 상업 이용 가능) 질감을 밝은 회색조로 고친 것.
  - oak: https://polyhaven.com/a/white_oak_veneer (Jenelle van Heerden)
  - carpet: https://polyhaven.com/a/poly_wool_herringbone (colormass, Rico Cilliers)
  - CC0 표시가 있는 npm 묶음 `fitout-assets` 1.2.0에서 받았어요. 라이선스: https://polyhaven.com/license
- `view.jpg`: 사진 창밖 풍경. Poly Haven의 CC0 하늘 사진 'Rooitou Park'(https://polyhaven.com/a/rooitou_park)를 줄이고 좌우로 이어 붙인 것. CC0 표시가 있는 npm 묶음 `@pmndrs/assets` 1.7.0에서 받았어요.
- `person.bin`: 3인칭 캐릭터(키 161cm 성인 여성). `tools/models/person.py`의 수식으로 직접 만들었고 외부 모델은 들어 있지 않아요. 움직임은 `js/person.js`, 시험은 `tools/test-walk.js`예요.
