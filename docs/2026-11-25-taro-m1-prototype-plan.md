# 타로핀다 1단계 — 덱 시안 + 의식 화면 프로토타입 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ASL님이 휴대폰으로 직접 만져 보고 고를 수 있는 의식 화면 프로토타입을 만든다. 범위는 섞기 → 78장 펼치기 → N장 고르기 → 뒤집기, 음악·효과음, 그리고 덱 그림체 시안 3종 전환이다.

**Architecture:** 새 저장소 `C:\Window_DEV\TaroPinda`에 정적 프로토타입을 둔다. 로직(카드 데이터·뽑기·상태·배치·소리)은 `public/js/taro/`의 순수 ES 모듈로 만든다. 브라우저와 `node --test`가 같은 파일을 쓴다. 서버(Worker 로직)는 2단계에서 붙이고, 지금은 `wrangler dev`로 정적 자산만 띄운다.

**Tech Stack:** Vanilla JS ES modules, CSS transform/opacity 애니메이션, Web Audio API, Node 20+ `node --test`, Cloudflare Wrangler(정적 assets), 이미지 생성은 ego-browser + MonoGPT(Nano Banana Pro).

**Spec:** `C:\Window_DEV\PindaAI\docs\taro\2026-11-25-taro-pinda-design.md` (3장 ④, 6장, 7장, 12장, 13장 1번)

## Global Constraints

- 휴대폰 먼저: 폭 360·390·412에서 가로 넘침이 없어야 한다. 의식 화면은 한 화면 안에 들어오고 스크롤이 없어야 한다.
- 소리 규칙
  - 음악은 "카드 섞기" 버튼을 누르는 순간 시작한다. 그 전에는 어떤 소리도 나지 않는다.
  - 처음 볼륨은 낮게 둔다.
  - 🔊 끄기 상태는 localStorage `taro_sound_muted`에 기억한다.
  - 뒤집기가 모두 끝나면 음악이 페이드아웃한다.
- 역방향 비율은 `REVERSED_RATE = 0.3`, 섞기는 암호학적 난수(`crypto.getRandomValues`)로 한다.
- 애니메이션은 transform·opacity만 쓴다. `prefers-reduced-motion`이면 연출 시간을 줄이되 흐름은 끝까지 간다.
- 카드 그림에는 글자를 넣지 않는다. 비율은 2:3이고, 웹용은 WebP 600px 폭이다.
- 카드 속 인물은 한국인(동아시아인) 얼굴로 그린다(사이트 사진은 한국인만 — ASL 선호).
- 화면 문구는 한글이다. 카드 이름은 한글(예: "바보", "컵 에이스")로 쓴다. '가상 인물', '재미와 참고용' 표현은 쓰지 않는다.
- 브라우저 자동화는 ego-browser를 쓴다(Playwright·크롬 직접 실행 금지 — ASL 선호). 로컬 화면 확인은 앱 내장 브라우저 창을 써도 된다.
- 운영 배포는 없다. 프로토타입은 로컬과 claude.ai 아티팩트(휴대폰 확인용)로만 공개한다.

## Review Focus

1. **같은 카드를 빠르게 두 번 탭할 때**: 한 장만 뽑혀야 한다. → Task 3 테스트 `pick 중복 무시`
2. **카드를 펼친 상태에서 휴대폰을 돌리거나 창 크기가 바뀔 때**: 배치를 다시 계산하고, 카드가 화면 밖으로 나가지 않아야 한다. → Task 4 테스트 `폭 360·412·가로 812 모두 화면 안`
3. **섞기 전에 🔊를 꺼 둔 경우**: 섞기를 눌러도 소리가 시작되지 않아야 하고, 새로고침 뒤에도 꺼진 상태가 유지돼야 한다. → Task 5 테스트 `muted면 start 무시·저장 유지`
4. **iOS 사파리처럼 AudioContext가 suspended로 시작하는 브라우저**: 섞기 클릭 때 `resume()`을 불러야 소리가 난다. → Task 5 테스트 `start가 ctx.resume 호출`
5. **동작 줄이기(reduced motion) 설정**: 섞기·날아가기·뒤집기 시간이 짧아지되 단계는 모두 지나가야 한다. → Task 4 테스트 `reducedMotion 시간 단축`

