import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { sign } from '../src/session.js';
import { orderKey } from '../src/orders.js';
import { BRAND } from '../src/brand.js';
import { makeEnv } from './helpers/d1.mjs';

const SECRET = 'test-secret';
const userCookie = uid => `${BRAND.cookies.session}=${encodeURIComponent(sign(SECRET, { uid, exp: Date.now() + 60_000 }))}`;
const ownerCookie = `${BRAND.cookies.owner}=${encodeURIComponent(sign(SECRET, { owner: true }))}`;

function setup() {
  const env = makeEnv();
  const db = env.DB.raw;
  for (const u of ['u1', 'u2']) db.prepare("INSERT INTO users (id, provider, provider_id, data) VALUES (?, 'kakao', ?, ?)").run(u, u, JSON.stringify({ id: u }));
  db.prepare("INSERT INTO draws (id, genre, deck, picks, question, user_id, created_at, data) VALUES ('D1', 'love', 'night-gold', '[]', '', 'u1', '2026-11-28T00:00:00Z', '{}')").run();
  const add = (id, user, state, test = 0) => db.prepare('INSERT INTO orders (id, plan_id, state, price, user_id, test, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, 't3', state, 9900, user, test, '2026-11-28T01:00:00Z', JSON.stringify({ drawId: 'D1', question: '<b>q</b>' }));
  add('T' + 'a'.repeat(21), 'u1', 'paid');
  add('T' + 'b'.repeat(21), 'u1', 'pending');
  add('T' + 'c'.repeat(21), 'u2', 'paid');
  add('T' + 'd'.repeat(21), 'u1', 'paid', 1);
  const get = (cookie = '') => worker.fetch(new Request('https://taro.pinda.kr/my', { headers: { cookie } }), env, { waitUntil() {} });
  return { get };
}

test('로그인 사용자: 내 결제된 주문만, 열쇠 붙은 다시 보기 링크', async () => {
  const { get } = setup();
  const r = await get(userCookie('u1'));
  assert.equal(r.status, 200);
  const h = await r.text();
  const a = 'T' + 'a'.repeat(21);
  assert.ok(h.includes(`href="/reading/${a}?k=${orderKey(SECRET, a)}"`));
  assert.ok(h.includes('루나'));
  assert.ok(h.includes('연애'));
  assert.ok(!h.includes('T' + 'b'.repeat(21)), '결제 안 된 주문');
  assert.ok(!h.includes('T' + 'c'.repeat(21)), '남의 주문');
  assert.ok(!h.includes('T' + 'd'.repeat(21)), '테스트 주문은 운영자에게만');
  assert.ok(h.includes('name="robots" content="noindex"'));
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('운영자에게는 테스트 주문도 보인다', async () => {
  const { get } = setup();
  const h = await (await get(`${userCookie('u1')}; ${ownerCookie}`)).text();
  assert.ok(h.includes('T' + 'd'.repeat(21)));
});

test('비로그인: 로그인 버튼과 이 기기 기록 자리', async () => {
  const { get } = setup();
  const h = await (await get()).text();
  assert.ok(h.includes('/api/auth/kakao/start?returnTo=%2Fmy'));
  assert.ok(h.includes('data-local-orders'));
  assert.ok(h.includes('/js/taro/my-client.js'));
  assert.ok(!h.includes('/reading/T'));
});
