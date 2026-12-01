// 무료·유료 풀이 조립. 카드 문장(lib = cards.gen.js)과 손으로 쓴 뼈대(frames)를 엮는 순수 함수.
import { cardById } from '../../public/js/taro/cards.js';
import { genreById, ROLES, paidTitles } from '../../public/js/taro/genres.js';
import { josa } from '../../public/js/taro/josa.js';
import { ROLE_FRAME, PATTERN_TEXT, TIMING, DISCLAIMER, CLOSING } from './frames.js';
import { patternsOf } from './rules.js';

// shortcut: 문장이 아직 없는 카드(78장 완성 전)는 이 자리표시 문장으로 대신한다. 78장이 다 들어가면 쓰이지 않는다.
const PLACEHOLDER = {
  keywords: [], yesno: { lean: 'wait', line: '이 카드의 풀이 문장은 곧 채워질 예정이에요.' },
  block: { line: '이 카드의 풀이 문장은 곧 채워질 예정이에요.', detail: [], advice: '지금 마음에 떠오르는 생각을 한 줄로 적어 보세요.' },
};

const ida = w => josa(w, '이에요/예요');
const patternText = p => (p.kind === 'suit' ? PATTERN_TEXT.suit[p.key] : p.kind === 'rank' ? PATTERN_TEXT.rank[p.key] : PATTERN_TEXT[p.kind]);

// 뽑힌 카드마다 자리·방향·문장을 모은다
function expand(lib, genreId, picks) {
  const genre = genreById(genreId);
  if (!genre) throw new Error(`unknown genre: ${genreId}`);
  const cards = picks.map((p, i) => {
    const card = cardById(p.id);
    const reversed = !!p.reversed;
    const side = lib.cards?.[p.id]?.[reversed ? 'reversed' : 'upright'];
    const block = side?.[genre.content] || PLACEHOLDER.block;
    const role = genre.spread[i];
    return {
      id: p.id, ko: card.ko, reversed, role, roleLabel: ROLES[role].label, suit: card.suit,
      keywords: side?.keywords || PLACEHOLDER.keywords, line: block.line, detail: block.detail, advice: block.advice,
      yesno: side?.yesno || PLACEHOLDER.yesno,
      flipAdvice: lib.cards?.[p.id]?.[reversed ? 'upright' : 'reversed']?.[genre.content]?.advice,
    };
  });
  return { genre, cards, patterns: patternsOf(picks) };
}

const shortSummary = ({ cards, patterns }) => (patterns.length ? patternText(patterns[0]).short : cards[cards.length - 1].line);

export function freeReading(lib, { genre, picks }) {
  const x = expand(lib, genre, picks);
  const out = {
    cards: x.cards.map(({ id, ko, reversed, role, roleLabel, keywords, line }) => ({ id, ko, reversed, role, roleLabel, keywords, line })),
    summary: shortSummary(x),
  };
  if (genre === 'yesno') out.yesno = x.cards[0].yesno;
  return out;
}

export function ruleSummary(lib, { genre, picks }) {
  const x = expand(lib, genre, picks);
  const last = x.cards[x.cards.length - 1];
  const words = [...new Set(x.cards.map(c => c.keywords[0]).filter(Boolean))].slice(0, 5);
  const adviceCard = x.cards.find(c => c.role === 'advice') || last;
  const paras = [
    x.patterns.length ? `${patternText(x.patterns[0]).short} ${last.line}` : last.line,
    x.cards.length === 1
      ? (last.keywords.length ? `이 카드의 열쇠말은 ${ida(last.keywords.join(', '))}. 한 장이 지금 마음에 가장 필요한 이야기를 짚어 주고 있어요.` : '한 장이 지금 마음에 가장 필요한 이야기를 짚어 주고 있어요.')
      : words.length ? `이번 풀이의 열쇠말은 ${ida(words.join(', '))}. 카드마다 결은 달라도 이 말들이 한 방향을 가리키고 있어요.` : '카드마다 결은 달라도 지금의 마음을 한 방향으로 비춰 주고 있어요.',
    `지금 할 수 있는 일부터 시작해 보세요. ${adviceCard.advice}`,
  ];
  if (x.patterns.length) paras.push(patternText(x.patterns[0]).long);
  return paras;
}

const CAUTION_ROLES = ['obstacle', 'c-cross', 'leak', 'variable'];

export function paidReading(lib, { genre, picks, question = '' }) {
  const x = expand(lib, genre, picks);
  const { cards, patterns } = x;
  const g = x.genre;
  const first = cards[0], last = cards[cards.length - 1];
  const names = cards.map(c => c.ko);

  const cover = [
    `${g.teacher} 선생님이 ${cards.length}장의 카드로 ${g.label} 흐름을 읽어 드려요.`,
    cards.length === 1 ? `뽑힌 카드는 ${names[0]} 한 장이에요.` : `뽑힌 카드는 ${names.join(', ')} 이렇게 ${cards.length}장이에요.`,
  ];
  const cardParas = cards.flatMap(c => [
    `${ROLE_FRAME[c.role](c.ko, c.reversed)} ${c.line}`, ...c.detail, c.advice,
  ]);
  const flow = cards.length === 1
    ? [first.detail[1] || first.line]
    : [
      ...patterns.map(p => patternText(p).long),
      `${first.roleLabel}의 ${first.ko}에서 시작해 ${last.roleLabel}의 ${last.ko}까지 이어지는 흐름이에요.`,
    ];
  const timing = [TIMING[last.suit || 'major'], last.advice];
  const rev = cards.filter(c => c.reversed).map(c => c.advice);
  const roleCaution = cards.filter(c => CAUTION_ROLES.includes(c.role)).map(c => c.advice);
  const caution = rev.length ? rev : roleCaution.length ? roleCaution
    : [`흐름이 거꾸로 바뀌면 이런 점을 조심하세요. ${first.flipAdvice || first.advice}`];

  const T = paidTitles(g);
  return {
    title: T[0],
    // 글자(코드 포인트) 단위로 자른다: 화면·서버 저장과 같은 기준이고 이모지가 반으로 잘리지 않는다
    question: [...String(question)].slice(0, 500).join(''),
    chapters: [
      { id: 'cover', title: T[0], paragraphs: cover },
      { id: 'cards', title: T[1], paragraphs: cardParas },
      { id: 'flow', title: T[2], paragraphs: flow },
      { id: 'timing', title: T[3], paragraphs: timing },
      { id: 'caution', title: T[4], paragraphs: caution },
      { id: 'summary', title: T[5], paragraphs: ruleSummary(lib, { genre, picks }) },
      { id: 'closing', title: T[6], paragraphs: [CLOSING[g.teacher], DISCLAIMER] },
    ],
  };
}
