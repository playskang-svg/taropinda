import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleDraw } from '../src/draw.js';
import { handlePay } from '../src/pay.js';
import { handleReading } from '../src/pages/reading.js';
import { handleAsk, ASK_MAX, ASK_QUOTA, cleanQuestion } from '../src/ask.js';
import { config } from '../src/worker.js';
import { CARDS } from '../public/js/taro/cards.js';
import { makeEnv } from './helpers/d1.mjs';

const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };
const GOOD = '연락을 먼저 해도 괜찮아요. 다만 가볍게 안부부터 건네 보세요.\n\n지금 카드는 서두르지 말라고 말해요.';

function setup({ answer = GOOD, status = 200, delay = 0 } = {}) {
  const env = makeEnv({ ANTHROPIC_API_KEY: 'ak', PAYMENT_ENABLED: '1', PAYAPP_USER_ID: 'u', PAYAPP_LINK_KEY: 'k', PAYAPP_LINK_VAL: 'v', REPORT_TEST_KEY: 'tk' });
  const sent = [], ai = { answer, status };
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    // 유료 풀이 총평 호출은 실패시켜 규칙 총평으로(질문 호출만 센다)
    if (!/추가 질문/.test(body.system)) return new Response('{}', { status: 500 });
    sent.push(body);
    if (delay) await new Promise(r => setTimeout(r, delay));
    return new Response(JSON.stringify({ content: [{ type: 'text', text: ai.answer }] }), { status: ai.status });
  };
  const call = async (path, init = {}) => {
    const url = new URL('https://taro.pinda.kr' + path), req = new Request(url, init), c = config(env, url);
    return await handlePay(req, url, c, env) || await handleDraw(req, url, c, env, { lib: LIB, fetchFn })
      || await handleAsk(req, url, c, env, { lib: LIB, fetchFn }) || await handleReading(req, url, c, env, { lib: LIB, fetchFn });
  };
  const post = (path, body) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  async function order({ pay = true } = {}) {
    const d = await (await post('/api/draw', { genre: 'love', question: '그 사람이 연락할까요?' })).json();
    await post(`/api/draw/${d.id}/picks`, { picks: [0, 1, 2] });
    const o = await (await post('/api/order?test=tk', { drawId: d.id })).json();
    if (pay) await call(`/api/order/${o.id}/mockpay?k=${o.key}`, { method: 'POST' });
    return o;
  }
  const ask = (o, q, k = o.key) => post(`/api/reading/${o.id}/ask`, { k, q });
  const asks = o => JSON.parse(env.DB.raw.prepare('SELECT data FROM orders WHERE id = ?').get(o.id).data).asks || [];
  return { env, call, order, ask, asks, sent, ai };
}

test('질문 1개: 200 {q,a,left:0}, 답은 주문에 남고 책에 "선생님 답변" 장', async () => {
  const { call, order, ask, asks } = setup();
  assert.equal(ASK_QUOTA, 1);
  const o = await order();
  const r = await ask(o, '먼저 연락해도 될까요?');
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.q, '먼저 연락해도 될까요?');
  assert.match(j.a, /연락을 먼저 해도 괜찮아요/);
  assert.equal(j.left, 0);
  assert.equal(asks(o).length, 1);
  const h = await (await call(o.url)).text();
  assert.ok(h.includes('루나 선생님 답변'));
  assert.equal((h.match(/<section data-page/g) || []).length, 8);
  assert.ok(h.includes('"left":0'));
});

test('남은 개수가 0이면 409', async () => {
  const { order, ask } = setup();
  const o = await order();
  await ask(o, '첫 질문이에요');
  assert.equal((await ask(o, '두 번째 질문이에요')).status, 409);
});

test('열쇠 틀림·결제 안 됨 404, 빈 질문·300자 넘음 400', async () => {
  const { order, ask } = setup();
  const o = await order();
  assert.equal((await ask(o, '질문', 'bad')).status, 404);
  const p = await order({ pay: false });
  assert.equal((await ask(p, '질문이에요')).status, 404);
  assert.equal((await ask(o, ' ')).status, 400);
  assert.equal((await ask(o, '가'.repeat(ASK_MAX + 1))).status, 400);
});

test('동시에 두 번 보내면 하나만 성공한다', async () => {
  const { order, ask, asks, sent } = setup({ delay: 30 });
  const o = await order();
  const [a, b] = await Promise.all([ask(o, '먼저 연락할까요?'), ask(o, '기다릴까요?')]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(asks(o).length, 1);
  assert.equal(sent.length, 1);
});

test('답이 실패하면(오류·금지어·마크다운) 502 이고 질문권은 그대로', async () => {
  for (const [answer, status] of [[GOOD, 500], ['이건 100% 이루어져요.', 200], ['**확실해요.**', 200]]) {
    const { order, ask, asks, ai } = setup({ answer, status });
    const o = await order();
    const r = await ask(o, '될까요?');
    assert.equal(r.status, 502, answer);
    assert.match((await r.json()).error, /잠시 뒤 다시/);
    assert.equal(asks(o).length, 0);
    ai.answer = GOOD; ai.status = 200;
    assert.equal((await ask(o, '될까요?')).status, 200);
  }
});

test('보내는 본문: 카드·자리·질문은 있고 이름·이메일은 없다', async () => {
  const { env, order, ask, sent } = setup();
  env.DB.raw.prepare(`INSERT INTO users (id, provider, provider_id, data) VALUES ('u1','kakao','1','{"id":"u1","name":"홍길동","email":"hong@example.com"}')`).run();
  const o = await order();
  env.DB.raw.prepare("UPDATE orders SET user_id = 'u1' WHERE id = ?").run(o.id);
  await ask(o, '연락이 올까요?');
  const s = JSON.stringify(sent[0]);
  assert.ok(s.includes('연락이 올까요?'));
  assert.ok(s.includes('과거') && s.includes('현재') && s.includes('미래'));
  assert.ok(!s.includes('홍길동'));
  assert.ok(!s.includes('hong@example.com'));
  assert.match(sent[0].system, /루나/);
});

test('질문 다듬기: 보이지 않는 문자·줄바꿈은 빈칸으로, 글자는 그대로', () => {
  assert.equal(cleanQuestion('spCs  질문' + String.fromCharCode(0x200b) + '이에요' + String.fromCharCode(10, 10) + '다음'), 'spCs 질문 이에요 다음');
  assert.equal(cleanQuestion('가'), null);
});
