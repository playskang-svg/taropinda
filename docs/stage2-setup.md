# 2단계 서버를 실제로 켤 때 할 일

## 2026-11-28 첫 배포 상태
- 한 것: 원격 D1 `taroai`(df72c416-…, APAC) + schema.sql, taro.pinda.kr 도메인, `NOTIFY_FROM`·`NOTIFY_TO`(사주와 같은 주소), 비밀값 7개(`SESSION_SECRET`은 새로 만든 무작위 값, `ADMIN_PASSWORD`·`REPORT_TEST_KEY`·`PAYAPP_USER_ID`·`PAYAPP_LINK_KEY`·`PAYAPP_LINK_VAL`·`ANTHROPIC_API_KEY`는 `.dev.vars` 값), `npx wrangler deploy`.
- 같은 날 더 한 것: `KAKAO_REST_API_KEY`·`GOOGLE_CLIENT_ID`(사주 운영 `/api/auth/*/start` 이동 주소에 공개로 실리는 client_id를 그대로 옮김, 비밀값 9개). 그래서 로그인 버튼은 카카오·구글 화면까지 가지만, 돌아오면 `/?login=fail`. 카카오 Redirect URI는 통과, 구글은 아직 `redirect_uri_mismatch`.
- 아직(사용자가 나중에 하기로 함): `KAKAO_CLIENT_SECRET`·`GOOGLE_CLIENT_SECRET`(Cloudflare 비밀값은 읽을 수 없고 파일에도 없어서 콘솔에서 복사해 `npx wrangler secret put 이름 --name taropinda`. 사주 `.env`의 카카오 키는 운영과 다른 앱이라 쓰면 안 됨), 구글 콘솔 리디렉션 URI, `PAYAPP_API_KEY`, `DEV_USER_IDS`, `MONOROUTER_KEY`, 아래 ★ 콘솔 작업. `PAYMENT_ENABLED`는 `"0"` 그대로. GitHub 저장소 없음.

아래는 처음 쓴 순서다. 운영에 올리는 일은 ASL님이 "배포해"라고 할 때 아래 순서로 한다. ★는 ASL님이 콘솔에서 직접 해야 하는 일이다.

## 1. Cloudflare

1. D1 만들기: `npx wrangler d1 create taroai` → 나온 `database_id`를 `wrangler.toml`의 `local-only` 자리에 넣는다.
2. 표 만들기: `npx wrangler d1 execute taroai --remote --file schema.sql` (4단계에서 `draws` 표가 늘었다. 이미 만든 DB라도 같은 명령을 한 번 더 돌리면 된다. 모두 IF NOT EXISTS)
3. 비밀값 넣기(`npx wrangler secret put 이름`):
   - `SESSION_SECRET` (긴 무작위 문자열, 사주와 다른 값)
   - `ADMIN_PASSWORD`
   - `REPORT_TEST_KEY` (테스트 결제용, 남에게 알리지 않음)
   - `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`(쓰는 경우)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `PAYAPP_USER_ID`, `PAYAPP_LINK_KEY`, `PAYAPP_LINK_VAL`, `PAYAPP_API_KEY`
   - `DEV_USER_IDS` (집계에서 뺄 개발 계정 id, 쉼표로 구분)
   - `ANTHROPIC_API_KEY` (유료 풀이의 선생님 총평. 없거나 실패하면 규칙 총평으로 대신한다. 모델은 `TARO_MODEL` 변수로 바꿀 수 있고 기본은 `claude-sonnet-5-5`. 선생님께 질문 답변에도 쓴다)
   - `MONOROUTER_KEY` (MonoGPT MonoRouter, 풀이 장마다 듣기의 선생님 목소리. 없으면 듣기 버튼이 보이지 않는다. 기기 음성은 너무 기계적이라 쓰지 않는다)
4. `wrangler.toml` `[vars]`에 `NOTIFY_FROM`(예: noreply@pinda.kr), `NOTIFY_TO`(알림 받을 주소)를 넣는다. ★ 받는 주소는 Cloudflare Email Routing에서 확인 메일을 눌러 둔다.
5. `wrangler.toml`의 `routes` 주석을 풀어 taro.pinda.kr을 연결한다.
6. 결제를 열 때 `PAYMENT_ENABLED = "1"`로 바꾼다(그 전에는 테스트 키로만 주문된다).

## 2. 로그인 콘솔 ★

- 카카오 개발자 콘솔(사주와 같은 앱): Redirect URI에 `https://taro.pinda.kr/api/auth/kakao/callback` 추가, 플랫폼 Web 도메인에 `https://taro.pinda.kr` 추가
- 구글 클라우드 콘솔(사주와 같은 OAuth 클라이언트): 승인된 리디렉션 URI에 `https://taro.pinda.kr/api/auth/google/callback` 추가

## 3. PayApp ★

- 판매자 관리 화면에서 새 사이트(taro.pinda.kr)·타로 상품 등록이나 심사가 필요한지 확인한다.
- 결제 통보 주소는 주문마다 `https://taro.pinda.kr/api/pay/feedback`으로 넘어간다(따로 등록할 필요가 없는지도 같이 확인).

## 4. 저장소

- GitHub에 새 저장소를 만들고 이 저장소를 올린다(GitHub Actions 결제 문제가 풀리기 전까지 배포는 `npx wrangler deploy`로 직접).

## 5. 올린 뒤 확인

- `https://taro.pinda.kr/api/health` → `{"ok":true,...}`
- `/admin`에서 로그인 → 표 세 개
- 테스트 키로 주문 → 가짜 결제 → 관리자 최근 주문에 "(테스트)"로 보임
- 카카오·구글 로그인 한 번씩 → 관리자 최근 로그인에 보임
