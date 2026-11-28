import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payFor } from '../public/js/taro/pay-client.js';

const fakeApi = () => { const calls = []; return { calls, mockpay: async (id, key) => { calls.push([id, key]); return { state: 'paid' }; } }; };
// 휴대폰은 탭한 순간이 아니면 새 창을 막는다: 주문을 기다리기 전에 빈 결제창을 먼저 연다
const fakeOpen = () => { const w = { opened: false, closed: false, close() { w.closed = true; } }; return { w, open: () => { w.opened = true; return w; } }; };

test('결제창은 주문을 기다리기 전에 연다', async () => {
  const { w, open } = fakeOpen(), went = [];
  let openedFirst = null;
  const p = payFor(async () => { openedFirst = w.opened; return { id: 'T9', key: 'k', url: '/r', pay: { userid: 'u' } }; }, { api: fakeApi(), genre: 'love', go: u => went.push(u), open, loadPayApp: async () => {}, openPayApp: () => {} , wait: 0 });
  assert.equal(w.opened, true);
  await p;
  assert.equal(openedFirst, true);
  assert.equal(w.closed, false);
});

test('이미 결제된 뽑기는 결제창을 닫고 풀이로', async () => {
  const api = fakeApi(), went = [], { w, open } = fakeOpen();
  await payFor(async () => ({ id: 'T1', key: 'k', url: '/reading/T1?k=k', paid: true }), { api, genre: 'love', go: u => went.push(u), open });
  assert.deepEqual(went, ['/reading/T1?k=k']);
  assert.equal(api.calls.length, 0);
  assert.equal(w.closed, true);
});

test('테스트 주문은 결제창을 닫고 가짜 결제 뒤 풀이로', async () => {
  const api = fakeApi(), went = [], { w, open } = fakeOpen();
  await payFor(async () => ({ id: 'T2', key: 'k2', url: '/reading/T2?k=k2', test: true }), { api, genre: 'love', go: u => went.push(u), open });
  assert.deepEqual(api.calls, [['T2', 'k2']]);
  assert.deepEqual(went, ['/reading/T2?k=k2']);
  assert.equal(w.closed, true);
});

test('주문이 실패하거나 결제창 값이 없으면 결제창을 닫고 던진다', async () => {
  const { w, open } = fakeOpen();
  await assert.rejects(payFor(async () => { throw new Error('결제를 잠시 준비하고 있어요.'); }, { api: fakeApi(), genre: 'love', go() {}, open }), /준비/);
  assert.equal(w.closed, true);
  const b = fakeOpen();
  await assert.rejects(payFor(async () => ({ id: 'T3', key: 'k', url: '/x', test: false }), { api: fakeApi(), genre: 'love', go() {}, open: b.open }), /결제창/);
  assert.equal(b.w.closed, true);
});
