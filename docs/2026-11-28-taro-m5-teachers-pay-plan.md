# 타로핀다 5단계: 선생님 · 결제 · 책 풀이 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 무료 결과에서 선생님 상세 풀이를 결제(또는 테스트 결제)하면 그 뽑기의 유료 풀이가 책 화면으로 열리고, 장마다 듣기와 선생님께 질문 1개가 되며, 선생님 소개 페이지와 /my가 생긴다.

**Architecture:** 선생님 데이터는 `public/js/taro/teachers.js` 한곳(Worker·화면 공용 ES 모듈)에 둔다. 주문은 뽑기(draw)에 묶는다: 서버가 뽑기의 장르로 상품·가격을 정하고, 결제가 끝난 주문만 `/reading/<주문id>?k=<열쇠>`에서 책 화면을 연다. 책 화면·듣기·질문은 사주핀다(`C:\Window_DEV\PindaAI`)의 `public/js/pinda-poster.js`(책장 넘김), `public/js/pinda-tts.js`·`src/pages/report-tts.js`(듣기), `src/pages/report-ask.js`(질문)를 줄여 옮긴다.

**Tech Stack:** Cloudflare Worker + D1, 바닐라 JS ES 모듈, `node --test`(D1은 `tests/helpers/d1.mjs`), Claude Messages API, MonoGPT MonoRouter TTS(`gpt-4o-mini-tts`), PayApp lite.

**Spec:** `docs/2026-11-25-taro-pinda-design.md` (3장 ②⑤⑥, 4장, 5장, 7·8장)

## Global Constraints

- 브랜드·주소·가격은 `src/brand.js`에만 둔다. 화면은 가격을 API 응답이나 `planById`로 받는다.
- 손님에게 보이는 모든 문장은 `checkText`(금지어·해요체·마크다운) 통과. '가상 인물', '재미와 참고용' 금지. AI 고지는 'AI 타로 선생님', 'AI로 만든 이미지'.
- 의식 화면은 어두운 밤하늘 그대로. 그 밖의 페이지(선생님·결과 책·/my)는 흰 바탕, 쿨 그레이, 강조색 하나(`--accent: #5b47b0`).
- 폭 360·390·412에서 가로로 넘치지 않는다.
- 사진이 없는 자리에 글자 대체를 보여 주지 않는다(사진은 다 만든 뒤 보인다).
- 인사·풀이 음성은 버튼을 눌러야 나온다. 사주처럼 선생님마다 목소리를 고정한다.
- 결제·통보 검증은 2단계 `src/pay.js` 그대로 쓰고 약하게 만들지 않는다. 테스트 결제는 `isTest`(테스트 키·운영자)일 때만.
- 비밀값은 `.dev.vars`에만. 새 비밀값 `MONOROUTER_KEY`(TTS). 없으면 서버 낭독은 503, 화면은 기기 음성으로 읽는다.
- 푸시·배포·원격 DB 변경은 사용자가 "배포해"라고 할 때만.

## Review Focus

1. 같은 뽑기를 두 번 결제하려는 경우: 이미 결제된 주문이 있으면 새 주문을 만들지 않고 그 주문의 풀이 주소를 돌려준다(Task 5 테스트).
2. 열쇠(k)가 틀리거나 없는 `/reading/<id>`: 404, 주문이 있는지조차 드러내지 않는다(Task 6 테스트).
3. 질문 보내기를 두 번 빠르게 누름: 질문권은 1개만 쓰인다(조건부 UPDATE, Task 10 테스트).
4. 듣기 API에 풀이에 없는 글을 넣음: 403. 결제 안 된 주문: 404(Task 9 테스트).
5. AI 총평이 실패한 채 결제 풀이를 처음 열음: 규칙 총평으로 열리고, 다음에 열 때 AI를 다시 시도한다(성공만 저장, Task 6 테스트).

---

### Task 1: 선생님 데이터

**Files:**
- Create: `public/js/taro/teachers.js`
- Modify: `public/js/taro/genres.js` (GENRES 각 항목에 `teacherId`)
- Test: `tests/teachers.test.mjs`

**Interfaces:**
- Produces: `TEACHERS: Teacher[]`, `teacherById(id) → Teacher|undefined`, `teacherOfGenre(genreId) → Teacher`.
  `Teacher = { id, name, genres: string[], age, gender: 'f'|'m', title, career: [string, string], concept, voice: { rule, samples: string[3] }, look, tts: { voice, who }, questions: string[4], moments: string[3], faq: [q, a][3..5], hello: boolean }`
