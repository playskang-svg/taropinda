// 장르표: 장르마다 배열(자리 순서), 문장 장르 키, 선생님, 상품.
// 자리 이름은 ROLES 한곳에만 두고 화면·풀이가 같이 쓴다.
export const ROLES = {
  today: { label: '오늘의 카드' },
  answer: { label: '답' },
  past: { label: '과거' }, present: { label: '현재' }, future: { label: '미래' },
  'their-heart': { label: '그 사람 마음' }, 'my-heart': { label: '내 마음' },
  obstacle: { label: '걸림돌' }, coming: { label: '다가올 일' }, advice: { label: '조언' },
  me: { label: '나' }, partner: { label: '상대' }, bond: { label: '관계' }, flow: { label: '흐름' },
  'money-now': { label: '지금 돈 흐름' }, leak: { label: '새는 곳' }, chance: { label: '들어올 기회' },
  'seat-now': { label: '지금 자리' }, 'if-leave': { label: '떠나면' }, 'if-stay': { label: '남으면' },
  prep: { label: '준비 상태' }, variable: { label: '변수' }, result: { label: '결과' },
  // 켈틱 크로스 10자리
  'c-present': { label: '현재' }, 'c-cross': { label: '장애물' }, 'c-goal': { label: '목표' },
  'c-root': { label: '근본' }, 'c-past': { label: '과거' }, 'c-near': { label: '가까운 미래' },
  'c-self': { label: '나' }, 'c-env': { label: '주변' }, 'c-hope': { label: '희망과 두려움' },
  'c-outcome': { label: '결과' },
};

// 선생님·가격은 스펙 4장 표
export const GENRES = [
  { id: 'today', label: '오늘의 타로', content: 'general', spread: ['today'], teacher: '별이', teacherId: 'byeori', planId: null },
  { id: 'yesno', label: '예/아니오', content: 'general', spread: ['answer'], teacher: '별이', teacherId: 'byeori', planId: null },
  { id: 'love', label: '연애', content: 'love', spread: ['past', 'present', 'future'], teacher: '루나', teacherId: 'luna', planId: 't3' },
  { id: 'reunion', label: '재회·속마음', content: 'reunion', spread: ['their-heart', 'my-heart', 'obstacle', 'coming', 'advice'], teacher: '하린', teacherId: 'harin', planId: 't5' },
  { id: 'gunghap', label: '궁합', content: 'gunghap', spread: ['me', 'partner', 'bond', 'flow', 'advice'], teacher: '소울', teacherId: 'soul', planId: 't5' },
  { id: 'money', label: '재물', content: 'money', spread: ['money-now', 'leak', 'chance'], teacher: '도윤', teacherId: 'doyun', planId: 't3' },
  { id: 'career', label: '직업·이직', content: 'career', spread: ['seat-now', 'if-leave', 'if-stay'], teacher: '서진', teacherId: 'seojin', planId: 't3' },
  { id: 'exam', label: '시험·합격', content: 'exam', spread: ['prep', 'variable', 'result'], teacher: '지아', teacherId: 'jia', planId: 't3' },
  { id: 'life', label: '종합(인생 고민)', content: 'life', spread: ['c-present', 'c-cross', 'c-goal', 'c-root', 'c-past', 'c-near', 'c-self', 'c-env', 'c-hope', 'c-outcome'], teacher: '선월', teacherId: 'seonwol', planId: 'celtic' },
];

const BY_ID = new Map(GENRES.map(g => [g.id, g]));
export const genreById = id => BY_ID.get(id);

// 유료 풀이 장 제목(책 화면과 무료 결과의 흐림 미리보기가 같이 쓴다)
export const paidTitles = g => [`${g.label} 타로 풀이`, '카드별 풀이', '전체 흐름', '언제, 무엇을', '조심할 점', `${g.teacher} 선생님 총평`, '맺음'];
