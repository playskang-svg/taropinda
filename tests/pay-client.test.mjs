import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPayment } from '../public/js/taro/pay-client.js';

const fakeApi = () => { const calls = []; return { calls, mockpay: async (id, key) => { calls.push([id, key]); return { state: 'paid' }; } }; };

test('이미 결제된 뽑기는 결제 없이 풀이로', async () => {
  const api = fakeApi(), went = [];
  await openPayment({ id: 'T1', key: 'k', url: '/reading/T1?k=k', paid: true }, { api, genre: 'love', go: u => went.push(u) });
  assert.deepEqual(went, ['/reading/T1?k=k']);
  assert.equal(api.calls.length, 0);
});

test('테스트 주문은 가짜 결제 뒤 풀이로', async () => {
  const api = fakeApi(), went = [];
  await openPayment({ id: 'T2', key: 'k2', url: '/reading/T2?k=k2', test: true }, { api, genre: 'love', go: u => went.push(u) });
  assert.deepEqual(api.calls, [['T2', 'k2']]);
  assert.deepEqual(went, ['/reading/T2?k=k2']);
});

test('결제창 값이 없으면 던진다', async () => {
  await assert.rejects(openPayment({ id: 'T3', key: 'k', url: '/x', test: false }, { api: fakeApi(), genre: 'love', go() {} }), /결제창/);
});
