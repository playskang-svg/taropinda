# 타로핀다 (taro.pinda.kr)

사주핀다(saju.pinda.kr)와 뼈대가 같은 타로 사이트입니다. 기획서는 `docs/2026-11-25-taro-pinda-design.md`에 있습니다.

## 지금 단계: 1단계 프로토타입

카드를 섞고 펼친 뒤 N장을 골라 뒤집는 의식 화면을 휴대폰에서 직접 만져 보는 용도입니다. 서버 로직, 결제, 풀이는 아직 없습니다.

휴대폰 확인용 아티팩트: https://claude.ai/artifact/DxYnaBXA2wmXdCTT5UXuBt (비공개, `public/artifact.html` + `files`로 올림)

- 섞기 → 78장 부채꼴 → 1·3·5·10장 고르기 → 한 장씩 뒤집기
- 세로 화면에서는 부채꼴을 좌우로 밀어 돌립니다.
- 배경음과 효과음은 Web Audio로 합성합니다. "카드 섞기"를 눌러야 소리가 시작되고, 🔊 끄기는 기억됩니다.
- 덱은 밤하늘 금박(`night-gold`) 하나로 정했습니다(2026-11-26). 78장 앞면과 뒷면 그림이 모두 있고, 뒤집은 카드는 항상 그림으로 보입니다(`tests/deck-art.test.mjs`가 지킴). 시안 2·3(파스텔 수채, 모던 한국)은 5장만 있는 비교용입니다.

## 실행

```bash
npm install
npm test          # node --test (카드·뽑기·상태·배치·소리)
npm run dev       # http://localhost:8798
```

## 덱 그림 만들기

1. 프롬프트는 `assets-src/decks/prompts.md`에 있습니다.
2. MonoGPT(Nano Banana Pro, 3:4, 테두리 없음)로 만든 원본은 `assets-src/decks/raw/`(git 제외)에 둡니다. 생성 스크립트는 `C:/Users/sgk76/ego/taro-deck-20261126/`(ego-browser, 이미 있는 장은 건너뜀), 불합격 원본은 `raw/rejects/`입니다.
3. `node tools/to-webp.mjs`를 실행하면 가운데를 2:3으로 잘라 600px WebP로 `public/proto/decks/`에 만듭니다.

카드 테두리는 그림에 넣지 않고 CSS(`[data-deck]`)로 그립니다.

## 구조

| 파일 | 역할 |
|---|---|
| `public/js/taro/cards.js` | 78장 데이터(id·한글 이름) |
| `public/js/taro/draw.js` | 섞기(암호학적 난수)·역방향 30% |
| `public/js/taro/ritual-state.js` | 의식 단계 상태 기계 |
| `public/js/taro/fan.js` | 부채꼴·배열 자리 배치, 연출 시간 |
| `public/js/taro/sound.js` | 배경음·효과음·끄기 기억 |
| `public/js/taro/ritual-view.js` | 화면(DOM) |

## 다음 단계

의식 화면은 어두운 밤하늘로 유지합니다(2026-11-26 사용자 결정). 다음은 2단계입니다. 2단계는 서버 뼈대(사주핀다 공통 부품 이식)입니다. 기획서 13장을 보세요.
