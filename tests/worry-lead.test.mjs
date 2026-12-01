// 무료 풀이 첫 문장: 적은 고민이 가장 자주 닿는 자리의 카드를 먼저 짚는다. 고민 글자는 되풀이하지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeReading } from '../src/reading/build.js';
import { WORRY_LEAD, CARE, NOT_YESNO } from '../src/reading/frames.js';
import CARD_LIB from '../src/reading/cards.gen.js';
import { GENRES } from '../public/js/taro/genres.js';
import { CARDS } from '../public/js/taro/cards.js';
import { checkText, sentences } from '../tools/check-cards.mjs';

// 견본 라이브러리: 바보 문장을 78장 모두에 돌려 쓴다
const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { version: 't', count: 78, cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };
const LOVE = [{ id: 'm16-tower' }, { id: 'cups-01', reversed: true }, { id: 'wands-07' }];
const CAREER = [{ id: 'pentacles-08' }, { id: 'm00-fool' }, { id: 'pentacles-10', reversed: true }];
const picksFor = (g, ids = ['cups-02', 'wands-03', 'swords-04', 'pentacles-06']) => g.spread.map((_, i) => ({ id: ids[i % ids.length] }));
const sum = (genre, picks, question, lib = LIB) => freeReading(lib, { genre, picks, question }).summary;

test('고민이 없으면(빈칸·공백·이모지·ㅠㅠ·기호·숫자) 예전 요약 그대로', () => {
  for (const g of GENRES) {
    const picks = picksFor(g);
    const before = freeReading(LIB, { genre: g.id, picks }).summary;
    for (const q of ['', '   ', '😭😭', 'ㅠㅠ', '?', '1234', null, undefined]) assert.equal(sum(g.id, picks, q), before, `${g.id}: ${JSON.stringify(q)}`);
  }
});

test('연애: 물음이면 미래 자리, 털어놓는 말이면 현재 자리 카드를 먼저 짚는다', () => {
  const ask = sum('love', LOVE, '그 사람이 다시 연락할까요?');
  const tell = sum('love', LOVE, '요즘 남자친구가 너무 무심해서 힘들어요');
  assert.ok(ask.startsWith(`${WORRY_LEAD} 앞으로 다가올 흐름에는 완드 7 카드가 나왔어요. `), ask);
  assert.ok(tell.startsWith(`${WORRY_LEAD} 지금의 자리에는 역방향 컵 에이스 카드가 놓여 있어요. `), tell);
  // 뒤 문장은 그 카드의 한 줄(무료로 이미 보이는 글)
  assert.ok(ask.endsWith(FOOL.upright.love.line), ask);
  assert.ok(tell.endsWith(FOOL.reversed.love.line), tell);
});

test('직업: 떠날지 남을지를 적으면 두 갈래 카드를 나란히, 아니면 지금 자리', () => {
  assert.equal(sum('career', CAREER, '이직할까요 말까요'),
    `${WORRY_LEAD} 떠나는 쪽에는 바보 카드가, 남는 쪽에는 역방향 펜타클 10 카드가 나왔어요. 펜타클이 많아서 돈과 생활, 현실 문제가 중심이에요.`);
  const stay = sum('career', CAREER, '승진할 수 있을까요?');
  assert.ok(stay.startsWith(`${WORRY_LEAD} 지금 일하는 자리에는 펜타클 8 카드가 놓여 있어요. `), stay);
});

test('예/아니오: 자리 문장이 이미 질문을 가리키므로 앞말을 붙이지 않는다', () => {
  const s = sum('yesno', [{ id: 'm00-fool', reversed: true }], '그 사람 저 좋아해요?');
  assert.ok(s.startsWith('질문에 대한 답으로 역방향 바보 카드가 나왔어요. '), s);
});

test('오늘의 타로: 자리 문장에 이미 카드라는 말이 있어 덧붙이지 않는다', () => {
  const s = sum('today', [{ id: 'm17-star' }], '오늘 면접 잘 볼까요?');
  assert.ok(s.startsWith(`${WORRY_LEAD} 오늘 하루를 비추는 카드로 별이 나왔어요. `), s);
});

test('주제 9개 모두: 물음에도 털어놓는 말에도 첫 문장이 고민을 가리킨다', () => {
  for (const g of GENRES) {
    const picks = picksFor(g);
    const before = freeReading(LIB, { genre: g.id, picks }).summary;
    for (const q of ['잘 될까요?', '요즘 너무 힘들어요']) {
      const s = sum(g.id, picks, q);
      assert.notEqual(s, before, `${g.id}: ${q}`);
      assert.ok(s.startsWith(g.id === 'yesno' ? '질문에 대한 답으로 ' : `${WORRY_LEAD} `), `${g.id}: ${s}`);
    }
  }
});

