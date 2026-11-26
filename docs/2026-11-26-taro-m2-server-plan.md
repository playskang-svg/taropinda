# 타로핀다 2단계: 서버 뼈대 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사주핀다에서 공통 부품(로그인·결제 통보 검증·유입 측정·알림 메일·관리자)을 옮겨, 브랜드·주소·가격이 한 파일에 모인 타로핀다 Worker 뼈대를 만든다.

**Architecture:** Cloudflare Worker 하나(`taropinda`)가 `/api/*`·`/admin`을 먼저 받고 나머지는 `public/` 정적 파일로 넘긴다. 부품마다 작은 모듈 하나(`src/auth.js`, `src/pay.js` …)로 나누고, 모든 모듈은 `src/brand.js`에서 이름·주소·쿠키 이름·상품을 읽는다. D1(`taroai`)은 `schema.sql` 하나로 만든다.

**Tech Stack:** Cloudflare Workers(ES modules, `nodejs_compat`), D1, PayApp JS-lite, 카카오·구글 OAuth, `node --test` + `node:sqlite` D1 흉내.

**Spec:** `docs/2026-11-25-taro-pinda-design.md` (10장 만드는 방식, 13장 2번). 사주 원본 조사 결과는 아래 "사주 원본 위치"에 정리했다.

## Global Constraints

- 브랜드·주소·쿠키 이름·상품·가격은 `src/brand.js`에만 둔다. 다른 파일에 `taro.pinda.kr`, `타로핀다`, 가격 숫자를 직접 쓰지 않는다(테스트가 검사).
- 사이트 이름 `타로핀다`, 영문 `TaroPinda`, alternateName `핀다타로`, 주소 `https://taro.pinda.kr`.
- 가격(기획서 5장): 3장 9,900원 / 5장 14,900원 / 켈틱 크로스 10장 19,800원 / 3개 묶음 24,900원. 오늘의 타로·예/아니오는 무료.
- 로그인은 카카오·구글만 한다(기획서 10장). 애플·아이디 로그인·게스트 한도는 옮기지 않는다.
- 비밀값은 저장소에 넣지 않는다. `SESSION_SECRET`이 없으면 서명이 필요한 API는 500으로 거절한다(사주의 `'pinda-dev-only'` 대체값을 옮기지 않는다).
- 운영 배포·원격 D1 생성·GitHub 저장소 생성·콘솔(카카오·구글·PayApp) 설정은 이 계획에 없다. 사용자가 "배포해"라고 할 때 따로 한다. 이 계획은 `wrangler dev --local`까지만 한다.
- 사용자에게 보이는 문구는 존댓말 완결형으로 쓴다. '가상 인물', '재미와 참고용'은 쓰지 않는다.
- 1단계 의식 화면(`public/index.html`, `public/js/taro/*`)과 테스트 53개는 그대로 통과해야 한다.

## 사주 원본 위치 (C:\Window_DEV\PindaAI, 옮길 때 읽을 곳)

| 부품 | 원본 | 판정 |
|---|---|---|
| 세션 서명·쿠키·OAuth | `src/worker.js:184-312`, 라우트 `:389-447` | 브랜드 값만 바꿔 옮김 |
| PayApp 통보 검증 | `verifyFeedback` `src/worker.js:341`, 상태 처리 `reportFeedback` `src/pages/report-routes.js:104`, `payParams` `:99`, `orderKey` `src/pages/report-lib.js:421` | 검증·상태표만 옮기고 주문 생성은 새로 작게 |
| 관리자 | 로그인 `src/worker.js:509-521`, `rateLimited` `:243` | 로그인만 옮기고 화면은 새로 작게 |
| 유입 측정 | `src/traffic.js`, `public/js/hit.js`, 연결 `src/worker.js:382-386` | 거의 그대로 |
| 알림 메일 | `sendNotify` `src/pages/notify.js:70-105` | 브랜드 값만 바꿔 옮김 |
| 테스트 D1 흉내 | `tools/test-today-ask.mjs`(`DatabaseSync(':memory:')`) | 방식만 참고 |

## Review Focus

