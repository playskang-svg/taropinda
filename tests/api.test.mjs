import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../public/js/taro/api.js';

test('뽑기 요청이 응답 없이 멈추면 시간 제한으로 실패해 로컬 섞기로 넘어감', async (t) => {
  const orig = globalThis.fetch;
  t.after(() => { globalThis.fetch = orig; });
  globalThis.fetch = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  const api = createApi({ timeoutMs: 30 });
  const t0 = Date.now();
  await assert.rejects(api.start('love', ''));
  assert.ok(Date.now() - t0 < 1000);
});

test('주문은 {drawId} 몸통으로 /api/order 에, mockpay 는 열쇠를 붙여', async (t) => {
  const orig = globalThis.fetch, calls = [];
  t.after(() => { globalThis.fetch = orig; });
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response('{"id":"T1","key":"k1","url":"/reading/T1?k=k1"}', { status: 201 }); };
  const api = createApi({ timeoutMs: 1000, search: '?test=tk' });
  const j = await api.order('Dabc');
  assert.equal(j.id, 'T1');
  assert.equal(calls[0].url, '/api/order?test=tk');
  assert.deepEqual(JSON.parse(calls[0].init.body), { drawId: 'Dabc' });
  await api.mockpay('T1', 'k/1');
  assert.equal(calls[1].url, '/api/order/T1/mockpay?k=k%2F1');
});

test('주문 실패는 서버 오류 문구로 던진다', async (t) => {
  const orig = globalThis.fetch;
  t.after(() => { globalThis.fetch = orig; });
  globalThis.fetch = async () => new Response('{"error":"결제를 잠시 준비하고 있어요."}', { status: 503 });
  await assert.rejects(createApi().order('D1'), /결제를 잠시 준비하고 있어요/);
});
