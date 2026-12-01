// 선생님 인사 음성 재생기: 버튼을 눌러야만 나오고, 한 번에 하나만 나온다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHello } from '../public/js/taro/hello-player.js';

// 가짜 오디오: play 는 바로 성공(또는 실패), pause 는 기록만
function fakes({ fail = false } = {}) {
  const made = [];
  const make = src => {
    const a = { src, paused: true, plays: 0, onended: null,
      play() { this.plays++; this.paused = false; return fail ? Promise.reject(new Error('blocked')) : Promise.resolve(); },
      pause() { this.paused = true; } };
    made.push(a);
    return a;
  };
  return { make, made };
}
const tick = () => new Promise(r => setTimeout(r, 0));

test('만들기만 해서는 아무 소리도 준비하지 않는다(누르기 전에는 내려받지도 않음)', () => {
  const { make, made } = fakes();
  createHello({ make });
  assert.equal(made.length, 0);
});

test('누르면 나오고, 같은 음성을 다시 누르면 멈춘다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  assert.equal(made[0].src, 'a.mp3');
  assert.equal(made[0].paused, false);
  assert.deepEqual(seen, [true]);
  h.toggle('a.mp3', p => seen.push(p));
  assert.equal(made[0].paused, true);
  assert.deepEqual(seen, [true, false]);
});

test('다 나오면 버튼이 처음으로 돌아간다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  made[0].onended();
  assert.deepEqual(seen, [true, false]);
  // 끝난 뒤 다시 누르면 처음부터 다시 나온다
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  assert.deepEqual(seen, [true, false, true]);
});

test('다른 음성을 누르면 앞의 것을 멈추고 새것만 나온다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const a = [], b = [];
  h.toggle('a.mp3', p => a.push(p));
  await tick();
  h.toggle('b.mp3', p => b.push(p));
  await tick();
  assert.equal(made[0].paused, true);
  assert.equal(made[1].src, 'b.mp3');
  assert.equal(made[1].paused, false);
  assert.deepEqual(a, [true, false]);
  assert.deepEqual(b, [true]);
});

test('stop 은 나오던 것을 멈추고 알린다. 안 나올 때는 아무 일도 없다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.stop();
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  h.stop();
  h.stop();
  assert.equal(made[0].paused, true);
  assert.deepEqual(seen, [true, false]);
});

test('재생이 막히면(브라우저 거부·파일 오류) 버튼이 처음으로 돌아간다', async () => {
  const { make } = fakes({ fail: true });
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  assert.deepEqual(seen, [false]);
});

test('재생이 시작되기 전에 멈추면 뒤늦게 "나오는 중"으로 바뀌지 않는다', async () => {
  const { make } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  h.stop();
  await tick();
  assert.ok(!seen.includes(true), JSON.stringify(seen));
});
