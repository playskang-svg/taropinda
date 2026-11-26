import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { makeEnv } from './helpers/d1.mjs';

const O = 'https://taro.pinda.kr';
let ipN = 0;
const newIp = () => `10.0.0.${++ipN}`;   // 시도 제한이 테스트끼리 섞이지 않게
const run = (env, path, init = {}) => worker.fetch(new Request(O + path, init), env, { waitUntil() {} });
const login = (env, password, ip) => run(env, '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ password }) });
const cookieOf = (r) => r.headers.getSetCookie().map(s => s.split(';')[0]).join('; ');

test('ADMIN_PASSWORD가 없으면 관리자 주소는 모두 404', async () => {
  const env = makeEnv();
  assert.equal((await run(env, '/admin')).status, 404);
  assert.equal((await run(env, '/admin.html')).status, 404);
  assert.equal((await login(env, 'x', newIp())).status, 404);
  assert.equal((await run(env, '/api/admin/stats')).status, 404);
});

test('비밀번호: 틀리면 401, 맞으면 관리자·운영자 쿠키', async () => {
  const env = makeEnv({ ADMIN_PASSWORD: 'pw' });
  const ip = newIp();
  assert.equal((await login(env, 'nope', ip)).status, 401);
  const r = await login(env, 'pw', ip);
  assert.equal(r.status, 200);
  const sc = r.headers.getSetCookie().join('\n');
  assert.match(sc, /tp_admin=/);
  assert.match(sc, /tp_owner=/);
});

test('같은 IP 10분에 10번 넘게 시도하면 429', async () => {
  const env = makeEnv({ ADMIN_PASSWORD: 'pw' });
  const ip = newIp();
  for (let i = 0; i < 10; i++) assert.equal((await login(env, 'nope', ip)).status, 401);
  assert.equal((await login(env, 'pw', ip)).status, 429);
  assert.equal((await login(env, 'pw', newIp())).status, 200);
});

test('관리자 쿠키 없이 stats는 401, 화면은 열린다', async () => {
  const env = makeEnv({ ADMIN_PASSWORD: 'pw' });
  assert.equal((await run(env, '/api/admin/stats')).status, 401);
  assert.equal(await (await run(env, '/admin')).text(), 'asset');
});

test('stats: 테스트 주문은 합계에서 빼고 최근 목록엔 보인다', async () => {
  const env = makeEnv({ ADMIN_PASSWORD: 'pw' });
  const now = new Date().toISOString();
  const ins = env.DB.raw.prepare('INSERT INTO orders (id, plan_id, state, price, test, created_at, paid_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  ins.run('T1', 't3', 'paid', 9900, 0, now, now, '{}');
  ins.run('T2', 't5', 'paid', 14900, 1, now, now, '{}');
  ins.run('T3', 't3', 'pending', 9900, 0, now, null, '{}');
  env.DB.raw.prepare("INSERT INTO login_log (user_id, provider, name, at) VALUES ('u1','kakao','별이',?)").run(now);
  const cookie = cookieOf(await login(env, 'pw', newIp()));
  const s = await (await run(env, '/api/admin/stats', { headers: { cookie } })).json();
  assert.deepEqual(s.orders.today, { count: 1, sum: 9900 });
  assert.deepEqual(s.orders.d7, { count: 1, sum: 9900 });
  assert.equal(s.orders.recent.length, 3);
  assert.equal(s.orders.recent.find(o => o.id === 'T2').test, 1);
  assert.equal(s.logins[0].name, '별이');
  assert.ok(Array.isArray(s.traffic.bySrc));
});

test('로그아웃은 관리자 쿠키를 지운다', async () => {
  const env = makeEnv({ ADMIN_PASSWORD: 'pw' });
  const r = await run(env, '/api/admin/logout', { method: 'POST' });
  assert.match(r.headers.getSetCookie().join('\n'), /tp_admin=; .*Max-Age=0/);
});