- id: `byeori`(별이: today·yesno), `luna`(루나: love), `harin`(하린: reunion), `soul`(소울: gunghap), `doyun`(도윤: money), `seojin`(서진: career), `jia`(지아: exam), `seonwol`(선월: life). 나이·성별은 스펙 4장 표.
- `tts.voice`: OpenAI 목소리(별이 `coral`, 루나 `marin`, 하린 `sage`, 소울 `ash`, 도윤 `onyx`, 서진 `cedar`, 지아 `shimmer`, 선월 `ballad`). `tts.who`: 영어 인물 묘사 한 줄(사주 `report-tts.js` VOICE 형식).
- `look`: 사진 생성 문장(영어). CLAUDE.md 5장 인물 가이드 + "photorealistic Korean editorial portrait, deep navy night-sky backdrop with faint gold stars, soft rim light, 3:4 vertical, no text, no logo, no watermark". 카드·타로 소품 하나를 손에 든다.
- `hello`: 인사 음성 파일이 있으면 true(Task 4가 만든 뒤 켠다). 처음엔 모두 false.

- [ ] **Step 1: Write the failing test** — `tests/teachers.test.mjs`
  - 선생님 8명, id가 위 목록과 같음
  - GENRES 9개 모두 `teacherOfGenre(g.id).name === g.teacher`이고 `g.teacherId`가 그 id
  - 손님에게 보이는 글(title, career, concept, voice.samples, questions, moments, faq 질문·답) 모두 `checkText(...)` 빈 배열
  - questions 4개, moments 3개, faq 3~5개, career 2줄, 겹치는 질문 없음
- [ ] **Step 2: Run** `node --test tests/teachers.test.mjs` → FAIL (모듈 없음)
- [ ] **Step 3: Implement** teachers.js 데이터와 genres.js `teacherId`
- [ ] **Step 4: Run** `node --test tests/` → 모두 PASS
- [ ] **Step 5: Commit** `feat: 선생님 8명 데이터`

### Task 2: 선생님 페이지 `/t`, `/t/<id>` + 밝은 화면 CSS

**Files:**
- Create: `src/pages/teacher.js`, `public/css/site.css`
- Modify: `src/worker.js` (라우트), `public/js/taro/main.js` (`?genre=` 미리 고르기)
- Test: `tests/teacher-page.test.mjs`

**Interfaces:**
- Consumes: Task 1 `TEACHERS`, `teacherById`; `genreById`; `planById`.
- Produces: `renderTeacherList() → html`, `renderTeacherPage(t) → html`, `handlePages(req, url, c, env) → Response|null` (GET `/t`, `/t/<id>`; 없는 id는 404).
- 페이지 구성(사주 포스터 페이지 줄임): 사진(`/img/teachers/<id>.webp`, 파일이 있을 때만 `<img>`), 이름 + "AI 타로 선생님", career 2줄, `hello`면 "인사 듣기" 버튼(`/audio/teachers/<id>-hello.mp3`), "이 선생님께 물으면 좋은 순간"(moments), 추천 질문(누르면 `/?genre=<g>&q=<질문>`), 장르별 가격(무료 장르는 "무료"), FAQ, 하단 고정 버튼 "카드 뽑으러 가기"(`/?genre=<첫 장르>`). `<title>`·description·canonical·FAQPage JSON-LD.
- main.js: `?genre=`가 GENRES에 있으면 그 장르를 고르고, `?q=`는 질문 칸에 넣는다(500자 자름).

- [ ] **Step 1: Failing test**: `/t`가 200이고 8명 이름·링크 포함, `/t/luna`가 200이고 이름·career·질문 4개·"9,900원"·FAQPage JSON-LD 포함, `/t/nobody` 404, 모든 문자열이 escape됨(`<script>` 넣은 가짜 선생님으로 renderTeacherPage 검사), '가상 인물' 없음
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `node --test tests/` → PASS
- [ ] **Step 5: Commit** `feat: 선생님 목록·상세 페이지`

### Task 3: 선생님 사진 8장

