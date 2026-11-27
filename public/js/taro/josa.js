// 받침에 맞는 조사 붙이기. 숫자로 끝나면 한국어로 읽은 소리(일·이·삼…)로 정한다.
const DIGIT_JONG = { 0: 21, 1: 8, 2: 0, 3: 16, 4: 0, 5: 0, 6: 1, 7: 8, 8: 8, 9: 0 }; // 영·일·이·삼·사·오·육·칠·팔·구 받침 번호
const RIEUL = 8;

function jongOf(word) {
  const w = String(word).trim();
  if (/10$/.test(w)) return 17; // 십(ㅂ)
  const last = w[w.length - 1];
  if (/\d/.test(last)) return DIGIT_JONG[last];
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return 0;
  return code % 28;
}

export function josa(word, pair) {
  const [withJong, without] = pair.split('/');
  const j = jongOf(word);
  if (pair === '으로/로') return word + (j === 0 || j === RIEUL ? without : withJong);
  return word + (j ? withJong : without);
}
