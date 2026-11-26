import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendNotify, notifyOrder } from '../src/notify.js';
import { makeEnv } from './helpers/d1.mjs';

const MAIL = { NOTIFY_FROM: 'noreply@pinda.kr', NOTIFY_TO: 'me@example.com' };
const order = { id: 'T' + 'a'.repeat(21), planId: 't3', price: 9900, state: 'paid', test: false, createdAt: '2026-11-26T01:00:00Z', paidAt: '2026-11-26T01:01:00Z', data: { question: '이직해도 될까요?' } };
const logs = (env) => env.DB.raw.prepare('SELECT kind, order_id, ok, error FROM notify_log').all().map(r => ({ ...r }));

test('결제 알림: 제목·본문', async () => {
  const sent = [];
  const env = makeEnv({ ...MAIL, NOTIFY_MAIL: { send: async (m) => { sent.push(m); return { messageId: 'x' }; } } });
  const out = await notifyOrder(env, 'paid', order, 'https://taro.pinda.kr');
  assert.equal(out.ok, true);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /타로핀다/);
  assert.match(sent[0].subject, /9,900원/);
  assert.match(sent[0].subject, /3장 상세 풀이/);
  assert.match(sent[0].text, new RegExp(order.id));
  assert.match(sent[0].text, /https:\/\/taro\.pinda\.kr\/admin/);
  assert.deepEqual(logs(env), [{ kind: 'paid', order_id: order.id, ok: 1, error: null }]);
});

test('환불 알림 제목', async () => {
  const sent = [];
  const env = makeEnv({ ...MAIL, NOTIFY_MAIL: { send: async (m) => { sent.push(m); } } });
  await notifyOrder(env, 'refund', order, 'https://taro.pinda.kr');
  assert.match(sent[0].subject, /환불/);
});

test('보내다 실패해도 던지지 않고 기록한다', async () => {
  const env = makeEnv({ ...MAIL, NOTIFY_MAIL: { send: async () => { const e = new Error('nope'); e.code = 'E_X'; throw e; } } });
  const out = await sendNotify(env, { subject: 's', text: 't' }, { kind: 'paid', orderId: 'o1' });
  assert.equal(out.ok, false);
  assert.equal(logs(env)[0].ok, 0);
  assert.match(logs(env)[0].error, /^E_X/);
});

test('주소 설정이 없으면 보내지 않고 기록한다', async () => {
  let called = 0;
  const env = makeEnv({ NOTIFY_MAIL: { send: async () => { called++; } } });
  const out = await sendNotify(env, { subject: 's', text: 't' }, {});
  assert.equal(out.ok, false);
  assert.equal(called, 0);
  assert.match(logs(env)[0].error, /^no_address/);
});

test('테스트 주문은 보내지 않는다', async () => {
  let called = 0;
  const env = makeEnv({ ...MAIL, NOTIFY_MAIL: { send: async () => { called++; } } });
  const out = await notifyOrder(env, 'paid', { ...order, test: true }, 'https://taro.pinda.kr');
  assert.equal(out, null);
  assert.equal(called, 0);
});
