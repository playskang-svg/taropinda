import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { config } from '../src/worker.js';
import { handleFeedback } from '../src/pay.js';
import { orderKey } from '../src/orders.js';
import { makeEnv } from './helpers/d1.mjs';

const PAY = { PAYAPP_USER_ID: 'u', PAYAPP_LINK_KEY: 'k', PAYAPP_LINK_VAL: 'v', PAYMENT_ENABLED: '1' };
const O = 'https://taro.pinda.kr';
const run = (env, path, init = {}, waits = []) => worker.fetch(new Request(O + path, init), env, { waitUntil: (p) => waits.push(p) });
const order = (env, body, headers = {}, q = '') => run(env, '/api/order' + q, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const row = (env, id) => env.DB.raw.prepare('SELECT * FROM orders WHERE id = ?').get(id);

// 결제 통보 한 건. 기본값은 올바른 통보
function feedback(env, o, over = {}, base = O) {
  const f = { userid: 'u', linkkey: 'k', linkval: 'v', price: String(o.price), var1: o.id, var2: orderKey('test-secret', o.id), pay_state: '4', mul_no: 'm1', ...over };
  return worker.fetch(new Request(base + '/api/pay/feedback', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(f) }), env, { waitUntil() {} });
}

// 카드를 다 고른 뽑기 한 건(기본: 직업·이직 3장)
let seq = 0;
function drawOf(env, genre = 'career', { picks = true, question = '이직해도 될까요?' } = {}) {
  const id = 'D' + String(++seq).padStart(21, '0');
  const p = { career: 3, love: 3, reunion: 5, today: 1, life: 10 }[genre] || 3;
  env.DB.raw.prepare('INSERT INTO draws (id, genre, deck, picks, question, user_id, created_at, data) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)')
    .run(id, genre, 'night-gold', picks ? JSON.stringify(Array.from({ length: p }, (_, i) => ({ id: i, reversed: false }))) : null, question, '2026-11-28T00:00:00Z', '{"order":[]}');
  return id;
}
const orderRows = env => env.DB.raw.prepare('SELECT COUNT(*) n FROM orders').get().n;

async function newOrder(env, genre = 'career') {
  const r = await order(env, { drawId: drawOf(env, genre) });
  assert.equal(r.status, 201);
  const j = await r.json();
  return { id: j.id, key: j.key, price: row(env, j.id).price, pay: j.pay };
}

test('주문 만들기: pending, 가격은 상품표, 결제창 값', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  assert.match(o.id, /^T[A-Za-z0-9]{21}$/);
  const r = row(env, o.id);
  assert.equal(r.state, 'pending');
  assert.equal(r.price, 9900);
  assert.equal(JSON.parse(r.data).question, '이직해도 될까요?');
  assert.equal(o.pay.userid, 'u');
  assert.equal(o.pay.price, '9900');
  assert.equal(o.pay.goodname, '타로핀다 3장 상세 풀이');
  assert.equal(o.pay.feedbackurl, `${O}/api/pay/feedback`);
  assert.equal(o.pay.returnurl, `${O}/reading/${o.id}?k=${o.key}`);
  assert.equal(o.pay.var1, o.id);
  assert.equal(o.pay.var2, o.key);
});

test('주문 거절: 예전 planId 몸통 400, 결제 꺼짐 503, 비밀값 없음 500', async () => {
  assert.equal((await order(makeEnv(PAY), { planId: 't3' })).status, 400);
  let env = makeEnv({ ...PAY, PAYMENT_ENABLED: '0' });
  assert.equal((await order(env, { drawId: drawOf(env) })).status, 503);
  env = makeEnv({ ...PAY, SESSION_SECRET: '' });
  assert.equal((await order(env, { drawId: drawOf(env) })).status, 500);
});

test('뽑기 없음 404, 아직 안 고름 409, 무료 장르 400', async () => {
  const env = makeEnv(PAY);
  assert.equal((await order(env, { drawId: 'D' + 'x'.repeat(21) })).status, 404);
  assert.equal((await order(env, { drawId: 'nope' })).status, 404);
  assert.equal((await order(env, { drawId: drawOf(env, 'love', { picks: false }) })).status, 409);
  assert.equal((await order(env, { drawId: drawOf(env, 'today') })).status, 400);
  assert.equal(orderRows(env), 0);
});

test('가격·상품은 뽑기의 장르에서, 질문은 뽑기의 것, url 은 풀이 주소', async () => {
  const env = makeEnv(PAY);
  for (const [genre, plan, price] of [['love', 't3', 9900], ['reunion', 't5', 14900], ['life', 'celtic', 19800]]) {
    const drawId = drawOf(env, genre, { question: '연락이 올까요?' });
    const r = await order(env, { drawId, question: '다른 질문' });
    assert.equal(r.status, 201);
    const j = await r.json(), o = row(env, j.id);
    assert.equal(o.plan_id, plan);
    assert.equal(o.price, price);
    assert.deepEqual(JSON.parse(o.data), { drawId, question: '연락이 올까요?' });
    assert.equal(j.url, `/reading/${j.id}?k=${j.key}`);
    assert.equal(j.test, false);
  }
});

