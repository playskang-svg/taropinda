# 타로핀다 (taro.pinda.kr)

사주핀다(saju.pinda.kr)와 뼈대가 같은 타로 사이트입니다. 기획서는 `docs/2026-11-25-taro-pinda-design.md`에 있습니다.

## 지금 단계: 5단계 선생님·결제·책 풀이 (로컬 전용, 배포 안 함)

- 1단계: 카드를 섞고 펼친 뒤 N장을 골라 뒤집는 의식 화면
- 2단계: 사주핀다에서 옮긴 카카오·구글 로그인, 주문과 PayApp 결제 통보 검증, 유입 측정, 결제 알림 메일, 관리자(`/admin`). 풀이 문장·선생님·결제 화면은 아직 없습니다(4·5단계).
- 4단계: 장르 9개(오늘의 타로·예/아니오·연애·재회·궁합·재물·직업·시험·종합)와 질문 칸. 섞기·고르기는 서버가 정해 D1 `draws`에 남기고, 다 뒤집으면 무료 풀이(장마다 키워드·한 줄, 전체 한 문장)가 나온다. 유료 상세 풀이는 7개 장(표지·카드별·흐름·언제 무엇을·조심할 점·선생님 총평·맺음)으로 조립하고 총평만 Claude가 쓴다. 결제 화면·책 넘김은 5단계.
- 5단계: 선생님 8명(`public/js/taro/teachers.js`, 별이가 오늘의 타로·예/아니오 겸임)과 소개 페이지 `/t`, `/t/<id>`(사진·경력·추천 질문·가격·FAQ, 인사 음성은 파일이 생기면 버튼). 무료 결과의 "○○ 선생님 상세 풀이 열기" 버튼으로 그 뽑기에 묶인 주문을 만들고(같은 뽑기를 이미 결제했으면 그 풀이로 바로 감) PayApp 결제창을 연다. 결제한 풀이는 `/reading/<주문 id>?k=<열쇠>`에서 책 화면(넘기기·밀어 넘기기·방향키·목차·전체 보기)으로 열리고, 장마다 듣기(MonoGPT 선생님 목소리. `MONOROUTER_KEY`가 없으면 듣기 버튼을 숨기고, 기기 음성은 쓰지 않음)와 선생님께 질문 1개가 된다. `/my`는 로그인하면 결제한 풀이 목록, 아니면 이 기기에서 연 풀이.
- 운영에 켤 때 할 일: `docs/stage2-setup.md`

휴대폰 확인용 아티팩트: https://claude.ai/artifact/DxYnaBXA2wmXdCTT5UXuBt (비공개, `public/artifact.html` + `files`로 올림)

- 섞기 → 78장 부채꼴 → 1·3·5·10장 고르기 → 한 장씩 뒤집기
- 세로 화면에서는 부채꼴을 좌우로 밀어 돌립니다.
- 배경음과 효과음은 Web Audio로 합성합니다. "카드 섞기"를 눌러야 소리가 시작되고, 🔊 끄기는 기억됩니다.
- 덱은 밤하늘 금박(`night-gold`) 하나로 정했습니다(2026-11-26). 78장 앞면과 뒷면 그림이 모두 있고, 뒤집은 카드는 항상 그림으로 보입니다(`tests/deck-art.test.mjs`가 지킴). 시안 2·3(파스텔 수채, 모던 한국)은 5장만 있는 비교용입니다.

## 실행

```bash
npm install
npm test          # node --test (화면 + 서버, D1은 node:sqlite로 흉내)
cp .dev.vars.example .dev.vars   # 로컬 비밀값(SESSION_SECRET·ADMIN_PASSWORD·REPORT_TEST_KEY 등) 채우기
npm run db:local  # 로컬 D1(taroai)에 schema.sql
npm run dev       # http://localhost:8798, 관리자 /admin
```

풀이 확인: 의식을 끝까지 하면 결과 판이 나옵니다. `/admin`에 로그인한 브라우저에서는 결과 판 아래 "상세 풀이 미리보기(운영자)" 링크로 `/reading/<뽑기 id>/preview`가 열립니다(AI 총평은 `.dev.vars`의 `ANTHROPIC_API_KEY`로 처음 한 번 만들고 저장).

