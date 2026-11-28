// 주문 만들기와 PayApp 결제 통보 검증 (검증·상태표는 사주 src/worker.js:341, src/pages/report-routes.js:99-131에서 이식)
import crypto from 'node:crypto';
import { BRAND, planById } from './brand.js';
import { json, text } from './http.js';
import { currentUser, isOwner } from './session.js';
import { orderStore, newOrderId, orderKey, keyOk, ORDER_ID } from './orders.js';
import { genreById } from '../public/js/taro/genres.js';

const DRAW_ID = /^D[A-Za-z0-9]{21}$/;
export const readingUrl = (id, key) => `/reading/${id}?k=${key}`;

// 화면에 주는 주문 응답: 결제됨 → paid, 테스트 주문 → test(화면이 mockpay), 아니면 PayApp 결제창 값
function orderReply(c, order) {
  const key = orderKey(c.secret, order.id), base = { id: order.id, key, url: readingUrl(order.id, key) };
  if (order.state === 'paid') return { ...base, paid: true };
  return order.test ? { ...base, test: true } : { ...base, test: false, pay: payParams(c, order, key) };
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const CANCEL = ['8', '9', '16', '31', '32', '64'];

export const payParams = (c, order, key) => ({
  userid: c.payapp.userid, shopname: BRAND.name, goodname: `${BRAND.name} ${planById(order.planId).label}`, price: String(order.price), recvphone: '',
  feedbackurl: `${c.origin}/api/pay/feedback`, returnurl: c.origin + readingUrl(order.id, key), var1: order.id, var2: key,
  smsuse: 'n', redirectpay: '1', skip_cstpage: 'y', checkretry: 'y',
});

// 틀린 항목 이름, 맞으면 null
export function verifyFeedback(c, f, order) {
  const P = c.payapp;
  // 키가 하나라도 비어 있으면 빈 값끼리 같아져 위조 통보가 통과한다: 설정 누락은 무조건 거절
  if (!P.userid || !P.linkkey || !P.linkval) return 'config';
  if (f.userid !== P.userid) return 'userid';
  if (f.linkkey !== P.linkkey) return 'linkkey';
  if (f.linkval !== P.linkval) return 'linkval';
  if (P.apiKey && f.hash && f.hash.toLowerCase() !== sha256(f.userid + f.responsedate + P.apiKey)) return 'hash';
  if (!order) return 'order';
  if (Number(f.price) !== order.price) return 'price';
  if (!keyOk(c.secret, order.id, f.var2)) return 'sign';
  return null;
}

// 테스트 모드: ?test=<REPORT_TEST_KEY> 또는 운영자(관리자 쿠키·개발 계정)
const isTest = (c, req, url, me) => !!(c.testKey && url.searchParams.get('test') === c.testKey) || isOwner(c, req, me);

// PayApp 통보는 여러 번 올 수 있다: 멱등하게 처리하고 SUCCESS/FAIL로만 답한다.
// notify(kind, order): 상태가 바뀐 순간에만 한 번(paid·refund·partial), 테스트 주문은 부르지 않음
export async function handleFeedback(req, c, db, notify) {
  const f = Object.fromEntries(new URLSearchParams(await req.text()));
  if (!c.secret || !ORDER_ID.test(String(f.var1 || ''))) return text('FAIL');
  const store = orderStore(db), order = await store.get(f.var1);
  const bad = verifyFeedback(c, f, order);
  if (bad) { console.error('[pay] feedback rejected:', bad, f.mul_no); return text('FAIL'); }

  const state = String(f.pay_state), now = new Date().toISOString(), mul = String(f.mul_no || '');
  // 결제창을 열 때마다 mul_no가 새로 생긴다. 구매자 휴대폰 번호는 통보에 있어도 저장하지 않는다
  const other = !!(order.mulNo && mul && order.mulNo !== mul);
  if (state === '1' && (order.state === 'paid' || order.state === 'canceled')) return text('FAIL');   // 끝난 주문에 새 결제 요청 → 중복 결제 방지
  if (order.state === 'paid' && other) {
    if (state === '4') {
      order.data.extraPaid = [...new Set([...(order.data.extraPaid || []), mul])];
      await store.save(order);
      console.error('[pay] duplicate payment, check:', order.id, mul);
      // 두 번 결제된 고객은 환불이 필요하다: 운영자에게 바로 알린다
      if (notify && !order.test) { try { notify('duplicate', order); } catch (e) { console.error('[notify]', e?.message); } }
    }
    return text('SUCCESS');
  }
  const was = order.state, wasPartial = !!order.data.partialCancel;
  Object.assign(order.data, { payType: f.pay_type, lastState: state, lastFeedbackAt: now });
  if (state === '4') {
    if (order.state !== 'paid') { order.state = 'paid'; order.paidAt = now; }
    order.mulNo = mul || order.mulNo;
  } else if (CANCEL.includes(state)) {
    // 결제 전 요청의 취소·만료는 주문을 닫지 않는다(결제창을 다시 열 수 있게). 결제된 건의 취소만 주문 취소
    if (order.state === 'paid') { order.state = 'canceled'; order.data.canceledAt = now; order.data.cancelMemo = f.cancelmemo || ''; }
  } else if (['70', '71'].includes(state)) order.data.partialCancel = true;
  else if (state === '10' && order.state !== 'paid') { order.state = 'pending'; order.mulNo = mul || order.mulNo; }   // 가상계좌 입금 대기
  else if (!order.mulNo) order.mulNo = mul || null;
  await store.save(order);

  const kind = order.state === 'paid' && was !== 'paid' ? 'paid' : order.state === 'canceled' && was === 'paid' ? 'refund' : order.data.partialCancel && !wasPartial ? 'partial' : '';
  if (kind && notify && !order.test) { try { notify(kind, order); } catch (e) { console.error('[notify]', e?.message); } }
  return text('SUCCESS');
}

export async function handlePay(req, url, c, env, notify) {
  const p = url.pathname, m = req.method, db = env.DB;
  if (m === 'POST' && p === '/api/pay/feedback') return handleFeedback(req, c, db, notify);

  if (m === 'POST' && p === '/api/order') {
    if (!c.secret) return json({ error: 'server not configured' }, 500);
    let body = {};
    try { body = JSON.parse((await req.text()).slice(0, 4000)); } catch {}
    // 주문은 늘 뽑기에 묶인다: 상품·가격·질문은 뽑기에서 정한다(화면이 보낸 값은 믿지 않음). pack3 묶음은 아직 없음
    if (typeof body?.drawId !== 'string') return json({ error: '뽑기 정보가 필요해요.' }, 400);
    const draw = DRAW_ID.test(body.drawId) ? await db.prepare('SELECT genre, picks, question FROM draws WHERE id = ?').bind(body.drawId).first() : null;
    if (!draw) return json({ error: 'not found' }, 404);
    if (!draw.picks) return json({ error: '카드를 다 고른 뒤에 열 수 있어요.' }, 409);
    const plan = planById(genreById(draw.genre)?.planId);
    if (!plan) return json({ error: '무료 풀이예요.' }, 400);
    const store = orderStore(db);
    // 같은 뽑기를 이미 결제했으면 새로 만들지 않고 그 풀이로 보낸다(중복 결제 막기)
    const orders = await store.byDraw(body.drawId);
    const done = orders.find(o => o.state === 'paid');
    if (done) return json(orderReply(c, done));
    const me = await currentUser(c, db, req);
    const test = isTest(c, req, url, me);
    if (!c.payOn && !test) return json({ error: '결제를 잠시 준비하고 있어요.' }, 503);
    // 결제 전 주문이 있으면 그 주문으로 결제창을 다시 연다: 두 주문이 따로 결제되면 중복 결제를 알아챌 수 없다
    const open = orders.find(o => o.state === 'pending' && o.test === test);
    if (open) return json(orderReply(c, open), 200);
    const order = {
      id: newOrderId(), planId: plan.id, state: 'pending', price: plan.price, userId: me?.id || null, test,
      createdAt: new Date().toISOString(), data: { drawId: body.drawId, question: draw.question || '' },
    };
    await store.save(order);
    return json(orderReply(c, order), 201);
  }

  // 결제창 다시 열기(결제 확인 중 화면): 열쇠가 맞는 주문의 결제창 값
  if (m === 'GET' && p === '/api/order/pay') {
    const id = url.searchParams.get('id') || '';
    const order = c.secret && ORDER_ID.test(id) && keyOk(c.secret, id, url.searchParams.get('k')) ? await orderStore(db).get(id) : null;
    if (!order) return json({ error: 'not found' }, 404);
    if (order.state === 'canceled') return json({ error: '환불된 주문이에요.' }, 409);
    return json(orderReply(c, order));
  }

  if (m === 'GET' && p === '/api/order/status') {
    const id = url.searchParams.get('id') || '';
    const order = ORDER_ID.test(id) && keyOk(c.secret, id, url.searchParams.get('k')) ? await orderStore(db).get(id) : null;
    return order ? json({ state: order.state }) : json({ error: 'not found' }, 404);
  }

  const mock = p.match(/^\/api\/order\/(T[A-Za-z0-9]{21})\/mockpay$/);
  if (m === 'POST' && mock) {
    const store = orderStore(db), order = keyOk(c.secret, mock[1], url.searchParams.get('k')) ? await store.get(mock[1]) : null;
    if (!order?.test) return json({ error: 'not found' }, 404);   // 테스트 주문만 가짜 결제
    if (order.state !== 'paid') { order.state = 'paid'; order.paidAt = new Date().toISOString(); order.data.mock = true; await store.save(order); }
    return json({ state: order.state });
  }
  return null;
}
