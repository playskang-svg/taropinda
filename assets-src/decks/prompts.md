# 덱 그림체 시안 프롬프트 (1단계)

생성: MonoGPT 이미지 스튜디오, Nano Banana Pro, 2K, 비율 2:3, 1장씩
원본: `assets-src/decks/raw/<deck>/<id>.png` (git 제외) → `node tools/to-webp.mjs` → `public/proto/decks/<deck>/<id>.webp`

## 공통 (모든 장 앞에 붙임)

Tarot card illustration, vertical 2:3 portrait card, full-bleed artwork inside a consistent decorative border frame, centered composition, high detail, clean edges. Absolutely no text, no letters, no numbers, no roman numerals, no captions, no logo, no watermark. Any human figures have Korean (East Asian) faces with natural, beautiful features.

## 시안 스타일

- **night-gold**: Deep midnight navy background with a subtle starfield, elegant fine gold-foil line art with luminous gold highlights, luxurious and mystical mood, thin gold art-deco frame, limited palette of navy, gold and soft ivory.
- **pastel**: Soft pastel watercolor illustration, warm and dreamy, peach, lavender, mint and cream tones, delicate hand-painted texture on paper, thin rounded pastel frame, modern Korean illustration style, cozy and friendly.
- **k-modern**: Modern Korean illustration blending minhwa folk-painting motifs (moon jar, peonies, stylized clouds, magpies) with clean flat contemporary design, subtle hanji paper texture, palette of deep indigo, cinnabar red, celadon green and warm ivory, figures wear graceful modern hanbok-inspired silhouettes, frame with a traditional Korean lattice pattern.

## 카드 장면 (전통 상징 유지)

- **back**: The BACK side of a tarot card: a perfectly mirror-symmetric ornamental pattern (mandala of sun, crescent moon and stars), symmetric both vertically and horizontally, no figures.
- **m00-fool**: THE FOOL: a carefree young traveler with a small bundle on a stick over the shoulder and a white flower in hand, stepping toward the edge of a cliff, a small white dog leaping at their feet, bright sun behind.
- **m06-lovers**: THE LOVERS: a young man and a young woman standing facing each other below a radiant winged angel in the sky with outstretched arms, a fruit tree behind the woman and a flaming tree behind the man, a mountain between them.
- **cups-01**: ACE OF CUPS: a hand emerging from a cloud holding a single ornate chalice overflowing with five streams of water, a dove descending toward the cup, lotus flowers on a pond below.
- **swords-03**: THREE OF SWORDS: a red heart pierced by three swords against a rainy, cloudy sky, no people.

## 검수 기록

(불합격·재생성 사유를 한 줄씩)
- k-modern/m06-lovers: 위쪽 남색 띠(패널)가 남아 재생성
- k-modern/swords-03: 심장이 달항아리 모양이라 상징이 흐려져 "하트 모양, 항아리 아님"을 넣어 재생성
- k-modern/m06-lovers: 재생성 2회 모두 시간 초과(MonoGPT), 첫 원본 유지(위쪽 띠 남음)

## 본 덱: night-gold 78장 (2026-11-26 사용자 선택 "시안 1 밤하늘 금박")

- 장면 문장 78장 전체는 `C:/Users/sgk76/ego/taro-deck-20261126/lib.mjs`의 SCENE에 있다(라이더-웨이트 상징 유지, 글자 없음, 한국인 얼굴).
- 공통 문장에 추가: "the dark artwork itself touches all four edges of the image, never a card object shown on a white or ivory background, not a product mockup" (흰 바탕 위 카드 목업이 자주 나와서)
- 생성 스크립트 버그: 갤러리가 예전 그림을 늦게 불러오면 새 그림으로 저장했다(재생성 10장이 불합격 원본과 같은 파일). 내려받은 파일 해시가 raw/ 아래 기존 그림과 같으면 버리고 계속 기다리게 고쳤다.
- 불합격(원본은 `raw/rejects/`):
  - m03-empress 아이보리 테두리(액자)
  - m13-death, wands-13, cups-10, pentacles-07 흰 바탕 위 카드 모양
  - m17-star 흰 가장자리(인쇄물 목업)
  - cups-08 흰 벽에 건 캔버스 목업
  - cups-11 손에 든 카드 목업
  - swords-01 손등에 얼굴이 그려짐
  - swords-06 그림 안에 영문 글자
  - swords-14 아이보리 바깥 테두리
  - pentacles-14 아래쪽 흰 바닥 덩어리
- 생성 실패 후 재시도로 통과: m11-justice, m14-temperance
- 통과로 둔 경계 사례: 그림 안쪽 얇은 금선 테두리(m16·m18·pentacles 여러 장), swords-07·pentacles-10의 장식 금테, m07 스핑크스가 사자처럼 보임