카드 문장 고치기: `content/cards/<id>.json`을 고친 뒤 `npm run cards:check`(0건이어야 함) → `npm run cards:build`(→ `src/reading/cards.gen.js`). 쓰는 규칙은 `docs/card-writing-brief.md`.

테스트 결제: 주소에 `?test=<REPORT_TEST_KEY>`를 붙여 연 의식 화면(예: `/?genre=love&test=...`)이나 `/admin`에 로그인한 브라우저에서 유료 장르를 끝까지 뽑고 "상세 풀이 열기"를 누르면 결제창 없이 가짜 결제(`mockpay`) 뒤 책 화면으로 갑니다. API로는 `POST /api/order?test=<키>` `{drawId}` → `POST /api/order/<id>/mockpay?k=<key>`. 관리자 최근 주문에 "(테스트)"로 보입니다.

선생님 인사 음성: `MONOROUTER_KEY`를 넣고 `node tools/make-hello.mjs` → `public/audio/teachers/<id>-hello.mp3`를 들어 본 뒤 `teachers.js`의 `hello`를 `true`로 바꿉니다.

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
| `src/brand.js` | 이름·주소·쿠키 이름·상품·가격(다른 파일에 직접 쓰지 않음, 테스트가 검사) |
| `src/worker.js` | 입구: http→https, 정식 주소로 이동, 라우트 순서 |
| `src/session.js` · `src/auth.js` | 서명 쿠키, 카카오·구글 로그인 |
| `src/orders.js` · `src/pay.js` | 주문 저장, PayApp 결제창 값·통보 검증·상태표, 테스트 결제 |
| `src/traffic.js` · `public/js/hit.js` | 유입 측정(운영자·개발 계정 제외) |
| `src/notify.js` | 결제·환불 알림 메일 |
| `src/admin.js` · `public/admin.html` | 관리자 로그인과 주문·유입·로그인 현황 |
| `public/js/taro/genres.js` · `josa.js` | 장르·배열 자리·선생님·상품, 조사 붙이기 |
| `public/js/taro/api.js` · `result-view.js` | 뽑기 API 호출(실패하면 로컬 섞기), 무료 풀이 결과 판 |
| `content/cards/*.json` → `src/reading/cards.gen.js` | 카드 78장 × 정/역 × 장르 8 풀이 문장 |
| `src/reading/frames.js` · `rules.js` | 자리 문장·배열 패턴·수트 속도·고지, 배열 규칙 |
| `src/reading/build.js` · `summary.js` · `check-text.js` | 무료·유료 풀이 조립, AI 총평(실패 시 규칙 총평), 말투·금지어 검사 |
| `src/draw.js` | `/api/draw`, `/api/draw/<id>/picks`, `/reading/<id>/preview`, AI 총평 붙인 유료 풀이(`fullReading`) |
| `public/js/taro/teachers.js` · `src/pages/teacher.js` | 선생님 8명 데이터, `/t`·`/t/<id>` 페이지 |
| `src/pages/shell.js` · `public/css/site.css` | 밝은 페이지 공용 껍데기와 디자인(흰 바탕·쿨 그레이·강조색 `#5b47b0`) |
| `src/pages/reading.js` · `public/js/taro/book.js` · `public/css/book.css` | 결제한 풀이 책 화면 `/reading/<주문 id>`, 듣기 API `/api/tts` |
| `src/tts.js` · `public/js/taro/tts-client.js` · `tools/make-hello.mjs` | 선생님 목소리 낭독(MonoGPT TTS), 인사 음성 만들기 |
| `src/ask.js` · `public/js/taro/ask-client.js` | 선생님께 질문 1개 `/api/reading/<주문 id>/ask` |
| `public/js/taro/pay-client.js` | 결제 열기(PayApp lite·테스트 결제), 이 기기에 주문 기억 |
| `src/pages/my.js` · `public/js/taro/my-client.js` | 내 풀이 `/my` |
| `schema.sql` | D1 표 여섯 개 |

## 다음 단계

의식 화면은 어두운 밤하늘로 유지합니다(2026-11-26 사용자 결정). 5단계(선생님·결제·책 풀이)까지 했습니다. 다음은 6단계(홈 개편·SEO·"왜 타로인가"·/about)입니다. 3개 묶음 이용권은 아직 없습니다.
