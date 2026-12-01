import { test } from 'node:test';
import assert from 'node:assert/strict';
import { focusText, chipParts, teacherHint, ASK_EXAMPLES, MSG } from '../public/js/taro/ritual-msg.js';
import { GENRES, genreById } from '../public/js/taro/genres.js';

test('집중 줄: 주제 · 고민, 줄바꿈과 겹친 공백은 한 칸으로', () => {
  assert.equal(focusText(genreById('love'), '  그 사람이\n\n다시   연락할까요? '), '연애 · 그 사람이 다시 연락할까요?');
});

test('집중 줄: 고민을 비우면 주제만, 주제가 없으면 빈 글자', () => {
  assert.equal(focusText(genreById('money'), '   '), '재물');
  assert.equal(focusText(null, '고민'), '');
});

test('주제 버튼: 괄호 안 설명은 작은 줄로 내리고 카드 장 수를 붙인다', () => {
  assert.deepEqual(chipParts(genreById('life')), { name: '종합', note: '인생 고민 · 10장' });
  assert.deepEqual(chipParts(genreById('love')), { name: '연애', note: '3장' });
  assert.deepEqual(chipParts(genreById('today')), { name: '오늘의 타로', note: '1장' });
});

test('주제를 고르면 선생님(AI 타로 선생님이라고 밝힘)과 장 수를 알려 준다', () => {
  assert.equal(teacherHint(genreById('love')), '루나 AI 타로 선생님 카드 3장으로 봐 드려요');
  assert.equal(teacherHint(null), '주제를 하나 골라 주세요');
});

test('주제마다 고민 예시가 있다(물음표로 끝나는 한 문장)', () => {
  for (const g of GENRES) assert.match(ASK_EXAMPLES[g.id] || '', /^예: .{6,40}\?$/, g.id);
});

test('고르는 동안 안내: 고민을 떠올리며 N장, 고른 수', () => {
  const m = MSG.picking({ need: 3, picked: [1] });
  assert.match(m, /고민을 떠올리며/);
  assert.match(m, /<em>3장<\/em>/);
  assert.match(m, /\(1\/3\)/);
});

test('섞는 동안 안내도 고민을 떠올리게 한다', () => {
  assert.match(MSG.shuffling({}), /고민을 떠올리/);
});

test('주제 없이 섞기를 누르면 안내 글자가 바뀐다(화면 낭독기가 읽게)', async () => {
  const { PICK_FIRST } = await import('../public/js/taro/ritual-msg.js');
  assert.match(PICK_FIRST || '', /주제.*골라 주세요$/);
  assert.notEqual(PICK_FIRST, teacherHint(null));
});

test('주제마다 선생님 얼굴 그림과 인사 음성 파일이 있다(의식 화면이 쓰는 상대 경로)', async () => {
  const { teacherFace, teacherHello } = await import('../public/js/taro/ritual-msg.js');
  const { existsSync } = await import('node:fs');
  for (const g of GENRES) {
    assert.equal(teacherFace(g), `img/teachers/${g.teacherId}.webp`);
    assert.equal(teacherHello(g), `audio/teachers/${g.teacherId}-hello.mp3`);
    for (const p of [teacherFace(g), teacherHello(g)]) assert.ok(existsSync(new URL(`../public/${p}`, import.meta.url)), p);
  }
});

test('선생님 얼굴 설명 글자: AI로 만든 이미지라고 밝힌다', async () => {
  const { faceAlt } = await import('../public/js/taro/ritual-msg.js');
  assert.equal(faceAlt(genreById('love')), '루나 선생님(AI로 만든 이미지)');
});

test('선생님 줄은 두 줄로 끊어도 한 문장으로 읽힌다', async () => {
  const { teacherHintParts } = await import('../public/js/taro/ritual-msg.js');
  assert.deepEqual(teacherHintParts(genreById('life')), ['선월 AI 타로 선생님', '카드 10장으로 봐 드려요']);
  assert.equal(teacherHintParts(genreById('love')).join(' '), teacherHint(genreById('love')));
});