test('같은 뽑기가 이미 결제됐으면 새 주문 없이 그 주문을 돌려준다', async () => {
  const env = makeEnv(PAY);
  const drawId = drawOf(env, 'love');
  const j1 = await (await order(env, { drawId })).json();
  await feedback(env, { id: j1.id, price: 9900 });
  assert.equal(row(env, j1.id).state, 'paid');
  const n = orderRows(env);
  const r = await order(env, { drawId });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { id: j1.id, key: j1.key, url: `/reading/${j1.id}?k=${j1.key}`, paid: true });
  assert.equal(orderRows(env), n);
});

test('결제 전 주문이 있으면 그 주문을 다시 준다(두 주문이 따로 결제되는 이중 결제 막기)', async () => {
  const env = makeEnv(PAY);
  const drawId = drawOf(env, 'love');
  const j1 = await (await order(env, { drawId })).json();
  const n = orderRows(env);
  const r = await order(env, { drawId });
  assert.equal(r.status, 200);
  const j2 = await r.json();
  assert.equal(j2.id, j1.id);
  assert.equal(j2.key, j1.key);
  assert.equal(j2.pay.var1, j1.id);
  assert.equal(orderRows(env), n);
  // 같은 주문에 두 번째 결제번호가 오면 중복 결제로 알린다(기존 경로)
  const sent = [];
  const c = config(env, new URL(O));
  const send = mul => handleFeedback(new Request(O, { method: 'POST', body: new URLSearchParams({ userid: 'u', linkkey: 'k', linkval: 'v', price: '9900', var1: j1.id, var2: j1.key, pay_state: '4', mul_no: mul }) }), c, env.DB, kind => sent.push(kind));
  await send('m1');
  await send('m2');
  assert.deepEqual(sent, ['paid', 'duplicate']);
});

test('결제창 다시 열기: 결제 전 주문은 결제창 값, 열쇠 틀림 404, 결제됨은 풀이 주소', async () => {
  const env = makeEnv(PAY);
  const j = await (await order(env, { drawId: drawOf(env, 'love') })).json();
  assert.equal((await run(env, `/api/order/pay?id=${j.id}&k=bad`)).status, 404);
  const r = await run(env, `/api/order/pay?id=${j.id}&k=${j.key}`);
  assert.equal(r.status, 200);
  const p = await r.json();
  assert.equal(p.pay.var1, j.id);
  assert.equal(p.url, j.url);
  await feedback(env, { id: j.id, price: 9900 });
  assert.deepEqual(await (await run(env, `/api/order/pay?id=${j.id}&k=${j.key}`)).json(), { id: j.id, key: j.key, url: j.url, paid: true });
});

test('올바른 통보 → paid, 알림 1번, 같은 통보가 또 와도 알림은 그대로', async () => {
  const env = makeEnv(PAY), sent = [];
  const o = await newOrder(env);
  const c = config(env, new URL(O));
  const f = { userid: 'u', linkkey: 'k', linkval: 'v', price: '9900', var1: o.id, var2: o.key, pay_state: '4', mul_no: 'm1' };
  const send = () => handleFeedback(new Request(O, { method: 'POST', body: new URLSearchParams(f) }), c, env.DB, (kind, ord) => sent.push([kind, ord.id]));
  assert.equal(await (await send()).text(), 'SUCCESS');
  assert.equal(row(env, o.id).state, 'paid');
  assert.equal(row(env, o.id).mul_no, 'm1');
  assert.ok(row(env, o.id).paid_at);
  assert.equal(await (await send()).text(), 'SUCCESS');
  assert.deepEqual(sent, [['paid', o.id]]);
});

test('Worker 연결: 결제 통보 뒤 알림 메일이 한 통 나간다', async () => {
  const sent = [];
  const env = makeEnv({ ...PAY, NOTIFY_FROM: 'noreply@pinda.kr', NOTIFY_TO: 'me@example.com', NOTIFY_MAIL: { send: async (m) => { sent.push(m); } } });
  const o = await newOrder(env);
  const f = { userid: 'u', linkkey: 'k', linkval: 'v', price: '9900', var1: o.id, var2: o.key, pay_state: '4', mul_no: 'm1' };
  const waits = [];
  const r = await run(env, '/api/pay/feedback', { method: 'POST', body: new URLSearchParams(f) }, waits);
  assert.equal(await r.text(), 'SUCCESS');
  await Promise.all(waits);
  assert.equal(sent.length, 1);
});

test('위조 통보는 FAIL이고 주문은 그대로', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  for (const over of [{ price: '9000' }, { linkkey: 'x' }, { linkval: 'x' }, { userid: 'x' }, { var2: 'wrongkey' }, { var1: 'R' + 'a'.repeat(21) }, { var1: 'T' + 'a'.repeat(21) }]) {
    assert.equal(await (await feedback(env, o, over)).text(), 'FAIL', JSON.stringify(over));
  }
  assert.equal(row(env, o.id).state, 'pending');
});

