import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { makeEnv } from './helpers/d1.mjs';
import { TEACHERS, teacherById } from '../public/js/taro/teachers.js';
import { renderTeacherPage } from '../src/pages/teacher.js';

const call = (url, env = makeEnv()) => worker.fetch(new Request(url), env, { waitUntil() {} });

test('/t 목록에 8명 이름과 링크', async () => {
  const r = await call('https://taro.pinda.kr/t');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  const h = await r.text();
  for (const t of TEACHERS) {
    assert.ok(h.includes(t.name), t.id);
    assert.ok(h.includes(`href="/t/${t.id}"`), t.id);
  }
  assert.ok(!h.includes('가상 인물'));
});

test('/t/luna 상세: 이름·경력·추천 질문 4개·가격·FAQ JSON-LD', async () => {
  const r = await call('https://taro.pinda.kr/t/luna');
  assert.equal(r.status, 200);
  const h = await r.text(), t = teacherById('luna');
  assert.ok(h.includes('루나'));
  assert.ok(h.includes('AI 타로 선생님'));
  for (const c of t.career) assert.ok(h.includes(c));
  for (const q of t.questions) assert.ok(h.includes(q), q);
  assert.ok(h.includes('9,900원'));
  assert.ok(h.includes('href="/?genre=love&amp;q='));
  assert.ok(h.includes('<link rel="canonical" href="https://taro.pinda.kr/t/luna">'));
  const ld = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld['@type'], 'FAQPage');
  assert.equal(ld.mainEntity.length, t.faq.length);
  assert.ok(!h.includes('가상 인물'));
  assert.ok(!h.includes('재미와 참고용'));
});

test('무료 장르 선생님은 "무료"', async () => {
  const h = await (await call('https://taro.pinda.kr/t/byeori')).text();
  assert.ok(h.includes('무료'));
});

test('없는 선생님 404', async () => {
  const r = await call('https://taro.pinda.kr/t/nobody');
  assert.equal(r.status, 404);
});

test('사진 파일이 없으면 img 도 글자 대체도 없다', () => {
  const h = renderTeacherPage(teacherById('luna'), { photo: false });
  assert.ok(!h.includes('/img/teachers/luna.webp'));
  assert.ok(renderTeacherPage(teacherById('luna'), { photo: true }).includes('src="/img/teachers/luna.webp"'));
});

test('hello 가 false 면 인사 듣기 버튼 없음, true 면 있음', () => {
  const t = teacherById('luna');
  assert.ok(!renderTeacherPage({ ...t, hello: false }, { photo: true }).includes('인사 듣기'));
  const h = renderTeacherPage({ ...t, hello: true }, { photo: true });
  assert.ok(h.includes('인사 듣기'));
  assert.ok(h.includes('/audio/teachers/luna-hello.mp3'));
});

test('모든 문자열을 escape 한다', () => {
  const bad = '<script>alert(1)</script>';
  const t = { ...teacherById('luna'), name: bad, title: bad, concept: bad, career: [bad, bad], questions: [bad, 'b', 'c', 'd'], moments: [bad, 'b', 'c'], faq: [[bad, bad]] };
  const h = renderTeacherPage(t, { photo: false });
  // JSON-LD 안에서도 </script> 로 끊기지 않아야 한다
  assert.ok(!h.includes('<script>alert'));
  assert.ok(h.includes('&lt;script&gt;'));
});
