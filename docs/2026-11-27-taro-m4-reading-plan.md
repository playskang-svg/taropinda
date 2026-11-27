# 타로핀다 4단계: 풀이 엔진 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 카드를 다 뒤집으면 무료 풀이(장마다 키워드·한 줄 + 전체 한 문장)가 바로 나오고, 같은 뽑기로 유료 상세 풀이(장 구성 + AI 총평)를 만들 수 있게 한다.

**Architecture:** 섞기는 서버가 정해 D1 `draws`에 남긴다. 풀이 문장은 `content/cards/<id>.json` 78개(카드 × 정/역 × 장르 8 = 1,248 덩어리 + 예/아니오 156줄)에 미리 써 두고 `tools/build-cards.mjs`로 `src/reading/cards.gen.js`에 묶는다. 자리·배열 규칙·속도·고지 문장은 `src/reading/frames.js`에 손으로 쓴다. 무료·유료 풀이는 이 둘을 조립하는 순수 함수이고, AI 총평만 Claude를 부르며 실패하면 규칙 총평으로 대신한다.

**Tech Stack:** Cloudflare Worker(ES modules), D1, Claude Messages API(fetch), `node --test`.

**Spec:** `C:\Window_DEV\PindaAI\docs\taro\2026-11-25-taro-pinda-design.md` 3장 ④⑤⑥, 4장 표, 8장(해석 엔진). 저장소 `C:\Window_DEV\TaroPinda`.

## Global Constraints

- 손님에게 보이는 모든 문장은 해요체 존댓말이다. 고전풍 말투(~하오, ~리라, ~느니라)는 쓰지 않는다.
- '가상 인물', '재미와 참고용', '적중률', '과학적으로 증명', '100%', '반드시 이루어'는 쓰지 않는다.
- 미래를 단정하지 않는다("반드시 합격해요" 금지). 좋으면 좋다, 나쁘면 나쁘다고 하고, 언제·무엇을·어떻게 피할지 준다.
- 문장 안에 마크다운(`**`, `#`, 링크 문법)을 쓰지 않는다.
- 면책 문구는 스펙 그대로: "타로의 상징으로 지금 마음과 흐름을 비춰 보는 해석입니다. 좋은 흐름은 더 살리고, 막힌 곳은 미리 알아 피해 갈 수 있도록 돕습니다." 의료·법률·투자 조언이 아니라는 고지를 함께 둔다.
- AI에는 질문 원문과 뽑힌 카드만 보낸다. 이름·로그인 정보는 보내지 않는다.
- 카드 앞면은 늘 그림이다(이름은 아래 이름표). 의식 화면은 어두운 밤하늘을 유지한다.
- 폭 360·390·412에서 가로 넘침이 없어야 한다.
- 배포·푸시·원격 D1 변경은 하지 않는다. 비밀값은 커밋하지 않는다(`.dev.vars`만).

## Review Focus

1. 고른 위치가 이미 고른 위치·범위 밖·장 수와 다른 개수일 때 → 400, 뽑기 기록은 그대로.
2. 같은 뽑기에 고르기를 두 번 보낼 때 → 두 번째는 409, 처음 고른 카드가 유지된다(무료와 유료가 같은 카드).
3. AI가 시간 초과·4xx·5xx·빈 답·금지어·마크다운을 돌려줄 때 → 규칙 총평으로 대신하고 화면은 멈추지 않는다. 성공한 총평은 저장해 두 번 부르지 않는다.
4. 질문이 비었거나 500자를 넘거나 HTML이 섞였을 때 → 비면 질문 없이 풀이, 길면 500자로 자름, 화면에는 이스케이프해서 보인다.
5. 1장 배열(오늘의 타로·예/아니오)에 배열 규칙(메이저 쏠림 등)을 적용하지 않는다. 한 장에서 "흐름"을 지어내지 않는다.

---

### Task 1: 장르·배열표와 조사 처리

**Files:**
- Create: `public/js/taro/genres.js`, `public/js/taro/josa.js`
- Modify: `public/js/taro/ritual-view.js` (`SPREADS` 삭제, 자리 이름은 장르표에서), `public/js/taro/main.js`, `public/index.html` (장 수 선택 → 장르 선택)
- Test: `tests/genres.test.mjs`, `tests/josa.test.mjs`

