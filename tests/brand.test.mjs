import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PLANS, planById, BRAND } from '../src/brand.js';

test('상품 가격은 기획서 5장 그대로다', () => {
  assert.deepEqual(PLANS.map(p => p.price), [9900, 14900, 19800, 24900]);
  assert.equal(planById('t3').label, '3장 상세 풀이');
  assert.equal(planById('nope'), undefined);
  assert.equal(BRAND.origin, 'https://taro.pinda.kr');
});

test('브랜드·주소·가격은 src/brand.js 밖에 직접 쓰지 않는다', () => {
  const dir = new URL('../src/', import.meta.url);
  const bad = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'brand.js')) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const word of ['taro.pinda.kr', '타로핀다', '9900', '14900', '19800', '24900']) {
      if (src.includes(word)) bad.push(`${f}: ${word}`);
    }
  }
  assert.deepEqual(bad, []);
});
