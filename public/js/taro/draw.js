import { CARDS } from './cards.js';

export const REVERSED_RATE = 0.3;

// [0,1) 범위 암호학적 난수
export function cryptoRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

// 테스트용 재현 가능한 난수(mulberry32)
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// Fisher-Yates로 78장을 섞고, 장마다 REVERSED_RATE 확률로 역방향.
export function makeDraw(rand = cryptoRandom) {
  const ids = CARDS.map(c => c.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return { order: ids.map(id => ({ id, reversed: rand() < REVERSED_RATE })) };
}