**Interfaces:**
- Produces: `GENRES` 배열, `genreById(id)`, `ROLES` 객체(role id → `{ label }`).
  - 장르 항목: `{ id, label, content, spread: [roleId...], teacher, planId }`
  - `content`는 문장 장르 키(8개 중 하나). `yesno`는 `content: 'general'`이고 따로 `yesno` 줄을 쓴다.
- Produces: `josa(word, pair)` → `word + 조사`. pair는 `'이/가'|'은/는'|'을/를'|'과/와'|'으로/로'`.

- [ ] **Step 1: 실패하는 테스트**

```js
// tests/genres.test.mjs
assert.deepEqual(GENRES.map(g => g.id), ['today', 'yesno', 'love', 'reunion', 'gunghap', 'money', 'career', 'exam', 'life']);
assert.deepEqual(genreById('love').spread.map(r => ROLES[r].label), ['과거', '현재', '미래']);
assert.deepEqual(genreById('reunion').spread.map(r => ROLES[r].label), ['그 사람 마음', '내 마음', '걸림돌', '다가올 일', '조언']);
assert.deepEqual(genreById('gunghap').spread.map(r => ROLES[r].label), ['나', '상대', '관계', '흐름', '조언']);
assert.deepEqual(genreById('money').spread.map(r => ROLES[r].label), ['지금 돈 흐름', '새는 곳', '들어올 기회']);
assert.deepEqual(genreById('career').spread.map(r => ROLES[r].label), ['지금 자리', '떠나면', '남으면']);
assert.deepEqual(genreById('exam').spread.map(r => ROLES[r].label), ['준비 상태', '변수', '결과']);
assert.equal(genreById('life').spread.length, 10);   // 켈틱 크로스: 현재·장애물·목표·근본·과거·가까운 미래·나·주변·희망과 두려움·결과
assert.deepEqual(new Set(GENRES.map(g => g.content)), new Set(['general', 'love', 'reunion', 'gunghap', 'money', 'career', 'exam', 'life']));
assert.equal(genreById('love').planId, 't3'); assert.equal(genreById('reunion').planId, 't5'); assert.equal(genreById('life').planId, 'celtic'); assert.equal(genreById('today').planId, null);
// tests/josa.test.mjs
assert.equal(josa('바보', '이/가'), '바보가'); assert.equal(josa('탑', '이/가'), '탑이');
assert.equal(josa('컵 에이스', '은/는'), '컵 에이스는'); assert.equal(josa('펜타클 7', '을/를'), '펜타클 7을');
assert.equal(josa('달', '으로/로'), '달로');   // ㄹ 받침은 '로'
assert.equal(josa('별', '과/와'), '별과');
```

- [ ] **Step 2: 실행해 실패 확인** — `node --test tests/genres.test.mjs tests/josa.test.mjs` → 모듈 없음으로 FAIL
- [ ] **Step 3: 구현** — 선생님 이름은 스펙 4장 표(별이·루나·하린·소울·도윤·서진·지아·선월). 숫자로 끝나는 이름은 한국어 읽기(일·이·삼…, 7=칠 받침 있음)로 받침을 정한다. 화면 위 장르 선택은 `<select id="genreSel">`, 기본값 `love`.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `npm test` 전체 PASS
- [ ] **Step 5: 커밋** `feat: 장르·배열표와 조사 처리`

### Task 2: 카드 문장 형식 검사와 묶기 도구

**Files:**
- Create: `tools/check-cards.mjs`, `tools/build-cards.mjs`, `tests/fixtures/cards/m00-fool.json`(바보 1장 견본, 직접 씀), `src/reading/cards.gen.js`(생성물)
- Test: `tests/check-cards.test.mjs`

**Interfaces:**
- Produces: `checkCard(obj, id)` → 문제 문자열 배열(없으면 `[]`). `tools/check-cards.mjs [파일...]`는 문제를 출력하고 하나라도 있으면 종료 코드 1.
- 카드 파일 형식:
  ```json
  { "id": "m00-fool",
    "upright":  { "keywords": ["새 출발", "가벼움", "모험"], "yesno": { "lean": "yes", "line": "…" },
                  "general": { "line": "…", "detail": ["…", "…"], "advice": "…" }, "love": {…}, "reunion": {…}, "gunghap": {…},
                  "money": {…}, "career": {…}, "exam": {…}, "life": {…} },
    "reversed": { …같은 모양… } }
  ```
- Produces: `cards.gen.js` → `export default { version, count, cards: { [id]: 카드 파일 } }`. 빠진 카드는 넣지 않는다(검사 통과한 파일만).