**Files:**
- Create: `public/img/teachers/<id>.webp` × 8 (640×853, 3:4, 장당 120KB 이하), `C:\Users\sgk76\ego\taro-teachers-20261128\` 생성 스크립트(저장소 밖)
- Test: `tests/teacher-art.test.mjs`

**Interfaces:**
- Consumes: Task 1 `look`.
- 생성: 덱과 같은 방식(MonoGPT Nano Banana Pro 2K, ego-browser, `C:\Users\sgk76\ego\taro-deck-20261126\lib.mjs` 참고), 3:4로 받아 `tools/to-webp.mjs`로 640px WebP. 흰 바탕 목업·글자·로고가 나오면 다시 만든다.

- [ ] **Step 1: Failing test**: TEACHERS마다 파일이 있고, WebP 머리(RIFF…WEBP), 크기 20KB~120KB
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: 사진 생성·변환** (사람이 한 장씩 보고 고른다)
- [ ] **Step 4: Run** → PASS
- [ ] **Step 5: Commit** `feat: 선생님 사진 8장(AI로 만든 이미지)`

### Task 4: TTS 모듈과 인사 음성 도구

**Files:**
- Create: `src/tts.js`, `tools/make-hello.mjs`
- Test: `tests/tts.test.mjs`

**Interfaces:**
- Produces: `TTS_MODEL = 'gpt-4o-mini-tts'`, `ttsVoice(teacherId) → { voice, instructions }`, `speak({ key, teacherId, text, fetchFn, cache }) → Response(audio/mpeg)|null` (사주 `report-tts.js` speak와 같은 요청 모양, 캐시 키 `https://taro.pinda.kr/__tts/<sha256>.mp3`).
- `tools/make-hello.mjs`: `MONOROUTER_KEY`로 선생님마다 `voice.samples[0]`을 읽어 `public/audio/teachers/<id>-hello.mp3`에 저장하고 teachers.js의 `hello`를 true로 바꾸는 건 사람이 한다(도구는 만든 목록만 출력). 키가 없으면 메시지 내고 종료 코드 1.

- [ ] **Step 1: Failing test**: 가짜 fetch로 speak가 `/audio/speech`에 model·voice·input·instructions·`response_format: 'mp3'`를 보냄, 같은 글 두 번이면 두 번째는 캐시(가짜 cache)에서, 응답이 audio가 아니면 null, 모르는 선생님 id도 기본 목소리
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** → PASS. 키가 생기면 `node tools/make-hello.mjs` 실행 후 `hello: true`
- [ ] **Step 5: Commit** `feat: TTS 모듈·인사 음성 도구`

### Task 5: 뽑기에 묶은 주문

**Files:**
- Modify: `src/pay.js` (`POST /api/order`), `src/orders.js` (`byDraw`)
- Test: `tests/pay.test.mjs` (추가)

**Interfaces:**
- Consumes: draws 표, `genreById`, `planById`.
- Produces: `POST /api/order {drawId}` →
  - 뽑기 없음 404, 아직 안 고름 409, 무료 장르 400
  - 같은 뽑기의 결제된 주문이 있으면 200 `{ id, key, url, paid: true }` (새 주문 없음)
  - 아니면 201 `{ id, key, url, pay?, test }`. `url = /reading/<id>?k=<key>`. `plan`·`price`는 뽑기의 장르에서. `order.data = { drawId, question }`(질문은 뽑기의 것)
  - 테스트 모드면 `pay` 없이 `test: true`(화면이 mockpay를 부른다)
- `orderStore(db).byDraw(drawId) → Order[]` (data의 drawId로; `json_extract(data,'$.drawId')`)
- 예전 `{planId}` 몸통은 400(이제 뽑기 없이 주문할 수 없음). pack3 묶음은 이번 단계에서 다루지 않는다.

- [ ] **Step 1: Failing test**: 위 5가지 응답, 가격이 brand.js와 같음, 결제된 주문 재사용 시 orders 행 수 그대로
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `node --test tests/` → PASS
- [ ] **Step 5: Commit** `feat: 주문을 뽑기에 묶음(같은 뽑기 중복 결제 막기)`

### Task 6: 유료 풀이 페이지 `/reading/<주문id>`

**Files:**
- Create: `src/pages/reading.js`
- Modify: `src/draw.js` (미리보기와 같은 "AI 총평 붙인 유료 풀이" 함수를 꺼내 공유), `src/worker.js`
- Test: `tests/reading-page.test.mjs`

**Interfaces:**
- Consumes: Task 5 주문, `paidReading`, `aiSummary`, `teacherOfGenre`.
- Produces:
  - `fullReading(env, db, draw, { lib, fetchFn }) → { paid, ai }` (draw.js에서 export, 미리보기도 이것을 씀. AI 성공만 `data.ai`에 저장)
  - `GET /reading/<T…>?k=` → 열쇠 틀림·없는 주문 404, `pending` → "결제 확인 중" 페이지(2초마다 `/api/order/status` 확인, 결제되면 새로고침), `canceled` → 환불 안내, `paid` → 책 HTML
  - 책 HTML: `<article data-book>` 안에 장마다 `<section data-page data-title="…">`(표지·카드별·흐름·언제 무엇을·조심할 점·선생님 총평·맺음), 장마다 `<div data-tts hidden>` 듣기 막대 자리, 목차 `<nav data-toc>`, 카드 그림(`/proto/decks/night-gold/<id>.webp`), 선생님 사진·이름, 면책 문구. `noindex`, `cache-control: no-store`.
  - 책 화면 정보는 `<script type="application/json" id="reading-data">{orderId, key, teacherId, ask: {left, items}}</script>`로 넘긴다.

