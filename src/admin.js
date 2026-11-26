// 관리자: 비밀번호 로그인(사주 src/worker.js:243, :509-521에서 이식)과 주문·유입·로그인 현황
import crypto from 'node:crypto';
import { BRAND } from './brand.js';
import { json } from './http.js';
import { sign, verify, readCookies, setCookie } from './session.js';
import { trafficStats } from './traffic.js';

const ADMIN_HOURS = 12, OWNER_DAYS = 365;
// shortcut: Worker 인스턴스마다 따로 세는 대략적인 제한(사주와 같음), 무차별 대입이 실제로 보이면 D1·KV로 옮긴다
const attempts = new Map();
function rateLimited(ip) {
  const now = Date.now(), a = (attempts.get(ip) || []).filter(t => now - t < 600e3);
  a.push(now); attempts.set(ip, a);
  return a.length > 10;
}
const sameText = (a, b) => {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};
const isAdmin = (c, req) => !!verify(c.secret, readCookies(req)[BRAND.cookies.admin])?.admin;

// 한국 날짜 자정(UTC ISO): daysAgo=0이면 오늘 0시
const kstMidnight = (now, daysAgo) => new Date(Math.floor((now + 9 * 3600e3) / 864e5) * 864e5 - daysAgo * 864e5 - 9 * 3600e3).toISOString();

async function stats(db, now = Date.now()) {
  const sum = (from) => db.prepare("SELECT count(*) count, coalesce(sum(price), 0) sum FROM orders WHERE state = 'paid' AND test = 0 AND paid_at >= ?").bind(from).first();
  const [today, d7, recent, logins, traffic] = await Promise.all([
    sum(kstMidnight(now, 0)), sum(kstMidnight(now, 6)),
    db.prepare('SELECT id, plan_id, state, price, test, created_at, paid_at FROM orders ORDER BY created_at DESC LIMIT 20').all(),
    db.prepare('SELECT user_id, provider, name, at, country FROM login_log ORDER BY id DESC LIMIT 20').all(),
    trafficStats(db, 7, now),
  ]);
  return { orders: { today, d7, recent: recent.results }, logins: logins.results, traffic };
}

export async function handleAdmin(req, url, c, env) {
  const p = url.pathname, m = req.method;
  const page = p === '/admin' || p === '/admin/' || p === '/admin.html';
  if (!page && !p.startsWith('/api/admin/')) return null;
  if (!c.admin || !c.secret) return json({ error: 'not found' }, 404);   // 비밀번호를 안 정했으면 관리자 기능은 없는 것처럼
  const secure = c.origin.startsWith('https:');

  if (page && m === 'GET') return env.ASSETS.fetch(req);
  if (m === 'POST' && p === '/api/admin/login') {
    if (rateLimited(req.headers.get('cf-connecting-ip') || 'local')) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
    let body = {};
    try { body = await req.json(); } catch {}
    if (!sameText(body.password || '', c.admin)) return json({ error: '비밀번호가 맞지 않습니다.' }, 401);
    const h = new Headers({ 'content-type': 'application/json; charset=utf-8' });
    h.append('set-cookie', setCookie(BRAND.cookies.admin, sign(c.secret, { admin: 1, exp: Date.now() + ADMIN_HOURS * 3600e3 }), ADMIN_HOURS * 3600, secure));
    h.append('set-cookie', setCookie(BRAND.cookies.owner, sign(c.secret, { owner: 1, exp: Date.now() + OWNER_DAYS * 864e5 }), OWNER_DAYS * 86400, secure));
    return new Response(JSON.stringify({ ok: true }), { headers: h });
  }
  if (m === 'POST' && p === '/api/admin/logout') {
    return json({ ok: true }, 200, { 'set-cookie': setCookie(BRAND.cookies.admin, '', 0, secure) });
  }
  if (!isAdmin(c, req)) return json({ error: '로그인이 필요합니다.' }, 401);
  if (m === 'GET' && p === '/api/admin/stats') return json(await stats(env.DB));
  return json({ error: 'not found' }, 404);
}
