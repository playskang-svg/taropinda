// 미리보기 설정은 npm run dev 를 그대로 쓴다(도메인 연결 뒤로 로컬 서버 옵션이 한곳에만 있게)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('.claude/launch.json 은 npm run dev 로 띄운다', async () => {
  const cfg = JSON.parse(await readFile(new URL('../.claude/launch.json', import.meta.url), 'utf8')).configurations[0];
  assert.equal(cfg.runtimeExecutable, 'npm');
  assert.deepEqual(cfg.runtimeArgs, ['run', 'dev']);
});
