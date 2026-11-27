import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { safeReturn } from '../src/auth.js';
import { sign } from '../src/session.js';
import { makeEnv } from './helpers/d1.mjs';

const ORIGIN = 'https://taro.pinda.kr';
const keys = { KAKAO_REST_API_KEY: 'kk', GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gs' };
const call = (path, init = {}, env = makeEnv(keys)) => worker.fetch(new Request(ORIGIN + path, init), env, { waitUntil() {} });

// 카카오 토큰·프로필 응답을 흉내 낸다
function fakeKakao(t) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('https://kauth.kakao.com/oauth/token')) return Response.json({ access_token: 'at' });
    if (String(url).startsWith('https://kapi.kakao.com/v2/user/me')) return Response.json({ id: 123, kakao_account: { profile: { nickname: '별이' } } });
    return real(url);
  };
  t.after(() => { globalThis.fetch = real; });
}

test('safeReturn은 다른 사이트로 못 보낸다', () => {
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil', '\\evil', '', undefined, null]) assert.equal(safeReturn(bad), '/');
  assert.equal(safeReturn('/reading?x=1'), '/reading?x=1');
});

test('카카오 시작은 정식 콜백 주소로 보낸다', async () => {
  const r = await call('/api/auth/kakao/start?returnTo=/reading');
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get('location'));
  assert.equal(loc.origin + loc.pathname, 'https://kauth.kakao.com/oauth/authorize');
  assert.equal(loc.searchParams.get('redirect_uri'), `${ORIGIN}/api/auth/kakao/callback`);
  assert.equal(loc.searchParams.get('client_id'), 'kk');
});

test('구글 시작', async () => {
  const r = await call('/api/auth/google/start');
  assert.match(r.headers.get('location'), /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);
});

test('콜백: 사용자·로그인 기록·세션 쿠키·returnTo', async (t) => {
  fakeKakao(t);
  const env = makeEnv(keys);
  const state = sign('test-secret', { r: '/reading', exp: Date.now() + 60_000 });
  const r = await call(`/api/auth/kakao/callback?code=c&state=${encodeURIComponent(state)}`, {}, env);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/reading');
  assert.match(r.headers.get('set-cookie'), /^tp_sess=/);
  assert.equal(env.DB.raw.prepare('SELECT count(*) n FROM users').get().n, 1);
  assert.equal(env.DB.raw.prepare('SELECT count(*) n FROM login_log').get().n, 1);

  // 같은 카카오 계정으로 다시 로그인하면 사용자는 그대로 1명
  await call(`/api/auth/kakao/callback?code=c&state=${encodeURIComponent(state)}`, {}, env);
  assert.equal(env.DB.raw.prepare('SELECT count(*) n FROM users').get().n, 1);

  // 쿠키로 /api/auth/me
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const me = await (await call('/api/auth/me', { headers: { cookie } }, env)).json();
  assert.equal(me.user.name, '별이');
  assert.equal(me.user.provider, 'kakao');
});

test('변조된 state는 실패 주소로', async (t) => {
  fakeKakao(t);
  const r = await call('/api/auth/kakao/callback?code=c&state=bad.sig');
  assert.equal(r.headers.get('location'), '/?login=fail');
});

test('SESSION_SECRET이 없으면 500', async () => {
  const r = await call('/api/auth/kakao/start', {}, makeEnv({ ...keys, SESSION_SECRET: '' }));
  assert.equal(r.status, 500);
});

test('키가 없는 제공자는 실패 주소로', async () => {
  const r = await call('/api/auth/google/start', {}, makeEnv({ KAKAO_REST_API_KEY: 'kk' }));
  assert.equal(r.headers.get('location'), '/?login=fail');
});

test('비로그인 me와 로그아웃', async () => {
  assert.deepEqual(await (await call('/api/auth/me')).json(), { user: null, payEnabled: false, owner: false });
  const r = await call('/api/auth/logout', { method: 'POST' });
  assert.match(r.headers.get('set-cookie'), /^tp_sess=; .*Max-Age=0/);
});

test('최종 검토 2: 탭·줄바꿈·공백으로 시작하는 returnTo도 막는다', () => {
  for (const bad of ['/\t/evil.com', '/\n/evil.com', '/\r/evil.com', '/ /evil.com', '/\/evil.com']) {
    assert.equal(safeReturn(bad), '/', JSON.stringify(bad));
  }
  assert.equal(safeReturn('/reading/T1?k=a b'), '/reading/T1?k=a b');
});

test('최종 검토 3: 깨진 쿠키가 있어도 500이 아니다', async () => {
  const r = await call('/api/auth/me', { headers: { cookie: 'other=%E0%A4%A; tp_sess=x' } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { user: null, payEnabled: false, owner: false });
});

test('운영자 쿠키가 있으면 /api/auth/me 의 owner 가 true', async () => {
  const { sign } = await import('../src/session.js');
  const cookie = 'tp_owner=' + encodeURIComponent(sign('test-secret', { owner: true }));
  const me = await (await call('/api/auth/me', { headers: { cookie } })).json();
  assert.equal(me.owner, true);
});
