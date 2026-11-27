// 배열 규칙: 3장 이상일 때 카드 묶음 전체에서 보이는 쏠림을 찾는다.
// 1~2장에서는 흐름을 지어내지 않도록 아무것도 내지 않는다.
import { cardById } from '../../public/js/taro/cards.js';

const half = (count, n) => count * 2 >= n;

export function patternsOf(picks) {
  const n = picks.length;
  if (n < 3) return [];
  const cards = picks.map(p => ({ ...cardById(p.id), reversed: !!p.reversed }));
  const out = [];
  if (half(cards.filter(c => c.arcana === 'major').length, n)) out.push({ kind: 'majors', key: '' });
  for (const suit of ['wands', 'cups', 'swords', 'pentacles']) {
    if (half(cards.filter(c => c.suit === suit).length, n)) out.push({ kind: 'suit', key: suit });
  }
  const rev = cards.filter(c => c.reversed).length;
  if (half(rev, n)) out.push({ kind: 'reversed', key: '' });
  const ranks = new Map();
  for (const c of cards) if (c.arcana === 'minor') ranks.set(c.rank, (ranks.get(c.rank) || 0) + 1);
  for (const [rank, count] of [...ranks].sort((a, b) => a[0] - b[0])) if (count >= 2) out.push({ kind: 'rank', key: rank });
  if (rev === 0) out.push({ kind: 'upright', key: '' });
  return out;
}
