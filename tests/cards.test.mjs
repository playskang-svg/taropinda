import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, SUITS, cardById } from '../public/js/taro/cards.js';

test('78장, id 중복 없음', () => {
  assert.equal(CARDS.length, 78);
  assert.equal(new Set(CARDS.map(c => c.id)).size, 78);
});

test('메이저 22, 수트별 14', () => {
  assert.equal(CARDS.filter(c => c.arcana === 'major').length, 22);
  for (const s of Object.keys(SUITS)) assert.equal(CARDS.filter(c => c.suit === s).length, 14);
});

test('이름', () => {
  assert.equal(cardById('m00-fool').ko, '바보');
  assert.equal(cardById('m10-wheel').ko, '운명의 수레바퀴');
  assert.equal(cardById('m21-world').ko, '세계');
  assert.equal(cardById('cups-01').ko, '컵 에이스');
  assert.equal(cardById('wands-07').ko, '완드 7');
  assert.equal(cardById('swords-11').ko, '소드 시종');
  assert.equal(cardById('pentacles-14').ko, '펜타클 왕');
});
