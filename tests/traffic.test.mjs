import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { sourceOf, pageOf } from '../src/traffic.js';
import { sign } from '../src/session.js';
import { makeEnv } from './helpers/d1.mjs';

const H = 'taro.pinda.kr';

test('출처 분류(사주 tools/test-traffic.mjs 사례)', () => {
  assert.equal(sourceOf({ r: 'https://m.search.naver.com/search.naver?query=x', host: H }), 'naver');
  assert.equal(sourceOf({ r: 'https://www.google.co.kr/', host: H }), 'google');
  assert.equal(sourceOf({ r: 'https://l.threads.com/?u=x', host: H }), 'threads');
  assert.equal(sourceOf({ r: 'https://talk.kakao.com/x', host: H }), 'daum');
  assert.equal(sourceOf({ r: '', host: H }), 'direct');
  assert.equal(sourceOf({ r: 'https://taro.pinda.kr/t', host: H }), 'internal');
  assert.equal(sourceOf({ r: 'https://saju.pinda.kr/', host: H }), 'pinda');
  assert.equal(sourceOf({ r: 'https://www.example.com/a', host: H }), 'ref:example.com');
  assert.equal(sourceOf({ r: 'https://www.google.com/', s: 'Share', host: H }), 'share');
  assert.equal(sourceOf({ s: '<script>', host: H }), 'script');
});

test('첫 페이지 묶기', () => {
  assert.equal(pageOf('/reading/abc?k=1'), '/reading');
  assert.equal(pageOf('/card/the-fool/'), '/card/the-fool');
  assert.equal(pageOf(''), '/');
});

const hit = (env, headers = {}) => worker.fetch(new Request('https://taro.pinda.kr/api/hit', {
  method: 'POST', headers: { 'user-agent': 'Mozilla/5.0', ...headers }, body: JSON.stringify({ r: '', p: '/' }),
}), env, { waitUntil() {} });
const rows = (env) => env.DB.raw.prepare('SELECT n FROM traffic_daily').all();

test('일반 방문은 기록, 같은 날 두 번이면 n=2', async () => {
  const env = makeEnv();
  assert.equal((await hit(env)).status, 204);
  await hit(env);
  assert.deepEqual(rows(env).map(r => r.n), [2]);
});

test('봇은 기록하지 않는다', async () => {
  const env = makeEnv();
  assert.equal((await hit(env, { 'user-agent': 'Googlebot/2.1' })).status, 204);
  assert.equal(rows(env).length, 0);
});

test('운영자 쿠키가 있으면 기록하지 않는다', async () => {
  const env = makeEnv();
  const owner = sign('test-secret', { owner: 1, exp: Date.now() + 60_000 });
  await hit(env, { cookie: `tp_owner=${encodeURIComponent(owner)}` });
  assert.equal(rows(env).length, 0);
});

test('개발 계정으로 로그인한 방문도 기록하지 않는다', async () => {
  const env = makeEnv({ DEV_USER_IDS: 'dev1' });
  env.DB.raw.prepare("INSERT INTO users (id, provider, provider_id, data) VALUES ('dev1','kakao','9','{\"id\":\"dev1\"}')").run();
  const sess = sign('test-secret', { uid: 'dev1', exp: Date.now() + 60_000 });
  await hit(env, { cookie: `tp_sess=${encodeURIComponent(sess)}` });
  assert.equal(rows(env).length, 0);
});

test('본문이 깨져도 204', async () => {
  const env = makeEnv();
  const r = await worker.fetch(new Request('https://taro.pinda.kr/api/hit', { method: 'POST', body: 'not json' }), env, { waitUntil() {} });
  assert.equal(r.status, 204);
});
