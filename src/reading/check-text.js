// 손님에게 보이는 문장 검사(금지어·해요체·마크다운). Worker 와 도구가 같이 쓴다. Node 전용 모듈을 가져오지 않는다.
export const FORBIDDEN = ['가상 인물', '재미와 참고용', '적중률', '과학적으로 증명', '100%', '반드시 이루어'];

export const sentences = s => String(s).split(/(?<=[.?!])\s*/).map(x => x.trim()).filter(Boolean);

// 손님에게 보이는 문장 하나(또는 여러 문장)의 금지어·말투·마크다운 검사
export function checkText(str) {
  const s = String(str ?? '');
  const out = [];
  for (const w of FORBIDDEN) if (s.includes(w)) out.push(`금지어: ${w}`);
  // 굵게·기울임(*…*), 줄 첫머리 제목(#)·목록(-, *, •, 1.), 링크 문법
  if (s.includes('**') || /\*[^*\n]+\*/.test(s) || /(^|\n)\s*(#|[-*•]\s|\d+[.)]\s)/.test(s) || /\[[^\]]*\]\([^)]*\)/.test(s)) out.push('마크다운');
  for (const sen of sentences(s)) {
    const core = sen.replace(/[.?!…~"'”’)\]\s]+$/u, '');
    const last = core.slice(-1);
    const ok = last === '요' || last === '죠' || (last === '다' && core.slice(-2, -1) === '니');
    if (!ok) out.push(`말투: ${sen.slice(-12)}`);
  }
  return out;
}
