// 의식 화면 글자(순수 함수). 고른 주제와 적은 고민을 섞기부터 결과까지 계속 떠올리게 한다.

// 섞기부터의 안내. 주제·고민 고르기(idle)는 의식 화면의 첫 단계 판이 맡는다.
export const MSG = {
  idle: () => '',
  shuffling: () => '고민을 떠올리는 동안 카드를 섞을게요…',
  picking: s => `고민을 떠올리며 <em>${s.need}장</em>을 고르세요 (${s.picked.length}/${s.need})`,
  reveal: () => '한 장씩 뒤집어 보세요',
  done: () => '카드가 모두 열렸어요',
};

// 안내 위 한 줄: "연애 · 적은 고민". 고민은 사용자 글자라 화면에는 textContent 로만 넣는다.
export function focusText(genre, question) {
  if (!genre) return '';
  const q = String(question ?? '').replace(/\s+/g, ' ').trim();
  return q ? `${genre.label} · ${q}` : genre.label;
}

// 주제 버튼: "종합(인생 고민)" 은 이름 "종합" + 작은 줄 "인생 고민 · 10장"
export function chipParts(genre) {
  const [name, extra] = genre.label.split(/[()]/);
  const count = `${genre.spread.length}장`;
  return { name, note: extra ? `${extra} · ${count}` : count };
}

// 선생님 줄 글자. 화면에서는 두 줄(이름 줄 굵게 + 설명)로 끊어 보여 준다.
// 얼굴과 목소리가 나오는 자리라 선생님 페이지·책 표지처럼 "AI 타로 선생님"이라고 눈에 보이게 밝힌다
export const teacherHintParts = genre => [`${genre.teacher} AI 타로 선생님`, `카드 ${genre.spread.length}장으로 봐 드려요`];
export const teacherHint = genre => (genre ? teacherHintParts(genre).join(' ') : '주제를 하나 골라 주세요');
// 주제 없이 섞기를 눌렀을 때. 글자가 바뀌어야 화면 낭독기가 다시 읽는다
export const PICK_FIRST = '주제를 먼저 골라 주세요';

// 주제를 고르면 보이는 선생님 얼굴과 인사 음성. 의식 화면은 상대 경로를 쓴다(아티팩트 미리보기와 같이 쓰려고)
export const teacherFace = genre => `img/teachers/${genre.teacherId}.webp`;
export const teacherHello = genre => `audio/teachers/${genre.teacherId}-hello.mp3`;
export const faceAlt = genre => `${genre.teacher} 선생님(AI로 만든 이미지)`;
export const HELLO_PLAY = '▶ 인사 듣기';
export const HELLO_STOP = '■ 멈추기';

// 첫 단계 글자: 주제 고르기 → 상황 고르기 → 질문 고르기. 고르지 않고 바로 적어도 된다
export const TOPIC_ASK = '무엇이 궁금하세요?';
export const SIT_HEAD = '어떤 상황인가요?';
export const Q_HEAD = '이렇게 물어볼까요?';
export const CHANGE_TOPIC = '주제 바꾸기';
export const ASK_FIRST = '고민을 바로 적어도 돼요';

// 상황·질문 칩이 고민 칸을 채운다. 앞서 칩이 넣은 글(prevAuto)이 그대로 남아 있으면 그 글만 바꾸고,
// 사람이 적은 말은 지우지 않고 칩 글 뒤에 둔다(칩 글을 고쳐 썼으면 그것도 사람이 적은 말로 본다). 글자 단위 500자까지.
export function composeAsk(value, prevAuto, nextAuto) {
  const v = String(value ?? '');
  const own = (prevAuto && v.startsWith(prevAuto) ? v.slice(prevAuto.length) : v).trim();
  return [...[nextAuto, own].filter(Boolean).join('\n')].slice(0, 500).join('');
}

// 고민 칸 예시(주제를 고르면 바뀐다)
export const ASK_EXAMPLES = {
  today: '예: 오늘 하루 무엇을 조심하면 좋을까요?',
  yesno: '예: 이번 제안을 받아들여도 될까요?',
  love: '예: 그 사람은 저를 어떻게 생각할까요?',
  reunion: '예: 헤어진 그 사람에게 다시 연락이 올까요?',
  gunghap: '예: 우리 두 사람은 잘 맞는 사이일까요?',
  money: '예: 올해 돈이 모이려면 무엇을 바꿔야 할까요?',
  career: '예: 지금 회사를 옮기는 게 맞을까요?',
  exam: '예: 이번 시험에 붙을 수 있을까요?',
  life: '예: 앞으로 어떤 길로 가는 게 좋을까요?',
};
