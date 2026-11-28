import { existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEACHERS, teacherById, teacherOfGenre } from '../public/js/taro/teachers.js';
import { GENRES } from '../public/js/taro/genres.js';
import { checkText } from '../src/reading/check-text.js';

const IDS = ['byeori', 'luna', 'harin', 'soul', 'doyun', 'seojin', 'jia', 'seonwol'];

test('선생님 8명, id 목록이 정해진 것과 같다', () => {
  assert.deepEqual(TEACHERS.map(t => t.id), IDS);
  for (const id of IDS) assert.equal(teacherById(id).id, id);
  assert.equal(teacherById('nobody'), undefined);
});

test('장르 9개마다 선생님이 이름·id로 맞는다', () => {
  assert.equal(GENRES.length, 9);
  for (const g of GENRES) {
    const t = teacherOfGenre(g.id);
    assert.equal(t.name, g.teacher, g.id);
    assert.equal(g.teacherId, t.id, g.id);
    assert.ok(t.genres.includes(g.id), g.id);
  }
});

test('손님에게 보이는 글은 금지어·말투·마크다운 검사를 통과한다', () => {
  for (const t of TEACHERS) {
    // title·career·moments 는 명사·'~때'로 끝나는 짧은 이름표라 말투 검사는 빼고 금지어·마크다운만 본다
    const labels = [t.title, ...t.career, ...t.moments];
    for (const s of labels) assert.deepEqual(checkText(s).filter(x => !x.startsWith('말투')), [], `${t.id}: ${s}`);
    const sentences = [t.concept, ...t.voice.samples, ...t.faq.flatMap(([, a]) => [a])];
    for (const s of sentences) assert.deepEqual(checkText(s), [], `${t.id}: ${s}`);
    // 질문은 손님이 선생님께 묻는 말이라 '~까요?'·'~나요?' 로 끝나도 된다(검사는 '요'로 끝나면 통과)
    for (const s of [...t.questions, ...t.faq.map(([q]) => q)]) assert.deepEqual(checkText(s), [], `${t.id}: ${s}`);
  }
});

test('개수: 질문 4, 순간 3, FAQ 3~5, 경력 2줄, 샘플 3, 질문 겹침 없음', () => {
  const allQ = [];
  for (const t of TEACHERS) {
    assert.equal(t.questions.length, 4, t.id);
    assert.equal(t.moments.length, 3, t.id);
    assert.ok(t.faq.length >= 3 && t.faq.length <= 5, t.id);
    assert.equal(t.career.length, 2, t.id);
    assert.equal(t.voice.samples.length, 3, t.id);
    assert.ok(['f', 'm'].includes(t.gender), t.id);
    assert.equal(t.hello, true, t.id);   // 인사 음성: ElevenLabs 로 만든 public/audio/teachers/<id>-hello.mp3
    assert.ok(existsSync(new URL(`../public/audio/teachers/${t.id}-hello.mp3`, import.meta.url)), t.id + ' hello mp3');
    assert.ok(t.tts.voice && t.tts.who, t.id);
    assert.match(t.look, /3:4/, t.id);
    allQ.push(...t.questions);
  }
  assert.equal(new Set(allQ).size, allQ.length);
});

test('선생님 말은 해요체(합쇼체 ~니다 없음): 인사 음성이 이 문장을 읽는다', () => {
  for (const t of TEACHERS) for (const s of [t.concept, ...t.voice.samples]) assert.doesNotMatch(s, /니다[.?!]?(\s|$)/, `${t.id}: ${s}`);
});

test('목소리는 선생님마다 다르다', () => {
  const v = TEACHERS.map(t => t.tts.voice);
  assert.equal(new Set(v).size, v.length);
  assert.deepEqual(v, ['coral', 'marin', 'sage', 'ash', 'onyx', 'cedar', 'shimmer', 'ballad']);
});
