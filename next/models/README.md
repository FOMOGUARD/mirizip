# 가구·소품 모델

- `kit.bin`, `kit2.bin`, `kit3.bin`은 gzip으로 묶여 있어요(`pack.py`). `js/viewer.js`가 풀고, 오래된 브라우저에서는 같은 파일 안의 `inflate`로 풀어요. 한 파일은 2MB 아래로 둬요(`tools/test-kit.js`).
- 바꾼 뒤에는 `js/viewer.js`의 `?v=`를 올리고 `tools/shoot-furn.js`로 목록 그림을 다시 찍어요.
- `kit.py`로 다시 만들어 `pack.py`로 묶은 뒤에는 `tools/models/fix_flowers.py`를 꼭 돌려요. 꽃다발(`dVase`·`dWild`·`kGreens`)의 떠 있는 꽃잎을 송이에 붙여요.
- 액자는 모델이 아니라 `js/viewer.js`의 `ART_DRAW`가 그려요. 그림을 더하려면 거기에 넣고 `FTYPES`에 종류를 적어요. 그림은 모두 직접 그린 도형이에요.
- `knit*.webp`, `linen*.webp`, `loop*.webp`: 니트·리넨·부클 천 질감. `tools/models/tex.py`가 만들어요.

- `kit.bin`: 미리쏙이 직접 만든 가구 31가지와 소품 45가지(냄비·컵·꽃병·책 등). 만드는 코드는 `tools/models/kit.py`(Blender)와 `tools/models/pack.py`예요. 외부 3D 모델은 들어 있지 않아요.
- `kit2.bin`: 새로 만든 가구·가전·아기용품 58가지와 소품 16가지. 화면을 빨리 띄우려고 따로 받아요. `kit.py`가 `<npz 폴더>2`에 만든 것을 `pack.py`로 묶어요(시험: `tools/test-kit2.js`).
- `kit3.bin`: 국민템 9가지(컬러 패널 냉장고·세탁건조 타워·이동식 TV·높은 책장·범퍼침대·접이식 갈이대·놀이 테이블·모빌·꼬꼬닭)와 소품 3가지(텀블러·침대 모빌·꼬꼬닭). 실제 제품은 크기와 종류의 특징만 참고해 직접 디자인했고, 상표·로고·고유 무늬는 넣지 않았어요. `<npz 폴더>3`을 `pack.py`로 묶어요.
- `oak.jpg`, `carpet.jpg`: Poly Haven의 CC0(출처 표시 없이 상업 이용 가능) 질감을 밝은 회색조로 고친 것.
  - oak: https://polyhaven.com/a/white_oak_veneer (Jenelle van Heerden)
  - carpet: https://polyhaven.com/a/poly_wool_herringbone (colormass, Rico Cilliers)
  - CC0 표시가 있는 npm 묶음 `fitout-assets` 1.2.0에서 받았어요. 라이선스: https://polyhaven.com/license
- `view.jpg`: 사진 창밖 풍경. Poly Haven의 CC0 하늘 사진 'Rooitou Park'(https://polyhaven.com/a/rooitou_park)를 줄이고 좌우로 이어 붙인 것. CC0 표시가 있는 npm 묶음 `@pmndrs/assets` 1.7.0에서 받았어요.
- `person.bin`: 3인칭 캐릭터(키 161cm 성인 여성). `tools/models/person.py`의 수식으로 직접 만들었고 외부 모델은 들어 있지 않아요. 움직임은 `js/person.js`, 시험은 `tools/test-walk.js`예요.
- `cat.bin`, `dog.bin`: 고앵이(고등어 줄무늬)와 댕댕이(토이푸들). `tools/models/pet.py`의 수식으로 직접 만들었고 외부 모델은 들어 있지 않아요. 털과 걸음은 `js/pets.js`, 시험은 `tools/test-pet-gait.js`(걸음)와 `tools/test-pets.js`(지나가기)예요. 바꾸면 `js/viewer.js`의 `petModel`에 있는 `?v=`를 올려요.
- `photo/`: '화보처럼 찍기'에서만 쓰는 정밀 모델과 질감이에요. 필요한 것만 그때 받아요.
  - `*.bin`: `tools/models/photo.py`(Blender)와 `tools/models/pack_photo.py`로 직접 만든 것. 소파·침대·의자·화분·꽃처럼 `kit*.bin`이 더 정밀해진 것은 지웠고, 사진도 화면과 같은 모델로 찍어요.
  - 잎(모델, `leaf.webp`, `leaf-n.webp`): https://polyhaven.com/a/potted_plant_01 (Rico Cilliers)
  - `linen-n`: https://polyhaven.com/a/rough_linen, `boucle-n`: https://polyhaven.com/a/wool_boucle, `velvet-n`: https://polyhaven.com/a/velour_velvet, `knit-n`: https://polyhaven.com/a/poly_wool_herringbone (colormass, Rico Cilliers)
  - 모두 CC0이고, CC0 표시가 있는 npm 묶음 `fitout-assets` 1.2.0에서 받아 크기를 줄였어요.