1. 위조 결제 통보: `var1`이 다른 주문 id, 금액이 다름, `linkkey`가 틀림, 같은 주문에 두 번째 결제(`mul_no` 다름)가 오면 결제 완료로 바뀌면 안 된다.
2. OAuth `returnTo`로 다른 사이트로 보내기(열린 리다이렉트)와 만료·변조된 `state`.
3. `SESSION_SECRET`·`ADMIN_PASSWORD`·PayApp 키가 빠진 환경: 조용히 약한 값으로 돌지 말고 거절하거나 꺼져야 한다.
4. 결제 통보가 http로 오거나 정식 주소가 아닌 호스트로 와도 받아야 한다(사주와 같은 예외).
5. 관리자 비밀번호 무차별 대입: 같은 IP 10분 10회 넘으면 막힌다.

---

### Task 1: 브랜드 설정·Worker 뼈대·D1 스키마·테스트 도구

**Files:**
- Create: `src/brand.js`, `src/worker.js`, `src/http.js`, `schema.sql`, `tests/helpers/d1.mjs`, `tests/worker.test.mjs`, `tests/brand.test.mjs`
- Modify: `wrangler.toml`, `package.json`(test 스크립트가 `tests/**/*.test.mjs` 전부 돌게)

**Interfaces:**
- Produces:
  - `BRAND = { name:'타로핀다', nameEn:'TaroPinda', alt:'핀다타로', host:'taro.pinda.kr', origin:'https://taro.pinda.kr', cookies:{ session:'tp_sess', admin:'tp_admin', owner:'tp_owner' }, mailName:'타로핀다' }`
  - `PLANS = [{ id:'t3', label:'3장 상세 풀이', price:9900 }, { id:'t5', label:'5장 상세 풀이', price:14900 }, { id:'celtic', label:'켈틱 크로스 10장', price:19800 }, { id:'pack3', label:'3개 묶음 이용권', price:24900, needsLogin:true }]`, `planById(id)`
  - `src/http.js`: `json(data, status=200, headers={})`, `text(body, status=200)`, `redirect(url, status=302, headers={})`
  - `config(env, url) → { origin, secret, payOn, admin, devIds, kakao, google, payapp, notify }` (`src/worker.js`, 비밀값은 앞뒤 공백 제거)
  - `export default { fetch(req, env, ctx) }`: 순서 ① http→https 301(단 `/api/pay/feedback` 제외) ② 정식 호스트(`BRAND.host`, `localhost`, `127.0.0.1`)가 아니면 `BRAND.origin`으로 301(단 `/api/pay/feedback` 제외) ③ `GET /api/health` → `{ ok:true, name }` ④ 이후 Task에서 붙일 자리 ⑤ `env.ASSETS.fetch(req)`
  - `tests/helpers/d1.mjs`: `makeD1()` — `node:sqlite` `DatabaseSync(':memory:')`에 `schema.sql`을 실행하고 D1처럼 `prepare(sql).bind(...a).first()/all()/run()`과 `batch([...])`를 돌려준다. `makeEnv(over)` — `{ DB, ASSETS:{ fetch: () => new Response('asset') }, SESSION_SECRET:'test-secret', ...over }`
- `schema.sql` 표(모두 `IF NOT EXISTS`):
  - `users (id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_id TEXT, data TEXT NOT NULL)` + `UNIQUE (provider, provider_id)` 인덱스
  - `login_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, provider TEXT, name TEXT, at TEXT NOT NULL, country TEXT)`
  - `orders (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, state TEXT NOT NULL, price INTEGER NOT NULL, mul_no TEXT, user_id TEXT, test INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, paid_at TEXT, data TEXT NOT NULL)` + `mul_no`, `user_id` 인덱스
  - `traffic_daily` (사주와 같은 정의)
  - `notify_log` (사주와 같은 정의)

- [ ] **Step 1: 실패하는 테스트 작성**
  - `tests/brand.test.mjs`: `PLANS` 가격이 `[9900,14900,19800,24900]`; `src/`의 `brand.js` 밖 모든 `.js`에 `taro.pinda.kr`·`타로핀다`·`9900` 같은 가격 숫자가 없다(파일 읽어 검사).
  - `tests/worker.test.mjs`:
    - `http://taro.pinda.kr/x` → 301 `https://taro.pinda.kr/x`
    - `http://taro.pinda.kr/api/pay/feedback` POST는 301이 아니다
    - `https://other.example/x` → 301 `https://taro.pinda.kr/x`
    - `GET https://taro.pinda.kr/api/health` → 200 `{ ok:true, name:'타로핀다' }`
    - `GET https://taro.pinda.kr/` → ASSETS 응답 `'asset'`
    - `makeD1()`로 `schema.sql` 다섯 표가 생긴다