- [ ] **Step 1: 실패하는 테스트** — 견본(fixture)은 통과, 아래 각각 고장 낸 사본은 해당 문제를 낸다:
  - 장르 하나 빠짐 → `'upright.money: 없음'`
  - keywords 2개 → `'upright.keywords: 3개여야 함'`
  - lean이 `'maybe'` → `'upright.yesno.lean'` (허용: `yes`·`no`·`wait`)
  - line 길이 15자 미만 또는 70자 초과 → `'…line: 길이'`
  - detail 문단 1개 또는 4개, 문단 하나가 60자 미만·260자 초과·4문장 이상 → `'…detail'`
  - advice 10자 미만·70자 초과 → `'…advice: 길이'`
  - 금지어(Global Constraints 목록) → `'금지어: 재미와 참고용'`
  - 문장 끝이 '요/니다/세요/까요' 가 아님("~한다.", "~이야.") → `'말투: …'`
  - `**` 또는 줄 첫머리 `#` → `'마크다운'`
  - 같은 카드 안 16개 line 중 중복 → `'line 중복'`
  - id가 CARDS에 없음 → `'id'`
- [ ] **Step 2: 실패 확인** — `node --test tests/check-cards.test.mjs` FAIL
- [ ] **Step 3: 구현** — 문장 나누기는 `.`·`?`·`!` 기준. 말투 판정은 마지막 글자를 보고 '요', '다'(앞이 '니'일 때만)를 존댓말로 본다.
- [ ] **Step 4: 통과 확인** 후 `node tools/build-cards.mjs` → `cards.gen.js`에 견본 1장(실제 `content/cards`가 비어 있으면 fixture를 넣지 않고 0장).
- [ ] **Step 5: 커밋** `feat: 카드 문장 형식 검사·묶기 도구`

### Task 3: 자리 문장·배열 규칙·속도·고지

**Files:**
- Create: `src/reading/frames.js`, `src/reading/rules.js`
- Test: `tests/rules.test.mjs`

**Interfaces:**
- Consumes: `ROLES`, `josa` (Task 1), `CARDS`, `cardById` (기존 `cards.js`)
- Produces (`frames.js`):
  - `ROLE_FRAME[roleId](cardKo, reversed)` → 한 문장. 예: past → "지나온 시간에는 바보가 놓여 있어요."
  - `PATTERN_TEXT` → `{ majors, suit: { wands, cups, swords, pentacles }, reversed, rank: { 1..14 }, upright }` 각 `{ short, long }`
  - `TIMING` → `{ major, wands, cups, swords, pentacles }` 각 한 문장. 타로에서 흔히 쓰는 수트별 속도 관습이고, "흔히 이렇게 읽어요" 식으로 쓴다.
  - `DISCLAIMER`(스펙 문구 + 의료·법률·투자 고지)
- Produces (`rules.js`): `patternsOf(picks)` → `[{ kind, key }]`. picks = `[{ id, reversed }]`.
  - 3장 이상일 때만 본다.
  - 메이저가 절반 이상이면 `majors`.
  - 한 수트가 절반 이상이면 `suit`.
  - 역방향이 절반 이상이면 `reversed`.
  - 마이너의 같은 숫자·같은 궁정 계급이 2장 이상이면 `rank`.
  - 역방향이 하나도 없으면 `upright`.
  - 1장이면 `[]`.

- [ ] **Step 1: 실패하는 테스트**

```js
assert.deepEqual(patternsOf([{ id: 'm00-fool' }]), []);
assert.deepEqual(patternsOf([{ id: 'm00-fool' }, { id: 'm13-death' }, { id: 'cups-02' }]).map(p => p.kind), ['majors', 'upright']);
assert.deepEqual(patternsOf([{ id: 'cups-02', reversed: true }, { id: 'cups-05', reversed: true }, { id: 'wands-02' }]).map(p => p.kind + ':' + p.key), ['suit:cups', 'reversed:', 'rank:2']);
for (const k of ['past', 'present', 'future', 'obstacle', 'advice', 'outcome']) assert.match(ROLE_FRAME[k]('탑', false), /탑/);
assert.match(ROLE_FRAME.past('컵 에이스', true), /역방향/);
for (const t of [DISCLAIMER, ...Object.values(TIMING)]) assert.deepEqual(checkText(t), []);   // Task 2 의 말투·금지어 검사를 frames 전 문장에 돌린다
```

