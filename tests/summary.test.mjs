import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aiSummary } from '../src/reading/summary.js';
import { CARDS } from '../public/js/taro/cards.js';

const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };
const ARGS = { genre: 'love', picks: [{ id: 'm16-tower' }, { id: 'cups-01', reversed: true }, { id: 'wands-07' }], question: '그 사람이 연락할까요?' };
const ENV = { ANTHROPIC_API_KEY: 'test-key' };

const GOOD = [
  '탑으로 시작한 흐름은 예상하지 못한 변화가 있었다는 뜻이에요. 그 일 덕분에 지금의 마음이 더 또렷해졌어요.',
  '지금 자리의 역방향 컵 에이스는 마음을 아직 다 꺼내지 못한 모습이에요. 서운함이 남아 있다면 먼저 그것부터 다독여 주세요.',
  '앞으로의 완드 7은 내 자리를 지키며 버티는 힘을 보여 줘요. 상대의 반응에 흔들리기보다 내 속도를 지키는 편이 좋아요.',
  '연락은 기다리기보다 가볍게 먼저 건네는 쪽이 길을 열어요. 부담 없는 한 줄이면 충분해요.',
].join('\n\n');

const fakeFetch = (text, status = 200) => {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status });
  };
  fn.calls = calls;
  return fn;
};

test('정상 답이면 AI 총평 4문단', async () => {
  const f = fakeFetch(GOOD);
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: f });
  assert.equal(r.source, 'ai');
  assert.equal(r.paragraphs.length, 4);
  assert.equal(f.calls.length, 1);
  const { url, init, body } = f.calls[0];
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.equal(init.headers['x-api-key'], 'test-key');
  assert.equal(init.headers['anthropic-version'], '2023-06-01');
  assert.equal(body.model, 'claude-sonnet-5-5');
  assert.equal(body.max_tokens, 1500);
});

test('TARO_MODEL 로 모델을 바꿀 수 있음', async () => {
  const f = fakeFetch(GOOD);
  await aiSummary({ ...ENV, TARO_MODEL: 'claude-opus-5-5' }, LIB, ARGS, { fetchFn: f });
  assert.equal(f.calls[0].body.model, 'claude-opus-5-5');
});

test('키가 없으면 부르지 않고 규칙 총평', async () => {
  const f = fakeFetch(GOOD);
  const r = await aiSummary({}, LIB, ARGS, { fetchFn: f });
  assert.equal(r.source, 'rule');
  assert.equal(f.calls.length, 0);
  assert.ok(r.paragraphs.length >= 3);
});

test('500 이면 규칙 총평', async () => {
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: fakeFetch('x', 500) });
  assert.equal(r.source, 'rule');
  assert.equal(r.error, 'http_500');
});

test('시간 초과면 규칙 총평', async () => {
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: hang, timeoutMs: 10 });
  assert.equal(r.source, 'rule');
  assert.equal(r.error, 'timeout');
});

test('네트워크 오류도 예외 없이 규칙 총평', async () => {
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: async () => { throw new Error('boom'); } });
  assert.equal(r.source, 'rule');
  assert.ok(r.error);
});

test('금지어 섞인 답이면 규칙 총평', async () => {
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: fakeFetch(GOOD.replace('충분해요.', '충분해요. 재미와 참고용으로 봐 주세요.')) });
  assert.equal(r.source, 'rule');
  assert.match(r.error, /금지어/);
});

test('마크다운 섞인 답이면 규칙 총평', async () => {
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: fakeFetch(GOOD.replace('탑으로', '**탑**으로')) });
  assert.equal(r.source, 'rule');
});

test('문단 안의 제목·목록 기호도 마크다운으로 걸러냄', async () => {
  for (const bad of [
    GOOD.replace('충분해요.', '충분해요.\n# 정리\n가볍게 해 보세요.'),
    GOOD.replace('충분해요.', '충분해요.\n- 먼저 연락해 보세요.'),
    GOOD.replace('충분해요.', '충분해요.\n1. 먼저 연락해 보세요.'),
    GOOD.replace('탑으로', '*탑*으로'),
  ]) {
    const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: fakeFetch(bad) });
    assert.equal(r.source, 'rule', bad.slice(-40));
  }
});

test('문단 수가 3~5가 아니면 규칙 총평', async () => {
  const r = await aiSummary(ENV, LIB, ARGS, { fetchFn: fakeFetch('한 문단뿐이에요. 짧아요.') });
  assert.equal(r.source, 'rule');
  assert.match(r.error, /문단/);
});

test('보낸 본문: 질문과 카드는 있고 이름·이메일은 없음', async () => {
  const f = fakeFetch(GOOD);
  await aiSummary(ENV, LIB, { ...ARGS, question: '가'.repeat(600), user: { name: '홍길동', email: 'a@b.c' } }, { fetchFn: f });
  const raw = f.calls[0].init.body;
  assert.ok(!raw.includes('홍길동') && !raw.includes('a@b.c'));
  const msg = f.calls[0].body.messages[0].content;
  assert.ok(msg.includes('가'.repeat(500)) && !msg.includes('가'.repeat(501)));
  assert.ok(msg.includes('탑') && msg.includes('역방향') && msg.includes('과거'));
  assert.match(f.calls[0].body.system, /루나/);
});

test('AI 에게 보내는 고민도 글자 단위로 자른다(반쪽 이모지 없음)', async () => {
  const q = '가' + '😀'.repeat(300);
  const f = fakeFetch(GOOD);
  await aiSummary(ENV, LIB, { ...ARGS, question: q }, { fetchFn: f });
  const sent = f.calls[0].body.messages.map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
  assert.ok(sent.includes(q));
});
