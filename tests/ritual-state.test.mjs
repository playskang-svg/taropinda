import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRitual, reduce, pickedCards } from '../public/js/taro/ritual-state.js';
import { makeDraw, seeded } from '../public/js/taro/draw.js';

const r0 = createRitual({ need: 3, draw: makeDraw(seeded(1)) });
const go = (s, ...as) => as.reduce(reduce, s);
const ready = () => go(r0, { type: 'shuffle' }, { type: 'spread' });

test('흐름', () => {
  assert.equal(r0.phase, 'idle');
  let s = go(ready(), { type: 'pick', index: 5 }, { type: 'pick', index: 9 }, { type: 'pick', index: 40 });
  assert.equal(s.phase, 'reveal');
  assert.deepEqual(s.flipped, [false, false, false]);
  s = go(s, { type: 'flip', slot: 0 }, { type: 'flip', slot: 2 });
  assert.equal(s.phase, 'reveal');
  s = reduce(s, { type: 'flip', slot: 1 });
  assert.equal(s.phase, 'done');
});

test('pick 중복 무시', () => {
  const s = go(ready(), { type: 'pick', index: 5 }, { type: 'pick', index: 5 });
  assert.deepEqual(s.picked, [5]);
});

test('펼치기 전 pick 무시', () => assert.deepEqual(go(r0, { type: 'pick', index: 1 }).picked, []));

test('need 초과 무시', () => {
  const s = go(createRitual({ need: 1, draw: r0.draw }), { type: 'shuffle' }, { type: 'spread' },
    { type: 'pick', index: 1 }, { type: 'pick', index: 2 });
  assert.deepEqual(s.picked, [1]);
});

test('unpick은 picking 중에만', () => {
  const s = go(ready(), { type: 'pick', index: 1 }, { type: 'pick', index: 2 }, { type: 'unpick', slot: 0 });
  assert.deepEqual(s.picked, [2]);
});

test('순서 밖 액션은 상태를 그대로 둔다', () => {
  assert.equal(reduce(r0, { type: 'spread' }), r0);
  assert.equal(reduce(r0, { type: 'flip', slot: 0 }), r0);
});

test('reduce는 원래 상태를 바꾸지 않는다', () => {
  const s = ready(); reduce(s, { type: 'pick', index: 3 });
  assert.deepEqual(s.picked, []);
});

test('pickedCards는 draw 순서의 카드', () => {
  const s = go(ready(), { type: 'pick', index: 5 }, { type: 'pick', index: 9 }, { type: 'pick', index: 40 });
  const pc = pickedCards(s);
  assert.deepEqual(pc[0], { slot: 0, ...r0.draw.order[5] });
  assert.equal(pc[2].id, r0.draw.order[40].id);
});

test('주제를 고르기 전(장 수 0)에는 섞지 않는다', () => {
  const s = createRitual({ need: 0, draw: makeDraw(seeded(1)) });
  assert.equal(reduce(s, { type: 'shuffle' }), s);
});