- [ ] **Step 2: 실행해 실패 확인** — Run: `node --test tests/brand.test.mjs tests/worker.test.mjs` / Expected: FAIL (모듈 없음)
- [ ] **Step 3: 구현** — 위 Interfaces 그대로. `wrangler.toml`에 사주 설정 중 `main="src/worker.js"`, `compatibility_flags=["nodejs_compat"]`, `[assets] run_worker_first=true, html_handling="auto-trailing-slash", not_found_handling="none"`(SPA 아님: 없는 주소는 404), `[placement] region="gcp:asia-northeast3"`, `[[d1_databases]] binding="DB" database_name="taroai" database_id="local-only"`(원격 생성 전 자리표시, 주석으로 표시), `[[send_email]] name="NOTIFY_MAIL"`, `[vars] PAYMENT_ENABLED="0"`, `[observability] enabled=true`. 도메인 `routes`는 주석으로만 둔다(배포 때 켬).
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 기존 53 + 새 테스트 모두 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 브랜드 설정 한곳·Worker 뼈대·D1 스키마"`

### Task 2: 세션 서명·카카오·구글 로그인

**Files:**
- Create: `src/session.js`, `src/auth.js`, `tests/session.test.mjs`, `tests/auth.test.mjs`
- Modify: `src/worker.js`(라우트 연결)

**Interfaces:**
- Consumes: `BRAND.cookies`, `config()`, `json/redirect`, `makeD1/makeEnv`
- Produces:
  - `src/session.js`: `sign(secret, obj) → string`, `verify(secret, token) → obj|null`(만료 `exp` 지나면 null), `readCookies(req) → {}`, `setCookie(name, val, maxAgeSec, secure) → string`(HttpOnly, SameSite=Lax), `currentUser(c, db, req) → user|null`
  - `src/auth.js`: `handleAuth(req, url, c, env) → Response|null`
    - `GET /api/auth/me` → `{ user: {id,name,provider}|null, payEnabled }`
    - `GET /api/auth/(kakao|google)/start?returnTo=` → 제공자 로그인 주소로 302, `state`는 서명된 `{returnTo, exp:+10분}`
    - `GET /api/auth/(kakao|google)/callback?code&state` → 토큰 교환(`fetch` 주입 가능: `c.fetch ?? fetch`), 사용자 upsert, `login_log` 기록, 세션 쿠키(30일) 설정, `returnTo`로 302. 실패하면 `/?login=fail`로 302
    - `POST /api/auth/logout` → 쿠키 지움
  - `safeReturn(path) → string`: `/`로 시작하고 `//`·`\`로 시작하지 않을 때만 그대로, 아니면 `/`
  - `redirectUri(c, p) = ${c.origin}/api/auth/${p}/callback`
- 사주 원본: `src/worker.js:184-312`(서명·OAuth 교환), `:389-412`(라우트). 애플·아이디 로그인·`passInfo`·게스트는 뺀다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - session: `verify(s, sign(s,{a:1,exp:미래}))`가 `{a:1,...}`; 한 글자 바꾼 토큰 → null; `exp` 지난 토큰 → null; 다른 secret → null
  - auth:
    - `safeReturn('//evil.com')`·`safeReturn('https://evil.com')`·`safeReturn('/\\evil')` → `/`; `safeReturn('/reading?x=1')` 그대로
    - kakao start → 302, `Location`이 `https://kauth.kakao.com/oauth/authorize`로 시작하고 `redirect_uri=https://taro.pinda.kr/api/auth/kakao/callback`
    - callback(가짜 fetch가 토큰·프로필 응답) → `users` 1행, `login_log` 1행, `Set-Cookie: tp_sess=`, `Location`이 state의 `returnTo`
    - 변조된 state → `/?login=fail`
    - `SESSION_SECRET` 없는 env에서 start → 500
    - 쿠키 있는 `/api/auth/me` → 해당 사용자
