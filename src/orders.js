// 주문 저장과 결과 페이지 열쇠 (사주 src/pages/report-lib.js:418-453에서 줄여 이식)
import crypto from 'node:crypto';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const newOrderId = () => 'T' + Array.from(crypto.randomBytes(21), x => ABC[x % ABC.length]).join('');
export const ORDER_ID = /^T[A-Za-z0-9]{21}$/;

// 사주와 달리 secret이 비면 대체값을 쓰지 않는다: 부르는 쪽이 먼저 막는다
export const orderKey = (secret, id) => crypto.createHmac('sha256', String(secret)).update('taro-order:' + id).digest('base64url').slice(0, 16);
export function keyOk(secret, id, k) {
  if (!secret) return false;
  const good = Buffer.from(orderKey(secret, id)), got = Buffer.from(String(k || ''));   // 바이트 수로 비교해야 멀티바이트 입력에 던지지 않는다
  return got.length === good.length && crypto.timingSafeEqual(got, good);
}

const fromRow = (r) => r && ({
  id: r.id, planId: r.plan_id, state: r.state, price: r.price, mulNo: r.mul_no, userId: r.user_id,
  test: !!r.test, createdAt: r.created_at, paidAt: r.paid_at, data: JSON.parse(r.data),
});

export const orderStore = (db) => ({
  get: async (id) => fromRow(await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first()),
  byDraw: async (drawId) => (await db.prepare("SELECT * FROM orders WHERE json_extract(data, '$.drawId') = ? ORDER BY created_at DESC").bind(drawId).all()).results.map(fromRow),
  byUser: async (uid) => (await db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').bind(uid).all()).results.map(fromRow),
  save: (o) => db.prepare(`INSERT INTO orders (id, plan_id, state, price, mul_no, user_id, test, created_at, paid_at, data)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET state = excluded.state, mul_no = excluded.mul_no, paid_at = excluded.paid_at, data = excluded.data`)
    .bind(o.id, o.planId, o.state, o.price, o.mulNo || null, o.userId || null, o.test ? 1 : 0, o.createdAt, o.paidAt || null, JSON.stringify(o.data)).run(),
});
