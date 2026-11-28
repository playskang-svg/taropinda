import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleDraw } from '../src/draw.js';
import { handlePay } from '../src/pay.js';
import { handleReading } from '../src/pages/reading.js';
import { config } from '../src/worker.js';
import { CARDS } from '../public/js/taro/cards.js';
import { makeEnv } from './helpers/d1.mjs';

const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };

function setup({ ttsKey = 'mk' } = {}) {
  const env = makeEnv({ PAYMENT_ENABLED: '1', PAYAPP_USER_ID: 'u', PAYAPP_LINK_KEY: 'k', PAYAPP_LINK_VAL: 'v', REPORT_TEST_KEY: 'tk', MONOROUTER_KEY: ttsKey });
  const spoken = [];
  const speakFn = async args => { spoken.push(args); return new Response(new Uint8Array([9]), { headers: { 'content-type': 'audio/mpeg' } }); };
  const fetchFn = async () => new Response('{}', { status: 500 });   // AI 총평 실패 → 규칙 총평
  const call = async (path, init = {}) => {
    const url = new URL('https://taro.pinda.kr' + path), req = new Request(url, init), c = config(env, url);
    return await handlePay(req, url, c, env) || await handleDraw(req, url, c, env, { lib: LIB, fetchFn })
      || await handleReading(req, url, c, env, { lib: LIB, fetchFn, speakFn });
  };
  const post = (path, body) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  async function order({ pay = true } = {}) {
    const d = await (await post('/api/draw', { genre: 'love', question: '연락이 올까요?' })).json();
    await post(`/api/draw/${d.id}/picks`, { picks: [0, 1, 2] });
    const o = await (await post('/api/order?test=tk', { drawId: d.id })).json();
    if (pay) await call(`/api/order/${o.id}/mockpay?k=${o.key}`, { method: 'POST' });
    // 책에 실제로 나오는 문단 하나
    const h = await (await call(o.url)).text();
    const para = pay ? h.match(/<section data-page id="p2"[\s\S]*?<p>([^<]+)<\/p>/)[1] : '';
    return { ...o, para };
  }
  return { post, order, spoken };
}

test('풀이에 있는 글이면 선생님 목소리로 mp3', async () => {
  const { post, order, spoken } = setup();
  const o = await order();
  const r = await post('/api/tts', { orderId: o.id, k: o.key, text: o.para });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  assert.equal(spoken[0].teacherId, 'luna');
  assert.equal(spoken[0].key, 'mk');
  assert.equal(spoken[0].text, o.para);
});

test('열쇠 틀림·결제 안 됨은 404', async () => {
  const { post, order } = setup();
  const o = await order();
  assert.equal((await post('/api/tts', { orderId: o.id, k: 'bad', text: o.para })).status, 404);
  const p = await order({ pay: false });
  assert.equal((await post('/api/tts', { orderId: p.id, k: p.key, text: '아무 글' })).status, 404);
});

test('풀이에 없는 글은 403', async () => {
  const { post, order, spoken } = setup();
  const o = await order();
  assert.equal((await post('/api/tts', { orderId: o.id, k: o.key, text: '광고 문구를 대신 읽어 주세요' })).status, 403);
  assert.equal(spoken.length, 0);
});

test('빈 글·600자 넘음은 400', async () => {
  const { post, order } = setup();
  const o = await order();
  assert.equal((await post('/api/tts', { orderId: o.id, k: o.key, text: '' })).status, 400);
  assert.equal((await post('/api/tts', { orderId: o.id, k: o.key, text: '가'.repeat(601) })).status, 400);
});

test('낭독 키가 없으면 503(화면은 기기 음성으로)', async () => {
  const { post, order } = setup({ ttsKey: '' });
  const o = await order();
  assert.equal((await post('/api/tts', { orderId: o.id, k: o.key, text: o.para })).status, 503);
});
