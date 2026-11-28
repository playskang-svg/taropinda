// 상세 풀이 결제 열기. 결제창 값(상품·금액·주문번호·서명)은 서버가 준 그대로 쓴다(사주 pinda-report.js 에서 옮김).
// 휴대폰은 탭한 그 순간이 아니면 새 창을 막는다: 주문을 기다리기 전에 빈 결제창(PAY_WIN)을 먼저 열고, PayApp 이 그 창에 뜬다.
export const PAY_WIN = 'PayAppWindow';
const PAYAPP_SRC = 'https://lite.payapp.kr/public/api/v2/payapp-lite.js';
let loading = null;
function loadPayAppScript() {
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
function openPayAppWindow(p) {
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

function preopen(open) {
  try {
    const w = open('', PAY_WIN, 'width=480,height=760,resizable=1,scrollbars=yes');
    try { w?.document?.write('<meta name="viewport" content="width=device-width,initial-scale=1"><p style="font:16px sans-serif;padding:24px">결제창을 여는 중이에요…</p>'); } catch {}
    return w || null;
  } catch { return null; }
}

// getOrder(): 주문 응답 j 를 주는 함수(새 주문 또는 결제창 다시 열기). 탭한 클릭 안에서 바로 불러야 한다.
// j.paid → 풀이로, j.test → 가짜 결제 뒤 풀이로, j.pay → PayApp 결제창을 띄우고 이 창은 풀이(확인 중) 화면으로
export async function payFor(getOrder, {
  api, genre, go = url => { location.href = url; }, open = (...a) => window.open(...a),
  loadPayApp = loadPayAppScript, openPayApp = openPayAppWindow, wait = 900,
} = {}) {
  const pre = preopen(open);   // await 보다 먼저: 여기가 탭한 순간이다
  const closePre = () => { try { pre?.close(); } catch {} };
  try {
    const j = await getOrder();
    rememberOrder(j, genre);
    if (j.paid) { closePre(); return go(j.url); }
    if (j.test) { closePre(); await api.mockpay(j.id, j.key); return go(j.url); }
    if (!j.pay) throw new Error('결제창을 열 수 없어요.');
    await loadPayApp();
    openPayApp(j.pay);
    setTimeout(() => go(j.url), wait);
  } catch (e) {
    closePre();
    throw e;
  }
}
