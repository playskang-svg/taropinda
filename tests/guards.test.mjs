import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settled, clickAfterDrag, TAP_LOCK_MS, DRAG_CLICK_MS } from '../public/js/taro/guards.js';

test('날아가는 중인 카드의 두 번째 탭은 무시(unpick·flip 금지)', () => {
  const flyTo = 450;
  assert.equal(settled(1000, 1000 + 100, flyTo), false);
  assert.equal(settled(1000, 1000 + flyTo + TAP_LOCK_MS - 1, flyTo), false);
  assert.equal(settled(1000, 1000 + flyTo + TAP_LOCK_MS, flyTo), true);
});

test('드래그 직후 들어온 click은 고르기로 치지 않는다', () => {
  assert.equal(clickAfterDrag(5000, 5000 + 120), true);
  assert.equal(clickAfterDrag(5000, 5000 + DRAG_CLICK_MS + 1), false);
  assert.equal(clickAfterDrag(-Infinity, 10), false);
});
