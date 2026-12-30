# 가구·소품 모델

- `kit.bin`: 미리쏙이 직접 만든 가구·소품 34가지. 만드는 코드는 `tools/models/kit.py`(Blender)와 `tools/models/pack.py`예요. 외부 3D 모델은 들어 있지 않아요.
- `oak.jpg`, `carpet.jpg`: Poly Haven의 CC0(출처 표시 없이 상업 이용 가능) 질감을 밝은 회색조로 고친 것.
  - oak: https://polyhaven.com/a/white_oak_veneer (Jenelle van Heerden)
  - carpet: https://polyhaven.com/a/poly_wool_herringbone (colormass, Rico Cilliers)
  - CC0 표시가 있는 npm 묶음 `fitout-assets` 1.2.0에서 받았어요. 라이선스: https://polyhaven.com/license
- `view.jpg`: 사진 창밖 풍경. Poly Haven의 CC0 하늘 사진 'Rooitou Park'(https://polyhaven.com/a/rooitou_park)를 줄이고 좌우로 이어 붙인 것. CC0 표시가 있는 npm 묶음 `@pmndrs/assets` 1.7.0에서 받았어요.
- `person.bin`: 3인칭 캐릭터(키 161cm 성인 여성). `tools/models/person.py`의 수식으로 직접 만들었고 외부 모델은 들어 있지 않아요. 움직임은 `js/person.js`, 시험은 `tools/test-walk.js`예요.
- `photo/`: '화보처럼 찍기'에서만 쓰는 정밀 모델과 질감이에요. 필요한 것만 그때 받아요.
  - `*.bin`: `tools/models/photo.py`(Blender)와 `tools/models/pack_photo.py`로 직접 만든 것. `plant.bin`·`flowers.bin`의 잎만 Poly Haven의 CC0 모델에서 가져왔어요.
  - 잎(모델, `leaf.webp`, `leaf-n.webp`): https://polyhaven.com/a/potted_plant_01 (Rico Cilliers)
  - `linen-n`: https://polyhaven.com/a/rough_linen, `boucle-n`: https://polyhaven.com/a/wool_boucle, `velvet-n`: https://polyhaven.com/a/velour_velvet, `knit-n`: https://polyhaven.com/a/poly_wool_herringbone (colormass, Rico Cilliers)
  - 모두 CC0이고, CC0 표시가 있는 npm 묶음 `fitout-assets` 1.2.0에서 받아 크기를 줄였어요.

## 3인칭 캐릭터 `person.bin`

- 만드는 코드: `tools/models/person.py` (맨 위에 실행 방법이 있어요). 키 161cm, 약 4만 6천 삼각형, 그림 포함 약 1.3MB, 3인칭을 켤 때만 받아요.
- 인체 뼈대 모양·피부 바탕·눈·속눈썹·단발 머리·청바지: MakeHuman 자료 (Data Collection AB, Joel Palmius, Jonas Hauquier), 머리 모양은 Margaret Toigo. 모두 **CC0 1.0** (상업 이용 가능, 출처 표시 의무 없음). npm `ara3d-data@1.4.0`에 든 것을 썼어요.
- 얼굴형·눈매·체형 조합과 눈썹·입술·홍채·니트·양말은 직접 만들었어요. 특정 인물이나 게임 캐릭터를 본뜨지 않았어요.