- [ ] **Step 2: 실행해 실패 확인** — Run: `node --test tests/session.test.mjs tests/auth.test.mjs` / Expected: FAIL
- [ ] **Step 3: 구현** — 사주 함수 본문을 옮기고 위 시그니처로 맞춘다. Workers의 `crypto.subtle` HMAC-SHA256을 쓴다.
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 전부 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 카카오·구글 로그인과 세션 쿠키(사주에서 이식)"`

### Task 3: 유입 측정·운영자 제외

**Files:**
- Create: `src/traffic.js`, `public/js/hit.js`, `tests/traffic.test.mjs`
- Modify: `src/worker.js`, `public/index.html`(hit.js 넣기)

**Interfaces:**
- Consumes: `currentUser`, `BRAND.cookies.owner/admin`, `c.devIds`
- Produces: `sourceOf({r,s,host})`, `pageOf(p)`, `recordHit(db, body, {ua, host, now})`, `trafficStats(db, days, now)` (사주 `src/traffic.js` 그대로, `pinda` 출처 정규식은 `BRAND.host`의 상위 도메인에서 만든다), `isOwner(c, req, me) → bool`(owner·admin 쿠키 또는 `me.id ∈ devIds`), `POST /api/hit` → 항상 204, 운영자면 기록하지 않음. `pageOf`는 `/reading/<id>`를 `/reading`으로 접는다.
- 판단: 사주는 `/api/hit`에서 `me=null`로 불러 개발 계정이 섞였다. 여기서는 `currentUser`를 넘겨 개발 계정도 뺀다.

- [ ] **Step 1: 실패하는 테스트 작성** — 사주 `tools/test-traffic.mjs`의 `sourceOf`·`pageOf` 사례를 옮기고 더한다: 네이버·구글·카카오·직접 유입 분류; `/reading/abc` → `/reading`; 봇 UA는 기록 안 함; `tp_owner` 쿠키 있으면 `traffic_daily` 0행; `DEV_USER_IDS`에 든 로그인 사용자도 0행; 일반 방문은 1행, 같은 날 두 번이면 `n=2`.
- [ ] **Step 2: 실행해 실패 확인** — Run: `node --test tests/traffic.test.mjs` / Expected: FAIL
- [ ] **Step 3: 구현** — 사주 `src/traffic.js`·`public/js/hit.js`를 옮기고 위 차이만 고친다.
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 전부 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 유입 측정과 운영자·개발 계정 제외"`

### Task 4: 주문·PayApp 통보 검증

**Files:**
- Create: `src/orders.js`, `src/pay.js`, `tests/pay.test.mjs`
- Modify: `src/worker.js`

**Interfaces:**
- Consumes: `PLANS/planById`, `sign/verify`, `currentUser`, `config().payapp/payOn`
- Produces:
  - `src/orders.js`: `orderStore(db) → { get(id), save(order), byUser(uid) }`, `newOrderId() → 'T' + 21자 영숫자`(`ORDER_ID=/^T[A-Za-z0-9]{21}$/`), `orderKey(secret, id) → string`(HMAC, 결과 페이지 열쇠)
  - `src/pay.js`:
    - `POST /api/order {planId, question}` → 계획 없으면 400; `needsLogin`인데 비로그인 401; `PAYMENT_ENABLED`가 꺼져 있고 테스트 모드도 아니면 503 `{error:'결제를 잠시 준비하고 있습니다.'}`; 성공하면 `pending` 주문 저장 후 `{ id, key, pay: payParams(...) }`
    - `payParams(c, order, key) → { userid, goodname, price, recvphone:'', feedbackurl: ${origin}/api/pay/feedback, returnurl: ${origin}/reading/${id}?k=${key}, var1:id, var2:key, smsuse:'n', shopname }` (`goodname`=`${BRAND.name} ${plan.label}`)
    - `verifyFeedback(c, f, order) → bool`: `userid`·`linkkey`·`linkval` 일치, `PAYAPP_API_KEY`가 있으면 `hash = sha256(userid+responsedate+apiKey)` 일치, `Number(f.price) === order.price`, `f.var2 === orderKey(secret, id)`
    - `handleFeedback(req, c, db, notify) → Response('SUCCESS'|'FAIL')`: 사주 상태표 그대로 — `pay_state` 4 → paid(`paid_at`, `mul_no` 저장, 처음 paid일 때만 `notify` 호출), 8/9/16/31/32/64 → paid였던 주문만 canceled, 70/71 → partial, 10 → pending, 이미 끝난 주문에 1 → FAIL, paid 주문에 다른 `mul_no`의 4가 오면 `data.extraPaid`에 기록하고 상태는 그대로
    - `GET /api/order/status?id&k` → 열쇠 맞으면 `{ state }`, 틀리면 404
    - 테스트 모드(`REPORT_TEST_KEY` 쿼리 또는 관리자·개발 계정): 주문에 `test:1`, `POST /api/order/:id/mockpay`가 paid로 바꿈. 테스트 모드가 아니면 mockpay는 404
