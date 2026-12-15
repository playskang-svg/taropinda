// 검색·패밀리 연결: 첫 화면 메타, sitemap·robots, 카드 사전, 형제 사이트 링크
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CARDS } from '../public/js/taro/cards.js';
import { resultHtml } from '../public/js/taro/result-view.js';
import { genreById } from '../public/js/taro/genres.js';
import { familyHtml, crossFor } from '../public/js/taro/family.js';

const pub = f => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('첫 화면: canonical·og:image·JSON-LD·GA4', () => {
  const h = pub('index.html');
  for (const s of ['rel="canonical" href="https://taro.pinda.kr/"', 'og:image', 'application/ld+json', 'G-V0SNJ0D0Y9', 'href="/cards/"']) assert.ok(h.includes(s), s);
});

test('robots.txt 에 sitemap 줄, sitemap 에 카드 78장', () => {
  assert.match(pub('robots.txt'), /^Sitemap: https:\/\/taro\.pinda\.kr\/sitemap\.xml$/m);
  const sm = pub('sitemap.xml');
  for (const c of CARDS) assert.ok(sm.includes(`/cards/${c.id}/`), c.id);
});

test('카드 페이지: 78장 모두 있고 주제별 상세 문장(유료 몫)은 싣지 않는다', () => {
  for (const c of CARDS) {
    assert.ok(existsSync(new URL(`../public/cards/${c.id}/index.html`, import.meta.url)), c.id);
  }
  const d = JSON.parse(readFileSync(new URL('../content/cards/m06-lovers.json', import.meta.url), 'utf8'));
  const h = pub('cards/m06-lovers/index.html');
  assert.ok(h.includes(d.upright.love.line));
  assert.ok(!h.includes(d.upright.love.detail[0]));
  assert.ok(h.includes('data-family="palja"'));
});

test('패밀리 묶음은 핀다 사주 5곳을 모두 보여 주고 형제 4곳에 클릭 이벤트를 단다', () => {
  const h = familyHtml();
  assert.equal((h.match(/data-family=/g) || []).length, 4);
  for (const host of ['saju.pinda.kr', 'palja.pinda.kr', 'taro.pinda.kr', 'insang.pinda.kr', 'fortune.pinda.kr']) {
    assert.ok(h.includes(host), host);
  }
});

test('연애 결과 아래 사주핀다AI 궁합 링크, 돌봄 문장일 때는 없음', () => {
  const reading = { cards: [{ ko: '탑', reversed: false, roleLabel: '과거', keywords: ['a'], line: 'b' }], summary: 's' };
  assert.ok(resultHtml({ reading, genre: genreById('love'), plan: null }).includes(crossFor('love').url));
  assert.ok(!resultHtml({ reading: { ...reading, care: true }, genre: genreById('love'), plan: null }).includes('r-family'));
});