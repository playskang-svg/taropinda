// 상황·질문 칩이 고민 칸을 채우는 규칙: 칩이 넣은 글만 바꾸고, 사람이 적은 말은 지우지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeAsk } from '../public/js/taro/ritual-msg.js';

const A = '마음에 둔 사람이 있어요.';
const AQ = `${A} 그 사람은 저를 어떻게 생각할까요?`;
const AR = `${A} 고백하면 잘 될까요?`;

test('빈 칸에는 칩 글만 들어간다', () => {
  assert.equal(composeAsk('', '', A), A);
  assert.equal(composeAsk('   ', '', A), A);
  assert.equal(composeAsk(null, '', A), A);
});

test('상황 다음 질문을 고르면 칩 글이 이어진다', () => {
  assert.equal(composeAsk(A, A, AQ), AQ);
});

test('다른 질문으로 바꾸면 칩 글만 바뀌고 덧붙인 말은 남는다', () => {
  assert.equal(composeAsk(`${AQ}\n헤어진 지 석 달 됐어요`, AQ, AR), `${AR}\n헤어진 지 석 달 됐어요`);
  assert.equal(composeAsk(`${AQ} 같은 회사 선배예요`, AQ, AR), `${AR}\n같은 회사 선배예요`);
});

test('먼저 적은 말이 있으면 지우지 않고 칩 글을 앞에 둔다', () => {
  assert.equal(composeAsk('같은 회사 선배예요', '', AQ), `${AQ}\n같은 회사 선배예요`);
});

test('주제를 바꾸면(칩 글을 비우면) 칩 글만 빠지고 사람이 적은 말은 남는다', () => {
  assert.equal(composeAsk(`${AQ}\n같은 회사 선배예요`, AQ, ''), '같은 회사 선배예요');
  assert.equal(composeAsk(AQ, AQ, ''), '');
});

test('칩 글을 사람이 고쳤으면 그 글은 사람이 적은 말로 지킨다', () => {
  const edited = '마음에 둔 선배가 있어요. 그 사람은 저를 어떻게 생각할까요?';
  assert.equal(composeAsk(edited, AQ, AR), `${AR}\n${edited}`);
});

test('글자 단위로 500자까지만 넣는다', () => {
  assert.equal([...composeAsk('', '', '가'.repeat(600))].length, 500);
  const v = composeAsk('😀'.repeat(499), '', A);
  assert.equal([...v].length, 500);
  assert.ok(v.startsWith(A));
});
