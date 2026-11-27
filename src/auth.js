// 카카오·구글 로그인 (사주 src/worker.js:184-312, :389-412에서 이식. 애플·아이디 로그인·게스트 한도는 뺐다)
import crypto from 'node:crypto';
import { BRAND } from './brand.js';
import { json, redirect } from './http.js';
import { sign, verify, setCookie, currentUser, isOwner } from './session.js';

const SESSION_DAYS = 30;
const FAIL = '/?login=fail';

// 같은 사이트 안 경로만: 브라우저는 탭·줄바꿈을 지우고 \를 /로 읽어 '/\t/evil.com'도 '//evil.com'이 된다
export const safeReturn = (r) => (typeof r === 'string' && (r === '/' || /^\/[^/\\\s]/.test(r)) && !/[\x00-\x1f\x7f]/.test(r) ? r : '/');
export const redirectUri = (c, p) => `${c.origin}/api/auth/${p}/callback`;

function authorizeUrl(c, p, state) {
  if (p === 'kakao') return 'https://kauth.kakao.com/oauth/authorize?' + new URLSearchParams({
    client_id: c.kakao.id, redirect_uri: redirectUri(c, 'kakao'), response_type: 'code', state });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: c.google.id, redirect_uri: redirectUri(c, 'google'), response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
}

async function postForm(url, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || `token ${r.status}`);
  return j;
}

// 제공자 사용자 정보 → { providerId, name, email }
async function exchange(c, p, code) {
  if (p === 'kakao') {
    const t = await postForm('https://kauth.kakao.com/oauth/token', {
      grant_type: 'authorization_code', client_id: c.kakao.id, redirect_uri: redirectUri(c, 'kakao'), code,
      ...(c.kakao.secret ? { client_secret: c.kakao.secret } : {}) });
    const me = await (await fetch('https://kapi.kakao.com/v2/user/me', { headers: { authorization: `Bearer ${t.access_token}` } })).json();
    if (!me.id) throw new Error('kakao: no id');
    // 카카오는 회원번호와 닉네임만 쓴다(이메일은 저장하지 않음, 사주와 같음)
    return { providerId: String(me.id), name: me.kakao_account?.profile?.nickname || me.properties?.nickname || null };
  }
  const t = await postForm('https://oauth2.googleapis.com/token', {
    grant_type: 'authorization_code', client_id: c.google.id, client_secret: c.google.secret, redirect_uri: redirectUri(c, 'google'), code });
  const me = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${t.access_token}` } })).json();
  if (!me.sub) throw new Error('google: no sub');
  return { providerId: String(me.sub), name: me.name || null, email: me.email || null };
}

async function upsertUser(db, provider, info) {
  const row = await db.prepare('SELECT data FROM users WHERE provider = ? AND provider_id = ?').bind(provider, info.providerId).first();
  const now = new Date().toISOString();
  const u = row ? JSON.parse(row.data) : { id: crypto.randomUUID(), provider, providerId: info.providerId, createdAt: now };
  u.name = u.name || info.name || null;
  if (info.email) u.email = info.email;
  u.lastLoginAt = now;
  await db.prepare('INSERT INTO users (id, provider, provider_id, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
    .bind(u.id, provider, info.providerId, JSON.stringify(u)).run();
  return u;
}

export async function handleAuth(req, url, c, env) {
  const p = url.pathname, m = req.method, db = env.DB;
  const secure = c.origin.startsWith('https:');

  if (m === 'GET' && p === '/api/auth/me') {
    const u = await currentUser(c, db, req);
    return json({ user: u ? { id: u.id, name: u.name, provider: u.provider } : null, payEnabled: c.payOn, owner: isOwner(c, req, u) });
  }
  if (m === 'POST' && p === '/api/auth/logout') {
    return json({ ok: true }, 200, { 'set-cookie': setCookie(BRAND.cookies.session, '', 0, secure) });
  }

  const start = p.match(/^\/api\/auth\/(kakao|google)\/start$/);
  const cb = p.match(/^\/api\/auth\/(kakao|google)\/callback$/);
  if (!(m === 'GET' && (start || cb))) return null;
  if (!c.secret) return json({ error: 'server not configured' }, 500);
  const prov = (start || cb)[1];
  if (!c[prov].id) return redirect(FAIL);

  if (start) {
    const state = sign(c.secret, { r: safeReturn(url.searchParams.get('returnTo')), n: crypto.randomBytes(8).toString('hex'), exp: Date.now() + 600e3 });
    return redirect(authorizeUrl(c, prov, state));
  }
  const st = verify(c.secret, url.searchParams.get('state'));
  const code = url.searchParams.get('code');
  if (!st || !code || url.searchParams.get('error')) return redirect(FAIL);
  try {
    const u = await upsertUser(db, prov, await exchange(c, prov, code));
    await db.prepare('INSERT INTO login_log (user_id, provider, name, at, country) VALUES (?, ?, ?, ?, ?)')
      .bind(u.id, prov, u.name, new Date().toISOString(), req.cf?.country || null).run();
    const sess = sign(c.secret, { uid: u.id, exp: Date.now() + SESSION_DAYS * 864e5 });
    return redirect(safeReturn(st.r), 302, { 'set-cookie': setCookie(BRAND.cookies.session, sess, SESSION_DAYS * 86400, secure) });
  } catch (e) {
    console.error(`[${prov}] login failed:`, e.message);
    return redirect(FAIL);
  }
}
