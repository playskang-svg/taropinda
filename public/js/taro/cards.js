// 타로 78장. 메이저 22장 + 마이너 56장(완드·컵·소드·펜타클 × 14).
// 마이너 rank: 1 에이스, 2~10 숫자, 11 시종, 12 기사, 13 여왕, 14 왕.

const MAJOR = [
  ['fool', '바보', 'The Fool'],
  ['magician', '마법사', 'The Magician'],
  ['high-priestess', '여사제', 'The High Priestess'],
  ['empress', '여황제', 'The Empress'],
  ['emperor', '황제', 'The Emperor'],
  ['hierophant', '교황', 'The Hierophant'],
  ['lovers', '연인', 'The Lovers'],
  ['chariot', '전차', 'The Chariot'],
  ['strength', '힘', 'Strength'],
  ['hermit', '은둔자', 'The Hermit'],
  ['wheel', '운명의 수레바퀴', 'Wheel of Fortune'],
  ['justice', '정의', 'Justice'],
  ['hanged-man', '매달린 사람', 'The Hanged Man'],
  ['death', '죽음', 'Death'],
  ['temperance', '절제', 'Temperance'],
  ['devil', '악마', 'The Devil'],
  ['tower', '탑', 'The Tower'],
  ['star', '별', 'The Star'],
  ['moon', '달', 'The Moon'],
  ['sun', '태양', 'The Sun'],
  ['judgement', '심판', 'Judgement'],
  ['world', '세계', 'The World'],
];

export const SUITS = { wands: '완드', cups: '컵', swords: '소드', pentacles: '펜타클' };
const SUIT_EN = { wands: 'Wands', cups: 'Cups', swords: 'Swords', pentacles: 'Pentacles' };
const COURT_KO = { 1: '에이스', 11: '시종', 12: '기사', 13: '여왕', 14: '왕' };
const COURT_EN = { 1: 'Ace', 11: 'Page', 12: 'Knight', 13: 'Queen', 14: 'King' };

export const CARDS = [
  ...MAJOR.map(([slug, ko, en], rank) => ({
    id: `m${String(rank).padStart(2, '0')}-${slug}`, arcana: 'major', suit: null, rank, ko, en,
  })),
  ...Object.keys(SUITS).flatMap(suit => Array.from({ length: 14 }, (_, i) => {
    const rank = i + 1;
    return {
      id: `${suit}-${String(rank).padStart(2, '0')}`, arcana: 'minor', suit, rank,
      ko: `${SUITS[suit]} ${COURT_KO[rank] || rank}`,
      en: `${COURT_EN[rank] || rank} of ${SUIT_EN[suit]}`,
    };
  })),
];

const BY_ID = new Map(CARDS.map(c => [c.id, c]));
export const cardById = id => BY_ID.get(id);
