import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardSize, fanLayout, slotLayout, timings } from '../public/js/taro/fan.js';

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

for (const [w, h] of [[360, 740], [390, 844], [812, 375]]) for (const need of [1, 3, 5, 10]) {
  test(`배열 자리 ${need}칸 ${w}×${h}: 영역 안, 겹치지 않음`, () => {
    const top = 120, bottom = h - 160;
    const { w: sw, h: sh, centers } = slotLayout({ need, viewW: w, top, bottom });
    assert.equal(centers.length, need);
    assert.ok(Math.abs(sh / sw - 1.5) < 0.01);
    for (const c of centers) {
      assert.ok(c.x - sw / 2 >= 11.5 && c.x + sw / 2 <= w - 11.5, `x ${JSON.stringify(c)}`);
      assert.ok(c.y - sh / 2 >= top - 0.5 && c.y + sh / 2 + 34 <= bottom + 0.5, `y ${JSON.stringify(c)} ${sh}`);
    }
    for (let i = 0; i < need; i++) for (let j = i + 1; j < need; j++) {
      const a = centers[i], b = centers[j];
      assert.ok(Math.abs(a.x - b.x) >= sw || Math.abs(a.y - b.y) >= sh, `겹침 ${i},${j}`);
    }
  });
}

test('10칸은 세로 화면에서 2줄', () => {
  const { centers } = slotLayout({ need: 10, viewW: 390, top: 100, bottom: 600 });
  assert.equal(new Set(centers.map(c => Math.round(c.y))).size, 2);
});

test('reducedMotion 시간 단축', () => {
  const a = timings(false), b = timings(true);
  assert.deepEqual(a, { shuffle: 2000, flyTo: 450, flip: 700 });
  for (const k of Object.keys(a)) assert.ok(b[k] < a[k] && b[k] > 0);
});