- [ ] **Step 2: 실패 확인** → FAIL
- [ ] **Step 3: 구현** — `checkText(str)`는 Task 2의 `checkCard` 안 문장 검사를 꺼낸 함수다(같은 파일에서 export).
- [ ] **Step 4: 통과 확인** → PASS, 전체 PASS
- [ ] **Step 5: 커밋** `feat: 자리 문장·배열 규칙·속도·고지`

### Task 4: 무료·유료 풀이 조립

**Files:**
- Create: `src/reading/build.js`
- Test: `tests/reading.test.mjs` (견본 라이브러리: fixture 바보 카드를 78장 모두에 돌려 쓴 가짜 lib)

**Interfaces:**
- Consumes: `genreById`, `ROLE_FRAME`, `PATTERN_TEXT`, `TIMING`, `DISCLAIMER`, `patternsOf`
- Produces:
  - `freeReading(lib, { genre, picks })` → `{ cards: [{ id, ko, reversed, role, roleLabel, keywords, line }], summary, yesno? }`
    - `yesno`: 예/아니오 장르만 `{ lean, line }`.
  - `paidReading(lib, { genre, picks, question })` → `{ title, chapters: [{ id, title, paragraphs: [string] }] }`
    - 장 id 순서: `cover, cards, flow, timing, caution, summary, closing`.
    - `summary` 장의 paragraphs는 규칙 총평(`ruleSummary`)이다. AI 총평은 Task 5에서 바꿔 끼운다.
  - `ruleSummary(lib, { genre, picks })` → 3~4문단 `string[]`.
- 장 내용:
  - `cards`: 장마다 자리 문장 + 장르 detail + advice.
  - `flow`: 1장이면 자리 문장 대신 그 카드의 detail 둘째 문단. 여러 장이면 패턴 long + 첫·마지막 카드 잇는 문장.
  - `timing`: 마지막 자리 카드의 수트(메이저면 major) 속도 + 마지막 카드 advice.
  - `caution`: 역방향 카드들의 advice. 없으면 걸림돌·장애물·새는 곳·변수 자리 카드 advice. 그것도 없으면 첫 카드의 역방향 advice를 "이렇게 바뀌면 조심하세요"로.
  - `closing`: 선생님 맺음 한 줄 + `DISCLAIMER`.
- 무료 `summary`(한 문장):
  - 패턴이 있으면 첫 패턴 short.
  - 없으면 마지막 카드 line.

- [ ] **Step 1: 실패하는 테스트** — love 3장 / reunion 5장 / today 1장 / yesno 1장 / life 10장 각각에서
  - 장 수와 cards 길이가 배열과 같다.
  - roleLabel이 장르표와 같다.
  - 장 id 순서가 같다.
  - 모든 문단이 `checkText` 통과한다.
  - 1장일 때 flow 장에 패턴 문장이 없다.
  - yesno에만 `yesno`가 있다.
  - 역방향 카드의 keywords는 `reversed.keywords`다.
- [ ] **Step 2: 실패 확인** → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** → PASS
- [ ] **Step 5: 커밋** `feat: 무료·유료 풀이 조립`

### Task 5: AI 총평(실패 시 규칙 총평)

**Files:**
- Create: `src/reading/summary.js`
- Test: `tests/summary.test.mjs`

**Interfaces:**
- Consumes: `ruleSummary`, `checkText`, `genreById`
- Produces: `aiSummary(env, { genre, picks, question }, { fetchFn = fetch, timeoutMs = 25000 } = {})` → `{ source: 'ai' | 'rule', paragraphs: string[], error? }`. 예외를 던지지 않는다.
  - `env.ANTHROPIC_API_KEY`가 없으면 바로 `rule`.
  - 모델 `env.TARO_MODEL || 'claude-sonnet-5-5'`(사주 `DEFAULT_REPORT_MODEL`과 같음), `max_tokens: 1500`.
  - 헤더 `x-api-key`, `anthropic-version: 2023-06-01`.
  - 시스템 프롬프트: 장르 선생님 이름·말투, Global Constraints의 말투·금지 규칙, "3~5문단, 문단마다 2~3문장, 마크다운 금지".
  - 사용자 메시지: 질문(최대 500자) + 자리별 카드·방향·키워드.
  - 답을 빈 줄로 문단 나눔. 3~5문단이 아니거나 `checkText` 문제가 있으면 `rule`(error에 사유).