---

### Task 1: 저장소 뼈대 + 카드 78장 데이터

**Files:**
- Create: `C:\Window_DEV\TaroPinda\package.json` (`"type":"module"`, scripts `test: node --test tests/`, `dev: wrangler dev --port 8798`)
- Create: `C:\Window_DEV\TaroPinda\wrangler.toml` (`name="taropinda"`, `compatibility_date`, `[assets] directory="public"`, Worker main 없음)
- Create: `C:\Window_DEV\TaroPinda\.gitignore` (`node_modules`, `.wrangler`, `assets-src/raw`)
- Create: `C:\Window_DEV\TaroPinda\docs\` ← 기획서와 이 계획서 사본
- Create: `public/js/taro/cards.js`
- Test: `tests/cards.test.mjs`

**Interfaces:**
- Produces: `export const CARDS: Card[]`, `export const SUITS = {wands:'완드', cups:'컵', swords:'소드', pentacles:'펜타클'}`, `export const cardById(id: string): Card|undefined`
- `Card = { id: string, arcana: 'major'|'minor', suit: null|'wands'|'cups'|'swords'|'pentacles', rank: number, ko: string, en: string }`
- id 형식
  - 메이저: `m00-fool` … `m21-world`, rank 0~21
  - 마이너: `wands-01` … `wands-14`. 01은 에이스, 11 시종(Page), 12 기사, 13 여왕, 14 왕
- 메이저 한글 이름(순서 고정):
  - 0 바보, 1 마법사, 2 여사제, 3 여황제, 4 황제, 5 교황, 6 연인, 7 전차
  - 8 힘, 9 은둔자, 10 운명의 수레바퀴, 11 정의, 12 매달린 사람, 13 죽음, 14 절제
  - 15 악마, 16 탑, 17 별, 18 달, 19 태양, 20 심판, 21 세계
- 마이너 한글 이름: `${수트} 에이스`, `${수트} 2`…`${수트} 10`, `${수트} 시종`, `${수트} 기사`, `${수트} 여왕`, `${수트} 왕`

- [ ] **Step 1: `git init`, 기획서·계획서를 `docs/`로 복사한 뒤 `npm i -D wrangler`**
- [ ] **Step 2: 실패하는 테스트 작성**

```js
test('78장, id 중복 없음', () => { assert.equal(CARDS.length, 78); assert.equal(new Set(CARDS.map(c => c.id)).size, 78); });
test('메이저 22, 수트별 14', () => {
  assert.equal(CARDS.filter(c => c.arcana === 'major').length, 22);
  for (const s of Object.keys(SUITS)) assert.equal(CARDS.filter(c => c.suit === s).length, 14);
});
test('이름', () => {
  assert.equal(cardById('m00-fool').ko, '바보');
  assert.equal(cardById('m10-wheel').ko, '운명의 수레바퀴');
  assert.equal(cardById('cups-01').ko, '컵 에이스');
  assert.equal(cardById('swords-11').ko, '소드 시종');
  assert.equal(cardById('pentacles-14').ko, '펜타클 왕');
});
```

- [ ] **Step 3: `npm test` → FAIL(모듈 없음) 확인**
- [ ] **Step 4: `cards.js` 구현(메이저 영문 슬러그는 RWS 영문명 소문자 하이픈)**
- [ ] **Step 5: `npm test` → PASS**
- [ ] **Step 6: Commit** `feat: 저장소 뼈대와 타로 78장 데이터`

### Task 2: 섞기·뽑기 엔진

**Files:**
- Create: `public/js/taro/draw.js`
- Test: `tests/draw.test.mjs`

**Interfaces:**
- Consumes: `CARDS` (Task 1)
- Produces:
  - `export const REVERSED_RATE = 0.3`
  - `export function cryptoRandom(): number` — [0,1) 범위, `crypto.getRandomValues(new Uint32Array(1))[0] / 2**32`
  - `export function seeded(seed: number): () => number` — mulberry32, 테스트용
  - `export function makeDraw(rand = cryptoRandom): { order: { id: string, reversed: boolean }[] }` — Fisher-Yates 섞기, 카드마다 `rand() < REVERSED_RATE`면 역방향

- [ ] **Step 1: 실패하는 테스트**

```js
test('78장 순열', () => { const d = makeDraw(seeded(1)); assert.equal(new Set(d.order.map(o => o.id)).size, 78); });
test('같은 seed 같은 결과', () => assert.deepEqual(makeDraw(seeded(7)), makeDraw(seeded(7))));
test('역방향 약 30%', () => {
  const r = seeded(42); let rev = 0, n = 0;
  for (let i = 0; i < 200; i++) for (const o of makeDraw(r).order) { n++; if (o.reversed) rev++; }
  assert.ok(Math.abs(rev / n - 0.3) < 0.02);
});
test('cryptoRandom 범위', () => { for (let i = 0; i < 1000; i++) { const x = cryptoRandom(); assert.ok(x >= 0 && x < 1); } });
```

- [ ] **Step 2: FAIL 확인 → Step 3: 구현 → Step 4: PASS 확인**
- [ ] **Step 5: Commit** `feat: 섞기·뽑기 엔진(역방향 30%)`

### Task 3: 의식 상태 기계

**Files:**
- Create: `public/js/taro/ritual-state.js`
- Test: `tests/ritual-state.test.mjs`

**Interfaces:**
- Consumes: `makeDraw` 결과 형식 (Task 2)
- Produces:
  - `export function createRitual({ need: number, draw }): Ritual`
  - `export function reduce(state: Ritual, action): Ritual` — 순수 함수, 새 객체를 돌려준다
- `Ritual = { phase: 'idle'|'shuffling'|'picking'|'reveal'|'done', need, draw, picked: number[] /*덱 위치 인덱스*/, flipped: boolean[] }`
- 액션:
  - `{type:'shuffle'}`: idle → shuffling
  - `{type:'spread'}`: shuffling → picking
  - `{type:'pick', index}`: picking에서만 받는다. 이미 고른 인덱스나 `need`를 넘는 선택은 무시한다. `picked.length === need`가 되면 reveal로 넘어가고 `flipped = Array(need).fill(false)`가 된다.
  - `{type:'unpick', slot}`: picking에서만 받는다. 해당 자리 카드를 덱으로 되돌린다.
  - `{type:'flip', slot}`: reveal에서만 받는다. 모두 뒤집히면 done이 된다.
- `export function pickedCards(state): { slot: number, id: string, reversed: boolean }[]`

- [ ] **Step 1: 실패하는 테스트**

```js
const r0 = createRitual({ need: 3, draw: makeDraw(seeded(1)) });
const go = (s, ...as) => as.reduce(reduce, s);
test('흐름', () => {
  let s = go(r0, {type:'shuffle'}, {type:'spread'}, {type:'pick', index:5}, {type:'pick', index:9}, {type:'pick', index:40});
  assert.equal(s.phase, 'reveal');
  s = go(s, {type:'flip', slot:0}, {type:'flip', slot:2}, {type:'flip', slot:1});
  assert.equal(s.phase, 'done');
});
test('pick 중복 무시', () => {
  const s = go(r0, {type:'shuffle'}, {type:'spread'}, {type:'pick', index:5}, {type:'pick', index:5});
  assert.deepEqual(s.picked, [5]);
});
test('펼치기 전 pick 무시', () => assert.deepEqual(go(r0, {type:'pick', index:1}).picked, []));
test('need 초과 무시·unpick', () => {
  let s = go(r0, {type:'shuffle'}, {type:'spread'}, {type:'pick', index:1}, {type:'pick', index:2}, {type:'unpick', slot:0});
  assert.deepEqual(s.picked, [2]);
});
test('pickedCards는 draw 순서의 카드', () => {
  const s = go(r0, {type:'shuffle'}, {type:'spread'}, {type:'pick', index:5}, {type:'pick', index:9}, {type:'pick', index:40});
  assert.equal(pickedCards(s)[0].id, r0.draw.order[5].id);
});
```

- [ ] **Step 2: FAIL → Step 3: 구현 → Step 4: PASS**
- [ ] **Step 5: Commit** `feat: 의식 화면 상태 기계`

### Task 4: 부채꼴 배치 + 연출 시간

**Files:**
- Create: `public/js/taro/fan.js`
- Test: `tests/fan.test.mjs`

**Interfaces:**
- Produces:
  - `export function cardSize(viewW: number, viewH: number): { w: number, h: number }` — 2:3 비율, 폭의 약 18%, 최대 110px
  - `export function fanLayout({ count, viewW, viewH, offset = 0 }): { x: number, y: number, rot: number }[]`
    - 카드 중심 좌표(px)와 회전(deg)을 돌려준다.
    - 세로 화면(viewW < viewH)이면 화면 아래쪽 반원 아치로 펼친다. `offset`(드래그 각도)으로 돌리고, 보이는 범위는 약 26장이다.
    - 가로 화면이면 한 줄 아치로 78장을 모두 보여 준다.
  - `export function timings(reducedMotion: boolean): { shuffle: number, flyTo: number, flip: number }` — ms 단위. 기본 `{2000, 450, 700}`, reduced `{400, 120, 200}`
- 화면 밖 카드(세로 화면에서 보이는 범위 밖)는 `{hidden:true}`를 더해 그리지 않는다.

- [ ] **Step 1: 실패하는 테스트**

```js
for (const [w, h] of [[360, 740], [412, 915], [812, 375]]) test(`폭 ${w}×${h} 모두 화면 안`, () => {
  const { w: cw, h: ch } = cardSize(w, h);
  for (const p of fanLayout({ count: 78, viewW: w, viewH: h }).filter(p => !p.hidden)) {
    const r = Math.hypot(cw, ch) / 2;
    assert.ok(p.x - r >= 0 && p.x + r <= w && p.y - r >= 0 && p.y + r <= h, JSON.stringify(p));
  }
});
test('세로 화면 보이는 카드 20~30장', () => {
  const n = fanLayout({ count: 78, viewW: 390, viewH: 844 }).filter(p => !p.hidden).length;
  assert.ok(n >= 20 && n <= 30);
});
test('reducedMotion 시간 단축', () => {
  const a = timings(false), b = timings(true);
  for (const k of Object.keys(a)) assert.ok(b[k] < a[k] && b[k] > 0);
});
```

- [ ] **Step 2: FAIL → Step 3: 구현 → Step 4: PASS**
- [ ] **Step 5: Commit** `feat: 부채꼴 배치와 연출 시간`

### Task 5: 소리(배경음악 합성 + 효과음 + 끄기)

**Files:**
- Create: `public/js/taro/sound.js`
- Test: `tests/sound.test.mjs`

**Interfaces:**
- Produces: `export function createSound({ storage = localStorage, makeCtx = () => new AudioContext() } = {}): Sound`
- `Sound = { muted: boolean, setMuted(b: boolean): void, start(): Promise<void>, fadeOut(ms = 2500): void, sfx(name: 'shuffle'|'spread'|'pick'|'flip'|'major'): void }`
- 동작
  - `start()`는 처음 호출 때 ctx를 만들고 `ctx.resume()`을 부른다. 그다음 배경음을 띄운다.
  - 배경음: 낮은 패드 2화음(사인+삼각파, 느린 LFO) + 랜덤 간격 싱잉볼 톤.
  - 처음 마스터 게인은 0.12이고 3초에 걸쳐 올라간다.
  - muted면 `start()`·`sfx()`는 아무것도 하지 않는다. `setMuted(true)`는 즉시 무음으로 만들고 저장한다.
- 저장 키: `taro_sound_muted` (`'1'`/`'0'`)
- 사주 `C:\Window_DEV\PindaAI\public\js\report-fx.js` 114-151행의 합성 방식을 참고한다(복사하지 않고 이 인터페이스로 새로 쓴다).

- [ ] **Step 1: 실패하는 테스트** — 가짜 storage(Map)와, 호출을 기록하는 가짜 AudioContext를 쓴다. 가짜 ctx에는 `createOscillator/createGain/createBiquadFilter`, `currentTime`, `destination`, `resume()` 스텁을 둔다.

```js
test('muted면 start 무시·저장 유지', async () => {
  const st = fakeStorage(); let made = 0;
  const s1 = createSound({ storage: st, makeCtx: () => { made++; return fakeCtx(); } });
  s1.setMuted(true); await s1.start();
  assert.equal(made, 0);
  assert.equal(createSound({ storage: st, makeCtx: fakeCtx }).muted, true);
});
test('start가 ctx.resume 호출', async () => {
  const ctx = fakeCtx(); await createSound({ storage: fakeStorage(), makeCtx: () => ctx }).start();
  assert.equal(ctx.calls.resume, 1);
});
test('start 두 번 해도 ctx 하나', async () => {
  let made = 0; const s = createSound({ storage: fakeStorage(), makeCtx: () => { made++; return fakeCtx(); } });
  await s.start(); await s.start(); assert.equal(made, 1);
});
```

- [ ] **Step 2: FAIL → Step 3: 구현 → Step 4: PASS**
- [ ] **Step 5: Commit** `feat: 의식 화면 배경음·효과음·끄기 기억`

### Task 6: 의식 화면 페이지

**Files:**
- Create: `public/index.html` (프로토타입 진입점)
- Create: `public/css/ritual.css`
- Create: `public/js/taro/ritual-view.js`
- Create: `.claude/launch.json` (`name: "taro-proto"`, `npm run dev`, port 8798)

**Interfaces:**
- Consumes: Task 1~5 전부
- Produces: `export function mountRitual(root: HTMLElement, { need = 3, deck = 'night-gold', positions = ['과거','현재','미래'] })`
- 화면 요소
  - 상단 오른쪽: 🔊 토글, 덱 시안 전환(시안 1·2·3), 장 수 전환(1·3·5·10)
  - 가운데 위: 배열 자리 N칸. 자리 이름이 보인다.
  - 아래: 부채꼴 덱(세로 화면은 좌우 드래그로 `offset` 변경)
- 문구(정확히):
  - 시작 전: "마음속으로 질문을 한 번 더 떠올려 주세요."
  - 버튼: "카드 섞기"
  - 펼친 뒤: "끌리는 카드를 ${need}장 고르세요 (${picked}/${need})"
  - 다 고른 뒤: "한 장씩 뒤집어 보세요"
  - 끝: 카드마다 한글 이름 + "정방향"/"역방향"
- 연출
  - 섞기 버튼을 누르면 `sound.start()` → `sfx('shuffle')` → 리플 셔플(`timings.shuffle`) → 펼치기(`sfx('spread')`) 순서로 진행한다.
  - 카드를 고르면 들어 올림 → 자리로 날아감(`flyTo`), `sfx('pick')`.
  - 뒤집기는 3D rotateY(`flip`). 역방향은 180° 회전하고, 메이저는 금빛 번짐과 `sfx('major')`를 준다.
  - 모두 뒤집으면 `fadeOut()`.
- 배경: 의식 화면은 짙은 남색 그라데이션 + 느리게 떠다니는 빛 입자(CSS, 30개 이하). 화면 크기가 바뀌면 `fanLayout`을 다시 계산한다.
- 덱 그림 경로: `public/proto/decks/${deck}/${id}.webp`. 시안에 없는 카드는 `back.webp` 위에 한글 이름을 얹은 대체 앞면으로 보여 준다.

- [ ] **Step 1: `npm run dev` 후 앱 내장 브라우저로 `http://localhost:8798`을 연다. 390×844에서 섞기 → 3장 고르기 → 뒤집기를 끝까지 진행하고, 콘솔 오류 0을 확인한다.**
- [ ] **Step 2: 360×740, 412×915, 가로 812×375에서 `document.documentElement.scrollWidth <= innerWidth`이고 세로 스크롤이 없는지 확인한다.**
- [ ] **Step 3: 🔊를 끈 뒤 새로고침 → 섞기를 눌렀을 때 소리 객체가 만들어지지 않았는지 확인한다(`window.__taroSound.muted === true`).**
- [ ] **Step 4: 10장으로 바꿔 흐름을 끝까지 진행하고, 자리 10칸이 한 화면에 들어오는지 확인한다(2줄 배치 허용).**
- [ ] **Step 5: `npm test` 전체 PASS 후 Commit** `feat: 의식 화면 프로토타입 페이지`

