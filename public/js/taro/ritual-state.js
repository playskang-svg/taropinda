// 의식 화면 상태: idle → shuffling → picking → reveal → done
// need 는 고른 주제의 카드 장 수. 주제를 고르기 전(0)에는 섞지 않는다.
// reduce는 순수 함수. 순서에 맞지 않는 액션은 같은 객체를 그대로 돌려준다.

export function createRitual({ need, draw }) {
  return { phase: 'idle', need, draw, picked: [], flipped: [] };
}

export function reduce(s, a) {
  switch (a.type) {
    case 'shuffle':
      return s.phase === 'idle' && s.need > 0 ? { ...s, phase: 'shuffling' } : s;
    case 'spread':
      return s.phase === 'shuffling' ? { ...s, phase: 'picking' } : s;
    case 'pick': {
      if (s.phase !== 'picking' || s.picked.includes(a.index) || s.picked.length >= s.need) return s;
      const picked = [...s.picked, a.index];
      return picked.length === s.need
        ? { ...s, picked, phase: 'reveal', flipped: Array(s.need).fill(false) }
        : { ...s, picked };
    }
    case 'unpick':
      if (s.phase !== 'picking' || !(a.slot in s.picked)) return s;
      return { ...s, picked: s.picked.filter((_, i) => i !== a.slot) };
    case 'flip': {
      if (s.phase !== 'reveal' || s.flipped[a.slot] !== false) return s;
      const flipped = s.flipped.map((f, i) => f || i === a.slot);
      return { ...s, flipped, phase: flipped.every(Boolean) ? 'done' : 'reveal' };
    }
    default:
      return s;
  }
}

export const pickedCards = s => s.picked.map((index, slot) => ({ slot, ...s.draw.order[index] }));
