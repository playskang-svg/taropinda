import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patternsOf } from '../src/reading/rules.js';
import { ROLE_FRAME, PATTERN_TEXT, TIMING, DISCLAIMER, CLOSING } from '../src/reading/frames.js';
import { GENRES } from '../public/js/taro/genres.js';
import { ROLES } from '../public/js/taro/genres.js';
import { checkText } from '../tools/check-cards.mjs';

const kinds = picks => patternsOf(picks).map(p => p.kind + ':' + p.key);

test('1장·2장은 배열 규칙 없음', () => {
  assert.deepEqual(patternsOf([{ id: 'm00-fool' }]), []);
  assert.deepEqual(patternsOf([{ id: 'm00-fool' }, { id: 'm13-death' }]), []);
});

test('메이저 쏠림 + 모두 정방향', () => {
  assert.deepEqual(patternsOf([{ id: 'm00-fool' }, { id: 'm13-death' }, { id: 'cups-02' }]).map(p => p.kind), ['majors', 'upright']);
});

test('수트 쏠림·역방향 쏠림·같은 숫자', () => {
  assert.deepEqual(kinds([{ id: 'cups-02', reversed: true }, { id: 'cups-05', reversed: true }, { id: 'wands-02' }]), ['suit:cups', 'reversed:', 'rank:2']);
});

test('궁정 계급도 같은 숫자로 봄', () => {
  assert.deepEqual(kinds([{ id: 'cups-13' }, { id: 'swords-13', reversed: true }, { id: 'm17-star' }, { id: 'wands-04' }]), ['rank:13']);
});

test('모든 자리 문장이 카드 이름을 담고 말투 검사 통과', () => {
  for (const k of Object.keys(ROLES)) {
    assert.equal(typeof ROLE_FRAME[k], 'function', k);
    for (const [ko, rev] of [['탑', false], ['컵 에이스', true], ['펜타클 7', false], ['달', true]]) {
      const s = ROLE_FRAME[k](ko, rev);
      assert.match(s, new RegExp(ko), k);
      assert.deepEqual(checkText(s), [], `${k}: ${s}`);
    }
  }
  assert.match(ROLE_FRAME.past('컵 에이스', true), /역방향/);
  assert.doesNotMatch(ROLE_FRAME.past('컵 에이스', false), /역방향/);
});

test('패턴·속도·고지 문장은 말투 검사 통과', () => {
  const texts = [DISCLAIMER, ...Object.values(TIMING)];
  const pt = PATTERN_TEXT;
  for (const v of [pt.majors, pt.reversed, pt.upright, ...Object.values(pt.suit), ...Object.values(pt.rank)]) texts.push(v.short, v.long);
  assert.equal(Object.keys(pt.rank).length, 14);
  assert.deepEqual(Object.keys(TIMING).sort(), ['cups', 'major', 'pentacles', 'swords', 'wands']);
  for (const t of texts) assert.deepEqual(checkText(t), [], t);
  // 규칙은 '절반 이상'·'2장 이상'에서 켜지므로 '넘게'라고 쓰면 사실과 다르다
  for (const t of texts) assert.ok(!t.includes('넘게'), t);
  assert.match(DISCLAIMER, /타로의 상징으로 지금 마음과 흐름을 비춰 보는 해석입니다\. 좋은 흐름은 더 살리고, 막힌 곳은 미리 알아 피해 갈 수 있도록 돕습니다\./);
  assert.match(DISCLAIMER, /의료/);
  for (const t of Object.values(TIMING)) assert.match(t, /흔히/);
});

test('선생님마다 맺음 한 줄이 있고 말투 검사 통과', () => {
  for (const g of GENRES) {
    assert.ok(CLOSING[g.teacher], g.teacher);
    assert.deepEqual(checkText(CLOSING[g.teacher]), [], g.teacher);
  }
});


test('고민 첫 문장·돌봄·예/아니오 안내 문장도 말투 검사 통과', async () => {
  const { WORRY_LEAD, FORK_FRAME, CARE, NOT_YESNO } = await import('../src/reading/frames.js');
  const fork = `${WORRY_LEAD} ${FORK_FRAME('바보', false, '펜타클 10', true)}`;
  assert.equal(fork, '적어 주신 고민부터 보면 떠나는 쪽에는 바보 카드가, 남는 쪽에는 역방향 펜타클 10 카드가 나왔어요.');
  for (const t of [fork, CARE, NOT_YESNO, `${WORRY_LEAD} ${ROLE_FRAME.future('완드 7 카드', false)}`]) assert.deepEqual(checkText(t), [], t);
});