### Task 7: 덱 그림체 시안 3종

**Files:**
- Create: `assets-src/decks/prompts.md` (시안별 고정 스타일 프롬프트 + 카드별 장면 문장)
- Create: `public/proto/decks/{night-gold,pastel,k-modern}/{back,m00-fool,m06-lovers,cups-01,swords-03}.webp` (15장)
- Create: `tools/to-webp.mjs` (원본 PNG → 600px WebP. `sharp`는 devDependency로 둔다)

**Interfaces:**
- Consumes: Task 6의 덱 경로 규칙과 카드 id
- 시안 정의(기획서 6장)
  - `night-gold`: 밤하늘 네이비 + 금박 선화, 고급·신비
  - `pastel`: 파스텔 수채 일러스트, 따뜻한 요즘 감성
  - `k-modern`: 한복 실루엣·달항아리·민화 문양을 살짝 섞은 모던 일러스트
- 공통 조건
  - 2:3 세로, 테두리 프레임은 시안마다 통일한다.
  - 그림 안에 글자·숫자·로고를 넣지 않는다.
  - 인물은 한국인 얼굴이다.
  - 전통 상징을 지킨다: 바보는 절벽 끝 여행자와 흰 개, 연인은 두 사람과 위의 천사, 컵 에이스는 손에서 솟는 잔과 물줄기, 소드 3은 칼 세 자루가 꽂힌 심장.
  - 뒷면은 시안마다 대칭 문양 1장이다.

