// 상세 풀이 결제 열기. 결제창 값(상품·금액·주문번호·서명)은 서버가 준 그대로 쓴다(사주 pinda-report.js 에서 옮김).
const PAYAPP_SRC = 'https://lite.payapp.kr/public/api/v2/payapp-lite.js';
let loading = null;
function loadPayApp() {
  if (window.PayApp) return Promise.resolve();
  loading ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = PAYAPP_SRC; s.async = true;
    s.onload = () => (window.PayApp ? ok() : fail(new Error('payapp')));
    s.onerror = () => { loading = null; fail(new Error('payapp')); };
    document.head.appendChild(s);
  });
  return loading;
}
function openPayApp(p) {
  const P = window.PayApp;
  P.setDefault('userid', p.userid);
  P.setDefault('shopname', p.shopname);
  for (const k of Object.keys(p)) if (k !== 'userid' && k !== 'shopname') P.setParam(k, p[k]);
  P.payrequest();
}

// 연 풀이 주소를 이 기기에 남긴다(/my 에서 다시 보기). 저장이 막혀도 결제는 이어 간다
export function rememberOrder(j, genre) {
  try {
    const list = JSON.parse(localStorage.getItem('taro_orders') || '[]').filter(o => o.id !== j.id);
    list.unshift({ id: j.id, key: j.key, genre, at: Date.now() });
    localStorage.setItem('taro_orders', JSON.stringify(list.slice(0, 20)));
  } catch {}
}

// 주문 응답 j: paid(이미 결제) → 풀이로, test → 가짜 결제 뒤 풀이로, pay → PayApp 결제창 열고 풀이(확인 중) 화면으로
export async function openPayment(j, { api, genre, go = url => { location.href = url; } }) {
  rememberOrder(j, genre);
  if (j.paid) return go(j.url);
  if (j.test) { await api.mockpay(j.id, j.key); return go(j.url); }
  if (!j.pay) throw new Error('결제창을 열 수 없어요.');
  await loadPayApp();
  openPayApp(j.pay);
  setTimeout(() => go(j.url), 900);
}
