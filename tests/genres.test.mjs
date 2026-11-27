import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENRES, genreById, ROLES } from '../public/js/taro/genres.js';

const labels = id => genreById(id).spread.map(r => ROLES[r].label);

test('장르 9개, 순서 고정', () => {
  assert.deepEqual(GENRES.map(g => g.id), ['today', 'yesno', 'love', 'reunion', 'gunghap', 'money', 'career', 'exam', 'life']);
});

test('장르별 자리 이름', () => {
  assert.deepEqual(labels('love'), ['과거', '현재', '미래']);
  assert.deepEqual(labels('reunion'), ['그 사람 마음', '내 마음', '걸림돌', '다가올 일', '조언']);
  assert.deepEqual(labels('gunghap'), ['나', '상대', '관계', '흐름', '조언']);
  assert.deepEqual(labels('money'), ['지금 돈 흐름', '새는 곳', '들어올 기회']);
  assert.deepEqual(labels('career'), ['지금 자리', '떠나면', '남으면']);
  assert.deepEqual(labels('exam'), ['준비 상태', '변수', '결과']);
  assert.deepEqual(labels('life'), ['현재', '장애물', '목표', '근본', '과거', '가까운 미래', '나', '주변', '희망과 두려움', '결과']);
  assert.equal(genreById('today').spread.length, 1);
  assert.equal(genreById('yesno').spread.length, 1);
});

test('문장 장르 8개 모두 쓰임', () => {
  assert.deepEqual(new Set(GENRES.map(g => g.content)), new Set(['general', 'love', 'reunion', 'gunghap', 'money', 'career', 'exam', 'life']));
  assert.equal(genreById('yesno').content, 'general');
});

test('상품 연결', () => {
  assert.equal(genreById('love').planId, 't3');
  assert.equal(genreById('reunion').planId, 't5');
  assert.equal(genreById('life').planId, 'celtic');
  assert.equal(genreById('today').planId, null);
});

test('모든 자리 id가 ROLES에 있고 선생님 이름이 있음', () => {
  for (const g of GENRES) {
    for (const r of g.spread) assert.ok(ROLES[r], `${g.id}:${r}`);
    assert.ok(g.teacher && g.label, g.id);
  }
  assert.equal(genreById('nope'), undefined);
});
