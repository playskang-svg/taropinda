import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDraw, seeded, cryptoRandom, REVERSED_RATE } from '../public/js/taro/draw.js';
import { CARDS } from '../public/js/taro/cards.js';

test('78장 순열', () => {
  const d = makeDraw(seeded(1));
  assert.equal(d.order.length, 78);
  assert.deepEqual(new Set(d.order.map(o => o.id)), new Set(CARDS.map(c => c.id)));
});

test('같은 seed 같은 결과', () => assert.deepEqual(makeDraw(seeded(7)), makeDraw(seeded(7))));

test('다른 seed 다른 순서', () => assert.notDeepEqual(makeDraw(seeded(7)).order, makeDraw(seeded(8)).order));

test('역방향 약 30%', () => {
  assert.equal(REVERSED_RATE, 0.3);
  const r = seeded(42); let rev = 0, n = 0;
  for (let i = 0; i < 200; i++) for (const o of makeDraw(r).order) { n++; if (o.reversed) rev++; }
  assert.ok(Math.abs(rev / n - 0.3) < 0.02, String(rev / n));
});

test('cryptoRandom 범위', () => {
  for (let i = 0; i < 1000; i++) { const x = cryptoRandom(); assert.ok(x >= 0 && x < 1); }
});
