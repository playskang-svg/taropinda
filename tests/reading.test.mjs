import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeReading, paidReading, ruleSummary } from '../src/reading/build.js';
import { PATTERN_TEXT } from '../src/reading/frames.js';
import { genreById, ROLES } from '../public/js/taro/genres.js';
import { CARDS } from '../public/js/taro/cards.js';
import { checkText } from '../tools/check-cards.mjs';

// 견본 라이브러리: 바보 문장을 78장 모두에 돌려 쓴다
const FOOL = JSON.parse(readFileSync(new URL('./fixtures/cards/m00-fool.json', import.meta.url), 'utf8'));
const LIB = { version: 't', count: 78, cards: Object.fromEntries(CARDS.map(c => [c.id, { ...FOOL, id: c.id }])) };

const PICKS = {
  love: [{ id: 'm16-tower' }, { id: 'cups-01', reversed: true }, { id: 'wands-07' }],
  reunion: [{ id: 'cups-02' }, { id: 'cups-05', reversed: true }, { id: 'm18-moon' }, { id: 'swords-11' }, { id: 'pentacles-14', reversed: true }],
  today: [{ id: 'm17-star' }],
  yesno: [{ id: 'm00-fool', reversed: true }],
  life: CARDS.slice(20, 30).map((c, i) => ({ id: c.id, reversed: i % 3 === 0 })),
};
const ORDER = ['cover', 'cards', 'flow', 'timing', 'caution', 'summary', 'closing'];
const ALL_PATTERN = [PATTERN_TEXT.majors, PATTERN_TEXT.reversed, PATTERN_TEXT.upright, ...Object.values(PATTERN_TEXT.suit), ...Object.values(PATTERN_TEXT.rank)].flatMap(v => [v.short, v.long]);

for (const [genre, picks] of Object.entries(PICKS)) {
  test(`${genre}: 무료 풀이`, () => {
    const r = freeReading(LIB, { genre, picks });
    const g = genreById(genre);
    assert.equal(r.cards.length, g.spread.length);
    assert.deepEqual(r.cards.map(c => c.roleLabel), g.spread.map(x => ROLES[x].label));
    r.cards.forEach((c, i) => {
      const side = picks[i].reversed ? 'reversed' : 'upright';
      assert.deepEqual(c.keywords, FOOL[side].keywords);
      assert.equal(c.line, FOOL[side][g.content].line);
      assert.equal(c.reversed, !!picks[i].reversed);
    });
    assert.deepEqual(checkText(r.summary), []);
    assert.equal('yesno' in r, genre === 'yesno');
    if (genre === 'yesno') assert.deepEqual(r.yesno, FOOL.reversed.yesno);
  });

  test(`${genre}: 유료 풀이`, () => {
    const r = paidReading(LIB, { genre, picks, question: '<b>그 사람</b> 마음이 궁금해요' });
    assert.deepEqual(r.chapters.map(c => c.id), ORDER);
    assert.ok(r.title);
    for (const ch of r.chapters) {
      assert.ok(ch.title && ch.paragraphs.length, ch.id);
      for (const p of ch.paragraphs) assert.deepEqual(checkText(p), [], `${ch.id}: ${p}`);
    }
    const flow = r.chapters.find(c => c.id === 'flow').paragraphs.join(' ');
    if (picks.length === 1) for (const t of ALL_PATTERN) assert.ok(!flow.includes(t), t);
    assert.deepEqual(r.chapters.find(c => c.id === 'summary').paragraphs, ruleSummary(LIB, { genre, picks }));
  });
}

test('1장 규칙 총평은 여러 장 흐름을 지어내지 않음', () => {
  for (const genre of ['today', 'yesno']) assert.ok(!ruleSummary(LIB, { genre, picks: PICKS[genre] }).join(' ').includes('카드마다'), genre);
});

test('규칙 총평은 3~4문단', () => {
  for (const [genre, picks] of Object.entries(PICKS)) {
    const s = ruleSummary(LIB, { genre, picks });
    assert.ok(s.length >= 3 && s.length <= 4, `${genre}: ${s.length}`);
  }
});

test('무료 요약: 패턴이 있으면 첫 패턴 short, 없으면 마지막 카드 line', () => {
  assert.equal(freeReading(LIB, { genre: 'love', picks: [{ id: 'm16-tower' }, { id: 'm13-death' }, { id: 'cups-03' }] }).summary, PATTERN_TEXT.majors.short);
  assert.equal(freeReading(LIB, { genre: 'today', picks: PICKS.today }).summary, FOOL.upright.general.line);
});

test('문장이 아직 없는 카드도 멈추지 않음', () => {
  const r = freeReading({ cards: {} }, { genre: 'love', picks: PICKS.love });
  assert.equal(r.cards.length, 3);
  for (const c of r.cards) assert.deepEqual(checkText(c.line), []);
});

test('유료 풀이의 고민은 글자(코드 포인트) 단위로 500자까지: 이모지가 반으로 잘리지 않는다', () => {
  const q = '가' + '😀'.repeat(300); // 301자, UTF-16 으로는 601칸
  assert.equal(paidReading(LIB, { genre: 'love', picks: PICKS.love, question: q }).question, q);
  const long = '😀'.repeat(600);
  assert.equal([...paidReading(LIB, { genre: 'love', picks: PICKS.love, question: long }).question].length, 500);
});