test('API 키가 있으면 hash도 맞아야 한다', async () => {
  const env = makeEnv({ ...PAY, PAYAPP_API_KEY: 'ak' });
  const o = await newOrder(env);
  assert.equal(await (await feedback(env, o, { hash: 'bad', responsedate: '2026' })).text(), 'FAIL');
  const { createHash } = await import('node:crypto');
  const hash = createHash('sha256').update('u' + '2026' + 'ak').digest('hex');
  assert.equal(await (await feedback(env, o, { hash, responsedate: '2026' })).text(), 'SUCCESS');
});

test('결제된 주문에 다른 결제번호가 오면 상태는 그대로, extraPaid에 기록', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  await feedback(env, o);
  assert.equal(await (await feedback(env, o, { mul_no: 'm2' })).text(), 'SUCCESS');
  const r = row(env, o.id);
  assert.equal(r.state, 'paid');
  assert.equal(r.mul_no, 'm1');
  assert.deepEqual(JSON.parse(r.data).extraPaid, ['m2']);
});

test('취소: 결제 전 취소는 주문을 닫지 않고, 결제 후 취소는 canceled', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  await feedback(env, o, { pay_state: '9' });
  assert.equal(row(env, o.id).state, 'pending');
  await feedback(env, o);
  await feedback(env, o, { pay_state: '9' });
  assert.equal(row(env, o.id).state, 'canceled');
  // 끝난 주문에 새 결제 요청(1)은 FAIL(중복 결제 방지)
  assert.equal(await (await feedback(env, o, { pay_state: '1' })).text(), 'FAIL');
});

test('부분 취소는 표시만', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  await feedback(env, o);
  await feedback(env, o, { pay_state: '70' });
  assert.equal(row(env, o.id).state, 'paid');
  assert.equal(JSON.parse(row(env, o.id).data).partialCancel, true);
});

test('http·다른 호스트로 온 통보도 처리한다', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  assert.equal(await (await feedback(env, o, {}, 'http://old.example')).text(), 'SUCCESS');
  assert.equal(row(env, o.id).state, 'paid');
});

test('상태 조회: 열쇠가 맞아야 한다', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  assert.deepEqual(await (await run(env, `/api/order/status?id=${o.id}&k=${o.key}`)).json(), { state: 'pending' });
  assert.equal((await run(env, `/api/order/status?id=${o.id}&k=bad`)).status, 404);
});

test('테스트 모드: 결제가 꺼져 있어도 주문되고 mockpay로 paid, 일반 주문은 mockpay 404', async () => {
  const env = makeEnv({ ...PAY, PAYMENT_ENABLED: '0', REPORT_TEST_KEY: 'tk' });
  const r = await order(env, { drawId: drawOf(env, 'reunion') }, {}, '?test=tk');
  assert.equal(r.status, 201);
  const j = await r.json();
  assert.equal(j.test, true);
  assert.equal(j.pay, undefined);
  assert.equal(row(env, j.id).test, 1);
  assert.equal((await run(env, `/api/order/${j.id}/mockpay?k=${j.key}`, { method: 'POST' })).status, 200);
  assert.equal(row(env, j.id).state, 'paid');

  const env2 = makeEnv(PAY);
  const o = await newOrder(env2);
  assert.equal((await run(env2, `/api/order/${o.id}/mockpay?k=${o.key}`, { method: 'POST' })).status, 404);
  assert.equal(row(env2, o.id).state, 'pending');
});

test('테스트 키가 틀리면 테스트 주문이 아니다', async () => {
  const env = makeEnv({ ...PAY, REPORT_TEST_KEY: 'tk' });
  const j = await (await order(env, { drawId: drawOf(env) }, {}, '?test=nope')).json();
  assert.equal(row(env, j.id).test, 0);
});

test('최종 검토 1: PayApp 연동 KEY·VALUE가 비어 있으면 빈 값 통보도 FAIL', async () => {
  const env = makeEnv({ PAYAPP_USER_ID: 'u', PAYMENT_ENABLED: '1' });
  const o = await newOrder(env);
  assert.equal(await (await feedback(env, o, { linkkey: '', linkval: '' })).text(), 'FAIL');
  assert.equal(row(env, o.id).state, 'pending');
});

test('최종 검토 4: 결제된 주문에 다른 결제번호가 오면 운영자에게 알린다', async () => {
  const env = makeEnv(PAY), sent = [];
  const o = await newOrder(env);
  const c = config(env, new URL(O));
  const send = (mul) => handleFeedback(new Request(O, { method: 'POST', body: new URLSearchParams({ userid: 'u', linkkey: 'k', linkval: 'v', price: '9900', var1: o.id, var2: o.key, pay_state: '4', mul_no: mul }) }), c, env.DB, (kind) => sent.push(kind));
  await send('m1');
  await send('m2');
  assert.deepEqual(sent, ['paid', 'duplicate']);
});

test('최종 검토 3: 바이트 수가 다른 열쇠도 404(던지지 않음)', async () => {
  const env = makeEnv(PAY);
  const o = await newOrder(env);
  assert.equal((await run(env, `/api/order/status?id=${o.id}&k=${encodeURIComponent('가'.repeat(o.key.length))}`)).status, 404);
});