- [ ] **Step 1: Failing test**: 열쇠 틀림 404·열쇠 없음 404, pending 화면에 상태 확인 스크립트, paid면 장 7개·질문 원문 escape·카드 이름, AI 실패면 규칙 총평으로 열리고 data.ai 없음 → 다음 요청에 AI 다시 부름, AI 성공 후 두 번째는 fetch 안 부름
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `node --test tests/` → PASS
- [ ] **Step 5: Commit** `feat: 결제한 풀이 책 페이지`

### Task 7: 책장 넘김 화면

**Files:**
- Create: `public/js/taro/book.js`, `public/css/book.css`
- Test: `tests/book.test.mjs`

**Interfaces:**
- Consumes: Task 6 HTML 구조.
- Produces: `bookNav(count) → { go(i), next(), prev(), index }` (순수, 0~count-1에서 멈춤), `mountBook(root)`: ◀ ▶ 버튼, 밀어 넘기기(가로 40px 이상), 방향키, 목차에서 장 바로 가기, "전체 보기"(모든 장 세로로), 현재 장을 `#p<n>`으로 기억. 사주 `pinda-poster.js` "결과: 책장 넘김" 부분을 옮긴다. 요약보기/자세히보기는 넣지 않는다(장이 짧음).

- [ ] **Step 1: Failing test**: bookNav 경계(0에서 prev → 0, 끝에서 next → 끝), go 범위 밖 무시
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** → PASS, 브라우저 360·412에서 넘김·목차·가로 넘침 없음 확인
- [ ] **Step 5: Commit** `feat: 책장 넘김 화면`

### Task 8: 무료 결과에서 결제 열기

**Files:**
- Modify: `public/js/taro/result-view.js`, `public/js/taro/ritual-view.js`, `public/js/taro/api.js`, `public/css/ritual.css`
- Create: `public/js/taro/pay-client.js`
- Test: `tests/result-view.test.mjs`, `tests/api.test.mjs` (추가)

**Interfaces:**
- Consumes: Task 5 `POST /api/order`, 기존 mockpay.
- Produces:
  - `resultHtml(...)`: 결제 버튼 활성(`data-order`), 그 위에 흐림 미리보기(유료 장 제목 목록은 보이고 본문은 가림, 장 제목은 `paidReading`의 장 제목과 같은 목록을 `PAID_TITLES`로 build.js에서 export)
  - `api.order(drawId) → {id,key,url,pay?,test?,paid?}`, `api.mockpay(id,key)`
  - `pay-client.js`: `openPayment(j)`: `paid` → `location = url`; `test` → mockpay 후 `url`; `pay` → PayApp lite(`https://lite.payapp.kr/public/api/v2/payapp-lite.js`) 열고 900ms 뒤 `url`(사주 `pinda-report.js` 33~50·206~212). 실패하면 버튼 아래 오류 문구.
  - 주문 주소는 localStorage `taro_orders`(최근 20개, `{id,key,genre,at}`)에 남긴다(try/catch).

- [ ] **Step 1: Failing test**: 버튼이 활성이고 가격·선생님 이름, 흐림 미리보기에 장 제목, 무료 장르엔 버튼 없음; api.order 몸통이 `{drawId}`
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `node --test tests/` → PASS, 로컬에서 테스트 결제로 연애 3장 → 책 페이지까지 확인
- [ ] **Step 5: Commit** `feat: 무료 결과에서 상세 풀이 결제`

### Task 9: 장마다 듣기

**Files:**
- Create: `public/js/taro/tts-client.js`
- Modify: `src/pages/reading.js` (`POST /api/tts`), `src/worker.js`, `config()`에 `ttsKey`
- Test: `tests/tts-api.test.mjs`