- [ ] **Step 1: 실패하는 테스트**
  - 가짜 fetch가 정상 4문단 → `source: 'ai'`, 4문단.
  - 키 없음 → `rule`, fetch 0회.
  - 500 → `rule`, `error: 'http_500'`.
  - 타임아웃(`timeoutMs: 10`, 응답 안 하는 fetch) → `rule`, `error: 'timeout'`.
  - 금지어 섞인 답 → `rule`, `error` 가 `/금지어/`.
  - `**` 섞인 답 → `rule`.
  - 보낸 본문에 질문은 있고 사용자 이름·이메일 필드는 없다(요청 JSON을 검사).
- [ ] **Step 2: 실패 확인** → FAIL
- [ ] **Step 3: 구현** — `AbortController`로 시간 제한.
- [ ] **Step 4: 통과 확인** → PASS
- [ ] **Step 5: 커밋** `feat: AI 총평과 규칙 총평 대체`

### Task 6: 뽑기 API와 D1 `draws`

**Files:**
- Modify: `schema.sql`, `src/worker.js` (`handleDraw` 연결), `tests/worker.test.mjs`(표 6개로)
- Create: `src/draw.js`
- Test: `tests/draw-api.test.mjs`

**Interfaces:**
- Consumes: `makeDraw`, `cryptoRandom` (기존 `public/js/taro/draw.js`, Worker·Node 둘 다 `crypto` 전역 있음), `freeReading`, `paidReading`, `aiSummary`, `isOwner`, `currentUser`, `cards.gen.js`
- Produces:
  - 표: `CREATE TABLE IF NOT EXISTS draws (id TEXT PRIMARY KEY, genre TEXT NOT NULL, deck TEXT NOT NULL, picks TEXT, question TEXT, user_id TEXT, created_at TEXT NOT NULL, data TEXT NOT NULL)`
    - `data`: `{ order, ai? }`
  - `POST /api/draw` `{ genre, question? }` → 201 `{ id, need, order }`
    - id: `'D'` + 21자.
    - 알 수 없는 장르 → 400.
  - `POST /api/draw/:id/picks` `{ picks: [index...] }` → 200 `{ reading: freeReading }`
    - 개수 다름·중복·범위 밖 → 400.
    - 이미 고름 → 409.
    - 없는 id → 404.
  - `GET /api/draw/:id` → `{ genre, picks, reading }` (고르기 전이면 `reading: null`).
  - `GET /reading/:id/preview` → 유료 풀이를 밝은 바탕의 간단한 HTML로 보여 준다(5단계 책 화면 전까지 확인용).
    - `isOwner` 일 때만 열린다. 아니면 404.
    - AI 총평은 처음 열 때 한 번 만들어 `data.ai`에 저장한다. 실패(rule)는 저장하지 않는다.
    - 질문·문장은 모두 HTML 이스케이프한다.

- [ ] **Step 1: 실패하는 테스트**
  - 만들기 201, 응답 order 78장.
  - 고르기 정상 200: reading.cards 길이 = need, 카드 = order[index].
  - 두 번째 고르기 409, 처음 카드 유지.
  - 중복·범위 밖·개수 다름 → 400.
  - 없는 id → 404.
  - 질문 600자 → 500자로 저장.
  - 미리보기: 운영자 쿠키 없으면 404, 있으면 200이고 `<script>` 넣은 질문이 `&lt;script&gt;`로 나온다.
  - 가짜 AI가 한 번만 불린다(두 번 열어도).
- [ ] **Step 2: 실패 확인** → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** → 전체 PASS
- [ ] **Step 5: 커밋** `feat: 서버 섞기·고르기 기록과 풀이 API`

### Task 7: 의식 화면에서 서버 뽑기와 무료 풀이 보이기

**Files:**
- Modify: `public/js/taro/ritual-view.js`, `public/js/taro/main.js`, `public/index.html`, `public/css/ritual.css`, `public/artifact.html`
- Test: `tests/ritual-state.test.mjs` (기존 유지 확인), 브라우저 확인

**Interfaces:**
- Consumes: `/api/draw`, `/api/draw/:id/picks`, `genreById`
- `mountRitual(root, { genre, deck, sound, question, api })`
  - `api.start(genre, question)` → `{ id, order }`
  - `api.picks(id, picks)` → reading
  - 기본 api는 fetch. 실패하면 로컬 `makeDraw()`로 섞고 풀이 자리에 "풀이는 잠시 뒤 다시 열어 주세요" 안내(아티팩트 정적 미리보기도 이 길).