- 사주 원본: `verifyFeedback` `src/worker.js:341`, 상태표 `src/pages/report-routes.js:104-131`, `payParams` `:99`. `handleReport`의 선생님·추가 상품·풀이 만들기는 옮기지 않는다(5단계).

- [ ] **Step 1: 실패하는 테스트 작성** (`makeD1`, PayApp 값은 `PAYAPP_USER_ID:'u', PAYAPP_LINK_KEY:'k', PAYAPP_LINK_VAL:'v'`)
  - 주문: `t3` → 201류 응답, `orders` 1행 `pending`, `price 9900`; 없는 plan → 400; `pack3` 비로그인 → 401; 결제 꺼짐 → 503
  - 통보:
    - 올바른 4 → SUCCESS, `paid`, notify 1번
    - 같은 통보 두 번 → 두 번째도 SUCCESS, notify는 여전히 1번
    - 금액 9,000 → FAIL, `pending` 그대로
    - `linkkey` 틀림 → FAIL
    - `var2` 틀림 → FAIL
    - 다른 주문 id 형식(`R...`) → FAIL
    - paid 뒤 다른 `mul_no`로 4 → SUCCESS, 상태 paid, `extraPaid` 1건
    - pending에 9(취소) → 상태 바뀌지 않음, paid에 9 → canceled
  - 상태: 맞는 열쇠 → `{state:'paid'}`, 틀린 열쇠 → 404
  - mockpay: 테스트 모드 주문만 paid, 일반 주문은 404
  - `http://taro.pinda.kr/api/pay/feedback`도 301 없이 처리
- [ ] **Step 2: 실행해 실패 확인** — Run: `node --test tests/pay.test.mjs` / Expected: FAIL
- [ ] **Step 3: 구현** — 위 시그니처. 통보 본문은 `application/x-www-form-urlencoded`(`await req.formData()`).
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 전부 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 주문 저장과 PayApp 결제 통보 검증(사주 상태표 이식)"`

### Task 5: 결제 알림 메일

**Files:**
- Create: `src/notify.js`, `tests/notify.test.mjs`
- Modify: `src/worker.js`(Task 4의 `notify` 자리에 연결, `ctx.waitUntil`)

**Interfaces:**
- Consumes: `BRAND`, `planById`, `config().notify`
- Produces: `sendNotify(env, {subject, text}, {kind, orderId}) → Promise<{ok, error?}>`(절대 throw 안 함, `notify_log`에 기록; 사주 `src/pages/notify.js:70-105`의 바인딩·`cloudflare:email` 대체 경로 그대로), `notifyOrder(env, order) → Promise`(제목 `[${BRAND.name}] 결제 ${price}원 · ${plan.label}`, 본문에 주문 id·시각·테스트 여부·관리자 주소 `${origin}/admin`)
- `NOTIFY_FROM`·`NOTIFY_TO`가 없으면 보내지 않고 `notify_log`에 `ok=0, error='not configured'`

- [ ] **Step 1: 실패하는 테스트 작성** — 가짜 `NOTIFY_MAIL.send`가 받은 제목에 `타로핀다`·`9,900원`·`3장 상세 풀이`; 본문에 주문 id; `send`가 throw해도 `{ok:false}`이고 `notify_log` 1행 `ok=0`; 설정 없음 → `error='not configured'`
- [ ] **Step 2: 실행해 실패 확인** — Run: `node --test tests/notify.test.mjs` / Expected: FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 전부 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 결제 알림 메일(사주에서 이식)"`

### Task 6: 관리자

**Files:**
- Create: `src/admin.js`, `public/admin.html`, `public/js/admin.js`, `tests/admin.test.mjs`
- Modify: `src/worker.js`

