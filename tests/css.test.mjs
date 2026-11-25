// 전역 규칙: 애니메이션은 transform·opacity만. 휴대폰 두 번 탭 확대 방지.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../public/css/ritual.css', import.meta.url), 'utf8');
const keyframes = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?\})\s*\}/g)];

test('transition: all 금지', () => assert.doesNotMatch(css, /transition:\s*all\b/));

test('keyframes는 transform·opacity만 바꾼다', () => {
  assert.ok(keyframes.length > 0);
  for (const [, name, body] of keyframes) {
    const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
    for (const p of props) assert.ok(['transform', 'opacity'].includes(p), `${name}: ${p}`);
  }
});

test('의식 화면은 두 번 탭 확대를 막는다', () => {
  assert.match(css, /\.ritual\s*\{[^}]*touch-action:\s*manipulation/);
});

test('hover 들어올림은 hover 가능한 기기에서만', () => {
  assert.match(css, /@media\s*\(hover:\s*hover\)[\s\S]*?\.ritual\.picking \.card:not\(\.picked\):hover/);
});
