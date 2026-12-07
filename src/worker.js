// Worker 입구: /api/*·/admin을 먼저 받고 나머지는 public/ 정적 파일로 넘긴다.
import { BRAND } from './brand.js';
import { json, redirect } from './http.js';
import { handleAuth } from './auth.js';
import { currentUser, isOwner } from './session.js';
import { recordHit } from './traffic.js';
import { handlePay } from './pay.js';
import { notifyOrder } from './notify.js';
import { handleAdmin } from './admin.js';
import { handleDraw } from './draw.js';
import { handlePages } from './pages/teacher.js';
import { handleReading } from './pages/reading.js';
import { handleAsk } from './ask.js';
import { handleMy } from './pages/my.js';

const SERVE_HOSTS = [BRAND.host, 'localhost', '127.0.0.1'];
// PayApp 결제 통보는 http·옛 호스트로 와도 받아야 한다(리다이렉트하면 통보가 사라짐)
const FEEDBACK = '/api/pay/feedback';
const trim = (v) => (typeof v === 'string' ? v.trim() : v) || '';

export function config(env, url) {
  const local = url.hostname !== BRAND.host;
  return {
    origin: local ? url.origin : BRAND.origin,
    secret: trim(env.SESSION_SECRET),
    payOn: env.PAYMENT_ENABLED === '1',
    admin: trim(env.ADMIN_PASSWORD),
    testKey: trim(env.REPORT_TEST_KEY),
    devIds: trim(env.DEV_USER_IDS).split(',').map(s => s.trim()).filter(Boolean),
    kakao: { id: trim(env.KAKAO_REST_API_KEY), secret: trim(env.KAKAO_CLIENT_SECRET) },
    google: { id: trim(env.GOOGLE_CLIENT_ID), secret: trim(env.GOOGLE_CLIENT_SECRET) },
    payapp: { userid: trim(env.PAYAPP_USER_ID), linkkey: trim(env.PAYAPP_LINK_KEY), linkval: trim(env.PAYAPP_LINK_VAL), apiKey: trim(env.PAYAPP_API_KEY) },
    notify: { from: trim(env.NOTIFY_FROM), to: trim(env.NOTIFY_TO) },
    ttsKey: trim(env.MONOROUTER_KEY),
  };
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/naverc1b4d15cc6087f5bef21ac0fbed431c9.html') return new Response('naver-site-verification: naverc1b4d15cc6087f5bef21ac0fbed431c9.html', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'http:' && !local && url.pathname !== FEEDBACK) {
      url.protocol = 'https:';
      return redirect(url.toString(), 301);
    }
    if (!SERVE_HOSTS.includes(url.hostname) && url.pathname !== FEEDBACK) {
      return redirect(BRAND.origin + url.pathname + url.search, 301);
    }
    if (url.pathname === '/api/health') return json({ ok: true, name: BRAND.name });
    const c = config(env, url);
    if (req.method === 'POST' && url.pathname === '/api/hit') {
      // 유입 집계: 실패해도 화면에는 영향 없게 항상 204. 사주와 달리 로그인한 개발 계정도 뺀다
      try {
        if (!isOwner(c, req, await currentUser(c, env.DB, req))) {
          const body = JSON.parse((await req.text()).slice(0, 2000));
          await recordHit(env.DB, body, { ua: req.headers.get('user-agent') || '', host: url.hostname });
        }
      } catch (e) { console.error('[hit]', e.message); }
      return new Response(null, { status: 204 });
    }
    // 결제 알림 메일은 응답 뒤에 따로 돈다: 메일이 실패해도 결제 처리·PayApp 응답과 무관
    const notify = (kind, order) => ctx.waitUntil(notifyOrder(env, kind, order, c.origin).catch(e => console.error('[notify]', e?.message)));
    const res = await handleAuth(req, url, c, env) || await handlePay(req, url, c, env, notify) || await handleAdmin(req, url, c, env)
      || await handleDraw(req, url, c, env) || await handlePages(req, url, c, env) || await handleAsk(req, url, c, env) || await handleReading(req, url, c, env) || await handleMy(req, url, c, env);
    if (res) return res;
    return env.ASSETS.fetch(req);
  },
};
