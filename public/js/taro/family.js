// 핀다 운세 패밀리: 다섯 사이트를 서로 잇는 링크와 분석 태그. 서버(shell.js)·빌드(tools/build-seo.mjs)·화면(result-view.js)이 같이 쓴다.
// 형제 사이트 링크에는 UTM 을 붙이지 않는다(같은 pinda.kr 이라 GA4 에서 호스트로 나뉜다). 클릭은 data-family 로 집계한다.
export const GA_ID = 'G-V0SNJ0D0Y9';
export const GA_ID_SITE = 'G-MHMK3B0G4M';   // taro.pinda.kr 단독 속성(2026-12-07)
export const CLARITY_ID = 'zc1l5z2vah';

export const FAMILY = [
  { id: 'fortune', name: '운세핀다', url: 'https://fortune.pinda.kr/', desc: '어디서 볼지 고르는 운세 모음' },
  { id: 'palja', name: '팔자핀다', url: 'https://palja.pinda.kr/', desc: '사주×MBTI 무료 풀이·2027 신년운세' },
  { id: 'saju', name: '사주핀다AI', url: 'https://saju.pinda.kr/', desc: 'AI 사주 선생님 1:1 상담·심화 풀이' },
  { id: 'insang', name: '인생핀다', url: 'https://insang.pinda.kr/', desc: '만세력·대운표·오늘의 운세 앱' },
  { id: 'taro', name: '타로핀다', url: 'https://taro.pinda.kr/', desc: '고민을 떠올리며 고르는 타로' },
];

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// <head> 에 넣는 GA4 + Clarity(사주핀다AI 와 같은 속성) + 패밀리 클릭 집계 스크립트
export const analyticsHead = () => `<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}');gtag('config','${GA_ID_SITE}');</script><script>(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${CLARITY_ID}");</script><script src="/js/family-track.js" defer></script>`;

const attrs = (to, placement) => `data-family="${esc(to)}" data-placement="${esc(placement)}"`;

// 페이지 아래 패밀리 묶음(밝은 페이지용). 핀다 사주 패밀리 5곳을 모두 표시하고, 타로핀다 외 4곳에 data-family 이벤트를 단다
export function familyHtml(placement = 'footer') {
  const items = FAMILY.map(f => f.id === 'taro'
    ? `<li><a href="${f.url}" aria-current="page"><b>${esc(f.name)}</b><span>${esc(f.desc)}</span></a></li>`
    : `<li><a href="${f.url}" ${attrs(f.id, placement)}><b>${esc(f.name)}</b><span>${esc(f.desc)}</span></a></li>`
  ).join('');
  return `<section class="family" aria-label="핀다 운세 패밀리"><h2>핀다 운세 패밀리</h2><ul>${items}</ul></section>`;
}

// 풀이 주제에 맞는 형제 사이트 한 곳(결과 판 아래·카드 페이지에서 쓴다)
const CROSS = {
  love: { to: 'saju', url: 'https://saju.pinda.kr/gunghap', lead: '두 사람 사주로도 맞춰 보고 싶다면', label: '사주핀다AI 궁합·연애운 보기' },
  reunion: { to: 'saju', url: 'https://saju.pinda.kr/gunghap', lead: '그 사람과의 인연을 사주로 더 보고 싶다면', label: '사주핀다AI 궁합 보기' },
  gunghap: { to: 'saju', url: 'https://saju.pinda.kr/gunghap', lead: '타고난 기질로 보는 궁합이 궁금하다면', label: '사주핀다AI 궁합 보기' },
  money: { to: 'palja', url: 'https://palja.pinda.kr/wealth/', lead: '타고난 재물 체질도 궁금하다면', label: '팔자핀다 무료 재물운 보기' },
  career: { to: 'saju', url: 'https://saju.pinda.kr/t', lead: '사주로 일의 방향을 묻고 싶다면', label: '사주핀다AI 선생님께 묻기' },
  exam: { to: 'insang', url: 'https://insang.pinda.kr/', lead: '오늘의 운세까지 매일 보고 싶다면', label: '인생핀다 오늘의 운세 보기' },
  life: { to: 'palja', url: 'https://palja.pinda.kr/2027/', lead: '내년 흐름을 사주로 미리 보고 싶다면', label: '팔자핀다 2027 신년운세 보기' },
  today: { to: 'insang', url: 'https://insang.pinda.kr/', lead: '매일 운세를 이어서 보고 싶다면', label: '인생핀다 오늘의 운세 보기' },
  yesno: { to: 'palja', url: 'https://palja.pinda.kr/saju/', lead: '내 사주도 한 번 보고 싶다면', label: '팔자핀다 무료 사주 보기' },
};
export const crossFor = genreId => CROSS[genreId] || CROSS.life;

export function crossHtml(genreId, placement = 'result') {
  const c = crossFor(genreId);
  return `<p class="r-family">${esc(c.lead)} <a href="${c.url}" ${attrs(c.to, placement)} target="_blank" rel="noopener">${esc(c.label)} →</a></p>`;
}