test('고민 글자는 한 글자도 되풀이하지 않는다(태그·마크다운·금지어·긴 글)', () => {
  for (const q of ['<script>alert(1)</script> 그 사람 저 좋아해요?', '**굵게** 적중률 100%일까요?', `${'가'.repeat(499)}?`]) {
    const s = sum('love', LOVE, q);
    for (const bad of ['<', '*', '적중률', '100%', '가가가']) assert.ok(!s.includes(bad), `${bad}: ${s}`);
    assert.ok([...s].length < 110, s);
  }
});

test('죽음 카드는 뜻을 읽지 못한 고민에 이어 붙이지 않는다(예전 요약으로)', () => {
  const picks = [{ id: 'cups-02' }, { id: 'wands-03' }, { id: 'm13-death' }];
  assert.equal(sum('love', picks, '엄마 수술이 잘 될까요?'), freeReading(LIB, { genre: 'love', picks }).summary);
  const fork = [{ id: 'cups-02' }, { id: 'm13-death' }, { id: 'wands-03' }];
  assert.ok(!sum('career', fork, '이직할까요 말까요').includes('죽음'));
});

test('위기 표현을 적으면 풀이 대신 돌봄 문장을 먼저 보이고, 예/아니오 기울기는 보이지 않는다', () => {
  const r = freeReading(LIB, { genre: 'yesno', picks: [{ id: 'm19-sun' }], question: '자살하면 편해질까요?' });
  assert.equal(r.summary, CARE);
  assert.equal(r.yesno, undefined);
  assert.equal(r.care, true);
  assert.match(CARE, /109/);
  assert.deepEqual(checkText(CARE), []);
  // 흔한 과장 표현은 평소대로
  const plain = freeReading(LIB, { genre: 'yesno', picks: [{ id: 'm19-sun' }], question: '배고파 죽겠어요' });
  assert.ok(plain.yesno);
  assert.equal(plain.care, undefined);
});

test('예/아니오 주제에 예·아니오로 답하기 어려운 물음이 오면 기울기를 가볍게 보라고 알린다', () => {
  const picks = [{ id: 'm19-sun' }];
  const open = freeReading(LIB, { genre: 'yesno', picks, question: '언제 연락 올까요?' });
  assert.equal(open.yesno.note, NOT_YESNO);
  assert.equal(open.yesno.lean, FOOL.upright.yesno.lean);
  assert.deepEqual(checkText(NOT_YESNO), []);
  for (const q of ['그 사람이 다시 연락할까요?', '고백할까요 말까요', '', '요즘 너무 힘들어요']) {
    assert.equal(freeReading(LIB, { genre: 'yesno', picks, question: q }).yesno.note, undefined, q);
  }
  // 다른 주제에는 기울기 자체가 없다
  assert.equal(freeReading(LIB, { genre: 'love', picks: LOVE, question: '언제 연락 올까요?' }).yesno, undefined);
});

test('전수 점검(실제 카드 문장): 모든 주제 × 78장 × 정·역 × 고민 꼴에서 말투 통과, 두 문장 이하', () => {
  let n = 0;
  for (const g of GENRES) for (const card of CARDS) for (const reversed of [false, true]) {
    const picks = g.spread.map(() => ({ id: card.id, reversed }));
    for (const q of ['잘 될까요?', '요즘 너무 힘들어요', '이직할까요 말까요', '언제 연락 올까요?']) {
      const r = freeReading(CARD_LIB, { genre: g.id, picks, question: q });
      assert.deepEqual(checkText(r.summary), [], `${g.id} ${card.id} ${q}: ${r.summary}`);
      assert.ok(sentences(r.summary).length <= 2, `${g.id} ${card.id} ${q}: ${r.summary}`);
      assert.ok(!r.summary.includes(q), r.summary);
      n++;
    }
  }
  assert.equal(n, GENRES.length * 78 * 2 * 4);
});

test('뽑은 카드가 모자라도 던지지 않고 예전 요약으로 돌아간다', () => {
  const short = [{ id: 'cups-02' }];
  assert.doesNotThrow(() => freeReading(LIB, { genre: 'love', picks: short, question: '그 사람이 다시 연락할까요?' }));
  assert.equal(sum('love', short, '그 사람이 다시 연락할까요?'), freeReading(LIB, { genre: 'love', picks: short }).summary);
});
