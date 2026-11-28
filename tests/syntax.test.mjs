// 화면 스크립트는 DOM 이 필요해 테스트에서 import 하지 못하는 것이 있다: 문법만이라도 모두 검사한다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const dir = new URL('../public/js/taro/', import.meta.url);
for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
  test(`문법: ${f}`, () => {
    assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', new URL(f, dir).pathname.replace(/^\/([A-Z]:)/, '$1')], { stdio: 'pipe' }));
  });
}
