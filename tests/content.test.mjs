import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../public/js/taro/cards.js';
import { contentFiles, checkFile } from '../tools/check-cards.mjs';
import LIB from '../src/reading/cards.gen.js';

test('content/cards 에 78장이 모두 있고 검사를 통과', () => {
  const files = contentFiles();
  const ids = files.map(f => checkFile(f).id).sort();
  assert.deepEqual(ids, CARDS.map(c => c.id).sort());
  for (const f of files) {
    const { id, problems } = checkFile(f);
    assert.deepEqual(problems, [], id);
  }
});

test('cards.gen.js 에 78장이 묶여 있음', () => {
  assert.equal(LIB.count, 78);
  assert.equal(Object.keys(LIB.cards).length, 78);
});
