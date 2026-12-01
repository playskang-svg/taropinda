import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleDraw } from '../src/draw.js';
import { config } from '../src/worker.js';
import { sign } from '../src/session.js';
import { BRAND } from '../src/brand.js';
import { CARDS } from '../public/js/taro/cards.js';
import { makeEnv } from './helpers/d1.mjs';

const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };
const AI_TEXT = [
  '첫 문단이에요. 카드가 보여 주는 흐름을 질문에 맞춰 읽어 드려요.',
  '둘째 문단이에요. 지금 마음을 솔직하게 들여다보면 길이 보여요.',
  '셋째 문단이에요. 이번 주 안에 작은 행동 하나를 해 보세요.',
].join('\n\n');

function setup({ aiText = AI_TEXT, aiStatus = 200 } = {}) {
  const env = makeEnv({ ANTHROPIC_API_KEY: 'k' });
  let aiCalls = 0;
  const fetchFn = async () => { aiCalls++; return new Response(JSON.stringify({ content: [{ type: 'text', text: aiText }] }), { status: aiStatus }); };
  const call = async (path, init = {}) => {
    const url = new URL('https://taro.pinda.kr' + path);
    const req = new Request(url, init);
    return handleDraw(req, url, config(env, url), env, { lib: LIB, fetchFn });
  };
  const post = (path, body, headers = {}) => call(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { env, call, post, aiCalls: () => aiCalls };
}
const ownerCookie = `${BRAND.cookies.owner}=${encodeURIComponent(sign('test-secret', { owner: true }))}`;

test('다른 주소는 null', async () => {
  const { call } = setup();
  assert.equal(await call('/api/other'), null);
});

test('뽑기 만들기: 201, 78장 순서', async () => {
  const { post } = setup();
  const r = await post('/api/draw', { genre: 'love' });
  assert.equal(r.status, 201);
  const d = await r.json();
  assert.match(d.id, /^D[A-Za-z0-9]{21}$/);
  assert.equal(d.need, 3);
  assert.equal(d.order.length, 78);
  assert.equal(new Set(d.order.map(o => o.id)).size, 78);
});

test('모르는 장르·깨진 본문은 400', async () => {
  const { post, call } = setup();
  assert.equal((await post('/api/draw', { genre: 'nope' })).status, 400);
  assert.equal((await call('/api/draw', { method: 'POST', body: '{x' })).status, 400);
});

test('고르기: 200, 고른 자리의 카드로 무료 풀이', async () => {
  const { post } = setup();
  const d = await (await post('/api/draw', { genre: 'love' })).json();
  const r = await post(`/api/draw/${d.id}/picks`, { picks: [5, 0, 77] });
  assert.equal(r.status, 200);
  const { reading } = await r.json();
  assert.deepEqual(reading.cards.map(c => c.id), [d.order[5].id, d.order[0].id, d.order[77].id]);
  assert.deepEqual(reading.cards.map(c => c.reversed), [d.order[5].reversed, d.order[0].reversed, d.order[77].reversed]);
  assert.equal(reading.cards[0].roleLabel, '과거');
});

test('두 번째 고르기는 409, 처음 카드가 남음', async () => {
  const { post, call } = setup();
  const d = await (await post('/api/draw', { genre: 'love' })).json();
  await post(`/api/draw/${d.id}/picks`, { picks: [1, 2, 3] });
  assert.equal((await post(`/api/draw/${d.id}/picks`, { picks: [4, 5, 6] })).status, 409);
  const g = await (await call(`/api/draw/${d.id}`)).json();
  assert.deepEqual(g.picks.map(p => p.id), [d.order[1].id, d.order[2].id, d.order[3].id]);
  assert.equal(g.reading.cards.length, 3);
});

test('잘못된 고르기는 400이고 기록은 그대로', async () => {
  const { post, call } = setup();
  const d = await (await post('/api/draw', { genre: 'love' })).json();
  for (const picks of [[1, 1, 2], [0, 1], [0, 1, 2, 3], [0, 1, 78], [-1, 0, 1], [0.5, 1, 2], 'x', null]) {
    assert.equal((await post(`/api/draw/${d.id}/picks`, { picks })).status, 400, JSON.stringify(picks));
  }
  const g = await (await call(`/api/draw/${d.id}`)).json();
  assert.equal(g.picks, null);
  assert.equal(g.reading, null);
  assert.equal(g.genre, 'love');
});

test('없는 뽑기는 404', async () => {
  const { post, call } = setup();
  assert.equal((await call('/api/draw/Dxxxxxxxxxxxxxxxxxxxxx')).status, 404);
  assert.equal((await post('/api/draw/Dxxxxxxxxxxxxxxxxxxxxx/picks', { picks: [0, 1, 2] })).status, 404);
});

test('질문은 500자로 잘라 저장', async () => {
  const { post, env } = setup();
  const d = await (await post('/api/draw', { genre: 'today', question: '가'.repeat(600) })).json();
  const row = env.DB.raw.prepare('SELECT question FROM draws WHERE id = ?').get(d.id);
  assert.equal([...row.question].length, 500);
});

test('미리보기: 운영자만, 질문은 이스케이프, AI는 한 번만', async () => {
  const { post, call, aiCalls } = setup();
  const d = await (await post('/api/draw', { genre: 'love', question: '<script>alert(1)</script> 궁금해요' })).json();
  await post(`/api/draw/${d.id}/picks`, { picks: [0, 1, 2] });
  assert.equal((await call(`/reading/${d.id}/preview`)).status, 404);
  const r = await call(`/reading/${d.id}/preview`, { headers: { cookie: ownerCookie } });
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.ok(!html.includes('<script>alert'));
  assert.match(html, /첫 문단이에요/);
  for (const t of ['카드별 풀이', '전체 흐름', '언제, 무엇을', '조심할 점', '총평', '맺음']) assert.ok(html.includes(t), t);
  await call(`/reading/${d.id}/preview`, { headers: { cookie: ownerCookie } });
  assert.equal(aiCalls(), 1);
});

test('미리보기: AI 실패면 규칙 총평을 보이고 저장하지 않음', async () => {
  const { post, call, aiCalls } = setup({ aiStatus: 500 });
  const d = await (await post('/api/draw', { genre: 'love' })).json();
  await post(`/api/draw/${d.id}/picks`, { picks: [0, 1, 2] });
  const r = await call(`/reading/${d.id}/preview`, { headers: { cookie: ownerCookie } });
  assert.equal(r.status, 200);
  await call(`/reading/${d.id}/preview`, { headers: { cookie: ownerCookie } });
  assert.equal(aiCalls(), 2);
});

test('미리보기: 고르기 전이면 404', async () => {
  const { post, call } = setup();
  const d = await (await post('/api/draw', { genre: 'love' })).json();
  assert.equal((await call(`/reading/${d.id}/preview`, { headers: { cookie: ownerCookie } })).status, 404);
});

test('뽑기 응답에 상품 정보(유료 장르만)', async () => {
  const { post } = setup();
  const love = await (await post('/api/draw', { genre: 'love' })).json();
  assert.deepEqual(love.plan, { id: 't3', price: 9900 });
  const life = await (await post('/api/draw', { genre: 'life' })).json();
  assert.deepEqual(life.plan, { id: 'celtic', price: 19800 });
  const today = await (await post('/api/draw', { genre: 'today' })).json();
  assert.equal(today.plan, null);
});


test('고민을 적으면 무료 풀이 첫 문장이 고민을 가리키고, 다시 열어도 같은 글이다', async () => {
  const { post, call } = setup();
  const d = await (await post('/api/draw', { genre: 'love', question: '<script>alert(1)</script> 그 사람이 다시 연락할까요?' })).json();
  // 죽음 카드는 첫 문장에 쓰지 않으므로 빼고 고른다(순서가 무작위라 가끔 걸린다)
  const picks = d.order.map((c, i) => (c.id === 'm13-death' ? -1 : i)).filter(i => i >= 0).slice(0, 3);
  const { reading } = await (await post(`/api/draw/${d.id}/picks`, { picks })).json();
  assert.match(reading.summary, /^적어 주신 고민부터 보면 앞으로 다가올 흐름에는 /);
  assert.ok(!reading.summary.includes('<'));
  const again = await (await call(`/api/draw/${d.id}`)).json();
  assert.equal(again.reading.summary, reading.summary);
});

test('고민을 적지 않으면 무료 풀이는 예전과 같다', async () => {
  const { post } = setup();
  const d = await (await post('/api/draw', { genre: 'love' })).json();
  const { reading } = await (await post(`/api/draw/${d.id}/picks`, { picks: [1, 2, 3] })).json();
  assert.doesNotMatch(reading.summary, /적어 주신 고민/);
});
