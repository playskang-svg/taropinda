// 선생님 인사 음성 재생기: 버튼을 눌러야만 나오고, 한 번에 하나만 나온다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHello } from '../public/js/taro/hello-player.js';

// 가짜 오디오: play 는 다음 틱에 성공(또는 실패)한다. 파일을 놓아주면 src 가 비고 loads 가 는다
function fakes({ fail = false } = {}) {
  const made = [];
  const make = src => {
    const a = { src, paused: true, plays: 0, loads: 0, onended: null, onpause: null, onerror: null,
      play() { this.plays++; this.paused = false; return fail ? Promise.reject(new Error('blocked')) : Promise.resolve(); },
      pause() { this.paused = true; },
      removeAttribute(name) { if (name === 'src') this.src = ''; },
      load() { this.loads++; } };
    made.push(a);
    return a;
  };
  return { make, made };
}
const tick = () => new Promise(r => setTimeout(r, 0));
const released = a => a.paused && a.src === '' && a.loads === 1;

test('만들기만 해서는 아무 소리도 준비하지 않는다(누르기 전에는 내려받지도 않음)', () => {
  const { make, made } = fakes();
  createHello({ make });
  assert.equal(made.length, 0);
});

test('누르면 바로 "나오는 중"이 되고, 같은 음성을 다시 누르면 멈춘다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  // 파일을 받는 동안에도 버튼은 이미 멈추기여야 한다(다시 누르면 멈춤으로 읽히게)
  assert.deepEqual(seen, [true]);
  assert.equal(made[0].src, 'a.mp3');
  await tick();
  assert.equal(made[0].paused, false);
  h.toggle('a.mp3', p => seen.push(p));
  assert.deepEqual(seen, [true, false]);
  assert.ok(released(made[0]));
  await tick();
  assert.equal(made.length, 1); // 멈추는 누름은 새로 틀지 않는다
});

test('다 나오면(멈춤 다음 끝 신호) 버튼이 한 번만 처음으로 돌아가고, 다시 누르면 새로 튼다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  made[0].onpause?.();
  made[0].onended?.();
  assert.deepEqual(seen, [true, false]);
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  assert.deepEqual(seen, [true, false, true]);
  assert.equal(made.length, 2);
  assert.equal(made[1].paused, false);
});

test('다른 음성을 누르면 앞의 것을 멈추고 놓아준 뒤 새것만 나온다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const a = [], b = [];
  h.toggle('a.mp3', p => a.push(p));
  await tick();
  const oldEnded = made[0].onended;
  h.toggle('b.mp3', p => b.push(p));
  await tick();
  assert.ok(released(made[0]));
  assert.equal(made[1].src, 'b.mp3');
  assert.equal(made[1].paused, false);
  assert.deepEqual(a, [true, false]);
  assert.deepEqual(b, [true]);
  // 앞 음성의 뒤늦은 끝 신호는 아무것도 바꾸지 않는다
  oldEnded?.();
  made[0].onended?.();
  assert.deepEqual(a, [true, false]);
  assert.deepEqual(b, [true]);
  assert.equal(made[1].paused, false);
});

test('stop 은 나오던 것을 멈추고 놓아주고 알린다. 안 나올 때는 아무 일도 없다', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.stop();
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  h.stop();
  h.stop();
  assert.ok(released(made[0]));
  assert.deepEqual(seen, [true, false]);
});

test('재생이 막히면(브라우저 거부·파일 오류) 버튼이 처음으로 돌아간다', async () => {
  const { make, made } = fakes({ fail: true });
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  await tick();
  assert.deepEqual(seen, [true, false]);
  assert.ok(released(made[0]));
});

test('재생이 시작되기 전에 멈추면 그대로 멈춘다(뒤늦게 다시 "나오는 중"이 되지 않음)', async () => {
  const { make, made } = fakes();
  const h = createHello({ make });
  const seen = [];
  h.toggle('a.mp3', p => seen.push(p));
  h.stop();
  await tick();
  assert.deepEqual(seen, [true, false]);
  assert.ok(released(made[0]));
});

test('브라우저가 스스로 멈추거나(알림창·이어폰 버튼) 오류가 나면 버튼이 돌아가고 음성을 놓아준다', async () => {
  for (const ev of ['onpause', 'onerror']) {
    const { make, made } = fakes();
    const h = createHello({ make });
    const seen = [];
    h.toggle('a.mp3', p => seen.push(p));
    await tick();
    assert.equal(typeof made[0][ev], 'function', ev);
    made[0].paused = true;
    made[0][ev]();
    assert.deepEqual(seen, [true, false], ev);
    assert.ok(released(made[0]), ev);
  }
});
