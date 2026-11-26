// 사용자 규칙(2026-11-26): 뒤집은 카드 앞면은 반드시 그림. 78장 + 뒷면 그림이 모두 있어야 한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARDS } from '../public/js/taro/cards.js';

test('night-gold 덱은 78장 앞면과 뒷면 그림이 모두 있다', () => {
  const missing = ['back', ...CARDS.map(c => c.id)]
    .filter(id => !existsSync(new URL(`../public/proto/decks/night-gold/${id}.webp`, import.meta.url)));
  assert.deepEqual(missing, []);
});
