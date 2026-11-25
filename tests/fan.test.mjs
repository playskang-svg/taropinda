import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardSize, fanLayout, timings } from '../public/js/taro/fan.js';

test('카드 비율 2:3, 최대 110px', () => {
  for (const [w, h] of [[360, 740], [1440, 900]]) {
    const s = cardSize(w, h);
    assert.ok(Math.abs(s.h / s.w - 1.5) < 0.01);
    assert.ok(s.w <= 110);
  }
});

for (const [w, h] of [[360, 740], [390, 844], [412, 915], [812, 375], [1440, 900]]) {
  test(`폭 ${w}×${h} 모두 화면 안`, () => {
    const { w: cw, h: ch } = cardSize(w, h);
    const r = Math.hypot(cw, ch) / 2;
    for (const off of [0, 10, -25]) {
      for (const p of fanLayout({ count: 78, viewW: w, viewH: h, offset: off }).filter(p => !p.hidden)) {
        assert.ok(p.x - r >= -0.5 && p.x + r <= w + 0.5 && p.y - r >= -0.5 && p.y + r <= h + 0.5, JSON.stringify(p));
      }
    }
  });
}

test('세로 화면 보이는 카드 20~30장', () => {
  const n = fanLayout({ count: 78, viewW: 390, viewH: 844 }).filter(p => !p.hidden).length;
  assert.ok(n >= 20 && n <= 30, String(n));
});

test('가로 화면은 78장 모두 보임', () => {
  assert.equal(fanLayout({ count: 78, viewW: 812, viewH: 375 }).filter(p => !p.hidden).length, 78);
});

test('offset을 돌리면 보이는 카드가 바뀐다', () => {
  const vis = off => fanLayout({ count: 78, viewW: 390, viewH: 844, offset: off }).map((p, i) => p.hidden ? -1 : i).filter(i => i >= 0);
  assert.notDeepEqual(vis(0), vis(20));
});

test('reducedMotion 시간 단축', () => {
  const a = timings(false), b = timings(true);
  assert.deepEqual(a, { shuffle: 2000, flyTo: 450, flip: 700 });
  for (const k of Object.keys(a)) assert.ok(b[k] < a[k] && b[k] > 0);
});
