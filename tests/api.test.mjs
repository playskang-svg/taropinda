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
