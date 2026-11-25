import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSound } from '../public/js/taro/sound.js';
import { fakeCtx, fakeStorage } from './fake-audio.mjs';

test('muted면 start 무시·저장 유지', async () => {
  const st = fakeStorage(); let made = 0;
  const s1 = createSound({ storage: st, makeCtx: () => { made++; return fakeCtx(); } });
  assert.equal(s1.muted, false);
  s1.setMuted(true);
  await s1.start();
  s1.sfx('flip');
  assert.equal(made, 0);
  assert.equal(st.getItem('taro_sound_muted'), '1');
  assert.equal(createSound({ storage: st, makeCtx: fakeCtx }).muted, true);
});

test('start가 ctx.resume 호출', async () => {
  const ctx = fakeCtx();
  const s = createSound({ storage: fakeStorage(), makeCtx: () => ctx });
  await s.start();
  assert.equal(ctx.calls.resume, 1);
  s.stop();
  assert.ok(ctx.calls.nodes > 0);
});

test('start 두 번 해도 ctx 하나', async () => {
  let made = 0;
  const s = createSound({ storage: fakeStorage(), makeCtx: () => { made++; return fakeCtx(); } });
  await s.start(); await s.start(); s.stop();
  assert.equal(made, 1);
});

test('start 전 sfx는 소리를 만들지 않는다', () => {
  let made = 0;
  const s = createSound({ storage: fakeStorage(), makeCtx: () => { made++; return fakeCtx(); } });
  s.sfx('pick');
  assert.equal(made, 0);
});

test('효과음 이름 5종이 오류 없이 재생된다', async () => {
  const ctx = fakeCtx();
  const s = createSound({ storage: fakeStorage(), makeCtx: () => ctx });
  await s.start();
  const before = ctx.calls.nodes;
  for (const n of ['shuffle', 'spread', 'pick', 'flip', 'major']) s.sfx(n);
  assert.ok(ctx.calls.nodes > before);
  s.fadeOut(10);
  s.stop();
});

test('fadeOut 뒤 다시 start하면 음악이 다시 나온다', async () => {
  const ctx = fakeCtx();
  const s = createSound({ storage: fakeStorage(), makeCtx: () => ctx });
  await s.start();
  s.fadeOut(10);
  const before = ctx.calls.nodes;
  await s.start();
  assert.equal(ctx.calls.resume, 2);
  assert.ok(ctx.calls.nodes > before, '배경음 노드가 다시 만들어져야 함');
  s.stop();
});

test('저장소가 막혀 있어도 동작한다', async () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const s = createSound({ storage: broken, makeCtx: fakeCtx });
  assert.equal(s.muted, false);
  s.setMuted(true);
  assert.equal(s.muted, true);
});