- [ ] **Step 1:** 화면 위 장르 선택과 질문 칸("마음속 질문을 적어 주세요 · 비워도 돼요", 최대 500자)을 넣고, 섞기 버튼을 누를 때 `api.start`.
- [ ] **Step 2:** 마지막 장을 고르면 `api.picks` 를 부르고, 다 뒤집은 뒤 결과 판을 보인다.
  - 결과 판: 장마다 이름·정/역·키워드 3개·한 줄, 전체 한 문장, 예/아니오면 기울기.
  - 아래에 유료 버튼 자리(문구 "○○ 선생님 상세 풀이 열기 9,900원", 지금은 비활성 표시)를 둔다.
  - 운영자에게만 "상세 풀이 미리보기" 링크를 보인다(`/api/auth/me` 응답에 `owner` 추가).
- [ ] **Step 3:** `npm test` 전체 PASS
- [ ] **Step 4:** `npm run dev` 후 브라우저(375×812)로 확인.
  - love 3장을 끝까지 하면 결과 판이 나오고 가로 넘침이 없다.
  - today 1장, life 10장도 같은지 본다.
  - 미리보기 링크로 유료 장 7개가 보인다.
- [ ] **Step 5: 커밋** `feat: 의식 화면에 서버 뽑기와 무료 풀이`

### Task 8: 카드 문장 78장 쓰기

**Files:**
- Create: `content/cards/*.json` 78개, `src/reading/cards.gen.js` 재생성
- Test: `tests/content.test.mjs`
  - `content/cards`의 78장이 모두 있고 `checkCard`를 통과한다.
  - `cards.gen.js`의 count가 78이다.

- [ ] **Step 1: 실패하는 테스트** 작성 → 0장이라 FAIL
- [ ] **Step 2: 쓰기**
  - 하위 에이전트 12개(Sonnet)로 나눈다.
    - 메이저: 6·6·5·5장씩 4묶음
    - 마이너: 수트마다 7장씩 2묶음
  - 각 에이전트가 받는 것: 형식, Global Constraints, Task 2 견본(바보), 장르별 관점(아래).
  - 각 에이전트는 자기 파일에 `node tools/check-cards.mjs`를 돌려 0건이 될 때까지 고친다.
  - 장르별 관점:
    - general: 오늘 하루
    - love: 연애·연락·고백
    - reunion: 재회·그 사람 속마음
    - gunghap: 두 사람의 결
    - money: 수입·지출·투자 결정(투자 권유 금지)
    - career: 일·이직·직장 관계
    - exam: 공부·시험·면접
    - life: 인생 방향
  - 전통 상징(라이더 웨이트 계열 뜻: 컵=감정, 소드=생각·갈등, 완드=행동·열정, 펜타클=돈·몸·현실)을 지킨다. 역방향은 막힘·지연·지나침으로 읽는다.
- [ ] **Step 3:** `node tools/check-cards.mjs` 전체 0건, `node tools/build-cards.mjs`, `npm test` 전체 PASS
- [ ] **Step 4:** 표본 검수. 메이저 3장·수트별 1장씩, 장르 2개씩 읽고 두루뭉술한 문장·장르와 안 맞는 문장을 고친다. 고친 카드는 다시 검사한다.
- [ ] **Step 5: 커밋** `content: 카드 78장 풀이 문장(1,248 덩어리 + 예/아니오 156줄)`

### Task 9: 로컬 전체 확인과 기록

- [ ] **Step 1:** `npm run db:local` → `npm run dev`
  - 장르 9개를 한 번씩 끝까지 뽑는다.
  - love와 life는 미리보기에서 AI 총평이 나오는지 본다. `.dev.vars`에 ANTHROPIC_API_KEY가 없으면 규칙 총평으로 나오는지 본다.
  - 결과를 기록한다.
- [ ] **Step 2:** README의 로컬 실행 절에 풀이 미리보기를 적는다. `docs/stage2-setup.md`에 배포 때 할 일 두 가지를 더한다.
  - 원격 D1에 `draws` 표 만들기
  - ANTHROPIC_API_KEY 비밀값 넣기
- [ ] **Step 3: 커밋** `docs: 4단계 풀이 확인법`
