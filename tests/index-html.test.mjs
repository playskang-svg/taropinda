// 첫 화면: 운영 사이트에 시안 흔적을 남기지 않는다. 주제는 의식 화면 안에서 고른다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('시안·프로토타입 글자가 없다', () => assert.doesNotMatch(html, /시안|프로토타입/));
test('윗줄 장르 선택 칸이 없다', () => assert.doesNotMatch(html, /<select/));
