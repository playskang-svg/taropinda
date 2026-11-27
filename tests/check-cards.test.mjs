import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkCard, checkText } from '../tools/check-cards.mjs';

const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const copy = () => structuredClone(FOOL);
const has = (problems, re) => assert.ok(problems.some(p => re.test(p)), `${re} 없음: ${JSON.stringify(problems)}`);

test('견본 바보 카드는 통과', () => {
  assert.deepEqual(checkCard(FOOL, 'm00-fool'), []);
});

test('장르 빠짐', () => {
  const c = copy(); delete c.upright.money;
  has(checkCard(c, c.id), /^upright\.money: 없음/);
});

test('키워드 개수', () => {
  const c = copy(); c.upright.keywords = ['a', 'b'];
  has(checkCard(c, c.id), /upright\.keywords: 3개여야 함/);
});

test('예/아니오 기울기 값', () => {
  const c = copy(); c.upright.yesno.lean = 'maybe';
  has(checkCard(c, c.id), /upright\.yesno\.lean/);
});

test('line 길이', () => {
  const c = copy(); c.upright.love.line = '짧아요.';
  has(checkCard(c, c.id), /upright\.love\.line: 길이/);
  const d = copy(); d.upright.love.line = '가'.repeat(70) + '요.';
  has(checkCard(d, d.id), /upright\.love\.line: 길이/);
});

test('detail 문단 수·길이·문장 수', () => {
  const one = copy(); one.reversed.exam.detail = one.reversed.exam.detail.slice(0, 1);
  has(checkCard(one, one.id), /reversed\.exam\.detail/);
  const four = copy(); four.reversed.exam.detail = [...four.reversed.exam.detail, ...four.reversed.exam.detail];
  has(checkCard(four, four.id), /reversed\.exam\.detail/);
  const short = copy(); short.reversed.exam.detail[0] = '너무 짧은 문단이에요.';
  has(checkCard(short, short.id), /reversed\.exam\.detail/);
  const long = copy(); long.reversed.exam.detail[0] = '길게 이어지는 문단이에요 '.repeat(20).trim() + '.';
  has(checkCard(long, long.id), /reversed\.exam\.detail/);
  const many = copy(); many.reversed.exam.detail[0] = '하나예요. 둘이에요. 셋이에요. 넷이에요. 이 문단은 문장이 너무 많아서 걸러져야 해요.';
  has(checkCard(many, many.id), /reversed\.exam\.detail/);
});

test('advice 길이', () => {
  const c = copy(); c.upright.life.advice = '하세요.';
  has(checkCard(c, c.id), /upright\.life\.advice: 길이/);
});

test('금지어', () => {
  const c = copy(); c.upright.general.line = '이 풀이는 재미와 참고용으로만 봐 주세요.';
  has(checkCard(c, c.id), /금지어: 재미와 참고용/);
  has(checkText('반드시 이루어지는 흐름이에요.'), /금지어: 반드시 이루어/);
  has(checkText('100% 확실해요.'), /금지어: 100%/);
});

test('반말·평서 말투', () => {
  has(checkText('새 출발을 뜻한다.'), /말투/);
  has(checkText('새 출발이야.'), /말투/);
  assert.deepEqual(checkText('좋아요. 그렇습니다! 해 볼까요? 해 보세요.'), []);
  assert.deepEqual(checkText('가는 중이라는 거죠. 그렇지요.'), []);   // ~죠·~지요도 해요체
});

test('마크다운', () => {
  has(checkText('**새 출발**이에요.'), /마크다운/);
  has(checkText('# 제목이에요.'), /마크다운/);
});

test('line 중복', () => {
  const c = copy(); c.reversed.love.line = c.upright.love.line;
  has(checkCard(c, c.id), /line 중복/);
});

test('없는 id', () => {
  has(checkCard({ ...copy(), id: 'm99-nope' }, 'm99-nope'), /^id/);
});
