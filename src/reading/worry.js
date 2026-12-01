// 적은 고민의 겉모양만 읽는다(뜻은 읽지 않는다). 무료 풀이가 어느 자리 카드를 먼저 짚을지 고르고,
// 위기 표현과 예·아니오로 답하기 어려운 물음을 알아보는 데만 쓴다.
// 원칙: 놓치는 것은 괜찮고(평소 풀이가 나온다) 잘못 짚는 것이 나쁘다. 그래서 낱말 목록은 좁게 둔다.
const clean = q => String(q ?? '').normalize('NFC').trim();

// 글자가 있는 고민인가: 한글 한 글자, 로마자 두 글자, 가나·한자. 기호·이모지·ㅠㅠ·숫자뿐이면 고민이 없는 것으로 본다
export const hasWorry = q => /[가-힣]|[a-z]{2}|[぀-ヿ一-鿿]/i.test(clean(q));

// 물음 어미로 끝나는가(뒤에 붙은 ㅠㅠ·이모지·기호는 떼고 본다).
// "…니까요"(까닭)·"아까"·"눈물이 나요, 생각나요, 만나요"는 물음이 아니다
const ASK_END = /([습입합됩]니까|(?<![니아])까요?|(있|없|되|하|했|됐|겠|었|았|였|셨|맞|좋|싶|같)나요|[건인은는]가요|[는을]지)$/;
const endsAsking = s => ASK_END.test(s.replace(/[^가-힣]+$/, ''));
export const asks = q => { const s = clean(q); return /[?？]/.test(s) || endsAsking(s); };

// 스스로를 해치려는 말. 풀이 요약 대신 돌봄 문장과 상담전화를 먼저 보인다.
// "배고파 죽겠어요, 죽을 만큼 힘들어요" 같은 과장 표현은 걸리지 않게 '죽고 싶'처럼 뜻이 분명한 꼴만 둔다
const CRISIS = /죽고 ?싶|죽어 ?버리고 ?싶|자살|자해|목숨.{0,4}끊|사라지고 ?싶|살기 ?싫|살고 ?싶지 ?않|극단적 ?선택|생을 ?마감|삶을 ?끝내/;
export const crisis = q => CRISIS.test(clean(q));

// 직업 고민에서 떠날지 남을지를 적었는가(두 갈래 카드를 나란히 보일지 고른다). 틀려도 다른 자리의 참말이 나올 뿐이다
const LEAVE = /이직|퇴사|퇴직|사직|사표|그만두|그만둘|그만둬|관두|관둘|관둬|옮기|옮길|옮겨|떠나|떠날|버티|버틸|남을|남아|말까/;
export const leaveOrStay = q => LEAVE.test(clean(q));

// 예·아니오로 답하기 어려운 물음인가: 왜 · 언제 · 얼마나 · "어떻게 해야/하면/될까/생각할까" · "뭘까요" 꼴만 본다.
// 어디·누가·뭐·무슨·어떤은 "어딘가·누군가·뭔가"로도 읽혀서 넣지 않는다("어디 아픈 건 아닐까요?"는 예·아니오 물음이다)
const WH = new Set(['왜', '언제', '언제쯤', '언제부터', '언제까지', '언제가', '얼마나']);
const HOW_NEXT = /^(해야|하면|할|될|되나|되는|생각|지내|봐야|말해야|대해야|하죠|하지|해요)/;
const WH_END = new Set(['뭘까요', '뭘까', '뭔가요', '뭐예요', '뭐죠', '무엇일까요', '무엇인가요', '언제일까요', '언제쯤일까요', '언제인가요', '언제예요', '언제죠', '어떨까요', '어떤가요']);
// 물음말 뒤에서 절이 한 번 끊기면(…해도, …는데, …지만, …는지) 그 물음말은 물음의 중심이 아니다
const jong = ch => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 ? c % 28 : -1; };
const breaks = w => /(도|지만|니까|더니|다가|지)$/.test(w) || (w.length > 1 && w.endsWith('데') && jong(w[w.length - 2]) === 4);

function openUnit(unit) {
  const words = unit.replace(/[^가-힣a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  if (WH_END.has(words[words.length - 1])) return true;
  // "언제 한번 밥 먹자고 해도 될까요"의 언제는 '언젠가'라는 뜻이다
  const i = words.findIndex((w, k) => (WH.has(w) && !(w === '언제' && /^한/.test(words[k + 1] || ''))) || (w === '어떻게' && HOW_NEXT.test(words[k + 1] || '')));
  return i >= 0 && !words.slice(i + 1, -1).some(breaks);
}

export function openAsk(q) {
  // 문장으로 나눠 물음인 문장만 본다. 물음이 여럿이면 모두 열린 물음일 때만 참이다(하나라도 예·아니오 물음이면 기울기가 그 답이다)
  const units = (clean(q).match(/[^.!?？…\n]+[.!?？…]*/g) || []).filter(u => /[?？]/.test(u) || endsAsking(u.trim()));
  return units.length > 0 && units.every(openUnit);
}
