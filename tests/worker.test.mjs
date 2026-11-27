import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { makeEnv } from './helpers/d1.mjs';

const call = (url, init, env = makeEnv()) => worker.fetch(new Request(url, init), env, { waitUntil() {} });

test('http는 https로 301', async () => {
  const r = await call('http://taro.pinda.kr/x');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://taro.pinda.kr/x');
});

test('결제 통보는 http여도 301 하지 않는다', async () => {
  const r = await call('http://taro.pinda.kr/api/pay/feedback', { method: 'POST', body: '' });
  assert.notEqual(r.status, 301);
});

test('다른 호스트는 정식 주소로 301', async () => {
  const r = await call('https://other.example/x?y=1');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://taro.pinda.kr/x?y=1');
});

test('/api/health', async () => {
  const r = await call('https://taro.pinda.kr/api/health');
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, name: '타로핀다' });
});

test('나머지는 정적 파일', async () => {
  const r = await call('https://taro.pinda.kr/');
  assert.equal(await r.text(), 'asset');
});

test('localhost도 정식 호스트로 받는다', async () => {
  const r = await call('http://localhost:8798/api/health');
  assert.equal(r.status, 200);
});

test('schema.sql 여섯 표', () => {
  const env = makeEnv();
  const names = env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
  assert.deepEqual(names, ['draws', 'login_log', 'notify_log', 'orders', 'traffic_daily', 'users']);
});
