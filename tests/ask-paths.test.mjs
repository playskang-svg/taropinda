// 주제 → 상황 → 질문 칩 문구. 손님에게 보이고 고민 칸에 그대로 들어가므로 말투·분류·무료 풀이까지 함께 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASK_PATHS } from '../public/js/taro/ask-paths.js';
import { GENRES } from '../public/js/taro/genres.js';
import { checkText } from '../src/reading/check-text.js';
import { asks, crisis, openAsk, leaveOrStay } from '../src/reading/worry.js';
import { freeReading } from '../src/reading/build.js';
import { WORRY_LEAD } from '../src/reading/frames.js';
import LIB from '../src/reading/cards.gen.js';

const len = s => [...String(s)].length;
const IDS = ['cups-02', 'wands-03', 'swords-04', 'pentacles-06', 'cups-09', 'wands-06', 'swords-06', 'pentacles-03', 'cups-07', 'wands-08'];

test('주제 9개마다 상황 3~4개, 상황마다 질문 2~3개', () => {
  assert.deepEqual(Object.keys(ASK_PATHS).sort(), GENRES.map(g => g.id).sort());
  for (const g of GENRES) {
    const sits = ASK_PATHS[g.id];
    assert.ok(sits.length >= 3 && sits.length <= 4, `${g.id}: ${sits.length}`);
    assert.equal(new Set(sits.map(s => s.label)).size, sits.length, `${g.id}: 겹치는 상황 이름`);
    for (const s of sits) assert.ok(s.questions.length >= 2 && s.questions.length <= 3, `${g.id} ${s.label}`);
  }
});

test('상황 칩: 짧은 이름, 해요체 한 문장(물음 아님)', () => {
  for (const g of GENRES) for (const s of ASK_PATHS[g.id]) {
    assert.ok(len(s.label) >= 2 && len(s.label) <= 8 && !/[.?!]$/.test(s.label), `${g.id}: ${s.label}`);
    assert.match(s.say, /요\.$/, s.say);
    assert.ok(len(s.say) >= 6 && len(s.say) <= 24, s.say);
    assert.deepEqual(checkText(s.say), [], s.say);
    assert.equal(asks(s.say), false, s.say);
    assert.equal(crisis(s.say), false, s.say);
  }
});

test('질문 칩: 해요체 물음, 어디에도 겹치지 않음', () => {
  const seen = new Set();
  for (const g of GENRES) for (const s of ASK_PATHS[g.id]) for (const q of s.questions) {
    assert.match(q, /요\?$/, q);
    assert.ok(len(q) >= 6 && len(q) <= 26, q);
    assert.deepEqual(checkText(q), [], q);
    assert.equal(asks(q), true, q);
    assert.equal(crisis(q), false, q);
    assert.ok(!seen.has(q), `겹침: ${q}`);
    seen.add(q);
  }
});

test('예/아니오 주제의 질문은 모두 예·아니오로 답할 수 있다', () => {
  for (const s of ASK_PATHS.yesno) for (const q of s.questions) assert.equal(openAsk(`${s.say} ${q}`), false, q);
});

test('직업 주제에는 떠날지 남을지를 묻는 상황이 있다(두 갈래 카드가 나오게)', () => {
  assert.ok(ASK_PATHS.career.some(s => s.questions.every(leaveOrStay)));
});

test('칩으로 만든 고민은 무료 풀이 첫 문장이 고민을 가리킨다(돌봄 문장으로 바뀌지 않음)', () => {
  for (const g of GENRES) {
    const picks = g.spread.map((_, k) => ({ id: IDS[k % IDS.length] }));
    for (const s of ASK_PATHS[g.id]) for (const q of s.questions) {
      const question = `${s.say} ${q}`;
      assert.deepEqual(checkText(question), [], question);
      const r = freeReading(LIB, { genre: g.id, picks, question });
      assert.ok(r.summary.startsWith(g.id === 'yesno' ? '질문에 대한 답으로 ' : `${WORRY_LEAD} `), `${g.id}: ${r.summary}`);
      assert.equal(r.care, undefined, question);
    }
  }
});
