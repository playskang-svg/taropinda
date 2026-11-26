import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sign, verify, readCookies, setCookie } from '../src/session.js';

const later = () => Date.now() + 60_000;

test('서명한 값은 같은 secret으로 다시 읽힌다', () => {
  const o = verify('s', sign('s', { a: 1, exp: later() }));
  assert.equal(o.a, 1);
});

test('변조·만료·다른 secret은 null', () => {
  const t = sign('s', { a: 1, exp: later() });
  const bad = t.slice(0, -1) + (t.at(-1) === 'A' ? 'B' : 'A');
  assert.equal(verify('s', bad), null);
  assert.equal(verify('s', sign('s', { a: 1, exp: Date.now() - 1 })), null);
  assert.equal(verify('other', t), null);
  assert.equal(verify('s', 'garbage'), null);
  assert.equal(verify('s', undefined), null);
});

test('쿠키 읽기·쓰기', () => {
  const req = new Request('https://x/', { headers: { cookie: 'a=1; tp_sess=x%3Dy' } });
  assert.deepEqual(readCookies(req), { a: '1', tp_sess: 'x=y' });
  const c = setCookie('tp_sess', 'v', 60, true);
  assert.match(c, /^tp_sess=v; Path=\/; HttpOnly; SameSite=Lax; Max-Age=60; Secure$/);
  assert.doesNotMatch(setCookie('a', 'b', 1, false), /Secure/);
});

test('최종 검토 3: 글자 수는 같고 바이트 수가 다른 서명도 null(던지지 않음)', () => {
  const t = sign('s', { a: 1, exp: Date.now() + 60_000 });
  const [p, s] = t.split('.');
  assert.equal(verify('s', `${p}.${'가'.repeat(s.length)}`), null);
});
