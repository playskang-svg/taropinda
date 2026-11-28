// 선생님 페이지는 사진 파일이 있을 때만 사진을 보인다. 8명 모두 WebP 사진(20~120KB)이 있어야 한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEACHERS } from '../public/js/taro/teachers.js';

for (const t of TEACHERS) {
  test(`선생님 ${t.id} 사진은 20~120KB WebP다`, () => {
    const b = readFileSync(new URL(`../public/img/teachers/${t.id}.webp`, import.meta.url));
    assert.equal(b.toString('latin1', 0, 4), 'RIFF');
    assert.equal(b.toString('latin1', 8, 12), 'WEBP');
    assert.ok(b.length >= 20 * 1024 && b.length <= 120 * 1024, `${t.id}: ${b.length} bytes`);
  });
}
