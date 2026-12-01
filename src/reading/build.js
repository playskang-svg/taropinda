// 무료·유료 풀이 조립. 카드 문장(lib = cards.gen.js)과 손으로 쓴 뼈대(frames)를 엮는 순수 함수.
import { cardById } from '../../public/js/taro/cards.js';
import { genreById, ROLES, paidTitles } from '../../public/js/taro/genres.js';
import { josa } from '../../public/js/taro/josa.js';
import { ROLE_FRAME, FORK_FRAME, WORRY_LEAD, CARE, NOT_YESNO, PATTERN_TEXT, TIMING, DISCLAIMER, CLOSING } from './frames.js';
import { patternsOf } from './rules.js';
import { hasWorry, asks, crisis, openAsk, leaveOrStay } from './worry.js';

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

// 고민이 가장 자주 닿는 자리: [물음일 때, 털어놓는 말일 때]. 하나만 있으면 둘 다 그 자리다.
// 걸림돌·장애물·새는 곳·변수 자리는 넣지 않는다: 카드 한 줄은 자리를 모르고 쓰여서 밝은 카드가 놓이면 말이 어긋난다.
const HEART = {
  today: ['today'], yesno: ['answer'],
  love: ['future', 'present'], reunion: ['their-heart'], gunghap: ['bond'],
  money: ['chance', 'money-now'], career: ['seat-now'], exam: ['result'],
  life: ['c-outcome', 'c-present'],
};
// 뜻을 읽지 못한 고민에 이 카드 이름을 이어 붙이지 않는다(가족 건강 걱정에 "죽음 카드가 나왔어요"가 되지 않게)
const HEAVY = new Set(['m13-death']);

// 무료 풀이 첫 문장: 고민이 닿는 자리의 카드를 먼저 짚고 그 카드의 한 줄을 읽는다. 고민 글자는 쓰지 않는다.
// 짚을 카드가 없으면 ''을 돌려주고, 그때는 예전 요약이 나온다(던지지 않는다: 고르기는 이미 저장된 뒤다).
function worryOpening({ genre, cards, patterns }, question) {
  if (!hasWorry(question)) return '';
  const at = role => cards.find(c => c.role === role && !HEAVY.has(c.id));
  // 직업: 떠날지 남을지를 적었으면 두 갈래 카드를 나란히 놓는다(카드 한 줄 대신 묶음의 쏠림 문장을 잇는다)
  if (genre.id === 'career' && leaveOrStay(question)) {
    const leave = at('if-leave'), stay = at('if-stay');
    if (leave && stay) {
      const fork = `${WORRY_LEAD} ${FORK_FRAME(leave.ko, leave.reversed, stay.ko, stay.reversed)}`;
      return patterns.length ? `${fork} ${patternText(patterns[0]).short}` : fork;
    }
  }
  const seats = HEART[genre.id] || [];
  const c = at(seats[asks(question) ? 0 : 1] ?? seats[0]);
  if (!c) return '';
  // 답 자리 문장은 이미 "질문에 대한 답으로", 오늘 자리 문장은 이미 "카드로"라고 말한다
  const said = ROLE_FRAME[c.role](c.role === 'today' ? c.ko : `${c.ko} 카드`, c.reversed);
  return `${c.role === 'answer' ? '' : `${WORRY_LEAD} `}${said} ${c.line}`;
}

export function freeReading(lib, { genre, picks, question = '' }) {
  const x = expand(lib, genre, picks);
  // 스스로를 해치려는 말을 적었으면 요약과 예/아니오 기울기 대신 돌봄 문장과 상담전화를 먼저 보인다
  const care = crisis(question);
  const out = {
    cards: x.cards.map(({ id, ko, reversed, role, roleLabel, keywords, line }) => ({ id, ko, reversed, role, roleLabel, keywords, line })),
    summary: care ? CARE : worryOpening(x, question) || shortSummary(x),
  };
  if (care) out.care = true;
  else if (genre === 'yesno') out.yesno = hasWorry(question) && openAsk(question) ? { ...x.cards[0].yesno, note: NOT_YESNO } : x.cards[0].yesno;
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