**Interfaces:**
- Consumes: Task 4 `speak`, Task 6 `fullReading`.
- Produces: `POST /api/tts {orderId, k, text}` → 열쇠 틀림·결제 안 됨 404, 글이 그 풀이에 없으면 403(한글·영문·숫자만 남겨 포함 여부, 사주 `inReport`), 키 없음 503, 성공 audio/mpeg. 한 번에 600자까지(넘으면 400).
- `tts-client.js`: 장마다 "이 장 듣기" 막대를 보이고, 문단마다 받아 이어 틀고 다음 문단을 미리 받는다. 503·오류면 기기 음성(Web Speech, ko-KR)으로. 속도 0.8~2배(기억). 사주 `pinda-tts.js`를 줄여 옮긴다.

- [ ] **Step 1: Failing test**: 404·403·503·400·성공(가짜 speak) 경우
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** → PASS
- [ ] **Step 5: Commit** `feat: 풀이 장마다 듣기`

### Task 10: 선생님께 질문 1개

**Files:**
- Create: `src/ask.js`, `public/js/taro/ask-client.js`
- Modify: `src/pages/reading.js` (플로팅 버튼·질문 판), `src/worker.js`
- Test: `tests/ask.test.mjs`

**Interfaces:**
- Consumes: 주문, `fullReading`, `teacherOfGenre`, 사주 `report-ask.js`의 `callClaude` 요청 모양.
- Produces:
  - `ASK_MAX = 300`, `ASK_QUOTA = 1`(스펙 5장)
  - `POST /api/reading/<T…>/ask {k, q}` → 열쇠 틀림·결제 안 됨 404, 빈 질문·300자 넘음 400, 남은 개수 0이면 409, 성공 200 `{ q, a, left }`
  - 질문권은 먼저 잡고(`UPDATE orders SET data = ? WHERE id = ? AND json_array_length(json_extract(data,'$.asks')) < 1` 같은 조건부 쓰기), 답이 실패하면(시간 초과·오류·`checkText` 금지어) 그 자리를 되돌리고 502 "잠시 뒤 다시 보내 주세요"
  - 답은 선생님 말투(PERSONA는 summary.js와 공유), 뽑힌 카드·자리·풀이 요지 + 질문만 보낸다(이름·로그인 정보 없음). 답 600자 내외, 마크다운 금지, `checkText`의 말투 오류는 막지 않고 금지어·마크다운만 막는다.
  - 화면: "✍ <선생님> 선생님께 질문 · 남은 1개" 플로팅 버튼, 질문 판(추천 질문 칩 = 선생님 questions, 글자 수), 답은 책 끝 "선생님 답변" 장에 붙음.

- [ ] **Step 1: Failing test**: 404·400·409·성공, 동시에 두 번 보내면 하나만 성공, 답 실패 시 남은 개수 1 그대로, 보낸 본문에 이름·이메일 없음
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `node --test tests/` → PASS
- [ ] **Step 5: Commit** `feat: 선생님께 질문 1개`

### Task 11: /my 내 풀이

**Files:**
- Create: `src/pages/my.js`, `public/js/taro/my-client.js`
- Modify: `src/worker.js`
- Test: `tests/my.test.mjs`

**Interfaces:**
- Consumes: `orderStore.byUser`, `orderKey`, localStorage `taro_orders`.
- Produces: `GET /my` → 로그인했으면 결제된 내 주문 목록(장르·선생님·날짜·"다시 보기" 링크 `/reading/<id>?k=`), 안 했으면 로그인 버튼 + 이 기기에서 연 풀이(`my-client.js`가 `taro_orders`를 그려 줌). 테스트 주문은 운영자에게만. `noindex`.

- [ ] **Step 1: Failing test**: 로그인 사용자 주문만 나옴(남의 주문 없음), 결제 안 된 주문 없음, 링크 열쇠가 orderKey와 같음, 비로그인은 로그인 버튼
- [ ] **Step 2: Run** → FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** → PASS
- [ ] **Step 5: Commit** `feat: 내 풀이(/my)`

### Task 12: 문서와 전체 확인

**Files:**
- Modify: `README.md`, `docs/stage2-setup.md`(`MONOROUTER_KEY` 비밀값), `.dev.vars.example`

- [ ] **Step 1**: README에 5단계(선생님 페이지, 결제 흐름, 테스트 결제 방법, 책·듣기·질문, /my) 추가
- [ ] **Step 2**: `node --test tests/` 전체 PASS
- [ ] **Step 3**: 로컬 브라우저 360·390·412에서 `/t`, `/t/luna`, 연애 테스트 결제 → 책 넘김 → 듣기(키 없으면 기기 음성) → 질문 1개 → `/my`까지, 가로 넘침 없음
- [ ] **Step 4: Commit** `docs: 5단계 안내`
