import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultHtml } from '../public/js/taro/result-view.js';
import { genreById, paidTitles } from '../public/js/taro/genres.js';

const reading = {
  cards: [
    { id: 'm16-tower', ko: '탑', reversed: false, roleLabel: '과거', keywords: ['급변', '깨달음', '<b>해방</b>'], line: '무너진 자리에서 새 길이 보여요.' },
    { id: 'cups-01', ko: '컵 에이스', reversed: true, roleLabel: '현재', keywords: ['막힌 마음', '서운함', '회복'], line: '마음을 꺼내기 어려운 때예요.' },
  ],
  summary: '큰 카드가 많이 나와서 삶의 흐름이 크게 움직이는 때예요.',
};

test('카드마다 이름·방향·키워드·한 줄, 전체 한 문장', () => {
  const h = resultHtml({ reading, genre: genreById('love'), plan: { id: 't3', price: 9900 }, owner: false, drawId: 'Dabc' });
  for (const t of ['탑', '컵 에이스', '과거', '현재', '정방향', '역방향', '급변', '무너진 자리에서', reading.summary]) assert.ok(h.includes(t), t);
});

test('글자는 이스케이프', () => {
  const h = resultHtml({ reading, genre: genreById('love'), plan: null, owner: false, drawId: 'D1' });
  assert.ok(h.includes('&lt;b&gt;해방&lt;/b&gt;'));
  assert.ok(!h.includes('<b>해방'));
});

test('유료 장르: 선생님·가격이 적힌 활성 버튼(뽑기 id)', () => {
  const h = resultHtml({ reading, genre: genreById('love'), plan: { id: 't3', price: 9900 }, owner: false, drawId: 'D1' });
  assert.match(h, /루나 선생님 상세 풀이 열기 9,900원/);
  assert.match(h, /<button[^>]*class="paid"[^>]*data-order="D1"/);
  assert.doesNotMatch(h, /<button[^>]*class="paid"[^>]*disabled/);
});

test('유료 장르: 흐림 미리보기에 유료 장 제목이 보인다', () => {
  const h = resultHtml({ reading, genre: genreById('love'), plan: { id: 't3', price: 9900 }, owner: false, drawId: 'D1' });
  for (const t of paidTitles(genreById('love'))) assert.ok(h.includes(t), t);
  assert.ok(h.includes('루나 선생님 총평'));
  assert.match(h, /class="r-lock"/);
});

test('뽑기 id 가 없으면(서버 실패) 결제 버튼 없음', () => {
  const h = resultHtml({ reading, genre: genreById('love'), plan: { id: 't3', price: 9900 }, owner: false, drawId: null });
  assert.ok(!h.includes('class="paid"'));
});

test('무료 장르는 결제 버튼 없음', () => {
  const h = resultHtml({ reading: { ...reading, cards: reading.cards.slice(0, 1) }, genre: genreById('today'), plan: null, owner: false, drawId: 'D1' });
  assert.ok(!h.includes('class="paid"'));
  assert.ok(!h.includes('r-lock'));
});

test('운영자에게만 미리보기 링크', () => {
  const args = { reading, genre: genreById('love'), plan: { id: 't3', price: 9900 }, drawId: 'Dxyz' };
  assert.ok(!resultHtml({ ...args, owner: false }).includes('/reading/'));
  assert.match(resultHtml({ ...args, owner: true }), /href="\/reading\/Dxyz\/preview"/);
});

test('예/아니오 기울기', () => {
  const h = resultHtml({ reading: { ...reading, cards: reading.cards.slice(0, 1), yesno: { lean: 'wait', line: '조금 더 지켜보는 게 좋아요.' } }, genre: genreById('yesno'), plan: null, owner: false, drawId: 'D1' });
  assert.match(h, /지켜/);
  assert.ok(h.includes('조금 더 지켜보는 게 좋아요.'));
});

test('풀이가 없으면 다시 열어 달라는 안내', () => {
  const h = resultHtml({ reading: null, genre: genreById('love'), plan: null, owner: false, drawId: null });
  assert.match(h, /풀이는 잠시 뒤 다시 열어 주세요/);
  assert.match(h, /class="again"/);
});

test('적은 고민을 결과 맨 위에 다시 보여 준다(이스케이프, 비우면 없음)', () => {
  const base = { reading, genre: genreById('love'), plan: null, owner: false, drawId: 'D1' };
  const h = resultHtml({ ...base, question: '그 사람이 <b>다시</b> 연락할까요?' });
  assert.match(h, /<p class="r-q">그 사람이 &lt;b&gt;다시&lt;\/b&gt; 연락할까요\?<\/p>/);
  assert.ok(h.indexOf('r-q') < h.indexOf('r-sum'));
  assert.doesNotMatch(resultHtml(base), /r-q/);
  assert.doesNotMatch(resultHtml({ ...base, question: '   ' }), /r-q/);
});


test('예/아니오: 답하기 어려운 물음 안내는 기울기보다 먼저, 이스케이프해서 보인다', () => {
  const yesno = { lean: 'yes', line: '밝은 기운이 따라요.', note: '기울기는 <b>가볍게</b>만 봐 주세요.' };
  const h = resultHtml({ reading: { ...reading, cards: reading.cards.slice(0, 1), yesno }, genre: genreById('yesno'), plan: null, owner: false, drawId: 'D1' });
  assert.match(h, /<p class="r-soft">기울기는 &lt;b&gt;가볍게&lt;\/b&gt;만 봐 주세요\.<\/p>/);
  assert.ok(h.indexOf('r-soft') < h.indexOf('r-lean'));
  const plain = resultHtml({ reading: { ...reading, cards: reading.cards.slice(0, 1), yesno: { lean: 'yes', line: '밝은 기운이 따라요.' } }, genre: genreById('yesno'), plan: null, owner: false, drawId: 'D1' });
  assert.doesNotMatch(plain, /r-soft/);
});

test('위기 표현으로 돌봄 문장을 보일 때는 유료 풀이를 권하지 않는다', () => {
  const base = { genre: genreById('love'), plan: { id: 't3', price: 9900 }, owner: false, drawId: 'D1' };
  const h = resultHtml({ ...base, reading: { ...reading, care: true } });
  assert.doesNotMatch(h, /class="paid"/);
  assert.doesNotMatch(h, /r-lock/);
  assert.match(resultHtml({ ...base, reading }), /class="paid"/);
});
