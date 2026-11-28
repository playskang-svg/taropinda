import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speak, ttsVoice, TTS_MODEL } from '../src/tts.js';

const audioRes = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } });
function fakeCache() {
  const m = new Map();
  return { match: async r => m.get(r.url)?.clone(), put: async (r, res) => { m.set(r.url, res); }, size: () => m.size };
}

test('speak 는 /audio/speech 에 모델·목소리·글·말투·mp3 를 보낸다', async () => {
  const calls = [];
  const fetchFn = async (url, init) => { calls.push({ url, init }); return audioRes(); };
  const r = await speak({ key: 'k1', teacherId: 'luna', text: ' 안녕하세요. ', fetchFn, cache: fakeCache() });
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/audio\/speech$/);
  assert.equal(calls[0].init.headers.authorization, 'Bearer k1');
  const b = JSON.parse(calls[0].init.body);
  assert.equal(b.model, TTS_MODEL);
  assert.equal(b.voice, 'marin');
  assert.equal(b.input, '안녕하세요.');
  assert.equal(b.response_format, 'mp3');
  assert.match(b.instructions, /Korean/);
});

test('같은 글 두 번이면 두 번째는 캐시에서', async () => {
  let n = 0;
  const fetchFn = async () => { n++; return audioRes(); };
  const cache = fakeCache();
  await speak({ key: 'k', teacherId: 'doyun', text: '같은 글이에요.', fetchFn, cache });
  const r2 = await speak({ key: 'k', teacherId: 'doyun', text: '같은 글이에요.', fetchFn, cache });
  assert.equal(n, 1);
  assert.equal(r2.headers.get('content-type'), 'audio/mpeg');
  assert.equal(cache.size(), 1);
});

test('응답이 audio 가 아니면 null', async () => {
  const fetchFn = async () => new Response('{"error":1}', { status: 200, headers: { 'content-type': 'application/json' } });
  assert.equal(await speak({ key: 'k', teacherId: 'luna', text: '글', fetchFn, cache: fakeCache() }), null);
  const bad = async () => new Response('x', { status: 500 });
  assert.equal(await speak({ key: 'k', teacherId: 'luna', text: '글', fetchFn: bad, cache: fakeCache() }), null);
});

test('모르는 선생님도 기본 목소리', () => {
  const v = ttsVoice('nobody');
  assert.ok(v.voice);
  assert.match(v.instructions, /Korean/);
  assert.equal(ttsVoice('seonwol').voice, 'ballad');
});