**Interfaces:**
- Consumes: `setCookie`, `BRAND.cookies.admin/owner`, `trafficStats`, `orderStore`
- Produces: `handleAdmin(req, url, c, env) → Response|null`
  - `ADMIN_PASSWORD` 없으면 `/admin`·`/api/admin/*` 모두 404
  - `POST /api/admin/login {password}`: 시간 일정 비교, IP당 10분 10회 넘으면 429, 성공하면 `tp_admin`(12시간)·`tp_owner`(1년) 쿠키
  - `POST /api/admin/logout`
  - `GET /api/admin/stats` (관리자 쿠키 필요, 아니면 401): `{ orders: { today:{count,sum}, d7:{count,sum}, recent:[최근 20건 id·plan·state·price·created_at·test] }, traffic: trafficStats(7일), logins: 최근 20건 }` — 테스트 주문은 합계에서 뺀다
  - `GET /admin` → `public/admin.html`(로그인 폼 + 세 표, 30초마다 새로고침; 밝은 화면, 휴대폰 폭 360에서 넘침 없음)
- 판단: 사주 관리자는 옛 `orders` 표만 읽어 실제 상품이 안 보였다. 여기서는 처음부터 `orders`(타로 주문) 하나만 읽는다.

- [ ] **Step 1: 실패하는 테스트 작성** — 비밀번호 없음 → 404; 틀린 비밀번호 → 401; 11번째 시도 → 429; 맞으면 `Set-Cookie`에 `tp_admin`·`tp_owner`; 쿠키 없이 stats → 401; paid 2건(하나는 test) 넣고 stats → `today.count 1`, `sum 9900`, `recent` 2건
- [ ] **Step 2: 실행해 실패 확인** — Run: `node --test tests/admin.test.mjs` / Expected: FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 전부 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 관리자 로그인과 주문·유입·로그인 현황"`

### Task 7: 로컬 실행 점검·문서

**Files:**
- Create: `.dev.vars.example`(키 이름만, 값 없음), `docs/stage2-setup.md`(배포 때 사용자가 할 일 목록)
- Modify: `README.md`, `package.json`(`dev`: `wrangler dev --local --port 8798`, `db:local`: `wrangler d1 execute taroai --local --file schema.sql`)

- [ ] **Step 1:** `.gitignore`에 `.dev.vars`가 있는지 확인하고 없으면 더한다.
- [ ] **Step 2:** Run: `npm run db:local` / Expected: 다섯 표 생성 성공 메시지
- [ ] **Step 3:** `.dev.vars`(커밋 안 함)에 `SESSION_SECRET`·`ADMIN_PASSWORD`·`REPORT_TEST_KEY` 테스트 값을 넣고 `npm run dev` 후 점검:
  - `curl -s localhost:8798/api/health` → `{"ok":true,"name":"타로핀다"}`
  - 브라우저로 `/` 의식 화면이 그대로 동작, `/api/hit`가 204
  - `/admin`에서 로그인 → 표 세 개가 보임
  - `curl -X POST localhost:8798/api/order?test=<키> -d '{"planId":"t3"}'` → 주문 id, `/api/order/<id>/mockpay?test=<키>` → paid, `/api/order/status` → paid, 관리자 최근 주문에 보임(테스트 표시)
- [ ] **Step 4:** `docs/stage2-setup.md`에 배포 때 사용자 몫을 적는다: D1 `taroai` 원격 생성과 `database_id` 교체, `wrangler secret put`(SESSION_SECRET, ADMIN_PASSWORD, KAKAO_REST_API_KEY, KAKAO_CLIENT_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PAYAPP_USER_ID, PAYAPP_LINK_KEY, PAYAPP_LINK_VAL, PAYAPP_API_KEY, REPORT_TEST_KEY), 카카오·구글 콘솔에 콜백 주소 `https://taro.pinda.kr/api/auth/{kakao,google}/callback` 추가, PayApp 새 사이트·상품 등록 필요 여부 확인, `taro.pinda.kr` 도메인 연결, GitHub 새 저장소.
- [ ] **Step 5:** README에 2단계 구조표·실행법을 더하고 커밋 — `git commit -m "docs: 2단계 로컬 실행법과 배포 때 할 일"`
