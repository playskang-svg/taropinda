import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa } from '../public/js/taro/josa.js';

test('받침에 따라 조사를 고름', () => {
  assert.equal(josa('바보', '이/가'), '바보가');
  assert.equal(josa('탑', '이/가'), '탑이');
  assert.equal(josa('컵 에이스', '은/는'), '컵 에이스는');
  assert.equal(josa('별', '과/와'), '별과');
  assert.equal(josa('세계', '을/를'), '세계를');
});

test('ㄹ 받침은 로', () => {
  assert.equal(josa('달', '으로/로'), '달로');
  assert.equal(josa('탑', '으로/로'), '탑으로');
  assert.equal(josa('바보', '으로/로'), '바보로');
});

test('숫자는 한국어 읽기로 받침을 정함', () => {
  assert.equal(josa('펜타클 7', '을/를'), '펜타클 7을');   // 칠
  assert.equal(josa('완드 2', '이/가'), '완드 2가');       // 이
  assert.equal(josa('소드 10', '은/는'), '소드 10은');     // 십
  assert.equal(josa('컵 4', '으로/로'), '컵 4로');         // 사
  assert.equal(josa('컵 8', '으로/로'), '컵 8로');         // 팔(ㄹ)
});
