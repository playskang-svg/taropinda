import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookNav } from '../public/js/taro/book.js';

test('처음에서 prev 는 그대로 0', () => {
  const n = bookNav(7);
  assert.equal(n.index, 0);
  assert.equal(n.prev(), 0);
  assert.equal(n.index, 0);
});

test('끝에서 next 는 끝에 멈춘다', () => {
  const n = bookNav(3);
  assert.equal(n.next(), 1);
  assert.equal(n.next(), 2);
  assert.equal(n.next(), 2);
  assert.equal(n.index, 2);
});

test('go 는 범위 밖·정수 아님을 무시한다', () => {
  const n = bookNav(5);
  assert.equal(n.go(3), 3);
  assert.equal(n.go(9), 3);
  assert.equal(n.go(-1), 3);
  assert.equal(n.go(1.5), 3);
  assert.equal(n.go(0), 0);
});

test('장이 없으면 0 에 머문다', () => {
  const n = bookNav(0);
  assert.equal(n.next(), 0);
  assert.equal(n.go(0), 0);
});
