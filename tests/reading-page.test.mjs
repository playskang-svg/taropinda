import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleDraw } from '../src/draw.js';
import { handlePay } from '../src/pay.js';
import { handleReading } from '../src/pages/reading.js';
import { config } from '../src/worker.js';
import { CARDS } from '../public/js/taro/cards.js';
import { makeEnv } from './helpers/d1.mjs';

const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };
const AI_TEXT = ['첫 문단이에요. 카드 흐름을 질문에 맞춰 읽어 드려요.', '둘째 문단이에요. 마음을 솔직하게 보면 길이 보여요.', '셋째 문단이에요. 이번 주 안에 작은 행동을 해 보세요.'].join('\n\n');

function setup({ aiStatus = 200 } = {}) {
  const env = makeEnv({ ANTHROPIC_API_KEY: 'k', PAYAPP_USER_ID: 'u', PAYAPP_LINK_KEY: 'k', PAYAPP_LINK_VAL: 'v', PAYMENT_ENABLED: '1', REPORT_TEST_KEY: 'tk' });
  const ai = { calls: 0, status: aiStatus };
  const fetchFn = async () => { ai.calls++; return new Response(JSON.stringify({ content: [{ type: 'text', text: AI_TEXT }] }), { status: ai.status }); };
  const call = async (path, init = {}) => {
    const url = new URL('https://taro.pinda.kr' + path), req = new Request(url, init), c = config(env, url);
    return await handlePay(req, url, c, env) || await handleDraw(req, url, c, env, { lib: LIB, fetchFn })
      || await handleReading(req, url, c, env, { lib: LIB, fetchFn });
  };
  const post = (path, body) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  // 질문 적은 연애 3장 뽑기 → 테스트 주문
  async function order({ pay = true, question = '<script>alert(1)</script> 연락이 올까요?' } = {}) {
    const d = await (await post('/api/draw', { genre: 'love', question })).json();
    await post(`/api/draw/${d.id}/picks`, { picks: [0, 1, 2] });
    const o = await (await post('/api/order?test=tk', { drawId: d.id })).json();
    if (pay) await call(`/api/order/${o.id}/mockpay?k=${o.key}`, { method: 'POST' });
    return { ...o, drawId: d.id };
  }
  return { env, call, order, ai };
}

test('다른 주소는 null', async () => {
  const { call } = setup();
  assert.equal(await call('/reading/other'), null);
});

test('열쇠 틀림·없음·없는 주문은 404', async () => {
  const { call, order } = setup();
  const o = await order();
  assert.equal((await call(`/reading/${o.id}?k=bad`)).status, 404);
  assert.equal((await call(`/reading/${o.id}`)).status, 404);
  assert.equal((await call(`/reading/T${'x'.repeat(21)}?k=${o.key}`)).status, 404);
});

test('결제 전이면 확인 중 화면과 상태 확인 스크립트', async () => {
  const { call, order } = setup();
  const o = await order({ pay: false });
  const r = await call(o.url);
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.ok(h.includes('결제 확인 중'));
  assert.ok(h.includes('/api/order/status'));
  assert.ok(h.includes('data-repay'), '결제창 다시 열기 버튼');
  assert.ok(h.includes('PayAppWindow'), '결제창에서 돌아오면 원래 창으로 넘김');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('결제됐으면 책: 장 7개, 목차, 듣기 자리, 카드 그림, 질문 escape, noindex, 넘길 정보', async () => {
  const { call, order } = setup();
  const o = await order();
  const r = await call(o.url);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const h = await r.text();
  assert.ok(h.includes('<article data-book'));
  assert.equal((h.match(/<section data-page/g) || []).length, 7);
  assert.equal((h.match(/data-tts/g) || []).length, 7);
  assert.ok(h.includes('<nav data-toc'));
  assert.ok(h.includes('/proto/decks/night-gold/'));
  assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!h.includes('<script>alert'));
  assert.ok(h.includes('name="robots" content="noindex"'));
  assert.ok(h.includes('루나'));
  assert.ok(h.includes('첫 문단이에요'));
  const data = JSON.parse(h.match(/<script type="application\/json" id="reading-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data, { orderId: o.id, key: o.key, teacherId: 'luna', tts: false, ask: { left: 1, items: [] } });
});

test('AI 총평 실패면 규칙 총평으로 열고, 다음에 열 때 다시 부른다', async () => {
  const { env, call, order, ai } = setup({ aiStatus: 500 });
  const o = await order();
  const r = await call(o.url);
  assert.equal(r.status, 200);
  assert.ok(!(await r.text()).includes('첫 문단이에요'));
  const d = env.DB.raw.prepare('SELECT data FROM draws WHERE id = ?').get(o.drawId);
  assert.equal(JSON.parse(d.data).ai, undefined);
  ai.status = 200;
  assert.ok((await (await call(o.url)).text()).includes('첫 문단이에요'));
  assert.equal(ai.calls, 2);
});

test('AI 성공 뒤 두 번째 열 때는 AI 를 부르지 않는다', async () => {
  const { call, order, ai } = setup();
  const o = await order();
  await call(o.url);
  await call(o.url);
  assert.equal(ai.calls, 1);
});

test('환불된 주문은 안내만', async () => {
  const { env, call, order } = setup();
  const o = await order();
  env.DB.raw.prepare("UPDATE orders SET state = 'canceled' WHERE id = ?").run(o.id);
  const h = await (await call(o.url)).text();
  assert.ok(h.includes('환불'));
  assert.ok(!h.includes('data-book'));
});

test('낭독 키가 있으면 tts: true(듣기 막대는 선생님 목소리만, 기기 음성은 쓰지 않음)', async () => {
  const { env, call, order } = setup();
  env.MONOROUTER_KEY = 'mk';
  const o = await order();
  const h = await (await call(o.url)).text();
  assert.equal(JSON.parse(h.match(/id="reading-data">([^<]*)</)[1]).tts, true);
});