- [ ] **Step 1: `prompts.md`에 시안 3종 × 5장 프롬프트를 쓴다.**
- [ ] **Step 2: ego-browser로 MonoGPT(monogpt.kr/apps/image, Nano Banana Pro 2K)에서 15장을 생성한다. 원본은 `assets-src/decks/raw/`(git 제외)에 저장한다.**
- [ ] **Step 3: 한 장씩 검수한다(손가락·얼굴·글자 깨짐·상징 누락). 불합격은 재생성하고, 사유를 `prompts.md`에 한 줄 남긴다.**
- [ ] **Step 4: `node tools/to-webp.mjs` → 15장 WebP 생성, 장당 120KB 이하를 확인한다.**
- [ ] **Step 5: 프로토타입에서 시안 1·2·3 전환 시 5장이 모두 보이는지 확인한다.**
- [ ] **Step 6: Commit** `feat: 덱 그림체 시안 3종`

### Task 8: 휴대폰 확인용 공개 + 기록

**Files:**
- Create: `C:\Window_DEV\TaroPinda\README.md` (실행법, 프로토타입 범위, 다음 단계)
- Modify: `C:\Window_DEV\ASL-brain\entities\타로핀다 (taro.pinda.kr).md` (저장소 위치, 프로토타입 링크, 남은 결정)
- Modify: `C:\Window_DEV\ASL-brain\log.md` (한 줄 추가)

- [ ] **Step 1: Artifact 도구로 `public/index.html`을 공개한다.**
  - `files`에 `js/taro/*.js`, `css/ritual.css`, `proto/decks/**`를 넣는다.
  - 공개 후 claude.ai 링크를 연다. 의식 화면이 동작하고 소리 토글이 나오는지 확인한다.
  - 아티팩트 규칙상 외부 CDN을 쓰지 않으므로 그대로 동작해야 한다.
- [ ] **Step 2: README와 위키를 갱신한 뒤 Commit** `docs: 프로토타입 실행법과 기록`
- [ ] **Step 3: ASL님께 링크를 드리고 두 가지를 여쭙는다: ① 덱 시안 1·2·3 중 하나 ② 의식 화면 어둡게 유지 여부. 이 답으로 2단계 계획을 쓴다.**
